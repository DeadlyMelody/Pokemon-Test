// Collection Book definitions, computed from the synced species cache so
// they always match the species that actually exist in the game.
import { REGIONS, STARTERS } from './data.js';

export const TYPE_HE: Record<string, string> = {
  normal: 'רגיל', fire: 'אש', water: 'מים', electric: 'חשמל', grass: 'עשב',
  ice: 'קרח', fighting: 'לחימה', poison: 'רעל', ground: 'אדמה', flying: 'מעופף',
  psychic: 'על־חושי', bug: 'חרק', rock: 'סלע', ghost: 'רוח', dragon: 'דרקון',
  dark: 'אופל', steel: 'פלדה', fairy: 'פיה',
};
export const ALL_TYPES = Object.keys(TYPE_HE);

export interface CollectionDef {
  id: string;
  title: string;
  desc: string;
  kind: 'type' | 'starters' | 'legendary' | 'region' | 'final' | 'special' | 'shiny';
  gen: number; // 0 = cross-region special
  type?: string;
  reward: number; // gold
  speciesIds: number[];
  shinyGoal?: number;
}

const EEVEELUTIONS = [133, 134, 135, 136, 196, 197, 470, 471, 700];

// species: serialized species rows (id, name, types, generation, legendary,
// mythical, evolutions). Only collections with at least one species that
// exists in the cache are returned.
export function buildCollections(species: any[]): CollectionDef[] {
  const byId = new Map(species.map(s => [s.id, s]));
  const out: CollectionDef[] = [];
  const push = (c: CollectionDef) => {
    c.speciesIds = [...new Set(c.speciesIds)].filter(id => byId.has(id)).sort((a, b) => a - b);
    if (c.speciesIds.length || c.shinyGoal) out.push(c);
  };

  // Species that are the target of an evolution and evolve no further.
  const evoTargets = new Set<number>();
  for (const s of species) for (const e of (s.evolutions || [])) evoTargets.add(e.to);

  for (let gen = 1; gen <= 9; gen++) {
    const region = REGIONS[gen];
    const inGen = species.filter(s => s.generation === gen);
    if (!inGen.length) continue;

    // One album page per type in the region (50 gold each).
    for (const type of ALL_TYPES) {
      const ids = inGen.filter(s => (s.types || []).includes(type)).map(s => s.id);
      if (!ids.length) continue;
      push({
        id: `gen${gen}-type-${type}`, kind: 'type', gen, type, reward: 50,
        title: `פוקימוני ${TYPE_HE[type]} של ${region}`,
        desc: `לכוד את כל פוקימוני ה${TYPE_HE[type]} במחוז ${region}`,
        speciesIds: ids,
      });
    }

    // Region starters (100 gold).
    const starterIds = STARTERS[`דור ${gen}`] || [];
    push({
      id: `gen${gen}-starters`, kind: 'starters', gen, reward: 100,
      title: `ההתחלתיים של ${region}`,
      desc: `לכוד את שלושת הפוקימונים ההתחלתיים של ${region}`,
      speciesIds: starterIds,
    });

    // Starter full evolution lines (starters + their evolutions).
    const lineIds = new Set<number>(starterIds);
    let frontier = [...starterIds];
    while (frontier.length) {
      const next: number[] = [];
      for (const id of frontier)
        for (const e of (byId.get(id)?.evolutions || []))
          if (!lineIds.has(e.to)) { lineIds.add(e.to); next.push(e.to); }
      frontier = next;
    }
    if (lineIds.size > starterIds.length) push({
      id: `gen${gen}-starter-lines`, kind: 'final', gen, reward: 150,
      title: `שושלות ההתחלתיים של ${region}`,
      desc: `השלם את כל שרשראות ההתפתחות של התחלתיים ${region}`,
      speciesIds: [...lineIds],
    });

    // Legendaries & mythicals of the region.
    const legends = inGen.filter(s => s.legendary || s.mythical).map(s => s.id);
    if (legends.length) push({
      id: `gen${gen}-legendary`, kind: 'legendary', gen, reward: 250,
      title: `האגדיים של ${region}`,
      desc: `לכוד את כל הפוקימונים האגדיים והמיתולוגיים של ${region}`,
      speciesIds: legends,
    });

    // Fully-evolved species of the region.
    const finals = inGen.filter(s => evoTargets.has(s.id) && !(s.evolutions || []).length).map(s => s.id);
    if (finals.length >= 5) push({
      id: `gen${gen}-finals`, kind: 'final', gen, reward: 200,
      title: `התפתחויות סופיות — ${region}`,
      desc: `אסוף את כל הצורות הסופיות של שרשראות ההתפתחות ב${region}`,
      speciesIds: finals,
    });

    // The whole regional dex.
    push({
      id: `gen${gen}-complete`, kind: 'region', gen, reward: 500,
      title: `פוקידקס ${region} מלא`,
      desc: `לכוד את כל המינים של מחוז ${region} — האוסף הגדול`,
      speciesIds: inGen.map(s => s.id),
    });
  }

  // Cross-region specials.
  push({
    id: 'special-eeveelutions', kind: 'special', gen: 0, reward: 150,
    title: 'משפחת Eevee',
    desc: 'אסוף את Eevee וכל שמונת ההתפתחויות שלה',
    speciesIds: EEVEELUTIONS,
  });
  push({
    id: 'special-all-starters', kind: 'special', gen: 0, reward: 300,
    title: 'כל ההתחלתיים בעולם',
    desc: 'לכוד את ההתחלתיים של כל תשעת המחוזות',
    speciesIds: Object.values(STARTERS).flat(),
  });
  push({
    id: 'special-first-shiny', kind: 'shiny', gen: 0, reward: 100, shinyGoal: 1,
    title: 'שייני ראשון ✨',
    desc: 'לכוד את הפוקימון הנוצץ הראשון שלך',
    speciesIds: [],
  });
  push({
    id: 'special-shiny-hunter', kind: 'shiny', gen: 0, reward: 250, shinyGoal: 5,
    title: 'צייד שייני ✨',
    desc: 'לכוד חמישה פוקימונים נוצצים',
    speciesIds: [],
  });
  return out;
}
