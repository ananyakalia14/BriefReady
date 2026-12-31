import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "../../../../../lib/auth";
import { decryptSecret } from "../../../../../lib/crypto";
import { gmailEnvStatus, revokeGoogleToken } from "../../../../../lib/gmail";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;

  const env = gmailEnvStatus();

  // Best-effort token revocation with Google
  if (env.encryptionReady) {
    try {
      const { data: tok } = await auth.db.rpc("br_get_gmail_token");
      const enc = (tok as { encrypted_refresh_token?: string } | null)?.encrypted_refresh_token;
      if (enc && enc.startsWith("v1:")) {
        const refreshToken = decryptSecret(enc, env.encryptionKey);
        await revokeGoogleToken(refreshToken);
      }
    } catch {
      // Proceed to mark disconnected locally regardless
    }
  }

  const { error } = await auth.db.rpc("br_mark_gmail_status", {
    p_status: "disconnected",
  });
  if (error) {
    return NextResponse.json({ error: "Could not disconnect Gmail." }, { status: 500, headers });
  }

  return NextResponse.json({ disconnected: true }, { headers });
}
