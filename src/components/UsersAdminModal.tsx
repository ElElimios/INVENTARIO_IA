"use client";

import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  QrCode,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@/lib/formatters";
import type { AppUserPublic, SessionUser, UserRole } from "@/types/auth";

interface UsersAdminModalProps {
  isOpen: boolean;
  currentUser: SessionUser;
  onClose: () => void;
  onUsersChanged?: () => void;
}

interface QrRevealState {
  username: string;
  displayName: string;
  password?: string;
  qrDataUrl: string;
  manualSecret: string;
  title: string;
}

function generateClientPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$";
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (v) => chars[v % chars.length]).join("");
}

export function UsersAdminModal({
  isOpen,
  currentUser,
  onClose,
  onUsersChanged,
}: UsersAdminModalProps) {
  const [users, setUsers] = useState<AppUserPublic[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nuevo usuario
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("operator");
  const [creating, setCreating] = useState(false);

  // Modal/panel de QR o credenciales para entregar al usuario
  const [qrReveal, setQrReveal] = useState<QrRevealState | null>(null);
  const [copiedBundle, setCopiedBundle] = useState(false);

  // Reset de contraseña inline
  const [resetTarget, setResetTarget] = useState<AppUserPublic | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [resettingPwd, setResettingPwd] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users");
      const data = (await res.json()) as {
        users?: AppUserPublic[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudieron cargar los usuarios.");
      }
      setUsers(data.users ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error cargando usuarios."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setQrReveal(null);
    setResetTarget(null);
    setUsername("");
    setDisplayName("");
    setPassword(generateClientPassword());
    setRole("operator");
    void fetchUsers();
  }, [isOpen, fetchUsers]);

  if (!isOpen) return null;

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName,
          password,
          role,
        }),
      });
      const data = (await res.json()) as {
        user?: AppUserPublic;
        qrDataUrl?: string;
        manualSecret?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        throw new Error(data.error || "No se pudo crear el usuario.");
      }

      if (data.qrDataUrl && data.manualSecret) {
        setQrReveal({
          title: "Usuario creado — Entrega estas credenciales y QR",
          username: data.user.username,
          displayName: data.user.display_name,
          password,
          qrDataUrl: data.qrDataUrl,
          manualSecret: data.manualSecret,
        });
      }

      setUsername("");
      setDisplayName("");
      setPassword(generateClientPassword());
      setRole("operator");
      await fetchUsers();
      onUsersChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error creando el usuario."
      );
    } finally {
      setCreating(false);
    }
  };

  const runUserAction = async (
    target: AppUserPublic,
    action: string,
    extra?: Record<string, unknown>
  ) => {
    setBusyId(target.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as {
        user?: AppUserPublic;
        qrDataUrl?: string;
        manualSecret?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo actualizar el usuario.");
      }

      if (
        (action === "show_qr" || action === "reset_2fa") &&
        data.qrDataUrl &&
        data.manualSecret
      ) {
        setQrReveal({
          title:
            action === "reset_2fa"
              ? "Nuevo QR 2FA generado (el anterior dejó de ser válido)"
              : "Código QR de Google Authenticator",
          username: target.username,
          displayName: target.display_name,
          qrDataUrl: data.qrDataUrl,
          manualSecret: data.manualSecret,
        });
      }

      await fetchUsers();
      onUsersChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error ejecutando la acción."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResettingPwd(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_password",
          password: resetPasswordVal,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo restablecer la contraseña.");
      }
      setResetTarget(null);
      setResetPasswordVal("");
      onUsersChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error restableciendo contraseña."
      );
    } finally {
      setResettingPwd(false);
    }
  };

  const copyCredentialsBundle = async () => {
    if (!qrReveal) return;
    const lines = [
      `LabStock Electrónica — Credenciales de acceso`,
      `Nombre: ${qrReveal.displayName}`,
      `Usuario: ${qrReveal.username}`,
      ...(qrReveal.password ? [`Contraseña: ${qrReveal.password}`] : []),
      `Clave Google Authenticator (manual): ${qrReveal.manualSecret}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedBundle(true);
      setTimeout(() => setCopiedBundle(false), 2000);
    } catch {
      // ignora
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Administración de usuarios y 2FA
              </h2>
              <p className="text-xs text-slate-500">
                Crea cuentas, reparte contraseñas y gestiona los códigos de Google Authenticator.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          ) : null}

          {qrReveal ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-emerald-950">
                    {qrReveal.title}
                  </h3>
                  <p className="text-xs text-emerald-800">
                    El usuario debe escanear este QR en Google Authenticator (o ingresar la clave al iniciar sesión).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQrReveal(null)}
                  className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrReveal.qrDataUrl}
                  alt="QR Google Authenticator"
                  className="h-40 w-40 shrink-0 rounded-xl border border-emerald-200 bg-white p-1.5"
                />
                <div className="w-full space-y-2 text-xs">
                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-emerald-200 bg-white p-3 sm:grid-cols-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-slate-400">
                        Usuario
                      </span>
                      <p className="font-mono font-bold text-slate-900">
                        {qrReveal.username}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-slate-400">
                        Nombre
                      </span>
                      <p className="font-semibold text-slate-900">
                        {qrReveal.displayName}
                      </p>
                    </div>
                    {qrReveal.password ? (
                      <div>
                        <span className="text-[10px] font-semibold uppercase text-slate-400">
                          Contraseña asignada
                        </span>
                        <p className="font-mono font-bold text-indigo-700">
                          {qrReveal.password}
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-slate-400">
                        Clave manual 2FA
                      </span>
                      <p className="break-all font-mono font-semibold text-slate-800">
                        {qrReveal.manualSecret}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyCredentialsBundle()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    {copiedBundle ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Credenciales copiadas
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar usuario, contraseña y clave 2FA
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Formulario crear usuario */}
          <form
            onSubmit={handleCreateUser}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              Registrar nuevo usuario para el laboratorio
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Usuario *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ej. laura.lab"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Laura Gómez"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Contraseña *
                  </label>
                  <button
                    type="button"
                    onClick={() => setPassword(generateClientPassword())}
                    className="text-[10px] font-semibold text-indigo-600 hover:underline"
                  >
                    Generar otra
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Rol
                </label>
                <div className="flex gap-2">
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="operator">Operador</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button
                    type="submit"
                    disabled={creating}
                    className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {creating ? "Creando..." : "Crear"}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Modal inline para restablecer contraseña */}
          {resetTarget ? (
            <form
              onSubmit={handleConfirmPasswordReset}
              className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <p className="text-xs font-bold text-amber-950">
                  Nueva contraseña para @{resetTarget.username} (
                  {resetTarget.display_name})
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Nueva contraseña (mín. 6 caracteres)"
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setResetPasswordVal(generateClientPassword())
                    }
                    className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    Aleatoria
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resettingPwd}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {resettingPwd ? "Guardando..." : "Guardar contraseña"}
                </button>
              </div>
            </form>
          ) : null}

          {/* Tabla de usuarios */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-3.5 py-2.5">Usuario</th>
                  <th className="px-3.5 py-2.5">Rol</th>
                  <th className="px-3.5 py-2.5">2FA Authenticator</th>
                  <th className="px-3.5 py-2.5">Estado</th>
                  <th className="px-3.5 py-2.5">Último acceso</th>
                  <th className="px-3.5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Cargando usuarios...
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const isBusy = busyId === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-900">
                            {u.display_name}
                            {isSelf ? (
                              <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Tú
                              </span>
                            ) : null}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            @{u.username}
                          </div>
                        </td>

                        <td className="px-3.5 py-2.5">
                          <select
                            disabled={isBusy}
                            value={u.role}
                            onChange={(e) =>
                              void runUserAction(u, "change_role", {
                                role: e.target.value,
                              })
                            }
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                          >
                            <option value="operator">Operador</option>
                            <option value="admin">Admin</option>
                          </select>
                        </td>

                        <td className="px-3.5 py-2.5">
                          {u.totp_enabled ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Vinculado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              <ShieldAlert className="h-3 w-3" />
                              Pendiente QR
                            </span>
                          )}
                        </td>

                        <td className="px-3.5 py-2.5">
                          {u.is_active ? (
                            <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              Activo
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                              Desactivado
                            </span>
                          )}
                        </td>

                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">
                          {formatDateTime(u.last_login_at)}
                        </td>

                        <td className="px-3.5 py-2.5 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runUserAction(u, "show_qr")}
                              title="Mostrar QR de Google Authenticator"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <QrCode className="h-3 w-3" />
                              QR
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runUserAction(u, "reset_2fa")
                              }
                              title="Regenerar secreto 2FA (nuevo QR)"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Nuevo 2FA
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setResetTarget(u);
                                setResetPasswordVal(generateClientPassword());
                              }}
                              title="Cambiar contraseña"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <KeyRound className="h-3 w-3" />
                              Clave
                            </button>
                            {!isSelf ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void runUserAction(u, "toggle_active")
                                }
                                title={
                                  u.is_active
                                    ? "Desactivar usuario"
                                    : "Activar usuario"
                                }
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                                  u.is_active
                                    ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                }`}
                              >
                                {u.is_active ? (
                                  <>
                                    <UserX className="h-3 w-3" />
                                    Bloquear
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3 w-3" />
                                    Activar
                                  </>
                                )}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
