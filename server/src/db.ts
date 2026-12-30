// Database layer: PostgreSQL in production (DATABASE_URL), SQLite locally.
// Queries are written once with `?` placeholders and translated for pg.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';

export const uid = () => crypto.randomUUID();
export const now = () => Date.now();

// Strip channel_binding (Neon adds it; node-postgres does not support it).
const DATABASE_URL = (process.env.DATABASE_URL || '').replace(/([?&])channel_binding=[^&]*&?/, '$1').replace(/[?&]$/, '');
export const usingPostgres = !!DATABASE_URL;

let pool: any = null;
let sqlite: any = null;
let initPromise: Promise<void> | null = null;

// The active transaction travels with the async call chain. This is what
// makes tx() genuinely atomic in production: q() calls made by the callback
// run on the transaction's PostgreSQL client instead of escaping to the pool
// (where they would commit independently and survive a rollback).
type TxContext = { pgClient?: any; sqliteTx?: boolean };
const txContext = new AsyncLocalStorage<TxContext>();

// SQLite has one shared connection in this process. Serialize top-level
// statements and whole transactions through one queue so an unrelated
// request can never slip its writes into another request's open transaction.
let sqliteQueue: Promise<void> = Promise.resolve();
function enqueueSqlite<T>(fn: () => Promise<T> | T): Promise<T> {
  const result = sqliteQueue.then(fn, fn);
  sqliteQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function init() {
  if (pool || sqlite) return;
  if (!initPromise) {
    initPromise = (async () => {
      if (usingPostgres) {
        const pg = await import('pg');
        const dbHost = (() => { try { return new URL(DATABASE_URL).hostname; } catch { return ''; } })();
        const internalDb = ['db','localhost','127.0.0.1','::1'].includes(dbHost);
        const wantSsl = /sslmode=(require|verify-ca|verify-full)/.test(DATABASE_URL) || (!internalDb && process.env.NODE_ENV === 'production');
        // Verify certificates by default; DATABASE_SSL_INSECURE=1 is an explicit
        // escape hatch for providers with self-signed chains (documented risk).
        pool = new pg.default.Pool({ connectionString: DATABASE_URL, max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000, ssl: wantSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_INSECURE !== '1', ca: process.env.DATABASE_CA_CERT || undefined } : undefined });
      } else {
        const { DatabaseSync } = await import('node:sqlite' as any);
        const file = process.env.SQLITE_PATH || './data/game.db';
        fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
        sqlite = new DatabaseSync(file);
        sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
      }
    })().catch(e => { initPromise = null; throw e; });
  }
  await initPromise;
}

function toPg(sql: string) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function executeQuery(sql: string, params: any[] = []): Promise<any[]> {
  if (pool) {
    const client = txContext.getStore()?.pgClient || pool;
    const r = await client.query(toPg(sql), params);
    // PostgreSQL returns BIGINT as string; normalize epoch-ms columns so
    // clients never see "Invalid Date" from new Date("1766...").
    for (const row of r.rows) for (const k of Object.keys(row))
      if (/(^|_)(at|seen|until)$/.test(k) && typeof row[k] === 'string' && /^\d+$/.test(row[k])) row[k] = Number(row[k]);
    return r.rows;
  }
  const stmt = sqlite.prepare(sql);
  // RETURNING clauses produce rows on writes too (used by atomic release:
  // only rows actually deleted may hand their ball back).
  if (/^\s*(select|pragma)/i.test(sql) || /\breturning\b/i.test(sql)) return stmt.all(...params);
  const info = stmt.run(...params);
  return [{ changes: Number(info.changes) }];
}

export async function q(sql: string, params: any[] = []): Promise<any[]> {
  await init();
  if (pool || txContext.getStore()?.sqliteTx) return executeQuery(sql, params);
  return enqueueSqlite(() => executeQuery(sql, params));
}
export async function one(sql: string, params: any[] = []): Promise<any | null> {
  const rows = await q(sql, params);
  return rows[0] ?? null;
}
export async function run(sql: string, params: any[] = []) { return q(sql, params); }

// Atomic transaction helper on both engines. Nested tx() calls join the
// transaction already in progress instead of trying to BEGIN again.
export async function tx<T>(fn: () => Promise<T>): Promise<T> {
  await init();
  if (txContext.getStore()) return fn();
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await txContext.run({ pgClient: client }, fn);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally { client.release(); }
  }
  return enqueueSqlite(async () => {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      const result = await txContext.run({ sqliteTx: true }, fn);
      sqlite.exec('COMMIT');
      return result;
    } catch (e) {
      try { sqlite.exec('ROLLBACK'); } catch { /* already rolled back */ }
      throw e;
    }
  });
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  trainer_name TEXT NOT NULL, level INTEGER DEFAULT 1, xp INTEGER DEFAULT 0,
  silver INTEGER DEFAULT 3000, gold INTEGER DEFAULT 20, candies INTEGER DEFAULT 0,
  region TEXT DEFAULT 'Kanto', badges TEXT DEFAULT '[]', stats TEXT DEFAULT '{}',
  daily_last TEXT DEFAULT '', daily_streak INTEGER DEFAULT 0, wheel_last TEXT DEFAULT '',
  winter_last TEXT DEFAULT '', created_at BIGINT NOT NULL, last_seen BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS species_cache (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, hebrew_name TEXT DEFAULT '',
  types TEXT DEFAULT '[]', base_stats TEXT DEFAULT '{}', abilities TEXT DEFAULT '[]',
  learnset TEXT DEFAULT '[]', evolutions TEXT DEFAULT '[]', capture_rate INTEGER DEFAULT 45,
  generation INTEGER DEFAULT 1, is_legendary INTEGER DEFAULT 0, is_mythical INTEGER DEFAULT 0,
  height INTEGER DEFAULT 0, weight INTEGER DEFAULT 0, base_experience INTEGER DEFAULT 64,
  flavor TEXT DEFAULT '', genus TEXT DEFAULT '', sprite TEXT DEFAULT '', sprite_shiny TEXT DEFAULT '',
  artwork TEXT DEFAULT '', synced_at BIGINT DEFAULT 0, ev_yield TEXT DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS form_learnsets (
  form_name TEXT PRIMARY KEY, learnset TEXT DEFAULT '[]', tm_moves TEXT DEFAULT '[]',
  synced_at BIGINT DEFAULT 0);
CREATE TABLE IF NOT EXISTS moves_cache (
  name TEXT PRIMARY KEY, type TEXT DEFAULT 'normal', power INTEGER, accuracy INTEGER,
  pp INTEGER DEFAULT 20, damage_class TEXT DEFAULT 'physical', ailment TEXT DEFAULT '',
  ailment_chance INTEGER, flinch_chance INTEGER, stat_chance INTEGER,
  stat_changes TEXT DEFAULT '[]', target TEXT DEFAULT '', priority INTEGER DEFAULT 0,
  drain INTEGER DEFAULT 0, healing INTEGER DEFAULT 0, synced_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pokemon_instances (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, species_id INTEGER NOT NULL,
  nickname TEXT DEFAULT '', level INTEGER DEFAULT 5, xp INTEGER DEFAULT 0,
  hp INTEGER DEFAULT 20, ivs TEXT DEFAULT '{}', evs TEXT DEFAULT '{}', nature TEXT DEFAULT 'hardy',
  happiness INTEGER DEFAULT 70, shiny INTEGER DEFAULT 0, location TEXT DEFAULT 'team',
  slot INTEGER DEFAULT 0, moves TEXT DEFAULT '[]', caught_at BIGINT NOT NULL, origin TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_poke_user ON pokemon_instances(user_id, location);
CREATE TABLE IF NOT EXISTS inventory (
  user_id TEXT NOT NULL, item_id TEXT NOT NULL, qty INTEGER DEFAULT 0,
  PRIMARY KEY (user_id, item_id)
);
CREATE TABLE IF NOT EXISTS market_listings (
  id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, pokemon_id TEXT, item_id TEXT,
  price INTEGER NOT NULL, currency TEXT DEFAULT 'silver', status TEXT DEFAULT 'open',
  created_at BIGINT NOT NULL, sold_at BIGINT DEFAULT 0, buyer_id TEXT
);
CREATE TABLE IF NOT EXISTS trades (
  id TEXT PRIMARY KEY, from_user TEXT NOT NULL, to_user TEXT NOT NULL,
  offer_pokemon TEXT, offer_silver INTEGER DEFAULT 0,
  request_pokemon TEXT, request_silver INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending', created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY, user_id TEXT, username TEXT NOT NULL, body TEXT NOT NULL,
  kind TEXT DEFAULT 'chat', created_at BIGINT NOT NULL,
  edited_at BIGINT DEFAULT 0, edited_by TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS chat_reactions (
  message_id TEXT NOT NULL, user_id TEXT NOT NULL, emoji TEXT NOT NULL,
  created_at BIGINT NOT NULL, PRIMARY KEY (message_id, user_id, emoji)
);
CREATE TABLE IF NOT EXISTS moderation_events (
  id TEXT PRIMARY KEY, user_id TEXT, username TEXT DEFAULT '', source TEXT DEFAULT 'chat',
  message_id TEXT DEFAULT '', body TEXT DEFAULT '', matched TEXT DEFAULT '',
  action TEXT DEFAULT 'censored', status TEXT DEFAULT 'pending', created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS forum_threads (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, username TEXT NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL, created_at BIGINT NOT NULL,
  locked INTEGER DEFAULT 0, pinned INTEGER DEFAULT 0, edited_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS forum_posts (
  id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, user_id TEXT NOT NULL,
  username TEXT NOT NULL, body TEXT NOT NULL, created_at BIGINT NOT NULL, edited_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, from_user TEXT NOT NULL, to_user TEXT NOT NULL,
  body TEXT NOT NULL, read INTEGER DEFAULT 0, created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS farm_plots (
  user_id TEXT NOT NULL, plot INTEGER NOT NULL, crop TEXT DEFAULT '',
  planted_at BIGINT DEFAULT 0, ready_at BIGINT DEFAULT 0, PRIMARY KEY (user_id, plot)
);
CREATE TABLE IF NOT EXISTS quests (
  user_id TEXT NOT NULL, quest_id TEXT NOT NULL, progress INTEGER DEFAULT 0,
  claimed INTEGER DEFAULT 0, day TEXT DEFAULT '', PRIMARY KEY (user_id, quest_id, day)
);
CREATE TABLE IF NOT EXISTS battle_history (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, opponent TEXT DEFAULT '',
  result TEXT NOT NULL, created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, created_at BIGINT NOT NULL,
  locked INTEGER DEFAULT 0, pinned INTEGER DEFAULT 0, edited_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS news_comments (
  id TEXT PRIMARY KEY, news_id TEXT NOT NULL, user_id TEXT NOT NULL,
  username TEXT NOT NULL, body TEXT NOT NULL, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_news_comments_news ON news_comments(news_id, created_at);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, body TEXT NOT NULL,
  read INTEGER DEFAULT 0, created_at BIGINT NOT NULL, kind TEXT DEFAULT 'system', image TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS shop_items (
  id TEXT PRIMARY KEY, he TEXT NOT NULL, price INTEGER DEFAULT 0, gold INTEGER DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'food', power REAL DEFAULT 0, description TEXT DEFAULT '',
  icon TEXT DEFAULT '', category TEXT DEFAULT '', active INTEGER DEFAULT 1, en TEXT DEFAULT '', sprite TEXT DEFAULT '',
  sort INTEGER DEFAULT 0, created_at BIGINT DEFAULT 0, updated_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS trainer_characters (
  id TEXT PRIMARY KEY, label TEXT NOT NULL, image_url TEXT DEFAULT '',
  active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, created_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS admin_log (
  id TEXT PRIMARY KEY, admin_id TEXT, admin_name TEXT DEFAULT '', action TEXT NOT NULL,
  target TEXT DEFAULT '', details TEXT DEFAULT '', created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_log_time ON admin_log(created_at);
CREATE TABLE IF NOT EXISTS error_log (
  id TEXT PRIMARY KEY, source TEXT NOT NULL DEFAULT 'server',
  message TEXT NOT NULL DEFAULT '', stack TEXT DEFAULT '',
  endpoint TEXT DEFAULT '', method TEXT DEFAULT '', status INTEGER DEFAULT 0,
  user_id TEXT DEFAULT '', username TEXT DEFAULT '', page TEXT DEFAULT '',
  context TEXT DEFAULT '', fingerprint TEXT DEFAULT '', created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_error_log_time ON error_log(created_at);
CREATE INDEX IF NOT EXISTS idx_error_log_fp ON error_log(fingerprint);
CREATE INDEX IF NOT EXISTS idx_battle_history_user_kind ON battle_history(user_id, kind);
CREATE TABLE IF NOT EXISTS daily_encounters (
  user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
-- Per-period action counters for daily quests. day is the global daily
-- reset period key (Israel time), so quest progress truly starts at zero
-- after every reset instead of reading lifetime stats.
CREATE TABLE IF NOT EXISTS daily_stats (
  user_id TEXT NOT NULL, day TEXT NOT NULL, counter TEXT NOT NULL,
  count INTEGER DEFAULT 0, PRIMARY KEY (user_id, day, counter)
);
CREATE TABLE IF NOT EXISTS game_settings (
  key TEXT PRIMARY KEY, value TEXT DEFAULT '', updated_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS follows (
  follower_id TEXT NOT NULL, following_id TEXT NOT NULL, created_at BIGINT NOT NULL,
  PRIMARY KEY (follower_id, following_id)
);
CREATE TABLE IF NOT EXISTS gift_log (
  id TEXT PRIMARY KEY, from_user TEXT NOT NULL, to_user TEXT NOT NULL,
  currency TEXT NOT NULL, amount INTEGER NOT NULL, message TEXT DEFAULT '',
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS collection_claims (
  user_id TEXT NOT NULL, collection_id TEXT NOT NULL, reward INTEGER DEFAULT 0,
  claimed_at BIGINT NOT NULL, PRIMARY KEY (user_id, collection_id)
);
CREATE TABLE IF NOT EXISTS species_overrides (
  id INTEGER PRIMARY KEY, data TEXT DEFAULT '{}', is_custom INTEGER DEFAULT 0,
  updated_at BIGINT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS user_boosts (
  user_id TEXT NOT NULL, kind TEXT NOT NULL, expires_at BIGINT DEFAULT 0,
  PRIMARY KEY (user_id, kind)
);
-- Round-2 expansion (additive): bug reports, onboarding/achievement claims
-- and grants, user blocks. Settings/title/privacy live on users columns.
CREATE TABLE IF NOT EXISTS bug_reports (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, username TEXT DEFAULT '',
  category TEXT DEFAULT 'other', body TEXT NOT NULL, page TEXT DEFAULT '',
  status TEXT DEFAULT 'open', admin_note TEXT DEFAULT '',
  created_at BIGINT NOT NULL, updated_at BIGINT DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_bug_reports_status ON bug_reports(status, created_at);
CREATE TABLE IF NOT EXISTS onboarding_claims (
  user_id TEXT NOT NULL, step_id TEXT NOT NULL, claimed_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, step_id)
);
CREATE TABLE IF NOT EXISTS achievement_claims (
  user_id TEXT NOT NULL, achievement_id TEXT NOT NULL, claimed_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, achievement_id)
);
CREATE TABLE IF NOT EXISTS achievement_grants (
  user_id TEXT NOT NULL, achievement_id TEXT NOT NULL, granted_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, achievement_id)
);
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at BIGINT NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);
-- Round-3 expansion (additive): workshop production queue. Gender, PC
-- override, farm/workshop upgrades live on existing-table columns below.
CREATE TABLE IF NOT EXISTS workshop_jobs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, recipe_id TEXT NOT NULL,
  output_item TEXT NOT NULL, qty INTEGER DEFAULT 1,
  started_at BIGINT NOT NULL, ready_at BIGINT NOT NULL,
  collected INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_workshop_jobs_user ON workshop_jobs(user_id, collected);
-- Round-4 expansion (additive): live PvP invites/battles (DB-backed state
-- so 1-2s polling works for both players), forum reads, guilds.
CREATE TABLE IF NOT EXISTS pvp_invites (
  id TEXT PRIMARY KEY, from_user TEXT NOT NULL, to_user TEXT NOT NULL,
  rules TEXT DEFAULT '{}', status TEXT DEFAULT 'pending',
  battle_id TEXT DEFAULT '', created_at BIGINT NOT NULL, expires_at BIGINT DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_pvp_invites_to ON pvp_invites(to_user, status);
CREATE TABLE IF NOT EXISTS pvp_live (
  id TEXT PRIMARY KEY, p1 TEXT NOT NULL, p2 TEXT NOT NULL,
  rules TEXT DEFAULT '{}', state TEXT DEFAULT '{}',
  status TEXT DEFAULT 'active', winner TEXT DEFAULT '',
  turn INTEGER DEFAULT 1, deadline BIGINT DEFAULT 0,
  created_at BIGINT NOT NULL, updated_at BIGINT DEFAULT 0, finished_at BIGINT DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_pvp_live_players ON pvp_live(p1, p2, status);
CREATE TABLE IF NOT EXISTS forum_reads (
  user_id TEXT NOT NULL, thread_id TEXT NOT NULL, last_read_at BIGINT DEFAULT 0,
  PRIMARY KEY (user_id, thread_id)
);
CREATE TABLE IF NOT EXISTS guilds (
  id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, tag TEXT DEFAULT '',
  description TEXT DEFAULT '', banner TEXT DEFAULT 'gold',
  leader_id TEXT NOT NULL, join_policy TEXT DEFAULT 'open',
  treasury_silver INTEGER DEFAULT 0, treasury_gold INTEGER DEFAULT 0,
  muted INTEGER DEFAULT 0, created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS guild_members (
  user_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL,
  role TEXT DEFAULT 'member', joined_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guild_members_guild ON guild_members(guild_id);
CREATE TABLE IF NOT EXISTS guild_requests (
  id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  kind TEXT DEFAULT 'request', status TEXT DEFAULT 'pending',
  invited_by TEXT DEFAULT '', created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guild_requests_guild ON guild_requests(guild_id, status);
CREATE TABLE IF NOT EXISTS guild_messages (
  id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, user_id TEXT,
  username TEXT NOT NULL, body TEXT NOT NULL, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_guild_messages_guild ON guild_messages(guild_id, created_at);
-- Summoning (gacha banners): per-banner tickets, pity counters and pull
-- history. Banner definitions live in game_settings 'summon_overrides'.
CREATE TABLE IF NOT EXISTS summon_tickets (
  user_id TEXT NOT NULL, banner_id TEXT NOT NULL, qty INTEGER DEFAULT 0,
  PRIMARY KEY (user_id, banner_id)
);
CREATE TABLE IF NOT EXISTS summon_pity (
  user_id TEXT NOT NULL, banner_id TEXT NOT NULL, count INTEGER DEFAULT 0,
  guaranteed_featured INTEGER DEFAULT 0,
  PRIMARY KEY (user_id, banner_id)
);
CREATE TABLE IF NOT EXISTS summon_history (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, banner_id TEXT NOT NULL,
  kind TEXT DEFAULT 'pokemon', species_id INTEGER DEFAULT 0,
  item_id TEXT DEFAULT '', qty INTEGER DEFAULT 1, tier TEXT DEFAULT '',
  iv_percent INTEGER DEFAULT 0, shiny INTEGER DEFAULT 0,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_summon_history_user ON summon_history(user_id, created_at);
-- Real-money store orders (PayPal). One row per checkout attempt, the
-- package snapshot + amount are frozen at creation so later price edits
-- never change what a paid order grants. Status is one of created,
-- approved, granted, failed, cancelled. Granting is conditional.
CREATE TABLE IF NOT EXISTS store_orders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, package_id TEXT NOT NULL,
  package_json TEXT NOT NULL, amount_ils REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'ILS', status TEXT NOT NULL DEFAULT 'created',
  paypal_order_id TEXT DEFAULT '', paypal_capture_id TEXT DEFAULT '',
  payer_email TEXT DEFAULT '', created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL, granted_at BIGINT DEFAULT 0,
  qty INTEGER DEFAULT 1, gift_user_id TEXT DEFAULT '',
  gift_username TEXT DEFAULT '', terms_accepted_at BIGINT DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_store_orders_user ON store_orders(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_store_orders_paypal ON store_orders(paypal_order_id);
CREATE TABLE IF NOT EXISTS guild_donations (
  id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  currency TEXT NOT NULL, amount INTEGER NOT NULL, created_at BIGINT NOT NULL
);
-- Email verification / password reset: only the SHA-256 hash of each
-- opaque token is stored. Rows are consumed atomically (used_at) and
-- expire (expires_at). See auth-security.ts.
CREATE TABLE IF NOT EXISTS auth_tokens (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, purpose TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL, expires_at BIGINT NOT NULL,
  used_at BIGINT DEFAULT 0, created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id, purpose);
-- Idempotency keys for money endpoints (shop buy/sell, exchange, market
-- buy): the first successful response for (user, endpoint, key) is
-- stored and replayed for duplicates, so a double-click / retry /
-- parallel resend can never charge or grant twice.
CREATE TABLE IF NOT EXISTS idempotency_keys (
  user_id TEXT NOT NULL, endpoint TEXT NOT NULL, key TEXT NOT NULL,
  response TEXT DEFAULT '', created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, endpoint, key)
);
`;

const USER_COLUMNS: [string, string][] = [
  ['is_admin', 'INTEGER DEFAULT 0'],
  // Staff role: 'admin' | 'manager' | 'moderator' | '' (player).
  // is_admin stays in sync (1 only for admin) — see roles.ts.
  ['role', "TEXT DEFAULT ''"],
  ['banned', 'INTEGER DEFAULT 0'],
  ['muted_until', 'BIGINT DEFAULT 0'],
  ['trainer_avatar', "TEXT DEFAULT ''"],
  ['token_version', 'INTEGER DEFAULT 0'],
  ['profile_pic', "TEXT DEFAULT ''"],
  ['profile_bg', "TEXT DEFAULT 'sky'"],
  ['profile_frame', "TEXT DEFAULT 'classic'"],
  ['owned_frames', "TEXT DEFAULT '[]'"],
  ['profile_status', "TEXT DEFAULT ''"],
  ['bio', "TEXT DEFAULT ''"],
  ['privacy_team', 'INTEGER DEFAULT 0'],
  ['privacy_stats', 'INTEGER DEFAULT 0'],
  ['featured_species', 'INTEGER DEFAULT 0'],
  // Round-1 expansion: shop services + internal premium (additive only).
  ['pc_slots_extra', 'INTEGER DEFAULT 0'],
  ['bag_slots_extra', 'INTEGER DEFAULT 0'],
  ['market_slots_extra', 'INTEGER DEFAULT 0'],
  ['premium_until', 'BIGINT DEFAULT 0'],
  ['premium_daily_last', "TEXT DEFAULT ''"],
  // Round-2: settings JSON, equipped title, online-status privacy.
  ['settings', "TEXT DEFAULT '{}'"],
  ['title', "TEXT DEFAULT ''"],
  ['privacy_online', 'INTEGER DEFAULT 0'],
  // Round-3: admin per-user PC capacity override (-1 = none), farm
  // upgrades/helper, workshop level.
  ['pc_capacity_override', 'INTEGER DEFAULT -1'],
  ['farm_plots_extra', 'INTEGER DEFAULT 0'],
  ['farm_fast_growth', 'INTEGER DEFAULT 0'],
  ['farm_double_yield', 'INTEGER DEFAULT 0'],
  ['farm_helper_until', 'BIGINT DEFAULT 0'],
  ['workshop_level', 'INTEGER DEFAULT 0'],
  // Round-4: last device kind (chat icon), personal market stall.
  ['device', "TEXT DEFAULT ''"],
  ['stall_name', "TEXT DEFAULT ''"],
  ['stall_desc', "TEXT DEFAULT ''"],
  ['stall_banner', "TEXT DEFAULT 'gold'"],
  // Trainer cosmetics (layered dress-up): chosen base body, owned item
  // ids and equipped slot map, both JSON like owned_frames.
  ['cosmetic_base', "TEXT DEFAULT ''"],
  ['gender', "TEXT DEFAULT ''"],
  ['owned_cosmetics', "TEXT DEFAULT '[]'"],
  ['equipped_cosmetics', "TEXT DEFAULT '{}'"],
  ['cosmetic_snapshot', "TEXT DEFAULT ''"],
  // Account security. email_verified defaults to 1 so every pre-existing
  // account is grandfathered as verified and gameplay is untouched; new
  // registrations explicitly store 0 when an email must be verified.
  // totp_secret_enc / totp_pending_enc hold AES-256-GCM ciphertext (never
  // plaintext, never a hash — codes must be recomputed server-side).
  ['email', "TEXT DEFAULT ''"],
  ['email_verified', 'INTEGER DEFAULT 1'],
  ['totp_secret_enc', "TEXT DEFAULT ''"],
  ['totp_pending_enc', "TEXT DEFAULT ''"],
  ['totp_enabled', 'INTEGER DEFAULT 0'],
  ['totp_last_counter', 'BIGINT DEFAULT -1'],
  ['totp_recovery_hashes', "TEXT DEFAULT '[]'"],
  // New-player tutorial. tutorial_done defaults to 1 so existing accounts
  // are never blocked by it; fresh registrations explicitly store 0.
  ['tutorial_done', 'INTEGER DEFAULT 1'],
  ['tutorial_step', 'INTEGER DEFAULT 0'],
  ['tutorial_free_summon', 'INTEGER DEFAULT 0'],
  ['tutorial_reward', 'INTEGER DEFAULT 0'],
];

export async function migrate() {
  await init();
  for (const stmt of SCHEMA.split(';').map(s => s.trim()).filter(Boolean)) {
    await q(stmt);
  }
  // Additive column migration, safe on both PostgreSQL and SQLite and on
  // databases created before the admin system existed.
  const EXTRA_COLUMNS: [string, string, string][] = [
    // [table, column, definition]
    ['shop_items', 'en', "TEXT DEFAULT ''"],
    ['shop_items', 'sprite', "TEXT DEFAULT ''"],
    ['shop_items', 'move', "TEXT DEFAULT ''"],
    ['shop_items', 'reusable', 'INTEGER DEFAULT 0'],
    ['shop_items', 'machine', "TEXT DEFAULT ''"],
    ['forum_threads', 'locked', 'INTEGER DEFAULT 0'],
    ['forum_threads', 'pinned', 'INTEGER DEFAULT 0'],
    ['forum_threads', 'edited_at', 'BIGINT DEFAULT 0'],
    ['forum_posts', 'edited_at', 'BIGINT DEFAULT 0'],
    // Chat edit/delete from inside the chat: "נערך" marker + who edited
    // ('' = author, otherwise the admin's trainer name).
    ['chat_messages', 'edited_at', 'BIGINT DEFAULT 0'],
    ['chat_messages', 'edited_by', "TEXT DEFAULT ''"],
    // News gained locked/pinned/edited_at after the table already existed
    // in production: CREATE TABLE IF NOT EXISTS never adds them, so the
    // public /api/news query (ORDER BY pinned) 500'd and the client showed
    // "אין חדשות עדיין" while admin (plain SELECT) saw the posts.
    ['news', 'locked', 'INTEGER DEFAULT 0'],
    ['news', 'pinned', 'INTEGER DEFAULT 0'],
    ['news', 'edited_at', 'BIGINT DEFAULT 0'],
    ['species_cache', 'ev_yield', "TEXT DEFAULT '{}'"],
    ['pokemon_instances', 'evs', "TEXT DEFAULT '{}'"],
    // How the pokemon was obtained: ball item id / egg / starter / admin.
    // Legacy rows stay '' (unknown) — never invented retroactively.
    ['pokemon_instances', 'origin', "TEXT DEFAULT ''"],
    ['pokemon_instances', 'origin_estimated', 'INTEGER DEFAULT 0'],
    // Move meta from PokeAPI (ailment/flinch/stat chances, stat changes,
    // target, priority) — older caches only had the ailment name, which
    // forced a flat 35% secondary chance for every damaging move.
    ['moves_cache', 'ailment_chance', 'INTEGER'],
    ['moves_cache', 'flinch_chance', 'INTEGER'],
    ['moves_cache', 'stat_chance', 'INTEGER'],
    ['moves_cache', 'stat_changes', "TEXT DEFAULT '[]'"],
    ['moves_cache', 'target', "TEXT DEFAULT ''"],
    ['moves_cache', 'priority', 'INTEGER DEFAULT 0'],
    // Round-2: notification kind + news category on pre-existing tables.
    ['notifications', 'kind', "TEXT DEFAULT 'system'"],
    ['notifications', 'image', "TEXT DEFAULT ''"],
    ['news', 'category', "TEXT DEFAULT 'news'"],
    // Round-3: pokemon gender, species gender rate (PokeAPI gender_rate:
    // -1 genderless, 0..8 female eighths), farm watering flag.
    ['pokemon_instances', 'gender', "TEXT DEFAULT ''"],
    // Evolution consent: pending_evo = JSON {to,from,level} awaiting the
    // player's approve/refuse; evo_refused = JSON [speciesIds] refused
    // forever; form_id = permanent form change (mega/primal/plate/...).
    ['pokemon_instances', 'pending_evo', "TEXT DEFAULT ''"],
    ['pokemon_instances', 'pending_moves', "TEXT DEFAULT '[]'"],
    ['pokemon_instances', 'evo_refused', "TEXT DEFAULT '[]'"],
    ['pokemon_instances', 'form_id', 'INTEGER DEFAULT 0'],
    ['species_cache', 'gender_rate', 'INTEGER'],
    ['species_cache', 'tm_moves', "TEXT DEFAULT '[]'"],
    ['farm_plots', 'watered', 'INTEGER DEFAULT 0'],
    // Round-4: forum category/views/last activity; multi-component trades
    // (gold + item lists + two-sided confirmation); market item qty;
    // transfer tax on the gift/transfer log.
    ['forum_threads', 'category', "TEXT DEFAULT 'general'"],
    ['forum_threads', 'views', 'INTEGER DEFAULT 0'],
    ['forum_threads', 'last_post_at', 'BIGINT DEFAULT 0'],
    ['trades', 'offer_gold', 'INTEGER DEFAULT 0'],
    ['trades', 'request_gold', 'INTEGER DEFAULT 0'],
    ['trades', 'offer_items', "TEXT DEFAULT '[]'"],
    ['trades', 'request_items', "TEXT DEFAULT '[]'"],
    ['trades', 'from_confirmed', 'INTEGER DEFAULT 0'],
    ['trades', 'to_confirmed', 'INTEGER DEFAULT 0'],
    ['market_listings', 'qty', 'INTEGER DEFAULT 1'],
    ['market_listings', 'fee', 'INTEGER DEFAULT 0'],
    ['store_orders', 'qty', 'INTEGER DEFAULT 1'],
    ['store_orders', 'gift_user_id', "TEXT DEFAULT ''"],
    ['store_orders', 'gift_username', "TEXT DEFAULT ''"],
    ['store_orders', 'terms_accepted_at', 'BIGINT DEFAULT 0'],
    ['gift_log', 'tax', 'INTEGER DEFAULT 0'],
    ['gift_log', 'net', 'INTEGER DEFAULT 0'],
  ];
  for (const [col, def] of USER_COLUMNS) {
    try { await q(`ALTER TABLE users ADD COLUMN ${col} ${def}`); }
    catch (e: any) {
      if (!/duplicate column|already exists/i.test(String(e?.message || e))) throw e;
    }
  }
  for (const [table, col, def] of EXTRA_COLUMNS) {
    try { await q(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`); }
    catch (e: any) {
      if (!/duplicate column|already exists/i.test(String(e?.message || e))) throw e;
    }
  }
  // One account per email (case-insensitive); legacy rows with '' excluded.
  await q("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users(lower(email)) WHERE email <> ''");
  // One account per username regardless of case (audit N7). Guarded:
  // if legacy case-variant duplicates exist, keep serving and log
  // instead of failing startup — registration still rejects variants.
  try {
    await q('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower_unique ON users(lower(username))');
  } catch (e: any) {
    console.error('[migrate] username lower-unique index skipped (duplicates?):', e?.message || e);
  }
  // Legacy duplicate item stacks merge into the canonical item
  // (audit N10): quantities are preserved exactly, idempotent.
  for (const [legacy, canonical] of [['juice', 'lemonade'], ['berry', 'oran-berry']]) {
    const rows = await q('SELECT user_id, qty FROM inventory WHERE item_id=?', [legacy])
      .catch(() => []);
    for (const r of rows) {
      if (Number(r.qty) > 0)
        await q(`INSERT INTO inventory (user_id,item_id,qty) VALUES (?,?,?)
          ON CONFLICT(user_id,item_id) DO UPDATE SET qty = inventory.qty + excluded.qty`,
          [r.user_id, canonical, Number(r.qty)]);
    }
    if (rows.length) {
      await q('DELETE FROM inventory WHERE item_id=?', [legacy]);
      await q('UPDATE market_listings SET item_id=? WHERE item_id=?', [canonical, legacy])
        .catch(() => {});
      console.log(`[migrate] merged legacy item ${legacy} -> ${canonical} (${rows.length} stacks)`);
    }
  }
  // Roles backfill: legacy admins become role='admin' (Melody included),
  // then is_admin is re-synced from the role so the two never disagree.
  await q("UPDATE users SET role='admin' WHERE is_admin=1 AND (role IS NULL OR role='')");
  await q("UPDATE users SET is_admin=1 WHERE role='admin'");
  await q("UPDATE users SET is_admin=0 WHERE role IN ('manager','moderator')");
  await backfillOrigin();
  await backfillGender();
}

// Legacy pokemon (caught before origin tracking) get their origin restored
// only where existing records prove it — never invented:
//  - battle_history 'caught' wild rows: label ends with the species name and
//    created_at is seconds after the instance row. The ball used was never
//    recorded, so these become 'wild' (colorful Poke Ball, honest tooltip).
//  - admin_log grants: species + target username + timestamp.
//  - starter: the user's earliest pokemon, a starter species (or its
//    evolution), obtained within an hour of account creation (the starter
//    endpoint requires an empty team, so it is necessarily the first).
// Each evidence row is consumed once, closest timestamp first. Idempotent:
// only rows with empty origin are touched.
const STARTER_IDS = new Set([1,4,7,152,155,158,252,255,258,387,390,393,495,498,501,650,653,656,722,725,728,810,813,816,906,909,912]);
async function backfillOrigin() {
  const legacy = await q("SELECT id,user_id,species_id,caught_at FROM pokemon_instances WHERE origin IS NULL OR origin=''");
  if (!legacy.length) return;
  const species = await q('SELECT id,name,evolutions FROM species_cache');
  const byName = new Map(species.map((s: any) => [String(s.name).toLowerCase(), s]));
  const byId = new Map(species.map((s: any) => [Number(s.id), s]));
  // A caught pokemon may since have evolved: history names the caught
  // species, the row holds the current one. Allow ancestor -> descendant.
  const descendants = new Map<number, Set<number>>();
  for (const s of species) {
    const seen = new Set<number>(); const stack = [Number(s.id)];
    while (stack.length) {
      const cur = byId.get(stack.pop()!);
      let evos: any[] = []; try { evos = JSON.parse(cur?.evolutions || '[]'); } catch { /* ignore */ }
      for (const e of evos) if (e?.to && !seen.has(Number(e.to))) { seen.add(Number(e.to)); stack.push(Number(e.to)); }
    }
    descendants.set(Number(s.id), seen);
  }
  const speciesMatches = (evidenceId: number, rowSpecies: number) =>
    evidenceId === rowSpecies || !!descendants.get(evidenceId)?.has(rowSpecies);

  type Evidence = { userId: string; speciesId: number; at: number; origin: string; used?: boolean };
  const evidence: Evidence[] = [];
  for (const h of await q("SELECT user_id,opponent,created_at FROM battle_history WHERE kind='wild' AND result='caught'")) {
    const name = String(h.opponent || '').split(' — ').pop()?.trim().toLowerCase();
    const sp = name ? byName.get(name) : null;
    if (sp) evidence.push({ userId: h.user_id, speciesId: Number(sp.id), at: Number(h.created_at), origin: 'wild' });
  }
  const users = await q('SELECT id,username,created_at FROM users');
  const userByName = new Map(users.map((u: any) => [u.username, u]));
  for (const l of await q("SELECT target,details,created_at FROM admin_log WHERE action IN ('pokemon.grant','grant')")) {
    const u = userByName.get(l.target); if (!u) continue;
    const m = String(l.details || '').match(/([a-z][a-z0-9-]*)(?:\s+#(\d+))?\s+Lv\./i);
    const sp = m ? (m[2] ? byId.get(Number(m[2])) : byName.get(m[1].toLowerCase())) : null;
    if (sp) evidence.push({ userId: u.id, speciesId: Number(sp.id), at: Number(l.created_at), origin: 'admin' });
  }

  const pairs: { row: any; ev: Evidence; diff: number }[] = [];
  for (const row of legacy) for (const ev of evidence) {
    if (ev.userId !== row.user_id || !speciesMatches(ev.speciesId, Number(row.species_id))) continue;
    const diff = Math.abs(ev.at - Number(row.caught_at));
    if (diff <= 5 * 60 * 1000) pairs.push({ row, ev, diff });
  }
  pairs.sort((a, b) => a.diff - b.diff);
  const restored = new Map<string, string>();
  for (const p of pairs) {
    if (p.ev.used || restored.has(p.row.id)) continue;
    p.ev.used = true; restored.set(p.row.id, p.ev.origin);
  }
  const all = await q('SELECT user_id,MIN(caught_at) AS first_at FROM pokemon_instances GROUP BY user_id');
  const firstAt = new Map(all.map((r: any) => [r.user_id, Number(r.first_at)]));
  for (const row of legacy) {
    const isStarterLine = STARTER_IDS.has(Number(row.species_id))
      || [...STARTER_IDS].some(id => descendants.get(id)?.has(Number(row.species_id)));
    if (restored.has(row.id) || !isStarterLine) continue;
    const u = users.find((x: any) => x.id === row.user_id);
    if (u && Number(row.caught_at) === firstAt.get(row.user_id)
      && Number(row.caught_at) - Number(u.created_at) <= 60 * 60 * 1000)
      restored.set(row.id, 'starter');
  }
  const counts: Record<string, number> = {};
  for (const [id, origin] of restored) {
    await q('UPDATE pokemon_instances SET origin=?, origin_estimated=1 WHERE id=?', [origin, id]);
    counts[origin] = (counts[origin] || 0) + 1;
  }
  if (restored.size)
    console.log(`[origin-backfill] restored ${restored.size}/${legacy.length} legacy pokemon: ${JSON.stringify(counts)}`);
}

// Round-3: legacy pokemon get a deterministic gender from their instance
// id + species gender ratio (round3.ts), so the value is stable and the
// same one the API would have derived. Only empty rows are touched.
async function backfillGender() {
  const rows = await q(`SELECT p.id, p.species_id, s.gender_rate
    FROM pokemon_instances p LEFT JOIN species_cache s ON s.id = p.species_id
    WHERE p.gender IS NULL OR p.gender=''`);
  if (!rows.length) return;
  const { deterministicGender } = await import('./round3.js');
  for (const r of rows)
    await q('UPDATE pokemon_instances SET gender=? WHERE id=?',
      [deterministicGender(r.id, Number(r.species_id),
        r.gender_rate == null ? null : Number(r.gender_rate)), r.id]);
  console.log(`[gender-backfill] assigned gender to ${rows.length} legacy pokemon`);
}
