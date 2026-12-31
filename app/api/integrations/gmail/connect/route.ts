import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "../../../../../lib/auth";
import { signSealedPayload } from "../../../../../lib/crypto";
import { buildGoogleAuthUrl, gmailEnvStatus } from "../../../../../lib/gmail";

export const runtime = "nodejs";
const NONCE_COOKIE = "br_gmail_oauth_nonce";

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;

  const env = gmailEnvStatus();
  if (!env.configured) {
    return NextResponse.json(
      {
        error:
          "Gmail OAuth is not configured on the server. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, and 64-hex TOKEN_ENCRYPTION_KEY.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const nonce = randomBytes(16).toString("hex");
  const exp = Math.floor(Date.now() / 1000) + 600; // 10 min TTL
  const state = signSealedPayload(
    { userId: auth.user.id, nonce, exp },
    env.encryptionKey
  );

  const url = buildGoogleAuthUrl({
    clientId: env.clientId,
    redirectUri: env.redirectUri,
    state,
  });

  const res = NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(NONCE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/gmail/callback",
    maxAge: 600,
  });
  return res;
}
