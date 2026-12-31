import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "../../../../lib/auth";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

const ALLOWED_TEMPLATES = new Set([
  "new_project",
  "presentation_modification",
  "website_change",
  "scope_clarification",
  "content_revision",
]);

const DEFAULT_SETTINGS = {
  auto_generate_questionnaire: true,
  auto_send_enabled: false,
  require_approval: true,
  default_template: "new_project",
  response_delay_minutes: 0,
};

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;

  const { data, error } = await auth.db
    .from("br_automation_settings")
    .select("owner_id,auto_generate_questionnaire,auto_send_enabled,require_approval,default_template,response_delay_minutes,updated_at")
    .eq("owner_id", auth.user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not load automation settings." }, { status: 500, headers });
  }

  return NextResponse.json(
    { settings: data || { owner_id: auth.user.id, ...DEFAULT_SETTINGS, updated_at: null } },
    { headers }
  );
}

export async function PUT(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;

  try {
    const body = await req.json();
    const auto_generate_questionnaire = Boolean(body?.auto_generate_questionnaire ?? true);
    const auto_send_enabled = Boolean(body?.auto_send_enabled ?? false);
    const require_approval = Boolean(body?.require_approval ?? true);
    const default_template = String(body?.default_template || "new_project");
    const response_delay_minutes = Number(body?.response_delay_minutes ?? 0);

    if (!ALLOWED_TEMPLATES.has(default_template)) {
      return NextResponse.json({ error: "Invalid default questionnaire template." }, { status: 400, headers });
    }
    if (!Number.isInteger(response_delay_minutes) || response_delay_minutes < 0 || response_delay_minutes > 1440) {
      return NextResponse.json({ error: "Delay must be an integer between 0 and 1440 minutes." }, { status: 400, headers });
    }

    const { data, error } = await auth.db
      .from("br_automation_settings")
      .upsert(
        {
          owner_id: auth.user.id,
          auto_generate_questionnaire,
          auto_send_enabled,
          require_approval,
          default_template,
          response_delay_minutes,
        },
        { onConflict: "owner_id" }
      )
      .select("owner_id,auto_generate_questionnaire,auto_send_enabled,require_approval,default_template,response_delay_minutes,updated_at")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Could not save automation settings." }, { status: 500, headers });
    }

    return NextResponse.json({ settings: data }, { headers });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400, headers });
  }
}
