/**
 * Who may do what in the admin panel. Least privilege: each role gets only
 * what its job needs, and every check here runs on the server for every
 * request. The panel hides buttons a role cannot use, but hiding is only a
 * convenience; this file is the rule.
 *
 *  viewer     reads the dashboard, players (emails masked), runs and consent records
 *  moderator  viewer + reviews anti-cheat flags (approve or void a run) + suspends a player
 *  admin      moderator + bans, restores, signs a player out everywhere, exports a
 *             player's data, sees full emails, changes kill switches, reads the audit log
 *  owner      admin + deletes accounts, manages admin members and their roles,
 *             resets an admin's two-step sign-in, changes the account cap
 *
 * Actions marked as "step up" are dangerous or hard to undo: they also need a
 * fresh authenticator code from the last few minutes, not just a live session.
 */
export const ADMIN_ROLES = ["viewer", "moderator", "admin", "owner"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ROLE_RANK: Record<AdminRole, number> = { viewer: 1, moderator: 2, admin: 3, owner: 4 };

export const PERMISSIONS = {
  "dashboard.read": "viewer",
  "users.read": "viewer",
  "runs.read": "viewer",
  "consents.read": "viewer",
  "flags.read": "viewer",
  "runs.review": "moderator",
  "users.suspend": "moderator",
  "users.read_contact": "admin",
  "users.ban": "admin",
  "users.restore": "admin",
  "users.revoke_sessions": "admin",
  "users.export": "admin",
  "flags.write": "admin",
  "audit.read": "admin",
  "members.read": "admin",
  "users.delete": "owner",
  "members.manage": "owner",
  "capacity.write": "owner",
} as const satisfies Record<string, AdminRole>;

export type AdminPermission = keyof typeof PERMISSIONS;

/** Need a fresh authenticator code (see ADMIN_STEP_UP_MS). */
export const STEP_UP_PERMISSIONS: ReadonlySet<AdminPermission> = new Set<AdminPermission>([
  "users.ban",
  "users.restore",
  "users.revoke_sessions",
  "users.export",
  "users.delete",
  "flags.write",
  "members.manage",
  "capacity.write",
]);

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && (ADMIN_ROLES as readonly string[]).includes(value);
}

export function can(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[PERMISSIONS[permission]];
}

/** Every permission a role holds (the panel uses this to decide what to show). */
export function permissionsFor(role: AdminRole): AdminPermission[] {
  return (Object.keys(PERMISSIONS) as AdminPermission[]).filter((p) => can(role, p));
}

/**
 * May `actor` act on a player account that belongs to `targetRole` (null when
 * the player is not an admin member)? Nobody acts on their own account from
 * the panel, and only an owner acts on another admin member's account, so a
 * moderator cannot suspend the admin who would review them.
 */
export function canActOnPlayer(actor: { userId: string; role: AdminRole }, target: { userId: string; role: AdminRole | null }): boolean {
  if (actor.userId === target.userId) return false;
  if (target.role === null) return true;
  return actor.role === "owner";
}

/**
 * Member management rules, on top of `members.manage` (owner only):
 * nobody changes or removes their own membership, so a stolen session cannot
 * lock the real owner out by demoting them; and the last active owner can
 * never be demoted or removed (checked by the store with a row lock).
 */
export function canManageMember(actorUserId: string, targetUserId: string): boolean {
  return actorUserId !== targetUserId;
}

/** "s***@gmail.com": enough to tell two players apart, not enough to contact them. */
export function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  if (at <= 0) return "***";
  return `${email[0]}***${email.slice(at)}`;
}
