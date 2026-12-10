import { type NextRequest, NextResponse } from "next/server";
import {
  PENDING_2FA_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SETUP_2FA_COOKIE_NAME,
} from "@/lib/auth-session";
import { getClientMeta, getSessionUser } from "@/lib/request-auth";
import { appendActivityLog } from "@/lib/server-auth-store";

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  const { ip, userAgent } = getClientMeta(req);

  if (sessionUser) {
    await appendActivityLog({
      user_id: sessionUser.id,
      username: sessionUser.username,
      display_name: sessionUser.displayName,
      user_role: sessionUser.role,
      action: "auth_logout",
      entity_type: "auth",
      details: "Cierre de sesión manual",
      ip_address: ip,
      user_agent: userAgent,
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  res.cookies.delete(PENDING_2FA_COOKIE_NAME);
  res.cookies.delete(SETUP_2FA_COOKIE_NAME);
  return res;
}
