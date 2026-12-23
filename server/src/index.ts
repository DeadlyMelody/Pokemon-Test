// Pokemon Battle — standalone server (Express + PostgreSQL/SQLite).
import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { q, one, run, migrate, uid, now, usingPostgres, tx } from './db.js';
import { seedLocalSpecies, syncAllSpecies, getMove, parse } from './pokeapi.js';
import {
  getSpecies, serializeSpecies, serializeInstance, loadInstance, userPokemon, createInstance,
  grantXp, checkEvolution, bumpStat, addCurrency, notify, systemChat, computeStats,
  movesAtLevel, rand, pick, today, STAT_KEYS, xpForLevel, xpCapForLevel, addEvs, normalizeEvs, evTotal, EV_PER_STAT, EV_TOTAL,
  loadAllSpecies, getSpeciesOverrides, saveSpeciesOverride, deleteSpeciesOverride,
} from './game.js';
import { ZONES, GYMS, LEAGUE, TRAINERS, STARTERS, QUESTS, typeEffectiveness, NATURES, REGIONS, TYPE_CHART, MOVES, speciesInZone, legendaryInZone, speciesZones, speciesInRegion } from './data.js';
import { getItems, getItem, getCharacters, seedCatalog, invalidateCatalog, ITEM_KINDS, categoryOf } from './catalog.js';
import { TM_BY_MOVE } from './tm-catalog.js';
import { getRates, setRates, effectiveRates, rarityTier, rollTier, DEFAULT_RATES, RATE_TIERS, sanitizeRates,
  getLuckConfig, setLuckConfig, sanitizeLuck, DEFAULT_LUCK, luckMultiplier, boostedRates, luckPeriod } from './settings.js';
import { sanitizeRich, richPlainText, censorRichText } from './richtext.js';
import { SPECIAL_FORMS } from './forms.js';
import { buildCollections } from './collections.js';
import { RARITY_HE as GUIDE_RARITY_HE, rarityKey, rarityLabel, LEGENDARY_MIN_TRAINER,
  buildObtain, obtainMethods, evYield, recommendedNature, typeMatchups, catchTable,
  perfectStats } from './guide.js';
import { getSpeciesIndex, warmSpeciesIndex, invalidateSpeciesIndex } from './species-index.js';
import { Volatile, Combatant, defaultVolatile, ensureVolatile, tryApplyAilment, applyNamedVolatile,
  applyStatChanges, preMoveCheck, endTurnResiduals, flinchChance, statusImmune, stageMult,
  accuracyMult, effectiveSpeed as combatantSpeed, ailmentsDetail, statusTagsOf, STATUS_HE } from './ailments.js';
import zlib from 'node:zlib';

const app = express();
// gzip JSON responses (Pokedex/bootstrap payloads shrink ~85% on the wire).
app.use((req: any, res: any, next: any) => {
  if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
  const send = res.send.bind(res);
  res.send = (body: any) => {
    if (typeof body === 'string' && body.length > 1024
      && String(res.getHeader('Content-Type') || '').includes('json')) {
      res.setHeader('Content-Encoding', 'gzip');
      res.removeHeader('Content-Length');
      return send(zlib.gzipSync(body));
    }
    return send(body);
  };
  next();
});
app.use(express.json({ limit: '2.5mb' })); // rich posts may carry one compressed image
const SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';
const PORT = Number(process.env.PORT || 3000);

// ---------- auth (JWT in httpOnly cookie) ----------
const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
function signToken(userId: string, tokenVersion = 0) {
  const payload = b64({ sub: userId, tv: tokenVersion, exp: Date.now() + 30 * 24 * 3600 * 1000 });
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyToken(token: string): { sub: string; tv: number } | null {
  const [payload, sig] = (token || '').split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? { sub: data.sub, tv: Number(data.tv || 0) } : null;
  } catch { return null; }
}
function cookies(req: any) {
  const out: any = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = decodeURIComponent(v.join('='));
  }
  return out;
}
async function auth(req: any, res: any, next: any) {
  const session = verifyToken(cookies(req).session || '');
  if (!session) return res.status(401).json({ error: 'לא מחובר' });
  const user = await one('SELECT * FROM users WHERE id=?', [session.sub]);
  if (!user) return res.status(401).json({ error: 'לא מחובר' });
  if (Number(user.token_version || 0) !== session.tv)
    return res.status(401).json({ error: 'החיבור בוטל על ידי מנהל — התחבר מחדש' });
  if (Number(user.banned)) return res.status(403).json({ error: 'החשבון חסום. פנה למנהל המשחק.' });
  req.user = user;
  next();
}
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'Melody').toLowerCase();
const isBootstrapAdmin = (username: string) => (username || '').toLowerCase() === ADMIN_USERNAME;
// Cumulative field-battle counter, derived from battle_history (every finished
// battle is recorded there) — persistent and retroactive, no extra column.
async function fieldBattleStats(userId: string) {
  const r = await one(`SELECT COUNT(*) AS total,
    SUM(CASE WHEN result='won' THEN 1 ELSE 0 END) AS wins,
    SUM(CASE WHEN result='caught' THEN 1 ELSE 0 END) AS caught
    FROM battle_history WHERE user_id=? AND kind='wild'`, [userId]);
  return { total: Number(r?.total || 0), wins: Number(r?.wins || 0), caught: Number(r?.caught || 0) };
}
// Luck Boost state for a player: encounters in the current daily period
// (persisted counter, seeded by today's finished battles), current
// multiplier and effective rare-tier chances.
async function luckState(userId: string) {
  const cfg = await getLuckConfig();
  const { day, periodStart, resetsAt } = luckPeriod(cfg.resetHour);
  const [row, hist, rates] = await Promise.all([
    one('SELECT count FROM daily_encounters WHERE user_id=? AND day=?', [userId, day]),
    one("SELECT COUNT(*) AS c FROM battle_history WHERE user_id=? AND kind='wild' AND created_at>=?", [userId, periodStart]),
    getRates(),
  ]);
  // Persisted counter is authoritative once present (admin reset writes 0);
  // before that, seed from today's finished battles.
  const countToday = row ? Number(row.count || 0) : Number(hist?.c || 0);
  const multiplier = luckMultiplier(cfg, countToday);
  const eff = effectiveRates(boostedRates(rates, multiplier));
  const base = effectiveRates(rates);
  const nextTier = cfg.tiers.find(t => countToday < t.upTo) || null;
  return { enabled: cfg.enabled, resetHour: cfg.resetHour, tiers: cfg.tiers, day,
    countToday, multiplier, resetsAt, nextTierAt: nextTier?.upTo ?? null,
    chances: { uncommon: eff.uncommon, rare: eff.rare, veryRare: eff.veryRare, legendary: eff.legendary },
    baseChances: { uncommon: base.uncommon, rare: base.rare, veryRare: base.veryRare, legendary: base.legendary } };
}
async function bumpDailyEncounters(userId: string) {
  const cfg = await getLuckConfig();
  const { day } = luckPeriod(cfg.resetHour);
  const state = await luckState(userId);
  await run(`INSERT INTO daily_encounters (user_id,day,count) VALUES (?,?,?)
    ON CONFLICT(user_id,day) DO UPDATE SET count=excluded.count`,
    [userId, day, state.countToday + 1]);
  return state; // state BEFORE this encounter (multiplier that applies to it)
}
async function adminOnly(req: any, res: any, next: any) {
  if (!Number(req.user?.is_admin)) return res.status(403).json({ error: 'אין הרשאת מנהל' });
  next();
}
async function adminLog(req: any, action: string, target = '', details = '') {
  await run('INSERT INTO admin_log (id,admin_id,admin_name,action,target,details,created_at) VALUES (?,?,?,?,?,?,?)',
    [uid(), req.user.id, req.user.username, action, String(target), String(details).slice(0, 500), now()]);
}
// VIP = admin (e.g. Melody) or a veteran trainer (level 10+, same bar as
// the VIP chat tag). Gates the premium field zone.
export const isVipUser = (u: any) => !!Number(u?.is_admin) || Number(u?.level || 0) >= 10;
const publicUser = (u: any) => ({
  id: u.id, username: u.username, trainerName: u.trainer_name,
  // EXP is capped at the level ceiling on read too, so a legacy/over-max
  // row can never display above its maximum.
  level: Math.max(1, Math.min(100, Math.floor(Number(u.level) || 1))),
  xp: Math.max(0, Math.min(Number(u.xp) || 0, xpCapForLevel(Math.max(1, Math.min(100, Math.floor(Number(u.level) || 1)))))),
  xpNext: xpCapForLevel(Math.max(1, Math.min(100, Math.floor(Number(u.level) || 1)))),
  silver: u.silver, gold: u.gold, candies: u.candies,
  region: u.region, badges: parse(u.badges, []), stats: parse(u.stats, {}),
  dailyStreak: u.daily_streak, createdAt: u.created_at,
  isAdmin: !!Number(u.is_admin), isVip: isVipUser(u), avatar: u.trainer_avatar || '',
  mutedUntil: Number(u.muted_until || 0),
  profilePic: u.profile_pic || '', profileBg: u.profile_bg || 'sky',
  profileFrame: u.profile_frame || 'classic', ownedFrames: parse(u.owned_frames, []),
  status: u.profile_status || '', bio: u.bio || '',
  privacyTeam: !!Number(u.privacy_team), privacyStats: !!Number(u.privacy_stats),
  featuredSpecies: Number(u.featured_species || 0), lastSeen: Number(u.last_seen || 0),
});

// ---------- profile customization catalogs ----------
// Frames: some free, some bought with gold (foundation for a frame shop).
export const PROFILE_FRAMES = [
  { id: 'classic', label: 'קלאסי', gold: 0 },
  { id: 'grass', label: 'דשא', gold: 0 },
  { id: 'water', label: 'מים', gold: 0 },
  { id: 'fire', label: 'אש', gold: 0 },
  { id: 'electric', label: 'ברק', gold: 30 },
  { id: 'gold', label: 'זהב מלכותי', gold: 50 },
  { id: 'rainbow', label: 'קשת', gold: 80 },
  { id: 'galaxy', label: 'גלקסיה', gold: 120 },
  { id: 'shiny', label: 'שייני נוצץ', gold: 150 },
  { id: 'master', label: 'מאסטר', gold: 200 },
];
export const PROFILE_BGS = ['sky','night','field','beach','mountain','desert','city','snow','center','farm',
  'sunset','ocean','forest','volcano','purple','pink'];
const ownedFrameIds = (u: any) => {
  const owned = new Set<string>(parse(u.owned_frames, []));
  for (const f of PROFILE_FRAMES) if (f.gold === 0) owned.add(f.id);
  return [...owned];
};
async function profilePayload(target: any, viewer: any) {
  const self = target.id === viewer.id;
  const hideTeam = !self && Number(target.privacy_team) === 1;
  const hideStats = !self && Number(target.privacy_stats) === 1;
  const [team, followers, following, isFollowing, caught, total, shiny] = await Promise.all([
    hideTeam ? Promise.resolve([]) : userPokemon(target.id, 'team'),
    q(`SELECT u.id, u.username, u.trainer_name, u.level, u.trainer_avatar, u.profile_pic, u.profile_frame, u.last_seen
       FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.following_id=? ORDER BY f.created_at DESC LIMIT 100`, [target.id]),
    q(`SELECT u.id, u.username, u.trainer_name, u.level, u.trainer_avatar, u.profile_pic, u.profile_frame, u.last_seen
       FROM follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=? ORDER BY f.created_at DESC LIMIT 100`, [target.id]),
    one('SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?', [viewer.id, target.id]),
    one('SELECT COUNT(DISTINCT species_id) AS c FROM pokemon_instances WHERE user_id=?', [target.id]),
    one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=?', [target.id]),
    one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND shiny=1', [target.id]),
  ]);
  const mini = (r: any) => ({ id: r.id, username: r.username, trainerName: r.trainer_name, level: r.level,
    avatar: r.trainer_avatar || '', profilePic: r.profile_pic || '', profileFrame: r.profile_frame || 'classic',
    online: Number(r.last_seen || 0) > now() - 10 * 60 * 1000 });
  const pub = publicUser(target);
  return {
    user: { ...pub, silver: self ? pub.silver : undefined, gold: self ? pub.gold : undefined,
      candies: self ? pub.candies : undefined, mutedUntil: undefined,
      stats: hideStats ? null : pub.stats, ownedFrames: self ? ownedFrameIds(target) : undefined },
    self, team, teamHidden: hideTeam, statsHidden: hideStats,
    fieldBattles: hideStats ? null : await fieldBattleStats(target.id),
    caughtCount: hideStats ? null : Number(caught?.c || 0),
    totalPokemon: hideStats ? null : Number(total?.c || 0),
    shinyCount: hideStats ? null : Number(shiny?.c || 0),
    followers: followers.map(mini), following: following.map(mini),
    isFollowing: !!isFollowing,
    online: Number(target.last_seen || 0) > now() - 10 * 60 * 1000,
    frames: PROFILE_FRAMES, backgrounds: PROFILE_BGS,
  };
}
const WEATHERS = [
  { id:'sun', he:'שמש חזקה', icon:'☀️', type:'fire', desc:'מהלכי אש חזקים ב־20%' },
  { id:'rain', he:'גשם', icon:'🌧️', type:'water', desc:'מהלכי מים חזקים ב־20%' },
  { id:'storm', he:'סופת ברקים', icon:'⛈️', type:'electric', desc:'מהלכי חשמל חזקים ב־20%' },
  { id:'bloom', he:'פריחה', icon:'🌸', type:'grass', desc:'מהלכי עשב חזקים ב־20%' },
  { id:'snow', he:'שלג', icon:'❄️', type:'ice', desc:'מהלכי קרח חזקים ב־20%' },
  { id:'sand', he:'סופת חול', icon:'🏜️', type:'ground', desc:'מהלכי אדמה חזקים ב־20%' },
  { id:'fog', he:'ערפל רוחות', icon:'🌫️', type:'ghost', desc:'מהלכי רוח חזקים ב־20%' },
];
export function dailyWeather(zoneId?: string) {
  const d = new Date(); const seed = d.getFullYear()*372 + (d.getMonth()+1)*31 + d.getDate();
  // Sandstorms belong in cave/volcano, snow on the peak, fog at the haunted
  // house — weather must make sense for the zone it is shown in.
  const allowed: Record<string, string[]> = {
    meadow: ['sun','rain','bloom','storm'], lake: ['sun','rain','storm'],
    beach: ['sun','rain','storm'], cave: ['sand','fog','storm'],
    haunted: ['fog','rain','storm'], volcano: ['sun','sand','storm'],
    dojo: ['sun','rain','storm'], premium: ['sun','rain','storm','bloom','snow'],
  };
  const pool = zoneId && allowed[zoneId] ? WEATHERS.filter(w => allowed[zoneId].includes(w.id)) : WEATHERS.filter(w => w.id !== 'sand');
  return pool[seed % pool.length];
}
const wrap = (fn: any) => (req: any, res: any) => fn(req, res).catch((e: any) => {
  console.error(e); res.status(500).json({ error: e.message || 'שגיאת שרת' });
});
async function inventory(userId: string) {
  const rows = await q('SELECT * FROM inventory WHERE user_id=? AND qty>0', [userId]);
  const items = await getItems();
  return rows.map(r => ({ itemId: r.item_id, qty: r.qty, ...(items[r.item_id] || { he: r.item_id, kind: 'food', desc: '', icon: '🎒' }) }));
}
async function giveItem(userId: string, itemId: string, qty: number) {
  await run(`INSERT INTO inventory (user_id,item_id,qty) VALUES (?,?,?)
    ON CONFLICT(user_id,item_id) DO UPDATE SET qty = inventory.qty + excluded.qty`, [userId, itemId, qty]);
}
async function takeItem(userId: string, itemId: string, qty = 1): Promise<boolean> {
  const row = await one('SELECT qty FROM inventory WHERE user_id=? AND item_id=?', [userId, itemId]);
  if (!row || row.qty < qty) return false;
  await run('UPDATE inventory SET qty=qty-? WHERE user_id=? AND item_id=?', [qty, userId, itemId]);
  return true;
}
async function itemQty(userId: string, itemId: string): Promise<number> {
  const row = await one('SELECT qty FROM inventory WHERE user_id=? AND item_id=?', [userId, itemId]);
  return Math.max(0, Number(row?.qty || 0));
}
// Remaining PP per move, persisted on the instance (move_pp JSON map;
// a move absent from the map is at full PP). The column is added lazily
// here so PP survives battles/restarts without a schema-file change.
let movePpColumnReady: Promise<void> | null = null;
function ensureMovePpColumn(): Promise<void> {
  if (!movePpColumnReady) {
    movePpColumnReady = (async () => {
      try { await run("ALTER TABLE pokemon_instances ADD COLUMN move_pp TEXT DEFAULT '{}'"); }
      catch (e: any) {
        if (!/duplicate column|already exists/i.test(String(e?.message || e))) throw e;
      }
    })().catch((e) => { movePpColumnReady = null; throw e; });
  }
  return movePpColumnReady;
}
async function readMovePp(instanceId: string): Promise<Record<string, number>> {
  await ensureMovePpColumn();
  const row = await one('SELECT move_pp FROM pokemon_instances WHERE id=?', [instanceId]);
  const raw = parse(row?.move_pp, {});
  const out: Record<string, number> = {};
  if (raw && typeof raw === 'object')
    for (const [k, v] of Object.entries(raw)) out[k] = Math.max(0, Math.floor(Number(v) || 0));
  return out;
}
async function writeMovePp(instanceId: string, pp: Record<string, number>) {
  await ensureMovePpColumn();
  await run('UPDATE pokemon_instances SET move_pp=? WHERE id=?', [JSON.stringify(pp), instanceId]);
}
// A healing item is wasted at full / near-full HP: block it (not consumed,
// no turn spent) when the missing HP is tiny in absolute or relative terms.
const healWouldWaste = (hp: number, maxHp: number) =>
  hp >= maxHp || (maxHp - hp) <= Math.max(5, Math.ceil(maxHp * 0.05));

app.post('/api/auth/register', wrap(async (req: any, res: any) => {
  const { username, password, trainerName } = req.body || {};
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username || '')) return res.status(400).json({ error: 'שם משתמש: 3–20 אותיות אנגליות/מספרים' });
  if (!password || password.length < 6) return res.status(400).json({ error: 'סיסמה קצרה מדי (לפחות 6 תווים)' });
  const exists = await one('SELECT id FROM users WHERE username=?', [username]);
  if (exists) return res.status(409).json({ error: 'שם המשתמש תפוס' });
  const id = uid();
  await run(`INSERT INTO users (id,username,password_hash,trainer_name,created_at,last_seen,is_admin) VALUES (?,?,?,?,?,?,?)`,
    [id, username, await bcrypt.hash(password, 10), trainerName || username, now(), now(), isBootstrapAdmin(username) ? 1 : 0]);
  for (const [item, qty] of [['poke-ball', 10], ['potion', 5], ['oran-berry', 3]] as any) await giveItem(id, item, qty);
  await systemChat(`🎉 מאמן חדש הצטרף לעולם: ${trainerName || username}!`);
  res.cookie('session', signToken(id, 0), { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 });
  res.json({ user: publicUser(await one('SELECT * FROM users WHERE id=?', [id])), needsStarter: true });
}));
app.post('/api/auth/login', wrap(async (req: any, res: any) => {
  const { username, password } = req.body || {};
  const user = await one('SELECT * FROM users WHERE username=?', [username || '']);
  if (!user || !(await bcrypt.compare(password || '', user.password_hash)))
    return res.status(401).json({ error: 'שם משתמש או סיסמה שגויים' });
  if (Number(user.banned)) return res.status(403).json({ error: 'החשבון חסום. פנה למנהל המשחק.' });
  if (isBootstrapAdmin(user.username) && !Number(user.is_admin)) {
    await run('UPDATE users SET is_admin=1 WHERE id=?', [user.id]); user.is_admin = 1;
  }
  await run('UPDATE users SET last_seen=? WHERE id=?', [now(), user.id]);
  res.cookie('session', signToken(user.id, Number(user.token_version || 0)), { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 });
  const team = await userPokemon(user.id, 'team');
  res.json({ user: publicUser(user), needsStarter: team.length === 0 });
}));
app.post('/api/auth/logout', (_req: any, res: any) => { res.clearCookie('session'); res.json({ ok: true }); });

app.get('/api/bootstrap', auth, wrap(async (req: any, res: any) => {
  const u = req.user;
  const [team, pc, inv, notifs, synced, recentRows, online, allSp] = await Promise.all([
    userPokemon(u.id, 'team'), userPokemon(u.id, 'pc'), inventory(u.id),
    q('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 20', [u.id]),
    one('SELECT COUNT(*) AS c FROM species_cache WHERE synced_at>0'),
    q(`SELECT p.species_id, p.level, p.shiny, p.caught_at, u.trainer_name
       FROM pokemon_instances p JOIN users u ON u.id=p.user_id
       ORDER BY p.caught_at DESC LIMIT 30`),
    one('SELECT COUNT(*) AS c FROM users WHERE last_seen > ?', [now() - 10 * 60 * 1000]),
    loadAllSpecies(),
  ]);
  const spById = new Map(allSp.map((sp: any) => [sp.id, sp]));
  const recentCatches = [];
  for (const r of recentRows) {
    const sp = spById.get(Number(r.species_id)) || await getSpecies(Number(r.species_id));
    if (sp) recentCatches.push({ ...r, name: sp.name, hebrew_name: sp.hebrew,
      sprite: r.shiny ? sp.spriteShiny : sp.sprite,
      rarity: r.shiny ? 'shiny' : rarityTier(sp) });
  }
  await run('UPDATE users SET last_seen=? WHERE id=?', [now(), u.id]);
  res.json({
    user: publicUser(u), team, pcCount: pc.length, inventory: inv,
    notifications: notifs, unreadMessages: Number((await one('SELECT COUNT(*) AS c FROM messages WHERE to_user=? AND read=0', [u.id]))?.c || 0),
    speciesTotal: allSp.length, speciesSynced: Number(synced?.c || 0),
    recentCatches,
    online: Math.max(1, Number(online?.c || 1)),
    starters: STARTERS, zones: ZONES.map(z => ({ ...z, vipOnly: !!z.premium, examples: (z.premium
        ? allSp.filter((sp: any) => speciesInRegion(sp, u.region) && sp.wild !== false).sort((a: any, b: any) => b.bst - a.bst)
        : allSp.filter((sp: any) => speciesInRegion(sp, u.region)
            && (speciesInZone(sp, z) || legendaryInZone(sp, z))).sort((a: any, b: any) => a.bst - b.bst))
        .slice(0, 6).map((sp: any) => ({ id: sp.id, name: sp.name, hebrew: sp.hebrew, sprite: sp.sprite })) })), items: await getItems(), characters: (await getCharacters()).filter(c => c.active), gyms: GYMS, league: LEAGUE, trainers: TRAINERS, quests: QUESTS,
    fieldLevels: fieldLevelInfo(await gameConfig(), u.level),
    dailyAvailable: u.daily_last !== today(), wheelAvailable: u.wheel_last !== today(), winterAvailable: u.winter_last !== today(),
    weather: dailyWeather(), serverTime: now(),
    fieldBattles: await fieldBattleStats(u.id),
    luck: await luckState(u.id),
    caughtCount: Number((await one('SELECT COUNT(DISTINCT species_id) AS c FROM pokemon_instances WHERE user_id=?', [u.id]))?.c || 0),
    totalPokemon: Number((await one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=?', [u.id]))?.c || 0),
  });
}));

app.post('/api/starter', auth, wrap(async (req: any, res: any) => {
  const team = await userPokemon(req.user.id, 'team');
  if (team.length) return res.status(400).json({ error: 'כבר יש לך צוות' });
  const speciesId = Number(req.body.speciesId);
  const valid = Object.values(STARTERS).flat().includes(speciesId);
  if (!valid) return res.status(400).json({ error: 'בחירה לא תקינה' });
  const created = await createInstance(req.user.id, speciesId, 5, { happiness: 90, origin: 'starter' });
  res.json({ pokemon: created!.pub });
}));

// ---------- species / pokedex ----------
const formSprite = (id: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
const formArtwork = (id: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
app.get('/api/species', auth, wrap(async (req: any, res: any) => {
  const { search = '', type = '', gen = '', caught = '', sort = 'id', page = '1', zone = '', rarity = '', form = '', obtain = '' } = req.query;
  // Precomputed slim index (see species-index.ts) — no DB scan, no
  // obtain-method recomputation per request.
  const [idx, ownedRows] = await Promise.all([
    getSpeciesIndex(),
    q('SELECT DISTINCT species_id FROM pokemon_instances WHERE user_id=?', [req.user.id]),
  ]);
  const owned = new Set(ownedRows.map((r: any) => Number(r.species_id)));
  const isCaught = (s: any) => owned.has(s.baseId || s.id);
  let list = form === 'mega' || form === 'primal' ? idx.formList.filter((s: any) => s.form === form)
    : form === 'all' ? [...idx.baseList, ...idx.formList] : idx.baseList;
  if (search) list = list.filter((s: any) => s.name.includes(String(search).toLowerCase().replace(/\s+/g, '-')) || s.hebrew.includes(search) || String(s.id) === search || String(s.baseId || '') === search);
  if (type) list = list.filter((s: any) => s.types.includes(type));
  if (gen) list = list.filter((s: any) => s.generation === Number(gen));
  if (zone) list = list.filter((s: any) => s.zones.includes(String(zone)));
  if (rarity) list = list.filter((s: any) => s.rarity === String(rarity));
  if (obtain) list = list.filter((s: any) => (s.obtain || []).includes(String(obtain)));
  if (caught === 'yes') list = list.filter(isCaught);
  if (caught === 'no') list = list.filter((s: any) => !isCaught(s));
  if (sort === 'bst') list = [...list].sort((a: any, b: any) => b.bst - a.bst);
  if (sort === 'speed') list = [...list].sort((a: any, b: any) => b.base.spe - a.base.spe);
  const per = 60, p = Math.max(1, Number(page));
  res.json({
    total: list.length, page: p, pages: Math.ceil(list.length / per),
    items: list.slice((p - 1) * per, p * per).map((s: any) => ({ ...s, caught: isCaught(s) })),
    global: { ...idx.global, caughtCount: owned.size },
  });
}));
app.get('/api/species/:id', auth, wrap(async (req: any, res: any) => {
  const formDef = /^\d+$/.test(req.params.id)
    ? SPECIAL_FORMS.find(f => f.formId === Number(req.params.id)) : undefined;
  const baseSp = formDef ? await getSpecies(formDef.baseId)
    : /^\d+$/.test(req.params.id) ? await getSpecies(Number(req.params.id))
    : (await loadAllSpecies(true)).find((s: any) => s.name.toLowerCase() === req.params.id.replace(/\s+/g,'-').toLowerCase()) || null;
  if (!baseSp || (baseSp.active === false && !Number(req.user.is_admin))) return res.status(404).json({ error: 'לא נמצא' });
  const sp: any = formDef ? { ...baseSp, id: formDef.formId, baseId: formDef.baseId, name: formDef.name,
    form: formDef.kind, types: formDef.types, base: formDef.base,
    bst: Object.values(formDef.base).reduce((a: number, n: any) => a + n, 0),
    sprite: formSprite(formDef.formId), spriteShiny: formSprite(formDef.formId),
    artwork: formArtwork(formDef.formId) } : { ...baseSp, form: '' };
  const all = (await getSpeciesIndex()).all;
  const rank = [...all].sort((a: any, b: any) => b.bst - a.bst).findIndex((s: any) => s.id === (sp.baseId || sp.id)) + 1;
  const byId = new Map(all.map((s: any) => [s.id, s]));
  const chainIds = new Set<number>([sp.baseId || sp.id]);
  // ancestors
  let frontier = [sp.baseId || sp.id];
  while (frontier.length) {
    const next: number[] = [];
    for (const s of all) for (const e of (s.evolutions || []))
      if (frontier.includes(e.to) && !chainIds.has(s.id)) { chainIds.add(s.id); next.push(s.id); }
    frontier = next;
  }
  // descendants (all branches, e.g. Eevee x8)
  frontier = [...chainIds];
  while (frontier.length) {
    const next: number[] = [];
    for (const id of frontier) for (const e of (byId.get(id)?.evolutions || []))
      if (!chainIds.has(e.to)) { chainIds.add(e.to); next.push(e.to); }
    frontier = next;
  }
  const chain = all.filter((s: any) => chainIds.has(s.id)).sort((a: any, b: any) => a.id - b.id);
  const moves = await Promise.all(sp.learnset.slice(0, 40)
    .map(async (l: any) => ({ ...l, ...(await getMove(l.move)) })));
  // ---- guide page data, computed from the real mechanics ----
  const baseId = sp.baseId || sp.id;
  const rates = await getRates();
  const fl = fieldLevelInfo(await gameConfig(), req.user.level);
  const badges = parse(req.user.badges, []).length;
  const obtain = buildObtain(sp, all, rates,
    { region: req.user.region || 'Kanto', level: req.user.level, badges, vip: isVipUser(req.user) }, fl, sp.form || '');
  const items = await getItems();
  const balls = Object.values(items).filter((i: any) => i.kind === 'ball' && i.active !== false)
    .sort((a: any, b: any) => (a.power || 1) - (b.power || 1));
  const tmItems = Object.values(items).filter((i: any) => i.kind === 'tm' && i.active !== false && i.move);
  const tmDefs = await Promise.all(tmItems.map((i: any) => TM_BY_MOVE[i.move] || getMove(i.move)));
  const tmMoves = tmItems.map((item: any, i: number) => ({ item, moveDef: tmDefs[i] }))
    .filter(({ item, moveDef }: any) => sp.learnset.some((l: any) => l.move === item.move)
      || sp.types.includes(moveDef.type) || moveDef.type === 'normal')
    .map(({ item, moveDef }: any) => ({ itemId: item.id, he: item.he, en: item.en, sprite: item.sprite,
      price: item.price, gold: item.gold || 0, reusable: !!item.reusable, move: item.move,
      type: moveDef.type, power: moveDef.power, accuracy: moveDef.accuracy, pp: moveDef.pp, cls: moveDef.cls }));
  tmMoves.sort((a: any, b: any) => (b.power || 0) - (a.power || 0));
  const mine = await one(`SELECT COUNT(*) AS c, MAX(level) AS best, SUM(shiny) AS shinies
    FROM pokemon_instances WHERE user_id=? AND species_id=?`, [req.user.id, baseId]);
  const serverRow = await one(`SELECT COUNT(*) AS c, COUNT(DISTINCT user_id) AS owners
    FROM pokemon_instances WHERE species_id=?`, [baseId]);
  const topTrainers = await q(`SELECT u.username, u.trainer_name, u.level AS trainer_level,
      COUNT(*) AS c, MAX(p.level) AS best, SUM(p.shiny) AS shinies
    FROM pokemon_instances p JOIN users u ON u.id = p.user_id
    WHERE p.species_id = ?
    GROUP BY u.id, u.username, u.trainer_name, u.level
    ORDER BY best DESC, trainer_level DESC LIMIT 5`, [baseId]);
  const nature = recommendedNature(sp);
  const guide = {
    obtain,
    rarityHe: rarityLabel(sp),
    shinyPct: Math.min(100, rates.shiny),
    shinyOneIn: rates.shiny > 0 ? Math.round(100 / Math.min(100, rates.shiny)) : 0,
    ev: evYield(sp),
    myDex: { caught: Number(mine?.c || 0) > 0, owned: Number(mine?.c || 0),
      bestLevel: Number(mine?.best || 0), shinies: Number(mine?.shinies || 0) },
    serverCount: Number(serverRow?.c || 0), serverOwners: Number(serverRow?.owners || 0),
    catchTable: catchTable(sp, balls),
    perfect100: perfectStats(sp, nature.id),
    recommendedNature: nature,
    matchups: typeMatchups(sp.types),
    tmMoves,
    topTrainers: topTrainers.map((t: any) => ({ username: t.username, trainerName: t.trainer_name,
      trainerLevel: t.trainer_level, count: Number(t.c), bestLevel: Number(t.best),
      shinies: Number(t.shinies || 0) })),
  };
  res.json({ species: { ...sp, zones: formDef ? [] : speciesZones(sp), region: REGIONS[sp.generation] || '', rarity: rarityKey(sp), rarityHe: rarityLabel(sp) }, rank, total: all.length, chain, moves, guide });
}));

// ---------- collection book ----------
async function collectionsForUser(userId: string) {
  const species = await loadAllSpecies();
  const byId = new Map(species.map((s: any) => [s.id, s]));
  const owned = new Set((await q('SELECT DISTINCT species_id FROM pokemon_instances WHERE user_id=?', [userId]))
    .map((r: any) => Number(r.species_id)));
  const shinyCount = Number((await one(
    'SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND shiny=1', [userId]))?.c || 0);
  const claims = new Map((await q('SELECT * FROM collection_claims WHERE user_id=?', [userId]))
    .map((r: any) => [r.collection_id, r]));
  const collections = buildCollections(species).map(c => {
    const members = c.speciesIds.map(id => {
      const s: any = byId.get(id);
      return { id, name: s.name, sprite: s.sprite, artwork: s.artwork, types: s.types, caught: owned.has(id) };
    });
    const total = c.shinyGoal || members.length;
    const caughtCount = c.shinyGoal ? Math.min(shinyCount, c.shinyGoal)
      : members.filter(m => m.caught).length;
    return {
      id: c.id, title: c.title, desc: c.desc, kind: c.kind, gen: c.gen, type: c.type || '',
      region: c.gen ? REGIONS[c.gen] : 'מיוחד', reward: c.reward,
      species: members, total, caughtCount,
      complete: total > 0 && caughtCount >= total,
      claimed: claims.has(c.id), claimedAt: claims.get(c.id)?.claimed_at || 0,
    };
  });
  return { collections, shinyCount };
}
app.get('/api/collections', auth, wrap(async (req: any, res: any) => {
  res.json(await collectionsForUser(req.user.id));
}));
app.post('/api/collections/:id/claim', auth, wrap(async (req: any, res: any) => {
  const { collections } = await collectionsForUser(req.user.id);
  const col = collections.find(c => c.id === req.params.id);
  if (!col) return res.status(404).json({ error: 'האוסף לא נמצא' });
  if (col.claimed) return res.status(409).json({ error: 'הפרס כבר נאסף' });
  if (!col.complete) return res.status(400).json({ error: `האוסף עוד לא הושלם (${col.caughtCount}/${col.total})` });
  // Insert the claim first: the PK makes double-claims impossible even
  // under concurrent requests.
  try {
    await run('INSERT INTO collection_claims (user_id,collection_id,reward,claimed_at) VALUES (?,?,?,?)',
      [req.user.id, col.id, col.reward, now()]);
  } catch (e: any) {
    if (/unique|duplicate|constraint/i.test(String(e?.message || e)))
      return res.status(409).json({ error: 'הפרס כבר נאסף' });
    throw e;
  }
  await addCurrency(req.user.id, 'gold', col.reward);
  await notify(req.user.id, `📖 השלמת את האוסף "${col.title}" וקיבלת ${col.reward} זהב!`);
  const user = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, reward: col.reward, gold: user.gold, collection: col.id });
}));

// ---------- team / pc / care ----------
app.get('/api/pokemon', auth, wrap(async (req: any, res: any) => {
  res.json({ team: await userPokemon(req.user.id, 'team'), pc: await userPokemon(req.user.id, 'pc') });
}));
app.post('/api/pokemon/:id/move', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const to = req.body.to === 'team' ? 'team' : 'pc';
  if (to === 'team') {
    const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
    if (Number(c.c) >= 6) return res.status(400).json({ error: 'השישייה מלאה' });
  } else {
    const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
    if (Number(c.c) <= 1) return res.status(400).json({ error: 'חייב להישאר לפחות אחד בצוות' });
  }
  await run('UPDATE pokemon_instances SET location=? WHERE id=?', [to, req.params.id]);
  res.json({ ok: true });
}));
app.post('/api/pokemon/:id/care', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const action = req.body.action;
  let gain = action === 'feed' ? 12 : action === 'play' ? 8 : 5;
  if (action === 'feed' && !(await takeItem(req.user.id, 'berry'))) return res.status(400).json({ error: 'אין פירות בתיק' });
  const happiness = Math.min(255, loaded.row.happiness + gain);
  await run('UPDATE pokemon_instances SET happiness=? WHERE id=?', [happiness, req.params.id]);
  await bumpStat(req.user.id, 'pets', 1);
  const evo = await checkEvolution(req.params.id, 'level');
  res.json({ happiness, evolvedTo: evo });
}));
app.post('/api/pokemon/:id/evolve-stone', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const itemId = req.body.itemId;
  if (!(await takeItem(req.user.id, itemId))) return res.status(400).json({ error: 'האבן לא בתיק' });
  const evo = await checkEvolution(req.params.id, 'stone', itemId);
  if (!evo) { await giveItem(req.user.id, itemId, 1); return res.status(400).json({ error: 'האבן לא מתאימה לפוקימון הזה' }); }
  res.json({ evolvedTo: evo });
}));
// ---------- EV training ----------
export const EV_TRAIN = { gainPerSession: 4, silverPerSession: 160, resetGold: 15, resetStatGold: 5 };
app.post('/api/pokemon/:id/ev-train', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const stat = String(req.body.stat || '');
  if (!STAT_KEYS.includes(stat)) return res.status(400).json({ error: 'בחר סטט לאימון' });
  const sessions = [1, 5, 10].includes(Number(req.body.sessions)) ? Number(req.body.sessions) : 1;
  const pub = loaded.pub;
  const room = Math.min(EV_PER_STAT - (pub.evs?.[stat] || 0), EV_TOTAL - (pub.evTotal || 0));
  if (room <= 0) return res.status(400).json({ error: (pub.evs?.[stat] || 0) >= EV_PER_STAT
    ? 'הסטט הזה כבר מלא ב-EV (252)' : 'סך ה-EV מלא (510) — אפס EV כדי לאמן אחרת' });
  const want = sessions * EV_TRAIN.gainPerSession;
  const gain = Math.min(want, room);
  const cost = Math.ceil(gain / EV_TRAIN.gainPerSession) * EV_TRAIN.silverPerSession;
  const u = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
  if (Number(u.silver) < cost) return res.status(400).json({ error: `אין מספיק כסף — האימון עולה ${cost}` });
  await addCurrency(req.user.id, 'silver', -cost);
  const gained = await addEvs(req.params.id, { [stat]: gain });
  const after = await loadInstance(req.params.id);
  res.json({ ok: true, evGained: gained, cost, pokemon: after!.pub, silver: Number(u.silver) - cost });
}));
app.post('/api/pokemon/:id/ev-reset', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const stat = req.body.stat ? String(req.body.stat) : '';
  if (stat && !STAT_KEYS.includes(stat)) return res.status(400).json({ error: 'סטט לא מוכר' });
  const evs = normalizeEvs(loaded.pub.evs || {});
  if (stat ? !evs[stat] : evTotal(evs) === 0) return res.status(400).json({ error: 'אין EV לאפס' });
  const cost = stat ? EV_TRAIN.resetStatGold : EV_TRAIN.resetGold;
  const u = await one('SELECT gold FROM users WHERE id=?', [req.user.id]);
  if (Number(u.gold) < cost) return res.status(400).json({ error: `איפוס EV עולה ${cost} זהב` });
  await addCurrency(req.user.id, 'gold', -cost);
  if (stat) evs[stat] = 0; else for (const k of STAT_KEYS) evs[k] = 0;
  await run('UPDATE pokemon_instances SET evs=? WHERE id=?', [JSON.stringify(evs), req.params.id]);
  const after = await loadInstance(req.params.id);
  // Keep current HP within the (possibly lower) new max.
  if (after!.row.hp > after!.pub.maxHp) await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [after!.pub.maxHp, req.params.id]);
  res.json({ ok: true, cost, pokemon: (await loadInstance(req.params.id))!.pub, gold: Number(u.gold) - cost });
}));
app.post('/api/heal', auth, wrap(async (req: any, res: any) => {
  const team = await userPokemon(req.user.id, 'team');
  await ensureMovePpColumn();
  // Pokemon Center restores HP and PP alike.
  for (const p of team) await run("UPDATE pokemon_instances SET hp=?, move_pp='{}' WHERE id=?", [p.maxHp, p.id]);
  res.json({ ok: true, healed: team.length, team: await userPokemon(req.user.id, 'team') });
}));
app.post('/api/pokemon/:id/use-item', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const item = await getItem(req.body.itemId);
  if (!item) return res.status(400).json({ error: 'פריט לא מוכר' });
  const pub = loaded.pub;
  if (item.kind === 'tm') {
    const moveName = item.move || '';
    if (!moveName) return res.status(400).json({ error: 'לפריט הזה לא הוגדר מהלך ללימוד' });
    const owned = await one('SELECT qty FROM inventory WHERE user_id=? AND item_id=?', [req.user.id, req.body.itemId]);
    if (!owned || owned.qty < 1) return res.status(400).json({ error: 'הפריט לא בתיק' });
    if (pub.moves.includes(moveName)) return res.status(400).json({ error: 'הפוקימון כבר יודע את המהלך הזה' });
    const moveDef = await getMove(moveName);
    const compatible = loaded.species.learnset.some((l: any) => l.move === moveName)
      || pub.types.includes(moveDef.type) || moveDef.type === 'normal';
    if (!compatible && !req.body.confirmIncompatible)
      return res.status(409).json({ error: 'המהלך לא מתאים באופן טבעי לפוקימון הזה', needsConfirm: true,
        warning: `${displayName(pub)} לא לומד ${moveName} באופן טבעי. ללמד בכל זאת?` });
    let moves = [...pub.moves];
    if (moves.length >= 4) {
      const replace = String(req.body.replaceMove || '');
      if (!moves.includes(replace))
        return res.status(409).json({ error: 'יש כבר 4 מהלכים — בחר מהלך להחלפה', needsReplace: true, moves });
      moves = moves.map(m => m === replace ? moveName : m);
    } else moves.push(moveName);
    if (!item.reusable && !(await takeItem(req.user.id, req.body.itemId)))
      return res.status(400).json({ error: 'הפריט לא בתיק' });
    await run('UPDATE pokemon_instances SET moves=? WHERE id=?', [JSON.stringify(moves), req.params.id]);
    // A newly learned move starts at full PP; drop stale PP entries.
    const pp = await readMovePp(req.params.id);
    for (const k of Object.keys(pp)) if (!moves.includes(k)) delete pp[k];
    delete pp[moveName];
    await writeMovePp(req.params.id, pp);
    return res.json({ ok: true, learned: moveName, moves, compatible, consumed: !item.reusable,
      itemQty: await itemQty(req.user.id, req.body.itemId), inventory: await inventory(req.user.id) });
  }
  if (item.kind === 'vitamin') {
    const stat = (item as any).evStat || '';
    if (!STAT_KEYS.includes(stat)) return res.status(400).json({ error: 'ויטמין לא מוכר' });
    if ((pub.evs?.[stat] || 0) >= EV_PER_STAT) return res.status(400).json({ error: 'הסטט הזה כבר מלא ב-EV (252)' });
    if ((pub.evTotal || 0) >= EV_TOTAL) return res.status(400).json({ error: 'סך ה-EV מלא (510) — אפס EV כדי לאמן אחרת' });
    if (!(await takeItem(req.user.id, req.body.itemId))) return res.status(400).json({ error: 'הפריט לא בתיק' });
    const gained = await addEvs(req.params.id, { [stat]: 10 });
    const after = await loadInstance(req.params.id);
    return res.json({ ok: true, evGained: gained, pokemon: after!.pub });
  }
  // Never waste an item that would have no (or a negligible) effect:
  // blocked before consumption, with the unchanged counter in the reply.
  const blocked = async (error: string) => res.status(400).json({ error, consumed: false,
    itemId: req.body.itemId, itemQty: await itemQty(req.user.id, req.body.itemId),
    inventory: await inventory(req.user.id), pokemon: pub });
  if (item.kind === 'heal') {
    if (pub.hp <= 0) return blocked('הפוקימון מעולף — שיקוי לא יעיר אותו, צריך החייאה');
    if (healWouldWaste(pub.hp, pub.maxHp)) return blocked('ה־HP כמעט מלא — השיקוי לא נוצל');
  }
  if (item.kind === 'revive' && pub.hp > 0) return blocked('הפוקימון לא מעולף');
  if (item.kind === 'food' && pub.hp <= 0) return blocked('הפוקימון מעולף — צריך החייאה קודם');
  if (item.kind === 'candy' && pub.level >= 100) return blocked('הפוקימון כבר ברמה המקסימלית (100)');
  if (!['heal', 'cure', 'revive', 'candy', 'food'].includes(item.kind))
    return blocked('אי אפשר להשתמש בזה כאן');
  if (!(await takeItem(req.user.id, req.body.itemId))) return res.status(400).json({ error: 'הפריט לא בתיק' });
  if (item.kind === 'heal') await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.min(pub.maxHp, pub.hp + (item.power || 0)), req.params.id]);
  else if (item.kind === 'cure') { /* status lives in battle; outside battle it still counts as care */ await run('UPDATE pokemon_instances SET happiness=? WHERE id=?', [Math.min(255, pub.happiness + 2), req.params.id]); }
  else if (item.kind === 'revive')
    await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.max(1, Math.floor(pub.maxHp * (item.power || 50) / 100)), req.params.id]);
  else if (item.kind === 'candy') await grantXp(req.params.id, Math.max(1, xpCapForLevel(pub.level) - pub.xp + 1));
  else if (item.kind === 'food') {
    await run('UPDATE pokemon_instances SET happiness=?, hp=? WHERE id=?',
      [Math.min(255, pub.happiness + (item.power || 10)),
       pub.hp <= 0 ? 0 : Math.min(pub.maxHp, pub.hp + Math.floor((item.power || 0) / 2)), req.params.id]);
    if (req.body.itemId === 'leppa-berry') await writeMovePp(req.params.id, {}); // restores PP
  }
  res.json({ ok: true, consumed: true, itemId: req.body.itemId,
    itemQty: await itemQty(req.user.id, req.body.itemId), inventory: await inventory(req.user.id),
    pokemon: (await loadInstance(req.params.id))!.pub });
}));

// ---------- battle engine (server-authoritative) ----------
interface Fighter { speciesId: number; name: string; hebrew: string; types: string[]; level: number;
  hp: number; maxHp: number; stats: any; moves: string[]; sprite: string; artwork?: string; shiny: boolean; status: string; ivPercent: number;
  abilities?: string[]; sleepTurns?: number; toxicCounter?: number; volatile?: Volatile;
  stages?: Record<string, number>; pp?: Record<string, number> }
interface Battle { id: string; kind: string; label: string; opponents: Fighter[]; idx: number; activeId: string;
  playerStatus: string; zone?: string; levelLow?: number; levelHigh?: number; rewardSilver: number; gymId?: string; opponentUserId?: string; log: string[];
  // Major status is kept per team member (switching out and back does not
  // cure sleep/paralysis/...); confusion/curse/stat stages are volatile
  // and belong to whoever is currently active.
  playerStates?: Record<string, { status: string; sleepTurns: number; toxicCounter?: number }>;
  playerVolatile?: Volatile; playerStages?: Record<string, number>;
  evGained?: Record<string, number> }
const battles = new Map<string, Battle>();

const defaultStages = () => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 });
function ensureFighter(f: Fighter): Fighter {
  f.status = f.status || '';
  f.sleepTurns = f.sleepTurns || 0;
  f.toxicCounter = f.toxicCounter || 0;
  f.abilities = f.abilities || [];
  f.volatile = ensureVolatile(f.volatile);
  f.stages = { ...defaultStages(), ...(f.stages || {}) };
  f.pp = f.pp || {};
  f.hp = Math.max(0, Math.min(f.maxHp, f.hp));
  return f;
}
function playerStateOf(b: Battle) {
  b.playerStates = b.playerStates || {};
  if (!b.playerStates[b.activeId])
    b.playerStates[b.activeId] = { status: b.playerStatus || '', sleepTurns: 0, toxicCounter: 0 };
  b.playerStatus = b.playerStates[b.activeId].status;
  b.playerVolatile = ensureVolatile(b.playerVolatile);
  b.playerStages = { ...defaultStages(), ...(b.playerStages || {}) };
  return b.playerStates[b.activeId];
}
function clearPlayerVolatile(b: Battle) {
  // Switching out clears every volatile (confusion, curse, leech seed,
  // trap, infatuation, taunt…) and stat stages; major status stays with
  // the member, but the badly-poisoned counter resets.
  b.playerVolatile = defaultVolatile(); b.playerStages = defaultStages();
  const st = b.playerStates?.[b.activeId];
  if (st) st.toxicCounter = 0;
}
// Moves whose real definition the local catalog/PokeAPI fallback can get
// wrong (confuse-ray/curse are not in the static MOVES table, so an
// offline fallback would turn them into a 40-power normal attack).
const MOVE_OVERRIDES: Record<string, any> = {
  'confuse-ray': { type: 'ghost', power: null, accuracy: 100, pp: 10, cls: 'status', ailment: 'confusion' },
  'curse': { type: 'ghost', power: null, accuracy: null, pp: 10, cls: 'status', ailment: '' },
  'supersonic': { type: 'normal', power: null, accuracy: 55, pp: 20, cls: 'status', ailment: 'confusion' },
  'sweet-kiss': { type: 'fairy', power: null, accuracy: 75, pp: 10, cls: 'status', ailment: 'confusion' },
  'spore': { type: 'grass', power: null, accuracy: 100, pp: 15, cls: 'status', ailment: 'sleep' },
  'sing': { type: 'normal', power: null, accuracy: 55, pp: 15, cls: 'status', ailment: 'sleep' },
  'grass-whistle': { type: 'grass', power: null, accuracy: 55, pp: 15, cls: 'status', ailment: 'sleep' },
  'dark-void': { type: 'dark', power: null, accuracy: 50, pp: 10, cls: 'status', ailment: 'sleep' },
  'poison-gas': { type: 'poison', power: null, accuracy: 90, pp: 40, cls: 'status', ailment: 'poison' },
  'glare': { type: 'normal', power: null, accuracy: 100, pp: 30, cls: 'status', ailment: 'paralysis' },
  'nuzzle': { type: 'electric', power: 20, accuracy: 100, pp: 20, cls: 'physical', ailment: 'paralysis', ailmentChance: 100 },
  'leech-seed': { type: 'grass', power: null, accuracy: 90, pp: 10, cls: 'status', ailment: 'leech-seed' },
  'attract': { type: 'normal', power: null, accuracy: 100, pp: 15, cls: 'status', ailment: 'infatuation' },
  'taunt': { type: 'dark', power: null, accuracy: 100, pp: 20, cls: 'status', ailment: '' },
  'encore': { type: 'normal', power: null, accuracy: 100, pp: 5, cls: 'status', ailment: '' },
  'disable': { type: 'normal', power: null, accuracy: 100, pp: 20, cls: 'status', ailment: 'disable' },
  'torment': { type: 'dark', power: null, accuracy: 100, pp: 15, cls: 'status', ailment: 'torment' },
  'yawn': { type: 'normal', power: null, accuracy: null, pp: 10, cls: 'status', ailment: 'yawn' },
  'nightmare': { type: 'ghost', power: null, accuracy: 100, pp: 15, cls: 'status', ailment: 'nightmare' },
  'perish-song': { type: 'normal', power: null, accuracy: null, pp: 5, cls: 'status', ailment: 'perish-song' },
  'ingrain': { type: 'grass', power: null, accuracy: null, pp: 20, cls: 'status', ailment: 'ingrain', target: 'user' },
  'embargo': { type: 'dark', power: null, accuracy: 100, pp: 15, cls: 'status', ailment: 'embargo' },
  'heal-block': { type: 'psychic', power: null, accuracy: 100, pp: 15, cls: 'status', ailment: 'heal-block' },
  'foresight': { type: 'normal', power: null, accuracy: null, pp: 40, cls: 'status', ailment: 'no-type-immunity' },
  'rest': { type: 'psychic', power: null, accuracy: null, pp: 5, cls: 'status', ailment: '', target: 'user' },
  'sleep-talk': { type: 'normal', power: null, accuracy: null, pp: 10, cls: 'status', ailment: '', target: 'user' },
  'snore': { type: 'normal', power: 50, accuracy: 100, pp: 15, cls: 'special', ailment: '', flinchChance: 30 },
  'fake-out': { type: 'normal', power: 40, accuracy: 100, pp: 10, cls: 'physical', ailment: '', flinchChance: 100, priority: 3 },
  'toxic': { type: 'poison', power: null, accuracy: 90, pp: 10, cls: 'status', ailment: 'poison' },
};
async function moveDef(name: string) {
  const base = await getMove(name);
  return { ...base, ...(MOVE_OVERRIDES[name] || {}), name };
}

async function makeFighter(speciesId: number, level: number, shiny = false): Promise<Fighter> {
  const sp = await getSpecies(speciesId);
  const ivs = Object.fromEntries(STAT_KEYS.map(k => [k, rand(0, 31)]));
  const stats = computeStats(sp.base, ivs, pick(Object.keys(NATURES)), level);
  const pct = Math.round((STAT_KEYS.reduce((s, k) => s + ivs[k], 0) / 186) * 100);
  return ensureFighter({ speciesId, name: sp.name, hebrew: sp.hebrew, types: sp.types, level, hp: stats.hp, maxHp: stats.hp,
    stats, moves: movesAtLevel(sp, level), sprite: shiny ? sp.spriteShiny : sp.sprite, artwork: sp.artwork, shiny, status: '', ivPercent: pct, abilities: sp.abilities || [] });
}
async function battleView(userId: string, b: Battle) {
  const active = await loadInstance(b.activeId);
  const opp = b.opponents[b.idx] ? ensureFighter(b.opponents[b.idx]) : b.opponents[b.idx];
  const pState = playerStateOf(b);
  const ppMap = active ? await readMovePp(b.activeId).catch(() => ({} as Record<string, number>)) : {};
  const moveDetails = [];
  for (const m of (active?.pub.moves || [])) {
    const md: any = await moveDef(m);
    const maxPp = Math.max(1, Number(md.pp) || 20);
    const currentPp = Math.max(0, Math.min(maxPp, ppMap[m] ?? maxPp));
    // pp is the REMAINING pp (what the client renders); maxPp alongside.
    md.pp = currentPp; md.currentPp = currentPp; md.maxPp = maxPp;
    md.eff = opp ? typeEffectiveness(md.type, opp.types) : 1;
    md.stab = !!(active?.pub.types || []).includes(md.type);
    moveDetails.push(md);
  }
  const zone = ZONES.find(z => z.id === b.zone) || null;
  const pVol = ensureVolatile(b.playerVolatile);
  const playerCombatant: Combatant = { name: active?.pub.name || '', types: active?.pub.types || [],
    abilities: active?.pub.abilities || [], level: active?.pub.level || 1, stats: active?.pub.stats || {},
    hp: active?.pub.hp || 0, maxHp: active?.pub.maxHp || 0, status: pState.status,
    sleepTurns: pState.sleepTurns, toxicCounter: pState.toxicCounter || 0, volatile: pVol,
    stages: { ...defaultStages(), ...(b.playerStages || {}) } };
  const oppCombatant: Combatant | null = opp ? { name: opp.name, types: opp.types,
    abilities: opp.abilities || [], level: opp.level, stats: opp.stats, hp: opp.hp, maxHp: opp.maxHp,
    status: opp.status || '', sleepTurns: opp.sleepTurns || 0, toxicCounter: opp.toxicCounter || 0,
    volatile: ensureVolatile(opp.volatile), stages: { ...defaultStages(), ...(opp.stages || {}) } } : null;
  const activeOut = active ? { ...active.pub,
    status: pState.status, sleepTurns: pState.sleepTurns,
    confusion: pVol.confusionTurns > 0, confusionTurns: pVol.confusionTurns,
    cursed: pVol.cursed, volatile: pVol, statStages: b.playerStages,
    statusTags: statusTagsOf(playerCombatant), ailments: ailmentsDetail(playerCombatant),
    movePp: Object.fromEntries(moveDetails.map((m: any) => [m.name, m.currentPp])) } : active?.pub;
  const opponentOut = opp && oppCombatant ? { ...opp,
    status: opp.status || '', confusion: oppCombatant.volatile.confusionTurns > 0,
    confusionTurns: oppCombatant.volatile.confusionTurns, cursed: oppCombatant.volatile.cursed,
    volatile: oppCombatant.volatile, statStages: opp.stages,
    statusTags: statusTagsOf(oppCombatant), ailments: ailmentsDetail(oppCombatant) } : opp;
  return { id: b.id, kind: b.kind, label: b.label, opponent: opponentOut, opponentsLeft: b.opponents.length - b.idx,
    opponentsTotal: b.opponents.length,
    opponentsPreview: b.opponents.map((o, i) => ({ speciesId: o.speciesId, name: o.name, hebrew: o.hebrew, level: o.level, sprite: o.sprite, fainted: i < b.idx, current: i === b.idx })),
    active: activeOut, moveDetails,
    playerStatus: pState.status, status: pState.status,
    playerConfusion: pVol.confusionTurns > 0, playerConfusionTurns: pVol.confusionTurns,
    playerCursed: pVol.cursed, playerVolatile: pVol, playerStatStages: b.playerStages,
    playerStatusTags: statusTagsOf(playerCombatant),
    opponentStatus: opp?.status || '',
    opponentConfusion: (oppCombatant?.volatile.confusionTurns || 0) > 0,
    opponentCursed: !!oppCombatant?.volatile.cursed,
    opponentVolatile: oppCombatant?.volatile || null,
    playerAilments: ailmentsDetail(playerCombatant),
    opponentAilments: oppCombatant ? ailmentsDetail(oppCombatant) : [],
    inventory: await inventory(userId),
    log: b.log.slice(-12), canCatch: b.kind === 'wild',
    zone, levelLow: b.levelLow, levelHigh: b.levelHigh, weather: dailyWeather(zone?.id), rewardSilver: b.rewardSilver,
    // קרב שדה #N — this battle's number in the player's cumulative count.
    fieldBattleNumber: b.kind === 'wild' ? (await fieldBattleStats(userId)).total + 1 : null };
}
async function startBattle(req: any, res: any, kind: string, label: string, opponents: Fighter[], rewardSilver: number, extra: any = {}) {
  const team = await userPokemon(req.user.id, 'team');
  const active = team.find(p => p.hp > 0);
  if (!active) return res.status(400).json({ error: 'כל הצוות מעולף — לך לפוקי־סנטר' });
  const b: Battle = { id: uid(), kind, label, opponents: opponents.map(ensureFighter), idx: 0, activeId: active.id,
    playerStatus: '', playerStates: {}, playerVolatile: defaultVolatile(),
    playerStages: defaultStages(), rewardSilver, log: [`קרב התחיל: ${label}`], ...extra };
  battles.set(req.user.id, b);
  res.json({ battle: await battleView(req.user.id, b) });
}
const RARITY_HE: any = GUIDE_RARITY_HE;
// Full species list for a zone — exactly the encounter pool: regular species
// by the zone rule + legendary/mythical whose types fit the zone.
app.get('/api/zones/:id/species', auth, wrap(async (req: any, res: any) => {
  const zone = ZONES.find(z => z.id === req.params.id);
  if (!zone) return res.status(404).json({ error: 'אזור לא מוכר' });
  const all = await loadAllSpecies();
  const owned = new Set((await q('SELECT DISTINCT species_id FROM pokemon_instances WHERE user_id=?', [req.user.id]))
    .map((r: any) => r.species_id));
  const pool = all.filter((sp: any) => speciesInRegion(sp, req.user.region) && sp.wild !== false && (zone.premium
    || speciesInZone(sp, zone) || legendaryInZone(sp, zone)));
  const species = pool.map((sp: any) => ({ id: sp.id, name: sp.name, sprite: sp.sprite, types: sp.types,
    rarity: rarityKey(sp), rarityHe: rarityLabel(sp), caught: owned.has(sp.id) }));
  res.json({ zone: { id: zone.id, he: zone.he, premium: !!zone.premium }, vipOnly: !!zone.premium,
    isVip: isVipUser(req.user), region: req.user.region || 'Kanto', species,
    caughtCount: species.filter((x: any) => x.caught).length });
}));
app.post('/api/battle/wild', auth, wrap(async (req: any, res: any) => {
  const zone = ZONES.find(z => z.id === req.body.zone) || ZONES[0];
  if (zone.premium && !isVipUser(req.user))
    return res.status(403).json({ error: 'אזור הפרימיום פתוח רק למאמני VIP' });
  const zoneIdx = ZONES.findIndex(z => z.id === zone.id);
  const needBadges = zone.premium ? 0 : Math.max(0, zoneIdx - 2);
  if (parse(req.user.badges, []).length < needBadges)
    return res.status(403).json({ error: `האזור נעול — צריך ${needBadges} תגי מכון` });
  // Wild level comes from the player's chosen range, unlocked by trainer
  // level (admin-tunable) — never from the zone. Out-of-range requests are
  // clamped to what the trainer has unlocked.
  const fl = fieldLevelInfo(await gameConfig(), req.user.level);
  const reqLow = Number(req.body.levelLow ?? req.body.levelMin);
  const levelLow = Math.max(fl.startLevel, Math.min(fl.maxLow,
    Number.isFinite(reqLow) ? Math.round(reqLow) : Math.min(fl.maxLow, Math.max(fl.startLevel, req.user.level))));
  const levelHigh = levelLow + fl.rangeWidth - 1;
  const all = await loadAllSpecies();
  const pool = all.filter((s: any) => speciesInRegion(s, req.user.region) && speciesInZone(s, zone));
  const legendaryPool = req.user.level >= LEGENDARY_MIN_TRAINER
    ? all.filter((s: any) => speciesInRegion(s, req.user.region) && legendaryInZone(s, zone))
    : [];
  const rates = await getRates();
  const byTier: Record<string, any[]> = {};
  for (const sp of (pool.length ? pool : all.filter((s: any) => speciesInRegion(s, req.user.region) && !s.legendary && !s.mythical && s.wild !== false))) (byTier[rarityTier(sp)] ||= []).push(sp);
  if (legendaryPool.length) byTier.legendary = legendaryPool;
  // Luck Boost: daily encounter counter drives the rare-tier multiplier.
  // Only count the encounter if a battle can actually start.
  const teamNow = await userPokemon(req.user.id, 'team');
  if (!teamNow.some(p => p.hp > 0))
    return res.status(400).json({ error: 'כל הצוות מעולף — לך לפוקי־סנטר' });
  const luck = await bumpDailyEncounters(req.user.id);
  const tier = rollTier(boostedRates(rates, luck.multiplier),
    new Set(Object.keys(byTier).filter(t => byTier[t].length)));
  const sp = pick(byTier[tier]);
  const level = rand(levelLow, levelHigh);
  const shiny = Math.random() * 100 < Math.min(100, rates.shiny);
  const fighter = await makeFighter(sp.id, level, shiny);
  await startBattle(req, res, 'wild', `${zone.he} · ${req.user.region || 'Kanto'} — ${sp.name}`, [fighter], level * 8, { zone: zone.id, levelLow, levelHigh });
}));
app.post('/api/battle/gym', auth, wrap(async (req: any, res: any) => {
  const gym = GYMS.find(g => g.id === req.body.gymId);
  if (!gym) return res.status(400).json({ error: 'מכון לא מוכר' });
  const fighters = [];
  for (const [sid, lvl] of gym.team) fighters.push(await makeFighter(sid, lvl));
  await startBattle(req, res, 'gym', `מכון ${gym.he}`, fighters, Number((await gameConfig()).gymReward), { gymId: gym.id });
}));
app.post('/api/battle/league', auth, wrap(async (req: any, res: any) => {
  const member = LEAGUE.find(l => l.id === req.body.memberId);
  if (!member) return res.status(400).json({ error: 'לא מוכר' });
  const badgeRow = await one('SELECT badges FROM users WHERE id=?', [req.user.id]);
  if (parse(badgeRow.badges, []).length < 8) return res.status(403).json({ error: 'הליגה נעולה עד לאיסוף כל 8 התגים' });
  const fighters = [];
  for (const [sid, lvl] of member.team) fighters.push(await makeFighter(sid, lvl));
  await startBattle(req, res, 'league', `ליגה — ${member.he}`, fighters, Number((await gameConfig()).leagueReward), { gymId: member.id });
}));
app.post('/api/battle/trainer', auth, wrap(async (req: any, res: any) => {
  const trainer = TRAINERS.find(t => t.id === req.body.trainerId) || TRAINERS[0];
  const fighters = [];
  for (const [sid, lvl] of trainer.team) fighters.push(await makeFighter(sid, lvl));
  await startBattle(req, res, 'trainer', trainer.he, fighters, Number((await gameConfig()).trainerReward));
}));
app.post('/api/battle/pvp', auth, wrap(async (req: any, res: any) => {
  // Asynchronous PvP against a real player's saved team.
  const others = await q(`SELECT DISTINCT u.id, u.trainer_name FROM users u
    JOIN pokemon_instances p ON p.user_id=u.id AND p.location='team' WHERE u.id != ?`, [req.user.id]);
  if (!others.length) return res.status(400).json({ error: 'אין עדיין שחקנים אחרים עם צוות — הזמן חברים!' });
  const opponent = req.body.opponentId ? others.find((o: any) => o.id === req.body.opponentId) || pick(others) : pick(others);
  const team = await userPokemon(opponent.id, 'team');
  const fighters: Fighter[] = team.map(p => ({ speciesId: p.speciesId, name: p.name, hebrew: p.hebrew, types: p.types,
    level: p.level, hp: p.maxHp, maxHp: p.maxHp, stats: p.stats, moves: p.moves, sprite: p.sprite, artwork: p.artwork,
    shiny: p.shiny, status: '', ivPercent: p.ivPercent, abilities: p.abilities || [] }));
  await startBattle(req, res, 'pvp', `PvP מול ${opponent.trainer_name}`, fighters, 1000, { opponentUserId: opponent.id });
}));

async function damageCalc(attacker: any, defender: any, moveName: string, weatherType?: string) {
  const move = await moveDef(moveName);
  const acc = move.accuracy ? move.accuracy * accuracyMult(attacker.stages?.acc, defender.stages?.eva) : null;
  if (acc && Math.random() * 100 > acc) return { dmg: 0, move, missed: true, eff: 1, crit: false };
  let eff = typeEffectiveness(move.type, defender.types);
  if (eff === 0 && defender.volatile?.identified && ['normal', 'fighting'].includes(move.type)) eff = 1;
  if (!move.power) return { dmg: 0, move, missed: false, eff, crit: false };
  const atkKey = move.cls === 'special' ? 'spa' : 'atk';
  const defKey = move.cls === 'special' ? 'spd' : 'def';
  let atk = (attacker.stats[atkKey] || 1) * stageMult(attacker.stages?.[atkKey]);
  // Burn halves physical Attack.
  if (attacker.status === 'burn' && move.cls !== 'special') atk = Math.floor(atk / 2);
  const def = Math.max(1, (defender.stats[defKey] || 1) * stageMult(defender.stages?.[defKey]));
  const stab = attacker.types.includes(move.type) ? 1.5 : 1;
  const weather = weatherType === move.type ? 1.2 : 1;
  const crit = Math.random() < 1 / 16;
  const base = (((2 * attacker.level / 5 + 2) * move.power * atk / def) / 50 + 2);
  const dmg = eff === 0 ? 0
    : Math.max(1, Math.floor(base * stab * eff * weather * (crit ? 1.5 : 1) * (0.85 + Math.random() * 0.15)));
  return { dmg, move, missed: false, eff, crit };
}
const displayName = (f: any) => f.name;
// One side of a battle, abstracting the player's DB-backed pokemon and the
// in-memory opponent so every ailment behaves identically whichever side
// uses it. All ailment rules live in ailments.ts (pure + unit-tested).
interface Side extends Combatant {
  isPlayer: boolean; moves: string[];
  setHp: (hp: number) => Promise<void>; sync: () => void;
}

app.post('/api/battle/action', auth, wrap(async (req: any, res: any) => {
  const b = battles.get(req.user.id);
  // Stale/double actions (double-click, fast chain roll-over) must never
  // surface as a scary toast or hit the NEXT battle: tag them with a code
  // the client silently ignores / resyncs from.
  if (!b) return res.status(409).json({ error: 'אין קרב פעיל', code: 'NO_BATTLE' });
  if (req.body?.battleId && req.body.battleId !== b.id)
    return res.status(409).json({ error: 'הקרב כבר הסתיים', code: 'STALE_BATTLE' });
  const { action, itemId, switchTo } = req.body || {};
  let move = req.body?.move;
  const opp = ensureFighter(b.opponents[b.idx]);
  const zone = ZONES.find(z => z.id === b.zone);
  const weatherType = zone?.weather || dailyWeather(zone?.id).type;
  const logEvents = (events: { text: string }[]) => { for (const e of events) b.log.push(e.text); };

  const makePlayerSide = async (): Promise<Side> => {
    const loaded = (await loadInstance(b.activeId))!;
    const pub = loaded.pub;
    const st = playerStateOf(b);
    const side: Side = {
      isPlayer: true, name: pub.name, types: pub.types, abilities: pub.abilities || [],
      level: pub.level, stats: pub.stats, moves: pub.moves,
      hp: pub.hp, maxHp: pub.maxHp, status: st.status, sleepTurns: st.sleepTurns,
      toxicCounter: st.toxicCounter || 0, volatile: ensureVolatile(b.playerVolatile),
      stages: { ...defaultStages(), ...(b.playerStages || {}) },
      setHp: async (hp: number) => {
        side.hp = Math.max(0, Math.min(side.maxHp, Math.floor(hp)));
        await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [side.hp, b.activeId]);
      },
      sync: () => {
        const s = playerStateOf(b);
        s.status = side.status; s.sleepTurns = side.sleepTurns;
        s.toxicCounter = side.toxicCounter; b.playerStatus = side.status;
        b.playerVolatile = side.volatile; b.playerStages = side.stages;
      },
    };
    return side;
  };
  const makeOppSide = (): Side => {
    const side: Side = {
      isPlayer: false, name: opp.name, types: opp.types, abilities: opp.abilities || [],
      level: opp.level, stats: opp.stats, moves: opp.moves,
      hp: opp.hp, maxHp: opp.maxHp, status: opp.status, sleepTurns: opp.sleepTurns || 0,
      toxicCounter: opp.toxicCounter || 0, volatile: ensureVolatile(opp.volatile),
      stages: { ...defaultStages(), ...(opp.stages || {}) },
      setHp: async (hp: number) => { side.hp = Math.max(0, Math.min(side.maxHp, Math.floor(hp))); opp.hp = side.hp; },
      sync: () => {
        opp.status = side.status; opp.sleepTurns = side.sleepTurns;
        opp.toxicCounter = side.toxicCounter; opp.volatile = side.volatile;
        opp.stages = side.stages; opp.hp = side.hp;
      },
    };
    return side;
  };

  // Execute one move. PP is deducted only once the pokemon actually gets
  // to move (not while asleep/paralyzed/flinched/confused-self-hit) and
  // before the accuracy roll, so a miss still costs PP.
  const executeMove = async (attacker: Side, defender: Side, moveName: string,
    deductPp: (md: any) => Promise<boolean>,
    opts: { defenderMoved?: boolean; bypassPrecheck?: boolean } = {}): Promise<void> => {
    if (attacker.hp <= 0) return;
    // Encore forces a repeat of the encored move.
    if (!opts.bypassPrecheck && attacker.volatile.encoreTurns > 0 && attacker.volatile.encoreMove
      && moveName !== attacker.volatile.encoreMove) {
      moveName = attacker.volatile.encoreMove;
      b.log.push(`${attacker.name} חייב לחזור על ${moveName} בגלל ההדרן!`);
    }
    let md = await moveDef(moveName);
    if (!opts.bypassPrecheck) {
      const pre = preMoveCheck(attacker, moveName, md);
      logEvents(pre.events);
      if (pre.selfDamage) await attacker.setHp(attacker.hp - pre.selfDamage);
      attacker.sync();
      if (!pre.canMove) return;
    }
    if (!(await deductPp(md))) { b.log.push(`ל${attacker.name} אין PP למהלך ${moveName}!`); return; }
    attacker.volatile.lastMove = moveName;

    if (moveName === 'sleep-talk') {
      const choices = attacker.moves.filter(m => m !== 'sleep-talk');
      if (!choices.length) { b.log.push(`${attacker.name} השתמש ב־sleep-talk — אבל אין מהלך אחר!`); return; }
      const called = pick(choices);
      b.log.push(`${attacker.name} השתמש ב־sleep-talk וקרא ל־${called}!`);
      await executeMove(attacker, defender, called, async () => true,
        { defenderMoved: opts.defenderMoved, bypassPrecheck: true });
      return;
    }
    if (moveName === 'rest') {
      if (attacker.hp >= attacker.maxHp) { b.log.push(`${attacker.name} כבר ב־HP מלא — rest נכשל.`); return; }
      await attacker.setHp(attacker.maxHp);
      attacker.status = 'sleep'; attacker.sleepTurns = 2; attacker.toxicCounter = 0;
      attacker.volatile.nightmare = false;
      b.log.push(`${attacker.name} נרדם והתאושש לגמרי!`);
      attacker.sync();
      return;
    }
    if (moveName === 'curse') {
      b.log.push(`${attacker.name} השתמש ב־curse.`);
      if (attacker.types.includes('ghost')) {
        if (defender.volatile.cursed) { b.log.push(`${defender.name} כבר מקולל — המהלך נכשל.`); return; }
        const cost = Math.floor(attacker.maxHp / 2);
        await attacker.setHp(attacker.hp - cost);
        defender.volatile.cursed = true;
        b.log.push(`${attacker.name} הקריב ${cost} HP והטיל קללה על ${defender.name}!`);
        attacker.sync(); defender.sync();
      } else {
        attacker.stages.atk = Math.min(6, attacker.stages.atk + 1);
        attacker.stages.def = Math.min(6, attacker.stages.def + 1);
        attacker.stages.spe = Math.max(-6, attacker.stages.spe - 1);
        b.log.push(`${attacker.name} התחזק: התקפה והגנה עלו, מהירות ירדה!`);
        attacker.sync();
      }
      return;
    }

    const r = await damageCalc(attacker, defender, moveName, weatherType);
    md = r.move;
    if (r.missed) {
      // A miss applies nothing: no ailment, no healing, no drain.
      b.log.push(`${attacker.name} החטיא עם ${moveName}!`);
      attacker.sync();
      return;
    }
    const selfTarget = md.target === 'user' || md.target === 'user-and-allies';
    // Type immunity blocks status moves too (confuse-ray vs normal,
    // thunder-wave vs ground, toxic vs steel…), with the canonical
    // exceptions that are meant to hit through it.
    const effExempt = ['foresight', 'odor-sleuth', 'miracle-eye', 'perish-song', 'ingrain'];
    if (r.eff === 0 && !selfTarget && !effExempt.includes(moveName)) {
      b.log.push(`${attacker.name} השתמש ב־${moveName} — אין השפעה על ${defender.name}!`);
      attacker.sync();
      return;
    }
    if (r.dmg > 0) {
      await defender.setHp(defender.hp - r.dmg);
      b.log.push(`${attacker.name} השתמש ב־${moveName} ועשה ${r.dmg} נזק${r.crit ? ' (קריטי!)' : ''}${r.eff > 1 ? ' — סופר אפקטיבי!' : r.eff < 1 ? ' — לא ממש אפקטיבי…' : ''}`);
      // A damaging fire move thaws a frozen defender.
      if (md.type === 'fire' && defender.status === 'freeze' && defender.hp > 0) {
        defender.status = '';
        b.log.push(`${defender.name} הפשיר מהאש!`);
      }
      if (md.drain && attacker.hp > 0) {
        const healed = Math.min(attacker.maxHp - attacker.hp, Math.floor(r.dmg * md.drain / 100));
        if (healed > 0) { await attacker.setHp(attacker.hp + healed); b.log.push(`${attacker.name} שאב ${healed} HP.`); }
      }
      // Flinch only matters if the defender has not moved yet this turn.
      if (defender.hp > 0 && !opts.defenderMoved && Math.random() < flinchChance(md)
        && !statusImmune(defender, 'flinch', moveName)) {
        defender.volatile.flinch = true;
      }
    } else {
      b.log.push(`${attacker.name} השתמש ב־${moveName}.`);
    }
    if (md.healing && attacker.hp > 0 && moveName !== 'rest') {
      const healed = Math.min(attacker.maxHp - attacker.hp, Math.floor(attacker.maxHp * md.healing / 100));
      if (healed > 0) { await attacker.setHp(attacker.hp + healed); b.log.push(`${attacker.name} ריפא ${healed} HP.`); }
    }
    if (defender.hp > 0 && !selfTarget) {
      // Secondary ailment at its canonical chance (data-driven); status
      // moves always apply on hit. See ailments.ts ailmentChance().
      logEvents(tryApplyAilment(attacker, defender, md).events);
      logEvents(applyNamedVolatile(attacker, defender, moveName).events);
    } else if (selfTarget) {
      logEvents(applyNamedVolatile(attacker, defender, moveName).events);
    }
    if (md.statChanges?.length) {
      const target = selfTarget ? attacker : defender;
      if (target.hp > 0) logEvents(applyStatChanges(target, md).events);
    }
    attacker.sync(); defender.sync();
  };

  const deductPlayerPp = async (moveName: string, md: any) => {
    const maxPp = Math.max(1, Number(md.pp) || 20);
    const pp = await readMovePp(b.activeId);
    const current = Math.max(0, Math.min(maxPp, pp[moveName] ?? maxPp));
    if (current <= 0) return false;
    pp[moveName] = current - 1;
    await writeMovePp(b.activeId, pp);
    return true;
  };
  const deductOppPp = async (moveName: string, md: any) => {
    const maxPp = Math.max(1, Number(md.pp) || 20);
    opp.pp = opp.pp || {};
    const current = Math.max(0, Math.min(maxPp, opp.pp[moveName] ?? maxPp));
    if (current <= 0) return false;
    opp.pp[moveName] = current - 1;
    return true;
  };
  // Opponent AI respects its own restrictions (encore/disable/taunt/…).
  const chooseOpponentMove = async (): Promise<string> => {
    const foe = makeOppSide();
    const v = foe.volatile;
    if (v.encoreTurns > 0 && v.encoreMove && opp.moves.includes(v.encoreMove)) return v.encoreMove;
    const usable: string[] = [];
    for (const m of opp.moves) {
      const md = await moveDef(m);
      if (((opp.pp || {})[m] ?? Math.max(1, Number(md.pp) || 20)) <= 0) continue;
      if (v.disableTurns > 0 && v.disableMove === m) continue;
      if (v.tauntTurns > 0 && (!md.power || md.cls === 'status')) continue;
      if (v.torment && v.lastMove === m) continue;
      if (v.silenceTurns > 0 && ['growl', 'sing', 'supersonic', 'hyper-voice', 'bug-buzz', 'snore', 'perish-song'].includes(m)) continue;
      if ((m === 'snore' || m === 'sleep-talk') && foe.status !== 'sleep') continue;
      if (m === 'fake-out' && v.activeTurns > 0) continue;
      usable.push(m);
    }
    if (foe.status === 'sleep') {
      const sleepMove = usable.find(m => m === 'sleep-talk' || m === 'snore');
      if (sleepMove) return sleepMove;
    }
    return pick(usable.length ? usable : opp.moves);
  };
  const opponentTurn = async (chosenMove?: string, defenderMoved = true) => {
    if (opp.hp <= 0) return;
    const player = await makePlayerSide();
    if (player.hp <= 0) return;
    const oppMove = chosenMove || await chooseOpponentMove();
    await executeMove(makeOppSide(), player, oppMove, (md) => deductOppPp(oppMove, md),
      { defenderMoved });
  };
  // End-of-turn residuals, faster side first: poison 1/8, badly-poisoned
  // escalating n/16, burn 1/16, curse/nightmare 1/4, leech/trap 1/8,
  // ingrain heal, perish countdown, yawn -> sleep, volatile countdowns.
  const endOfTurn = async () => {
    const player = await makePlayerSide();
    const foe = makeOppSide();
    const sides = [player, foe].sort((x, y) => combatantSpeed(y) - combatantSpeed(x));
    for (const side of sides) {
      const other = side === player ? foe : player;
      const events = endTurnResiduals(side, other.hp > 0);
      for (const e of events) {
        if (e.damage && side.hp > 0) await side.setHp(side.hp - e.damage);
        if (e.heal && side.hp > 0) await side.setHp(side.hp + e.heal);
        if (e.healOpponent && other.hp > 0) await other.setHp(other.hp + e.healOpponent);
        b.log.push(e.text);
      }
      side.sync(); other.sync();
    }
  };

  const finish = async (result: string, extra: any = {}) => {
    battles.delete(req.user.id);
    await run('INSERT INTO battle_history (id,user_id,kind,opponent,result,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), req.user.id, b.kind, b.label, result, now()]);
    const opponent = { speciesId: opp.speciesId, name: opp.name, hebrew: opp.hebrew, types: opp.types,
      level: opp.level, sprite: opp.sprite, artwork: opp.artwork, shiny: opp.shiny, ivPercent: opp.ivPercent,
      hp: opp.hp, maxHp: opp.maxHp, status: opp.status || '',
      confusion: ensureVolatile(opp.volatile).confusionTurns > 0,
      cursed: ensureVolatile(opp.volatile).cursed, volatile: ensureVolatile(opp.volatile),
      statusTags: statusTagsOf(makeOppSide()), ailments: ailmentsDetail(makeOppSide()) };
    // HP in the response comes straight from the DB: a fainted pokemon
    // stays fainted after fleeing/losing — never shown back at full HP.
    const activeAfter = (await loadInstance(b.activeId).catch(() => null))?.pub || null;
    const fieldBattles = b.kind === 'wild' ? await fieldBattleStats(req.user.id) : null;
    res.json({ battle: null, result, log: b.log.slice(-10), opponent,
      ev: b.evGained || {}, activeAfter, team: await userPokemon(req.user.id, 'team'),
      inventory: await inventory(req.user.id), kind: b.kind, label: b.label,
      fieldBattles, fieldBattleNumber: fieldBattles?.total ?? null, ...extra });
  };
  const blockedItem = async (error: string) => res.status(400).json({ error, consumed: false,
    itemId, itemQty: itemId ? await itemQty(req.user.id, itemId) : 0,
    inventory: await inventory(req.user.id), battle: await battleView(req.user.id, b) });

  if (action === 'run') {
    if (b.kind !== 'wild') return res.status(400).json({ error: 'אי אפשר לברוח מהקרב הזה' });
    const runVol = ensureVolatile(b.playerVolatile);
    if (runVol.trapTurns > 0 || runVol.ingrain)
      return res.status(400).json({ error: runVol.ingrain ? 'הפוקימון מושרש ולא יכול לברוח' : 'הפוקימון לכוד ולא יכול לברוח',
        battle: await battleView(req.user.id, b) });
    b.log.push('ברחת מהקרב.');
    return finish('fled');
  }
  if (action === 'switch') {
    if (switchTo === b.activeId) return res.status(400).json({ error: 'הפוקימון הזה כבר בקרב' });
    const target = await loadInstance(switchTo);
    if (!target || target.row.user_id !== req.user.id || target.row.location !== 'team' || target.pub.hp <= 0)
      return res.status(400).json({ error: 'החלפה לא תקינה' });
    const switchVol = ensureVolatile(b.playerVolatile);
    if (switchVol.trapTurns > 0 || switchVol.ingrain)
      return res.status(400).json({ error: switchVol.ingrain ? 'הפוקימון מושרש ולא יכול להתחלף' : 'הפוקימון לכוד ולא יכול להתחלף',
        battle: await battleView(req.user.id, b) });
    clearPlayerVolatile(b); // confusion/curse/stages end on switch-out
    b.activeId = switchTo;
    playerStateOf(b); // restore this member's major status, if any
    b.log.push(`החלפת ל${displayName(target.pub)}!`);
    // Switching costs the turn: the opponent attacks the newcomer.
    await opponentTurn();
    await endOfTurn();
  } else if (action === 'catch') {
    if (b.kind !== 'wild') return res.status(400).json({ error: 'אפשר לתפוס רק פוקימון פראי' });
    const ball = await getItem(itemId);
    if (!ball || ball.kind !== 'ball') return res.status(400).json({ error: 'בחר כדור' });
    if (!(await takeItem(req.user.id, itemId))) return res.status(400).json({ error: 'אין כדור כזה בתיק' });
    const sp = await getSpecies(opp.speciesId);
    const hpFactor = (3 * opp.maxHp - 2 * opp.hp) / (3 * opp.maxHp);
    const statusBonus = opp.status === 'sleep' || opp.status === 'freeze' ? 2 : opp.status ? 1.5 : 1;
    const chance = Math.min(1, ((sp.captureRate / 255) * hpFactor * (ball.power || 1) * statusBonus) * 2.6);
    if (Math.random() < chance) {
      const created = await createInstance(req.user.id, opp.speciesId, opp.level, { shiny: opp.shiny, origin: itemId });
      await bumpStat(req.user.id, 'catches', 1);
      b.log.push(`🎉 תפסת את ${displayName(opp)}!`);
      if (opp.shiny || sp.legendary) await systemChat(`✨ ${req.user.trainer_name} תפס ${displayName(opp)}${opp.shiny ? ' שייני' : ''} ברמה ${opp.level}!`);
      const xpEvents = await grantXp(b.activeId, 20 + opp.level * 2);
      return finish('caught', { caught: created!.pub, xpEvents, xpGain: 20 + opp.level * 2,
        itemId, itemQty: await itemQty(req.user.id, itemId) });
    }
    b.log.push(`${displayName(opp)} פרץ מהכדור!`);
    await opponentTurn();
    await endOfTurn();
  } else if (action === 'item') {
    const item = await getItem(itemId);
    if (!item) return res.status(400).json({ error: 'פריט לא מוכר' });
    if (!['heal', 'cure', 'revive', 'food'].includes(item.kind))
      return blockedItem('אי אפשר להשתמש בזה בקרב');
    const targetId = req.body.targetId || switchTo || b.activeId;
    const target = await loadInstance(targetId);
    if (!target || target.row.user_id !== req.user.id || target.row.location !== 'team')
      return blockedItem('יעד לא תקין לפריט');
    const t = target.pub;
    const tState = (b.playerStates || {})[targetId] || { status: targetId === b.activeId ? b.playerStatus : '', sleepTurns: 0 };
    const cure = (item as any).cure || (item.kind === 'cure' ? 'all' : '');
    const activeVol = ensureVolatile(b.playerVolatile);
    if (activeVol.embargoTurns > 0) return blockedItem('חל אמברגו — אי אפשר להשתמש בפריטים בקרב');
    if (activeVol.healBlockTurns > 0 && targetId === b.activeId && (item.kind === 'heal' || item.kind === 'food'))
      return blockedItem('הפוקימון חסום מריפוי');
    const cureMatches = cure === 'all' || tState.status === cure
      || (cure === 'poison' && tState.status === 'badly-poisoned');
    if (item.kind === 'heal') {
      if (t.hp <= 0) return blockedItem('הפוקימון מעולף — שיקוי לא יעיר אותו, צריך החייאה');
      if (healWouldWaste(t.hp, t.maxHp)) return blockedItem('ה־HP כמעט מלא — השיקוי לא נוצל');
    }
    if (item.kind === 'revive' && t.hp > 0) return blockedItem('הפוקימון לא מעולף');
    if (item.kind === 'food' && t.hp <= 0) return blockedItem('הפוקימון מעולף — צריך החייאה קודם');
    if (item.kind === 'cure' || (item.kind === 'food' && cure)) {
      const confused = targetId === b.activeId && activeVol.confusionTurns > 0;
      if (item.kind === 'cure') {
        if (!tState.status && !(cure === 'all' && confused)) return blockedItem('אין סטטוס לרפא — הפריט לא נוצל');
        if (!cureMatches)
          return blockedItem(`${item.he} מרפא רק ${STATUS_HE[cure] || cure}`);
      } else if (healWouldWaste(t.hp, t.maxHp) && !cureMatches && !(cure === 'all' && confused)) {
        return blockedItem('ה־HP כמעט מלא ואין סטטוס לרפא — הפריט לא נוצל');
      }
    }
    if (!(await takeItem(req.user.id, itemId))) return res.status(400).json({ error: 'הפריט לא בתיק' });
    if (item.kind === 'heal') {
      const hp = Math.min(t.maxHp, t.hp + (item.power || 0));
      await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [hp, targetId]);
      b.log.push(`השתמשת ב${item.he} — ${displayName(t)} ריפא ${hp - t.hp} HP.`);
    } else if (item.kind === 'revive') {
      const hp = Math.max(1, Math.floor(t.maxHp * (item.power || 50) / 100));
      await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [hp, targetId]);
      if (b.playerStates?.[targetId]) b.playerStates[targetId] = { status: '', sleepTurns: 0, toxicCounter: 0 };
      b.log.push(`השתמשת ב${item.he} — ${displayName(t)} חזר לקרב עם ${hp} HP!`);
    } else {
      // cure / food (berry): heal part first, then status cure.
      if (item.kind === 'food' && t.hp > 0) {
        const amount = itemId === 'sitrus-berry' ? Math.floor(t.maxHp / 4) : (item.power || 0);
        const hp = Math.min(t.maxHp, t.hp + amount);
        await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [hp, targetId]);
        if (hp > t.hp) b.log.push(`${displayName(t)} אכל ${item.he} וריפא ${hp - t.hp} HP.`);
      }
      if (cure && cureMatches) {
        if (b.playerStates?.[targetId]) b.playerStates[targetId] = { status: '', sleepTurns: 0, toxicCounter: 0 };
        if (targetId === b.activeId) {
          b.playerStatus = '';
          const vol = ensureVolatile(b.playerVolatile);
          vol.nightmare = false;
          if (cure === 'all') { vol.confusionTurns = 0; vol.infatuation = false; }
          b.playerVolatile = vol;
        }
        b.log.push(`השתמשת ב${item.he} — הסטטוס של ${displayName(t)} נרפא.`);
      } else if (item.kind === 'cure') {
        b.log.push(`השתמשת ב${item.he}.`);
      }
      if (itemId === 'leppa-berry') await writeMovePp(targetId, {});
    }
    // Using an item costs the turn: the opponent attacks afterwards.
    await opponentTurn();
    await endOfTurn();
  } else if (action === 'move') {
    const activeLoaded = await loadInstance(b.activeId);
    const vol = ensureVolatile(b.playerVolatile);
    if (vol.encoreTurns > 0 && vol.encoreMove && activeLoaded!.pub.moves.includes(vol.encoreMove))
      move = vol.encoreMove;
    if (!activeLoaded!.pub.moves.includes(move)) return res.status(400).json({ error: 'מהלך לא ידוע לפוקימון' });
    const md = await moveDef(move);
    // Restrictions the player cannot select through in the games: reject
    // without consuming the turn instead of giving the foe a free hit.
    const restriction =
      vol.disableTurns > 0 && vol.disableMove === move ? `המהלך ${move} מנוטרל` :
      vol.tauntTurns > 0 && (!md.power || md.cls === 'status') ? 'מושמץ — רק מהלכי תקיפה' :
      vol.torment && vol.lastMove === move ? 'מיוסר — אי אפשר לחזור על אותו מהלך' :
      vol.silenceTurns > 0 && ['growl','sing','supersonic','hyper-voice','bug-buzz','snore','perish-song'].includes(move) ? 'מושתק — מהלכי קול חסומים' :
      vol.healBlockTurns > 0 && md.healing ? 'חסום מריפוי' :
      (move === 'snore' || move === 'sleep-talk') && playerStateOf(b).status !== 'sleep' ? 'המהלך עובד רק בשינה' :
      move === 'fake-out' && vol.activeTurns > 0 ? 'fake-out עובד רק בתור הראשון' : '';
    if (restriction) return res.status(400).json({ error: restriction, battle: await battleView(req.user.id, b) });
    const maxPp = Math.max(1, Number(md.pp) || 20);
    const ppNow = (await readMovePp(b.activeId))[move] ?? maxPp;
    if (ppNow <= 0) return res.status(400).json({ error: `אין PP למהלך ${move} — רפא בפוקי־סנטר`, code: 'NO_PP',
      battle: await battleView(req.user.id, b) });
    const player = await makePlayerSide();
    const foe = makeOppSide();
    const oppMove = await chooseOpponentMove();
    const oppMd = await moveDef(oppMove);
    // Priority bracket first, then effective speed (paralysis halves it):
    // a faster sleep/paralysis/confusion/flinch move lands before the foe.
    const prioDiff = (md.priority || 0) - (oppMd.priority || 0);
    const playerFirst = prioDiff !== 0 ? prioDiff > 0
      : combatantSpeed(player) >= combatantSpeed(foe);
    const doPlayer = async (defenderMoved: boolean) => {
      const p = await makePlayerSide();
      if (p.hp > 0) await executeMove(p, makeOppSide(), move, (m) => deductPlayerPp(move, m),
        { defenderMoved });
    };
    if (playerFirst) { await doPlayer(false); await opponentTurn(oppMove, true); }
    else { await opponentTurn(oppMove, false); await doPlayer(true); }
    await endOfTurn();
  } else {
    return res.status(400).json({ error: 'פעולה לא מוכרת' });
  }

  const activeNow = (await loadInstance(b.activeId))!.pub;
  // opponent fainted?
  if (opp.hp <= 0) {
    b.log.push(`${displayName(opp)} התעלף!`);
    const oppSpecies = await getSpecies(opp.speciesId).catch(() => null);
    if (oppSpecies) {
      const gained = await addEvs(b.activeId, evYield(oppSpecies).yield);
      const acc = (b.evGained = b.evGained || {});
      for (const [k, v] of Object.entries(gained)) acc[k] = (acc[k] || 0) + Number(v);
      const parts = Object.entries(gained).map(([k, v]) => `+${v} EV ${k}`);
      if (parts.length) b.log.push(`${displayName(activeNow)} צבר ${parts.join(', ')} מהניצחון!`);
    }
    const xpGain = Math.floor((opp.level * 14) * (b.kind === 'wild' ? 1 : 1.5));
    const xpEvents = await grantXp(b.activeId, xpGain);
    if (xpEvents.some(e => e.startsWith('level'))) b.log.push(`${displayName(activeNow)} עלה רמה!`);
    if (xpEvents.some(e => e.startsWith('evolved'))) b.log.push(`✨ ${displayName(activeNow)} התפתח!`);
    b.idx++;
    if (b.idx >= b.opponents.length) {
      await addCurrency(req.user.id, 'silver', b.rewardSilver);
      await bumpStat(req.user.id, 'wins', 1);
      if (b.kind === 'pvp') { await bumpStat(req.user.id, 'pvpWins', 1); if (b.opponentUserId) await notify(b.opponentUserId, `${req.user.trainer_name} ניצח את הצוות שלך ב־PvP אסינכרוני.`); }
      let badge = null;
      if (b.kind === 'gym') {
        const gym = GYMS.find(g => g.id === b.gymId);
        const user = await one('SELECT badges FROM users WHERE id=?', [req.user.id]);
        const badges = parse(user.badges, []);
        if (gym && !badges.includes(gym.id)) { badges.push(gym.id); badge = gym.badge; await run('UPDATE users SET badges=? WHERE id=?', [JSON.stringify(badges), req.user.id]); }
      }
      // trainer XP / level (capped like pokemon EXP)
      const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
      let xp = Math.max(0, Number(u.xp) || 0) + 30, level = Math.max(1, Math.min(100, Number(u.level) || 1));
      while (level < 100 && xp >= xpForLevel(level + 1)) level++;
      xp = Math.min(xp, xpCapForLevel(level));
      await run('UPDATE users SET xp=?, level=? WHERE id=?', [xp, level, req.user.id]);
      b.log.push(`ניצחת! +${b.rewardSilver} Silver${badge ? ` וקיבלת ${badge}` : ''}`);
      return finish('won', { rewardSilver: b.rewardSilver, badge, xpEvents, xpGain,
        trainerLevel: level, trainerLevelUp: level > u.level,
        ...(itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {}) });
    }
    b.log.push(`היריב שולח את ${displayName(b.opponents[b.idx])}!`);
    // The active may have fainted to residual/curse damage on the same
    // turn the opponent fell: send the next healthy member (or lose).
    const afterKo = (await loadInstance(b.activeId))!.pub;
    if (afterKo.hp <= 0) {
      b.log.push(`${displayName(afterKo)} התעלף!`);
      const team = await userPokemon(req.user.id, 'team');
      const nextAlive = team.find(p => p.hp > 0);
      if (!nextAlive) { b.log.push('כל הצוות התעלף…'); return finish('lost'); }
      clearPlayerVolatile(b);
      b.activeId = nextAlive.id; playerStateOf(b);
      b.log.push(`שולח את ${displayName(nextAlive)}!`);
    }
    return res.json({ battle: await battleView(req.user.id, b),
      ...(itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {}) });
  }
  // player fainted?
  const current = (await loadInstance(b.activeId))!.pub;
  if (current.hp <= 0) {
    b.log.push(`${displayName(current)} התעלף!`);
    const team = await userPokemon(req.user.id, 'team');
    const nextAlive = team.find(p => p.hp > 0);
    if (!nextAlive) { b.log.push('כל הצוות התעלף…'); return finish('lost',
      itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {}); }
    clearPlayerVolatile(b);
    b.activeId = nextAlive.id; playerStateOf(b);
    b.log.push(`שולח את ${displayName(nextAlive)}!`);
  }
  res.json({ battle: await battleView(req.user.id, b),
    ...(itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {}) });
}));

// ---------- shop / bag ----------
app.get('/api/shop', auth, wrap(async (req: any, res: any) => {
  const items = await getItems();
  res.json({ items: Object.values(items).filter(i => i.active), inventory: await inventory(req.user.id) });
}));
app.post('/api/shop/buy', auth, wrap(async (req: any, res: any) => {
  const item = await getItem(req.body.itemId);
  const qty = Math.max(1, Math.min(99, Number(req.body.qty || 1)));
  if (!item || !item.active) return res.status(400).json({ error: 'פריט לא מוכר' });
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (item.gold) {
    if (u.gold < item.gold * qty) return res.status(400).json({ error: 'אין מספיק זהב' });
    await addCurrency(req.user.id, 'gold', -item.gold * qty);
  } else {
    if (u.silver < item.price * qty) return res.status(400).json({ error: 'אין מספיק Silver' });
    await addCurrency(req.user.id, 'silver', -item.price * qty);
  }
  await giveItem(req.user.id, req.body.itemId, qty);
  await bumpStat(req.user.id, 'trades', 1);
  res.json({ ok: true });
}));
app.post('/api/shop/sell', auth, wrap(async (req: any, res: any) => {
  const item = await getItem(req.body.itemId);
  const qty = Math.max(1, Number(req.body.qty || 1));
  if (!item || !(await takeItem(req.user.id, req.body.itemId, qty))) return res.status(400).json({ error: 'אין מספיק מהפריט' });
  await addCurrency(req.user.id, 'silver', Math.floor((item.price || 100) / 2) * qty);
  res.json({ ok: true });
}));

// ---------- market (real players) ----------
app.get('/api/market', auth, wrap(async (req: any, res: any) => {
  const rows = await q(`SELECT m.*, u.trainer_name AS seller FROM market_listings m
    JOIN users u ON u.id=m.seller_id WHERE m.status='open' ORDER BY m.created_at DESC LIMIT 100`);
  const listings = [];
  for (const r of rows) {
    let pokemon = null;
    if (r.pokemon_id) { const l = await loadInstance(r.pokemon_id); pokemon = l?.pub || null; }
    listings.push({ id: r.id, seller: r.seller, sellerId: r.seller_id, price: r.price, currency: r.currency,
      itemId: r.item_id, item: r.item_id ? (await getItem(r.item_id)) : null, pokemon, createdAt: r.created_at, mine: r.seller_id === req.user.id });
  }
  const sales = await q(`SELECT m.*, u.trainer_name AS buyer FROM market_listings m
    LEFT JOIN users u ON u.id=m.buyer_id WHERE m.seller_id=? AND m.status='sold' ORDER BY m.sold_at DESC LIMIT 20`, [req.user.id]);
  res.json({ listings, sales });
}));
app.post('/api/market/list', auth, wrap(async (req: any, res: any) => {
  const price = Math.max(1, Number(req.body.price || 0));
  if (req.body.pokemonId) {
    const loaded = await loadInstance(req.body.pokemonId);
    if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
    const team = await userPokemon(req.user.id, 'team');
    if (loaded.row.location === 'team' && team.length <= 1) return res.status(400).json({ error: 'אי אפשר למכור את האחרון בצוות' });
    await run("UPDATE pokemon_instances SET location='market' WHERE id=?", [req.body.pokemonId]);
    await run('INSERT INTO market_listings (id,seller_id,pokemon_id,price,created_at) VALUES (?,?,?,?,?)',
      [uid(), req.user.id, req.body.pokemonId, price, now()]);
  } else if (req.body.itemId && (await getItem(req.body.itemId))) {
    if (!(await takeItem(req.user.id, req.body.itemId))) return res.status(400).json({ error: 'הפריט לא בתיק' });
    await run('INSERT INTO market_listings (id,seller_id,item_id,price,created_at) VALUES (?,?,?,?,?)',
      [uid(), req.user.id, req.body.itemId, price, now()]);
  } else return res.status(400).json({ error: 'בחר פוקימון או פריט' });
  res.json({ ok: true });
}));
app.post('/api/market/buy', auth, wrap(async (req: any, res: any) => {
  const listing = await one("SELECT * FROM market_listings WHERE id=? AND status='open'", [req.body.listingId]);
  if (!listing) return res.status(404).json({ error: 'המודעה כבר לא זמינה' });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: 'זו המודעה שלך' });
  const buyer = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
  if (buyer.silver < listing.price) return res.status(400).json({ error: 'אין מספיק Silver' });
  await addCurrency(req.user.id, 'silver', -listing.price);
  await addCurrency(listing.seller_id, 'silver', listing.price);
  if (listing.pokemon_id) {
    await run("UPDATE pokemon_instances SET user_id=?, location='pc', happiness=70 WHERE id=?", [req.user.id, listing.pokemon_id]);
    await checkEvolution(listing.pokemon_id, 'trade');
  }
  if (listing.item_id) await giveItem(req.user.id, listing.item_id, 1);
  await run("UPDATE market_listings SET status='sold', sold_at=?, buyer_id=? WHERE id=?", [now(), req.user.id, listing.id]);
  await notify(listing.seller_id, `מכרת פריט בשוק תמורת ${listing.price} Silver!`);
  await bumpStat(req.user.id, 'trades', 1);
  res.json({ ok: true });
}));
app.post('/api/market/cancel', auth, wrap(async (req: any, res: any) => {
  const listing = await one("SELECT * FROM market_listings WHERE id=? AND seller_id=? AND status='open'", [req.body.listingId, req.user.id]);
  if (!listing) return res.status(404).json({ error: 'לא נמצא' });
  if (listing.pokemon_id) await run("UPDATE pokemon_instances SET location='pc' WHERE id=?", [listing.pokemon_id]);
  if (listing.item_id) await giveItem(req.user.id, listing.item_id, 1);
  await run("UPDATE market_listings SET status='cancelled' WHERE id=?", [listing.id]);
  res.json({ ok: true });
}));

// ---------- trades (real players, two-sided) ----------
app.get('/api/trades', auth, wrap(async (req: any, res: any) => {
  const rows = await q(`SELECT t.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name FROM trades t
    JOIN users fu ON fu.id=t.from_user JOIN users tu ON tu.id=t.to_user
    WHERE t.from_user=? OR t.to_user=? ORDER BY t.created_at DESC LIMIT 50`, [req.user.id, req.user.id]);
  const players = await q('SELECT id, trainer_name, level FROM users WHERE id != ? ORDER BY last_seen DESC LIMIT 50', [req.user.id]);
  const enrich = async (r: any) => ({
    ...r,
    offerPokemon: r.offer_pokemon ? (await loadInstance(r.offer_pokemon))?.pub : null,
    requestPokemon: r.request_pokemon ? (await loadInstance(r.request_pokemon))?.pub : null,
    incoming: r.to_user === req.user.id,
  });
  res.json({ trades: await Promise.all(rows.map(enrich)), players });
}));
app.post('/api/trades', auth, wrap(async (req: any, res: any) => {
  const { toUser, offerPokemon, offerSilver = 0, requestPokemon, requestSilver = 0 } = req.body || {};
  if (!toUser || toUser === req.user.id) return res.status(400).json({ error: 'בחר שחקן אחר' });
  if (offerPokemon) {
    const l = await loadInstance(offerPokemon);
    if (!l || l.row.user_id !== req.user.id) return res.status(400).json({ error: 'הפוקימון המוצע לא שלך' });
  }
  const id = uid();
  await run(`INSERT INTO trades (id,from_user,to_user,offer_pokemon,offer_silver,request_pokemon,request_silver,created_at)
    VALUES (?,?,?,?,?,?,?,?)`, [id, req.user.id, toUser, offerPokemon || null, Math.max(0, offerSilver),
    requestPokemon || null, Math.max(0, requestSilver), now()]);
  await notify(toUser, `${req.user.trainer_name} שלח לך הצעת מסחר!`);
  res.json({ ok: true, id });
}));
app.post('/api/trades/:id/respond', auth, wrap(async (req: any, res: any) => {
  const trade = await one("SELECT * FROM trades WHERE id=? AND status='pending'", [req.params.id]);
  if (!trade) return res.status(404).json({ error: 'ההצעה לא זמינה' });
  if (req.body.accept) {
    if (trade.to_user !== req.user.id) return res.status(403).json({ error: 'רק הנמען יכול לאשר' });
    const from = await one('SELECT silver FROM users WHERE id=?', [trade.from_user]);
    const to = await one('SELECT silver FROM users WHERE id=?', [trade.to_user]);
    if (from.silver < trade.offer_silver || to.silver < trade.request_silver)
      return res.status(400).json({ error: 'אין מספיק Silver לאחד הצדדים' });
    if (trade.offer_pokemon) {
      const l = await loadInstance(trade.offer_pokemon);
      if (!l || l.row.user_id !== trade.from_user) return res.status(400).json({ error: 'הפוקימון המוצע כבר לא זמין' });
    }
    if (trade.request_pokemon) {
      const l = await loadInstance(trade.request_pokemon);
      if (!l || l.row.user_id !== trade.to_user) return res.status(400).json({ error: 'הפוקימון המבוקש כבר לא זמין' });
    }
    await addCurrency(trade.from_user, 'silver', trade.request_silver - trade.offer_silver);
    await addCurrency(trade.to_user, 'silver', trade.offer_silver - trade.request_silver);
    if (trade.offer_pokemon) { await run("UPDATE pokemon_instances SET user_id=?, location='pc' WHERE id=?", [trade.to_user, trade.offer_pokemon]); await checkEvolution(trade.offer_pokemon, 'trade'); }
    if (trade.request_pokemon) { await run("UPDATE pokemon_instances SET user_id=?, location='pc' WHERE id=?", [trade.from_user, trade.request_pokemon]); await checkEvolution(trade.request_pokemon, 'trade'); }
    await run("UPDATE trades SET status='accepted' WHERE id=?", [trade.id]);
    await notify(trade.from_user, 'הצעת המסחר שלך אושרה!');
    await bumpStat(req.user.id, 'trades', 1);
  } else {
    await run("UPDATE trades SET status='declined' WHERE id=?", [trade.id]);
  }
  res.json({ ok: true });
}));

// ---------- chat / forum / messages / leaderboard ----------
app.get('/api/chat', auth, wrap(async (req: any, res: any) => {
  const rows = await q(`SELECT m.*, u.is_admin, u.level AS user_level, u.trainer_avatar, u.username AS account, u.profile_pic, u.profile_frame
    FROM chat_messages m LEFT JOIN users u ON u.id = m.user_id
    ORDER BY m.created_at DESC LIMIT 80`);
  const messages = rows.reverse();
  const reactions = messages.length
    ? await q(`SELECT * FROM chat_reactions WHERE message_id IN (${messages.map(() => '?').join(',')})`, messages.map((m: any) => m.id))
    : [];
  for (const m of messages) {
    const mine = reactions.filter((r: any) => r.message_id === m.id);
    const grouped: Record<string, { count: number; mine: boolean }> = {};
    for (const r of mine) {
      grouped[r.emoji] = grouped[r.emoji] || { count: 0, mine: false };
      grouped[r.emoji].count++;
      if (r.user_id === req.user.id) grouped[r.emoji].mine = true;
    }
    m.reactions = grouped;
    m.isAdmin = Number(m.is_admin) === 1;
  }
  const online = await q(`SELECT id, username, trainer_name, level, is_admin, trainer_avatar, profile_pic, profile_frame FROM users
    WHERE last_seen > ? ORDER BY level DESC LIMIT 30`, [now() - 10 * 60 * 1000]);
  res.json({ messages, online: online.map((o: any) => ({ ...o, isAdmin: Number(o.is_admin) === 1 })) });
}));
const CHAT_EMOJI = ['❤️', '👍', '😂', '🔥', '😮', '🎉'];
app.post('/api/chat/:id/react', auth, wrap(async (req: any, res: any) => {
  const emoji = String(req.body.emoji || '');
  if (!CHAT_EMOJI.includes(emoji)) return res.status(400).json({ error: 'אימוג׳י לא נתמך' });
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: 'הושתקת מהצ׳אט' });
  const msg = await one('SELECT id FROM chat_messages WHERE id=?', [req.params.id]);
  if (!msg) return res.status(404).json({ error: 'ההודעה לא נמצאה' });
  const existing = await one('SELECT * FROM chat_reactions WHERE message_id=? AND user_id=? AND emoji=?',
    [req.params.id, req.user.id, emoji]);
  if (existing) await run('DELETE FROM chat_reactions WHERE message_id=? AND user_id=? AND emoji=?',
    [req.params.id, req.user.id, emoji]);
  else await run('INSERT INTO chat_reactions (message_id,user_id,emoji,created_at) VALUES (?,?,?,?)',
    [req.params.id, req.user.id, emoji, now()]);
  res.json({ ok: true, reacted: !existing });
}));

// ---------- Game config (admin-editable) + auto-moderation ----------
const DEFAULT_CONFIG: any = {
  dailyBase: 500, dailyStep: 100, gymReward: 1500, leagueReward: 4000, trainerReward: 800,
  wheel: [
    { label: '200 כסף', kind: 'silver', amount: 200, itemId: '' },
    { label: '5 פוקדורים', kind: 'item', amount: 5, itemId: 'poke-ball' },
    { label: '1,000 כסף', kind: 'silver', amount: 1000, itemId: '' },
    { label: 'שיקוי־על', kind: 'item', amount: 1, itemId: 'super-potion' },
    { label: '5 זהב', kind: 'gold', amount: 5, itemId: '' },
    { label: 'כדור מעולה', kind: 'item', amount: 1, itemId: 'great-ball' },
  ],
  questRewards: {},
  // Field-battle level range: unlocked max = trainer level x multiplier.
  fieldLevels: { multiplier: 2, rangeWidth: 5, maxLevel: 100, startLevel: 2 },
};
function sanitizeFieldLevels(v: any) {
  const d = DEFAULT_CONFIG.fieldLevels;
  const num = (x: any, lo: number, hi: number, fb: number) => {
    const n = Number(x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
  };
  const maxLevel = Math.round(num(v?.maxLevel, 10, 100, d.maxLevel));
  const startLevel = Math.min(maxLevel, Math.round(num(v?.startLevel, 1, 50, d.startLevel)));
  return {
    multiplier: Math.round(num(v?.multiplier, 0.5, 10, d.multiplier) * 10) / 10,
    rangeWidth: Math.round(num(v?.rangeWidth, 1, 20, d.rangeWidth)),
    maxLevel, startLevel,
  };
}
function fieldLevelInfo(cfg: any, trainerLevel: number) {
  const fl = sanitizeFieldLevels(cfg?.fieldLevels);
  const lvl = Math.max(1, Math.round(Number(trainerLevel) || 1));
  const unlockedMax = Math.min(fl.maxLevel,
    Math.max(fl.startLevel + fl.rangeWidth - 1, Math.floor(lvl * fl.multiplier)));
  const maxLow = Math.max(fl.startLevel, unlockedMax - fl.rangeWidth + 1);
  let nextTrainerLevel: number | null = null, nextUnlockedMax: number | null = null;
  if (unlockedMax < fl.maxLevel) {
    nextTrainerLevel = lvl + 1;
    while (Math.floor(nextTrainerLevel * fl.multiplier) <= unlockedMax) nextTrainerLevel++;
    nextUnlockedMax = Math.min(fl.maxLevel, Math.floor(nextTrainerLevel * fl.multiplier));
  }
  return { ...fl, trainerLevel: lvl, unlockedMax, maxLow, nextTrainerLevel, nextUnlockedMax };
}
async function gameConfig() {
  const row = await one("SELECT value FROM game_settings WHERE key='config'");
  const saved = parse(row?.value, {});
  return { ...DEFAULT_CONFIG, ...saved,
    wheel: Array.isArray(saved.wheel) && saved.wheel.length >= 2 ? saved.wheel : DEFAULT_CONFIG.wheel,
    questRewards: saved.questRewards || {}, fieldLevels: sanitizeFieldLevels(saved.fieldLevels) };
}
const DEFAULT_BANNED = ['זונה','בן זונה','כוס','זין','חרא','מניאק','מפגר','דפוק','תמות','אני אהרוג',
  'fuck','shit','bitch','asshole','nigger','faggot','kill yourself','kys','free robux','bitcoin giveaway'];
async function bannedWords(): Promise<string[]> {
  const row = await one("SELECT value FROM game_settings WHERE key='banned_words'");
  const saved = parse(row?.value, null);
  return Array.isArray(saved) ? saved : DEFAULT_BANNED;
}
// Censors banned words / suspicious links / spam; logs an event; auto-mutes repeat offenders.
async function moderate(user: any, source: string, raw: string) {
  if (Number(user.is_admin) === 1) return { body: raw, flagged: false, eventId: '' };
  const words = await bannedWords();
  let body = raw; const matched: string[] = [];
  for (const w of words) {
    if (!w) continue;
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(esc, 'gi');
    if (re.test(body)) { matched.push(w); body = body.replace(re, '***'); }
  }
  const linkRe = /(https?:\/\/|www\.)[^\s]+/gi;
  if (linkRe.test(body)) { matched.push('קישור'); body = body.replace(linkRe, '[קישור הוסר]'); }
  if (/(.)\1{9,}/.test(body)) { matched.push('ספאם'); body = body.replace(/(.)\1{9,}/g, '$1$1$1'); }
  if (!matched.length) return { body, flagged: false, eventId: '' };
  const eventId = uid();
  await run(`INSERT INTO moderation_events (id,user_id,username,source,body,matched,action,status,created_at)
    VALUES (?,?,?,?,?,?, 'censored','pending',?)`,
    [eventId, user.id, user.trainer_name, source, raw, matched.join(', '), now()]);
  const strikes = await one(`SELECT COUNT(*) AS c FROM moderation_events
    WHERE user_id=? AND created_at > ?`, [user.id, now() - 24 * 3600 * 1000]);
  const n = Number(strikes.c);
  if (n >= 3) {
    const muteMs = n >= 5 ? 24 * 3600 * 1000 : 3600 * 1000;
    await run('UPDATE users SET muted_until=? WHERE id=?', [now() + muteMs, user.id]);
    await run("UPDATE moderation_events SET action=? WHERE id=?",
      [n >= 5 ? 'auto-mute-24h' : 'auto-mute-1h', eventId]);
  }
  await notify(user.id, '⚠️ ההודעה שלך צונזרה בגלל שפה לא נאותה. הפרות חוזרות יובילו להשתקה.');
  return { body, flagged: true, eventId };
}
// Rich posts (forum/news): sanitize HTML, censor banned words in text
// nodes only (links/images are a feature here, not spam), log strikes.
const RICH_MAX = 900_000;
async function moderateRich(user: any, source: string, rawHtml: string) {
  const clean = sanitizeRich(String(rawHtml || '').slice(0, RICH_MAX));
  if (Number(user.is_admin) === 1) return { body: clean, flagged: false };
  const { html, matched } = censorRichText(clean, await bannedWords());
  if (!matched.length) return { body: html, flagged: false };
  const eventId = uid();
  await run(`INSERT INTO moderation_events (id,user_id,username,source,body,matched,action,status,created_at)
    VALUES (?,?,?,?,?,?, 'censored','pending',?)`,
    [eventId, user.id, user.trainer_name, source, richPlainText(clean).slice(0, 1000), matched.join(', '), now()]);
  const strikes = await one(`SELECT COUNT(*) AS c FROM moderation_events
    WHERE user_id=? AND created_at > ?`, [user.id, now() - 24 * 3600 * 1000]);
  const n = Number(strikes.c);
  if (n >= 3) {
    const muteMs = n >= 5 ? 24 * 3600 * 1000 : 3600 * 1000;
    await run('UPDATE users SET muted_until=? WHERE id=?', [now() + muteMs, user.id]);
    await run("UPDATE moderation_events SET action=? WHERE id=?",
      [n >= 5 ? 'auto-mute-24h' : 'auto-mute-1h', eventId]);
  }
  await notify(user.id, '⚠️ הפוסט שלך צונזר בגלל שפה לא נאותה. הפרות חוזרות יובילו להשתקה.');
  return { body: html, flagged: true };
}
app.post('/api/chat', auth, wrap(async (req: any, res: any) => {
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: `הושתקת מהצ׳אט עד ${new Date(Number(req.user.muted_until)).toLocaleString('he-IL')}` });
  const raw = String(req.body.body || '').normalize('NFC').slice(0, 300).trim();
  if (!raw) return res.status(400).json({ error: 'הודעה ריקה' });
  const mod = await moderate(req.user, 'chat', raw);
  const mid = uid();
  await run('INSERT INTO chat_messages (id,user_id,username,body,created_at) VALUES (?,?,?,?,?)',
    [mid, req.user.id, req.user.trainer_name, mod.body, now()]);
  if (mod.eventId) await run('UPDATE moderation_events SET message_id=? WHERE id=?', [mid, mod.eventId]);
  res.json({ ok: true, moderated: mod.flagged });
}));
const threadPub = (t: any) => ({ ...t, body: sanitizeRich(t.body), locked: !!Number(t.locked), pinned: !!Number(t.pinned),
  preview: richPlainText(t.body).slice(0, 220) });
app.get('/api/forum', auth, wrap(async (_req: any, res: any) => {
  const threads = await q(`SELECT t.*, u.username AS account, u.profile_pic, u.profile_frame, u.trainer_avatar,
      (SELECT COUNT(*) FROM forum_posts p WHERE p.thread_id=t.id) AS replies
    FROM forum_threads t LEFT JOIN users u ON u.id=t.user_id ORDER BY t.pinned DESC, t.created_at DESC LIMIT 50`);
  res.json({ threads: threads.map(threadPub) });
}));
app.post('/api/forum', auth, wrap(async (req: any, res: any) => {
  const titleRaw = String(req.body.title || '').normalize('NFC').slice(0, 120).trim();
  if (!titleRaw || !richPlainText(String(req.body.body || '')).trim() && !/<img/i.test(String(req.body.body || '')))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  const title = (await moderate(req.user, 'forum', titleRaw)).body;
  const body = (await moderateRich(req.user, 'forum', String(req.body.body || ''))).body;
  const id = uid();
  await run('INSERT INTO forum_threads (id,user_id,username,title,body,created_at) VALUES (?,?,?,?,?,?)',
    [id, req.user.id, req.user.trainer_name, title, body, now()]);
  res.json({ ok: true, id });
}));
app.get('/api/forum/:id', auth, wrap(async (req: any, res: any) => {
  const thread = await one(`SELECT t.*, u.username AS account, u.profile_pic, u.profile_frame, u.trainer_avatar
    FROM forum_threads t LEFT JOIN users u ON u.id=t.user_id WHERE t.id=?`, [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'לא נמצא' });
  const posts = await q(`SELECT p.*, u.username AS account, u.profile_pic, u.profile_frame, u.trainer_avatar
    FROM forum_posts p LEFT JOIN users u ON u.id=p.user_id WHERE p.thread_id=? ORDER BY p.created_at`, [req.params.id]);
  res.json({ thread: threadPub(thread), posts: posts.map((p: any) => ({ ...p, body: sanitizeRich(p.body) })) });
}));
app.post('/api/forum/:id/posts', auth, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'האשכול לא נמצא' });
  if (Number(thread.locked) && !Number(req.user.is_admin))
    return res.status(403).json({ error: '🔒 האשכול נעול לתגובות על ידי המנהל' });
  const raw = String(req.body.body || '');
  if (!richPlainText(raw).trim() && !/<img/i.test(raw))
    return res.status(400).json({ error: 'הודעה ריקה' });
  const body = (await moderateRich(req.user, 'forum', raw)).body;
  await run('INSERT INTO forum_posts (id,thread_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), req.params.id, req.user.id, req.user.trainer_name, body, now()]);
  res.json({ ok: true });
}));
app.get('/api/messages', auth, wrap(async (req: any, res: any) => {
  const rows = await q(`SELECT m.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name FROM messages m
    JOIN users fu ON fu.id=m.from_user JOIN users tu ON tu.id=m.to_user
    WHERE m.from_user=? OR m.to_user=? ORDER BY m.created_at DESC LIMIT 100`, [req.user.id, req.user.id]);
  await run('UPDATE messages SET read=1 WHERE to_user=?', [req.user.id]);
  const players = await q('SELECT id, trainer_name, level FROM users WHERE id != ? ORDER BY last_seen DESC LIMIT 50', [req.user.id]);
  res.json({ messages: rows, players });
}));
app.post('/api/messages', auth, wrap(async (req: any, res: any) => {
  const body = (await moderate(req.user, 'message',
    String(req.body.body || '').normalize('NFC').slice(0, 500).trim())).body;
  if (!body || !req.body.toUser) return res.status(400).json({ error: 'חסר נמען/תוכן' });
  await run('INSERT INTO messages (id,from_user,to_user,body,created_at) VALUES (?,?,?,?,?)',
    [uid(), req.user.id, req.body.toUser, body, now()]);
  await notify(req.body.toUser, `הודעה חדשה מ־${req.user.trainer_name}`);
  res.json({ ok: true });
}));
app.get('/api/leaderboard', auth, wrap(async (req: any, res: any) => {
  const users = await q('SELECT * FROM users');
  const rows = [];
  for (const u of users) {
    const caught = await one('SELECT COUNT(DISTINCT species_id) AS c FROM pokemon_instances WHERE user_id=?', [u.id]);
    const shiny = await one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND shiny=1', [u.id]);
    const stats = parse(u.stats, {});
    rows.push({ id: u.id, username: u.username, trainerName: u.trainer_name, level: u.level, avatar: u.trainer_avatar || '', profilePic: u.profile_pic || '', profileFrame: u.profile_frame || 'classic', status: u.profile_status || '', wins: stats.wins || 0,
      pvpWins: stats.pvpWins || 0, catches: stats.catches || 0, caught: Number(caught.c),
      shiny: Number(shiny.c), badges: parse(u.badges, []).length, me: u.id === req.user.id });
  }
  res.json({ rows });
}));

// ---------- farm / town / winter / workshop / move master ----------
app.get('/api/farm', auth, wrap(async (req: any, res: any) => {
  for (let i = 0; i < 6; i++)
    await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,?) ON CONFLICT(user_id,plot) DO NOTHING', [req.user.id, i]);
  await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,99) ON CONFLICT(user_id,plot) DO NOTHING', [req.user.id]);
  const plots = await q('SELECT * FROM farm_plots WHERE user_id=? ORDER BY plot', [req.user.id]);
  res.json({ plots: plots.filter((x: any) => x.plot < 99), incubator: plots.find((x: any) => x.plot === 99) || null, now: now() });
}));
const BERRY_GROW: Record<string, number> = { 'oran-berry':3,'pecha-berry':3,'cheri-berry':3,'rawst-berry':4,'aspear-berry':4,'leppa-berry':5,'sitrus-berry':6,'lum-berry':8 };
app.post('/api/farm/plant', auth, wrap(async (req: any, res: any) => {
  const isEgg = req.body.crop === 'egg';
  const plot = isEgg ? 99 : Number(req.body.plot);
  if (!isEgg && (plot < 0 || plot > 5)) return res.status(400).json({ error: 'חלקה לא תקינה' });
  await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,?) ON CONFLICT(user_id,plot) DO NOTHING', [req.user.id, plot]);
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || row.crop) return res.status(400).json({ error: isEgg ? 'המדגרה תפוסה' : 'החלקה תפוסה' });
  if (isEgg) {
    if (!(await takeItem(req.user.id, 'egg'))) return res.status(400).json({ error: 'אין ביצה בתיק' });
    await run('UPDATE farm_plots SET crop=?, planted_at=?, ready_at=? WHERE user_id=? AND plot=?',
      ['egg', now(), now() + 10 * 60 * 1000, req.user.id, plot]);
    return res.json({ ok: true });
  }
  const berryId = BERRY_GROW[req.body.crop] ? req.body.crop : 'oran-berry';
  // Planting consumes a seed pack if owned, otherwise one berry (canonical).
  // Legacy berry-seed / berry work for Oran.
  const seedId = berryId === 'oran-berry' ? 'berry-seed' : berryId.replace('-berry', '-seed');
  const consumed = await takeItem(req.user.id, seedId) || await takeItem(req.user.id, berryId)
    || (berryId === 'oran-berry' && await takeItem(req.user.id, 'berry'));
  if (!consumed) return res.status(400).json({ error: `אין זרעים או ${(await getItem(berryId))?.he || berryId} בתיק לשתילה` });
  const growMs = (BERRY_GROW[berryId] || 3) * 60 * 1000;
  await run('UPDATE farm_plots SET crop=?, planted_at=?, ready_at=? WHERE user_id=? AND plot=?',
    [berryId, now(), now() + growMs, req.user.id, plot]);
  res.json({ ok: true, crop: berryId, growMinutes: BERRY_GROW[berryId] });
}));
app.post('/api/farm/water', auth, wrap(async (req: any, res: any) => {
  const plot = Number(req.body.plot);
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || !row.crop || String(row.crop).startsWith('egg')) return res.status(400).json({ error: 'אין צמח להשקות' });
  const remain = Number(row.ready_at) - now();
  if (remain <= 0) return res.status(400).json({ error: 'כבר מוכן לקציר' });
  const readyAt = now() + Math.max(5000, Math.floor(remain * 0.7));
  await run('UPDATE farm_plots SET ready_at=? WHERE user_id=? AND plot=?', [readyAt, req.user.id, plot]);
  res.json({ ok: true, readyAt });
}));
app.post('/api/farm/harvest', auth, wrap(async (req: any, res: any) => {
  const plot = req.body.crop === 'egg' ? 99 : Number(req.body.plot);
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || !row.crop) return res.status(400).json({ error: 'החלקה ריקה' });
  if (Number(row.ready_at) > now()) return res.status(400).json({ error: 'עדיין לא מוכן' });
  await run("UPDATE farm_plots SET crop='', planted_at=0, ready_at=0 WHERE user_id=? AND plot=?", [req.user.id, plot]);
  if (String(row.crop).startsWith('egg')) {
    const wanted = Number(String(row.crop).split(':')[1] || 0);
    const species = (await loadAllSpecies()).filter((s: any) => !s.legendary);
    const speciesId = wanted && await getSpecies(wanted) ? wanted : pick(species).id;
    const created = await createInstance(req.user.id, speciesId, 1, { happiness: 120, origin: 'egg' });
    return res.json({ ok: true, hatched: created!.pub });
  }
  const berryId = BERRY_GROW[row.crop] ? row.crop : 'oran-berry';
  const yieldQty = berryId === 'lum-berry' ? 2 : 3;
  await giveItem(req.user.id, berryId, yieldQty);
  res.json({ ok: true, berries: yieldQty, itemId: berryId });
}));
app.post('/api/farm/juice', auth, wrap(async (req: any, res: any) => {
  const consumed = await takeItem(req.user.id, 'oran-berry', 3) || await takeItem(req.user.id, 'berry', 3);
  if (!consumed) return res.status(400).json({ error: 'צריך 3 פירות אורן' });
  await giveItem(req.user.id, 'lemonade', 1);
  res.json({ ok: true });
}));
app.get('/api/town/config', auth, wrap(async (_req: any, res: any) => {
  const cfg = await gameConfig();
  res.json({ dailyBase: cfg.dailyBase, dailyStep: cfg.dailyStep,
    wheel: cfg.wheel.map((p: any) => p.label) });
}));
app.post('/api/town/daily', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (u.daily_last === today()) return res.status(400).json({ error: 'כבר אספת היום' });
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const streak = u.daily_last === yesterday ? u.daily_streak + 1 : 1;
  const cfg = await gameConfig();
  const reward = Number(cfg.dailyBase) + streak * Number(cfg.dailyStep);
  await addCurrency(req.user.id, 'silver', reward);
  await run('UPDATE users SET daily_last=?, daily_streak=? WHERE id=?', [today(), streak, req.user.id]);
  res.json({ ok: true, reward, streak });
}));
app.post('/api/town/wheel', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (u.wheel_last === today()) return res.status(400).json({ error: 'כבר סובבת היום' });
  await run('UPDATE users SET wheel_last=? WHERE id=?', [today(), req.user.id]);
  const cfg = await gameConfig();
  const prizes = cfg.wheel;
  const prizeIndex = Math.floor(Math.random() * prizes.length);
  const prize = prizes[prizeIndex];
  if (prize.kind === 'item' && prize.itemId) await giveItem(req.user.id, prize.itemId, Math.max(1, Number(prize.amount) || 1));
  else await addCurrency(req.user.id, prize.kind === 'gold' ? 'gold' : 'silver', Math.max(0, Number(prize.amount) || 0));
  res.json({ ok: true, prize: prize.label, prizeIndex, prizes: prizes.map(p => p.label) });
}));
app.get('/api/town/quests', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT stats FROM users WHERE id=?', [req.user.id]);
  const stats = parse(u.stats, {});
  const claimed = await q('SELECT quest_id FROM quests WHERE user_id=? AND day=? AND claimed=1', [req.user.id, today()]);
  const claimedSet = new Set(claimed.map((r: any) => r.quest_id));
  const cfg = await gameConfig();
  res.json({ quests: QUESTS.map(qst => ({ ...qst, reward: Number(cfg.questRewards[qst.id] ?? qst.reward), progress: Math.min(qst.goal, stats[qst.counter] || 0), claimed: claimedSet.has(qst.id) })) });
}));
app.post('/api/town/quests/:id/claim', auth, wrap(async (req: any, res: any) => {
  const quest = QUESTS.find(x => x.id === req.params.id);
  if (!quest) return res.status(404).json({ error: 'משימה לא מוכרת' });
  const u = await one('SELECT stats FROM users WHERE id=?', [req.user.id]);
  if ((parse(u.stats, {})[quest.counter] || 0) < quest.goal) return res.status(400).json({ error: 'המשימה לא הושלמה' });
  const existing = await one('SELECT * FROM quests WHERE user_id=? AND quest_id=? AND day=?', [req.user.id, quest.id, today()]);
  if (existing?.claimed) return res.status(400).json({ error: 'כבר נאסף' });
  await run(`INSERT INTO quests (user_id,quest_id,progress,claimed,day) VALUES (?,?,?,?,?)
    ON CONFLICT(user_id,quest_id,day) DO UPDATE SET claimed=1`, [req.user.id, quest.id, quest.goal, 1, today()]);
  const cfg = await gameConfig();
  const reward = Number(cfg.questRewards[quest.id] ?? quest.reward);
  await addCurrency(req.user.id, 'silver', reward);
  res.json({ ok: true, reward });
}));
app.post('/api/winter/claim', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (u.winter_last === today()) return res.status(400).json({ error: 'כבר אספת את מתנת השלג היום' });
  await run('UPDATE users SET winter_last=? WHERE id=?', [today(), req.user.id]);
  await addCurrency(req.user.id, 'candies', 5);
  await giveItem(req.user.id, 'winter-cookie', 2);
  res.json({ ok: true, candies: 5, cookies: 2 });
}));
app.post('/api/workshop/craft', auth, wrap(async (req: any, res: any) => {
  const recipes: any = {
    'great-ball': { cost: { 'poke-ball': 3 }, silver: 200 },
    'super-potion': { cost: { potion: 3 }, silver: 150 },
    'lemonade': { cost: { 'oran-berry': 3 }, silver: 0 },
  };
  const recipe = recipes[req.body.itemId];
  if (!recipe) return res.status(400).json({ error: 'מתכון לא מוכר' });
  const u = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
  if (u.silver < recipe.silver) return res.status(400).json({ error: 'אין מספיק Silver' });
  for (const [item, qty] of Object.entries(recipe.cost) as any)
    if (!(await takeItem(req.user.id, item, qty))) return res.status(400).json({ error: `חסר ${(await getItem(item))?.he || item}` });
  await addCurrency(req.user.id, 'silver', -recipe.silver);
  await giveItem(req.user.id, req.body.itemId, 1);
  res.json({ ok: true });
}));
app.post('/api/move-master/teach', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.body.pokemonId);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const moveName = String(req.body.move || '');
  const learnable = loaded.species.learnset.some((l: any) => l.move === moveName);
  if (!learnable) return res.status(400).json({ error: 'הפוקימון לא יכול ללמוד את המהלך הזה' });
  if (loaded.pub.moves.includes(moveName)) return res.status(400).json({ error: 'הפוקימון כבר יודע את המהלך הזה' });
  const u = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
  if (u.silver < 1000) return res.status(400).json({ error: 'לימוד עולה 1000 Silver' });
  // Player may pick which move to forget; default keeps legacy behavior
  // (drop the oldest) when the moveset is full.
  let moves = [...loaded.pub.moves];
  const replace = String(req.body.replaceMove || '');
  if (moves.length >= 4) {
    const idx = replace ? moves.indexOf(replace) : 0;
    if (idx < 0) return res.status(400).json({ error: 'המהלך להחלפה לא נמצא' });
    moves.splice(idx, 1);
  }
  moves = [...new Set([...moves, moveName])].slice(-4);
  await addCurrency(req.user.id, 'silver', -1000);
  await run('UPDATE pokemon_instances SET moves=? WHERE id=?', [JSON.stringify(moves), req.body.pokemonId]);
  res.json({ ok: true, moves });
}));
const newsPub = (n: any) => ({ ...n, body: sanitizeRich(n.body),
  locked: !!Number(n.locked), pinned: !!Number(n.pinned),
  comments: Number(n.comments || 0), preview: richPlainText(n.body).slice(0, 220) });
app.get('/api/news', auth, wrap(async (_req: any, res: any) => {
  const rows = await q(`SELECT n.*,
      (SELECT COUNT(*) FROM news_comments c WHERE c.news_id=n.id) AS comments
    FROM news n ORDER BY n.pinned DESC, n.created_at DESC LIMIT 20`);
  res.json({ news: rows.map(newsPub) });
}));
app.get('/api/news/:id', auth, wrap(async (req: any, res: any) => {
  const post = await one(`SELECT n.*,
      (SELECT COUNT(*) FROM news_comments c WHERE c.news_id=n.id) AS comments
    FROM news n WHERE n.id=?`, [req.params.id]);
  if (!post) return res.status(404).json({ error: 'הפוסט לא נמצא' });
  const comments = await q(`SELECT c.*, u.username AS account, u.profile_pic, u.profile_frame,
      u.trainer_avatar, u.is_admin, u.level AS user_level
    FROM news_comments c LEFT JOIN users u ON u.id=c.user_id
    WHERE c.news_id=? ORDER BY c.created_at`, [req.params.id]);
  res.json({ post: newsPub(post),
    comments: comments.map((c: any) => ({ ...c, body: sanitizeRich(c.body),
      isAdmin: Number(c.is_admin) === 1, mine: c.user_id === req.user.id })) });
}));
app.post('/api/news/:id/comments', auth, wrap(async (req: any, res: any) => {
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: 'הושתקת מהתגובות' });
  const post = await one('SELECT * FROM news WHERE id=?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'הפוסט לא נמצא' });
  if (Number(post.locked) && !Number(req.user.is_admin))
    return res.status(403).json({ error: '🔒 הפוסט נעול לתגובות על ידי המנהל' });
  const raw = String(req.body.body || '');
  if (!richPlainText(raw).trim() && !/<img/i.test(raw))
    return res.status(400).json({ error: 'תגובה ריקה' });
  const body = (await moderateRich(req.user, 'news', raw)).body;
  const id = uid();
  await run('INSERT INTO news_comments (id,news_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
    [id, req.params.id, req.user.id, req.user.trainer_name, body, now()]);
  res.json({ ok: true, id });
}));
app.delete('/api/news/comments/:id', auth, wrap(async (req: any, res: any) => {
  const comment = await one('SELECT * FROM news_comments WHERE id=?', [req.params.id]);
  if (!comment) return res.status(404).json({ error: 'התגובה לא נמצאה' });
  const isAdmin = Number(req.user.is_admin) === 1;
  if (comment.user_id !== req.user.id && !isAdmin)
    return res.status(403).json({ error: 'אפשר למחוק רק תגובה שלך' });
  await run('DELETE FROM news_comments WHERE id=?', [req.params.id]);
  if (isAdmin && comment.user_id !== req.user.id)
    await adminLog(req, 'news.comment.delete', comment.username, richPlainText(comment.body).slice(0, 120));
  res.json({ ok: true });
}));
app.get('/api/notifications', auth, wrap(async (req: any, res: any) => {
  const per = Math.max(1, Math.min(50, Number(req.query.per) || 15));
  const total = Number((await one('SELECT COUNT(*) AS c FROM notifications WHERE user_id=?', [req.user.id]))?.c || 0);
  const pages = Math.max(1, Math.ceil(total / per));
  const page = Math.max(1, Math.min(pages, Number(req.query.page) || 1));
  const notifications = await q(
    'SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?',
    [req.user.id, per, (page - 1) * per]);
  const unread = Number((await one('SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND read=0', [req.user.id]))?.c || 0);
  res.json({ notifications, total, page, pages, per, unread });
}));
app.post('/api/notifications/read', auth, wrap(async (req: any, res: any) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 100) : [];
  if (ids.length) {
    for (const id of ids)
      await run('UPDATE notifications SET read=1 WHERE user_id=? AND id=?', [req.user.id, id]);
  } else {
    await run('UPDATE notifications SET read=1 WHERE user_id=?', [req.user.id]);
  }
  res.json({ ok: true });
}));

// ---------- extra: players, history, nickname/release/bulk ----------
app.get('/api/players', auth, wrap(async (req: any, res: any) => {
  const users = await q('SELECT id, trainer_name, level, last_seen FROM users WHERE id != ? ORDER BY last_seen DESC LIMIT 50', [req.user.id]);
  const players = [];
  for (const u of users) {
    const team = await userPokemon(u.id, 'team');
    const all = await userPokemon(u.id);
    players.push({ id: u.id, trainer_name: u.trainer_name, level: u.level,
      online: u.last_seen > now() - 10 * 60 * 1000,
      team: team.map(p => ({ id: p.id, speciesId: p.speciesId, name: p.name, hebrew: p.hebrew, level: p.level, sprite: p.sprite, shiny: p.shiny, ivPercent: p.ivPercent, types: p.types })),
      pokemon: all.map(p => ({ id: p.id, speciesId: p.speciesId, name: p.name, hebrew: p.hebrew, level: p.level, sprite: p.sprite, shiny: p.shiny, ivPercent: p.ivPercent, types: p.types, location: p.location })) });
  }
  res.json({ players });
}));
app.get('/api/history', auth, wrap(async (req: any, res: any) => {
  // ?kind=pvp (or any battle kind) filters server-side, so the PvP page
  // never mixes field battles into PvP history. pvpHistory is always
  // PvP-only for clients that read the unfiltered list.
  const kind = String(req.query.kind || req.query.scope || '');
  const kinds = ['wild', 'gym', 'league', 'trainer', 'pvp'];
  const rows = kinds.includes(kind)
    ? await q('SELECT * FROM battle_history WHERE user_id=? AND kind=? ORDER BY created_at DESC LIMIT 40', [req.user.id, kind])
    : await q('SELECT * FROM battle_history WHERE user_id=? ORDER BY created_at DESC LIMIT 40', [req.user.id]);
  const pvpHistory = kind === 'pvp' ? rows
    : await q("SELECT * FROM battle_history WHERE user_id=? AND kind='pvp' ORDER BY created_at DESC LIMIT 40", [req.user.id]);
  res.json({ history: rows, pvpHistory, kind: kinds.includes(kind) ? kind : null });
}));
app.post('/api/pokemon/:id/nickname', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const nickname = String(req.body.nickname || '').slice(0, 24).trim();
  await run('UPDATE pokemon_instances SET nickname=? WHERE id=?', [nickname, req.params.id]);
  res.json({ ok: true, nickname });
}));
app.post('/api/pokemon/:id/release', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  if (loaded.row.location === 'market') return res.status(400).json({ error: 'הפוקימון במודעת שוק' });
  if (loaded.row.location === 'team') {
    const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
    if (Number(c.c) <= 1) return res.status(400).json({ error: 'אי אפשר לשחרר את האחרון בצוות' });
  }
  await run('DELETE FROM pokemon_instances WHERE id=?', [req.params.id]);
  res.json({ ok: true });
}));
app.post('/api/pokemon/bulk-move', auth, wrap(async (req: any, res: any) => {
  const ids: string[] = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 60) : [];
  const to = req.body.to === 'team' ? 'team' : 'pc';
  let moved = 0;
  for (const id of ids) {
    const loaded = await loadInstance(id);
    if (!loaded || loaded.row.user_id !== req.user.id || loaded.row.location === 'market' || loaded.row.location === to) continue;
    if (to === 'team') {
      const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
      if (Number(c.c) >= 6) break;
    } else {
      const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
      if (Number(c.c) <= 1) break;
    }
    await run('UPDATE pokemon_instances SET location=? WHERE id=?', [to, id]);
    moved++;
  }
  res.json({ ok: true, moved });
}));

// ---------- admin (owner tools; every route is server-verified) ----------
const admin = [auth, adminOnly];
const num = (v: any, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
const clampInt = (v: any, min: number, max: number, fallback = min) =>
  Math.max(min, Math.min(max, Math.round(num(v, fallback))));

app.get('/api/admin/overview', ...admin, wrap(async (_req: any, res: any) => {
  const count = async (sql: string, params: any[] = []) => Number((await one(sql, params))?.c || 0);
  res.json({
    users: await count('SELECT COUNT(*) AS c FROM users'),
    admins: await count('SELECT COUNT(*) AS c FROM users WHERE is_admin=1'),
    banned: await count('SELECT COUNT(*) AS c FROM users WHERE banned=1'),
    online: await count('SELECT COUNT(*) AS c FROM users WHERE last_seen > ?', [now() - 10 * 60 * 1000]),
    activeToday: await count('SELECT COUNT(*) AS c FROM users WHERE last_seen > ?', [now() - 24 * 3600 * 1000]),
    pokemon: await count('SELECT COUNT(*) AS c FROM pokemon_instances'),
    chatMessages: await count('SELECT COUNT(*) AS c FROM chat_messages'),
    forumThreads: await count('SELECT COUNT(*) AS c FROM forum_threads'),
    marketOpen: await count("SELECT COUNT(*) AS c FROM market_listings WHERE status='open'"),
    marketSold: await count("SELECT COUNT(*) AS c FROM market_listings WHERE status='sold'"),
    trades: await count('SELECT COUNT(*) AS c FROM trades'),
    battles: await count('SELECT COUNT(*) AS c FROM battle_history'),
    items: await count('SELECT COUNT(*) AS c FROM shop_items'),
    itemsActive: await count('SELECT COUNT(*) AS c FROM shop_items WHERE active=1'),
    characters: await count('SELECT COUNT(*) AS c FROM trainer_characters WHERE active=1'),
    speciesSynced: await count('SELECT COUNT(*) AS c FROM species_cache WHERE synced_at>0'),
    recentUsers: await q('SELECT id, username, trainer_name, level, created_at, last_seen, is_admin FROM users ORDER BY created_at DESC LIMIT 8'),
    recentLog: await q('SELECT * FROM admin_log ORDER BY created_at DESC LIMIT 8'),
  });
}));

// ----- collection book claims -----
app.get('/api/admin/collections', ...admin, wrap(async (_req: any, res: any) => {
  const claims = await q(
    `SELECT c.user_id, c.collection_id, c.reward, c.claimed_at, u.username, u.trainer_name
     FROM collection_claims c JOIN users u ON u.id=c.user_id ORDER BY c.claimed_at DESC LIMIT 300`);
  const species = await loadAllSpecies();
  const titles = Object.fromEntries(buildCollections(species).map(c => [c.id, c.title]));
  res.json({ claims: claims.map((c: any) => ({ ...c, title: titles[c.collection_id] || c.collection_id })) });
}));
app.post('/api/admin/collections/reset', ...admin, wrap(async (req: any, res: any) => {
  const { userId, collectionId } = req.body || {};
  let deleted = 0;
  if (userId && collectionId) {
    const r = await run('DELETE FROM collection_claims WHERE user_id=? AND collection_id=?', [userId, collectionId]);
    deleted = Number(r[0]?.changes ?? 1);
  } else if (userId) {
    const r = await run('DELETE FROM collection_claims WHERE user_id=?', [userId]);
    deleted = Number(r[0]?.changes ?? 0);
  } else if (collectionId) {
    const r = await run('DELETE FROM collection_claims WHERE collection_id=?', [collectionId]);
    deleted = Number(r[0]?.changes ?? 0);
  } else return res.status(400).json({ error: 'צריך userId ו/או collectionId' });
  await adminLog(req, 'collections.reset', String(userId || collectionId), `deleted=${deleted}`);
  res.json({ ok: true, deleted });
}));


// ----- species (admin override layer over PokeAPI + custom species) -----
const SPECIES_TYPES = Object.keys(TYPE_CHART);
const RARITY_OVERRIDES = ['', 'common', 'uncommon', 'rare', 'veryRare', 'legendary', 'special'];
function sanitizeSpeciesInput(body: any) {
  const name = String(body.name || '').trim().toLowerCase().replace(/\s+/g, '-');
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(name))
    return { error: 'שם באנגלית: אותיות קטנות, מספרים ומקפים בלבד' };
  const types = [...new Set((Array.isArray(body.types) ? body.types : [])
    .map((t: any) => String(t).toLowerCase()).filter((t: string) => SPECIES_TYPES.includes(t)))].slice(0, 2);
  if (!types.length) return { error: 'צריך לפחות טיפוס אחד' };
  const base: any = {};
  for (const k of STAT_KEYS) base[k] = clampInt(body.base?.[k], 1, 255, 50);
  const rarityOverride = String(body.rarityOverride || '');
  if (!RARITY_OVERRIDES.includes(rarityOverride)) return { error: 'דרגת נדירות לא מוכרת' };
  let zoneIds: string[] | null = null;
  if (Array.isArray(body.zoneIds)) {
    zoneIds = [...new Set<string>(body.zoneIds.map((z: any) => String(z)))]
      .filter((z: string) => ZONES.some(zz => zz.id === z && !zz.premium));
  }
  const evolutions = (Array.isArray(body.evolutions) ? body.evolutions : []).slice(0, 8)
    .map((e: any) => ({
      to: clampInt(e.to, 1, 999999),
      method: ['level', 'stone', 'trade', 'happiness'].includes(e.method) ? e.method : 'level',
      ...(e.level ? { level: clampInt(e.level, 1, 100) } : {}),
      ...(e.item ? { item: String(e.item).toLowerCase().slice(0, 40) } : {}),
      ...(e.time ? { time: String(e.time).slice(0, 10) } : {}),
      ...(e.moveType ? { moveType: String(e.moveType).toLowerCase().slice(0, 20) } : {}),
    })).filter((e: any) => e.to > 0);
  const learnset = (Array.isArray(body.learnset) ? body.learnset : []).slice(0, 40)
    .map((l: any) => ({ level: clampInt(l.level, 1, 100, 1),
      move: String(l.move || '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, 50) }))
    .filter((l: any) => /^[a-z0-9][a-z0-9-]*$/.test(l.move))
    .sort((a: any, b: any) => a.level - b.level);
  const url = (v: any) => String(v || '').trim().slice(0, 600);
  return { value: {
    name, hebrew: String(body.hebrew || '').trim().slice(0, 60), types, base,
    abilities: (Array.isArray(body.abilities) ? body.abilities : [])
      .map((a: any) => String(a).toLowerCase().slice(0, 40)).filter(Boolean).slice(0, 6),
    learnset, evolutions,
    captureRate: clampInt(body.captureRate, 1, 255, 45),
    generation: clampInt(body.generation, 1, 9, 1),
    legendary: !!body.legendary, mythical: !!body.mythical,
    height: clampInt(body.height, 0, 10000), weight: clampInt(body.weight, 0, 100000),
    baseExperience: clampInt(body.baseExperience, 0, 10000, 64),
    flavor: String(body.flavor || '').slice(0, 500), genus: String(body.genus || '').slice(0, 80),
    sprite: url(body.sprite), spriteShiny: url(body.spriteShiny), artwork: url(body.artwork),
    rarityOverride, zoneIds,
    wild: body.wild !== false, active: body.active !== false,
  } };
}
// Store only fields that differ from the synced base, so future PokeAPI
// syncs still refresh everything the admin did not touch.
function speciesDiff(value: any, baseSp: any) {
  const diff: any = {};
  for (const [k, v] of Object.entries(value)) {
    const baseVal = k === 'rarityOverride' ? '' : k === 'zoneIds' ? null
      : k === 'wild' || k === 'active' ? true : baseSp[k];
    if (JSON.stringify(v) !== JSON.stringify(baseVal)) diff[k] = v;
  }
  return diff;
}
const speciesAdminMeta = () => ({
  zones: ZONES.filter(z => !z.premium).map(z => ({ id: z.id, he: z.he })),
  types: SPECIES_TYPES, regions: REGIONS,
  rarities: RARITY_OVERRIDES.map(id => ({ id, he: id ? GUIDE_RARITY_HE[id] : 'אוטומטי (לפי שיעור תפיסה)' })),
  moves: Object.keys(MOVES).sort(),
});
app.get('/api/admin/species', ...admin, wrap(async (req: any, res: any) => {
  const { search = '', gen = '', type = '', filter = 'all', page = '1', per = '18' } = req.query;
  let list = await loadAllSpecies(true);
  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter((s: any) => s.name.includes(q.replace(/\s+/g, '-'))
      || (s.hebrew || '').includes(search) || String(s.id) === q);
  }
  if (gen) list = list.filter((s: any) => s.generation === Number(gen));
  if (type) list = list.filter((s: any) => s.types.includes(String(type)));
  if (filter === 'custom') list = list.filter((s: any) => s.isCustom);
  if (filter === 'edited') list = list.filter((s: any) => s.hasOverride && !s.isCustom);
  if (filter === 'hidden') list = list.filter((s: any) => s.active === false);
  if (filter === 'nowild') list = list.filter((s: any) => s.wild === false);
  const perPage = Math.max(1, Math.min(60, Number(per) || 18));
  const p = Math.max(1, Number(page) || 1);
  res.json({
    total: list.length, page: p, pages: Math.max(1, Math.ceil(list.length / perPage)),
    items: list.slice((p - 1) * perPage, p * perPage).map((s: any) => ({
      id: s.id, name: s.name, hebrew: s.hebrew, types: s.types, bst: s.bst,
      generation: s.generation, region: REGIONS[s.generation] || '', sprite: s.sprite,
      artwork: s.artwork, legendary: s.legendary, mythical: s.mythical,
      rarity: rarityKey(s), rarityHe: rarityLabel(s), zones: speciesZones(s),
      zoneIds: s.zoneIds, wild: s.wild !== false, active: s.active !== false,
      isCustom: !!s.isCustom, hasOverride: !!s.hasOverride,
    })),
    meta: speciesAdminMeta(),
  });
}));
app.get('/api/admin/species/:id', ...admin, wrap(async (req: any, res: any) => {
  const sp = await getSpecies(Number(req.params.id));
  if (!sp) return res.status(404).json({ error: 'המין לא נמצא' });
  res.json({ species: { ...sp, zones: speciesZones(sp), region: REGIONS[sp.generation] || '',
    rarity: rarityKey(sp), rarityHe: rarityLabel(sp) }, meta: speciesAdminMeta() });
}));
app.post('/api/admin/species', ...admin, wrap(async (req: any, res: any) => {
  const { value, error } = sanitizeSpeciesInput(req.body || {});
  if (error) return res.status(400).json({ error });
  const all = await loadAllSpecies(true);
  if (all.some((s: any) => s.name.toLowerCase() === value!.name))
    return res.status(400).json({ error: 'כבר קיים פוקימון בשם הזה' });
  const overrides = await getSpeciesOverrides();
  let id = 10001;
  while (overrides.has(id) || all.some((s: any) => s.id === id)) id++;
  const data = { ...value, sprite: value!.sprite || '', spriteShiny: value!.spriteShiny || value!.sprite || '',
    artwork: value!.artwork || value!.sprite || '' };
  await saveSpeciesOverride(id, data, true);
  invalidateSpeciesIndex();
  await adminLog(req, 'species.create', String(id),
    `${value!.name} · ${REGIONS[value!.generation]} · אזורים: ${value!.zoneIds?.join(',') || 'אוטומטי'}`);
  res.json({ ok: true, id, species: await getSpecies(id) });
}));
app.put('/api/admin/species/:id', ...admin, wrap(async (req: any, res: any) => {
  const id = Number(req.params.id);
  const current = await getSpecies(id);
  if (!current) return res.status(404).json({ error: 'המין לא נמצא' });
  const { value, error } = sanitizeSpeciesInput(req.body || {});
  if (error) return res.status(400).json({ error });
  const all = await loadAllSpecies(true);
  if (all.some((s: any) => s.id !== id && s.name.toLowerCase() === value!.name))
    return res.status(400).json({ error: 'כבר קיים פוקימון אחר בשם הזה' });
  let data: any;
  if (current.isCustom) data = value;
  else {
    const row = await one('SELECT * FROM species_cache WHERE id=?', [id]);
    data = speciesDiff(value, serializeSpecies(row));
  }
  await saveSpeciesOverride(id, data, !!current.isCustom);
  invalidateSpeciesIndex();
  await adminLog(req, 'species.update', String(id),
    `${value!.name} · שדות: ${Object.keys(data).join(',') || 'אין'} · אזורים: ${value!.zoneIds?.join(',') || 'אוטומטי'} · פעיל=${value!.active} בטבע=${value!.wild}`);
  res.json({ ok: true, species: await getSpecies(id) });
}));
app.delete('/api/admin/species/:id', ...admin, wrap(async (req: any, res: any) => {
  const id = Number(req.params.id);
  const current = await getSpecies(id);
  if (!current) return res.status(404).json({ error: 'המין לא נמצא' });
  if (current.isCustom) {
    const held = Number((await one(
      'SELECT COUNT(*) AS c FROM pokemon_instances WHERE species_id=?', [id]))?.c || 0);
    if (held > 0) {
      const overrides = await getSpeciesOverrides();
      await saveSpeciesOverride(id, { ...overrides.get(id).data, active: false, wild: false }, true);
      invalidateSpeciesIndex();
      await adminLog(req, 'species.hide', String(id), `${current.name} מוחזק אצל שחקנים (${held}) — הוסתר`);
      return res.json({ ok: true, mode: 'hidden', held });
    }
    await deleteSpeciesOverride(id);
    invalidateSpeciesIndex();
    await adminLog(req, 'species.delete', String(id), current.name);
    return res.json({ ok: true, mode: 'deleted' });
  }
  if (!current.hasOverride) return res.status(400).json({ error: 'אין עריכות לאפס למין הזה' });
  await deleteSpeciesOverride(id);
  invalidateSpeciesIndex();
  await adminLog(req, 'species.reset', String(id), current.name);
  res.json({ ok: true, mode: 'reset', species: await getSpecies(id) });
}));

// ----- items -----
function validateItem(body: any, existingId?: string) {
  const id = existingId || String(body.id || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id)) return { error: 'מזהה פריט: אותיות אנגליות קטנות, מספרים ומקפים (2–41 תווים)' };
  const he = String(body.he || '').trim().slice(0, 60);
  if (!he) return { error: 'חסר שם פריט' };
  const kind = String(body.kind || 'food');
  if (!ITEM_KINDS.includes(kind)) return { error: 'סוג פריט לא מוכר' };
  const machine = String(body.machine || '').trim().toUpperCase().slice(0, 12);
  if (machine && !/^(TM|HM)\d{1,3}$/.test(machine)) return { error: 'מספר TM/HM לא תקין (למשל TM125)' };
  const stripMachine = (t: string) => t.replace(/^(TM|HM)\d{1,3}\s*·\s*/i, '').replace(/^(TM|HM)\s+/, '');
  const heTitled = machine ? `${machine} · ${stripMachine(he)}` : he;
  const enRaw = String(body.en || '').trim().slice(0, 80);
  const enTitled = machine && enRaw ? `${machine} · ${stripMachine(enRaw)}` : enRaw;
  return {
    value: {
      id, he: heTitled, kind, machine,
      price: clampInt(body.price, 0, 1000000),
      gold: clampInt(body.gold, 0, 100000),
      power: Math.max(0, Math.min(100000, num(body.power))),
      description: String(body.desc ?? body.description ?? '').slice(0, 200),
      icon: String(body.sprite || body.icon || '').slice(0, 500),
      en: enTitled,
      sprite: String(body.sprite || (/^https?:/.test(body.icon || '') ? body.icon : '')).slice(0, 500),
      category: String(body.category || categoryOf(kind)).slice(0, 30),
      move: String(body.move || '').trim().toLowerCase().slice(0, 60),
      reusable: body.reusable === true || body.reusable === 1 ? 1 : 0,
      active: body.active === false || body.active === 0 ? 0 : 1,
      sort: clampInt(body.sort, 0, 10000, 999),
    },
  };
}
app.get('/api/admin/items', ...admin, wrap(async (_req: any, res: any) => {
  res.json({ items: Object.values(await getItems()), kinds: ITEM_KINDS });
}));
app.post('/api/admin/items', ...admin, wrap(async (req: any, res: any) => {
  const { value, error } = validateItem(req.body || {});
  if (error) return res.status(400).json({ error });
  if (await one('SELECT id FROM shop_items WHERE id=?', [value!.id]))
    return res.status(409).json({ error: 'מזהה הפריט כבר קיים' });
  const v = value!;
  await run(`INSERT INTO shop_items (id,he,price,gold,kind,power,description,icon,category,active,sort,created_at,updated_at,en,sprite,move,reusable,machine)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [v.id, v.he, v.price, v.gold, v.kind, v.power, v.description, v.icon, v.category, v.active, v.sort, now(), now(), v.en, v.sprite, v.move, v.reusable, v.machine]);
  invalidateCatalog();
  await adminLog(req, 'item.create', v.id, `${v.he} · ${v.kind} · ${v.price} כסף`);
  res.json({ ok: true, item: await getItem(v.id) });
}));
app.put('/api/admin/items/:id', ...admin, wrap(async (req: any, res: any) => {
  const existing = await one('SELECT * FROM shop_items WHERE id=?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'פריט לא נמצא' });
  const { value, error } = validateItem(req.body || {}, req.params.id);
  if (error) return res.status(400).json({ error });
  const v = value!;
  await run(`UPDATE shop_items SET he=?,price=?,gold=?,kind=?,power=?,description=?,icon=?,category=?,active=?,sort=?,updated_at=?,en=?,sprite=?,move=?,reusable=?,machine=? WHERE id=?`,
    [v.he, v.price, v.gold, v.kind, v.power, v.description, v.icon, v.category, v.active, v.sort, now(), v.en, v.sprite, v.move, v.reusable, v.machine, v.id]);
  invalidateCatalog();
  await adminLog(req, 'item.update', v.id, `${v.he} · ${v.kind} · ${v.price} כסף · פעיל=${v.active}`);
  res.json({ ok: true, item: await getItem(v.id) });
}));
app.delete('/api/admin/items/:id', ...admin, wrap(async (req: any, res: any) => {
  const existing = await one('SELECT * FROM shop_items WHERE id=?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'פריט לא נמצא' });
  const held = Number((await one('SELECT COUNT(*) AS c FROM inventory WHERE item_id=? AND qty>0', [req.params.id]))?.c || 0);
  const listed = Number((await one("SELECT COUNT(*) AS c FROM market_listings WHERE item_id=? AND status='open'", [req.params.id]))?.c || 0);
  if (held > 0 || listed > 0) {
    // Keep player inventories intact: hide from the shop instead of deleting.
    await run('UPDATE shop_items SET active=0, updated_at=? WHERE id=?', [now(), req.params.id]);
    invalidateCatalog();
    await adminLog(req, 'item.disable', req.params.id, `מוחזק אצל ${held} שחקנים, ${listed} מודעות פתוחות`);
    return res.json({ ok: true, mode: 'disabled', held, listed });
  }
  await run('DELETE FROM shop_items WHERE id=?', [req.params.id]);
  invalidateCatalog();
  await adminLog(req, 'item.delete', req.params.id, existing.he);
  res.json({ ok: true, mode: 'deleted' });
}));

// ----- trainer characters -----
app.get('/api/admin/characters', ...admin, wrap(async (_req: any, res: any) => {
  const usage = await q('SELECT trainer_avatar, COUNT(*) AS c FROM users GROUP BY trainer_avatar');
  const byId = Object.fromEntries(usage.map((r: any) => [r.trainer_avatar, Number(r.c)]));
  res.json({ characters: (await getCharacters()).map(c => ({ ...c, users: byId[c.id] || 0 })) });
}));
app.post('/api/admin/characters', ...admin, wrap(async (req: any, res: any) => {
  const id = String(req.body.id || '').trim().toLowerCase();
  const label = String(req.body.label || '').trim().slice(0, 60);
  const imageUrl = String(req.body.imageUrl || '').trim().slice(0, 1000);
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id)) return res.status(400).json({ error: 'מזהה דמות לא תקין' });
  if (!label || !imageUrl) return res.status(400).json({ error: 'חסרים שם או כתובת תמונה' });
  if (await one('SELECT id FROM trainer_characters WHERE id=?', [id]))
    return res.status(409).json({ error: 'מזהה הדמות כבר קיים' });
  await run('INSERT INTO trainer_characters (id,label,image_url,active,sort,created_at) VALUES (?,?,?,?,?,?)',
    [id, label, imageUrl, req.body.active === false ? 0 : 1, clampInt(req.body.sort, 0, 10000, 999), now()]);
  invalidateCatalog();
  await adminLog(req, 'character.create', id, label);
  res.json({ ok: true });
}));
app.put('/api/admin/characters/:id', ...admin, wrap(async (req: any, res: any) => {
  const existing = await one('SELECT * FROM trainer_characters WHERE id=?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'דמות לא נמצאה' });
  const label = String(req.body.label ?? existing.label).trim().slice(0, 60);
  const imageUrl = String(req.body.imageUrl ?? existing.image_url).trim().slice(0, 1000);
  if (!label || !imageUrl) return res.status(400).json({ error: 'חסרים שם או כתובת תמונה' });
  await run('UPDATE trainer_characters SET label=?, image_url=?, active=?, sort=? WHERE id=?',
    [label, imageUrl, req.body.active === false || req.body.active === 0 ? 0 : 1,
     clampInt(req.body.sort, 0, 10000, Number(existing.sort || 0)), req.params.id]);
  invalidateCatalog();
  await adminLog(req, 'character.update', req.params.id, label);
  res.json({ ok: true });
}));
app.delete('/api/admin/characters/:id', ...admin, wrap(async (req: any, res: any) => {
  const existing = await one('SELECT * FROM trainer_characters WHERE id=?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'דמות לא נמצאה' });
  const users = Number((await one('SELECT COUNT(*) AS c FROM users WHERE trainer_avatar=?', [req.params.id]))?.c || 0);
  if (users > 0) {
    await run('UPDATE trainer_characters SET active=0 WHERE id=?', [req.params.id]);
    invalidateCatalog();
    await adminLog(req, 'character.disable', req.params.id, `${users} שחקנים משתמשים בדמות`);
    return res.json({ ok: true, mode: 'disabled', users });
  }
  await run('DELETE FROM trainer_characters WHERE id=?', [req.params.id]);
  invalidateCatalog();
  await adminLog(req, 'character.delete', req.params.id, existing.label);
  res.json({ ok: true, mode: 'deleted' });
}));

// ----- users -----
const adminUserView = (u: any) => ({
  id: u.id, username: u.username, trainerName: u.trainer_name,
  level: Math.max(1, Math.min(100, Math.floor(Number(u.level) || 1))),
  xp: Math.max(0, Math.min(Number(u.xp) || 0,
    xpCapForLevel(Math.max(1, Math.min(100, Math.floor(Number(u.level) || 1)))))),
  xpNext: xpCapForLevel(Math.max(1, Math.min(100, Math.floor(Number(u.level) || 1)))),
  silver: u.silver, gold: u.gold, candies: u.candies, region: u.region,
  badges: parse(u.badges, []), stats: parse(u.stats, {}),
  isAdmin: !!Number(u.is_admin), banned: !!Number(u.banned),
  mutedUntil: Number(u.muted_until || 0), avatar: u.trainer_avatar || '',
  createdAt: u.created_at, lastSeen: u.last_seen,
  online: Number(u.last_seen) > now() - 10 * 60 * 1000,
});
app.get('/api/admin/users', ...admin, wrap(async (req: any, res: any) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  let rows = await q('SELECT * FROM users ORDER BY last_seen DESC LIMIT 500');
  if (search) rows = rows.filter((u: any) =>
    u.username.toLowerCase().includes(search) || (u.trainer_name || '').toLowerCase().includes(search));
  const users = [];
  for (const u of rows) {
    const poke = await one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=?', [u.id]);
    users.push({ ...adminUserView(u), pokemonCount: Number(poke?.c || 0) });
  }
  res.json({ users });
}));
app.get('/api/admin/users/:id', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const [team, pc, inv, history, chat] = await Promise.all([
    userPokemon(u.id, 'team'), userPokemon(u.id, 'pc'), inventory(u.id),
    q('SELECT * FROM battle_history WHERE user_id=? ORDER BY created_at DESC LIMIT 15', [u.id]),
    q('SELECT * FROM chat_messages WHERE user_id=? ORDER BY created_at DESC LIMIT 15', [u.id]),
  ]);
  res.json({ user: adminUserView(u), team, pc, inventory: inv, history, chat });
}));
app.put('/api/admin/users/:id', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const b = req.body || {};
  const self = u.id === req.user.id;
  if (self && (b.banned === true || b.isAdmin === false))
    return res.status(400).json({ error: 'אי אפשר לחסום או לשלול אדמין מעצמך' });
  const fields: string[] = []; const params: any[] = []; const changes: string[] = [];
  const set = (col: string, val: any, label: string) => { fields.push(`${col}=?`); params.push(val); changes.push(`${label}=${val}`); };
  if (b.silver != null) set('silver', clampInt(b.silver, 0, 100000000), 'silver');
  if (b.gold != null) set('gold', clampInt(b.gold, 0, 1000000), 'gold');
  if (b.candies != null) set('candies', clampInt(b.candies, 0, 1000000), 'candies');
  if (b.level != null) set('level', clampInt(b.level, 1, 100), 'level');
  if (b.xp != null) {
    // Cap EXP at the (possibly just-changed) level's ceiling.
    const lvl = b.level != null ? clampInt(b.level, 1, 100)
      : Math.max(1, Math.min(100, Math.floor(Number(u.level) || 1)));
    set('xp', clampInt(b.xp, 0, xpCapForLevel(lvl)), 'xp');
  }
  if (b.trainerName != null) set('trainer_name', String(b.trainerName).slice(0, 40) || u.trainer_name, 'trainerName');
  if (b.isAdmin != null) set('is_admin', b.isAdmin ? 1 : 0, 'isAdmin');
  if (b.banned != null) set('banned', b.banned ? 1 : 0, 'banned');
  if (b.mutedMinutes != null) set('muted_until', b.mutedMinutes > 0 ? now() + clampInt(b.mutedMinutes, 0, 525600) * 60000 : 0, 'mutedMinutes');
  if (!fields.length) return res.status(400).json({ error: 'אין שינויים' });
  if (b.banned === true) { fields.push('token_version = token_version + 1'); }
  await run(`UPDATE users SET ${fields.join(', ')} WHERE id=?`, [...params, u.id]);
  await adminLog(req, 'user.update', u.username, changes.join(', '));
  res.json({ ok: true, user: adminUserView(await one('SELECT * FROM users WHERE id=?', [u.id])) });
}));
app.post('/api/admin/users/:id/disconnect', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  await run('UPDATE users SET token_version = token_version + 1 WHERE id=?', [u.id]);
  await adminLog(req, 'user.disconnect', u.username, 'כל החיבורים בוטלו');
  res.json({ ok: true });
}));
app.delete('/api/admin/users/:id', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'אי אפשר למחוק את עצמך' });
  if (req.body?.confirm !== u.username)
    return res.status(400).json({ error: 'אישור מחיקה: שלח את שם המשתמש המדויק' });
  const id = u.id;
  await run('DELETE FROM market_listings WHERE seller_id=? OR buyer_id=?', [id, id]);
  await run('DELETE FROM trades WHERE from_user=? OR to_user=?', [id, id]);
  await run('DELETE FROM messages WHERE from_user=? OR to_user=?', [id, id]);
  await run('DELETE FROM news_comments WHERE user_id=?', [id]);
  await run('DELETE FROM forum_posts WHERE user_id=?', [id]);
  await run('DELETE FROM forum_threads WHERE user_id=?', [id]);
  await run('DELETE FROM chat_messages WHERE user_id=?', [id]);
  await run('DELETE FROM notifications WHERE user_id=?', [id]);
  await run('DELETE FROM farm_plots WHERE user_id=?', [id]);
  await run('DELETE FROM quests WHERE user_id=?', [id]);
  await run('DELETE FROM battle_history WHERE user_id=?', [id]);
  await run('DELETE FROM inventory WHERE user_id=?', [id]);
  await run('DELETE FROM pokemon_instances WHERE user_id=?', [id]);
  await run('DELETE FROM users WHERE id=?', [id]);
  await adminLog(req, 'user.delete', u.username, `נמחק לצמיתות (${u.trainer_name})`);
  res.json({ ok: true });
}));
app.post('/api/admin/users/:id/grant-pokemon', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const speciesId = clampInt(req.body.speciesId, 1, 100000);
  const sp = await getSpecies(speciesId);
  if (!sp) return res.status(400).json({ error: 'מין לא קיים במאגר' });
  const level = clampInt(req.body.level, 1, 100, 5);
  const ivs = req.body.ivPercent != null
    ? Object.fromEntries(STAT_KEYS.map(k => [k, Math.max(0, Math.min(31, Math.round(clampInt(req.body.ivPercent, 0, 100, 50) / 100 * 31) + rand(-2, 2)))]))
    : undefined;
  const created = await createInstance(u.id, speciesId, level, {
    shiny: !!req.body.shiny, happiness: clampInt(req.body.happiness, 0, 255, 90), ivs, origin: 'admin',
  });
  await notify(u.id, `🎁 קיבלת מהמנהל: ${sp.name} רמה ${level}${req.body.shiny ? ' שייני ✨' : ''}!`);
  await adminLog(req, 'pokemon.grant', u.username, `${sp.name} #${speciesId} Lv.${level}${req.body.shiny ? ' shiny' : ''}`);
  res.json({ ok: true, pokemon: created!.pub });
}));
app.put('/api/admin/pokemon/:id', ...admin, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded) return res.status(404).json({ error: 'פוקימון לא נמצא' });
  const b = req.body || {}; const fields: string[] = []; const params: any[] = []; const changes: string[] = [];
  const set = (col: string, val: any, label: string) => { fields.push(`${col}=?`); params.push(val); changes.push(`${label}=${val}`); };
  if (b.level != null) { const lvl = clampInt(b.level, 1, 100); set('level', lvl, 'level'); set('xp', xpForLevel(lvl), 'xp'); }
  if (b.happiness != null) set('happiness', clampInt(b.happiness, 0, 255), 'happiness');
  if (b.shiny != null) set('shiny', b.shiny ? 1 : 0, 'shiny');
  if (b.nickname != null) set('nickname', String(b.nickname).slice(0, 24), 'nickname');
  if (b.evs != null) set('evs', JSON.stringify(normalizeEvs(b.evs)), 'evs');
  if (b.origin != null) {
    // Manual catch-origin marking (legacy rows whose ball was never
    // recorded): a known ball item id, or egg/starter/admin/wild/''.
    const origin = String(b.origin);
    const ball = origin.endsWith('-ball') ? await getItem(origin) : null;
    if (!['', 'egg', 'starter', 'admin', 'wild'].includes(origin) && ball?.kind !== 'ball')
      return res.status(400).json({ error: 'מקור לכידה לא מוכר' });
    set('origin', origin, 'origin');
  }
  if (!fields.length && !b.heal) return res.status(400).json({ error: 'אין שינויים' });
  if (fields.length) await run(`UPDATE pokemon_instances SET ${fields.join(', ')} WHERE id=?`, [...params, req.params.id]);
  const after = await loadInstance(req.params.id);
  if (b.heal || b.level != null) {
    await ensureMovePpColumn();
    await run("UPDATE pokemon_instances SET hp=?, move_pp='{}' WHERE id=?", [after!.pub.maxHp, req.params.id]);
  }
  await adminLog(req, 'pokemon.update', loaded.row.user_id, `${loaded.species.name} ${changes.join(', ')}`);
  res.json({ ok: true, pokemon: (await loadInstance(req.params.id))!.pub });
}));
app.delete('/api/admin/pokemon/:id', ...admin, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded) return res.status(404).json({ error: 'פוקימון לא נמצא' });
  await run("UPDATE market_listings SET status='cancelled' WHERE pokemon_id=? AND status='open'", [req.params.id]);
  await run('DELETE FROM pokemon_instances WHERE id=?', [req.params.id]);
  await adminLog(req, 'pokemon.delete', loaded.row.user_id, `${loaded.species.name} Lv.${loaded.row.level}`);
  res.json({ ok: true });
}));
app.post('/api/admin/users/:id/give-item', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const item = await getItem(req.body.itemId);
  if (!item) return res.status(400).json({ error: 'פריט לא מוכר' });
  const qty = clampInt(req.body.qty, -999, 999, 1);
  if (!qty) return res.status(400).json({ error: 'כמות לא תקינה' });
  if (qty > 0) await giveItem(u.id, item.id, qty);
  else if (!(await takeItem(u.id, item.id, -qty))) return res.status(400).json({ error: 'אין מספיק מהפריט אצל המשתמש' });
  await adminLog(req, 'item.grant', u.username, `${item.id} ×${qty}`);
  res.json({ ok: true });
}));


// ----- encounter rarity rates -----
app.get('/api/admin/rates', ...admin, wrap(async (_req: any, res: any) => {
  const rates = await getRates();
  res.json({ rates, effective: effectiveRates(rates), defaults: DEFAULT_RATES, tiers: RATE_TIERS,
    luck: await getLuckConfig(), luckDefaults: DEFAULT_LUCK });
}));
app.put('/api/admin/rates', ...admin, wrap(async (req: any, res: any) => {
  const rates = await setRates(sanitizeRates(req.body?.rates || req.body || {}));
  let luck = await getLuckConfig();
  if (req.body?.luck) {
    luck = await setLuckConfig(sanitizeLuck(req.body.luck));
    await adminLog(req, 'luck.update', 'luck_boost',
      `enabled=${luck.enabled} resetHour=${luck.resetHour} tiers=` +
      luck.tiers.map(t => `≤${t.upTo}:×${t.mult}`).join(', '));
  }
  await adminLog(req, 'rates.update', 'encounter_rates',
    Object.entries(rates).map(([k, v]) => `${k}=${v}`).join(', '));
  res.json({ ok: true, rates, effective: effectiveRates(rates), luck });
}));
app.post('/api/admin/rates/reset', ...admin, wrap(async (req: any, res: any) => {
  const rates = await setRates({ ...DEFAULT_RATES });
  const luck = await setLuckConfig(structuredClone(DEFAULT_LUCK));
  await adminLog(req, 'rates.reset', 'encounter_rates', 'אופס לברירת מחדל (כולל Luck Boost)');
  res.json({ ok: true, rates, effective: effectiveRates(rates), luck });
}));
// Reset today's Luck encounter counter for one player (by username/id) or all.
app.post('/api/admin/luck/reset-counter', ...admin, wrap(async (req: any, res: any) => {
  const cfg = await getLuckConfig();
  const { day, periodStart } = luckPeriod(cfg.resetHour);
  const target = String(req.body?.target || 'all').trim();
  if (target === 'all') {
    // Explicit zero rows for everyone who battled today, so the history
    // seed cannot resurrect the counter.
    const users = await q(`SELECT DISTINCT user_id FROM battle_history
      WHERE kind='wild' AND created_at>=?`, [periodStart]);
    for (const r of users)
      await run(`INSERT INTO daily_encounters (user_id,day,count) VALUES (?,?,0)
        ON CONFLICT(user_id,day) DO UPDATE SET count=0`, [r.user_id, day]);
    await run('UPDATE daily_encounters SET count=0 WHERE day=?', [day]);
    await adminLog(req, 'luck.reset_counter', 'all', `איפוס מונה Luck יומי לכולם (${day})`);
    return res.json({ ok: true, scope: 'all', day });
  }
  const u = await one('SELECT id, username FROM users WHERE id=? OR lower(username)=lower(?)', [target, target]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  await run(`INSERT INTO daily_encounters (user_id,day,count) VALUES (?,?,0)
    ON CONFLICT(user_id,day) DO UPDATE SET count=0`, [u.id, day]);
  await adminLog(req, 'luck.reset_counter', u.username, `איפוס מונה Luck יומי (${day})`);
  res.json({ ok: true, scope: u.username, day, periodStart });
}));

// ----- quick grant (resources / items / pokemon / egg, incl. self) -----
app.post('/api/admin/grant', ...admin, wrap(async (req: any, res: any) => {
  const b = req.body || {};
  const targetId = !b.userId || b.userId === 'self' ? req.user.id : String(b.userId);
  const u = await one('SELECT * FROM users WHERE id=?', [targetId]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const summary: string[] = [];
  for (const [field, col, icon] of [['silver', 'silver', '🪙'], ['gold', 'gold', '⭐'], ['candies', 'candies', '🍬']] as any) {
    const amount = clampInt(b[field], -1000000, 1000000, 0);
    if (amount) { await addCurrency(u.id, col, amount); summary.push(`${icon} ${amount > 0 ? '+' : ''}${amount}`); }
  }
  const items = await getItems();
  const grants: { itemId: string; qty: number }[] = Array.isArray(b.items) ? b.items : [];
  if (b.allItemsQty) {
    const qty = clampInt(b.allItemsQty, 1, 999, 0);
    for (const item of Object.values(items)) if (item.active) grants.push({ itemId: item.id, qty });
  }
  let itemCount = 0;
  for (const g of grants.slice(0, 300)) {
    const item = items[g.itemId];
    const qty = clampInt(g.qty, -999, 999, 0);
    if (!item || !qty) continue;
    if (qty > 0) await giveItem(u.id, item.id, qty);
    else if (!(await takeItem(u.id, item.id, -qty))) continue;
    itemCount++;
    if (grants.length <= 5) summary.push(`${item.he} ×${qty}`);
  }
  if (itemCount > 5) summary.push(`🎒 ${itemCount} סוגי פריטים`);
  let grantedPokemon = null;
  if (b.pokemon?.speciesId) {
    const speciesId = clampInt(b.pokemon.speciesId, 1, 100000);
    const sp = await getSpecies(speciesId);
    if (!sp) return res.status(400).json({ error: 'מין פוקימון לא קיים במאגר' });
    const level = clampInt(b.pokemon.level, 1, 100, 5);
    const ivs = b.pokemon.ivPercent != null
      ? Object.fromEntries(STAT_KEYS.map(k => [k, Math.max(0, Math.min(31, Math.round(clampInt(b.pokemon.ivPercent, 0, 100, 50) / 100 * 31) + rand(-2, 2)))]))
      : undefined;
    const created = await createInstance(u.id, speciesId, level, { shiny: !!b.pokemon.shiny, happiness: 90, ivs, origin: 'admin' });
    grantedPokemon = created!.pub;
    summary.push(`🎁 ${sp.name} Lv.${level}${b.pokemon.shiny ? ' ✨' : ''}`);
  }
  let eggPlaced = false;
  if (b.egg) {
    const speciesId = b.egg.speciesId ? clampInt(b.egg.speciesId, 1, 100000) : 0;
    if (speciesId && !(await getSpecies(speciesId))) return res.status(400).json({ error: 'מין ביצה לא קיים במאגר' });
    await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,99) ON CONFLICT(user_id,plot) DO NOTHING', [u.id]);
    const incubator = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=99', [u.id]);
    if (incubator && !incubator.crop) {
      await run('UPDATE farm_plots SET crop=?, planted_at=?, ready_at=? WHERE user_id=? AND plot=99',
        [speciesId ? `egg:${speciesId}` : 'egg', now(), now() + 10 * 60 * 1000, u.id]);
      eggPlaced = true;
      summary.push('🥚 ביצה במדגרה');
    } else {
      await giveItem(u.id, 'egg', 1);
      summary.push('🥚 ביצה בתיק (המדגרה תפוסה)');
    }
  }
  if (!summary.length) return res.status(400).json({ error: 'לא נבחר שום דבר להענקה' });
  await notify(u.id, `🎁 קיבלת מהמנהל: ${summary.join(' · ')}`);
  await adminLog(req, 'grant', u.username, summary.join(' · '));
  res.json({ ok: true, summary, pokemon: grantedPokemon, eggPlaced, target: u.username });
}));

// ----- chat / forum moderation -----
app.get('/api/admin/chat', ...admin, wrap(async (_req: any, res: any) => {
  const messages = await q('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT 150');
  const muted = await q('SELECT id, username, trainer_name, muted_until FROM users WHERE muted_until > ?', [now()]);
  res.json({ messages, muted });
}));
app.delete('/api/admin/chat/:id', ...admin, wrap(async (req: any, res: any) => {
  const msg = await one('SELECT * FROM chat_messages WHERE id=?', [req.params.id]);
  if (!msg) return res.status(404).json({ error: 'הודעה לא נמצאה' });
  await run('DELETE FROM chat_reactions WHERE message_id=?', [req.params.id]);
  await run('DELETE FROM chat_messages WHERE id=?', [req.params.id]);
  await adminLog(req, 'chat.delete', msg.username, String(msg.body).slice(0, 120));
  res.json({ ok: true });
}));
app.post('/api/admin/chat/clear', ...admin, wrap(async (req: any, res: any) => {
  if (req.body?.confirm !== 'CLEAR') return res.status(400).json({ error: 'נדרש אישור ניקוי' });
  const c = Number((await one('SELECT COUNT(*) AS c FROM chat_messages'))?.c || 0);
  await run('DELETE FROM chat_reactions');
  await run('DELETE FROM chat_messages');
  await systemChat('🧹 הצ׳אט נוקה על ידי המנהל.');
  await adminLog(req, 'chat.clear', '', `${c} הודעות נמחקו`);
  res.json({ ok: true, deleted: c });
}));
app.delete('/api/admin/forum/threads/:id', ...admin, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  await run('DELETE FROM forum_posts WHERE thread_id=?', [req.params.id]);
  await run('DELETE FROM forum_threads WHERE id=?', [req.params.id]);
  await adminLog(req, 'forum.thread.delete', thread.username, thread.title);
  res.json({ ok: true });
}));
app.post('/api/admin/forum/threads/:id/lock', ...admin, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  const locked = req.body?.locked === undefined ? !Number(thread.locked) : !!req.body.locked;
  await run('UPDATE forum_threads SET locked=? WHERE id=?', [locked ? 1 : 0, req.params.id]);
  await adminLog(req, locked ? 'forum.thread.lock' : 'forum.thread.unlock', thread.username, thread.title);
  res.json({ ok: true, locked });
}));
app.post('/api/admin/forum/threads/:id/pin', ...admin, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  const pinned = req.body?.pinned === undefined ? !Number(thread.pinned) : !!req.body.pinned;
  await run('UPDATE forum_threads SET pinned=? WHERE id=?', [pinned ? 1 : 0, req.params.id]);
  await adminLog(req, pinned ? 'forum.thread.pin' : 'forum.thread.unpin', thread.username, thread.title);
  res.json({ ok: true, pinned });
}));
app.put('/api/admin/forum/threads/:id', ...admin, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  const title = String(req.body.title ?? thread.title).normalize('NFC').slice(0, 120).trim();
  const body = sanitizeRich(String(req.body.body ?? thread.body).slice(0, RICH_MAX));
  if (!title || (!richPlainText(body).trim() && !/<img/i.test(body)))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  await run('UPDATE forum_threads SET title=?, body=?, edited_at=? WHERE id=?', [title, body, now(), req.params.id]);
  await adminLog(req, 'forum.thread.edit', thread.username, title);
  res.json({ ok: true });
}));
app.put('/api/admin/forum/posts/:id', ...admin, wrap(async (req: any, res: any) => {
  const post = await one('SELECT * FROM forum_posts WHERE id=?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'תגובה לא נמצאה' });
  const body = sanitizeRich(String(req.body.body ?? post.body).slice(0, RICH_MAX));
  if (!richPlainText(body).trim() && !/<img/i.test(body))
    return res.status(400).json({ error: 'הודעה ריקה' });
  await run('UPDATE forum_posts SET body=?, edited_at=? WHERE id=?', [body, now(), req.params.id]);
  await adminLog(req, 'forum.post.edit', post.username, richPlainText(body).slice(0, 120));
  res.json({ ok: true });
}));
app.delete('/api/admin/forum/posts/:id', ...admin, wrap(async (req: any, res: any) => {
  const post = await one('SELECT * FROM forum_posts WHERE id=?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'תגובה לא נמצאה' });
  await run('DELETE FROM forum_posts WHERE id=?', [req.params.id]);
  await adminLog(req, 'forum.post.delete', post.username, richPlainText(post.body).slice(0, 120));
  res.json({ ok: true });
}));

// ----- logs -----

app.get('/api/admin/config', auth, adminOnly, wrap(async (_req: any, res: any) => {
  res.json({ config: await gameConfig(), quests: QUESTS, bannedWords: await bannedWords() });
}));
app.put('/api/admin/config', auth, adminOnly, wrap(async (req: any, res: any) => {
  const cur = await gameConfig();
  const next: any = { ...cur };
  for (const k of ['dailyBase','dailyStep','gymReward','leagueReward','trainerReward'])
    if (req.body[k] !== undefined) next[k] = Math.max(0, Math.min(1000000, Number(req.body[k]) || 0));
  if (Array.isArray(req.body.wheel) && req.body.wheel.length >= 2 && req.body.wheel.length <= 12)
    next.wheel = req.body.wheel.map((p: any) => ({
      label: String(p.label || '').slice(0, 40) || 'פרס',
      kind: ['silver','gold','item'].includes(p.kind) ? p.kind : 'silver',
      amount: Math.max(0, Math.min(100000, Number(p.amount) || 0)),
      itemId: String(p.itemId || '').slice(0, 60),
    }));
  if (req.body.fieldLevels && typeof req.body.fieldLevels === 'object')
    next.fieldLevels = sanitizeFieldLevels(req.body.fieldLevels);
  if (req.body.questRewards && typeof req.body.questRewards === 'object') {
    next.questRewards = {};
    for (const qst of QUESTS)
      if (req.body.questRewards[qst.id] !== undefined)
        next.questRewards[qst.id] = Math.max(0, Math.min(1000000, Number(req.body.questRewards[qst.id]) || 0));
  }
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('config',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(next), now()]);
  await adminLog(req, 'config', '', 'עדכון הגדרות משחק');
  res.json({ ok: true, config: next });
}));
app.get('/api/admin/moderation', auth, adminOnly, wrap(async (_req: any, res: any) => {
  const events = await q('SELECT * FROM moderation_events ORDER BY created_at DESC LIMIT 100');
  res.json({ events, bannedWords: await bannedWords() });
}));
app.put('/api/admin/moderation/words', auth, adminOnly, wrap(async (req: any, res: any) => {
  const words = (Array.isArray(req.body.words) ? req.body.words : [])
    .map((w: any) => String(w).trim().slice(0, 60)).filter(Boolean).slice(0, 300);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('banned_words',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(words), now()]);
  await adminLog(req, 'moderation-words', '', `${words.length} מילים`);
  res.json({ ok: true, bannedWords: words });
}));
app.post('/api/admin/moderation/:id/action', auth, adminOnly, wrap(async (req: any, res: any) => {
  const ev = await one('SELECT * FROM moderation_events WHERE id=?', [req.params.id]);
  if (!ev) return res.status(404).json({ error: 'אירוע לא נמצא' });
  const action = String(req.body.action || '');
  if (action === 'restore') {
    if (ev.message_id) await run('UPDATE chat_messages SET body=? WHERE id=?', [ev.body, ev.message_id]);
    await run("UPDATE moderation_events SET status='restored' WHERE id=?", [ev.id]);
  } else if (action === 'dismiss') {
    await run("UPDATE moderation_events SET status='dismissed' WHERE id=?", [ev.id]);
  } else if (action === 'mute') {
    await run('UPDATE users SET muted_until=? WHERE id=?', [now() + 24 * 3600 * 1000, ev.user_id]);
    await run("UPDATE moderation_events SET status='muted' WHERE id=?", [ev.id]);
  } else if (action === 'ban') {
    await run('UPDATE users SET banned=1, token_version=token_version+1 WHERE id=?', [ev.user_id]);
    await run("UPDATE moderation_events SET status='banned' WHERE id=?", [ev.id]);
  } else return res.status(400).json({ error: 'פעולה לא מוכרת' });
  await adminLog(req, 'moderation-' + action, ev.username, ev.matched);
  res.json({ ok: true });
}));

app.get('/api/admin/news', auth, adminOnly, wrap(async (_req: any, res: any) => {
  res.json({ news: (await q('SELECT * FROM news ORDER BY created_at DESC LIMIT 50')).map((n: any) => ({ ...n, body: sanitizeRich(n.body) })) });
}));
app.post('/api/admin/news', auth, adminOnly, wrap(async (req: any, res: any) => {
  const title = String(req.body.title || '').normalize('NFC').slice(0, 160).trim();
  const body = sanitizeRich(String(req.body.body || '').slice(0, RICH_MAX));
  if (!title || (!richPlainText(body).trim() && !/<img/i.test(body)))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  const id = uid();
  await run('INSERT INTO news (id,title,body,created_at) VALUES (?,?,?,?)', [id, title, body, now()]);
  await adminLog(req, 'news.create', title, '');
  res.json({ ok: true, id });
}));
app.put('/api/admin/news/:id', auth, adminOnly, wrap(async (req: any, res: any) => {
  const title = String(req.body.title || '').normalize('NFC').slice(0, 160).trim();
  const body = sanitizeRich(String(req.body.body || '').slice(0, RICH_MAX));
  if (!title || (!richPlainText(body).trim() && !/<img/i.test(body)))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  await run('UPDATE news SET title=?, body=? WHERE id=?', [title, body, req.params.id]);
  await adminLog(req, 'news.update', title, '');
  res.json({ ok: true });
}));
app.delete('/api/admin/news/:id', auth, adminOnly, wrap(async (req: any, res: any) => {
  await run('DELETE FROM news_comments WHERE news_id=?', [req.params.id]);
  await run('DELETE FROM news WHERE id=?', [req.params.id]);
  await adminLog(req, 'news.delete', req.params.id, '');
  res.json({ ok: true });
}));
app.get('/api/admin/logs', ...admin, wrap(async (req: any, res: any) => {
  const type = String(req.query.type || 'admin');
  const limit = clampInt(req.query.limit, 10, 300, 100);
  let rows: any[] = [];
  if (type === 'admin') rows = await q('SELECT * FROM admin_log ORDER BY created_at DESC LIMIT ?', [limit]);
  else if (type === 'chat') rows = await q('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT ?', [limit]);
  else if (type === 'forum') rows = await q(`SELECT t.*, (SELECT COUNT(*) FROM forum_posts p WHERE p.thread_id=t.id) AS replies
    FROM forum_threads t ORDER BY t.created_at DESC LIMIT ?`, [limit]);
  else if (type === 'market') rows = await q(`SELECT m.*, u.trainer_name AS seller FROM market_listings m
    JOIN users u ON u.id=m.seller_id ORDER BY m.created_at DESC LIMIT ?`, [limit]);
  else if (type === 'trades') rows = await q(`SELECT t.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name
    FROM trades t JOIN users fu ON fu.id=t.from_user JOIN users tu ON tu.id=t.to_user
    ORDER BY t.created_at DESC LIMIT ?`, [limit]);
  else if (type === 'battles') rows = await q(`SELECT b.*, u.trainer_name FROM battle_history b
    JOIN users u ON u.id=b.user_id ORDER BY b.created_at DESC LIMIT ?`, [limit]);
  else return res.status(400).json({ error: 'סוג לוג לא מוכר' });
  res.json({ type, rows });
}));


// ---------- profiles: public view, editing, frames, gifts, follows ----------
app.get('/api/profile/:username', auth, wrap(async (req: any, res: any) => {
  const target = await one('SELECT * FROM users WHERE lower(username)=lower(?)', [req.params.username]);
  if (!target) return res.status(404).json({ error: 'המאמן לא נמצא' });
  res.json(await profilePayload(target, req.user));
}));
app.put('/api/profile', auth, wrap(async (req: any, res: any) => {
  const b = req.body || {}; const u = req.user;
  const displayName = String(b.displayName ?? u.trainer_name).normalize('NFC').trim().slice(0, 30);
  if (displayName.length < 2) return res.status(400).json({ error: 'כינוי תצוגה קצר מדי' });
  const status = (await moderate(u, 'profile', String(b.status ?? u.profile_status ?? '').normalize('NFC').trim().slice(0, 80))).body;
  const bio = (await moderate(u, 'profile', String(b.bio ?? u.bio ?? '').normalize('NFC').trim().slice(0, 400))).body;
  const bg = PROFILE_BGS.includes(b.bg) ? b.bg : (u.profile_bg || 'sky');
  const frame = PROFILE_FRAMES.some(f => f.id === b.frame) ? b.frame : (u.profile_frame || 'classic');
  if (!ownedFrameIds(u).includes(frame))
    return res.status(403).json({ error: 'המסגרת הזו עדיין לא בבעלותך — קנה אותה בזהב' });
  let pic = String(b.picture ?? u.profile_pic ?? '');
  if (pic && !/^pokemon:\d{1,4}$/.test(pic) && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(pic))
    return res.status(400).json({ error: 'תמונת פרופיל לא תקינה' });
  if (pic.length > 400_000) return res.status(400).json({ error: 'התמונה גדולה מדי' });
  if (pic.startsWith('pokemon:')) {
    const sid = Number(pic.split(':')[1]);
    const owns = await one('SELECT 1 AS x FROM pokemon_instances WHERE user_id=? AND species_id=?', [u.id, sid]);
    if (!owns) return res.status(403).json({ error: 'אפשר לבחור רק פוקימון שבבעלותך' });
  }
  const featured = Math.max(0, Math.min(1025, Math.round(Number(b.featuredSpecies ?? u.featured_species ?? 0)) || 0));
  await run(`UPDATE users SET trainer_name=?, profile_status=?, bio=?, profile_bg=?, profile_frame=?,
      profile_pic=?, privacy_team=?, privacy_stats=?, featured_species=? WHERE id=?`,
    [displayName, status, bio, bg, frame, pic,
     b.privacyTeam ? 1 : 0, b.privacyStats ? 1 : 0, featured, u.id]);
  const fresh = await one('SELECT * FROM users WHERE id=?', [u.id]);
  res.json(await profilePayload(fresh, fresh));
}));
app.post('/api/profile/frame/buy', auth, wrap(async (req: any, res: any) => {
  const frame = PROFILE_FRAMES.find(f => f.id === req.body.frameId);
  if (!frame) return res.status(400).json({ error: 'מסגרת לא קיימת' });
  if (ownedFrameIds(req.user).includes(frame.id))
    return res.status(409).json({ error: 'המסגרת כבר בבעלותך' });
  if (Number(req.user.gold) < frame.gold)
    return res.status(400).json({ error: `אין מספיק זהב (צריך ${frame.gold})` });
  const owned = [...new Set([...parse(req.user.owned_frames, []), frame.id])];
  await tx(async () => {
    const r: any = await run('UPDATE users SET gold=gold-? WHERE id=? AND gold>=?', [frame.gold, req.user.id, frame.gold]);
    // sqlite reports changes; pg path verified by re-read below
    const fresh = await one('SELECT gold FROM users WHERE id=?', [req.user.id]);
    if (Number(fresh.gold) < 0) throw new Error('אין מספיק זהב');
    await run('UPDATE users SET owned_frames=?, profile_frame=? WHERE id=?', [JSON.stringify(owned), frame.id, req.user.id]);
  });
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, gold: fresh.gold, ownedFrames: ownedFrameIds(fresh), profileFrame: fresh.profile_frame });
}));
app.post('/api/profile/:id/gift', auth, wrap(async (req: any, res: any) => {
  const target = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!target) return res.status(404).json({ error: 'המאמן לא נמצא' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'אי אפשר לשלוח מתנה לעצמך' });
  const currency = req.body.currency === 'gold' ? 'gold' : 'silver';
  const amount = Math.round(Number(req.body.amount) || 0);
  const cap = currency === 'gold' ? 500 : 100000;
  if (amount < 1 || amount > cap) return res.status(400).json({ error: `סכום לא תקין (1–${cap})` });
  const message = (await moderate(req.user, 'gift',
    String(req.body.message || '').normalize('NFC').trim().slice(0, 140))).body;
  const col = currency; // 'gold' | 'silver' — column names match
  const balance = Number(req.user[col]);
  if (balance < amount)
    return res.status(400).json({ error: currency === 'gold' ? 'אין מספיק זהב' : 'אין מספיק כסף' });
  await tx(async () => {
    await run(`UPDATE users SET ${col}=${col}-? WHERE id=? AND ${col}>=?`, [amount, req.user.id, amount]);
    const fresh = await one(`SELECT ${col} AS bal FROM users WHERE id=?`, [req.user.id]);
    if (Number(fresh.bal) !== balance - amount) throw new Error('היתרה השתנתה — נסה שוב');
    await run(`UPDATE users SET ${col}=${col}+? WHERE id=?`, [amount, target.id]);
    await run('INSERT INTO gift_log (id,from_user,to_user,currency,amount,message,created_at) VALUES (?,?,?,?,?,?,?)',
      [uid(), req.user.id, target.id, currency, amount, message, now()]);
  });
  await notify(target.id, `🎁 ${req.user.trainer_name} שלח לך ${amount} ${currency === 'gold' ? 'זהב' : 'כסף'}${message ? `: "${message}"` : ''}`);
  const fresh = await one('SELECT silver, gold FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, silver: fresh.silver, gold: fresh.gold });
}));
app.post('/api/profile/:id/follow', auth, wrap(async (req: any, res: any) => {
  const target = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!target) return res.status(404).json({ error: 'המאמן לא נמצא' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'אי אפשר לעקוב אחרי עצמך' });
  const existing = await one('SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?', [req.user.id, target.id]);
  if (existing) {
    await run('DELETE FROM follows WHERE follower_id=? AND following_id=?', [req.user.id, target.id]);
  } else {
    await run('INSERT INTO follows (follower_id,following_id,created_at) VALUES (?,?,?)', [req.user.id, target.id, now()]);
    await notify(target.id, `👀 ${req.user.trainer_name} התחיל לעקוב אחריך`);
  }
  res.json(await profilePayload(target, req.user));
}));

app.post('/api/profile/avatar', auth, wrap(async (req: any, res: any) => {
  const character = (await getCharacters()).find(c => c.id === req.body.characterId && c.active);
  if (!character) return res.status(400).json({ error: 'דמות לא זמינה' });
  await run('UPDATE users SET trainer_avatar=? WHERE id=?', [character.id, req.user.id]);
  res.json({ ok: true, avatar: character.id });
}));

// ---------- static client + start ----------
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = [path.resolve(__dirname, '../dist-client'), path.resolve(process.cwd(), 'dist-client')]
  .find(p => fs.existsSync(path.join(p, 'index.html')));
if (clientDir) {
  app.use(express.static(clientDir));
  app.get('*', (req: any, res: any) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not found' });
    res.sendFile(path.join(clientDir, 'index.html'));
  });
}
async function seedNews() {
  await run("UPDATE news SET title=REPLACE(title,'טבעות','טבע'), body=REPLACE(body,'טבעות','טבע')");
  const c = await one('SELECT COUNT(*) AS c FROM news');
  if (Number(c.c) > 0) return;
  const items = [
    ['ברוכים הבאים לעולם!', 'המשחק העצמאי עלה לאוויר: חשבונות אמיתיים, שוק בין שחקנים, מסחר, צ׳אט ופורום. בהצלחה, מאמנים!'],
    ['אירוע חורף 2026 ❄', 'אספו מתנת שלג יומית, צברו ממתקים ופנקו את הצוות בעוגיות חורף.'],
    ['טיפ: IV ומצב', 'בדקו את ה־IV והמצב של כל פוקימון במסך הצוות — דרגה S היא נדירה ויקרה בשוק!'],
  ];
  for (const [title, body] of items)
    await run('INSERT INTO news (id,title,body,created_at) VALUES (?,?,?,?)', [uid(), title, body, now()]);
}
async function main() {
  await migrate();
  await seedCatalog();
  await run('UPDATE users SET is_admin=1 WHERE lower(username)=?', [ADMIN_USERNAME]);
  const seeded = await seedLocalSpecies();
  await seedNews();
  console.log(`[db] ${usingPostgres ? 'PostgreSQL' : 'SQLite'} ready${seeded ? `, seeded ${seeded} species locally` : ''}`);
  app.listen(PORT, () => console.log(`[server] listening on http://localhost:${PORT}`));
  warmSpeciesIndex();
  if (process.env.SYNC_ON_START !== 'false') {
    syncAllSpecies().catch(e => console.error('[pokeapi] sync failed', e));
  }
}
main().catch(e => { console.error(e); process.exit(1); });
