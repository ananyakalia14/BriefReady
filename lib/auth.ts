import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { configured, serverDb } from "./supabase";

export type AuthSuccess = {
  db: SupabaseClient;
  user: User;
  token: string;
};

export type AuthFailure = {
  error: NextResponse;
};

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

/**
 * Verifies the Bearer JWT with Supabase Auth and returns a user-scoped DB client.
 * Never trusts any user ID supplied in request bodies, query params, or headers.
 */
export async function requireUser(req: NextRequest): Promise<AuthSuccess | AuthFailure> {
  if (!configured) {
    return {
      error: NextResponse.json(
        { error: "Database configuration required." },
        { status: 503 }
      ),
    };
  }
  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  try {
    const db = serverDb(token);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user) {
      return {
        error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      };
    }
    return { db, user, token };
  } catch {
    return {
      error: NextResponse.json({ error: "Authentication unavailable." }, { status: 503 }),
    };
  }
}
