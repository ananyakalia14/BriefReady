import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "../../../../../lib/auth";
import {
  decryptSecret,
  extractBareEmail,
  generateAliasToken,
  isValidEmail,
} from "../../../../../lib/crypto";
import {
  fetchGmailMessage,
  gmailEnvStatus,
  listGmailInboxMessages,
  refreshGoogleAccessToken,
} from "../../../../../lib/gmail";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

function parseSenderDisplayName(fromRaw: string, fallbackEmail: string): string {
  const raw = String(fromRaw || "").trim();
  const match = raw.match(/^(?:"?([^"<]+)"?\s*)?<[^>]+>$/);
  const name = match?.[1]?.trim();
  if (name && name.length >= 1) return name.slice(0, 160);
  const local = fallbackEmail.split("@")[0] || "Client";
  return local.replace(/[._-]+/g, " ").trim().slice(0, 160) || "Client";
}

function normalizeSubjectKey(subject: string): string {
  return String(subject || "")
    .replace(/^(?:\s*(?:re|fwd|fw)\s*:\s*)+/i, "")
    .trim()
    .toLowerCase();
}

/**
 * Syncs recent messages from the authenticated user's connected Gmail inbox
 * (`gmail.readonly` scope) into their strictly isolated BriefReady clients/conversations.
 * Idempotent via `gmail:<messageId>`.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { db, user } = auth;

  const env = gmailEnvStatus();
  if (!env.configured) {
    return NextResponse.json(
      { error: "Gmail OAuth is not configured on the server." },
      { status: 503, headers }
    );
  }

  const { data: tokData } = await db.rpc("br_get_gmail_token");
  const tok = tokData as {
    email_address?: string;
    encrypted_refresh_token?: string;
    connection_status?: string;
  } | null;

  if (!tok || tok.connection_status !== "connected" || !tok.encrypted_refresh_token || !tok.email_address) {
    return NextResponse.json(
      {
        error: "Connect your Gmail account in Settings before syncing your inbox.",
        needsReauth: true,
      },
      { status: 409, headers }
    );
  }

  let refreshToken: string;
  try {
    refreshToken = decryptSecret(tok.encrypted_refresh_token, env.encryptionKey);
  } catch {
    await db.rpc("br_mark_gmail_status", { p_status: "needs_reauth" });
    return NextResponse.json(
      { error: "Stored Gmail token is invalid. Please reconnect Gmail.", needsReauth: true },
      { status: 409, headers }
    );
  }

  const refreshed = await refreshGoogleAccessToken({
    refreshToken,
    clientId: env.clientId,
    clientSecret: env.clientSecret,
  });
  if (!refreshed.ok) {
    if (refreshed.needsReauth) {
      await db.rpc("br_mark_gmail_status", { p_status: "needs_reauth" });
    }
    return NextResponse.json(
      { error: refreshed.error, needsReauth: refreshed.needsReauth },
      { status: refreshed.needsReauth ? 409 : 502, headers }
    );
  }

  const body = await req.json().catch(() => ({}));
  const maxResults = Math.max(1, Math.min(25, Number(body?.maxResults) || 15));

  const listed = await listGmailInboxMessages(refreshed.accessToken, maxResults);
  if (!listed.ok) {
    if (listed.needsReauth) {
      await db.rpc("br_mark_gmail_status", { p_status: "needs_reauth" });
    }
    return NextResponse.json(
      { error: listed.error, needsReauth: listed.needsReauth },
      { status: listed.needsReauth ? 409 : 502, headers }
    );
  }

  const myEmail = tok.email_address.trim().toLowerCase();
  let importedCount = 0;
  let skippedDuplicates = 0;
  let skippedSelf = 0;

  // Load owner's existing clients & conversations once for fast matching
  const [{ data: existingClients }, { data: existingConvs }, { data: existingMsgs }] =
    await Promise.all([
      db.from("br_clients").select("id,email,name").eq("owner_id", user.id),
      db.from("br_conversations").select("id,client_id,subject,status,last_message_at").eq("owner_id", user.id),
      db.from("br_messages").select("idempotency_key,conversation_id,provider_message_id").eq("owner_id", user.id),
    ]);

  const seenIdem = new Set(
    (existingMsgs || []).map((m) => m.idempotency_key).filter(Boolean) as string[]
  );
  const msgByProviderId = new Map<string, string>();
  for (const m of existingMsgs || []) {
    if (m.provider_message_id) msgByProviderId.set(m.provider_message_id, m.conversation_id);
  }
  const clientByEmail = new Map<string, string>();
  for (const c of existingClients || []) {
    clientByEmail.set(String(c.email).toLowerCase(), c.id);
  }
  const convs = [...(existingConvs || [])];

  // Process oldest-first so threads build chronologically
  for (const gmailId of [...listed.ids].reverse()) {
    const idemKey = `gmail:${gmailId}`;
    if (seenIdem.has(idemKey)) {
      skippedDuplicates++;
      continue;
    }

    const msg = await fetchGmailMessage(refreshed.accessToken, gmailId);
    if (!msg) continue;

    const senderEmail = extractBareEmail(msg.fromRaw);
    if (!isValidEmail(senderEmail)) continue;
    if (senderEmail === myEmail) {
      skippedSelf++;
      continue;
    }

    // 1. Find or create client record under authenticated owner
    let clientId = clientByEmail.get(senderEmail);
    if (!clientId) {
      const clientName = parseSenderDisplayName(msg.fromRaw, senderEmail);
      const { data: createdClient } = await db
        .from("br_clients")
        .insert({ owner_id: user.id, name: clientName, email: senderEmail })
        .select("id")
        .single();
      if (!createdClient?.id) continue;
      clientId = createdClient.id as string;
      clientByEmail.set(senderEmail, clientId);
    }

    // 2. Match existing conversation by threading headers or normalized subject
    let conversationId: string | undefined;
    if (msg.inReplyTo && msgByProviderId.has(msg.inReplyTo)) {
      conversationId = msgByProviderId.get(msg.inReplyTo);
    }
    if (!conversationId) {
      const subjKey = normalizeSubjectKey(msg.subject);
      const matchedConv = convs.find(
        (c) => c.client_id === clientId && normalizeSubjectKey(c.subject) === subjKey
      );
      conversationId = matchedConv?.id;
    }

    if (!conversationId) {
      const { data: createdConv } = await db
        .from("br_conversations")
        .insert({
          owner_id: user.id,
          client_id: clientId,
          subject: msg.subject.slice(0, 240),
          inbound_alias_token: generateAliasToken(20),
          status: "new_inquiry",
          last_message_at: msg.dateIso,
        })
        .select("id,client_id,subject,status,last_message_at")
        .single();
      if (!createdConv?.id) continue;
      conversationId = createdConv.id as string;
      convs.push(createdConv);
    }

    // 3. Insert inbound message idempotently
    const recipientEmail = extractBareEmail(msg.toRaw);
    const { data: insertedMsg, error: msgErr } = await db
      .from("br_messages")
      .insert({
        conversation_id: conversationId,
        owner_id: user.id,
        direction: "inbound",
        sender_email: senderEmail,
        recipient_email: isValidEmail(recipientEmail) ? recipientEmail : myEmail,
        subject: msg.subject.slice(0, 240),
        body_text: msg.bodyText,
        provider_message_id: msg.messageId || gmailId,
        idempotency_key: idemKey,
        in_reply_to: msg.inReplyTo,
        references_header: msg.references,
        delivery_status: "received",
        created_at: msg.dateIso,
      })
      .select("id")
      .single();

    if (msgErr || !insertedMsg) {
      if (msgErr?.code === "23505") {
        skippedDuplicates++;
        seenIdem.add(idemKey);
      }
      continue;
    }

    seenIdem.add(idemKey);
    if (msg.messageId) msgByProviderId.set(msg.messageId, conversationId);

    const existingConv = convs.find((c) => c.id === conversationId);
    const nextStatus =
      existingConv?.status === "completed" || existingConv?.status === "archived"
        ? existingConv.status
        : "client_replied";
    await db
      .from("br_conversations")
      .update({ last_message_at: msg.dateIso, status: nextStatus })
      .eq("id", conversationId)
      .eq("owner_id", user.id);

    await db.from("br_automation_events").insert({
      owner_id: user.id,
      conversation_id: conversationId,
      event_type: "client_email_received",
      event_status: "info",
      metadata: { source: "gmail_sync", message_id: insertedMsg.id, gmail_id: gmailId },
    });

    importedCount++;
  }

  await db.rpc("br_mark_gmail_status", { p_status: "connected" });

  return NextResponse.json(
    {
      synced: true,
      importedCount,
      skippedDuplicates,
      skippedSelf,
      totalChecked: listed.ids.length,
    },
    { headers }
  );
}
