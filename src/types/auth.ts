export type UserRole = "admin" | "operator";

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface AppUserPublic {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  totp_enabled: boolean;
  is_active: boolean;
  last_login_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityLogRecord {
  id: string;
  user_id: string | null;
  username: string;
  display_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  details: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
}
