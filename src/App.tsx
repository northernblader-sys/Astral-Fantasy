import React, { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_BOT_API_URL,
  type BotMetaInfo,
  type CharacterEntry,
  type GemPackage,
  type LeaderboardEntry,
  type PokemonRegion,
  type PokemonStarter,
  type PremiumPlan,
  type SeasonEntry,
  type ShopEntry,
} from './data/botData';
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
import { ProfileView, type ProfileSubTab } from './components/ProfileView';
import { SeasonView } from './components/SeasonView';
import { ShopView } from './components/ShopView';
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
  fetchBotWorldData,
  logoutBotSession,
  patchBotProfile,
  spinBotBanner,
  unequipBotSlot,
  updateBotProfileImage,
  useBotInventoryItem,
  type LookupAccountResult,
} from './services/botApi';

type AppTab = 'home' | 'shop' | 'season' | 'pokemon' | 'profile' | 'ranks' | 'login' | 'player';

const PREFS_KEY = 'astral_fantasy_prefs_v1';

const PRIMARY_NAV_ITEMS: {
  id: 'home' | 'shop' | 'season' | 'pokemon' | 'profile';
  label: string;
  icon: GoldIconName;
}[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'shop', label: 'Shop', icon: 'cart' },
  { id: 'season', label: 'Season', icon: 'sparkle' },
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

  const [tab, setTab] = useState<AppTab>('home');
  const [navHistory, setNavHistory] = useState<AppTab[]>([]);
  const [selectedPlayerUid, setSelectedPlayerUid] = useState<string | null>(null);
  const [selectedLookupFallback, setSelectedLookupFallback] = useState<LookupAccountResult | null>(null);
  const [initialCharacterId, setInitialCharacterId] = useState<string | null>(null);
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>('overview');
  const [scrollToPremium, setScrollToPremium] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loadingWorld, setLoadingWorld] = useState(true);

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
  const [quests, setQuests] = useState<QuestProgressItem[]>([]);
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

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('rm', state.settings.reduceMotion);
    if (state.settings.displayTheme === 'auto') {
      const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
      root.setAttribute('data-theme', prefersLight ? 'light' : 'dark');
    } else {
      root.setAttribute('data-theme', state.settings.displayTheme);
    }
  }, [state.settings.displayTheme, state.settings.reduceMotion]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const showToast = (msg: string) => setToastMsg(msg);

  const syncWorld = useCallback(async (forceSignedIn?: boolean) => {
    setLoadingWorld(true);
    try {
      const url = state.settings.botApiUrl || DEFAULT_BOT_API_URL;
      const sessionInfo = await checkBotSession(url).catch(() => ({
        signedIn: false,
        needsRegistration: false,
        playerPatch: undefined,
      }));
      const isSigned = forceSignedIn ?? sessionInfo.signedIn;
      const world = await fetchBotWorldData(url, isSigned);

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
      setLoadingWorld(false);
    }
  }, [state.settings.botApiUrl]);

  useEffect(() => {
    syncWorld().catch(() => {});
  }, [syncWorld]);

  const handleNavigate = (next: AppTab) => {
    if (next === 'profile') setProfileSubTab('overview');
    if (next !== tab) {
      setNavHistory((prev) => (next === 'home' ? [] : [...prev.slice(-12), tab]));
      setTab(next);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBack = () => {
    setNavHistory((prev) => {
      const target = prev.length > 0 ? prev[prev.length - 1] : 'home';
      setTab(target);
      return prev.slice(0, -1);
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenPlayer = (uid: string, lookupFallback?: LookupAccountResult | null) => {
    setNavHistory((prev) => [...prev.slice(-12), tab]);
    setSelectedPlayerUid(uid || null);
    setSelectedLookupFallback(lookupFallback ?? null);
    setTab('player');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenCharacter = (characterId: string) => {
    setInitialCharacterId(characterId);
    handleNavigate('season');
  };

  const handleAuthComplete = async () => {
    await syncWorld(true);
    setNavHistory(['home']);
    setTab('profile');
    setProfileSubTab('overview');
  };

  const handleOpenPremium = () => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    setProfileSubTab('settings');
    setScrollToPremium(true);
    setTab('profile');
  };

  const handleBuyItem = async (item: ShopEntry) => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    try {
      const res = await buyBotShopItem(state.settings.botApiUrl, item.id, 1);
      await syncWorld(true);
      showToast(res.message ?? `Purchased ${item.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Purchase failed.');
    }
  };

  const handleSpinBanner = async (characterId: string, count: number) => {
    if (!state.signedIn) {
      handleNavigate('login');
      return;
    }
    try {
      const res = await spinBotBanner(state.settings.botApiUrl, characterId, count);
      await syncWorld(true);
      showToast(res.message ?? (res.won ? 'Character unlocked!' : 'Spin completed!'));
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
      await syncWorld(true);
      showToast(res.message ?? 'Quest reward claimed!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not claim quest.');
    }
  };

  const handleEquipItem = async (stack: InventoryStack) => {
    if (!stack.instanceId || !stack.slot) return;
    try {
      const res = await equipBotItem(state.settings.botApiUrl, stack.instanceId, stack.slot);
      await syncWorld(true);
      showToast(res.message ?? `Equipped ${stack.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to equip item.');
    }
  };

  const handleUnequipSlot = async (slot: string) => {
    try {
      const res = await unequipBotSlot(state.settings.botApiUrl, slot);
      await syncWorld(true);
      showToast(res.message ?? `Unequipped ${slot}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to unequip.');
    }
  };

  const handleUseItem = async (stack: InventoryStack) => {
    if (!stack.instanceId) return;
    try {
      const res = await useBotInventoryItem(state.settings.botApiUrl, stack.instanceId);
      await syncWorld(true);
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
      await syncWorld(true);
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
      await syncWorld(true);
      showToast(kind === 'pfp' ? 'Profile picture updated.' : 'Profile banner updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to update ${kind}.`);
    }
  };

  const handleLogout = async () => {
    await logoutBotSession(state.settings.botApiUrl).catch(() => {});
    await syncWorld(false);
    setTab('home');
    showToast('Signed out.');
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar shown ONLY on Home */}
      {tab === 'home' && (
        <header className="sticky top-0 z-30 bg-[var(--bg)]/80 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              aria-label="Astral Fantasy Home"
              className="flex items-center justify-center cursor-pointer shrink-0"
            >
              <AstralBrandMark className="w-9 h-9" />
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
                  style={{ background: 'linear-gradient(180deg, #F7DE86, #B3821C)' }}
                >
                  <span
                    className="w-full h-full rounded-full flex items-center justify-center text-xs font-extrabold text-[#0b0a09] overflow-hidden"
                    style={{
                      background:
                        'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.75), #E5B94A 55%, #17110a 150%)',
                    }}
                  >
                    <PlayerAvatarImg src={state.pfpUrl} name={state.settings.name || 'A'} />
                  </span>
                </span>
                <span className="leading-tight min-w-0">
                  <span className="block text-xs sm:text-sm font-bold text-[var(--ink)] group-hover:text-[var(--gold-ink)] transition-colors max-w-[140px] truncate">
                    {state.settings.name}
                  </span>
                  <span className="block text-[11px] font-semibold text-[var(--gold-ink)] tabular-nums">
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
        </header>
      )}

      {/* Main Content Container */}
      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 ${
          tab === 'profile' && !state.signedIn
            ? 'pb-20'
            : ['home', 'shop', 'season', 'pokemon', 'profile'].includes(tab)
              ? 'pb-24'
              : 'pb-10'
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
            leaderboard={leaderboard}
            premiumPlans={premiumPlans}
            quests={quests}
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
            onRefresh={() => syncWorld()}
            onBuyItem={handleBuyItem}
            onRequireLogin={() => handleNavigate('login')}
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
            onBack={handleBack}
            onOpenPlayer={handleOpenPlayer}
          />
        )}
        {tab === 'player' && (
          <PlayerProfileView
            botApiUrl={state.settings.botApiUrl}
            playerUid={selectedPlayerUid}
            lookupFallback={selectedLookupFallback}
            onBack={handleBack}
            onOpenCharacter={handleOpenCharacter}
          />
        )}
        {tab === 'profile' && (
          <ProfileView
            state={state}
            meta={meta}
            premiumPlans={premiumPlans}
            gemPackages={gemPackages}
            rankings={rankings}
            subTab={profileSubTab}
            scrollToPremium={scrollToPremium}
            onClearScrollPremium={() => setScrollToPremium(false)}
            onChangeSubTab={setProfileSubTab}
            onSyncBot={() => syncWorld()}
            onUpdateSettings={handleUpdateSettings}
            onSaveProfileText={handleSaveProfileText}
            onUpdateMedia={handleUpdateMedia}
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
      {['home', 'shop', 'season', 'pokemon', 'profile'].includes(tab) && (
        <nav
          aria-label="Primary navigation"
          className="fixed left-1/2 -translate-x-1/2 bottom-3.5 w-[min(430px,calc(100%-24px))] z-40 flex items-center gap-1 p-1.5 rounded-full bg-[#0E0D0B]/92 backdrop-blur-md border border-[var(--gold1)]/20 shadow-[0_12px_34px_rgba(0,0,0,0.72)]"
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
                className={`min-h-[44px] px-3 rounded-full flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active ? 'flex-[2.2] gold-fill' : 'flex-1 text-[#9A9283] hover:text-[#F4EFE4]'
                }`}
              >
                <GoldIcon name={item.icon} className="w-5 h-5" />
                {active && <span>{label}</span>}
              </button>
            );
          })}
        </nav>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-20 z-50 px-5 py-2.5 rounded-full bg-[#171512] text-[#F4EFE4] border border-[var(--gold2)] shadow-[0_12px_36px_rgba(0,0,0,0.7)] text-sm font-medium flex items-center gap-2.5 whitespace-nowrap"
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
