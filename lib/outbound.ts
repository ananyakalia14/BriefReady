import type { SupabaseClient } from "@supabase/supabase-js";
import { buildInboundAddress, decryptSecret } from "./crypto";
import {
  buildManualGmailComposeUrl,
  buildRawMimeEmail,
  gmailEnvStatus,
  refreshGoogleAccessToken,
  sendGmailMessage,
} from "./gmail";

export type OutboundSendResult =
  | { ok: true; status: "sent"; duplicate?: boolean; messageId: string; providerMessageId: string }
  | {
      ok: false;
      httpStatus: number;
      error: string;
      needsReauth?: boolean;
      retryable?: boolean;
      manualComposeUrl?: string;
      messageId?: string;
    };

/**
 * Sends a conversation email strictly from the authenticated owner's connected Gmail account,
 * backed by the br_email_outbox idempotency/retry table. Never falls back to another user's account.
 */
export async function sendConversationEmail(params: {
  db: SupabaseClient;
  ownerId: string;
  conversationId: string;
  subject?: string;
  bodyText: string;
  idempotencyKey: string;
  eventType?: string;
}): Promise<OutboundSendResult> {
  const { db, ownerId, conversationId, bodyText, idempotencyKey } = params;
  const cleanBody = String(bodyText || "").trim();
  if (!cleanBody || cleanBody.length > 50000) {
    return { ok: false, httpStatus: 400, error: "Message body must be 1–50,000 characters." };
  }

  // Load owner-scoped conversation + client email
  const { data: conv } = await db
    .from("br_conversations")
    .select("id,owner_id,subject,inbound_alias_token,status,br_clients(email,name)")
    .eq("id", conversationId)
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (!conv) {
    return { ok: false, httpStatus: 404, error: "Conversation not found." };
  }

  const clientRow = Array.isArray(conv.br_clients) ? conv.br_clients[0] : conv.br_clients;
  const recipientEmail = String(clientRow?.email || "").trim().toLowerCase();
  if (!recipientEmail) {
    return { ok: false, httpStatus: 400, error: "Conversation has no valid client email." };
  }

  const subject = String(params.subject || conv.subject || "Project update").trim().slice(0, 240);
  const manualComposeUrl = buildManualGmailComposeUrl({
    to: recipientEmail,
    subject,
    body: cleanBody,
  });

  // Check outbox for duplicate / already-sent idempotency key
  const { data: existingOutbox } = await db
    .from("br_email_outbox")
    .select("id,status,attempts,message_id")
    .eq("owner_id", ownerId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existingOutbox?.status === "sent") {
    return {
      ok: true,
      status: "sent",
      duplicate: true,
      messageId: String(existingOutbox.message_id || ""),
      providerMessageId: "",
    };
  }
  if (existingOutbox && existingOutbox.attempts >= 5) {
    return {
      ok: false,
      httpStatus: 409,
      error: "Maximum retry attempts reached for this email. Use manual compose.",
      manualComposeUrl,
    };
  }

  // Check Google OAuth config & owner's connected Gmail token (strictly auth.uid())
  const env = gmailEnvStatus();
  if (!env.configured) {
    return {
      ok: false,
      httpStatus: 409,
      needsReauth: true,
      error: "Gmail OAuth is not configured on the server. Use manual compose instead.",
      manualComposeUrl,
    };
  }

  const { data: tokData } = await db.rpc("br_get_gmail_token");
  const tok = tokData as {
    email_address?: string;
    encrypted_refresh_token?: string;
    connection_status?: string;
  } | null;

  if (!tok || tok.connection_status !== "connected" || !tok.encrypted_refresh_token || !tok.email_address) {
    return {
      ok: false,
      httpStatus: 409,
      needsReauth: true,
      error:
        tok?.connection_status === "needs_reauth"
          ? "Your Gmail authorization expired. Reconnect Gmail in Settings or use manual compose."
          : "Connect your Gmail account in Settings before sending, or use manual compose.",
      manualComposeUrl,
    };
  }

  // Load latest inbound message for RFC 2822 reply threading
  const { data: lastInbound } = await db
    .from("br_messages")
    .select("provider_message_id,references_header")
    .eq("conversation_id", conversationId)
    .eq("owner_id", ownerId)
    .eq("direction", "inbound")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const inReplyTo = lastInbound?.provider_message_id || null;
  const references = lastInbound?.references_header
    ? inReplyTo && !lastInbound.references_header.includes(inReplyTo)
      ? `${lastInbound.references_header} ${inReplyTo}`
      : lastInbound.references_header
    : inReplyTo;

  const replyToAddress = buildInboundAddress(
    String(conv.inbound_alias_token),
    process.env.RESEND_INBOUND_DOMAIN
  );

  // Create/reuse message & pending outbox row before calling external API
  let messageId = existingOutbox?.message_id as string | null;
  if (!messageId) {
    const { data: msgRow, error: msgErr } = await db
      .from("br_messages")
      .insert({
        conversation_id: conversationId,
        owner_id: ownerId,
        direction: "outbound",
        sender_email: tok.email_address,
        recipient_email: recipientEmail,
        subject,
        body_text: cleanBody,
        idempotency_key: idempotencyKey,
        in_reply_to: inReplyTo,
        references_header: references,
        delivery_status: "queued",
      })
      .select("id")
      .single();
    if (msgErr || !msgRow) {
      return { ok: false, httpStatus: 500, error: "Could not create outbound message record." };
    }
    messageId = msgRow.id as string;
  }

  const nextAttempts = (existingOutbox?.attempts || 0) + 1;
  let outboxId = existingOutbox?.id as string | undefined;
  if (!outboxId) {
    const { data: obRow, error: obErr } = await db
      .from("br_email_outbox")
      .insert({
        owner_id: ownerId,
        conversation_id: conversationId,
        message_id: messageId,
        idempotency_key: idempotencyKey,
        status: "pending",
        attempts: nextAttempts,
      })
      .select("id")
      .single();
    if (obErr || !obRow) {
      return { ok: false, httpStatus: 500, error: "Could not create email outbox record." };
    }
    outboxId = obRow.id as string;
  } else {
    await db
      .from("br_email_outbox")
      .update({ status: "pending", attempts: nextAttempts })
      .eq("id", outboxId)
      .eq("owner_id", ownerId);
  }

  // Decrypt refresh token & obtain short-lived access token
  let refreshToken: string;
  try {
    refreshToken = decryptSecret(tok.encrypted_refresh_token, env.encryptionKey);
  } catch {
    await db.rpc("br_mark_gmail_status", { p_status: "needs_reauth" });
    await db.from("br_messages").update({ delivery_status: "failed" }).eq("id", messageId).eq("owner_id", ownerId);
    await db
      .from("br_email_outbox")
      .update({ status: "failed", last_error: "Stored token could not be decrypted." })
      .eq("id", outboxId)
      .eq("owner_id", ownerId);
    return {
      ok: false,
      httpStatus: 409,
      needsReauth: true,
      error: "Stored Gmail token is invalid. Please reconnect Gmail.",
      manualComposeUrl,
      messageId,
    };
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
    const failStatus = refreshed.needsReauth ? "failed" : "retryable_failed";
    await db.from("br_messages").update({ delivery_status: failStatus }).eq("id", messageId).eq("owner_id", ownerId);
    await db
      .from("br_email_outbox")
      .update({
        status: failStatus,
        last_error: refreshed.error,
        next_retry_at: refreshed.needsReauth ? null : new Date(Date.now() + 5 * 60_000).toISOString(),
      })
      .eq("id", outboxId)
      .eq("owner_id", ownerId);
    await db.from("br_automation_events").insert({
      owner_id: ownerId,
      conversation_id: conversationId,
      event_type: "email_send_failed",
      event_status: "error",
      error_message: refreshed.error,
      metadata: { message_id: messageId, needs_reauth: refreshed.needsReauth },
    });
    return {
      ok: false,
      httpStatus: refreshed.needsReauth ? 409 : 502,
      needsReauth: refreshed.needsReauth,
      retryable: !refreshed.needsReauth,
      error: refreshed.error,
      manualComposeUrl,
      messageId,
    };
  }

  // Construct RFC 2822 MIME message and send through Gmail API
  const { base64url } = buildRawMimeEmail({
    from: tok.email_address,
    to: recipientEmail,
    replyTo: replyToAddress,
    subject,
    bodyText: cleanBody,
    inReplyTo,
    references,
  });

  const sent = await sendGmailMessage(refreshed.accessToken, base64url);
  if (!sent.ok) {
    if (sent.needsReauth) {
      await db.rpc("br_mark_gmail_status", { p_status: "needs_reauth" });
    }
    const failStatus = sent.retryable ? "retryable_failed" : "failed";
    await db.from("br_messages").update({ delivery_status: failStatus }).eq("id", messageId).eq("owner_id", ownerId);
    await db
      .from("br_email_outbox")
      .update({
        status: failStatus,
        last_error: sent.error,
        next_retry_at: sent.retryable ? new Date(Date.now() + 5 * 60_000).toISOString() : null,
      })
      .eq("id", outboxId)
      .eq("owner_id", ownerId);
    await db.from("br_automation_events").insert({
      owner_id: ownerId,
      conversation_id: conversationId,
      event_type: "email_send_failed",
      event_status: "error",
      error_message: sent.error,
      metadata: { message_id: messageId, retryable: sent.retryable },
    });
    return {
      ok: false,
      httpStatus: sent.needsReauth ? 409 : sent.retryable ? 502 : 400,
      needsReauth: sent.needsReauth,
      retryable: sent.retryable,
      error: sent.error,
      manualComposeUrl,
      messageId,
    };
  }

  // Confirm delivery ONLY after Gmail returns 200 + message ID
  await db
    .from("br_messages")
    .update({ delivery_status: "sent", provider_message_id: sent.messageId })
    .eq("id", messageId)
    .eq("owner_id", ownerId);

  await db
    .from("br_email_outbox")
    .update({ status: "sent", last_error: null, next_retry_at: null })
    .eq("id", outboxId)
    .eq("owner_id", ownerId);

  const nextConvStatus =
    conv.status === "completed" || conv.status === "archived" ? conv.status : "awaiting_client_reply";
  await db
    .from("br_conversations")
    .update({ last_message_at: new Date().toISOString(), status: nextConvStatus })
    .eq("id", conversationId)
    .eq("owner_id", ownerId);

  await db.from("br_automation_events").insert({
    owner_id: ownerId,
    conversation_id: conversationId,
    event_type: params.eventType || "email_sent",
    event_status: "ok",
    metadata: { message_id: messageId, provider_message_id: sent.messageId },
  });

  return {
    ok: true,
    status: "sent",
    messageId,
    providerMessageId: sent.messageId,
  };
}
