import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getCookieSecurityOptions,
  PENDING_2FA_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifyPending2FAToken,
} from "@/lib/auth-session";
import { getClientMeta } from "@/lib/request-auth";
import {
  appendActivityLog,
  findUserById,
  updateUserRecord,
} from "@/lib/server-auth-store";
import { verifyTotpCode } from "@/lib/totp";

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const pendingToken = cookieStore.get(PENDING_2FA_COOKIE_NAME)?.value;
    const pending = await verifyPending2FAToken(pendingToken);

    if (!pending) {
      return NextResponse.json(
        {
          error:
            "Tu verificación de 2FA expiró. Vuelve a ingresar usuario y contraseña.",
        },
        { status: 401 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const code = String(body.code ?? "");
    const { ip, userAgent } = getClientMeta(req);

    const user = await findUserById(pending.userId);
    if (!user || !user.is_active) {
      return NextResponse.json(
        { error: "Usuario no disponible o desactivado." },
        { status: 403 }
      );
    }

    if (!verifyTotpCode(user.totp_secret, code)) {
      await appendActivityLog({
        user_id: user.id,
        username: user.username,
        display_name: user.display_name,
        user_role: user.role,
        action: "auth_login_failed",
        entity_type: "auth",
        details: "Código de Google Authenticator inválido o expirado",
        ip_address: ip,
        user_agent: userAgent,
      });
      return NextResponse.json(
        { error: "Código de Google Authenticator incorrecto o expirado." },
        { status: 401 }
      );
    }

    const isFirstEnrollment = !user.totp_enabled;
    const nowIso = new Date().toISOString();

    await updateUserRecord(user.id, {
      totp_enabled: true,
      last_login_at: nowIso,
    });

    if (isFirstEnrollment) {
      await appendActivityLog({
        user_id: user.id,
        username: user.username,
        display_name: user.display_name,
        user_role: user.role,
        action: "auth_2fa_enrolled",
        entity_type: "auth",
        details: "Vinculación de Google Authenticator completada",
        ip_address: ip,
        user_agent: userAgent,
      });
    }

    await appendActivityLog({
      user_id: user.id,
      username: user.username,
      display_name: user.display_name,
      user_role: user.role,
      action: "auth_login",
      entity_type: "auth",
      details: "Inicio de sesión verificado con Google Authenticator (2FA)",
      ip_address: ip,
      user_agent: userAgent,
    });

    const sessionUser = {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
    };

    const sessionToken = await createSessionToken(sessionUser);
    const res = NextResponse.json({
      authenticated: true,
      user: sessionUser,
    });
    res.cookies.delete(PENDING_2FA_COOKIE_NAME);
    res.cookies.set(
      SESSION_COOKIE_NAME,
      sessionToken,
      getCookieSecurityOptions(SESSION_TTL_SECONDS)
    );
    return res;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al verificar código 2FA.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
