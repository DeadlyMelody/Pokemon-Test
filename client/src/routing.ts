// Browser history routing for the SPA: every main view has a real URL
// (/summoning, /pokedex/150, /profile/<name>, /news/<id>) so the browser
// back/forward buttons move between in-game pages instead of leaving
// the game, and a refresh keeps the current page (the server already
// serves index.html for unknown paths).
export interface GameRoute {
  view: string;
  dexSpeciesId: number | null;
  profileTarget: string;
  newsPostId: string | null;
}

export const VIEWS = new Set([
  'home', 'battle', 'team', 'center', 'shop', 'bag', 'premium', 'gyms',
  'regions', 'trainers', 'pokedex', 'wiki', 'settings', 'achievements',
  'collections', 'farm', 'town', 'news', 'winter', 'movemaster',
  'evtraining', 'powercalc', 'workshop', 'market', 'trade', 'pvp',
  'leaderboard', 'forum', 'guilds', 'messages', 'profile', 'wardrobe',
  'summoning', 'public-profile', 'notifications', 'credits', 'admin', 'store',
]);

export const emptyRoute = (view = 'home'): GameRoute =>
  ({ view, dexSpeciesId: null, profileTarget: '', newsPostId: null });

export function parseRoute(pathname: string, search = ''): GameRoute {
  const parts = String(pathname || '/').split('/').filter(Boolean)
    .map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  // Legacy shared profile links: /?profile=<username>
  const legacyProfile = new URLSearchParams(search).get('profile');
  if (!parts.length && legacyProfile)
    return { ...emptyRoute('public-profile'), profileTarget: legacyProfile };
  if (!parts.length) return emptyRoute('home');
  const [head, arg] = parts;
  if (head === 'pokedex') {
    const id = Math.round(Number(arg));
    return { ...emptyRoute('pokedex'), dexSpeciesId: id > 0 ? id : null };
  }
  if (head === 'profile' && arg)
    return { ...emptyRoute('public-profile'), profileTarget: arg };
  if (head === 'news' && arg)
    return { ...emptyRoute('news'), newsPostId: arg };
  if (VIEWS.has(head) || head.startsWith('legal-')) return emptyRoute(head);
  return emptyRoute('home');
}

export function routeUrl(route: GameRoute): string {
  if (route.view === 'home') return '/';
  if (route.view === 'pokedex' && route.dexSpeciesId)
    return `/pokedex/${route.dexSpeciesId}`;
  if (route.view === 'public-profile' && route.profileTarget)
    return `/profile/${encodeURIComponent(route.profileTarget)}`;
  if (route.view === 'news' && route.newsPostId)
    return `/news/${encodeURIComponent(route.newsPostId)}`;
  return `/${route.view}`;
}

export const sameRoute = (a: GameRoute, b: GameRoute) =>
  routeUrl(a) === routeUrl(b);
