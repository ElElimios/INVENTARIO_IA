import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  createSetup2FAToken,
  getCookieSecurityOptions,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  SETUP_2FA_COOKIE_NAME,
  SETUP_2FA_TTL_SECONDS,
  verifySetup2FAToken,
} from "@/lib/auth-session";
import { getClientMeta } from "@/lib/request-auth";
import {
  appendActivityLog,
  countUsers,
  createUserRecord,
} from "@/lib/server-auth-store";
import {
  buildOtpAuthUri,
  generateQrDataUrl,
  generateTotpSecret,
  hashPassword,
  verifyTotpCode,
} from "@/lib/totp";

export async function POST(req: NextRequest) {
  try {
    const totalUsers = await countUsers();
    if (totalUsers > 0) {
      return NextResponse.json(
        { error: "La configuración inicial de administrador ya fue completada." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "init");
    const { ip, userAgent } = getClientMeta(req);

    if (action === "init") {
      const username = String(body.username ?? "").trim().toLowerCase();
      const displayName = String(body.displayName ?? "").trim();
      const password = String(body.password ?? "");

      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        return NextResponse.json(
          {
            error:
              "El usuario debe tener entre 3 y 32 caracteres (solo letras, números, punto, guion o guion bajo).",
          },
          { status: 400 }
        );
      }
      if (!displayName) {
        return NextResponse.json(
          { error: "El nombre visible del administrador es obligatorio." },
          { status: 400 }
        );
      }
      if (password.length < 8) {
        return NextResponse.json(
          { error: "La contraseña debe tener al menos 8 caracteres." },
          { status: 400 }
        );
      }

      const totpSecret = generateTotpSecret();
      const otpauthUri = buildOtpAuthUri(username, totpSecret);
      const qrDataUrl = await generateQrDataUrl(otpauthUri);
      const passwordHash = hashPassword(password);

      const setupToken = await createSetup2FAToken({
        username,
        displayName,
        passwordHash,
        totpSecret,
      });

      const res = NextResponse.json({
        step: "confirm_2fa",
        username,
        displayName,
        qrDataUrl,
        manualSecret: totpSecret,
      });

      res.cookies.set(
        SETUP_2FA_COOKIE_NAME,
        setupToken,
        getCookieSecurityOptions(SETUP_2FA_TTL_SECONDS)
      );
      return res;
    }

    if (action === "confirm") {
      const code = String(body.code ?? "");
      const cookieStore = await cookies();
      const setupToken = cookieStore.get(SETUP_2FA_COOKIE_NAME)?.value;
      const setupData = await verifySetup2FAToken(setupToken);

      if (!setupData) {
        return NextResponse.json(
          { error: "La sesión de configuración expiró. Vuelve a generar el QR." },
          { status: 401 }
        );
      }

      if (!verifyTotpCode(setupData.totpSecret, code)) {
        return NextResponse.json(
          { error: "El código de Google Authenticator es incorrecto o ya expiró." },
          { status: 401 }
        );
      }

      const created = await createUserRecord({
        username: setupData.username,
        display_name: setupData.displayName,
        role: "admin",
        password_hash: setupData.passwordHash,
        totp_secret: setupData.totpSecret,
        totp_enabled: true,
        created_by: "Configuración inicial",
      });

      await appendActivityLog({
        user_id: created.id,
        username: created.username,
        display_name: created.display_name,
        user_role: created.role,
        action: "auth_setup",
        entity_type: "auth",
        details: "Configuración inicial de administrador con Google Authenticator 2FA",
        ip_address: ip,
        user_agent: userAgent,
      });

      const sessionToken = await createSessionToken({
        id: created.id,
        username: created.username,
        displayName: created.display_name,
        role: created.role,
      });

      const res = NextResponse.json({
        authenticated: true,
        user: {
          id: created.id,
          username: created.username,
          displayName: created.display_name,
          role: created.role,
        },
      });
      res.cookies.delete(SETUP_2FA_COOKIE_NAME);
      res.cookies.set(
        SESSION_COOKIE_NAME,
        sessionToken,
        getCookieSecurityOptions(SESSION_TTL_SECONDS)
      );
      return res;
    }

    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo completar la configuración.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
