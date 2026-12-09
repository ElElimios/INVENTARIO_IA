import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

const isPlaceholderUrl =
  !supabaseUrl ||
  supabaseUrl.includes("tu-proyecto.supabase.co") ||
  !supabaseUrl.startsWith("http");

const isPlaceholderKey =
  !supabaseAnonKey || supabaseAnonKey.includes("tu-clave-anon");

export const SUPABASE_CONFIGURED = !isPlaceholderUrl && !isPlaceholderKey;

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_CONFIGURED) return null;

  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return clientInstance;
}
