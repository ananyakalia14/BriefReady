import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "../../../lib/auth";
import { isValidEmail } from "../../../lib/crypto";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { db, user } = auth;

  const { data, error } = await db
    .from("br_clients")
    .select("id,owner_id,name,email,created_at")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Could not load clients." }, { status: 500, headers });
  }
  return NextResponse.json({ clients: data || [] }, { headers });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { db, user } = auth;

  try {
    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!name || name.length > 160) {
      return NextResponse.json({ error: "Enter a client name (1–160 characters)." }, { status: 400, headers });
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Enter a valid client email address." }, { status: 400, headers });
    }

    // Never trust owner_id/user_id from the request body
    const { data, error } = await db
      .from("br_clients")
      .insert({ owner_id: user.id, name, email })
      .select("id,owner_id,name,email,created_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "A client with this email already exists." }, { status: 409, headers });
      }
      return NextResponse.json({ error: "Could not create client." }, { status: 500, headers });
    }
    return NextResponse.json({ client: data }, { status: 201, headers });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400, headers });
  }
}
