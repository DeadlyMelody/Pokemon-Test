// DB-backed catalogs: shop items + trainer characters, editable from admin.
// Seeded once from the static data; afterwards the DB is the source of truth.
import { q, one, run, now } from './db.js';
import { ITEMS } from './data.js';
import { TM_BY_MOVE } from './tm-catalog.js';

export interface ShopItem {
  id: string; he: string; price: number; gold: number; kind: string;
  power: number; desc: string; icon: string; category: string; en: string; sprite: string; cure?: string;
  active: boolean; sort: number; move?: string; reusable?: boolean; evStat?: string; machine?: string; hidden?: boolean;
}
export interface TrainerCharacter {
  id: string; label: string; imageUrl: string; active: boolean; sort: number;
}

export const ITEM_KINDS = ['ball', 'heal', 'revive', 'cure', 'candy', 'stone', 'seed', 'food', 'egg', 'tm', 'vitamin', 'material', 'held', 'form'];
const KIND_ICON: Record<string, string> = {
  ball: '🔴', heal: '🧪', revive: '💎', cure: '🌿', candy: '🍬',
  stone: '💎', seed: '🌱', food: '🍓', egg: '🥚', tm: '💿', vitamin: '💊',
};

export const categoryOf = (kind: string) =>
  kind === 'revive' || kind === 'cure' || kind === 'vitamin' ? 'heal' : kind === 'egg' ? 'seed' : kind === 'tm' ? 'tm' : kind;

const serializeItem = (r: any): ShopItem => ({
  id: r.id, he: r.he, price: Number(r.price || 0), gold: Number(r.gold || 0),
  kind: r.kind, power: Number(r.power || 0), desc: r.description || '',
  icon: r.sprite || r.icon || KIND_ICON[r.kind] || '🎒', category: r.category || categoryOf(r.kind),
  en: r.en || ITEMS[r.id]?.en || '', sprite: r.sprite || ITEMS[r.id]?.sprite || '',
  cure: ITEMS[r.id]?.cure, move: r.move || ITEMS[r.id]?.move || '', reusable: Number(r.reusable) !== 0 || !!ITEMS[r.id]?.reusable, evStat: ITEMS[r.id]?.evStat || '', machine: r.machine || ITEMS[r.id]?.machine || '',
  active: Number(r.active) !== 0, sort: Number(r.sort || 0),
  // Event/admin-only items (Cherish Ball): usable if granted, never sold.
  hidden: !!ITEMS[r.id]?.hidden,
});
const serializeCharacter = (r: any): TrainerCharacter => ({
  id: r.id, label: r.label, imageUrl: r.image_url || '',
  active: Number(r.active) !== 0, sort: Number(r.sort || 0),
});

let itemsCache: Record<string, ShopItem> | null = null;
let charactersCache: TrainerCharacter[] | null = null;
export const invalidateCatalog = () => { itemsCache = null; charactersCache = null; };

export async function seedCatalog() {
  // Insert missing canonical items and refresh sprite/en on existing rows
  // (live DB migration). Canonical text/values refresh only while the row
  // still carries a legacy emoji icon, so admin edits are preserved after.
  let sort = 0;
  for (const [id, v] of Object.entries(ITEMS)) {
    const sortVal = v.machine ? 1000 + Number(v.machine.slice(2)) : sort;
    const row = await one('SELECT * FROM shop_items WHERE id=?', [id]);
    if (!row) {
      await run(`INSERT INTO shop_items (id,he,price,gold,kind,power,description,icon,category,active,sort,created_at,updated_at,en,sprite,move,reusable,machine)
        VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,?)`,
        [id, v.he, v.price || 0, v.gold || 0, v.kind, v.power || 0, v.desc,
         v.sprite, categoryOf(v.kind), sortVal, now(), now(), v.en, v.sprite, v.move || '', v.reusable ? 1 : 0, v.machine || '']);
    } else if (!/^https?:/.test(row.icon || '') || !row.sprite) {
      await run(`UPDATE shop_items SET he=?, price=?, gold=?, kind=?, power=?, description=?, icon=?, category=?, en=?, sprite=?, updated_at=? WHERE id=?`,
        [v.he, v.price || 0, v.gold || 0, v.kind, v.power || 0, v.desc, v.sprite, categoryOf(v.kind), v.en, v.sprite, now(), id]);
    } else if (!row.en || (v.move && !row.move)) {
      await run('UPDATE shop_items SET en=?, move=?, reusable=? WHERE id=?',
        [row.en || v.en, row.move || v.move || '', Number(row.reusable) || (v.reusable ? 1 : 0), id]);
    }
    sort++;
  }
  // One-time Gen IX TM canonicalization. Legacy unnumbered TM/HM rows leave
  // the shop; inventory for moves that exist in Gen IX merges into the
  // numbered TM, and moves with no Gen IX TM (Cut, Flash, ...) stay usable
  // from the bag. The marker keeps later admin edits (number/price) intact.
  const tmMarker = await one("SELECT value FROM game_settings WHERE key='tm_catalog_gen9_v1'");
  if (!tmMarker) {
    for (const [id, v] of Object.entries(ITEMS)) {
      if (!v.machine) continue;
      await run(`UPDATE shop_items SET he=?, price=?, gold=0, kind='tm', description=?, icon=?, category='tm',
        active=1, sort=?, updated_at=?, en=?, sprite=?, move=?, reusable=0, machine=? WHERE id=?`,
        [v.he, v.price, v.desc, v.sprite, 1000 + Number(v.machine.slice(2)), now(), v.en, v.sprite, v.move, v.machine, id]);
    }
    const legacy = await q("SELECT * FROM shop_items WHERE kind='tm'");
    for (const row of legacy) {
      if (ITEMS[row.id]?.machine) continue;
      const move = row.move || row.id.replace(/^(tm|hm)-/, '');
      const tm = TM_BY_MOVE[move];
      if (tm) {
        const canonicalId = `tm${String(tm.n).padStart(3, '0')}-${tm.move}`;
        const held = await q('SELECT user_id, qty FROM inventory WHERE item_id=? AND qty>0', [row.id]);
        for (const h of held) {
          await run(`INSERT INTO inventory (user_id,item_id,qty) VALUES (?,?,?)
            ON CONFLICT(user_id,item_id) DO UPDATE SET qty = inventory.qty + excluded.qty`,
            [h.user_id, canonicalId, h.qty]);
        }
        await run('DELETE FROM inventory WHERE item_id=?', [row.id]);
        await run('UPDATE market_listings SET item_id=? WHERE item_id=?', [canonicalId, row.id]);
      }
      await run('UPDATE shop_items SET active=0, updated_at=? WHERE id=?', [now(), row.id]);
    }
    await run("INSERT INTO game_settings (key,value,updated_at) VALUES ('tm_catalog_gen9_v1','1',?) ON CONFLICT(key) DO UPDATE SET value='1', updated_at=excluded.updated_at", [now()]);
  }
  const charCount = await one('SELECT COUNT(*) AS c FROM trainer_characters');
  if (Number(charCount?.c || 0) === 0) {
    const seed = [
      ['trainer-1', 'מאמן 1', 'builtin:1'], ['trainer-2', 'מאמנת 1', 'builtin:2'],
      ['trainer-3', 'מאמנת 2', 'builtin:3'], ['trainer-4', 'מאמן 2', 'builtin:4'],
    ];
    for (let i = 0; i < seed.length; i++)
      await run('INSERT INTO trainer_characters (id,label,image_url,active,sort,created_at) VALUES (?,?,?,1,?,?)',
        [seed[i][0], seed[i][1], seed[i][2], i, now()]);
  }
  invalidateCatalog();
}

export async function getItems(): Promise<Record<string, ShopItem>> {
  if (!itemsCache) {
    const rows = await q('SELECT * FROM shop_items ORDER BY sort, id');
    itemsCache = Object.fromEntries(rows.map(r => [r.id, serializeItem(r)]));
  }
  return itemsCache;
}
export async function getItem(id: string): Promise<ShopItem | null> {
  return (await getItems())[id] || null;
}
export async function getCharacters(): Promise<TrainerCharacter[]> {
  if (!charactersCache) {
    const rows = await q('SELECT * FROM trainer_characters ORDER BY sort, id');
    charactersCache = rows.map(serializeCharacter);
  }
  return charactersCache;
}
