import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isUuid, requireUser } from "../../../../lib/auth";
import { sendConversationEmail } from "../../../../lib/outbound";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;

  try {
    const body = await req.json();
    const conversationId = body?.conversation_id;
    const subject = typeof body?.subject === "string" ? body.subject : undefined;
    const bodyText = typeof body?.body_text === "string" ? body.body_text : "";
    const idempotencyKey =
      typeof body?.idempotency_key === "string" && body.idempotency_key.trim()
        ? body.idempotency_key.trim().slice(0, 128)
        : `send:${randomUUID()}`;

    if (!isUuid(conversationId)) {
      return NextResponse.json({ error: "Valid conversation_id is required." }, { status: 400, headers });
    }

    const result = await sendConversationEmail({
      db: auth.db,
      ownerId: auth.user.id,
      conversationId,
      subject,
      bodyText,
      idempotencyKey,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          needsReauth: result.needsReauth || false,
          retryable: result.retryable || false,
          manualComposeUrl: result.manualComposeUrl,
          messageId: result.messageId,
        },
        { status: result.httpStatus, headers }
      );
    }

    return NextResponse.json(
      {
        sent: true,
        duplicate: Boolean(result.duplicate),
        message_id: result.messageId,
        provider_message_id: result.providerMessageId,
      },
      { headers }
    );
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400, headers });
  }
}
