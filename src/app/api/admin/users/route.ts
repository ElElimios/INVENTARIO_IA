import { type NextRequest, NextResponse } from "next/server";
import { getClientMeta, getSessionUser } from "@/lib/request-auth";
import {
  appendActivityLog,
  createUserRecord,
  listUsers,
  toPublicUser,
} from "@/lib/server-auth-store";
import {
  buildOtpAuthUri,
  generateQrDataUrl,
  generateTotpSecret,
  hashPassword,
} from "@/lib/totp";
import type { UserRole } from "@/types/auth";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  if (sessionUser.role !== "admin") {
    return NextResponse.json(
      { error: "Solo el administrador puede gestionar usuarios." },
      { status: 403 }
    );
  }

  try {
    const users = await listUsers();
    return NextResponse.json({ users });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudieron cargar los usuarios.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  if (sessionUser.role !== "admin") {
    return NextResponse.json(
      { error: "Solo el administrador puede crear usuarios." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const username = String(body.username ?? "").trim().toLowerCase();
    const displayName = String(body.displayName ?? "").trim();
    const password = String(body.password ?? "");
    const role: UserRole = body.role === "admin" ? "admin" : "operator";
    const { ip, userAgent } = getClientMeta(req);

    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return NextResponse.json(
        {
          error:
            "El usuario debe tener 3-32 caracteres (letras, números, punto, guion o guion bajo).",
        },
        { status: 400 }
      );
    }
    if (!displayName) {
      return NextResponse.json(
        { error: "El nombre completo es obligatorio." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 6 caracteres." },
        { status: 400 }
      );
    }

    const totpSecret = generateTotpSecret();
    const created = await createUserRecord({
      username,
      display_name: displayName,
      role,
      password_hash: hashPassword(password),
      totp_secret: totpSecret,
      totp_enabled: false,
      created_by: `${sessionUser.displayName} (@${sessionUser.username})`,
    });

    const otpauthUri = buildOtpAuthUri(created.username, totpSecret);
    const qrDataUrl = await generateQrDataUrl(otpauthUri);

    await appendActivityLog({
      user_id: sessionUser.id,
      username: sessionUser.username,
      display_name: sessionUser.displayName,
      user_role: sessionUser.role,
      action: "user_create",
      entity_type: "user",
      details: `Creó usuario "${created.username}" (${created.display_name}, rol: ${created.role})`,
      ip_address: ip,
      user_agent: userAgent,
    });

    return NextResponse.json({
      user: toPublicUser(created),
      qrDataUrl,
      manualSecret: totpSecret,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo crear el usuario.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
