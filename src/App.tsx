import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_BOT_API_URL,
  type BotMetaInfo,
  type CharacterEntry,
  type GemPackage,
  type GuildSummary,
  type LeaderboardEntry,
  type PokemonRegion,
  type PokemonStarter,
  type PremiumPlan,
  type SeasonEntry,
  type ShopEntry,
} from './data/botData';
import {
  DEFAULT_PLAYER_COSMETICS,
  resolveActiveAppTheme,
  resolvePlayerAccessTier,
  type PlayerCosmetics,
  type ProfileThemeId,
} from './data/goldStylePack';
import { GuildsView } from './components/GuildsView';
import { HomeView } from './components/HomeView';
import {
  AstralBrandMark,
  GoldIcon,
  PlayerAvatarImg,
  type GoldIconName,
} from './components/Icons';
import { LeaderboardView } from './components/LeaderboardView';
import { LoginView } from './components/LoginView';
import { PlayerProfileView } from './components/PlayerProfileView';
import { PokemonView } from './components/PokemonView';
import { PremiumView } from './components/PremiumView';
import { ProfileView, type ProfileSubTab } from './components/ProfileView';
import { SeasonView } from './components/SeasonView';
import { ShopView } from './components/ShopView';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import {
  buildAppRouteUrl,
  parseAppRoute,
  type AppRoute,
  type AppTab,
} from './engine/navigation';
import {
  EMPTY_PLAYER_STATE,
  getAccountNavLabel,
  isSafeImageUrl,
  isValidBotUrl,
  type InventoryStack,
  type PlayerSettings,
  type PlayerState,
  type QuestProgressItem,
} from './engine/gameRules';
import {
  buyBotShopItem,
  checkBotSession,
  claimBotQuest,
  deleteBotProfileImage,
  equipBotItem,
  fetchAllPlayerStyles,
  fetchBotWorldData,
  logoutBotSession,
  patchBotProfile,
  resetMyPlayerStyle,
  saveMyPlayerStyle,
  setUnauthorizedHandler,
  spinBotBanner,
  syncBotPlayerOnly,
  unequipBotSlot,
  updateBotProfileImage,
  useBotInventoryItem,
  type LookupAccountResult,
} from './services/botApi';

const PREFS_KEY = 'astral_fantasy_prefs_v1';

const PRIMARY_NAV_ITEMS: {
  id: 'home' | 'shop' | 'season' | 'guilds' | 'pokemon' | 'profile';
  label: string;
  icon: GoldIconName;
}[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'shop', label: 'Shop', icon: 'cart' },
  { id: 'season', label: 'Season', icon: 'sparkle' },
  { id: 'guilds', label: 'Guilds', icon: 'castle' },
  { id: 'pokemon', label: 'Pokemon', icon: 'ball' },
  { id: 'profile', label: 'Profile', icon: 'user' },
];

export default function App() {
  const [state, setState] = useState<PlayerState>(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PlayerSettings>;
        const botApiUrl =
          parsed.botApiUrl && isValidBotUrl(parsed.botApiUrl)
            ? parsed.botApiUrl
            : DEFAULT_BOT_API_URL;
        return {
          ...EMPTY_PLAYER_STATE,
          settings: {
            ...EMPTY_PLAYER_STATE.settings,
            displayTheme: parsed.displayTheme ?? 'dark',
            reduceMotion: Boolean(parsed.reduceMotion),
            sfx: parsed.sfx ?? true,
            volume: typeof parsed.volume === 'number' ? parsed.volume : 70,
            botApiUrl,
          },
        };
      }
    } catch {
      // ignore invalid stored prefs
    }
    return EMPTY_PLAYER_STATE;
  });

  const initialRoute = parseAppRoute(
    typeof window !== 'undefined' ? window.location.pathname : '/',
    typeof window !== 'undefined' ? window.location.search : ''
  );

  const [tab, setTab] = useState<AppTab>(initialRoute.tab);
  const [navHistory, setNavHistory] = useState<AppTab[]>([]);
  const [selectedPlayerUid, setSelectedPlayerUid] = useState<string | null>(
    initialRoute.playerUid ?? null
  );
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(
    initialRoute.guildId ?? null
  );
  const [selectedLookupFallback, setSelectedLookupFallback] = useState<LookupAccountResult | null>(null);
  const [initialCharacterId, setInitialCharacterId] = useState<string | null>(
    initialRoute.characterId ?? null
  );
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>(
    initialRoute.profileSubTab ?? 'overview'
  );
  const [previewProfileTheme, setPreviewProfileTheme] = useState<ProfileThemeId | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loadingWorld, setLoadingWorld] = useState(true);
  const syncSeqRef = useRef(0);

  const [meta, setMeta] = useState<BotMetaInfo | undefined>(undefined);
  const [season, setSeason] = useState<SeasonEntry | undefined>(undefined);
  const [seasonRoster, setSeasonRoster] = useState<CharacterEntry[]>([]);
  const [characters, setCharacters] = useState<CharacterEntry[]>([]);
  const [shopItems, setShopItems] = useState<ShopEntry[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [premiumPlans, setPremiumPlans] = useState<PremiumPlan[]>([]);
  const [gemPackages, setGemPackages] = useState<GemPackage[]>([]);
  const [pokemonRegions, setPokemonRegions] = useState<PokemonRegion[]>([]);
  const [pokemonStarters, setPokemonStarters] = useState<PokemonStarter[]>([]);
  const [guilds, setGuilds] = useState<GuildSummary[]>([]);
  const [quests, setQuests] = useState<QuestProgressItem[]>([]);
  const [playerStyles, setPlayerStyles] = useState<Record<string, PlayerCosmetics>>({});
  const [rankings, setRankings] = useState<Record<string, { position: number; of: number }> | undefined>(
    undefined
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          displayTheme: state.settings.displayTheme,
          reduceMotion: state.settings.reduceMotion,
          sfx: state.settings.sfx,
          volume: state.settings.volume,
          botApiUrl: state.settings.botApiUrl,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [state.settings]);

  const isOwnerAccount = resolvePlayerAccessTier({
    role: state.role,
    isMod: state.isMod,
    isStaff: state.isStaff,
    isAdmin: state.isAdmin,
    handle: state.settings.handle,
    name: state.settings.name,
  }).isOwner;

  const activeAppTheme = resolveActiveAppTheme(
    state.signedIn,
    state.premiumActive,
    state.uid,
    playerStyles,
    tab === 'profile' && profileSubTab === 'style' ? previewProfileTheme : null,
    isOwnerAccount
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('rm', state.settings.reduceMotion);
    root.setAttribute('data-profile-theme', activeAppTheme);
    if (state.settings.displayTheme === 'auto') {
      const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
      root.setAttribute('data-theme', prefersLight ? 'light' : 'dark');
    } else {
      root.setAttribute('data-theme', state.settings.displayTheme);
    }
  }, [state.settings.displayTheme, state.settings.reduceMotion, activeAppTheme]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const showToast = (msg: string) => setToastMsg(msg);

  const syncRouteToUrl = useCallback((route: AppRoute, replace = false) => {
    try {
      const nextUrl = buildAppRouteUrl(route);
      const curUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === curUrl) return;
      if (replace) {
        window.history.replaceState(null, '', nextUrl);
      } else {
        window.history.pushState(null, '', nextUrl);
      }
    } catch {
      // ignore history API failures
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppRoute(window.location.pathname, window.location.search);
      setTab(parsed.tab);
      setSelectedPlayerUid(parsed.playerUid ?? null);
      setSelectedGuildId(parsed.guildId ?? null);
      setInitialCharacterId(parsed.characterId ?? null);
      if (parsed.profileSubTab) {
        setProfileSubTab(parsed.profileSubTab);
      } else if (parsed.tab === 'profile') {
        setProfileSubTab('overview');
      }
      if (parsed.tab !== 'profile') {
        setPreviewProfileTheme(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setState((prev) => {
        if (!prev.signedIn) return prev;
        return {
          ...EMPTY_PLAYER_STATE,
          settings: {
            ...EMPTY_PLAYER_STATE.settings,
            displayTheme: prev.settings.displayTheme,
            reduceMotion: prev.settings.reduceMotion,
            sfx: prev.settings.sfx,
            volume: prev.settings.volume,
            botApiUrl: prev.settings.botApiUrl,
          },
        };
      });
      setPreviewProfileTheme(null);
      setToastMsg('Session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        document.querySelector('dialog[open]')
      ) {
        return;
      }
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const syncWorld = useCallback(
    async (forceSignedIn?: boolean, forceRefresh = false) => {
      const seq = ++syncSeqRef.current;
      setLoadingWorld(true);
      try {
        const url = state.settings.botApiUrl || DEFAULT_BOT_API_URL;
        const [sessionInfo, stylesMap] = await Promise.all([
          checkBotSession(url).catch(() => ({
            signedIn: false,
            needsRegistration: false,
            playerPatch: undefined,
          })),
          fetchAllPlayerStyles().catch(() => ({})),
        ]);
        const isSigned = forceSignedIn ?? sessionInfo.signedIn;
        const world = await fetchBotWorldData(url, isSigned, forceRefresh);
        if (seq !== syncSeqRef.current) return;

        setPlayerStyles(stylesMap);
        if (world.meta) setMeta(world.meta);
        if (world.season) setSeason(world.season);
        if (world.seasonRoster) setSeasonRoster(world.seasonRoster);
        if (world.characters) setCharacters(world.characters);
        if (world.shopItems) setShopItems(world.shopItems);
        if (world.leaderboard) setLeaderboard(world.leaderboard);
        if (world.premiumPlans) setPremiumPlans(world.premiumPlans);
        if (world.gemPackages) setGemPackages(world.gemPackages);
        if (world.pokemonRegions) setPokemonRegions(world.pokemonRegions);
        if (world.pokemonStarters) setPokemonStarters(world.pokemonStarters);
        if (world.guilds) setGuilds(world.guilds);
        if (world.quests) setQuests(world.quests);
        if (world.rankings) setRankings(world.rankings);

        setState((prev) => {
          if (!isSigned) {
            return {
              ...EMPTY_PLAYER_STATE,
              needsRegistration: sessionInfo.needsRegistration,
              settings: {
                ...EMPTY_PLAYER_STATE.settings,
                displayTheme: prev.settings.displayTheme,
                reduceMotion: prev.settings.reduceMotion,
                sfx: prev.settings.sfx,
                volume: prev.settings.volume,
                botApiUrl: prev.settings.botApiUrl,
              },
            };
          }
          const patch = world.playerPatch ?? sessionInfo.playerPatch;
          if (!patch) return { ...prev, signedIn: true, needsRegistration: sessionInfo.needsRegistration };
          return {
            ...prev,
            ...patch,
            signedIn: true,
            needsRegistration: sessionInfo.needsRegistration,
            settings: {
              ...prev.settings,
              ...(patch.settings ?? {}),
              displayTheme: prev.settings.displayTheme,
              reduceMotion: prev.settings.reduceMotion,
              sfx: prev.settings.sfx,
              volume: prev.settings.volume,
              botApiUrl: prev.settings.botApiUrl,
            },
          };
        });
      } finally {
        if (seq === syncSeqRef.current) {
          setLoadingWorld(false);
        }
      }
    },
    [state.settings.botApiUrl]
  );

  const syncPlayerOnly = useCallback(async () => {
    const url = state.settings.botApiUrl || DEFAULT_BOT_API_URL;
    const res = await syncBotPlayerOnly(url);
    if (res.quests) setQuests(res.quests);
    if (res.rankings) setRankings(res.rankings);
    if (res.playerPatch) {
      const patch = res.playerPatch;
      setState((prev) => ({
        ...prev,
        ...patch,
        signedIn: true,
        settings: {
          ...prev.settings,
          ...(patch.settings ?? {}),
          displayTheme: prev.settings.displayTheme,
          reduceMotion: prev.settings.reduceMotion,
          sfx: prev.settings.sfx,
          volume: prev.settings.volume,
          botApiUrl: prev.settings.botApiUrl,
        },
      }));
    }
  }, [state.settings.botApiUrl]);

  useEffect(() => {
    syncWorld().catch(() => {});
  }, [syncWorld]);

  const handleNavigate = (next: AppTab) => {
    if (next === 'profile') setProfileSubTab('overview');
    if (next !== 'profile') setPreviewProfileTheme(null);
    if (next === 'guilds') setSelectedGuildId(null);
    if (next !== tab) {
      setNavHistory((prev) => (next === 'home' ? [] : [...prev.slice(-12), tab]));
      setTab(next);
    }
    syncRouteToUrl({
      tab: next,
      profileSubTab: next === 'profile' ? 'overview' : undefined,
      guildId: next === 'guilds' ? null : undefined,
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBack = () => {
    const target = navHistory.length > 0 ? navHistory[navHistory.length - 1] : 'home';
    setNavHistory((prev) => prev.slice(0, -1));
    setTab(target);
    syncRouteToUrl({
      tab: target,
      playerUid: target === 'player' ? selectedPlayerUid : undefined,
      guildId: target === 'guilds' ? selectedGuildId : undefined,
      profileSubTab: target === 'profile' ? profileSubTab : undefined,
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenPlayer = (uid: string, lookupFallback?: LookupAccountResult | null) => {
    setNavHistory((prev) => [...prev.slice(-12), tab]);
    setSelectedPlayerUid(uid || null);
    setSelectedLookupFallback(lookupFallback ?? null);
    setTab('player');
    if (uid) {
      syncRouteToUrl({ tab: 'player', playerUid: uid });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenGuild = (guildId: string) => {
    setNavHistory((prev) => [...prev.slice(-12), tab]);
    setSelectedGuildId(guildId);
    setTab('guilds');
    syncRouteToUrl({ tab: 'guilds', guildId });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenCharacter = (characterId: string) => {
    setInitialCharacterId(characterId);
    setNavHistory((prev) => [...prev.slice(-12), tab]);
    setTab('season');
    syncRouteToUrl({ tab: 'season', characterId });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleAuthComplete = async () => {
    await syncWorld(true);
    setNavHistory(['home']);
    setTab('profile');
    setProfileSubTab('overview');
    syncRouteToUrl({ tab: 'profile', profileSubTab: 'overview' });
  };

  const handleOpenPremium = () => {
    handleNavigate('premium');
  };

  const handleOpenStyleStudio = () => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    if (tab !== 'profile') {
      setNavHistory((prev) => [...prev.slice(-12), tab]);
    }
    setProfileSubTab('style');
    setTab('profile');
    syncRouteToUrl({ tab: 'profile', profileSubTab: 'style' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBuyItem = async (item: ShopEntry) => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    try {
      const res = await buyBotShopItem(state.settings.botApiUrl, item.id, 1);
      await syncPlayerOnly();
      showToast(res.message ?? `Purchased ${item.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Purchase failed.');
    }
  };

  const handleSpinBanner = async (
    characterId: string,
    count: number
  ): Promise<{ won?: boolean; message?: string; rewardLabel?: string } | void> => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    try {
      const res = await spinBotBanner(state.settings.botApiUrl, characterId, count);
      await Promise.all([syncPlayerOnly(), res.won ? syncWorld(true, true) : Promise.resolve()]);
      const message = res.message ?? (res.won ? 'Character unlocked!' : 'Spin completed!');
      showToast(message);
      return {
        won: res.won,
        message,
        rewardLabel: res.rewardLabel,
      };
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to spin banner.');
    }
  };

  const handleClaimQuest = async (questId: string) => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    try {
      const res = await claimBotQuest(state.settings.botApiUrl, questId);
      await syncPlayerOnly();
      showToast(res.message ?? 'Quest reward claimed!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not claim quest.');
    }
  };

  const handleEquipItem = async (stack: InventoryStack, slotOverride?: string) => {
    const itemInstanceId = stack.instanceId || stack.id;
    const targetSlot = slotOverride || stack.slot;
    if (!itemInstanceId || !targetSlot) return;

    const prevGear = state.equippedGear;
    const prevInv = state.inventory;
    const previouslyEquipped = prevGear[targetSlot] ?? null;

    // Optimistic loadout swap
    setState((prev) => {
      let removedOne = false;
      const nextInv: InventoryStack[] = [];
      for (const it of prev.inventory) {
        const matches =
          (stack.instanceId && it.instanceId === stack.instanceId) ||
          (!stack.instanceId && it.id === stack.id);
        if (!removedOne && matches) {
          removedOne = true;
          if (it.qty > 1) nextInv.push({ ...it, qty: it.qty - 1 });
        } else {
          nextInv.push(it);
        }
      }
      if (previouslyEquipped) {
        nextInv.unshift({ ...previouslyEquipped, qty: 1 });
      }
      return {
        ...prev,
        equippedGear: { ...prev.equippedGear, [targetSlot]: { ...stack, slot: targetSlot, qty: 1 } },
        inventory: nextInv,
      };
    });

    try {
      const res = await equipBotItem(state.settings.botApiUrl, itemInstanceId, targetSlot);
      await syncPlayerOnly();
      showToast(res.message ?? `Equipped ${stack.name}.`);
    } catch (err) {
      setState((prev) => ({ ...prev, equippedGear: prevGear, inventory: prevInv }));
      showToast(err instanceof Error ? err.message : 'Unable to equip item.');
    }
  };

  const handleUnequipSlot = async (slot: string) => {
    const prevGear = state.equippedGear;
    const prevInv = state.inventory;
    const removedPiece = prevGear[slot] ?? null;

    if (removedPiece) {
      setState((prev) => ({
        ...prev,
        equippedGear: { ...prev.equippedGear, [slot]: null },
        inventory: [{ ...removedPiece, qty: 1 }, ...prev.inventory],
      }));
    }

    try {
      const res = await unequipBotSlot(state.settings.botApiUrl, slot);
      await syncPlayerOnly();
      showToast(res.message ?? `Unequipped ${slot}.`);
    } catch (err) {
      setState((prev) => ({ ...prev, equippedGear: prevGear, inventory: prevInv }));
      showToast(err instanceof Error ? err.message : 'Unable to unequip.');
    }
  };

  const handleUseItem = async (stack: InventoryStack) => {
    if (!stack.instanceId) return;
    try {
      const res = await useBotInventoryItem(state.settings.botApiUrl, stack.instanceId);
      await syncPlayerOnly();
      showToast(res.message ?? `Used ${stack.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to use item.');
    }
  };

  const handleUpdateSettings = (patch: Partial<PlayerSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleSaveProfileText = async (patch: { name?: string; bio?: string }) => {
    try {
      await patchBotProfile(state.settings.botApiUrl, patch);
      await syncPlayerOnly();
      showToast('Profile updated on Bot Server.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update profile.');
    }
  };

  const handleUpdateMedia = async (kind: 'pfp' | 'banner', value: string | null) => {
    if (value && !isSafeImageUrl(value)) {
      showToast('Invalid image URL or file.');
      return;
    }
    try {
      if (!value) {
        await deleteBotProfileImage(state.settings.botApiUrl, kind);
      } else if (value.startsWith('data:image/')) {
        await updateBotProfileImage(state.settings.botApiUrl, kind, { image: value });
      } else {
        await updateBotProfileImage(state.settings.botApiUrl, kind, { url: value });
      }
      await syncPlayerOnly();
      showToast(kind === 'pfp' ? 'Profile picture updated.' : 'Profile banner updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to update ${kind}.`);
    }
  };

  const handleSaveCosmetics = async (next: PlayerCosmetics) => {
    try {
      const saved = await saveMyPlayerStyle(state.settings.botApiUrl, next);
      setPlayerStyles((prev) => ({ ...prev, [saved.uid]: saved.style }));
      setPreviewProfileTheme(null);
      showToast('Profile style saved and applied across the app.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save style.');
    }
  };

  const handleResetCosmetics = async () => {
    try {
      const res = await resetMyPlayerStyle(state.settings.botApiUrl);
      const targetUid = res.uid || state.uid;
      if (targetUid) {
        setPlayerStyles((prev) => ({ ...prev, [targetUid]: DEFAULT_PLAYER_COSMETICS }));
      }
      setPreviewProfileTheme(null);
      showToast('Profile style reset to default Gold.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset style.');
    }
  };

  const handleLogout = async () => {
    await logoutBotSession(state.settings.botApiUrl).catch(() => {});
    setPreviewProfileTheme(null);
    await syncWorld(false);
    setTab('home');
    showToast('Signed out.');
  };

  return (
    <div className="min-h-screen flex flex-col relative app-ambient-canvas">
      {/* Top Bar shown ONLY on Home — floats transparently over the hero and scrolls away cleanly */}
      {tab === 'home' && (
        <header className="absolute top-0 inset-x-0 z-30">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              aria-label="Astral Fantasy Home"
              className="flex items-center justify-center cursor-pointer shrink-0"
            >
              <AstralBrandMark className="w-9 h-9" />
            </button>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Quick search across realm"
                title="Quick Search (/)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-semibold text-white/90 cursor-pointer transition-colors"
              >
                <GoldIcon name="search" className="w-3.5 h-3.5 text-[var(--gold1)]" />
                <span className="hidden sm:inline">Search</span>
              </button>

              {state.signedIn ? (
                <button
                  type="button"
                  onClick={() => handleNavigate('profile')}
                  aria-label={`Open profile for ${state.settings.name}`}
                  className="flex items-center gap-2.5 cursor-pointer shrink-0 group text-left"
                >
                  <span
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full p-[1.5px] shrink-0"
                    style={{ background: 'var(--gold-grad)' }}
                  >
                    <span
                      className="w-full h-full rounded-full flex items-center justify-center text-xs font-extrabold text-[var(--gold-text)] overflow-hidden"
                      style={{
                        background:
                          'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.75), var(--gold2) 55%, #17110a 150%)',
                      }}
                    >
                      <PlayerAvatarImg src={state.pfpUrl} name={state.settings.name || 'A'} />
                    </span>
                  </span>
                  <span className="leading-tight min-w-0">
                    <span className="block text-xs sm:text-sm font-bold text-white group-hover:text-[var(--gold1)] transition-colors max-w-[140px] truncate">
                      {state.settings.name}
                    </span>
                    <span className="block text-[11px] font-semibold text-[var(--gold1)] tabular-nums">
                      Lv {state.level}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNavigate('login')}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign in
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Main Content Container — every view owns its full-bleed engraved hero */}
      <main
        className={`flex-1 w-full ${
          tab === 'profile' && !state.signedIn
            ? 'pb-20'
            : ['home', 'shop', 'season', 'guilds', 'pokemon', 'profile'].includes(tab)
              ? 'pb-22'
              : 'pb-8'
        }`}
      >
        {tab === 'login' && (
          <LoginView
            botApiUrl={state.settings.botApiUrl}
            meta={meta}
            initialNeedsRegistration={state.needsRegistration}
            onAuthComplete={handleAuthComplete}
            onCancel={handleBack}
            onToast={showToast}
          />
        )}
        {tab === 'home' && (
          <HomeView
            state={state}
            season={season}
            seasonRoster={seasonRoster}
            shopItems={shopItems}
            guilds={guilds}
            leaderboard={leaderboard}
            premiumPlans={premiumPlans}
            quests={quests}
            playerStyles={playerStyles}
            onClaimQuest={handleClaimQuest}
            onNavigate={handleNavigate}
            onOpenPlayer={(uid) => handleOpenPlayer(uid)}
            onOpenPremium={handleOpenPremium}
            onOpenLogin={() => handleNavigate('login')}
          />
        )}
        {tab === 'shop' && (
          <ShopView
            state={state}
            items={shopItems}
            loading={loadingWorld}
            onRefresh={() => syncWorld(undefined, true)}
            onBuyItem={handleBuyItem}
            onRequireLogin={() => handleNavigate('login')}
            onOpenPremium={handleOpenPremium}
            onBack={handleBack}
          />
        )}
        {tab === 'season' && (
          <SeasonView
            state={state}
            season={season}
            seasonRoster={seasonRoster}
            characters={characters}
            initialCharacterId={initialCharacterId}
            onClearInitialCharacter={() => setInitialCharacterId(null)}
            onSpinBanner={handleSpinBanner}
            onRequireLogin={() => handleNavigate('login')}
            onOpenPlayer={(uid) => handleOpenPlayer(uid)}
            onBack={handleBack}
          />
        )}
        {tab === 'guilds' && (
          <GuildsView
            state={state}
            initialGuilds={guilds}
            initialGuildId={selectedGuildId}
            onSelectGuildChange={(gid) => {
              setSelectedGuildId(gid);
              syncRouteToUrl({ tab: 'guilds', guildId: gid });
            }}
            onRequireLogin={() => handleNavigate('login')}
            onBack={handleBack}
          />
        )}
        {tab === 'pokemon' && (
          <PokemonView
            state={state}
            regions={pokemonRegions}
            starters={pokemonStarters}
            onRequireLogin={() => handleNavigate('login')}
            onBack={handleBack}
          />
        )}
        {tab === 'ranks' && (
          <LeaderboardView
            state={state}
            initialRows={leaderboard}
            boards={meta?.boards}
            playerStyles={playerStyles}
            onBack={handleBack}
            onOpenPlayer={handleOpenPlayer}
          />
        )}
        {tab === 'player' && (
          <PlayerProfileView
            botApiUrl={state.settings.botApiUrl}
            playerUid={selectedPlayerUid}
            lookupFallback={selectedLookupFallback}
            playerStyles={playerStyles}
            onBack={handleBack}
            onOpenCharacter={handleOpenCharacter}
          />
        )}
        {tab === 'premium' && (
          <PremiumView
            state={state}
            plans={premiumPlans}
            gemPackages={gemPackages}
            onBack={handleBack}
            onOpenLogin={() => handleNavigate('login')}
            onOpenStyleStudio={handleOpenStyleStudio}
            onToast={showToast}
          />
        )}
        {tab === 'profile' && (
          <ProfileView
            state={state}
            meta={meta}
            rankings={rankings}
            shopItems={shopItems}
            playerStyles={playerStyles}
            subTab={profileSubTab}
            onChangeSubTab={(nextSub) => {
              setProfileSubTab(nextSub);
              if (nextSub !== 'style') setPreviewProfileTheme(null);
              syncRouteToUrl({ tab: 'profile', profileSubTab: nextSub });
            }}
            onPreviewThemeChange={setPreviewProfileTheme}
            onSyncBot={() => syncWorld(undefined, true)}
            onUpdateSettings={handleUpdateSettings}
            onSaveProfileText={handleSaveProfileText}
            onUpdateMedia={handleUpdateMedia}
            onSaveCosmetics={handleSaveCosmetics}
            onResetCosmetics={handleResetCosmetics}
            onOpenPremium={handleOpenPremium}
            onOpenShop={() => handleNavigate('shop')}
            onEquipItem={handleEquipItem}
            onUnequipSlot={handleUnequipSlot}
            onUseItem={handleUseItem}
            onLogout={handleLogout}
            onBack={handleBack}
            onToast={showToast}
          />
        )}
      </main>

      {/* Floating Pill Bottom Navigation — shown on primary hub pages only */}
      {['home', 'shop', 'season', 'guilds', 'pokemon', 'profile'].includes(tab) && (
        <nav
          aria-label="Primary navigation"
          className="fixed left-1/2 -translate-x-1/2 bottom-3.5 w-[min(450px,calc(100%-24px))] z-40 flex items-center gap-1 p-1.5 rounded-full bg-[var(--panel)]/92 backdrop-blur-md border border-[var(--gold1)]/25 shadow-[0_12px_34px_rgba(0,0,0,0.72)]"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = tab === item.id;
            const label = item.id === 'profile' ? getAccountNavLabel(state.signedIn) : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={label}
                className={`min-h-[44px] rounded-full flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active ? 'flex-[2] px-3 gold-fill' : 'flex-1 px-2 text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <GoldIcon name={item.icon} className="w-5 h-5" />
                {active && <span>{label}</span>}
              </button>
            );
          })}
        </nav>
      )}

      {/* Quick Realm Search Modal */}
      <GlobalSearchModal
        open={searchOpen}
        botApiUrl={state.settings.botApiUrl}
        leaderboard={leaderboard}
        guilds={guilds}
        shopItems={shopItems}
        characters={characters}
        onClose={() => setSearchOpen(false)}
        onOpenPlayer={handleOpenPlayer}
        onOpenGuild={handleOpenGuild}
        onOpenShopItem={() => handleNavigate('shop')}
        onOpenCharacter={handleOpenCharacter}
        onOpenPokemon={() => handleNavigate('pokemon')}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-20 z-50 px-5 py-2.5 rounded-full bg-[var(--panel2)] text-[var(--ink)] border border-[var(--gold2)] shadow-[0_12px_36px_rgba(0,0,0,0.7)] text-sm font-medium flex items-center gap-2.5 whitespace-nowrap"
        >
          <span className="w-5 h-5 rounded-full gold-fill flex items-center justify-center">
            <GoldIcon name="check" className="w-3 h-3" />
          </span>
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
