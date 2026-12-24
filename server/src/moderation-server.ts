// Server-side auto-moderation: banned-word list from game_settings,
// censoring, moderation_events queue, strikes and auto-mutes.
import { one, run, uid, now } from './db.js';
import { parse } from './pokeapi.js';
import { notify } from './game.js';
import { sanitizeRich, richPlainText, censorRichText } from './richtext.js';
import { censorText } from './moderation.js';

const DEFAULT_BANNED = ['זונה','בן זונה','כוס','זין','חרא','מניאק','מפגר','דפוק','תמות','אני אהרוג',
  'fuck','shit','bitch','asshole','nigger','faggot','kill yourself','kys','free robux','bitcoin giveaway'];
export async function bannedWords(): Promise<string[]> {
  const row = await one("SELECT value FROM game_settings WHERE key='banned_words'");
  const saved = parse(row?.value, null);
  return Array.isArray(saved) ? saved : DEFAULT_BANNED;
}
// Records a moderation event, counts strikes in the last 24h and auto-mutes
// repeat offenders: 3 strikes = 1 hour, 5 = 24 hours. Admins are censored
// like everyone else (so the filter can be tested from the admin account)
// but never strike/muted by their own filter.
async function recordModeration(user: any, source: string, raw: string, matched: string[]) {
  const isAdmin = Number(user.is_admin) === 1;
  const eventId = uid();
  await run(`INSERT INTO moderation_events (id,user_id,username,source,body,matched,action,status,created_at)
    VALUES (?,?,?,?,?,?,?,'pending',?)`,
    [eventId, user.id, user.trainer_name, source, raw.slice(0, 1000), matched.join(', '),
     isAdmin ? 'censored-admin' : 'censored', now()]);
  if (isAdmin) return eventId;
  const strikes = await one(`SELECT COUNT(*) AS c FROM moderation_events
    WHERE user_id=? AND created_at > ? AND action != 'censored-admin'`,
    [user.id, now() - 24 * 3600 * 1000]);
  const n = Number(strikes.c);
  if (n >= 3) {
    const muteMs = n >= 5 ? 24 * 3600 * 1000 : 3600 * 1000;
    await run('UPDATE users SET muted_until=? WHERE id=?', [now() + muteMs, user.id]);
    await run("UPDATE moderation_events SET action=? WHERE id=?",
      [n >= 5 ? 'auto-mute-24h' : 'auto-mute-1h', eventId]);
  }
  await notify(user.id, '⚠️ ההודעה שלך צונזרה בגלל שפה לא נאותה. הפרות חוזרות יובילו להשתקה.');
  return eventId;
}
// Censors banned words / suspicious links / spam; logs an event; auto-mutes
// repeat offenders. Applies to every account, admins included.
export async function moderate(user: any, source: string, raw: string) {
  const { body: censored, matched } = censorText(raw, await bannedWords());
  let body = censored;
  const linkRe = /(https?:\/\/|www\.)[^\s]+/gi;
  if (linkRe.test(body)) { matched.push('קישור'); body = body.replace(linkRe, '[קישור הוסר]'); }
  if (/(.)\1{9,}/.test(body)) { matched.push('ספאם'); body = body.replace(/(.)\1{9,}/g, '$1$1$1'); }
  if (!matched.length) return { body, flagged: false, eventId: '' };
  const eventId = await recordModeration(user, source, raw, matched);
  return { body, flagged: true, eventId };
}
// Rich posts (forum/news): sanitize HTML, censor banned words in the visible
// text (links/images are a feature here, not spam), log strikes.
export const RICH_MAX = 900_000;
export async function moderateRich(user: any, source: string, rawHtml: string) {
  const clean = sanitizeRich(String(rawHtml || '').slice(0, RICH_MAX));
  const { html, matched } = censorRichText(clean, await bannedWords());
  if (!matched.length) return { body: html, flagged: false };
  await recordModeration(user, source, richPlainText(clean), matched);
  return { body: html, flagged: true };
}
