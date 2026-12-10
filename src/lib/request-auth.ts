import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth-session";
import { findUserById } from "@/lib/server-auth-store";
import type { SessionUser } from "@/types/auth";

export function getClientMeta(req: NextRequest) {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const ip =
    forwarded.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "";
  const userAgent = (req.headers.get("user-agent") || "").slice(0, 180);
  return { ip, userAgent };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return null;

  // Verifica que el usuario siga activo y conserve su rol actual en la BD
  try {
    const dbUser = await findUserById(session.id);
    if (!dbUser || !dbUser.is_active) {
      return null;
    }
    return {
      id: dbUser.id,
      username: dbUser.username,
      displayName: dbUser.display_name,
      role: dbUser.role,
    };
  } catch {
    return session;
  }
}
