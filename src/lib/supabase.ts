import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function sanitizeEnv(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

const rawUrl = sanitizeEnv(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
const rawKey = sanitizeEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const isPlaceholderUrl =
  !rawUrl ||
  rawUrl.includes("tu-proyecto.supabase.co") ||
  !isValidHttpUrl(rawUrl);

const isPlaceholderKey =
  !rawKey || rawKey.includes("tu-clave-anon");

export const SUPABASE_CONFIGURED = !isPlaceholderUrl && !isPlaceholderKey;

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_CONFIGURED) return null;

  if (!clientInstance) {
    clientInstance = createClient(rawUrl, rawKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return clientInstance;
}
