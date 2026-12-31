import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "../../../../../lib/auth";
import { cleanInboundDomain } from "../../../../../lib/crypto";
import { gmailEnvStatus } from "../../../../../lib/gmail";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;

  const env = gmailEnvStatus();

  // Never select encrypted_refresh_token
  const { data, error } = await auth.db
    .from("br_email_accounts")
    .select("id,owner_id,provider,email_address,connection_status,last_synced_at,created_at,updated_at")
    .eq("owner_id", auth.user.id)
    .eq("provider", "gmail")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not load Gmail status." }, { status: 500, headers });
  }

  return NextResponse.json(
    {
      configured: env.configured,
      account: data || null,
      inboundDomainConfigured: Boolean(cleanInboundDomain(process.env.RESEND_INBOUND_DOMAIN)),
      inboundDomain: cleanInboundDomain(process.env.RESEND_INBOUND_DOMAIN) || null,
      webhookConfigured: Boolean(process.env.RESEND_WEBHOOK_SECRET),
    },
    { headers }
  );
}
