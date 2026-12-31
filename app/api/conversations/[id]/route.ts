import { NextRequest, NextResponse } from "next/server";
import { isUuid, requireUser } from "../../../../lib/auth";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

const ALLOWED_STATUSES = new Set([
  "new_inquiry",
  "questionnaire_prepared",
  "awaiting_approval",
  "questionnaire_sent",
  "awaiting_client_reply",
  "client_replied",
  "in_progress",
  "completed",
  "archived",
]);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers });
  }

  const { data: conversation, error } = await auth.db
    .from("br_conversations")
    .select("id,owner_id,client_id,project_id,subject,inbound_alias_token,status,last_message_at,created_at,br_clients(id,name,email)")
    .eq("id", id)
    .eq("owner_id", auth.user.id)
    .maybeSingle();

  if (error || !conversation) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers });
  }

  const { data: messages } = await auth.db
    .from("br_messages")
    .select("id,conversation_id,owner_id,direction,sender_email,recipient_email,subject,body_text,body_html,provider_message_id,idempotency_key,in_reply_to,references_header,delivery_status,created_at")
    .eq("conversation_id", id)
    .eq("owner_id", auth.user.id)
    .order("created_at", { ascending: true });

  const { data: events } = await auth.db
    .from("br_automation_events")
    .select("id,owner_id,conversation_id,event_type,event_status,error_message,metadata,created_at")
    .eq("conversation_id", id)
    .eq("owner_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return NextResponse.json(
    { conversation, messages: messages || [], events: events || [] },
    { headers }
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers });
  }

  try {
    const body = await req.json();
    const updates: Record<string, string | null> = {};
    if (body?.status !== undefined) {
      if (!ALLOWED_STATUSES.has(String(body.status))) {
        return NextResponse.json({ error: "Invalid conversation status." }, { status: 400, headers });
      }
      updates.status = String(body.status);
    }
    if (body?.subject !== undefined) {
      const subject = typeof body.subject === "string" ? body.subject.trim() : "";
      if (!subject || subject.length > 240) {
        return NextResponse.json({ error: "Invalid subject." }, { status: 400, headers });
      }
      updates.subject = subject;
    }
    if (body?.project_id !== undefined) {
      if (body.project_id === null) {
        updates.project_id = null;
      } else if (!isUuid(body.project_id)) {
        return NextResponse.json({ error: "Invalid project_id." }, { status: 400, headers });
      } else {
        const { data: proj } = await auth.db
          .from("br_projects")
          .select("id")
          .eq("id", body.project_id)
          .eq("owner_id", auth.user.id)
          .maybeSingle();
        if (!proj) {
          return NextResponse.json({ error: "Project not found." }, { status: 404, headers });
        }
        updates.project_id = body.project_id;
      }
    }
    if (!Object.keys(updates).length) {
      return NextResponse.json({ error: "No valid fields provided." }, { status: 400, headers });
    }

    const { data, error } = await auth.db
      .from("br_conversations")
      .update(updates)
      .eq("id", id)
      .eq("owner_id", auth.user.id)
      .select("id,owner_id,client_id,project_id,subject,inbound_alias_token,status,last_message_at,created_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "Could not update conversation." }, { status: 500, headers });
    }
    if (!data) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers });
    }
    return NextResponse.json({ conversation: data }, { headers });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400, headers });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers });
  }

  const { data, error } = await auth.db
    .from("br_conversations")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not delete conversation." }, { status: 500, headers });
  }
  if (!data) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers });
  }
  return NextResponse.json({ deleted: true }, { headers });
}
