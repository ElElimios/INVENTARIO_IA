"use client";

import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Cpu,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface LoginViewProps {
  initialNeedsSetup: boolean;
  initialError?: string | null;
}

type FlowStep =
  | "setup_form"
  | "setup_qr"
  | "login_password"
  | "login_enroll_2fa"
  | "login_verify_2fa";

export function LoginView({
  initialNeedsSetup,
  initialError = null,
}: LoginViewProps) {
  const router = useRouter();

  const [step, setStep] = useState<FlowStep>(
    initialNeedsSetup ? "setup_form" : "login_password"
  );
  const [username, setUsername] = useState(initialNeedsSetup ? "admin" : "");
  const [displayName, setDisplayName] = useState(
    initialNeedsSetup ? "Administrador de Lab" : ""
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [manualSecret, setManualSecret] = useState<string | null>(null);
  const [resolvedDisplayName, setResolvedDisplayName] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const handleCopySecret = async () => {
    if (!manualSecret) return;
    try {
      await navigator.clipboard.writeText(manualSecret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      // ignora si clipboard falla
    }
  };

  const handleSetupInit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "init",
          username,
          displayName,
          password,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        qrDataUrl?: string;
        manualSecret?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo iniciar la configuración.");
      }
      setQrDataUrl(data.qrDataUrl ?? null);
      setManualSecret(data.manualSecret ?? null);
      setCode("");
      setStep("setup_qr");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error en la configuración inicial."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSetupConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          code,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Código de Google Authenticator inválido.");
      }
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo verificar el código."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoginPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        step?: "enroll_2fa" | "verify_2fa";
        displayName?: string;
        qrDataUrl?: string;
        manualSecret?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Credenciales inválidas.");
      }

      setResolvedDisplayName(data.displayName || username);
      setCode("");

      if (data.step === "enroll_2fa") {
        setQrDataUrl(data.qrDataUrl ?? null);
        setManualSecret(data.manualSecret ?? null);
        setStep("login_enroll_2fa");
      } else {
        setStep("login_verify_2fa");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar sesión."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Código 2FA inválido.");
      }
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error verificando el código 2FA."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-white p-6 shadow-2xl sm:p-7">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
            <Cpu className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              LabStock Electrónica
            </h1>
            <p className="text-xs text-slate-500">
              Acceso protegido con Google Authenticator (2FA)
            </p>
          </div>
        </div>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        ) : null}

        {step === "setup_form" ? (
          <form onSubmit={handleSetupInit} className="mt-5 space-y-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950">
              <div className="flex items-center gap-1.5 font-semibold">
                <UserPlus className="h-4 w-4 text-indigo-600" />
                Configuración inicial de Administrador
              </div>
              <p className="mt-1 text-indigo-800">
                No hay usuarios registrados aún. Crea la cuenta principal de{" "}
                <strong>Administrador</strong> para gestionar accesos y generar las contraseñas del laboratorio.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Usuario de administrador
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoComplete="username"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nombre visible (para bitácora)
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Encargado Principal"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contraseña (mín. 8 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Confirmar contraseña
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              {loading ? "Generando QR..." : "Continuar a Google Authenticator"}
            </button>
          </form>
        ) : null}

        {step === "setup_qr" || step === "login_enroll_2fa" ? (
          <form
            onSubmit={
              step === "setup_qr" ? handleSetupConfirm : handleVerify2FA
            }
            className="mt-5 space-y-4"
          >
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
              <div className="flex items-center gap-1.5 font-semibold">
                <Smartphone className="h-4 w-4 text-emerald-700" />
                Vincula Google Authenticator
              </div>
              <p className="mt-1 text-emerald-800">
                Abre la app <strong>Google Authenticator</strong> en tu celular, presiona{" "}
                <strong>+</strong> y escanea este código QR (o ingresa la clave manual).
              </p>
            </div>

            {qrDataUrl ? (
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="Código QR para Google Authenticator"
                  className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-1.5"
                />
                {manualSecret ? (
                  <div className="mt-3 flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase text-slate-400">
                        Clave manual
                      </span>
                      <code className="block truncate font-mono font-bold text-slate-800">
                        {manualSecret}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopySecret()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {copiedSecret ? (
                        <>
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          Copiada
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copiar
                        </>
                      )}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Código de 6 dígitos de Google Authenticator
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-center font-mono text-xl font-bold tracking-[0.35em] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(
                    step === "setup_qr" ? "setup_form" : "login_password"
                  );
                }}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Verificando..." : "Activar y entrar"}
              </button>
            </div>
          </form>
        ) : null}

        {step === "login_password" ? (
          <form onSubmit={handleLoginPassword} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Usuario
              </label>
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Tu usuario asignado por el administrador"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contraseña
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <Lock className="h-4 w-4 text-emerald-400" />
              {loading ? "Verificando..." : "Continuar"}
            </button>
          </form>
        ) : null}

        {step === "login_verify_2fa" ? (
          <form onSubmit={handleVerify2FA} className="mt-5 space-y-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950">
              <div className="flex items-center gap-1.5 font-semibold">
                <KeyRound className="h-4 w-4 text-indigo-600" />
                Verificación en 2 pasos ({resolvedDisplayName})
              </div>
              <p className="mt-1 text-indigo-800">
                Ingresa el código temporal de 6 dígitos que aparece en tu app{" "}
                <strong>Google Authenticator</strong>.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Código de Google Authenticator
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-center font-mono text-xl font-bold tracking-[0.35em] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setCode("");
                  setStep("login_password");
                }}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cambiar usuario
              </button>
              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Validando..." : "Verificar y acceder"}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
