export const roles = ["viewer", "operator", "editor", "admin"] as const;
export type Role = (typeof roles)[number];

export const roleLabels: Record<Role, string> = {
  viewer: "Viewer",
  operator: "Operator",
  editor: "Editor",
  admin: "Admin",
};

export const roleDescriptions: Record<Role, string> = {
  viewer: "Sees workflows, apps, and runs. Changes nothing.",
  operator: "Viewer, plus runs and re-runs workflows.",
  editor: "Operator, plus builds workflows, apps, credentials, and variables.",
  admin: "Editor, plus users, sign-in policy, and instance settings.",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (roles as readonly string[]).includes(value);
}

export function asRole(value: unknown): Role {
  return isRole(value) ? value : "viewer";
}

export function hasRole(role: Role, needed: Role): boolean {
  return roles.indexOf(role) >= roles.indexOf(needed);
}

export type UserChange = { kind: "role"; role: Role } | { kind: "disable" } | { kind: "enable" } | { kind: "delete" } | { kind: "password" };

export function checkUserChange(input: {
  actorId: string;
  target: { id: string; role: Role; disabled: boolean };
  activeAdmins: number;
  change: UserChange;
}): string | null {
  const { actorId, target, activeAdmins, change } = input;
  const self = actorId === target.id;
  const removesAdmin =
    target.role === "admin" &&
    !target.disabled &&
    ((change.kind === "role" && change.role !== "admin") || change.kind === "disable" || change.kind === "delete");
  if (self && change.kind === "delete") return "You can't delete your own account.";
  if (self && change.kind === "disable") return "You can't disable your own account.";
  if (self && change.kind === "role" && change.role !== "admin") return "You can't remove your own admin role. Ask another admin.";
  if (removesAdmin && activeAdmins <= 1) return "TinkerFlow needs at least one active admin.";
  return null;
}
