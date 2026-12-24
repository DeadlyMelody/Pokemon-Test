// Daily weather (pure + unit-tested): one weather per zone per daily-reset
// period per game-clock phase (day/night). The weather shown to the player
// IS the weather whose type gets the +20% damage bonus in battle — the
// battle snapshots it at start, so display and bonus can never diverge
// mid-battle, and a zone never shows weather that contradicts it (no
// snow on the volcano, no storm underground, no strong sun at night).

export interface WeatherDef {
  id: string; he: string; icon: string;
  // Move type boosted by WEATHER_BONUS_MULTIPLIER while this weather lasts.
  type: string; bonusType: string; bonusMultiplier: number;
  desc: string;
}
export interface ZoneWeather extends WeatherDef {
  zoneId: string;
  phase: 'day' | 'night';
  day: string;
}

export const WEATHER_BONUS_MULTIPLIER = 1.2;

const W = (id: string, he: string, icon: string, type: string): WeatherDef => ({
  id, he, icon, type, bonusType: type,
  bonusMultiplier: WEATHER_BONUS_MULTIPLIER,
  desc: `מהלכי ${TYPE_HE[type] || type} חזקים ב־20%`,
});
const TYPE_HE: Record<string, string> = {
  fire: 'אש', water: 'מים', electric: 'חשמל', grass: 'עשב', ice: 'קרח',
  ground: 'אדמה', ghost: 'רוח', rock: 'סלע', fighting: 'לחימה', dark: 'אופל',
};

export const WEATHERS: Record<string, WeatherDef> = {
  sun: W('sun', 'שמש חזקה', '☀️', 'fire'),
  heat: W('heat', 'חום געשי', '🌋', 'fire'),
  rain: W('rain', 'גשם', '🌧️', 'water'),
  tide: W('tide', 'גאות לילה', '🌊', 'water'),
  storm: W('storm', 'סופת ברקים', '⛈️', 'electric'),
  bloom: W('bloom', 'פריחה', '🌸', 'grass'),
  dew: W('dew', 'טל לילה', '🌿', 'grass'),
  snow: W('snow', 'שלג', '❄️', 'ice'),
  sand: W('sand', 'סופת חול', '🏜️', 'ground'),
  'rock-dust': W('rock-dust', 'אבק סלעים', '🪨', 'rock'),
  fog: W('fog', 'ערפל רוחות', '🌫️', 'ghost'),
  'dark-night': W('dark-night', 'לילה אפל', '🌑', 'dark'),
  'battle-wind': W('battle-wind', 'רוח לחימה', '🥋', 'fighting'),
};

// Weather that can actually occur in each zone, by game-clock phase.
// Indoor/underground zones (cave, haunted house, dojo) never get sun or
// open-sky storms; the volcano never gets rain/snow; strong sun and
// bloom are daytime-only.
export const ZONE_WEATHER_POOLS: Record<string, { day: string[]; night: string[] }> = {
  meadow: { day: ['sun', 'rain', 'bloom', 'storm'], night: ['dew', 'rain', 'storm'] },
  lake: { day: ['sun', 'rain', 'storm'], night: ['tide', 'rain', 'storm'] },
  beach: { day: ['sun', 'rain', 'storm'], night: ['tide', 'rain', 'storm'] },
  cave: { day: ['sand', 'rock-dust', 'fog'], night: ['sand', 'rock-dust', 'fog'] },
  haunted: { day: ['fog', 'rain'], night: ['fog', 'dark-night', 'rain'] },
  volcano: { day: ['sun', 'heat', 'sand'], night: ['heat', 'sand'] },
  dojo: { day: ['battle-wind', 'sun', 'rain'], night: ['battle-wind', 'rain'] },
  premium: { day: ['sun', 'rain', 'storm', 'bloom', 'snow'],
    night: ['rain', 'storm', 'snow', 'fog', 'dew'] },
};
// No zone context (home screen, gym/trainer battles): the home meadow's
// weather, labelled with its zone so it is never mistaken for a global
// weather that contradicts the zone the player then enters.
export const DEFAULT_WEATHER_ZONE = 'meadow';

function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Weather for a zone on a daily-reset day in a clock phase. Deterministic:
// every player in the same zone/phase/day sees (and fights under) the
// same weather. `clock` is the game clock ({ isNight } / { phase });
// without one, daytime is assumed.
export function dailyWeather(zoneId?: string | null, dayKey?: string,
  clock?: { isNight?: boolean; phase?: string } | null): ZoneWeather {
  const zone = zoneId && ZONE_WEATHER_POOLS[zoneId] ? zoneId : DEFAULT_WEATHER_ZONE;
  const phase: 'day' | 'night' =
    clock?.isNight || clock?.phase === 'night' ? 'night' : 'day';
  const day = String(dayKey || '');
  const pool = ZONE_WEATHER_POOLS[zone][phase];
  const def = WEATHERS[pool[seedOf(`${day}|${zone}|${phase}`) % pool.length]];
  return { ...def, zoneId: zone, phase, day };
}

// Damage multiplier a move type gets under a weather snapshot. Status
// moves (no power) never take a weather bonus — the engine only calls
// this on the damaging path, and the guard keeps that true by contract.
export function weatherMultiplier(weather: { bonusType?: string; type?: string } | null | undefined,
  moveType: string, movePower?: number | null): number {
  if (!weather || !movePower) return 1;
  return (weather.bonusType || weather.type) === moveType
    ? WEATHER_BONUS_MULTIPLIER : 1;
}
