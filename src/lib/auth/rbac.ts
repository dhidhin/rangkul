import type { UserRole } from "@/types/domain";

export const ROLE_HOME_PATH: Readonly<Record<UserRole, string>> = {
  student: "/student",
  counselor: "/counselor",
  admin: "/admin",
  management: "/management",
};

const ROLE_PATH_PREFIXES: ReadonlyArray<{ prefix: string; role: UserRole }> = [
  { prefix: "/student", role: "student" },
  { prefix: "/counselor", role: "counselor" },
  { prefix: "/admin", role: "admin" },
  { prefix: "/management", role: "management" },
];

export function getRequiredRoleForPath(pathname: string): UserRole | null {
  for (const entry of ROLE_PATH_PREFIXES) {
    if (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)) {
      return entry.role;
    }
  }
  return null;
}

export function canRoleAccessPath(role: UserRole, pathname: string): boolean {
  const required = getRequiredRoleForPath(pathname);
  if (!required) {
    return true;
  }
  return required === role;
}

/**
 * Prevents open redirects by ensuring the target is a safe relative internal path.
 */
export function sanitizeRedirectPath(
  nextPath: string | null | undefined,
  fallback: string,
): string {
  if (!nextPath) {
    return fallback;
  }
  const trimmed = nextPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /^\/[a-zA-Z]+:/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}
