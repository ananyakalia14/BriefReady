import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * Generates an opaque, cryptographically random inbound alias token (hex).
 * Contains zero PII (no user name, client name, or email address).
 */
export function generateAliasToken(bytes = 20): string {
  if (!Number.isInteger(bytes) || bytes < 16 || bytes > 32) {
    throw new Error("Alias token byte length must be between 16 and 32.");
  }
  return randomBytes(bytes).toString("hex");
}

export function isValidAliasToken(token: unknown): token is string {
  return typeof token === "string" && /^[a-f0-9]{32,64}$/.test(token);
}

export function isValidEmail(email: unknown): email is string {
  return (
    typeof email === "string" &&
    email.trim().length >= 3 &&
    email.trim().length <= 254 &&
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
  );
}

export function extractBareEmail(raw: string): string {
  const s = String(raw || "").trim();
  const angled = s.match(/<([^>]+)>/);
  return (angled ? angled[1] : s).trim().toLowerCase();
}

/**
 * Sanitizes RESEND_INBOUND_DOMAIN so accidental prefixes like `<anything>@mouvuso.resend.app`
 * are normalized cleanly to `mouvuso.resend.app`.
 */
export function cleanInboundDomain(raw?: string): string {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "";
  const atIdx = s.lastIndexOf("@");
  return (atIdx >= 0 ? s.slice(atIdx + 1) : s).trim();
}

export function extractAliasFromRecipients(
  recipients: string[],
  expectedDomain?: string
): { token: string; address: string } | null {
  const domainFilter = cleanInboundDomain(expectedDomain);
  for (const raw of recipients) {
    const address = extractBareEmail(raw);
    const atIdx = address.lastIndexOf("@");
    if (atIdx <= 0) continue;
    const local = address.slice(0, atIdx);
    const domain = address.slice(atIdx + 1);
    if (domainFilter && domain !== domainFilter) continue;
    if (isValidAliasToken(local)) {
      return { token: local, address };
    }
  }
  return null;
}

export function buildInboundAddress(aliasToken: string, domain?: string): string {
  if (!isValidAliasToken(aliasToken)) {
    throw new Error("Invalid inbound alias token.");
  }
  const cleanDomain = cleanInboundDomain(domain);
  if (!cleanDomain) return `${aliasToken}@inbound.resend.app`;
  return `${aliasToken}@${cleanDomain}`;
}

export function verifyResendWebhookSignature(
  rawBody: string,
  svixHeaders: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  options: { nowSeconds?: number; toleranceSeconds?: number } = {}
): boolean {
  const { id, timestamp, signature } = svixHeaders;
  if (!id || !timestamp || !signature || !secret) return false;
  if (!/^\d+$/.test(timestamp)) return false;

  const ts = Number(timestamp);
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? 300;
  if (Math.abs(now - ts) > tolerance) return false;

  const secretPart = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  let secretBytes: Buffer;
  try {
    secretBytes = Buffer.from(secretPart, "base64");
    if (secretBytes.length === 0) return false;
  } catch {
    return false;
  }

  const signedContent = `${id}.${timestamp}.${rawBody}`;
  const expected = createHmac("sha256", secretBytes)
    .update(signedContent, "utf8")
    .digest();

  const candidates = signature
    .split(" ")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .map((part) => part.slice(3));

  for (const cand of candidates) {
    try {
      const actual = Buffer.from(cand, "base64");
      if (actual.length === expected.length && timingSafeEqual(actual, expected)) {
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

function parseEncryptionKey(hexKey: string): Buffer {
  if (typeof hexKey !== "string" || !/^[a-f0-9]{64}$/i.test(hexKey.trim())) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be a 64-character hex string (32 bytes).");
  }
  return Buffer.from(hexKey.trim(), "hex");
}

/**
 * Encrypts sensitive secrets (e.g. OAuth refresh tokens) using AES-256-GCM.
 * Format: v1:<ivHex>:<authTagHex>:<ciphertextHex>
 */
export function encryptSecret(plaintext: string, hexKey: string): string {
  if (!plaintext) throw new Error("Cannot encrypt empty secret.");
  const key = parseEncryptionKey(hexKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(encoded: string, hexKey: string): string {
  const parts = String(encoded || "").split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted secret format.");
  }
  const key = parseEncryptionKey(hexKey);
  const iv = Buffer.from(parts[1], "hex");
  const tag = Buffer.from(parts[2], "hex");
  const ciphertext = Buffer.from(parts[3], "hex");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

/**
 * Signs a short-lived JSON payload (used for OAuth state & HttpOnly finalize cookie).
 */
export function signSealedPayload(payload: Record<string, unknown>, secret: string): string {
  if (!secret) throw new Error("Signing secret is required.");
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(data, "utf8").digest("base64url");
  return `${data}.${sig}`;
}

export function verifySealedPayload<T extends { exp?: number }>(
  token: string | null | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): T | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = createHmac("sha256", secret).update(data, "utf8").digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as T;
    if (typeof parsed.exp === "number" && nowSeconds > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
