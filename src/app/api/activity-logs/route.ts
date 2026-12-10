import { type NextRequest, NextResponse } from "next/server";
import { getClientMeta, getSessionUser } from "@/lib/request-auth";
import { appendActivityLog, listActivityLogs } from "@/lib/server-auth-store";

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const limitParam = Number.parseInt(
      req.nextUrl.searchParams.get("limit") ?? "300",
      10
    );
    const limit = Number.isNaN(limitParam) ? 300 : limitParam;

    const logs = await listActivityLogs({
      limit,
      username: sessionUser.role === "admin" ? undefined : sessionUser.username,
    });

    return NextResponse.json({ logs });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "No se pudo cargar la bitácora de actividad.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "").trim().slice(0, 64);
    const entityType = String(body.entityType ?? "").trim().slice(0, 40);
    const details = String(body.details ?? "").trim().slice(0, 500);

    if (!action || !details) {
      return NextResponse.json(
        { error: "Acción y detalle son obligatorios." },
        { status: 400 }
      );
    }

    const { ip, userAgent } = getClientMeta(req);
    await appendActivityLog({
      user_id: sessionUser.id,
      username: sessionUser.username,
      display_name: sessionUser.displayName,
      user_role: sessionUser.role,
      action,
      entity_type: entityType,
      details,
      ip_address: ip,
      user_agent: userAgent,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error registrando actividad.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
