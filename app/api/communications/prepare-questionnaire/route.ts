import { NextRequest, NextResponse } from "next/server";
import { isUuid, requireUser } from "../../../../lib/auth";
import { sendConversationEmail } from "../../../../lib/outbound";
import {
  evaluateSendingPolicy,
  prepareQuestionnaireEmail,
} from "../../../../lib/questionnaire.mjs";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { db, user } = auth;

  try {
    const body = await req.json();
    const conversationId = body?.conversation_id;
    const approveAndSend = body?.approve_and_send === true;
    const force = body?.force === true;
    const customBody = typeof body?.body_text === "string" ? body.body_text.trim() : "";
    const customSubject = typeof body?.subject === "string" ? body.subject.trim() : "";

    if (!isUuid(conversationId)) {
      return NextResponse.json({ error: "Valid conversation_id is required." }, { status: 400, headers });
    }

    // 1. Retrieve owner-scoped conversation, client, and latest inbound message
    const { data: conv } = await db
      .from("br_conversations")
      .select("id,owner_id,client_id,project_id,subject,status,br_clients(id,name,email)")
      .eq("id", conversationId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!conv) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers });
    }

    const clientRow = Array.isArray(conv.br_clients) ? conv.br_clients[0] : conv.br_clients;
    const { data: latestInbound } = await db
      .from("br_messages")
      .select("id,subject,body_text,created_at")
      .eq("conversation_id", conversationId)
      .eq("owner_id", user.id)
      .eq("direction", "inbound")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const triggerMessageId = latestInbound?.id || "initial";
    const idempotencyKey = `questionnaire:${conversationId}:${triggerMessageId}`;

    // 2. Duplicate questionnaire protection
    const { data: priorSent } = await db
      .from("br_email_outbox")
      .select("id,status")
      .eq("owner_id", user.id)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    const alreadySentForMessage = !force && priorSent?.status === "sent";

    // 3. Load user's automation settings (default strictly to approval mode)
    const { data: settingsRow } = await db
      .from("br_automation_settings")
      .select("auto_generate_questionnaire,auto_send_enabled,require_approval,default_template,response_delay_minutes")
      .eq("owner_id", user.id)
      .maybeSingle();

    const settings = settingsRow || {
      auto_generate_questionnaire: true,
      auto_send_enabled: false,
      require_approval: true,
      default_template: "new_project",
      response_delay_minutes: 0,
    };

    // 4. Prepare questionnaire deterministically using existing engine.mjs
    const prepared = prepareQuestionnaireEmail({
      clientName: clientRow?.name || "",
      subject: latestInbound?.subject || conv.subject,
      bodyText: latestInbound?.body_text || conv.subject,
      defaultTemplate: settings.default_template,
    });

    const policy = evaluateSendingPolicy({
      settings,
      classification: prepared.classification,
      alreadySentForMessage,
      ownerVerified: conv.owner_id === user.id,
      approveAndSend,
    });

    if (policy.action === "skip" || policy.action === "manual") {
      await db.from("br_automation_events").insert({
        owner_id: user.id,
        conversation_id: conversationId,
        event_type: "questionnaire_policy",
        event_status: "skipped",
        error_message: policy.reason,
        metadata: { kind: prepared.classification.kind, template: prepared.templateKey },
      });
      return NextResponse.json(
        {
          status: policy.action,
          reason: policy.reason,
          classification: prepared.classification,
          templateKey: prepared.templateKey,
          questions: prepared.questions,
        },
        { headers }
      );
    }

    const finalSubject = customSubject || prepared.subject;
    const finalBody = customBody || prepared.bodyText;

    if (policy.action === "await_approval") {
      await db
        .from("br_conversations")
        .update({ status: "awaiting_approval" })
        .eq("id", conversationId)
        .eq("owner_id", user.id);

      await db.from("br_automation_events").insert({
        owner_id: user.id,
        conversation_id: conversationId,
        event_type: "questionnaire_prepared",
        event_status: "ok",
        metadata: {
          kind: prepared.classification.kind,
          template: prepared.templateKey,
          question_count: prepared.questions.length,
        },
      });

      return NextResponse.json(
        {
          status: "awaiting_approval",
          reason: policy.reason,
          idempotencyKey,
          classification: prepared.classification,
          templateKey: prepared.templateKey,
          templateLabel: prepared.templateLabel,
          questions: prepared.questions,
          draft: { subject: finalSubject, body_text: finalBody },
        },
        { headers }
      );
    }

    // policy.action is "send_auto" or "send_approved"
    const sendKey = force ? `${idempotencyKey}:${Date.now()}` : idempotencyKey;
    const sendResult = await sendConversationEmail({
      db,
      ownerId: user.id,
      conversationId,
      subject: finalSubject,
      bodyText: finalBody,
      idempotencyKey: sendKey,
      eventType: policy.action === "send_auto" ? "questionnaire_auto_sent" : "questionnaire_sent",
    });

    if (!sendResult.ok) {
      return NextResponse.json(
        {
          status: "send_failed",
          error: sendResult.error,
          needsReauth: sendResult.needsReauth || false,
          manualComposeUrl: sendResult.manualComposeUrl,
          draft: { subject: finalSubject, body_text: finalBody },
        },
        { status: sendResult.httpStatus, headers }
      );
    }

    return NextResponse.json(
      {
        status: "sent",
        mode: policy.action,
        duplicate: Boolean(sendResult.duplicate),
        message_id: sendResult.messageId,
        classification: prepared.classification,
        templateKey: prepared.templateKey,
      },
      { headers }
    );
  } catch {
    return NextResponse.json({ error: "Could not prepare questionnaire." }, { status: 400, headers });
  }
}
