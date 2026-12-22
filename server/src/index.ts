// Pokemon Battle — standalone server (Express + PostgreSQL/SQLite).
import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { q, one, run, migrate, uid, now, usingPostgres } from './db.js';
import { seedLocalSpecies, syncAllSpecies, getMove, parse } from './pokeapi.js';
import {
  getSpecies, serializeSpecies, serializeInstance, loadInstance, userPokemon, createInstance,
  grantXp, checkEvolution, bumpStat, addCurrency, notify, systemChat, computeStats,
  movesAtLevel, rand, pick, today, STAT_KEYS, xpForLevel,
} from './game.js';
import { ITEMS, ZONES, GYMS, LEAGUE, TRAINERS, STARTERS, QUESTS, typeEffectiveness, NATURES } from './data.js';

const app = express();
app.use(express.json({ limit: '1mb' }));
const SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';
const PORT = Number(process.env.PORT || 3000);

// ---------- auth (JWT in httpOnly cookie) ----------
const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
function signToken(userId: string) {
  const payload = b64({ sub: userId, exp: Date.now() + 30 * 24 * 3600 * 1000 });
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyToken(token: string): string | null {
  const [payload, sig] = (token || '').split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? data.sub : null;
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
  const userId = verifyToken(cookies(req).session || '');
  if (!userId) return res.status(401).json({ error: 'לא מחובר' });
  const user = await one('SELECT * FROM users WHERE id=?', [userId]);
  if (!user) return res.status(401).json({ error: 'לא מחובר' });
  req.user = user;
  next();
}
const publicUser = (u: any) => ({
  id: u.id, username: u.username, trainerName: u.trainer_name, level: u.level, xp: u.xp,
  xpNext: xpForLevel(u.level + 1), silver: u.silver, gold: u.gold, candies: u.candies,
  region: u.region, badges: parse(u.badges, []), stats: parse(u.stats, {}),
  dailyStreak: u.daily_streak, createdAt: u.created_at,
});
const WEATHERS = [
  { id:'sun', he:'שמש חזקה', icon:'☀️', type:'fire', desc:'מהלכי אש חזקים ב־20%' },
  { id:'rain', he:'גשם', icon:'🌧️', type:'water', desc:'מהלכי מים חזקים ב־20%' },
  { id:'storm', he:'סופת ברקים', icon:'⛈️', type:'electric', desc:'מהלכי חשמל חזקים ב־20%' },
  { id:'bloom', he:'פריחה', icon:'🌸', type:'grass', desc:'מהלכי עשב חזקים ב־20%' },
  { id:'snow', he:'שלג', icon:'❄️', type:'ice', desc:'מהלכי קרח חזקים ב־20%' },
  { id:'sand', he:'סופת חול', icon:'🏜️', type:'ground', desc:'מהלכי אדמה חזקים ב־20%' },
  { id:'fog', he:'ערפל רוחות', icon:'🌫️', type:'ghost', desc:'מהלכי רוח חזקים ב־20%' },
];
export function dailyWeather() {
  const d = new Date(); const seed = d.getFullYear()*372 + (d.getMonth()+1)*31 + d.getDate();
  return WEATHERS[seed % WEATHERS.length];
}
const wrap = (fn: any) => (req: any, res: any) => fn(req, res).catch((e: any) => {
  console.error(e); res.status(500).json({ error: e.message || 'שגיאת שרת' });
});
async function inventory(userId: string) {
  const rows = await q('SELECT * FROM inventory WHERE user_id=? AND qty>0', [userId]);
  return rows.map(r => ({ itemId: r.item_id, qty: r.qty, ...ITEMS[r.item_id] }));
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

app.post('/api/auth/register', wrap(async (req: any, res: any) => {
  const { username, password, trainerName } = req.body || {};
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username || '')) return res.status(400).json({ error: 'שם משתמש: 3–20 אותיות אנגליות/מספרים' });
  if (!password || password.length < 6) return res.status(400).json({ error: 'סיסמה קצרה מדי (לפחות 6 תווים)' });
  const exists = await one('SELECT id FROM users WHERE username=?', [username]);
  if (exists) return res.status(409).json({ error: 'שם המשתמש תפוס' });
  const id = uid();
  await run(`INSERT INTO users (id,username,password_hash,trainer_name,created_at,last_seen) VALUES (?,?,?,?,?,?)`,
    [id, username, await bcrypt.hash(password, 10), trainerName || username, now(), now()]);
  for (const [item, qty] of [['poke-ball', 10], ['potion', 5], ['berry-seed', 3]] as any) await giveItem(id, item, qty);
  await systemChat(`🎉 מאמן חדש הצטרף לעולם: ${trainerName || username}!`);
  res.cookie('session', signToken(id), { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 });
  res.json({ user: publicUser(await one('SELECT * FROM users WHERE id=?', [id])), needsStarter: true });
}));
app.post('/api/auth/login', wrap(async (req: any, res: any) => {
  const { username, password } = req.body || {};
  const user = await one('SELECT * FROM users WHERE username=?', [username || '']);
  if (!user || !(await bcrypt.compare(password || '', user.password_hash)))
    return res.status(401).json({ error: 'שם משתמש או סיסמה שגויים' });
  await run('UPDATE users SET last_seen=? WHERE id=?', [now(), user.id]);
  res.cookie('session', signToken(user.id), { httpOnly: true, sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000 });
  const team = await userPokemon(user.id, 'team');
  res.json({ user: publicUser(user), needsStarter: team.length === 0 });
}));
app.post('/api/auth/logout', (_req: any, res: any) => { res.clearCookie('session'); res.json({ ok: true }); });

app.get('/api/bootstrap', auth, wrap(async (req: any, res: any) => {
  const u = req.user;
  const [team, pc, inv, notifs, speciesCount, synced, recentCatches, online] = await Promise.all([
    userPokemon(u.id, 'team'), userPokemon(u.id, 'pc'), inventory(u.id),
    q('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 20', [u.id]),
    one('SELECT COUNT(*) AS c FROM species_cache'), one('SELECT COUNT(*) AS c FROM species_cache WHERE synced_at>0'),
    q(`SELECT p.species_id, p.level, p.shiny, p.caught_at, u.trainer_name, s.name, s.hebrew_name, s.sprite, s.capture_rate
       FROM pokemon_instances p JOIN users u ON u.id=p.user_id JOIN species_cache s ON s.id=p.species_id
       ORDER BY p.caught_at DESC LIMIT 30`),
    one('SELECT COUNT(*) AS c FROM users WHERE last_seen > ?', [now() - 10 * 60 * 1000]),
  ]);
  await run('UPDATE users SET last_seen=? WHERE id=?', [now(), u.id]);
  res.json({
    user: publicUser(u), team, pcCount: pc.length, inventory: inv,
    notifications: notifs, unreadMessages: Number((await one('SELECT COUNT(*) AS c FROM messages WHERE to_user=? AND read=0', [u.id]))?.c || 0),
    speciesTotal: Number(speciesCount?.c || 0), speciesSynced: Number(synced?.c || 0),
    recentCatches: recentCatches.map((r: any) => ({ ...r, rarity: r.shiny ? 'shiny' : r.capture_rate <= 3 ? 'legendary' : r.capture_rate <= 45 ? 'rare' : r.capture_rate <= 90 ? 'uncommon' : 'common' })),
    online: Math.max(1, Number(online?.c || 1)),
    starters: STARTERS, zones: ZONES, items: ITEMS, gyms: GYMS, league: LEAGUE, trainers: TRAINERS, quests: QUESTS,
    dailyAvailable: u.daily_last !== today(), wheelAvailable: u.wheel_last !== today(), winterAvailable: u.winter_last !== today(),
    weather: dailyWeather(), serverTime: now(),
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
  const created = await createInstance(req.user.id, speciesId, 5, { happiness: 90 });
  res.json({ pokemon: created!.pub });
}));

// ---------- species / pokedex ----------
app.get('/api/species', auth, wrap(async (req: any, res: any) => {
  const { search = '', type = '', gen = '', caught = '', sort = 'id', page = '1' } = req.query;
  const rows = await q('SELECT * FROM species_cache ORDER BY id');
  const owned = new Set((await q('SELECT DISTINCT species_id FROM pokemon_instances WHERE user_id=?', [req.user.id])).map((r: any) => r.species_id));
  let list = rows.map(serializeSpecies).map((s: any) => ({ ...s, caught: owned.has(s.id) }));
  if (search) list = list.filter((s: any) => s.name.includes(String(search).toLowerCase()) || s.hebrew.includes(search) || String(s.id) === search);
  if (type) list = list.filter((s: any) => s.types.includes(type));
  if (gen) list = list.filter((s: any) => s.generation === Number(gen));
  if (caught === 'yes') list = list.filter((s: any) => s.caught);
  if (caught === 'no') list = list.filter((s: any) => !s.caught);
  if (sort === 'bst') list.sort((a: any, b: any) => b.bst - a.bst);
  if (sort === 'speed') list.sort((a: any, b: any) => b.base.spe - a.base.spe);
  const per = 60, p = Math.max(1, Number(page));
  const all = rows.map(serializeSpecies);
  const avg = (k: string) => Math.round(all.reduce((s: number, x: any) => s + (k === 'bst' ? x.bst : x.base[k] || 0), 0) / Math.max(1, all.length));
  res.json({
    total: list.length, page: p, pages: Math.ceil(list.length / per),
    items: list.slice((p - 1) * per, p * per),
    global: {
      count: all.length, avgBst: avg('bst'),
      avg: Object.fromEntries(STAT_KEYS.map(k => [k, avg(k)])),
      strongest: [...all].sort((a: any, b: any) => b.bst - a.bst)[0],
      fastest: [...all].sort((a: any, b: any) => b.base.spe - a.base.spe)[0],
      tankiest: [...all].sort((a: any, b: any) => (b.base.hp + b.base.def + b.base.spd) - (a.base.hp + a.base.def + a.base.spd))[0],
      typeCounts: all.reduce((acc: any, s: any) => { for (const t of s.types) acc[t] = (acc[t] || 0) + 1; return acc; }, {}),
      genCounts: all.reduce((acc: any, s: any) => { acc[s.generation] = (acc[s.generation] || 0) + 1; return acc; }, {}),
      caughtCount: owned.size,
    },
  });
}));
app.get('/api/species/:id', auth, wrap(async (req: any, res: any) => {
  const sp = await getSpecies(Number(req.params.id));
  if (!sp) return res.status(404).json({ error: 'לא נמצא' });
  const all = (await q('SELECT * FROM species_cache')).map(serializeSpecies);
  const rank = [...all].sort((a: any, b: any) => b.bst - a.bst).findIndex((s: any) => s.id === sp.id) + 1;
  const byId = new Map(all.map((s: any) => [s.id, s]));
  const chainIds = new Set<number>([sp.id]);
  // ancestors
  let frontier = [sp.id];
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
  const moves = [];
  for (const l of sp.learnset.slice(0, 30)) moves.push({ ...l, ...(await getMove(l.move)) });
  res.json({ species: sp, rank, total: all.length, chain, moves });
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
app.post('/api/heal', auth, wrap(async (req: any, res: any) => {
  const team = await userPokemon(req.user.id, 'team');
  for (const p of team) await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [p.maxHp, p.id]);
  res.json({ ok: true, healed: team.length, team: await userPokemon(req.user.id, 'team') });
}));
app.post('/api/pokemon/:id/use-item', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const item = ITEMS[req.body.itemId];
  if (!item) return res.status(400).json({ error: 'פריט לא מוכר' });
  if (!(await takeItem(req.user.id, req.body.itemId))) return res.status(400).json({ error: 'הפריט לא בתיק' });
  const pub = loaded.pub;
  if (item.kind === 'heal') await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.min(pub.maxHp, pub.hp + (item.power || 0)), req.params.id]);
  else if (item.kind === 'revive') {
    if (pub.hp > 0) { await giveItem(req.user.id, req.body.itemId, 1); return res.status(400).json({ error: 'הפוקימון לא מעולף' }); }
    await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.floor(pub.maxHp / 2), req.params.id]);
  } else if (item.kind === 'candy') await grantXp(req.params.id, xpForLevel(pub.level + 1) - pub.xp + 1);
  else if (item.kind === 'food') await run('UPDATE pokemon_instances SET happiness=? WHERE id=?', [Math.min(255, pub.happiness + (item.power || 10)), req.params.id]);
  else { await giveItem(req.user.id, req.body.itemId, 1); return res.status(400).json({ error: 'אי אפשר להשתמש בזה כאן' }); }
  res.json({ ok: true });
}));

// ---------- battle engine (server-authoritative) ----------
interface Fighter { speciesId: number; name: string; hebrew: string; types: string[]; level: number;
  hp: number; maxHp: number; stats: any; moves: string[]; sprite: string; artwork?: string; shiny: boolean; status: string; ivPercent: number }
interface Battle { kind: string; label: string; opponents: Fighter[]; idx: number; activeId: string;
  playerStatus: string; zone?: string; rewardSilver: number; gymId?: string; opponentUserId?: string; log: string[] }
const battles = new Map<string, Battle>();

async function makeFighter(speciesId: number, level: number, shiny = false): Promise<Fighter> {
  const sp = await getSpecies(speciesId);
  const ivs = Object.fromEntries(STAT_KEYS.map(k => [k, rand(0, 31)]));
  const stats = computeStats(sp.base, ivs, pick(Object.keys(NATURES)), level);
  const pct = Math.round((STAT_KEYS.reduce((s, k) => s + ivs[k], 0) / 186) * 100);
  return { speciesId, name: sp.name, hebrew: sp.hebrew, types: sp.types, level, hp: stats.hp, maxHp: stats.hp,
    stats, moves: movesAtLevel(sp, level), sprite: shiny ? sp.spriteShiny : sp.sprite, artwork: sp.artwork, shiny, status: '', ivPercent: pct };
}
async function battleView(userId: string, b: Battle) {
  const active = await loadInstance(b.activeId);
  const moveDetails = [];
  for (const m of (active?.pub.moves || [])) moveDetails.push(await getMove(m));
  const zone = ZONES.find(z => z.id === b.zone) || null;
  const opp = b.opponents[b.idx]; if (opp) opp.hp = Math.max(0, Math.min(opp.maxHp, opp.hp));
  return { kind: b.kind, label: b.label, opponent: opp, opponentsLeft: b.opponents.length - b.idx,
    opponentsTotal: b.opponents.length,
    opponentsPreview: b.opponents.map((o, i) => ({ speciesId: o.speciesId, name: o.name, hebrew: o.hebrew, level: o.level, sprite: o.sprite, fainted: i < b.idx, current: i === b.idx })),
    active: active?.pub, moveDetails, playerStatus: b.playerStatus, log: b.log.slice(-12), canCatch: b.kind === 'wild',
    zone, weather: dailyWeather(), rewardSilver: b.rewardSilver };
}
async function startBattle(req: any, res: any, kind: string, label: string, opponents: Fighter[], rewardSilver: number, extra: any = {}) {
  const team = await userPokemon(req.user.id, 'team');
  const active = team.find(p => p.hp > 0);
  if (!active) return res.status(400).json({ error: 'כל הצוות מעולף — לך לפוקי־סנטר' });
  const b: Battle = { kind, label, opponents, idx: 0, activeId: active.id, playerStatus: '', rewardSilver, log: [`קרב התחיל: ${label}`], ...extra };
  battles.set(req.user.id, b);
  res.json({ battle: await battleView(req.user.id, b) });
}
app.post('/api/battle/wild', auth, wrap(async (req: any, res: any) => {
  const zone = ZONES.find(z => z.id === req.body.zone) || ZONES[0];
  const rows = await q('SELECT * FROM species_cache');
  const pool = rows.map(serializeSpecies).filter((s: any) => s.types.some((t: string) => zone.types.includes(t)) && !s.legendary && s.bst <= 320 + zone.max * 9);
  const legendaryPool = rows.map(serializeSpecies).filter((s: any) => s.legendary);
  const useLegendary = Math.random() < 0.01 && legendaryPool.length;
  const sp = useLegendary ? pick(legendaryPool) : pick(pool.length ? pool : rows.map(serializeSpecies));
  const level = rand(zone.min, zone.max);
  const shiny = Math.random() < 1 / 256;
  const fighter = await makeFighter(sp.id, level, shiny);
  await startBattle(req, res, 'wild', `${zone.he} — ${sp.hebrew || sp.name}`, [fighter], level * 8, { zone: zone.id });
}));
app.post('/api/battle/gym', auth, wrap(async (req: any, res: any) => {
  const gym = GYMS.find(g => g.id === req.body.gymId);
  if (!gym) return res.status(400).json({ error: 'מכון לא מוכר' });
  const fighters = [];
  for (const [sid, lvl] of gym.team) fighters.push(await makeFighter(sid, lvl));
  await startBattle(req, res, 'gym', `מכון ${gym.he}`, fighters, 1500, { gymId: gym.id });
}));
app.post('/api/battle/league', auth, wrap(async (req: any, res: any) => {
  const member = LEAGUE.find(l => l.id === req.body.memberId);
  if (!member) return res.status(400).json({ error: 'לא מוכר' });
  const fighters = [];
  for (const [sid, lvl] of member.team) fighters.push(await makeFighter(sid, lvl));
  await startBattle(req, res, 'league', `ליגה — ${member.he}`, fighters, 4000, { gymId: member.id });
}));
app.post('/api/battle/trainer', auth, wrap(async (req: any, res: any) => {
  const trainer = TRAINERS.find(t => t.id === req.body.trainerId) || TRAINERS[0];
  const fighters = [];
  for (const [sid, lvl] of trainer.team) fighters.push(await makeFighter(sid, lvl));
  await startBattle(req, res, 'trainer', trainer.he, fighters, 800);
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
    shiny: p.shiny, status: '', ivPercent: p.ivPercent }));
  await startBattle(req, res, 'pvp', `PvP מול ${opponent.trainer_name}`, fighters, 1000, { opponentUserId: opponent.id });
}));

async function damageCalc(attacker: any, defender: any, moveName: string, weatherType?: string) {
  const move = await getMove(moveName);
  if (move.accuracy && Math.random() * 100 > move.accuracy) return { dmg: 0, move, missed: true, eff: 1, crit: false };
  if (!move.power) return { dmg: 0, move, missed: false, eff: 1, crit: false };
  const atk = move.cls === 'special' ? attacker.stats.spa : attacker.stats.atk;
  const def = move.cls === 'special' ? defender.stats.spd : defender.stats.def;
  const eff = typeEffectiveness(move.type, defender.types);
  const stab = attacker.types.includes(move.type) ? 1.5 : 1;
  const weather = weatherType === move.type ? 1.2 : 1;
  const crit = Math.random() < 1 / 16;
  const base = (((2 * attacker.level / 5 + 2) * move.power * atk / Math.max(1, def)) / 50 + 2);
  const dmg = Math.max(eff === 0 ? 0 : 1, Math.floor(base * stab * eff * weather * (crit ? 1.5 : 1) * (0.85 + Math.random() * 0.15)));
  return { dmg, move, missed: false, eff, crit };
}
const displayName = (f: any) => f.hebrew || f.name;

app.post('/api/battle/action', auth, wrap(async (req: any, res: any) => {
  const b = battles.get(req.user.id);
  if (!b) return res.status(400).json({ error: 'אין קרב פעיל' });
  const { action, move, itemId, switchTo } = req.body || {};
  const opp = b.opponents[b.idx];
  let activeLoaded = await loadInstance(b.activeId);
  let active = activeLoaded!.pub;
  const finish = async (result: string, extra: any = {}) => {
    battles.delete(req.user.id);
    await run('INSERT INTO battle_history (id,user_id,kind,opponent,result,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), req.user.id, b.kind, b.label, result, now()]);
    res.json({ battle: null, result, log: b.log.slice(-10), ...extra });
  };
  if (action === 'run') {
    if (b.kind !== 'wild') return res.status(400).json({ error: 'אי אפשר לברוח מהקרב הזה' });
    b.log.push('ברחת מהקרב.');
    return finish('fled');
  }
  if (action === 'switch') {
    const target = await loadInstance(switchTo);
    if (!target || target.row.user_id !== req.user.id || target.row.location !== 'team' || target.pub.hp <= 0)
      return res.status(400).json({ error: 'החלפה לא תקינה' });
    b.activeId = switchTo; b.playerStatus = '';
    b.log.push(`החלפת ל${displayName(target.pub)}!`);
    active = target.pub;
  } else if (action === 'catch') {
    if (b.kind !== 'wild') return res.status(400).json({ error: 'אפשר לתפוס רק פוקימון פראי' });
    const ball = ITEMS[itemId];
    if (!ball || ball.kind !== 'ball') return res.status(400).json({ error: 'בחר כדור' });
    if (!(await takeItem(req.user.id, itemId))) return res.status(400).json({ error: 'אין כדור כזה בתיק' });
    const sp = await getSpecies(opp.speciesId);
    const hpFactor = (3 * opp.maxHp - 2 * opp.hp) / (3 * opp.maxHp);
    const statusBonus = opp.status === 'sleep' || opp.status === 'freeze' ? 2 : opp.status ? 1.5 : 1;
    const chance = Math.min(1, ((sp.captureRate / 255) * hpFactor * (ball.power || 1) * statusBonus) * 2.6);
    if (Math.random() < chance) {
      const created = await createInstance(req.user.id, opp.speciesId, opp.level, { shiny: opp.shiny });
      await bumpStat(req.user.id, 'catches', 1);
      b.log.push(`🎉 תפסת את ${displayName(opp)}!`);
      if (opp.shiny || sp.legendary) await systemChat(`✨ ${req.user.trainer_name} תפס ${displayName(opp)}${opp.shiny ? ' שייני' : ''} ברמה ${opp.level}!`);
      const xpEvents = await grantXp(b.activeId, 20 + opp.level * 2);
      return finish('caught', { caught: created!.pub, xpEvents });
    }
    b.log.push(`${displayName(opp)} פרץ מהכדור!`);
  } else if (action === 'item') {
    const item = ITEMS[itemId];
    if (!item || !(await takeItem(req.user.id, itemId))) return res.status(400).json({ error: 'הפריט לא בתיק' });
    if (item.kind === 'heal') {
      const hp = Math.min(active.maxHp, active.hp + (item.power || 0));
      await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [hp, b.activeId]);
      b.log.push(`השתמשת ב${item.he}.`);
    } else if (item.kind === 'cure') { b.playerStatus = ''; b.log.push('הסטטוס נרפא.'); }
    else { await giveItem(req.user.id, itemId, 1); return res.status(400).json({ error: 'אי אפשר להשתמש בזה בקרב' }); }
  } else if (action === 'move') {
    if (!active.moves.includes(move)) return res.status(400).json({ error: 'מהלך לא ידוע לפוקימון' });
    const zone = ZONES.find(z => z.id === b.zone);
    const playerFirst = active.stats.spe >= opp.stats.spe;
    const doPlayer = async () => {
      if (b.playerStatus === 'sleep' && Math.random() < 0.6) { b.log.push(`${displayName(active)} ישן…`); return; }
      if (b.playerStatus === 'paralysis' && Math.random() < 0.25) { b.log.push(`${displayName(active)} משותק!`); return; }
      const r = await damageCalc(active, opp, move, zone?.weather || dailyWeather().type);
      if (r.missed) b.log.push(`${displayName(active)} החטיא עם ${move}!`);
      else if (r.dmg > 0) {
        opp.hp = Math.max(0, opp.hp - r.dmg);
        b.log.push(`${displayName(active)} השתמש ב־${move} ועשה ${r.dmg} נזק${r.crit ? ' (קריטי!)' : ''}${r.eff > 1 ? ' — סופר אפקטיבי!' : r.eff === 0 ? ' — אין השפעה!' : r.eff < 1 ? ' — לא ממש אפקטיבי…' : ''}`);
        if (r.move.drain) await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.min(active.maxHp, active.hp + Math.floor(r.dmg * r.move.drain / 100)), b.activeId]);
      } else b.log.push(`${displayName(active)} השתמש ב־${move}.`);
      if (r.move.ailment && !opp.status && Math.random() < 0.35) { opp.status = r.move.ailment; b.log.push(`${displayName(opp)} נפגע מ־${r.move.ailment}!`); }
      if (r.move.healing) await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.min(active.maxHp, active.hp + Math.floor(active.maxHp * r.move.healing / 100)), b.activeId]);
    };
    const doOpponent = async () => {
      if (opp.hp <= 0) return;
      if (opp.status === 'sleep' && Math.random() < 0.6) { b.log.push(`${displayName(opp)} ישן…`); return; }
      if (opp.status === 'paralysis' && Math.random() < 0.25) { b.log.push(`${displayName(opp)} משותק!`); return; }
      const oppMove = pick(opp.moves);
      const fresh = (await loadInstance(b.activeId))!.pub;
      const r = await damageCalc(opp, fresh, oppMove, zone?.weather || dailyWeather().type);
      if (r.missed) b.log.push(`${displayName(opp)} החטיא עם ${oppMove}!`);
      else if (r.dmg > 0) {
        await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.max(0, fresh.hp - r.dmg), b.activeId]);
        b.log.push(`${displayName(opp)} השתמש ב־${oppMove} ועשה ${r.dmg} נזק${r.crit ? ' (קריטי!)' : ''}.`);
      } else b.log.push(`${displayName(opp)} השתמש ב־${oppMove}.`);
      if (r.move.ailment && !b.playerStatus && Math.random() < 0.3) { b.playerStatus = r.move.ailment; b.log.push(`${displayName(fresh)} נפגע מ־${r.move.ailment}!`); }
    };
    if (playerFirst) { await doPlayer(); await doOpponent(); } else { await doOpponent(); const chk = await loadInstance(b.activeId); if (chk!.pub.hp > 0) await doPlayer(); }
    // status damage
    if (opp.status === 'poison' || opp.status === 'burn') { opp.hp = Math.max(0, opp.hp - Math.max(1, Math.floor(opp.maxHp / 8))); b.log.push(`${displayName(opp)} סובל מהסטטוס.`); }
    const after = (await loadInstance(b.activeId))!.pub;
    if ((b.playerStatus === 'poison' || b.playerStatus === 'burn') && after.hp > 0)
      await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [Math.max(0, after.hp - Math.max(1, Math.floor(after.maxHp / 8))), b.activeId]);
  } else if (action !== 'switch') {
    return res.status(400).json({ error: 'פעולה לא מוכרת' });
  }

  // opponent fainted?
  if (opp.hp <= 0) {
    b.log.push(`${displayName(opp)} התעלף!`);
    const xpGain = Math.floor((opp.level * 14) * (b.kind === 'wild' ? 1 : 1.5));
    const xpEvents = await grantXp(b.activeId, xpGain);
    if (xpEvents.some(e => e.startsWith('level'))) b.log.push(`${displayName(active)} עלה רמה!`);
    if (xpEvents.some(e => e.startsWith('evolved'))) b.log.push(`✨ ${displayName(active)} התפתח!`);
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
      // trainer XP / level
      const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
      let xp = u.xp + 30, level = u.level;
      while (xp >= xpForLevel(level + 1)) level++;
      await run('UPDATE users SET xp=?, level=? WHERE id=?', [xp, level, req.user.id]);
      b.log.push(`ניצחת! +${b.rewardSilver} Silver${badge ? ` וקיבלת ${badge}` : ''}`);
      return finish('won', { rewardSilver: b.rewardSilver, badge, xpEvents });
    }
    b.log.push(`היריב שולח את ${displayName(b.opponents[b.idx])}!`);
    return res.json({ battle: await battleView(req.user.id, b) });
  }
  // player fainted?
  const current = (await loadInstance(b.activeId))!.pub;
  if (current.hp <= 0) {
    b.log.push(`${displayName(current)} התעלף!`);
    const team = await userPokemon(req.user.id, 'team');
    const nextAlive = team.find(p => p.hp > 0);
    if (!nextAlive) { b.log.push('כל הצוות התעלף…'); return finish('lost'); }
    b.activeId = nextAlive.id; b.playerStatus = '';
    b.log.push(`שולח את ${displayName(nextAlive)}!`);
  }
  res.json({ battle: await battleView(req.user.id, b) });
}));

// ---------- shop / bag ----------
app.get('/api/shop', auth, wrap(async (req: any, res: any) => {
  res.json({ items: Object.entries(ITEMS).map(([id, v]) => ({ id, ...v })), inventory: await inventory(req.user.id) });
}));
app.post('/api/shop/buy', auth, wrap(async (req: any, res: any) => {
  const item = ITEMS[req.body.itemId];
  const qty = Math.max(1, Math.min(99, Number(req.body.qty || 1)));
  if (!item) return res.status(400).json({ error: 'פריט לא מוכר' });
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
  const item = ITEMS[req.body.itemId];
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
      itemId: r.item_id, item: r.item_id ? ITEMS[r.item_id] : null, pokemon, createdAt: r.created_at, mine: r.seller_id === req.user.id });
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
  } else if (req.body.itemId && ITEMS[req.body.itemId]) {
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
app.get('/api/chat', auth, wrap(async (_req: any, res: any) => {
  const rows = await q('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT 60');
  const online = await q('SELECT trainer_name, level FROM users WHERE last_seen > ? ORDER BY level DESC LIMIT 30', [now() - 10 * 60 * 1000]);
  res.json({ messages: rows.reverse(), online });
}));
app.post('/api/chat', auth, wrap(async (req: any, res: any) => {
  const body = String(req.body.body || '').slice(0, 300).trim();
  if (!body) return res.status(400).json({ error: 'הודעה ריקה' });
  await run('INSERT INTO chat_messages (id,user_id,username,body,created_at) VALUES (?,?,?,?,?)',
    [uid(), req.user.id, req.user.trainer_name, body, now()]);
  res.json({ ok: true });
}));
app.get('/api/forum', auth, wrap(async (_req: any, res: any) => {
  const threads = await q(`SELECT t.*, (SELECT COUNT(*) FROM forum_posts p WHERE p.thread_id=t.id) AS replies
    FROM forum_threads t ORDER BY t.created_at DESC LIMIT 50`);
  res.json({ threads });
}));
app.post('/api/forum', auth, wrap(async (req: any, res: any) => {
  const title = String(req.body.title || '').slice(0, 120).trim();
  const body = String(req.body.body || '').slice(0, 2000).trim();
  if (!title || !body) return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  const id = uid();
  await run('INSERT INTO forum_threads (id,user_id,username,title,body,created_at) VALUES (?,?,?,?,?,?)',
    [id, req.user.id, req.user.trainer_name, title, body, now()]);
  res.json({ ok: true, id });
}));
app.get('/api/forum/:id', auth, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'לא נמצא' });
  const posts = await q('SELECT * FROM forum_posts WHERE thread_id=? ORDER BY created_at', [req.params.id]);
  res.json({ thread, posts });
}));
app.post('/api/forum/:id/posts', auth, wrap(async (req: any, res: any) => {
  const body = String(req.body.body || '').slice(0, 1000).trim();
  if (!body) return res.status(400).json({ error: 'הודעה ריקה' });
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
  const body = String(req.body.body || '').slice(0, 500).trim();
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
    rows.push({ id: u.id, trainerName: u.trainer_name, level: u.level, wins: stats.wins || 0,
      pvpWins: stats.pvpWins || 0, catches: stats.catches || 0, caught: Number(caught.c),
      shiny: Number(shiny.c), badges: parse(u.badges, []).length, me: u.id === req.user.id });
  }
  res.json({ rows });
}));

// ---------- farm / town / winter / workshop / move master ----------
app.get('/api/farm', auth, wrap(async (req: any, res: any) => {
  for (let i = 0; i < 6; i++)
    await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,?) ON CONFLICT(user_id,plot) DO NOTHING', [req.user.id, i]);
  const plots = await q('SELECT * FROM farm_plots WHERE user_id=? ORDER BY plot', [req.user.id]);
  res.json({ plots, now: now() });
}));
app.post('/api/farm/plant', auth, wrap(async (req: any, res: any) => {
  const plot = Number(req.body.plot);
  await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,?) ON CONFLICT(user_id,plot) DO NOTHING', [req.user.id, plot]);
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || row.crop) return res.status(400).json({ error: 'החלקה תפוסה' });
  const crop = req.body.crop === 'egg' ? 'egg' : 'berry';
  if (!(await takeItem(req.user.id, crop === 'egg' ? 'egg' : 'berry-seed')))
    return res.status(400).json({ error: crop === 'egg' ? 'אין ביצה בתיק' : 'אין זרעים בתיק' });
  const growMs = crop === 'egg' ? 10 * 60 * 1000 : 3 * 60 * 1000;
  await run('UPDATE farm_plots SET crop=?, planted_at=?, ready_at=? WHERE user_id=? AND plot=?',
    [crop, now(), now() + growMs, req.user.id, plot]);
  res.json({ ok: true });
}));
app.post('/api/farm/harvest', auth, wrap(async (req: any, res: any) => {
  const plot = Number(req.body.plot);
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || !row.crop) return res.status(400).json({ error: 'החלקה ריקה' });
  if (row.ready_at > now()) return res.status(400).json({ error: 'עדיין לא מוכן' });
  await run("UPDATE farm_plots SET crop='', planted_at=0, ready_at=0 WHERE user_id=? AND plot=?", [req.user.id, plot]);
  if (row.crop === 'egg') {
    const species = await q('SELECT id FROM species_cache WHERE is_legendary=0');
    const created = await createInstance(req.user.id, pick(species).id, 1, { happiness: 120 });
    return res.json({ ok: true, hatched: created!.pub });
  }
  await giveItem(req.user.id, 'berry', 3);
  res.json({ ok: true, berries: 3 });
}));
app.post('/api/farm/juice', auth, wrap(async (req: any, res: any) => {
  if (!(await takeItem(req.user.id, 'berry', 3))) return res.status(400).json({ error: 'צריך 3 פירות' });
  await giveItem(req.user.id, 'juice', 1);
  res.json({ ok: true });
}));
app.post('/api/town/daily', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (u.daily_last === today()) return res.status(400).json({ error: 'כבר אספת היום' });
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const streak = u.daily_last === yesterday ? u.daily_streak + 1 : 1;
  const reward = 500 + streak * 100;
  await addCurrency(req.user.id, 'silver', reward);
  await run('UPDATE users SET daily_last=?, daily_streak=? WHERE id=?', [today(), streak, req.user.id]);
  res.json({ ok: true, reward, streak });
}));
app.post('/api/town/wheel', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (u.wheel_last === today()) return res.status(400).json({ error: 'כבר סובבת היום' });
  await run('UPDATE users SET wheel_last=? WHERE id=?', [today(), req.user.id]);
  const prizes = [
    { label: '200 Silver', run: async () => addCurrency(req.user.id, 'silver', 200) },
    { label: '5 פוקדורים', run: async () => giveItem(req.user.id, 'poke-ball', 5) },
    { label: '1000 Silver', run: async () => addCurrency(req.user.id, 'silver', 1000) },
    { label: 'שיקוי־על', run: async () => giveItem(req.user.id, 'super-potion', 1) },
    { label: '5 זהב', run: async () => addCurrency(req.user.id, 'gold', 5) },
    { label: 'כדור מעולה', run: async () => giveItem(req.user.id, 'great-ball', 1) },
  ];
  const prizeIndex = Math.floor(Math.random() * prizes.length);
  const prize = prizes[prizeIndex];
  await prize.run();
  res.json({ ok: true, prize: prize.label, prizeIndex, prizes: prizes.map(p => p.label) });
}));
app.get('/api/town/quests', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT stats FROM users WHERE id=?', [req.user.id]);
  const stats = parse(u.stats, {});
  const claimed = await q('SELECT quest_id FROM quests WHERE user_id=? AND day=? AND claimed=1', [req.user.id, today()]);
  const claimedSet = new Set(claimed.map((r: any) => r.quest_id));
  res.json({ quests: QUESTS.map(qst => ({ ...qst, progress: Math.min(qst.goal, stats[qst.counter] || 0), claimed: claimedSet.has(qst.id) })) });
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
  await addCurrency(req.user.id, 'silver', quest.reward);
  res.json({ ok: true, reward: quest.reward });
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
    'juice': { cost: { berry: 3 }, silver: 0 },
  };
  const recipe = recipes[req.body.itemId];
  if (!recipe) return res.status(400).json({ error: 'מתכון לא מוכר' });
  const u = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
  if (u.silver < recipe.silver) return res.status(400).json({ error: 'אין מספיק Silver' });
  for (const [item, qty] of Object.entries(recipe.cost) as any)
    if (!(await takeItem(req.user.id, item, qty))) return res.status(400).json({ error: `חסר ${ITEMS[item]?.he || item}` });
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
  const u = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
  if (u.silver < 1000) return res.status(400).json({ error: 'לימוד עולה 1000 Silver' });
  await addCurrency(req.user.id, 'silver', -1000);
  const moves = [...new Set([...loaded.pub.moves, moveName])].slice(-4);
  await run('UPDATE pokemon_instances SET moves=? WHERE id=?', [JSON.stringify(moves), req.body.pokemonId]);
  res.json({ ok: true, moves });
}));
app.get('/api/news', auth, wrap(async (_req: any, res: any) => {
  res.json({ news: await q('SELECT * FROM news ORDER BY created_at DESC LIMIT 20') });
}));
app.post('/api/notifications/read', auth, wrap(async (req: any, res: any) => {
  await run('UPDATE notifications SET read=1 WHERE user_id=?', [req.user.id]);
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
  const rows = await q('SELECT * FROM battle_history WHERE user_id=? ORDER BY created_at DESC LIMIT 40', [req.user.id]);
  res.json({ history: rows });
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
  const c = await one('SELECT COUNT(*) AS c FROM news');
  if (Number(c.c) > 0) return;
  const items = [
    ['ברוכים הבאים לעולם!', 'המשחק העצמאי עלה לאוויר: חשבונות אמיתיים, שוק בין שחקנים, מסחר, צ׳אט ופורום. בהצלחה, מאמנים!'],
    ['אירוע חורף 2026 ❄', 'אספו מתנת שלג יומית, צברו ממתקים ופנקו את הצוות בעוגיות חורף.'],
    ['טיפ: IV וטבעות', 'בדקו את ה־IV של כל פוקימון במסך הצוות — דרגה S היא נדירה ויקרה בשוק!'],
  ];
  for (const [title, body] of items)
    await run('INSERT INTO news (id,title,body,created_at) VALUES (?,?,?,?)', [uid(), title, body, now()]);
}
async function main() {
  await migrate();
  const seeded = await seedLocalSpecies();
  await seedNews();
  console.log(`[db] ${usingPostgres ? 'PostgreSQL' : 'SQLite'} ready${seeded ? `, seeded ${seeded} species locally` : ''}`);
  app.listen(PORT, () => console.log(`[server] listening on http://localhost:${PORT}`));
  if (process.env.SYNC_ON_START !== 'false') {
    syncAllSpecies().catch(e => console.error('[pokeapi] sync failed', e));
  }
}
main().catch(e => { console.error(e); process.exit(1); });
