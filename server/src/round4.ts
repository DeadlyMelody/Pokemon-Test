// Round-4 expansion (community): live PvP rules, money-transfer tax,
// multi-component trades, market stalls + fee, 6 leaderboards, forum
// categories/views/unread, guilds, chat friends/device/professor tips,
// message privacy. Pure definitions + sanitizers; index.ts wires DB+routes,
// db.ts migrates additively.

// ---------- forum categories (admin-editable in config) ----------
export interface ForumCategory { id: string; he: string; icon: string; enabled: boolean }
export const DEFAULT_FORUM_CATEGORIES: ForumCategory[] = [
  { id: 'general', he: 'כללי', icon: '💬', enabled: true },
  { id: 'help', he: 'עזרה ושאלות', icon: '🆘', enabled: true },
  { id: 'trade', he: 'מסחר ושוק', icon: '🔁', enabled: true },
  { id: 'guilds', he: 'קבוצות', icon: '🛡️', enabled: true },
  { id: 'bugs', he: 'באגים', icon: '🐞', enabled: true },
  { id: 'events', he: 'אירועים', icon: '🎉', enabled: true },
];
export function sanitizeForumCategories(input: any): ForumCategory[] {
  if (!Array.isArray(input) || !input.length)
    return DEFAULT_FORUM_CATEGORIES.map(c => ({ ...c }));
  const out: ForumCategory[] = [];
  const seen = new Set<string>();
  for (const raw of input.slice(0, 12)) {
    const id = String(raw?.id || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const def = DEFAULT_FORUM_CATEGORIES.find(c => c.id === id);
    out.push({
      id,
      he: String(raw?.he || def?.he || id).slice(0, 40),
      icon: String(raw?.icon || def?.icon || '💬').slice(0, 4),
      enabled: raw?.enabled !== false,
    });
  }
  // The six built-ins always exist (admin may rename/disable, not delete,
  // so old threads never lose their category).
  for (const def of DEFAULT_FORUM_CATEGORIES)
    if (!seen.has(def.id)) out.push({ ...def });
  if (!out.some(c => c.enabled)) out[0].enabled = true;
  return out;
}
export const forumCategoryOf = (cats: ForumCategory[], id: any): ForumCategory =>
  cats.find(c => c.id === id) || cats.find(c => c.id === 'general') || cats[0];

// ---------- professor system tips (admin-editable) ----------
export const DEFAULT_PROFESSOR_TIPS: string[] = [
  'טיפ מהפרופסור: מהלך מאותו טיפוס כמו הפוקימון מקבל בונוס STAB של 50% נזק!',
  'טיפ מהפרופסור: בקרב PvP חי אפשר לנרמל את כל הצוות לרמה 50 — ככה מנצחת האסטרטגיה, לא הרמה.',
  'טיפ מהפרופסור: פוקימון חלש וישן נתפס הרבה יותר בקלות. החלישו לפני שזורקים כדור!',
  'טיפ מהפרופסור: Kadabra, Haunter, Machoke ו־Graveler מתפתחים רק במסחר עם שחקן אחר.',
  'טיפ מהפרופסור: בבסטה האישית בשוק אפשר למכור גם בזהב — ויש עמלת שוק קטנה על כל מכירה.',
  'טיפ מהפרופסור: הצטרפו לקבוצה (גילדה) — קופה משותפת, צ׳אט קבוצה ולוח קבוצות מחכים לכם.',
  'טיפ מהפרופסור: Dusk Ball חזק פי 3 בלילה ובמערות. שעון המשחק: יום שלם = שעתיים אמיתיות.',
  'טיפ מהפרופסור: שליחת כסף בין שחקנים כוללת מס קטן — בדקו את הסכום נטו לפני השליחה.',
];

// ---------- round-4 admin config (inside game config) ----------
export interface Round4Config {
  // Live PvP
  pvpEnabled: boolean;
  pvpTurnTimeoutSec: number;    // per-turn choice deadline
  pvpInviteTimeoutSec: number;  // invite expiry
  pvpWinSilver: number; pvpWinGold: number; pvpLoseSilver: number;
  pvpAllowLegendary: boolean;   // admin master switch over invite rules
  pvpAllowItems: boolean;
  // Money transfer
  transferTaxPct: number; transferMinSilver: number; transferMinGold: number;
  transferMaxSilver: number; transferMaxGold: number;
  // Market stall
  marketFeePct: number;         // deducted from seller proceeds
  marketGoldEnabled: boolean;   // listings may be priced in gold
  // Guilds
  guildCreateGold: number; guildMaxMembers: number; guildsEnabled: boolean;
  // Forum + professor tips
  forumCategories: ForumCategory[];
  professorTipsEnabled: boolean; professorTipMinutes: number;
  professorTips: string[];
}
export const DEFAULT_ROUND4: Round4Config = {
  pvpEnabled: true, pvpTurnTimeoutSec: 60, pvpInviteTimeoutSec: 120,
  pvpWinSilver: 1000, pvpWinGold: 0, pvpLoseSilver: 100,
  pvpAllowLegendary: true, pvpAllowItems: true,
  transferTaxPct: 5, transferMinSilver: 100, transferMinGold: 1,
  transferMaxSilver: 100000, transferMaxGold: 500,
  marketFeePct: 5, marketGoldEnabled: true,
  guildCreateGold: 50, guildMaxMembers: 50, guildsEnabled: true,
  forumCategories: DEFAULT_FORUM_CATEGORIES.map(c => ({ ...c })),
  professorTipsEnabled: true, professorTipMinutes: 30,
  professorTips: [...DEFAULT_PROFESSOR_TIPS],
};
const clampNum = (v: any, lo: number, hi: number, fb: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
};
const clampInt = (v: any, lo: number, hi: number, fb: number) =>
  Math.round(clampNum(v, lo, hi, fb));
export function sanitizeRound4(input: any): Round4Config {
  const d = DEFAULT_ROUND4;
  const src = input && typeof input === 'object' ? input : {};
  const tips = Array.isArray(src.professorTips)
    ? src.professorTips.map((t: any) => String(t || '').trim().slice(0, 300)).filter(Boolean).slice(0, 50)
    : [...d.professorTips];
  return {
    pvpEnabled: src.pvpEnabled !== false,
    pvpTurnTimeoutSec: clampInt(src.pvpTurnTimeoutSec, 10, 600, d.pvpTurnTimeoutSec),
    pvpInviteTimeoutSec: clampInt(src.pvpInviteTimeoutSec, 15, 3600, d.pvpInviteTimeoutSec),
    pvpWinSilver: clampInt(src.pvpWinSilver, 0, 1000000, d.pvpWinSilver),
    pvpWinGold: clampInt(src.pvpWinGold, 0, 100000, d.pvpWinGold),
    pvpLoseSilver: clampInt(src.pvpLoseSilver, 0, 1000000, d.pvpLoseSilver),
    pvpAllowLegendary: src.pvpAllowLegendary !== false,
    pvpAllowItems: src.pvpAllowItems !== false,
    transferTaxPct: clampNum(src.transferTaxPct, 0, 50, d.transferTaxPct),
    transferMinSilver: clampInt(src.transferMinSilver, 0, 1000000, d.transferMinSilver),
    transferMinGold: clampInt(src.transferMinGold, 0, 100000, d.transferMinGold),
    transferMaxSilver: Math.max(1, clampInt(src.transferMaxSilver, 1, 10000000, d.transferMaxSilver)),
    transferMaxGold: Math.max(1, clampInt(src.transferMaxGold, 1, 1000000, d.transferMaxGold)),
    marketFeePct: clampNum(src.marketFeePct, 0, 50, d.marketFeePct),
    marketGoldEnabled: src.marketGoldEnabled !== false,
    guildCreateGold: clampInt(src.guildCreateGold, 0, 100000, d.guildCreateGold),
    guildMaxMembers: clampInt(src.guildMaxMembers, 2, 500, d.guildMaxMembers),
    guildsEnabled: src.guildsEnabled !== false,
    forumCategories: sanitizeForumCategories(src.forumCategories),
    professorTipsEnabled: src.professorTipsEnabled !== false,
    professorTipMinutes: clampNum(src.professorTipMinutes, 1, 10080, d.professorTipMinutes),
    professorTips: tips.length ? tips : [...d.professorTips],
  };
}

// ---------- live PvP rules (chosen per invite, bounded by admin config) ----------
export interface PvpRules {
  levelMode: 'free' | '50' | '100'; // normalized level or as-is
  teamSize: 3 | 6;
  noLegendary: boolean;
  noItems: boolean;
}
export const DEFAULT_PVP_RULES: PvpRules = {
  levelMode: '50', teamSize: 3, noLegendary: true, noItems: false,
};
export function sanitizePvpRules(input: any, cfg: Round4Config = DEFAULT_ROUND4): PvpRules {
  const levelMode = ['free', '50', '100'].includes(String(input?.levelMode))
    ? String(input.levelMode) as PvpRules['levelMode'] : DEFAULT_PVP_RULES.levelMode;
  return {
    levelMode,
    teamSize: Number(input?.teamSize) === 6 ? 6 : 3,
    // Admin master switches can force the restrictions on.
    noLegendary: !cfg.pvpAllowLegendary || input?.noLegendary !== false,
    noItems: !cfg.pvpAllowItems || !!input?.noItems,
  };
}
export const pvpLevelFor = (rules: PvpRules, ownLevel: number) =>
  rules.levelMode === 'free'
    ? Math.max(1, Math.min(100, Math.floor(Number(ownLevel) || 1)))
    : Number(rules.levelMode);
export const pvpRulesHe = (r: PvpRules) => [
  r.levelMode === 'free' ? 'רמה חופשית' : `רמה מנורמלת ${r.levelMode}`,
  `${r.teamSize}v${r.teamSize}`,
  r.noLegendary ? 'בלי אגדיים' : 'אגדיים מותרים',
  r.noItems ? 'בלי פריטים' : 'פריטים מותרים',
].join(' · ');

// ---------- money: transfer tax + market fee (same math) ----------
export function taxedAmount(amount: number, pct: number) {
  const gross = Math.max(0, Math.floor(Number(amount) || 0));
  const tax = Math.min(gross, Math.ceil(gross * Math.max(0, Math.min(50, Number(pct) || 0)) / 100));
  return { gross, tax, net: gross - tax };
}
export const transferTax = taxedAmount;
export const marketFee = taxedAmount;

// ---------- device from user-agent (chat icon) ----------
export type DeviceKind = 'mobile' | 'desktop' | '';
export function deviceFromUa(ua: any): DeviceKind {
  const s = String(ua || '');
  if (!s) return '';
  return /android|iphone|ipad|ipod|mobile|windows phone/i.test(s) ? 'mobile' : 'desktop';
}
export const DEVICE_HE: Record<string, string> = { mobile: 'טלפון', desktop: 'מחשב' };
export const DEVICE_ICON: Record<string, string> = { mobile: '📱', desktop: '🖥️' };

// ---------- message privacy: who may write to me ----------
export type MessageFrom = 'all' | 'friends' | 'none';
export const sanitizeMessageFrom = (v: any): MessageFrom =>
  v === 'friends' || v === 'none' ? v : 'all';
// friends = the recipient follows the sender (they chose to hear from them)
// or the follow is mutual. Admins can always write (moderation).
export function canMessage(opts: {
  privacy: MessageFrom; senderIsAdmin?: boolean;
  recipientFollowsSender?: boolean; mutualFollow?: boolean; self?: boolean;
}): boolean {
  if (opts.self || opts.senderIsAdmin) return true;
  if (opts.privacy === 'none') return false;
  if (opts.privacy === 'friends')
    return !!(opts.recipientFollowsSender || opts.mutualFollow);
  return true;
}

// ---------- multi-component trade sides ----------
export interface TradeItem { itemId: string; qty: number }
export function sanitizeTradeItems(input: any): TradeItem[] {
  if (!Array.isArray(input)) return [];
  const byId = new Map<string, number>();
  for (const raw of input.slice(0, 20)) {
    const itemId = String(raw?.itemId || '').slice(0, 60);
    const qty = Math.max(0, Math.min(999, Math.floor(Number(raw?.qty) || 0)));
    if (itemId && qty > 0) byId.set(itemId, Math.min(999, (byId.get(itemId) || 0) + qty));
  }
  return [...byId.entries()].map(([itemId, qty]) => ({ itemId, qty }));
}

// ---------- guilds ----------
export type GuildRole = 'leader' | 'officer' | 'member';
export const GUILD_ROLE_HE: Record<string, string> = {
  leader: 'מנהיג', officer: 'קצין', member: 'חבר',
};
export const guildRoleRank = (role: any) =>
  role === 'leader' ? 3 : role === 'officer' ? 2 : role === 'member' ? 1 : 0;
// Can actor kick/change target? Strictly higher rank; leader untouchable
// except by admin (handled outside).
export const canManageMember = (actorRole: any, targetRole: any) =>
  guildRoleRank(actorRole) > guildRoleRank(targetRole) && guildRoleRank(actorRole) >= 2;
export const sanitizeGuildTag = (v: any) =>
  String(v || '').trim().toUpperCase().replace(/[^A-Z0-9א-ת]/g, '').slice(0, 5);
export const sanitizeJoinPolicy = (v: any) =>
  v === 'request' || v === 'invite' ? v : 'open';
export const JOIN_POLICY_HE: Record<string, string> = {
  open: 'הצטרפות חופשית', request: 'בקשת הצטרפות', invite: 'בהזמנה בלבד',
};

// ---------- market stall banners ----------
export const STALL_BANNERS = [
  { id: 'gold', he: 'זהב', icon: '🏆' }, { id: 'grass', he: 'דשא', icon: '🌿' },
  { id: 'water', he: 'מים', icon: '🌊' }, { id: 'fire', he: 'אש', icon: '🔥' },
  { id: 'electric', he: 'ברק', icon: '⚡' }, { id: 'psychic', he: 'על־חושי', icon: '🔮' },
  { id: 'dragon', he: 'דרקון', icon: '🐉' }, { id: 'fairy', he: 'פיה', icon: '🧚' },
] as const;
export const sanitizeStallBanner = (v: any) =>
  STALL_BANNERS.some(b => b.id === v) ? String(v) : 'gold';

// ---------- leaderboards (6 boards + PvP) ----------
export const LEADERBOARDS = [
  { id: 'wins', he: 'קרבות וניצחונות', icon: '⚔️', key: 'wins' },
  { id: 'catches', he: 'תפיסות', icon: '🎯', key: 'catches' },
  { id: 'dex', he: 'פוקידקס', icon: '📖', key: 'dex' },
  { id: 'wealth', he: 'עושר', icon: '🪙', key: 'wealth' },
  { id: 'badges', he: 'תגים ומכונים', icon: '🏅', key: 'badges' },
  { id: 'shiny', he: 'שייני', icon: '✨', key: 'shiny' },
  { id: 'pvpWins', he: 'PvP', icon: '🆚', key: 'pvpWins' },
] as const;
// Wealth in silver-equivalent using the admin exchange rate.
export const wealthOf = (silver: any, gold: any, silverPerGold: number) =>
  Math.max(0, Math.floor(Number(silver) || 0))
  + Math.max(0, Math.floor(Number(gold) || 0)) * Math.max(1, Number(silverPerGold) || 100);
