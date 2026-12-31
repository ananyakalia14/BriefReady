export type ResendReceivedEmail = {
  id: string;
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string | null;
  messageId: string | null;
  inReplyTo: string | null;
  references: string | null;
};

function readHeader(
  headers: Record<string, unknown> | Array<{ name?: string; value?: string }> | undefined,
  name: string
): string | null {
  if (!headers) return null;
  const target = name.toLowerCase();
  if (Array.isArray(headers)) {
    const found = headers.find((h) => String(h?.name || "").toLowerCase() === target);
    return found?.value ? String(found.value).trim() : null;
  }
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target && v != null) {
      return String(v).trim();
    }
  }
  return null;
}

/**
 * Fetches full received email content & threading headers from Resend's Receiving API.
 * Gracefully returns null if unconfigured or unreachable so callers can handle retries.
 */
export async function fetchResendReceivedEmail(
  emailId: string,
  apiKey: string
): Promise<ResendReceivedEmail | null> {
  if (!emailId || !apiKey) return null;
  const res = await fetch(
    `https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const rawTo = data?.to;
  const to = Array.isArray(rawTo) ? rawTo.map(String) : rawTo ? [String(rawTo)] : [];
  const hdrs = data?.headers;
  return {
    id: String(data?.id || emailId),
    from: String(data?.from || ""),
    to,
    subject: String(data?.subject || ""),
    text: String(data?.text || ""),
    html: typeof data?.html === "string" ? data.html : null,
    messageId: readHeader(hdrs, "message-id") || (data?.message_id ? String(data.message_id) : null),
    inReplyTo: readHeader(hdrs, "in-reply-to"),
    references: readHeader(hdrs, "references"),
  };
}
