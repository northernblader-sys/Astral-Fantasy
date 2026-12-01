import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GuildBoardData,
  GuildDetail,
  GuildShopData,
  GuildShopItem,
  GuildSummary,
  MyGuildResponse,
} from '../data/botData';
import type { PlayerState } from '../engine/gameRules';
import {
  fetchBotGuildBoard,
  fetchBotGuildDetail,
  fetchBotGuilds,
  fetchBotGuildShop,
  fetchBotMyGuild,
} from '../services/botApi';
import {
  GoldIcon,
  GoldSwirlCrest,
  GuildAvatarImg,
  GuildBannerImg,
  PlayerAvatarImg,
  ShopItemArtwork,
} from './Icons';

interface GuildsViewProps {
  state: PlayerState;
  initialGuilds: GuildSummary[];
  initialGuildId?: string | null;
  onSelectGuildChange?: (guildId: string | null) => void;
  onRequireLogin: () => void;
  onBack: () => void;
}

type GuildMainMode = 'all' | 'mine';
type GuildDetailTab = 'members' | 'board' | 'shop';

function formatStatEntries(bonuses: Record<string, number> | null | undefined): [string, number][] {
  if (!bonuses) return [];
  return Object.entries(bonuses).filter(([, val]) => Number(val) !== 0);
}

function GuildCard({
  guild,
  onSelect,
}: {
  guild: GuildSummary;
  onSelect: (guildId: string) => void;
}) {
  const bannerFallback = guild.images.banner || guild.image;

  return (
    <button
      type="button"
      onClick={() => onSelect(guild.id)}
      className="group text-left rounded-3xl overflow-hidden bg-[var(--card)] border border-[var(--border-soft)] hover:border-[var(--gold2)]/50 transition-all hover:-translate-y-0.5 cursor-pointer flex flex-col"
    >
      {/* Square cover artwork */}
      <div className="relative aspect-square w-full overflow-hidden bg-[#0a0908]">
        <GuildBannerImg
          src={guild.image}
          fallbackSrc={guild.images.banner}
          alt={guild.name}
          emoji={guild.emoji}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(10, 9, 8, 0.55) 0%, transparent 38%, rgba(10, 9, 8, 0.92) 100%)',
          }}
        />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-full bg-black/75 text-[#F7DE86] text-[11px] font-extrabold tabular-nums border border-white/10">
            Rank #{guild.rank}
          </span>
          {guild.tier?.name && (
            <span className="text-[11px] font-bold text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              {guild.tier.name}
            </span>
          )}
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-end gap-3">
          <span
            className="w-11 h-11 rounded-full p-[1.5px] shrink-0"
            style={{ background: 'linear-gradient(180deg, #F7DE86, #B3821C)' }}
          >
            <span className="w-full h-full rounded-full overflow-hidden bg-[#0e0d0b] text-[#F7DE86] flex items-center justify-center">
              <GuildAvatarImg
                pfpUrl={guild.images.pfp}
                bannerUrl={bannerFallback}
                emoji={guild.emoji}
                name={guild.name}
                className="w-full h-full rounded-full object-cover"
              />
            </span>
          </span>

          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-extrabold text-white truncate drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {guild.emoji ? `${guild.emoji} ` : ''}
              {guild.name}
            </h2>
            <div className="text-[11px] text-white/80 truncate tabular-nums">
              {guild.leader?.name ? `Leader: ${guild.leader.name}` : 'Guild Hall'}
            </div>
          </div>
        </div>
      </div>

      {/* Guild Stats */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-1.5">
            <div className="text-[10px] font-semibold text-[var(--muted)]">Power</div>
            <div className="text-xs sm:text-sm font-extrabold text-[var(--gold-ink)] mt-0.5 truncate">
              {guild.power.toLocaleString('en-US')}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-1.5">
            <div className="text-[10px] font-semibold text-[var(--muted)]">Members</div>
            <div className="text-xs sm:text-sm font-extrabold mt-0.5">{guild.memberCount}</div>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] py-2 px-1.5">
            <div className="text-[10px] font-semibold text-[var(--muted)]">Treasury</div>
            <div className="text-xs sm:text-sm font-extrabold mt-0.5 truncate">
              {guild.treasury >= 1_000_000
                ? `${(guild.treasury / 1_000_000).toFixed(1)}M`
                : guild.treasury.toLocaleString('en-US')}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[var(--border-soft)] tabular-nums">
          <span className="text-[var(--muted)] truncate">
            {guild.nextTier
              ? `${guild.nextTier.toGo.toLocaleString('en-US')} to ${guild.nextTier.name}`
              : 'Max Tier Reached'}
          </span>
          <span className="font-bold text-[var(--gold-ink)] shrink-0">View Hall →</span>
        </div>
      </div>
    </button>
  );
}

export function GuildsView({
  state,
  initialGuilds,
  initialGuildId = null,
  onSelectGuildChange,
  onRequireLogin,
  onBack,
}: GuildsViewProps) {
  const apiBase = state.settings.botApiUrl;
  const [mode, setMode] = useState<GuildMainMode>('all');
  const [guilds, setGuilds] = useState<GuildSummary[]>(initialGuilds);
  const [loadingList, setLoadingList] = useState(initialGuilds.length === 0);
  const [listError, setListError] = useState<string | null>(null);

  const [myGuildData, setMyGuildData] = useState<MyGuildResponse | null>(null);
  const [loadingMyGuild, setLoadingMyGuild] = useState(false);
  const [myGuildError, setMyGuildError] = useState<string | null>(null);
  const [myGuildNeedsAuth, setMyGuildNeedsAuth] = useState(false);

  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<GuildDetailTab>('members');
  const [guildDetail, setGuildDetail] = useState<GuildDetail | null>(null);
  const [guildBoard, setGuildBoard] = useState<GuildBoardData | null>(null);
  const [guildShop, setGuildShop] = useState<GuildShopData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [loadingShop, setLoadingShop] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedShopItem, setSelectedShopItem] = useState<GuildShopItem | null>(null);

  const shopDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (initialGuilds.length > 0 && guilds.length === 0) {
      setGuilds(initialGuilds);
      setLoadingList(false);
    }
  }, [initialGuilds, guilds.length]);

  const loadGuilds = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await fetchBotGuilds(apiBase);
      setGuilds(list);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Unable to load guilds.');
    } finally {
      setLoadingList(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void loadGuilds();
  }, [loadGuilds]);

  const loadMyGuild = useCallback(async () => {
    if (!state.signedIn) {
      setMyGuildData(null);
      setMyGuildNeedsAuth(true);
      setMyGuildError(null);
      return;
    }
    setLoadingMyGuild(true);
    setMyGuildError(null);
    setMyGuildNeedsAuth(false);
    try {
      const res = await fetchBotMyGuild(apiBase);
      setMyGuildData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load your guild.';
      if (/sign in|auth|unauthorized|401/i.test(msg)) {
        setMyGuildNeedsAuth(true);
      } else {
        setMyGuildError(msg);
      }
    } finally {
      setLoadingMyGuild(false);
    }
  }, [apiBase, state.signedIn]);

  useEffect(() => {
    if (state.signedIn) {
      void loadMyGuild();
    } else {
      setMyGuildData(null);
      setMyGuildNeedsAuth(true);
    }
  }, [state.signedIn, loadMyGuild]);

  const openGuildDetail = useCallback(
    async (guildId: string, initialTab: GuildDetailTab = 'members') => {
      setSelectedGuildId(guildId);
      onSelectGuildChange?.(guildId);
      setDetailTab(initialTab);
      setGuildDetail(null);
      setGuildBoard(null);
      setGuildShop(null);
      setDetailError(null);
      setLoadingDetail(true);
      window.scrollTo({ top: 0, behavior: 'auto' });

      try {
        const detail = await fetchBotGuildDetail(apiBase, guildId);
        setGuildDetail(detail);
        if (detail.board) {
          setGuildBoard(detail.board);
        }
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : 'Unable to load guild details.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [apiBase, onSelectGuildChange]
  );

  useEffect(() => {
    if (initialGuildId && initialGuildId !== selectedGuildId) {
      void openGuildDetail(initialGuildId);
    } else if (!initialGuildId && selectedGuildId) {
      setSelectedGuildId(null);
      setSelectedShopItem(null);
    }
  }, [initialGuildId, openGuildDetail, selectedGuildId]);

  useEffect(() => {
    if (!selectedGuildId) return;
    if (detailTab === 'board' && !loadingBoard) {
      let active = true;
      setLoadingBoard(true);
      fetchBotGuildBoard(apiBase, selectedGuildId)
        .then((board) => {
          if (active) setGuildBoard(board);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingBoard(false);
        });
      return () => {
        active = false;
      };
    }
    if (detailTab === 'shop' && !guildShop && !loadingShop) {
      let active = true;
      setLoadingShop(true);
      fetchBotGuildShop(apiBase, selectedGuildId)
        .then((shop) => {
          if (active) setGuildShop(shop);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingShop(false);
        });
      return () => {
        active = false;
      };
    }
  }, [selectedGuildId, detailTab, apiBase, guildShop]);

  useEffect(() => {
    const dlg = shopDialogRef.current;
    if (!dlg) return;
    if (selectedShopItem) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [selectedShopItem]);

  const availableGuildsForJoin = useMemo(() => {
    if (myGuildData?.guilds && myGuildData.guilds.length > 0) {
      return myGuildData.guilds;
    }
    return guilds;
  }, [myGuildData, guilds]);

  /* ─────────────────────────── DETAIL VIEW ──────────────────────────────── */
  if (selectedGuildId) {
    const fallbackSummary =
      guilds.find((g) => g.id === selectedGuildId) ??
      (myGuildData?.guild?.id === selectedGuildId ? myGuildData.guild : null);
    const activeGuild = guildDetail ?? fallbackSummary;
    const displayRank =
      guildDetail && guildDetail.rank > 0
        ? guildDetail.rank
        : (fallbackSummary?.rank ?? 0);
    const isMyGuild = Boolean(myGuildData?.guild && myGuildData.guild.id === selectedGuildId);
    const bannerSrc = activeGuild?.images.banner || activeGuild?.image || null;
    const pfpSrc = activeGuild?.images.pfp || null;

    return (
      <div className="space-y-6 pb-8">
        {loadingDetail && !activeGuild ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedGuildId(null);
                  setSelectedShopItem(null);
                  onSelectGuildChange?.(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
              >
                <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
                All Guilds
              </button>
            </div>
            <div className="h-56 sm:h-64 rounded-3xl bg-[var(--card)] animate-pulse" />
            <div className="h-40 rounded-3xl bg-[var(--card)] animate-pulse" />
          </div>
        ) : detailError && !activeGuild ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
            <button
              type="button"
              onClick={() => {
                setSelectedGuildId(null);
                setSelectedShopItem(null);
                onSelectGuildChange?.(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
            >
              <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
              All Guilds
            </button>
            <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
              <p className="text-sm font-semibold text-[var(--bad)]">{detailError}</p>
              <button
                type="button"
                onClick={() => void openGuildDetail(selectedGuildId, detailTab)}
                className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        ) : activeGuild ? (
          <>
            {/* Full-Bleed Engraved Wide Banner Header */}
            <section className="relative w-full overflow-hidden">
              <div className="relative h-56 sm:h-72 w-full overflow-hidden">
                <GuildBannerImg
                  src={bannerSrc}
                  fallbackSrc={activeGuild.image}
                  alt={`${activeGuild.name} banner`}
                  emoji={activeGuild.emoji}
                  className="w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(10, 9, 8, 0.5) 0%, rgba(10, 9, 8, 0.2) 38%, var(--bg) 100%)',
                  }}
                />
                <div className="absolute top-4 sm:top-5 inset-x-0 z-10 max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGuildId(null);
                      setSelectedShopItem(null);
                      onSelectGuildChange?.(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-bold text-white cursor-pointer transition-colors"
                  >
                    <GoldIcon name="back" className="w-4 h-4 text-[var(--gold1)]" />
                    All Guilds
                  </button>

                  <span className="px-3 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-[11px] font-semibold text-white/80">
                    Read-only Guild Hall · WhatsApp Bot
                  </span>
                </div>
              </div>

              <div className="relative max-w-6xl mx-auto -mt-14 sm:-mt-16 px-4 sm:px-6 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex items-end gap-4 min-w-0">
                  <div
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full p-[2px] shrink-0 shadow-[0_10px_26px_rgba(0,0,0,0.65)]"
                    style={{ background: 'var(--gold-grad)' }}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-[#0e0d0b] text-[var(--gold1)] flex items-center justify-center">
                      <GuildAvatarImg
                        pfpUrl={pfpSrc}
                        bannerUrl={bannerSrc}
                        emoji={activeGuild.emoji}
                        name={activeGuild.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1 pb-0.5">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold1)] tabular-nums">
                      {displayRank > 0 ? `Rank #${displayRank}` : 'Guild Hall'}
                      {activeGuild.tier?.name ? ` · ${activeGuild.tier.name}` : ''}
                      {isMyGuild ? ' · Your Guild' : ''}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white truncate">
                      {activeGuild.emoji ? `${activeGuild.emoji} ` : ''}
                      {activeGuild.name}
                    </h1>
                    {activeGuild.leader?.name && (
                      <p className="text-xs text-white/80 truncate">
                        Led by {activeGuild.leader.name} (Lv {activeGuild.leader.level})
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm text-white/90 tabular-nums">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-white/60">Power</div>
                    <div className="font-extrabold text-[var(--gold1)]">
                      {activeGuild.power.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-white/60">Members</div>
                    <div className="font-extrabold">{activeGuild.memberCount}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-white/60">Treasury</div>
                    <div className="font-extrabold text-[var(--gold1)]">
                      {activeGuild.treasury.toLocaleString('en-US')}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            {/* Lore, Oath, Perks & MOTD */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 space-y-4">
                {activeGuild.description && (
                  <p className="text-sm text-[var(--ink)] leading-relaxed">
                    {activeGuild.description}
                  </p>
                )}

                {activeGuild.oath && (
                  <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                      Guild Oath
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--muted)] mt-1 italic">
                      “{activeGuild.oath}”
                    </p>
                  </div>
                )}

                {activeGuild.motd?.text && (
                  <div className="rounded-2xl bg-[var(--surface)] border border-[var(--gold2)]/30 px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                      Message of the Day
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--ink)] mt-1">
                      {activeGuild.motd.text}
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                      {activeGuild.tier?.name ?? 'Guild Hall'} Perks
                    </div>
                    {activeGuild.tier?.blurb && (
                      <p className="text-xs text-[var(--muted)] mt-1">{activeGuild.tier.blurb}</p>
                    )}
                  </div>

                  {activeGuild.perks && (
                    <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                      <div className="rounded-2xl bg-[var(--surface)] py-2.5 px-2">
                        <div className="text-[10px] text-[var(--muted)]">Spoils</div>
                        <div className="text-sm font-extrabold text-[var(--gold-ink)]">
                          +{activeGuild.perks.spoilsPct}%
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[var(--surface)] py-2.5 px-2">
                        <div className="text-[10px] text-[var(--muted)]">Duel Slots</div>
                        <div className="text-sm font-extrabold">{activeGuild.perks.duelSlots}</div>
                      </div>
                      <div className="rounded-2xl bg-[var(--surface)] py-2.5 px-2">
                        <div className="text-[10px] text-[var(--muted)]">Rest Bonus</div>
                        <div className="text-sm font-extrabold text-[var(--ok)]">
                          +{activeGuild.perks.restPct}%
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="text-xs text-[var(--muted)] pt-3 border-t border-[var(--border-soft)] tabular-nums">
                  {activeGuild.nextTier
                    ? `${activeGuild.nextTier.toGo.toLocaleString('en-US')} Solars to reach ${activeGuild.nextTier.name}`
                    : 'Highest hall tier unlocked.'}
                </div>
              </div>
            </section>

            {/* Detail Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Guild hall sections">
                {(
                  [
                    { id: 'members', label: `Members (${guildDetail?.members.length ?? activeGuild.memberCount})` },
                    { id: 'board', label: 'Noticeboard' },
                    { id: 'shop', label: 'Shop Preview' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={detailTab === t.id}
                    onClick={() => setDetailTab(t.id)}
                    className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      detailTab === t.id
                        ? 'gold-fill'
                        : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--border-soft)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] text-[var(--muted)]">
                Join, donate, buy gear, or turn in jobs via the WhatsApp bot.
              </span>
            </div>

            {/* Tab 1: Members */}
            {detailTab === 'members' && (
              <section aria-label="Guild members" className="space-y-3">
                {loadingDetail && !guildDetail ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="h-20 rounded-2xl bg-[var(--card)] animate-pulse" />
                    ))}
                  </div>
                ) : !guildDetail || guildDetail.members.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                    No members listed for this guild.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {guildDetail.members.map((member, idx) => (
                      <div
                        key={member.id || `${member.name}_${idx}`}
                        className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] px-4 py-3.5 flex items-center gap-3.5"
                      >
                        <div
                          className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0 border border-[var(--gold2)]/40"
                          style={{
                            background:
                              'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), #DDAE3C 55%, #17110A 140%)',
                          }}
                        >
                          <PlayerAvatarImg
                            src={member.avatarUrl}
                            name={member.name}
                            className="w-full h-full rounded-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-sm truncate">{member.name}</span>
                            <span className="text-[11px] text-[var(--gold-ink)] font-semibold shrink-0 tabular-nums">
                              Lv {member.level}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--muted)] truncate">
                            {member.role.emoji ? `${member.role.emoji} ` : ''}
                            {member.role.name}
                          </div>
                        </div>

                        <div className="text-right tabular-nums shrink-0 space-y-0.5">
                          <div className="text-xs sm:text-sm font-extrabold text-[var(--gold-ink)]">
                            {member.score.toLocaleString('en-US')} pts
                          </div>
                          <div className="text-[11px] text-[var(--muted)]">
                            {member.floors.toLocaleString('en-US')} fl · {member.donated.toLocaleString('en-US')} donated
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Tab 2: Noticeboard */}
            {detailTab === 'board' && (
              <section aria-label="Guild noticeboard" className="space-y-4">
                {isMyGuild && myGuildData?.board?.activeJob && (
                  <div className="rounded-3xl bg-[var(--card)] border border-[var(--gold2)]/50 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                          Your Active Guild Job
                        </div>
                        <h3 className="text-lg font-extrabold mt-0.5">
                          {myGuildData.board.activeJob.name}
                        </h3>
                      </div>
                      {myGuildData.board.activeJob.rewardLabel && (
                        <span className="text-xs font-bold text-[var(--gold-ink)] tabular-nums">
                          {myGuildData.board.activeJob.rewardLabel}
                        </span>
                      )}
                    </div>
                    {myGuildData.board.activeJob.summary && (
                      <p className="text-xs text-[var(--muted)]">
                        {myGuildData.board.activeJob.summary}
                      </p>
                    )}
                    {(myGuildData.board.activeJob.progressLabel ||
                      myGuildData.board.activeJob.goal != null) && (
                      <div className="space-y-1.5 tabular-nums">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--muted)]">
                            {myGuildData.board.activeJob.progressLabel || 'Progress'}
                          </span>
                          {myGuildData.board.activeJob.goal != null && (
                            <span className="font-bold text-[var(--gold-ink)]">
                              {myGuildData.board.activeJob.progress ?? 0} /{' '}
                              {myGuildData.board.activeJob.goal}
                            </span>
                          )}
                        </div>
                        {myGuildData.board.activeJob.goal != null && (
                          <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    ((myGuildData.board.activeJob.progress ?? 0) /
                                      Math.max(1, myGuildData.board.activeJob.goal)) *
                                      100
                                  )
                                )}%`,
                                background: 'var(--gold-grad)',
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {loadingBoard && !guildBoard ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="h-52 rounded-3xl bg-[var(--card)] animate-pulse" />
                    ))}
                  </div>
                ) : !guildBoard || guildBoard.slips.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                    No jobs posted on this noticeboard right now.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                      <span>{guildBoard.slips.length} posted jobs today</span>
                      <span>Daily turn-in cap: {guildBoard.turninCap}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {guildBoard.slips.map((slip) => (
                        <article
                          key={slip.id}
                          className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3">
                            <div>
                              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)] tabular-nums">
                                {slip.rankLabel}
                                {slip.minLevel > 1 ? ` · Lv ${slip.minLevel}+` : ''}
                              </div>
                              <h3 className="text-lg font-extrabold mt-0.5">{slip.name}</h3>
                              {slip.summary && (
                                <p className="text-xs text-[var(--muted)] mt-1 leading-relaxed">
                                  {slip.summary}
                                </p>
                              )}
                            </div>

                            {slip.steps.length > 0 && (
                              <ol className="space-y-1.5 text-xs text-[var(--ink)]/90">
                                {slip.steps.map((step, sIdx) => (
                                  <li
                                    key={`${slip.id}_${step.index}_${sIdx}`}
                                    className="flex items-start gap-2 rounded-xl bg-[var(--surface)] px-3 py-2"
                                  >
                                    <span className="font-extrabold text-[var(--gold-ink)] tabular-nums shrink-0">
                                      {sIdx + 1}.
                                    </span>
                                    <span>{step.label}</span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>

                          <div className="pt-3 border-t border-[var(--border-soft)] text-xs font-bold text-[var(--gold-ink)] tabular-nums">
                            {slip.rewardLabel}
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* Tab 3: Shop Preview */}
            {detailTab === 'shop' && (
              <section aria-label="Guild shop preview" className="space-y-5">
                {loadingShop && !guildShop ? (
                  <div className="space-y-4">
                    <div className="h-44 rounded-3xl bg-[var(--card)] animate-pulse" />
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className="h-60 rounded-3xl bg-[var(--card)] animate-pulse" />
                      ))}
                    </div>
                  </div>
                ) : !guildShop ? (
                  <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                    Unable to load this guild shop right now.
                  </p>
                ) : (
                  <>
                    {/* Shop Header Banner */}
                    <div className="relative h-40 sm:h-52 rounded-3xl overflow-hidden bg-[#0a0908] border border-[var(--border-soft)]">
                      <GuildBannerImg
                        src={guildShop.shopBanner}
                        fallbackSrc={activeGuild.image}
                        alt={`${guildShop.guildName} shop banner`}
                        emoji={activeGuild.emoji}
                        className="w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(10, 9, 8, 0.25) 0%, rgba(10, 9, 8, 0.9) 100%)',
                        }}
                      />
                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#F7DE86]">
                            Guild Armory Preview · {guildShop.items.length} items
                          </div>
                          <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
                            {guildShop.guildName} Quarters
                          </h2>
                        </div>
                        <span className="text-xs text-white/80">
                          Purchase via WhatsApp bot
                        </span>
                      </div>
                    </div>

                    {guildShop.items.length === 0 ? (
                      <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
                        No guild-exclusive items available in this shop.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {guildShop.items.map((item) => {
                          const bonuses = formatStatEntries(item.statBonuses);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedShopItem(item)}
                              className="text-left rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4 border border-[var(--border-soft)] hover:border-[var(--gold2)]/50 transition-all hover:-translate-y-0.5 cursor-pointer"
                              style={{
                                background: `radial-gradient(circle at 50% 0%, ${item.colors[0]}26 0%, var(--card) 68%)`,
                              }}
                            >
                              <div className="space-y-3 w-full">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-semibold capitalize text-[var(--muted)]">
                                    {item.rarity}
                                    {item.slot ? ` · ${item.slot}` : ''}
                                  </span>
                                  <span className="font-bold text-[var(--muted)] tabular-nums">
                                    Lv {item.levelReq}+
                                  </span>
                                </div>

                                <div className="py-1 flex items-center justify-center">
                                  <ShopItemArtwork item={item} className="w-24 h-24" />
                                </div>

                                <div>
                                  <h3 className="font-bold text-base leading-snug">{item.name}</h3>
                                  {item.description && (
                                    <p className="text-xs text-[var(--muted)] mt-1 line-clamp-2">
                                      {item.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="w-full space-y-2.5 pt-2 border-t border-[var(--border-soft)]">
                                {bonuses.length > 0 && (
                                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] tabular-nums">
                                    {bonuses.slice(0, 4).map(([statKey, val]) => (
                                      <span key={statKey} className="text-[var(--ink)]/85">
                                        <span className="uppercase text-[var(--muted)]">
                                          {statKey}{' '}
                                        </span>
                                        <strong className="text-[var(--gold-ink)]">
                                          {val > 0 ? `+${val}` : val}
                                        </strong>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                                  <span className="font-extrabold text-[var(--gold-ink)]">
                                    {item.priceLabel}
                                  </span>
                                  <span className="font-semibold text-[var(--muted)]">
                                    Inspect →
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
            </div>
          </>
        ) : null}

        {/* Shop Item Preview Modal (Read-only) */}
        <dialog
          ref={shopDialogRef}
          className="gold-dialog"
          onClick={(e) => {
            if (e.target === shopDialogRef.current) setSelectedShopItem(null);
          }}
          onCancel={(e) => {
            e.preventDefault();
            setSelectedShopItem(null);
          }}
        >
          {selectedShopItem && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--gold-ink)] tabular-nums">
                    {selectedShopItem.rarity} · {selectedShopItem.type}
                    {selectedShopItem.slot ? ` · ${selectedShopItem.slot}` : ''} · Lv{' '}
                    {selectedShopItem.levelReq}+
                  </div>
                  <h3 className="text-xl font-extrabold mt-0.5">{selectedShopItem.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedShopItem(null)}
                  aria-label="Close item preview"
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <GoldIcon name="close" className="w-4 h-4" />
                </button>
              </div>

              <div className="flex justify-center py-2">
                <ShopItemArtwork item={selectedShopItem} className="w-28 h-28" />
              </div>

              {selectedShopItem.description && (
                <p className="text-sm text-[#D6CEC0] leading-relaxed">
                  {selectedShopItem.description}
                </p>
              )}

              {formatStatEntries(selectedShopItem.statBonuses).length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 tabular-nums">
                  {formatStatEntries(selectedShopItem.statBonuses).map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-white/[0.04] py-2 px-2.5 text-center">
                      <div className="text-[10px] uppercase text-[var(--muted)]">{k}</div>
                      <div className="text-sm font-extrabold text-[var(--gold-ink)]">
                        {v > 0 ? `+${v}` : v}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-3 border-t border-white/[0.08] tabular-nums">
                <span>
                  Price:{' '}
                  <strong className="text-[var(--gold-ink)]">
                    {selectedShopItem.priceLabel}
                  </strong>
                </span>
                <span>Buy via WhatsApp bot</span>
              </div>
            </div>
          )}
        </dialog>
      </div>
    );
  }

  /* ─────────────────────── MAIN GUILDS HUB VIEW ─────────────────────────── */
  return (
    <div className="space-y-6 pb-8">
      {/* Engraved Full-Bleed Guilds Hero */}
      <section
        aria-label="Guilds and Halls"
        className="relative w-full overflow-hidden pt-5 sm:pt-7 pb-6 sm:pb-8"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 95% at 78% 36%, rgba(176, 132, 255, 0.2), color-mix(in srgb, var(--gold2) 10%, transparent) 46%, transparent 74%), linear-gradient(180deg, rgba(10,9,8,0.22) 0%, transparent 45%, var(--bg) 100%)',
          }}
          aria-hidden="true"
        />
        <GoldSwirlCrest
          variant="violet"
          className="absolute right-0 top-1/2 -translate-y-1/2 w-[360px] sm:w-[460px] h-auto opacity-60"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-bold text-white cursor-pointer transition-colors shrink-0"
            >
              <GoldIcon name="back" className="w-4 h-4 text-[var(--gold1)]" />
              Back
            </button>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold-ink)]">
                Halls, Perks &amp; Noticeboard
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">Guilds &amp; Halls</h1>
              <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                {guilds.length > 0
                  ? `${guilds.length} active guild halls in Astral Town`
                  : 'Read-only guild standings, rosters, noticeboards, and armories'}
              </p>
            </div>
          </div>

          {/* All Guilds / My Guild mode switcher */}
          <div
            className="inline-flex p-1 rounded-full bg-[var(--surface)]/90 backdrop-blur-md border border-[var(--border-soft)] gap-1"
            role="tablist"
            aria-label="Guild views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'all'}
              onClick={() => setMode('all')}
              className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                mode === 'all'
                  ? 'gold-fill'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              All Guilds
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'mine'}
              onClick={() => {
                setMode('mine');
                if (state.signedIn) void loadMyGuild();
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                mode === 'mine'
                  ? 'gold-fill'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              My Guild
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
      {/* Mode 1: All Guilds */}
      {mode === 'all' && (
        <>
          {loadingList && guilds.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="h-96 rounded-3xl bg-[var(--card)] animate-pulse" />
              ))}
            </div>
          ) : listError && guilds.length === 0 ? (
            <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
              <p className="text-sm font-semibold text-[var(--bad)]">{listError}</p>
              <button
                type="button"
                onClick={() => void loadGuilds()}
                className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : guilds.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--muted)] rounded-3xl bg-[var(--card)] border border-[var(--border-soft)]">
              No guilds are currently listed.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {guilds.map((guild) => (
                <GuildCard key={guild.id} guild={guild} onSelect={openGuildDetail} />
              ))}
            </div>
          )}
        </>
      )}

      {/* Mode 2: My Guild */}
      {mode === 'mine' && (
        <div className="space-y-6">
          {!state.signedIn || myGuildNeedsAuth ? (
            <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--surface)] text-[var(--gold-ink)] flex items-center justify-center">
                <GoldIcon name="castle" className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="text-xl font-extrabold">Sign in to view your guild</h2>
                <p className="text-xs sm:text-sm text-[var(--muted)]">
                  Link your hunter session to inspect your guild role, leadership status, active job progress, and noticeboard. Public guild browsing does not require login.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="btn-gold px-5 py-2.5 text-xs cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => setMode('all')}
                  className="btn-outline-gold px-5 py-2.5 text-xs cursor-pointer"
                >
                  Browse All Guilds
                </button>
              </div>
            </div>
          ) : loadingMyGuild && !myGuildData ? (
            <div className="h-64 rounded-3xl bg-[var(--card)] animate-pulse" />
          ) : myGuildError && !myGuildData ? (
            <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
              <p className="text-sm font-semibold text-[var(--bad)]">{myGuildError}</p>
              <button
                type="button"
                onClick={() => void loadMyGuild()}
                className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : myGuildData && myGuildData.guild === null ? (
            <div className="space-y-6">
              <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold">You haven’t joined a guild</h2>
                  <p className="text-xs sm:text-sm text-[var(--muted)]">
                    Explore any guild hall below to inspect its roster, perks, noticeboard, and armory. Joining a guild happens through the WhatsApp bot.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {availableGuildsForJoin.map((guild) => (
                  <GuildCard key={guild.id} guild={guild} onSelect={openGuildDetail} />
                ))}
              </div>
            </div>
          ) : myGuildData?.guild ? (
            (() => {
              const g = myGuildData.guild;
              const me = myGuildData.me;
              const board = myGuildData.board;
              const bannerSrc = g.images.banner || g.image;

              return (
                <div className="space-y-6">
                  {/* My Guild Engraved Hero */}
                  <div className="relative overflow-hidden border-b border-[var(--border-soft)]">
                    <div className="relative h-44 sm:h-56 w-full overflow-hidden">
                      <GuildBannerImg
                        src={bannerSrc}
                        fallbackSrc={g.image}
                        alt={g.name}
                        emoji={g.emoji}
                        className="w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(10, 9, 8, 0.25) 0%, var(--bg) 100%)',
                        }}
                      />
                    </div>

                    <div className="relative -mt-12 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div className="flex items-end gap-4 min-w-0">
                        <div
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-full p-[2px] shrink-0"
                          style={{ background: 'var(--gold-grad)' }}
                        >
                          <div className="w-full h-full rounded-full overflow-hidden bg-[#0e0d0b] text-[var(--gold1)] flex items-center justify-center">
                            <GuildAvatarImg
                              pfpUrl={g.images.pfp}
                              bannerUrl={bannerSrc}
                              emoji={g.emoji}
                              name={g.name}
                              className="w-full h-full rounded-full object-cover"
                            />
                          </div>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold1)] tabular-nums">
                            Rank #{g.rank}
                            {g.tier?.name ? ` · ${g.tier.name}` : ''}
                            {me?.isLeader ? ' · Guild Leader' : ''}
                          </div>
                          <h2 className="text-2xl font-extrabold text-white truncate">
                            {g.emoji ? `${g.emoji} ` : ''}
                            {g.name}
                          </h2>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void openGuildDetail(g.id, 'members')}
                          className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                        >
                          Open Guild Hall
                        </button>
                        <button
                          type="button"
                          onClick={() => void openGuildDetail(g.id, 'shop')}
                          className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                        >
                          Guild Shop
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Player Guild Standing + Active Job */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                            Your Standing
                          </div>
                          <h3 className="text-lg font-extrabold mt-0.5">
                            {me?.role?.emoji ? `${me.role.emoji} ` : ''}
                            {me?.role?.name ?? 'Member'}
                            {me?.isLeader ? ' (Leader)' : ''}
                          </h3>
                        </div>
                        {me?.toNextRole && (
                          <span className="text-xs text-[var(--muted)] tabular-nums text-right">
                            {me.toNextRole.label
                              ? me.toNextRole.label
                              : me.toNextRole.toGo != null && me.toNextRole.name
                                ? `${me.toNextRole.toGo.toLocaleString('en-US')} to ${me.toNextRole.name}`
                                : me.toNextRole.name || ''}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                        <div className="rounded-2xl bg-[var(--surface)] py-3 px-2">
                          <div className="text-[10px] text-[var(--muted)]">Merit Score</div>
                          <div className="text-sm font-extrabold text-[var(--gold-ink)] mt-0.5">
                            {(me?.score ?? 0).toLocaleString('en-US')}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[var(--surface)] py-3 px-2">
                          <div className="text-[10px] text-[var(--muted)]">Floors</div>
                          <div className="text-sm font-extrabold mt-0.5">
                            {(me?.floors ?? 0).toLocaleString('en-US')}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[var(--surface)] py-3 px-2">
                          <div className="text-[10px] text-[var(--muted)]">Donated</div>
                          <div className="text-sm font-extrabold mt-0.5">
                            {(me?.donated ?? 0).toLocaleString('en-US')}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                            Noticeboard Progress
                          </div>
                          <h3 className="text-lg font-extrabold mt-0.5">
                            {board?.activeJob ? board.activeJob.name : 'No active guild job'}
                          </h3>
                        </div>
                        {board && (
                          <span className="text-xs text-[var(--muted)] tabular-nums">
                            {board.turninsToday != null
                              ? `${board.turninsToday} / ${board.turninCap} turn-ins`
                              : `${board.turninCap} daily cap`}
                          </span>
                        )}
                      </div>

                      {board?.activeJob ? (
                        <div className="space-y-3">
                          {board.activeJob.summary && (
                            <p className="text-xs text-[var(--muted)]">{board.activeJob.summary}</p>
                          )}
                          {(board.activeJob.progressLabel || board.activeJob.goal != null) && (
                            <div className="space-y-1.5 tabular-nums">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[var(--muted)]">
                                  {board.activeJob.progressLabel || 'Current Progress'}
                                </span>
                                {board.activeJob.goal != null && (
                                  <span className="font-bold text-[var(--gold-ink)]">
                                    {board.activeJob.progress ?? 0} / {board.activeJob.goal}
                                  </span>
                                )}
                              </div>
                              {board.activeJob.goal != null && (
                                <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.round(
                                          ((board.activeJob.progress ?? 0) /
                                            Math.max(1, board.activeJob.goal)) *
                                            100
                                        )
                                      )}%`,
                                      background: 'var(--gold-grad)',
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          )}
                          {board.activeJob.rewardLabel && (
                            <div className="text-xs font-bold text-[var(--gold-ink)] tabular-nums">
                              Reward: {board.activeJob.rewardLabel}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-xs text-[var(--muted)]">
                            Accept or turn in guild noticeboard jobs in the WhatsApp bot.
                          </p>
                          <button
                            type="button"
                            onClick={() => void openGuildDetail(g.id, 'board')}
                            className="btn-outline-gold px-4 py-2 text-xs cursor-pointer"
                          >
                            View Guild Noticeboard
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : null}
        </div>
      )}
      </div>
    </div>
  );
}
