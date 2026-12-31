import { NextRequest, NextResponse } from "next/server";
import {
  encryptSecret,
  signSealedPayload,
  verifySealedPayload,
} from "../../../../../lib/crypto";
import {
  exchangeGoogleAuthCode,
  fetchVerifiedGoogleEmail,
  gmailEnvStatus,
} from "../../../../../lib/gmail";

export const runtime = "nodejs";
const NONCE_COOKIE = "br_gmail_oauth_nonce";
const FINALIZE_COOKIE = "br_gmail_oauth_finalize";

function redirectWith(req: NextRequest, status: string) {
  const origin = process.env.APP_ORIGIN || req.nextUrl.origin;
  const target = new URL("/", origin);
  target.searchParams.set("gmail", status);
  const res = NextResponse.redirect(target);
  res.cookies.set(NONCE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/gmail/callback",
    maxAge: 0,
  });
  return res;
}

export async function GET(req: NextRequest) {
  const env = gmailEnvStatus();
  if (!env.configured) {
    return redirectWith(req, "unconfigured");
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWith(req, "cancelled");
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const cookieNonce = req.cookies.get(NONCE_COOKIE)?.value;

  const verified = verifySealedPayload<{ userId: string; nonce: string; exp: number }>(
    state,
    env.encryptionKey
  );
  if (!code || !verified || !cookieNonce || verified.nonce !== cookieNonce) {
    return redirectWith(req, "invalid_state");
  }

  try {
    const tokens = await exchangeGoogleAuthCode({
      code,
      clientId: env.clientId,
      clientSecret: env.clientSecret,
      redirectUri: env.redirectUri,
    });

    if (!tokens.refreshToken) {
      return redirectWith(req, "no_refresh_token");
    }

    const emailAddress = await fetchVerifiedGoogleEmail(tokens.accessToken);
    const encryptedRefreshToken = encryptSecret(tokens.refreshToken, env.encryptionKey);

    // Seal encrypted token in a short-lived HttpOnly cookie bound strictly to verified.userId.
    // The finalize POST verifies the caller's live Supabase JWT matches userId before writing to DB.
    const finalizePayload = signSealedPayload(
      {
        userId: verified.userId,
        email: emailAddress,
        enc: encryptedRefreshToken,
        exp: Math.floor(Date.now() / 1000) + 120,
      },
      env.encryptionKey
    );

    const res = redirectWith(req, "pending");
    res.cookies.set(FINALIZE_COOKIE, finalizePayload, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/integrations/gmail/finalize",
      maxAge: 120,
    });
    return res;
  } catch {
    return redirectWith(req, "failed");
  }
}
