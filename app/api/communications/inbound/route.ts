import { NextRequest, NextResponse } from "next/server";
import { configured, serverDb } from "../../../../lib/supabase";
import {
  extractAliasFromRecipients,
  extractBareEmail,
  isValidEmail,
  verifyResendWebhookSignature,
} from "../../../../lib/crypto";
import { fetchResendReceivedEmail } from "../../../../lib/email";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

function parseRecipientList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

/**
 * Resend inbound email webhook (`email.received`).
 * 1. Verifies Svix HMAC-SHA256 webhook signature (no unverified writes).
 * 2. Extracts opaque alias token from destination address (never routes by sender email).
 * 3. Fetches full message content via Resend Receiving API when available.
 * 4. Persists idempotently via briefready_private.br_record_inbound_message RPC.
 */
export async function POST(req: NextRequest) {
  if (!configured) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503, headers });
  }

  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: "Inbound webhook secret not configured." }, { status: 503, headers });
  }

  const rawBody = await req.text();
  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");

  const validSig = verifyResendWebhookSignature(
    rawBody,
    { id: svixId, timestamp: svixTimestamp, signature: svixSignature },
    webhookSecret
  );
  if (!validSig) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401, headers });
  }

  let event: { type?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  // Acknowledge non-inbound events cleanly so Resend does not retry them
  if (event?.type !== "email.received") {
    return NextResponse.json({ ignored: true, type: String(event?.type || "") }, { status: 200, headers });
  }

  const data = event.data || {};
  const recipients = parseRecipientList(data.to);
  const expectedDomain = process.env.RESEND_INBOUND_DOMAIN;
  const aliasMatch = extractAliasFromRecipients(recipients, expectedDomain);

  if (!aliasMatch) {
    // Do NOT route by sender email; safely ignore/quarantine invalid or missing aliases
    return NextResponse.json({ ignored: true, reason: "invalid_or_missing_alias" }, { status: 200, headers });
  }

  const emailId = typeof data.email_id === "string" ? data.email_id : "";
  const idempotencyKey = emailId ? `resend:${emailId}` : svixId ? `svix:${svixId}` : "";
  if (!idempotencyKey) {
    return NextResponse.json({ error: "Missing event identifier." }, { status: 400, headers });
  }

  let senderEmail = extractBareEmail(String(data.from || ""));
  let subject = String(data.subject || "");
  let bodyText = typeof data.text === "string" ? data.text : "";
  let bodyHtml = typeof data.html === "string" ? data.html : null;
  let providerMessageId = typeof data.message_id === "string" ? data.message_id : emailId || null;
  let inReplyTo: string | null = null;
  let referencesHeader: string | null = null;

  // Resend email.received webhooks send metadata; fetch full body/headers via Receiving API
  const resendApiKey = process.env.RESEND_API_KEY;
  if (emailId && resendApiKey && !bodyText && !bodyHtml) {
    try {
      const full = await fetchResendReceivedEmail(emailId, resendApiKey);
      if (full) {
        if (full.from) senderEmail = extractBareEmail(full.from);
        if (full.subject) subject = full.subject;
        bodyText = full.text;
        bodyHtml = full.html;
        providerMessageId = full.messageId || providerMessageId;
        inReplyTo = full.inReplyTo;
        referencesHeader = full.references;
      }
    } catch {
      // Transient fetch failure -> ask Resend to retry webhook delivery
      return NextResponse.json({ error: "Failed to retrieve email content; retry." }, { status: 502, headers });
    }
  }

  if (!isValidEmail(senderEmail)) {
    return NextResponse.json({ ignored: true, reason: "invalid_sender" }, { status: 200, headers });
  }

  try {
    const db = serverDb();
    const { data: result, error } = await db.rpc("br_record_inbound_message", {
      p_alias_token: aliasMatch.token,
      p_idempotency_key: idempotencyKey,
      p_sender_email: senderEmail,
      p_recipient_email: aliasMatch.address,
      p_subject: subject,
      p_body_text: bodyText,
      p_body_html: bodyHtml,
      p_provider_message_id: providerMessageId,
      p_in_reply_to: inReplyTo,
      p_references_header: referencesHeader,
    });

    if (error) {
      return NextResponse.json({ error: "Could not store inbound message." }, { status: 500, headers });
    }

    const status = String((result as { status?: string } | null)?.status || "unknown");
    if (status === "unknown_alias" || status === "invalid_alias" || status === "invalid_sender") {
      return NextResponse.json({ ignored: true, reason: status }, { status: 200, headers });
    }
    if (status === "duplicate") {
      return NextResponse.json({ duplicate: true }, { status: 200, headers });
    }

    return NextResponse.json({ received: true, status: "recorded" }, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Inbound processing error." }, { status: 500, headers });
  }
}
