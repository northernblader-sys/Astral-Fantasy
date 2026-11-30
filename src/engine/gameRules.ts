import {
  DEFAULT_BOT_API_URL,
  HUNTER_RANKS,
  type HunterRank,
  type ShopEntry,
} from '../data/botData';

export type DisplayTheme = 'dark' | 'light' | 'auto';

export interface PlayerSettings {
  name: string;
  handle: string;
  bio: string;
  sfx: boolean;
  volume: number;
  displayTheme: DisplayTheme;
  reduceMotion: boolean;
  botApiUrl: string;
}

export interface PlayerStats {
  str: number;
  agi: number;
  int: number;
  def: number;
  lck: number;
}

export interface InventoryStack {
  id: string;
  instanceId?: string;
  name: string;
  type: string;
  slot?: string | null;
  rarity: string;
  qty: number;
  sellPrice?: number | null;
  description?: string;
  image?: string;
  statBonuses?: Record<string, number> | null;
}

export interface QuestProgressItem {
  id: string;
  name: string;
  desc: string;
  track: string;
  current: number;
  goal: number;
  claimed: boolean;
  ready: boolean;
  rewardLabel: string;
}

export interface PlayerState {
  signedIn: boolean;
  needsRegistration: boolean;
  uid?: string;
  solars: number;
  gems: number;
  vault: number;
  xp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  stamina: number;
  maxStamina: number;
  seasonXp: number;
  seasonPoints: number;
  level: number;
  fame: number;
  fameTitle?: string;
  wins: number;
  losses: number;
  premiumActive: boolean;
  rankTitle?: string;
  stats: PlayerStats;
  inventory: InventoryStack[];
  equippedGear: Record<string, InventoryStack | null>;
  ownedCharacters: string[];
  equippedCharacter: string | null;
  pfpUrl?: string | null;
  bannerUrl?: string | null;
  settings: PlayerSettings;
}

export const EMPTY_PLAYER_STATE: PlayerState = {
  signedIn: false,
  needsRegistration: false,
  solars: 0,
  gems: 0,
  vault: 0,
  xp: 0,
  xpIntoLevel: 0,
  xpForLevel: 100,
  xpToNext: 100,
  hp: 0,
  maxHp: 100,
  mp: 0,
  maxMp: 100,
  stamina: 0,
  maxStamina: 100,
  seasonXp: 0,
  seasonPoints: 0,
  level: 1,
  fame: 0,
  wins: 0,
  losses: 0,
  premiumActive: false,
  stats: { str: 0, agi: 0, int: 0, def: 0, lck: 0 },
  inventory: [],
  equippedGear: {},
  ownedCharacters: [],
  equippedCharacter: null,
  pfpUrl: null,
  bannerUrl: null,
  settings: {
    name: '',
    handle: '',
    bio: '',
    sfx: true,
    volume: 70,
    displayTheme: 'dark',
    reduceMotion: false,
    botApiUrl: DEFAULT_BOT_API_URL,
  },
};

export function isValidBotUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 7_000_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Re-bases legacy item/avatar/banner hosts (animeastral.qzz.io / play.astral.qzz.io)
 * and Bot-hosted /assets or /uploads paths through the same-origin /bot-proxy
 * so item plates, season banners, PFPs, and avatars load without cross-origin blocks.
 */
export function resolveItemArtUrl(rawUrl: string | null | undefined, apiBase: string): string {
  const s = String(rawUrl ?? '').trim();
  if (!s) return '';
  const cleanBase = apiBase.trim().replace(/\/+$/, '');
  const isCustomBase = Boolean(cleanBase && cleanBase !== DEFAULT_BOT_API_URL);
  const proxySuffix = isCustomBase ? `?botBase=${encodeURIComponent(cleanBase)}` : '';

  const plateMatch = /^(?:https?:)?\/\/[^/]+(\/(?:assets|uploads)\/[^?#]+)/i.exec(s);
  if (plateMatch) {
    return `/bot-proxy${plateMatch[1]}${proxySuffix}`;
  }

  if (/^\.?\/?(?:assets|uploads)\//.test(s)) {
    const rel = `/${s.replace(/^\.?\//, '')}`;
    if (rel === '/assets/login-art.jpg') return rel;
    return `/bot-proxy${rel}${proxySuffix}`;
  }

  if (cleanBase && s.startsWith(`${cleanBase}/`)) {
    const rel = s.slice(cleanBase.length);
    if (/^\/(?:assets|uploads)\//.test(rel)) {
      return `/bot-proxy${rel.split('?')[0]}${proxySuffix}`;
    }
  }

  if (/^(https?:)?\/\//i.test(s) || s.startsWith('data:')) {
    return s;
  }
  if (cleanBase) {
    const rel = `${s.startsWith('/') ? '' : '/'}${s}`;
    return /^\/(?:assets|uploads)\//.test(rel)
      ? `/bot-proxy${rel}${proxySuffix}`
      : `${cleanBase}${rel}`;
  }
  return s;
}

export function cleanServerText(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  const cleaned = String(value)
    .replace(/\{\{\s*([^{}]*?)\s*\}\}/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

export function getHunterRank(level: number, ranks = HUNTER_RANKS): HunterRank {
  return (
    ranks.find((r) => level >= r.min && level <= r.max) ??
    ranks[ranks.length - 1]
  );
}

export function getBattlePassProgress(
  seasonXp: number,
  maxTier = 40,
  baseCost = 150,
  step = 10
): {
  tier: number;
  currentTierXp: number;
  nextTierCost: number;
  percent: number;
} {
  let remaining = Math.max(0, seasonXp);
  let tier = 0;
  let cost = baseCost;
  while (tier < maxTier && remaining >= cost) {
    remaining -= cost;
    tier += 1;
    cost = baseCost + tier * step;
  }
  const percent = tier >= maxTier ? 100 : Math.min(100, Math.round((remaining / cost) * 100));
  return {
    tier,
    currentTierXp: remaining,
    nextTierCost: cost,
    percent,
  };
}

export function filterShopItems(
  items: ShopEntry[],
  shelfKey: string,
  rarityFilter: string,
  query: string
): ShopEntry[] {
  const q = query.trim().toLowerCase();
  const rFilter = rarityFilter.trim().toLowerCase();
  return items.filter((item) => {
    const shelfOk = shelfKey === 'all' || item.shelfKey === shelfKey;
    const rarityOk = rFilter === 'all' || item.rarity.toLowerCase() === rFilter;
    const qOk =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q);
    return shelfOk && rarityOk && qOk;
  });
}

export function formatTimeRemaining(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Ended';
  const totalHours = Math.floor(ms / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  return hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
}

export function toggleMonsterInTeam(
  team: number[],
  monsterId: number
): { ok: boolean; error?: string; nextTeam: number[] } {
  const idx = team.indexOf(monsterId);
  if (idx > -1) {
    return { ok: true, nextTeam: team.filter((id) => id !== monsterId) };
  }
  if (team.length >= 6) {
    return { ok: false, error: 'Active team is full (max 6).', nextTeam: team };
  }
  return { ok: true, nextTeam: [...team, monsterId] };
}

export function normalizePhoneInput(raw: string): string {
  return raw.replace(/[^\d+]/g, '').trim();
}

export function isValidPhoneInput(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 16;
}

export interface CharacterSpinInput {
  id: string;
  claimed?: boolean;
  claimedBy?: string | null;
  claimedByYou?: boolean;
  owned?: boolean;
  locked?: boolean;
  frozen?: boolean;
  unreleased?: boolean;
  canSpin?: boolean;
  spinsLeft?: number;
}

export function isCharacterClaimed(c: CharacterSpinInput): boolean {
  return Boolean(c.claimed || c.claimedBy || c.claimedByYou);
}

export function canSpinCharacter(
  c: CharacterSpinInput,
  ownedIds: readonly string[] = []
): boolean {
  const owned = Boolean(c.owned || ownedIds.includes(c.id));
  return Boolean(
    c.canSpin &&
      !isCharacterClaimed(c) &&
      !owned &&
      !c.locked &&
      !c.frozen &&
      !c.unreleased &&
      (c.spinsLeft == null || c.spinsLeft > 0)
  );
}

export function formatSeasonTagline(
  rawDesc?: string | null,
  fallback = 'Climb the Grand Tower of Gates.'
): string {
  const cleaned = cleanServerText(rawDesc, '');
  if (!cleaned) return fallback;
  if (cleaned.length <= 72) return cleaned;
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const candidate =
    sentences.find((s) => s.length >= 24 && s.length <= 72) ??
    sentences[sentences.length - 1] ??
    cleaned;
  if (candidate.length <= 72) return candidate;
  return `${candidate.slice(0, 69).trimEnd()}...`;
}

export function getAccountNavLabel(signedIn: boolean): 'Profile' | 'Sign in' {
  return signedIn ? 'Profile' : 'Sign in';
}
