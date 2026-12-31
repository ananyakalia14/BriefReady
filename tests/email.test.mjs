import { test } from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { classifyClientRequest, prepareQuestionnaireEmail, evaluateSendingPolicy } from "../lib/questionnaire.mjs";

// Mirrors lib/crypto.ts logic for zero-build Node test runner execution
function generateAliasToken(bytes = 20) {
  if (!Number.isInteger(bytes) || bytes < 16 || bytes > 32) {
    throw new Error("Alias token byte length must be between 16 and 32.");
  }
  return randomBytes(bytes).toString("hex");
}

function isValidAliasToken(token) {
  return typeof token === "string" && /^[a-f0-9]{32,64}$/.test(token);
}

function isValidEmail(email) {
  return (
    typeof email === "string" &&
    email.trim().length >= 3 &&
    email.trim().length <= 254 &&
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
  );
}

function extractBareEmail(raw) {
  const s = String(raw || "").trim();
  const angled = s.match(/<([^>]+)>/);
  return (angled ? angled[1] : s).trim().toLowerCase();
}

function extractAliasFromRecipients(recipients, expectedDomain) {
  const domainFilter = expectedDomain?.trim().toLowerCase() || "";
  for (const raw of recipients) {
    const address = extractBareEmail(raw);
    const atIdx = address.lastIndexOf("@");
    if (atIdx <= 0) continue;
    const local = address.slice(0, atIdx);
    const domain = address.slice(atIdx + 1);
    if (domainFilter && domain !== domainFilter) continue;
    if (isValidAliasToken(local)) return { token: local, address };
  }
  return null;
}

function verifyResendWebhookSignature(rawBody, svixHeaders, secret, options = {}) {
  const { id, timestamp, signature } = svixHeaders;
  if (!id || !timestamp || !signature || !secret) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  const ts = Number(timestamp);
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? 300;
  if (Math.abs(now - ts) > tolerance) return false;
  const secretBytes = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  if (!secretBytes.length) return false;
  const expected = createHmac("sha256", secretBytes)
    .update(`${id}.${timestamp}.${rawBody}`, "utf8")
    .digest();
  const candidates = signature
    .split(" ")
    .map((p) => p.trim())
    .filter((p) => p.startsWith("v1,"))
    .map((p) => p.slice(3));
  for (const cand of candidates) {
    const actual = Buffer.from(cand, "base64");
    if (actual.length === expected.length && timingSafeEqual(actual, expected)) return true;
  }
  return false;
}

test("inbound alias tokens are unique, opaque, hex, and >=32 chars", () => {
  const seen = new Set();
  for (let i = 0; i < 50; i++) {
    const tok = generateAliasToken(20);
    assert.equal(tok.length, 40);
    assert.equal(isValidAliasToken(tok), true);
    assert.equal(seen.has(tok), false);
    seen.add(tok);
  }
});

test("alias token validation rejects PII, short tokens, and injection strings", () => {
  assert.equal(isValidAliasToken("ananya-clienta"), false);
  assert.equal(isValidAliasToken("abc123"), false);
  assert.equal(isValidAliasToken("a".repeat(32) + "; DROP TABLE br_clients;"), false);
  assert.equal(isValidAliasToken("a".repeat(32)), true);
  assert.equal(isValidAliasToken("f".repeat(64)), true);
});

test("email validation enforces clean address syntax", () => {
  assert.equal(isValidEmail("client@example.com"), true);
  assert.equal(isValidEmail("invalid"), false);
  assert.equal(isValidEmail("a@b"), false);
  assert.equal(isValidEmail("has space@example.com"), false);
});

test("extractAliasFromRecipients handles display names and enforces domain filter", () => {
  const tok = "a".repeat(40);
  const found = extractAliasFromRecipients(
    ["Client Support <" + tok + "@demo.resend.app>"],
    "demo.resend.app"
  );
  assert.deepEqual(found, { token: tok, address: `${tok}@demo.resend.app` });
  assert.equal(extractAliasFromRecipients([`${tok}@wrong.example.com`], "demo.resend.app"), null);
  assert.equal(extractAliasFromRecipients(["ananya@demo.resend.app"], "demo.resend.app"), null);
});

test("Svix webhook signature verification accepts valid sigs and rejects tampering/replays", () => {
  const rawSecret = randomBytes(24).toString("base64");
  const secret = `whsec_${rawSecret}`;
  const body = JSON.stringify({ type: "email.received", data: { email_id: "e1" } });
  const id = "msg_123";
  const now = 1700000000;
  const ts = String(now);
  const sig = createHmac("sha256", Buffer.from(rawSecret, "base64"))
    .update(`${id}.${ts}.${body}`, "utf8")
    .digest("base64");

  assert.equal(
    verifyResendWebhookSignature(body, { id, timestamp: ts, signature: `v1,${sig}` }, secret, { nowSeconds: now }),
    true
  );
  // Multi-signature header (secret rotation)
  assert.equal(
    verifyResendWebhookSignature(body, { id, timestamp: ts, signature: `v1,bad== v1,${sig}` }, secret, { nowSeconds: now }),
    true
  );
  // Tampered body
  assert.equal(
    verifyResendWebhookSignature(body + " ", { id, timestamp: ts, signature: `v1,${sig}` }, secret, { nowSeconds: now }),
    false
  );
  // Stale timestamp (> 5 min)
  assert.equal(
    verifyResendWebhookSignature(body, { id, timestamp: ts, signature: `v1,${sig}` }, secret, { nowSeconds: now + 600 }),
    false
  );
  // Wrong secret
  assert.equal(
    verifyResendWebhookSignature(body, { id, timestamp: ts, signature: `v1,${sig}` }, `whsec_${randomBytes(24).toString("base64")}`, { nowSeconds: now }),
    false
  );
});

function encryptSecret(plaintext, hexKey) {
  const key = Buffer.from(hexKey, "hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSecret(encoded, hexKey) {
  const parts = String(encoded || "").split(":");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("Invalid format");
  const key = Buffer.from(hexKey, "hex");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(parts[1], "hex"));
  decipher.setAuthTag(Buffer.from(parts[2], "hex"));
  return Buffer.concat([decipher.update(Buffer.from(parts[3], "hex")), decipher.final()]).toString("utf8");
}

function signSealedPayload(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(data, "utf8").digest("base64url");
  return `${data}.${sig}`;
}

function verifySealedPayload(token, secret, nowSeconds) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const expected = createHmac("sha256", secret).update(parts[0], "utf8").digest("base64url");
  const a = Buffer.from(parts[1], "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const parsed = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  if (typeof parsed.exp === "number" && nowSeconds > parsed.exp) return null;
  return parsed;
}

test("AES-256-GCM token encryption round-trips and rejects tampering or wrong keys", () => {
  const key = randomBytes(32).toString("hex");
  const otherKey = randomBytes(32).toString("hex");
  const enc = encryptSecret("1//0gTEST_REFRESH_TOKEN", key);
  assert.ok(enc.startsWith("v1:"));
  assert.equal(decryptSecret(enc, key), "1//0gTEST_REFRESH_TOKEN");
  assert.throws(() => decryptSecret(enc, otherKey));
  assert.throws(() => decryptSecret(enc.slice(0, -2) + "ff", key));
});

test("OAuth sealed state verifies signature, userId binding, and expiration", () => {
  const secret = randomBytes(32).toString("hex");
  const now = 1700000000;
  const tok = signSealedPayload({ userId: "u-ananya", nonce: "n1", exp: now + 600 }, secret);
  assert.deepEqual(verifySealedPayload(tok, secret, now), { userId: "u-ananya", nonce: "n1", exp: now + 600 });
  assert.equal(verifySealedPayload(tok, secret, now + 601), null);
  assert.equal(verifySealedPayload(tok + "x", secret, now), null);
  assert.equal(verifySealedPayload(tok, "wrong-secret", now), null);
});

function sanitizeHeaderValue(value) {
  return String(value || "").replace(/[\r\n]+/g, " ").trim();
}

function encodeMimeSubject(subject) {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function buildRawMimeEmail(input) {
  const headerLines = [
    `From: ${sanitizeHeaderValue(input.from)}`,
    `To: ${sanitizeHeaderValue(input.to)}`,
    `Reply-To: ${sanitizeHeaderValue(input.replyTo)}`,
    `Subject: ${encodeMimeSubject(input.subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
  ];
  if (input.inReplyTo) headerLines.push(`In-Reply-To: ${sanitizeHeaderValue(input.inReplyTo)}`);
  const refs = input.references ? sanitizeHeaderValue(input.references) : input.inReplyTo ? sanitizeHeaderValue(input.inReplyTo) : "";
  if (refs) headerLines.push(`References: ${refs}`);
  const encodedBody = Buffer.from(String(input.bodyText || ""), "utf8").toString("base64");
  const mime = `${headerLines.join("\r\n")}\r\n\r\n${encodedBody}\r\n`;
  return { mime, base64url: Buffer.from(mime, "utf8").toString("base64url") };
}

test("RFC 2822 MIME builder sets From/To/Reply-To, threading headers, and strips CRLF injection", () => {
  const alias = `${"a".repeat(40)}@demo.resend.app`;
  const { mime, base64url } = buildRawMimeEmail({
    from: "ananya@gmail.com",
    to: "client@example.com",
    replyTo: alias,
    subject: "Re: Presentation — ₹0 Plan\r\nBcc: evil@attacker.com",
    bodyText: "Hello! Please review the questions.",
    inReplyTo: "<msg-1@example.com>",
    references: "<msg-0@example.com> <msg-1@example.com>",
  });
  assert.ok(mime.includes("From: ananya@gmail.com\r\n"));
  assert.ok(mime.includes("To: client@example.com\r\n"));
  assert.ok(mime.includes(`Reply-To: ${alias}\r\n`));
  assert.ok(mime.includes("In-Reply-To: <msg-1@example.com>\r\n"));
  assert.ok(mime.includes("References: <msg-0@example.com> <msg-1@example.com>\r\n"));
  // Must NOT inject a real Bcc header line
  assert.equal(/\r\nBcc:/i.test(mime), false);
  // Non-ASCII subject must use RFC 2047 UTF-8 encoding
  assert.ok(mime.includes("Subject: =?UTF-8?B?"));
  // Valid base64url round-trip
  assert.equal(Buffer.from(base64url, "base64url").toString("utf8"), mime);
});

test("questionnaire classifier selects correct templates and detects spam", () => {
  assert.equal(classifyClientRequest("New website redesign", "We need a new project proposal.").templateKey, "new_project");
  assert.equal(classifyClientRequest("Pitch deck tweaks", "Please update slide 4 and slide 7 in PPT.").templateKey, "presentation_modification");
  assert.equal(classifyClientRequest("Homepage bug", "Fix the responsive menu page.").templateKey, "website_change");
  assert.equal(classifyClientRequest("Double your bitcoin!", "Guaranteed crypto investment returns").isSpam, true);
});

test("prepareQuestionnaireEmail produces tailored questions without fabricating details", () => {
  const result = prepareQuestionnaireEmail({
    clientName: "Priya",
    subject: "Presentation Modifications",
    bodyText: "Please update our pitch deck quickly.",
  });
  assert.equal(result.templateKey, "presentation_modification");
  assert.ok(result.questions.length >= 4 && result.questions.length <= 6);
  assert.ok(result.bodyText.includes("Hi Priya,"));
  assert.ok(result.bodyText.includes("slide"));
  assert.ok(result.subject.startsWith("Re: "));
});

test("sending policy enforces approval default, duplicate block, spam block, and auto mode", () => {
  const normalClass = { kind: "new_project", isSpam: false };
  const spamClass = { kind: "spam", isSpam: true };

  // Default approval mode never sends before approval
  assert.equal(
    evaluateSendingPolicy({
      settings: { auto_generate_questionnaire: true, auto_send_enabled: false, require_approval: true },
      classification: normalClass,
    }).action,
    "await_approval"
  );
  // Spam blocked even when auto-send is ON
  assert.equal(
    evaluateSendingPolicy({
      settings: { auto_generate_questionnaire: true, auto_send_enabled: true, require_approval: false },
      classification: spamClass,
    }).action,
    "skip"
  );
  // Duplicate blocked
  assert.equal(
    evaluateSendingPolicy({
      settings: { auto_generate_questionnaire: true, auto_send_enabled: true, require_approval: false },
      classification: normalClass,
      alreadySentForMessage: true,
    }).action,
    "skip"
  );
  // Ambiguous ownership blocked
  assert.equal(
    evaluateSendingPolicy({
      settings: { auto_generate_questionnaire: true, auto_send_enabled: true, require_approval: false },
      classification: normalClass,
      ownerVerified: false,
    }).action,
    "skip"
  );
  // Automatic mode sends only when enabled, approval off, non-spam, non-duplicate, owner verified
  assert.equal(
    evaluateSendingPolicy({
      settings: { auto_generate_questionnaire: true, auto_send_enabled: true, require_approval: false },
      classification: normalClass,
    }).action,
    "send_auto"
  );
});

function normalizeSubjectKey(subject) {
  return String(subject || "")
    .replace(/^(?:\s*(?:re|fwd|fw)\s*:\s*)+/i, "")
    .trim()
    .toLowerCase();
}

test("Gmail subject normalization collapses Re:/Fwd: prefixes for thread matching", () => {
  assert.equal(normalizeSubjectKey("Re: Fwd: Presentation Modifications"), "presentation modifications");
  assert.equal(normalizeSubjectKey("RE: Project Quote"), "project quote");
  assert.equal(normalizeSubjectKey("New Website"), "new website");
});

test("Gmail base64url body decoding preserves UTF-8 content", () => {
  const original = "Hi Raj — please update the ₹50,000 proposal!";
  const b64 = Buffer.from(original, "utf8").toString("base64url");
  assert.equal(Buffer.from(b64, "base64url").toString("utf8"), original);
});

function cleanInboundDomain(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "";
  const atIdx = s.lastIndexOf("@");
  return (atIdx >= 0 ? s.slice(atIdx + 1) : s).trim();
}

test("cleanInboundDomain strips accidental <anything>@ prefix from RESEND_INBOUND_DOMAIN", () => {
  assert.equal(cleanInboundDomain("<anything>@mouvuso.resend.app"), "mouvuso.resend.app");
  assert.equal(cleanInboundDomain("mouvuso.resend.app"), "mouvuso.resend.app");
  assert.equal(cleanInboundDomain("  demo.resend.app  "), "demo.resend.app");
});
