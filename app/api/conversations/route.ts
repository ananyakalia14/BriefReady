import { NextRequest, NextResponse } from "next/server";
import { isUuid, requireUser } from "../../../lib/auth";
import { generateAliasToken } from "../../../lib/crypto";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { db, user } = auth;

  const { data, error } = await db
    .from("br_conversations")
    .select("id,owner_id,client_id,project_id,subject,inbound_alias_token,status,last_message_at,created_at,br_clients(id,name,email)")
    .eq("owner_id", user.id)
    .order("last_message_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Could not load conversations." }, { status: 500, headers });
  }
  return NextResponse.json({ conversations: data || [] }, { headers });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { db, user } = auth;

  try {
    const body = await req.json();
    const clientId = body?.client_id;
    const projectId = body?.project_id ?? null;
    const subject = typeof body?.subject === "string" ? body.subject.trim() : "";

    if (!isUuid(clientId)) {
      return NextResponse.json({ error: "Valid client_id is required." }, { status: 400, headers });
    }
    if (projectId !== null && !isUuid(projectId)) {
      return NextResponse.json({ error: "Invalid project_id." }, { status: 400, headers });
    }
    if (!subject || subject.length > 240) {
      return NextResponse.json({ error: "Enter a subject (1–240 characters)." }, { status: 400, headers });
    }

    // Verify client belongs to authenticated owner (non-disclosing 404 otherwise)
    const { data: client } = await db
      .from("br_clients")
      .select("id")
      .eq("id", clientId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (!client) {
      return NextResponse.json({ error: "Client not found." }, { status: 404, headers });
    }

    if (projectId) {
      const { data: proj } = await db
        .from("br_projects")
        .select("id")
        .eq("id", projectId)
        .eq("owner_id", user.id)
        .maybeSingle();
      if (!proj) {
        return NextResponse.json({ error: "Project not found." }, { status: 404, headers });
      }
    }

    const inbound_alias_token = generateAliasToken(20);
    const { data, error } = await db
      .from("br_conversations")
      .insert({
        owner_id: user.id,
        client_id: clientId,
        project_id: projectId,
        subject,
        inbound_alias_token,
        status: "new_inquiry",
      })
      .select("id,owner_id,client_id,project_id,subject,inbound_alias_token,status,last_message_at,created_at")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Could not create conversation." }, { status: 500, headers });
    }
    return NextResponse.json({ conversation: data }, { status: 201, headers });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400, headers });
  }
}
