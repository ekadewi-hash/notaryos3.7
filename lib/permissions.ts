import type { SessionPayload } from "./session";

export type Permission =
  | "manage_staff"
  | "process_ajuan"
  | "input_client"
  | "view_finance";

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  NOTARIS: ["manage_staff", "process_ajuan", "input_client", "view_finance"],
  SUPER_ADMIN: ["manage_staff", "process_ajuan", "input_client", "view_finance"],
};

const POSITION_PERMISSIONS: Record<string, Permission[]> = {
  ADMIN: ["manage_staff", "process_ajuan", "input_client", "view_finance"],
  LEGAL_STAFF: ["process_ajuan"],
  NOTARIS_ASSISTANT: ["process_ajuan"],
  FINANCE: ["view_finance"],
  CUSTOMER_SERVICE: ["input_client"],
};

export function can(
  session: SessionPayload,
  permission: Permission
): boolean {
  if (ROLE_PERMISSIONS[session.role]?.includes(permission)) return true;
  if (
    session.position &&
    POSITION_PERMISSIONS[session.position]?.includes(permission)
  )
    return true;
  return false;
}

export function getDefaultRoute(session: SessionPayload): string {
  if (can(session, "process_ajuan") && !can(session, "manage_staff") && !can(session, "input_client")) {
    return "/dashboard/ajuan";
  }
  if (can(session, "input_client") && !can(session, "manage_staff") && !can(session, "process_ajuan")) {
    return "/dashboard/clients";
  }
  return "/dashboard";
}
