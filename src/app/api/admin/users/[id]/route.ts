import { type NextRequest, NextResponse } from "next/server";
import { getClientMeta, getSessionUser } from "@/lib/request-auth";
import {
  appendActivityLog,
  findUserById,
  listUsers,
  toPublicUser,
  updateUserRecord,
} from "@/lib/server-auth-store";
import {
  buildOtpAuthUri,
  generateQrDataUrl,
  generateTotpSecret,
  hashPassword,
} from "@/lib/totp";
import type { UserRole } from "@/types/auth";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  if (sessionUser.role !== "admin") {
    return NextResponse.json(
      { error: "Solo el administrador puede modificar usuarios." },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const target = await findUserById(id);
    if (!target) {
      return NextResponse.json(
        { error: "El usuario no existe." },
        { status: 404 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    const { ip, userAgent } = getClientMeta(req);

    if (action === "show_qr") {
      const otpauthUri = buildOtpAuthUri(target.username, target.totp_secret);
      const qrDataUrl = await generateQrDataUrl(otpauthUri);
      await appendActivityLog({
        user_id: sessionUser.id,
        username: sessionUser.username,
        display_name: sessionUser.displayName,
        user_role: sessionUser.role,
        action: "user_qr_viewed",
        entity_type: "user",
        details: `Consultó QR de Google Authenticator de "${target.username}"`,
        ip_address: ip,
        user_agent: userAgent,
      });
      return NextResponse.json({
        user: toPublicUser(target),
        qrDataUrl,
        manualSecret: target.totp_secret,
      });
    }

    if (action === "reset_2fa") {
      const newSecret = generateTotpSecret();
      const updated = await updateUserRecord(target.id, {
        totp_secret: newSecret,
        totp_enabled: false,
      });
      const otpauthUri = buildOtpAuthUri(updated.username, newSecret);
      const qrDataUrl = await generateQrDataUrl(otpauthUri);

      await appendActivityLog({
        user_id: sessionUser.id,
        username: sessionUser.username,
        display_name: sessionUser.displayName,
        user_role: sessionUser.role,
        action: "user_2fa_reset",
        entity_type: "user",
        details: `Regeneró clave 2FA (Google Authenticator) de "${target.username}"`,
        ip_address: ip,
        user_agent: userAgent,
      });

      return NextResponse.json({
        user: toPublicUser(updated),
        qrDataUrl,
        manualSecret: newSecret,
      });
    }

    if (action === "reset_password") {
      const newPassword = String(body.password ?? "");
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "La nueva contraseña debe tener al menos 6 caracteres." },
          { status: 400 }
        );
      }

      const updated = await updateUserRecord(target.id, {
        password_hash: hashPassword(newPassword),
      });

      await appendActivityLog({
        user_id: sessionUser.id,
        username: sessionUser.username,
        display_name: sessionUser.displayName,
        user_role: sessionUser.role,
        action: "user_password_reset",
        entity_type: "user",
        details: `Restableció contraseña del usuario "${target.username}"`,
        ip_address: ip,
        user_agent: userAgent,
      });

      return NextResponse.json({ user: toPublicUser(updated) });
    }

    if (action === "toggle_active") {
      if (target.id === sessionUser.id) {
        return NextResponse.json(
          { error: "No puedes desactivar tu propia cuenta de administrador." },
          { status: 400 }
        );
      }
      const nextActive = !target.is_active;
      const updated = await updateUserRecord(target.id, {
        is_active: nextActive,
      });

      await appendActivityLog({
        user_id: sessionUser.id,
        username: sessionUser.username,
        display_name: sessionUser.displayName,
        user_role: sessionUser.role,
        action: "user_toggle_active",
        entity_type: "user",
        details: `${nextActive ? "Activó" : "Desactivó"} la cuenta "${target.username}"`,
        ip_address: ip,
        user_agent: userAgent,
      });

      return NextResponse.json({ user: toPublicUser(updated) });
    }

    if (action === "change_role") {
      const nextRole: UserRole = body.role === "admin" ? "admin" : "operator";
      if (target.role === "admin" && nextRole !== "admin") {
        const allUsers = await listUsers();
        const activeAdmins = allUsers.filter(
          (u) => u.role === "admin" && u.is_active && u.id !== target.id
        );
        if (activeAdmins.length === 0) {
          return NextResponse.json(
            { error: "Debe permanecer al menos un administrador activo." },
            { status: 400 }
          );
        }
      }

      const updated = await updateUserRecord(target.id, { role: nextRole });
      await appendActivityLog({
        user_id: sessionUser.id,
        username: sessionUser.username,
        display_name: sessionUser.displayName,
        user_role: sessionUser.role,
        action: "user_update",
        entity_type: "user",
        details: `Cambió rol de "${target.username}" a "${nextRole}"`,
        ip_address: ip,
        user_agent: userAgent,
      });

      return NextResponse.json({ user: toPublicUser(updated) });
    }

    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo actualizar el usuario.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
