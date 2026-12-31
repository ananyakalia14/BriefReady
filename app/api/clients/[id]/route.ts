import { NextRequest, NextResponse } from "next/server";
import { isUuid, requireUser } from "../../../../lib/auth";
import { isValidEmail } from "../../../../lib/crypto";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Client not found." }, { status: 404, headers });
  }

  const { data, error } = await auth.db
    .from("br_clients")
    .select("id,owner_id,name,email,created_at")
    .eq("id", id)
    .eq("owner_id", auth.user.id)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "Client not found." }, { status: 404, headers });
  }
  return NextResponse.json({ client: data }, { headers });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Client not found." }, { status: 404, headers });
  }

  try {
    const body = await req.json();
    const updates: Record<string, string> = {};
    if (body?.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > 160) {
        return NextResponse.json({ error: "Invalid client name." }, { status: 400, headers });
      }
      updates.name = name;
    }
    if (body?.email !== undefined) {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!isValidEmail(email)) {
        return NextResponse.json({ error: "Invalid client email." }, { status: 400, headers });
      }
      updates.email = email;
    }
    if (!Object.keys(updates).length) {
      return NextResponse.json({ error: "No valid fields provided." }, { status: 400, headers });
    }

    const { data, error } = await auth.db
      .from("br_clients")
      .update(updates)
      .eq("id", id)
      .eq("owner_id", auth.user.id)
      .select("id,owner_id,name,email,created_at")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "A client with this email already exists." }, { status: 409, headers });
      }
      return NextResponse.json({ error: "Could not update client." }, { status: 500, headers });
    }
    if (!data) {
      return NextResponse.json({ error: "Client not found." }, { status: 404, headers });
    }
    return NextResponse.json({ client: data }, { headers });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400, headers });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Client not found." }, { status: 404, headers });
  }

  const { data, error } = await auth.db
    .from("br_clients")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not delete client." }, { status: 500, headers });
  }
  if (!data) {
    return NextResponse.json({ error: "Client not found." }, { status: 404, headers });
  }
  return NextResponse.json({ deleted: true }, { headers });
}
