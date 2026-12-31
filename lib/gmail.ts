export const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  "openid",
  "email",
].join(" ");

export function gmailEnvStatus() {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || "";
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY || "";
  const encryptionReady = /^[a-f0-9]{64}$/i.test(encryptionKey.trim());
  const configured = Boolean(clientId && clientSecret && redirectUri && encryptionReady);
  return { configured, clientId, clientSecret, redirectUri, encryptionKey, encryptionReady };
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GMAIL_SCOPES);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "false");
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeGoogleAuthCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{ accessToken: string; refreshToken: string | null; scope: string }> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error("Google token exchange failed.");
  }
  const data = await res.json();
  if (!data?.access_token) {
    throw new Error("Missing access token from Google.");
  }
  return {
    accessToken: String(data.access_token),
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : null,
    scope: String(data.scope || ""),
  };
}

export async function fetchVerifiedGoogleEmail(accessToken: string): Promise<string> {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error("Could not verify Google account identity.");
  }
  const data = await res.json();
  const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!email || data?.email_verified !== true) {
    throw new Error("Google account email is not verified.");
  }
  return email;
}

export async function refreshGoogleAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ ok: true; accessToken: string } | { ok: false; needsReauth: boolean; error: string }> {
  const body = new URLSearchParams({
    refresh_token: params.refreshToken,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    const errCode = String(data?.error || "");
    const needsReauth = errCode === "invalid_grant" || res.status === 400 || res.status === 401;
    return {
      ok: false,
      needsReauth,
      error: needsReauth ? "Gmail authorization expired or was revoked." : "Temporary Google auth error.",
    };
  }
  return { ok: true, accessToken: String(data.access_token) };
}

export async function revokeGoogleToken(token: string): Promise<void> {
  if (!token) return;
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Best-effort revocation; local deletion still completes
  }
}

function sanitizeHeaderValue(value: string): string {
  // Strip CR/LF to strictly prevent RFC 2822 header injection
  return String(value || "").replace(/[\r\n]+/g, " ").trim();
}

function encodeMimeSubject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function wrapBase64(b64: string): string {
  return b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

export type MimeEmailInput = {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  bodyText: string;
  inReplyTo?: string | null;
  references?: string | null;
};

/**
 * Constructs a safe RFC 2822 plain-text UTF-8 email and returns its base64url form
 * ready for Gmail API `users.messages.send`.
 */
export function buildRawMimeEmail(input: MimeEmailInput): { mime: string; base64url: string } {
  const headerLines = [
    `From: ${sanitizeHeaderValue(input.from)}`,
    `To: ${sanitizeHeaderValue(input.to)}`,
    `Reply-To: ${sanitizeHeaderValue(input.replyTo)}`,
    `Subject: ${encodeMimeSubject(input.subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
  ];

  const inReplyTo = input.inReplyTo ? sanitizeHeaderValue(input.inReplyTo) : "";
  if (inReplyTo) {
    headerLines.push(`In-Reply-To: ${inReplyTo}`);
  }
  const references = input.references
    ? sanitizeHeaderValue(input.references)
    : inReplyTo;
  if (references) {
    headerLines.push(`References: ${references}`);
  }

  const encodedBody = wrapBase64(Buffer.from(String(input.bodyText || ""), "utf8").toString("base64"));
  const mime = `${headerLines.join("\r\n")}\r\n\r\n${encodedBody}\r\n`;
  const base64url = Buffer.from(mime, "utf8").toString("base64url");
  return { mime, base64url };
}

export async function sendGmailMessage(
  accessToken: string,
  base64urlRaw: string
): Promise<
  | { ok: true; messageId: string }
  | { ok: false; needsReauth: boolean; retryable: boolean; error: string }
> {
  try {
    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: base64urlRaw }),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.id) {
      return { ok: true, messageId: String(data.id) };
    }

    if (res.status === 401) {
      return {
        ok: false,
        needsReauth: true,
        retryable: false,
        error: "Gmail authorization expired. Please reconnect.",
      };
    }
    if (res.status === 429 || res.status >= 500) {
      return {
        ok: false,
        needsReauth: false,
        retryable: true,
        error: `Gmail temporary error (HTTP ${res.status}).`,
      };
    }
    return {
      ok: false,
      needsReauth: false,
      retryable: false,
      error: `Gmail rejected message (HTTP ${res.status}).`,
    };
  } catch {
    return {
      ok: false,
      needsReauth: false,
      retryable: true,
      error: "Network timeout contacting Gmail API.",
    };
  }
}

export function buildManualGmailComposeUrl(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const url = new URL("https://mail.google.com/mail/");
  url.searchParams.set("view", "cm");
  url.searchParams.set("fs", "1");
  url.searchParams.set("to", params.to);
  url.searchParams.set("su", params.subject);
  url.searchParams.set("body", params.body);
  return url.toString();
}

export type ParsedGmailMessage = {
  id: string;
  threadId: string;
  fromRaw: string;
  toRaw: string;
  subject: string;
  bodyText: string;
  messageId: string | null;
  inReplyTo: string | null;
  references: string | null;
  dateIso: string;
};

type GmailPayloadPart = {
  mimeType?: string;
  body?: { data?: string };
  headers?: Array<{ name?: string; value?: string }>;
  parts?: GmailPayloadPart[];
};

function getGmailHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  name: string
): string {
  if (!Array.isArray(headers)) return "";
  const target = name.toLowerCase();
  const match = headers.find((h) => String(h?.name || "").toLowerCase() === target);
  return match?.value ? String(match.value).trim() : "";
}

function decodeBase64UrlUtf8(data?: string): string {
  if (!data) return "";
  try {
    return Buffer.from(data, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBodyFromPart(part: GmailPayloadPart | undefined): { plain: string; html: string } {
  if (!part) return { plain: "", html: "" };
  const mime = String(part.mimeType || "").toLowerCase();
  if (mime === "text/plain" && part.body?.data) {
    return { plain: decodeBase64UrlUtf8(part.body.data), html: "" };
  }
  if (mime === "text/html" && part.body?.data) {
    return { plain: "", html: decodeBase64UrlUtf8(part.body.data) };
  }
  if (Array.isArray(part.parts)) {
    let plain = "";
    let html = "";
    for (const child of part.parts) {
      const res = extractBodyFromPart(child);
      if (!plain && res.plain) plain = res.plain;
      if (!html && res.html) html = res.html;
      if (plain) break;
    }
    return { plain, html };
  }
  if (part.body?.data) {
    return { plain: decodeBase64UrlUtf8(part.body.data), html: "" };
  }
  return { plain: "", html: "" };
}

export function parseGmailMessage(raw: {
  id?: string;
  threadId?: string;
  internalDate?: string;
  snippet?: string;
  payload?: GmailPayloadPart;
}): ParsedGmailMessage {
  const hdrs = raw?.payload?.headers;
  const { plain, html } = extractBodyFromPart(raw?.payload);
  const bodyText = (plain || (html ? stripHtmlTags(html) : "") || String(raw?.snippet || "")).trim();
  const dateHeader = getGmailHeader(hdrs, "Date");
  let dateIso = new Date().toISOString();
  if (raw?.internalDate && /^\d+$/.test(raw.internalDate)) {
    dateIso = new Date(Number(raw.internalDate)).toISOString();
  } else if (dateHeader) {
    const parsed = Date.parse(dateHeader);
    if (!Number.isNaN(parsed)) dateIso = new Date(parsed).toISOString();
  }
  return {
    id: String(raw?.id || ""),
    threadId: String(raw?.threadId || ""),
    fromRaw: getGmailHeader(hdrs, "From"),
    toRaw: getGmailHeader(hdrs, "To"),
    subject: getGmailHeader(hdrs, "Subject") || "(No subject)",
    bodyText: bodyText.slice(0, 100000),
    messageId: getGmailHeader(hdrs, "Message-ID") || null,
    inReplyTo: getGmailHeader(hdrs, "In-Reply-To") || null,
    references: getGmailHeader(hdrs, "References") || null,
    dateIso,
  };
}

export async function listGmailInboxMessages(
  accessToken: string,
  maxResults = 15
): Promise<
  | { ok: true; ids: string[] }
  | { ok: false; needsReauth: boolean; error: string }
> {
  const capped = Math.max(1, Math.min(25, Math.floor(maxResults)));
  const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  url.searchParams.set("q", "in:inbox");
  url.searchParams.set("maxResults", String(capped));

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const needsReauth = res.status === 401 || res.status === 403;
      return {
        ok: false,
        needsReauth,
        error: needsReauth
          ? "Reconnect Gmail in Settings to grant inbox read permission (gmail.readonly)."
          : `Gmail list failed (HTTP ${res.status}).`,
      };
    }
    const ids = Array.isArray(data?.messages)
      ? data.messages.map((m: { id?: string }) => String(m?.id || "")).filter(Boolean)
      : [];
    return { ok: true, ids };
  } catch {
    return { ok: false, needsReauth: false, error: "Network timeout contacting Gmail API." };
  }
}

export async function fetchGmailMessage(
  accessToken: string,
  messageId: string
): Promise<ParsedGmailMessage | null> {
  try {
    const res = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return null;
    const raw = await res.json();
    return parseGmailMessage(raw);
  } catch {
    return null;
  }
}
