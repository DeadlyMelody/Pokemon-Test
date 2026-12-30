// PokeNerds — standalone server (Express + PostgreSQL/SQLite).
import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { q, one, run, migrate, uid, now, usingPostgres, tx } from './db.js';
import { seedLocalSpecies, syncAllSpecies, getMove, parse, formLearnset } from './pokeapi.js';
import {
  getSpecies, serializeSpecies, loadInstance, userPokemon, createInstance,
  grantXp, checkEvolution, checkEvolutionDetailed, evolutionStatus, evolutionDecision, maybePendingEvolution, pendingMoveDecision,
  bumpStat, addCurrency, tryDebitCurrency, ivPercent, ivGrade, notify, systemChat, computeStats,
  movesAtLevel, rand, pick, STAT_KEYS, xpForLevel, xpCapForLevel, addEvs, normalizeEvs, evTotal, EV_PER_STAT, EV_TOTAL,
  loadAllSpecies, getSpeciesOverrides, applySpeciesOverride, saveSpeciesOverride, deleteSpeciesOverride, rarityOf, formOf, applyForm,
} from './game.js';
import { ZONES, LEAGUE, TRAINERS, STARTERS, QUESTS, typeEffectiveness, NATURES, REGIONS, TYPE_CHART, MOVES, speciesInZone, legendaryInZone, speciesZones, speciesInRegion, learnsetFor, spriteUrl, artworkUrl } from './data.js';
import { getItems, getItem, getCharacters, seedCatalog, invalidateCatalog, ITEM_KINDS, categoryOf } from './catalog.js';
import { TM_BY_MOVE } from './tm-catalog.js';
import { getRates, setRates, effectiveRates, rarityTier, rollTier, DEFAULT_RATES, RATE_TIERS, sanitizeRates,
  getLuckConfig, setLuckConfig, sanitizeLuck, DEFAULT_LUCK, luckMultiplier, boostedRates,
  setDailyResetConfig, sanitizeDailyReset, dailyResetTime,
  currentDailyPeriod, previousDailyDay,
  getLegendaryAlertConfig, setLegendaryAlertConfig, sanitizeLegendaryAlert, DEFAULT_LEGENDARY_ALERT, encounterAlert,
  getTurnTimerConfig, setTurnTimerConfig, sanitizeTurnTimer, turnDeadline,
  nextTimeoutStreak, timeoutForfeits, fieldTimeoutOutcome,
  getFleeConfig, setFleeConfig, sanitizeFlee, fleeChance, fleeCost,
  getLossPenaltyConfig, setLossPenaltyConfig, sanitizeLossPenalty, lossCharge, dailyClaimAvailable } from './settings.js';
import { sanitizeRich, richPlainText } from './richtext.js';
import { bannedWords, moderate, moderateRich, RICH_MAX } from './moderation-server.js';
import { censorText } from './moderation.js';
import { canEditChatMessage, canDeleteChatMessage, cleanChatEdit, isChatAdmin, isOwnChatMessage } from './chat-edit.js';
import { roleOf, can, canMute, maxMuteMinutes, canManageUser, sanitizeRoleInput, ROLE_HE, type Capability } from './roles.js';
import { getGrantAlertConfig, setGrantAlertConfig, sanitizeGrantAlert,
  grantAlertReasons, grantAlertBody, type GrantEvent } from './grant-alert.js';
import { planBulkRelease, summarizeReturnedBalls } from './release.js';
import { validateTeamOrder } from './team-order.js';
import { battleRewardBody, battleRewardKind } from './battle-drops.js';
import { ppAppliesToBattle } from './battle-pp.js';
import { recordDamage, splitExp, type DamageBy } from './exp-split.js';
import { capNonKoDamage } from './false-swipe.js';
import { executeMoveCore, calculateDamage, effectivePriority, fieldEndTurn, abilityImmunity, type MoveActor } from './battle-move.js';
import { defaultField, ensureField, hazardOnSwitch, movesAfterFormChange, type FieldState } from './move-effects.js';
import { applyEntryAbility, applyEntryAbilities } from './entry-abilities.js';
import { CANONICAL_MOVES } from './move-data.js';
import { MAX_SHOP_BUY_QTY, parseBuyQty, bagFullInfo, bagFullMessage } from './shop-buy.js';
import { DEFAULT_DROPS, sanitizeDrops, sanitizeCustomDrops, wildSilver, rollAmount, rollChance, rollCustomDrops, REGULAR_DROP_ITEMS } from './drops-config.js';
import { SPECIAL_FORMS } from './forms.js';
import { FORM_CHANGES, formChangesForItem, GENERIC_MEGA_STONE_ID, MEGA_STONES, megaStoneConversion } from './form-changes.js';
import { buildCollections } from './collections.js';
import { cosmeticCatalog, cosmeticById, cosmeticsPayload, ownedCosmeticIds, equippedCosmetics,
  cosmeticBonusMult, cosmeticFullSets, isCosmeticBase, getCosmeticOverrides, setCosmeticOverrides,
  validateCosmeticItem, isValidCosmeticArt, isStaticCosmetic,
  cosmeticSets, cosmeticSetById, validateCosmeticSet, isStaticCosmeticSet,
  cosmeticVariantForGender, COSMETIC_SLOTS, cosmeticCollections, magazineSettings,
  reorderCosmeticSets, setCosmeticSetPublished, duplicateCosmeticSet,
  upsertCosmeticCollection, deleteCosmeticCollection, reorderCosmeticCollections,
  setMagazineSettings, cosmeticObtain,
  type CosmeticBonusKind } from './cosmetics.js';
import { RARITY_HE as GUIDE_RARITY_HE, rarityKey, rarityLabel, LEGENDARY_MIN_TRAINER,
  buildObtain, evYield, recommendedNature, typeMatchups, catchTable,
  perfectStats } from './guide.js';
import { getSpeciesIndex, warmSpeciesIndex, invalidateSpeciesIndex } from './species-index.js';
import { REGION_DEFS, regionDef, ALL_GYMS, gymsOfRegion, LEAGUES, ALL_LEAGUE, badgesOfRegion,
  gameClock, nightActive, encounterTimeWeight, ballMultiplier, ballHappiness,
  DEFAULT_EXPANSION, sanitizeExpansion, BOOST_KINDS, BOOST_HE, boostPrice } from './expansion.js';
import { Volatile, Combatant, defaultVolatile, ensureVolatile, tryApplyAilment, applyNamedVolatile,
  applyStatChanges, preMoveCheck, endTurnResiduals, flinchChance, statusImmune, stageMult,
  accuracyMult, effectiveSpeed as combatantSpeed, ailmentsDetail, statusTagsOf, STATUS_HE,
  PROTECT_MOVES, SCREEN_MOVES, tryProtect, tryScreen, tryWorrySeed, isProtectedFrom,
  isStatusMoveDef, isSelfOrFieldStatusMove, typeImmunityBlocksMove,
  selectionRestriction, pickTimeoutMove,
  statChangesApplyToSelf } from './ailments.js';
import { captureBreakdown, captureForBall, statusBonusFor } from './capture.js';
import { faintOutcome, battleNeedSwitch, actionAllowedWhileNeedSwitch,
  switchGivesOpponentTurn } from './battle-switch.js';
import { watchdogDue, watchdogAction, WATCHDOG_INTERVAL_MS } from './battle-watchdog.js';
import { sortByCatalog } from './inventory-order.js';
import { dailyWeather, weatherMultiplier, type ZoneWeather } from './weather.js';
export { dailyWeather };
import { DEFAULT_ROUND3, sanitizeRound3, APRICORNS, APRICORN_IDS, RECIPES,
  recipeById, craftMinutes, recipeSilver, recipeEnabled, pcCapacity, pcHasRoom,
  rollGender, sanitizeGender, oppositeGenders, relearnableMoves,
  forgetMove, reorderMoves, BERRY_IDS, cropSellPrice, harvestYield,
  helperIsActive } from './round3.js';
import { DEFAULT_ROUND4, sanitizeRound4, sanitizePvpRules, pvpLevelFor, pvpRulesHe,
  taxedAmount, deviceFromUa, canMessage, sanitizeMessageFrom, sanitizeTradeItems,
  forumCategoryOf, guildRoleRank, canManageMember, sanitizeGuildTag,
  sanitizeJoinPolicy, GUILD_ROLE_HE, JOIN_POLICY_HE, sanitizeStallBanner,
  STALL_BANNERS, LEADERBOARDS, wealthOf, type PvpRules, type Round4Config } from './round4.js';
import { dailyBoard, dailyRewardForStreak, forumUnreadCount, rankSearch } from './round5.js';
import { NOTIF_KINDS, sanitizeNotifKind, NEWS_CATEGORIES, sanitizeNewsCategory,
  BUG_CATEGORIES, BUG_STATUSES, DEFAULT_ROUND2, sanitizeRound2, sanitizeSettings,
  ONBOARDING, ACHIEVEMENTS, achievementById, GUIDE_ARTICLES, LEGAL_PAGES } from './round2.js';
import { pageLabel, pageFieldValues, applyPageFields, pageHasItems, pageHasWheel,
  pageHasDrops, sanitizeItemEdit, sanitizeWheelEdit } from './page-edit.js';
import zlib from 'node:zlib';
import { normalizeError } from './error-log.js';
import { buildAdminBoosts } from './admin-boosts.js';
import { DEFAULT_STORE_PACKAGES, STORE_CATEGORIES, sanitizeStorePackages,
  grantLines, savingsPct, verifyCapture, canGrant, validateCheckoutInput,
  scalePackage, discountPct, type StorePackage } from './store.js';
import { PayPalClient, resolvePayPalConfig, publicPayPalStatus,
  sanitizePayPalInput, configFromInput } from './paypal.js';
import { requireStrongSecret, rateLimit, securityHeaders, safeEqual, parseAllowedOrigins,
  corsMiddleware, csrfProtection, sensitiveRateLimit, suspiciousAccessMonitor,
  createSecurityEventLog, eventFromReq, publicError } from './security.js';
import { spriteProxyHandler, warmBattleSprites } from './sprite-proxy.js';
import { clampTutorialStep, canClaimFreeSummon, canClaimReward,
  TUTORIAL_FREE_SUMMON_BANNER, TUTORIAL_REWARD } from './tutorial.js';
import { normalizeEmail, isValidEmail, generateOpaqueToken, hashToken,
  VERIFY_TOKEN_TTL_MS, RESET_TOKEN_TTL_MS, generateTotpSecret, verifyTotp,
  totpOtpauthUrl, encryptSecret, decryptSecret, generateRecoveryCodes,
  hashRecoveryCode, looksLikeRecoveryCode, emailVerificationMode,
  authActionLink, authEmailContent, sendMail, validateNewPassword,
  type AuthTokenPurpose } from './auth-security.js';
import { DEFAULT_FIELD_TRAINERS, sanitizeFieldTrainers, scaledTeamLevel, pickFieldTrainer, shouldEncounterTrainer, rollTrainerLoot, trainerLossDrain } from './field-trainers.js';
import { DEFAULT_BANNERS, STARTER_BASE_IDS, PSEUDO_BASE_IDS, sanitizeBanners,
  bannerActive, normalizedOdds, rollPokemon, rollItemReward, ticketDropMatches,
  ticketItemId, pityDue, pityAfter, tierAtLeast, maxTier,
  type SummonBanner, type SummonTier, resolveFeaturedIds, summonWeekEndsAt } from './summon.js';

const app = express();
app.disable('x-powered-by');
// Only trust X-Forwarded-For from the local/private reverse proxy (Caddy on the docker network).
app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
const IS_PROD = process.env.NODE_ENV === 'production';
// --- security layer (see security.ts): strict CORS allowlist + CSRF
// origin check for the cookie session, rate limits, and a suspicious-
// access event log (memory ring + security_events table, admin-only view).
const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.ALLOWED_ORIGINS, process.env.SITE_URL);
let securityTableReady: Promise<void> | null = null;
let securityWrites = 0;
const persistSecurityEvent = (ev: any) => {
  if (!securityTableReady) securityTableReady = (async () => {
    await run(`CREATE TABLE IF NOT EXISTS security_events (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, severity TEXT DEFAULT 'low',
      ip TEXT DEFAULT '', method TEXT DEFAULT '', path TEXT DEFAULT '',
      origin TEXT DEFAULT '', username TEXT DEFAULT '', user_id TEXT DEFAULT '',
      details TEXT DEFAULT '', user_agent TEXT DEFAULT '', hits INTEGER DEFAULT 1,
      created_at BIGINT NOT NULL, last_at BIGINT NOT NULL)`);
    await run('CREATE INDEX IF NOT EXISTS idx_security_events_time ON security_events(last_at)');
  })().catch(e => { securityTableReady = null; throw e; });
  securityTableReady.then(async () => {
    await run(`INSERT INTO security_events (id,type,severity,ip,method,path,origin,
        username,user_id,details,user_agent,hits,created_at,last_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET hits=excluded.hits, last_at=excluded.last_at`,
      [ev.id, ev.type, ev.severity, ev.ip, ev.method, ev.path, ev.origin,
       ev.username, ev.userId, ev.details, ev.userAgent, ev.hits, ev.createdAt, ev.lastAt]);
    if (++securityWrites % 50 === 0) { // bounded: 90 days / 5000 rows
      await run('DELETE FROM security_events WHERE last_at<?', [now() - 90 * 24 * 3600 * 1000]).catch(() => {});
      await run(`DELETE FROM security_events WHERE id NOT IN
        (SELECT id FROM security_events ORDER BY last_at DESC LIMIT 5000)`).catch(() => {});
    }
  }).catch(e => console.error('[security-log]', e?.message || e));
};
const securityEvents = createSecurityEventLog({ sink: persistSecurityEvent });
const onSecurityEvent = (req: any, type: any, severity: any, details = '') =>
  securityEvents.record(eventFromReq(req, type, severity, details));
app.use(securityHeaders(IS_PROD));
app.use(corsMiddleware({ allowedOrigins: ALLOWED_ORIGINS, isProd: IS_PROD, onEvent: onSecurityEvent }));
app.use(csrfProtection({ allowedOrigins: ALLOWED_ORIGINS, isProd: IS_PROD, onEvent: onSecurityEvent }));
const limitEvent = (req: any, name: string) => onSecurityEvent(req, 'rate_limited', 'medium', `limiter=${name}`);
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, name: 'auth:route', onLimit: limitEvent });
// Stricter bucket for mail-sending / token endpoints (per IP).
const emailLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: 600, name: 'api', onLimit: limitEvent });
const chatLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, name: 'chat:route', onLimit: limitEvent, key: (req: any) => req.user?.id || req.ip || 'unknown' });
// Real-money checkout: tight per-user bucket (order create + capture).
const storeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, name: 'store:route', onLimit: limitEvent, key: (req: any) => req.user?.id || req.ip || 'unknown' });
app.use('/api/', apiLimiter);
// Sprite proxy+cache (own origin, long immutable cache) — see sprite-proxy.ts.
app.get('/sprites/*', spriteProxyHandler('pokeapi'));
app.get('/sprites-sd/*', spriteProxyHandler('showdown'));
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
// Malformed/oversized JSON: generic Hebrew error, no body-parser internals.
app.use((err: any, _req: any, res: any, next: any) => {
  if (!err) return next();
  const status = err.type === 'entity.too.large' ? 413 : 400;
  res.status(status).json({ error: status === 413
    ? 'הבקשה גדולה מדי' : 'בקשה לא תקינה' });
});
// After JSON parsing (account identifier is in the body): per-IP +
// per-account limits for auth/reset/2FA/chat/forum writes, and the
// suspicious-access monitor (auth failures, admin 403s, probe bursts).
app.use(sensitiveRateLimit({ onEvent: onSecurityEvent }));
app.use(suspiciousAccessMonitor({ onEvent: onSecurityEvent }));
const SECRET = requireStrongSecret(process.env.SESSION_SECRET, IS_PROD);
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
  if (!safeEqual(sig, expected, crypto.timingSafeEqual)) return null;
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
// Per-user mutation serialization (audit N1): every mutating request
// (POST/PUT/PATCH/DELETE) for one account runs one-at-a-time, and
// req.user is re-read AFTER the lock is acquired, so a handler never
// acts on a balance/flag snapshot that a parallel duplicate already
// spent/claimed. This is the first line of defence; money paths also
// use atomic conditional UPDATEs (tryDebitCurrency / takeItem /
// status transitions) so cross-user races (two buyers, trade sides)
// and any future multi-process deployment stay safe too. GETs are
// never locked. The battle watchdog acquires the same lock.
const userMutationQueues = new Map<string, Promise<void>>();
function acquireUserLock(userId: string): Promise<() => void> {
  const prev = userMutationQueues.get(userId) || Promise.resolve();
  let release!: () => void;
  const held = new Promise<void>(r => { release = r; });
  const tail = prev.then(() => held);
  userMutationQueues.set(userId, tail);
  tail.then(() => {
    if (userMutationQueues.get(userId) === tail) userMutationQueues.delete(userId);
  });
  return prev.then(() => release);
}
async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const release = await acquireUserLock(userId);
  try { return await fn(); } finally { release(); }
}
async function auth(req: any, res: any, next: any) {
  const session = verifyToken(cookies(req).session || '');
  if (!session) return res.status(401).json({ error: 'לא מחובר' });
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method || 'GET');
  let release: (() => void) | null = null;
  if (mutating) {
    release = await acquireUserLock(session.sub);
    let released = false;
    const done = () => { if (!released) { released = true; release!(); } };
    res.once('finish', done);
    res.once('close', done);
  }
  try {
    const user = await one('SELECT * FROM users WHERE id=?', [session.sub]);
    if (!user) return res.status(401).json({ error: 'לא מחובר' });
    if (Number(user.token_version || 0) !== session.tv)
      return res.status(401).json({ error: 'החיבור בוטל על ידי מנהל — התחבר מחדש' });
    if (Number(user.banned)) return res.status(403).json({ error: 'החשבון חסום. פנה למנהל המשחק.' });
    req.user = user;
  } catch (e) {
    if (release) release();
    throw e;
  }
  next();
}
// ---------- account security: email verification, reset, TOTP 2FA ----------
// Existing accounts are grandfathered email_verified=1 (db.ts default) and
// are never gated. Verification is enforced for new accounts only when SMTP
// is actually configured (see emailVerificationMode); with no SMTP the game
// behaves exactly as before and mail endpoints report not-configured.
const AUTH_KEY = process.env.AUTH_ENCRYPTION_KEY || SECRET;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
const devLogTokens = () => !IS_PROD && process.env.AUTH_DEV_LOG_TOKENS === '1';
const setSessionCookie = (res: any, userId: string, tokenVersion: number) =>
  res.cookie('session', signToken(userId, tokenVersion),
    { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: '/', maxAge: 30 * 24 * 3600 * 1000 });
const emailNotConfigured = (res: any) => res.status(503).json({
  code: 'email_not_configured',
  error: 'שירות האימייל אינו מוגדר בשרת — פנו למנהל המשחק' });

async function issueAuthToken(userId: string, purpose: AuthTokenPurpose): Promise<string> {
  const token = generateOpaqueToken();
  const ttl = purpose === 'verify_email' ? VERIFY_TOKEN_TTL_MS : RESET_TOKEN_TTL_MS;
  await tx(async () => {
    // A fresh link invalidates every earlier unused link of the same kind.
    await run('UPDATE auth_tokens SET used_at=? WHERE user_id=? AND purpose=? AND used_at=0',
      [now(), userId, purpose]);
    await run(`INSERT INTO auth_tokens (id,user_id,purpose,token_hash,expires_at,used_at,created_at)
      VALUES (?,?,?,?,?,0,?)`, [uid(), userId, purpose, hashToken(token), now() + ttl, now()]);
  });
  return token;
}
// Sends the action mail, or (dev only, explicit opt-in) logs the link.
// Returns 'sent' | 'dev-logged' | 'not-configured'; throws on SMTP failure
// so callers never claim a mail went out when it did not.
async function deliverAuthEmail(user: any, purpose: AuthTokenPurpose): Promise<string> {
  const { smtp } = emailVerificationMode(process.env);
  if (!smtp.configured && !devLogTokens()) return 'not-configured';
  const token = await issueAuthToken(user.id, purpose);
  const link = authActionLink(smtp.appBaseUrl || 'http://localhost',
    purpose === 'verify_email' ? 'verify' : 'reset', token);
  if (!smtp.configured) {
    console.log(`[auth-dev] ${purpose} link for ${user.username}: ${link}`);
    return 'dev-logged';
  }
  const { subject, text } = authEmailContent(purpose, link);
  await sendMail(smtp, { to: user.email, subject, text });
  return 'sent';
}
// Atomically consumes a token: exactly one caller can win, even racing.
async function consumeAuthToken(token: unknown, purpose: AuthTokenPurpose): Promise<string | null> {
  const raw = String(token || '');
  if (raw.length < 20 || raw.length > 200) return null;
  const rows = await run(`UPDATE auth_tokens SET used_at=?
    WHERE token_hash=? AND purpose=? AND used_at=0 AND expires_at>? RETURNING user_id`,
    [now(), hashToken(raw), purpose, now()]);
  return rows?.[0]?.user_id || null;
}
// Accepts a 6-digit TOTP code (replay-proof via totp_last_counter) or a
// single-use recovery code. Consumes whichever matched.
async function totpAccepted(user: any, code: unknown): Promise<boolean> {
  const clean = String(code || '').trim();
  if (looksLikeRecoveryCode(clean)) {
    const hashes: string[] = parse(user.totp_recovery_hashes, []);
    const idx = hashes.indexOf(hashRecoveryCode(clean));
    if (idx < 0) return false;
    hashes.splice(idx, 1);
    await run('UPDATE users SET totp_recovery_hashes=? WHERE id=?',
      [JSON.stringify(hashes), user.id]);
    return true;
  }
  let secret: string;
  try { secret = decryptSecret(user.totp_secret_enc || '', AUTH_KEY); }
  catch { console.error(`[auth] TOTP secret undecryptable for user ${user.id} (key rotated?)`); return false; }
  const counter = verifyTotp(secret, clean, now(), Number(user.totp_last_counter ?? -1));
  if (counter < 0) return false;
  const rows = await run(`UPDATE users SET totp_last_counter=?
    WHERE id=? AND totp_last_counter<? RETURNING id`, [counter, user.id, counter]);
  return !!rows?.length;
}
// Bootstrap admin: NO hardcoded/default username. An account is granted
// admin automatically only when the operator explicitly sets both
// ADMIN_USERNAME and BOOTSTRAP_ADMIN=1 AND the database currently has zero
// admins (first install / recovery). Once any admin exists — including the
// owner's existing DB role, which is preserved untouched — nothing is ever
// re-granted on register, login, or startup. Remove BOOTSTRAP_ADMIN after
// the first grant.
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
const BOOTSTRAP_ADMIN_ENABLED = /^(1|true|yes)$/i.test(
  String(process.env.BOOTSTRAP_ADMIN || '').trim());
const isBootstrapAdminName = (username: string) =>
  !!ADMIN_USERNAME && (username || '').toLowerCase() === ADMIN_USERNAME;
async function bootstrapAdminGrantAllowed(username: string): Promise<boolean> {
  if (!BOOTSTRAP_ADMIN_ENABLED || !isBootstrapAdminName(username)) return false;
  const row = await one(
    "SELECT COUNT(*) AS c FROM users WHERE role='admin' OR is_admin=1");
  return Number(row?.c || 0) === 0;
}
// Field-battle counters — ONE policy, ONE source (audit item 6):
// battle_history is the single source of truth, and a "field battle"
// is kind IN ('wild','field-trainer') — both happen in the field, both
// can cost money, so both count (a field-trainer loss used to move no
// counter at all). Gym/league/trainer/PvP battles are recorded in the
// same history but are not field battles. Every finished battle is
// inserted exactly once (history id = battle id, ON CONFLICT DO
// NOTHING in finish()), so each battle counts exactly once.
// total/wins/caught are LIFETIME cumulative; today* counts only the
// current global daily-reset period.
async function fieldBattleStats(userId: string) {
  const period = await currentDailyPeriod();
  const [r, t] = await Promise.all([
    one(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN result='won' THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN result='caught' THEN 1 ELSE 0 END) AS caught
      FROM battle_history WHERE user_id=? AND kind IN ('wild','field-trainer')`, [userId]),
    one(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN result='won' THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN result='caught' THEN 1 ELSE 0 END) AS caught
      FROM battle_history WHERE user_id=? AND kind IN ('wild','field-trainer') AND created_at>=?`,
      [userId, period.periodStart]),
  ]);
  return { total: Number(r?.total || 0), wins: Number(r?.wins || 0), caught: Number(r?.caught || 0),
    todayTotal: Number(t?.total || 0), todayWins: Number(t?.wins || 0),
    todayCaught: Number(t?.caught || 0), day: period.day, resetsAt: period.resetsAt };
}
async function cosmeticUnlockStats(userId: string) {
  const fb = await fieldBattleStats(userId);
  return { field_battles: fb.total, field_wins: fb.wins, catches: fb.caught };
}
// Luck Boost state for a player: encounters in the current global daily
// period (persisted counter, seeded by this period's finished battles),
// current multiplier and effective rare-tier chances.
// Live battle-cost config for display (audit item 24): flee %, flat
// loss penalty (also the timeout/forfeit penalty) and field-trainer
// loss %, straight from the same configs the engine charges.
async function battleCosts() {
  const [flee, loss, cfg] = await Promise.all([
    getFleeConfig(), getLossPenaltyConfig(), gameConfig()]);
  const ft = sanitizeFieldTrainers(cfg.fieldTrainers);
  return { fleeCostPct: flee.costPct, lossSilver: loss.silver,
    trainerLossPct: ft.lossSilverPct, trainerChancePct: ft.encounterChancePct };
}
async function luckState(userId: string) {
  const cfg = await getLuckConfig();
  const { day, periodStart, resetsAt } = await currentDailyPeriod();
  const [row, hist, rates] = await Promise.all([
    one('SELECT count FROM daily_encounters WHERE user_id=? AND day=?', [userId, day]),
    one("SELECT COUNT(*) AS c FROM battle_history WHERE user_id=? AND kind='wild' AND created_at>=?", [userId, periodStart]),
    getRates(),
  ]);
  // Persisted counter is authoritative once present (admin reset writes 0);
  // before that, seed from today's finished battles.
  const countToday = row ? Number(row.count || 0) : Number(hist?.c || 0);
  const multiplier = luckMultiplier(cfg, countToday);
  // The encounter rolls daily x timed-boost x cosmetics (boostMult);
  // the display must use the SAME total or chances look unchanged
  // while a timed luck boost is active (audit item 23).
  const [timedRow, userRow, expCfg] = await Promise.all([
    one("SELECT expires_at FROM user_boosts WHERE user_id=? AND kind='luck'", [userId]).catch(() => null),
    one('SELECT owned_cosmetics, equipped_cosmetics FROM users WHERE id=?', [userId]).catch(() => null),
    expansionCfg(),
  ]);
  const timedExpiresAt = Number(timedRow?.expires_at || 0);
  const timedMult = timedExpiresAt > now() ? expCfg.boostMultiplier : 1;
  const cosmeticMult = userRow ? cosmeticBonusMult(userRow, 'luck') : 1;
  const totalMultiplier = Math.round(multiplier * timedMult * cosmeticMult * 1000) / 1000;
  const eff = effectiveRates(boostedRates(rates, totalMultiplier));
  const base = effectiveRates(rates);
  const nextTier = cfg.tiers.find(t => countToday < t.upTo) || null;
  return { enabled: cfg.enabled, resetHour: cfg.resetHour, resetMinute: cfg.resetMinute,
    resetTime: dailyResetTime(cfg), tiers: cfg.tiers, day,
    countToday, multiplier, totalMultiplier,
    breakdown: { daily: multiplier, timed: timedMult, cosmetic: cosmeticMult,
      total: totalMultiplier },
    timedExpiresAt: timedMult > 1 ? timedExpiresAt : 0,
    resetsAt, nextTierAt: nextTier?.upTo ?? null,
    // All five species tiers, common included: chances and baseChances
    // each sum to exactly 100 (shiny is separate and not in the sum).
    chances: { common: eff.common, uncommon: eff.uncommon, rare: eff.rare,
      veryRare: eff.veryRare, legendary: eff.legendary },
    baseChances: { common: base.common, uncommon: base.uncommon, rare: base.rare,
      veryRare: base.veryRare, legendary: base.legendary },
    chancesTotal: 100, shinyChance: eff.shiny };
}
async function bumpDailyEncounters(userId: string) {
  const { day } = await currentDailyPeriod();
  const state = await luckState(userId);
  await run(`INSERT INTO daily_encounters (user_id,day,count) VALUES (?,?,?)
    ON CONFLICT(user_id,day) DO UPDATE SET count=excluded.count`,
    [userId, day, state.countToday + 1]);
  return state; // state BEFORE this encounter (multiplier that applies to it)
}
// ---------- round-1 expansion helpers ----------
async function expansionCfg() { return sanitizeExpansion((await gameConfig()).expansion); }
async function round3Cfg() { return sanitizeRound3((await gameConfig()).round3); }
async function dropsCfg() { const c = await gameConfig(); return sanitizeDrops(c.drops, c.round3); }
async function round4Cfg(): Promise<Round4Config> { return sanitizeRound4((await gameConfig()).round4); }
// Round-4: remember the player's device kind (chat icon) from the
// user-agent on login / bootstrap heartbeat / chat activity.
async function touchDevice(req: any, userId: string) {
  const device = deviceFromUa(req.headers?.['user-agent']);
  if (device) await run('UPDATE users SET device=? WHERE id=?', [device, userId]).catch(() => {});
  return device;
}
// Can this user receive another pokemon? Team room first, then PC
// capacity (base + shop expansions, or admin per-user override).
// Admins are never blocked (task rule).
async function receiveRoom(u: any) {
  const svc = await serviceState(u);
  const team = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [u.id]);
  const teamCount = Number(team?.c || 0);
  const isAdmin = !!Number(u.is_admin);
  return { teamCount, pcUsed: svc.pc.used, pcCapacity: svc.pc.capacity, isAdmin,
    destination: teamCount < 6 ? 'team' : 'pc',
    canReceive: teamCount < 6 || pcHasRoom(svc.pc.used, svc.pc.capacity, isAdmin) };
}
const pcFullError = (r: any) =>
  `ה־PC מלא (${r.pcUsed}/${r.pcCapacity}) והשישייה מלאה — הרחב את ה־PC בחנות או שחרר פוקימון`;
// ---------- summoning (gacha banners, see summon.ts) ----------
// Banner definitions persist as one JSON blob in game_settings
// ('summon_overrides'), same pattern as cosmetic_overrides; absent blob
// = seed defaults. Tickets/pity/history are their own tables.
async function loadSummonBanners(): Promise<SummonBanner[]> {
  const row = await one("SELECT value FROM game_settings WHERE key='summon_overrides'").catch(() => null);
  return sanitizeBanners(row ? parse(row.value, null) : null);
}
async function saveSummonBanners(banners: SummonBanner[]) {
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('summon_overrides',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify({ banners }), now()]);
}
// Pool species ids for a banner: explicit ids win; empty ids derive
// from the category (starter/pseudo base forms, legendary/mythical
// from species flags — mythicals are not in the legendary pool).
function summonPoolIds(banner: SummonBanner, all: any[]): number[] {
  const known = new Set(all.map((sp: any) => Number(sp.id)));
  const explicit = banner.speciesIds.filter(id => known.has(id));
  if (explicit.length) return explicit;
  if (banner.poolCategory === 'starter') return STARTER_BASE_IDS.filter(id => known.has(id));
  if (banner.poolCategory === 'pseudo') return PSEUDO_BASE_IDS.filter(id => known.has(id));
  if (banner.poolCategory === 'legendary')
    return all.filter((sp: any) => sp.legendary && !sp.mythical).map((sp: any) => Number(sp.id));
  if (banner.poolCategory === 'mythical')
    return all.filter((sp: any) => sp.mythical).map((sp: any) => Number(sp.id));
  return explicit;
}
async function grantSummonTickets(userId: string, bannerId: string, qty: number) {
  await run(`INSERT INTO summon_tickets (user_id,banner_id,qty) VALUES (?,?,?)
    ON CONFLICT(user_id,banner_id) DO UPDATE SET qty = summon_tickets.qty + excluded.qty`,
    [userId, bannerId, qty]);
}
const summonTicketSprite = '/sprites/items/premier-ball.png';
// Ticket drops on a wild WIN only ("kill" — catching does not drop):
// every published/active banner whose drop category matches the
// defeated species (whole evolution line) rolls independently.
async function summonTicketDrops(userId: string, opp: any) {
  const banners = (await loadSummonBanners()).filter(b => bannerActive(b, now())
    && b.ticketDropChancePct > 0 && b.ticketDropCategory !== 'none');
  if (!banners.length) return [];
  const sp = await getSpecies(opp.speciesId).catch(() => null);
  const out: any[] = [];
  for (const b of banners) {
    if (!ticketDropMatches(b, Number(opp.speciesId),
      { legendary: !!sp?.legendary, mythical: !!sp?.mythical })) continue;
    if (Math.random() * 100 >= b.ticketDropChancePct) continue;
    await grantSummonTickets(userId, b.id, 1);
    out.push({ itemId: ticketItemId(b.id), qty: 1, bannerId: b.id,
      he: `כרטיס זימון — ${b.title}`, en: `Summon Ticket (${b.id})`,
      kind: 'summon-ticket', sprite: summonTicketSprite });
  }
  return out;
}
async function clockNow() {
  const cfg = await expansionCfg();
  return gameClock(now(), cfg.clockEnabled, cfg.nightEffectsEnabled);
}
async function activeBoosts(userId: string) {
  const rows = await q('SELECT kind, expires_at FROM user_boosts WHERE user_id=? AND expires_at>?', [userId, now()]).catch(() => []);
  return rows.map((r: any) => ({ kind: r.kind, he: BOOST_HE[r.kind] || r.kind, expiresAt: Number(r.expires_at) }));
}
async function boostMult(userId: string, kind: string): Promise<number> {
  const row = await one('SELECT expires_at FROM user_boosts WHERE user_id=? AND kind=?', [userId, kind]).catch(() => null);
  const timed = row && Number(row.expires_at) > now() ? (await expansionCfg()).boostMultiplier : 1;
  // Equipped clothing adds its own small multiplier on top of timed boosts.
  const bonusKind: CosmeticBonusKind | null =
    kind === 'xp' ? 'pokemon_xp' : kind === 'money' ? 'money'
    : kind === 'luck' ? 'luck' : kind === 'friendship' ? 'friendship' : null;
  if (!bonusKind) return timed;
  const u = await one('SELECT owned_cosmetics, equipped_cosmetics FROM users WHERE id=?', [userId]).catch(() => null);
  return timed * (u ? cosmeticBonusMult(u, bonusKind) : 1);
}
async function serviceState(u: any) {
  const cfg = await expansionCfg();
  const period = await currentDailyPeriod();
  const [pcUsed, bagUsed, marketUsed, boosts] = await Promise.all([
    one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='pc'", [u.id]),
    one('SELECT COALESCE(SUM(qty),0) AS c FROM inventory WHERE user_id=? AND qty>0', [u.id]),
    one("SELECT COUNT(*) AS c FROM market_listings WHERE seller_id=? AND status='open'", [u.id]),
    activeBoosts(u.id),
  ]);
  return {
    config: cfg, boosts,
    premiumUntil: Number(u.premium_until || 0), isPremium: isPremiumUser(u),
    premiumDailyAvailable: isPremiumUser(u) && u.premium_daily_last !== period.day,
    pc: { used: Number(pcUsed?.c || 0),
      capacity: pcCapacity(cfg.pcBaseSlots, Number(u.pc_slots_extra || 0),
        u.pc_capacity_override == null ? null : Number(u.pc_capacity_override)),
      baseSlots: cfg.pcBaseSlots, extraSlots: Number(u.pc_slots_extra || 0),
      override: Number(u.pc_capacity_override ?? -1), isAdmin: !!Number(u.is_admin) },
    bag: { used: Number(bagUsed?.c || 0), capacity: cfg.bagBaseSlots + Number(u.bag_slots_extra || 0),
      // Capacity gates shop purchases; rewards/drops are never lost to
      // a full bag, so used may exceed capacity until the player sells
      // or uses items (audit N11 — documented exemption, shown in UI).
      overCapacity: Number(bagUsed?.c || 0) > cfg.bagBaseSlots + Number(u.bag_slots_extra || 0),
      rewardsExempt: true },
    market: { used: Number(marketUsed?.c || 0), capacity: cfg.marketBaseSlots + Number(u.market_slots_extra || 0) },
  };
}
// Role guards (see roles.ts): admin = everything; manager = panel minus
// critical settings; moderator = chat/forum/news moderation only, no panel.
const requireCap = (cap: Capability) => (req: any, res: any, next: any) => {
  if (!can(req.user, cap))
    return res.status(403).json({ error: cap === 'critical'
      ? 'הגדרה קריטית — רק האדמין יכול לשנות אותה' : 'אין הרשאת מנהל' });
  next();
};
const adminOnly = requireCap('critical'); // rates/drops/config/catalog/roles
const panelOnly = requireCap('panel'); // admin + manager
const moderationOnly = requireCap('moderation'); // all staff
async function adminLog(req: any, action: string, target = '', details = '') {
  await run('INSERT INTO admin_log (id,admin_id,admin_name,action,target,details,created_at) VALUES (?,?,?,?,?,?,?)',
    [uid(), req.user.id, req.user.username, action, String(target), String(details).slice(0, 500), now()]);
}
// Admin debugger: every server/client error lands in error_log with its
// cause (message + stack + endpoint + user). Never throws, never popups.
async function logError(input: any) {
  try {
    const r = normalizeError(input);
    await run(`INSERT INTO error_log (id,source,message,stack,endpoint,method,status,
      user_id,username,page,context,fingerprint,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [uid(), r.source, r.message, r.stack, r.endpoint, r.method, r.status,
        r.userId, r.username, r.page, r.context, r.fingerprint, now()]);
    // keep the table bounded
    await run(`DELETE FROM error_log WHERE id NOT IN
      (SELECT id FROM error_log ORDER BY created_at DESC LIMIT 2000)`).catch(() => {});
  } catch (e) { console.error('[error-log]', e); }
}
const reqError = (req: any, e: any, status = 500) => logError({
  source: 'server', message: e?.message || String(e), stack: e?.stack || '',
  endpoint: req?.originalUrl || req?.path || '', method: req?.method || '', status,
  userId: req?.user?.id || '', username: req?.user?.username || '',
  context: { body: req?.body, params: req?.params, query: req?.query },
});
// Unusual manager grant -> notify every admin (see grant-alert.ts).
// Called after the grant's own adminLog row, so the hourly count
// includes this grant. Admin grants never alert.
async function maybeGrantAlert(req: any, targetName: string, summary: string, ev: GrantEvent) {
  if (roleOf(req.user) !== 'manager') return;
  const cfg = await getGrantAlertConfig();
  if (!cfg.enabled) return;
  const count = Number((await one(
    `SELECT COUNT(*) AS c FROM admin_log WHERE admin_id=? AND created_at>?
     AND action IN ('grant','pokemon.grant','item.grant')`,
    [req.user.id, now() - 3600 * 1000]))?.c || 0);
  const pokemonCount = ev.pokemon ? Number((await one(
    `SELECT COUNT(*) AS c FROM admin_log WHERE admin_id=? AND created_at>?
     AND (action='pokemon.grant' OR (action='grant' AND details LIKE '%🎁%'))`,
    [req.user.id, now() - 3600 * 1000]))?.c || 0) : 0;
  const reasons = grantAlertReasons(cfg,
    { ...ev, grantsLastHour: count, pokemonGrantsLastHour: pokemonCount });
  if (!reasons.length) return;
  const body = grantAlertBody(req.user.username, targetName, summary, reasons);
  const admins = await q(
    "SELECT id FROM users WHERE role='admin' OR is_admin=1");
  for (const a of admins)
    if (a.id !== req.user.id) await notify(a.id, body, 'admin');
  await adminLog(req, 'grant.alert', targetName, reasons.join(' · '));
}
// VIP = admin (e.g. Melody) or a veteran trainer (level 10+, same bar as
// the VIP chat tag). Gates the premium field zone.
export const isPremiumUser = (u: any) => Number(u?.premium_until || 0) > now();
export const isVipUser = (u: any) => !!Number(u?.is_admin) || Number(u?.level || 0) >= 10 || isPremiumUser(u);
// Character snapshot / profile picture are served by URL (below), never
// inlined as base64 into bootstrap/chat/forum payloads — one 1.4MB
// snapshot used to inflate every chat response for every player (N4).
// The ?v= hash makes the URL change exactly when the image changes.
export const userImageUrl = (userId: string, kind: string, data: string) =>
  data && data.startsWith('data:')
    ? `/api/users/${encodeURIComponent(userId)}/image/${kind}?v=${crypto.createHash('sha1').update(data).digest('hex').slice(0, 12)}`
    : (data || '');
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
  isAdmin: roleOf(u) === 'admin', role: roleOf(u), isVip: isVipUser(u), avatar: u.trainer_avatar || '',
  premiumUntil: Number(u.premium_until || 0), isPremium: isPremiumUser(u),
  mutedUntil: Number(u.muted_until || 0),
  profilePic: userImageUrl(u.id, 'profile', u.profile_pic || ''), profileBg: u.profile_bg || 'sky',
  profileFrame: u.profile_frame || 'classic', ownedFrames: parse(u.owned_frames, []),
  gender: u.gender === 'female' || u.gender === 'male' ? u.gender : (isCosmeticBase(u.cosmetic_base) ? u.cosmetic_base : 'male'),
  cosmeticBase: isCosmeticBase(u.cosmetic_base) ? u.cosmetic_base : (u.gender === 'female' ? 'female' : 'male'),
  equippedCosmetics: equippedCosmetics(u), cosmeticSnapshot: userImageUrl(u.id, 'snapshot', u.cosmetic_snapshot || ''),
  status: u.profile_status || '', bio: u.bio || '',
  privacyTeam: !!Number(u.privacy_team), privacyStats: !!Number(u.privacy_stats),
  featuredSpecies: Number(u.featured_species || 0), lastSeen: Number(u.last_seen || 0),
  title: u.title || '', privacyOnline: !!Number(u.privacy_online),
  settings: sanitizeSettings(parse(u.settings, {})),
  tutorialDone: Number(u.tutorial_done ?? 1) === 1,
  tutorialStep: Math.max(0, Number(u.tutorial_step || 0)),
  tutorialFreeSummon: Number(u.tutorial_free_summon || 0) === 1,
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
    q(`SELECT u.id, u.username, u.trainer_name, u.level, u.trainer_avatar, u.cosmetic_base, u.equipped_cosmetics, u.cosmetic_snapshot, u.profile_pic, u.profile_frame, u.last_seen
       FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.following_id=? ORDER BY f.created_at DESC LIMIT 100`, [target.id]),
    q(`SELECT u.id, u.username, u.trainer_name, u.level, u.trainer_avatar, u.cosmetic_base, u.equipped_cosmetics, u.cosmetic_snapshot, u.profile_pic, u.profile_frame, u.last_seen
       FROM follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=? ORDER BY f.created_at DESC LIMIT 100`, [target.id]),
    one('SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?', [viewer.id, target.id]),
    one('SELECT COUNT(DISTINCT species_id) AS c FROM pokemon_instances WHERE user_id=?', [target.id]),
    one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=?', [target.id]),
    one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND shiny=1', [target.id]),
  ]);
  const mini = (r: any) => ({ id: r.id, username: r.username, trainerName: r.trainer_name, level: r.level,
    avatar: r.trainer_avatar || '', cosmeticBase: r.cosmetic_base || 'male', equippedCosmetics: parse(r.equipped_cosmetics, {}), cosmeticSnapshot: userImageUrl(r.id, 'snapshot', r.cosmetic_snapshot || ''), profilePic: userImageUrl(r.id, 'profile', r.profile_pic || ''), profileFrame: r.profile_frame || 'classic',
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
    online: (self || !Number(target.privacy_online))
      && Number(target.last_seen || 0) > now() - 10 * 60 * 1000,
    frames: PROFILE_FRAMES, backgrounds: PROFILE_BGS,
  };
}
const wrap = (fn: any) => (req: any, res: any) => fn(req, res).catch((e: any) => {
  console.error(e); reqError(req, e); // full detail: server log + admin debugger
  if (!res.headersSent) {
    const pub = publicError(e); // generic 500: no SQL/stack/paths to clients
    res.status(pub.status).json({ error: pub.error });
  }
});
async function inventory(userId: string) {
  const rows = await q('SELECT * FROM inventory WHERE user_id=? AND qty>0', [userId]);
  const items = await getItems();
  // Fixed catalog slots: DB row order shuffles on UPDATE in Postgres,
  // which made balls/items swap places after every use in battle.
  return sortByCatalog(
    rows.map(r => ({ itemId: r.item_id, qty: r.qty, ...(items[r.item_id] || { he: r.item_id, kind: 'food', desc: '', icon: '🎒' }) })),
    Object.keys(items));
}
// Legacy duplicate stacks (audit N10): 'juice' IS lemonade and 'berry'
// IS oran-berry. Every grant/take/count canonicalizes to one stack;
// existing rows are merged once by the DB migration (quantities kept).
export const LEGACY_ITEM_ALIAS: Record<string, string> = {
  juice: 'lemonade', berry: 'oran-berry' };
export const canonicalItemId = (id: string) => LEGACY_ITEM_ALIAS[id] || id;
async function giveItem(userId: string, itemIdIn: string, qty: number) {
  const itemId = canonicalItemId(itemIdIn);
  const q = Math.floor(Number(qty) || 0);
  if (q <= 0) return;
  await run(`INSERT INTO inventory (user_id,item_id,qty) VALUES (?,?,?)
    ON CONFLICT(user_id,item_id) DO UPDATE SET qty = inventory.qty + excluded.qty`, [userId, itemId, q]);
}
// Atomic conditional take: one statement, succeeds only when the stack
// really holds qty — parallel duplicates can never drive qty negative
// or both succeed on the last item (audit N1).
async function takeItem(userId: string, itemIdIn: string, qty = 1): Promise<boolean> {
  const itemId = canonicalItemId(itemIdIn);
  const q = Math.floor(Number(qty) || 0);
  if (q <= 0) return false;
  const rows = await run(
    `UPDATE inventory SET qty = qty - ? WHERE user_id=? AND item_id=? AND qty >= ?
     RETURNING qty`, [q, userId, itemId, q]);
  return !!rows?.length;
}
// Idempotency for money endpoints: client sends a per-intent key; the
// first SUCCESS response is stored and replayed verbatim for any
// duplicate (double-click, retry after timeout, parallel resend).
// Failures are not stored, so a corrected retry still works.
const idempotencyKeyOf = (req: any) => {
  const k = String(req.body?.idempotencyKey || req.headers?.['idempotency-key'] || '');
  return /^[A-Za-z0-9_-]{8,80}$/.test(k) ? k : '';
};
async function idempotentReplay(req: any, endpoint: string): Promise<any | null> {
  const key = idempotencyKeyOf(req);
  if (!key) return null;
  const row = await one(
    'SELECT response FROM idempotency_keys WHERE user_id=? AND endpoint=? AND key=?',
    [req.user.id, endpoint, key]).catch(() => null);
  if (!row?.response) return null;
  try { return { ...parse(row.response, {}), idempotentReplay: true }; }
  catch { return null; }
}
async function idempotentStore(req: any, endpoint: string, payload: any) {
  const key = idempotencyKeyOf(req);
  if (!key) return;
  await run(`INSERT INTO idempotency_keys (user_id,endpoint,key,response,created_at)
      VALUES (?,?,?,?,?) ON CONFLICT(user_id,endpoint,key) DO NOTHING`,
    [req.user.id, endpoint, key, JSON.stringify(payload), now()]).catch(() => {});
  // Bounded growth: keys older than 7 days can never be a live retry.
  if (Math.random() < 0.02)
    await run('DELETE FROM idempotency_keys WHERE created_at<?',
      [now() - 7 * 24 * 3600 * 1000]).catch(() => {});
}
async function itemQty(userId: string, itemIdIn: string): Promise<number> {
  const itemId = canonicalItemId(itemIdIn);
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

app.get('/api/auth/config', (_req: any, res: any) => {
  const mode = emailVerificationMode(process.env);
  res.json({ emailVerificationRequired: mode.required,
    emailConfigured: mode.smtp.configured || devLogTokens(),
    passwordResetAvailable: mode.smtp.configured || devLogTokens(),
    totpAvailable: true });
});
// Trainer display name: capped at 30, markup/control chars stripped,
// banned words censored — same bar everywhere it can be set (audit N7).
async function cleanTrainerName(raw: any, fallback: string): Promise<string> {
  const stripped = String(raw ?? '').normalize('NFC')
    .replace(/[<>\u0000-\u001f\u007f]/g, '').trim().slice(0, 30);
  const { body } = censorText(stripped, await bannedWords());
  return body.trim() || fallback;
}
app.post('/api/auth/register', authLimiter, wrap(async (req: any, res: any) => {
  const { username, password, trainerName } = req.body || {};
  const gender = req.body?.gender === 'female' ? 'female' : req.body?.gender === 'male' ? 'male' : '';
  const email = normalizeEmail(req.body?.email);
  const mode = emailVerificationMode(process.env);
  if (mode.misconfigured) return emailNotConfigured(res);
  if (!gender) return res.status(400).json({ error: 'בחרו גבר או אישה' });
  if (!/^[a-zA-Z0-9_\u05D0-\u05EA]{3,20}$/.test(username || '')) return res.status(400).json({ error: 'שם משתמש: 3–20 אותיות עברית/אנגלית, מספרים וקו תחתון' });
  const passwordError = validateNewPassword(password);
  if (passwordError) return res.status(400).json({ error: passwordError });
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'כתובת אימייל לא תקינה' });
  if (mode.required && !email)
    return res.status(400).json({ error: 'נדרשת כתובת אימייל — נשלח אליה קישור אימות' });
  const exists = await one('SELECT id FROM users WHERE lower(username)=lower(?)', [username]);
  if (exists) return res.status(409).json({ error: 'שם המשתמש תפוס' });
  if (email && await one('SELECT id FROM users WHERE lower(email)=?', [email]))
    return res.status(409).json({ error: 'לא ניתן להירשם עם הפרטים האלה' });
  const id = uid();
  const cleanName = await cleanTrainerName(trainerName, username);
  const grantAdmin = await bootstrapAdminGrantAllowed(username);
  try {
    await run(`INSERT INTO users (id,username,password_hash,trainer_name,created_at,last_seen,is_admin,role,daily_last,wheel_last,winter_last,gender,cosmetic_base,email,email_verified,tutorial_done) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, username, await bcrypt.hash(password, 10), cleanName, now(), now(),
       grantAdmin ? 1 : 0, grantAdmin ? 'admin' : '', '', '', '', gender, gender,
       email, email ? 0 : 1, 0]);
  } catch (e: any) {
    if (/unique|duplicate/i.test(String(e?.message || e)))
      return res.status(409).json({ error: 'לא ניתן להירשם עם הפרטים האלה' });
    throw e;
  }
  for (const [item, qty] of [['poke-ball', 10], ['potion', 5], ['oran-berry', 3]] as any) await giveItem(id, item, qty);
  await systemChat(`🎉 ${gender === 'female' ? 'מאמנת חדשה הצטרפה' : 'מאמן חדש הצטרף'} לעולם: ${cleanName}!`);
  await touchDevice(req, id);
  let verificationSent = false;
  if (email) {
    try {
      verificationSent = (await deliverAuthEmail(
        { id, username, email }, 'verify_email')) !== 'not-configured';
    } catch (e: any) {
      console.error('[auth] verification mail failed:', e?.message || e);
      if (mode.required) return res.status(502).json({ code: 'email_send_failed',
        verificationRequired: true, email,
        error: 'החשבון נוצר אך שליחת מייל האימות נכשלה — נסו "שלח שוב" בעוד רגע' });
    }
  }
  if (mode.required)
    return res.status(201).json({ verificationRequired: true, email, verificationSent });
  setSessionCookie(res, id, 0);
  res.json({ user: publicUser(await one('SELECT * FROM users WHERE id=?', [id])),
    needsStarter: true, emailVerificationSent: verificationSent });
}));
app.post('/api/auth/login', authLimiter, wrap(async (req: any, res: any) => {
  const { username, password } = req.body || {};
  const user = await one('SELECT * FROM users WHERE lower(username)=lower(?)', [username || '']);
  // Compare against a dummy hash for unknown users so timing does not
  // reveal whether the username exists.
  const passwordOk = await bcrypt.compare(String(password || '').slice(0, 256),
    user?.password_hash || DUMMY_PASSWORD_HASH);
  if (!user || !passwordOk)
    return res.status(401).json({ error: 'שם משתמש או סיסמה שגויים' });
  if (Number(user.banned)) return res.status(403).json({ error: 'החשבון חסום. פנה למנהל המשחק.' });
  const mode = emailVerificationMode(process.env);
  if (mode.required && user.email && !Number(user.email_verified))
    return res.status(403).json({ code: 'email_verification_required', email: user.email,
      error: 'יש לאמת את כתובת האימייל לפני ההתחברות — בדקו את תיבת הדואר' });
  if (Number(user.totp_enabled)) {
    const code = req.body?.totpCode || req.body?.recoveryCode;
    if (!code) return res.status(401).json({ code: 'totp_required',
      error: 'נדרש קוד אימות דו־שלבי' });
    if (!(await totpAccepted(user, code)))
      return res.status(401).json({ code: 'totp_invalid',
        error: 'קוד האימות שגוי או שפג תוקפו' });
  }
  await run('UPDATE users SET last_seen=? WHERE id=?', [now(), user.id]);
  await touchDevice(req, user.id);
  setSessionCookie(res, user.id, Number(user.token_version || 0));
  const team = await userPokemon(user.id, 'team');
  res.json({ user: publicUser(user), needsStarter: team.length === 0 });
}));
app.post('/api/auth/logout', wrap(async (req: any, res: any) => {
  // Revoke server-side, not just the cookie: bump token_version so a copied
  // session token stops working. This signs the account out everywhere.
  // Only a currently-valid token may trigger the bump.
  const session = verifyToken(cookies(req).session || '');
  if (session)
    await run(`UPDATE users SET token_version=COALESCE(token_version,0)+1
      WHERE id=? AND COALESCE(token_version,0)=?`, [session.sub, session.tv]);
  res.clearCookie('session', { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: '/' });
  res.json({ ok: true });
}));

// Enumeration-safe: the response is identical whether or not the address
// belongs to an account. Only the not-configured case is reported, since
// that reveals server configuration, not account existence.
const GENERIC_MAIL_RESPONSE = { ok: true,
  message: 'אם קיים חשבון עם כתובת זו, נשלח אליה אימייל' };
app.post('/api/auth/verify-email', emailLimiter, wrap(async (req: any, res: any) => {
  const userId = await consumeAuthToken(req.body?.token, 'verify_email');
  if (!userId) return res.status(400).json({ code: 'invalid_token',
    error: 'קישור האימות לא תקף או שפג תוקפו — בקשו קישור חדש' });
  await run('UPDATE users SET email_verified=1 WHERE id=?', [userId]);
  await run("DELETE FROM auth_tokens WHERE user_id=? AND purpose='verify_email'", [userId]);
  // Auto-login: the explicit verify click proves mailbox ownership, so
  // drop the player straight into the game. Banned accounts get no session.
  const user = await one('SELECT token_version, banned FROM users WHERE id=?', [userId]);
  if (user && !Number(user.banned))
    setSessionCookie(res, userId, Number(user.token_version || 0));
  res.json({ ok: true });
}));
app.post('/api/auth/resend-verification', emailLimiter, wrap(async (req: any, res: any) => {
  const mode = emailVerificationMode(process.env);
  if (!mode.smtp.configured && !devLogTokens()) return emailNotConfigured(res);
  const email = normalizeEmail(req.body?.email);
  if (isValidEmail(email)) {
    const user = await one('SELECT * FROM users WHERE lower(email)=?', [email]);
    if (user && !Number(user.email_verified) && !Number(user.banned))
      await deliverAuthEmail(user, 'verify_email')
        .catch((e: any) => console.error('[auth] resend verification failed:', e?.message || e));
  }
  res.json(GENERIC_MAIL_RESPONSE);
}));
app.post('/api/auth/forgot-password', emailLimiter, wrap(async (req: any, res: any) => {
  const mode = emailVerificationMode(process.env);
  if (!mode.smtp.configured && !devLogTokens()) return emailNotConfigured(res);
  const email = normalizeEmail(req.body?.email);
  if (isValidEmail(email)) {
    const user = await one('SELECT * FROM users WHERE lower(email)=?', [email]);
    // Reset mail goes only to a verified address: an unverified address may
    // belong to someone else and must not become an account-takeover path.
    if (user && Number(user.email_verified) && !Number(user.banned))
      await deliverAuthEmail(user, 'reset_password')
        .catch((e: any) => console.error('[auth] reset mail failed:', e?.message || e));
  }
  res.json(GENERIC_MAIL_RESPONSE);
}));
app.post('/api/auth/reset-password', emailLimiter, wrap(async (req: any, res: any) => {
  const newPassword = String(req.body?.newPassword || '');
  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return res.status(400).json({ error: passwordError });
  const userId = await consumeAuthToken(req.body?.token, 'reset_password');
  if (!userId) return res.status(400).json({ code: 'invalid_token',
    error: 'קישור האיפוס לא תקף או שפג תוקפו — בקשו קישור חדש' });
  // Bump token_version: every existing session is revoked. TOTP stays
  // enabled — a password reset alone must not strip the second factor.
  await tx(async () => {
    await run(`UPDATE users SET password_hash=?,
      token_version=COALESCE(token_version,0)+1 WHERE id=?`,
      [await bcrypt.hash(newPassword, 10), userId]);
    await run('DELETE FROM auth_tokens WHERE user_id=?', [userId]);
  });
  res.clearCookie('session', { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: '/' });
  res.json({ ok: true });
}));

// ---- logged-in account security (settings panel) ----
app.get('/api/auth/security', auth, wrap(async (req: any, res: any) => {
  const mode = emailVerificationMode(process.env);
  res.json({ email: req.user.email || '',
    emailVerified: !!Number(req.user.email_verified),
    emailConfigured: mode.smtp.configured || devLogTokens(),
    emailVerificationRequired: mode.required,
    totpEnabled: !!Number(req.user.totp_enabled) });
}));
app.post('/api/auth/email', auth, emailLimiter, wrap(async (req: any, res: any) => {
  const email = normalizeEmail(req.body?.email);
  if (!isValidEmail(email)) return res.status(400).json({ error: 'כתובת אימייל לא תקינה' });
  if (!(await bcrypt.compare(String(req.body?.password || ''), req.user.password_hash)))
    return res.status(401).json({ error: 'הסיסמה שגויה' });
  if (email === normalizeEmail(req.user.email) && Number(req.user.email_verified))
    return res.status(400).json({ error: 'זו כבר כתובת האימייל המאומתת שלך' });
  const taken = await one('SELECT id FROM users WHERE lower(email)=? AND id<>?',
    [email, req.user.id]);
  if (taken) return res.status(409).json({ error: 'לא ניתן להשתמש בכתובת זו' });
  try {
    await run('UPDATE users SET email=?, email_verified=0 WHERE id=?', [email, req.user.id]);
  } catch (e: any) {
    if (/unique|duplicate/i.test(String(e?.message || e)))
      return res.status(409).json({ error: 'לא ניתן להשתמש בכתובת זו' });
    throw e;
  }
  let sent = 'not-configured';
  try { sent = await deliverAuthEmail({ ...req.user, email }, 'verify_email'); }
  catch (e: any) {
    console.error('[auth] verification mail failed:', e?.message || e);
    return res.status(502).json({ code: 'email_send_failed', email, emailVerified: false,
      error: 'הכתובת נשמרה אך שליחת מייל האימות נכשלה — נסו לשלוח שוב' });
  }
  res.json({ ok: true, email, emailVerified: false,
    verificationSent: sent !== 'not-configured',
    emailNotConfigured: sent === 'not-configured' });
}));
app.post('/api/auth/email/resend', auth, emailLimiter, wrap(async (req: any, res: any) => {
  if (!req.user.email) return res.status(400).json({ error: 'לא הוגדרה כתובת אימייל' });
  if (Number(req.user.email_verified)) return res.json({ ok: true, emailVerified: true });
  const sent = await deliverAuthEmail(req.user, 'verify_email').catch((e: any) => {
    console.error('[auth] resend verification failed:', e?.message || e); return 'failed';
  });
  if (sent === 'not-configured') return emailNotConfigured(res);
  if (sent === 'failed') return res.status(502).json({ code: 'email_send_failed',
    error: 'שליחת מייל האימות נכשלה — נסו שוב בעוד רגע' });
  res.json({ ok: true, verificationSent: true });
}));
app.post('/api/auth/2fa/setup', auth, authLimiter, wrap(async (req: any, res: any) => {
  if (Number(req.user.totp_enabled))
    return res.status(409).json({ error: 'אימות דו־שלבי כבר מופעל' });
  if (!(await bcrypt.compare(String(req.body?.password || ''), req.user.password_hash)))
    return res.status(401).json({ error: 'הסיסמה שגויה' });
  const secret = generateTotpSecret();
  await run('UPDATE users SET totp_pending_enc=? WHERE id=?',
    [encryptSecret(secret, AUTH_KEY), req.user.id]);
  res.json({ secret, otpauthUrl: totpOtpauthUrl(secret, req.user.username) });
}));
app.post('/api/auth/2fa/enable', auth, authLimiter, wrap(async (req: any, res: any) => {
  if (Number(req.user.totp_enabled))
    return res.status(409).json({ error: 'אימות דו־שלבי כבר מופעל' });
  if (!req.user.totp_pending_enc)
    return res.status(400).json({ error: 'יש להתחיל הגדרת אימות דו־שלבי תחילה' });
  let secret: string;
  try { secret = decryptSecret(req.user.totp_pending_enc, AUTH_KEY); }
  catch { return res.status(400).json({ error: 'ההגדרה פגה — התחילו מחדש' }); }
  const counter = verifyTotp(secret, req.body?.code, now(), -1);
  if (counter < 0) return res.status(401).json({ code: 'totp_invalid',
    error: 'קוד האימות שגוי — בדקו את השעה במכשיר ונסו שוב' });
  const recoveryCodes = generateRecoveryCodes();
  await run(`UPDATE users SET totp_secret_enc=totp_pending_enc, totp_pending_enc='',
    totp_enabled=1, totp_last_counter=?, totp_recovery_hashes=?,
    token_version=COALESCE(token_version,0)+1 WHERE id=?`,
    [counter, JSON.stringify(recoveryCodes.map(hashRecoveryCode)), req.user.id]);
  const fresh = await one('SELECT token_version FROM users WHERE id=?', [req.user.id]);
  setSessionCookie(res, req.user.id, Number(fresh.token_version || 0));
  res.json({ ok: true, totpEnabled: true, recoveryCodes });
}));
app.post('/api/auth/2fa/disable', auth, authLimiter, wrap(async (req: any, res: any) => {
  if (!Number(req.user.totp_enabled))
    return res.status(400).json({ error: 'אימות דו־שלבי אינו מופעל' });
  if (!(await bcrypt.compare(String(req.body?.password || ''), req.user.password_hash)))
    return res.status(401).json({ error: 'הסיסמה שגויה' });
  if (!(await totpAccepted(req.user, req.body?.code)))
    return res.status(401).json({ code: 'totp_invalid', error: 'קוד האימות שגוי' });
  await run(`UPDATE users SET totp_secret_enc='', totp_pending_enc='',
    totp_enabled=0, totp_last_counter=-1, totp_recovery_hashes='[]',
    token_version=COALESCE(token_version,0)+1 WHERE id=?`, [req.user.id]);
  const fresh = await one('SELECT token_version FROM users WHERE id=?', [req.user.id]);
  setSessionCookie(res, req.user.id, Number(fresh.token_version || 0));
  res.json({ ok: true, totpEnabled: false });
}));

app.get('/api/users/:id/image/:kind', auth, wrap(async (req: any, res: any) => {
  const kind = req.params.kind;
  if (kind !== 'snapshot' && kind !== 'profile')
    return res.status(404).json({ error: 'לא נמצא' });
  const col = kind === 'snapshot' ? 'cosmetic_snapshot' : 'profile_pic';
  const row = await one(`SELECT ${col} AS img FROM users WHERE id=?`, [req.params.id]);
  const img = String(row?.img || '');
  const m = img.match(/^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(404).json({ error: 'אין תמונה' });
  const etag = '"' + crypto.createHash('sha1').update(img).digest('hex') + '"';
  res.setHeader('ETag', etag);
  // Versioned URL (?v=hash): safe to cache hard; unversioned revalidates.
  res.setHeader('Cache-Control', req.query.v
    ? 'private, max-age=31536000, immutable' : 'private, max-age=300');
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  res.setHeader('Content-Type', `image/${m[1]}`);
  res.send(Buffer.from(m[2], 'base64'));
}));
// ETag revalidation for heavy catalog GETs (audit N5): unchanged
// payloads answer 304 instead of re-sending hundreds of KB. Per-user
// payloads are still computed, but the wire cost drops to ~0 on hits.
const ETAG_PATHS = new Set(['/api/cosmetics', '/api/guide', '/api/collections',
  '/api/shop', '/api/summon', '/api/leaderboard', '/api/species']);
app.use((req: any, res: any, next: any) => {
  if (req.method !== 'GET' || !ETAG_PATHS.has(req.path)) return next();
  // (status guard inside: errors never 304)
  const origJson = res.json.bind(res);
  res.json = (body: any) => {
    try {
      const text = JSON.stringify(body);
      const etag = '"' + crypto.createHash('sha1').update(text).digest('hex') + '"';
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'private, no-cache');
      if (res.statusCode === 200 && req.headers['if-none-match'] === etag) return res.status(304).end();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.send(text);
    } catch { return origJson(body); }
  };
  next();
});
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
  await touchDevice(req, u.id);
  const period = await currentDailyPeriod();
  const clock = await clockNow();
  // Weather is per zone + game-clock phase; the home weather is the home
  // meadow's (zoneId says so), and each zone carries its own weatherInfo
  // whose bonusType is exactly what a battle there will apply.
  const zoneWeather = (z: any) => dailyWeather(z.id, period.day, clock);
  // lite=1: refresh without static catalogs (items/trainers/quests/
  // gyms/leagues/starters/characters/zones) — the client merges over
  // its previous full bootstrap. Full payload stays the default.
  const lite = String(req.query.lite || '') === '1';
  const payload: any = {
    user: publicUser(u), team, pcCount: pc.length, inventory: inv,
    dailyReset: period,
    notifications: notifs, unreadMessages: Number((await one('SELECT COUNT(*) AS c FROM messages WHERE to_user=? AND read=0', [u.id]))?.c || 0),
    speciesTotal: allSp.length, speciesSynced: Number(synced?.c || 0),
    recentCatches,
    online: Math.max(1, Number(online?.c || 1)),
    starters: STARTERS, zones: ZONES.map(z => ({ ...z,
        // `weather` stays the bonus-type string it always was, but now it
        // is today's actual bonus for this zone/phase, not a static label
        // that contradicted the displayed daily weather.
        weather: zoneWeather(z).bonusType, weatherInfo: zoneWeather(z),
        vipOnly: !!z.premium, examples: (z.premium
        ? allSp.filter((sp: any) => speciesInRegion(sp, u.region) && sp.wild !== false).sort((a: any, b: any) => b.bst - a.bst)
        : allSp.filter((sp: any) => speciesInRegion(sp, u.region)
            && (speciesInZone(sp, z) || legendaryInZone(sp, z))).sort((a: any, b: any) => a.bst - b.bst))
        .slice(0, 6).map((sp: any) => ({ id: sp.id, name: sp.name, hebrew: sp.hebrew, sprite: sp.sprite })) })), items: await getItems(), characters: (await getCharacters()).filter(c => c.active), gyms: ALL_GYMS, league: LEAGUE, leagues: LEAGUES,
    regions: REGION_DEFS.map(r => ({ ...r, badges: badgesOfRegion(parse(u.badges, []), r.id),
      current: (u.region || 'Kanto') === r.id })),
    clock, services: await serviceState(u), cosmetics: { ...cosmeticsPayload(u, await cosmeticUnlockStats(u.id)), snapshot: userImageUrl(u.id, 'snapshot', u.cosmetic_snapshot || '') }, genderChangeGold: (await gameConfig()).profile.genderChangeGold,
    round2: sanitizeRound2((await gameConfig()).round2),
    round3: await round3Cfg(), evTrain: (await gameConfig()).evTrain,
    round4: await round4Cfg(),
    guild: await myGuildMini(u.id).catch(() => null),
    pvpInvitesPending: Number((await one(
      "SELECT COUNT(*) AS c FROM pvp_invites WHERE to_user=? AND status='pending' AND expires_at>?", [u.id, now()]).catch(() => null))?.c || 0),
    forumUnread: forumUnreadCount(await q(`SELECT t.user_id, t.created_at, t.last_post_at,
        (SELECT last_read_at FROM forum_reads r WHERE r.thread_id=t.id AND r.user_id=?) AS read_at
        FROM forum_threads t ORDER BY t.created_at DESC LIMIT 200`, [u.id]).catch(() => []), u.id),
    guildPending: Number((await one(`SELECT COUNT(*) AS c FROM guild_requests r
        WHERE r.status='pending' AND (r.user_id=?
          OR r.guild_id IN (SELECT guild_id FROM guild_members
            WHERE user_id=? AND role IN ('leader','officer')))`, [u.id, u.id])
      .catch(() => null))?.c || 0),
    dailyBoard: await (async () => { const c = await gameConfig();
      return dailyBoard(u.daily_streak, u.daily_last !== period.day, c.dailyBase, c.dailyStep); })(),
    onboarding: await onboardingState(u),
    achievementsReady: (await achievementsState(u)).filter((a: any) => a.done && !a.claimed).length,
    trainers: TRAINERS, quests: QUESTS,
    fieldLevels: fieldLevelInfo(await gameConfig(), u.level),
    dailyAvailable: dailyClaimAvailable(u.daily_last, period.day), wheelAvailable: dailyClaimAvailable(u.wheel_last, period.day),
    winterAvailable: u.winter_last !== period.day,
    weather: dailyWeather(undefined, period.day, clock), serverTime: now(),
    fieldBattles: await fieldBattleStats(u.id),
    battleCosts: await battleCosts(),
    luck: await luckState(u.id),
    caughtCount: Number((await one('SELECT COUNT(DISTINCT species_id) AS c FROM pokemon_instances WHERE user_id=?', [u.id]))?.c || 0),
    totalPokemon: Number((await one('SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=?', [u.id]))?.c || 0),
  };
  if (lite) {
    for (const k of ['starters', 'zones', 'items', 'characters', 'gyms',
      'league', 'leagues', 'trainers', 'quests']) delete payload[k];
    // Cosmetics catalog/art is ~1.5MB live; lite keeps only the
    // per-user dynamic state, client merges over the full catalog.
    if (payload.cosmetics) {
      const c = payload.cosmetics;
      payload.cosmetics = { base: c.base, gender: c.gender, owned: c.owned,
        equipped: c.equipped, snapshot: c.snapshot, bonuses: c.bonuses,
        capPct: c.capPct, unlockStats: c.unlockStats };
    }
  }
  res.json(payload);
}));

// Global quick search (round 5): species, items, gyms, regions, players.
// Pages are matched client-side from the nav; everything data-backed is here.
app.get('/api/search', auth, wrap(async (req: any, res: any) => {
  const query = String(req.query.q || '').trim().slice(0, 60);
  if (query.length < 2) return res.json({ query, species: [], items: [], gyms: [], regions: [], players: [] });
  const [idx, items, playerRows] = await Promise.all([
    getSpeciesIndex(), getItems(),
    q(`SELECT username, trainer_name, level, last_seen FROM users
       WHERE username LIKE ? OR trainer_name LIKE ? ORDER BY last_seen DESC LIMIT 40`,
      [`%${query}%`, `%${query}%`]).catch(() => []),
  ]);
  res.json({
    query,
    species: rankSearch(query, idx.baseList,
      (sp: any) => [sp.name, sp.hebrew, String(sp.id)], 8)
      .map((sp: any) => ({ id: sp.id, name: sp.name, hebrew: sp.hebrew,
        sprite: sp.sprite, types: sp.types, bst: sp.bst, generation: sp.generation })),
    items: rankSearch(query, Object.values(items).filter((i: any) => i.active !== false && !i.hidden),
      (i: any) => [i.he, i.en, i.id], 6)
      .map((i: any) => ({ id: i.id, he: i.he, en: i.en, sprite: i.sprite,
        price: i.price, gold: i.gold || 0, category: i.category })),
    gyms: rankSearch(query, ALL_GYMS,
      (g: any) => [g.leader, g.en, g.he, g.badge, g.badgeEn, g.region, 'מכון gym', regionDef(g.region).he], 6)
      .map((g: any) => ({ id: g.id, leader: g.leader, he: g.he,
        badge: g.badge, region: g.region, type: g.type })),
    regions: rankSearch(query, REGION_DEFS,
      (r: any) => [r.id, r.he, r.landmark, 'מחוז טיסה region flight'], 4)
      .map((r: any) => ({ id: r.id, he: r.he, landmark: r.landmark, color: r.color })),
    players: rankSearch(query, playerRows,
      (u: any) => [u.username, u.trainer_name], 6)
      .map((u: any) => ({ username: u.username, trainerName: u.trainer_name,
        level: u.level, online: Number(u.last_seen || 0) > now() - 10 * 60 * 1000 })),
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
const formSprite = (id: number) => `/sprites/pokemon/${id}.png`;
const formArtwork = (id: number) => `/sprites/pokemon/other/official-artwork/${id}.png`;
// Move details from the FULL canonical catalog (audit N8): a pokemon's
// known moves may come from TM/move-master/egg and be absent from its
// level learnset — detail screens must not fall back to "status".
app.get('/api/moves', auth, wrap(async (req: any, res: any) => {
  const names = [...new Set(String(req.query.names || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(s => /^[a-z0-9-]{2,40}$/.test(s)))]
    .slice(0, 20);
  const moves = await Promise.all(names.map(async name =>
    ({ move: name, ...(await moveDef(name)) })));
  res.json({ moves });
}));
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
  if (search) {
    const needle = String(search).toLowerCase().replace(/\s+/g, '-');
    // Search also matches a move the species can learn (level/TM):
    // "Wild Charge" finds its learners instead of total:0 (audit N8).
    const byId = new Map(idx.all.map((s: any) => [s.id, s]));
    list = list.filter((s: any) => s.name.includes(needle) || s.hebrew.includes(search)
      || String(s.id) === search || String(s.baseId || '') === search
      || (byId.get(s.baseId || s.id)?.learnset || []).some((l: any) => l.move === needle)
      || (byId.get(s.baseId || s.id)?.tmMoves || []).includes(needle));
  }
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
  if (!baseSp || (baseSp.active === false && !can(req.user, 'panel'))) return res.status(404).json({ error: 'לא נמצא' });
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
  // Topological order by evolution depth (audit N18): Pichu before
  // Pikachu before Raichu, branches side by side — never by species id.
  const chainDepth = new Map<number, number>();
  const depthOf = (id: number, seen = new Set<number>()): number => {
    if (chainDepth.has(id)) return chainDepth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const parents = all.filter((s: any) => chainIds.has(s.id)
      && (s.evolutions || []).some((e: any) => e.to === id));
    const d = parents.length ? Math.max(...parents.map((s: any) => depthOf(s.id, seen) + 1)) : 0;
    chainDepth.set(id, d); return d;
  };
  const chain = all.filter((s: any) => chainIds.has(s.id))
    .sort((a: any, b: any) => depthOf(a.id) - depthOf(b.id) || a.id - b.id);
  const moves = await Promise.all(sp.learnset
    .map(async (l: any) => ({ ...l, ...(await getMove(l.move)) })));
  // ---- guide page data, computed from the real mechanics ----
  const baseId = sp.baseId || sp.id;
  const rates = await getRates();
  const fl = fieldLevelInfo(await gameConfig(), req.user.level);
  const badges = parse(req.user.badges, []).length;
  const obtain = buildObtain(sp, all, rates,
    { region: req.user.region || 'Kanto', level: req.user.level, badges, vip: isVipUser(req.user) }, fl, sp.form || '');
  const items = await getItems();
  const balls = Object.values(items).filter((i: any) => i.kind === 'ball' && i.active !== false && !i.hidden)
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
    await tx(async () => {
      await run('INSERT INTO collection_claims (user_id,collection_id,reward,claimed_at) VALUES (?,?,?,?)',
        [req.user.id, col.id, col.reward, now()]);
      await addCurrency(req.user.id, 'gold', col.reward);
    });
  } catch (e: any) {
    if (/unique|duplicate|constraint/i.test(String(e?.message || e)))
      return res.status(409).json({ error: 'הפרס כבר נאסף' });
    throw e;
  }
  await notify(req.user.id, `📖 השלמת את האוסף "${col.title}" וקיבלת ${col.reward} זהב!`, 'achievements');
  const user = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, reward: col.reward, gold: user.gold, collection: col.id });
}));

// ---------- team / pc / care ----------
app.get('/api/pokemon', auth, wrap(async (req: any, res: any) => {
  const svc = await serviceState(req.user);
  res.json({ team: await userPokemon(req.user.id, 'team'),
    pc: await userPokemon(req.user.id, 'pc'), pcCapacity: svc.pc });
}));
// Reorder the six: slot 0 is the lead. Must name exactly the current team.
app.post('/api/pokemon/team-order', auth, wrap(async (req: any, res: any) => {
  const rows = await q("SELECT id FROM pokemon_instances WHERE user_id=? AND location='team' ORDER BY slot, caught_at",
    [req.user.id]);
  const v = validateTeamOrder(rows.map((r: any) => r.id), req.body?.ids);
  if (!v.ok) return res.status(400).json({ error: (v as any).error });
  for (let i = 0; i < v.ids.length; i++)
    await run('UPDATE pokemon_instances SET slot=? WHERE id=? AND user_id=?', [i, v.ids[i], req.user.id]);
  res.json({ ok: true, team: await userPokemon(req.user.id, 'team') });
}));
app.get('/api/pokemon/:id/evolution', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  res.json({ options: await evolutionStatus(req.params.id),
    happiness: loaded.row.happiness, level: loaded.row.level,
    clock: await clockNow() });
}));
// "פתח עכשיו": evolve immediately when a happiness/level evolution is
// already satisfied (day/night + fairy-move rules enforced server-side).
app.post('/api/pokemon/:id/evolve-now', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const options = await evolutionStatus(req.params.id);
  const wanted = req.body?.to ? options.find(o => o.to === Number(req.body.to)) : null;
  if (req.body?.to && !wanted) return res.status(400).json({ error: 'התפתחות לא מוכרת לפוקימון הזה' });
  if (wanted && !wanted.ready)
    return res.status(400).json({ error: `עוד אי אפשר להתפתח: ${wanted.reasonHe}` });
  const trigger = wanted?.kind === 'happiness' ? 'happiness' : 'level';
  const evo = await checkEvolution(req.params.id, trigger, undefined, { force: true });
  if (!evo) {
    const first = options.find(o => o.kind === 'happiness' || o.kind === 'level');
    return res.status(400).json({ error: first
      ? `עוד אי אפשר להתפתח: ${first.reasonHe}` : 'אין התפתחות זמינה כרגע' });
  }
  const after = await loadInstance(req.params.id);
  res.json({ ok: true, evolvedTo: evo, pokemon: after!.pub });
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
    if (loaded.row.location !== 'pc') {
      const svc = await serviceState(req.user);
      if (!pcHasRoom(svc.pc.used, svc.pc.capacity, !!Number(req.user.is_admin)))
        return res.status(400).json({ error: `ה־PC מלא (${svc.pc.used}/${svc.pc.capacity}) — הרחב אותו בחנות` });
    }
  }
  if (to === 'team') {
    const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
    await run('UPDATE pokemon_instances SET location=?, slot=? WHERE id=?', [to, Number(c.c), req.params.id]);
  } else await run('UPDATE pokemon_instances SET location=? WHERE id=?', [to, req.params.id]);
  res.json({ ok: true });
}));
app.post('/api/pokemon/:id/care', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const action = req.body.action;
  // A fainted pokemon cannot be petted/played with/fed (audit N18):
  // refuse before any item is consumed, with the reason.
  if (Number(loaded.row.hp) <= 0)
    return res.status(400).json({ error: 'הפוקימון מעולף — רפא אותו בפוקי־סנטר לפני ליטוף, משחק או האכלה' });
  let gain = Math.round((action === 'feed' ? 12 : action === 'play' ? 8 : 5) * await boostMult(req.user.id, 'friendship'));
  if (action === 'feed' && !(await takeItem(req.user.id, 'berry'))) return res.status(400).json({ error: 'אין פירות בתיק' });
  const happiness = Math.min(255, loaded.row.happiness + gain);
  await run('UPDATE pokemon_instances SET happiness=? WHERE id=?', [happiness, req.params.id]);
  await bumpStat(req.user.id, 'pets', 1);
  const pending = await maybePendingEvolution(req.params.id);
  res.json({ happiness, evolvedTo: null, pendingEvo: pending });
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
// Approve/refuse a pending level evolution (mid-battle dialog).
// Refusal is permanent for that evolution.
app.post('/api/pokemon/:id/evolution-decision', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const result = await evolutionDecision(req.params.id, !!req.body?.approve);
  if (!result) return res.status(400).json({ error: 'אין התפתחות ממתינה להחלטה' });
  const after = await loadInstance(req.params.id);
  // Decision time never counts against the turn clock.
  const b = battles.get(req.user.id);
  if (b && b.activeId === req.params.id)
    b.turnDeadlineAt = turnDeadline(await getTurnTimerConfig());
  res.json({ ok: true, ...result, pokemon: after!.pub,
    battle: b && b.activeId === req.params.id ? await battleView(req.user.id, b) : null });
}));
// Pending level-up move queue: full detail for the head move and the
// current four, so the player can choose what to sacrifice.
app.get('/api/pokemon/:id/pending-moves', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const queue = loaded.pub.pendingMoves || [];
  const head = queue[0] || null;
  const detail = async (move: string, level: number | null) => ({ move, level, ...(await moveDef(move)) });
  res.json({ pokemon: loaded.pub, queue,
    pending: head ? await detail(head.move, head.level) : null,
    current: await Promise.all((loaded.pub.moves || []).map((m: string) => detail(m, null))) });
}));
// Learn / sacrifice / refuse the head pending move. Refusal keeps the
// move relearnable in the Move Master.
app.post('/api/pokemon/:id/move-decision', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const r: any = await pendingMoveDecision(req.params.id, !!req.body?.approve,
    req.body?.replaceMove ? String(req.body.replaceMove) : undefined);
  if (!r) return res.status(404).json({ error: 'לא נמצא' });
  if (!r.ok) return res.status(400).json({ error: r.error });
  const after = await loadInstance(req.params.id);
  const b = battles.get(req.user.id);
  // Decision time never counts against the turn clock.
  if (b && b.activeId === req.params.id)
    b.turnDeadlineAt = turnDeadline(await getTurnTimerConfig());
  res.json({ ok: true, learned: r.learned, refused: r.refused, replaced: r.replaced,
    pokemon: after!.pub,
    battle: b && b.activeId === req.params.id ? await battleView(req.user.id, b) : null });
}));
// Use a form-change item (mega stone / primal orb / plate / mask…):

// Effective learnset: a permanent form (mega/primal/Rotom/Deoxys/plate…)
// learns from its OWN form learnset when synced, else the base species.
async function effectiveLearnset(loaded: any) {
  const form = formOf(loaded.row);
  if (form?.formName) {
    const fl = await formLearnset(form.formName).catch(() => null);
    if (fl?.learnset?.length) return { learnset: fl.learnset, tmMoves: fl.tmMoves || [] };
  }
  return { learnset: loaded.species.learnset || [], tmMoves: loaded.species.tmMoves || [] };
}
// Refused evolution hard-blocks moves that belong only to the refused
// form — via TM, Move Master, or any other route (owner rule).
async function refusedMoveBlock(loaded: any, moveName: string): Promise<string> {
  const refused: number[] = parse(loaded.row.evo_refused, []);
  if (!refused.length) return '';
  const eff = await effectiveLearnset(loaded);
  const own = new Set([...eff.learnset.map((l: any) => l.move), ...(eff.tmMoves || [])]);
  if (own.has(moveName)) return '';
  for (const id of refused) {
    const sp = await getSpecies(Number(id)).catch(() => null);
    if (!sp) continue;
    const theirs = new Set([...(sp.learnset || []).map((l: any) => l.move),
      ...(sp.tmMoves || [])]);
    if (theirs.has(moveName))
      return `המהלך ${moveName} שייך לצורה המפותחת שסירבת לה — אי אפשר ללמוד אותו`;
  }
  return '';
}
// permanent — the pokemon stays in that form.
app.post('/api/pokemon/:id/use-form-item', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const itemId = String(req.body?.itemId || '');
  const options = formChangesForItem(itemId)
    .filter(f => f.speciesId === Number(loaded.row.species_id));
  if (!options.length) return res.status(400).json({ error: 'החפץ לא מתאים לפוקימון הזה' });
  const fc = req.body?.formId
    ? options.find(f => f.formId === Number(req.body.formId)) : options[0];
  if (!fc) return res.status(400).json({ error: 'צורה לא מוכרת לחפץ הזה' });
  if (Number(loaded.row.form_id || 0) === fc.formId)
    return res.status(400).json({ error: 'הפוקימון כבר בצורה הזו' });
  if (!(await takeItem(req.user.id, itemId)))
    return res.status(400).json({ error: 'החפץ לא בתיק' });
  await run('UPDATE pokemon_instances SET form_id=? WHERE id=?', [fc.formId, req.params.id]);
  // Signature move of the new form (Rotom appliance, Behemoth Blade…):
  // swapped in when there is room or a replaceable slot, else it waits
  // in the Move Master library via the form learnset.
  const sig = movesAfterFormChange(loaded.pub.moves, fc.formName);
  if (JSON.stringify(sig) !== JSON.stringify(loaded.pub.moves))
    await run('UPDATE pokemon_instances SET moves=? WHERE id=?',
      [JSON.stringify(sig), req.params.id]);
  const after = await loadInstance(req.params.id);
  const hp = loaded.pub.hp <= 0 ? 0
    : Math.min(after!.pub.maxHp, loaded.pub.hp + Math.max(0, after!.pub.maxHp - loaded.pub.maxHp));
  await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [hp, req.params.id]);
  const final = await loadInstance(req.params.id);
  res.json({ ok: true, formName: fc.formName, pokemon: final!.pub });
}));
// Generic mega stone: list every specific stone it can become, and
// convert one generic stone into the chosen specific stone (consumed
// and replaced). Specific stones already owned are untouched.
app.get('/api/items/mega-stones', auth, wrap(async (req: any, res: any) => {
  const items = await getItems();
  res.json({ genericQty: await itemQty(req.user.id, GENERIC_MEGA_STONE_ID),
    stones: MEGA_STONES.map(s => ({ ...s, sprite: items[s.itemId]?.sprite || '' })) });
}));
app.post('/api/items/convert-mega-stone', auth, wrap(async (req: any, res: any) => {
  const target = megaStoneConversion(String(req.body?.itemId || ''));
  if (!target) return res.status(400).json({ error: 'בחר אבן מגה ספציפית להמרה' });
  if (!(await takeItem(req.user.id, GENERIC_MEGA_STONE_ID)))
    return res.status(400).json({ error: 'אין אבן מגה כללית בתיק' });
  await giveItem(req.user.id, target.itemId, 1);
  const item = await getItem(target.itemId);
  res.json({ ok: true, itemId: target.itemId, he: item?.he || target.itemHe,
    en: item?.en || target.itemEn, sprite: item?.sprite || '',
    genericQty: await itemQty(req.user.id, GENERIC_MEGA_STONE_ID),
    inventory: await inventory(req.user.id) });
}));
// ---------- EV training ----------
export const EV_TRAIN = { gainPerSession: 4, silverPerSession: 160, resetGold: 15, resetStatGold: 5 }; // defaults; live values in config.evTrain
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
  const evCfg = (await gameConfig()).evTrain;
  const want = sessions * evCfg.gainPerSession;
  const gain = Math.min(want, room);
  const cost = Math.ceil(gain / evCfg.gainPerSession) * evCfg.silverPerSession;
  const silver = await tryDebitCurrency(req.user.id, 'silver', cost);
  if (silver === null) return res.status(400).json({ error: `אין מספיק כסף — האימון עולה ${cost}` });
  const gained = await addEvs(req.params.id, { [stat]: gain });
  const after = await loadInstance(req.params.id);
  res.json({ ok: true, evGained: gained, cost, pokemon: after!.pub, silver });
}));
app.post('/api/pokemon/:id/ev-reset', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const stat = req.body.stat ? String(req.body.stat) : '';
  if (stat && !STAT_KEYS.includes(stat)) return res.status(400).json({ error: 'סטט לא מוכר' });
  const evs = normalizeEvs(loaded.pub.evs || {});
  if (stat ? !evs[stat] : evTotal(evs) === 0) return res.status(400).json({ error: 'אין EV לאפס' });
  const evCfg = (await gameConfig()).evTrain;
  const cost = stat ? evCfg.resetStatGold : evCfg.resetGold;
  const goldAfter = await tryDebitCurrency(req.user.id, 'gold', cost);
  if (goldAfter === null) return res.status(400).json({ error: `איפוס EV עולה ${cost} זהב` });
  if (stat) evs[stat] = 0; else for (const k of STAT_KEYS) evs[k] = 0;
  await run('UPDATE pokemon_instances SET evs=? WHERE id=?', [JSON.stringify(evs), req.params.id]);
  const after = await loadInstance(req.params.id);
  // Keep current HP within the (possibly lower) new max.
  if (after!.row.hp > after!.pub.maxHp) await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [after!.pub.maxHp, req.params.id]);
  res.json({ ok: true, cost, pokemon: (await loadInstance(req.params.id))!.pub, gold: goldAfter });
}));
app.post('/api/heal', auth, wrap(async (req: any, res: any) => {
  const team = await userPokemon(req.user.id, 'team');
  await ensureMovePpColumn();
  // Already full (HP and PP): say so plainly instead of a fake heal
  // animation / +0 and a heals-stat bump (audit N19). PP counts as
  // depleted only when a stored value is below the move's max PP.
  let needsHeal = team.some((p: any) => p.hp < p.maxHp);
  if (!needsHeal) {
    for (const p of team) {
      for (const [move, pp] of Object.entries(p.movePp || {})) {
        const def = await getMove(move).catch(() => null);
        if (def?.pp != null && Number(pp) < def.pp) { needsHeal = true; break; }
      }
      if (needsHeal) break;
    }
  }
  if (!needsHeal && team.length)
    return res.json({ ok: true, healed: 0, alreadyFull: true, team });
  // Pokemon Center restores HP and PP alike.
  for (const p of team) await run("UPDATE pokemon_instances SET hp=?, move_pp='{}' WHERE id=?", [p.maxHp, p.id]);
  await bumpStat(req.user.id, 'heals', 1);
  res.json({ ok: true, healed: team.length, alreadyFull: false, team: await userPokemon(req.user.id, 'team') });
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
    const blocked = await refusedMoveBlock(loaded, moveName);
    if (blocked) return res.status(400).json({ error: blocked });
    const moveDef = await getMove(moveName);
    const eff = await effectiveLearnset(loaded);
    // Canonical TM compatibility from PokeAPI machine moves; the old
    // type heuristic only applies while TM data is not synced yet.
    const compatible = (eff.tmMoves || []).includes(moveName)
      || eff.learnset.some((l: any) => l.move === moveName)
      || (!(eff.tmMoves || []).length
        && (pub.types.includes(moveDef.type) || moveDef.type === 'normal'));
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
  // The exact IVs/nature rolled for this encounter (audit item 2):
  // kept on the fighter so a catch creates THE SAME pokemon the player
  // saw — same IV%, same grade, same nature — never a re-roll.
  ivs?: Record<string, number>; nature?: string;
  gender?: string; rarity?: string; rarityHe?: string; weightHg?: number; happiness?: number;
  abilities?: string[]; sleepTurns?: number; toxicCounter?: number; volatile?: Volatile;
  stages?: Record<string, number>; pp?: Record<string, number>;
  // Stable per-fighter key for EXP-by-damage tracking: opponents swap
  // array slots on switch-out/phazing, so the index is not identity.
  uid?: string }
interface Battle { id: string; kind: string; label: string; opponents: Fighter[]; idx: number; activeId: string;
  playerStatus: string; zone?: string; levelLow?: number; levelHigh?: number; rewardSilver: number; gymId?: string; opponentUserId?: string; log: string[]; turn?: number;
  // Major status is kept per team member (switching out and back does not
  // cure sleep/paralysis/...); confusion/curse/stat stages are volatile
  // and belong to whoever is currently active.
  playerStates?: Record<string, { status: string; sleepTurns: number; toxicCounter?: number }>;
  playerVolatile?: Volatile; playerStages?: Record<string, number>;
  evGained?: Record<string, number>; alert?: any;
  // Weather snapshot taken at battle start (zone + clock phase): the
  // displayed weather and the applied +20% bonus are this same object
  // for the whole battle, even if the clock flips mid-battle.
  weather?: ZoneWeather;
  // Active fainted and a healthy teammate remains: no auto-replacement —
  // the fainted pokemon stays active until the player picks a switch
  // (battle.needSwitch in the response; see battle-switch.ts).
  needSwitch?: boolean;
  // Turn timer: deadline for the current decision + the key it was armed
  // for (turn|opponent|active|needSwitch), so re-views keep the same
  // countdown and every new decision re-arms it.
  turnDeadlineAt?: number; timerKey?: string; fleeAttempts?: number;
  // Timer pause (flee confirm / move-info window / intro): while
  // paused the deadline is frozen; remaining time is stored here and
  // total pause per decision is capped so it cannot be abused.
  timerPausedAt?: number; timerPausedRemainingMs?: number;
  timerPauseAccumMs?: number;
  finished?: boolean;
  // Consecutive turn-timer expiries by the player; a manual action
  // resets it, reaching the admin limit forfeits the battle.
  timeoutStreak?: number;
  lastCaptureAttempt?: any;
  field?: FieldState; voluntarySwitch?: boolean; batonPass?: boolean;
  playerTransform?: { types: string[]; stats: any; moves: string[] } | null;
  paydaySilver?: number; phazeEnd?: boolean;
  playerEntryOnce?: Record<string, boolean>; fieldTrainer?: any;
  // EXP-by-damage (owner rule 2026-12-30): HP each team member removed
  // from each foe (keyed by foe uid), and who inflicted the foe's
  // residual condition (status/leech/trap/curse/…) for end-of-turn
  // damage attribution after a switch.
  damageBy?: DamageBy; foeAfflictedBy?: Record<string, string> }
// Intro/animation grace added when a fresh decision deadline is armed,
// and the maximum total timer pause allowed per decision (flee confirm
// / move-info window / intro). Beyond the cap the clock resumes.
const TIMER_INTRO_GRACE_MS = 3000;
const TIMER_PAUSE_CAP_MS = 120000;
const battles = new Map<string, Battle>();
// Last finished battle's result payload per user, so a client whose
// battle was ended by the turn-timer watchdog (frozen tab, stale fast
// chain) can resync to the result instead of staring at a dead arena.
const lastBattleResults = new Map<string, { battleId: string; payload: any; at: number }>();
// Next field encounter prepared in the background while the current
// battle runs, so a fast-chain win swaps instantly (no prepare cost
// inside the winning response). Dropped silently on flee/loss.
const reservedNext = new Map<string, { zone: string; levelLow: number; promise: Promise<any> }>();

const defaultStages = () => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 });
function ensureFighter(f: Fighter): Fighter {
  f.uid = f.uid || uid();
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
  const keepScreens = { reflectTurns: ensureVolatile(b.playerVolatile).reflectTurns,
    lightScreenTurns: ensureVolatile(b.playerVolatile).lightScreenTurns };
  b.playerVolatile = { ...defaultVolatile(), ...keepScreens }; b.playerStages = defaultStages();
  const st = b.playerStates?.[b.activeId];
  if (st) st.toxicCounter = 0;
}
// Canonical PokeAPI move data (move-data.ts) is the source of truth for
// every move's numbers — no local overrides that can drift from canon.
async function moveDef(name: string) {
  return { ...(await getMove(name)), name };
}

async function makeFighter(speciesId: number, level: number, shiny = false, fallbackType = 'normal'): Promise<Fighter> {
  // Pre-sync fallback (fresh DB): a gym/league species may not be in the
  // cache yet — build a playable fighter from its id + gym type instead
  // of crashing; the real species replaces it once PokeAPI sync lands.
  const sp = await getSpecies(speciesId) || {
    id: speciesId, name: `#${speciesId}`, hebrew: '', types: [fallbackType],
    base: { hp: 70, atk: 70, def: 70, spa: 70, spd: 70, spe: 70 },
    learnset: learnsetFor([fallbackType]), abilities: [],
    sprite: spriteUrl(speciesId), spriteShiny: spriteUrl(speciesId, true), artwork: artworkUrl(speciesId),
  };
  const ivs = Object.fromEntries(STAT_KEYS.map(k => [k, rand(0, 31)]));
  const nature = pick(Object.keys(NATURES));
  const stats = computeStats(sp.base, ivs, nature, level);
  const pct = ivPercent(ivs);
  return ensureFighter({ speciesId, name: sp.name, hebrew: sp.hebrew, types: sp.types, level, hp: stats.hp, maxHp: stats.hp,
    stats, moves: movesAtLevel(sp, level), sprite: shiny ? sp.spriteShiny : sp.sprite, artwork: sp.artwork, shiny, status: '', ivPercent: pct, ivs, nature, abilities: sp.abilities || [],
    ...rarityOf(sp),
    gender: rollGender(speciesId, sp.genderRate ?? null), weightHg: sp.weight || 0, happiness: 70 });
}
// The battle's weather snapshot, computed once (zone + daily period +
// game-clock phase) and then frozen on the battle.
async function battleWeather(b: Battle): Promise<ZoneWeather> {
  if (!b.weather)
    b.weather = dailyWeather(b.zone, (await currentDailyPeriod()).day, await clockNow());
  return b.weather;
}
// Capture meter data for a wild battle: the real breakdown per ball in
// the bag (species captureRate, current/max HP, conditional ball
// multiplier, numeric status bonus, final percent) plus a per-status
// preview per ball. This is the same math the catch action rolls.
async function captureView(userId: string, b: Battle, opp: Fighter,
  activePub: any, inv: any[]) {
  if (b.kind !== 'wild' || !opp) return null;
  const [sp, clock, already] = await Promise.all([
    getSpecies(opp.speciesId).catch(() => null), clockNow(),
    one('SELECT 1 AS x FROM pokemon_instances WHERE user_id=? AND species_id=? LIMIT 1',
      [userId, opp.speciesId]).catch(() => null),
  ]);
  const captureRate = sp?.captureRate ?? 45;
  const ctx = {
    turn: b.turn || 0, isNight: nightActive(clock), zone: b.zone,
    targetTypes: opp.types, targetLevel: opp.level,
    playerLevel: activePub?.level || 1, targetSpeciesId: opp.speciesId,
    alreadyCaught: !!already, targetStatus: opp.status || '',
    targetWeightHg: sp?.weight || 0, targetBaseSpeed: sp?.base?.spe || 0,
    sameSpeciesAsActive: activePub?.speciesId === opp.speciesId,
    activeGender: activePub?.gender, targetGender: opp.gender,
  };
  const balls = inv.filter((i: any) => i.kind === 'ball')
    .map((i: any) => captureForBall(
      { id: i.itemId, he: i.he, en: i.en, sprite: i.sprite, power: i.power, qty: i.qty },
      { captureRate, hp: opp.hp, maxHp: opp.maxHp, status: opp.status || '' }, ctx));
  return {
    speciesId: opp.speciesId, captureRate,
    hp: opp.hp, maxHp: opp.maxHp,
    hpPercent: opp.maxHp ? Math.round((opp.hp / opp.maxHp) * 10000) / 100 : 0,
    status: opp.status || '', statusBonus: statusBonusFor(opp.status),
    turn: b.turn || 0, balls,
    lastAttempt: b.lastCaptureAttempt || null,
  };
}
// Pending-move prompt data shipped WITH the battle/result payload, so
// the learn/sacrifice buttons are usable immediately instead of after
// a separate fetch (audit item 18).
async function pendingMoveDetails(pub: any) {
  if (!pub?.pendingMoves?.length) return null;
  const head = pub.pendingMoves[0];
  const detail = async (move: string, level: number | null) =>
    ({ move, level, ...(await moveDef(move)) });
  return { pending: await detail(head.move, head.level),
    current: await Promise.all((pub.moves || []).map((m: string) => detail(m, null))) };
}
async function battleView(userId: string, b: Battle) {
  const active = await loadInstance(b.activeId);
  const opp = b.opponents[b.idx] ? ensureFighter(b.opponents[b.idx]) : b.opponents[b.idx];
  const pState = playerStateOf(b);
  const ppMap = active ? await readMovePp(b.activeId).catch(() => ({} as Record<string, number>)) : {};
  const moveDetails = await Promise.all((active?.pub.moves || []).map(async (m: string) => {
    const md: any = await moveDef(m);
    const maxPp = Math.max(1, Number(md.pp) || 20);
    const currentPp = Math.max(0, Math.min(maxPp, ppMap[m] ?? maxPp));
    // pp is the REMAINING pp (what the client renders); maxPp alongside.
    // Field battles have infinite PP: pp/currentPp are null, ppInfinite set.
    md.ppInfinite = !ppAppliesToBattle(b.kind);
    md.pp = md.ppInfinite ? null : currentPp;
    md.currentPp = md.ppInfinite ? null : currentPp;
    md.maxPp = maxPp;
    // STAB/effectiveness multipliers apply to damaging moves only. A
    // status move reports eff 1 (or 0 when the opponent is type-immune
    // to it, e.g. Confuse Ray vs Normal) and stab false, plus an
    // explicit typeImmune flag for the client to label.
    const rawEff = opp ? typeEffectiveness(md.type, opp.types) : 1;
    md.typeImmune = !!opp && typeImmunityBlocksMove(md, active?.pub.types || [], rawEff);
    // Ability immunity (Levitate/Soundproof/...) zeroes the displayed
    // effectiveness exactly like it zeroes the damage.
    md.abilityImmune = opp ? abilityImmunity(md, opp, rawEff) : '';
    md.eff = md.abilityImmune ? 0
      : isStatusMoveDef(md) ? (md.typeImmune ? 0 : 1) : rawEff;
    md.stab = !isStatusMoveDef(md) && !!(active?.pub.types || []).includes(md.type);
    return md;
  }));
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
    pendingMoveDetails: await pendingMoveDetails(active.pub),
    movePp: Object.fromEntries(moveDetails.map((m: any) => [m.name, m.currentPp])) } : active?.pub;
  const opponentOut = opp && oppCombatant ? { ...opp, ivs: undefined,
    ivGrade: ivGrade(opp.ivPercent),
    ability: String(opp.volatile?.abilityOverride || (opp.abilities || [])[0] || ''),
    status: opp.status || '', confusion: oppCombatant.volatile.confusionTurns > 0,
    confusionTurns: oppCombatant.volatile.confusionTurns, cursed: oppCombatant.volatile.cursed,
    volatile: oppCombatant.volatile, statStages: opp.stages,
    statusTags: statusTagsOf(oppCombatant), ailments: ailmentsDetail(oppCombatant) } : opp;
  const [inv, team, timerCfg] = await Promise.all([
    inventory(userId), userPokemon(userId, 'team'), getTurnTimerConfig()]);
  const capture = opp ? await captureView(userId, b, opp, active?.pub, inv) : null;
  // Derived from the real HP state (not only the stored flag), so the
  // client always sees needSwitch while a fainted active owes a switch.
  const needSwitch = battleNeedSwitch(active?.pub.hp || 0, team, b.activeId) || !!b.voluntarySwitch;
  b.needSwitch = needSwitch;
  const timerKey = `${b.turn || 0}|${b.idx}|${b.activeId}|${needSwitch ? 1 : 0}`;
  // A pending move/evolution decision modal pauses the turn clock: the
  // deadline keeps sliding while it is open, so deciding slowly can
  // never expire the turn (or forfeit) the moment the modal closes.
  const decisionPending = !!(active?.pub.pendingMoves?.length || active?.pub.pendingEvo);
  // Deadline arming (audit item 3/N3): a fresh decision gets the
  // configured seconds PLUS an intro/animation grace, because this
  // response is generated before the client plays the intro / move /
  // catch animation — input is locked during that time and must not
  // burn the turn. Choosing a replacement gets at least 60s and (in
  // the action handler) never counts toward the timeout streak.
  const armDeadline = () => {
    if (!timerCfg.enabled) return 0;
    const seconds = needSwitch ? Math.max(timerCfg.seconds, 60) : timerCfg.seconds;
    return now() + seconds * 1000 + TIMER_INTRO_GRACE_MS;
  };
  if (decisionPending) {
    b.timerKey = timerKey;
    b.timerPausedAt = 0; b.timerPausedRemainingMs = 0; b.timerPauseAccumMs = 0;
    b.turnDeadlineAt = armDeadline();
  } else if (b.timerKey !== timerKey) {
    b.timerKey = timerKey;
    b.timerPausedAt = 0; b.timerPausedRemainingMs = 0; b.timerPauseAccumMs = 0;
    b.turnDeadlineAt = armDeadline();
  } else if (!timerCfg.enabled) b.turnDeadlineAt = 0;
  else if (b.timerPausedAt
    && now() - b.timerPausedAt > TIMER_PAUSE_CAP_MS - (b.timerPauseAccumMs || 0)) {
    // Pause cap exceeded (window left open / client vanished): resume
    // with whatever time was left, at least a few seconds to act.
    b.turnDeadlineAt = now() + Math.max(3000, b.timerPausedRemainingMs || 0);
    b.timerPausedAt = 0; b.timerPausedRemainingMs = 0;
  }
  return { id: b.id, kind: b.kind, label: b.label, needSwitch, opponent: opponentOut, opponentsLeft: b.opponents.length - b.idx,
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
    inventory: inv, team,
    log: b.log.slice(-12), canCatch: b.kind === 'wild', alert: b.alert || null, fieldTrainer: b.fieldTrainer || null,
    capture, lastCaptureAttempt: b.lastCaptureAttempt || null,
    zone, levelLow: b.levelLow, levelHigh: b.levelHigh,
    weather: await battleWeather(b), rewardSilver: b.rewardSilver, field: ensureField(b.field),
    costs: await battleCosts(),
    turn: b.turn || 0, clock: await clockNow(),
    turnTimer: { enabled: timerCfg.enabled, seconds: timerCfg.seconds,
      timeoutsToForfeit: timerCfg.timeoutsToForfeit,
      timeoutStreak: b.timeoutStreak || 0,
      paused: !!b.timerPausedAt,
      remainingMs: b.timerPausedAt ? Math.max(0, b.timerPausedRemainingMs || 0)
        : Math.max(0, (b.turnDeadlineAt || 0) - now()),
      deadline: b.timerPausedAt ? 0 : (b.turnDeadlineAt || 0),
      serverTime: now() },
    flee: (b.kind === 'wild' || b.kind === 'field-trainer') && opp && oppCombatant ? await (async () => {
      const cfg = await getFleeConfig();
      const u = await one('SELECT silver FROM users WHERE id=?', [userId]);
      const silver = Number(u?.silver) || 0;
      return { chance: fleeChance(combatantSpeed(playerCombatant), combatantSpeed(oppCombatant),
          active?.pub.level || 1, opp.level, b.fleeAttempts || 0),
        costPct: cfg.costPct, costSilver: fleeCost(silver, cfg.costPct), silver,
        attempts: b.fleeAttempts || 0 };
    })() : null,
    // קרב שדה #N — this battle's number in the player's cumulative count.
    fieldBattleNumber: (b.kind === 'wild' || b.kind === 'field-trainer')
      ? (await fieldBattleStats(userId)).total + 1 : null };
}
// A live battle is never overwritten (audit item 5): starting another
// battle while one is in progress is rejected with the live battle so
// the client resyncs to it instead of silently losing it. Starts are
// serialized with actions by the per-user mutation lock, so a chain
// roll that arrives after the finish was recorded proceeds normally,
// and one that arrives before it is rejected — never a lost battle.
async function rejectIfBattleLive(req: any, res: any): Promise<boolean> {
  const live = battles.get(req.user.id);
  if (!live || live.finished) return false;
  res.status(409).json({ error: 'יש כבר קרב פעיל — ממשיכים אותו',
    code: 'BATTLE_IN_PROGRESS', battle: await battleView(req.user.id, live) });
  return true;
}
async function startBattle(req: any, res: any, kind: string, label: string, opponents: Fighter[], rewardSilver: number, extra: any = {}, opts: any = {}) {
  if (!opts.returnBattle && await rejectIfBattleLive(req, res)) return null;
  if (opts.returnBattle) { const live = battles.get(req.user.id); if (live && !live.finished) return null; }
  const team = await userPokemon(req.user.id, 'team');
  const active = team.find(p => p.hp > 0);
  if (!active) { if (!opts.returnBattle) res.status(400).json({ error: 'כל הצוות מעולף — לך לפוקי־סנטר' }); return null; }
  const b: Battle = { id: uid(), kind, label, opponents: opponents.map(ensureFighter), idx: 0, activeId: active.id,
    playerStatus: '', playerStates: {}, playerVolatile: defaultVolatile(),
    playerStages: defaultStages(), rewardSilver, turn: 0, field: defaultField(), log: [`קרב התחיל: ${label}`, ...(extra.fieldTrainer?.intro ? [extra.fieldTrainer.intro] : []), ...(extra.fieldTrainer ? [`צוות של ${extra.fieldTrainer.teamSpeciesIds.length} ברמה ${extra.fieldTrainer.level} — ניצחון = שלל, הפסד = איבוד ${extra.fieldTrainer.lossSilverPct}% מהכסף.`] : [])], ...extra };
  await battleWeather(b); // snapshot zone+phase weather for the whole battle
  // Opening switch-in abilities (Drizzle, Intimidate, terrain surges…)
  // in speed order, so the slower weather setter wins.
  const foe0 = b.opponents[0];
  if (foe0 && foe0.hp > 0) {
    const playerEntry: any = { ...active, status: '', sleepTurns: 0,
      toxicCounter: 0, volatile: b.playerVolatile, stages: b.playerStages };
    const foeEntry: any = { ...foe0, volatile: foe0.volatile, stages: foe0.stages };
    b.log.push(...applyEntryAbilities(playerEntry, foeEntry, b.field!,
      { aSide: b.field!.player, bSide: b.field!.foe }));
    b.playerVolatile = playerEntry.volatile; b.playerStages = playerEntry.stages;
    foe0.volatile = foeEntry.volatile; foe0.stages = foeEntry.stages;
    if (playerEntry.volatile.entryOnceUsed) {
      b.playerEntryOnce = b.playerEntryOnce || {};
      b.playerEntryOnce[b.activeId] = true;
    }
  }
  // Re-check at the last moment (watchdog/other path may have set one
  // while this start was preparing): never overwrite a live battle.
  const existing = battles.get(req.user.id);
  if (existing && !existing.finished && existing.id !== b.id) {
    if (opts.returnBattle) return null;
    res.status(409).json({ error: 'יש כבר קרב פעיל — ממשיכים אותו',
      code: 'BATTLE_IN_PROGRESS', battle: await battleView(req.user.id, existing) });
    return null;
  }
  battles.set(req.user.id, b);
  if ((kind === 'wild' || kind === 'field-trainer') && extra.zone) {
    const zoneObj = ZONES.find(z => z.id === extra.zone);
    if (zoneObj) {
      const lvl = Number(extra.levelLow) || 3;
      const promise = prepareWildEncounter(req, zoneObj, lvl, Number(extra.levelHigh) || lvl + 4)
        .catch(() => null);
      reservedNext.set(req.user.id, { zone: extra.zone, levelLow: lvl, promise });
    }
  }
  const view = await battleView(req.user.id, b);
  if (opts.returnBattle) return view;
  res.json({ battle: view });
  return view;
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
// Resolve + validate a field-battle target (zone access, level clamp).
async function wildTarget(req: any) {
  const zone = ZONES.find(z => z.id === req.body.zone) || ZONES[0];
  if (zone.premium && !isVipUser(req.user))
    return { error: { status: 403, message: 'אזור הפרימיום פתוח רק למאמני VIP' } };
  const zoneIdx = ZONES.findIndex(z => z.id === zone.id);
  const needBadges = zone.premium ? 0 : Math.max(0, zoneIdx - 2);
  if (parse(req.user.badges, []).length < needBadges)
    return { error: { status: 403, message: `האזור נעול — צריך ${needBadges} תגי מכון` } };
  const fl = fieldLevelInfo(await gameConfig(), req.user.level);
  const reqLow = Number(req.body.levelLow ?? req.body.levelMin);
  const levelLow = Math.max(fl.startLevel, Math.min(fl.maxLow,
    Number.isFinite(reqLow) ? Math.round(reqLow) : Math.min(fl.maxLow, Math.max(fl.startLevel, req.user.level))));
  return { zone, levelLow, levelHigh: levelLow + fl.rangeWidth - 1 };
}
// Roll + build the next field encounter WITHOUT side effects: the daily
// encounter counter and the chat alert fire only when it actually starts
// (commitWildEncounter), so a reserved encounter dropped on flee/loss
// costs nothing and announces nothing.
async function prepareWildEncounter(req: any, zone: any, levelLow: number, levelHigh: number) {
  const all = await loadAllSpecies();
  const pool = all.filter((s: any) => speciesInRegion(s, req.user.region) && speciesInZone(s, zone));
  const legendaryPool = req.user.level >= LEGENDARY_MIN_TRAINER
    ? all.filter((s: any) => speciesInRegion(s, req.user.region) && legendaryInZone(s, zone))
    : [];
  const rates = await getRates();
  const byTier: Record<string, any[]> = {};
  for (const sp of (pool.length ? pool : all.filter((s: any) => speciesInRegion(s, req.user.region) && !s.legendary && !s.mythical && s.wild !== false))) (byTier[rarityTier(sp)] ||= []).push(sp);
  if (legendaryPool.length) byTier.legendary = legendaryPool;
  const teamNow = await userPokemon(req.user.id, 'team');
  if (!teamNow.some(p => p.hp > 0))
    return { error: { status: 400, message: 'כל הצוות מעולף — לך לפוקי־סנטר' } };
  // Field trainer ambush: occasionally a bot trainer jumps in instead
  // of a wild pokemon. Team level = user's highest pokemon level.
  const ftCfg = sanitizeFieldTrainers((await gameConfig()).fieldTrainers);
  const userSettings = sanitizeSettings(parse(req.user.settings, {}));
  if (shouldEncounterTrainer(ftCfg, userSettings.fieldTrainers === false)) {
    const botCfg = pickFieldTrainer(ftCfg);
    if (botCfg) {
      const level = scaledTeamLevel(teamNow.map((p: any) => p.level));
      const fighters = [];
      for (const sid of botCfg.teamSpeciesIds) fighters.push(await makeFighter(sid, level));
      const label = `${botCfg.joker ? '🃏 ' : ''}${botCfg.name} · ${botCfg.title}`;
      return { kind: 'field-trainer', label, fighters, rewardSilver: 0,
        extra: { zone: zone.id, levelLow, levelHigh,
          fieldTrainer: { ...botCfg, level, lossSilverPct: ftCfg.lossSilverPct } },
        commit: null as any };
    }
  }
  // Luck multiplier reads the counter state BEFORE this encounter; the
  // counter itself is bumped on commit, exactly as a normal start.
  const luck = await luckState(req.user.id);
  const luckBoost = await boostMult(req.user.id, 'luck');
  const tier = rollTier(boostedRates(rates, luck.multiplier * luckBoost),
    new Set(Object.keys(byTier).filter(t => byTier[t].length)));
  const clock = await clockNow();
  const night = nightActive(clock);
  const weighted = byTier[tier].map((s: any) => ({ s, w: encounterTimeWeight(s.types || [], night) }));
  let roll = Math.random() * weighted.reduce((sum: number, x: any) => sum + x.w, 0);
  let sp = weighted[weighted.length - 1].s;
  for (const x of weighted) { roll -= x.w; if (roll < 0) { sp = x.s; break; } }
  const level = rand(levelLow, levelHigh);
  const shiny = Math.random() * 100 < Math.min(100, rates.shiny);
  const fighter = await makeFighter(sp.id, level, shiny);
  const alertCfg = await getLegendaryAlertConfig();
  const alert = encounterAlert(sp, shiny, alertCfg, sanitizeSettings(parse(req.user.settings, {})));
  const chatAlert = encounterAlert(sp, shiny, alertCfg);
  return { kind: 'wild', label: `${zone.he} · ${req.user.region || 'Kanto'} — ${sp.name}`,
    fighters: [fighter], rewardSilver: wildSilver(level, await dropsCfg()),
    extra: { zone: zone.id, levelLow, levelHigh, alert },
    commit: { spName: sp.name, level, zoneHe: zone.he, chatAlert, alertCfg } };
}
async function commitWildEncounter(req: any, prepared: any) {
  if (!prepared?.commit) return;
  await bumpDailyEncounters(req.user.id);
  const { spName, level, zoneHe, chatAlert, alertCfg } = prepared.commit;
  if (chatAlert && alertCfg.chat && chatAlert.tier !== 'rare') {
    const icon = chatAlert.tier === 'shiny' ? '✨' : chatAlert.tier === 'veryRare' ? '🌟' : '👑';
    await systemChat(`${icon} ${chatAlert.tierHe} הופיע! ${req.user.trainer_name} פגש ${spName}${chatAlert.shiny && chatAlert.tier !== 'shiny' ? ' שייני' : ''} ברמה ${level} ב${zoneHe} · ${req.user.region || 'Kanto'}!`).catch(() => {});
  }
}
app.post('/api/battle/wild', auth, wrap(async (req: any, res: any) => {
  if (await rejectIfBattleLive(req, res)) return;
  const t: any = await wildTarget(req);
  if (t.error) return res.status(t.error.status).json({ error: t.error.message });
  const prepared: any = await prepareWildEncounter(req, t.zone, t.levelLow, t.levelHigh);
  if (prepared.error) return res.status(prepared.error.status).json({ error: prepared.error.message });
  await commitWildEncounter(req, prepared);
  await startBattle(req, res, prepared.kind, prepared.label, prepared.fighters, prepared.rewardSilver, prepared.extra);
}));
app.post('/api/battle/gym', auth, wrap(async (req: any, res: any) => {
  if (await rejectIfBattleLive(req, res)) return;
  const gym = ALL_GYMS.find(g => g.id === req.body.gymId);
  if (!gym) return res.status(400).json({ error: 'מכון לא מוכר' });
  if (gym.region !== (req.user.region || 'Kanto'))
    return res.status(403).json({ error: `המכון הזה ב${gym.region} — טוס לשם קודם ממסוף הטיסות` });
  const badges = parse(req.user.badges, []);
  const regionGyms = gymsOfRegion(gym.region);
  const idx = regionGyms.findIndex(g => g.id === gym.id);
  if (idx > 0 && !badges.includes(regionGyms[idx - 1].id) && !badges.includes(gym.id))
    return res.status(403).json({ error: `נצח קודם את ${regionGyms[idx - 1].he} כדי לפתוח את המכון הזה` });
  const fighters = [];
  for (const [sid, lvl] of gym.team) fighters.push(await makeFighter(sid, lvl, false, gym.type));
  await startBattle(req, res, 'gym', `מכון ${gym.he} · ${gym.region}`, fighters, Number((await gameConfig()).gymReward), { gymId: gym.id });
}));
app.post('/api/battle/league', auth, wrap(async (req: any, res: any) => {
  if (await rejectIfBattleLive(req, res)) return;
  const member = ALL_LEAGUE.find(l => l.id === req.body.memberId);
  if (!member) return res.status(400).json({ error: 'לא מוכר' });
  if (member.region !== (req.user.region || 'Kanto'))
    return res.status(403).json({ error: `הליגה הזו ב${member.region} — טוס לשם קודם ממסוף הטיסות` });
  const badgeRow = await one('SELECT badges FROM users WHERE id=?', [req.user.id]);
  const have = badgesOfRegion(parse(badgeRow.badges, []), member.region);
  if (have < 8) return res.status(403).json({ error: `ליגת ${member.region} נעולה עד לאיסוף כל 8 תגי המחוז (יש לך ${have}/8)` });
  const fighters = [];
  for (const [sid, lvl] of member.team) fighters.push(await makeFighter(sid, lvl, false, member.type));
  await startBattle(req, res, 'league', `ליגת ${member.region} — ${member.he}`, fighters, Number((await gameConfig()).leagueReward), { gymId: member.id });
}));
app.post('/api/battle/trainer', auth, wrap(async (req: any, res: any) => {
  if (await rejectIfBattleLive(req, res)) return;
  const trainer = TRAINERS.find(t => t.id === req.body.trainerId) || TRAINERS[0];
  const fighters = [];
  for (const [sid, lvl] of trainer.team) fighters.push(await makeFighter(sid, lvl));
  await startBattle(req, res, 'trainer', trainer.he, fighters, Number((await gameConfig()).trainerReward));
}));
app.post('/api/battle/pvp', auth, wrap(async (req: any, res: any) => {
  if (await rejectIfBattleLive(req, res)) return;
  // Asynchronous PvP against a real player's saved team.
  const others = await q(`SELECT DISTINCT u.id, u.trainer_name FROM users u
    JOIN pokemon_instances p ON p.user_id=u.id AND p.location='team' WHERE u.id != ?`, [req.user.id]);
  if (!others.length) return res.status(400).json({ error: 'אין עדיין שחקנים אחרים עם צוות — הזמן חברים!' });
  let opponent = req.body.opponentId ? others.find((o: any) => o.id === req.body.opponentId) || pick(others) : pick(others);
  if (req.body.opponentId && await isBlockedBy(opponent.id, req.user.id))
    return res.status(403).json({ error: 'המשתמש חסם אותך — אי אפשר לאתגר אותו' });
  if (!req.body.opponentId) { // random matchmaking skips players who blocked you
    const blockedMe = new Set((await q('SELECT blocker_id FROM user_blocks WHERE blocked_id=?', [req.user.id]).catch(() => []))
      .map((r: any) => r.blocker_id));
    const pool = others.filter((o: any) => !blockedMe.has(o.id));
    if (pool.length) opponent = pick(pool);
  }
  const team = await userPokemon(opponent.id, 'team');
  const fighters: Fighter[] = team.map(p => ({ speciesId: p.speciesId, name: p.name, hebrew: p.hebrew, types: p.types,
    level: p.level, hp: p.maxHp, maxHp: p.maxHp, stats: p.stats, moves: p.moves, sprite: p.sprite, artwork: p.artwork,
    shiny: p.shiny, status: '', ivPercent: p.ivPercent, ivs: p.ivs, nature: p.nature, abilities: p.abilities || [], gender: p.gender,
    rarity: p.rarity, rarityHe: p.rarityHe }));
  await startBattle(req, res, 'pvp', `PvP מול ${opponent.trainer_name}`, fighters, (await dropsCfg()).pvpSilver, { opponentUserId: opponent.id });
}));

async function damageCalc(attacker: any, defender: any, moveName: string,
  weather?: ZoneWeather | string | null, field?: FieldState) {
  const move = await moveDef(moveName);
  const f = ensureField(field);
  return calculateDamage(attacker, defender, move, {
    field: f, atkSide: f.player, defSide: f.foe,
    getMoveDef: moveDef, log: () => {}, deductPp: async () => true,
    weatherBonusType: typeof weather === 'string' ? weather : weather?.bonusType,
  });
}
const displayName = (f: any) => f.name;
// One side of a battle, abstracting the player's DB-backed pokemon and the
// in-memory opponent so every ailment behaves identically whichever side
// uses it. All ailment rules live in ailments.ts (pure + unit-tested).
interface Side extends Combatant {
  isPlayer: boolean; moves: string[]; happiness?: number; weightHg?: number;
  setHp: (hp: number) => Promise<void>; sync: () => void;
}

async function battleActionInner(req: any, res: any) {
  const b = battles.get(req.user.id);
  // Stale/double actions (double-click, fast chain roll-over) must never
  // surface as a scary toast or hit the NEXT battle: tag them with a code
  // the client silently ignores / resyncs from.
  if (!b || b.finished) return res.status(409).json({ error: 'אין קרב פעיל', code: 'NO_BATTLE' });
  if (req.body?.battleId && req.body.battleId !== b.id)
    return res.status(409).json({ error: 'הקרב כבר הסתיים', code: 'STALE_BATTLE' });
  let { action } = req.body || {}; const { itemId } = req.body || {};
  let switchTo = req.body?.switchTo;
  // Forced replacement: the active fainted on a previous turn and no
  // replacement was auto-sent. Until the player switches, every other
  // action is blocked, and the forced switch itself consumes no turn
  // and gives the opponent no free hit. Derived from real HP, so it
  // holds however the faint happened.
  const activeAtStart = (await loadInstance(b.activeId).catch(() => null))?.pub;
  const startOutcome = !activeAtStart || activeAtStart.hp > 0 ? 'none'
    : faintOutcome(activeAtStart.hp, await userPokemon(req.user.id, 'team'), b.activeId);
  const forcedSwitch = startOutcome === 'need-switch';
  b.needSwitch = forcedSwitch || !!b.voluntarySwitch;
  if ((forcedSwitch || b.voluntarySwitch) && !actionAllowedWhileNeedSwitch(action))
    return res.status(409).json({ error: 'הפוקימון שלך מעולף — בחר מחליף', code: 'NEED_SWITCH',
      battle: await battleView(req.user.id, b) });
  // Turn-timer expiry is judged by the server deadline, not the
  // client's flag (the flag only marks the auto-action it picked).
  // First expiry auto-plays as before; consecutive expiries reaching
  // the admin limit forfeit the battle (see below, after finish()).
  // The streak only commits on a successful action, so an invalid
  // manual click cannot reset it.
  const timerCfg = await getTurnTimerConfig();
  // Never judge expiry while a move/evolution decision modal is open.
  const decisionPending = !!(activeAtStart?.pendingMoves?.length || activeAtStart?.pendingEvo);
  // Choosing a replacement is outside the timeout streak (audit N3):
  // expiry there only auto-picks a healthy teammate — it never adds a
  // streak, never faints the active and never forfeits the battle.
  // While the timer is paused (flee confirm / move-info window /
  // intro) there is no expiry at all; an over-long pause resumes
  // first (battleView enforces the cap), then expiry is judged.
  const switchChoice = forcedSwitch || !!b.voluntarySwitch;
  const timerPaused = !!b.timerPausedAt
    && now() - b.timerPausedAt <= TIMER_PAUSE_CAP_MS - (b.timerPauseAccumMs || 0);
  if (b.timerPausedAt && !timerPaused) {
    b.turnDeadlineAt = now() + Math.max(3000, b.timerPausedRemainingMs || 0);
    b.timerPausedAt = 0; b.timerPausedRemainingMs = 0;
  }
  const timedOut = !decisionPending && !timerPaused && !switchChoice
    && timerCfg.enabled && !!b.turnDeadlineAt
    && now() >= b.turnDeadlineAt - 1000;
  const prevTimeoutStreak = b.timeoutStreak || 0;
  // A replacement choice neither adds to nor resets the streak.
  const timeoutStreak = switchChoice ? prevTimeoutStreak
    : nextTimeoutStreak(prevTimeoutStreak, timedOut);
  const commitTimeoutStreak = () => { b.timeoutStreak = timeoutStreak; };
  // Field battles (owner rule 2026-12-30): expiry skips the player's
  // move and the opponent attacks — never an auto-move, never a jump
  // to the next chain battle. A 2nd consecutive expiry faints only
  // the active pokemon and ends the battle (below). A replacement
  // choice (needSwitch) still auto-switches, as before.
  const fieldBattle = b.kind === 'wild' || b.kind === 'field-trainer';
  const timeoutPass = timedOut && fieldBattle && !forcedSwitch && !b.voluntarySwitch;
  const switchTimedOut = switchChoice && !timerPaused && timerCfg.enabled
    && !!b.turnDeadlineAt && now() >= b.turnDeadlineAt - 1000;
  if (action === 'timeout' && !timeoutPass && !switchTimedOut)
    return res.status(409).json({ error: 'הטיימר עוד לא נגמר', code: 'TIMER_NOT_EXPIRED',
      battle: await battleView(req.user.id, b) });
  if (action === 'timeout' && switchTimedOut) {
    // Auto-pick the first healthy teammate; no streak, no penalty.
    const team = await userPokemon(req.user.id, 'team');
    const pick2 = team.find((t: any) => t.id !== b.activeId && t.hp > 0);
    if (!pick2) return res.status(409).json({ error: 'אין מחליף בריא', code: 'NEED_SWITCH',
      battle: await battleView(req.user.id, b) });
    switchTo = pick2.id;
    action = 'switch';
    b.log.push('⏰ הזמן לבחירת מחליף נגמר — נבחר מחליף אוטומטית, בלי עונש.');
  }
  if (timedOut && !timeoutForfeits(timeoutStreak, timerCfg))
    b.log.push(timeoutPass
      ? '⏰ הזמן נגמר — התור עבר ליריב. עוד פעם אחת ברצף והפוקימון שלך יתעלף והקרב ייגמר!'
      : timerCfg.timeoutsToForfeit > 0
        ? `⏰ הזמן נגמר — פעולה אוטומטית. (אזהרה ${timeoutStreak}/${timerCfg.timeoutsToForfeit} — תפוגה נוספת ברצף תפסיד את הקרב)`
        : '⏰ הזמן נגמר — פעולה אוטומטית.');
  if (timeoutPass && fieldTimeoutOutcome(timeoutStreak, timerCfg) === 'pass')
    action = '__timeout_pass'; // whatever was clicked late is skipped
  const turnIndex = b.turn || 0; // 0 = first turn (Quick Ball)
  if (!forcedSwitch && startOutcome !== 'lost') b.turn = turnIndex + 1;
  let move = req.body?.move;
  let opp = ensureFighter(b.opponents[b.idx]);
  // The applied bonus is the battle's weather snapshot — the same
  // weather battleView displays — never the zone's static label.
  const weather = await battleWeather(b);
  const logEvents = (events: { text: string }[]) => { for (const e of events) b.log.push(e.text); };
  // EXP-by-damage attribution context: while set, HP removed from the
  // foe is credited to that team member. Player moves credit the
  // active pokemon; foe self-damage (recoil/confusion) and weather
  // credit nobody; residuals credit whoever inflicted the condition.
  let damageCredit: string | null = null;
  const creditFoeDamage = (foe: Fighter, before: number, after: number) => {
    if (!damageCredit) return;
    b.damageBy = b.damageBy || {};
    recordDamage(b.damageBy, foe.uid || '', damageCredit, before, after);
  };
  // Divide a foe's EXP pool by damage dealt and grant each share.
  // Boosts are already inside totalXp; grantXp stops at level 100, so
  // a maxed member's share simply does not accumulate.
  const awardFoeXp = async (foe: Fighter, totalXp: number,
    opts: { preserveHpOnLevelUp?: boolean } = {}) => {
    const shares = splitExp(totalXp, (b.damageBy || {})[foe.uid || ''], b.activeId);
    const xpEvents: string[] = [];
    const xpShares: any[] = [];
    for (const share of shares) {
      if (share.exp <= 0) continue;
      const before = (await loadInstance(share.instanceId).catch(() => null))?.pub;
      if (!before) continue;
      const events = await grantXp(share.instanceId, share.exp, opts);
      xpEvents.push(...events);
      xpShares.push({ instanceId: share.instanceId, name: before.name,
        hebrew: before.hebrew, damage: share.damage, pct: share.pct, exp: share.exp });
      b.log.push(before.level >= 100
        ? `⭐ ${displayName(before)} גרם ${share.pct}% מהנזק אבל ברמה 100 — EXP לא מצטבר.`
        : `⭐ ${displayName(before)} קיבל +${share.exp} EXP (${share.pct}% מהנזק ל${displayName(foe)})!`);
      if (events.some(e => e.startsWith('level'))) b.log.push(opts.preserveHpOnLevelUp
        ? `${displayName(before)} עלה רמה! ה־HP נשמר כמות שהוא.`
        : `${displayName(before)} עלה רמה והתמלא ב־HP מלא! 💚`);
      if (events.some(e => e.startsWith('evolved'))) b.log.push(`✨ ${displayName(before)} התפתח!`);
      if (events.some(e => e.startsWith('evo-pending'))) b.log.push(`✨ ${displayName(before)} רוצה להתפתח!`);
    }
    return { xpEvents, xpShares };
  };

  const makePlayerSide = async (): Promise<Side> => {
    const loaded = (await loadInstance(b.activeId))!;
    const pub = loaded.pub;
    const st = playerStateOf(b);
    const side: Side = {
      isPlayer: true, name: pub.name, types: b.playerTransform ? b.playerTransform.types : pub.types, abilities: pub.abilities || [],
      gender: pub.gender, happiness: pub.happiness ?? 70,
      weightHg: loaded.species.weight || 0,
      level: pub.level,
      stats: b.playerTransform ? { ...b.playerTransform.stats, hp: pub.stats.hp } : pub.stats,
      moves: b.playerTransform ? b.playerTransform.moves : pub.moves,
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
    const foeRef = opp;
    const side: Side = {
      isPlayer: false, name: opp.name, types: opp.types, abilities: opp.abilities || [],
      gender: opp.gender || 'genderless', happiness: opp.happiness ?? 70,
      weightHg: opp.weightHg || 0,
      level: opp.level, stats: opp.stats, moves: opp.moves,
      hp: opp.hp, maxHp: opp.maxHp, status: opp.status, sleepTurns: opp.sleepTurns || 0,
      toxicCounter: opp.toxicCounter || 0, volatile: ensureVolatile(opp.volatile),
      stages: { ...defaultStages(), ...(opp.stages || {}) },
      setHp: async (hp: number) => { const before = side.hp;
        side.hp = Math.max(0, Math.min(side.maxHp, Math.floor(hp))); foeRef.hp = side.hp;
        creditFoeDamage(foeRef, before, side.hp); },
      sync: () => {
        // Residual-condition onset during a credited player action:
        // remember the inflictor so end-of-turn ticks credit them
        // even after they switch out.
        const pv = ensureVolatile(foeRef.volatile), nv = side.volatile;
        const afflicted = (v: any, st: string) => !!(st || v.leechSeed || v.trapTurns > 0
          || v.cursed || v.nightmare || v.perishTurns > 0 || v.saltCure || v.octolock);
        if (damageCredit && foeRef.uid && afflicted(nv, side.status)
          && !afflicted(pv, foeRef.status)) {
          b.foeAfflictedBy = b.foeAfflictedBy || {};
          b.foeAfflictedBy[foeRef.uid] = damageCredit;
        }
        foeRef.status = side.status; foeRef.sleepTurns = side.sleepTurns;
        foeRef.toxicCounter = side.toxicCounter; foeRef.volatile = side.volatile;
        foeRef.stages = side.stages; foeRef.hp = side.hp;
        foeRef.types = side.types; foeRef.stats = side.stats; foeRef.moves = side.moves;
      },
    };
    return side;
  };

  // Execute one move. PP is deducted only once the pokemon actually gets
  // to move (not while asleep/paralyzed/flinched/confused-self-hit) and
  // Switch-in hazards + healing wish, shared by every switch path.
  const playerSwitchIn = async () => {
    b.field = ensureField(b.field);
    const loaded = await loadInstance(b.activeId);
    if (!loaded) return;
    const pub = loaded.pub;
    let hpNow = pub.hp;
    if (b.field.player.healingWish && pub.hp > 0) {
      b.field.player.healingWish = false;
      hpNow = pub.maxHp;
      await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [pub.maxHp, b.activeId]);
      const st = playerStateOf(b); st.status = ''; st.sleepTurns = 0;
      b.log.push(`משאלת הריפוי ריפאה את ${displayName(pub)} לגמרי!`);
    } else {
      const hz = hazardOnSwitch(b.field.player, pub.types, pub.maxHp,
        (t) => typeEffectiveness(t, pub.types));
      hz.texts.forEach(t => b.log.push(t));
      if (hz.damage > 0 && pub.hp > 0) {
        hpNow = Math.max(0, pub.hp - hz.damage);
        await run('UPDATE pokemon_instances SET hp=? WHERE id=?',
          [hpNow, b.activeId]);
      }
      if (hz.status && pub.hp > hz.damage) {
        const st = playerStateOf(b);
        if (!st.status) { st.status = hz.status; b.playerStatus = hz.status; }
      }
      if (hz.speedDrop) {
        b.playerStages = { ...defaultStages(), ...(b.playerStages || {}) };
        b.playerStages.spe = Math.max(-6, (b.playerStages.spe || 0) - 1);
      }
    }
    // Switch-in ability, after hazards (no activation if they KO'd it).
    if (hpNow > 0) {
      const st = playerStateOf(b);
      const entry: any = { ...pub, hp: hpNow, status: st.status,
        sleepTurns: st.sleepTurns, toxicCounter: st.toxicCounter || 0,
        volatile: ensureVolatile(b.playerVolatile),
        stages: { ...defaultStages(), ...(b.playerStages || {}) } };
      entry.volatile.entryOnceUsed = !!(b.playerEntryOnce || {})[b.activeId];
      const foeNow = ensureFighter(b.opponents[b.idx]);
      const foeEntry: any = foeNow && foeNow.hp > 0
        ? { ...foeNow, volatile: ensureVolatile(foeNow.volatile),
            stages: { ...defaultStages(), ...(foeNow.stages || {}) } }
        : null;
      b.log.push(...applyEntryAbility(entry, foeEntry, b.field,
        { entrySide: b.field.player, opponentSide: b.field.foe }));
      b.playerVolatile = entry.volatile; b.playerStages = entry.stages;
      if (entry.volatile.entryOnceUsed) {
        b.playerEntryOnce = b.playerEntryOnce || {};
        b.playerEntryOnce[b.activeId] = true;
      }
      if (foeEntry) { foeNow.volatile = foeEntry.volatile; foeNow.stages = foeEntry.stages; }
    }
  };
  const foeSwitchIn = async () => {
    b.field = ensureField(b.field);
    const foe = ensureFighter(b.opponents[b.idx]);
    if (!foe || foe.hp <= 0) return;
    if (b.field.foe.healingWish) {
      b.field.foe.healingWish = false;
      foe.hp = foe.maxHp; foe.status = ''; foe.sleepTurns = 0;
      b.log.push(`משאלת הריפוי ריפאה את ${displayName(foe)} לגמרי!`);
    } else {
      const hz = hazardOnSwitch(b.field.foe, foe.types, foe.maxHp,
        (t) => typeEffectiveness(t, foe.types));
      hz.texts.forEach(t => b.log.push(t));
      if (hz.damage > 0) { const before = foe.hp;
        foe.hp = Math.max(0, foe.hp - hz.damage);
        b.damageBy = b.damageBy || {};
        recordDamage(b.damageBy, foe.uid || '', b.activeId, before, foe.hp); }
      if (hz.status && foe.hp > 0 && !foe.status) foe.status = hz.status;
      if (hz.speedDrop) {
        foe.stages = { ...defaultStages(), ...(foe.stages || {}) };
        foe.stages.spe = Math.max(-6, (foe.stages.spe || 0) - 1);
      }
    }
    // Switch-in ability, after hazards (no activation if they KO'd it).
    if (foe.hp > 0) {
      const entry: any = { ...foe, volatile: ensureVolatile(foe.volatile),
        stages: { ...defaultStages(), ...(foe.stages || {}) } };
      const loaded = await loadInstance(b.activeId).catch(() => null);
      const pub = loaded?.pub;
      const st = playerStateOf(b);
      const playerEntry: any = pub && pub.hp > 0
        ? { ...pub, status: st.status, sleepTurns: st.sleepTurns,
            toxicCounter: st.toxicCounter || 0,
            volatile: ensureVolatile(b.playerVolatile),
            stages: { ...defaultStages(), ...(b.playerStages || {}) } }
        : null;
      b.log.push(...applyEntryAbility(entry, playerEntry, b.field,
        { entrySide: b.field.foe, opponentSide: b.field.player }));
      foe.volatile = entry.volatile; foe.stages = entry.stages;
      if (playerEntry) {
        b.playerVolatile = playerEntry.volatile;
        b.playerStages = playerEntry.stages;
      }
    }
  };
  // Execute one move through the shared engine (battle-move.ts) — the
  // same code live PvP uses, so every move effect behaves identically.
  const executeMove = async (attacker: Side, defender: Side, moveName: string,
    deductPp: (md: any) => Promise<boolean>,
    opts: { defenderMoved?: boolean; bypassPrecheck?: boolean;
      defenderMoveName?: string } = {}) => {
    b.field = ensureField(b.field);
    const atkSide = attacker.isPlayer ? b.field.player : b.field.foe;
    const defSide = attacker.isPlayer ? b.field.foe : b.field.player;
    const prevCredit = damageCredit;
    damageCredit = attacker.isPlayer ? b.activeId : null;
    let outcome: Awaited<ReturnType<typeof executeMoveCore>>;
    try {
    outcome = await executeMoveCore(attacker as MoveActor, defender as MoveActor,
      moveName, {
        field: b.field, atkSide, defSide,
        defenderMoved: opts.defenderMoved,
        defenderMoveName: opts.defenderMoveName,
        defenderMoveDef: opts.defenderMoveName ? await moveDef(opts.defenderMoveName) : undefined,
        getMoveDef: moveDef, log: (t: string) => b.log.push(t), deductPp,
        weatherBonusType: weather?.bonusType,
        cureTeam: () => {
          for (const st of Object.values(b.playerStates || {})) {
            st.status = ''; st.sleepTurns = 0; st.toxicCounter = 0;
          }
          b.playerStatus = '';
        },
      }, { bypassPrecheck: opts.bypassPrecheck });
    } finally { damageCredit = prevCredit; }
    if (outcome.payday) {
      b.paydaySilver = (b.paydaySilver || 0) + outcome.payday;
      await addCurrency(req.user.id, 'silver', outcome.payday);
      b.log.push(`אספת ${outcome.payday} כסף מה־payday!`);
    }
    if (outcome.sketchMove && attacker.isPlayer) {
      const loaded = await loadInstance(b.activeId);
      if (loaded) {
        const moves = loaded.pub.moves.map((m: string) => m === 'sketch' ? outcome.sketchMove! : m);
        await run('UPDATE pokemon_instances SET moves=? WHERE id=?',
          [JSON.stringify(moves), b.activeId]);
      }
    }
    if (outcome.transformed && attacker.isPlayer)
      b.playerTransform = { types: attacker.types, stats: attacker.stats, moves: attacker.moves };
    // Switch-out / phazing outcomes
    if (outcome.switchOut && attacker.isPlayer && attacker.hp > 0) {
      const team = await userPokemon(req.user.id, 'team');
      if (team.some(p => p.id !== b.activeId && p.hp > 0)) {
        b.voluntarySwitch = true; b.batonPass = !!outcome.batonPass;
        b.log.push('בחר מחליף!');
      }
    } else if (outcome.switchOut && !attacker.isPlayer && attacker.hp > 0) {
      const alive = b.opponents.map((o, i) => ({ o, i }))
        .filter(x => x.i !== b.idx && x.o.hp > 0);
      if (alive.length) {
        const next = pick(alive);
        [b.opponents[b.idx], b.opponents[next.i]] = [b.opponents[next.i], b.opponents[b.idx]];
        opp = ensureFighter(b.opponents[b.idx]);
        b.log.push(`היריב החליף ל${displayName(b.opponents[b.idx])}!`);
        await foeSwitchIn();
      }
    }
    if (outcome.phaze && defender.hp > 0) {
      if (defender.isPlayer) {
        const team = await userPokemon(req.user.id, 'team');
        const bench = team.filter(p => p.id !== b.activeId && p.hp > 0);
        if (bench.length) {
          const next = pick(bench);
          clearPlayerVolatile(b); b.playerTransform = null;
          b.activeId = next.id; playerStateOf(b);
          b.log.push(`${displayName(next)} נגרר לקרב!`);
          await playerSwitchIn();
        }
      } else if (b.kind === 'wild') {
        b.phazeEnd = true;
        b.log.push(`${defender.name} גורש מהקרב!`);
      } else {
        const alive = b.opponents.map((o, i) => ({ o, i }))
          .filter(x => x.i !== b.idx && x.o.hp > 0);
        if (alive.length) {
          const next = pick(alive);
          [b.opponents[b.idx], b.opponents[next.i]] = [b.opponents[next.i], b.opponents[b.idx]];
          opp = ensureFighter(b.opponents[b.idx]);
          b.log.push(`${displayName(b.opponents[b.idx])} נגרר לקרב!`);
          await foeSwitchIn();
        }
      }
    }
    return outcome;
  };
  const deductPlayerPp = async (moveName: string, md: any) => {
    if (!ppAppliesToBattle(b.kind)) return true; // field battles: no PP
    const maxPp = Math.max(1, Number(md.pp) || 20);
    const pp = await readMovePp(b.activeId);
    const current = Math.max(0, Math.min(maxPp, pp[moveName] ?? maxPp));
    if (current <= 0) return false;
    pp[moveName] = current - 1;
    await writeMovePp(b.activeId, pp);
    return true;
  };
  const deductOppPp = async (moveName: string, md: any) => {
    if (!ppAppliesToBattle(b.kind)) return true; // field battles: no PP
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
      if (ppAppliesToBattle(b.kind) && ((opp.pp || {})[m] ?? Math.max(1, Number(md.pp) || 20)) <= 0) continue;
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
  const opponentTurn = async (chosenMove?: string, defenderMoved = true,
    defenderMoveName?: string) => {
    opp = ensureFighter(b.opponents[b.idx]);
    if (opp.hp <= 0) return;
    const player = await makePlayerSide();
    if (player.hp <= 0) return;
    const oppMove = chosenMove || await chooseOpponentMove();
    await executeMove(makeOppSide(), player, oppMove, (md) => deductOppPp(oppMove, md),
      { defenderMoved, defenderMoveName });
  };
  const battleSpeed = (side: Side) => {
    b.field = ensureField(b.field);
    const sf = side.isPlayer ? b.field.player : b.field.foe;
    let spe = combatantSpeed(side);
    if (sf.tailwindTurns > 0) spe *= 2;
    if (side.volatile.trappedBy && false) spe = spe;
    return spe;
  };
  // End-of-turn residuals, faster side first: poison 1/8, badly-poisoned
  // escalating n/16, burn 1/16, curse/nightmare 1/4, leech/trap 1/8,
  // ingrain heal, perish countdown, yawn -> sleep, volatile countdowns.
  const endOfTurn = async () => {
    b.field = ensureField(b.field);
    const player = await makePlayerSide();
    const foe = makeOppSide();
    const order = b.field.trickRoomTurns > 0 ? 1 : -1;
    const sides = [player, foe].sort((x, y) => order * (battleSpeed(x) - battleSpeed(y)));
    for (const side of sides) {
      const other = side === player ? foe : player;
      damageCredit = side === foe
        ? (b.foeAfflictedBy || {})[ensureFighter(b.opponents[b.idx]).uid || ''] || null
        : null;
      const events = endTurnResiduals(side, other.hp > 0);
      for (const e of events) {
        if (e.damage && side.hp > 0) await side.setHp(side.hp - e.damage);
        if (e.heal && side.hp > 0) await side.setHp(side.hp + e.heal);
        if (e.healOpponent && other.hp > 0) await other.setHp(other.hp + e.healOpponent);
        b.log.push(e.text);
      }
      side.sync(); other.sync();
    }
    damageCredit = null;
    // Field tick: weather chip, grassy heal, wish / future sight landing.
    // Weather/future-sight damage credits nobody (future sight's user
    // is not tracked); the pool falls back to damage shares recorded.
    const p2 = await makePlayerSide(); const f2 = makeOppSide();
    for (const e of fieldEndTurn(b.field, [
      { name: p2.name, types: p2.types, hp: p2.hp, maxHp: p2.maxHp, status: p2.status, abilities: p2.abilities, volatile: p2.volatile },
      { name: f2.name, types: f2.types, hp: f2.hp, maxHp: f2.maxHp, status: f2.status, abilities: f2.abilities, volatile: f2.volatile },
    ])) {
      const side = e.side === 0 ? p2 : f2;
      if (e.damage && side.hp > 0) await side.setHp(side.hp - e.damage);
      if (e.heal && side.hp > 0) await side.setHp(side.hp + e.heal);
      b.log.push(e.text);
    }
    for (const side of [p2, f2]) {
      side.volatile.damageTakenThisTurn = 0;
      side.volatile.statDroppedThisTurn = false;
      side.volatile.endureTurn = false;
      side.volatile.destinyBond = false;
      if (side.volatile.roosted) { side.volatile.roosted = false; side.volatile.typesOverride = []; }
      side.sync();
    }
    opp = ensureFighter(b.opponents[b.idx]);
  };

  const finish = async (result: string, extra: any = {}) => {
    // Idempotent per battleId (audit items 5+6): a second finish for
    // the same battle replays the recorded result — no second history
    // row, no second penalty, no second counter move. The map entry
    // is removed only if it still holds THIS battle.
    if (b.finished) {
      const last = lastBattleResults.get(req.user.id);
      if (last?.battleId === b.id) return res.json(last.payload);
      return res.status(409).json({ error: 'הקרב כבר הסתיים', code: 'STALE_BATTLE' });
    }
    b.finished = true;
    commitTimeoutStreak();
    if (battles.get(req.user.id) === b) battles.delete(req.user.id);
    // Loss penalty: whole team fainted -> flat Silver charge (admin-set,
    // default 100), capped at the balance so it never goes negative.
    // Charged here once, centrally, for every 'lost' path.
    if (result === 'lost' && extra.lossPenalty === undefined) {
      const u = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
      const isTrainer = b.kind === 'field-trainer' && b.fieldTrainer;
      const cfg = await getLossPenaltyConfig();
      const charge = isTrainer
        ? trainerLossDrain(Number(u?.silver) || 0, b.fieldTrainer.lossSilverPct ?? 10)
        : lossCharge(Number(u?.silver) || 0, cfg.silver);
      extra = { ...extra, __lossCharge: charge };
      extra = { ...extra, lossPenalty: charge, lossPenaltyConfigured: isTrainer ? charge : cfg.silver, ...(isTrainer ? { fieldTrainerLossPct: b.fieldTrainer.lossSilverPct ?? 10 } : {}) };
      b.log.push(charge > 0
        ? (isTrainer ? `הפסדת ל${b.fieldTrainer.name} — הוא לקח ${charge} כסף (${b.fieldTrainer.lossSilverPct ?? 10}% מהכסף שלך).` : `הפסדת בקרב — שילמת ${charge} כסף.`)
        : 'הפסדת בקרב.');
    }
    // History row id IS the battle id: ON CONFLICT DO NOTHING makes
    // the record (and therefore every counter derived from it) land
    // exactly once, and the loss penalty commits in the same tx.
    const lossChargeAmt = Number(extra.__lossCharge || 0);
    delete extra.__lossCharge;
    await tx(async () => {
      const inserted = await run(
        `INSERT INTO battle_history (id,user_id,kind,opponent,result,created_at)
         VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id`,
        [b.id, req.user.id, b.kind, b.label, result, now()]);
      if (inserted?.length && lossChargeAmt > 0)
        await addCurrency(req.user.id, 'silver', -lossChargeAmt);
    });
    const opponent = { speciesId: opp.speciesId, name: opp.name, hebrew: opp.hebrew, types: opp.types,
      level: opp.level, sprite: opp.sprite, artwork: opp.artwork, shiny: opp.shiny, ivPercent: opp.ivPercent,
      ivGrade: ivGrade(opp.ivPercent), nature: opp.nature,
      rarity: opp.rarity, rarityHe: opp.rarityHe,
      hp: opp.hp, maxHp: opp.maxHp, status: opp.status || '',
      confusion: ensureVolatile(opp.volatile).confusionTurns > 0,
      cursed: ensureVolatile(opp.volatile).cursed, volatile: ensureVolatile(opp.volatile),
      statusTags: statusTagsOf(makeOppSide()), ailments: ailmentsDetail(makeOppSide()) };
    // HP in the response comes straight from the DB: a fainted pokemon
    // stays fainted after fleeing/losing — never shown back at full HP.
    const activeAfter = (await loadInstance(b.activeId).catch(() => null))?.pub || null;
    if (activeAfter) activeAfter.pendingMoveDetails = await pendingMoveDetails(activeAfter);
    const fieldBattles = (b.kind === 'wild' || b.kind === 'field-trainer')
      ? await fieldBattleStats(req.user.id) : null;
    // Fast chain: prepare + start the NEXT field battle inside this
    // same response, so the client swaps arenas with no second round
    // trip and no searching screen. Only on win/catch, only when the
    // client asked (fast mode), never over a live battle.
    let nextBattle: any = null;
    const chainNext = (req.body as any)?.chainNext;
    if (chainNext && (result === 'won' || result === 'caught')
      && (b.kind === 'wild' || b.kind === 'field-trainer')
      && !activeAfter?.pendingEvo && !activeAfter?.pendingMoves?.length) {
      try {
        const savedBody = req.body;
        req.body = { zone: chainNext.zone || b.zone, levelLow: chainNext.levelLow ?? b.levelLow };
        const t: any = await wildTarget(req);
        req.body = savedBody;
        if (!t.error) {
          const reserved = reservedNext.get(req.user.id);
          reservedNext.delete(req.user.id);
          const prepared: any = reserved && reserved.zone === t.zone.id && reserved.levelLow === t.levelLow
            ? await reserved.promise
            : await prepareWildEncounter(req, t.zone, t.levelLow, t.levelHigh);
          if (prepared && !prepared.error) {
            await commitWildEncounter(req, prepared);
            nextBattle = await startBattle(req, res, prepared.kind, prepared.label,
              prepared.fighters, prepared.rewardSilver, prepared.extra, { returnBattle: true });
          }
        }
      } catch { nextBattle = null; }
    }
    // Fast chain: nextBattle already carries fresh team+inventory, so
    // the finish payload skips duplicating them (smaller, faster swap).
    const payload = { battle: null, battleId: b.id, result, log: b.log.slice(-10), opponent, nextBattle,
      ev: b.evGained || {}, activeAfter,
      team: nextBattle ? undefined : await userPokemon(req.user.id, 'team'),
      inventory: nextBattle ? undefined : await inventory(req.user.id),
      kind: b.kind, label: b.label,
      zone: b.zone, levelLow: b.levelLow,
      fieldBattles, fieldBattleNumber: fieldBattles?.total ?? null, fieldTrainer: b.fieldTrainer || null, ...extra };
    lastBattleResults.set(req.user.id, { battleId: b.id, payload, at: now() });
    res.json(payload);
  };
  // Every field-battle drop also lands in notifications (with the item
  // sprite), not only the battle log/toast — the bell is the record.
  // ONE notification listing every reward the battle paid (silver/gold/
  // candies/items/badge/catch) — money drops were missing from the bell.
  const notifyBattleRewards = async (r: { silver?: number; gold?: number; candies?: number;
      itemIds?: ({ id: string; qty: number; he?: string; sprite?: string } | string | null)[]; badge?: string | null; caughtName?: string | null }) => {
    const items = [];
    let image = '';
    for (const entry of r.itemIds || []) {
      if (!entry) continue;
      const id = typeof entry === 'string' ? entry : entry.id;
      const qty = typeof entry === 'string' ? 1 : entry.qty;
      const it = await getItem(id);
      items.push({ he: (entry as any).he || it?.he || id, qty });
      if (!image) image = (entry as any).sprite || it?.sprite || `/sprites/items/${id}.png`;
    }
    const body = battleRewardBody(b.kind, { ...r, items });
    if (!body) return;
    if (!image) image = `/sprites/items/${(r.gold || 0) > 0 ? 'star-piece' : (r.candies || 0) > 0 ? 'rare-candy' : 'nugget'}.png`;
    await notify(req.user.id, body, battleRewardKind(b.kind), image);
  };
  // All field-battle drops are admin-editable in the "דרופים" tab
  // (drops-config.ts): apricorn, mega/primal/plate/form/evo items,
  // a regular consumable, plus gold/candies currency rolls.
  type ItemDrop = { id: string; qty: number } | null;
  const giveDrop = async (id: string, qty: number, icon: string): Promise<ItemDrop> => {
    await giveItem(req.user.id, id, qty);
    b.log.push(`${icon} מצאת ${(await getItem(id))?.he || id} ×${qty} אחרי הקרב!`);
    return { id, qty };
  };
  const apricornDrop = async (): Promise<ItemDrop> => {
    if (b.kind !== 'wild') return null;
    const cfg = await dropsCfg();
    if (!rollChance(cfg.apricornChancePct)) return null;
    return giveDrop(APRICORNS[Math.floor(Math.random() * APRICORNS.length)].id, cfg.apricornQty, '🌰');
  };
  const EVO_DROP_ITEMS = ['fire-stone','water-stone','thunder-stone','leaf-stone',
    'moon-stone','sun-stone','shiny-stone','dusk-stone','dawn-stone','ice-stone',
    'sweet-apple','tart-apple','syrupy-apple','galarica-cuff','galarica-wreath',
    'auspicious-armor','malicious-armor','scroll-of-darkness','scroll-of-waters',
    'unremarkable-teacup','masterpiece-teacup','chipped-pot','cracked-pot',
    'black-augurite','peat-block','metal-alloy','linking-cord',
    'strawberry-sweet','love-sweet','berry-sweet','clover-sweet','flower-sweet',
    'star-sweet','ribbon-sweet'];
  const formDrop = async (): Promise<ItemDrop> => {
    if (b.kind !== 'wild') return null;
    const cfg = await dropsCfg();
    const pools: [number, number, string[]][] = [
      // Mega drops are always the one generic stone; the player converts
      // it into the specific stone they want (see /api/items/convert-mega-stone).
      [cfg.megaStoneDropPct, cfg.megaStoneQty, [GENERIC_MEGA_STONE_ID]],
      [cfg.primalDropPct, cfg.primalQty, [...new Set(FORM_CHANGES.filter(f => f.kind === 'primal').map(f => f.itemId))]],
      [cfg.plateDropPct, cfg.plateQty, [...new Set(FORM_CHANGES.filter(f => f.kind === 'plate').map(f => f.itemId))]],
      [cfg.formItemDropPct, cfg.formItemQty, [...new Set(FORM_CHANGES.filter(f => f.kind === 'form').map(f => f.itemId))]],
      [cfg.evoItemDropPct, cfg.evoItemQty, EVO_DROP_ITEMS],
    ];
    for (const [pct, qty, pool] of pools)
      if (pool.length && rollChance(pct))
        return giveDrop(pool[Math.floor(Math.random() * pool.length)], qty, '💎');
    return null;
  };
  const regularDrop = async (): Promise<ItemDrop> => {
    if (b.kind !== 'wild') return null;
    const cfg = await dropsCfg();
    if (!rollChance(cfg.regularItemChancePct)) return null;
    return giveDrop(REGULAR_DROP_ITEMS[Math.floor(Math.random() * REGULAR_DROP_ITEMS.length)],
      cfg.regularItemQty, '🎒');
  };
  // Admin-added item drops (battle page editor): each entry rolls
  // independently; unknown catalog ids are skipped, never granted.
  const customItemDrops = async (): Promise<ItemDrop[]> => {
    if (b.kind !== 'wild') return [];
    const cfg = await dropsCfg();
    const out: ItemDrop[] = [];
    for (const d of rollCustomDrops(cfg)) {
      if (!(await getItem(d.itemId))) continue;
      out.push(await giveDrop(d.itemId, d.qty, '🎁'));
    }
    return out;
  };
  // Gold + candies currency drops (field battles only).
  const currencyDrops = async () => {
    if (b.kind !== 'wild') return { gold: 0, candies: 0 };
    const cfg = await dropsCfg();
    const gold = rollAmount(cfg.goldChancePct, cfg.goldMin, cfg.goldMax);
    const candies = rollAmount(cfg.candiesChancePct, cfg.candiesMin, cfg.candiesMax);
    if (gold > 0) { await addCurrency(req.user.id, 'gold', gold); b.log.push(`⭐ מצאת ${gold} זהב אחרי הקרב!`); }
    if (candies > 0) { await addCurrency(req.user.id, 'candies', candies); b.log.push(`🍬 מצאת ${candies} ממתקים אחרי הקרב!`); }
    return { gold, candies };
  };
  // Drop detail for the client toast/result chip: name + sprite + qty.
  const dropDetail = async (drops: ItemDrop[]) => {
    const out: any[] = [];
    for (const d of drops) {
      if (!d) continue;
      const it = await getItem(d.id);
      out.push({ itemId: d.id, qty: d.qty, he: it?.he || d.id, en: it?.en || d.id,
        kind: it?.kind || '', sprite: it?.sprite || '' });
    }
    return out;
  };
  const blockedItem = async (error: string) => res.status(400).json({ error, consumed: false,
    itemId, itemQty: itemId ? await itemQty(req.user.id, itemId) : 0,
    inventory: await inventory(req.user.id), battle: await battleView(req.user.id, b) });

  // Consecutive turn-timer expiries reached the admin limit: the
  // battle is forfeited and charged exactly like a team wipe
  // (finish('lost') applies the loss penalty centrally).
  if (timedOut && timeoutForfeits(timeoutStreak, timerCfg)) {
    if (timeoutPass) {
      // Only the active pokemon faints; the rest of the team is
      // untouched, and the battle ends here (no chain advance).
      const fainted = (await loadInstance(b.activeId).catch(() => null))?.pub;
      await run('UPDATE pokemon_instances SET hp=0 WHERE id=?', [b.activeId]);
      b.log.push(`⏰ הזמן נגמר ${timeoutStreak} פעמים ברצף — ${fainted ? displayName(fainted) : 'הפוקימון שלך'} התעלף מחוסר פעולה והקרב נגמר!`);
    } else
      b.log.push(`⏰ הזמן נגמר ${timeoutStreak} פעמים ברצף — הקרב אבוד בגלל חוסר פעולה!`);
    return finish('lost', { timeoutForfeit: true, timeoutStreak,
      timeoutsToForfeit: timerCfg.timeoutsToForfeit });
  }
  // Active already fainted with nobody healthy left (however it got
  // there): the battle is lost, whatever action was attempted.
  if (startOutcome === 'lost') { b.log.push('כל הצוות התעלף…'); return finish('lost'); }
  if (action === 'run') {
    if (b.kind !== 'wild' && b.kind !== 'field-trainer') return res.status(400).json({ error: 'אי אפשר לברוח מהקרב הזה' });
    const runVol = ensureVolatile(b.playerVolatile);
    if (runVol.trapTurns > 0 || runVol.ingrain || runVol.trappedBy)
      return res.status(400).json({ error: runVol.ingrain ? 'הפוקימון מושרש ולא יכול לברוח' : 'הפוקימון לכוד ולא יכול לברוח',
        battle: await battleView(req.user.id, b) });
    const playerSide = await makePlayerSide();
    const chance = fleeChance(combatantSpeed(playerSide), combatantSpeed(makeOppSide()),
      playerSide.level, opp.level, b.fleeAttempts || 0);
    if (Math.random() * 100 < chance) {
      // Cost: admin-set % of current Silver, charged only on success.
      const cfg = await getFleeConfig();
      const u = await one('SELECT silver FROM users WHERE id=?', [req.user.id]);
      const cost = fleeCost(Number(u?.silver) || 0, cfg.costPct);
      if (cost > 0) await addCurrency(req.user.id, 'silver', -cost);
      b.log.push(cost > 0 ? `ברחת מהקרב! שילמת ${cost} כסף (${cfg.costPct}%).` : 'ברחת מהקרב!');
      return finish('fled', { fleeCost: cost, fleeChance: chance, fleeCostPct: cfg.costPct });
    }
    // Failed escape consumes the turn: opponent attacks, residuals tick.
    b.fleeAttempts = (b.fleeAttempts || 0) + 1;
    b.log.push(`ניסיון הבריחה נכשל! (סיכוי ${chance}%)`);
    await opponentTurn();
    await endOfTurn();
    action = '__flee_failed';
  }
  if (action === 'switch') {
    if (switchTo === b.activeId) return res.status(400).json({ error: 'הפוקימון הזה כבר בקרב',
      battle: await battleView(req.user.id, b) });
    const target = await loadInstance(switchTo);
    if (!target || target.row.user_id !== req.user.id || target.row.location !== 'team' || target.pub.hp <= 0)
      return res.status(400).json({ error: 'החלפה לא תקינה', battle: await battleView(req.user.id, b) });
    const switchVol = ensureVolatile(b.playerVolatile);
    // Trap/ingrain block a voluntary switch, never the forced
    // replacement of a fainted active.
    if (!forcedSwitch && !b.voluntarySwitch
      && (switchVol.trapTurns > 0 || switchVol.ingrain || switchVol.trappedBy))
      return res.status(400).json({ error: switchVol.ingrain ? 'הפוקימון מושרש ולא יכול להתחלף' : 'הפוקימון לכוד ולא יכול להתחלף',
        battle: await battleView(req.user.id, b) });
    const wasVoluntary = !!b.voluntarySwitch;
    const keepBaton = wasVoluntary && b.batonPass
      ? { volatile: ensureVolatile(b.playerVolatile), stages: { ...b.playerStages } } : null;
    clearPlayerVolatile(b); // confusion/curse/stages end on switch-out
    if (keepBaton) {
      b.playerVolatile = keepBaton.volatile; b.playerStages = keepBaton.stages;
    }
    b.playerTransform = null;
    b.activeId = switchTo;
    b.needSwitch = false; b.voluntarySwitch = false; b.batonPass = false;
    playerStateOf(b); // restore this member's major status, if any
    b.log.push(`החלפת ל${displayName(target.pub)}!`);
    await playerSwitchIn();
    if (!wasVoluntary && switchGivesOpponentTurn(forcedSwitch)) {
      // Voluntary switching costs the turn: the opponent attacks the
      // newcomer. A forced replacement after a faint does not — the
      // battle simply continues with the chosen pokemon.
      await opponentTurn();
      await endOfTurn();
    }
  } else if (action === 'catch') {
    if (b.kind !== 'wild') return res.status(400).json({ error: 'אפשר לתפוס רק פוקימון פראי' });
    const ball = await getItem(itemId);
    if (!ball || ball.kind !== 'ball') return res.status(400).json({ error: 'בחר כדור' });
    const room = await receiveRoom(req.user);
    if (!room.canReceive) return blockedItem(pcFullError(room));
    if ((await itemQty(req.user.id, itemId)) < 1)
      return res.status(400).json({ error: 'אין כדור כזה בתיק' });
    const sp = await getSpecies(opp.speciesId);
    const clock = await clockNow();
    const activeNow2 = (await loadInstance(b.activeId).catch(() => null))?.pub;
    const alreadyCaught = !!(await one('SELECT 1 AS x FROM pokemon_instances WHERE user_id=? AND species_id=? LIMIT 1', [req.user.id, opp.speciesId]));
    const mult = itemId === 'master-ball' ? 255 : ballMultiplier(itemId, ball.power || 1, {
      turn: turnIndex, isNight: nightActive(clock), zone: b.zone,
      targetTypes: opp.types, targetLevel: opp.level,
      playerLevel: activeNow2?.level || 1, targetSpeciesId: opp.speciesId,
      alreadyCaught, targetStatus: opp.status,
      targetWeightHg: sp?.weight || 0, targetBaseSpeed: sp?.base?.spe || 0,
      sameSpeciesAsActive: activeNow2?.speciesId === opp.speciesId,
      activeGender: activeNow2?.gender, targetGender: opp.gender,
    });
    // The roll is exactly the breakdown the capture meter displayed:
    // species captureRate x HP factor x ball multiplier x status bonus.
    const attempt = captureBreakdown({
      captureRate: sp?.captureRate ?? 45, hp: opp.hp, maxHp: opp.maxHp,
      ballMultiplier: mult, status: opp.status || '',
    });
    b.lastCaptureAttempt = { itemId, ...attempt };
    if (Math.random() < attempt.chance) {
      const happy = ballHappiness(itemId);
      // Atomic catch (audit items 1+2): ball consumption and pokemon
      // creation commit together, and the created pokemon carries the
      // encounter's exact IVs + nature — the IV%/grade the player saw
      // is the IV%/grade they keep. If the ball is gone (parallel
      // duplicate), nothing is created.
      const created = await tx(async () => {
        if (!(await takeItem(req.user.id, itemId))) return null;
        const c = await createInstance(req.user.id, opp.speciesId, opp.level,
          { shiny: opp.shiny, origin: itemId, gender: opp.gender,
            ivs: opp.ivs, nature: opp.nature,
            ...(happy != null ? { happiness: happy } : {}) });
        if (itemId === 'heal-ball' && c)
          await run('UPDATE pokemon_instances SET hp=? WHERE id=?', [c.pub.maxHp, c.pub.id]);
        return c;
      });
      if (!created) return res.status(400).json({ error: 'אין כדור כזה בתיק' });
      b.log.push(`🎉 תפסת את ${displayName(opp)}!`);
      if (opp.shiny || sp.legendary) await systemChat(`✨ ${req.user.trainer_name} תפס ${displayName(opp)}${opp.shiny ? ' שייני' : ''} ברמה ${opp.level}!`);
      const catchXp = Math.round((20 + opp.level * 2) * await boostMult(req.user.id, 'xp'));
      const { xpEvents, xpShares } = await awardFoeXp(opp, catchXp);
      const drop = await apricornDrop();
      const fDrop = await formDrop();
      const rDrop = await regularDrop();
      const cDrops = await customItemDrops();
      const cur = await currencyDrops();
      await notifyBattleRewards({ gold: cur.gold, candies: cur.candies,
        itemIds: [fDrop, drop, rDrop, ...cDrops], caughtName: displayName(opp) });
      return finish('caught', { caught: created!.pub, xpEvents, xpShares, xpGain: catchXp,
        rewardGold: cur.gold, rewardCandies: cur.candies,
        apricornDrop: drop?.id || null, formDrop: fDrop?.id || null,
        drops: await dropDetail([fDrop, drop, rDrop, ...cDrops]),
        // The exact ball that caught it (also stored as caught.origin),
        // so the result screen can show that ball's real sprite.
        catchBall: itemId, captureAttempt: b.lastCaptureAttempt,
        itemId, itemQty: await itemQty(req.user.id, itemId) });
    }
    if (!(await takeItem(req.user.id, itemId)))
      return res.status(400).json({ error: 'אין כדור כזה בתיק' });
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
    if (!activeLoaded!.pub.moves.includes(move) && !timedOut)
      return res.status(400).json({ error: 'מהלך לא ידוע לפוקימון' });
    let md = await moveDef(move);
    // Restrictions the player cannot select through in the games: reject
    // without consuming the turn instead of giving the foe a free hit.
    // BUT on turn-timer expiry the server must always advance the
    // battle: a rejected auto-action leaves the deadline in the past
    // and the arena frozen at 0 (e.g. auto-picked Vine Whip while
    // tormented). So a timed-out restricted/unknown/no-PP pick is
    // swapped server-side for a random usable move (Struggle if none).
    const ppMapNow = await readMovePp(b.activeId);
    const ppOkFor = (name: string, def: any) => !ppAppliesToBattle(b.kind)
      || (ppMapNow[name] ?? Math.max(1, Number(def.pp) || 20)) > 0;
    const restriction = selectionRestriction(vol, move, md, playerStateOf(b).status);
    if (restriction || !activeLoaded!.pub.moves.includes(move) || !ppOkFor(move, md)) {
      if (!timedOut) {
        if (restriction) return res.status(400).json({ error: restriction, battle: await battleView(req.user.id, b) });
        return res.status(400).json({ error: `אין PP למהלך ${move} — רפא בפוקי־סנטר`, code: 'NO_PP',
          battle: await battleView(req.user.id, b) });
      }
      const candidates = [];
      for (const name of activeLoaded!.pub.moves) {
        const def = await moveDef(name);
        candidates.push({ name, move: def, ppOk: ppOkFor(name, def) });
      }
      move = pickTimeoutMove(candidates, vol, playerStateOf(b).status);
      md = await moveDef(move);
    }
    const player = await makePlayerSide();
    const foe = makeOppSide();
    const oppMove = await chooseOpponentMove();
    const oppMd = await moveDef(oppMove);
    // Priority bracket first, then effective speed (paralysis halves it):
    // a faster sleep/paralysis/confusion/flinch move lands before the foe.
    b.field = ensureField(b.field);
    const prioDiff = effectivePriority(md, b.field) - effectivePriority(oppMd, b.field);
    const trick = b.field.trickRoomTurns > 0;
    const playerFirst = prioDiff !== 0 ? prioDiff > 0
      : trick ? battleSpeed(player) <= battleSpeed(foe)
      : battleSpeed(player) >= battleSpeed(foe);
    const doPlayer = async (defenderMoved: boolean) => {
      const p = await makePlayerSide();
      if (p.hp > 0) await executeMove(p, makeOppSide(), move, (m) => deductPlayerPp(move, m),
        { defenderMoved, defenderMoveName: oppMove });
    };
    if (playerFirst) { await doPlayer(false); await opponentTurn(oppMove, true, move); }
    else { await opponentTurn(oppMove, false, move); await doPlayer(true); }
    await endOfTurn();
  } else if (action === '__timeout_pass') {
    // Player's move skipped: the opponent attacks, residuals tick,
    // then the normal faint checks below decide needSwitch/loss.
    await opponentTurn(undefined, false);
    await endOfTurn();
  } else if (action === '__flee_failed') {
    // Already resolved above; fall through to faint checks + battleView.
  } else {
    return res.status(400).json({ error: 'פעולה לא מוכרת' });
  }

  opp = ensureFighter(b.opponents[b.idx]);
  if (b.phazeEnd) return finish('fled', { phazed: true });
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
    const xpGain = Math.round(Math.floor((opp.level * 14) * (b.kind === 'wild' ? 1 : 1.5)) * await boostMult(req.user.id, 'xp'));
    const { xpEvents, xpShares } = await awardFoeXp(opp, xpGain,
      { preserveHpOnLevelUp: b.kind === 'field-trainer' });
    b.idx++;
    if (b.idx >= b.opponents.length) {
      const trainerLoot = b.kind === 'field-trainer' && b.fieldTrainer
        ? rollTrainerLoot(b.fieldTrainer, b.fieldTrainer.level) : null;
      const rewardSilver = Math.round((trainerLoot ? trainerLoot.silver : b.rewardSilver) * await boostMult(req.user.id, 'money'));
      if (rewardSilver > 0) await addCurrency(req.user.id, 'silver', rewardSilver);
      if (trainerLoot && trainerLoot.gold > 0) { await addCurrency(req.user.id, 'gold', trainerLoot.gold); b.log.push(`⭐ ${b.fieldTrainer.name} הפיל ${trainerLoot.gold} זהב!`); }
      const trainerTicketDrops: any[] = [];
      if (trainerLoot && trainerLoot.ticketBannerId && trainerLoot.ticketQty > 0) {
        const banners = await loadSummonBanners();
        const banner = banners.find((x: any) => x.id === trainerLoot.ticketBannerId);
        if (banner) {
          await grantSummonTickets(req.user.id, banner.id, trainerLoot.ticketQty);
          trainerTicketDrops.push({ itemId: ticketItemId(banner.id), qty: trainerLoot.ticketQty, bannerId: banner.id,
            he: `כרטיס זימון — ${banner.title}`, en: `Summon Ticket (${banner.id})`, kind: 'summon-ticket', sprite: summonTicketSprite });
          b.log.push(`🎟️ קיבלת כרטיס זימון — ${banner.title}!`);
        }
      }
      await bumpStat(req.user.id, 'wins', 1);
      if (b.kind === 'pvp') { await bumpStat(req.user.id, 'pvpWins', 1); if (b.opponentUserId) await notify(b.opponentUserId, `${req.user.trainer_name} ניצח את הצוות שלך ב־PvP אסינכרוני.`, 'pvp'); }
      let badge = null;
      if (b.kind === 'league' && b.gymId) await bumpStat(req.user.id, `league_${b.gymId}`, 1);
      if (b.kind === 'gym') {
        const gym = ALL_GYMS.find(g => g.id === b.gymId);
        const user = await one('SELECT badges FROM users WHERE id=?', [req.user.id]);
        const badges = parse(user.badges, []);
        if (gym && !badges.includes(gym.id)) { badges.push(gym.id); badge = gym.badge; await run('UPDATE users SET badges=? WHERE id=?', [JSON.stringify(badges), req.user.id]); }
      }
      // trainer XP / level (capped like pokemon EXP)
      const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
      const trainerXpGain = Math.round(30 * cosmeticBonusMult(u, 'trainer_xp'));
      let xp = Math.max(0, Number(u.xp) || 0) + trainerXpGain, level = Math.max(1, Math.min(100, Number(u.level) || 1));
      while (level < 100 && xp >= xpForLevel(level + 1)) level++;
      xp = Math.min(xp, xpCapForLevel(level));
      await run('UPDATE users SET xp=?, level=? WHERE id=?', [xp, level, req.user.id]);
      b.log.push(rewardSilver > 0 ? `ניצחת! +${rewardSilver} Silver${badge ? ` וקיבלת ${badge}` : ''}`
        : `ניצחת!${badge ? ` וקיבלת ${badge}` : ''}`);
      const drop = await apricornDrop();
      const fDrop = await formDrop();
      const rDrop = await regularDrop();
      const cDrops = await customItemDrops();
      const cur = await currencyDrops();
      // Summon tickets drop only on a wild defeat (not on catch, and
      // not in trainer/gym/PvP battles).
      const sDrops = b.kind === 'wild'
        ? await summonTicketDrops(req.user.id, opp).catch(() => []) : [];
      for (const d of sDrops) b.log.push(`🎟️ מצאת ${d.he} אחרי הקרב!`);
      await notifyBattleRewards({ silver: rewardSilver, gold: cur.gold + (trainerLoot?.gold || 0), candies: cur.candies,
        itemIds: [fDrop, drop, rDrop, ...cDrops,
          ...trainerTicketDrops.map((d: any) => ({ id: d.itemId, qty: d.qty, he: d.he, sprite: d.sprite })),
          ...sDrops.map((d: any) => ({ id: d.itemId, qty: d.qty, he: d.he, sprite: d.sprite }))], badge });
      return finish('won', { rewardSilver, rewardGold: cur.gold + (trainerLoot?.gold || 0), rewardCandies: cur.candies, fieldTrainer: b.fieldTrainer || null,
        badge, xpEvents, xpShares, xpGain, apricornDrop: drop?.id || null, formDrop: fDrop?.id || null,
        drops: [...await dropDetail([fDrop, drop, rDrop, ...cDrops]), ...trainerTicketDrops, ...sDrops],
        trainerLevel: level, trainerLevelUp: level > u.level,
        ...(itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {}) });
    }
    const prevScreens = { reflectTurns: ensureVolatile(b.opponents[b.idx - 1]?.volatile).reflectTurns,
      lightScreenTurns: ensureVolatile(b.opponents[b.idx - 1]?.volatile).lightScreenTurns };
    const nextFoe = ensureFighter(b.opponents[b.idx]);
    nextFoe.volatile = { ...ensureVolatile(nextFoe.volatile), ...prevScreens };
    b.log.push(`היריב שולח את ${displayName(b.opponents[b.idx])}!`);
    await foeSwitchIn();
    // The active may have fainted to residual/curse damage on the same
    // turn the opponent fell: leave it fainted and let the player pick
    // the replacement (needSwitch) — or lose if nobody is healthy.
    const afterKo = (await loadInstance(b.activeId))!.pub;
    if (afterKo.hp <= 0) {
      b.log.push(`${displayName(afterKo)} התעלף!`);
      const team = await userPokemon(req.user.id, 'team');
      if (faintOutcome(afterKo.hp, team, b.activeId) === 'lost') {
        b.log.push('כל הצוות התעלף…'); return finish('lost');
      }
      clearPlayerVolatile(b);
      b.needSwitch = true;
      b.log.push('בחר מחליף כדי להמשיך בקרב!');
    }
    commitTimeoutStreak();
    return res.json({ battle: await battleView(req.user.id, b), xpEvents, xpShares, xpGain,
      ...(itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {}) });
  }
  // Player fainted? No auto-replacement: the fainted pokemon stays
  // active with needSwitch=true until the player chooses who comes in
  // (that switch gives the opponent no free turn). Nobody healthy
  // left means the battle is lost, as before.
  const current = (await loadInstance(b.activeId))!.pub;
  if (current.hp <= 0) {
    b.log.push(`${displayName(current)} התעלף!`);
    const team = await userPokemon(req.user.id, 'team');
    if (faintOutcome(current.hp, team, b.activeId) === 'lost') {
      b.log.push('כל הצוות התעלף…'); return finish('lost',
        itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {});
    }
    clearPlayerVolatile(b);
    b.needSwitch = true;
    b.log.push('בחר מחליף כדי להמשיך בקרב!');
  }
  commitTimeoutStreak();
  res.json({ battle: await battleView(req.user.id, b),
    ...(itemId ? { itemId, itemQty: await itemQty(req.user.id, itemId) } : {}) });
}

// Battle actions are serialized per user: the turn-timer watchdog and a
// client action landing in the same moment must never both consume a
// turn (double streak, double penalty, corrupted state).
const battleActionQueues = new Map<string, Promise<void>>();
function battleAction(req: any, res: any): Promise<void> {
  const userId = req.user.id;
  const prev = battleActionQueues.get(userId) || Promise.resolve();
  const runIt = prev.then(() => battleActionInner(req, res));
  // Keep the queue alive across failures; drop it once drained.
  const tail = runIt.catch(() => {});
  battleActionQueues.set(userId, tail);
  tail.then(() => {
    if (battleActionQueues.get(userId) === tail) battleActionQueues.delete(userId);
  });
  return runIt;
}
app.post('/api/battle/action', auth, wrap(battleAction));

// Timer pause for client windows that lock input (flee confirm,
// move-info tooltip, intro/animation). The deadline freezes while a
// window is open; total pause per decision is capped
// (TIMER_PAUSE_CAP_MS) and the watchdog/battleView resume the clock
// if the client never does, so this cannot stall a battle forever.
app.post('/api/battle/timer-pause', auth, wrap(async (req: any, res: any) => {
  const b = battles.get(req.user.id);
  if (!b || b.finished)
    return res.status(409).json({ error: 'אין קרב פעיל', code: 'NO_BATTLE' });
  if (req.body?.battleId && req.body.battleId !== b.id)
    return res.status(409).json({ error: 'הקרב כבר הסתיים', code: 'STALE_BATTLE' });
  const cfg = await getTurnTimerConfig();
  if (!cfg.enabled || !b.turnDeadlineAt)
    return res.json({ ok: true, paused: false, remainingMs: 0, serverTime: now() });
  if (req.body?.paused) {
    if (!b.timerPausedAt) {
      const remaining = Math.max(0, b.turnDeadlineAt - now());
      const budget = TIMER_PAUSE_CAP_MS - (b.timerPauseAccumMs || 0);
      if (budget <= 0)
        return res.json({ ok: true, paused: false, remainingMs: remaining,
          deadline: b.turnDeadlineAt, serverTime: now() });
      b.timerPausedAt = now();
      b.timerPausedRemainingMs = remaining;
    }
    return res.json({ ok: true, paused: true,
      remainingMs: Math.max(0, b.timerPausedRemainingMs || 0), serverTime: now() });
  }
  if (b.timerPausedAt) {
    const used = Math.min(now() - b.timerPausedAt,
      Math.max(0, TIMER_PAUSE_CAP_MS - (b.timerPauseAccumMs || 0)));
    b.timerPauseAccumMs = (b.timerPauseAccumMs || 0) + used;
    b.turnDeadlineAt = now() + Math.max(0, b.timerPausedRemainingMs || 0);
    b.timerPausedAt = 0; b.timerPausedRemainingMs = 0;
  }
  res.json({ ok: true, paused: false,
    remainingMs: Math.max(0, b.turnDeadlineAt - now()),
    deadline: b.turnDeadlineAt, serverTime: now() });
}));

// Resync for a client whose arena went stale (watchdog advanced or
// finished the battle while its tab was frozen / chain result stale).
app.get('/api/battle/current', auth, wrap(async (req: any, res: any) => {
  const b = battles.get(req.user.id);
  if (b) return res.json({ battle: await battleView(req.user.id, b) });
  const last = lastBattleResults.get(req.user.id);
  const wanted = String(req.query.battleId || '');
  res.json({ battle: null,
    result: last && (!wanted || last.battleId === wanted) ? last.payload : null });
}));

// Turn-timer watchdog: expiry must always advance the battle, even if
// the client never sends the auto-action (stale fast-chain state,
// frozen/background tab, lost request). A healthy client fires at the
// deadline and re-arms it, so the grace period means the watchdog only
// ever steps into a genuinely stuck battle. It plays through the same
// handler, so streak/forfeit/penalty are judged exactly once, in one
// place. Pending move/evolution decisions pause the clock (deadline
// slides, as in battleView) and are never expired by the watchdog.
const watchdogRunning = new Set<string>();
async function battleTimerWatchdog() {
  const cfg = await getTurnTimerConfig().catch(() => null);
  if (!cfg?.enabled) return;
  for (const [userId, b] of [...battles.entries()]) {
    if (watchdogRunning.has(userId) || b.finished) continue;
    if (b.timerPausedAt) {
      // Window open (flee confirm / move info / intro): never expire.
      // Past the pause cap, resume the clock with the stored
      // remaining time so a vanished client cannot stall forever.
      if (now() - b.timerPausedAt
        > TIMER_PAUSE_CAP_MS - (b.timerPauseAccumMs || 0)) {
        b.turnDeadlineAt = now() + Math.max(3000, b.timerPausedRemainingMs || 0);
        b.timerPausedAt = 0; b.timerPausedRemainingMs = 0;
      }
      continue;
    }
    if (!watchdogDue({ enabled: cfg.enabled, deadline: b.turnDeadlineAt || 0,
      decisionPending: false, paused: !!b.timerPausedAt }, now())) continue;
    watchdogRunning.add(userId);
    try {
     await withUserLock(userId, async () => {
      if (battles.get(userId) !== b || b.finished || b.timerPausedAt) return;
      const active = (await loadInstance(b.activeId).catch(() => null))?.pub;
      const decisionPending = !!(active?.pendingMoves?.length || active?.pendingEvo);
      if (decisionPending) {
        // Decision modal open: slide the deadline, never expire.
        b.turnDeadlineAt = turnDeadline(cfg);
        return;
      }
      // Re-check under the lock's shadow: the client may have acted
      // (new deadline / battle replaced or finished) while we loaded.
      if (battles.get(userId) !== b) return;
      if (!watchdogDue({ enabled: cfg.enabled, deadline: b.turnDeadlineAt || 0,
        decisionPending: false, paused: !!b.timerPausedAt }, now())) return;
      const user = await one('SELECT * FROM users WHERE id=?', [userId]);
      if (!user) return;
      const team = await userPokemon(userId, 'team');
      const body = { ...watchdogAction({
        needSwitch: !!b.needSwitch || !!b.voluntarySwitch,
        activeId: b.activeId, activeHp: active?.hp ?? 0,
        team, moves: active?.moves || [], kind: b.kind,
      }), battleId: b.id };
      let status = 200; let payload: any = null;
      const fakeRes: any = {
        headersSent: false,
        status(code: number) { status = code; return fakeRes; },
        json(p: any) { payload = p; fakeRes.headersSent = true; return fakeRes; },
      };
      await battleAction({ user, body, method: 'POST',
        path: '/api/battle/action', originalUrl: '/api/battle/action' }, fakeRes);
      if (status >= 400) {
        // The handler rejected the timeout action (should not happen:
        // it substitutes a usable move on expiry). Log for the admin
        // debugger and slide the deadline so we retry next interval
        // instead of hammering — but never leave it frozen forever:
        // each retry re-judges expiry and the streak still forfeits.
        await logError({ source: 'server',
          message: `battle watchdog action rejected (${status}): ${payload?.error || 'unknown'}`,
          endpoint: '/api/battle/action (watchdog)', method: 'POST', status,
          userId, context: { battleId: b.id, body } }).catch(() => {});
        if (battles.get(userId) === b && (b.turnDeadlineAt || 0) <= now())
          b.turnDeadlineAt = now() + WATCHDOG_INTERVAL_MS;
      }
     });
    } catch (e: any) {
      console.error('[battle-watchdog]', e);
      await logError({ source: 'server', message: e?.message || String(e),
        stack: e?.stack, endpoint: '/api/battle/action (watchdog)',
        method: 'POST', status: 500, userId,
        context: { battleId: b.id } }).catch(() => {});
      if (battles.get(userId) === b && (b.turnDeadlineAt || 0) <= now())
        b.turnDeadlineAt = now() + WATCHDOG_INTERVAL_MS;
    } finally {
      watchdogRunning.delete(userId);
    }
  }
}
setInterval(() => { battleTimerWatchdog().catch(e => console.error('[battle-watchdog]', e)); },
  WATCHDOG_INTERVAL_MS).unref?.();

// ---------- shop / bag ----------
app.get('/api/shop', auth, wrap(async (req: any, res: any) => {
  const items = await getItems();
  res.json({ items: Object.values(items).filter(i => i.active), inventory: await inventory(req.user.id) });
}));
app.post('/api/shop/buy', auth, wrap(async (req: any, res: any) => {
  const replay = await idempotentReplay(req, 'shop-buy');
  if (replay) return res.json(replay);
  const item = await getItem(req.body.itemId);
  const qty = parseBuyQty(req.body.qty);
  if (qty === null)
    return res.status(400).json({ error: `כמות לא תקינה — אפשר לקנות בין 1 ל־${MAX_SHOP_BUY_QTY} בכל רכישה`, code: 'BAD_QTY' });
  if (!item || !item.active || item.hidden) return res.status(400).json({ error: 'פריט לא מוכר' });
  const svc = await serviceState(req.user);
  const bagFull = bagFullInfo(svc.bag.used, svc.bag.capacity, qty);
  if (bagFull)
    return res.status(400).json({ error: bagFullMessage(bagFull), code: 'BAG_FULL', bag: bagFull });
  const currency = item.gold ? 'gold' : 'silver';
  const total = (item.gold || item.price) * qty;
  const payload = await tx(async () => {
    const balance = await tryDebitCurrency(req.user.id, currency, total);
    if (balance === null)
      throw Object.assign(new Error(item.gold ? 'אין מספיק זהב' : 'אין מספיק Silver'),
        { status: 400 });
    await giveItem(req.user.id, req.body.itemId, qty);
    const freshSvc = await serviceState(req.user);
    const bal = await one('SELECT silver, gold FROM users WHERE id=?', [req.user.id]);
    return { ok: true, qty, itemId: req.body.itemId, currency, total,
      silver: Number(bal.silver), gold: Number(bal.gold), balance,
      bag: { used: freshSvc.bag.used, capacity: freshSvc.bag.capacity },
      inventory: await inventory(req.user.id) };
  }).catch((e: any) => {
    if (e?.status === 400) return { error: e.message };
    throw e;
  });
  if ((payload as any).error) return res.status(400).json(payload);
  await bumpStat(req.user.id, 'trades', 1);
  await bumpStat(req.user.id, 'purchases', 1);
  await idempotentStore(req, 'shop-buy', payload);
  res.json(payload);
}));
app.post('/api/shop/sell', auth, wrap(async (req: any, res: any) => {
  const replay = await idempotentReplay(req, 'shop-sell');
  if (replay) return res.json(replay);
  const item = await getItem(req.body.itemId);
  const qty = Math.max(1, Math.floor(Number(req.body.qty || 1)));
  if (!item) return res.status(400).json({ error: 'אין מספיק מהפריט' });
  // Gold-priced items (Master Ball = 50 gold) must never sell for a
  // handful of silver (audit N11).
  if (Number(item.gold) > 0 && !(Number(item.price) > 0))
    return res.status(400).json({ error: 'פריט זהב לא נמכר תמורת כסף' });
  const gained = Math.floor((item.price || 100) / 2) * qty;
  const payload = await tx(async () => {
    if (!(await takeItem(req.user.id, req.body.itemId, qty)))
      throw Object.assign(new Error('אין מספיק מהפריט'), { status: 400 });
    const silver = await addCurrency(req.user.id, 'silver', gained);
    const bal = await one('SELECT silver, gold FROM users WHERE id=?', [req.user.id]);
    return { ok: true, qty, itemId: req.body.itemId, gained, silver,
      gold: Number(bal.gold), inventory: await inventory(req.user.id) };
  }).catch((e: any) => {
    if (e?.status === 400) return { error: e.message };
    throw e;
  });
  if ((payload as any).error) return res.status(400).json(payload);
  await idempotentStore(req, 'shop-sell', payload);
  res.json(payload);
}));

// ---------- flights between the 9 regions ----------
app.post('/api/travel/fly', auth, wrap(async (req: any, res: any) => {
  const dest = REGION_DEFS.find(r => r.id === req.body.region);
  if (!dest) return res.status(400).json({ error: 'מחוז לא מוכר' });
  const from = req.user.region || 'Kanto';
  if (dest.id === from) return res.status(400).json({ error: `אתה כבר ב${dest.id}` });
  const cfg = await expansionCfg();
  const silver = await tryDebitCurrency(req.user.id, 'silver', cfg.flightPrice);
  if (silver === null)
    return res.status(400).json({ error: `טיסה עולה ${cfg.flightPrice} כסף — אין לך מספיק` });
  await run('UPDATE users SET region=? WHERE id=?', [dest.id, req.user.id]);
  await bumpStat(req.user.id, 'flights', 1);
  res.json({ ok: true, from, region: dest.id, price: cfg.flightPrice, silver });
}));

// ---------- real-money store (עמוד רכישה, PayPal) ----------
// Packages persist as one JSON blob in game_settings ('store_packages'),
// same pattern as summon_overrides. Prices are server-side truth: the
// client sends only a package id. PayPal credentials come from env when
// present, else from the admin-panel connection stored encrypted in
// game_settings ('paypal_credentials', AES-256-GCM via encryptSecret);
// without them checkout reports not-configured and the UI shows
// "התשלום ייפתח בקרוב" — no invented account, no fake charge. The
// secret is write-only: it is never returned to any client or logged.
async function loadStorePackages(): Promise<StorePackage[]> {
  const row = await one("SELECT value FROM game_settings WHERE key='store_packages'").catch(() => null);
  return sanitizeStorePackages(row ? parse(row.value, null) : null);
}
async function saveStorePackages(packages: StorePackage[]) {
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('store_packages',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify({ packages }), now()]);
}
let paypalCache: { cfg: any; source: string; client: PayPalClient } | null = null;
async function getPayPal() {
  if (paypalCache) return paypalCache;
  const row = await one(
    "SELECT value FROM game_settings WHERE key='paypal_credentials'")
    .catch(() => null);
  const stored = row ? parse(row.value, null) : null;
  const resolved = resolvePayPalConfig(process.env, stored,
    enc => decryptSecret(enc, AUTH_KEY));
  paypalCache = { cfg: resolved.cfg, source: resolved.source,
    client: new PayPalClient(resolved.cfg) };
  return paypalCache;
}
const DEFAULT_BIT_NOTE = 'לרכישה בביט אפשר לפנות לאדמין בפרטי.';
async function loadBitNote(): Promise<string> {
  const row = await one("SELECT value FROM game_settings WHERE key='store_bit_note'").catch(() => null);
  const v = row ? parse(row.value, '') : '';
  return typeof v === 'string' && v.trim() ? v.slice(0, 160) : DEFAULT_BIT_NOTE;
}
const DEFAULT_STORE_TERMS = [
  'תנאי רכישה וביטול עסקה — PokeNerds',
  'הרכישה היא של תוכן דיגיטלי במשחק (פרימיום, זהב, כסף וכרטיסי זימון). ההענקה מתבצעת מיד אחרי אישור תשלום מלא מ־PayPal, פעם אחת בלבד לכל הזמנה.',
  'התשלום מתבצע ב־PayPal בלבד; אפשר לשלם גם בכרטיס אשראי דרך PayPal בלי חשבון PayPal. פרטי כרטיס אינם עוברים דרך המשחק.',
  'ביטול והחזר: לפי חוק הגנת הצרכן. מאחר שהתוכן הדיגיטלי מוענק וניתן לשימוש מיד, בקשת ביטול תיבחן לפי מצב השימוש בתוכן ובכפוף לחוק. לפנייה בנושא ביטול או החזר פנו לאדמין בפרטי עם מספר ההזמנה.',
  'מתנה לשחקן אחר מוענקת לחשבון שצוין בהזמנה. ודאו ששם המשתמש נכון לפני התשלום.',
  'רכישה מיועדת לבני 18 ומעלה, או לקטינים באישור ובתשלום של הורה.',
].join('\n\n');
async function loadStoreTerms(): Promise<string> {
  const row = await one("SELECT value FROM game_settings WHERE key='store_terms'").catch(() => null);
  const v = row ? parse(row.value, '') : '';
  return typeof v === 'string' && v.trim() ? v.slice(0, 6000) : DEFAULT_STORE_TERMS;
}
async function storePayload(userId: string) {
  const [packages, banners, u, orders] = await Promise.all([
    loadStorePackages(), loadSummonBanners(),
    one('SELECT silver,gold,premium_until FROM users WHERE id=?', [userId]),
    q(`SELECT id,package_id,package_json,amount_ils,currency,status,created_at,granted_at,
       qty,gift_username
       FROM store_orders WHERE user_id=? ORDER BY created_at DESC LIMIT 20`, [userId]).catch(() => []),
  ]);
  const pp = await getPayPal();
  const exp = await expansionCfg();
  const bitNote = await loadBitNote();
  const terms = await loadStoreTerms();
  const titleOf = (id: string) => banners.find(b => b.id === id)?.title || id;
  const view = (pkg: StorePackage) => ({ ...pkg,
    tickets: pkg.tickets.map(t => ({ ...t, title: titleOf(t.bannerId) })),
    lines: grantLines(pkg, titleOf), savingsPct: savingsPct(pkg, packages),
    discountPct: discountPct(pkg) });
  return {
    categories: STORE_CATEGORIES,
    bitNote, terms,
    benefits: { dailySilver: exp.premiumDailySilver,
      dailyGold: exp.premiumDailyGold },
    packages: packages.filter(x => x.active).map(view),
    paypal: { enabled: pp.cfg.configured,
      clientId: pp.cfg.configured ? pp.cfg.clientId : '',
      currency: pp.cfg.currency, env: pp.cfg.env },
    balance: { silver: Number(u?.silver || 0), gold: Number(u?.gold || 0),
      premiumUntil: Number(u?.premium_until || 0),
      isPremium: Number(u?.premium_until || 0) > now() },
    history: orders.map((o: any) => {
      const pkg = parse(o.package_json, {}) as StorePackage;
      return { id: o.id, packageId: o.package_id, title: pkg.title || o.package_id,
        qty: Number(o.qty || 1), giftUsername: o.gift_username || '',
        lines: pkg.id ? grantLines(pkg, titleOf) : [],
        amountIls: Number(o.amount_ils), currency: o.currency, status: o.status,
        createdAt: Number(o.created_at), grantedAt: Number(o.granted_at || 0) };
    }),
  };
}
app.get('/api/store', auth, wrap(async (req: any, res: any) => {
  res.json(await storePayload(req.user.id));
}));
app.post('/api/store/orders', auth, storeLimiter, wrap(async (req: any, res: any) => {
  const pp = await getPayPal();
  if (!pp.cfg.configured) return res.status(503).json({
    code: 'payments_not_configured',
    error: 'התשלום ייפתח בקרוב — החנות עוד לא מחוברת ל־PayPal' });
  const packageId = String(req.body?.packageId || '');
  const pkg = (await loadStorePackages()).find(x => x.id === packageId && x.active);
  if (!pkg) return res.status(404).json({ error: 'החבילה לא נמצאה או כבר לא פעילה' });
  const checked = validateCheckoutInput(req.body);
  if (checked.ok === false) return res.status(400).json({ error: checked.error });
  const { qty, giftUsername } = checked.input;
  // Gift: recipient must exist BEFORE any order is created.
  let gift: any = null;
  if (giftUsername) {
    gift = await one('SELECT id,username FROM users WHERE lower(username)=lower(?)',
      [giftUsername]);
    if (!gift) return res.status(404).json({
      error: `השחקן "${giftUsername}" לא נמצא — בדוק את שם המשתמש ונסה שוב` });
    if (gift.id === req.user.id) return res.status(400).json({
      error: 'אי אפשר לשלוח מתנה לעצמך — בטל את הסימון כדי לקנות לחשבון שלך' });
  }
  const scaled = scalePackage(pkg, qty);
  const orderId = uid();
  // Snapshot the scaled package + amount NOW: later price edits never
  // change what this order grants or what capture must match.
  await run(`INSERT INTO store_orders
    (id,user_id,package_id,package_json,amount_ils,currency,status,created_at,updated_at,
     qty,gift_user_id,gift_username,terms_accepted_at)
    VALUES (?,?,?,?,?,?, 'created',?,?,?,?,?,?)`,
    [orderId, req.user.id, pkg.id, JSON.stringify(scaled), scaled.priceIls,
     pp.cfg.currency, now(), now(), qty, gift?.id || '', gift?.username || '', now()]);
  try {
    const base = (String(process.env.APP_BASE_URL || '').trim().replace(/\/+$/, '')
      || `${req.protocol}://${req.get('host')}`);
    const created = await pp.client.createOrder(
      { orderId, amountIls: scaled.priceIls,
        title: qty > 1 ? `${pkg.title} ×${qty}` : pkg.title,
        returnUrl: `${base}/store?paypal=return&order=${encodeURIComponent(orderId)}`,
        cancelUrl: `${base}/store?paypal=cancel&order=${encodeURIComponent(orderId)}` });
    if (!created.approvalUrl) throw new Error('paypal_no_approval_url');
    await run(`UPDATE store_orders SET paypal_order_id=?, status='approved', updated_at=?
      WHERE id=?`, [created.paypalOrderId, now(), orderId]);
    onSecurityEvent(req, 'store_order_created', 'low',
      `package=${pkg.id} qty=${qty} amount=${scaled.priceIls}${pp.cfg.currency}`
      + (gift ? ` gift=${gift.username}` : ''));
    res.json({ ok: true, orderId, paypalOrderId: created.paypalOrderId,
      approvalUrl: created.approvalUrl });
  } catch (e: any) {
    await run(`UPDATE store_orders SET status='failed', updated_at=? WHERE id=?`,
      [now(), orderId]).catch(() => {});
    onSecurityEvent(req, 'store_order_failed', 'medium', String(e?.message || e).slice(0, 160));
    res.status(502).json({ error: 'לא הצלחנו לפתוח תשלום ב־PayPal — נסה שוב בעוד רגע' });
  }
}));
// Grant exactly once: the status transition is conditional inside the
// transaction, so a replayed/double capture finds status='granted' and
// returns the same success without granting again.
async function grantStoreOrder(order: any): Promise<boolean> {
  const pkg = parse(order.package_json, null) as StorePackage | null;
  if (!pkg) return false;
  const recipient = order.gift_user_id || order.user_id;
  return tx(async () => {
    const moved = await q(`UPDATE store_orders
      SET status='granted', granted_at=?, updated_at=?
      WHERE id=? AND status IN ('created','approved') RETURNING id`,
      [now(), now(), order.id]);
    if (!moved.length) return false;
    if (pkg.gold) await addCurrency(recipient, 'gold', pkg.gold);
    if (pkg.silver) await addCurrency(recipient, 'silver', pkg.silver);
    if (pkg.premiumDays) {
      const u = await one('SELECT premium_until,owned_frames FROM users WHERE id=?', [recipient]);
      const until = Math.max(now(), Number(u?.premium_until || 0))
        + pkg.premiumDays * 24 * 3600 * 1000;
      const owned = new Set(parse(u?.owned_frames, [])); owned.add('gold');
      await run('UPDATE users SET premium_until=?, owned_frames=? WHERE id=?',
        [until, JSON.stringify([...owned]), recipient]);
    }
    for (const t of pkg.tickets) await grantSummonTickets(recipient, t.bannerId, t.qty);
    return true;
  });
}
app.post('/api/store/orders/:id/capture', auth, storeLimiter, wrap(async (req: any, res: any) => {
  const order = await one('SELECT * FROM store_orders WHERE id=?', [String(req.params.id || '')]);
  if (!order || order.user_id !== req.user.id)
    return res.status(404).json({ error: 'ההזמנה לא נמצאה' });
  const pkg = parse(order.package_json, {}) as StorePackage;
  const banners = await loadSummonBanners();
  const lines = pkg.id ? grantLines(pkg,
    id => banners.find(b => b.id === id)?.title || id) : [];
  if (order.status === 'granted')
    return res.json({ ok: true, alreadyGranted: true, lines, title: pkg.title,
      qty: Number(order.qty || 1), giftUsername: order.gift_username || '' });
  if (!canGrant(order.status))
    return res.status(409).json({ error: 'ההזמנה הזו כבר לא פעילה — פתח רכישה חדשה' });
  const pp = await getPayPal();
  if (!pp.cfg.configured || !order.paypal_order_id)
    return res.status(503).json({ code: 'payments_not_configured',
      error: 'התשלום ייפתח בקרוב — החנות עוד לא מחוברת ל־PayPal' });
  let capture: any;
  try {
    capture = await pp.client.captureOrder(order.paypal_order_id, order.id);
  } catch (e: any) {
    // ORDER_ALREADY_CAPTURED: money already moved (e.g. double click /
    // retry after a timeout) — fall through to granting via verification
    // of the stored state is impossible, so treat as success only when
    // PayPal says it was captured; the conditional grant keeps it once.
    if (String(e?.paypalIssue || '').includes('ORDER_ALREADY_CAPTURED')) {
      const granted = await grantStoreOrder(order);
      onSecurityEvent(req, 'store_capture_replay', 'low', `order=${order.id} granted=${granted}`);
      return res.json({ ok: true, alreadyGranted: !granted, lines, title: pkg.title,
        qty: Number(order.qty || 1), giftUsername: order.gift_username || '' });
    }
    onSecurityEvent(req, 'store_capture_failed', 'medium',
      `order=${order.id} ${String(e?.message || e).slice(0, 140)}`);
    return res.status(502).json({
      error: 'התשלום לא הושלם ב־PayPal — לא חויבת. נסה שוב או בחר חבילה אחרת' });
  }
  const check = verifyCapture(capture, { amountIls: Number(order.amount_ils),
    currency: order.currency, orderId: order.id });
  if (!check.ok) {
    await run(`UPDATE store_orders SET status='failed', paypal_capture_id=?, updated_at=?
      WHERE id=?`, [check.captureId, now(), order.id]).catch(() => {});
    onSecurityEvent(req, 'store_capture_mismatch', 'high',
      `order=${order.id} reason=${check.reason}`);
    return res.status(400).json({
      error: 'פרטי התשלום לא תואמים להזמנה — ההענקה נעצרה. פנה למנהל המשחק עם מספר ההזמנה' });
  }
  await run(`UPDATE store_orders SET paypal_capture_id=?,
    payer_email=?, updated_at=? WHERE id=?`,
    [check.captureId, String(capture?.payer?.email_address || '').slice(0, 160),
     now(), order.id]);
  const granted = await grantStoreOrder(order);
  onSecurityEvent(req, 'store_purchase_granted', 'low',
    `package=${order.package_id} amount=${order.amount_ils}${order.currency} granted=${granted}`);
  if (granted) {
    await notify(req.user.id, order.gift_user_id
      ? `🎁 המתנה נשלחה: ${pkg.title} — ${lines.join(' · ')} הוענקו ל־${order.gift_username}!`
      : `🛒 הרכישה הושלמה: ${pkg.title} — ${lines.join(' · ')} נוספו לחשבון שלך!`);
    if (order.gift_user_id) await notify(order.gift_user_id,
      `🎁 קיבלת מתנה: ${pkg.title} — ${lines.join(' · ')} נוספו לחשבון שלך!`);
  }
  res.json({ ok: true, alreadyGranted: !granted, lines, title: pkg.title,
    qty: Number(order.qty || 1), giftUsername: order.gift_username || '' });
}));
app.post('/api/store/orders/:id/cancel', auth, storeLimiter, wrap(async (req: any, res: any) => {
  await run(`UPDATE store_orders SET status='cancelled', updated_at=?
    WHERE id=? AND user_id=? AND status IN ('created','approved')`,
    [now(), String(req.params.id || ''), req.user.id]);
  res.json({ ok: true });
}));
// Package editing: ADMIN ONLY ('critical'), same guard as page-edit —
// managers/moderators are rejected server-side. Used by ערוך עמוד on the
// store page and by the admin panel store tab.
app.get('/api/admin/store/packages', auth, adminOnly, wrap(async (_req: any, res: any) => {
  const banners = await loadSummonBanners();
  const pp = await getPayPal();
  res.json({ packages: await loadStorePackages(), bitNote: await loadBitNote(),
    terms: await loadStoreTerms(),
    categories: STORE_CATEGORIES,
    banners: banners.map(b => ({ id: b.id, title: b.title })),
    paypal: publicPayPalStatus({ cfg: pp.cfg, source: pp.source as any }) });
}));
// PayPal connection from the admin panel: ADMIN ONLY ('critical').
// The secret is encrypted at rest and write-only — status returns a
// masked client id and never the secret. Env credentials, when set,
// take precedence and the form is refused so nothing is silently
// shadowed.
app.get('/api/admin/store/paypal', auth, adminOnly, storeLimiter,
  wrap(async (_req: any, res: any) => {
    const pp = await getPayPal();
    res.json({ paypal: publicPayPalStatus(
      { cfg: pp.cfg, source: pp.source as any }) });
  }));
app.put('/api/admin/store/paypal', auth, adminOnly, storeLimiter,
  wrap(async (req: any, res: any) => {
    const pp = await getPayPal();
    if (pp.source === 'env') return res.status(409).json({
      error: 'PayPal כבר מחובר ממשתני השרת — הם גוברים על הטופס. כדי לנהל מהפאנל, הסר אותם מהשרת קודם.' });
    const input = sanitizePayPalInput(req.body);
    if (!input) return res.status(400).json({
      error: 'פרטים לא תקינים — בדוק שהעתקת Client ID וסוד מלאים, בלי רווחים.' });
    await run(`INSERT INTO game_settings (key,value,updated_at)
      VALUES ('paypal_credentials',?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,
        updated_at=excluded.updated_at`,
      [JSON.stringify({ clientId: input.clientId,
        secretEnc: encryptSecret(input.secret, AUTH_KEY),
        env: input.env }), now()]);
    paypalCache = null;
    onSecurityEvent(req, 'store_paypal_connected', 'medium',
      `env=${input.env}`);
    const fresh = await getPayPal();
    res.json({ ok: true, paypal: publicPayPalStatus(
      { cfg: fresh.cfg, source: fresh.source as any }) });
  }));
app.post('/api/admin/store/paypal/test', auth, adminOnly, storeLimiter,
  wrap(async (req: any, res: any) => {
    // Test the typed-but-unsaved credentials when provided, else the
    // currently resolved connection. OAuth token only, no payment.
    const input = req.body?.clientId || req.body?.secret
      ? sanitizePayPalInput(req.body) : null;
    if ((req.body?.clientId || req.body?.secret) && !input)
      return res.status(400).json({
        error: 'פרטים לא תקינים — בדוק שהעתקת Client ID וסוד מלאים, בלי רווחים.' });
    const pp = await getPayPal();
    const cfg = input ? configFromInput(input, pp.cfg.currency) : pp.cfg;
    if (!cfg.configured) return res.status(400).json({
      error: 'אין פרטי PayPal לבדיקה — הזן Client ID וסוד קודם.' });
    const result = await new PayPalClient(cfg).testConnection();
    onSecurityEvent(req, 'store_paypal_test',
      result.ok ? 'low' : 'medium',
      `env=${cfg.env} ok=${result.ok} status=${result.status}`);
    res.json({ ok: result.ok, env: cfg.env,
      message: result.ok
        ? `החיבור תקין — PayPal אישר את הפרטים במצב ${cfg.env === 'live' ? 'Live (כסף אמיתי)' : 'Sandbox (בדיקה)'}.`
        : result.status === 401
          ? 'PayPal דחה את הפרטים — בדוק שה־Client ID והסוד שייכים לאותה אפליקציה ולאותו מצב (Sandbox/Live).'
          : 'לא הצלחנו להגיע ל־PayPal כרגע — נסה שוב בעוד רגע.' });
  }));
app.delete('/api/admin/store/paypal', auth, adminOnly, storeLimiter,
  wrap(async (req: any, res: any) => {
    await run("DELETE FROM game_settings WHERE key='paypal_credentials'");
    paypalCache = null;
    onSecurityEvent(req, 'store_paypal_disconnected', 'medium', '');
    const fresh = await getPayPal();
    res.json({ ok: true, paypal: publicPayPalStatus(
      { cfg: fresh.cfg, source: fresh.source as any }) });
  }));
app.put('/api/admin/store/packages', auth, adminOnly, wrap(async (req: any, res: any) => {
  if (!Array.isArray(req.body?.packages))
    return res.status(400).json({ error: 'רשימת חבילות לא תקינה' });
  const packages = sanitizeStorePackages(req.body.packages);
  await saveStorePackages(packages);
  if (typeof req.body.terms === 'string' && req.body.terms.trim())
    await run(`INSERT INTO game_settings (key,value,updated_at)
      VALUES ('store_terms',?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,
        updated_at=excluded.updated_at`,
      [JSON.stringify(req.body.terms.slice(0, 6000)), now()]);
  if (typeof req.body.bitNote === 'string')
    await run(`INSERT INTO game_settings (key,value,updated_at)
      VALUES ('store_bit_note',?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,
        updated_at=excluded.updated_at`,
      [JSON.stringify(req.body.bitNote.slice(0, 160)), now()]);
  await adminLog(req, 'store.packages', 'store',
    packages.map(x => `${x.id}=₪${x.priceIls}${x.active ? '' : ' (כבוי)'}`).join(' · '));
  res.json({ ok: true, packages });
}));
app.get('/api/admin/store/orders', auth, adminOnly, wrap(async (_req: any, res: any) => {
  const rows = await q(`SELECT o.*, u.username FROM store_orders o
    LEFT JOIN users u ON u.id=o.user_id ORDER BY o.created_at DESC LIMIT 100`).catch(() => []);
  res.json({ orders: rows.map((o: any) => {
    const pkg = parse(o.package_json, {}) as StorePackage;
    return { id: o.id, username: o.username || '', packageId: o.package_id,
      qty: Number(o.qty || 1), giftUsername: o.gift_username || '',
      title: pkg.title || o.package_id, amountIls: Number(o.amount_ils),
      currency: o.currency, status: o.status,
      paypalOrderId: o.paypal_order_id, paypalCaptureId: o.paypal_capture_id,
      createdAt: Number(o.created_at), grantedAt: Number(o.granted_at || 0) };
  }) });
}));

// ---------- shop services: expansions, boosts, premium, exchange ----------
app.get('/api/shop/services', auth, wrap(async (req: any, res: any) => {
  res.json({ services: await serviceState(req.user), clock: await clockNow() });
}));
app.post('/api/shop/service', auth, wrap(async (req: any, res: any) => {
  const kind = String(req.body.kind || '');
  const cfg = await expansionCfg();
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  const paySilver = async (price: number) =>
    (await tryDebitCurrency(req.user.id, 'silver', price)) !== null;
  const payGold = async (price: number) =>
    (await tryDebitCurrency(req.user.id, 'gold', price)) !== null;
  if (kind === 'pc' || kind === 'bag' || kind === 'market') {
    const price = kind === 'pc' ? cfg.pcExpansionPrice : kind === 'bag' ? cfg.bagExpansionPrice : cfg.marketExpansionPrice;
    const slots = kind === 'pc' ? cfg.pcExpansionSlots : kind === 'bag' ? cfg.bagExpansionSlots : cfg.marketExpansionSlots;
    if (!(await paySilver(price))) return res.status(400).json({ error: `אין מספיק כסף (צריך ${price})` });
    const col = kind === 'pc' ? 'pc_slots_extra' : kind === 'bag' ? 'bag_slots_extra' : 'market_slots_extra';
    await run(`UPDATE users SET ${col}=COALESCE(${col},0)+? WHERE id=?`, [slots, req.user.id]);
  } else if ((BOOST_KINDS as readonly string[]).includes(kind)) {
    const price = boostPrice(cfg, kind);
    if (!(await paySilver(price))) return res.status(400).json({ error: `אין מספיק כסף (צריך ${price})` });
    const cur = await one('SELECT expires_at FROM user_boosts WHERE user_id=? AND kind=?', [req.user.id, kind]);
    const from = Math.max(now(), Number(cur?.expires_at || 0));
    const expiresAt = from + 24 * 3600 * 1000;
    await run(`INSERT INTO user_boosts (user_id,kind,expires_at) VALUES (?,?,?)
      ON CONFLICT(user_id,kind) DO UPDATE SET expires_at=excluded.expires_at`, [req.user.id, kind, expiresAt]);
    return res.json({ ok: true, kind, expiresAt, services: await serviceState(await one('SELECT * FROM users WHERE id=?', [req.user.id])) });
  } else if (kind === 'premium7' || kind === 'premium30') {
    const days = kind === 'premium7' ? 7 : 30;
    const price = kind === 'premium7' ? cfg.premium7Gold : cfg.premium30Gold;
    if (!(await payGold(price))) return res.status(400).json({ error: `אין מספיק זהב (צריך ${price})` });
    const until = Math.max(now(), Number(u.premium_until || 0)) + days * 24 * 3600 * 1000;
    const owned = new Set(parse(u.owned_frames, [])); owned.add('gold'); // premium frame
    await run('UPDATE users SET premium_until=?, owned_frames=? WHERE id=?',
      [until, JSON.stringify([...owned]), req.user.id]);
    await notify(req.user.id, `⭐ הפרמיום הופעל ל־${days} ימים — אזור פרימיום, בונוס יומי ומסגרת זהב מחכים לך!`);
  } else return res.status(400).json({ error: 'שירות לא מוכר' });
  res.json({ ok: true, kind, services: await serviceState(await one('SELECT * FROM users WHERE id=?', [req.user.id])) });
}));
app.post('/api/shop/premium-daily', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (!isPremiumUser(u)) return res.status(403).json({ error: 'הבונוס היומי הוא למנויי פרמיום בלבד' });
  const period = await currentDailyPeriod();
  const cfg = await expansionCfg();
  const claimed = await tx(async () => {
    const rows = await run(
      `UPDATE users SET premium_daily_last=? WHERE id=?
       AND COALESCE(premium_daily_last,'') <> ? RETURNING id`,
      [period.day, req.user.id, period.day]);
    if (!rows?.length) return false;
    await addCurrency(req.user.id, 'silver', cfg.premiumDailySilver);
    await addCurrency(req.user.id, 'gold', cfg.premiumDailyGold);
    return true;
  });
  if (!claimed) return res.status(400).json({ error: 'כבר אספת את בונוס הפרמיום היום' });
  res.json({ ok: true, silver: cfg.premiumDailySilver, gold: cfg.premiumDailyGold, day: period.day, resetsAt: period.resetsAt });
}));
app.post('/api/shop/exchange', auth, wrap(async (req: any, res: any) => {
  const replay = await idempotentReplay(req, 'shop-exchange');
  if (replay) return res.json(replay);
  const cfg = await expansionCfg();
  const amount = Math.max(1, Math.min(10000, Math.floor(Number(req.body.amount) || 0)));
  const direction = req.body.direction;
  if (!['silver-to-gold', 'gold-to-silver'].includes(direction))
    return res.status(400).json({ error: 'כיוון המרה לא מוכר' });
  const payload = await tx(async () => {
    if (direction === 'silver-to-gold') {
      const cost = amount * cfg.exchangeSilverPerGold;
      if ((await tryDebitCurrency(req.user.id, 'silver', cost)) === null)
        throw Object.assign(new Error(`צריך ${cost} כסף ל־${amount} זהב`), { status: 400 });
      await addCurrency(req.user.id, 'gold', amount);
    } else {
      if ((await tryDebitCurrency(req.user.id, 'gold', amount)) === null)
        throw Object.assign(new Error('אין מספיק זהב'), { status: 400 });
      await addCurrency(req.user.id, 'silver', amount * cfg.exchangeSilverPerGold);
    }
    const fresh = await one('SELECT silver, gold FROM users WHERE id=?', [req.user.id]);
    return { ok: true, silver: Number(fresh.silver), gold: Number(fresh.gold),
      rate: cfg.exchangeSilverPerGold, direction, amount };
  }).catch((e: any) => {
    if (e?.status === 400) return { error: e.message };
    throw e;
  });
  if ((payload as any).error) return res.status(400).json(payload);
  await idempotentStore(req, 'shop-exchange', payload);
  res.json(payload);
}));

// Trade evolution for the receiving owner: if the species evolves by
// trade while holding an item (Metal Coat…), the receiver must hold it
// in their bag; it is consumed. Returns evolution info or null.
async function tradeEvolve(pokemonId: string, newOwnerId: string) {
  const loaded = await loadInstance(pokemonId);
  if (!loaded) return null;
  const tradeEvo = (loaded.species.evolutions || []).find((e: any) => e.method === 'trade');
  const heldItem = tradeEvo?.item && (await itemQty(newOwnerId, tradeEvo.item)) > 0
    ? tradeEvo.item : null;
  const result = await checkEvolutionDetailed(pokemonId, 'trade', undefined, { heldItem });
  if (!result) return null;
  if (result.heldItemConsumed) await takeItem(newOwnerId, result.heldItemConsumed);
  const after = await loadInstance(pokemonId);
  return { from: loaded.species.name, to: after!.species.name, toId: result.to,
    heldItemConsumed: result.heldItemConsumed, pokemon: after!.pub };
}

// ---------- market + personal stalls (round 4) ----------
// Listings may be priced in silver or gold (admin switch), item listings
// carry a quantity, and the seller pays the admin market fee out of the
// proceeds. Every seller has a stall page (name/description/banner).
const RARITY_RANK: Record<string, number> = { common: 0, uncommon: 1, rare: 2, veryRare: 3, legendary: 4 };
async function stallOf(userRow: any) {
  const count = await one("SELECT COUNT(*) AS c FROM market_listings WHERE seller_id=? AND status='open'", [userRow.id])
    .catch(() => null);
  return {
    userId: userRow.id, username: userRow.username, trainerName: userRow.trainer_name,
    name: userRow.stall_name || `הבסטה של ${userRow.trainer_name}`,
    desc: userRow.stall_desc || '', banner: sanitizeStallBanner(userRow.stall_banner),
    listingsCount: Number(count?.c || 0),
    online: Number(userRow.last_seen || 0) > now() - 10 * 60 * 1000,
    device: userRow.device || '',
  };
}
async function listingPub(r: any, viewerId: string) {
  let pokemon = null; let rarity = '';
  if (r.pokemon_id) {
    const l = await loadInstance(r.pokemon_id);
    pokemon = l?.pub || null;
    if (l) rarity = pokemon.shiny ? 'shiny' : rarityTier(l.species);
  }
  return { id: r.id, seller: r.seller, sellerId: r.seller_id, price: Number(r.price),
    currency: r.currency === 'gold' ? 'gold' : 'silver', qty: Math.max(1, Number(r.qty || 1)),
    itemId: r.item_id, item: r.item_id ? (await getItem(r.item_id)) : null,
    pokemon, rarity, createdAt: Number(r.created_at), mine: r.seller_id === viewerId,
    stall: { name: r.stall_name || `הבסטה של ${r.seller}`, banner: sanitizeStallBanner(r.stall_banner) } };
}
app.get('/api/market', auth, wrap(async (req: any, res: any) => {
  const cfg4 = await round4Cfg();
  const rows = await q(`SELECT m.*, u.trainer_name AS seller, u.stall_name, u.stall_banner
    FROM market_listings m JOIN users u ON u.id=m.seller_id
    WHERE m.status='open' ORDER BY m.created_at DESC LIMIT 300`);
  let listings = await Promise.all(rows.map((r: any) => listingPub(r, req.user.id)));
  const search = String(req.query.q || '').trim().toLowerCase();
  const type = String(req.query.type || '');           // pokemon | item
  const currency = String(req.query.currency || '');   // silver | gold
  const sellerId = String(req.query.sellerId || '');
  const sort = String(req.query.sort || 'new');
  if (search) listings = listings.filter((l: any) =>
    (l.pokemon && (l.pokemon.name.includes(search) || (l.pokemon.nickname || '').toLowerCase().includes(search)))
    || (l.item && (l.item.he.includes(search) || (l.item.en || '').toLowerCase().includes(search)))
    || l.seller.toLowerCase().includes(search) || l.stall.name.toLowerCase().includes(search));
  if (type === 'pokemon') listings = listings.filter((l: any) => l.pokemon);
  if (type === 'item') listings = listings.filter((l: any) => l.itemId);
  if (currency === 'silver' || currency === 'gold')
    listings = listings.filter((l: any) => l.currency === currency);
  if (sellerId) listings = listings.filter((l: any) => l.sellerId === sellerId);
  const byPrice = (a: any, b: any) => (a.currency === b.currency ? a.price - b.price : a.currency === 'silver' ? -1 : 1);
  if (sort === 'price-asc') listings.sort(byPrice);
  else if (sort === 'price-desc') listings.sort((a: any, b: any) => byPrice(b, a));
  else if (sort === 'level') listings.sort((a: any, b: any) => (b.pokemon?.level || 0) - (a.pokemon?.level || 0));
  else if (sort === 'iv') listings.sort((a: any, b: any) => (b.pokemon?.ivPercent || 0) - (a.pokemon?.ivPercent || 0));
  else if (sort === 'rarity') listings.sort((a: any, b: any) =>
    (RARITY_RANK[b.rarity] ?? (b.rarity === 'shiny' ? 5 : -1)) - (RARITY_RANK[a.rarity] ?? (a.rarity === 'shiny' ? 5 : -1)));
  const sales = await q(`SELECT m.*, u.trainer_name AS buyer FROM market_listings m
    LEFT JOIN users u ON u.id=m.buyer_id WHERE m.seller_id=? AND m.status='sold' ORDER BY m.sold_at DESC LIMIT 20`, [req.user.id]);
  const sellerRows = await q(`SELECT DISTINCT u.* FROM users u
    JOIN market_listings m ON m.seller_id=u.id AND m.status='open' LIMIT 60`);
  const svc = await serviceState(req.user);
  res.json({ listings, sales, feePct: cfg4.marketFeePct, goldEnabled: cfg4.marketGoldEnabled,
    banners: STALL_BANNERS, capacity: svc.market,
    myStall: await stallOf(req.user),
    stalls: await Promise.all(sellerRows.map((u: any) => stallOf(u))) });
}));
app.put('/api/market/stall', auth, wrap(async (req: any, res: any) => {
  const name = (await moderate(req.user, 'stall',
    String(req.body.name || '').normalize('NFC').trim().slice(0, 40))).body;
  const desc = (await moderate(req.user, 'stall',
    String(req.body.desc || '').normalize('NFC').trim().slice(0, 200))).body;
  await run('UPDATE users SET stall_name=?, stall_desc=?, stall_banner=? WHERE id=?',
    [name, desc, sanitizeStallBanner(req.body.banner), req.user.id]);
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, stall: await stallOf(fresh) });
}));
app.get('/api/market/stall/:userId', auth, wrap(async (req: any, res: any) => {
  const seller = await one('SELECT * FROM users WHERE id=?', [req.params.userId]);
  if (!seller) return res.status(404).json({ error: 'הבסטה לא נמצאה' });
  const rows = await q(`SELECT m.*, u.trainer_name AS seller, u.stall_name, u.stall_banner
    FROM market_listings m JOIN users u ON u.id=m.seller_id
    WHERE m.status='open' AND m.seller_id=? ORDER BY m.created_at DESC LIMIT 100`, [seller.id]);
  const cfg4 = await round4Cfg();
  res.json({ stall: await stallOf(seller), feePct: cfg4.marketFeePct,
    listings: await Promise.all(rows.map((r: any) => listingPub(r, req.user.id))) });
}));
app.post('/api/market/list', auth, wrap(async (req: any, res: any) => {
  const cfg4 = await round4Cfg();
  const price = Math.max(1, Math.floor(Number(req.body.price) || 0));
  const currency = req.body.currency === 'gold' ? 'gold' : 'silver';
  if (currency === 'gold' && !cfg4.marketGoldEnabled)
    return res.status(400).json({ error: 'מודעות בזהב כבויות על ידי ההנהלה' });
  const svc = await serviceState(req.user);
  if (svc.market.used >= svc.market.capacity)
    return res.status(400).json({ error: `אין מקומות פנויים בשוק (${svc.market.used}/${svc.market.capacity}) — הרחב בחנות` });
  if (req.body.pokemonId) {
    const loaded = await loadInstance(req.body.pokemonId);
    if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
    if (loaded.row.location === 'market') return res.status(400).json({ error: 'הפוקימון כבר במודעה' });
    const team = await userPokemon(req.user.id, 'team');
    if (loaded.row.location === 'team' && team.length <= 1) return res.status(400).json({ error: 'אי אפשר למכור את האחרון בצוות' });
    const claimed = await run(
      `UPDATE pokemon_instances SET location='market'
       WHERE id=? AND user_id=? AND location<>'market' RETURNING id`,
      [req.body.pokemonId, req.user.id]);
    if (!claimed?.length) return res.status(400).json({ error: 'הפוקימון כבר במודעה' });
    await run('INSERT INTO market_listings (id,seller_id,pokemon_id,price,currency,qty,created_at) VALUES (?,?,?,?,?,1,?)',
      [uid(), req.user.id, req.body.pokemonId, price, currency, now()]);
  } else if (req.body.itemId && (await getItem(req.body.itemId))) {
    const qty = Math.max(1, Math.min(999, Math.floor(Number(req.body.qty) || 1)));
    if (!(await takeItem(req.user.id, req.body.itemId, qty)))
      return res.status(400).json({ error: `אין לך ${qty} מהפריט הזה בתיק` });
    await run('INSERT INTO market_listings (id,seller_id,item_id,price,currency,qty,created_at) VALUES (?,?,?,?,?,?,?)',
      [uid(), req.user.id, req.body.itemId, price, currency, qty, now()]);
  } else return res.status(400).json({ error: 'בחר פוקימון או פריט' });
  res.json({ ok: true });
}));
app.post('/api/market/buy', auth, wrap(async (req: any, res: any) => {
  const replay = await idempotentReplay(req, 'market-buy');
  if (replay) return res.json(replay);
  const cfg4 = await round4Cfg();
  const listing = await one("SELECT * FROM market_listings WHERE id=? AND status='open'", [req.body.listingId]);
  if (!listing) return res.status(404).json({ error: 'המודעה כבר לא זמינה' });
  if (listing.seller_id === req.user.id) return res.status(400).json({ error: 'זו המודעה שלך' });
  const currency = listing.currency === 'gold' ? 'gold' : 'silver';
  const price = Number(listing.price);
  const buyer = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (Number(buyer[currency]) < price)
    return res.status(400).json({ error: currency === 'gold' ? 'אין מספיק זהב' : 'אין מספיק כסף' });
  let room = null;
  if (listing.pokemon_id) {
    room = await receiveRoom(buyer);
    if (!room.canReceive) return res.status(400).json({ error: pcFullError(room) });
  }
  const { tax: fee, net } = taxedAmount(price, cfg4.marketFeePct);
  // One transaction: conditional listing claim (exactly one buyer can
  // win, even across accounts), conditional debit, seller credit and
  // the item/pokemon grant. Nothing moves unless everything does.
  const bought = await tx(async () => {
    const claimed = await run(
      `UPDATE market_listings SET status='sold', sold_at=?, buyer_id=?, fee=?
       WHERE id=? AND status='open' RETURNING id`,
      [now(), req.user.id, fee, listing.id]);
    if (!claimed?.length)
      throw Object.assign(new Error('המודעה כבר לא זמינה'), { status: 409 });
    if ((await tryDebitCurrency(req.user.id, currency, price)) === null)
      throw Object.assign(new Error(currency === 'gold' ? 'אין מספיק זהב' : 'אין מספיק כסף'),
        { status: 400 });
    await addCurrency(listing.seller_id, currency, net);
    if (listing.pokemon_id) {
      const moved = await run(
        `UPDATE pokemon_instances SET user_id=?, location=?, happiness=70
         WHERE id=? AND user_id=? AND location='market' RETURNING id`,
        [req.user.id, room!.destination, listing.pokemon_id, listing.seller_id]);
      if (!moved?.length)
        throw Object.assign(new Error('המודעה כבר לא זמינה'), { status: 409 });
    }
    if (listing.item_id)
      await giveItem(req.user.id, listing.item_id, Math.max(1, Number(listing.qty || 1)));
    const bal = await one('SELECT silver, gold FROM users WHERE id=?', [req.user.id]);
    return { silver: Number(bal.silver), gold: Number(bal.gold) };
  }).catch((e: any) => {
    if (e?.status) return { error: e.message, status: e.status };
    throw e;
  });
  if ((bought as any).error)
    return res.status((bought as any).status).json({ error: (bought as any).error });
  let evolved = null;
  if (listing.pokemon_id) {
    evolved = await tradeEvolve(listing.pokemon_id, req.user.id);
    if (evolved)
      await notify(req.user.id, `✨ ${evolved.from} התפתח ל־${evolved.to} בעקבות הרכישה בשוק!`, 'trade');
  }
  await notify(listing.seller_id,
    `מכרת בבסטה תמורת ${price} ${currency === 'gold' ? 'זהב' : 'כסף'} (עמלת שוק ${fee}, קיבלת ${net})!`, 'trade');
  await bumpStat(req.user.id, 'trades', 1);
  const payload = { ok: true, evolved, price, currency, fee, net,
    silver: (bought as any).silver, gold: (bought as any).gold };
  await idempotentStore(req, 'market-buy', payload);
  res.json(payload);
}));
app.post('/api/market/cancel', auth, wrap(async (req: any, res: any) => {
  const listing = await one("SELECT * FROM market_listings WHERE id=? AND seller_id=? AND status='open'", [req.body.listingId, req.user.id]);
  if (!listing) return res.status(404).json({ error: 'לא נמצא' });
  const cancelled = await tx(async () => {
    const claimed = await run(
      `UPDATE market_listings SET status='cancelled'
       WHERE id=? AND seller_id=? AND status='open' RETURNING id`,
      [listing.id, req.user.id]);
    if (!claimed?.length) return false;
    if (listing.pokemon_id)
      await run("UPDATE pokemon_instances SET location='pc' WHERE id=? AND user_id=? AND location='market'",
        [listing.pokemon_id, req.user.id]);
    if (listing.item_id) await giveItem(req.user.id, listing.item_id, Math.max(1, Number(listing.qty || 1)));
    return true;
  });
  if (!cancelled) return res.status(404).json({ error: 'לא נמצא' });
  res.json({ ok: true });
}));

// ---------- trades (real players, multi-component, two-sided) ----------
// A side may carry a pokemon + silver + gold + a list of items. The
// recipient accepts first, then the sender confirms the final terms —
// only then does anything move (re-validated at execution: ownership,
// balances, inventory, PC capacity for the net pokemon change).
async function tradeSideCheck(userId: string, side: any, label: string): Promise<string | null> {
  const u = await one('SELECT silver, gold FROM users WHERE id=?', [userId]);
  if (!u) return `${label}: המשתמש לא נמצא`;
  if (Number(u.silver) < side.silver) return `${label}: אין מספיק כסף`;
  if (Number(u.gold) < side.gold) return `${label}: אין מספיק זהב`;
  if (side.pokemonId) {
    const l = await loadInstance(side.pokemonId);
    if (!l || l.row.user_id !== userId || l.row.location === 'market')
      return `${label}: הפוקימון כבר לא זמין`;
  }
  for (const it of side.items)
    if ((await itemQty(userId, it.itemId)) < it.qty)
      return `${label}: אין מספיק ${(await getItem(it.itemId))?.he || it.itemId} בתיק`;
  return null;
}
const tradeSidesOf = (t: any) => ({
  offer: { pokemonId: t.offer_pokemon || null, silver: Number(t.offer_silver || 0),
    gold: Number(t.offer_gold || 0), items: sanitizeTradeItems(parse(t.offer_items, [])) },
  request: { pokemonId: t.request_pokemon || null, silver: Number(t.request_silver || 0),
    gold: Number(t.request_gold || 0), items: sanitizeTradeItems(parse(t.request_items, [])) },
});
app.get('/api/trades', auth, wrap(async (req: any, res: any) => {
  const rows = await q(`SELECT t.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name FROM trades t
    JOIN users fu ON fu.id=t.from_user JOIN users tu ON tu.id=t.to_user
    WHERE t.from_user=? OR t.to_user=? ORDER BY t.created_at DESC LIMIT 50`, [req.user.id, req.user.id]);
  const players = await q('SELECT id, trainer_name, level FROM users WHERE id != ? ORDER BY last_seen DESC LIMIT 50', [req.user.id]);
  const items = await getItems();
  const enrichItems = (list: any[]) => list.map(it => ({ ...it, item: items[it.itemId] || null }));
  const enrich = async (r: any) => {
    const sides = tradeSidesOf(r);
    return {
      ...r, ...sides,
      offerItems: enrichItems(sides.offer.items), requestItems: enrichItems(sides.request.items),
      offerPokemon: r.offer_pokemon ? (await loadInstance(r.offer_pokemon))?.pub : null,
      requestPokemon: r.request_pokemon ? (await loadInstance(r.request_pokemon))?.pub : null,
      incoming: r.to_user === req.user.id,
      fromConfirmed: !!Number(r.from_confirmed), toConfirmed: !!Number(r.to_confirmed),
    };
  };
  res.json({ trades: await Promise.all(rows.map(enrich)), players,
    transfer: await transferInfo(req.user.id) });
}));
app.post('/api/trades', auth, wrap(async (req: any, res: any) => {
  const b = req.body || {};
  const toUser = String(b.toUser || '');
  if (!toUser || toUser === req.user.id) return res.status(400).json({ error: 'בחר שחקן אחר' });
  const target = await one('SELECT id, trainer_name FROM users WHERE id=?', [toUser]);
  if (!target) return res.status(404).json({ error: 'השחקן לא נמצא' });
  if (await isBlockedBy(toUser, req.user.id))
    return res.status(403).json({ error: 'המשתמש חסם אותך — אי אפשר להציע לו מסחר' });
  const amt = (v: any) => Math.max(0, Math.min(10000000, Math.floor(Number(v) || 0)));
  const offer = { pokemonId: b.offerPokemon || null, silver: amt(b.offerSilver),
    gold: amt(b.offerGold), items: sanitizeTradeItems(b.offerItems) };
  const request = { pokemonId: b.requestPokemon || null, silver: amt(b.requestSilver),
    gold: amt(b.requestGold), items: sanitizeTradeItems(b.requestItems) };
  const empty = (s: any) => !s.pokemonId && !s.silver && !s.gold && !s.items.length;
  if (empty(offer) && empty(request))
    return res.status(400).json({ error: 'ההצעה ריקה — הוסף פוקימון, כסף, זהב או פריטים' });
  for (const it of [...offer.items, ...request.items])
    if (!(await getItem(it.itemId))) return res.status(400).json({ error: `פריט לא מוכר: ${it.itemId}` });
  const offerErr = await tradeSideCheck(req.user.id, offer, 'הצד שלך');
  if (offerErr) return res.status(400).json({ error: offerErr });
  if (request.pokemonId) {
    const l = await loadInstance(request.pokemonId);
    if (!l || l.row.user_id !== toUser || l.row.location === 'market')
      return res.status(400).json({ error: 'הפוקימון המבוקש לא שייך לשחקן הזה' });
  }
  const id = uid();
  await run(`INSERT INTO trades (id,from_user,to_user,offer_pokemon,offer_silver,offer_gold,offer_items,
      request_pokemon,request_silver,request_gold,request_items,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, req.user.id, toUser, offer.pokemonId, offer.silver, offer.gold, JSON.stringify(offer.items),
     request.pokemonId, request.silver, request.gold, JSON.stringify(request.items), now()]);
  await notify(toUser, `${req.user.trainer_name} שלח לך הצעת מסחר!`, 'trade');
  res.json({ ok: true, id });
}));
app.post('/api/trades/:id/respond', auth, wrap(async (req: any, res: any) => {
  const trade = await one('SELECT * FROM trades WHERE id=?', [req.params.id]);
  if (!trade || !['pending', 'confirming'].includes(trade.status))
    return res.status(404).json({ error: 'ההצעה לא זמינה' });
  const me = req.user.id;
  if (me !== trade.from_user && me !== trade.to_user)
    return res.status(403).json({ error: 'ההצעה לא שלך' });
  const action = String(req.body.action || (req.body.accept ? 'accept' : 'decline'));
  if (action === 'decline' || action === 'cancel') {
    const moved = await run(
      `UPDATE trades SET status=? WHERE id=? AND status IN ('pending','confirming') RETURNING id`,
      [action === 'cancel' && me === trade.from_user ? 'cancelled' : 'declined', trade.id]);
    if (!moved?.length) return res.status(409).json({ error: 'ההצעה כבר לא זמינה' });
    await notify(me === trade.from_user ? trade.to_user : trade.from_user,
      action === 'cancel' ? 'הצעת המסחר בוטלה על ידי המציע' : 'הצעת המסחר נדחתה', 'trade');
    return res.json({ ok: true, status: action === 'cancel' ? 'cancelled' : 'declined' });
  }
  const { offer, request } = tradeSidesOf(trade);
  if (action === 'accept') {
    if (me !== trade.to_user) return res.status(403).json({ error: 'רק הנמען יכול לאשר' });
    if (trade.status !== 'pending') return res.status(409).json({ error: 'ההצעה כבר אושרה — ממתין לאישור המציע' });
    const err = await tradeSideCheck(me, request, 'הצד שלך')
      || await tradeSideCheck(trade.from_user, offer, 'הצד של המציע');
    if (err) return res.status(400).json({ error: err });
    const moved = await run(
      `UPDATE trades SET status='confirming', to_confirmed=1
       WHERE id=? AND status='pending' RETURNING id`, [trade.id]);
    if (!moved?.length) return res.status(409).json({ error: 'ההצעה כבר אושרה — ממתין לאישור המציע' });
    await notify(trade.from_user, 'הצעת המסחר אושרה — אשר סופית כדי לבצע את ההחלפה!', 'trade');
    return res.json({ ok: true, status: 'confirming' });
  }
  if (action === 'confirm') {
    if (me !== trade.from_user) return res.status(403).json({ error: 'רק המציע מאשר סופית' });
    if (trade.status !== 'confirming' || !Number(trade.to_confirmed))
      return res.status(409).json({ error: 'הנמען עוד לא אישר את ההצעה' });
    const fromUser = await one('SELECT * FROM users WHERE id=?', [trade.from_user]);
    const toUser = await one('SELECT * FROM users WHERE id=?', [trade.to_user]);
    const err = await tradeSideCheck(trade.from_user, offer, 'הצד שלך')
      || await tradeSideCheck(trade.to_user, request, 'הצד של הנמען');
    if (err) return res.status(400).json({ error: err });
    // PC capacity for the NET pokemon change of each side.
    if (offer.pokemonId && !request.pokemonId) {
      const room = await receiveRoom(toUser);
      if (!room.canReceive) return res.status(400).json({ error: `למקבל אין מקום: ${pcFullError(room)}` });
    }
    if (request.pokemonId && !offer.pokemonId) {
      const room = await receiveRoom(fromUser);
      if (!room.canReceive) return res.status(400).json({ error: `לך אין מקום: ${pcFullError(room)}` });
    }
    // Execution is one transaction: conditional status claim (exactly
    // one confirm can ever execute), net conditional debits (a side
    // that can no longer pay aborts everything), atomic item takes and
    // conditional pokemon ownership moves.
    const offerRoom = offer.pokemonId ? await receiveRoom(toUser) : null;
    const requestRoom = request.pokemonId ? await receiveRoom(fromUser) : null;
    const executed = await tx(async () => {
      const claimed = await run(
        `UPDATE trades SET status='accepted', from_confirmed=1
         WHERE id=? AND status='confirming' AND to_confirmed=1 RETURNING id`, [trade.id]);
      if (!claimed?.length)
        throw Object.assign(new Error('ההצעה כבר בוצעה או בוטלה'), { status: 409 });
      const netSilver = offer.silver - request.silver; // from -> to
      const netGold = offer.gold - request.gold;
      if (netSilver > 0) {
        if ((await tryDebitCurrency(trade.from_user, 'silver', netSilver)) === null)
          throw Object.assign(new Error('הצד שלך: אין מספיק כסף'), { status: 400 });
        await addCurrency(trade.to_user, 'silver', netSilver);
      } else if (netSilver < 0) {
        if ((await tryDebitCurrency(trade.to_user, 'silver', -netSilver)) === null)
          throw Object.assign(new Error('הצד של הנמען: אין מספיק כסף'), { status: 400 });
        await addCurrency(trade.from_user, 'silver', -netSilver);
      }
      if (netGold > 0) {
        if ((await tryDebitCurrency(trade.from_user, 'gold', netGold)) === null)
          throw Object.assign(new Error('הצד שלך: אין מספיק זהב'), { status: 400 });
        await addCurrency(trade.to_user, 'gold', netGold);
      } else if (netGold < 0) {
        if ((await tryDebitCurrency(trade.to_user, 'gold', -netGold)) === null)
          throw Object.assign(new Error('הצד של הנמען: אין מספיק זהב'), { status: 400 });
        await addCurrency(trade.from_user, 'gold', -netGold);
      }
      for (const it of offer.items) {
        if (!(await takeItem(trade.from_user, it.itemId, it.qty)))
          throw Object.assign(new Error('פריט מוצע חסר בתיק'), { status: 400 });
        await giveItem(trade.to_user, it.itemId, it.qty);
      }
      for (const it of request.items) {
        if (!(await takeItem(trade.to_user, it.itemId, it.qty)))
          throw Object.assign(new Error('פריט מבוקש חסר בתיק'), { status: 400 });
        await giveItem(trade.from_user, it.itemId, it.qty);
      }
      if (offer.pokemonId) {
        const moved = await run(
          `UPDATE pokemon_instances SET user_id=?, location=?
           WHERE id=? AND user_id=? AND location<>'market' RETURNING id`,
          [trade.to_user, offerRoom!.destination, offer.pokemonId, trade.from_user]);
        if (!moved?.length)
          throw Object.assign(new Error('הצד שלך: הפוקימון כבר לא זמין'), { status: 400 });
      }
      if (request.pokemonId) {
        const moved = await run(
          `UPDATE pokemon_instances SET user_id=?, location=?
           WHERE id=? AND user_id=? AND location<>'market' RETURNING id`,
          [trade.from_user, requestRoom!.destination, request.pokemonId, trade.to_user]);
        if (!moved?.length)
          throw Object.assign(new Error('הצד של הנמען: הפוקימון כבר לא זמין'), { status: 400 });
      }
      return true;
    }).catch((e: any) => {
      if (e?.status) return { error: e.message, status: e.status };
      throw e;
    });
    if ((executed as any).error)
      return res.status((executed as any).status).json({ error: (executed as any).error });
    const evolved: any[] = [];
    const evolveTraded = async (pokemonId: string, newOwner: any) => {
      const ev = await tradeEvolve(pokemonId, newOwner.id);
      if (ev) {
        evolved.push(ev);
        await notify(newOwner.id, `✨ ${ev.from} התפתח ל־${ev.to} בעקבות ההחלפה!`, 'trade');
      }
    };
    if (offer.pokemonId) await evolveTraded(offer.pokemonId, toUser);
    if (request.pokemonId) await evolveTraded(request.pokemonId, fromUser);
    await notify(trade.to_user, 'המסחר בוצע בהצלחה!', 'trade');
    await bumpStat(trade.from_user, 'trades', 1);
    await bumpStat(trade.to_user, 'trades', 1);
    return res.json({ ok: true, status: 'accepted', evolved });
  }
  return res.status(400).json({ error: 'פעולה לא מוכרת' });
}));

// ---------- chat / forum / messages / leaderboard ----------
app.get('/api/chat', auth, wrap(async (req: any, res: any) => {
  await touchDevice(req, req.user.id);
  await maybeProfessorTip().catch(() => {});
  const rows = await q(`SELECT m.*, u.is_admin, u.role AS user_role, u.level AS user_level, u.trainer_avatar, u.cosmetic_base, u.equipped_cosmetics, u.cosmetic_snapshot, u.username AS account, u.profile_pic, u.profile_frame, u.title AS user_title, u.device AS user_device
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
    m.role = roleOf({ role: m.user_role, is_admin: m.is_admin });
    m.isAdmin = m.role === 'admin';
    m.device = m.user_device || '';
    // Per-message menu rights, computed server-side (same rules the
    // PUT/DELETE endpoints enforce) so the client only shows the menu
    // where it will actually work.
    if (m.user_id) {
      m.cosmetic_snapshot = userImageUrl(m.user_id, 'snapshot', m.cosmetic_snapshot || '');
      m.profile_pic = userImageUrl(m.user_id, 'profile', m.profile_pic || '');
    }
    m.mine = isOwnChatMessage(req.user, m);
    m.canEdit = canEditChatMessage(req.user, m, now());
    m.canDelete = canDeleteChatMessage(req.user, m);
  }
  const onlineRows = await q(`SELECT id, username, trainer_name, level, is_admin, role, trainer_avatar, profile_pic, profile_frame, title, device, last_seen FROM users
    WHERE last_seen > ? ORDER BY level DESC LIMIT 30`, [now() - 10 * 60 * 1000]);
  const online = onlineRows.map((o: any) => ({ ...o, profile_pic: userImageUrl(o.id, 'profile', o.profile_pic || ''), role: roleOf(o), isAdmin: roleOf(o) === 'admin', online: true }));
  // Friends tab: who I follow, who follows me (mutual flagged), each with
  // online state + device.
  const friendRows = async (sql: string) => q(sql, [req.user.id]);
  const [followingRows, followerRows] = await Promise.all([
    friendRows(`SELECT u.id, u.username, u.trainer_name, u.level, u.is_admin, u.role, u.trainer_avatar,
        u.profile_pic, u.profile_frame, u.title, u.device, u.last_seen
      FROM follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=?
      ORDER BY u.last_seen DESC LIMIT 100`),
    friendRows(`SELECT u.id, u.username, u.trainer_name, u.level, u.is_admin, u.role, u.trainer_avatar,
        u.profile_pic, u.profile_frame, u.title, u.device, u.last_seen
      FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.following_id=?
      ORDER BY u.last_seen DESC LIMIT 100`),
  ]);
  const followingIds = new Set(followingRows.map((r: any) => r.id));
  const followerIds = new Set(followerRows.map((r: any) => r.id));
  const friendPub = (r: any) => ({ ...r, profile_pic: userImageUrl(r.id, 'profile', r.profile_pic || ''), role: roleOf(r), isAdmin: roleOf(r) === 'admin',
    online: Number(r.last_seen || 0) > now() - 10 * 60 * 1000,
    mutual: followingIds.has(r.id) && followerIds.has(r.id),
    iFollow: followingIds.has(r.id), followsMe: followerIds.has(r.id) });
  res.json({ messages, online,
    friends: { following: followingRows.map(friendPub), followers: followerRows.map(friendPub) } });
}));
// Periodic professor system tip in chat (admin edits tips + frequency).
let professorTipBusy = false;
async function maybeProfessorTip() {
  if (professorTipBusy) return;
  professorTipBusy = true;
  try {
    const cfg = await round4Cfg();
    if (!cfg.professorTipsEnabled || !cfg.professorTips.length) return;
    const row = await one("SELECT value FROM game_settings WHERE key='professor_tip'");
    const state = parse(row?.value, { lastAt: 0, index: 0 });
    if (now() - Number(state.lastAt || 0) < cfg.professorTipMinutes * 60 * 1000) return;
    const idx = Math.abs(Math.floor(Number(state.index) || 0)) % cfg.professorTips.length;
    await run('INSERT INTO chat_messages (id,user_id,username,body,kind,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), null, 'הפרופסור', cfg.professorTips[idx], 'tip', now()]);
    await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('professor_tip',?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
      [JSON.stringify({ lastAt: now(), index: idx + 1 }), now()]);
  } finally { professorTipBusy = false; }
}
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
  expansion: { ...DEFAULT_EXPANSION },
  round2: { ...DEFAULT_ROUND2 },
  round3: { ...DEFAULT_ROUND3 },
  round4: { ...DEFAULT_ROUND4 },
  drops: { ...DEFAULT_DROPS },
  evTrain: { gainPerSession: 4, silverPerSession: 160, resetGold: 15, resetStatGold: 5 },
  profile: { genderChangeGold: 100 },
  fieldTrainers: structuredClone(DEFAULT_FIELD_TRAINERS),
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
function sanitizeEvTrain(v: any) {
  const d = DEFAULT_CONFIG.evTrain;
  const num = (x: any, lo: number, hi: number, fb: number) => {
    const n = Number(x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : fb;
  };
  return {
    gainPerSession: num(v?.gainPerSession, 1, 252, d.gainPerSession),
    silverPerSession: num(v?.silverPerSession, 0, 1000000, d.silverPerSession),
    resetGold: num(v?.resetGold, 0, 100000, d.resetGold),
    resetStatGold: num(v?.resetStatGold, 0, 100000, d.resetStatGold),
  };
}
let gameConfigCache: { at: number; value: any } | null = null;
async function gameConfig() {
  // Hot path: battle actions read config many times per turn. A 5s TTL
  // keeps admin edits near-instant while removing repeated DB reads.
  if (gameConfigCache && Date.now() - gameConfigCache.at < 5000) return gameConfigCache.value;
  const row = await one("SELECT value FROM game_settings WHERE key='config'");
  const saved = parse(row?.value, {});
  const cfg = { ...DEFAULT_CONFIG, ...saved,
    wheel: Array.isArray(saved.wheel) && saved.wheel.length >= 2 ? saved.wheel : DEFAULT_CONFIG.wheel,
    questRewards: saved.questRewards || {}, fieldLevels: sanitizeFieldLevels(saved.fieldLevels),
    expansion: sanitizeExpansion(saved.expansion), round2: sanitizeRound2(saved.round2),
    round3: sanitizeRound3(saved.round3), round4: sanitizeRound4(saved.round4),
    drops: sanitizeDrops(saved.drops, saved.round3), evTrain: sanitizeEvTrain(saved.evTrain),
    profile: { genderChangeGold: Math.max(0, Math.min(100000, Math.round(Number(saved.profile?.genderChangeGold) || 100))) },
    fieldTrainers: sanitizeFieldTrainers(saved.fieldTrainers) };
  gameConfigCache = { at: Date.now(), value: cfg };
  return cfg;
}
app.post('/api/chat', auth, chatLimiter, wrap(async (req: any, res: any) => {
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: `הושתקת מהצ׳אט עד ${new Date(Number(req.user.muted_until)).toLocaleString('he-IL')}` });
  const raw = String(req.body.body || '').normalize('NFC').slice(0, 300).trim();
  if (!raw) return res.status(400).json({ error: 'הודעה ריקה' });
  const mod = await moderate(req.user, 'chat', raw);
  const mid = uid();
  await run('INSERT INTO chat_messages (id,user_id,username,body,created_at) VALUES (?,?,?,?,?)',
    [mid, req.user.id, req.user.trainer_name, mod.body, now()]);
  await notifyMentions(req.user, mod.body, 'צ׳אט');
  if (mod.eventId) await run('UPDATE moderation_events SET message_id=? WHERE id=?', [mid, mod.eventId]);
  res.json({ ok: true, moderated: mod.flagged });
}));
// Edit/delete from inside the chat itself: admins may touch any message
// (including system/tip announcements), regular users only their own.
// Permissions are enforced here on the server (chat-edit.ts), never trusted
// from the client. Edits go through the same auto-moderation as posting and
// are marked "נערך" (+ the admin's name when an admin edited someone else's
// message); admin actions land in the admin log.
app.put('/api/chat/:id', auth, wrap(async (req: any, res: any) => {
  const msg = await one('SELECT * FROM chat_messages WHERE id=?', [req.params.id]);
  if (!msg) return res.status(404).json({ error: 'ההודעה לא נמצאה' });
  if (!canEditChatMessage(req.user, msg, now()))
    return res.status(403).json({ error: 'אין הרשאה לערוך את ההודעה הזו' });
  const raw = cleanChatEdit(req.body.body);
  if (!raw) return res.status(400).json({ error: 'הודעה ריקה' });
  const mod = await moderate(req.user, 'chat', raw);
  const byAdmin = isChatAdmin(req.user) && !isOwnChatMessage(req.user, msg);
  await run('UPDATE chat_messages SET body=?, edited_at=?, edited_by=? WHERE id=?',
    [mod.body, now(), byAdmin ? req.user.trainer_name : '', msg.id]);
  if (mod.eventId) await run('UPDATE moderation_events SET message_id=? WHERE id=?', [msg.id, mod.eventId]);
  if (byAdmin) await adminLog(req, 'chat.edit', msg.username,
    `לפני: ${String(msg.body).slice(0, 120)} | אחרי: ${mod.body.slice(0, 120)}`);
  res.json({ ok: true, moderated: mod.flagged });
}));
app.delete('/api/chat/:id', auth, wrap(async (req: any, res: any) => {
  const msg = await one('SELECT * FROM chat_messages WHERE id=?', [req.params.id]);
  if (!msg) return res.status(404).json({ error: 'ההודעה לא נמצאה' });
  if (!canDeleteChatMessage(req.user, msg))
    return res.status(403).json({ error: 'אין הרשאה למחוק את ההודעה הזו' });
  await run('DELETE FROM chat_reactions WHERE message_id=?', [msg.id]);
  await run('DELETE FROM chat_messages WHERE id=?', [msg.id]);
  if (isChatAdmin(req.user) && !isOwnChatMessage(req.user, msg))
    await adminLog(req, 'chat.delete', msg.username, String(msg.body).slice(0, 120));
  res.json({ ok: true });
}));
// Staff mute/unmute from the chat itself (moderator's main tool; also
// manager/admin). Rank rules + duration caps live in roles.ts; every
// action is logged. minutes=0 lifts the mute.
app.post('/api/moderation/mute', auth, moderationOnly, wrap(async (req: any, res: any) => {
  const targetId = String(req.body?.userId || '');
  const target = targetId ? await one('SELECT * FROM users WHERE id=?', [targetId]) : null;
  if (!target) return res.status(404).json({ error: 'המשתמש לא נמצא' });
  if (!canMute(req.user, target))
    return res.status(403).json({ error: 'אי אפשר להשתיק משתמש בדרגה שלך או מעליה' });
  const minutes = Math.max(0, Math.min(maxMuteMinutes(roleOf(req.user)),
    Math.round(Number(req.body?.minutes) || 0)));
  await run('UPDATE users SET muted_until=? WHERE id=?',
    [minutes > 0 ? now() + minutes * 60000 : 0, target.id]);
  await adminLog(req, minutes > 0 ? 'user.mute' : 'user.unmute', target.username,
    minutes > 0 ? `${minutes} דקות (${ROLE_HE[roleOf(req.user)]})` : `בוטלה השתקה (${ROLE_HE[roleOf(req.user)]})`);
  if (minutes > 0) await notify(target.id,
    `🔇 הושתקת מהצ׳אט ל־${minutes >= 1440 ? `${Math.round(minutes / 1440)} ימים` : minutes >= 60 ? `${Math.round(minutes / 60)} שעות` : `${minutes} דקות`} על ידי צוות המשחק.`, 'system');
  res.json({ ok: true, minutes, mutedUntil: minutes > 0 ? now() + minutes * 60000 : 0 });
}));
const threadPub = (t: any, cats: any[] = []) => ({ ...t, body: sanitizeRich(t.body),
  profile_pic: t.user_id ? userImageUrl(t.user_id, 'profile', t.profile_pic || '') : (t.profile_pic || ''),
  locked: !!Number(t.locked), pinned: !!Number(t.pinned),
  category: t.category || 'general',
  categoryHe: cats.length ? forumCategoryOf(cats, t.category).he : (t.category || 'general'),
  categoryIcon: cats.length ? forumCategoryOf(cats, t.category).icon : '💬',
  views: Number(t.views || 0), replies: Number(t.replies || 0),
  unread: !!Number(t.unread || 0),
  lastActivityAt: Math.max(Number(t.created_at || 0), Number(t.last_post_at || 0)),
  authorRole: t.authorRole || roleOf({ role: t.author_role, is_admin: t.author_is_admin }),
  preview: richPlainText(t.body).slice(0, 220) });
app.get('/api/forum', auth, wrap(async (req: any, res: any) => {
  const cfg4 = await round4Cfg();
  const cats = cfg4.forumCategories;
  const category = String(req.query.category || '');
  const search = String(req.query.q || '').trim();
  const rows = await q(`SELECT t.*, u.username AS account, u.profile_pic, u.profile_frame, u.trainer_avatar, u.role AS author_role, u.is_admin AS author_is_admin,
      (SELECT COUNT(*) FROM forum_posts p WHERE p.thread_id=t.id) AS replies,
      (SELECT last_read_at FROM forum_reads r WHERE r.thread_id=t.id AND r.user_id=?) AS read_at
    FROM forum_threads t LEFT JOIN users u ON u.id=t.user_id
    ORDER BY t.pinned DESC, (CASE WHEN COALESCE(t.last_post_at,0) > t.created_at THEN t.last_post_at ELSE t.created_at END) DESC LIMIT 200`, [req.user.id])
    .catch(async () => q(`SELECT t.*, u.username AS account, u.profile_pic, u.profile_frame, u.trainer_avatar, u.role AS author_role, u.is_admin AS author_is_admin,
      (SELECT COUNT(*) FROM forum_posts p WHERE p.thread_id=t.id) AS replies
    FROM forum_threads t LEFT JOIN users u ON u.id=t.user_id
    ORDER BY t.pinned DESC, t.created_at DESC LIMIT 200`));
  // Unread = activity after my last read, not counting my own thread with
  // no replies from others (read_at is stamped when I open/post).
  for (const t of rows) {
    const activity = Math.max(Number(t.created_at || 0), Number(t.last_post_at || 0));
    const readAt = Number(t.read_at || 0);
    t.unread = activity > readAt && !(t.user_id === req.user.id && Number(t.last_post_at || 0) === 0) ? 1 : 0;
  }
  let threads = rows.map((t: any) => threadPub(t, cats));
  if (category && category !== 'all') threads = threads.filter((t: any) => t.category === category);
  if (search) {
    const needle = search.toLowerCase();
    threads = threads.filter((t: any) => t.title.toLowerCase().includes(needle)
      || (t.preview || '').toLowerCase().includes(needle)
      || (t.username || '').toLowerCase().includes(needle));
  }
  const categories = cats.map(c => ({
    ...c,
    threads: rows.filter((t: any) => (t.category || 'general') === c.id).length,
    unread: rows.filter((t: any) => (t.category || 'general') === c.id && t.unread).length,
  }));
  res.json({ threads: threads.slice(0, 100), categories,
    unreadTotal: rows.filter((t: any) => t.unread).length });
}));
app.post('/api/forum', auth, wrap(async (req: any, res: any) => {
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: 'הושתקת מהפורום' });
  const cfg4 = await round4Cfg();
  const cat = forumCategoryOf(cfg4.forumCategories, req.body.category);
  if (!cat.enabled && !can(req.user, 'moderation'))
    return res.status(403).json({ error: `הקטגוריה "${cat.he}" סגורה לפרסום` });
  const titleRaw = String(req.body.title || '').normalize('NFC').slice(0, 120).trim();
  if (!titleRaw || !richPlainText(String(req.body.body || '')).trim() && !/<img/i.test(String(req.body.body || '')))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  const title = (await moderate(req.user, 'forum', titleRaw)).body;
  const body = (await moderateRich(req.user, 'forum', String(req.body.body || ''))).body;
  const id = uid();
  await run('INSERT INTO forum_threads (id,user_id,username,title,body,category,created_at,last_post_at) VALUES (?,?,?,?,?,?,?,?)',
    [id, req.user.id, req.user.trainer_name, title, body, cat.id, now(), now()]);
  await markForumRead(req.user.id, id);
  await notifyMentions(req.user, richPlainText(body), 'פורום');
  res.json({ ok: true, id, category: cat.id });
}));
async function markForumRead(userId: string, threadId: string) {
  await run(`INSERT INTO forum_reads (user_id,thread_id,last_read_at) VALUES (?,?,?)
    ON CONFLICT(user_id,thread_id) DO UPDATE SET last_read_at=excluded.last_read_at`,
    [userId, threadId, now()]).catch(() => {});
}
app.get('/api/forum/:id', auth, wrap(async (req: any, res: any) => {
  const thread = await one(`SELECT t.*, u.username AS account, u.profile_pic, u.profile_frame, u.trainer_avatar, u.role AS author_role, u.is_admin AS author_is_admin, u.role AS author_role, u.is_admin AS author_is_admin
    FROM forum_threads t LEFT JOIN users u ON u.id=t.user_id WHERE t.id=?`, [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'לא נמצא' });
  // View counter + per-user read marker (round 4).
  await run('UPDATE forum_threads SET views=COALESCE(views,0)+1 WHERE id=?', [thread.id]).catch(() => {});
  thread.views = Number(thread.views || 0) + 1;
  await markForumRead(req.user.id, thread.id);
  const posts = await q(`SELECT p.*, u.username AS account, u.profile_pic, u.profile_frame, u.trainer_avatar, u.role AS author_role, u.is_admin AS author_is_admin
    FROM forum_posts p LEFT JOIN users u ON u.id=p.user_id WHERE p.thread_id=? ORDER BY p.created_at`, [req.params.id]);
  const cfg4 = await round4Cfg();
  res.json({ thread: threadPub({ ...thread, replies: posts.length,
      authorRole: roleOf({ role: thread.author_role, is_admin: thread.author_is_admin }) }, cfg4.forumCategories),
    posts: posts.map((p: any) => ({ ...p, body: sanitizeRich(p.body),
      profile_pic: p.user_id ? userImageUrl(p.user_id, 'profile', p.profile_pic || '') : (p.profile_pic || ''),
      authorRole: roleOf({ role: p.author_role, is_admin: p.author_is_admin }) })),
    categories: cfg4.forumCategories });
}));
app.post('/api/forum/:id/posts', auth, wrap(async (req: any, res: any) => {
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: 'הושתקת מהפורום' });
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'האשכול לא נמצא' });
  if (Number(thread.locked) && !can(req.user, 'moderation'))
    return res.status(403).json({ error: '🔒 האשכול נעול לתגובות על ידי המנהל' });
  const raw = String(req.body.body || '');
  if (!richPlainText(raw).trim() && !/<img/i.test(raw))
    return res.status(400).json({ error: 'הודעה ריקה' });
  const body = (await moderateRich(req.user, 'forum', raw)).body;
  await run('INSERT INTO forum_posts (id,thread_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), req.params.id, req.user.id, req.user.trainer_name, body, now()]);
  await run('UPDATE forum_threads SET last_post_at=? WHERE id=?', [now(), req.params.id]).catch(() => {});
  await markForumRead(req.user.id, req.params.id);
  if (thread.user_id !== req.user.id)
    await notify(thread.user_id, `💬 ${req.user.trainer_name} הגיב באשכול "${thread.title}"`, 'forum');
  await notifyMentions(req.user, richPlainText(body), 'פורום');
  res.json({ ok: true });
}));
app.get('/api/messages', auth, wrap(async (req: any, res: any) => {
  const rows = await q(`SELECT m.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name FROM messages m
    JOIN users fu ON fu.id=m.from_user JOIN users tu ON tu.id=m.to_user
    WHERE m.from_user=? OR m.to_user=? ORDER BY m.created_at DESC LIMIT 100`, [req.user.id, req.user.id]);
  await run('UPDATE messages SET read=1 WHERE to_user=?', [req.user.id]);
  const players = await q('SELECT id, trainer_name, level, last_seen, device FROM users WHERE id != ? ORDER BY last_seen DESC LIMIT 50', [req.user.id]);
  res.json({ messages: rows,
    players: players.map((p: any) => ({ ...p, online: Number(p.last_seen || 0) > now() - 10 * 60 * 1000 })),
    messageFrom: sanitizeSettings(parse(req.user.settings, {})).messageFrom });
}));
app.post('/api/messages', auth, wrap(async (req: any, res: any) => {
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: 'הושתקת מהודעות פרטיות' });
  const toUser = String(req.body.toUser || '');
  const target = toUser ? await one('SELECT * FROM users WHERE id=?', [toUser]) : null;
  if (!target) return res.status(404).json({ error: 'הנמען לא נמצא' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'אי אפשר לשלוח הודעה לעצמך' });
  if (await isBlockedBy(toUser, req.user.id))
    return res.status(403).json({ error: 'המשתמש חסם אותך — אי אפשר לשלוח לו הודעות' });
  // Round-4 message privacy: all / friends (recipient follows me) / none.
  const privacy = sanitizeMessageFrom(sanitizeSettings(parse(target.settings, {})).messageFrom);
  const [recipientFollows, iFollow] = await Promise.all([
    one('SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?', [toUser, req.user.id]),
    one('SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?', [req.user.id, toUser]),
  ]);
  if (!canMessage({ privacy, senderIsAdmin: can(req.user, 'moderation'),
      recipientFollowsSender: !!recipientFollows, mutualFollow: !!(recipientFollows && iFollow) }))
    return res.status(403).json({ error: privacy === 'none'
      ? `${target.trainer_name} לא מקבל הודעות פרטיות כרגע`
      : `${target.trainer_name} מקבל הודעות רק מחברים (מי שהוא עוקב אחריהם)` });
  const body = (await moderate(req.user, 'message',
    String(req.body.body || '').normalize('NFC').slice(0, 500).trim())).body;
  if (!body) return res.status(400).json({ error: 'חסר תוכן' });
  await run('INSERT INTO messages (id,from_user,to_user,body,created_at) VALUES (?,?,?,?,?)',
    [uid(), req.user.id, toUser, body, now()]);
  await notify(toUser, `הודעה חדשה מ־${req.user.trainer_name}`, 'forum');
  res.json({ ok: true });
}));
app.get('/api/leaderboard', auth, wrap(async (req: any, res: any) => {
  const [users, pokeAgg, battleAgg, exp] = await Promise.all([
    q(`SELECT id, username, trainer_name, level, trainer_avatar, profile_pic,
         profile_frame, profile_status, title, device, last_seen, badges,
         silver, gold, stats FROM users`),
    q(`SELECT user_id, COUNT(*) AS total, COUNT(DISTINCT species_id) AS dex,
        SUM(CASE WHEN shiny=1 THEN 1 ELSE 0 END) AS shiny
       FROM pokemon_instances GROUP BY user_id`),
    q(`SELECT user_id, COUNT(*) AS battles,
        SUM(CASE WHEN result='won' THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN result='caught' THEN 1 ELSE 0 END) AS caught
       FROM battle_history GROUP BY user_id`),
    expansionCfg(),
  ]);
  const pokeBy = new Map(pokeAgg.map((r: any) => [r.user_id, r]));
  const battleBy = new Map(battleAgg.map((r: any) => [r.user_id, r]));
  const rows = users.map((u: any) => {
    const stats = parse(u.stats, {});
    const poke = pokeBy.get(u.id) || {}; const bat = battleBy.get(u.id) || {};
    return { id: u.id, username: u.username, trainerName: u.trainer_name, level: u.level,
      avatar: u.trainer_avatar || '', profilePic: userImageUrl(u.id, 'profile', u.profile_pic || ''),
      profileFrame: u.profile_frame || 'classic', status: u.profile_status || '',
      title: u.title || '', device: u.device || '',
      online: Number(u.last_seen || 0) > now() - 10 * 60 * 1000,
      battles: Number(bat.battles || 0),
      wins: Number(bat.wins || 0), // battle_history single source
      pvpWins: Number(stats.pvpWins || 0),
      catches: Number(bat.caught || 0),
      dex: Number(poke.dex || 0), caught: Number(poke.dex || 0),
      totalPokemon: Number(poke.total || 0), shiny: Number(poke.shiny || 0),
      badges: parse(u.badges, []).length,
      silver: Number(u.silver || 0), gold: Number(u.gold || 0),
      wealth: wealthOf(u.silver, u.gold, exp.exchangeSilverPerGold),
      me: u.id === req.user.id };
  });
  // Personal rank on every board (1-based; ties share the better rank).
  const myRanks: Record<string, number> = {};
  for (const board of LEADERBOARDS) {
    const sorted = [...rows].sort((a: any, b: any) => (b[board.key] || 0) - (a[board.key] || 0));
    const idx = sorted.findIndex((r: any) => r.me);
    myRanks[board.id] = idx >= 0 ? idx + 1 : rows.length;
  }
  res.json({ rows, boards: LEADERBOARDS, myRanks, exchangeSilverPerGold: exp.exchangeSilverPerGold });
}));

// ---------- farm / town / winter / workshop / move master ----------
// ---------- farm: plots, incubator, helper, upgrades, apricorn trees ----------
const BERRY_GROW: Record<string, number> = { 'oran-berry':3,'pecha-berry':3,'cheri-berry':3,'rawst-berry':4,'aspear-berry':4,'leppa-berry':5,'sitrus-berry':6,'lum-berry':8 };
async function farmState(u: any) {
  const cfg = await round3Cfg();
  const fresh = await one('SELECT * FROM users WHERE id=?', [u.id]) || u;
  const plotCount = Math.min(cfg.farmMaxPlots,
    cfg.farmBasePlots + Number(fresh.farm_plots_extra || 0));
  return { cfg, user: fresh, plotCount,
    helperUntil: Number(fresh.farm_helper_until || 0),
    helperActive: helperIsActive(Number(fresh.farm_helper_until || 0), now()),
    fastGrowth: !!Number(fresh.farm_fast_growth),
    doubleYield: !!Number(fresh.farm_double_yield) };
}
async function ensureFarmPlots(userId: string, plotCount: number) {
  for (let i = 0; i < plotCount; i++)
    await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,?) ON CONFLICT(user_id,plot) DO NOTHING', [userId, i]);
  await run('INSERT INTO farm_plots (user_id,plot) VALUES (?,99) ON CONFLICT(user_id,plot) DO NOTHING', [userId]);
}
function cropYield(crop: string, st: any) {
  const base = APRICORN_IDS.includes(crop) ? st.cfg.apricornYield
    : crop === 'lum-berry' ? 2 : 3;
  return harvestYield(base, { doubleYield: st.doubleYield,
    helperActive: st.helperActive, helperBonusPct: st.cfg.farmHelperYieldBonusPct });
}
// Farm helper: auto-waters growing plots once and auto-harvests ready
// crops (never the egg) whenever the farm is viewed/used.
async function runFarmHelper(u: any, st: any): Promise<string[]> {
  if (!st.helperActive) return [];
  const actions: string[] = [];
  const plots = await q('SELECT * FROM farm_plots WHERE user_id=? AND plot<99 ORDER BY plot', [u.id]);
  for (const plot of plots) {
    if (!plot.crop) continue;
    if (Number(plot.ready_at) <= now()) {
      const qty = cropYield(plot.crop, st);
      await run("UPDATE farm_plots SET crop='', planted_at=0, ready_at=0, watered=0 WHERE user_id=? AND plot=?", [u.id, plot.plot]);
      await giveItem(u.id, plot.crop, qty);
      await bumpStat(u.id, 'harvests', 1);
      actions.push(`🧑‍🌾 העוזר קצר ${qty} × ${(await getItem(plot.crop))?.he || plot.crop}`);
    } else if (!Number(plot.watered)) {
      const remain = Number(plot.ready_at) - now();
      await run('UPDATE farm_plots SET ready_at=?, watered=1 WHERE user_id=? AND plot=?',
        [now() + Math.max(5000, Math.floor(remain * 0.7)), u.id, plot.plot]);
      actions.push(`💧 העוזר השקה את ${(await getItem(plot.crop))?.he || plot.crop}`);
    }
  }
  return actions;
}
async function farmPayload(u: any) {
  const st = await farmState(u);
  await ensureFarmPlots(u.id, st.plotCount);
  const helperActions = await runFarmHelper(u, st);
  const plots = await q('SELECT * FROM farm_plots WHERE user_id=? ORDER BY plot', [u.id]);
  const items = await getItems();
  const sellable = [...BERRY_IDS, ...APRICORN_IDS].map(id => ({
    itemId: id, he: items[id]?.he || id, sprite: items[id]?.sprite || '',
    sellPrice: cropSellPrice(items[id]?.price || 100, st.cfg),
    qty: 0,
  }));
  const inv = await inventory(u.id);
  for (const row of sellable)
    row.qty = inv.find((i: any) => i.itemId === row.itemId)?.qty || 0;
  return {
    plots: plots.filter((x: any) => x.plot < 99 && x.plot < st.plotCount),
    incubator: plots.find((x: any) => x.plot === 99) || null, now: now(),
    plotCount: st.plotCount, maxPlots: st.cfg.farmMaxPlots,
    helper: { active: st.helperActive, until: st.helperUntil,
      silver: st.cfg.farmHelperSilver, gold: st.cfg.farmHelperGold,
      days: st.cfg.farmHelperDays, yieldBonusPct: st.cfg.farmHelperYieldBonusPct },
    upgrades: { extraPlots: Number(st.user.farm_plots_extra || 0),
      fastGrowth: st.fastGrowth, doubleYield: st.doubleYield,
      plotPrice: st.cfg.farmPlotPrice, fastGrowthPrice: st.cfg.farmFastGrowthPrice,
      fastGrowthMult: st.cfg.farmFastGrowthMult,
      doubleYieldPrice: st.cfg.farmDoubleYieldPrice },
    apricornGrowMinutes: st.cfg.apricornGrowMinutes,
    apricornYield: cropYield('red-apricorn', st),
    sellable: sellable.filter(x => x.qty > 0),
    helperActions,
  };
}
app.get('/api/farm', auth, wrap(async (req: any, res: any) => {
  res.json(await farmPayload(req.user));
}));
app.post('/api/farm/plant', auth, wrap(async (req: any, res: any) => {
  const st = await farmState(req.user);
  await ensureFarmPlots(req.user.id, st.plotCount);
  const isEgg = req.body.crop === 'egg';
  const isApricorn = APRICORN_IDS.includes(req.body.crop);
  const plot = isEgg ? 99 : Number(req.body.plot);
  if (!isEgg && (plot < 0 || plot >= st.plotCount))
    return res.status(400).json({ error: 'חלקה לא תקינה — שדרג את החווה לעוד ערוגות' });
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || row.crop) return res.status(400).json({ error: isEgg ? 'המדגרה תפוסה' : 'החלקה תפוסה' });
  const growMult = st.fastGrowth ? st.cfg.farmFastGrowthMult : 1;
  if (isEgg) {
    const planted = await tx(async () => {
      const claimed = await run(
        `UPDATE farm_plots SET crop=?, planted_at=?, ready_at=?, watered=0
         WHERE user_id=? AND plot=? AND (crop='' OR crop IS NULL) RETURNING plot`,
        ['egg', now(), now() + 10 * 60 * 1000, req.user.id, plot]);
      if (!claimed?.length) return false;
      if (!(await takeItem(req.user.id, 'egg')))
        throw Object.assign(new Error('אין ביצה בתיק'), { status: 400 });
      return true;
    }).catch((e: any) => { if (e?.status) return { error: e.message }; throw e; });
    if ((planted as any).error) return res.status(400).json(planted);
    if (!planted) return res.status(400).json({ error: 'המדגרה תפוסה' });
    await bumpStat(req.user.id, 'farmPlants', 1);
    return res.json({ ok: true });
  }
  if (isApricorn) {
    const growMs = st.cfg.apricornGrowMinutes * 60 * 1000 * growMult;
    const planted = await tx(async () => {
      const claimed = await run(
        `UPDATE farm_plots SET crop=?, planted_at=?, ready_at=?, watered=0
         WHERE user_id=? AND plot=? AND (crop='' OR crop IS NULL) RETURNING plot`,
        [req.body.crop, now(), now() + growMs, req.user.id, plot]);
      if (!claimed?.length) return false;
      if (!(await takeItem(req.user.id, req.body.crop)))
        throw Object.assign(new Error('אין פריט בתיק לשתילת עץ'), { status: 400 });
      return true;
    }).catch((e: any) => { if (e?.status) return { error: e.message }; throw e; });
    if ((planted as any).error)
      return res.status(400).json({ error: `אין ${(await getItem(req.body.crop))?.he || req.body.crop} בתיק לשתילת עץ` });
    if (!planted) return res.status(400).json({ error: 'החלקה תפוסה' });
    await bumpStat(req.user.id, 'farmPlants', 1);
    return res.json({ ok: true, crop: req.body.crop, growMinutes: st.cfg.apricornGrowMinutes * growMult });
  }
  const berryId = BERRY_GROW[req.body.crop] ? req.body.crop : 'oran-berry';
  const seedId = berryId === 'oran-berry' ? 'berry-seed' : berryId.replace('-berry', '-seed');
  const growMs = (BERRY_GROW[berryId] || 3) * 60 * 1000 * growMult;
  const planted = await tx(async () => {
    const claimed = await run(
      `UPDATE farm_plots SET crop=?, planted_at=?, ready_at=?, watered=0
       WHERE user_id=? AND plot=? AND (crop='' OR crop IS NULL) RETURNING plot`,
      [berryId, now(), now() + growMs, req.user.id, plot]);
    if (!claimed?.length) return false;
    const consumed = await takeItem(req.user.id, seedId) || await takeItem(req.user.id, berryId)
      || (berryId === 'oran-berry' && await takeItem(req.user.id, 'berry'));
    if (!consumed)
      throw Object.assign(new Error('אין זרעים בתיק לשתילה'), { status: 400 });
    return true;
  }).catch((e: any) => { if (e?.status) return { error: e.message }; throw e; });
  if ((planted as any).error)
    return res.status(400).json({ error: `אין זרעים או ${(await getItem(berryId))?.he || berryId} בתיק לשתילה` });
  if (!planted) return res.status(400).json({ error: 'החלקה תפוסה' });
  await bumpStat(req.user.id, 'farmPlants', 1);
  res.json({ ok: true, crop: berryId, growMinutes: (BERRY_GROW[berryId] || 3) * growMult });
}));
app.post('/api/farm/water', auth, wrap(async (req: any, res: any) => {
  const plot = Number(req.body.plot);
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || !row.crop || String(row.crop).startsWith('egg')) return res.status(400).json({ error: 'אין צמח להשקות' });
  const remain = Number(row.ready_at) - now();
  if (remain <= 0) return res.status(400).json({ error: 'כבר מוכן לקציר' });
  if (Number(row.watered)) return res.status(400).json({ error: 'הצמח כבר הושקה' });
  const readyAt = now() + Math.max(5000, Math.floor(remain * 0.7));
  const watered = await run(
    `UPDATE farm_plots SET ready_at=?, watered=1
     WHERE user_id=? AND plot=? AND COALESCE(watered,0)=0 AND crop=? RETURNING plot`,
    [readyAt, req.user.id, plot, row.crop]);
  if (!watered?.length) return res.status(400).json({ error: 'הצמח כבר הושקה' });
  res.json({ ok: true, readyAt });
}));
app.post('/api/farm/harvest', auth, wrap(async (req: any, res: any) => {
  const plot = req.body.crop === 'egg' ? 99 : Number(req.body.plot);
  const row = await one('SELECT * FROM farm_plots WHERE user_id=? AND plot=?', [req.user.id, plot]);
  if (!row || !row.crop) return res.status(400).json({ error: 'החלקה ריקה' });
  if (Number(row.ready_at) > now()) return res.status(400).json({ error: 'עדיין לא מוכן' });
  if (String(row.crop).startsWith('egg')) {
    const room = await receiveRoom(req.user);
    if (!room.canReceive)
      return res.status(400).json({ error: `הביצה מוכנה אבל אין מקום: ${pcFullError(room)}` });
  }
  const cleared = await run(
    `UPDATE farm_plots SET crop='', planted_at=0, ready_at=0, watered=0
     WHERE user_id=? AND plot=? AND crop=? AND ready_at<=? RETURNING plot`,
    [req.user.id, plot, row.crop, now()]);
  if (!cleared?.length) return res.status(400).json({ error: 'החלקה ריקה' });
  await bumpStat(req.user.id, 'harvests', 1);
  if (String(row.crop).startsWith('egg')) {
    const wanted = Number(String(row.crop).split(':')[1] || 0);
    const species = (await loadAllSpecies()).filter((s: any) => !s.legendary);
    const speciesId = wanted && await getSpecies(wanted) ? wanted : pick(species).id;
    const created = await createInstance(req.user.id, speciesId, 1, { happiness: 120, origin: 'egg' });
    return res.json({ ok: true, hatched: created!.pub });
  }
  const st = await farmState(req.user);
  const cropId = BERRY_GROW[row.crop] || APRICORN_IDS.includes(row.crop) ? row.crop : 'oran-berry';
  const yieldQty = cropYield(cropId, st);
  if (req.body.sell) {
    const item = await getItem(cropId);
    const silver = cropSellPrice(item?.price || 100, st.cfg) * yieldQty;
    await addCurrency(req.user.id, 'silver', silver);
    return res.json({ ok: true, berries: yieldQty, itemId: cropId, soldSilver: silver });
  }
  await giveItem(req.user.id, cropId, yieldQty);
  res.json({ ok: true, berries: yieldQty, itemId: cropId });
}));
// Direct crop sale from the bag (berries + Apricorns).
app.post('/api/farm/sell', auth, wrap(async (req: any, res: any) => {
  const itemId = String(req.body.itemId || '');
  if (![...BERRY_IDS, ...APRICORN_IDS].includes(itemId))
    return res.status(400).json({ error: 'אפשר למכור כאן רק פירות ואפריקורנים מהחווה' });
  const qty = Math.max(1, Math.min(999, Math.floor(Number(req.body.qty) || 1)));
  if (!(await takeItem(req.user.id, itemId, qty)))
    return res.status(400).json({ error: 'אין מספיק מהיבול בתיק' });
  const cfg = await round3Cfg();
  const item = await getItem(itemId);
  const silver = cropSellPrice(item?.price || 100, cfg) * qty;
  await addCurrency(req.user.id, 'silver', silver);
  res.json({ ok: true, itemId, qty, silver });
}));
app.post('/api/farm/upgrade', auth, wrap(async (req: any, res: any) => {
  const st = await farmState(req.user);
  const kind = String(req.body.kind || '');
  const u = st.user;
  const pay = async (price: number) =>
    (await tryDebitCurrency(req.user.id, 'silver', price)) !== null;
  if (kind === 'plot') {
    if (st.plotCount >= st.cfg.farmMaxPlots)
      return res.status(400).json({ error: `החווה כבר במקסימום ערוגות (${st.cfg.farmMaxPlots})` });
    if (!(await pay(st.cfg.farmPlotPrice)))
      return res.status(400).json({ error: `ערוגה נוספת עולה ${st.cfg.farmPlotPrice} כסף` });
    await run('UPDATE users SET farm_plots_extra=COALESCE(farm_plots_extra,0)+1 WHERE id=?', [req.user.id]);
  } else if (kind === 'fast') {
    if (st.fastGrowth) return res.status(400).json({ error: 'גדילה מהירה כבר פעילה' });
    if (!(await pay(st.cfg.farmFastGrowthPrice)))
      return res.status(400).json({ error: `גדילה מהירה עולה ${st.cfg.farmFastGrowthPrice} כסף` });
    await run('UPDATE users SET farm_fast_growth=1 WHERE id=?', [req.user.id]);
  } else if (kind === 'double') {
    if (st.doubleYield) return res.status(400).json({ error: 'תפוקה כפולה כבר פעילה' });
    if (!(await pay(st.cfg.farmDoubleYieldPrice)))
      return res.status(400).json({ error: `תפוקה כפולה עולה ${st.cfg.farmDoubleYieldPrice} כסף` });
    await run('UPDATE users SET farm_double_yield=1 WHERE id=?', [req.user.id]);
  } else return res.status(400).json({ error: 'שדרוג לא מוכר' });
  res.json({ ok: true, kind, farm: await farmPayload(req.user) });
}));
app.post('/api/farm/helper', auth, wrap(async (req: any, res: any) => {
  const st = await farmState(req.user);
  const currency = req.body.currency === 'gold' ? 'gold' : 'silver';
  const price = currency === 'gold' ? st.cfg.farmHelperGold : st.cfg.farmHelperSilver;
  if (!price) return res.status(400).json({ error: currency === 'gold'
    ? 'העוזר לא נמכר בזהב כרגע' : 'העוזר לא נמכר בכסף כרגע' });
  if ((await tryDebitCurrency(req.user.id, currency, price)) === null)
    return res.status(400).json({ error: `שכירת עוזר ל־${st.cfg.farmHelperDays} ימים עולה ${price} ${currency === 'gold' ? 'זהב' : 'כסף'}` });
  const until = Math.max(now(), st.helperUntil) + st.cfg.farmHelperDays * 24 * 3600 * 1000;
  await run('UPDATE users SET farm_helper_until=? WHERE id=?', [until, req.user.id]);
  await notify(req.user.id, `🧑‍🌾 עוזר החווה נשכר עד ${new Date(until).toLocaleString('he-IL')} — הוא ישקה ויקצור אוטומטית!`);
  res.json({ ok: true, helperUntil: until, farm: await farmPayload(req.user) });
}));
app.post('/api/farm/juice', auth, wrap(async (req: any, res: any) => {
  const consumed = await takeItem(req.user.id, 'oran-berry', 3) || await takeItem(req.user.id, 'berry', 3);
  if (!consumed) return res.status(400).json({ error: 'צריך 3 פירות אורן' });
  await giveItem(req.user.id, 'lemonade', 1);
  res.json({ ok: true });
}));
app.get('/api/town/config', auth, wrap(async (req: any, res: any) => {
  const cfg = await gameConfig();
  // Fresh availability straight from the DB row: a brand-new account
  // (wheel_last = '') can spin on registration day, and a stale client
  // bootstrap must never show "already spun today" for it.
  const u = await one('SELECT daily_last, wheel_last FROM users WHERE id=?', [req.user.id]);
  const period = await currentDailyPeriod();
  res.json({ dailyBase: cfg.dailyBase, dailyStep: cfg.dailyStep,
    wheelAvailable: dailyClaimAvailable(u?.wheel_last, period.day),
    dailyAvailable: dailyClaimAvailable(u?.daily_last, period.day),
    wheel: cfg.wheel.map((p: any) => ({ label: p.label, kind: p.kind,
      amount: Number(p.amount) || 0, itemId: p.itemId || '' })) });
}));
app.post('/api/town/daily', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  const period = await currentDailyPeriod();
  if (u.daily_last === period.day) return res.status(400).json({ error: 'כבר אספת היום' });
  const streak = u.daily_last === previousDailyDay(period.day) ? u.daily_streak + 1 : 1;
  const cfg = await gameConfig();
  const reward = dailyRewardForStreak(streak, cfg.dailyBase, cfg.dailyStep);
  const claimed = await tx(async () => {
    const rows = await run(
      `UPDATE users SET daily_last=?, daily_streak=? WHERE id=?
       AND COALESCE(daily_last,'') <> ? RETURNING id`,
      [period.day, streak, req.user.id, period.day]);
    if (!rows?.length) return false;
    await addCurrency(req.user.id, 'silver', reward);
    return true;
  });
  if (!claimed) return res.status(400).json({ error: 'כבר אספת היום' });
  res.json({ ok: true, reward, streak, day: period.day, resetsAt: period.resetsAt });
}));
app.post('/api/town/wheel', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  const period = await currentDailyPeriod();
  if (!dailyClaimAvailable(u.wheel_last, period.day)) return res.status(400).json({ error: 'כבר סובבת היום' });
  const cfg = await gameConfig();
  const prizes = cfg.wheel;
  const prizeIndex = Math.floor(Math.random() * prizes.length);
  const prize = prizes[prizeIndex];
  const claimed = await tx(async () => {
    const rows = await run(
      `UPDATE users SET wheel_last=? WHERE id=?
       AND COALESCE(wheel_last,'') <> ? RETURNING id`,
      [period.day, req.user.id, period.day]);
    if (!rows?.length) return false;
    if (prize.kind === 'item' && prize.itemId) await giveItem(req.user.id, prize.itemId, Math.max(1, Number(prize.amount) || 1));
    else await addCurrency(req.user.id, ['gold','candies'].includes(prize.kind) ? prize.kind : 'silver', Math.max(0, Number(prize.amount) || 0));
    return true;
  });
  if (!claimed) return res.status(400).json({ error: 'כבר סובבת היום' });
  res.json({ ok: true, prize: prize.label, prizeIndex, prizes: prizes.map(p => p.label),
    prizeKind: prize.kind, prizeItemId: prize.itemId || '', prizeAmount: Number(prize.amount) || 0 });
}));
app.get('/api/town/quests', auth, wrap(async (req: any, res: any) => {
  const period = await currentDailyPeriod();
  const [counters, claimed] = await Promise.all([
    q('SELECT counter, count FROM daily_stats WHERE user_id=? AND day=?', [req.user.id, period.day]),
    q('SELECT quest_id FROM quests WHERE user_id=? AND day=? AND claimed=1', [req.user.id, period.day]),
  ]);
  const stats = Object.fromEntries(counters.map((r: any) => [r.counter, Number(r.count || 0)]));
  const claimedSet = new Set(claimed.map((r: any) => r.quest_id));
  const cfg = await gameConfig();
  res.json({ day: period.day, resetsAt: period.resetsAt, resetTime: period.resetTime,
    quests: QUESTS.map(qst => ({ ...qst, reward: Number(cfg.questRewards[qst.id] ?? qst.reward),
      progress: Math.min(qst.goal, Math.max(0, stats[qst.counter] || 0)),
      claimed: claimedSet.has(qst.id) })) });
}));
app.post('/api/town/quests/:id/claim', auth, wrap(async (req: any, res: any) => {
  const quest = QUESTS.find(x => x.id === req.params.id);
  if (!quest) return res.status(404).json({ error: 'משימה לא מוכרת' });
  const period = await currentDailyPeriod();
  const counter = await one('SELECT count FROM daily_stats WHERE user_id=? AND day=? AND counter=?',
    [req.user.id, period.day, quest.counter]);
  if (Number(counter?.count || 0) < quest.goal) return res.status(400).json({ error: 'המשימה לא הושלמה' });
  const existing = await one('SELECT * FROM quests WHERE user_id=? AND quest_id=? AND day=?',
    [req.user.id, quest.id, period.day]);
  if (existing?.claimed) return res.status(400).json({ error: 'כבר נאסף' });
  const cfg = await gameConfig();
  const reward = Number(cfg.questRewards[quest.id] ?? quest.reward);
  const claimed = await tx(async () => {
    const rows = await run(
      `INSERT INTO quests (user_id,quest_id,progress,claimed,day) VALUES (?,?,?,?,?)
       ON CONFLICT(user_id,quest_id,day) DO UPDATE SET claimed=1
       WHERE quests.claimed=0 RETURNING quest_id`,
      [req.user.id, quest.id, quest.goal, 1, period.day]);
    if (!rows?.length) return false;
    await addCurrency(req.user.id, 'silver', reward);
    return true;
  });
  if (!claimed) return res.status(400).json({ error: 'כבר נאסף' });
  res.json({ ok: true, reward, day: period.day, resetsAt: period.resetsAt });
}));
app.post('/api/winter/claim', auth, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  const period = await currentDailyPeriod();
  const claimed = await tx(async () => {
    const rows = await run(
      `UPDATE users SET winter_last=? WHERE id=?
       AND COALESCE(winter_last,'') <> ? RETURNING id`,
      [period.day, req.user.id, period.day]);
    if (!rows?.length) return false;
    await addCurrency(req.user.id, 'candies', 5);
    await giveItem(req.user.id, 'winter-cookie', 2);
    return true;
  });
  if (!claimed) return res.status(400).json({ error: 'כבר אספת את מתנת השלג היום' });
  res.json({ ok: true, candies: 5, cookies: 2 });
}));
// ---------- workshop: Apricorn balls + recipes, production queue ----------
async function workshopPayload(u: any) {
  const cfg = await round3Cfg();
  const fresh = await one('SELECT * FROM users WHERE id=?', [u.id]) || u;
  const level = Math.max(0, Math.min(3, Number(fresh.workshop_level || 0)));
  const jobs = await q(`SELECT * FROM workshop_jobs WHERE user_id=? AND collected=0
    ORDER BY ready_at`, [u.id]);
  const items = await getItems();
  return {
    enabled: cfg.workshopEnabled, level, queueMax: cfg.workshopQueueMax,
    upgradePrice: level >= 3 ? null : cfg.workshopUpgradeSilver * (level + 1),
    timeMult: cfg.workshopTimeMult, now: now(),
    apricorns: APRICORNS.map(a => ({ ...a, sprite: items[a.id]?.sprite || '' })),
    recipes: RECIPES.map(r => ({
      id: r.id, kind: r.kind, cost: r.cost,
      silver: recipeSilver(r, cfg), minutes: craftMinutes(r, cfg, level),
      baseMinutes: cfg.recipeMinutes[r.id] ?? r.minutes,
      enabled: recipeEnabled(r, cfg),
      item: items[r.id] ? { he: items[r.id].he, en: items[r.id].en,
        sprite: items[r.id].sprite, desc: items[r.id].desc } : null,
    })),
    jobs: jobs.map((j: any) => ({ id: j.id, recipeId: j.recipe_id,
      outputItem: j.output_item, qty: Number(j.qty || 1),
      startedAt: Number(j.started_at), readyAt: Number(j.ready_at),
      ready: Number(j.ready_at) <= now(),
      item: items[j.output_item] ? { he: items[j.output_item].he,
        sprite: items[j.output_item].sprite } : null })),
    inventory: await inventory(u.id),
  };
}
app.get('/api/workshop', auth, wrap(async (req: any, res: any) => {
  res.json(await workshopPayload(req.user));
}));
app.post('/api/workshop/craft', auth, wrap(async (req: any, res: any) => {
  const cfg = await round3Cfg();
  const recipe = recipeById(String(req.body.itemId || req.body.recipeId || ''));
  if (!recipe) return res.status(400).json({ error: 'מתכון לא מוכר' });
  if (!recipeEnabled(recipe, cfg))
    return res.status(400).json({ error: 'המתכון הזה מושבת כרגע על ידי המנהל' });
  const qty = Math.max(1, Math.min(10, Math.floor(Number(req.body.qty) || 1)));
  const open = await one('SELECT COUNT(*) AS c FROM workshop_jobs WHERE user_id=? AND collected=0', [req.user.id]);
  if (Number(open?.c || 0) >= cfg.workshopQueueMax)
    return res.status(400).json({ error: `תור הייצור מלא (${open.c}/${cfg.workshopQueueMax}) — אסוף מוצרים מוכנים קודם` });
  const silver = recipeSilver(recipe, cfg) * qty;
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  // Verify all materials before consuming any of them.
  for (const [item, need] of Object.entries(recipe.cost))
    if ((await itemQty(req.user.id, item)) < need * qty)
      return res.status(400).json({ error: `חסר ${(await getItem(item))?.he || item} ×${need * qty}` });
  const level = Math.max(0, Math.min(3, Number(u.workshop_level || 0)));
  const minutes = craftMinutes(recipe, cfg, level) * qty;
  const jobId = uid();
  const readyAt = now() + Math.round(minutes * 60 * 1000);
  const crafted = await tx(async () => {
    if ((await tryDebitCurrency(req.user.id, 'silver', silver)) === null)
      throw Object.assign(new Error(`אין מספיק כסף (צריך ${silver})`), { status: 400 });
    for (const [item, need] of Object.entries(recipe.cost))
      if (!(await takeItem(req.user.id, item, need * qty)))
        throw Object.assign(new Error('חסר חומר בתיק'), { status: 400 });
    await run(`INSERT INTO workshop_jobs (id,user_id,recipe_id,output_item,qty,started_at,ready_at)
      VALUES (?,?,?,?,?,?,?)`, [jobId, req.user.id, recipe.id, recipe.id, qty, now(), readyAt]);
    return true;
  }).catch((e: any) => { if (e?.status) return { error: e.message }; throw e; });
  if ((crafted as any).error) return res.status(400).json(crafted);
  res.json({ ok: true, jobId, readyAt, minutes,
    workshop: await workshopPayload(req.user) });
}));
app.post('/api/workshop/collect', auth, wrap(async (req: any, res: any) => {
  const jobId = String(req.body.jobId || '');
  const jobs = jobId
    ? await q('SELECT * FROM workshop_jobs WHERE id=? AND user_id=? AND collected=0', [jobId, req.user.id])
    : await q('SELECT * FROM workshop_jobs WHERE user_id=? AND collected=0 AND ready_at<=?', [req.user.id, now()]);
  if (!jobs.length) return res.status(400).json({ error: 'אין מוצר מוכן לאיסוף' });
  const collected: any[] = [];
  for (const job of jobs) {
    if (Number(job.ready_at) > now())
      return res.status(400).json({ error: `המוצר עדיין בייצור — מוכן בעוד ${Math.ceil((Number(job.ready_at) - now()) / 60000)} דקות` });
    const claimed = await run(
      `UPDATE workshop_jobs SET collected=1
       WHERE id=? AND user_id=? AND collected=0 AND ready_at<=? RETURNING id`,
      [job.id, req.user.id, now()]);
    if (!claimed?.length) continue;
    await giveItem(req.user.id, job.output_item, Number(job.qty || 1));
    collected.push({ itemId: job.output_item, qty: Number(job.qty || 1),
      he: (await getItem(job.output_item))?.he || job.output_item });
  }
  if (!collected.length) return res.status(400).json({ error: 'אין מוצר מוכן לאיסוף' });
  res.json({ ok: true, collected, workshop: await workshopPayload(req.user) });
}));
app.post('/api/workshop/upgrade', auth, wrap(async (req: any, res: any) => {
  const cfg = await round3Cfg();
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  const level = Math.max(0, Math.min(3, Number(u.workshop_level || 0)));
  if (level >= 3) return res.status(400).json({ error: 'הסדנה כבר ברמה המקסימלית (3)' });
  const price = cfg.workshopUpgradeSilver * (level + 1);
  const upgraded = await tx(async () => {
    const rows = await run(
      `UPDATE users SET workshop_level=? WHERE id=? AND COALESCE(workshop_level,0)=? RETURNING id`,
      [level + 1, req.user.id, level]);
    if (!rows?.length) return false;
    if ((await tryDebitCurrency(req.user.id, 'silver', price)) === null)
      throw Object.assign(new Error(`שדרוג סדנה לרמה ${level + 1} עולה ${price} כסף`),
        { status: 400 });
    return true;
  }).catch((e: any) => { if (e?.status) return { error: e.message }; throw e; });
  if ((upgraded as any).error) return res.status(400).json(upgraded);
  if (!upgraded) return res.status(409).json({ error: 'הסדנה כבר שודרגה' });
  res.json({ ok: true, level: level + 1, workshop: await workshopPayload(req.user) });
}));

// ---------- move master: teach / relearn / forget / reorder ----------
async function moveMasterPayload(u: any, pokemonId: string) {
  const loaded = await loadInstance(pokemonId);
  if (!loaded || loaded.row.user_id !== u.id) return null;
  const cfg = await round3Cfg();
  const known: string[] = loaded.pub.moves;
  const eff = await effectiveLearnset(loaded);
  const relearn = relearnableMoves(eff.learnset, loaded.pub.level, known);
  const relearnSet = new Set(relearn.map(r => r.move));
  const detail = async (move: string, level: number | null) => ({
    move, level, ...(await moveDef(move)),
    known: known.includes(move), relearnable: relearnSet.has(move),
    price: relearnSet.has(move) ? cfg.masterRelearnPrice : cfg.masterTeachPrice,
  });
  const learnsetMap = new Map<string, number>();
  for (const l of eff.learnset || [])
    if (l?.move && (!learnsetMap.has(l.move) || l.level < learnsetMap.get(l.move)!))
      learnsetMap.set(l.move, Number(l.level) || 1);
  const library = await Promise.all([...learnsetMap.entries()]
    .sort((a, b) => a[1] - b[1]).map(([m, lvl]) => detail(m, lvl)));
  const current = await Promise.all(known.map(m =>
    detail(m, learnsetMap.get(m) ?? null)));
  return { pokemon: loaded.pub, prices: {
      teach: cfg.masterTeachPrice, relearn: cfg.masterRelearnPrice,
      forget: cfg.masterForgetPrice, reorder: cfg.masterReorderPrice },
    current, library,
    relearnable: library.filter(m => m.relearnable) };
}
app.get('/api/move-master', auth, wrap(async (req: any, res: any) => {
  const pokemonId = String(req.query.pokemonId || '');
  const payload = pokemonId ? await moveMasterPayload(req.user, pokemonId) : null;
  if (!payload) return res.status(404).json({ error: 'בחר פוקימון שלך' });
  res.json(payload);
}));
async function paySilver(userId: string, price: number, whatHe: string) {
  const silver = await tryDebitCurrency(userId, 'silver', price);
  if (silver === null)
    return { ok: false, error: `${whatHe} עולה ${price} כסף — אין לך מספיק` };
  return { ok: true, silver };
}
app.post('/api/move-master/teach', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.body.pokemonId);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const moveName = String(req.body.move || '');
  const blocked = await refusedMoveBlock(loaded, moveName);
  if (blocked) return res.status(400).json({ error: blocked });
  const eff = await effectiveLearnset(loaded);
  const entry = eff.learnset.find((l: any) => l.move === moveName);
  if (!entry) return res.status(400).json({ error: 'הפוקימון לא יכול ללמוד את המהלך הזה' });
  if (Number(entry.level) > loaded.pub.level)
    return res.status(400).json({ error: `המהלך נלמד מרמה ${entry.level} — הפוקימון ברמה ${loaded.pub.level}` });
  if (loaded.pub.moves.includes(moveName)) return res.status(400).json({ error: 'הפוקימון כבר יודע את המהלך הזה' });
  const cfg = await round3Cfg();
  const isRelearn = relearnableMoves(eff.learnset, loaded.pub.level, loaded.pub.moves)
    .some(r => r.move === moveName);
  const price = isRelearn ? cfg.masterRelearnPrice : cfg.masterTeachPrice;
  let moves = [...loaded.pub.moves];
  const replace = String(req.body.replaceMove || '');
  const replaceIdx = moves.length >= 4 ? (replace ? moves.indexOf(replace) : 0) : -1;
  if (moves.length >= 4 && replaceIdx < 0)
    return res.status(400).json({ error: 'המהלך להחלפה לא נמצא' });
  const paid = await paySilver(req.user.id, price, isRelearn ? 'הזכרת מהלך' : 'לימוד מהלך');
  if (!paid.ok) return res.status(400).json({ error: paid.error });
  // Replace IN PLACE (like TM) so move order never shuffles (item 22).
  if (replaceIdx >= 0) moves[replaceIdx] = moveName;
  else moves = [...moves, moveName];
  await run('UPDATE pokemon_instances SET moves=? WHERE id=?', [JSON.stringify(moves), req.body.pokemonId]);
  res.json({ ok: true, moves, price, relearn: isRelearn, silver: paid.silver,
    pokemon: (await loadInstance(req.body.pokemonId))!.pub });
}));
app.post('/api/move-master/forget', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.body.pokemonId);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const moveName = String(req.body.move || '');
  const moves = forgetMove(loaded.pub.moves, moveName);
  if (!moves) return res.status(400).json({ error: loaded.pub.moves.length <= 1
    ? 'אי אפשר לשכוח את המהלך האחרון' : 'המהלך לא ידוע לפוקימון הזה' });
  const cfg = await round3Cfg();
  const paid = await paySilver(req.user.id, cfg.masterForgetPrice, 'השכחת מהלך');
  if (!paid.ok) return res.status(400).json({ error: paid.error });
  await run('UPDATE pokemon_instances SET moves=? WHERE id=?', [JSON.stringify(moves), req.body.pokemonId]);
  res.json({ ok: true, moves, price: cfg.masterForgetPrice, silver: paid.silver,
    pokemon: (await loadInstance(req.body.pokemonId))!.pub });
}));
app.post('/api/move-master/reorder', auth, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.body.pokemonId);
  if (!loaded || loaded.row.user_id !== req.user.id) return res.status(404).json({ error: 'לא נמצא' });
  const moves = reorderMoves(loaded.pub.moves,
    Array.isArray(req.body.order) ? req.body.order.map(String) : []);
  if (!moves) return res.status(400).json({ error: 'סדר המהלכים חייב לכלול בדיוק את המהלכים הנוכחיים' });
  const cfg = await round3Cfg();
  const paid = await paySilver(req.user.id, cfg.masterReorderPrice, 'סידור מהלכים');
  if (!paid.ok) return res.status(400).json({ error: paid.error });
  await run('UPDATE pokemon_instances SET moves=? WHERE id=?', [JSON.stringify(moves), req.body.pokemonId]);
  res.json({ ok: true, moves, price: cfg.masterReorderPrice, silver: paid.silver,
    pokemon: (await loadInstance(req.body.pokemonId))!.pub });
}));
const newsPub = (n: any) => ({ ...n, category: sanitizeNewsCategory(n.category), body: sanitizeRich(n.body),
  locked: !!Number(n.locked), pinned: !!Number(n.pinned),
  comments: Number(n.comments || 0), preview: richPlainText(n.body).slice(0, 220) });
app.get('/api/news', auth, wrap(async (req: any, res: any) => {
  const cat = String(req.query.category || '');
  const rows = NEWS_CATEGORIES.some(c => c.id === cat)
    ? await q(`SELECT n.*, (SELECT COUNT(*) FROM news_comments c WHERE c.news_id=n.id) AS comments
        FROM news n WHERE COALESCE(n.category,'news')=? ORDER BY n.pinned DESC, n.created_at DESC LIMIT 50`, [cat])
    : await q(`SELECT n.*, (SELECT COUNT(*) FROM news_comments c WHERE c.news_id=n.id) AS comments
        FROM news n ORDER BY n.pinned DESC, n.created_at DESC LIMIT 50`);
  res.json({ news: rows.map(newsPub), categories: NEWS_CATEGORIES });
}));
app.get('/api/news/:id', auth, wrap(async (req: any, res: any) => {
  const post = await one(`SELECT n.*,
      (SELECT COUNT(*) FROM news_comments c WHERE c.news_id=n.id) AS comments
    FROM news n WHERE n.id=?`, [req.params.id]);
  if (!post) return res.status(404).json({ error: 'הפוסט לא נמצא' });
  const comments = await q(`SELECT c.*, u.username AS account, u.profile_pic, u.profile_frame,
      u.trainer_avatar, u.is_admin, u.role AS user_role, u.level AS user_level
    FROM news_comments c LEFT JOIN users u ON u.id=c.user_id
    WHERE c.news_id=? ORDER BY c.created_at`, [req.params.id]);
  res.json({ post: newsPub(post),
    comments: comments.map((c: any) => ({ ...c, body: sanitizeRich(c.body),
      profile_pic: c.user_id ? userImageUrl(c.user_id, 'profile', c.profile_pic || '') : (c.profile_pic || ''),
      role: roleOf({ role: c.user_role, is_admin: c.is_admin }),
      isAdmin: roleOf({ role: c.user_role, is_admin: c.is_admin }) === 'admin', mine: c.user_id === req.user.id })) });
}));
app.post('/api/news/:id/comments', auth, wrap(async (req: any, res: any) => {
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: 'הושתקת מהתגובות' });
  const post = await one('SELECT * FROM news WHERE id=?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'הפוסט לא נמצא' });
  if (Number(post.locked) && !can(req.user, 'moderation'))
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
  const isAdmin = can(req.user, 'moderation');
  if (comment.user_id !== req.user.id && !isAdmin)
    return res.status(403).json({ error: 'אפשר למחוק רק תגובה שלך' });
  await run('DELETE FROM news_comments WHERE id=?', [req.params.id]);
  if (isAdmin && comment.user_id !== req.user.id)
    await adminLog(req, 'news.comment.delete', comment.username, richPlainText(comment.body).slice(0, 120));
  res.json({ ok: true });
}));
app.get('/api/notifications', auth, wrap(async (req: any, res: any) => {
  const per = Math.max(1, Math.min(50, Number(req.query.per) || 15));
  const kind = String(req.query.kind || '');
  const kindOk = NOTIF_KINDS.some(k => k.id === kind);
  const where = kindOk ? 'user_id=? AND COALESCE(kind,\'system\')=?' : 'user_id=?';
  const params = kindOk ? [req.user.id, kind] : [req.user.id];
  const total = Number((await one(`SELECT COUNT(*) AS c FROM notifications WHERE ${where}`, params))?.c || 0);
  const pages = Math.max(1, Math.ceil(total / per));
  const page = Math.max(1, Math.min(pages, Number(req.query.page) || 1));
  const notifications = await q(
    `SELECT * FROM notifications WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, per, (page - 1) * per]);
  const unread = Number((await one('SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND read=0', [req.user.id]))?.c || 0);
  const kindRows = await q(`SELECT COALESCE(kind,'system') AS kind, COUNT(*) AS c,
      SUM(CASE WHEN read=0 THEN 1 ELSE 0 END) AS unread
    FROM notifications WHERE user_id=? GROUP BY COALESCE(kind,'system')`, [req.user.id]).catch(() => []);
  res.json({ notifications: notifications.map((n: any) => ({ ...n, kind: sanitizeNotifKind(n.kind) })),
    total, page, pages, per, unread, kinds: NOTIF_KINDS,
    kindCounts: Object.fromEntries(kindRows.map((r: any) => [r.kind, { total: Number(r.c), unread: Number(r.unread || 0) }])) });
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
  // Privacy + speed (audit N2): privacy_team is honored (hidden team
  // AND pokemon list), only display fields are sent, and all pokemon
  // for all listed players come from ONE grouped query instead of
  // 2 queries per player (was ~5.9s / 464KB).
  const users = await q(
    `SELECT id, trainer_name, level, last_seen, privacy_team FROM users
     WHERE id != ? ORDER BY last_seen DESC LIMIT 50`, [req.user.id]);
  const visible = users.filter((u: any) => Number(u.privacy_team) !== 1);
  const byUser = new Map<string, any[]>();
  if (visible.length) {
    const ids = visible.map((u: any) => u.id);
    const rows = await q(
      `SELECT id, user_id, species_id, form_id, nickname, level, ivs, shiny, location, slot, gender
       FROM pokemon_instances WHERE user_id IN (${ids.map(() => '?').join(',')})
       ORDER BY user_id, location, slot, caught_at`, ids);
    // Slim species lookup: only the species actually listed, only the
    // display columns (loading the whole species table here was most
    // of the old 5.9s).
    const speciesIds = [...new Set(rows.map((r: any) => Number(r.species_id)))];
    const [speciesRows, overrides] = await Promise.all([
      speciesIds.length ? q(
        `SELECT id, name, hebrew_name, types, is_legendary, is_mythical,
                sprite, sprite_shiny FROM species_cache
         WHERE id IN (${speciesIds.map(() => '?').join(',')})`, speciesIds) : [],
      getSpeciesOverrides(),
    ]);
    const speciesById = new Map(speciesRows.map((r: any) => [Number(r.id),
      applySpeciesOverride({ id: r.id, name: r.name, hebrew: r.hebrew_name || '',
        types: parse(r.types, []), legendary: !!r.is_legendary,
        mythical: !!r.is_mythical, sprite: r.sprite,
        spriteShiny: r.sprite_shiny }, overrides.get(Number(r.id)))]));
    for (const r of rows) {
      let sp: any = speciesById.get(Number(r.species_id));
      if (!sp) {
        const ov = overrides.get(Number(r.species_id));
        if (!ov?.isCustom) continue;
        sp = applySpeciesOverride({ id: r.species_id, name: ov.data?.name || '',
          hebrew: ov.data?.hebrew || '', types: ov.data?.types || ['normal'],
          legendary: !!ov.data?.legendary, mythical: !!ov.data?.mythical,
          sprite: ov.data?.sprite || '', spriteShiny: ov.data?.spriteShiny || '' }, ov);
      }
      sp = applyForm(sp, r);
      const pct = ivPercent(parse(r.ivs, {}));
      const view = { id: r.id, speciesId: r.species_id, name: sp.name,
        hebrew: sp.hebrew, nickname: r.nickname || '', level: r.level,
        sprite: r.shiny ? sp.spriteShiny : sp.sprite, shiny: !!r.shiny,
        ivPercent: pct, ivGrade: ivGrade(pct), types: sp.types,
        legendary: !!sp.legendary, mythical: !!sp.mythical,
        gender: r.gender || '', location: r.location };
      if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
      byUser.get(r.user_id)!.push(view);
    }
  }
  const players = users.map((u: any) => {
    const hidden = Number(u.privacy_team) === 1;
    const all = hidden ? [] : (byUser.get(u.id) || []);
    return { id: u.id, trainer_name: u.trainer_name, level: u.level,
      online: u.last_seen > now() - 10 * 60 * 1000,
      teamHidden: hidden,
      team: all.filter(p => p.location === 'team')
        .map(({ location, ...rest }: any) => rest),
      pokemon: all };
  });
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
// Hand back the exact catch ball(s) for rows that were actually deleted.
// Must be called inside the release transaction: if crediting the bag fails,
// the deletion rolls back with it (and vice versa). Egg/starter/admin/wild/
// unknown origins return nothing; only catalog items of kind 'ball' count,
// including admin-made custom balls and inactive/hidden balls.
async function grantReturnedBalls(userId: string, deletedRows: any[]) {
  const items = await getItems();
  const validBallIds = new Set(Object.values(items)
    .filter((item: any) => item.kind === 'ball').map((item: any) => item.id));
  const returned = summarizeReturnedBalls(deletedRows, validBallIds);
  for (const ball of returned) await giveItem(userId, ball.itemId, ball.qty);
  return returned.map(ball => ({ ...ball,
    he: items[ball.itemId]?.he || ball.itemId,
    en: items[ball.itemId]?.en || ball.itemId,
    sprite: items[ball.itemId]?.sprite || '',
    kind: 'ball' }));
}
app.post('/api/pokemon/:id/release', auth, wrap(async (req: any, res: any) => {
  const result = await tx(async () => {
    // Lock the user row (Postgres) so two parallel releases cannot both
    // pass the "not the last team member" check; SQLite serializes via tx().
    if (usingPostgres) await one('SELECT id FROM users WHERE id=? FOR UPDATE', [req.user.id]);
    const row = await one(`SELECT id, user_id, species_id, nickname, level, shiny, location, origin
      FROM pokemon_instances WHERE id=?${usingPostgres ? ' FOR UPDATE' : ''}`, [req.params.id]);
    if (!row || row.user_id !== req.user.id)
      return { status: 404, body: { error: 'לא נמצא' } };
    if (row.location === 'market')
      return { status: 400, body: { error: 'הפוקימון במודעת שוק' } };
    const lockedTrade = await one(
      `SELECT id FROM trades WHERE status IN ('pending','confirming')
        AND (offer_pokemon=? OR request_pokemon=?) LIMIT 1`, [row.id, row.id]);
    if (lockedTrade)
      return { status: 400, body: { error: 'הפוקימון מעורב בהצעת מסחר ממתינה' } };
    if (row.location === 'team') {
      const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
      if (Number(c.c) <= 1)
        return { status: 400, body: { error: 'אי אפשר לשחרר את האחרון בצוות' } };
    }
    const deleted = await q(
      'DELETE FROM pokemon_instances WHERE id=? AND user_id=? RETURNING id, species_id, nickname, level, shiny, origin',
      [row.id, req.user.id]);
    if (!deleted.length)
      return { status: 409, body: { error: 'המצב השתנה בינתיים — נסה שוב' } };
    const returnedBalls = await grantReturnedBalls(req.user.id, deleted);
    const d = deleted[0];
    return { status: 200, body: { ok: true,
      released: { id: d.id, speciesId: Number(d.species_id), nickname: d.nickname || '',
        level: Number(d.level || 0), shiny: !!Number(d.shiny || 0) },
      returnedBalls,
      returnedBallCount: returnedBalls.reduce((s, b) => s + b.qty, 0) } };
  });
  res.status(result.status).json(result.body);
}));
// Bulk release from the PC ("שחרר נבחרים"). Server-enforced: only the
// owner's PC pokemon are deleted — never the team/lead, never a market
// listing, never a pokemon locked in a pending trade. Catch balls of the
// actually-deleted pokemon return to the bag in the same transaction.
app.post('/api/pokemon/bulk-release', auth, wrap(async (req: any, res: any) => {
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (!rawIds.length) return res.status(400).json({ error: 'לא נבחרו פוקימונים לשחרור' });
  const result = await tx(async () => {
    const wanted = [...new Set(rawIds.map((id: any) => String(id || '').trim()).filter(Boolean))];
    const rows = wanted.length
      ? await q(`SELECT id, user_id, species_id, nickname, level, shiny, location, origin
          FROM pokemon_instances WHERE id IN (${wanted.map(() => '?').join(',')})${usingPostgres ? ' FOR UPDATE' : ''}`, wanted)
      : [];
    const locked = new Set<string>();
    for (const t of await q(
      `SELECT offer_pokemon, request_pokemon FROM trades
        WHERE status IN ('pending','confirming') AND (from_user=? OR to_user=?)`,
      [req.user.id, req.user.id])) {
      if (t.offer_pokemon) locked.add(String(t.offer_pokemon));
      if (t.request_pokemon) locked.add(String(t.request_pokemon));
    }
    const plan = planBulkRelease(rows, req.user.id, rawIds, locked);
    const released: any[] = [];
    const deletedRows: any[] = [];
    for (const row of plan.release) {
      // Re-check ownership + PC location in the DELETE itself and use the
      // RETURNING row as proof: only a pokemon deleted here and now can
      // hand its catch ball back.
      const deleted = await q(
        `DELETE FROM pokemon_instances WHERE id=? AND user_id=? AND location='pc'
         RETURNING id, species_id, nickname, level, shiny, origin`,
        [row.id, req.user.id]);
      if (deleted.length) {
        const d = deleted[0];
        deletedRows.push(d);
        released.push({ id: d.id, speciesId: Number(d.species_id),
          nickname: d.nickname || '', level: Number(d.level || 0),
          shiny: !!Number(d.shiny || 0) });
      } else {
        plan.skipped.push({ id: row.id, reason: 'המצב השתנה בינתיים' });
      }
    }
    const returnedBalls = await grantReturnedBalls(req.user.id, deletedRows);
    return { released, skipped: plan.skipped, returnedBalls,
      returnedBallCount: returnedBalls.reduce((s, b) => s + b.qty, 0) };
  });
  console.log(`[release] ${req.user.username} bulk-released ${result.released.length} pokemon` +
    (result.skipped.length ? ` (${result.skipped.length} skipped)` : '') +
    (result.returnedBallCount ? `, returned ${result.returnedBallCount} ball(s)` : ''));
  res.json({ ok: true, released: result.released, releasedCount: result.released.length,
    skipped: result.skipped, returnedBalls: result.returnedBalls,
    returnedBallCount: result.returnedBallCount });
}));
app.post('/api/pokemon/bulk-move', auth, wrap(async (req: any, res: any) => {
  const ids: string[] = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 60) : [];
  const to = req.body.to === 'team' ? 'team' : 'pc';
  let moved = 0; let pcFull = false;
  for (const id of ids) {
    const loaded = await loadInstance(id);
    if (!loaded || loaded.row.user_id !== req.user.id || loaded.row.location === 'market' || loaded.row.location === to) continue;
    if (to === 'team') {
      const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
      if (Number(c.c) >= 6) break;
    } else {
      const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
      if (Number(c.c) <= 1) break;
      const svc = await serviceState(req.user);
      if (!pcHasRoom(svc.pc.used, svc.pc.capacity, !!Number(req.user.is_admin))) { pcFull = true; break; }
    }
    if (to === 'team') {
      const c = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [req.user.id]);
      await run('UPDATE pokemon_instances SET location=?, slot=? WHERE id=?', [to, Number(c.c), id]);
    } else await run('UPDATE pokemon_instances SET location=? WHERE id=?', [to, id]);
    moved++;
  }
  res.json({ ok: true, moved, pcFull,
    ...(pcFull ? { message: 'ה־PC התמלא באמצע ההעברה — חלק מהפוקימונים נשארו בצוות' } : {}) });
}));

// ---------- admin panel + moderation (every route server-verified by role) ----------
// admin = critical only (owner); panel = admin+manager; moderation = all
// staff incl. moderator (who never sees the panel itself).
const admin = [auth, adminOnly];
const panel = [auth, panelOnly];
const moderation = [auth, moderationOnly];
const num = (v: any, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
const clampInt = (v: any, min: number, max: number, fallback = min) =>
  Math.max(min, Math.min(max, Math.round(num(v, fallback))));

app.get('/api/admin/overview', ...panel, wrap(async (_req: any, res: any) => {
  const count = async (sql: string, params: any[] = []) => Number((await one(sql, params))?.c || 0);
  res.json({
    users: await count('SELECT COUNT(*) AS c FROM users'),
    admins: await count('SELECT COUNT(*) AS c FROM users WHERE is_admin=1'),
    managers: await count("SELECT COUNT(*) AS c FROM users WHERE role='manager'"),
    moderators: await count("SELECT COUNT(*) AS c FROM users WHERE role='moderator'"),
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
    recentUsers: await q('SELECT id, username, trainer_name, level, created_at, last_seen, is_admin, role FROM users ORDER BY created_at DESC LIMIT 8'),
    recentLog: await q('SELECT * FROM admin_log ORDER BY created_at DESC LIMIT 8'),
  });
}));

// ----- collection book claims -----
app.get('/api/admin/collections', ...panel, wrap(async (_req: any, res: any) => {
  const claims = await q(
    `SELECT c.user_id, c.collection_id, c.reward, c.claimed_at, u.username, u.trainer_name
     FROM collection_claims c JOIN users u ON u.id=c.user_id ORDER BY c.claimed_at DESC LIMIT 300`);
  const species = await loadAllSpecies();
  const titles = Object.fromEntries(buildCollections(species).map(c => [c.id, c.title]));
  res.json({ claims: claims.map((c: any) => ({ ...c, title: titles[c.collection_id] || c.collection_id })) });
}));
app.post('/api/admin/collections/reset', ...panel, wrap(async (req: any, res: any) => {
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
app.get('/api/admin/species', ...panel, wrap(async (req: any, res: any) => {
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
app.get('/api/admin/species/:id', ...panel, wrap(async (req: any, res: any) => {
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
app.get('/api/admin/items', ...panel, wrap(async (_req: any, res: any) => {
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
app.get('/api/admin/characters', ...panel, wrap(async (_req: any, res: any) => {
  const usage = await q('SELECT trainer_avatar, COUNT(*) AS c FROM users GROUP BY trainer_avatar');
  const byId = Object.fromEntries(usage.map((r: any) => [r.trainer_avatar, Number(r.c)]));
  res.json({ characters: (await getCharacters()).map(c => ({ ...c, users: byId[c.id] || 0 })) });
}));
app.post('/api/admin/characters', ...panel, wrap(async (req: any, res: any) => {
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
app.put('/api/admin/characters/:id', ...panel, wrap(async (req: any, res: any) => {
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
app.delete('/api/admin/characters/:id', ...panel, wrap(async (req: any, res: any) => {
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
  isAdmin: roleOf(u) === 'admin', role: roleOf(u), banned: !!Number(u.banned),
  mutedUntil: Number(u.muted_until || 0), avatar: u.trainer_avatar || '',
  createdAt: u.created_at, lastSeen: u.last_seen,
  online: Number(u.last_seen) > now() - 10 * 60 * 1000,
  pcSlotsExtra: Number(u.pc_slots_extra || 0),
  pcCapacityOverride: Number(u.pc_capacity_override ?? -1),
  farmPlotsExtra: Number(u.farm_plots_extra || 0),
  farmHelperUntil: Number(u.farm_helper_until || 0),
  workshopLevel: Number(u.workshop_level || 0),
});
app.get('/api/admin/users', ...panel, wrap(async (req: any, res: any) => {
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
app.get('/api/admin/users/:id', ...panel, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const [team, pc, inv, history, chat] = await Promise.all([
    userPokemon(u.id, 'team'), userPokemon(u.id, 'pc'), inventory(u.id),
    q('SELECT * FROM battle_history WHERE user_id=? ORDER BY created_at DESC LIMIT 15', [u.id]),
    q('SELECT * FROM chat_messages WHERE user_id=? ORDER BY created_at DESC LIMIT 15', [u.id]),
  ]);
  res.json({ user: adminUserView(u), team, pc, inventory: inv, history, chat });
}));
// Admin boosts breakdown (critical/admin only): every per-user
// percentage and multiplier with base + each source, computed with the
// same formulas the game rolls with (see admin-boosts.ts).
app.get('/api/admin/users/:id/boosts', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const cfg = await gameConfig();
  const [rates, luck, boostRows, banners, pityRows, ticketRows, items,
    fleeCfg, lossCfg] = await Promise.all([
    getRates(), luckState(u.id),
    q('SELECT kind, expires_at FROM user_boosts WHERE user_id=?', [u.id]).catch(() => []),
    loadSummonBanners(),
    q('SELECT banner_id, count, guaranteed_featured FROM summon_pity WHERE user_id=?', [u.id]).catch(() => []),
    q('SELECT banner_id, qty FROM summon_tickets WHERE user_id=?', [u.id]).catch(() => []),
    getItems(), getFleeConfig(), getLossPenaltyConfig(),
  ]);
  const equipped = equippedCosmetics(u);
  const slotHe = Object.fromEntries(COSMETIC_SLOTS.map(s => [s.id, s.he]));
  const pity = Object.fromEntries(pityRows.map((r: any) => [r.banner_id, r]));
  const tickets = Object.fromEntries(ticketRows.map((r: any) => [r.banner_id, Number(r.qty || 0)]));
  const categories = buildAdminBoosts({
    now: now(),
    user: { username: u.username, trainerName: u.trainer_name || '',
      level: Number(u.level || 1), silver: Number(u.silver || 0),
      premiumUntil: Number(u.premium_until || 0),
      fieldTrainersEnabled: sanitizeSettings(parse(u.settings, {})).fieldTrainers !== false,
      farmFastGrowth: !!Number(u.farm_fast_growth),
      farmDoubleYield: !!Number(u.farm_double_yield),
      farmHelperUntil: Number(u.farm_helper_until || 0),
      workshopLevel: Number(u.workshop_level || 0) },
    rates,
    luck: { enabled: luck.enabled, countToday: luck.countToday,
      multiplier: luck.multiplier, resetsAt: luck.resetsAt, tiers: luck.tiers },
    shopBoosts: boostRows.map((r: any) => ({ kind: r.kind,
      he: BOOST_HE[r.kind] || r.kind, expiresAt: Number(r.expires_at) })),
    boostMultiplier: cfg.expansion.boostMultiplier,
    equipped: Object.entries(equipped).flatMap(([slot, id]) => {
      const item = id ? cosmeticById(id) : null;
      return item ? [{ he: item.he, slotHe: slotHe[slot] || slot,
        bonusKind: item.bonusKind, bonusPct: item.bonusPct }] : [];
    }),
    fullSets: cosmeticFullSets(u).map(s => ({ he: s.he,
      bonusKind: s.bonusKind, bonusPct: s.bonusPct })),
    drops: cfg.drops,
    customDropNames: Object.fromEntries(cfg.drops.customItems
      .map((c: any) => [c.itemId, items[c.itemId]?.he || c.itemId])),
    fieldTrainers: cfg.fieldTrainers,
    banners: banners.map(banner => ({ banner,
      active: bannerActive(banner, now()),
      pityCount: Number(pity[banner.id]?.count || 0),
      guaranteedFeatured: !!Number(pity[banner.id]?.guaranteed_featured),
      tickets: tickets[banner.id] || 0 })),
    premium: { dailySilver: cfg.expansion.premiumDailySilver,
      dailyGold: cfg.expansion.premiumDailyGold },
    farm: { fastGrowthMult: cfg.round3.farmFastGrowthMult,
      helperYieldBonusPct: cfg.round3.farmHelperYieldBonusPct,
      cropSellMult: cfg.round3.cropSellMult,
      workshopTimeMult: cfg.round3.workshopTimeMult },
    economy: { marketFeePct: cfg.round4.marketFeePct,
      transferTaxPct: cfg.round4.transferTaxPct },
    battle: { fleeCostPct: fleeCfg.costPct, lossSilver: lossCfg.silver,
      legendaryMinTrainer: LEGENDARY_MIN_TRAINER },
  });
  res.json({ user: { id: u.id, username: u.username,
    trainerName: u.trainer_name || '', level: Number(u.level || 1) }, categories });
}));
app.put('/api/admin/users/:id', ...panel, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const b = req.body || {};
  const self = u.id === req.user.id;
  // Role grants are critical: only the admin assigns roles (manager gets
  // 403 even if the client shows the control). Legacy isAdmin maps to
  // role admin/player.
  const wantsRole = b.role !== undefined ? sanitizeRoleInput(b.role)
    : b.isAdmin != null ? (b.isAdmin ? 'admin' : 'player') : undefined;
  if (b.role !== undefined && wantsRole === null)
    return res.status(400).json({ error: 'תפקיד לא מוכר (admin/manager/moderator/player)' });
  if (wantsRole !== undefined && wantsRole !== roleOf(u) && roleOf(req.user) !== 'admin')
    return res.status(403).json({ error: 'רק האדמין יכול להעניק או לשלול תפקידים' });
  if (self && (b.banned === true || (wantsRole !== undefined && wantsRole !== roleOf(u))))
    return res.status(400).json({ error: 'אי אפשר לחסום את עצמך או לשנות את התפקיד של עצמך' });
  if (wantsRole !== undefined && wantsRole !== 'admin' && roleOf(u) === 'admin') {
    const admins = await one(
      "SELECT COUNT(*) AS c FROM users WHERE role='admin' OR is_admin=1");
    if (Number(admins?.c || 0) <= 1)
      return res.status(400).json({ error: 'אי אפשר לשלול את תפקיד האדמין מהאדמין האחרון' });
  }
  // A manager may not edit/ban/mute the admin or a peer manager.
  if (!canManageUser(req.user, u))
    return res.status(403).json({ error: 'אי אפשר לערוך משתמש בדרגה שלך או מעליה' });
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
  if (wantsRole !== undefined && wantsRole !== roleOf(u)) {
    set('role', wantsRole === 'player' ? '' : wantsRole, 'role');
    set('is_admin', wantsRole === 'admin' ? 1 : 0, 'isAdmin');
  }
  if (b.banned != null) set('banned', b.banned ? 1 : 0, 'banned');
  if (b.mutedMinutes != null) set('muted_until', b.mutedMinutes > 0 ? now() + clampInt(b.mutedMinutes, 0, 525600) * 60000 : 0, 'mutedMinutes');
  if (b.pcCapacityOverride != null)
    set('pc_capacity_override', Number(b.pcCapacityOverride) < 0 ? -1
      : clampInt(b.pcCapacityOverride, 0, 100000), 'pcCapacityOverride');
  if (b.pcSlotsExtra != null) set('pc_slots_extra', clampInt(b.pcSlotsExtra, 0, 100000), 'pcSlotsExtra');
  if (!fields.length) return res.status(400).json({ error: 'אין שינויים' });
  if (b.banned === true) { fields.push('token_version = token_version + 1'); }
  await run(`UPDATE users SET ${fields.join(', ')} WHERE id=?`, [...params, u.id]);
  await adminLog(req, 'user.update', u.username, changes.join(', '));
  // Raising a balance by hand is a grant in effect — same alert.
  const delta = (col: string) => b[col] != null
    ? Math.max(0, clampInt(b[col], 0, 100000000) - Number(u[col] || 0)) : 0;
  const currencyEv: GrantEvent = { silver: delta('silver'),
    gold: delta('gold'), candies: delta('candies') };
  if (currencyEv.silver || currencyEv.gold || currencyEv.candies)
    await maybeGrantAlert(req, u.username,
      `עריכת יתרות: כסף ${u.silver}→${b.silver ?? u.silver}, זהב ${u.gold}→${b.gold ?? u.gold}, ממתקים ${u.candies}→${b.candies ?? u.candies}`,
      currencyEv);
  if (wantsRole !== undefined && wantsRole !== roleOf(u)) {
    await adminLog(req, 'user.role', u.username,
      `${ROLE_HE[roleOf(u)]} ← ${ROLE_HE[wantsRole]}`);
    await notify(u.id, wantsRole === 'player'
      ? '🛡️ תפקיד הצוות שלך הוסר על ידי האדמין.'
      : `🛡️ מונית לתפקיד ${ROLE_HE[wantsRole]} על ידי האדמין!`, 'system');
  }
  res.json({ ok: true, user: adminUserView(await one('SELECT * FROM users WHERE id=?', [u.id])) });
}));
app.post('/api/admin/users/:id/disconnect', ...panel, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  if (!canManageUser(req.user, u) || u.id === req.user.id)
    return res.status(403).json({ error: 'אי אפשר לנתק משתמש בדרגה שלך או מעליה' });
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
app.post('/api/admin/users/:id/grant-pokemon', ...panel, wrap(async (req: any, res: any) => {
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
    gender: sanitizeGender(req.body.gender) || undefined,
  });
  await notify(u.id, `🎁 קיבלת מהמנהל: ${sp.name} רמה ${level}${req.body.shiny ? ' שייני ✨' : ''}!`);
  await adminLog(req, 'pokemon.grant', u.username, `${sp.name} #${speciesId} Lv.${level}${req.body.shiny ? ' shiny' : ''}`);
  await maybeGrantAlert(req, u.username, `${sp.name} Lv.${level}${req.body.shiny ? ' שייני' : ''}`,
    { pokemon: { name: sp.name, level, shiny: !!req.body.shiny,
      legendary: !!sp.legendary, mythical: !!sp.mythical } });
  res.json({ ok: true, pokemon: created!.pub });
}));
app.put('/api/admin/pokemon/:id', ...panel, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded) return res.status(404).json({ error: 'פוקימון לא נמצא' });
  const b = req.body || {}; const fields: string[] = []; const params: any[] = []; const changes: string[] = [];
  const set = (col: string, val: any, label: string) => { fields.push(`${col}=?`); params.push(val); changes.push(`${label}=${val}`); };
  if (b.level != null) { const lvl = clampInt(b.level, 1, 100); set('level', lvl, 'level'); set('xp', xpForLevel(lvl), 'xp'); }
  if (b.happiness != null) set('happiness', clampInt(b.happiness, 0, 255), 'happiness');
  if (b.shiny != null) set('shiny', b.shiny ? 1 : 0, 'shiny');
  if (b.gender != null) {
    const gender = sanitizeGender(b.gender);
    if (!gender) return res.status(400).json({ error: 'מגדר לא תקין (male/female/genderless)' });
    set('gender', gender, 'gender');
  }
  if (b.nickname != null) set('nickname', String(b.nickname).slice(0, 24), 'nickname');
  if (b.evs != null) set('evs', JSON.stringify(normalizeEvs(b.evs)), 'evs');
  if (b.origin != null) {
    // Manual catch-origin marking (legacy rows whose ball was never
    // recorded): a known ball item id, or egg/starter/admin/wild/''.
    const origin = String(b.origin);
    const ball = origin.endsWith('-ball') ? await getItem(origin) : null;
    if (!['', 'egg', 'starter', 'admin', 'wild', 'summon'].includes(origin) && ball?.kind !== 'ball')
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
app.delete('/api/admin/pokemon/:id', ...panel, wrap(async (req: any, res: any) => {
  const loaded = await loadInstance(req.params.id);
  if (!loaded) return res.status(404).json({ error: 'פוקימון לא נמצא' });
  await run("UPDATE market_listings SET status='cancelled' WHERE pokemon_id=? AND status='open'", [req.params.id]);
  await run('DELETE FROM pokemon_instances WHERE id=?', [req.params.id]);
  await adminLog(req, 'pokemon.delete', loaded.row.user_id, `${loaded.species.name} Lv.${loaded.row.level}`);
  res.json({ ok: true });
}));
app.post('/api/admin/users/:id/give-item', ...panel, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const item = await getItem(req.body.itemId);
  if (!item) return res.status(400).json({ error: 'פריט לא מוכר' });
  const qty = clampInt(req.body.qty, -999, 999, 1);
  if (!qty) return res.status(400).json({ error: 'כמות לא תקינה' });
  if (qty > 0) await giveItem(u.id, item.id, qty);
  else if (!(await takeItem(u.id, item.id, -qty))) return res.status(400).json({ error: 'אין מספיק מהפריט אצל המשתמש' });
  await adminLog(req, 'item.grant', u.username, `${item.id} ×${qty}`);
  if (qty > 0) await maybeGrantAlert(req, u.username, `${item.he} ×${qty}`,
    { items: [{ he: item.he, qty, price: item.price, gold: item.gold }] });
  res.json({ ok: true });
}));


// Trainer cosmetics admin: catalog view + grant/revoke a clothing item.
app.get('/api/admin/cosmetics', ...admin, wrap(async (_req: any, res: any) => {
  const rows = await q('SELECT owned_cosmetics, equipped_cosmetics, cosmetic_base FROM users');
  const owners: Record<string, number> = {};
  for (const r of rows) for (const id of ownedCosmeticIds(r)) owners[id] = (owners[id] || 0) + 1;
  res.json({ ...cosmeticsAdminPayload(), owners,
    withBase: rows.filter((r: any) => isCosmeticBase(r.cosmetic_base)).length, users: rows.length });
}));
app.post('/api/admin/users/:id/cosmetic', ...admin, wrap(async (req: any, res: any) => {
  const u = await one('SELECT * FROM users WHERE id=?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const item = cosmeticById(String(req.body.itemId || ''));
  if (!item) return res.status(400).json({ error: 'פריט לבוש לא מוכר' });
  const grant = req.body.grant !== false;
  const owned = new Set(ownedCosmeticIds(u));
  if (grant) owned.add(item.id); else owned.delete(item.id);
  const equipped: any = { ...equippedCosmetics(u) };
  if (!grant && equipped[item.slot] === item.id) delete equipped[item.slot];
  await run('UPDATE users SET owned_cosmetics=?, equipped_cosmetics=? WHERE id=?',
    [JSON.stringify([...owned]), JSON.stringify(equipped), u.id]);
  await adminLog(req, grant ? 'cosmetic.grant' : 'cosmetic.revoke', u.username, item.id);
  res.json({ ok: true, owned: [...owned], equipped });
}));

// Wardrobe editor: admin edits persist as one JSON blob in game_settings
// and merge over the static catalog (see cosmetics.ts).
async function loadCosmeticOverrides() {
  const row = await one("SELECT value FROM game_settings WHERE key='cosmetic_overrides'").catch(() => null);
  setCosmeticOverrides(parse(row?.value, {}));
}
async function saveCosmeticOverrides() {
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('cosmetic_overrides',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(getCosmeticOverrides()), now()]);
}
const cosmeticsAdminPayload = () => ({
  catalog: cosmeticCatalog().map(c => ({ ...c, isStatic: isStaticCosmetic(c.id),
    hasOverride: !!getCosmeticOverrides().items[c.id] })),
  sets: cosmeticSets().map(s => ({ ...s, isStatic: isStaticCosmeticSet(s.id),
    hasOverride: !!(getCosmeticOverrides().sets || {})[s.id] })),
  collections: cosmeticCollections(),
  magazine: magazineSettings(),
  bases: getCosmeticOverrides().bases,
  baseOffsets: getCosmeticOverrides().baseOffsets || {},
});
app.post('/api/admin/cosmetics/item', ...admin, wrap(async (req: any, res: any) => {
  const { item, error } = validateCosmeticItem(req.body);
  if (!item) return res.status(400).json({ error });
  const isNew = !cosmeticById(item.id);
  getCosmeticOverrides().items[item.id] = item;
  await saveCosmeticOverrides();
  await adminLog(req, isNew ? 'cosmetic.item.create' : 'cosmetic.item.update', item.id,
    `${item.he} · ${item.slot} · +${item.bonusPct}% ${item.bonusKind}${item.disabled ? ' · מושבת' : ''}`);
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));
app.post('/api/admin/cosmetics/item/delete', ...admin, wrap(async (req: any, res: any) => {
  const id = String(req.body.itemId || '');
  const item = cosmeticById(id);
  if (!item) return res.status(404).json({ error: 'פריט לבוש לא מוכר' });
  if (isStaticCosmetic(id)) {
    getCosmeticOverrides().items[id] = { ...item, deleted: true };
  } else {
    delete getCosmeticOverrides().items[id];
  }
  await saveCosmeticOverrides();
  // Strip ownership/equipped from every user.
  const rows = await q(`SELECT id, owned_cosmetics, equipped_cosmetics FROM users
    WHERE owned_cosmetics LIKE ? OR equipped_cosmetics LIKE ?`, [`%${id}%`, `%${id}%`]);
  for (const u of rows) {
    const owned = JSON.parse(u.owned_cosmetics || '[]').filter((x: string) => x !== id);
    const eq = JSON.parse(u.equipped_cosmetics || '{}');
    for (const k of Object.keys(eq)) if (eq[k] === id) delete eq[k];
    await run('UPDATE users SET owned_cosmetics = ?, equipped_cosmetics = ? WHERE id = ?',
      [JSON.stringify(owned), JSON.stringify(eq), u.id]);
  }
  await adminLog(req, 'cosmetic.item.delete', id, item.he);
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));
app.post('/api/admin/cosmetics/item/reset', ...admin, wrap(async (req: any, res: any) => {
  const id = String(req.body.itemId || '');
  if (!isStaticCosmetic(id)) return res.status(400).json({ error: 'אפשר לאפס רק פריט מובנה' });
  delete getCosmeticOverrides().items[id];
  await saveCosmeticOverrides();
  await adminLog(req, 'cosmetic.item.reset', id, '');
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));
// Magazine sets editor (admin only, inside wardrobe ערוך עמוד).
app.post('/api/admin/cosmetics/set', ...admin, wrap(async (req: any, res: any) => {
  const { set, error } = validateCosmeticSet(req.body);
  if (!set) return res.status(400).json({ error });
  for (const slot of COSMETIC_SLOTS) {
    const piece = set.pieces[slot.id];
    if (!piece) continue;
    for (const g of ['male', 'female'] as const) {
      const itemId = piece[g];
      if (!itemId) continue;
      const item = cosmeticById(itemId);
      if (!item) return res.status(400).json({ error: `הפריט ${itemId} לא קיים בקטלוג` });
      if (item.slot !== slot.id)
        return res.status(400).json({ error: `הפריט ${item.he} לא שייך למשבצת ${slot.he}` });
      if (item.gender && item.gender !== 'both' && item.gender !== g)
        return res.status(400).json({ error: `הפריט ${item.he} לא מתאים לגרסת ה${g === 'male' ? 'מאמן' : 'מאמנת'}` });
    }
  }
  const isNew = !cosmeticSetById(set.id);
  const ov = getCosmeticOverrides();
  ov.sets = ov.sets || {};
  ov.sets[set.id] = set;
  await saveCosmeticOverrides();
  await adminLog(req, isNew ? 'cosmetic.set.create' : 'cosmetic.set.update', set.id,
    `${set.he} · ${set.collection} · +${set.bonusPct}% ${set.bonusKind}`);
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));
app.post('/api/admin/cosmetics/set/delete', ...admin, wrap(async (req: any, res: any) => {
  const id = String(req.body.setId || '');
  const set = cosmeticSetById(id);
  if (!set) return res.status(404).json({ error: 'סט לא מוכר' });
  const ov = getCosmeticOverrides();
  ov.sets = ov.sets || {};
  if (isStaticCosmeticSet(id)) ov.sets[id] = null; else delete ov.sets[id];
  await saveCosmeticOverrides();
  await adminLog(req, 'cosmetic.set.delete', id, set.he);
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));
app.post('/api/admin/cosmetics/set/reset', ...admin, wrap(async (req: any, res: any) => {
  const id = String(req.body.setId || '');
  if (!isStaticCosmeticSet(id)) return res.status(400).json({ error: 'אפשר לאפס רק סט מובנה' });
  const ov = getCosmeticOverrides();
  if (ov.sets) delete ov.sets[id];
  await saveCosmeticOverrides();
  await adminLog(req, 'cosmetic.set.reset', id, '');
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));
// Full magazine control: issue order, publish/hide, duplicate,
// collections (create/rename/reorder/delete) and magazine settings.
const magazineAdmin = (path: string, fn: (req: any) => { error?: string }, action: string) =>
  app.post(path, ...admin, wrap(async (req: any, res: any) => {
    const r = fn(req);
    if (r.error) return res.status(400).json({ error: r.error });
    await saveCosmeticOverrides();
    await adminLog(req, action, '', JSON.stringify(req.body || {}).slice(0, 200));
    res.json({ ok: true, ...cosmeticsAdminPayload() });
  }));
magazineAdmin('/api/admin/cosmetics/sets/reorder',
  req => reorderCosmeticSets(Array.isArray(req.body.ids) ? req.body.ids.map(String) : []),
  'cosmetic.sets.reorder');
magazineAdmin('/api/admin/cosmetics/set/publish',
  req => setCosmeticSetPublished(String(req.body.setId || ''), req.body.published !== false),
  'cosmetic.set.publish');
magazineAdmin('/api/admin/cosmetics/set/duplicate',
  req => duplicateCosmeticSet(String(req.body.setId || '')), 'cosmetic.set.duplicate');
magazineAdmin('/api/admin/cosmetics/collection',
  req => upsertCosmeticCollection(req.body), 'cosmetic.collection.upsert');
magazineAdmin('/api/admin/cosmetics/collection/delete',
  req => deleteCosmeticCollection(String(req.body.name || '')), 'cosmetic.collection.delete');
magazineAdmin('/api/admin/cosmetics/collections/reorder',
  req => reorderCosmeticCollections(Array.isArray(req.body.names) ? req.body.names.map(String) : []),
  'cosmetic.collections.reorder');
magazineAdmin('/api/admin/cosmetics/magazine-settings',
  req => { setMagazineSettings(req.body); return {}; }, 'cosmetic.magazine.settings');
app.post('/api/admin/cosmetics/base', ...admin, wrap(async (req: any, res: any) => {
  const base = req.body.base;
  if (!isCosmeticBase(base) && base !== 'female-bald') return res.status(400).json({ error: 'גוף בסיס לא תקין' });
  if (req.body.art) {
    if (!isValidCosmeticArt(req.body.art))
      return res.status(400).json({ error: 'תמונה לא תקינה או גדולה מדי (עד ~1.5MB)' });
    getCosmeticOverrides().bases[base] = req.body.art;
  } else {
    delete getCosmeticOverrides().bases[base];
  }
  await saveCosmeticOverrides();
  await adminLog(req, 'cosmetic.base.update', base, req.body.art ? 'תמונה חדשה' : 'אופס לברירת מחדל');
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));

app.post('/api/admin/cosmetics/base-offset', ...admin, wrap(async (req: any, res: any) => {
  const base = req.body.base;
  if (!isCosmeticBase(base)) return res.status(400).json({ error: 'גוף בסיס לא תקין' });
  const x = Math.max(-30, Math.min(30, Number(req.body.x) || 0));
  const y = Math.max(-30, Math.min(30, Number(req.body.y) || 0));
  const ov = getCosmeticOverrides();
  ov.baseOffsets = ov.baseOffsets || {};
  ov.baseOffsets[base] = { x, y };
  await saveCosmeticOverrides();
  await adminLog(req, 'cosmetic.base.offset', base, `${x},${y}`);
  res.json({ ok: true, ...cosmeticsAdminPayload() });
}));

// ----- encounter rarity rates -----
app.get('/api/admin/rates', ...panel, wrap(async (_req: any, res: any) => {
  const rates = await getRates();
  res.json({ rates, effective: effectiveRates(rates), defaults: DEFAULT_RATES, tiers: RATE_TIERS,
    luck: await getLuckConfig(), luckDefaults: DEFAULT_LUCK,
    dailyReset: await currentDailyPeriod(),
    legendaryAlert: await getLegendaryAlertConfig(), legendaryAlertDefaults: DEFAULT_LEGENDARY_ALERT });
}));
app.put('/api/admin/rates', ...admin, wrap(async (req: any, res: any) => {
  const rates = await setRates(sanitizeRates(req.body?.rates || req.body || {}));
  let luck = await getLuckConfig();
  if (req.body?.luck) {
    luck = await setLuckConfig(sanitizeLuck(req.body.luck));
    await adminLog(req, 'luck.update', 'luck_boost',
      `enabled=${luck.enabled} globalReset=${dailyResetTime(luck)} tiers=` +
      luck.tiers.map(t => `≤${t.upTo}:×${t.mult}`).join(', '));
  }
  let legendaryAlert = await getLegendaryAlertConfig();
  if (req.body?.legendaryAlert) {
    legendaryAlert = await setLegendaryAlertConfig(sanitizeLegendaryAlert(req.body.legendaryAlert));
    await adminLog(req, 'legendary_alert.update', 'legendary_alert',
      `enabled=${legendaryAlert.enabled} chat=${legendaryAlert.chat} sound=${legendaryAlert.sound} stopChain=${legendaryAlert.stopChain} tiers=` +
      Object.entries(legendaryAlert.tiers).filter(([, v]) => v).map(([k]) => k).join(','));
  }
  await adminLog(req, 'rates.update', 'encounter_rates',
    Object.entries(rates).map(([k, v]) => `${k}=${v}`).join(', '));
  res.json({ ok: true, rates, effective: effectiveRates(rates), luck, legendaryAlert });
}));
app.post('/api/admin/rates/reset', ...admin, wrap(async (req: any, res: any) => {
  const rates = await setRates({ ...DEFAULT_RATES });
  const luck = await setLuckConfig(structuredClone(DEFAULT_LUCK));
  const legendaryAlert = await setLegendaryAlertConfig(structuredClone(DEFAULT_LEGENDARY_ALERT));
  await adminLog(req, 'rates.reset', 'encounter_rates', 'אופס לברירת מחדל (כולל Luck Boost)');
  res.json({ ok: true, rates, effective: effectiveRates(rates), luck, legendaryAlert });
}));
// Reset today's Luck encounter counter for one player (by username/id) or all.
app.post('/api/admin/luck/reset-counter', ...admin, wrap(async (req: any, res: any) => {
  const { day, periodStart } = await currentDailyPeriod();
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
app.post('/api/admin/grant', ...panel, wrap(async (req: any, res: any) => {
  const b = req.body || {};
  const targetId = !b.userId || b.userId === 'self' ? req.user.id : String(b.userId);
  const u = await one('SELECT * FROM users WHERE id=?', [targetId]);
  if (!u) return res.status(404).json({ error: 'משתמש לא נמצא' });
  const summary: string[] = [];
  const grantEv: GrantEvent = { items: [] };
  for (const [field, col, icon] of [['silver', 'silver', '🪙'], ['gold', 'gold', '⭐'], ['candies', 'candies', '🍬']] as any) {
    const amount = clampInt(b[field], -1000000, 1000000, 0);
    if (amount) { await addCurrency(u.id, col, amount); summary.push(`${icon} ${amount > 0 ? '+' : ''}${amount}`);
      if (amount > 0) (grantEv as any)[field] = amount; }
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
    if (qty > 0) { await giveItem(u.id, item.id, qty);
      grantEv.items!.push({ he: item.he, qty, price: item.price, gold: item.gold }); }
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
    const created = await createInstance(u.id, speciesId, level, { shiny: !!b.pokemon.shiny, happiness: 90, ivs, origin: 'admin',
      gender: sanitizeGender(b.pokemon.gender) || undefined });
    grantedPokemon = created!.pub;
    grantEv.pokemon = { name: sp.name, level, shiny: !!b.pokemon.shiny,
      legendary: !!sp.legendary, mythical: !!sp.mythical };
    summary.push(`🎁 ${sp.name} Lv.${level}${b.pokemon.shiny ? ' ✨' : ''}`);
  }
  let eggPlaced = false;
  if (b.egg) {
    const speciesId = b.egg.speciesId ? clampInt(b.egg.speciesId, 1, 100000) : 0;
    const eggSp = speciesId ? await getSpecies(speciesId) : null;
    if (speciesId && !eggSp) return res.status(400).json({ error: 'מין ביצה לא קיים במאגר' });
    if (eggSp) grantEv.egg = { name: eggSp.name,
      legendary: !!eggSp.legendary, mythical: !!eggSp.mythical };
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
  await maybeGrantAlert(req, u.username, summary.join(' · '), grantEv);
  res.json({ ok: true, summary, pokemon: grantedPokemon, eggPlaced, target: u.username });
}));

// ----- chat / forum moderation -----
app.get('/api/admin/chat', ...panel, wrap(async (_req: any, res: any) => {
  const messages = await q('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT 150');
  const muted = await q('SELECT id, username, trainer_name, muted_until FROM users WHERE muted_until > ?', [now()]);
  res.json({ messages, muted });
}));
app.delete('/api/admin/chat/:id', ...moderation, wrap(async (req: any, res: any) => {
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
app.delete('/api/admin/forum/threads/:id', ...moderation, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  await run('DELETE FROM forum_posts WHERE thread_id=?', [req.params.id]);
  await run('DELETE FROM forum_threads WHERE id=?', [req.params.id]);
  await adminLog(req, 'forum.thread.delete', thread.username, thread.title);
  res.json({ ok: true });
}));
app.post('/api/admin/forum/threads/:id/lock', ...moderation, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  const locked = req.body?.locked === undefined ? !Number(thread.locked) : !!req.body.locked;
  await run('UPDATE forum_threads SET locked=? WHERE id=?', [locked ? 1 : 0, req.params.id]);
  await adminLog(req, locked ? 'forum.thread.lock' : 'forum.thread.unlock', thread.username, thread.title);
  res.json({ ok: true, locked });
}));
app.post('/api/admin/forum/threads/:id/pin', ...moderation, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  const pinned = req.body?.pinned === undefined ? !Number(thread.pinned) : !!req.body.pinned;
  await run('UPDATE forum_threads SET pinned=? WHERE id=?', [pinned ? 1 : 0, req.params.id]);
  await adminLog(req, pinned ? 'forum.thread.pin' : 'forum.thread.unpin', thread.username, thread.title);
  res.json({ ok: true, pinned });
}));
app.put('/api/admin/forum/threads/:id', ...moderation, wrap(async (req: any, res: any) => {
  const thread = await one('SELECT * FROM forum_threads WHERE id=?', [req.params.id]);
  if (!thread) return res.status(404).json({ error: 'אשכול לא נמצא' });
  const title = (await moderate(req.user, 'forum',
    String(req.body.title ?? thread.title).normalize('NFC').slice(0, 120).trim())).body;
  const body = (await moderateRich(req.user, 'forum', String(req.body.body ?? thread.body))).body;
  if (!title || (!richPlainText(body).trim() && !/<img/i.test(body)))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  const cat = req.body.category
    ? forumCategoryOf((await round4Cfg()).forumCategories, req.body.category).id
    : (thread.category || 'general');
  await run('UPDATE forum_threads SET title=?, body=?, category=?, edited_at=? WHERE id=?',
    [title, body, cat, now(), req.params.id]).catch(async () => {
      await run('UPDATE forum_threads SET title=?, body=?, edited_at=? WHERE id=?', [title, body, now(), req.params.id]);
    });
  await adminLog(req, 'forum.thread.edit', thread.username, title);
  res.json({ ok: true });
}));
app.put('/api/admin/forum/posts/:id', ...moderation, wrap(async (req: any, res: any) => {
  const post = await one('SELECT * FROM forum_posts WHERE id=?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'תגובה לא נמצאה' });
  const body = (await moderateRich(req.user, 'forum', String(req.body.body ?? post.body))).body;
  if (!richPlainText(body).trim() && !/<img/i.test(body))
    return res.status(400).json({ error: 'הודעה ריקה' });
  await run('UPDATE forum_posts SET body=?, edited_at=? WHERE id=?', [body, now(), req.params.id]);
  await adminLog(req, 'forum.post.edit', post.username, richPlainText(body).slice(0, 120));
  res.json({ ok: true });
}));
app.delete('/api/admin/forum/posts/:id', ...moderation, wrap(async (req: any, res: any) => {
  const post = await one('SELECT * FROM forum_posts WHERE id=?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'תגובה לא נמצאה' });
  await run('DELETE FROM forum_posts WHERE id=?', [req.params.id]);
  await adminLog(req, 'forum.post.delete', post.username, richPlainText(post.body).slice(0, 120));
  res.json({ ok: true });
}));

// ----- logs -----

app.get('/api/admin/config', ...panel, wrap(async (_req: any, res: any) => {
  res.json({ config: await gameConfig(), quests: QUESTS, bannedWords: await bannedWords(),
    dailyReset: await currentDailyPeriod(), turnTimer: await getTurnTimerConfig(), flee: await getFleeConfig(),
    lossPenalty: await getLossPenaltyConfig(), grantAlert: await getGrantAlertConfig() });
}));
app.put('/api/admin/config', ...admin, wrap(async (req: any, res: any) => {
  const cur = await gameConfig();
  const next: any = { ...cur };
  for (const k of ['dailyBase','dailyStep','gymReward','leagueReward','trainerReward'])
    if (req.body[k] !== undefined) next[k] = Math.max(0, Math.min(1000000, Number(req.body[k]) || 0));
  if (Array.isArray(req.body.wheel) && req.body.wheel.length >= 2 && req.body.wheel.length <= 12)
    next.wheel = req.body.wheel.map((p: any) => ({
      label: String(p.label || '').slice(0, 40) || 'פרס',
      kind: ['silver','gold','candies','item'].includes(p.kind) ? p.kind : 'silver',
      amount: Math.max(0, Math.min(100000, Number(p.amount) || 0)),
      itemId: String(p.itemId || '').slice(0, 60),
    }));
  if (req.body.fieldLevels && typeof req.body.fieldLevels === 'object')
    next.fieldLevels = sanitizeFieldLevels(req.body.fieldLevels);
  if (req.body.expansion && typeof req.body.expansion === 'object')
    next.expansion = sanitizeExpansion({ ...cur.expansion, ...req.body.expansion });
  if (req.body.round2 && typeof req.body.round2 === 'object')
    next.round2 = sanitizeRound2({ ...cur.round2, ...req.body.round2 });
  if (req.body.round3 && typeof req.body.round3 === 'object')
    next.round3 = sanitizeRound3({ ...cur.round3, ...req.body.round3,
      recipeMinutes: { ...cur.round3.recipeMinutes, ...(req.body.round3.recipeMinutes || {}) },
      recipeSilver: { ...cur.round3.recipeSilver, ...(req.body.round3.recipeSilver || {}) },
      recipeEnabled: { ...cur.round3.recipeEnabled, ...(req.body.round3.recipeEnabled || {}) } });
  if (req.body.round4 && typeof req.body.round4 === 'object')
    next.round4 = sanitizeRound4({ ...cur.round4, ...req.body.round4 });
  if (req.body.profile && typeof req.body.profile === 'object')
    next.profile = { genderChangeGold: Math.max(0, Math.min(100000, Math.round(Number(req.body.profile.genderChangeGold) || 0))) };
  if (req.body.drops && typeof req.body.drops === 'object')
    next.drops = sanitizeDrops({ ...cur.drops, ...req.body.drops }, cur.round3);
  if (req.body.fieldTrainers && typeof req.body.fieldTrainers === 'object')
    next.fieldTrainers = sanitizeFieldTrainers(req.body.fieldTrainers);
  if (req.body.questRewards && typeof req.body.questRewards === 'object') {
    next.questRewards = {};
    for (const qst of QUESTS)
      if (req.body.questRewards[qst.id] !== undefined)
        next.questRewards[qst.id] = Math.max(0, Math.min(1000000, Number(req.body.questRewards[qst.id]) || 0));
  }
  gameConfigCache = null;
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('config',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(next), now()]);
  let turnTimer = await getTurnTimerConfig();
  if (req.body.turnTimer && typeof req.body.turnTimer === 'object') {
    turnTimer = await setTurnTimerConfig(sanitizeTurnTimer(req.body.turnTimer));
    await adminLog(req, 'turn_timer.update', 'turn_timer',
      `enabled=${turnTimer.enabled} seconds=${turnTimer.seconds} timeoutsToForfeit=${turnTimer.timeoutsToForfeit}`);
  }
  let flee = await getFleeConfig();
  if (req.body.flee && typeof req.body.flee === 'object') {
    flee = await setFleeConfig(sanitizeFlee(req.body.flee));
    await adminLog(req, 'flee.update', 'flee_cost', `costPct=${flee.costPct}`);
  }
  let lossPenalty = await getLossPenaltyConfig();
  if (req.body.lossPenalty && typeof req.body.lossPenalty === 'object') {
    lossPenalty = await setLossPenaltyConfig(sanitizeLossPenalty(req.body.lossPenalty));
    await adminLog(req, 'loss_penalty.update', 'loss_penalty', `silver=${lossPenalty.silver}`);
  }
  let dailyReset = await currentDailyPeriod();
  if (req.body.dailyReset && typeof req.body.dailyReset === 'object') {
    const saved = await setDailyResetConfig(sanitizeDailyReset(req.body.dailyReset));
    dailyReset = await currentDailyPeriod();
    await adminLog(req, 'daily_reset.update', 'daily_reset',
      `שעת איפוס יומית גלובלית: ${dailyResetTime(saved)} שעון ישראל`);
  }
  let grantAlert = await getGrantAlertConfig();
  if (req.body.grantAlert && typeof req.body.grantAlert === 'object') {
    grantAlert = await setGrantAlertConfig(sanitizeGrantAlert(req.body.grantAlert));
    await adminLog(req, 'grant_alert.update', 'grant_alert',
      `enabled=${grantAlert.enabled} silver=${grantAlert.silver} gold=${grantAlert.gold} candies=${grantAlert.candies} level=${grantAlert.pokemonLevel} legendary=${grantAlert.legendary} shiny=${grantAlert.shiny} itemValue=${grantAlert.itemValue} itemQty=${grantAlert.itemQty} perHour=${grantAlert.grantsPerHour} pokemonPerHour=${grantAlert.pokemonPerHour}`);
  }
  if (req.body.drops && typeof req.body.drops === 'object')
    await adminLog(req, 'drops.update', 'drops',
      `כסף/רמה=${next.drops.wildSilverPerLevel} זהב=${next.drops.goldChancePct}% ממתקים=${next.drops.candiesChancePct}% פריט=${next.drops.regularItemChancePct}% מגה=${next.drops.megaStoneDropPct}% פרימל=${next.drops.primalDropPct}% לוח=${next.drops.plateDropPct}% צורה=${next.drops.formItemDropPct}% התפתחות=${next.drops.evoItemDropPct}% אפריקורן=${next.drops.apricornChancePct}%`);
  await adminLog(req, 'config', '', 'עדכון הגדרות משחק');
  res.json({ ok: true, config: next, dailyReset, turnTimer, flee, lossPenalty, grantAlert });
}));

// ----- in-page editing (small edit button above every page) -----
// ADMIN ONLY: the 'critical' guard rejects managers and moderators too,
// exactly like prices/rates in the panel. The registry in page-edit.ts
// decides which knobs belong to the page; anything else is ignored.
async function pageEditRoot() {
  return {
    config: await gameConfig(),
    turnTimer: await getTurnTimerConfig(),
    flee: await getFleeConfig(),
    lossPenalty: await getLossPenaltyConfig(),
  };
}
async function pageEditPayload(view: string) {
  const root = await pageEditRoot();
  const payload: any = {
    view, label: pageLabel(view),
    fields: pageFieldValues(view, root),
  };
  if (pageHasItems(view))
    payload.items = Object.values(await getItems()).map((i: any) => ({
      id: i.id, he: i.he, en: i.en, price: i.price, gold: i.gold,
      active: i.active, kind: i.kind, category: i.category,
      description: i.desc, sprite: i.sprite, machine: i.machine || '',
    }));
  if (pageHasWheel(view)) payload.wheel = root.config.wheel;
  if (pageHasDrops(view)) {
    // Custom item-drop list + the catalog to pick from (any item,
    // including ones not sold in the shop).
    payload.customDrops = root.config.drops.customItems || [];
    payload.dropCatalog = Object.values(await getItems()).map((i: any) => ({
      id: i.id, he: i.he, en: i.en, sprite: i.sprite, kind: i.kind,
      category: i.category, machine: i.machine || '',
    }));
  }
  return payload;
}
app.get('/api/admin/page-edit/:view', ...admin, wrap(async (req: any, res: any) => {
  res.json(await pageEditPayload(String(req.params.view || 'home')));
}));
app.put('/api/admin/page-edit/:view', ...admin, wrap(async (req: any, res: any) => {
  const view = String(req.params.view || 'home');
  const root = await pageEditRoot();
  const changes = applyPageFields(view, root, req.body?.fields || {});
  const details: string[] = changes.map(c =>
    `${c.label}: ${c.from} ← ${c.to}`);
  // Persist: config blob (re-sanitized) + the standalone setting rows.
  const cfg = root.config;
  cfg.expansion = sanitizeExpansion(cfg.expansion);
  cfg.round2 = sanitizeRound2(cfg.round2);
  cfg.round3 = sanitizeRound3(cfg.round3);
  cfg.round4 = sanitizeRound4(cfg.round4);
  cfg.fieldLevels = sanitizeFieldLevels(cfg.fieldLevels);
  cfg.evTrain = sanitizeEvTrain(cfg.evTrain);
  cfg.drops = sanitizeDrops(cfg.drops, cfg.round3);
  cfg.fieldTrainers = sanitizeFieldTrainers(cfg.fieldTrainers);
  if (pageHasDrops(view) && req.body?.customDrops !== undefined) {
    if (!Array.isArray(req.body.customDrops))
      return res.status(400).json({ error: 'רשימת דרופים לא תקינה' });
    // Only real catalog items can be added as drops.
    const catalog = await getItems();
    const custom = sanitizeCustomDrops(req.body.customDrops)
      .filter(d => catalog[d.itemId]);
    if (JSON.stringify(custom) !== JSON.stringify(cfg.drops.customItems)) {
      cfg.drops.customItems = custom;
      details.push(`דרופי פריט מותאמים: ${custom.length
        ? custom.map(d => `${catalog[d.itemId]?.he || d.itemId} ${d.chancePct}% ×${d.qty}`).join(', ')
        : 'אין'}`);
    }
  }
  if (pageHasWheel(view) && req.body?.wheel !== undefined) {
    const wheel = sanitizeWheelEdit(req.body.wheel);
    if (!wheel) return res.status(400).json({ error: 'גלגל המזל צריך 2–12 פלחים' });
    if (JSON.stringify(wheel) !== JSON.stringify(cfg.wheel)) {
      cfg.wheel = wheel;
      details.push(`גלגל מזל: ${wheel.length} פלחים`);
    }
  }
  gameConfigCache = null;
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('config',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(cfg), now()]);
  if (changes.some(c => c.path.startsWith('turnTimer.')))
    await setTurnTimerConfig(sanitizeTurnTimer(root.turnTimer));
  if (changes.some(c => c.path.startsWith('flee.')))
    await setFleeConfig(sanitizeFlee(root.flee));
  if (changes.some(c => c.path.startsWith('lossPenalty.')))
    await setLossPenaltyConfig(sanitizeLossPenalty(root.lossPenalty));
  // Catalog rows edited from the shop page (price/gold/availability/text).
  if (pageHasItems(view) && Array.isArray(req.body?.items)) {
    let touched = 0;
    for (const raw of req.body.items.slice(0, 500)) {
      const edit = sanitizeItemEdit(raw);
      if (!edit) continue;
      const existing = await one('SELECT * FROM shop_items WHERE id=?', [edit.id]);
      if (!existing) continue;
      const next = {
        price: edit.price ?? Number(existing.price || 0),
        gold: edit.gold ?? Number(existing.gold || 0),
        active: edit.active ?? Number(existing.active),
        he: edit.he ?? existing.he,
        description: edit.description ?? existing.description,
      };
      if (next.price === Number(existing.price || 0) && next.gold === Number(existing.gold || 0)
        && next.active === Number(existing.active) && next.he === existing.he
        && next.description === existing.description) continue;
      await run('UPDATE shop_items SET price=?,gold=?,active=?,he=?,description=?,updated_at=? WHERE id=?',
        [next.price, next.gold, next.active, next.he, next.description, now(), edit.id]);
      touched++;
      details.push(`${existing.he}: ${existing.price}←${next.price} כסף, ${existing.gold}←${next.gold} זהב, פעיל=${next.active}`);
    }
    if (touched) invalidateCatalog();
  }
  await adminLog(req, 'page_edit.update', view,
    details.length ? details.join(' · ') : 'ללא שינוי');
  res.json({ ok: true, changed: details.length, ...(await pageEditPayload(view)) });
}));
app.get('/api/admin/moderation', ...panel, wrap(async (_req: any, res: any) => {
  const events = await q('SELECT * FROM moderation_events ORDER BY created_at DESC LIMIT 100');
  res.json({ events, bannedWords: await bannedWords() });
}));
app.put('/api/admin/moderation/words', ...panel, wrap(async (req: any, res: any) => {
  const words = (Array.isArray(req.body.words) ? req.body.words : [])
    .map((w: any) => String(w).trim().slice(0, 60)).filter(Boolean).slice(0, 300);
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('banned_words',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(words), now()]);
  await adminLog(req, 'moderation-words', '', `${words.length} מילים`);
  res.json({ ok: true, bannedWords: words });
}));
app.post('/api/admin/moderation/:id/action', ...panel, wrap(async (req: any, res: any) => {
  const ev = await one('SELECT * FROM moderation_events WHERE id=?', [req.params.id]);
  if (!ev) return res.status(404).json({ error: 'אירוע לא נמצא' });
  const action = String(req.body.action || '');
  if (action === 'mute' || action === 'ban') {
    const target = await one('SELECT * FROM users WHERE id=?', [ev.user_id]);
    if (target && !canManageUser(req.user, target))
      return res.status(403).json({ error: 'אי אפשר להעניש משתמש בדרגה שלך או מעליה' });
  }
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

app.get('/api/admin/news', ...panel, wrap(async (_req: any, res: any) => {
  res.json({ news: (await q('SELECT * FROM news ORDER BY created_at DESC LIMIT 50')).map((n: any) => ({ ...n, body: sanitizeRich(n.body) })) });
}));
app.post('/api/admin/news', ...panel, wrap(async (req: any, res: any) => {
  const title = String(req.body.title || '').normalize('NFC').slice(0, 160).trim();
  const body = sanitizeRich(String(req.body.body || '').slice(0, RICH_MAX));
  if (!title || (!richPlainText(body).trim() && !/<img/i.test(body)))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  const id = uid();
  await run('INSERT INTO news (id,title,body,category,created_at) VALUES (?,?,?,?,?)',
    [id, title, body, sanitizeNewsCategory(req.body.category), now()]);
  await adminLog(req, 'news.create', title, '');
  res.json({ ok: true, id });
}));
app.put('/api/admin/news/:id', ...panel, wrap(async (req: any, res: any) => {
  const title = String(req.body.title || '').normalize('NFC').slice(0, 160).trim();
  const body = sanitizeRich(String(req.body.body || '').slice(0, RICH_MAX));
  if (!title || (!richPlainText(body).trim() && !/<img/i.test(body)))
    return res.status(400).json({ error: 'חסרים כותרת/תוכן' });
  await run('UPDATE news SET title=?, body=?, category=? WHERE id=?',
    [title, body, sanitizeNewsCategory(req.body.category), req.params.id]);
  await adminLog(req, 'news.update', title, '');
  res.json({ ok: true });
}));
app.delete('/api/admin/news/:id', ...moderation, wrap(async (req: any, res: any) => {
  await run('DELETE FROM news_comments WHERE news_id=?', [req.params.id]);
  await run('DELETE FROM news WHERE id=?', [req.params.id]);
  await adminLog(req, 'news.delete', req.params.id, '');
  res.json({ ok: true });
}));
// Client error reporter (silent; feeds the admin debugger, no popup).
const clientErrHits = new Map<string, number[]>();
app.post('/api/debug/client-error', wrap(async (req: any, res: any) => {
  const key = String(req.ip || 'x');
  const hits = (clientErrHits.get(key) || []).filter(t => t > now() - 60000);
  if (hits.length >= 30) return res.json({ ok: true });
  hits.push(now()); clientErrHits.set(key, hits);
  let user: any = null;
  try {
    const s = verifyToken(cookies(req).session || '');
    if (s) user = await one('SELECT id, username FROM users WHERE id=?', [s.sub]);
  } catch {}
  const b = req.body || {};
  await logError({ source: 'client', message: b.message, stack: b.stack,
    endpoint: b.endpoint, method: b.method, status: b.status, page: b.page,
    userId: user?.id || '', username: user?.username || '',
    context: { ua: req.headers['user-agent'], ...(b.context || {}) } });
  res.json({ ok: true });
}));
// Debugger tab data — admin only (critical), managers/moderators blocked.
app.get('/api/admin/debug/errors', auth, adminOnly, wrap(async (req: any, res: any) => {
  const source = ['server', 'client'].includes(String(req.query.source)) ? String(req.query.source) : '';
  const qText = String(req.query.q || '').slice(0, 100);
  const limit = clampInt(req.query.limit, 10, 300, 100);
  let sql = 'SELECT * FROM error_log WHERE 1=1'; const args: any[] = [];
  if (source) { sql += ' AND source=?'; args.push(source); }
  if (qText) { sql += ' AND (message LIKE ? OR endpoint LIKE ? OR username LIKE ?)';
    args.push(`%${qText}%`, `%${qText}%`, `%${qText}%`); }
  const rows = await q(sql + ' ORDER BY created_at DESC LIMIT ?', [...args, limit]);
  const counts = await q(`SELECT source, COUNT(*) AS c FROM error_log
    WHERE created_at>? GROUP BY source`, [now() - 24 * 3600 * 1000]);
  const top = await q(`SELECT fingerprint, message, endpoint, COUNT(*) AS c, MAX(created_at) AS last
    FROM error_log GROUP BY fingerprint, message, endpoint ORDER BY c DESC LIMIT 10`);
  res.json({ rows, counts, top });
}));
app.delete('/api/admin/debug/errors', auth, adminOnly, wrap(async (req: any, res: any) => {
  await run('DELETE FROM error_log');
  await adminLog(req, 'debug.clear', '', '');
  res.json({ ok: true });
}));
app.get('/api/admin/logs', ...panel, wrap(async (req: any, res: any) => {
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


// Security events (CSRF/CORS blocks, rate limits, auth failures, admin
// 403s, scanner probes, denied-response bursts) — admin only (critical),
// like the debugger: rows carry IPs and attempted usernames.
app.get('/api/admin/security/events', auth, adminOnly, wrap(async (req: any, res: any) => {
  const limit = clampInt(req.query.limit, 10, 300, 100);
  const type = String(req.query.type || '').slice(0, 40);
  let rows: any[] | null = null;
  try {
    const dbRows = await q(`SELECT * FROM security_events
      ${type ? 'WHERE type=?' : ''} ORDER BY last_at DESC LIMIT ?`,
      type ? [type, limit] : [limit]);
    rows = dbRows.map((r: any) => ({ id: r.id, type: r.type, severity: r.severity,
      ip: r.ip, method: r.method, path: r.path, origin: r.origin,
      username: r.username, userId: r.user_id, details: r.details,
      userAgent: r.user_agent, hits: Number(r.hits || 1),
      createdAt: Number(r.created_at), lastAt: Number(r.last_at) }));
  } catch { rows = null; } // table not created yet (no events since boot)
  res.json({ rows: rows ?? securityEvents.list(limit, type),
    summary: securityEvents.summary(), persisted: rows !== null,
    allowedOrigins: ALLOWED_ORIGINS });
}));
app.delete('/api/admin/security/events', auth, adminOnly, wrap(async (req: any, res: any) => {
  securityEvents.clear();
  await run('DELETE FROM security_events').catch(() => {});
  await adminLog(req, 'security.clear', '', '');
  res.json({ ok: true });
}));

// ---------- profiles: public view, editing, frames, gifts, follows ----------
app.get('/api/profile/:username', auth, wrap(async (req: any, res: any) => {
  const target = await one('SELECT * FROM users WHERE lower(username)=lower(?)', [req.params.username]);
  if (!target) return res.status(404).json({ error: 'המאמן לא נמצא' });
  res.json(await profilePayload(target, req.user));
}));
app.put('/api/profile', auth, wrap(async (req: any, res: any) => {
  const b = req.body || {}; const u = req.user;
  const displayName = await cleanTrainerName(b.displayName ?? u.trainer_name, u.trainer_name);
  if (displayName.length < 2) return res.status(400).json({ error: 'כינוי תצוגה קצר מדי' });
  const status = (await moderate(u, 'profile', String(b.status ?? u.profile_status ?? '').normalize('NFC').trim().slice(0, 80))).body;
  const bio = (await moderate(u, 'profile', String(b.bio ?? u.bio ?? '').normalize('NFC').trim().slice(0, 400))).body;
  const bg = PROFILE_BGS.includes(b.bg) ? b.bg : (u.profile_bg || 'sky');
  const frame = PROFILE_FRAMES.some(f => f.id === b.frame) ? b.frame : (u.profile_frame || 'classic');
  if (!ownedFrameIds(u).includes(frame))
    return res.status(403).json({ error: 'המסגרת הזו עדיין לא בבעלותך — קנה אותה בזהב' });
  let pic = String(b.picture ?? u.profile_pic ?? '');
  // The client now receives the picture as a URL; sending it back
  // unchanged means "keep the stored image", not a new upload.
  if (pic.startsWith('/api/users/')) pic = u.profile_pic || '';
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
     b.privacyTeam === undefined ? Number(u.privacy_team || 0) : (b.privacyTeam ? 1 : 0),
     b.privacyStats === undefined ? Number(u.privacy_stats || 0) : (b.privacyStats ? 1 : 0),
     featured, u.id]);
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
  const bought = await tx(async () => {
    const fresh = await one('SELECT owned_frames FROM users WHERE id=?', [req.user.id]);
    if (ownedFrameIds(fresh).includes(frame.id)) return 'owned';
    if ((await tryDebitCurrency(req.user.id, 'gold', frame.gold)) === null) return 'funds';
    const owned = [...new Set([...parse(fresh.owned_frames, []), frame.id])];
    await run('UPDATE users SET owned_frames=?, profile_frame=? WHERE id=?', [JSON.stringify(owned), frame.id, req.user.id]);
    return 'ok';
  });
  if (bought === 'owned') return res.status(409).json({ error: 'המסגרת כבר בבעלותך' });
  if (bought === 'funds') return res.status(400).json({ error: `אין מספיק זהב (צריך ${frame.gold})` });
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, gold: fresh.gold, ownedFrames: ownedFrameIds(fresh), profileFrame: fresh.profile_frame });
}));
// ---------- trainer cosmetics (layered dress-up) ----------
app.get('/api/cosmetics', auth, wrap(async (req: any, res: any) => {
  res.json({ ...cosmeticsPayload(req.user, await cosmeticUnlockStats(req.user.id)), snapshot: userImageUrl(req.user.id, 'snapshot', req.user.cosmetic_snapshot || ''), silver: req.user.silver, gold: req.user.gold });
}));
app.post('/api/cosmetics/base', auth, wrap(async (req: any, res: any) => {
  if (!isCosmeticBase(req.body.base))
    return res.status(400).json({ error: 'גוף בסיס לא תקין' });
  const gender = req.user.gender === 'female' || req.user.gender === 'male' ? req.user.gender
    : (isCosmeticBase(req.user.cosmetic_base) ? req.user.cosmetic_base : 'male');
  if (req.body.base !== gender)
    return res.status(403).json({ error: 'שינוי מגדר נעשה בהגדרות הפרופיל בתמורת זהב' });
  await run('UPDATE users SET cosmetic_base=?, gender=? WHERE id=?', [gender, gender, req.user.id]);
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, ...cosmeticsPayload(fresh), snapshot: userImageUrl(fresh.id, 'snapshot', fresh.cosmetic_snapshot || ''), user: publicUser(fresh) });
}));
app.post('/api/cosmetics/buy', auth, wrap(async (req: any, res: any) => {
  const item = cosmeticById(String(req.body.itemId || ''));
  if (!item || item.disabled) return res.status(400).json({ error: 'פריט לבוש לא קיים' });
  const buyGender = req.user.gender === 'female' ? 'female' : 'male';
  if (item.gender && item.gender !== 'both' && item.gender !== buyGender)
    return res.status(403).json({ error: 'הפריט לא מתאים למגדר שלך' });
  if (ownedCosmeticIds(req.user).includes(item.id))
    return res.status(409).json({ error: 'הפריט כבר בארון שלך' });
  // Set-piece override (magazine purchase) wins over item rules.
  let piece: any = null;
  if (req.body.setId) {
    const set = cosmeticSetById(String(req.body.setId));
    piece = set?.pieces?.[item.slot] || null;
    if (!set || set.disabled || !piece || ![piece.male, piece.female].includes(item.id))
      return res.status(400).json({ error: 'הפריט לא שייך לסט הזה' });
  }
  const obtain = cosmeticObtain(item, piece, await cosmeticUnlockStats(req.user.id));
  if (!obtain.wardrobeBuyable)
    return res.status(403).json({ error: obtain.lockedReason || 'הפריט עדיין נעול', obtain });
  if (Number(req.user.silver) < obtain.silver)
    return res.status(400).json({ error: `אין מספיק Silver (צריך ${obtain.silver})` });
  if (Number(req.user.gold) < obtain.gold)
    return res.status(400).json({ error: `אין מספיק זהב (צריך ${obtain.gold})` });
  const bought = await tx(async () => {
    const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
    if (ownedCosmeticIds(fresh).includes(item.id)) return 'owned';
    // Both currencies debit conditionally in one statement: either the
    // full price is charged once, or nothing is.
    const rows = await run(
      `UPDATE users SET silver=silver-?, gold=gold-?
       WHERE id=? AND silver>=? AND gold>=? RETURNING silver, gold`,
      [obtain.silver, obtain.gold, req.user.id, obtain.silver, obtain.gold]);
    if (!rows?.length) return 'funds';
    const owned = [...ownedCosmeticIds(fresh), item.id];
    const equipped = { ...equippedCosmetics(fresh), [item.slot]: item.id };
    await run('UPDATE users SET owned_cosmetics=?, equipped_cosmetics=? WHERE id=?',
      [JSON.stringify(owned), JSON.stringify(equipped), req.user.id]);
    return 'ok';
  });
  if (bought === 'owned') return res.status(409).json({ error: 'הפריט כבר בארון שלך' });
  if (bought === 'funds') return res.status(400).json({ error: 'אין מספיק מטבעות' });
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, ...cosmeticsPayload(fresh, await cosmeticUnlockStats(fresh.id)), snapshot: userImageUrl(fresh.id, 'snapshot', fresh.cosmetic_snapshot || ''), silver: fresh.silver, gold: fresh.gold, user: publicUser(fresh) });
}));
app.post('/api/cosmetics/equip', auth, wrap(async (req: any, res: any) => {
  const slot = String(req.body.slot || '');
  const itemId = req.body.itemId ? String(req.body.itemId) : '';
  const equipped: any = { ...equippedCosmetics(req.user) };
  if (!itemId) {
    delete equipped[slot];
  } else {
    const item = cosmeticById(itemId);
    if (!item || item.disabled || item.slot !== slot)
      return res.status(400).json({ error: 'פריט לא מתאים למשבצת' });
    if (!ownedCosmeticIds(req.user).includes(item.id))
      return res.status(403).json({ error: 'הפריט עדיין לא בארון שלך' });
    const eqGender = req.user.gender === 'female' ? 'female' : 'male';
    if (item.gender && item.gender !== 'both' && item.gender !== eqGender)
      return res.status(403).json({ error: 'הפריט לא מתאים למגדר שלך' });
    equipped[slot] = item.id;
  }
  await run('UPDATE users SET equipped_cosmetics=? WHERE id=?', [JSON.stringify(equipped), req.user.id]);
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  // Slim response (audit N17): the client already holds the catalog;
  // re-sending ~1.5MB per equip made wearing a set take seconds.
  const full = cosmeticsPayload(fresh);
  res.json({ ok: true, equipped: full.equipped, owned: full.owned,
    bonuses: full.bonuses, capPct: full.capPct, base: full.base,
    gender: full.gender, snapshot: userImageUrl(fresh.id, 'snapshot', fresh.cosmetic_snapshot || ''),
    user: publicUser(fresh) });
}));
app.post('/api/cosmetics/snapshot', auth, wrap(async (req: any, res: any) => {
  const img = String(req.body?.image || '');
  if (!/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 600000)
    return res.status(400).json({ error: 'תמונת דמות לא תקינה' });
  await run('UPDATE users SET cosmetic_snapshot=? WHERE id=?', [img, req.user.id]);
  res.json({ ok: true });
}));


// ---------- new-player tutorial ----------
app.post('/api/tutorial/step', auth, wrap(async (req: any, res: any) => {
  const step = clampTutorialStep(req.body?.step);
  await run('UPDATE users SET tutorial_step=? WHERE id=?', [step, req.user.id]);
  res.json({ ok: true, step });
}));
app.post('/api/tutorial/complete', auth, wrap(async (req: any, res: any) => {
  const skipped = !!req.body?.skipped;
  const reward = await tx(async () => {
    const u = await one('SELECT tutorial_reward FROM users WHERE id=?', [req.user.id]);
    const grant = canClaimReward(u, skipped);
    if (!grant) {
      await run('UPDATE users SET tutorial_done=1, tutorial_step=0 WHERE id=?', [req.user.id]);
      return null;
    }
    // Conditional claim: exactly one parallel completion can flip
    // tutorial_reward 0->1 and collect; the rest get reward=null.
    const rows = await run(
      `UPDATE users SET tutorial_done=1, tutorial_step=0, tutorial_reward=1
       WHERE id=? AND COALESCE(tutorial_reward,0)=0 RETURNING id`, [req.user.id]);
    if (!rows?.length) return null;
    await addCurrency(req.user.id, 'silver', TUTORIAL_REWARD.silver);
    await giveItem(req.user.id, TUTORIAL_REWARD.itemId, TUTORIAL_REWARD.itemQty);
    return TUTORIAL_REWARD;
  });
  res.json({ ok: true, skipped, reward });
}));
app.post('/api/tutorial/reopen', auth, wrap(async (req: any, res: any) => {
  await run('UPDATE users SET tutorial_done=0, tutorial_step=0 WHERE id=?', [req.user.id]);
  res.json({ ok: true });
}));
// One free starters-banner ticket, once ever, so the tutorial summon is
// a real pull through the normal summon flow (no economy bypass beyond it).
app.post('/api/tutorial/free-summon', auth, wrap(async (req: any, res: any) => {
  const claimed = await tx(async () => {
    const rows = await run(
      'UPDATE users SET tutorial_free_summon=1 WHERE id=? AND tutorial_free_summon=0 RETURNING id',
      [req.user.id]);
    if (!rows?.length) return false;
    await run(`INSERT INTO summon_tickets (user_id,banner_id,qty) VALUES (?,?,1)
      ON CONFLICT(user_id,banner_id) DO UPDATE SET qty = summon_tickets.qty + 1`,
      [req.user.id, TUTORIAL_FREE_SUMMON_BANNER]);
    return true;
  });
  if (!claimed) return res.status(400).json({ error: 'הזימון החינם כבר נוצל' });
  res.json({ ok: true, bannerId: TUTORIAL_FREE_SUMMON_BANNER });
}));

// ---------- summoning endpoints ----------
async function summonPayload(user: any) {
  const [banners, all, items, ticketRows, pityRows, historyRows] = await Promise.all([
    loadSummonBanners(), loadAllSpecies(), getItems(),
    q('SELECT banner_id, qty FROM summon_tickets WHERE user_id=?', [user.id]).catch(() => []),
    q('SELECT banner_id, count, guaranteed_featured FROM summon_pity WHERE user_id=?', [user.id]).catch(() => []),
    q('SELECT * FROM summon_history WHERE user_id=? ORDER BY created_at DESC LIMIT 30', [user.id]).catch(() => []),
  ]);
  const byId = new Map(all.map((sp: any) => [Number(sp.id), sp]));
  const tickets = Object.fromEntries(ticketRows.map((r: any) => [r.banner_id, Math.max(0, Number(r.qty || 0))]));
  const pity = Object.fromEntries(pityRows.map((r: any) => [r.banner_id,
    { count: Math.max(0, Number(r.count || 0)), guaranteedFeatured: !!Number(r.guaranteed_featured) }]));
  const titleOf = (id: string) => banners.find(b => b.id === id)?.title || id;
  const pub = banners.filter(b => bannerActive(b, now())).map(rawB => {
    const poolIds = rawB.kind === 'pokemon' ? summonPoolIds(rawB, all) : [];
    const featuredIds = resolveFeaturedIds(rawB, poolIds, now());
    // Desc text must name the CURRENT featured set, not a stale manual
    // list from a previous rotation (audit N9).
    const featuredNames = featuredIds.map(id => byId.get(id)?.name)
      .filter(Boolean).map((n: string) => n.replace(/-/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase()));
    const desc = featuredNames.length && /Rate-Up/.test(rawB.desc || '')
      ? String(rawB.desc).replace(/Rate-Up[^.]*/,
          `Rate-Up ל־${featuredNames.join(', ')}`)
      : rawB.desc;
    const b = { ...rawB, desc, featuredSpeciesIds: featuredIds };
    const weightTotal = b.itemRewards.reduce((sum, r) => sum + r.weight, 0) || 1;
    return {
      ...b, ticketItemId: ticketItemId(b.id),
      ticketSprite: b.ticketIconUrl || summonTicketSprite,
      featuredInfo: { mode: b.featuredMode, count: b.featuredCount,
        nextRotationAt: b.featuredMode === 'weekly' ? summonWeekEndsAt(now()) : 0 },
      odds: normalizedOdds(b), tickets: tickets[b.id] || 0,
      pity: { count: pity[b.id]?.count || 0, every: b.pityEvery, tier: b.pityTier,
        guaranteedFeatured: !!pity[b.id]?.guaranteedFeatured },
      pool: poolIds.map(id => { const sp = byId.get(id); return sp ? {
        speciesId: id, name: sp.name, hebrew: sp.hebrew, types: sp.types,
        artwork: sp.artwork || artworkUrl(id), sprite: sp.sprite || spriteUrl(id),
        legendary: !!sp.legendary, mythical: !!sp.mythical,
        featured: b.featuredSpeciesIds.includes(id),
      } : null; }).filter(Boolean),
      itemRewards: b.itemRewards.map(r => ({ ...r,
        he: items[r.itemId]?.he || r.itemId, en: items[r.itemId]?.en || r.itemId,
        sprite: items[r.itemId]?.sprite || '',
        chancePct: Math.round((r.weight / weightTotal) * 10000) / 100 })),
    };
  });
  const history = historyRows.map((h: any) => {
    const sp = byId.get(Number(h.species_id));
    return { id: h.id, bannerId: h.banner_id, bannerTitle: titleOf(h.banner_id),
      kind: h.kind, speciesId: Number(h.species_id || 0),
      name: sp?.name || '', hebrew: sp?.hebrew || '',
      artwork: sp?.artwork || (h.species_id ? artworkUrl(Number(h.species_id)) : ''),
      itemId: h.item_id || '', itemHe: items[h.item_id]?.he || h.item_id || '',
      itemSprite: items[h.item_id]?.sprite || '', qty: Number(h.qty || 1),
      tier: h.tier, ivPercent: Number(h.iv_percent || 0),
      shiny: !!Number(h.shiny), createdAt: Number(h.created_at) };
  });
  return { banners: pub, history, trainerName: user.trainer_name || user.username || '',
    gold: Number(user.gold || 0), silver: Number(user.silver || 0) };
}
app.get('/api/summon', auth, wrap(async (req: any, res: any) => {
  res.json(await summonPayload(req.user));
}));
app.post('/api/summon/pull', auth, wrap(async (req: any, res: any) => {
  const bannerId = String(req.body?.bannerId || '');
  const count = Math.round(Number(req.body?.count) || 0);
  const rawBanner = (await loadSummonBanners()).find(b => b.id === bannerId);
  if (!rawBanner || !bannerActive(rawBanner, now()))
    return res.status(404).json({ error: 'הבאנר לא פעיל כרגע' });
  const allowedCounts = (rawBanner.pullButtons || []).filter(x => x.enabled).map(x => x.count);
  if (!count || !(allowedCounts.length ? allowedCounts : [1, 10]).includes(count))
    return res.status(400).json({ error: 'כמות זימון לא מוגדרת בבאנר הזה' });
  const all = await loadAllSpecies();
  const byId = new Map(all.map((sp: any) => [Number(sp.id), sp]));
  const poolIds = rawBanner.kind === 'pokemon' ? summonPoolIds(rawBanner, all) : [];
  const banner = { ...rawBanner,
    featuredSpeciesIds: resolveFeaturedIds(rawBanner, poolIds, now()) };
  if (banner.kind === 'pokemon' && !poolIds.length)
    return res.status(400).json({ error: 'מאגר הבאנר ריק — פנה לאדמין' });
  if (banner.kind !== 'pokemon' && !banner.itemRewards.length)
    return res.status(400).json({ error: 'מאגר הפריטים של הבאנר ריק — פנה לאדמין' });
  // Room for every pull up front: a x10 never half-grants.
  if (banner.kind === 'pokemon') {
    const room = await receiveRoom(req.user);
    const free = room.isAdmin ? Infinity
      : Math.max(0, 6 - room.teamCount) + Math.max(0, room.pcCapacity - room.pcUsed);
    if (free < count)
      return res.status(400).json({ error:
        `אין מקום ל־${count} פוקימונים: פנויים ${free} מקומות בצוות וב־PC (${room.pcUsed}/${room.pcCapacity}) — הרחב את ה־PC בחנות או שחרר פוקימון` });
  }
  const ownedBefore = new Set((await q(
    'SELECT DISTINCT species_id FROM pokemon_instances WHERE user_id=?', [req.user.id]))
    .map((r: any) => Number(r.species_id)));
  const items = await getItems();
  let outcome: any = null;
  try {
    outcome = await tx(async () => {
      const tRow = await one('SELECT qty FROM summon_tickets WHERE user_id=? AND banner_id=?',
        [req.user.id, banner.id]);
      const taken = await run(
        `UPDATE summon_tickets SET qty=qty-?
         WHERE user_id=? AND banner_id=? AND qty>=? RETURNING qty`,
        [count, req.user.id, banner.id, count]);
      if (!taken?.length)
        throw Object.assign(new Error(
          `אין מספיק כרטיסי זימון לבאנר "${banner.title}" (יש ${Number(tRow?.qty || 0)}, צריך ${count})`),
          { status: 400 });
      const tAfter = { qty: Number(taken[0].qty) };
      const pRow = await one('SELECT count, guaranteed_featured FROM summon_pity WHERE user_id=? AND banner_id=?',
        [req.user.id, banner.id]);
      let pityCount = Math.max(0, Number(pRow?.count || 0));
      const results: any[] = [];
      const seenInBatch = new Set<number>();
      let tenMet = false;
      for (let i = 0; i < count; i++) {
        let minTier: SummonTier | undefined =
          pityDue(banner, pityCount) ? banner.pityTier : undefined;
        if (count >= 10 && i === count - 1 && !tenMet)
          minTier = minTier ? maxTier(minTier, banner.tenGuaranteeTier) : banner.tenGuaranteeTier;
        if (banner.kind === 'pokemon') {
          const roll = rollPokemon(banner, poolIds, Math.random, minTier)!;
          const sp = byId.get(roll.speciesId);
          const created = await createInstance(req.user.id, roll.speciesId, banner.level,
            { ivs: roll.ivs, shiny: roll.shiny, happiness: 90, origin: 'summon' });
          const pub = created!.pub;
          const isNew = !ownedBefore.has(roll.speciesId) && !seenInBatch.has(roll.speciesId);
          seenInBatch.add(roll.speciesId);
          results.push({ kind: 'pokemon', instanceId: pub.id, speciesId: roll.speciesId,
            name: sp?.name || pub.name, hebrew: sp?.hebrew || '', types: sp?.types || pub.types,
            artwork: sp?.artwork || artworkUrl(roll.speciesId), sprite: pub.sprite,
            level: pub.level, location: pub.location, tier: roll.tier,
            ivPercent: pub.ivPercent, ivGrade: pub.ivGrade, shiny: roll.shiny,
            featured: roll.featured, isNew,
            legendary: !!sp?.legendary, mythical: !!sp?.mythical });
          await run(`INSERT INTO summon_history (id,user_id,banner_id,kind,species_id,item_id,qty,tier,iv_percent,shiny,created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
            [uid(), req.user.id, banner.id, 'pokemon', roll.speciesId, '', 1,
             roll.tier, pub.ivPercent, roll.shiny ? 1 : 0, now()]);
          pityCount = pityAfter(banner, pityCount, roll.tier);
          if (tierAtLeast(roll.tier, banner.tenGuaranteeTier)) tenMet = true;
        } else {
          const reward = rollItemReward(banner, Math.random);
          if (!reward || !items[reward.itemId])
            throw Object.assign(new Error('פריט הבאנר לא קיים בקטלוג — פנה לאדמין'), { status: 400 });
          // A pity/ten guarantee on an item banner upgrades the shown
          // tier only when the rolled reward already meets it; item
          // weights stay authoritative.
          await giveItem(req.user.id, reward.itemId, reward.qty);
          results.push({ kind: 'item', itemId: reward.itemId, qty: reward.qty,
            he: items[reward.itemId].he, en: items[reward.itemId].en,
            sprite: items[reward.itemId].sprite || '', tier: reward.tier,
            ivPercent: 0, shiny: false, featured: false, isNew: false });
          await run(`INSERT INTO summon_history (id,user_id,banner_id,kind,species_id,item_id,qty,tier,iv_percent,shiny,created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
            [uid(), req.user.id, banner.id, 'item', 0, reward.itemId, reward.qty,
             reward.tier, 0, 0, now()]);
          pityCount = pityAfter(banner, pityCount, reward.tier);
          if (tierAtLeast(reward.tier, banner.tenGuaranteeTier)) tenMet = true;
        }
      }
      await run(`INSERT INTO summon_pity (user_id,banner_id,count,guaranteed_featured) VALUES (?,?,?,0)
        ON CONFLICT(user_id,banner_id) DO UPDATE SET count=excluded.count`,
        [req.user.id, banner.id, pityCount]);
      return { results, tickets: Number(tAfter?.qty || 0), pityCount };
    });
  } catch (e: any) {
    if (e?.status === 400) return res.status(400).json({ error: e.message });
    throw e;
  }
  const fresh = await one('SELECT gold, silver FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, bannerId: banner.id, results: outcome.results,
    tickets: outcome.tickets, pity: { count: outcome.pityCount, every: banner.pityEvery, tier: banner.pityTier },
    gold: Number(fresh?.gold || 0), silver: Number(fresh?.silver || 0) });
}));
app.post('/api/summon/buy-ticket', auth, wrap(async (req: any, res: any) => {
  const bannerId = String(req.body?.bannerId || '');
  const qty = Math.max(1, Math.min(100, Math.round(Number(req.body?.qty) || 1)));
  const currency = req.body?.currency === 'silver' ? 'silver' : 'gold';
  const banner = (await loadSummonBanners()).find(b => b.id === bannerId);
  if (!banner || !bannerActive(banner, now()))
    return res.status(404).json({ error: 'הבאנר לא פעיל כרגע' });
  const price = currency === 'gold' ? banner.ticketGoldPrice : banner.ticketSilverPrice;
  if (!(price > 0))
    return res.status(400).json({ error: currency === 'gold'
      ? 'כרטיסי הבאנר הזה לא נמכרים בזהב' : 'כרטיסי הבאנר הזה לא נמכרים בכסף' });
  const total = price * qty;
  const curHe = currency === 'gold' ? 'זהב' : 'כסף';
  try {
    await tx(async () => {
      if ((await tryDebitCurrency(req.user.id, currency, total)) === null)
        throw Object.assign(new Error(`אין מספיק ${curHe} (צריך ${total})`), { status: 400 });
      await grantSummonTickets(req.user.id, banner.id, qty);
    });
  } catch (e: any) {
    if (e?.status === 400) return res.status(400).json({ error: e.message });
    throw e;
  }
  const [fresh, tRow] = await Promise.all([
    one('SELECT gold, silver FROM users WHERE id=?', [req.user.id]),
    one('SELECT qty FROM summon_tickets WHERE user_id=? AND banner_id=?', [req.user.id, banner.id]),
  ]);
  res.json({ ok: true, bannerId: banner.id, tickets: Number(tRow?.qty || 0),
    gold: Number(fresh?.gold || 0), silver: Number(fresh?.silver || 0) });
}));
// Banner editor (admin critical only — managers/moderators get 403).
app.get('/api/admin/summon/banners', ...admin, wrap(async (_req: any, res: any) => {
  res.json({ banners: await loadSummonBanners(), defaults: DEFAULT_BANNERS });
}));
app.put('/api/admin/summon/banners', ...admin, wrap(async (req: any, res: any) => {
  if (req.body?.reset) {
    await run("DELETE FROM game_settings WHERE key='summon_overrides'");
    await adminLog(req, 'summon.banners.reset', 'summon', 'אופס לברירות המחדל');
    return res.json({ ok: true, banners: await loadSummonBanners(), defaults: DEFAULT_BANNERS });
  }
  if (!Array.isArray(req.body?.banners))
    return res.status(400).json({ error: 'רשימת באנרים לא תקינה' });
  const banners = sanitizeBanners(req.body.banners);
  // Item rewards must reference real catalog items.
  const items = await getItems();
  for (const b of banners) for (const r of b.itemRewards)
    if (!items[r.itemId])
      return res.status(400).json({ error: `הפריט ${r.itemId} בבאנר "${b.title}" לא קיים בקטלוג` });
  await saveSummonBanners(banners);
  await adminLog(req, 'summon.banners.update', 'summon',
    banners.map(b => `${b.id}${b.published ? '' : ' (מוסתר)'}`).join(', '));
  res.json({ ok: true, banners, defaults: DEFAULT_BANNERS });
}));

// Field trainer bots editor (admin critical only).
app.get('/api/admin/field-trainers', ...admin, wrap(async (_req: any, res: any) => {
  const cfg = await gameConfig();
  const species = (await getSpeciesIndex()).all.map((sp: any) => ({ id: sp.id, name: sp.name, hebrew: sp.hebrew || '', sprite: sp.sprite, legendary: !!sp.legendary, mythical: !!sp.mythical }));
  res.json({ fieldTrainers: sanitizeFieldTrainers(cfg.fieldTrainers), defaults: DEFAULT_FIELD_TRAINERS, species,
    banners: (await loadSummonBanners()).map((b: any) => ({ id: b.id, title: b.title })) });
}));
app.put('/api/admin/field-trainers', ...admin, wrap(async (req: any, res: any) => {
  const cfg = await gameConfig();
  cfg.fieldTrainers = req.body?.reset ? structuredClone(DEFAULT_FIELD_TRAINERS)
    : sanitizeFieldTrainers(req.body?.fieldTrainers);
  // Team species must exist.
  const known = new Set((await getSpeciesIndex()).all.map((sp: any) => Number(sp.id)));
  for (const b of cfg.fieldTrainers.bots)
    for (const sid of b.teamSpeciesIds)
      if (!known.has(sid)) return res.status(400).json({ error: `מין ${sid} בבוט "${b.name}" לא קיים` });
  gameConfigCache = null;
  await run(`INSERT INTO game_settings (key,value,updated_at) VALUES ('config',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    [JSON.stringify(cfg), now()]);
  await adminLog(req, 'field_trainers.update', 'field-trainers',
    `סיכוי=${cfg.fieldTrainers.encounterChancePct}% ג׳וקר=${cfg.fieldTrainers.jokerChancePct}% הפסד=${cfg.fieldTrainers.lossSilverPct}% בוטים=${cfg.fieldTrainers.bots.map((b: any) => b.id).join(',')}`);
  res.json({ ok: true, fieldTrainers: cfg.fieldTrainers, defaults: DEFAULT_FIELD_TRAINERS });
}));

app.post('/api/profile/:id/gift', auth, wrap(async (req: any, res: any) => {
  // Round 4: profile gifts go through the taxed transfer path.
  const r: any = await doTransfer(req.user, String(req.params.id),
    req.body.currency, req.body.amount, req.body.message);
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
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
    await notify(target.id, `👀 ${req.user.trainer_name} התחיל לעקוב אחריך`, 'events');
  }
  res.json(await profilePayload(target, req.user));
}));

app.post('/api/profile/avatar', auth, wrap(async (req: any, res: any) => {
  const character = (await getCharacters()).find(c => c.id === req.body.characterId && c.active);
  if (!character) return res.status(400).json({ error: 'דמות לא זמינה' });
  await run('UPDATE users SET trainer_avatar=? WHERE id=?', [character.id, req.user.id]);
  res.json({ ok: true, avatar: character.id });
}));


// ---------- round 2: onboarding, achievements, settings, guide, bugs ----------
// Real progress metrics derived from account data (never client-reported).
async function userMetrics(u: any): Promise<Record<string, number>> {
  const stats = parse(u.stats, {});
  const [battles, poke, chat, forum, followers, marketSales, gifts] = await Promise.all([
    one(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN result='won' THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN result='caught' THEN 1 ELSE 0 END) AS caught
      FROM battle_history WHERE user_id=?`, [u.id]),
    one(`SELECT COUNT(*) AS total, COUNT(DISTINCT species_id) AS dex,
      SUM(CASE WHEN shiny=1 THEN 1 ELSE 0 END) AS shiny,
      SUM(CASE WHEN location='team' THEN 1 ELSE 0 END) AS team
      FROM pokemon_instances WHERE user_id=?`, [u.id]),
    one('SELECT COUNT(*) AS c FROM chat_messages WHERE user_id=?', [u.id]),
    one(`SELECT (SELECT COUNT(*) FROM forum_threads WHERE user_id=?)
      + (SELECT COUNT(*) FROM forum_posts WHERE user_id=?) AS c`, [u.id, u.id]),
    one('SELECT COUNT(*) AS c FROM follows WHERE following_id=?', [u.id]),
    one("SELECT COUNT(*) AS c FROM market_listings WHERE seller_id=? AND status='sold'", [u.id]),
    one('SELECT COUNT(*) AS c FROM gift_log WHERE from_user=?', [u.id]),
  ]);
  const farmPlots = await one("SELECT COUNT(*) AS c FROM farm_plots WHERE user_id=? AND crop<>''", [u.id]).catch(() => null);
  const n = (v: any) => Number(v || 0);
  return {
    teamSize: n(poke?.team), battles: n(battles?.total),
    wins: n(battles?.wins),
    catches: n(battles?.caught), // battle_history is the single source
    purchases: n(stats.purchases), trades: n(stats.trades),
    purchasesOrTrades: Math.max(n(stats.purchases), n(stats.trades)),
    heals: n(stats.heals), badges: parse(u.badges, []).length,
    chat: n(chat?.c), forum: n(forum?.c), social: n(chat?.c) + n(forum?.c),
    farmPlants: Math.max(n(stats.farmPlants), n(farmPlots?.c)),
    harvests: n(stats.harvests), flights: n(stats.flights),
    dailyClaims: u.daily_last ? 1 : 0, dailyStreak: n(u.daily_streak),
    shiny: n(poke?.shiny), dex: n(poke?.dex), totalPokemon: n(poke?.total),
    silver: n(u.silver), gold: n(u.gold), level: n(u.level),
    pvpWins: n(stats.pvpWins), evolutions: n(stats.evolutions), pets: n(stats.pets),
    followers: n(followers?.c), marketSales: n(marketSales?.c), giftsSent: n(gifts?.c),
  };
}
async function onboardingState(u: any) {
  const [metrics, claims] = await Promise.all([
    userMetrics(u),
    q('SELECT step_id FROM onboarding_claims WHERE user_id=?', [u.id]).catch(() => []),
  ]);
  const claimed = new Set(claims.map((c: any) => c.step_id));
  const steps = ONBOARDING.map(st => ({
    ...st, progress: Math.min(1, metrics[st.metric] || 0), goal: 1,
    done: (metrics[st.metric] || 0) >= 1, claimed: claimed.has(st.id),
  }));
  return { steps, doneCount: steps.filter(s => s.done).length,
    claimedCount: steps.filter(s => s.claimed).length, total: steps.length };
}
app.get('/api/onboarding', auth, wrap(async (req: any, res: any) => {
  res.json(await onboardingState(req.user));
}));
app.post('/api/onboarding/:id/claim', auth, wrap(async (req: any, res: any) => {
  const step = ONBOARDING.find(s => s.id === req.params.id);
  if (!step) return res.status(404).json({ error: 'שלב לא מוכר' });
  const state = await onboardingState(req.user);
  const cur = state.steps.find(s => s.id === step.id)!;
  if (!cur.done) return res.status(400).json({ error: 'השלב עדיין לא הושלם' });
  if (cur.claimed) return res.status(409).json({ error: 'הפרס כבר נאסף' });
  try {
    await tx(async () => {
      await run('INSERT INTO onboarding_claims (user_id,step_id,claimed_at) VALUES (?,?,?)',
        [req.user.id, step.id, now()]);
      if (step.silver) await addCurrency(req.user.id, 'silver', step.silver);
      if (step.gold) await addCurrency(req.user.id, 'gold', step.gold);
    });
  } catch (e: any) {
    if (/unique|duplicate|constraint/i.test(String(e?.message || e)))
      return res.status(409).json({ error: 'הפרס כבר נאסף' });
    throw e;
  }
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, silver: step.silver, gold: step.gold,
    onboarding: await onboardingState(fresh), user: publicUser(fresh) });
}));

async function achievementsState(u: any) {
  const [metrics, claims, grants] = await Promise.all([
    userMetrics(u),
    q('SELECT achievement_id, claimed_at FROM achievement_claims WHERE user_id=?', [u.id]).catch(() => []),
    q('SELECT achievement_id FROM achievement_grants WHERE user_id=?', [u.id]).catch(() => []),
  ]);
  const claimed = new Map(claims.map((c: any) => [c.achievement_id, Number(c.claimed_at)]));
  const granted = new Set(grants.map((g: any) => g.achievement_id));
  return ACHIEVEMENTS.map(a => {
    const raw = metrics[a.metric] || 0;
    const done = raw >= a.goal || granted.has(a.id);
    return { ...a, progress: done ? a.goal : Math.min(raw, a.goal),
      done, claimed: claimed.has(a.id), claimedAt: claimed.get(a.id) || 0,
      granted: granted.has(a.id), equipped: (u.title || '') === a.title && claimed.has(a.id) };
  });
}
app.get('/api/achievements', auth, wrap(async (req: any, res: any) => {
  const list = await achievementsState(req.user);
  res.json({ achievements: list, title: req.user.title || '',
    claimedCount: list.filter(a => a.claimed).length,
    readyCount: list.filter(a => a.done && !a.claimed).length, total: list.length });
}));
app.post('/api/achievements/:id/claim', auth, wrap(async (req: any, res: any) => {
  const ach = achievementById(req.params.id);
  if (!ach) return res.status(404).json({ error: 'הישג לא מוכר' });
  const cur = (await achievementsState(req.user)).find(a => a.id === ach.id)!;
  if (!cur.done) return res.status(400).json({ error: 'ההישג עדיין לא הושלם' });
  if (cur.claimed) return res.status(409).json({ error: 'הפרס כבר נאסף' });
  try {
    await tx(async () => {
      await run('INSERT INTO achievement_claims (user_id,achievement_id,claimed_at) VALUES (?,?,?)',
        [req.user.id, ach.id, now()]);
      if (ach.silver) await addCurrency(req.user.id, 'silver', ach.silver);
      if (ach.gold) await addCurrency(req.user.id, 'gold', ach.gold);
    });
  } catch (e: any) {
    if (/unique|duplicate|constraint/i.test(String(e?.message || e)))
      return res.status(409).json({ error: 'הפרס כבר נאסף' });
    throw e;
  }
  await notify(req.user.id, `🏆 השלמת את ההישג "${ach.he}" ופתחת את התואר "${ach.title}"!`, 'achievements');
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, silver: ach.silver, gold: ach.gold, title: ach.title,
    achievements: await achievementsState(fresh), user: publicUser(fresh) });
}));
app.post('/api/achievements/title', auth, wrap(async (req: any, res: any) => {
  const title = String(req.body.title || '');
  if (title) {
    const list = await achievementsState(req.user);
    if (!list.some(a => a.title === title && a.claimed))
      return res.status(403).json({ error: 'התואר הזה עדיין לא פתוח — השלם ואסוף את ההישג' });
  }
  await run('UPDATE users SET title=? WHERE id=?', [title, req.user.id]);
  res.json({ ok: true, title });
}));

// ---------- bug reports ----------
app.post('/api/bugs', auth, wrap(async (req: any, res: any) => {
  const category = BUG_CATEGORIES.some(c => c.id === req.body.category) ? req.body.category : 'other';
  const body = String(req.body.body || '').normalize('NFC').trim().slice(0, 2000);
  const page = String(req.body.page || '').slice(0, 60);
  if (body.length < 5) return res.status(400).json({ error: 'תאר את הבאג בכמה מילים (לפחות 5 תווים)' });
  const recent = await one('SELECT COUNT(*) AS c FROM bug_reports WHERE user_id=? AND created_at>?',
    [req.user.id, now() - 3600 * 1000]).catch(() => null);
  if (Number(recent?.c || 0) >= 10)
    return res.status(429).json({ error: 'שלחת הרבה דיווחים בשעה האחרונה — נסה שוב מאוחר יותר' });
  const id = uid();
  await run(`INSERT INTO bug_reports (id,user_id,username,category,body,page,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?,'open',?,?)`,
    [id, req.user.id, req.user.trainer_name, category, body, page, now(), now()]);
  // Alert admins (system kind; preference still applies).
  const admins = await q("SELECT id FROM users WHERE is_admin=1 OR role='manager'").catch(() => []);
  for (const a of admins) if (a.id !== req.user.id)
    await notify(a.id, `🐞 דיווח באג חדש מ־${req.user.trainer_name}: ${body.slice(0, 80)}`, 'system');
  res.json({ ok: true, id });
}));
app.get('/api/bugs/mine', auth, wrap(async (req: any, res: any) => {
  const reports = await q('SELECT * FROM bug_reports WHERE user_id=? ORDER BY created_at DESC LIMIT 30', [req.user.id]);
  res.json({ reports, categories: BUG_CATEGORIES, statuses: BUG_STATUSES });
}));
app.get('/api/admin/bugs', ...panel, wrap(async (req: any, res: any) => {
  const status = String(req.query.status || '');
  const reports = BUG_STATUSES.some(s => s.id === status)
    ? await q('SELECT * FROM bug_reports WHERE status=? ORDER BY created_at DESC LIMIT 100', [status])
    : await q('SELECT * FROM bug_reports ORDER BY CASE status WHEN \'open\' THEN 0 WHEN \'in_progress\' THEN 1 ELSE 2 END, created_at DESC LIMIT 100');
  const counts = await q('SELECT status, COUNT(*) AS c FROM bug_reports GROUP BY status').catch(() => []);
  res.json({ reports, categories: BUG_CATEGORIES, statuses: BUG_STATUSES,
    counts: Object.fromEntries(counts.map((r: any) => [r.status, Number(r.c)])) });
}));
app.put('/api/admin/bugs/:id', ...panel, wrap(async (req: any, res: any) => {
  const report = await one('SELECT * FROM bug_reports WHERE id=?', [req.params.id]);
  if (!report) return res.status(404).json({ error: 'הדיווח לא נמצא' });
  const status = BUG_STATUSES.some(s => s.id === req.body.status) ? req.body.status : report.status;
  const note = String(req.body.adminNote ?? report.admin_note ?? '').slice(0, 500);
  await run('UPDATE bug_reports SET status=?, admin_note=?, updated_at=? WHERE id=?',
    [status, note, now(), report.id]);
  if (status !== report.status || note !== (report.admin_note || '')) {
    const he = BUG_STATUSES.find(s => s.id === status)?.he || status;
    await notify(report.user_id,
      `🐞 הדיווח שלך עודכן לסטטוס "${he}"${note ? `: ${note}` : ''}`, 'system');
  }
  await adminLog(req, 'bug.update', report.username, `${status} · ${String(report.body).slice(0, 80)}`);
  res.json({ ok: true });
}));
app.delete('/api/admin/bugs/:id', ...panel, wrap(async (req: any, res: any) => {
  await run('DELETE FROM bug_reports WHERE id=?', [req.params.id]);
  await adminLog(req, 'bug.delete', req.params.id, '');
  res.json({ ok: true });
}));
// Admin: grant (unlock) or reset achievements for a user.
app.get('/api/admin/achievements', ...panel, wrap(async (req: any, res: any) => {
  const username = String(req.query.username || '');
  let userState: any = null;
  if (username) {
    const target = await one('SELECT * FROM users WHERE lower(username)=lower(?)', [username]);
    if (target) userState = { user: publicUser(target), achievements: await achievementsState(target) };
  }
  res.json({ achievements: ACHIEVEMENTS, userState });
}));
app.post('/api/admin/achievements/action', ...panel, wrap(async (req: any, res: any) => {
  const target = await one('SELECT * FROM users WHERE lower(username)=lower(?)', [String(req.body.username || '')]);
  if (!target) return res.status(404).json({ error: 'המשתמש לא נמצא' });
  const ach = achievementById(String(req.body.achievementId || ''));
  const action = String(req.body.action || '');
  if (action === 'reset-all') {
    await run('DELETE FROM achievement_claims WHERE user_id=?', [target.id]);
    await run('DELETE FROM achievement_grants WHERE user_id=?', [target.id]);
    await run("UPDATE users SET title='' WHERE id=?", [target.id]);
  } else if (!ach) return res.status(400).json({ error: 'הישג לא מוכר' });
  else if (action === 'grant') {
    await run(`INSERT INTO achievement_grants (user_id,achievement_id,granted_at) VALUES (?,?,?)
      ON CONFLICT(user_id,achievement_id) DO NOTHING`, [target.id, ach.id, now()]);
    await notify(target.id, `🏆 ההנהלה העניקה לך את ההישג "${ach.he}" — אסוף את הפרס בעמוד ההישגים!`, 'achievements');
  } else if (action === 'reset') {
    await run('DELETE FROM achievement_claims WHERE user_id=? AND achievement_id=?', [target.id, ach.id]);
    await run('DELETE FROM achievement_grants WHERE user_id=? AND achievement_id=?', [target.id, ach.id]);
    if ((target.title || '') === ach.title)
      await run("UPDATE users SET title='' WHERE id=?", [target.id]);
  } else return res.status(400).json({ error: 'פעולה לא מוכרת' });
  await adminLog(req, 'achievement.' + action, target.username, ach?.he || 'הכול');
  const fresh = await one('SELECT * FROM users WHERE id=?', [target.id]);
  res.json({ ok: true, userState: { user: publicUser(fresh), achievements: await achievementsState(fresh) } });
}));

// ---------- blocks + mentions ----------
async function isBlockedBy(blockerId: string, blockedId: string): Promise<boolean> {
  if (!blockerId || !blockedId || blockerId === blockedId) return false;
  const row = await one('SELECT 1 AS x FROM user_blocks WHERE blocker_id=? AND blocked_id=?',
    [blockerId, blockedId]).catch(() => null);
  return !!row;
}
async function notifyMentions(fromUser: any, text: string, where: string) {
  const names = [...new Set([...String(text || '').matchAll(/@([\p{L}\p{N}_]{2,30})/gu)]
    .map(m => m[1]))].slice(0, 5);
  for (const name of names) {
    const target = await one(
      'SELECT id FROM users WHERE lower(trainer_name)=lower(?) OR lower(username)=lower(?) LIMIT 1',
      [name, name]).catch(() => null);
    if (!target || target.id === fromUser.id) continue;
    if (await isBlockedBy(target.id, fromUser.id)) continue;
    await notify(target.id, `📣 ${fromUser.trainer_name} תייג אותך ב${where}`, 'mentions');
  }
}
app.get('/api/blocks', auth, wrap(async (req: any, res: any) => {
  const blocks = await q(`SELECT b.blocked_id AS id, b.created_at, u.username, u.trainer_name, u.level
    FROM user_blocks b JOIN users u ON u.id=b.blocked_id
    WHERE b.blocker_id=? ORDER BY b.created_at DESC`, [req.user.id]);
  const players = await q(`SELECT id, username, trainer_name, level FROM users
    WHERE id != ? ORDER BY last_seen DESC LIMIT 100`, [req.user.id]);
  res.json({ blocks, players });
}));
app.post('/api/blocks', auth, wrap(async (req: any, res: any) => {
  const target = await one('SELECT * FROM users WHERE id=?', [String(req.body.userId || '')]);
  if (!target) return res.status(404).json({ error: 'המשתמש לא נמצא' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'אי אפשר לחסום את עצמך' });
  if (can(target, 'moderation')) return res.status(400).json({ error: 'אי אפשר לחסום איש צוות' });
  await run(`INSERT INTO user_blocks (blocker_id,blocked_id,created_at) VALUES (?,?,?)
    ON CONFLICT(blocker_id,blocked_id) DO NOTHING`, [req.user.id, target.id, now()]);
  res.json({ ok: true });
}));
app.delete('/api/blocks/:id', auth, wrap(async (req: any, res: any) => {
  await run('DELETE FROM user_blocks WHERE blocker_id=? AND blocked_id=?', [req.user.id, req.params.id]);
  res.json({ ok: true });
}));

// ---------- settings page ----------
app.get('/api/settings', auth, wrap(async (req: any, res: any) => {
  const cfg = sanitizeRound2((await gameConfig()).round2);
  res.json({ user: publicUser(req.user), settings: sanitizeSettings(parse(req.user.settings, {})),
    privacyTeam: !!Number(req.user.privacy_team), privacyStats: !!Number(req.user.privacy_stats),
    privacyOnline: !!Number(req.user.privacy_online),
    usernameChangeGold: cfg.usernameChangeGold, genderChangeGold: (await gameConfig()).profile.genderChangeGold, notifKinds: NOTIF_KINDS });
}));
app.put('/api/settings', auth, wrap(async (req: any, res: any) => {
  const b = req.body || {};
  const settings = sanitizeSettings({ ...sanitizeSettings(parse(req.user.settings, {})), ...b.settings,
    notifPrefs: { ...sanitizeSettings(parse(req.user.settings, {})).notifPrefs, ...(b.settings?.notifPrefs || {}) } });
  await run(`UPDATE users SET settings=?, privacy_team=?, privacy_stats=?, privacy_online=? WHERE id=?`,
    [JSON.stringify(settings),
     b.privacyTeam === undefined ? Number(req.user.privacy_team || 0) : (b.privacyTeam ? 1 : 0),
     b.privacyStats === undefined ? Number(req.user.privacy_stats || 0) : (b.privacyStats ? 1 : 0),
     b.privacyOnline === undefined ? Number(req.user.privacy_online || 0) : (b.privacyOnline ? 1 : 0),
     req.user.id]);
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, settings, user: publicUser(fresh) });
}));
app.post('/api/settings/trainer-name', auth, wrap(async (req: any, res: any) => {
  const name = (await moderate(req.user, 'profile',
    String(req.body.trainerName || '').normalize('NFC').trim().slice(0, 30))).body;
  if (name.length < 2) return res.status(400).json({ error: 'שם מאמן קצר מדי (לפחות 2 תווים)' });
  await run('UPDATE users SET trainer_name=? WHERE id=?', [name, req.user.id]);
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, user: publicUser(fresh) });
}));
app.post('/api/settings/username', auth, wrap(async (req: any, res: any) => {
  const username = String(req.body.username || '').trim();
  if (!/^[a-zA-Z0-9_\u05D0-\u05EA]{3,20}$/.test(username))
    return res.status(400).json({ error: 'שם משתמש: 3–20 אותיות עברית/אנגלית, מספרים וקו תחתון' });
  if (username.toLowerCase() === req.user.username.toLowerCase())
    return res.status(400).json({ error: 'זה כבר שם המשתמש שלך' });
  const exists = await one('SELECT id FROM users WHERE lower(username)=lower(?)', [username]);
  if (exists) return res.status(409).json({ error: 'שם המשתמש תפוס' });
  const price = sanitizeRound2((await gameConfig()).round2).usernameChangeGold;
  const renamed = await tx(async () => {
    if (price && (await tryDebitCurrency(req.user.id, 'gold', price)) === null) return 'funds';
    await run('UPDATE users SET username=? WHERE id=?', [username, req.user.id]);
    return 'ok';
  }).catch((e: any) => {
    if (/unique|duplicate|constraint/i.test(String(e?.message || e))) return 'taken';
    throw e;
  });
  if (renamed === 'funds')
    return res.status(400).json({ error: `שינוי שם משתמש עולה ${price} זהב — אין לך מספיק` });
  if (renamed === 'taken') return res.status(409).json({ error: 'שם המשתמש תפוס' });
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, price, user: publicUser(fresh) });
}));
app.post('/api/settings/gender', auth, wrap(async (req: any, res: any) => {
  const gender = req.body?.gender === 'female' ? 'female' : req.body?.gender === 'male' ? 'male' : '';
  if (!gender) return res.status(400).json({ error: 'מגדר לא תקין' });
  const current = req.user.gender === 'female' || req.user.gender === 'male' ? req.user.gender
    : (isCosmeticBase(req.user.cosmetic_base) ? req.user.cosmetic_base : 'male');
  if (gender === current) return res.status(400).json({ error: 'זה כבר המגדר שלך' });
  const price = (await gameConfig()).profile.genderChangeGold;
  const equipped: any = { ...equippedCosmetics(req.user) };
  for (const [slot, id] of Object.entries(equipped)) {
    if (!id) continue;
    // Set pieces swap to the new gender's variant; other gender-locked
    // items come off.
    const variant = cosmeticVariantForGender(String(id), gender);
    const item = cosmeticById(variant);
    if (item && (!item.gender || item.gender === 'both' || item.gender === gender))
      equipped[slot] = variant;
    else delete equipped[slot];
  }
  const changed = await tx(async () => {
    // Re-check under the lock/tx: a parallel duplicate that already
    // flipped the gender must not be charged a second time.
    const fresh = await one('SELECT gender, cosmetic_base FROM users WHERE id=?', [req.user.id]);
    const nowGender = fresh.gender === 'female' || fresh.gender === 'male' ? fresh.gender
      : (isCosmeticBase(fresh.cosmetic_base) ? fresh.cosmetic_base : 'male');
    if (nowGender === gender) return 'same';
    if (price && (await tryDebitCurrency(req.user.id, 'gold', price)) === null) return 'funds';
    await run('UPDATE users SET gender=?, cosmetic_base=?, equipped_cosmetics=? WHERE id=?',
      [gender, gender, JSON.stringify(equipped), req.user.id]);
    return 'ok';
  });
  if (changed === 'same') return res.status(400).json({ error: 'זה כבר המגדר שלך' });
  if (changed === 'funds')
    return res.status(400).json({ error: `שינוי מגדר עולה ${price} זהב — אין לך מספיק` });
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ ok: true, price, user: publicUser(fresh), cosmetics: { ...cosmeticsPayload(fresh), snapshot: userImageUrl(fresh.id, 'snapshot', fresh.cosmetic_snapshot || '') } });
}));
app.post('/api/settings/password', auth, wrap(async (req: any, res: any) => {
  const { currentPassword, newPassword } = req.body || {};
  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return res.status(400).json({ error: passwordError });
  if (!(await bcrypt.compare(String(currentPassword || ''), req.user.password_hash)))
    return res.status(401).json({ error: 'הסיסמה הנוכחית שגויה' });
  // Bump token_version so other sessions are logged out; re-issue ours.
  await run('UPDATE users SET password_hash=?, token_version=COALESCE(token_version,0)+1 WHERE id=?',
    [await bcrypt.hash(String(newPassword), 10), req.user.id]);
  const fresh = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.cookie('session', signToken(fresh.id, Number(fresh.token_version || 0)), { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: '/', maxAge: 30 * 24 * 3600 * 1000 });
  res.json({ ok: true });
}));
app.post('/api/settings/delete-account', auth, wrap(async (req: any, res: any) => {
  if (Number(req.user.is_admin))
    return res.status(403).json({ error: 'חשבון אדמין לא נמחק מכאן — פנה לבעל האתר' });
  if (!(await bcrypt.compare(String(req.body.password || ''), req.user.password_hash)))
    return res.status(401).json({ error: 'הסיסמה שגויה — החשבון לא נמחק' });
  const id = req.user.id;
  // Guild leadership passes on (or the guild disbands) exactly like
  // leave — never a guild whose leader_id points at a deleted user.
  const myGuild = await one(
    'SELECT guild_id, role FROM guild_members WHERE user_id=?', [id]).catch(() => null);
  let guildNote: any = null;
  if (myGuild) {
    const members = await q(
      'SELECT * FROM guild_members WHERE guild_id=? ORDER BY joined_at', [myGuild.guild_id]);
    const others = members.filter((m: any) => m.user_id !== id);
    if (!others.length) guildNote = { disband: myGuild.guild_id };
    else if (myGuild.role === 'leader') {
      const next = others.find((m: any) => m.role === 'officer') || others[0];
      guildNote = { guildId: myGuild.guild_id, newLeader: next.user_id };
    }
  }
  await tx(async () => {
    for (const [table, col] of [
      ['pokemon_instances', 'user_id'], ['inventory', 'user_id'], ['farm_plots', 'user_id'],
      ['quests', 'user_id'], ['battle_history', 'user_id'], ['notifications', 'user_id'],
      ['daily_encounters', 'user_id'], ['daily_stats', 'user_id'],
      ['collection_claims', 'user_id'],
      ['user_boosts', 'user_id'], ['onboarding_claims', 'user_id'],
      ['achievement_claims', 'user_id'], ['achievement_grants', 'user_id'],
      ['bug_reports', 'user_id'], ['news_comments', 'user_id'],
      ['forum_posts', 'user_id'], ['forum_threads', 'user_id'],
      ['chat_reactions', 'user_id'], ['user_blocks', 'blocker_id'], ['user_blocks', 'blocked_id'],
      ['follows', 'follower_id'], ['follows', 'following_id'],
      ['market_listings', 'seller_id'], ['workshop_jobs', 'user_id'],
      ['auth_tokens', 'user_id'],
      // Orphans the old delete left behind (audit N15).
      ['summon_tickets', 'user_id'], ['summon_pity', 'user_id'],
      ['summon_history', 'user_id'], ['store_orders', 'user_id'],
      ['guild_donations', 'user_id'], ['guild_messages', 'user_id'],
      ['moderation_events', 'user_id'], ['idempotency_keys', 'user_id'],
    ] as [string, string][])
      await run(`DELETE FROM ${table} WHERE ${col}=?`, [id]);
    await run('DELETE FROM trades WHERE from_user=? OR to_user=?', [id, id]);
    await run('DELETE FROM messages WHERE from_user=? OR to_user=?', [id, id]);
    await run('DELETE FROM gift_log WHERE from_user=? OR to_user=?', [id, id]);
    await run('DELETE FROM pvp_invites WHERE from_user=? OR to_user=?', [id, id]);
    await run('DELETE FROM pvp_live WHERE p1=? OR p2=?', [id, id]);
    await run('DELETE FROM guild_members WHERE user_id=?', [id]);
    if (guildNote?.disband) {
      await run('DELETE FROM guild_messages WHERE guild_id=?', [guildNote.disband]);
      await run('DELETE FROM guild_requests WHERE guild_id=?', [guildNote.disband]);
      await run('DELETE FROM guild_donations WHERE guild_id=?', [guildNote.disband]);
      await run('DELETE FROM guilds WHERE id=?', [guildNote.disband]);
    } else if (guildNote?.newLeader) {
      await run("UPDATE guild_members SET role='leader' WHERE user_id=?", [guildNote.newLeader]);
      await run('UPDATE guilds SET leader_id=? WHERE id=?', [guildNote.newLeader, guildNote.guildId]);
    }
    await run('DELETE FROM guild_requests WHERE user_id=?', [id]);
    await run('DELETE FROM forum_reads WHERE user_id=?', [id]);
    await run("UPDATE pvp_invites SET status='cancelled' WHERE (from_user=? OR to_user=?) AND status='pending'", [id, id]);
    await run('UPDATE chat_messages SET user_id=NULL WHERE user_id=?', [id]);
    await run('DELETE FROM users WHERE id=?', [id]);
  });
  res.clearCookie('session', { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: '/' });
  res.json({ ok: true });
}));

// ---------- money transfer between players (round 4, taxed) ----------
// Sender pays the gross amount; the recipient gets gross - tax. The tax
// is burned (economy sink), logged in gift_log with tax/net columns.
async function transferInfo(userId: string) {
  const cfg = await round4Cfg();
  const u = await one('SELECT silver, gold FROM users WHERE id=?', [userId]);
  const history = await q(`SELECT g.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name
    FROM gift_log g JOIN users fu ON fu.id=g.from_user JOIN users tu ON tu.id=g.to_user
    WHERE g.from_user=? OR g.to_user=? ORDER BY g.created_at DESC LIMIT 30`, [userId, userId])
    .catch(() => []);
  return { taxPct: cfg.transferTaxPct, minSilver: cfg.transferMinSilver, minGold: cfg.transferMinGold,
    maxSilver: cfg.transferMaxSilver, maxGold: cfg.transferMaxGold,
    silver: Number(u?.silver || 0), gold: Number(u?.gold || 0),
    history: history.map((h: any) => ({ ...h, outgoing: h.from_user === userId })) };
}
async function doTransfer(from: any, toUserId: string, currencyIn: any, amountIn: any, messageIn: any) {
  const cfg = await round4Cfg();
  const target = await one('SELECT * FROM users WHERE id=?', [toUserId]);
  if (!target) return { error: 'המאמן לא נמצא', status: 404 };
  if (target.id === from.id) return { error: 'אי אפשר לשלוח כסף לעצמך', status: 400 };
  if (await isBlockedBy(target.id, from.id))
    return { error: 'המשתמש חסם אותך — אי אפשר לשלוח לו כסף', status: 403 };
  const currency = currencyIn === 'gold' ? 'gold' : 'silver';
  const amount = Math.floor(Number(amountIn) || 0);
  const min = currency === 'gold' ? cfg.transferMinGold : cfg.transferMinSilver;
  const max = currency === 'gold' ? cfg.transferMaxGold : cfg.transferMaxSilver;
  const curHe = currency === 'gold' ? 'זהב' : 'כסף';
  if (amount < Math.max(1, min))
    return { error: `סכום מינימום לשליחה: ${Math.max(1, min)} ${curHe}`, status: 400 };
  if (amount > max) return { error: `סכום מקסימום לשליחה: ${max} ${curHe}`, status: 400 };
  const { tax, net } = taxedAmount(amount, cfg.transferTaxPct);
  const message = (await moderate(from, 'gift',
    String(messageIn || '').normalize('NFC').trim().slice(0, 140))).body;
  const sent = await tx(async () => {
    if ((await tryDebitCurrency(from.id, currency, amount)) === null) return false;
    await addCurrency(target.id, currency, net);
    await run('INSERT INTO gift_log (id,from_user,to_user,currency,amount,tax,net,message,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [uid(), from.id, target.id, currency, amount, tax, net, message, now()]);
    return true;
  });
  if (!sent)
    return { error: currency === 'gold' ? 'אין מספיק זהב' : 'אין מספיק כסף', status: 400 };
  await notify(target.id,
    `💸 ${from.trainer_name} שלח לך ${net} ${curHe} (נשלחו ${amount}, מס ${tax} ${curHe})${message ? `: "${message}"` : ''}`,
    'trade');
  const balances = await one('SELECT silver, gold FROM users WHERE id=?', [from.id]);
  return { ok: true, currency, amount, tax, net, taxPct: cfg.transferTaxPct,
    silver: balances.silver, gold: balances.gold, toName: target.trainer_name };
}
app.get('/api/transfer', auth, wrap(async (req: any, res: any) => {
  const players = await q(`SELECT id, trainer_name, level, last_seen, device FROM users
    WHERE id != ? ORDER BY last_seen DESC LIMIT 50`, [req.user.id]);
  res.json({ ...(await transferInfo(req.user.id)),
    players: players.map((p: any) => ({ ...p, online: Number(p.last_seen || 0) > now() - 10 * 60 * 1000 })) });
}));
app.post('/api/transfer', auth, wrap(async (req: any, res: any) => {
  const r: any = await doTransfer(req.user, String(req.body.toUser || ''),
    req.body.currency, req.body.amount, req.body.message);
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
}));

// ---------- round 4: live PvP (synchronous, invite + polling) ----------
// Both players pick an action; the server resolves the turn when both
// chose (or the deadline passes -> auto-action). State is DB-backed JSON
// so 1-2s polling from either client sees the same battle. Move execution
// reuses damageCalc + the ailments engine of the regular battle, so
// types/STAB/statuses/stages/flinch behave identically. HP is battle-only
// (normalized snapshot) — the real team is not damaged.
const liveLocks = new Map<string, Promise<any>>();
function withLiveLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = liveLocks.get(id) || Promise.resolve();
  const next = prev.then(fn, fn);
  liveLocks.set(id, next.catch(() => {}));
  return next;
}
async function pvpTeamSnapshot(userId: string, rules: PvpRules) {
  const team = (await userPokemon(userId, 'team')).slice(0, rules.teamSize);
  if (!team.length) return { error: 'אין לך צוות פוקימונים לקרב' };
  const fighters: any[] = [];
  for (const pub of team) {
    const loaded = await loadInstance(pub.id);
    if (!loaded) continue;
    const sp = loaded.species;
    if (rules.noLegendary && (sp.legendary || sp.mythical))
      return { error: `${sp.name} הוא אגדי/מיתולוגי — החוקים אוסרים אגדיים. החלף אותו בצוות או שנה חוקים` };
    const level = pvpLevelFor(rules, pub.level);
    const stats = computeStats(sp.base, pub.ivs, pub.nature, level, pub.evs);
    fighters.push({
      instanceId: pub.id, speciesId: pub.speciesId, name: pub.name, nickname: pub.nickname || '',
      types: pub.types, level, ownLevel: pub.level, hp: stats.hp, maxHp: stats.hp, stats,
      moves: pub.moves?.length ? pub.moves : ['tackle'], sprite: pub.sprite, artwork: pub.artwork,
      shiny: pub.shiny, gender: pub.gender, abilities: pub.abilities || [],
      happiness: pub.happiness ?? 70, weightHg: sp.weight || 0,
      ivPercent: pub.ivPercent, legendary: !!(sp.legendary || sp.mythical),
      rarity: pub.rarity, rarityHe: pub.rarityHe,
      status: '', sleepTurns: 0, toxicCounter: 0,
      volatile: defaultVolatile(), stages: defaultStages(), pp: {},
    });
  }
  if (!fighters.length) return { error: 'אין לך צוות פוקימונים לקרב' };
  return { fighters };
}
const liveSide = (state: any, userId: string) => state.sides[userId];
const liveActive = (side: any) => side.team[side.active];
const liveAlive = (side: any) => side.team.filter((f: any) => f.hp > 0);
async function saveLive(row: any, state: any) {
  row.state = JSON.stringify(state);
  row.turn = state.turn;
  row.deadline = state.deadline;
  row.updated_at = now();
  await run('UPDATE pvp_live SET state=?, turn=?, deadline=?, status=?, winner=?, updated_at=?, finished_at=? WHERE id=?',
    [row.state, row.turn, row.deadline, row.status, row.winner || '', row.updated_at,
     row.finished_at || 0, row.id]);
}
async function finishLive(row: any, state: any, winnerId: string, reason: string) {
  if (row.status !== 'active') return;
  const cfg = await round4Cfg();
  row.status = 'finished'; row.winner = winnerId; row.finished_at = now();
  state.phase = 'finished'; state.winner = winnerId; state.finishReason = reason;
  const loserId = winnerId === row.p1 ? row.p2 : row.p1;
  const winnerName = liveSide(state, winnerId)?.name || '';
  const loserName = liveSide(state, loserId)?.name || '';
  state.log.push(reason === 'surrender'
    ? `🏳️ ${loserName} נכנע! ${winnerName} מנצח בקרב ה־PvP החי!`
    : reason === 'timeout-forfeit'
      ? `⏰ ${loserName} לא פעל בזמן שוב ושוב — הקרב אבוד! ${winnerName} מנצח בקרב ה־PvP החי!`
      : `🏆 ${winnerName} מנצח בקרב ה־PvP החי מול ${loserName}!`);
  await saveLive(row, state);
  if (cfg.pvpWinSilver) await addCurrency(winnerId, 'silver', cfg.pvpWinSilver);
  if (cfg.pvpWinGold) await addCurrency(winnerId, 'gold', cfg.pvpWinGold);
  if (cfg.pvpLoseSilver) await addCurrency(loserId, 'silver', cfg.pvpLoseSilver);
  await bumpStat(winnerId, 'pvpWins', 1);
  await bumpStat(winnerId, 'pvpLiveWins', 1);
  await bumpStat(winnerId, 'wins', 1);
  await bumpStat(loserId, 'pvpLosses', 1);
  for (const [uid2, result, oppName] of [[winnerId, 'won', loserName], [loserId, 'lost', winnerName]] as any)
    await run('INSERT INTO battle_history (id,user_id,kind,opponent,result,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), uid2, 'pvp', `PvP חי מול ${oppName}`, result, now()]);
  await notify(winnerId, `🏆 ניצחת בקרב PvP חי מול ${loserName}! פרס: ${cfg.pvpWinSilver} כסף${cfg.pvpWinGold ? ` ו־${cfg.pvpWinGold} זהב` : ''}`, 'pvp', '/sprites/items/nugget.png');
  await notify(loserId, `⚔️ הפסדת בקרב PvP חי מול ${winnerName}. פרס ניחומים: ${cfg.pvpLoseSilver} כסף`, 'pvp', '/sprites/items/nugget.png');
  await systemChat(`⚔️ ${winnerName} ניצח את ${loserName} בקרב PvP חי!`).catch(() => {});
}
function liveCombatant(f: any): Combatant {
  f.volatile = ensureVolatile(f.volatile);
  f.stages = { ...defaultStages(), ...(f.stages || {}) };
  return f as Combatant; // fighter carries every Combatant field; mutate in place
}
async function executeLiveMove(state: any, atkSide: any, defSide: any, moveName: string, defenderMoved: boolean) {
  const atk = liveActive(atkSide); const def = liveActive(defSide);
  if (!atk || atk.hp <= 0 || !def) return;
  state.field = ensureField(state.field);
  if (!state.fieldPlayerId) state.fieldPlayerId = atkSide.userId;
  const sideFieldOf = (side: any) => side.userId === state.fieldPlayerId
    ? state.field.player : state.field.foe;
  const actorOf = (f: any): MoveActor => {
    liveCombatant(f);
    f.setHp = (hp: number) => { f.hp = Math.max(0, Math.min(f.maxHp, Math.floor(hp))); };
    f.sync = () => {};
    return f as MoveActor;
  };
  const outcome = await executeMoveCore(actorOf(atk), actorOf(def), moveName, {
    field: state.field, atkSide: sideFieldOf(atkSide), defSide: sideFieldOf(defSide),
    defenderMoved,
    defenderMoveName: defSide.choice?.type === 'move' ? defSide.choice.move : undefined,
    defenderMoveDef: defSide.choice?.type === 'move'
      ? await moveDef(defSide.choice.move) : undefined,
    getMoveDef: moveDef, log: (t: string) => state.log.push(t),
    deductPp: async (md: any) => {
      const maxPp = Math.max(1, Number(md.pp) || 20);
      atk.pp = atk.pp || {};
      const cur = Math.max(0, Math.min(maxPp, atk.pp[moveName] ?? maxPp));
      if (cur <= 0) return false;
      atk.pp[moveName] = cur - 1;
      return true;
    },
    cureTeam: () => {
      for (const f of atkSide.team) { f.status = ''; f.sleepTurns = 0; f.toxicCounter = 0; }
    },
  });
  if (outcome.payday) {
    await addCurrency(atkSide.userId, 'silver', outcome.payday);
    state.log.push(`${atkSide.name} אסף ${outcome.payday} כסף מה־payday!`);
  }
  if (outcome.sketchMove)
    atk.moves = atk.moves.map((m: string) => m === 'sketch' ? outcome.sketchMove! : m);
  const autoSwitch = async (side: any, baton = false) => {
    const bench = side.team.map((f: any, i: number) => ({ f, i }))
      .filter((x: any) => x.i !== side.active && x.f.hp > 0);
    if (!bench.length) return;
    const next = bench[Math.floor(Math.random() * bench.length)];
    const keep = baton ? { volatile: ensureVolatile(liveActive(side).volatile),
      stages: { ...liveActive(side).stages } } : null;
    await applyLiveSwitch(state, side, next.i);
    if (keep) {
      liveActive(side).volatile = keep.volatile;
      liveActive(side).stages = keep.stages;
    }
  };
  if (outcome.switchOut && atk.hp > 0) await autoSwitch(atkSide, outcome.batonPass);
  if (outcome.phaze && def.hp > 0) await autoSwitch(defSide);
}
async function applyLiveSwitch(state: any, side: any, index: number,
  opts: { deferEntry?: boolean } = {}) {
  const target = side.team[index];
  if (!target || target.hp <= 0 || index === side.active) return false;
  const out = liveActive(side);
  if (out) {
    const keep = { reflectTurns: ensureVolatile(out.volatile).reflectTurns,
      lightScreenTurns: ensureVolatile(out.volatile).lightScreenTurns };
    out.volatile = { ...defaultVolatile(), ...keep,
      entryOnceUsed: !!ensureVolatile(out.volatile).entryOnceUsed };
    out.stages = defaultStages(); out.toxicCounter = 0;
    const incoming = side.team[index];
    incoming.volatile = { ...ensureVolatile(incoming.volatile), ...keep };
  }
  side.active = index;
  state.log.push(`${side.name} שולח את ${target.name}!`);
  state.field = ensureField(state.field);
  if (!state.fieldPlayerId) state.fieldPlayerId = side.userId;
  const sf = side.userId === state.fieldPlayerId ? state.field.player : state.field.foe;
  if (sf.healingWish && target.hp > 0) {
    sf.healingWish = false;
    target.hp = target.maxHp; target.status = ''; target.sleepTurns = 0;
    state.log.push(`משאלת הריפוי ריפאה את ${target.name} לגמרי!`);
  } else if (target.hp > 0) {
    const hz = hazardOnSwitch(sf, target.types, target.maxHp,
      (t: string) => typeEffectiveness(t, target.types));
    hz.texts.forEach(t => state.log.push(t));
    if (hz.damage > 0) target.hp = Math.max(0, target.hp - hz.damage);
    if (hz.status && target.hp > 0 && !target.status) target.status = hz.status;
    if (hz.speedDrop) {
      target.stages = { ...defaultStages(), ...(target.stages || {}) };
      target.stages.spe = Math.max(-6, (target.stages.spe || 0) - 1);
    }
  }
  // Switch-in ability, after hazards (no activation if they KO'd it).
  // Simultaneous switches defer this so both enter first, then the
  // abilities resolve in speed order (see resolveLiveTurn).
  if (!opts.deferEntry && target.hp > 0) {
    const foeSide = Object.values(state.sides)
      .find((x: any) => x.userId !== side.userId) as any;
    const foe = foeSide ? liveActive(foeSide) : null;
    const foeField = foeSide && foeSide.userId === state.fieldPlayerId
      ? state.field.player : state.field.foe;
    state.log.push(...applyEntryAbility(liveCombatant(target),
      foe && foe.hp > 0 ? liveCombatant(foe) : null, state.field,
      { entrySide: sf, opponentSide: foeField }));
  }
  return true;
}
async function applyLiveItem(state: any, side: any, choice: any) {
  const item = await getItem(choice.itemId);
  const target = side.team[Number(choice.targetIndex ?? side.active)];
  if (!item || !target) { state.log.push(`${side.name} ניסה להשתמש בפריט — נכשל.`); return; }
  if (!(await takeItem(side.userId, choice.itemId))) {
    state.log.push(`ל${side.name} אין ${item.he} בתיק!`); return;
  }
  if (item.kind === 'heal' || item.kind === 'food') {
    const healed = Math.min(target.maxHp - target.hp, Number(item.power) || 20);
    target.hp += Math.max(0, healed);
    state.log.push(`${side.name} השתמש ב${item.he} — ${target.name} ריפא ${Math.max(0, healed)} HP.`);
  } else if (item.kind === 'revive') {
    if (target.hp > 0) { state.log.push(`${target.name} לא מעולף — ההחייאה נכשלה.`); return; }
    target.hp = Math.max(1, Math.floor(target.maxHp * (Number(item.power) || 50) / 100));
    target.status = ''; target.volatile = defaultVolatile();
    state.log.push(`${side.name} השתמש ב${item.he} — ${target.name} חזר לקרב עם ${target.hp} HP!`);
  } else if (item.kind === 'cure') {
    target.status = ''; target.sleepTurns = 0;
    if (target.volatile) target.volatile.confusionTurns = 0;
    state.log.push(`${side.name} השתמש ב${item.he} — הסטטוס של ${target.name} נרפא.`);
  } else state.log.push(`${side.name} השתמש ב${item.he}.`);
}
// Resolve a full turn once both choices exist (or were auto-filled).
async function resolveLiveTurn(row: any, state: any) {
  const cfg = await round4Cfg();
  const sides = [liveSide(state, row.p1), liveSide(state, row.p2)];
  if (state.phase === 'switch') {
    const switching = sides.filter(side =>
      liveActive(side).hp <= 0 && side.choice?.type === 'switch');
    for (const side of switching)
      await applyLiveSwitch(state, side, Number(side.choice.index),
        { deferEntry: switching.length > 1 });
    if (switching.length > 1) {
      state.field = ensureField(state.field);
      if (!state.fieldPlayerId) state.fieldPlayerId = sides[0].userId;
      const sfOf = (side: any) => side.userId === state.fieldPlayerId
        ? state.field.player : state.field.foe;
      state.log.push(...applyEntryAbilities(
        liveCombatant(liveActive(switching[0])),
        liveCombatant(liveActive(switching[1])), state.field,
        { aSide: sfOf(switching[0]), bSide: sfOf(switching[1]) }));
    }
    for (const side of sides) side.choice = null;
    state.phase = 'choose';
    state.deadline = turnDeadline(await getTurnTimerConfig());
    await saveLive(row, state);
    return;
  }
  state.log.push(`— תור ${state.turn} —`);
  const moved = new Set<string>();
  // Switches and items go first (speed order), then moves by
  // priority, then effective speed.
  const order = [...sides].sort((a, b) =>
    combatantSpeed(liveCombatant(liveActive(b))) - combatantSpeed(liveCombatant(liveActive(a))));
  const switchingNow = order.filter(side => side.choice?.type === 'switch');
  for (const side of order) {
    if (side.choice?.type === 'switch') {
      await applyLiveSwitch(state, side, Number(side.choice.index),
        { deferEntry: switchingNow.length > 1 });
      moved.add(side.userId);
    }
    else if (side.choice?.type === 'item') { await applyLiveItem(state, side, side.choice); moved.add(side.userId); }
  }
  if (switchingNow.length > 1) {
    state.field = ensureField(state.field);
    if (!state.fieldPlayerId) state.fieldPlayerId = sides[0].userId;
    const sfOf = (side: any) => side.userId === state.fieldPlayerId
      ? state.field.player : state.field.foe;
    state.log.push(...applyEntryAbilities(
      liveCombatant(liveActive(switchingNow[0])),
      liveCombatant(liveActive(switchingNow[1])), state.field,
      { aSide: sfOf(switchingNow[0]), bSide: sfOf(switchingNow[1]) }));
  }
  const movers = sides.filter(s => s.choice?.type === 'move' && liveActive(s).hp > 0);
  state.field = ensureField(state.field);
  if (!state.fieldPlayerId) state.fieldPlayerId = sides[0].userId;
  const liveSpeed = (side: any) => {
    const sf = side.userId === state.fieldPlayerId ? state.field.player : state.field.foe;
    return combatantSpeed(liveCombatant(liveActive(side))) * (sf.tailwindTurns > 0 ? 2 : 1);
  };
  const withPriority = [];
  for (const side of movers) {
    const md = await moveDef(side.choice.move);
    withPriority.push({ side, priority: effectivePriority(md, state.field),
      speed: liveSpeed(side) });
  }
  const trickLive = state.field.trickRoomTurns > 0;
  withPriority.sort((a, b) => b.priority - a.priority
    || (trickLive ? a.speed - b.speed : b.speed - a.speed)
    || (Math.random() < 0.5 ? -1 : 1));
  for (const { side } of withPriority) {
    const foe = sides.find(s => s !== side)!;
    if (liveActive(side).hp <= 0) {
      state.log.push(`${liveActive(side).name} התעלף ולא הספיק להשתמש ב־${side.choice.move}.`);
      continue;
    }
    await executeLiveMove(state, side, foe, side.choice.move, moved.has(foe.userId));
    moved.add(side.userId);
    if (liveAlive(foe).length === 0 || liveAlive(side).length === 0) break;
  }
  // End-of-turn residuals, faster active first (same as regular battle).
  if (sides.every(s => liveAlive(s).length > 0)) {
    const residualOrder = [...sides].sort((a, b) =>
      combatantSpeed(liveCombatant(liveActive(b))) - combatantSpeed(liveCombatant(liveActive(a))));
    for (const side of residualOrder) {
      const f = liveActive(side); const foe = sides.find(s => s !== side)!;
      if (f.hp <= 0) continue;
      for (const e of endTurnResiduals(liveCombatant(f), liveActive(foe).hp > 0)) {
        if (e.damage && f.hp > 0) f.hp = Math.max(0, f.hp - e.damage);
        if (e.heal && f.hp > 0) f.hp = Math.min(f.maxHp, f.hp + e.heal);
        if (e.healOpponent && liveActive(foe).hp > 0)
          liveActive(foe).hp = Math.min(liveActive(foe).maxHp, liveActive(foe).hp + e.healOpponent);
        state.log.push(e.text);
      }
    }
  }
  if (sides.every(s => liveAlive(s).length > 0)) {
    state.field = ensureField(state.field);
    if (!state.fieldPlayerId) state.fieldPlayerId = sides[0].userId;
    const ordered = sides[0].userId === state.fieldPlayerId ? sides : [sides[1], sides[0]];
    for (const e of fieldEndTurn(state.field, ordered.map(side => {
      const f = liveActive(side);
      return { name: f.name, types: f.types, hp: f.hp, maxHp: f.maxHp, status: f.status, abilities: f.abilities, volatile: f.volatile };
    }))) {
      const f = liveActive(ordered[e.side]);
      if (e.damage && f.hp > 0) f.hp = Math.max(0, f.hp - e.damage);
      if (e.heal && f.hp > 0) f.hp = Math.min(f.maxHp, f.hp + e.heal);
      state.log.push(e.text);
    }
    for (const side of sides) {
      const f = liveActive(side);
      f.volatile = ensureVolatile(f.volatile);
      f.volatile.damageTakenThisTurn = 0;
      f.volatile.statDroppedThisTurn = false;
      f.volatile.endureTurn = false;
      f.volatile.destinyBond = false;
      if (f.volatile.roosted) { f.volatile.roosted = false; f.volatile.typesOverride = []; }
    }
  }
  for (const side of sides) {
    side.choice = null;
    const f = liveActive(side);
    if (f.hp <= 0) state.log.push(`${f.name} של ${side.name} התעלף!`);
  }
  const [s1, s2] = sides;
  if (liveAlive(s1).length === 0 && liveAlive(s2).length === 0) {
    // Double KO: the side whose active fell last / higher remaining HP
    // fraction wins; exact tie goes to p2 (defender).
    const frac = (s: any) => s.team.reduce((sum: number, f: any) => sum + f.hp / f.maxHp, 0);
    return finishLive(row, state, frac(s1) > frac(s2) ? row.p1 : row.p2, 'ko');
  }
  if (liveAlive(s1).length === 0) return finishLive(row, state, row.p2, 'ko');
  if (liveAlive(s2).length === 0) return finishLive(row, state, row.p1, 'ko');
  state.turn += 1;
  state.phase = sides.some(s => liveActive(s).hp <= 0) ? 'switch' : 'choose';
  if (state.phase === 'switch') state.log.push('בחרו פוקימון חלופי!');
  state.deadline = turnDeadline(await getTurnTimerConfig());
  await saveLive(row, state);
}
function autoLiveChoice(side: any, phase: string) {
  if (phase === 'switch' || liveActive(side).hp <= 0) {
    const idx = side.team.findIndex((f: any, i: number) => i !== side.active && f.hp > 0);
    return idx >= 0 ? { type: 'switch', index: idx, auto: true } : { type: 'move', move: 'tackle', auto: true };
  }
  // Live PvP timeout loses the turn outright — no free auto-attack.
  return { type: 'pass', auto: true };
}
// Deadline passed with a missing choice -> auto-action and resolve.
// Each missing choice extends that side's consecutive-timeout streak
// (a manual choice resets it in the action endpoint); reaching the
// admin limit forfeits the live battle to the opponent.
async function processLiveTimeout(row: any) {
  if (row.status !== 'active') return row;
  const state = parse(row.state, null);
  const dl = Number(state?.deadline || row.deadline || 0);
  if (!state || !dl || now() < dl) return row;
  const timerCfg = await getTurnTimerConfig();
  const sides = [liveSide(state, row.p1), liveSide(state, row.p2)];
  const needsChoice = (s: any) => state.phase !== 'switch' || liveActive(s).hp <= 0;
  let filled = false;
  const forfeiters: any[] = [];
  for (const side of sides)
    if (needsChoice(side) && !side.choice) {
      side.timeoutStreak = nextTimeoutStreak(side.timeoutStreak || 0, true);
      if (timeoutForfeits(side.timeoutStreak, timerCfg)) { forfeiters.push(side); continue; }
      side.choice = autoLiveChoice(side, state.phase);
      state.log.push((side.choice.type === 'pass'
        ? `⏰ הזמן של ${side.name} נגמר — התור אבד.`
        : `⏰ הזמן של ${side.name} נגמר — החלפה אוטומטית.`)
        + (timerCfg.timeoutsToForfeit > 0
          ? ` (אזהרה ${side.timeoutStreak}/${timerCfg.timeoutsToForfeit})` : ''));
      filled = true;
    }
  if (forfeiters.length) {
    for (const side of forfeiters)
      state.log.push(`⏰ הזמן של ${side.name} נגמר ${side.timeoutStreak} פעמים ברצף — הקרב אבוד בגלל חוסר פעולה!`);
    // Both sides forfeiting on the same deadline: remaining-HP
    // fraction decides, exact tie goes to p2 (defender), as in a
    // double KO.
    const winner = forfeiters.length === 1
      ? sides.find(s => s !== forfeiters[0])!
      : (() => {
          const frac = (s: any) => s.team.reduce(
            (sum: number, f: any) => sum + f.hp / f.maxHp, 0);
          return frac(sides[0]) > frac(sides[1]) ? sides[0] : sides[1];
        })();
    await finishLive(row, state, winner.userId, 'timeout-forfeit');
    return await one('SELECT * FROM pvp_live WHERE id=?', [row.id]) || row;
  }
  if (filled) await resolveLiveTurn(row, state);
  return await one('SELECT * FROM pvp_live WHERE id=?', [row.id]) || row;
}
async function liveView(row: any, viewerId: string) {
  const state = parse(row.state, {});
  const cfg = await round4Cfg();
  const rules = sanitizePvpRules(parse(row.rules, {}), cfg);
  const me = liveSide(state, viewerId);
  const foeId = viewerId === row.p1 ? row.p2 : row.p1;
  const foe = liveSide(state, foeId);
  const fighterPub = (f: any) => f && ({ ...f,
    statusTags: statusTagsOf(liveCombatant({ ...f })),
    ailments: ailmentsDetail(liveCombatant({ ...f })) });
  const sidePub = (side: any, isMe: boolean) => side && ({
    userId: side.userId, name: side.name, username: side.username, active: side.active,
    team: side.team.map(fighterPub),
    aliveCount: liveAlive(side).length,
    timeoutStreak: side.timeoutStreak || 0,
    chosen: !!side.choice,
    choice: isMe ? side.choice : null, // never leak the opponent's pick
    needsSwitch: state.phase === 'switch' && liveActive(side).hp <= 0,
  });
  const moveDetails = [];
  if (me && liveActive(me)) {
    for (const m of liveActive(me).moves || []) {
      const md: any = await moveDef(m);
      const maxPp = Math.max(1, Number(md.pp) || 20);
      md.maxPp = maxPp;
      md.currentPp = Math.max(0, Math.min(maxPp, liveActive(me).pp?.[m] ?? maxPp));
      md.pp = md.currentPp;
      const rawEff = foe && liveActive(foe) ? typeEffectiveness(md.type, liveActive(foe).types) : 1;
      md.typeImmune = !!(foe && liveActive(foe))
        && typeImmunityBlocksMove(md, liveActive(me).types, rawEff);
      md.eff = isStatusMoveDef(md) ? (md.typeImmune ? 0 : 1) : rawEff;
      md.stab = !isStatusMoveDef(md) && liveActive(me).types.includes(md.type);
      moveDetails.push(md);
    }
  }
  return {
    id: row.id, status: row.status, winner: row.winner || null,
    iWon: row.status === 'finished' ? row.winner === viewerId : null,
    rules, rulesHe: pvpRulesHe(rules), phase: state.phase, turn: state.turn,
    deadline: Number(state.deadline || row.deadline || 0), serverTime: now(),
    turnTimeoutSec: (await getTurnTimerConfig()).enabled ? (await getTurnTimerConfig()).seconds : 0,
    timeoutsToForfeit: (await getTurnTimerConfig()).timeoutsToForfeit,
    rewards: { winSilver: cfg.pvpWinSilver, winGold: cfg.pvpWinGold, loseSilver: cfg.pvpLoseSilver },
    me: sidePub(me, true), opponent: sidePub(foe, false),
    moveDetails, inventory: rules.noItems ? [] : await inventory(viewerId),
    log: (state.log || []).slice(-30),
    finishReason: state.finishReason || null,
    createdAt: Number(row.created_at), finishedAt: Number(row.finished_at || 0),
  };
}
async function activeLiveFor(userId: string) {
  return one("SELECT * FROM pvp_live WHERE status='active' AND (p1=? OR p2=?) ORDER BY created_at DESC LIMIT 1",
    [userId, userId]).catch(() => null);
}
app.get('/api/pvp/live', auth, wrap(async (req: any, res: any) => {
  const cfg = await round4Cfg();
  await run("UPDATE pvp_invites SET status='expired' WHERE status='pending' AND expires_at>0 AND expires_at<?", [now()]).catch(() => {});
  const onlineRows = await q(`SELECT id, username, trainer_name, level, title, device, last_seen, is_admin, role
    FROM users WHERE id != ? AND last_seen > ? ORDER BY level DESC LIMIT 50`,
    [req.user.id, now() - 10 * 60 * 1000]);
  const players = [];
  for (const u of onlineRows) {
    const teamCount = await one("SELECT COUNT(*) AS c FROM pokemon_instances WHERE user_id=? AND location='team'", [u.id]);
    players.push({ id: u.id, username: u.username, trainerName: u.trainer_name, level: u.level,
      title: u.title || '', device: u.device || '', role: roleOf(u), isAdmin: roleOf(u) === 'admin',
      teamCount: Number(teamCount?.c || 0), inBattle: !!(await activeLiveFor(u.id)) });
  }
  const inviteRows = await q(`SELECT i.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name
    FROM pvp_invites i JOIN users fu ON fu.id=i.from_user JOIN users tu ON tu.id=i.to_user
    WHERE (i.from_user=? OR i.to_user=?) AND i.status='pending' ORDER BY i.created_at DESC LIMIT 20`,
    [req.user.id, req.user.id]).catch(() => []);
  const invites = inviteRows.map((i: any) => {
    const rules = sanitizePvpRules(parse(i.rules, {}), cfg);
    return { id: i.id, fromUser: i.from_user, toUser: i.to_user, fromName: i.from_name,
      toName: i.to_name, incoming: i.to_user === req.user.id, rules, rulesHe: pvpRulesHe(rules),
      createdAt: Number(i.created_at), expiresAt: Number(i.expires_at) };
  });
  let active = await activeLiveFor(req.user.id);
  if (active) active = await withLiveLock(active.id, () => processLiveTimeout(active));
  const history = await q(`SELECT * FROM battle_history WHERE user_id=? AND kind='pvp'
    ORDER BY created_at DESC LIMIT 20`, [req.user.id]);
  const stats = parse(req.user.stats, {});
  res.json({ enabled: cfg.pvpEnabled, players, invites,
    activeBattle: active && active.status === 'active' ? await liveView(active, req.user.id) : null,
    config: { turnTimeoutSec: (await getTurnTimerConfig()).enabled ? (await getTurnTimerConfig()).seconds : 0, inviteTimeoutSec: cfg.pvpInviteTimeoutSec,
      winSilver: cfg.pvpWinSilver, winGold: cfg.pvpWinGold, loseSilver: cfg.pvpLoseSilver,
      allowLegendary: cfg.pvpAllowLegendary, allowItems: cfg.pvpAllowItems },
    myStats: { wins: Number(stats.pvpWins || 0), liveWins: Number(stats.pvpLiveWins || 0),
      losses: Number(stats.pvpLosses || 0) },
    history });
}));
app.post('/api/pvp/invite', auth, wrap(async (req: any, res: any) => {
  const cfg = await round4Cfg();
  if (!cfg.pvpEnabled) return res.status(403).json({ error: 'PvP חי כבוי על ידי ההנהלה' });
  const toUser = String(req.body.toUser || '');
  const target = await one('SELECT * FROM users WHERE id=?', [toUser]);
  if (!target || target.id === req.user.id) return res.status(400).json({ error: 'בחר שחקן אחר לאתגר' });
  if (await isBlockedBy(toUser, req.user.id))
    return res.status(403).json({ error: 'המשתמש חסם אותך — אי אפשר לאתגר אותו' });
  if (await activeLiveFor(req.user.id)) return res.status(409).json({ error: 'אתה כבר בקרב PvP חי' });
  if (await activeLiveFor(toUser)) return res.status(409).json({ error: `${target.trainer_name} כבר בקרב PvP חי` });
  const rules = sanitizePvpRules(req.body.rules, cfg);
  const snap: any = await pvpTeamSnapshot(req.user.id, rules);
  if (snap.error) return res.status(400).json({ error: snap.error });
  const existing = await one(`SELECT id FROM pvp_invites WHERE from_user=? AND to_user=?
    AND status='pending' AND expires_at>?`, [req.user.id, toUser, now()]).catch(() => null);
  if (existing) return res.status(409).json({ error: 'כבר שלחת הזמנה לשחקן הזה — ממתין לתשובה' });
  const id = uid();
  await run('INSERT INTO pvp_invites (id,from_user,to_user,rules,created_at,expires_at) VALUES (?,?,?,?,?,?)',
    [id, req.user.id, toUser, JSON.stringify(rules), now(), now() + cfg.pvpInviteTimeoutSec * 1000]);
  await notify(toUser, `⚔️ ${req.user.trainer_name} מאתגר אותך לקרב PvP חי! (${pvpRulesHe(rules)})`, 'pvp');
  res.json({ ok: true, id, rules, rulesHe: pvpRulesHe(rules) });
}));
app.post('/api/pvp/invites/:id/respond', auth, wrap(async (req: any, res: any) => {
  const cfg = await round4Cfg();
  const invite = await one('SELECT * FROM pvp_invites WHERE id=?', [req.params.id]).catch(() => null);
  if (!invite || invite.status !== 'pending')
    return res.status(404).json({ error: 'ההזמנה לא זמינה' });
  if (Number(invite.expires_at) && Number(invite.expires_at) < now()) {
    await run("UPDATE pvp_invites SET status='expired' WHERE id=?", [invite.id]);
    return res.status(410).json({ error: 'ההזמנה פגה' });
  }
  if (!req.body.accept) {
    if (req.user.id !== invite.to_user && req.user.id !== invite.from_user)
      return res.status(403).json({ error: 'ההזמנה לא שלך' });
    const cancelled = req.user.id === invite.from_user;
    await run("UPDATE pvp_invites SET status=? WHERE id=?", [cancelled ? 'cancelled' : 'declined', invite.id]);
    await notify(cancelled ? invite.to_user : invite.from_user,
      cancelled ? 'הזמנת ה־PvP בוטלה' : `${req.user.trainer_name} דחה את אתגר ה־PvP`, 'pvp');
    return res.json({ ok: true, status: cancelled ? 'cancelled' : 'declined' });
  }
  if (req.user.id !== invite.to_user) return res.status(403).json({ error: 'רק המוזמן יכול לקבל' });
  if (await activeLiveFor(invite.from_user) || await activeLiveFor(invite.to_user))
    return res.status(409).json({ error: 'אחד השחקנים כבר בקרב PvP חי' });
  const rules = sanitizePvpRules(parse(invite.rules, {}), cfg);
  const [snap1, snap2]: any[] = await Promise.all([
    pvpTeamSnapshot(invite.from_user, rules), pvpTeamSnapshot(invite.to_user, rules)]);
  if (snap1.error) return res.status(400).json({ error: `הצוות של המאתגר לא תקין: ${snap1.error}` });
  if (snap2.error) return res.status(400).json({ error: snap2.error });
  const [u1, u2] = await Promise.all([
    one('SELECT * FROM users WHERE id=?', [invite.from_user]),
    one('SELECT * FROM users WHERE id=?', [invite.to_user])]);
  const sideOf = (u: any, snap: any) => ({ userId: u.id, name: u.trainer_name,
    username: u.username, team: snap.fighters, active: 0, choice: null,
    timeoutStreak: 0 });
  const state: any = {
    sides: { [u1.id]: sideOf(u1, snap1), [u2.id]: sideOf(u2, snap2) },
    phase: 'choose', turn: 1, winner: null,
    deadline: turnDeadline(await getTurnTimerConfig()),
    log: [`⚔️ קרב PvP חי התחיל: ${u1.trainer_name} מול ${u2.trainer_name}! (${pvpRulesHe(rules)})`,
      `${u1.trainer_name} שולח את ${snap1.fighters[0].name}!`,
      `${u2.trainer_name} שולח את ${snap2.fighters[0].name}!`],
  };
  // Opening switch-in abilities in speed order (slower weather wins).
  state.field = defaultField();
  state.fieldPlayerId = u1.id;
  state.log.push(...applyEntryAbilities(
    snap1.fighters[0], snap2.fighters[0], state.field,
    { aSide: state.field.player, bSide: state.field.foe }));
  const battleId = uid();
  await run(`INSERT INTO pvp_live (id,p1,p2,rules,state,status,turn,deadline,created_at,updated_at)
    VALUES (?,?,?,?,?,'active',1,?,?,?)`,
    [battleId, u1.id, u2.id, JSON.stringify(rules), JSON.stringify(state),
     state.deadline, now(), now()]);
  await run("UPDATE pvp_invites SET status='accepted', battle_id=? WHERE id=?", [battleId, invite.id]);
  await notify(invite.from_user, `⚔️ ${u2.trainer_name} קיבל את האתגר — הקרב החי התחיל!`, 'pvp');
  const row = await one('SELECT * FROM pvp_live WHERE id=?', [battleId]);
  res.json({ ok: true, battle: await liveView(row, req.user.id) });
}));
app.get('/api/pvp/live/:id', auth, wrap(async (req: any, res: any) => {
  let row = await one('SELECT * FROM pvp_live WHERE id=?', [req.params.id]).catch(() => null);
  if (!row) return res.status(404).json({ error: 'הקרב לא נמצא' });
  if (row.p1 !== req.user.id && row.p2 !== req.user.id && !can(req.user, 'panel'))
    return res.status(403).json({ error: 'הקרב לא שלך' });
  row = await withLiveLock(row.id, () => processLiveTimeout(row));
  res.json({ battle: await liveView(row, req.user.id) });
}));
app.post('/api/pvp/live/:id/action', auth, wrap(async (req: any, res: any) => {
  const result: any = await withLiveLock(req.params.id, async () => {
    let row = await one('SELECT * FROM pvp_live WHERE id=?', [req.params.id]).catch(() => null);
    if (!row) return { status: 404, error: 'הקרב לא נמצא' };
    if (row.p1 !== req.user.id && row.p2 !== req.user.id)
      return { status: 403, error: 'הקרב לא שלך' };
    row = await processLiveTimeout(row);
    if (row.status !== 'active') return { battle: await liveView(row, req.user.id) };
    const cfg = await round4Cfg();
    const rules = sanitizePvpRules(parse(row.rules, {}), cfg);
    const state = parse(row.state, {});
    const me = liveSide(state, req.user.id);
    const foe = liveSide(state, req.user.id === row.p1 ? row.p2 : row.p1);
    const type = String(req.body.type || '');
    if (type === 'surrender') {
      state.log.push(`🏳️ ${me.name} נכנע.`);
      await finishLive(row, state, foe.userId, 'surrender');
      const fresh = await one('SELECT * FROM pvp_live WHERE id=?', [row.id]);
      return { battle: await liveView(fresh, req.user.id) };
    }
    const needsSwitch = state.phase === 'switch' && liveActive(me).hp <= 0;
    if (state.phase === 'switch' && !needsSwitch)
      return { status: 409, error: 'ממתין שהיריב יחליף פוקימון' };
    let choice: any = null;
    if (type === 'move') {
      if (needsSwitch) return { status: 409, error: 'הפוקימון שלך מעולף — בחר חלופה' };
      const move = String(req.body.move || '');
      if (!liveActive(me).moves.includes(move))
        return { status: 400, error: 'מהלך לא תקין לפוקימון הפעיל' };
      choice = { type: 'move', move };
    } else if (type === 'switch') {
      const index = Math.floor(Number(req.body.index));
      const target = me.team[index];
      if (!target || target.hp <= 0 || index === me.active)
        return { status: 400, error: 'החלפה לא תקינה' };
      const vol = ensureVolatile(liveActive(me).volatile);
      if (!needsSwitch && (vol.trapTurns > 0 || vol.ingrain))
        return { status: 400, error: vol.ingrain ? 'הפוקימון מושרש ולא יכול להתחלף' : 'הפוקימון לכוד ולא יכול להתחלף' };
      choice = { type: 'switch', index };
    } else if (type === 'item') {
      if (needsSwitch) return { status: 409, error: 'הפוקימון שלך מעולף — בחר חלופה' };
      if (rules.noItems) return { status: 403, error: 'החוקים אוסרים פריטים בקרב הזה' };
      const item = await getItem(String(req.body.itemId || ''));
      if (!item || !['heal', 'revive', 'cure', 'food'].includes(item.kind))
        return { status: 400, error: 'פריט לא שמיש בקרב' };
      if ((await itemQty(req.user.id, item.id)) < 1)
        return { status: 400, error: 'הפריט לא בתיק' };
      const targetIndex = req.body.targetIndex === undefined
        ? me.active : Math.floor(Number(req.body.targetIndex));
      const target = me.team[targetIndex];
      if (!target) return { status: 400, error: 'יעד לא תקין' };
      if (item.kind === 'revive' && target.hp > 0)
        return { status: 400, error: 'הפוקימון לא מעולף' };
      if (item.kind !== 'revive' && target.hp <= 0)
        return { status: 400, error: 'הפוקימון מעולף — צריך החייאה' };
      if ((item.kind === 'heal' || item.kind === 'food') && healWouldWaste(target.hp, target.maxHp))
        return { status: 400, error: 'ה־HP כמעט מלא — הפריט לא ינוצל' };
      choice = { type: 'item', itemId: item.id, targetIndex };
    } else return { status: 400, error: 'פעולה לא מוכרת' };
    me.choice = choice;
    me.timeoutStreak = 0; // a manual in-time choice resets the streak
    const bothChosen = [me, foe].every((s: any) =>
      state.phase !== 'switch' ? !!s.choice
        : liveActive(s).hp > 0 || !!s.choice);
    if (bothChosen) await resolveLiveTurn(row, state);
    else await saveLive(row, state);
    const fresh = await one('SELECT * FROM pvp_live WHERE id=?', [row.id]);
    return { battle: await liveView(fresh, req.user.id) };
  });
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
}));

// ---------- round 4: guilds (קבוצות) ----------
async function myGuildRow(userId: string) {
  return one(`SELECT g.*, m.role AS my_role FROM guild_members m
    JOIN guilds g ON g.id=m.guild_id WHERE m.user_id=?`, [userId]).catch(() => null);
}
async function myGuildMini(userId: string) {
  const g = await myGuildRow(userId);
  if (!g) return null;
  const count = await one('SELECT COUNT(*) AS c FROM guild_members WHERE guild_id=?', [g.id]);
  return { id: g.id, name: g.name, tag: g.tag, role: g.my_role,
    roleHe: GUILD_ROLE_HE[g.my_role] || g.my_role, members: Number(count?.c || 0),
    banner: sanitizeStallBanner(g.banner) };
}
async function guildPub(g: any, viewerId: string) {
  const [count, leader, mine] = await Promise.all([
    one('SELECT COUNT(*) AS c FROM guild_members WHERE guild_id=?', [g.id]),
    one('SELECT trainer_name, username FROM users WHERE id=?', [g.leader_id]),
    one('SELECT role FROM guild_members WHERE guild_id=? AND user_id=?', [g.id, viewerId]).catch(() => null),
  ]);
  return { id: g.id, name: g.name, tag: g.tag || '', description: g.description || '',
    banner: sanitizeStallBanner(g.banner), leaderId: g.leader_id,
    leaderName: leader?.trainer_name || '', joinPolicy: sanitizeJoinPolicy(g.join_policy),
    joinPolicyHe: JOIN_POLICY_HE[sanitizeJoinPolicy(g.join_policy)],
    treasurySilver: Number(g.treasury_silver || 0), treasuryGold: Number(g.treasury_gold || 0),
    muted: !!Number(g.muted), members: Number(count?.c || 0),
    myRole: mine?.role || null, createdAt: Number(g.created_at) };
}
app.get('/api/guilds', auth, wrap(async (req: any, res: any) => {
  const cfg = await round4Cfg();
  const rows = await q('SELECT * FROM guilds ORDER BY treasury_silver DESC, created_at LIMIT 100').catch(() => []);
  const guilds = await Promise.all(rows.map((g: any) => guildPub(g, req.user.id)));
  guilds.sort((a: any, b: any) => b.members - a.members || b.treasurySilver - a.treasurySilver);
  const my = await myGuildRow(req.user.id);
  const myRequests = await q(`SELECT r.*, g.name AS guild_name FROM guild_requests r
    JOIN guilds g ON g.id=r.guild_id WHERE r.user_id=? AND r.status='pending'
    ORDER BY r.created_at DESC`, [req.user.id]).catch(() => []);
  res.json({ enabled: cfg.guildsEnabled, createGold: cfg.guildCreateGold,
    maxMembers: cfg.guildMaxMembers, guilds,
    myGuild: my ? await guildPub(my, req.user.id) : null,
    myRequests: myRequests.map((r: any) => ({ id: r.id, guildId: r.guild_id,
      guildName: r.guild_name, kind: r.kind, createdAt: Number(r.created_at) })) });
}));
app.get('/api/guilds/:id', auth, wrap(async (req: any, res: any) => {
  const g = await one('SELECT * FROM guilds WHERE id=?', [req.params.id]).catch(() => null);
  if (!g) return res.status(404).json({ error: 'הקבוצה לא נמצאה' });
  const pub = await guildPub(g, req.user.id);
  const members = await q(`SELECT m.user_id AS id, m.role, m.joined_at, u.username, u.trainer_name,
      u.level, u.title, u.device, u.last_seen, u.profile_pic, u.profile_frame, u.trainer_avatar
    FROM guild_members m JOIN users u ON u.id=m.user_id WHERE m.guild_id=?
    ORDER BY CASE m.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END, u.level DESC`, [g.id]);
  const isMember = !!pub.myRole;
  const [messages, donations, requests] = isMember ? await Promise.all([
    q('SELECT * FROM guild_messages WHERE guild_id=? ORDER BY created_at DESC LIMIT 60', [g.id]),
    q(`SELECT d.*, u.trainer_name FROM guild_donations d JOIN users u ON u.id=d.user_id
       WHERE d.guild_id=? ORDER BY d.created_at DESC LIMIT 20`, [g.id]),
    guildRoleRank(pub.myRole) >= 2
      ? q(`SELECT r.*, u.trainer_name, u.level FROM guild_requests r
           JOIN users u ON u.id=r.user_id WHERE r.guild_id=? AND r.status='pending'
           ORDER BY r.created_at`, [g.id])
      : Promise.resolve([]),
  ]) : [[], [], []];
  res.json({ guild: pub,
    members: members.map((m: any) => ({ ...m, profile_pic: userImageUrl(m.id, 'profile', m.profile_pic || ''), roleHe: GUILD_ROLE_HE[m.role] || m.role,
      online: Number(m.last_seen || 0) > now() - 10 * 60 * 1000, me: m.id === req.user.id })),
    messages: [...messages].reverse(), donations,
    requests: requests.map((r: any) => ({ id: r.id, userId: r.user_id, kind: r.kind,
      trainerName: r.trainer_name, level: r.level, createdAt: Number(r.created_at) })) });
}));
app.post('/api/guilds', auth, wrap(async (req: any, res: any) => {
  const cfg = await round4Cfg();
  if (!cfg.guildsEnabled) return res.status(403).json({ error: 'קבוצות כבויות על ידי ההנהלה' });
  if (await myGuildRow(req.user.id)) return res.status(409).json({ error: 'אתה כבר חבר בקבוצה — עזוב אותה קודם' });
  const name = (await moderate(req.user, 'guild',
    String(req.body.name || '').normalize('NFC').trim().slice(0, 30))).body;
  if (name.length < 3) return res.status(400).json({ error: 'שם קבוצה: לפחות 3 תווים' });
  const tag = sanitizeGuildTag(req.body.tag);
  if (!tag) return res.status(400).json({ error: 'תג קבוצה: 1–5 אותיות/מספרים' });
  const exists = await one('SELECT id FROM guilds WHERE lower(name)=lower(?)', [name]).catch(() => null);
  if (exists) return res.status(409).json({ error: 'שם הקבוצה תפוס' });
  const fresh = await one('SELECT gold FROM users WHERE id=?', [req.user.id]);
  if (Number(fresh.gold) < cfg.guildCreateGold)
    return res.status(400).json({ error: `יצירת קבוצה עולה ${cfg.guildCreateGold} זהב — אין לך מספיק` });
  // (final charge is conditional inside the tx below)
  const desc = (await moderate(req.user, 'guild',
    String(req.body.description || '').normalize('NFC').trim().slice(0, 300))).body;
  const id = uid();
  const created = await tx(async () => {
    if (await myGuildRow(req.user.id)) return 'member';
    if (cfg.guildCreateGold
      && (await tryDebitCurrency(req.user.id, 'gold', cfg.guildCreateGold)) === null)
      return 'funds';
    await run(`INSERT INTO guilds (id,name,tag,description,banner,leader_id,join_policy,created_at)
      VALUES (?,?,?,?,?,?,?,?)`,
      [id, name, tag, desc, sanitizeStallBanner(req.body.banner), req.user.id,
       sanitizeJoinPolicy(req.body.joinPolicy), now()]);
    await run('INSERT INTO guild_members (user_id,guild_id,role,joined_at) VALUES (?,?,?,?)',
      [req.user.id, id, 'leader', now()]);
    await run('INSERT INTO guild_messages (id,guild_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), id, null, 'מערכת', `🛡️ הקבוצה "${name}" [${tag}] נוסדה על ידי ${req.user.trainer_name}!`, now()]);
    return 'ok';
  }).catch((e: any) => {
    if (/unique|duplicate|constraint/i.test(String(e?.message || e))) return 'taken';
    throw e;
  });
  if (created === 'member') return res.status(409).json({ error: 'אתה כבר חבר בקבוצה — עזוב אותה קודם' });
  if (created === 'funds')
    return res.status(400).json({ error: `יצירת קבוצה עולה ${cfg.guildCreateGold} זהב — אין לך מספיק` });
  if (created === 'taken') return res.status(409).json({ error: 'שם הקבוצה תפוס' });
  await systemChat(`🛡️ קבוצה חדשה נוסדה: ${name} [${tag}]!`).catch(() => {});
  const g = await one('SELECT * FROM guilds WHERE id=?', [id]);
  res.json({ ok: true, guild: await guildPub(g, req.user.id), costGold: cfg.guildCreateGold });
}));
async function guildActor(req: any, res: any, minRank = 1) {
  const g = await one('SELECT * FROM guilds WHERE id=?', [req.params.id]).catch(() => null);
  if (!g) { res.status(404).json({ error: 'הקבוצה לא נמצאה' }); return null; }
  const member = await one('SELECT role FROM guild_members WHERE guild_id=? AND user_id=?',
    [g.id, req.user.id]).catch(() => null);
  if (!member || guildRoleRank(member.role) < minRank) {
    res.status(403).json({ error: minRank >= 2 ? 'צריך להיות קצין או מנהיג' : 'אינך חבר בקבוצה' });
    return null;
  }
  return { g, role: member.role };
}
app.put('/api/guilds/:id', auth, wrap(async (req: any, res: any) => {
  const ctx = await guildActor(req, res, 2); if (!ctx) return;
  const desc = req.body.description === undefined ? ctx.g.description
    : (await moderate(req.user, 'guild', String(req.body.description).normalize('NFC').trim().slice(0, 300))).body;
  const tag = req.body.tag === undefined ? ctx.g.tag : sanitizeGuildTag(req.body.tag);
  if (!tag) return res.status(400).json({ error: 'תג קבוצה לא תקין' });
  await run('UPDATE guilds SET description=?, tag=?, banner=?, join_policy=? WHERE id=?',
    [desc, tag, sanitizeStallBanner(req.body.banner ?? ctx.g.banner),
     sanitizeJoinPolicy(req.body.joinPolicy ?? ctx.g.join_policy), ctx.g.id]);
  const g = await one('SELECT * FROM guilds WHERE id=?', [ctx.g.id]);
  res.json({ ok: true, guild: await guildPub(g, req.user.id) });
}));
app.post('/api/guilds/:id/join', auth, wrap(async (req: any, res: any) => {
  const cfg = await round4Cfg();
  const g = await one('SELECT * FROM guilds WHERE id=?', [req.params.id]).catch(() => null);
  if (!g) return res.status(404).json({ error: 'הקבוצה לא נמצאה' });
  if (await myGuildRow(req.user.id)) return res.status(409).json({ error: 'אתה כבר חבר בקבוצה אחרת' });
  const count = await one('SELECT COUNT(*) AS c FROM guild_members WHERE guild_id=?', [g.id]);
  if (Number(count?.c || 0) >= cfg.guildMaxMembers)
    return res.status(400).json({ error: `הקבוצה מלאה (${cfg.guildMaxMembers} חברים)` });
  const policy = sanitizeJoinPolicy(g.join_policy);
  if (policy === 'invite')
    return res.status(403).json({ error: 'הקבוצה בהזמנה בלבד — בקש מקצין להזמין אותך' });
  if (policy === 'request') {
    const existing = await one(`SELECT id FROM guild_requests WHERE guild_id=? AND user_id=?
      AND kind='request' AND status='pending'`, [g.id, req.user.id]).catch(() => null);
    if (existing) return res.status(409).json({ error: 'כבר שלחת בקשת הצטרפות — ממתין לאישור' });
    await run('INSERT INTO guild_requests (id,guild_id,user_id,kind,created_at) VALUES (?,?,?,?,?)',
      [uid(), g.id, req.user.id, 'request', now()]);
    const officers = await q("SELECT user_id FROM guild_members WHERE guild_id=? AND role IN ('leader','officer')", [g.id]);
    for (const o of officers)
      await notify(o.user_id, `🛡️ ${req.user.trainer_name} מבקש להצטרף לקבוצה ${g.name}`, 'events');
    return res.json({ ok: true, status: 'requested' });
  }
  await run('INSERT INTO guild_members (user_id,guild_id,role,joined_at) VALUES (?,?,?,?)',
    [req.user.id, g.id, 'member', now()]);
  await run('INSERT INTO guild_messages (id,guild_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), g.id, null, 'מערכת', `🎉 ${req.user.trainer_name} הצטרף לקבוצה!`, now()]);
  res.json({ ok: true, status: 'joined', guild: await guildPub(g, req.user.id) });
}));
app.post('/api/guilds/:id/invite', auth, wrap(async (req: any, res: any) => {
  const ctx = await guildActor(req, res, 2); if (!ctx) return;
  const target = await one('SELECT * FROM users WHERE id=?', [String(req.body.userId || '')]);
  if (!target) return res.status(404).json({ error: 'השחקן לא נמצא' });
  if (await myGuildRow(target.id)) return res.status(409).json({ error: `${target.trainer_name} כבר חבר בקבוצה` });
  if (await isBlockedBy(target.id, req.user.id))
    return res.status(403).json({ error: 'המשתמש חסם אותך' });
  const existing = await one(`SELECT id FROM guild_requests WHERE guild_id=? AND user_id=?
    AND kind='invite' AND status='pending'`, [ctx.g.id, target.id]).catch(() => null);
  if (existing) return res.status(409).json({ error: 'כבר נשלחה הזמנה לשחקן הזה' });
  await run('INSERT INTO guild_requests (id,guild_id,user_id,kind,invited_by,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), ctx.g.id, target.id, 'invite', req.user.id, now()]);
  await notify(target.id, `🛡️ הוזמנת להצטרף לקבוצה ${ctx.g.name} [${ctx.g.tag}]!`, 'events');
  res.json({ ok: true });
}));
app.post('/api/guilds/requests/:id/respond', auth, wrap(async (req: any, res: any) => {
  const cfg = await round4Cfg();
  const r = await one('SELECT * FROM guild_requests WHERE id=?', [req.params.id]).catch(() => null);
  if (!r || r.status !== 'pending') return res.status(404).json({ error: 'הבקשה לא זמינה' });
  const g = await one('SELECT * FROM guilds WHERE id=?', [r.guild_id]);
  if (!g) return res.status(404).json({ error: 'הקבוצה לא נמצאה' });
  const accept = !!req.body.accept;
  if (r.kind === 'invite') {
    if (r.user_id !== req.user.id) return res.status(403).json({ error: 'ההזמנה לא שלך' });
  } else {
    const member = await one('SELECT role FROM guild_members WHERE guild_id=? AND user_id=?',
      [g.id, req.user.id]).catch(() => null);
    if (!member || guildRoleRank(member.role) < 2)
      return res.status(403).json({ error: 'רק קצין או מנהיג מאשר בקשות' });
  }
  if (!accept) {
    await run("UPDATE guild_requests SET status='declined' WHERE id=?", [r.id]);
    return res.json({ ok: true, status: 'declined' });
  }
  if (await myGuildRow(r.user_id)) {
    await run("UPDATE guild_requests SET status='declined' WHERE id=?", [r.id]);
    return res.status(409).json({ error: 'השחקן כבר חבר בקבוצה אחרת' });
  }
  const count = await one('SELECT COUNT(*) AS c FROM guild_members WHERE guild_id=?', [g.id]);
  if (Number(count?.c || 0) >= cfg.guildMaxMembers)
    return res.status(400).json({ error: 'הקבוצה מלאה' });
  const joiner = await one('SELECT trainer_name FROM users WHERE id=?', [r.user_id]);
  await tx(async () => {
    await run("UPDATE guild_requests SET status='accepted' WHERE id=?", [r.id]);
    await run('INSERT INTO guild_members (user_id,guild_id,role,joined_at) VALUES (?,?,?,?)',
      [r.user_id, g.id, 'member', now()]);
    await run('INSERT INTO guild_messages (id,guild_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), g.id, null, 'מערכת', `🎉 ${joiner?.trainer_name || 'מאמן חדש'} הצטרף לקבוצה!`, now()]);
  });
  if (r.kind === 'request') await notify(r.user_id, `🛡️ בקשתך אושרה — ברוך הבא לקבוצה ${g.name}!`, 'events');
  res.json({ ok: true, status: 'joined' });
}));
app.post('/api/guilds/:id/leave', auth, wrap(async (req: any, res: any) => {
  const ctx = await guildActor(req, res, 1); if (!ctx) return;
  const members = await q('SELECT * FROM guild_members WHERE guild_id=? ORDER BY joined_at', [ctx.g.id]);
  if (members.length <= 1) {
    await tx(async () => {
      await run('DELETE FROM guild_members WHERE guild_id=?', [ctx.g.id]);
      await run('DELETE FROM guild_messages WHERE guild_id=?', [ctx.g.id]);
      await run('DELETE FROM guild_requests WHERE guild_id=?', [ctx.g.id]);
      await run('DELETE FROM guilds WHERE id=?', [ctx.g.id]);
    });
    return res.json({ ok: true, status: 'disbanded' });
  }
  let newLeader: any = null;
  if (ctx.role === 'leader') {
    // Leadership passes to the senior officer, else the oldest member.
    newLeader = members.find((m: any) => m.user_id !== req.user.id && m.role === 'officer')
      || members.find((m: any) => m.user_id !== req.user.id);
  }
  await tx(async () => {
    await run('DELETE FROM guild_members WHERE user_id=?', [req.user.id]);
    if (newLeader) {
      await run("UPDATE guild_members SET role='leader' WHERE user_id=?", [newLeader.user_id]);
      await run('UPDATE guilds SET leader_id=? WHERE id=?', [newLeader.user_id, ctx.g.id]);
    }
    await run('INSERT INTO guild_messages (id,guild_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), ctx.g.id, null, 'מערכת', `👋 ${req.user.trainer_name} עזב את הקבוצה.`, now()]);
  });
  if (newLeader) await notify(newLeader.user_id, `👑 הפכת למנהיג הקבוצה ${ctx.g.name}!`, 'events');
  res.json({ ok: true, status: 'left' });
}));
app.post('/api/guilds/:id/kick', auth, wrap(async (req: any, res: any) => {
  const ctx = await guildActor(req, res, 2); if (!ctx) return;
  const targetId = String(req.body.userId || '');
  const target = await one('SELECT role FROM guild_members WHERE guild_id=? AND user_id=?',
    [ctx.g.id, targetId]).catch(() => null);
  if (!target) return res.status(404).json({ error: 'החבר לא נמצא בקבוצה' });
  if (!canManageMember(ctx.role, target.role))
    return res.status(403).json({ error: 'אי אפשר להדיח חבר בדרגה שווה או גבוהה משלך' });
  const targetUser = await one('SELECT trainer_name FROM users WHERE id=?', [targetId]);
  await run('DELETE FROM guild_members WHERE user_id=?', [targetId]);
  await run('INSERT INTO guild_messages (id,guild_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), ctx.g.id, null, 'מערכת', `🚪 ${targetUser?.trainer_name || 'חבר'} הודח מהקבוצה.`, now()]);
  await notify(targetId, `הודחת מהקבוצה ${ctx.g.name}`, 'events');
  res.json({ ok: true });
}));
app.post('/api/guilds/:id/role', auth, wrap(async (req: any, res: any) => {
  const ctx = await guildActor(req, res, 3); if (!ctx) return; // leader only
  const targetId = String(req.body.userId || '');
  const role = ['officer', 'member', 'leader'].includes(req.body.role) ? req.body.role : null;
  if (!role) return res.status(400).json({ error: 'תפקיד לא תקין' });
  const target = await one('SELECT role FROM guild_members WHERE guild_id=? AND user_id=?',
    [ctx.g.id, targetId]).catch(() => null);
  if (!target) return res.status(404).json({ error: 'החבר לא נמצא בקבוצה' });
  if (targetId === req.user.id) return res.status(400).json({ error: 'אי אפשר לשנות את התפקיד של עצמך' });
  await tx(async () => {
    if (role === 'leader') {
      await run("UPDATE guild_members SET role='officer' WHERE user_id=?", [req.user.id]);
      await run('UPDATE guilds SET leader_id=? WHERE id=?', [targetId, ctx.g.id]);
    }
    await run('UPDATE guild_members SET role=? WHERE user_id=?', [role, targetId]);
  });
  await notify(targetId, `🛡️ התפקיד שלך בקבוצה ${ctx.g.name} עודכן ל${GUILD_ROLE_HE[role]}`, 'events');
  res.json({ ok: true, role });
}));
app.post('/api/guilds/:id/donate', auth, wrap(async (req: any, res: any) => {
  const ctx = await guildActor(req, res, 1); if (!ctx) return;
  const currency = req.body.currency === 'gold' ? 'gold' : 'silver';
  const amount = Math.floor(Number(req.body.amount) || 0);
  if (amount < 1) return res.status(400).json({ error: 'סכום תרומה לא תקין' });
  const donated = await tx(async () => {
    if ((await tryDebitCurrency(req.user.id, currency, amount)) === null) return false;
    await run(`UPDATE guilds SET treasury_${currency}=treasury_${currency}+? WHERE id=?`, [amount, ctx.g.id]);
    await run('INSERT INTO guild_donations (id,guild_id,user_id,currency,amount,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), ctx.g.id, req.user.id, currency, amount, now()]);
    await run('INSERT INTO guild_messages (id,guild_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), ctx.g.id, null, 'מערכת',
       `💰 ${req.user.trainer_name} תרם ${amount} ${currency === 'gold' ? 'זהב' : 'כסף'} לקופת הקבוצה!`, now()]);
    return true;
  });
  if (!donated)
    return res.status(400).json({ error: currency === 'gold' ? 'אין מספיק זהב' : 'אין מספיק כסף' });
  const g = await one('SELECT * FROM guilds WHERE id=?', [ctx.g.id]);
  res.json({ ok: true, guild: await guildPub(g, req.user.id) });
}));
app.post('/api/guilds/:id/messages', auth, wrap(async (req: any, res: any) => {
  const ctx = await guildActor(req, res, 1); if (!ctx) return;
  if (Number(ctx.g.muted) && guildRoleRank(ctx.role) < 2 && !can(req.user, 'moderation'))
    return res.status(403).json({ error: 'הקבוצה מושתקת על ידי ההנהלה — רק קצינים יכולים לכתוב' });
  if (Number(req.user.muted_until || 0) > now())
    return res.status(403).json({ error: 'הושתקת מהצ׳אט' });
  const raw = String(req.body.body || '').normalize('NFC').slice(0, 500).trim();
  if (!raw) return res.status(400).json({ error: 'הודעה ריקה' });
  const mod = await moderate(req.user, 'guild', raw);
  await run('INSERT INTO guild_messages (id,guild_id,user_id,username,body,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), ctx.g.id, req.user.id, req.user.trainer_name, mod.body, now()]);
  res.json({ ok: true, moderated: mod.flagged });
}));
// ---------- admin: guilds + live PvP (round 4) ----------
app.get('/api/admin/guilds', ...panel, wrap(async (req: any, res: any) => {
  const rows = await q('SELECT * FROM guilds ORDER BY created_at DESC LIMIT 100').catch(() => []);
  res.json({ guilds: await Promise.all(rows.map((g: any) => guildPub(g, req.user.id))) });
}));
app.post('/api/admin/guilds/:id/action', ...panel, wrap(async (req: any, res: any) => {
  const g = await one('SELECT * FROM guilds WHERE id=?', [req.params.id]).catch(() => null);
  if (!g) return res.status(404).json({ error: 'הקבוצה לא נמצאה' });
  const action = String(req.body.action || '');
  if (action === 'delete') {
    await tx(async () => {
      await run('DELETE FROM guild_members WHERE guild_id=?', [g.id]);
      await run('DELETE FROM guild_messages WHERE guild_id=?', [g.id]);
      await run('DELETE FROM guild_requests WHERE guild_id=?', [g.id]);
      await run('DELETE FROM guild_donations WHERE guild_id=?', [g.id]);
      await run('DELETE FROM guilds WHERE id=?', [g.id]);
    });
  } else if (action === 'mute' || action === 'unmute') {
    await run('UPDATE guilds SET muted=? WHERE id=?', [action === 'mute' ? 1 : 0, g.id]);
  } else if (action === 'rename') {
    const name = String(req.body.name || '').trim().slice(0, 30);
    if (name.length < 3) return res.status(400).json({ error: 'שם קצר מדי' });
    await run('UPDATE guilds SET name=? WHERE id=?', [name, g.id]);
  } else return res.status(400).json({ error: 'פעולה לא מוכרת' });
  await adminLog(req, 'guild.' + action, g.name, '');
  res.json({ ok: true });
}));
app.get('/api/admin/pvp', ...panel, wrap(async (_req: any, res: any) => {
  const battles = await q(`SELECT l.*, u1.trainer_name AS p1_name, u2.trainer_name AS p2_name
    FROM pvp_live l JOIN users u1 ON u1.id=l.p1 JOIN users u2 ON u2.id=l.p2
    ORDER BY l.created_at DESC LIMIT 50`).catch(() => []);
  const invites = await q(`SELECT i.*, fu.trainer_name AS from_name, tu.trainer_name AS to_name
    FROM pvp_invites i JOIN users fu ON fu.id=i.from_user JOIN users tu ON tu.id=i.to_user
    WHERE i.status='pending' ORDER BY i.created_at DESC LIMIT 50`).catch(() => []);
  res.json({ battles: battles.map((b: any) => ({ id: b.id, p1Name: b.p1_name, p2Name: b.p2_name,
      status: b.status, turn: b.turn, winner: b.winner, createdAt: Number(b.created_at) })),
    invites });
}));
app.post('/api/admin/pvp/:id/cancel', ...panel, wrap(async (req: any, res: any) => {
  const row = await one('SELECT * FROM pvp_live WHERE id=?', [req.params.id]).catch(() => null);
  if (!row || row.status !== 'active') return res.status(404).json({ error: 'אין קרב פעיל כזה' });
  await run("UPDATE pvp_live SET status='cancelled', finished_at=? WHERE id=?", [now(), row.id]);
  await notify(row.p1, 'קרב ה־PvP החי בוטל על ידי ההנהלה', 'pvp');
  await notify(row.p2, 'קרב ה־PvP החי בוטל על ידי ההנהלה', 'pvp');
  await adminLog(req, 'pvp.cancel', row.id, '');
  res.json({ ok: true });
}));

// ---------- guide / pokepedia ----------
app.get('/api/guide', auth, wrap(async (req: any, res: any) => {
  const [items, moveRows] = await Promise.all([
    getItems(),
    q('SELECT * FROM moves_cache ORDER BY name').catch(() => []),
  ]);
  // Guide moves come from the canonical PokeAPI snapshot (all 938 moves),
  // never from a stale DB cache row.
  const moves: Record<string, any> = {};
  for (const m of Object.values(CANONICAL_MOVES)) moves[m.name] = { ...m };
  for (const r of moveRows) if (!moves[r.name]) moves[r.name] = {
    name: r.name, type: r.type, power: r.power, accuracy: r.accuracy, pp: r.pp,
    cls: r.damage_class, ailment: r.ailment || '', ailmentChance: r.ailment_chance,
    flinchChance: r.flinch_chance, statChanges: parse(r.stat_changes, []),
    priority: r.priority || 0, drain: r.drain || 0, healing: r.healing || 0,
  };
  res.json({
    articles: GUIDE_ARTICLES,
    items: Object.values(items).filter((i: any) => i.active),
    moves: Object.values(moves).sort((a: any, b: any) => a.name.localeCompare(b.name)),
    typeChart: TYPE_CHART,
    types: Object.keys(TYPE_CHART),
    natures: Object.entries(NATURES).map(([id, n]: any) => ({ id, ...n })),
    regions: REGION_DEFS, gyms: ALL_GYMS, leagues: LEAGUES,
    achievements: ACHIEVEMENTS,
    farm: { plots: 6, berries: Object.entries(BERRY_GROW).map(([id, minutes]) => ({ id, minutes })),
      eggMinutes: 10, juice: '3 פירות Oran = לימונדה אחת' },
    legal: LEGAL_PAGES.map(p => ({ id: p.id, he: p.he, icon: p.icon })),
  });
}));
app.get('/api/legal/:id', auth, wrap(async (req: any, res: any) => {
  const page = LEGAL_PAGES.find(p => p.id === req.params.id);
  if (!page) return res.status(404).json({ error: 'העמוד לא נמצא' });
  res.json({ page, pages: LEGAL_PAGES.map(p => ({ id: p.id, he: p.he, icon: p.icon })) });
}));


// ---------- static client + start ----------
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = [path.resolve(__dirname, '../dist-client'), path.resolve(process.cwd(), 'dist-client')]
  .find(p => fs.existsSync(path.join(p, 'index.html')));
if (clientDir) {
  app.use(express.static(clientDir, {
    setHeaders: (res: any, filePath: string) => {
      // Hashed build assets never change under the same name: let the
      // browser keep them for a year so repeat visits start instantly.
      if (filePath.includes(`${path.sep}assets${path.sep}`))
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else if (filePath.endsWith('index.html'))
        res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  app.get('*', (req: any, res: any) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not found' });
    res.sendFile(path.join(clientDir, 'index.html'));
  });
}
async function seedNews() {
  await run("UPDATE news SET title=REPLACE(title,'טבעות','טבע'), body=REPLACE(body,'טבעות','טבע')");
  await run("UPDATE news SET title=REPLACE(REPLACE(title,'Pokémon Battle','PokeNerds'),'Pokemon Battle','PokeNerds'), body=REPLACE(REPLACE(body,'Pokémon Battle','PokeNerds'),'Pokemon Battle','PokeNerds')");
  await run("UPDATE news SET title='ברוכים הבאים ל־PokeNerds!' WHERE title='ברוכים הבאים לעולם!'");
  const c = await one('SELECT COUNT(*) AS c FROM news');
  if (Number(c.c) > 0) return;
  const items = [
    ['ברוכים הבאים ל־PokeNerds!', 'המשחק העצמאי עלה לאוויר: חשבונות אמיתיים, שוק בין שחקנים, מסחר, צ׳אט ופורום. בהצלחה, מאמנים!'],
    ['אירוע חורף 2026 ❄', 'אספו מתנת שלג יומית, צברו ממתקים ופנקו את הצוות בעוגיות חורף.'],
    ['טיפ: IV ומצב', 'בדקו את ה־IV והמצב של כל פוקימון במסך הצוות — דרגה S היא נדירה ויקרה בשוק!'],
  ];
  for (const [title, body] of items)
    await run('INSERT INTO news (id,title,body,created_at) VALUES (?,?,?,?)', [uid(), title, body, now()]);
}
async function main() {
  await migrate();
  await loadCosmeticOverrides();
  await seedCatalog();
  if (await bootstrapAdminGrantAllowed(ADMIN_USERNAME)) {
    const granted = await run(
      "UPDATE users SET is_admin=1, role='admin' WHERE lower(username)=? RETURNING id",
      [ADMIN_USERNAME]);
    if (granted?.length)
      console.log('[auth] bootstrap admin granted (zero admins existed); remove BOOTSTRAP_ADMIN now');
  }
  const seeded = await seedLocalSpecies();
  await seedNews();
  console.log(`[db] ${usingPostgres ? 'PostgreSQL' : 'SQLite'} ready${seeded ? `, seeded ${seeded} species locally` : ''}`);
  app.listen(PORT, () => console.log(`[server] listening on http://localhost:${PORT}`));
  warmSpeciesIndex();
  warmBattleSprites();
  if (process.env.SYNC_ON_START !== 'false') {
    syncAllSpecies().catch(e => console.error('[pokeapi] sync failed', e));
  }
}
main().catch(e => { console.error(e); process.exit(1); });
