#!/usr/bin/env node
// ביקורת התפתחויות מלאה מול PokeAPI.
//
// מושך את כל evolution-chains (עם cache מקומי מחוץ לריפו), ומייצר
// docs/evolutions-audit.md: סיכום + טבלה מלאה של כל קצה התפתחות
// (from → to) עם כל תנאי evolution_details שאינם null/false/'',
// כולל details מרובים כחלופות (OR), ופערים מול הפרסר הקיים
// ב-server/src/pokeapi.ts (evoRequirements).
//
// הרצה:  node scripts/audit-evolutions.mjs
// Cache: /tmp/poken-evolution-chains/ (אפשר לשנות עם EVO_CACHE_DIR).
//        ה-cache לא נכנס לריפו; מחיקתו תגרום למשיכה מחדש מ-PokeAPI.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = process.env.EVO_CACHE_DIR || '/tmp/poken-evolution-chains';
const OUT = path.join(ROOT, 'docs', 'evolutions-audit.md');
const API = 'https://pokeapi.co/api/v2';
const CONCURRENCY = 10;

async function fetchJson(url, retries = 4) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'PokeNerds-evolution-audit/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await new Promise(r => setTimeout(r, 500 * 2 ** attempt));
    }
  }
  throw lastErr;
}

// --- cache: קובץ JSON אחד לכל שרשרת + קובץ לרשימה ---
async function cachedJson(cacheName, url) {
  const file = path.join(CACHE_DIR, cacheName);
  if (existsSync(file)) {
    try { return JSON.parse(await readFile(file, 'utf8')); } catch { /* cache פגום — מושכים מחדש */ }
  }
  const data = await fetchJson(url);
  await writeFile(file, JSON.stringify(data));
  return data;
}

async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }));
  return results;
}

const idFromUrl = url => Number(String(url).split('/').filter(Boolean).pop());

// ערך "ריק" שלא מציגים: null / undefined / false / מחרוזת ריקה / מערך ריק.
// שימו לב: 0 נשמר בכוונה — relative_physical_stats=0 (Attack == Defense)
// הוא תנאי אמיתי, וגם gender/min_* יכולים תאורטית להיות 0.
const isEmpty = v =>
  v === null || v === undefined || v === false || v === '' ||
  (Array.isArray(v) && v.length === 0);

// עיצוב ערך תנאי: אובייקטי PokeAPI ({name, url}) → name (#id מה-URL).
function formatValue(v) {
  if (Array.isArray(v)) return v.map(formatValue).join(', ');
  if (v && typeof v === 'object') {
    if (v.name) return v.url ? `${v.name} (#${idFromUrl(v.url)})` : v.name;
    return JSON.stringify(v);
  }
  return String(v);
}

// כל התנאים הלא-ריקים של חלופה אחת (details entry אחד), כרשימת [field, value].
function conditionsOf(detail) {
  return Object.entries(detail || {}).filter(([, v]) => !isEmpty(v));
}

// --- איסוף קצוות מהעץ ---
function collectEdges(node, chainId, edges) {
  const from = { id: idFromUrl(node.species.url), name: node.species.name };
  for (const next of node.evolves_to || []) {
    const to = { id: idFromUrl(next.species.url), name: next.species.name };
    edges.push({
      chainId,
      from,
      to,
      isBaby: !!next.is_baby,
      details: next.evolution_details || [],
    });
    collectEdges(next, chainId, edges);
  }
}

// --- מה הפרסר הקיים קורא בפועל (מחולץ מהקוד, לא מהזיכרון) ---
async function parserFields() {
  const src = await readFile(path.join(ROOT, 'server', 'src', 'pokeapi.ts'), 'utf8');
  const start = src.indexOf('function evoRequirements');
  if (start === -1) throw new Error('evoRequirements not found in server/src/pokeapi.ts');
  const body = src.slice(start, src.indexOf('\n}\n', start));
  const fields = new Set([...body.matchAll(/details\.([a-z_]+)/g)].map(m => m[1]));
  return { fields, onlyFirstDetail: /\(next\.evolution_details \|\| \[\]\)\[0\]/.test(body) };
}

const esc = s => String(s).replace(/\|/g, '\\|');
const edgeLabel = e => `#${e.from.id} ${e.from.name} → #${e.to.id} ${e.to.name}`;

async function main() {
  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(path.dirname(OUT), { recursive: true });

  const list = await cachedJson('list.json', `${API}/evolution-chain?limit=10000`);
  const chainRefs = list.results;
  console.log(`[audit] ${list.count} evolution-chains listed; fetching (cache: ${CACHE_DIR})…`);

  let fetched = 0;
  const chains = await mapPool(chainRefs, CONCURRENCY, async ref => {
    const id = idFromUrl(ref.url);
    const chain = await cachedJson(`chain-${id}.json`, ref.url);
    if (++fetched % 100 === 0) console.log(`[audit] ${fetched}/${chainRefs.length}`);
    return chain;
  });

  const edges = [];
  for (const chain of chains) collectEdges(chain.chain, chain.id, edges);
  edges.sort((a, b) => a.from.id - b.from.id || a.to.id - b.to.id || a.chainId - b.chainId);

  const alternatives = edges.flatMap(e => e.details.map(d => ({ edge: e, detail: d })));
  const multiDetailEdges = edges.filter(e => e.details.length > 1);
  const noDetailEdges = edges.filter(e => e.details.length === 0);

  // פילוח לפי trigger: גם חלופות וגם קצוות (קצה עם כמה חלופות יכול להיספר בכמה triggers).
  const byTrigger = new Map();
  for (const { edge, detail } of alternatives) {
    const t = detail.trigger?.name || '(none)';
    if (!byTrigger.has(t)) byTrigger.set(t, { alternatives: 0, edges: new Set() });
    const row = byTrigger.get(t);
    row.alternatives++;
    row.edges.add(edge);
  }

  // כל סוגי התנאים שנמצאו בפועל, עם מופעים ודוגמאות.
  const byField = new Map();
  for (const { edge, detail } of alternatives) {
    for (const [field, value] of conditionsOf(detail)) {
      if (!byField.has(field)) byField.set(field, { count: 0, edges: new Set(), examples: [] });
      const row = byField.get(field);
      row.count++;
      row.edges.add(edge);
      if (row.examples.length < 3) {
        row.examples.push(`${edgeLabel(edge)}: \`${field}=${formatValue(value)}\``);
      }
    }
  }
  const fieldsSorted = [...byField.entries()].sort((a, b) => b[1].count - a[1].count);

  // --- פערים מול הפרסר הקיים ---
  const parser = await parserFields();
  const unreadFields = fieldsSorted.filter(([f]) => !parser.fields.has(f));
  const edgesWithUnread = edges.filter(e =>
    e.details.some(d => conditionsOf(d).some(([f]) => !parser.fields.has(f))));
  // קצוות שבהם חלופה מעבר ל-details[0] מוסיפה trigger/תנאים שהפרסר לא יראה בכלל.
  const lostAlternativeEdges = multiDetailEdges.filter(e =>
    e.details.slice(1).some(d =>
      d.trigger?.name !== e.details[0]?.trigger?.name ||
      conditionsOf(d).some(([f, v]) => formatValue(v) !== formatValue(e.details[0]?.[f]))));
  // PokeAPI מפרט חלופות לפי version_group ומסמן is_default לחלופה העדכנית.
  // כמה חלופות נשארות אם מתעלמים משני שדות המטא האלה (כלומר כפילויות גרסה בלבד)?
  const stripMeta = d => {
    const o = { ...d }; delete o.version_group; delete o.is_default;
    return JSON.stringify(o);
  };
  const uniqueAlternatives = edges.reduce(
    (sum, e) => sum + new Set(e.details.map(stripMeta)).size, 0);
  // קצוות שבהם details[0] אינו החלופה העדכנית (is_default) — הפרסר קורא שיטה היסטורית.
  const firstNotDefault = edges.filter(e => e.details[0] && e.details[0].is_default === false);

  const today = new Date().toISOString().slice(0, 10);
  const L = [];
  L.push('# ביקורת התפתחויות — PokeAPI מול הפרסר הקיים');
  L.push('');
  L.push(`נוצר אוטומטית על ידי \`scripts/audit-evolutions.mjs\` ב-${today} מתוך PokeAPI ` +
    `(\`${API}/evolution-chain\`). Cache מקומי: \`${CACHE_DIR}\` (מחוץ לריפו).`);
  L.push('לא לערוך ידנית — להריץ מחדש את הסקריפט.');
  L.push('');
  L.push('## סיכום');
  L.push('');
  L.push(`- **שרשראות (evolution-chains):** ${chains.length}`);
  L.push(`- **קצוות התפתחות (from → to):** ${edges.length}`);
  L.push(`- **חלופות תנאים (evolution_details entries):** ${alternatives.length}` +
    ` — מתוכן ${multiDetailEdges.length} קצוות עם יותר מחלופה אחת` +
    (noDetailEdges.length ? `, ו-${noDetailEdges.length} קצוות בלי details בכלל` : ''));
  L.push(`- **סוגי תנאים שונים שנמצאו בפועל:** ${byField.size}` +
    ' (כולל שדות המטא `version_group`/`is_default`; PokeAPI מפרט חלופות לפי גרסת משחק ומסמן `is_default` לחלופה העדכנית)');
  L.push(`- **חלופות ייחודיות בהתעלם מ-\`version_group\`/\`is_default\`:** ${uniqueAlternatives}` +
    ` (כלומר רק ${alternatives.length - uniqueAlternatives} חלופות הן כפילות גרסה טהורה)`);
  L.push('');
  L.push('### פילוח לפי trigger');
  L.push('');
  L.push('| trigger | חלופות | קצוות |');
  L.push('|---|---:|---:|');
  for (const [t, row] of [...byTrigger.entries()].sort((a, b) => b[1].alternatives - a[1].alternatives)) {
    L.push(`| ${esc(t)} | ${row.alternatives} | ${row.edges.size} |`);
  }
  L.push('');
  L.push('> קצה עם כמה חלופות ב-trigger שונים נספר בכל אחד מהם, לכן סכום עמודת "קצוות" יכול לעלות על סך הקצוות.');
  L.push('');
  L.push('### כל סוגי התנאים שנמצאו');
  L.push('');
  L.push('| שדה | חלופות | קצוות | דוגמאות |');
  L.push('|---|---:|---:|---|');
  for (const [field, row] of fieldsSorted) {
    L.push(`| \`${field}\` | ${row.count} | ${row.edges.size} | ${esc(row.examples.join('; '))} |`);
  }
  L.push('');
  L.push('## פערים מול הפרסר הקיים (`server/src/pokeapi.ts` — `evoRequirements`)');
  L.push('');
  L.push(`הפרסר קורא כיום את השדות: ${[...parser.fields].sort().map(f => `\`${f}\``).join(', ')}` +
    (parser.onlyFirstDetail ? ', ורק את `details[0]` מכל קצה.' : '.'));
  L.push('');
  if (parser.onlyFirstDetail) {
    L.push(`1. **רק \`details[0]\`:** ${multiDetailEdges.length} קצוות עם יותר מחלופה אחת; ` +
      `ב-${lostAlternativeEdges.length} מהם חלופה מאוחרת מוסיפה trigger או תנאי שונה שהפרסר לא יראה לעולם. ` +
      `דוגמאות: ${lostAlternativeEdges.slice(0, 5).map(edgeLabel).join('; ')}.`);
    L.push(`   בנוסף, ב-${firstNotDefault.length} קצוות \`details[0]\` אינו החלופה העדכנית ` +
      `(\`is_default=false\`), כך שהפרסר שומר שיטה היסטורית במקום הנוכחית: ` +
      `${firstNotDefault.map(edgeLabel).join('; ')}.`);
  }
  L.push(`${parser.onlyFirstDetail ? 2 : 1}. **שדות שהפרסר משמיט לגמרי** (${unreadFields.length} מתוך ${byField.size} סוגי התנאים; ` +
    `נוגע ל-${edgesWithUnread.length} קצוות):`);
  L.push('');
  L.push('   | שדה מושמט | חלופות | קצוות | דוגמה |');
  L.push('   |---|---:|---:|---|');
  for (const [field, row] of unreadFields) {
    L.push(`   | \`${field}\` | ${row.count} | ${row.edges.size} | ${esc(row.examples[0] || '')} |`);
  }
  L.push('');
  L.push(`${parser.onlyFirstDetail ? 3 : 2}. **מיזוג item/held_item:** הפרסר שומר ` +
    '`item: details.item?.name || details.held_item?.name` לצד `heldItem` נפרד — ' +
    'צרכן שקורא רק `item` לא יכול להבחין בין "להשתמש בפריט" ל"להחזיק פריט בזמן trigger אחר" (למשל trade עם held_item).');
  L.push(`${parser.onlyFirstDetail ? 4 : 3}. **ערכי \`|| null\`:** כל שדה נקרא עם \`|| null\`, כך שערך 0 אמיתי ` +
    '(למשל `relative_physical_stats=0`, אם יתווסף) היה הופך ל-null. כיום זה לא פוגע בשדות הנקראים, אבל זו מלכודת להרחבה.');
  L.push(`${parser.onlyFirstDetail ? 5 : 4}. **ברירת מחדל שקטה:** קצה בלי trigger מקבל \`method: 'level-up'\` בלי סימון שזה ניחוש` +
    (noDetailEdges.length ? ` (${noDetailEdges.length} קצוות בלי details בכלל: ${noDetailEdges.map(edgeLabel).join('; ')})` : ' (בנתונים הנוכחיים אין קצה כזה)') + '.');
  L.push('');
  L.push('## טבלה מלאה — כל קצוות ההתפתחות');
  L.push('');
  L.push('שורה לכל קצה. בעמודת התנאים: כל שדה שאינו null/false/ריק; חלופות מרובות מופרדות ב-`OR` ' +
    '(מספיק שאחת מתקיימת). ערכי אובייקט מוצגים כ-`name (#id)`.');
  L.push('');
  L.push('| chain | from | to | תנאים (חלופות) |');
  L.push('|---:|---|---|---|');
  for (const e of edges) {
    const alts = e.details.map(d =>
      conditionsOf(d).map(([f, v]) => `\`${f}=${formatValue(v)}\``).join(', ') || '(ללא תנאים)');
    L.push(`| ${e.chainId} | #${e.from.id} ${esc(e.from.name)} | #${e.to.id} ${esc(e.to.name)}` +
      `${e.isBaby ? ' (baby)' : ''} | ${esc(alts.join(' <br>**OR** ') || '(אין evolution_details)')} |`);
  }
  L.push('');

  await writeFile(OUT, L.join('\n'));
  console.log(`[audit] chains=${chains.length} edges=${edges.length} alternatives=${alternatives.length} ` +
    `multiDetailEdges=${multiDetailEdges.length} conditionTypes=${byField.size}`);
  console.log(`[audit] triggers: ${[...byTrigger.entries()].map(([t, r]) => `${t}=${r.alternatives}`).join(' ')}`);
  console.log(`[audit] parser reads: ${[...parser.fields].sort().join(', ')}; unread: ${unreadFields.map(([f]) => f).join(', ')}`);
  console.log(`[audit] wrote ${path.relative(ROOT, OUT)}`);
}

main().catch(err => { console.error('[audit] failed:', err.message); process.exit(1); });
