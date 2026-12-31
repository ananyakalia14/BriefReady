import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "../../../../../lib/auth";
import { verifySealedPayload } from "../../../../../lib/crypto";
import { gmailEnvStatus } from "../../../../../lib/gmail";

export const runtime = "nodejs";
const FINALIZE_COOKIE = "br_gmail_oauth_finalize";
const headers = { "Cache-Control": "no-store" };

function clearCookie(res: NextResponse) {
  res.cookies.set(FINALIZE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/gmail/finalize",
    maxAge: 0,
  });
  return res;
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;

  const env = gmailEnvStatus();
  if (!env.configured) {
    return clearCookie(
      NextResponse.json({ error: "Gmail OAuth is not configured." }, { status: 503, headers })
    );
  }

  const cookie = req.cookies.get(FINALIZE_COOKIE)?.value;
  const sealed = verifySealedPayload<{
    userId: string;
    email: string;
    enc: string;
    exp: number;
  }>(cookie, env.encryptionKey);

  if (!sealed || sealed.userId !== auth.user.id || !sealed.email || !sealed.enc) {
    return clearCookie(
      NextResponse.json(
        { error: "OAuth session expired or does not match the signed-in account." },
        { status: 400, headers }
      )
    );
  }

  const { data, error } = await auth.db.rpc("br_upsert_gmail_account", {
    p_email_address: sealed.email,
    p_encrypted_refresh_token: sealed.enc,
  });

  if (error || !data) {
    return clearCookie(
      NextResponse.json({ error: "Could not save Gmail connection." }, { status: 500, headers })
    );
  }

  return clearCookie(
    NextResponse.json({ connected: true, account: data }, { headers })
  );
}
