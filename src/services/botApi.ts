import {
  DEFAULT_BOT_API_URL,
  RARITY_COLORS,
  type BotMetaInfo,
  type CharacterDetailInfo,
  type CharacterEntry,
  type GemPackage,
  type LeaderboardEntry,
  type PokemonRegion,
  type PokemonStarter,
  type PremiumPlan,
  type PublicPlayerProfile,
  type SeasonEntry,
  type SeasonTierItem,
  type ShopEntry,
} from '../data/botData';
import {
  cleanServerText,
  isSafeImageUrl,
  isValidBotUrl,
  resolveItemArtUrl,
  type InventoryStack,
  type PlayerState,
  type QuestProgressItem,
} from '../engine/gameRules';

export interface LookupAccountResult {
  handle: string;
  name: string;
  username?: string | null;
  level?: number;
  rank?: { title?: string; emoji?: string } | null;
  avatarUrl?: string | null;
  maskedPhone?: string | null;
}

export interface LiveBotSyncResult {
  connected: boolean;
  serverName?: string;
  meta?: BotMetaInfo;
  season?: SeasonEntry;
  seasonRoster?: CharacterEntry[];
  characters?: CharacterEntry[];
  shopItems?: ShopEntry[];
  leaderboard?: LeaderboardEntry[];
  premiumPlans?: PremiumPlan[];
  gemPackages?: GemPackage[];
  pokemonRegions?: PokemonRegion[];
  pokemonStarters?: PokemonStarter[];
  playerPatch?: Partial<PlayerState>;
  quests?: QuestProgressItem[];
  rankings?: Record<string, { position: number; of: number }>;
  error?: string;
}

let sessionToken: string | null = null;

export function getAuthToken(): string | null {
  return sessionToken;
}

export function setAuthToken(next: string | null): void {
  sessionToken = next ? String(next) : null;
}

export function hasAuthToken(): boolean {
  return Boolean(sessionToken);
}

function cleanBaseUrl(baseUrl?: string): string {
  const candidate = (baseUrl ?? DEFAULT_BOT_API_URL).trim().replace(/\/+$/, '');
  if (candidate && isValidBotUrl(candidate)) return candidate;
  return DEFAULT_BOT_API_URL;
}

function newIdempotencyKey(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure random generator is unavailable.');
}

async function apiRequest<T>(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    timeoutMs?: number;
    idempotencyKey?: string;
  } = {}
): Promise<T> {
  const base = cleanBaseUrl(baseUrl);
  const method = options.method ?? 'GET';
  const mutating = !['GET', 'HEAD'].includes(method);
  const idempKey = mutating ? (options.idempotencyKey ?? newIdempotencyKey()) : undefined;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000);

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let res: Response;
  try {
    res = await fetch(`/bot-proxy/api${normalizedPath}`, {
      method,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(base !== DEFAULT_BOT_API_URL ? { 'X-Bot-Api-Base': base } : {}),
        ...(options.body !== undefined || mutating ? { 'Content-Type': 'application/json' } : {}),
        ...(idempKey ? { 'Idempotency-Key': idempKey } : {}),
        ...(options.auth !== false && sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    window.clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('The Bot Server took too long to respond.');
    }
    throw new Error('Unable to reach the Bot Server.');
  }
  window.clearTimeout(timer);

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok || data?.ok === false) {
    if (res.status === 401) {
      setAuthToken(null);
    }
    const errMsg =
      typeof data?.error === 'string'
        ? data.error
        : typeof data?.message === 'string'
          ? data.message
          : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

function mapCharacterRecord(raw: Record<string, any>, apiBase: string): CharacterEntry {
  const abilityObj = raw.ability && typeof raw.ability === 'object' ? raw.ability : null;
  const abilityName = cleanServerText(
    abilityObj?.name ?? (typeof raw.ability === 'string' ? raw.ability : ''),
    'Unique Trait'
  );
  const abilityFlavor = cleanServerText(abilityObj?.flavor ?? raw.abilityFlavor, '');
  const rarity = cleanServerText(raw.rarity, 'kindled').toLowerCase();
  const claimed = Boolean(raw.claimed || raw.claimedBy);
  const locked = Boolean(raw.locked ?? raw.frozen);
  const unreleased = Boolean(raw.unreleased);
  const owned = Boolean(raw.owned);
  const spinsLeft = raw.spinsLeft != null ? Number(raw.spinsLeft) : undefined;
  return {
    id: String(raw.id ?? ''),
    name: cleanServerText(raw.name, 'Character'),
    emoji: typeof raw.emoji === 'string' ? raw.emoji : undefined,
    rarity,
    stars: Number(raw.stars ?? 3),
    tag: typeof raw.tag === 'string' ? raw.tag : null,
    atkType: raw.atkType === 'int' || raw.atkType === 'agi' ? raw.atkType : 'str',
    atk: raw.statBonuses?.atk != null ? Number(raw.statBonuses.atk) : undefined,
    def: raw.statBonuses?.def != null ? Number(raw.statBonuses.def) : undefined,
    agi: raw.statBonuses?.agi != null ? Number(raw.statBonuses.agi) : undefined,
    ability: abilityName,
    abilityFlavor,
    description: cleanServerText(raw.description, ''),
    image: resolveItemArtUrl(raw.image ?? raw.spinImage ?? raw.infoImage, apiBase),
    seasonId: typeof raw.seasonId === 'string' ? raw.seasonId : null,
    characterTier: typeof raw.characterTier === 'string' ? raw.characterTier : null,
    exclusive: Boolean(raw.exclusive),
    spinOnly: Boolean(raw.spinOnly),
    claimed,
    claimedBy: typeof raw.claimedBy === 'string' ? raw.claimedBy : null,
    claimedByYou: Boolean(raw.claimedByYou),
    locked,
    frozen: Boolean(raw.frozen),
    unreleased,
    owned,
    equipped: Boolean(raw.equipped),
    spinCurrency: raw.currency === 'solars' ? 'solars' : 'gems',
    spinCost: raw.cost != null ? Number(raw.cost) : raw.mondPrice != null ? Number(raw.mondPrice) : undefined,
    spinsLeft,
    maxSpins: raw.maxSpins != null ? Number(raw.maxSpins) : undefined,
    canSpin:
      Boolean(raw.canSpin) &&
      !claimed &&
      !locked &&
      !unreleased &&
      !owned &&
      (spinsLeft == null || spinsLeft > 0),
  };
}

function mapPlayerToPatch(p: Record<string, any>, apiBase: string): Partial<PlayerState> {
  const wallet = p.wallet && typeof p.wallet === 'object' ? p.wallet : {};
  const xpProgress = p.xpProgress && typeof p.xpProgress === 'object' ? p.xpProgress : {};
  const fameObj = p.fame && typeof p.fame === 'object' ? p.fame : null;
  const record = p.record && typeof p.record === 'object' ? p.record : {};
  const statsObj = p.stats && typeof p.stats === 'object' ? p.stats : {};
  const staminaObj = p.stamina && typeof p.stamina === 'object' ? p.stamina : {};

  const invRaw: Array<Record<string, any>> = Array.isArray(p.inventory) ? p.inventory : [];
  const inventory: InventoryStack[] = invRaw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id ?? item.itemId ?? ''),
      instanceId: item.instanceId ? String(item.instanceId) : item.id ? String(item.id) : undefined,
      name: cleanServerText(item.name, String(item.id ?? 'Item')),
      type: cleanServerText(item.type, 'item').toLowerCase(),
      slot: typeof item.slot === 'string' ? item.slot : null,
      rarity: cleanServerText(item.rarity, 'common').toLowerCase(),
      qty: Number(item.qty ?? item.quantity ?? 1),
      sellPrice: item.sellPrice != null ? Number(item.sellPrice) : item.salePrice != null ? Number(item.salePrice) : null,
      description: cleanServerText(item.description ?? item.desc, ''),
      image: resolveItemArtUrl(item.image ?? item.icon, apiBase),
      statBonuses: item.statBonuses && typeof item.statBonuses === 'object' ? item.statBonuses : null,
    }));

  const equippedGear: Record<string, InventoryStack | null> = {};
  if (p.equipment && typeof p.equipment === 'object') {
    const rawSlots = p.equipment.slots && typeof p.equipment.slots === 'object' ? p.equipment.slots : p.equipment;
    for (const [slotKey, val] of Object.entries(rawSlots)) {
      if (val && typeof val === 'object') {
        const it = val as Record<string, any>;
        equippedGear[slotKey] = {
          id: String(it.id ?? ''),
          instanceId: it.instanceId ? String(it.instanceId) : undefined,
          name: cleanServerText(it.name, slotKey),
          type: cleanServerText(it.type, 'gear').toLowerCase(),
          slot: slotKey,
          rarity: cleanServerText(it.rarity, 'common').toLowerCase(),
          qty: 1,
          image: resolveItemArtUrl(it.image ?? it.icon, apiBase),
          statBonuses: it.statBonuses && typeof it.statBonuses === 'object' ? it.statBonuses : null,
        };
      } else {
        equippedGear[slotKey] = null;
      }
    }
  }

  return {
    signedIn: true,
    needsRegistration: false,
    uid: typeof p.uid === 'string' ? p.uid : undefined,
    level: Number(p.level ?? 1),
    solars: Number(wallet.solars ?? p.solars ?? 0),
    gems: Number(wallet.gems ?? p.gems ?? 0),
    vault: Number(wallet.vault ?? p.vault ?? 0),
    xp: Number(p.xp ?? xpProgress.intoLevel ?? 0),
    xpIntoLevel: Number(xpProgress.intoLevel ?? 0),
    xpForLevel: Number(xpProgress.forLevel ?? 100),
    xpToNext: Number(xpProgress.xpToNext ?? 0),
    hp: Number(p.hp ?? 100),
    maxHp: Number(p.maxHp ?? 100),
    mp: Number(p.mp ?? 0),
    maxMp: Number(p.maxMp ?? 100),
    stamina: Number(staminaObj.current ?? p.stamina ?? 0),
    maxStamina: Number(staminaObj.max ?? 100),
    fame: Number(fameObj ? fameObj.value ?? 0 : (p.fame ?? 0)),
    fameTitle: fameObj?.tier?.title ? cleanServerText(fameObj.tier.title) : undefined,
    wins: Number(record.wins ?? p.wins ?? 0),
    losses: Number(record.losses ?? p.losses ?? 0),
    premiumActive: Boolean(p.premium?.active ?? p.premium),
    rankTitle: p.rank?.title ? cleanServerText(p.rank.title) : undefined,
    stats: {
      str: Number(statsObj.str ?? 0),
      agi: Number(statsObj.agi ?? 0),
      int: Number(statsObj.int ?? 0),
      def: Number(statsObj.def ?? 0),
      lck: Number(statsObj.lck ?? 0),
    },
    inventory,
    equippedGear,
    seasonXp: Number(p.season?.passXp ?? p.seasonXp ?? 0),
    seasonPoints: Number(p.seasonPoints ?? p.season?.points ?? 0),
    ownedCharacters: Array.isArray(p.ownedCharacters)
      ? p.ownedCharacters.map((c: any) => (typeof c === 'string' ? c : String(c?.id ?? ''))).filter(Boolean)
      : [],
    equippedCharacter:
      typeof p.equippedCharacter === 'string'
        ? p.equippedCharacter
        : p.equippedCharacter?.id
          ? String(p.equippedCharacter.id)
          : null,
    pfpUrl: (() => {
      const rawAvatar =
        p.avatarUrl ?? p.pfpUrl ?? p.pfp ?? p.avatar ?? p.selectedPfp ?? p.profile?.avatarUrl;
      return typeof rawAvatar === 'string' && rawAvatar.trim()
        ? resolveItemArtUrl(rawAvatar, apiBase)
        : null;
    })(),
    bannerUrl: (() => {
      const rawBanner =
        p.bannerUrl ?? p.banner ?? p.selectedBanner ?? p.profile?.bannerUrl;
      return typeof rawBanner === 'string' && rawBanner.trim()
        ? resolveItemArtUrl(rawBanner, apiBase)
        : null;
    })(),
    settings: {
      name: cleanServerText(p.name, 'Adventurer'),
      handle: cleanServerText(p.username ?? p.handle, ''),
      bio: cleanServerText(p.bio, ''),
      sfx: true,
      volume: 70,
      displayTheme: 'dark',
      reduceMotion: false,
      botApiUrl: apiBase,
    },
  };
}

/* ────────────────────────────── AUTH FLOW ───────────────────────────────── */

export async function lookupBotAccount(baseUrl: string, name: string): Promise<LookupAccountResult> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<Record<string, any>>(base, '/auth/lookup', {
    method: 'POST',
    auth: false,
    body: { name: name.trim() },
  });
  return {
    handle: String(res.handle ?? ''),
    name: cleanServerText(res.name, name.trim()),
    username: typeof res.username === 'string' ? res.username : null,
    level: res.level != null ? Number(res.level) : undefined,
    rank: res.rank && typeof res.rank === 'object' ? res.rank : null,
    avatarUrl: typeof res.avatarUrl === 'string' ? resolveItemArtUrl(res.avatarUrl, base) : null,
    maskedPhone: typeof res.maskedPhone === 'string' ? res.maskedPhone : null,
  };
}

export async function requestBotOtp(
  baseUrl: string,
  target: { handle?: string; phone?: string }
): Promise<{ ok: boolean; message?: string; maskedPhone?: string | null; expiresAt?: string; devCode?: string }> {
  const body = target.handle ? { handle: target.handle } : { phone: target.phone };
  return apiRequest(baseUrl, '/auth/request-otp', {
    method: 'POST',
    auth: false,
    body,
  });
}

export async function verifyBotOtp(
  baseUrl: string,
  target: { handle?: string; phone?: string },
  code: string
): Promise<{
  ok: boolean;
  needsRegistration: boolean;
  playerPatch?: Partial<PlayerState>;
}> {
  const body = { ...(target.handle ? { handle: target.handle } : { phone: target.phone }), code: code.trim() };
  const out = await apiRequest<{
    ok: boolean;
    token?: string;
    needsRegistration?: boolean;
    player?: Record<string, any>;
  }>(baseUrl, '/auth/verify-otp', {
    method: 'POST',
    auth: false,
    body,
  });
  if (out.token) {
    setAuthToken(out.token);
  }
  const base = cleanBaseUrl(baseUrl);
  return {
    ok: true,
    needsRegistration: Boolean(out.needsRegistration),
    playerPatch: out.player ? mapPlayerToPatch(out.player, base) : undefined,
  };
}

export async function registerBotAccount(
  baseUrl: string,
  payload: { name: string; classId: string; raceId: string }
): Promise<{ ok: boolean; playerPatch?: Partial<PlayerState> }> {
  const out = await apiRequest<{ ok: boolean; player?: Record<string, any> }>(
    baseUrl,
    '/auth/register',
    {
      method: 'POST',
      body: payload,
    }
  );
  const base = cleanBaseUrl(baseUrl);
  return {
    ok: true,
    playerPatch: out.player ? mapPlayerToPatch(out.player, base) : undefined,
  };
}

export async function checkBotSession(baseUrl: string): Promise<{
  signedIn: boolean;
  needsRegistration: boolean;
  playerPatch?: Partial<PlayerState>;
}> {
  const base = cleanBaseUrl(baseUrl);
  const out = await apiRequest<{
    signedIn?: boolean;
    needsRegistration?: boolean;
    player?: Record<string, any>;
  }>(base, '/auth/session');
  if (!out.signedIn && sessionToken) {
    setAuthToken(null);
  }
  return {
    signedIn: Boolean(out.signedIn),
    needsRegistration: Boolean(out.needsRegistration),
    playerPatch: out.player ? mapPlayerToPatch(out.player, base) : undefined,
  };
}

export async function logoutBotSession(baseUrl: string): Promise<void> {
  try {
    await apiRequest(baseUrl, '/auth/logout', { method: 'POST', body: {} });
  } finally {
    setAuthToken(null);
  }
}

/* ────────────────────────────── MUTATIONS ───────────────────────────────── */

export async function buyBotShopItem(baseUrl: string, id: string, qty = 1) {
  return apiRequest<{ ok: boolean; message?: string; solars?: number; gems?: number }>(
    baseUrl,
    '/shop/buy',
    { method: 'POST', body: { id, qty } }
  );
}

export async function spinBotBanner(baseUrl: string, characterId: string, count = 1) {
  return apiRequest<{ ok: boolean; won?: boolean; message?: string }>(
    baseUrl,
    `/characters/${encodeURIComponent(characterId)}/spin`,
    { method: 'POST', body: { count } }
  );
}

export async function useBotInventoryItem(baseUrl: string, itemInstanceId: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/me/inventory/use', {
    method: 'POST',
    body: { itemInstanceId },
  });
}

export async function equipBotItem(baseUrl: string, itemInstanceId: string, slot: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/me/equipment/equip', {
    method: 'POST',
    body: { itemInstanceId, slot },
  });
}

export async function unequipBotSlot(baseUrl: string, slot: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/me/equipment/unequip', {
    method: 'POST',
    body: { slot },
  });
}

export async function claimBotQuest(baseUrl: string, id: string) {
  return apiRequest<{ ok: boolean; message?: string }>(baseUrl, '/quests/claim', {
    method: 'POST',
    body: { id },
  });
}

export async function patchBotProfile(
  baseUrl: string,
  patch: { name?: string; bio?: string }
) {
  return apiRequest<{ ok: boolean }>(baseUrl, '/me', {
    method: 'PATCH',
    body: patch,
  });
}

export async function updateBotProfileImage(
  baseUrl: string,
  kind: 'pfp' | 'banner',
  payload: { url?: string; image?: string }
) {
  const candidate = payload.url ?? payload.image ?? '';
  if (!isSafeImageUrl(candidate)) {
    throw new Error('Invalid image URL or file.');
  }
  return apiRequest<{ ok: boolean; url?: string }>(baseUrl, `/me/${kind}`, {
    method: 'POST',
    body: payload,
  });
}

export async function deleteBotProfileImage(baseUrl: string, kind: 'pfp' | 'banner') {
  return apiRequest<{ ok: boolean }>(baseUrl, `/me/${kind}`, {
    method: 'DELETE',
  });
}

const publicPlayerCache = new Map<string, PublicPlayerProfile>();

export async function fetchBotPublicPlayer(
  baseUrl: string,
  uid: string
): Promise<PublicPlayerProfile> {
  const cleanUid = uid.trim();
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{
    ok: boolean;
    player?: Record<string, any>;
    rankings?: Record<string, { position: number; of: number } | null>;
    isSelf?: boolean;
  }>(base, `/players/${encodeURIComponent(cleanUid)}`);

  const p = res.player ?? {};
  const statsObj = p.stats && typeof p.stats === 'object' ? p.stats : {};
  const recordObj = p.record && typeof p.record === 'object' ? p.record : {};
  const fameObj = p.fame && typeof p.fame === 'object' ? p.fame : null;
  const xpProg = p.xpProgress && typeof p.xpProgress === 'object' ? p.xpProgress : {};
  const dungeonObj = p.dungeon && typeof p.dungeon === 'object' ? p.dungeon : {};
  const eqChar = p.equippedCharacter && typeof p.equippedCharacter === 'object' ? p.equippedCharacter : null;

  const cleanRankings: Record<string, { position: number; of: number }> = {};
  if (res.rankings && typeof res.rankings === 'object') {
    for (const [k, v] of Object.entries(res.rankings)) {
      if (v && typeof v === 'object' && typeof v.position === 'number') {
        cleanRankings[k] = { position: v.position, of: Number(v.of ?? 0) };
      }
    }
  }

  const rawAvatar =
    p.avatarUrl ?? p.pfpUrl ?? p.pfp ?? p.avatar ?? p.selectedPfp ?? p.profile?.avatarUrl;
  const rawBanner = p.bannerUrl ?? p.banner ?? p.selectedBanner ?? p.profile?.bannerUrl;

  const profile: PublicPlayerProfile = {
    uid: String(p.uid ?? cleanUid),
    name: cleanServerText(p.name, 'Hunter'),
    title: p.title ? cleanServerText(p.title) : undefined,
    bio: p.bio ? cleanServerText(p.bio) : undefined,
    avatarUrl:
      typeof rawAvatar === 'string' && rawAvatar.trim()
        ? resolveItemArtUrl(rawAvatar, base)
        : null,
    bannerUrl:
      typeof rawBanner === 'string' && rawBanner.trim()
        ? resolveItemArtUrl(rawBanner, base)
        : null,
    level: Number(p.level ?? 1),
    classId: typeof p.classId === 'string' ? p.classId : undefined,
    raceId: typeof p.raceId === 'string' ? p.raceId : undefined,
    rankTitle: p.rank?.title ? cleanServerText(p.rank.title) : undefined,
    rankEpithet: p.rank?.epithet ? cleanServerText(p.rank.epithet) : undefined,
    xpIntoLevel: Number(xpProg.intoLevel ?? 0),
    xpForLevel: Number(xpProg.forLevel ?? 100),
    xpMaxed: Boolean(xpProg.maxed),
    hp: Number(p.hp ?? 100),
    maxHp: Number(p.maxHp ?? 100),
    mp: Number(p.mp ?? 0),
    maxMp: Number(p.maxMp ?? 100),
    stats: {
      str: Number(statsObj.str ?? 0),
      agi: Number(statsObj.agi ?? 0),
      int: Number(statsObj.int ?? 0),
      def: Number(statsObj.def ?? 0),
      lck: Number(statsObj.lck ?? 0),
    },
    wins: Number(recordObj.wins ?? 0),
    losses: Number(recordObj.losses ?? 0),
    fame: Number(fameObj ? fameObj.value ?? 0 : (p.fame ?? 0)),
    fameDisplay: fameObj?.formatted ? String(fameObj.formatted) : undefined,
    fameTitle: fameObj?.tier?.label
      ? cleanServerText(fameObj.tier.label)
      : fameObj?.tier?.title
        ? cleanServerText(fameObj.tier.title)
        : undefined,
    deepestFloor: Number(dungeonObj.deepestFloor ?? 0),
    conquered: Number(dungeonObj.conquered ?? 0),
    premiumActive: Boolean(p.premium?.active ?? p.premium),
    isSelf: Boolean(res.isSelf),
    registeredAt: typeof p.registeredAt === 'string' ? p.registeredAt : undefined,
    equippedCharacter: eqChar
      ? {
          id: String(eqChar.id ?? ''),
          name: cleanServerText(eqChar.name, 'Character'),
          rarity: typeof eqChar.rarity === 'string' ? eqChar.rarity : undefined,
          ability: cleanServerText(
            eqChar.ability?.name ?? (typeof eqChar.ability === 'string' ? eqChar.ability : ''),
            ''
          ),
          image: resolveItemArtUrl(eqChar.image ?? eqChar.spinImage, base),
        }
      : null,
    rankings: cleanRankings,
  };

  publicPlayerCache.set(profile.uid, profile);
  return profile;
}

export async function fetchBotCharacterDetail(
  baseUrl: string,
  characterId: string
): Promise<CharacterDetailInfo> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{
    ok: boolean;
    wielderCount?: number;
    wielders?: Array<Record<string, any>>;
  }>(base, `/characters/${encodeURIComponent(characterId)}`);
  return {
    wielderCount: Number(res.wielderCount ?? 0),
    wielders: Array.isArray(res.wielders)
      ? res.wielders.map((w) => ({
          uid: String(w.uid ?? ''),
          name: cleanServerText(w.name, 'Hunter'),
          level: Number(w.level ?? 1),
          avatarUrl:
            typeof w.avatarUrl === 'string' && w.avatarUrl.trim()
              ? resolveItemArtUrl(w.avatarUrl, base)
              : null,
        }))
      : [],
  };
}

export async function hydrateLeaderboardAvatars(
  baseUrl: string,
  rows: LeaderboardEntry[],
  maxFetch = 15
): Promise<LeaderboardEntry[]> {
  const base = cleanBaseUrl(baseUrl);
  const targets = rows
    .slice(0, maxFetch)
    .filter((r) => r.uid && !r.uid.startsWith('row_') && !r.avatarUrl);
  if (targets.length === 0) return rows;

  await Promise.allSettled(
    targets.map(async (r) => {
      if (publicPlayerCache.has(r.uid)) return;
      await fetchBotPublicPlayer(base, r.uid);
    })
  );

  return rows.map((r) => {
    const cached = publicPlayerCache.get(r.uid);
    if (!r.avatarUrl && cached?.avatarUrl) {
      return { ...r, avatarUrl: cached.avatarUrl };
    }
    return r;
  });
}

export async function fetchBotLeaderboard(
  baseUrl: string,
  board = 'wealth',
  limit = 50
): Promise<{ rows: LeaderboardEntry[]; you: LeaderboardEntry | null }> {
  const base = cleanBaseUrl(baseUrl);
  const res = await apiRequest<{
    ok: boolean;
    rows?: Array<Record<string, any>>;
    you?: Record<string, any> | null;
  }>(base, `/leaderboard?board=${encodeURIComponent(board)}&limit=${limit}`);

  const palette = ['#e08a6a', '#6aa8e0', '#c06ae0', '#6ae0b0', '#e0c46a', '#e06a8a'];
  const mapRow = (r: Record<string, any>, idx: number): LeaderboardEntry => {
    const uid = String(r.uid ?? `row_${idx}`);
    const cachedAvatar = publicPlayerCache.get(uid)?.avatarUrl ?? null;
    const rawAvatar =
      typeof r.avatarUrl === 'string'
        ? resolveItemArtUrl(r.avatarUrl, base)
        : typeof r.pfp === 'string'
          ? resolveItemArtUrl(r.pfp, base)
          : cachedAvatar;
    return {
      uid,
      position: Number(r.position ?? idx + 1),
      name: cleanServerText(r.name, 'Hunter'),
      handle: typeof r.username === 'string' ? r.username : undefined,
      title: r.title ? cleanServerText(r.title) : undefined,
      level: Number(r.level ?? 1),
      score: Number(r.score ?? 0),
      display: cleanServerText(r.display, String(r.score ?? 0)),
      rankTitle: r.rank?.title ? cleanServerText(r.rank.title) : undefined,
      premium: Boolean(r.premium),
      accent: palette[idx % palette.length],
      avatarUrl: rawAvatar,
    };
  };

  return {
    rows: (res.rows ?? []).map(mapRow),
    you: res.you ? mapRow(res.you, 0) : null,
  };
}

export async function searchBotPlayers(
  baseUrl: string,
  query: string
): Promise<{
  matches: LeaderboardEntry[];
  lookupMatch: LookupAccountResult | null;
}> {
  const q = query.trim().toLowerCase();
  if (!q) return { matches: [], lookupMatch: null };
  const base = cleanBaseUrl(baseUrl);

  const boardsToScan = ['level', 'wealth', 'fame', 'floor', 'wins'];
  const boardResults = await Promise.allSettled(
    boardsToScan.map((b) => fetchBotLeaderboard(base, b, 100))
  );

  const seen = new Map<string, LeaderboardEntry>();
  for (const res of boardResults) {
    if (res.status !== 'fulfilled') continue;
    for (const r of res.value.rows) {
      if (
        !seen.has(r.uid) &&
        (r.name.toLowerCase().includes(q) ||
          (r.handle && r.handle.toLowerCase().includes(q)) ||
          (r.title && r.title.toLowerCase().includes(q)))
      ) {
        seen.set(r.uid, r);
      }
    }
  }

  let matches = Array.from(seen.values()).sort((a, b) => b.level - a.level);
  let lookupMatch: LookupAccountResult | null = null;
  if (matches.length === 0) {
    try {
      lookupMatch = await lookupBotAccount(base, query.trim());
    } catch {
      lookupMatch = null;
    }
  } else {
    matches = await hydrateLeaderboardAvatars(base, matches, 12);
  }

  return { matches, lookupMatch };
}

export async function fetchBotWorldData(
  baseUrl: string,
  currentSignedIn: boolean
): Promise<LiveBotSyncResult> {
  const base = cleanBaseUrl(baseUrl);

  try {
    const health = await apiRequest<{ ok?: boolean; players?: number; bots?: { connected?: number } }>(
      base,
      '/health',
      { auth: false }
    );

    const [
      metaRes,
      shopRes,
      seasonRes,
      charsRes,
      spinsRes,
      boardRes,
      premiumRes,
      pokeMetaRes,
      meRes,
      questsRes,
      ranksRes,
    ] = await Promise.allSettled([
      apiRequest<Record<string, any>>(base, '/meta', { auth: false }),
      apiRequest<Record<string, any>>(base, '/shop'),
      apiRequest<Record<string, any>>(base, '/season'),
      apiRequest<{ ok: boolean; characters?: Array<Record<string, any>> }>(base, '/characters'),
      apiRequest<{ ok: boolean; banners?: Array<Record<string, any>> }>(base, '/spins'),
      fetchBotLeaderboard(base, 'wealth', 15),
      apiRequest<Record<string, any>>(base, '/premium'),
      apiRequest<Record<string, any>>(base, '/pokemon/meta', { auth: false }),
      currentSignedIn || hasAuthToken()
        ? apiRequest<{ ok: boolean; player?: Record<string, any> }>(base, '/me')
        : Promise.resolve(null),
      currentSignedIn || hasAuthToken()
        ? apiRequest<Record<string, any>>(base, '/quests')
        : Promise.resolve(null),
      currentSignedIn || hasAuthToken()
        ? apiRequest<{ ok: boolean; rankings?: Record<string, { position: number; of: number }> }>(
            base,
            '/me/rankings'
          )
        : Promise.resolve(null),
    ]);

    const result: LiveBotSyncResult = {
      connected: Boolean(health?.ok ?? true),
    };

    if (metaRes.status === 'fulfilled' && metaRes.value) {
      const m = metaRes.value;
      result.serverName = cleanServerText(m.botName, 'Astral Fantasy');
      result.meta = {
        botName: cleanServerText(m.botName, 'Astral Fantasy'),
        prefix: String(m.prefix ?? '.'),
        botNumber: typeof m.botNumber === 'string' ? m.botNumber : null,
        supportGroupLink: typeof m.supportGroupLink === 'string' ? m.supportGroupLink : null,
        classes: Array.isArray(m.classes) ? m.classes : [],
        races: Array.isArray(m.races) ? m.races : [],
        ranks: Array.isArray(m.ranks) ? m.ranks : [],
        boards: Array.isArray(m.boards) ? m.boards : [],
      };
    }

    if (shopRes.status === 'fulfilled' && Array.isArray(shopRes.value?.shelves)) {
      const flat: ShopEntry[] = [];
      for (const shelf of shopRes.value.shelves) {
        const shelfKey = String(shelf.key ?? shelf.label ?? 'other').toLowerCase();
        const shelfLabel = cleanServerText(shelf.label ?? shelf.title, 'Items');

        const pushRow = (row: Record<string, any>, groupLabel?: string) => {
          if (!row?.id || !row?.name || row.buyPrice == null) return;
          const rarity = cleanServerText(row.rarity, 'common').toLowerCase();
          flat.push({
            id: String(row.id),
            name: cleanServerText(row.name),
            shelfKey,
            shelfLabel,
            groupLabel,
            type: cleanServerText(row.type, shelfKey).toLowerCase(),
            slot: typeof row.slot === 'string' ? row.slot : null,
            currency: row.currency === 'gems' ? 'gems' : 'solars',
            price: Number(row.buyPrice),
            sellPrice: row.sellPrice != null ? Number(row.sellPrice) : null,
            levelReq: Number(row.levelReq ?? 1),
            rarity,
            desc: cleanServerText(row.description ?? row.effectSummary, 'Available in the Astral Bot Shop.'),
            effectSummary: typeof row.effectSummary === 'string' ? cleanServerText(row.effectSummary) : null,
            image: resolveItemArtUrl(row.image ?? `/assets/items/${row.id}.png`, base),
            statBonuses: row.statBonuses && typeof row.statBonuses === 'object' ? row.statBonuses : null,
            damage: row.damage != null ? Number(row.damage) : null,
            colors: RARITY_COLORS[rarity] ?? RARITY_COLORS.common,
          });
        };

        if (Array.isArray(shelf.groups)) {
          for (const group of shelf.groups) {
            const gLabel = cleanServerText(group.label, '');
            for (const row of group.rows ?? []) {
              pushRow(row, gLabel);
            }
          }
        }
        if (Array.isArray(shelf.items)) {
          for (const row of shelf.items) {
            pushRow(row);
          }
        }
      }
      result.shopItems = flat;
    }

    const spinsMap = new Map<string, Record<string, any>>();
    if (spinsRes.status === 'fulfilled' && Array.isArray(spinsRes.value?.banners)) {
      for (const b of spinsRes.value.banners) {
        const cid = String(b.character?.id ?? '');
        if (cid) spinsMap.set(cid, b);
      }
    }

    if (charsRes.status === 'fulfilled' && Array.isArray(charsRes.value?.characters)) {
      result.characters = charsRes.value.characters.map((c) => {
        const mapped = mapCharacterRecord(c, base);
        const banner = spinsMap.get(mapped.id);
        if (banner) {
          const claimed = Boolean(banner.claimed || banner.claimedBy || mapped.claimed || mapped.claimedBy);
          const locked = Boolean(banner.locked ?? mapped.locked);
          const unreleased = Boolean(banner.unreleased);
          const owned = Boolean(banner.owned ?? mapped.owned);
          const spinsLeft = banner.spinsLeft != null ? Number(banner.spinsLeft) : mapped.spinsLeft;
          return {
            ...mapped,
            claimed,
            claimedBy: typeof banner.claimedBy === 'string' ? banner.claimedBy : mapped.claimedBy,
            claimedByYou: Boolean(banner.claimedByYou),
            locked,
            unreleased,
            owned,
            canSpin:
              Boolean(banner.canSpin) &&
              !claimed &&
              !locked &&
              !unreleased &&
              !owned &&
              !mapped.frozen &&
              (spinsLeft == null || spinsLeft > 0),
            spinCost: banner.cost != null ? Number(banner.cost) : mapped.spinCost,
            spinCurrency: banner.currency === 'solars' ? 'solars' : 'gems',
            spinsLeft,
            maxSpins: banner.maxSpins != null ? Number(banner.maxSpins) : undefined,
          };
        }
        return mapped;
      });
    }

    // Include spin-only characters from /spins not already in /characters
    if (spinsRes.status === 'fulfilled' && Array.isArray(spinsRes.value?.banners)) {
      const existingIds = new Set((result.characters ?? []).map((c) => c.id));
      for (const b of spinsRes.value.banners) {
        const cid = String(b.character?.id ?? '');
        if (cid && !existingIds.has(cid) && b.character) {
          const extra = mapCharacterRecord({ ...b.character, ...b }, base);
          result.characters = [...(result.characters ?? []), extra];
        }
      }
    }

    if (seasonRes.status === 'fulfilled' && seasonRes.value?.season) {
      const sv = seasonRes.value;
      const s = sv.season;
      const tiersRaw: Array<Record<string, any>> = Array.isArray(sv.tiers) ? sv.tiers : [];
      const tiers: SeasonTierItem[] = tiersRaw.map((t) => ({
        tier: Number(t.tier ?? 0),
        reached: Boolean(t.reached),
        claimed: Boolean(t.claimed),
        freeLabel: cleanServerText(t.free?.label ?? t.free?.name, 'Reward'),
        premiumLabel: cleanServerText(t.premium?.label ?? t.premium?.name, 'Premium Bonus'),
        freeImage: resolveItemArtUrl(t.free?.image, base),
        premiumImage: resolveItemArtUrl(t.premium?.image, base),
      }));

      result.season = {
        id: String(s.id ?? 'season_02'),
        number: Number(s.number ?? 2),
        name: cleanServerText(s.name, 'Active Season'),
        tag: sv.active ? 'ACTIVE SEASON' : 'SEASON PASS',
        description: cleanServerText(s.description, ''),
        durationDays: Number(s.durationDays ?? 65),
        tierCount: Number(s.tierCount ?? 40),
        currencyLabel: cleanServerText(sv.currencyLabel ?? s.currencyLabel, 'Stars'),
        remainingMs: Number(sv.runtime?.remainingMs ?? 0),
        arcs: Array.isArray(s.arcs) ? s.arcs.map((a: unknown) => cleanServerText(a)) : [],
        tiers,
        playerTier: sv.player?.tier != null ? Number(sv.player.tier) : 0,
        playerPoints: sv.player?.points != null ? Number(sv.player.points) : 0,
        playerPassXp: sv.player?.passXp != null ? Number(sv.player.passXp) : 0,
        progressPercent: sv.player?.progressPercent != null ? Number(sv.player.progressPercent) : 0,
      };

      if (Array.isArray(s.roster)) {
        const byCharId = new Map((result.characters ?? []).map((c) => [c.id, c]));
        result.seasonRoster = s.roster.map((c: Record<string, any>) => {
          const mapped = mapCharacterRecord(c, base);
          const merged = byCharId.get(mapped.id);
          return merged ? { ...mapped, ...merged, image: merged.image || mapped.image } : mapped;
        });
      }
    }

    if (boardRes.status === 'fulfilled' && boardRes.value) {
      result.leaderboard = await hydrateLeaderboardAvatars(base, boardRes.value.rows, 6).catch(
        () => boardRes.value.rows
      );
    }

    if (premiumRes.status === 'fulfilled' && premiumRes.value) {
      const p = premiumRes.value;
      const perksMap: Record<string, string[]> = {
        weekly: ['2x Daily Solar Stipend', 'Priority Command Queue', 'Custom Profile Banner'],
        monthly: ['Everything in Weekly', '+25% Season Pass XP & Fame', 'Daily Auto-Revive'],
        yearly: ['Everything in Monthly', 'Lowest Daily Cost', 'Full Year Sovereign Coverage'],
      };
      if (Array.isArray(p.plans)) {
        result.premiumPlans = p.plans.map((pl: Record<string, any>) => ({
          id: String(pl.id),
          label: cleanServerText(pl.label),
          priceNaira: Number(pl.priceNaira ?? 0),
          durationDays: Number(pl.durationDays ?? 30),
          perDayNaira: pl.perDayNaira != null ? Number(pl.perDayNaira) : undefined,
          popular: pl.id === 'monthly',
          perks: perksMap[String(pl.id)] ?? ['Season Pass Bonus', 'Custom Profile Media'],
        }));
      }
      if (Array.isArray(p.gemPackages)) {
        result.gemPackages = p.gemPackages.map((g: Record<string, any>) => ({
          id: String(g.id),
          gems: Number(g.gems ?? 0),
          priceNaira: Number(g.priceNaira ?? 0),
          perGemNaira: g.perGemNaira != null ? Number(g.perGemNaira) : undefined,
        }));
      }
    }

    if (pokeMetaRes.status === 'fulfilled' && pokeMetaRes.value) {
      result.pokemonRegions = Array.isArray(pokeMetaRes.value.regions) ? pokeMetaRes.value.regions : [];
      result.pokemonStarters = Array.isArray(pokeMetaRes.value.starters) ? pokeMetaRes.value.starters : [];
    }

    if (meRes.status === 'fulfilled' && meRes.value?.player) {
      const patch = mapPlayerToPatch(meRes.value.player, base);
      if (patch.uid && (!patch.pfpUrl || !patch.bannerUrl)) {
        const pub = await fetchBotPublicPlayer(base, patch.uid).catch(() => null);
        if (pub) {
          if (!patch.pfpUrl && pub.avatarUrl) patch.pfpUrl = pub.avatarUrl;
          if (!patch.bannerUrl && pub.bannerUrl) patch.bannerUrl = pub.bannerUrl;
        }
      }
      result.playerPatch = patch;
    }

    if (questsRes.status === 'fulfilled' && questsRes.value) {
      const rawList = Array.isArray(questsRes.value.quests)
        ? questsRes.value.quests
        : Array.isArray(questsRes.value.daily)
          ? [...questsRes.value.daily, ...(questsRes.value.weekly ?? [])]
          : [];
      result.quests = rawList.map((q: Record<string, any>) => ({
        id: String(q.id ?? ''),
        name: cleanServerText(q.name ?? q.title, 'Quest'),
        desc: cleanServerText(q.description ?? q.desc, ''),
        track: cleanServerText(q.track ?? q.period, 'daily'),
        current: Number(q.progress ?? q.current ?? 0),
        goal: Number(q.goal ?? q.target ?? 1),
        claimed: Boolean(q.claimed),
        ready: Boolean(q.ready ?? (!q.claimed && Number(q.progress ?? 0) >= Number(q.goal ?? 1))),
        rewardLabel: cleanServerText(q.rewardLabel, ''),
      }));
    }

    if (ranksRes.status === 'fulfilled' && ranksRes.value?.rankings && typeof ranksRes.value.rankings === 'object') {
      const cleanRankings: Record<string, { position: number; of: number }> = {};
      for (const [boardKey, val] of Object.entries(ranksRes.value.rankings)) {
        if (val && typeof val === 'object' && typeof val.position === 'number') {
          cleanRankings[boardKey] = {
            position: val.position,
            of: Number(val.of ?? 0),
          };
        }
      }
      result.rankings = cleanRankings;
    }

    return result;
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : 'Unable to reach Bot Server.',
    };
  }
}
