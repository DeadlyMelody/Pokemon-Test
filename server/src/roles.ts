// Staff roles — pure permission logic (no DB), unit-tested directly.
//
// Three staff roles above regular players:
//  - admin     (אדמין)      — the owner. Everything, including critical
//                             game settings and granting roles.
//  - manager   (מנהל ראשי)  — most of the admin panel, EXCEPT anything
//                             critical to the game's shape/economy:
//                             encounter/appearance rates, battle drops,
//                             game config (prices/rewards/rules), species
//                             and shop-item catalog writes, deleting
//                             users, clearing the whole chat, and granting
//                             or revoking roles.
//  - moderator (מפקח)       — NO admin panel at all. Chat/forum/news
//                             moderation only: edit/delete messages,
//                             lock/pin/edit/delete forum threads and
//                             posts, delete news posts/comments, and mute
//                             regular players.
//
// `users.role` stores 'admin' | 'manager' | 'moderator' | '' (player).
// The legacy `users.is_admin` flag is kept in sync (1 only for admin) so
// older checks (VIP, PC capacity, bootstrap admin) keep working; roleOf()
// treats is_admin=1 as admin even if the role column was never backfilled.
export type Role = 'admin' | 'manager' | 'moderator' | 'player';

export interface RoleActor {
  id?: string | null;
  role?: string | null;
  is_admin?: number | boolean | null;
}

export const ROLE_HE: Record<Role, string> = {
  admin: 'אדמין',
  manager: 'מנהל ראשי',
  moderator: 'מפקח',
  player: 'שחקן',
};

const RANK: Record<Role, number> = { player: 0, moderator: 1, manager: 2, admin: 3 };
export const roleRank = (role: Role): number => RANK[role];

export function roleOf(u: RoleActor | null | undefined): Role {
  if (!u) return 'player';
  if (Number(u.is_admin || 0) === 1 || u.role === 'admin') return 'admin';
  if (u.role === 'manager') return 'manager';
  if (u.role === 'moderator') return 'moderator';
  return 'player';
}

// Parse a role value coming from the admin panel. Returns null for junk
// so the endpoint can reject it instead of silently demoting someone.
export function sanitizeRoleInput(v: unknown): Role | null {
  if (v === 'admin' || v === 'manager' || v === 'moderator') return v;
  if (v === 'player' || v === '' || v === null) return 'player';
  return null;
}

export const isStaffRole = (role: Role) => role !== 'player';
export const isStaff = (u: RoleActor | null | undefined) => isStaffRole(roleOf(u));
// Admin panel access (moderators deliberately excluded).
export const hasPanel = (u: RoleActor | null | undefined) => {
  const r = roleOf(u);
  return r === 'admin' || r === 'manager';
};
export const isAdminRole = (u: RoleActor | null | undefined) => roleOf(u) === 'admin';

// Capability matrix enforced by the route guards in index.ts:
//  - 'panel'      admin panel, non-critical parts  -> admin, manager
//  - 'critical'   rates/drops/config/catalog writes, user deletion,
//                 chat clear, role grants          -> admin only
//  - 'moderation' chat/forum/news moderation       -> all staff
export type Capability = 'panel' | 'critical' | 'moderation';
export function canRole(role: Role, cap: Capability): boolean {
  if (role === 'admin') return true;
  if (cap === 'critical') return false;
  if (cap === 'panel') return role === 'manager';
  return role === 'manager' || role === 'moderator'; // moderation
}
export const can = (u: RoleActor | null | undefined, cap: Capability) =>
  canRole(roleOf(u), cap);

// Muting: staff may mute only strictly-lower ranks (a moderator mutes
// players, a manager also moderators, the admin anyone but themselves).
// Nobody mutes themselves or a peer/superior.
export function canMute(actor: RoleActor | null | undefined,
  target: RoleActor | null | undefined): boolean {
  if (!actor?.id || !target?.id || String(actor.id) === String(target.id)) return false;
  return roleRank(roleOf(actor)) > roleRank(roleOf(target));
}
// Longest mute each role may hand out, in minutes (0 = unmute, always
// allowed for someone you could mute).
export function maxMuteMinutes(role: Role): number {
  if (role === 'admin') return 525600; // a year
  if (role === 'manager') return 43200; // 30 days
  if (role === 'moderator') return 10080; // 7 days
  return 0;
}
// A manager may not ban/mute/disconnect/edit staff at or above their own
// rank (that would let them lock out the owner or a peer manager).
export function canManageUser(actor: RoleActor | null | undefined,
  target: RoleActor | null | undefined): boolean {
  const a = roleOf(actor);
  if (a === 'admin') return true;
  if (a !== 'manager') return false;
  if (actor?.id && target?.id && String(actor.id) === String(target.id)) return true;
  return roleRank(roleOf(target)) < roleRank(a);
}
