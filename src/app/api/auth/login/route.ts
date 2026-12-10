import { type NextRequest, NextResponse } from "next/server";
import {
  createPending2FAToken,
  getCookieSecurityOptions,
  PENDING_2FA_COOKIE_NAME,
  PENDING_2FA_TTL_SECONDS,
} from "@/lib/auth-session";
import { getClientMeta } from "@/lib/request-auth";
import { appendActivityLog, findUserByUsername } from "@/lib/server-auth-store";
import {
  buildOtpAuthUri,
  generateQrDataUrl,
  verifyPassword,
} from "@/lib/totp";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const { ip, userAgent } = getClientMeta(req);

    if (!username || !password) {
      return NextResponse.json(
        { error: "Ingresa tu usuario y contraseña." },
        { status: 400 }
      );
    }

    const user = await findUserByUsername(username);
    if (!user) {
      await appendActivityLog({
        user_id: null,
        username,
        display_name: username,
        user_role: "unknown",
        action: "auth_login_failed",
        entity_type: "auth",
        details: `Intento de acceso con usuario inexistente ("${username}")`,
        ip_address: ip,
        user_agent: userAgent,
      });
      return NextResponse.json(
        { error: "Usuario o contraseña incorrectos." },
        { status: 401 }
      );
    }

    if (!user.is_active) {
      await appendActivityLog({
        user_id: user.id,
        username: user.username,
        display_name: user.display_name,
        user_role: user.role,
        action: "auth_login_failed",
        entity_type: "auth",
        details: "Intento de acceso con cuenta desactivada",
        ip_address: ip,
        user_agent: userAgent,
      });
      return NextResponse.json(
        { error: "Esta cuenta está desactivada. Contacta al administrador." },
        { status: 403 }
      );
    }

    if (!verifyPassword(password, user.password_hash)) {
      await appendActivityLog({
        user_id: user.id,
        username: user.username,
        display_name: user.display_name,
        user_role: user.role,
        action: "auth_login_failed",
        entity_type: "auth",
        details: "Contraseña incorrecta en inicio de sesión",
        ip_address: ip,
        user_agent: userAgent,
      });
      return NextResponse.json(
        { error: "Usuario o contraseña incorrectos." },
        { status: 401 }
      );
    }

    const pendingToken = await createPending2FAToken(user.id, user.username);

    if (!user.totp_enabled) {
      const otpauthUri = buildOtpAuthUri(user.username, user.totp_secret);
      const qrDataUrl = await generateQrDataUrl(otpauthUri);

      const res = NextResponse.json({
        step: "enroll_2fa",
        username: user.username,
        displayName: user.display_name,
        qrDataUrl,
        manualSecret: user.totp_secret,
      });
      res.cookies.set(
        PENDING_2FA_COOKIE_NAME,
        pendingToken,
        getCookieSecurityOptions(PENDING_2FA_TTL_SECONDS)
      );
      return res;
    }

    const res = NextResponse.json({
      step: "verify_2fa",
      username: user.username,
      displayName: user.display_name,
    });
    res.cookies.set(
      PENDING_2FA_COOKIE_NAME,
      pendingToken,
      getCookieSecurityOptions(PENDING_2FA_TTL_SECONDS)
    );
    return res;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al iniciar sesión.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
