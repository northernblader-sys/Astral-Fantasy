import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterDetailInfo, CharacterEntry, SeasonEntry } from '../data/botData';
import {
  canSpinCharacter,
  formatSeasonTagline,
  formatTimeRemaining,
  isCharacterClaimed,
  type PlayerState,
} from '../engine/gameRules';
import { fetchBotCharacterDetail } from '../services/botApi';
import {
  CharacterPortraitImg,
  GoldIcon,
  PlayerAvatarImg,
  RegressorBackdropSlider,
} from './Icons';

interface SeasonViewProps {
  state: PlayerState;
  season?: SeasonEntry;
  seasonRoster: CharacterEntry[];
  characters: CharacterEntry[];
  initialCharacterId?: string | null;
  onClearInitialCharacter?: () => void;
  onSpinBanner: (characterId: string, count: number) => Promise<void>;
  onRequireLogin: () => void;
  onOpenPlayer: (uid: string) => void;
  onBack: () => void;
}

const RARITY_COLOR: Record<string, string> = {
  wisp: '#9A9283',
  spark: '#4FB3FF',
  kindled: '#FF8A3D',
  starlit: '#B084FF',
  ascendant: '#FF6FA5',
  radiant: '#F7DE86',
  boundless: '#FFE89E',
  divinity: '#F7DE86',
};

export function SeasonView({
  state,
  season,
  seasonRoster,
  characters,
  initialCharacterId,
  onClearInitialCharacter,
  onSpinBanner,
  onRequireLogin,
  onOpenPlayer,
  onBack,
}: SeasonViewProps) {
  const [subTab, setSubTab] = useState<'season' | 'all' | 'pass'>('season');
  const [selectedChar, setSelectedChar] = useState<CharacterEntry | null>(null);
  const [charDetail, setCharDetail] = useState<CharacterDetailInfo | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [spinningId, setSpinningId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!initialCharacterId) return;
    const match =
      characters.find((c) => c.id === initialCharacterId) ??
      seasonRoster.find((c) => c.id === initialCharacterId);
    if (match) {
      setSelectedChar(match);
    }
    onClearInitialCharacter?.();
  }, [characters, initialCharacterId, onClearInitialCharacter, seasonRoster]);

  const displayedCast = useMemo(() => {
    if (subTab === 'all') return characters;
    if (seasonRoster.length > 0) return seasonRoster;
    if (season?.id) return characters.filter((c) => c.seasonId === season.id);
    return characters;
  }, [characters, season?.id, seasonRoster, subTab]);

  const openSpinBanners = useMemo(
    () => characters.filter((c) => canSpinCharacter(c, state.ownedCharacters)),
    [characters, state.ownedCharacters]
  );

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (selectedChar) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [selectedChar]);

  useEffect(() => {
    if (!selectedChar) {
      setCharDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetchBotCharacterDetail(state.settings.botApiUrl, selectedChar.id)
      .then((res) => {
        if (active) setCharDetail(res);
      })
      .catch(() => {
        if (active) setCharDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedChar, state.settings.botApiUrl]);

  const handleSpin = async (charId: string, count: number) => {
    if (!state.signedIn) {
      setSelectedChar(null);
      onRequireLogin();
      return;
    }
    try {
      setSpinningId(charId);
      await onSpinBanner(charId, count);
    } finally {
      setSpinningId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Season Header */}
      <section
        aria-label="Season header"
        className="-mx-4 sm:-mx-6 -mt-6 px-4 sm:px-6 pt-6 sm:pt-8 pb-8 sm:pb-10 min-h-[260px] sm:min-h-[320px] flex flex-col justify-between relative overflow-hidden"
      >
        <RegressorBackdropSlider align="center" />

        <div className="relative z-10 max-w-3xl flex-1 flex flex-col justify-between gap-8">
          {/* Clean non-wrapping utility bar */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-sm text-xs font-bold text-white cursor-pointer transition-colors shrink-0"
            >
              <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
              Back
            </button>
            {season?.remainingMs ? (
              <span className="px-3 py-1 rounded-full bg-black/55 backdrop-blur-sm text-[11px] font-semibold text-[var(--ink)]/80 tabular-nums shrink-0">
                {formatTimeRemaining(season.remainingMs)}
              </span>
            ) : null}
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                {season ? `Season ${season.number} · ${season.tag}` : 'Active Season'}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                {season?.name ?? 'Season & Characters'}
              </h1>
              <p className="text-sm text-[var(--ink)]/85 max-w-lg leading-snug drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">
                {formatSeasonTagline(season?.description)}
              </p>
            </div>

            {state.signedIn && season && (
              <div className="space-y-2.5 max-w-xl">
                <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm tabular-nums">
                  <div>
                    <span className="text-[var(--muted)]">Pass Tier </span>
                    <span className="font-extrabold text-[var(--gold-ink)]">
                      {season.playerTier ?? 0} / {season.tierCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--muted)]">{season.currencyLabel} </span>
                    <span className="font-extrabold text-[var(--ink)]">
                      {(season.playerPoints ?? 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--muted)]">Gems </span>
                    <span className="font-extrabold text-[var(--gold-ink)]">
                      {state.gems.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-white/[0.10] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, season.progressPercent ?? 0)}%`,
                      background: 'var(--gold-grad)',
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Page Switcher Tabs — lowered below the Season hero */}
      <div>
        <div
          className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex p-1 rounded-full bg-[#0a0908] border border-white/[0.08]"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'season'}
            onClick={() => setSubTab('season')}
            className={`px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap text-center ${
              subTab === 'season' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Season ({seasonRoster.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'all'}
            onClick={() => setSubTab('all')}
            className={`px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap text-center ${
              subTab === 'all' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Characters ({characters.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'pass'}
            onClick={() => setSubTab('pass')}
            className={`px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap text-center ${
              subTab === 'pass' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Pass ({season?.tiers.length ?? 0})
          </button>
        </div>
      </div>

      {subTab !== 'pass' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0a0908] px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs">
              <GoldIcon
                name={openSpinBanners.length > 0 ? 'sparkle' : 'lock'}
                className="w-4 h-4 text-[var(--gold-ink)]"
              />
              <span className="font-bold text-[var(--ink)]">
                {openSpinBanners.length > 0
                  ? `${openSpinBanners.length} Live Spin Banner${openSpinBanners.length > 1 ? 's' : ''} Open`
                  : state.signedIn
                    ? 'No open spin banners available right now'
                    : 'Sign in to check live spin eligibility'}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
              {openSpinBanners.length} Open
            </span>
          </div>

          {openSpinBanners.length > 0 && (
            <section aria-labelledby="open-spins-heading" className="space-y-4">
              <h2
                id="open-spins-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]"
              >
                Open Spin Banners
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {openSpinBanners.map((c) => (
                  <div
                    key={c.id}
                    className="group relative aspect-[9/16] rounded-3xl overflow-hidden bg-[#0a0908]"
                  >
                    <CharacterPortraitImg src={c.image} alt={c.name} className="w-full h-full" />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(0,0,0,0.18) 0%, transparent 35%, rgba(0,0,0,0.95) 100%)',
                      }}
                    />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span
                        className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-black/70 backdrop-blur-sm"
                        style={{ color: RARITY_COLOR[c.rarity] ?? '#F7DE86' }}
                      >
                        {c.rarity}
                      </span>
                      {c.spinCost != null && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/70 text-[var(--gold-ink)] tabular-nums">
                          {c.spinCost} {c.spinCurrency === 'solars' ? 'Solars' : 'Gems'}
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-3.5 space-y-2.5">
                      <div>
                        <h3 className="text-base font-extrabold text-white leading-tight">
                          {c.name}
                        </h3>
                        <p className="text-[11px] text-white/75 line-clamp-1">{c.ability}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={spinningId === c.id}
                          onClick={() => handleSpin(c.id, 1)}
                          className="btn-outline-gold flex-1 py-1.5 text-xs cursor-pointer"
                        >
                          Spin 1×
                        </button>
                        <button
                          type="button"
                          disabled={spinningId === c.id}
                          onClick={() => handleSpin(c.id, 5)}
                          className="btn-gold flex-1 py-1.5 text-xs cursor-pointer"
                        >
                          Spin 5×
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Phone-Aspect Portrait Grid */}
          <section aria-labelledby="season-cast-heading" className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2
                id="season-cast-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                {subTab === 'all' ? 'All Characters' : `Season ${season?.number ?? 2} Portraits`}
              </h2>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {displayedCast.length} Characters
              </span>
            </div>

            {displayedCast.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--muted)] rounded-3xl bg-[#0a0908]">
                Loading characters from Bot Server...
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {displayedCast.map((c) => {
                  const ownedByYou = c.owned || state.ownedCharacters.includes(c.id);
                  const equipped = c.equipped || state.equippedCharacter === c.id;
                  const claimed = isCharacterClaimed(c);
                  const spinnable = canSpinCharacter(c, state.ownedCharacters);
                  const statusLabel = ownedByYou
                    ? equipped
                      ? 'Equipped'
                      : 'Owned'
                    : c.claimedBy
                      ? `Claimed · ${c.claimedBy}`
                      : claimed
                        ? 'Claimed'
                        : c.unreleased
                          ? 'Unreleased'
                          : c.locked || c.frozen
                            ? 'Closed'
                            : spinnable
                              ? 'Open Spin'
                              : c.spinOnly
                                ? 'Spin Exclusive'
                                : c.exclusive
                                  ? 'Exclusive'
                                  : c.characterTier
                                    ? c.characterTier
                                    : 'Catalog';

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedChar(c)}
                      className="group relative aspect-[9/16] rounded-3xl overflow-hidden text-left cursor-pointer bg-[#0a0908] transition-transform duration-300 hover:-translate-y-1"
                    >
                      <CharacterPortraitImg
                        src={c.image}
                        alt={c.name}
                        className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                      />

                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(0,0,0,0.38) 0%, transparent 32%, rgba(0,0,0,0.55) 66%, rgba(0,0,0,0.96) 100%)',
                        }}
                      />

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-1.5">
                        <span
                          className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-black/70 backdrop-blur-sm"
                          style={{ color: RARITY_COLOR[c.rarity] ?? '#F7DE86' }}
                        >
                          {'★'.repeat(Math.min(5, c.stars))}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold backdrop-blur-sm truncate max-w-[125px] capitalize ${
                            ownedByYou ? 'gold-fill' : 'bg-black/75 text-white/85'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 space-y-1">
                        <div
                          className="text-[10px] font-extrabold uppercase tracking-wider"
                          style={{ color: RARITY_COLOR[c.rarity] ?? '#F7DE86' }}
                        >
                          {c.rarity}
                        </div>
                        <h3 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">
                          {c.name}
                        </h3>
                        <div className="text-[11px] text-white/75 truncate">{c.ability}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          {season?.arcs && season.arcs.length > 0 && (
            <section aria-label="Season story arcs" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {season.arcs.map((arc, i) => (
                <div key={arc} className="rounded-2xl bg-[#0a0908] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-ink)] tabular-nums">
                    Arc 0{i + 1}
                  </div>
                  <div className="font-bold text-sm mt-1">{arc}</div>
                </div>
              ))}
            </section>
          )}

          <section aria-labelledby="pass-tiers-heading" className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2
                id="pass-tiers-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Astral Pass Track
              </h2>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {season?.tiers.length ?? 0} Tiers
              </span>
            </div>

            {!season?.tiers.length ? (
              <p className="py-10 text-center text-sm text-[var(--muted)] rounded-3xl bg-[#0a0908]">
                Loading season tiers...
              </p>
            ) : (
              <div className="space-y-2.5">
                {season.tiers.map((row) => (
                  <div
                    key={row.tier}
                    className="rounded-2xl bg-[#0a0908] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-sm tabular-nums shrink-0 ${
                          row.reached ? 'gold-fill' : 'bg-white/[0.05] text-[var(--muted)]'
                        }`}
                      >
                        {row.tier}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm sm:text-base truncate">
                          Free: {row.freeLabel}
                        </div>
                        <div className="text-xs text-[var(--muted)] truncate">
                          Premium: {row.premiumLabel}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        row.claimed
                          ? 'text-[var(--ok)]'
                          : row.reached
                            ? 'text-[var(--gold-ink)]'
                            : 'text-[var(--muted)]'
                      }`}
                    >
                      {row.claimed ? 'Claimed' : row.reached ? 'Unlocked' : `Tier ${row.tier}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Portrait Detail Modal */}
      <dialog
        ref={dialogRef}
        className="gold-dialog overflow-hidden p-0"
        onClick={(e) => {
          if (e.target === dialogRef.current) setSelectedChar(null);
        }}
        onCancel={(e) => {
          e.preventDefault();
          setSelectedChar(null);
        }}
      >
        {selectedChar && (
          <div>
            <div className="relative h-72 w-full bg-black">
              <CharacterPortraitImg
                src={selectedChar.image}
                alt={selectedChar.name}
                className="w-full h-full"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0.3) 0%, transparent 40%, #0b0a09 100%)',
                }}
              />
              <button
                type="button"
                onClick={() => setSelectedChar(null)}
                aria-label="Close modal"
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              >
                <GoldIcon name="close" className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-3">
                <div>
                  <div
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: RARITY_COLOR[selectedChar.rarity] ?? '#F7DE86' }}
                  >
                    {selectedChar.rarity} · {'★'.repeat(selectedChar.stars)}
                  </div>
                  <h3 className="text-2xl font-extrabold text-white mt-0.5">{selectedChar.name}</h3>
                </div>
                {isCharacterClaimed(selectedChar) && (
                  <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-black/75 text-[var(--gold-ink)]">
                    {selectedChar.claimedBy ? `Claimed by ${selectedChar.claimedBy}` : 'Claimed'}
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {selectedChar.description && (
                <p className="text-sm text-[#D6CEC0]">{selectedChar.description}</p>
              )}

              <div className="py-3 border-y border-[#2A2620]">
                <div className="text-xs font-bold text-[#F7DE86]">
                  Ability: {selectedChar.ability}
                </div>
                {selectedChar.abilityFlavor && (
                  <div className="text-xs text-[#9A9283] mt-1">{selectedChar.abilityFlavor}</div>
                )}
              </div>

              {loadingDetail ? (
                <p className="text-xs text-[#9A9283]">Checking wielders...</p>
              ) : charDetail && charDetail.wielders.length > 0 ? (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#9A9283]">
                    {selectedChar.exclusive ? 'Claimed Wielder' : `Wielders (${charDetail.wielderCount})`}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {charDetail.wielders.slice(0, 8).map((w) => (
                      <button
                        key={w.uid}
                        type="button"
                        onClick={() => {
                          setSelectedChar(null);
                          onOpenPlayer(w.uid);
                        }}
                        className="inline-flex items-center gap-2 pr-3 pl-1 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-xs font-semibold text-white cursor-pointer transition-colors"
                      >
                        <span className="w-6 h-6 rounded-full overflow-hidden bg-[#17110a] flex items-center justify-center text-[10px] font-bold text-[var(--gold-ink)] shrink-0">
                          <PlayerAvatarImg src={w.avatarUrl} name={w.name} />
                        </span>
                        <span className="truncate max-w-[120px]">{w.name}</span>
                        <span className="text-[10px] text-[#9A9283] tabular-nums">Lv {w.level}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex gap-2.5 pt-1">
                {canSpinCharacter(selectedChar, state.ownedCharacters) ? (
                  <button
                    type="button"
                    disabled={spinningId === selectedChar.id}
                    onClick={() => handleSpin(selectedChar.id, 1)}
                    className="btn-gold flex-1 py-2.5 text-sm cursor-pointer"
                  >
                    {state.signedIn
                      ? `Spin (${selectedChar.spinCost ?? 10} ${selectedChar.spinCurrency === 'solars' ? 'Solars' : 'Gems'})`
                      : 'Sign in to Spin'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedChar(null)}
                    className="btn-outline-gold flex-1 py-2.5 text-sm cursor-pointer"
                  >
                    {selectedChar.owned || state.ownedCharacters.includes(selectedChar.id)
                      ? 'Owned'
                      : selectedChar.claimedBy
                        ? `Claimed by ${selectedChar.claimedBy}`
                        : isCharacterClaimed(selectedChar)
                          ? 'Claimed'
                          : 'Close'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
