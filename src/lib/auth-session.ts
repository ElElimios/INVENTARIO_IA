import type { SessionUser, UserRole } from "@/types/auth";

export const SESSION_COOKIE_NAME = "labstock_session";
export const PENDING_2FA_COOKIE_NAME = "labstock_pending_2fa";
export const SETUP_2FA_COOKIE_NAME = "labstock_setup_2fa";

const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas
const PENDING_2FA_TTL_SECONDS = 60 * 5; // 5 minutos
const SETUP_2FA_TTL_SECONDS = 60 * 10; // 10 minutos

export interface SessionTokenPayload {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  exp: number;
}

export interface Pending2FAPayload {
  userId: string;
  username: string;
  exp: number;
}

export interface Setup2FAPayload {
  username: string;
  displayName: string;
  passwordHash: string;
  totpSecret: string;
  exp: number;
}

function getSigningSecret(): string {
  const configured =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim();
  if (configured) return configured;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  return `labstock-fallback::${supabaseUrl}::${supabaseKey.slice(0, 16)}`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlToBytes(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(getSigningSecret());
  return crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signPayload(payloadObj: object): Promise<string> {
  const encoder = new TextEncoder();
  const dataBytes = encoder.encode(JSON.stringify(payloadObj));
  const encodedData = bytesToBase64Url(dataBytes);
  const key = await importHmacKey();
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(encodedData)
  );
  const encodedSig = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${encodedData}.${encodedSig}`;
}

async function verifySignedPayload<T extends { exp: number }>(
  token: string | undefined | null
): Promise<T | null> {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encodedData = token.slice(0, dotIdx);
  const encodedSig = token.slice(dotIdx + 1);
  if (!encodedData || !encodedSig) return null;

  try {
    const encoder = new TextEncoder();
    const key = await importHmacKey();
    const sigBytes = base64UrlToBytes(encodedSig);
    const sigCopy = new Uint8Array(sigBytes.length);
    sigCopy.set(sigBytes);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigCopy,
      encoder.encode(encodedData)
    );
    if (!valid) return null;

    const jsonStr = new TextDecoder().decode(base64UrlToBytes(encodedData));
    const parsed = JSON.parse(jsonStr) as T;
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  const payload: SessionTokenPayload = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  return signPayload(payload);
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionUser | null> {
  const payload = await verifySignedPayload<SessionTokenPayload>(token);
  if (!payload || !payload.id || !payload.username) return null;
  return {
    id: payload.id,
    username: payload.username,
    displayName: payload.displayName,
    role: payload.role === "admin" ? "admin" : "operator",
  };
}

export async function createPending2FAToken(
  userId: string,
  username: string
): Promise<string> {
  const payload: Pending2FAPayload = {
    userId,
    username,
    exp: Date.now() + PENDING_2FA_TTL_SECONDS * 1000,
  };
  return signPayload(payload);
}

export async function verifyPending2FAToken(
  token: string | undefined | null
): Promise<Pending2FAPayload | null> {
  const payload = await verifySignedPayload<Pending2FAPayload>(token);
  if (!payload || !payload.userId) return null;
  return payload;
}

export async function createSetup2FAToken(
  data: Omit<Setup2FAPayload, "exp">
): Promise<string> {
  return signPayload({
    ...data,
    exp: Date.now() + SETUP_2FA_TTL_SECONDS * 1000,
  });
}

export async function verifySetup2FAToken(
  token: string | undefined | null
): Promise<Setup2FAPayload | null> {
  const payload = await verifySignedPayload<Setup2FAPayload>(token);
  if (!payload || !payload.username || !payload.totpSecret) return null;
  return payload;
}

export function getCookieSecurityOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export {
  PENDING_2FA_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  SETUP_2FA_TTL_SECONDS,
};
