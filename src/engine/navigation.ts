import type { ProfileSubTab } from '../components/ProfileView';

export type AppTab =
  | 'home'
  | 'shop'
  | 'season'
  | 'guilds'
  | 'pokemon'
  | 'ranks'
  | 'player'
  | 'premium'
  | 'profile'
  | 'login';

export interface AppRoute {
  tab: AppTab;
  playerUid?: string | null;
  guildId?: string | null;
  characterId?: string | null;
  profileSubTab?: ProfileSubTab;
}

export function parseAppRoute(pathname: string, search = ''): AppRoute {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  if (cleanPath === '/' || cleanPath === '/home') {
    return { tab: 'home' };
  }
  if (cleanPath === '/shop') {
    return { tab: 'shop' };
  }
  if (cleanPath === '/season') {
    const ch = params.get('char');
    return { tab: 'season', characterId: ch ? ch.trim() : null };
  }
  if (cleanPath === '/guilds') {
    return { tab: 'guilds', guildId: null };
  }
  if (cleanPath.startsWith('/guilds/')) {
    const gid = decodeURIComponent(cleanPath.slice('/guilds/'.length)).trim();
    return { tab: 'guilds', guildId: gid || null };
  }
  if (cleanPath === '/pokemon') {
    return { tab: 'pokemon' };
  }
  if (cleanPath === '/ranks' || cleanPath === '/leaderboard') {
    return { tab: 'ranks' };
  }
  if (cleanPath.startsWith('/players/')) {
    const uid = decodeURIComponent(cleanPath.slice('/players/'.length)).trim();
    return uid ? { tab: 'player', playerUid: uid } : { tab: 'ranks' };
  }
  if (cleanPath === '/premium') {
    return { tab: 'premium' };
  }
  if (cleanPath === '/profile/style') {
    return { tab: 'profile', profileSubTab: 'style' };
  }
  if (cleanPath === '/profile/settings') {
    return { tab: 'profile', profileSubTab: 'settings' };
  }
  if (cleanPath === '/profile') {
    return { tab: 'profile', profileSubTab: 'overview' };
  }
  if (cleanPath === '/login') {
    return { tab: 'login' };
  }

  return { tab: 'home' };
}

export function buildAppRouteUrl(route: AppRoute): string {
  switch (route.tab) {
    case 'home':
      return '/';
    case 'shop':
      return '/shop';
    case 'season':
      return route.characterId
        ? `/season?char=${encodeURIComponent(route.characterId)}`
        : '/season';
    case 'guilds':
      return route.guildId
        ? `/guilds/${encodeURIComponent(route.guildId)}`
        : '/guilds';
    case 'pokemon':
      return '/pokemon';
    case 'ranks':
      return '/ranks';
    case 'player':
      return route.playerUid
        ? `/players/${encodeURIComponent(route.playerUid)}`
        : '/ranks';
    case 'premium':
      return '/premium';
    case 'profile':
      if (route.profileSubTab === 'style') return '/profile/style';
      if (route.profileSubTab === 'settings') return '/profile/settings';
      return '/profile';
    case 'login':
      return '/login';
    default:
      return '/';
  }
}
