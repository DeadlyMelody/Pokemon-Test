// Shared helpers + UI atoms for the game client.
import React from 'react';
import { createPortal } from 'react-dom';
import { ASSETS } from './assets';

export async function api(path: string, opts: any = {}) {
  const r = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'שגיאה');
  return data;
}

export const TYPE_HE: any = { normal:'רגיל',fire:'אש',water:'מים',electric:'חשמל',grass:'עשב',ice:'קרח',fighting:'לחימה',poison:'רעל',ground:'אדמה',flying:'מעופף',psychic:'על־חושי',bug:'חרק',rock:'סלע',ghost:'רוח',dragon:'דרקון',dark:'אופל',steel:'פלדה',fairy:'פיה' };
export const TYPE_COLOR: any = { normal:'#a8a77a',fire:'#ee8130',water:'#6390f0',electric:'#f7d02c',grass:'#7ac74c',ice:'#96d9d6',fighting:'#c22e28',poison:'#a33ea1',ground:'#e2bf65',flying:'#a98ff3',psychic:'#f95587',bug:'#a6b91a',rock:'#b6a136',ghost:'#735797',dragon:'#6f35fc',dark:'#705746',steel:'#b7b7ce',fairy:'#d685ad' };
export const STAT_HE: any = { hp:'HP', atk:'התקפה', def:'הגנה', spa:'התקפה מיוחדת', spd:'הגנה מיוחדת', spe:'מהירות' };
export const STAT_SHORT: any = { hp:'HP', atk:'ATK', def:'DEF', spa:'SP.ATK', spd:'SP.DEF', spe:'SPD' };
export const STATUS_HE: any = { poison:'מורעל', burn:'נשרף', paralysis:'משותק', sleep:'ישן', freeze:'קפוא' };
export const itemSprite = (slug: string) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`;
export const ITEM_SPRITE: any = Object.fromEntries(
  ['poke-ball','great-ball','ultra-ball','master-ball','potion','super-potion','hyper-potion','max-potion','revive','max-revive',
   'antidote','awakening','burn-heal','ice-heal','paralyze-heal','full-heal','rare-candy','fire-stone','water-stone','thunder-stone',
   'leaf-stone','moon-stone','sun-stone','shiny-stone','dusk-stone','dawn-stone','ice-stone','oran-berry','sitrus-berry','pecha-berry',
   'cheri-berry','rawst-berry','aspear-berry','leppa-berry','lum-berry','fresh-water','lemonade','moomoo-milk','honey','miracle-seed']
  .map(s => [s, itemSprite(s)]).concat([['berry', itemSprite('oran-berry')], ['berry-seed', itemSprite('oran-berry')],
   ['juice', itemSprite('lemonade')], ['egg', itemSprite('lucky-egg')], ['winter-cookie', itemSprite('casteliacone')]]));
export const itemIcon = (id: string) => ITEM_SPRITE[id] || '🎒';
export const capName = (s: string) => (s || '').split('-').map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
export const parseTs = (ts: any) => { const n = Number(ts); return Number.isFinite(n) && n > 0 ? n : 0; };
export const fmtDate = (ts: any) => { const n = parseTs(ts); return n ? new Date(n).toLocaleDateString('he-IL') : '—'; };
export const fmtTime = (ts: any) => { const n = parseTs(ts); return n ? new Date(n).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : ''; };
export const fmtDateTime = (ts: any) => { const n = parseTs(ts); return n ? new Date(n).toLocaleString('he-IL') : '—'; };

export const pname = (p: any) => p?.nickname || p?.hebrew || p?.hebrew_name || capName(p?.name || '');
export const speciesName = (s: any) => s?.hebrew || s?.hebrew_name || capName(s?.name || '');
export const sprite = (id: number, shiny = false) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? 'shiny/' : ''}${id}.png`;
export const artwork = (id: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
export const moveHe = (m: string) => capName(m || '');
export const fmt = (n: number) => (n ?? 0).toLocaleString('he-IL');
export const timeAgo = (ts: number) => {
  const n = parseTs(ts); if (!n) return '';
  const s = Math.max(0, Math.floor((Date.now() - n) / 1000));
  if (s < 60) return 'עכשיו';
  if (s < 3600) return `לפני ${Math.floor(s / 60)} דק׳`;
  if (s < 86400) return `לפני ${Math.floor(s / 3600)} שע׳`;
  return `לפני ${Math.floor(s / 86400)} ימים`;
};
export const moodOf = (p: any) => {
  if (p.hp <= 0) return { icon: '😵', label: 'מעולף' };
  if (p.hp / p.maxHp < 0.3) return { icon: '😣', label: 'פצוע' };
  if (p.happiness >= 200) return { icon: '😍', label: 'מאוהב בך' };
  if (p.happiness >= 140) return { icon: '😊', label: 'שמח' };
  if (p.happiness >= 80) return { icon: '🙂', label: 'רגוע' };
  return { icon: '😐', label: 'צריך תשומת לב' };
};
export const ivJudge = (v: number) =>
  v === 31 ? 'מושלם!' : v >= 26 ? 'מצוין' : v >= 20 ? 'טוב מאוד' : v >= 15 ? 'טוב' : v >= 8 ? 'סביר' : 'חלש';
export const evoText = (e: any, items?: any) => {
  const parts: string[] = [];
  if (e.level) parts.push(`רמה ${e.level}`);
  if (e.item) parts.push(items?.[e.item]?.he || e.item.replace(/-/g, ' '));
  if (e.happiness) parts.push(`אושר ${e.happiness}+`);
  if (e.time) parts.push(e.time === 'day' ? 'ביום' : 'בלילה');
  if (e.method === 'trade') parts.push('החלפה עם שחקן');
  if (e.moveType) parts.push(`יודע מהלך ${TYPE_HE[e.moveType] || e.moveType}`);
  if (e.location) parts.push(`במיקום ${String(e.location).replace(/-/g, ' ')}`);
  if (!parts.length) parts.push(e.method === 'use-item' ? 'עם חפץ' : 'עליית רמה');
  return parts.join(' · ');
};

export function TypeBadges({ types }: any) {
  return <span className="types">{(types || []).map((t: string) =>
    <span key={t} className="type" style={{ background: TYPE_COLOR[t] || '#888' }}>{TYPE_HE[t] || t}</span>)}</span>;
}
export function HpBar({ hp, max, big }: any) {
  const safeMax = Math.max(1, Math.round(max || 1));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(hp || 0)));
  const pct = Math.max(0, Math.min(100, (safeHp / safeMax) * 100));
  return (
    <div className={`hpbar ${big ? 'big' : ''}`}>
      <div className="hpbar-fill" style={{ width: pct + '%', background: pct > 50 ? 'linear-gradient(90deg,#2fbf71,#3ddc84)' : pct > 20 ? 'linear-gradient(90deg,#e6a700,#ffb020)' : 'linear-gradient(90deg,#d63a2a,#ff4757)' }} />
      <span dir="ltr">{safeHp} / {safeMax} HP</span>
    </div>
  );
}
export function ExpBar({ p }: any) {
  const cur = p.xp ?? 0, next = p.xpNext ?? 1;
  const prev = Math.pow(p.level, 2) * 10;
  const pct = Math.max(0, Math.min(100, ((cur - prev) / Math.max(1, next - prev)) * 100));
  return <div className="expbar" title={`EXP ${cur}/${next}`}><i style={{ width: pct + '%' }} /></div>;
}
export function GradeBadge({ grade, pct }: any) {
  return <span className={`grade g-${grade}`}>{grade}{pct != null ? ` · ${pct}%` : ''}</span>;
}
export function PokeCard({ p, onClick, children, selected, dim }: any) {
  const mood = moodOf(p);
  const mainType = (p.types || [])[0];
  const c = TYPE_COLOR[mainType] || '#4da3ff';
  return (
    <div className={`poke-card ${p.shiny ? 'shiny' : ''} ${selected ? 'selected' : ''} ${dim ? 'dim' : ''} ${p.hp <= 0 ? 'fainted' : ''}`}
      onClick={onClick} role={onClick ? 'button' : undefined}>
      <div className="poke-art" style={{ background: `radial-gradient(90% 90% at 50% 20%, #ffffffcc, transparent 60%), linear-gradient(160deg, ${c}, ${c}88 55%, #10204a)` }}>
        <div className="poke-card-top">
          <span className="poke-lvl">Lv.{p.level}</span>
          <GradeBadge grade={p.ivGrade} pct={p.ivPercent} />
        </div>
        <img src={p.artwork || artwork(p.speciesId || p.id)} alt={pname(p)} loading="lazy"
          onError={(e: any) => { e.target.src = p.sprite || sprite(p.speciesId || p.id, p.shiny); }} />
      </div>
      <div className="poke-name-strip">
        <span className="poke-name">{pname(p)} {p.shiny ? '✨' : ''}</span>
        <span title={mood.label}>{mood.icon}</span>
      </div>
      <div className="poke-card-body">
        <TypeBadges types={p.types} />
        <HpBar hp={p.hp} max={p.maxHp} />
        <ExpBar p={p} />
        {children}
      </div>
    </div>
  );
}

export const TRAINERS = [
  { id: 1, label: 'מאמן 1', src: ASSETS.trainer1 },
  { id: 2, label: 'מאמנת 1', src: ASSETS.trainer2 },
  { id: 3, label: 'מאמנת 2', src: ASSETS.trainer3 },
  { id: 4, label: 'מאמן 2', src: ASSETS.trainer4 },
];
export const characterSrc = (c: any) => {
  if (!c) return TRAINERS[0].src;
  const url = c.imageUrl || c.src || '';
  if (url.startsWith('builtin:')) {
    const n = Number(url.split(':')[1] || 1);
    return (TRAINERS.find(t => t.id === n) || TRAINERS[0]).src;
  }
  return url || TRAINERS[0].src;
};
export const bootCharacters = (boot: any) =>
  (boot?.characters?.length ? boot.characters : TRAINERS.map(t => ({ id: `trainer-${t.id}`, label: t.label, imageUrl: `builtin:${t.id}` })));
export const trainerSrc = (boot?: any) => {
  const chars = bootCharacters(boot);
  const chosen = chars.find((c: any) => c.id === boot?.user?.avatar)
    || chars.find((c: any) => c.id === `trainer-${localStorage.getItem('trainerIdx') || 1}`);
  return characterSrc(chosen || chars[0]);
};
export function ItemIcon({ item, id, size }: any) {
  const itemId = id || item?.id || item?.itemId || '';
  const src = item?.sprite || (/^(https?:|data:)/.test(item?.icon || '') ? item.icon : ITEM_SPRITE[itemId]);
  if (src) return <img className="item-sprite" src={src} alt={item?.en || itemId} loading="lazy"
    style={size ? { width: size, height: size } : undefined}
    onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />;
  return <>{item?.icon || '🎒'}</>;
}
export const trainerSprite = (slug: string) => `https://play.pokemonshowdown.com/sprites/trainers/${slug}.png`;
export function BadgeIcon({ slug, owned, size = 40 }: any) {
  const colors: any = { 'boulder-badge':'#b08968','cascade-badge':'#4da3ff','thunder-badge':'#f7d02c','rainbow-badge':'#7ac74c',
    'soul-badge':'#a33ea1','marsh-badge':'#f95587','volcano-badge':'#ee8130','earth-badge':'#a8a77a' };
  return <span className={`css-badge ${owned ? 'owned' : ''}`} title={slug}
    style={{ width: size, height: size, background: owned ? `radial-gradient(circle at 35% 30%, #fff8, transparent 45%), ${colors[slug] || '#888'}` : '#cbd5e1' }} />;
}
export function SectionTitle({ icon, children, action }: any) {
  return <div className="section-title"><h3>{icon} {children}</h3>{action}</div>;
}
export function Empty({ icon = '🌫️', text, children }: any) {
  return <div className="empty"><span>{icon}</span><p>{text}</p>{children}</div>;
}
export const avatarSrc = (boot: any, avatarId?: string) => {
  const chars = bootCharacters(boot);
  return characterSrc(chars.find((c: any) => c.id === avatarId) || chars[0]);
};
export function Modal({ title, onClose, children, wide }: any) {
  // Portal to <body>: ancestors with backdrop-filter/transform would otherwise
  // become the containing block for position:fixed and clip the modal.
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} onClick={e => e.stopPropagation()}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose}>✕</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>, document.body);
}
export function Pokeball({ size = 56, spinning }: any) {
  return <span className={`pokeball ${spinning ? 'spin' : ''}`} style={{ width: size, height: size }} />;
}
