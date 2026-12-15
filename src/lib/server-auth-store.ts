import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import type {
  ActivityLogRecord,
  AppUserPublic,
  UserRole,
} from "@/types/auth";

export interface StoredAppUser extends AppUserPublic {
  password_hash: string;
  totp_secret: string;
}

interface DemoAuthDatabase {
  users: StoredAppUser[];
  logs: ActivityLogRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "labstock-auth.json");

const globalForAuth = globalThis as unknown as {
  __labstockDemoAuth?: DemoAuthDatabase;
};

function sanitizeEnv(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

function getServerSupabase(): SupabaseClient | null {
  if (!SUPABASE_CONFIGURED) return null;
  const url = sanitizeEnv(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
  const key =
    sanitizeEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    sanitizeEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function readDemoAuthDb(): DemoAuthDatabase {
  if (globalForAuth.__labstockDemoAuth) {
    return globalForAuth.__labstockDemoAuth;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<DemoAuthDatabase>;
      const db: DemoAuthDatabase = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      };
      globalForAuth.__labstockDemoAuth = db;
      return db;
    }
  } catch {
    // fallback a memoria
  }
  const empty: DemoAuthDatabase = { users: [], logs: [] };
  globalForAuth.__labstockDemoAuth = empty;
  return empty;
}

function writeDemoAuthDb(db: DemoAuthDatabase): void {
  globalForAuth.__labstockDemoAuth = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // en entornos solo-lectura mantiene estado en memoria
  }
}

function mapSupabaseTableError(error: unknown, table: string): Error {
  const msg =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message: unknown }).message)
      : "Error en Supabase";
  if (
    msg.includes(table) &&
    (msg.includes("does not exist") || msg.includes("Could not find the table"))
  ) {
    return new Error(
      `Falta ejecutar la actualización de supabase/schema.sql en tu proyecto de Supabase (tabla "${table}" no encontrada).`
    );
  }
  if (msg.toLowerCase().includes("permission denied")) {
    return new Error(
      `Permiso denegado en Supabase para "${table}". Ejecuta los GRANT actualizados de supabase/schema.sql en el SQL Editor (o configura SUPABASE_SERVICE_ROLE_KEY en el servidor).`
    );
  }
  return new Error(msg);
}

export function toPublicUser(user: StoredAppUser): AppUserPublic {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    role: user.role,
    totp_enabled: user.totp_enabled,
    is_active: user.is_active,
    last_login_at: user.last_login_at,
    created_by: user.created_by,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

export async function countUsers(): Promise<number> {
  const supabase = getServerSupabase();
  if (!supabase) {
    return readDemoAuthDb().users.length;
  }

  const { count, error } = await supabase
    .from("app_users")
    .select("id", { count: "exact", head: true });

  if (error) throw mapSupabaseTableError(error, "app_users");
  return count ?? 0;
}

export async function listUsers(): Promise<AppUserPublic[]> {
  const supabase = getServerSupabase();
  if (!supabase) {
    return [...readDemoAuthDb().users]
      .sort((a, b) => a.username.localeCompare(b.username, "es"))
      .map(toPublicUser);
  }

  const { data, error } = await supabase
    .from("app_users")
    .select(
      "id, username, display_name, role, totp_enabled, is_active, last_login_at, created_by, created_at, updated_at"
    )
    .order("username", { ascending: true });

  if (error) throw mapSupabaseTableError(error, "app_users");
  return (data ?? []) as AppUserPublic[];
}

export async function findUserByUsername(
  username: string
): Promise<StoredAppUser | null> {
  const clean = username.trim().toLowerCase();
  if (!clean) return null;

  const supabase = getServerSupabase();
  if (!supabase) {
    const found = readDemoAuthDb().users.find(
      (u) => u.username.toLowerCase() === clean
    );
    return found ?? null;
  }

  const { data, error } = await supabase
    .from("app_users")
    .select("*")
    .ilike("username", clean)
    .limit(1);

  if (error) throw mapSupabaseTableError(error, "app_users");
  const rows = (data ?? []) as StoredAppUser[];
  return rows.find((u) => u.username.toLowerCase() === clean) ?? null;
}

export async function findUserById(
  id: string
): Promise<StoredAppUser | null> {
  const supabase = getServerSupabase();
  if (!supabase) {
    const found = readDemoAuthDb().users.find((u) => u.id === id);
    return found ?? null;
  }

  const { data, error } = await supabase
    .from("app_users")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw mapSupabaseTableError(error, "app_users");
  return (data as StoredAppUser | null) ?? null;
}

export interface CreateUserInput {
  username: string;
  display_name: string;
  role: UserRole;
  password_hash: string;
  totp_secret: string;
  totp_enabled: boolean;
  created_by: string;
}

export async function createUserRecord(
  input: CreateUserInput
): Promise<StoredAppUser> {
  const cleanUsername = input.username.trim().toLowerCase();
  const cleanDisplay = input.display_name.trim();

  const existing = await findUserByUsername(cleanUsername);
  if (existing) {
    throw new Error(`El usuario "${cleanUsername}" ya existe.`);
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    const db = readDemoAuthDb();
    const now = new Date().toISOString();
    const created: StoredAppUser = {
      id: crypto.randomUUID(),
      username: cleanUsername,
      display_name: cleanDisplay,
      role: input.role,
      password_hash: input.password_hash,
      totp_secret: input.totp_secret,
      totp_enabled: input.totp_enabled,
      is_active: true,
      last_login_at: input.totp_enabled ? now : null,
      created_by: input.created_by,
      created_at: now,
      updated_at: now,
    };
    db.users.push(created);
    writeDemoAuthDb(db);
    return created;
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("app_users")
    .insert({
      username: cleanUsername,
      display_name: cleanDisplay,
      role: input.role,
      password_hash: input.password_hash,
      totp_secret: input.totp_secret,
      totp_enabled: input.totp_enabled,
      is_active: true,
      last_login_at: input.totp_enabled ? now : null,
      created_by: input.created_by,
    })
    .select("*")
    .single();

  if (error) throw mapSupabaseTableError(error, "app_users");
  return data as StoredAppUser;
}

export async function updateUserRecord(
  id: string,
  patch: Partial<
    Pick<
      StoredAppUser,
      | "display_name"
      | "role"
      | "password_hash"
      | "totp_secret"
      | "totp_enabled"
      | "is_active"
      | "last_login_at"
    >
  >
): Promise<StoredAppUser> {
  const supabase = getServerSupabase();
  const now = new Date().toISOString();

  if (!supabase) {
    const db = readDemoAuthDb();
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error("El usuario no existe.");
    const updated: StoredAppUser = {
      ...db.users[idx],
      ...patch,
      updated_at: now,
    };
    db.users[idx] = updated;
    writeDemoAuthDb(db);
    return updated;
  }

  const { data, error } = await supabase
    .from("app_users")
    .update({ ...patch, updated_at: now })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw mapSupabaseTableError(error, "app_users");
  return data as StoredAppUser;
}

export interface AppendActivityLogInput {
  user_id: string | null;
  username: string;
  display_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  details: string;
  ip_address?: string;
  user_agent?: string;
}

export async function appendActivityLog(
  input: AppendActivityLogInput
): Promise<void> {
  const supabase = getServerSupabase();
  if (!supabase) {
    const db = readDemoAuthDb();
    db.logs.unshift({
      id: crypto.randomUUID(),
      user_id: input.user_id,
      username: input.username,
      display_name: input.display_name,
      user_role: input.user_role,
      action: input.action,
      entity_type: input.entity_type,
      details: input.details,
      ip_address: input.ip_address ?? "",
      user_agent: input.user_agent ?? "",
      created_at: new Date().toISOString(),
    });
    if (db.logs.length > 1000) {
      db.logs.length = 1000;
    }
    writeDemoAuthDb(db);
    return;
  }

  const { error } = await supabase.from("app_activity_logs").insert({
    user_id: input.user_id,
    username: input.username,
    display_name: input.display_name,
    user_role: input.user_role,
    action: input.action,
    entity_type: input.entity_type,
    details: input.details,
    ip_address: input.ip_address ?? "",
    user_agent: input.user_agent ?? "",
  });

  if (error) {
    // No bloqueamos la operación principal si falta la tabla de logs
    console.error("Error registrando app_activity_logs:", error.message);
  }
}

export async function listActivityLogs(options?: {
  limit?: number;
  username?: string;
}): Promise<ActivityLogRecord[]> {
  const limit = Math.min(Math.max(options?.limit ?? 300, 1), 1000);
  const supabase = getServerSupabase();

  if (!supabase) {
    const logs = readDemoAuthDb().logs;
    const filtered = options?.username
      ? logs.filter((l) => l.username === options.username)
      : logs;
    return filtered.slice(0, limit);
  }

  let query = supabase
    .from("app_activity_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (options?.username) {
    query = query.eq("username", options.username);
  }

  const { data, error } = await query;
  if (error) throw mapSupabaseTableError(error, "app_activity_logs");
  return (data ?? []) as ActivityLogRecord[];
}
