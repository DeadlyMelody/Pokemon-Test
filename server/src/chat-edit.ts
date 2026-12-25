// Who may edit/delete a chat message, and what an edit may contain.
// Pure logic (no DB) so the permission rules are unit-tested directly.
//
// Rules:
//  - Staff (admin / manager / moderator) may edit/delete ANY chat
//    message, including system/tip announcements (kind != 'chat').
//    This is the moderator's main tool — they have no admin panel.
//  - A regular user may edit/delete only their own regular chat messages.
//  - System/tip messages have no owner, so only admins can touch them.
//  - A muted regular user cannot edit (editing must not bypass a mute);
//    deleting their own message stays allowed. Staff are never blocked
//    by a mute for moderation actions.
export interface ChatActor { id?: string | null; role?: string | null; is_admin?: number | boolean | null; muted_until?: number | null }
export interface ChatMessageRow { user_id?: string | null; kind?: string | null }

// Any staff role counts as chat moderator here (name kept for callers).
export const isChatAdmin = (u: ChatActor | null | undefined) =>
  !!Number(u?.is_admin || 0) || u?.role === 'admin' || u?.role === 'manager' || u?.role === 'moderator';
export const isOwnChatMessage = (u: ChatActor | null | undefined, m: ChatMessageRow | null | undefined) =>
  !!u?.id && !!m?.user_id && String(m.user_id) === String(u.id);
const isRegular = (m: ChatMessageRow | null | undefined) => !m?.kind || m.kind === 'chat';

export function canEditChatMessage(u: ChatActor | null | undefined, m: ChatMessageRow | null | undefined, at = Date.now()): boolean {
  if (!u || !m) return false;
  if (isChatAdmin(u)) return true;
  if (!isRegular(m) || !isOwnChatMessage(u, m)) return false;
  return Number(u.muted_until || 0) <= at;
}
export function canDeleteChatMessage(u: ChatActor | null | undefined, m: ChatMessageRow | null | undefined): boolean {
  if (!u || !m) return false;
  if (isChatAdmin(u)) return true;
  return isRegular(m) && isOwnChatMessage(u, m);
}
// Same shape as posting: NFC, trimmed, 300 chars max, never empty.
export function cleanChatEdit(raw: unknown): string {
  return String(raw ?? '').normalize('NFC').slice(0, 300).trim();
}
