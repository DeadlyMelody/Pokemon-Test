// Chat autoscroll decisions (pure, unit-testable).
//
// The chat endpoint returns only the newest 80 messages, so once the window
// is full the list LENGTH never changes when a new message arrives — keying
// autoscroll (or the "new messages" counter) off the length leaves the view
// frozen where it was. Everything here keys off message ids instead.
export const CHAT_NEAR_BOTTOM_PX = 120;

export interface ScrollMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

export function isNearBottom(el: ScrollMetrics, threshold = CHAT_NEAR_BOTTOM_PX): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
}

export function lastMessageId(messages: any[] | null | undefined): string {
  const list = Array.isArray(messages) ? messages : [];
  return list.length ? String(list[list.length - 1]?.id ?? '') : '';
}

// Messages whose id was not in the previous window. A null previous set is
// the first load: nothing counts as "new" (the view just opens at the bottom).
export function unseenMessages<T extends { id?: any }>(
  previousIds: Set<string> | null,
  messages: T[] | null | undefined,
): T[] {
  if (!previousIds) return [];
  return (Array.isArray(messages) ? messages : [])
    .filter(m => m && !previousIds.has(String(m.id ?? '')));
}

export function messageIdSet(messages: any[] | null | undefined): Set<string> {
  return new Set((Array.isArray(messages) ? messages : []).map(m => String(m?.id ?? '')));
}

export type ChatScrollAction = 'scroll' | 'count-new' | 'none';

// Own message (or an explicit jump) always scrolls. Someone else's message
// scrolls only while the reader is already near the bottom and looking at
// the chat; otherwise it feeds the "new messages" button instead of yanking
// the view away from what they are reading.
export function chatScrollAction(opts: {
  freshCount: number;
  hasOwnFresh: boolean;
  forceScroll: boolean;
  nearBottom: boolean;
  viewing: boolean;
}): ChatScrollAction {
  if (opts.forceScroll || opts.hasOwnFresh) return 'scroll';
  if (!opts.freshCount) return 'none';
  return opts.viewing && opts.nearBottom ? 'scroll' : 'count-new';
}
