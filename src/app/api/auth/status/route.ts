import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/request-auth";
import { countUsers } from "@/lib/server-auth-store";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";

export async function GET() {
  try {
    const [totalUsers, sessionUser] = await Promise.all([
      countUsers(),
      getSessionUser(),
    ]);

    return NextResponse.json({
      authenticated: sessionUser !== null,
      user: sessionUser,
      needsSetup: totalUsers === 0,
      supabaseConfigured: SUPABASE_CONFIGURED,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error verificando estado de autenticación.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
