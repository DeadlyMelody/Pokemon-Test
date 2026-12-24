// Round-5 finishing: 7-day daily-login board (single source for the town
// board, the home mini-board and the actual payout), forum unread count
// for the nav badge, trainer-card share text, and global-search ranking.
// Pure definitions; index.ts wires DB + routes.

// ---------- 7-day daily login board ----------
// streak = consecutive days already claimed (users.daily_streak).
// available = today's reward not claimed yet. The board cycles every 7
// days; day 7 is the crown day. Payout follows the same cycle so the
// board never promises a different amount than /api/town/daily pays.
export const dailyCycleDay = (streak: number) =>
  ((Math.max(1, Math.floor(Number(streak) || 1)) - 1) % 7) + 1;
export const dailyRewardForStreak = (streak: number, base: number, step: number) =>
  Math.max(0, Math.floor(Number(base) || 0))
  + dailyCycleDay(streak) * Math.max(0, Math.floor(Number(step) || 0));

export interface DailyBoardDay {
  day: number; reward: number; state: 'done' | 'next' | 'locked'; crown: boolean;
}
export function dailyBoard(streakRaw: any, available: boolean, base: number, step: number) {
  const streak = Math.max(0, Math.floor(Number(streakRaw) || 0));
  // Next claim lands on this board day (mirrors the town board's logic:
  // after a full 7-day cycle the next claim restarts at day 1).
  const nextDay = available ? (streak % 7) + 1 : Math.max(1, streak % 7 || 7);
  const days: DailyBoardDay[] = Array.from({ length: 7 }, (_, i) => {
    const day = i + 1;
    const done = available ? day < nextDay : day <= nextDay;
    return {
      day,
      reward: Math.max(0, Math.floor(Number(base) || 0))
        + day * Math.max(0, Math.floor(Number(step) || 0)),
      state: done ? 'done' : (available && day === nextDay ? 'next' : 'locked'),
      crown: day === 7,
    };
  });
  return {
    streak, available: !!available, nextDay,
    nextReward: days[nextDay - 1].reward, days,
  };
}

// ---------- forum unread (nav badge) ----------
// Same rule as GET /api/forum: activity after my last read, not counting
// my own thread while it still has no replies from anyone.
export function forumUnreadCount(rows: any[], userId: string): number {
  let n = 0;
  for (const t of rows || []) {
    const activity = Math.max(Number(t.created_at || 0), Number(t.last_post_at || 0));
    const readAt = Number(t.read_at || 0);
    if (activity > readAt
      && !(t.user_id === userId && Number(t.last_post_at || 0) === 0)) n++;
  }
  return n;
}

// ---------- trainer card share text ----------
export function trainerShareText(u: {
  trainerName: string; username: string; level: number; region: string;
  badges: number; title?: string; caught?: number; wins?: number;
  guildName?: string; url: string;
}): string {
  const lines = [
    `🏆 כרטיס המאמן של ${u.trainerName} (@${u.username})`,
    `דרגה ${u.level} · מחוז ${u.region} · תגים ${u.badges}/72`
      + (u.title ? ` · תואר: ${u.title}` : ''),
  ];
  const extra: string[] = [];
  if (u.caught != null) extra.push(`פוקידקס ${u.caught}/1025`);
  if (u.wins != null) extra.push(`${u.wins} ניצחונות`);
  if (u.guildName) extra.push(`קבוצה: ${u.guildName}`);
  if (extra.length) lines.push(extra.join(' · '));
  lines.push(`בואו לאתגר אותי ב־Pokémon Battle: ${u.url}`);
  return lines.join('\n');
}

// ---------- global quick search ranking ----------
// Score a candidate label against the query: exact > prefix > word-prefix
// > substring > no match. Hebrew and English labels both work; the query
// is normalized (case, dashes/underscores/spaces collapsed).
const FINAL_HE: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
export const normalizeSearch = (s: any) =>
  String(s || '').toLowerCase()
    .replace(/[ךםןףץ]/g, c => FINAL_HE[c])
    .replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
export function searchScore(query: string, ...labels: any[]): number {
  const q = normalizeSearch(query);
  if (!q) return 0;
  let best = 0;
  for (const raw of labels) {
    const label = normalizeSearch(raw);
    if (!label) continue;
    if (label === q) best = Math.max(best, 100);
    else if (label.startsWith(q)) best = Math.max(best, 80);
    else if (label.split(' ').some(w => w.startsWith(q))) best = Math.max(best, 60);
    else if (label.includes(q)) best = Math.max(best, 40);
  }
  return best;
}
export function rankSearch<T>(query: string, items: T[],
  labelsOf: (item: T) => any[], limit = 8): T[] {
  return items
    .map(item => ({ item, score: searchScore(query, ...labelsOf(item)) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit))
    .map(x => x.item);
}
