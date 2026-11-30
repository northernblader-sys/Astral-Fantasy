import React from 'react';
import {
  SINNOH_POKEDEX_SPECIES,
  type CharacterEntry,
  type LeaderboardEntry,
  type PremiumPlan,
  type SeasonEntry,
  type ShopEntry,
} from '../data/botData';
import {
  formatSeasonTagline,
  formatTimeRemaining,
  type PlayerState,
  type QuestProgressItem,
} from '../engine/gameRules';
import {
  CharacterPortraitImg,
  GoldIcon,
  PlayerAvatarImg,
  PokemonArtwork,
  RegressorBackdropSlider,
  ShopItemArtwork,
} from './Icons';

interface HomeViewProps {
  state: PlayerState;
  season?: SeasonEntry;
  seasonRoster: CharacterEntry[];
  shopItems: ShopEntry[];
  leaderboard: LeaderboardEntry[];
  premiumPlans: PremiumPlan[];
  quests: QuestProgressItem[];
  onClaimQuest: (questId: string) => void;
  onNavigate: (tab: 'home' | 'shop' | 'season' | 'pokemon' | 'profile' | 'ranks') => void;
  onOpenPlayer: (uid: string) => void;
  onOpenPremium: () => void;
  onOpenLogin: () => void;
}

export function HomeView({
  state,
  season,
  seasonRoster,
  shopItems,
  leaderboard,
  premiumPlans,
  quests,
  onClaimQuest,
  onNavigate,
  onOpenPlayer,
  onOpenPremium,
  onOpenLogin,
}: HomeViewProps) {
  const featuredCast = seasonRoster.slice(0, 3);
  const spotlightShop = shopItems.slice(0, 3);
  const topThree = leaderboard.slice(0, 3);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Season Spotlight Hero */}
      <section
        aria-label="Active season spotlight"
        className="-mx-4 sm:-mx-6 -mt-6 px-4 sm:px-6 pt-10 sm:pt-14 pb-10 sm:pb-12 min-h-[290px] sm:min-h-[360px] flex items-end relative overflow-hidden"
      >
        <RegressorBackdropSlider align="right" />

        <div className="relative z-10 w-full max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold tracking-[0.14em] uppercase text-[var(--gold-ink)]">
              {season ? `Season ${season.number} · ${season.tag}` : 'Active Season'}
            </span>
            {season?.remainingMs ? (
              <span className="text-xs font-semibold text-[var(--ink)]/75 tabular-nums">
                · {formatTimeRemaining(season.remainingMs)}
              </span>
            ) : null}
          </div>

          <div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-balance leading-tight drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
              {season?.name ?? 'Astral Fantasy'}
            </h1>
            <p className="text-sm text-[var(--ink)]/85 mt-1.5 max-w-md leading-snug drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">
              {formatSeasonTagline(season?.description)}
            </p>
          </div>

          {state.signedIn && season && (
            <div className="space-y-2 max-w-md">
              <div className="flex items-center justify-between text-xs text-[var(--gold-ink)] font-semibold tabular-nums">
                <span>
                  Astral Pass Tier {season.playerTier ?? 0} / {season.tierCount}
                </span>
                <span>
                  {(season.playerPoints ?? 0).toLocaleString('en-US')} {season.currencyLabel}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.1] overflow-hidden">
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

          <div className="pt-1">
            <button
              type="button"
              onClick={() => onNavigate('season')}
              className="btn-gold px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <GoldIcon name="sparkle" className="w-3.5 h-3.5" />
              Explore Season
            </button>
          </div>
        </div>
      </section>

      {/* Season Cast Trio — lowered below the main hero */}
      {featuredCast.length > 0 && (
        <section aria-label="Featured season portraits" className="pt-1">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4 max-w-xl">
            {featuredCast.map((char) => (
              <button
                key={char.id}
                type="button"
                onClick={() => onNavigate('season')}
                className="group relative aspect-[9/16] rounded-2xl overflow-hidden text-left cursor-pointer transition-transform duration-300 hover:-translate-y-1 bg-[#0a0908]"
              >
                <CharacterPortraitImg
                  src={char.image}
                  alt={char.name}
                  className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, transparent 42%, rgba(0,0,0,0.88) 100%)',
                  }}
                />
                <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                    {'★'.repeat(Math.min(5, char.stars))}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {char.name}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Visual Realm Spotlights */}
      <section aria-label="Featured realms" className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <button
          type="button"
          onClick={() => onNavigate('pokemon')}
          className="group relative rounded-3xl p-6 text-left overflow-hidden cursor-pointer transition-transform hover:-translate-y-0.5 bg-[#0a0908]"
          style={{
            background:
              'radial-gradient(circle at 85% 20%, rgba(255, 138, 61, 0.16), transparent 60%), #0a0908',
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                PokeAPI &amp; Sinnoh League
              </span>
              <h2 className="text-xl font-extrabold">Pokemon &amp; League</h2>
              <div className="text-xs text-[var(--muted)]">
                Explore Sinnoh Gym Leaders, Elite Four, and PokeAPI data
              </div>
            </div>
            <span className="w-9 h-9 rounded-full bg-white/[0.06] group-hover:bg-[var(--gold2)] group-hover:text-[#17110a] flex items-center justify-center transition-colors shrink-0">
              <GoldIcon name="chev" className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <div className="flex items-center -space-x-2">
              {SINNOH_POKEDEX_SPECIES.slice(0, 3).map((mon) => (
                <div
                  key={mon.dexId}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-black/55 p-1.5 flex items-center justify-center"
                >
                  <PokemonArtwork monster={mon} className="w-full h-full" />
                </div>
              ))}
            </div>
            <span className="text-xs font-bold text-[var(--gold-ink)]">Open Dex →</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shop')}
          className="group relative rounded-3xl p-6 text-left overflow-hidden cursor-pointer transition-transform hover:-translate-y-0.5 bg-[#0a0908]"
          style={{
            background:
              'radial-gradient(circle at 85% 20%, rgba(221, 174, 60, 0.16), transparent 60%), #0a0908',
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                Armory, Potions &amp; Relics
              </span>
              <h2 className="text-xl font-extrabold">Game Shop</h2>
              <div className="text-xs text-[var(--muted)] tabular-nums">
                {shopItems.length > 0
                  ? `${shopItems.length} live items in catalog`
                  : 'Loading live shop catalog'}
              </div>
            </div>
            <span className="w-9 h-9 rounded-full bg-white/[0.06] group-hover:bg-[var(--gold2)] group-hover:text-[#17110a] flex items-center justify-center transition-colors shrink-0">
              <GoldIcon name="chev" className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {spotlightShop.map((item) => (
                <ShopItemArtwork key={item.id} item={item} className="w-14 h-14 sm:w-16 sm:h-16" />
              ))}
            </div>
            <span className="text-xs font-bold text-[var(--gold-ink)]">Browse All Items →</span>
          </div>
        </button>
      </section>

      {/* Live Leaderboard Top 3 + Live Premium Plans */}
      <section aria-label="Standings and membership" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="rounded-3xl p-6 flex flex-col justify-between gap-5 bg-[#0a0908]"
          style={{
            background:
              'radial-gradient(circle at 15% 15%, rgba(247, 222, 134, 0.10), transparent 65%), #0a0908',
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                Global Standings
              </span>
              <h2 className="text-xl font-extrabold mt-0.5">Leaderboard Top 3</h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('ranks')}
                aria-label="Search players"
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-[var(--gold-ink)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <GoldIcon name="search" className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ranks')}
                className="btn-outline-gold px-4 py-1.5 text-xs cursor-pointer whitespace-nowrap"
              >
                Full Leaderboard
              </button>
            </div>
          </div>

          {topThree.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-6 text-center">
              Loading live standings...
            </p>
          ) : (
            <div className="space-y-2.5">
              {topThree.map((entry, idx) => {
                const clickable = !entry.uid.startsWith('row_');
                return (
                  <button
                    key={entry.uid}
                    type="button"
                    disabled={!clickable}
                    onClick={() => clickable && onOpenPlayer(entry.uid)}
                    className="w-full flex items-center gap-3.5 py-2 px-3 rounded-2xl bg-black/50 hover:bg-black/75 text-left cursor-pointer transition-colors"
                  >
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-[11px] text-[#17110A] shrink-0 tabular-nums"
                      style={{
                        background:
                          idx === 0
                            ? 'linear-gradient(180deg, #F7DE86, #B3821C)'
                            : idx === 1
                              ? 'linear-gradient(180deg, #F4F6FA, #8A93A3)'
                              : 'linear-gradient(180deg, #F0B27A, #9A5520)',
                      }}
                    >
                      {entry.position}
                    </span>

                    <span
                      className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-xs text-[#0b0a09] shrink-0"
                      style={{
                        background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), ${entry.accent} 45%, #0b0a09 135%)`,
                      }}
                    >
                      <PlayerAvatarImg src={entry.avatarUrl} name={entry.name} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-sm truncate">{entry.name}</span>
                      <span className="block text-[11px] text-[var(--muted)] tabular-nums truncate">
                        Lv {entry.level}
                        {entry.rankTitle ? ` · ${entry.rankTitle}` : ''}
                      </span>
                    </span>

                    <span className="text-right tabular-nums shrink-0">
                      <span className="block text-sm font-extrabold text-[var(--gold-ink)]">
                        {entry.score.toLocaleString('en-US')}
                      </span>
                      <span className="block text-[10px] text-[var(--muted)]">Solars</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Premium Plans */}
        <div
          className="rounded-3xl p-6 flex flex-col justify-between gap-5 relative overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse 90% 80% at 88% 12%, rgba(247, 222, 134, 0.22) 0%, rgba(179, 130, 28, 0.08) 45%, #0a0908 100%)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)] inline-flex items-center gap-1.5">
                <GoldIcon name="crown" className="w-3.5 h-3.5" />
                Astral Sovereign Pass
              </span>
              <h2 className="text-xl font-extrabold mt-1">Premium Membership</h2>
            </div>
            <span className="text-xs font-extrabold text-[var(--gold-ink)]">+25% XP</span>
          </div>

          {premiumPlans.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-6 text-center">
              Loading live plans...
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 tabular-nums">
              {premiumPlans.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-3 bg-black/55 ${
                    plan.popular ? 'ring-1 ring-[var(--gold2)]/60' : ''
                  }`}
                >
                  <div className="text-[11px] font-semibold text-[var(--muted)]">{plan.label}</div>
                  <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">
                    ₦{plan.priceNaira.toLocaleString('en-US')}
                  </div>
                  <div className="text-[10px] text-[var(--muted)] mt-0.5">
                    {plan.durationDays}d coverage
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink)]/85">
              <span className="inline-flex items-center gap-1.5">
                <GoldIcon name="check" className="w-3.5 h-3.5 text-[var(--ok)]" />
                2× Solar Stipend
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GoldIcon name="check" className="w-3.5 h-3.5 text-[var(--ok)]" />
                Daily Auto-Revive
              </span>
            </div>
            <button
              type="button"
              onClick={state.signedIn ? onOpenPremium : onOpenLogin}
              className="btn-gold px-5 py-2 text-xs cursor-pointer whitespace-nowrap"
            >
              {state.signedIn ? 'View Premium Plans' : 'Sign in for Plans'}
            </button>
          </div>
        </div>
      </section>

      {/* Signed-in Quests OR Sign-in CTA */}
      {state.signedIn ? (
        <section aria-labelledby="quests-heading" className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2
              id="quests-heading"
              className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
            >
              Active Quests
            </h2>
            <span className="text-xs text-[var(--muted)] tabular-nums">
              {quests.filter((q) => q.claimed).length} / {quests.length} claimed
            </span>
          </div>

          {quests.length === 0 ? (
            <p className="text-xs text-[var(--muted)] py-6 rounded-2xl bg-[#0a0908] text-center">
              No active quests returned for this cycle.
            </p>
          ) : (
            <div className="space-y-2.5">
              {quests.map((q) => {
                const pct = Math.min(100, Math.round((q.current / Math.max(1, q.goal)) * 100));
                return (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-[#0a0908] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="capitalize font-semibold text-[var(--gold-ink)]">
                          {q.track}
                        </span>
                        {q.rewardLabel && (
                          <>
                            <span className="text-[var(--muted)]" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[var(--muted)] tabular-nums">{q.rewardLabel}</span>
                          </>
                        )}
                      </div>
                      <h3 className="font-bold text-sm sm:text-base">{q.name}</h3>
                      {q.desc && <p className="text-xs text-[var(--muted)]">{q.desc}</p>}
                    </div>

                    <div className="flex items-center gap-4 sm:w-72 shrink-0">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums text-[var(--muted)]">
                          <span>
                            {Math.min(q.current, q.goal)} / {q.goal}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, background: 'var(--gold-grad)' }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onClaimQuest(q.id)}
                        disabled={!q.ready || q.claimed}
                        className={`px-4 py-2 text-xs font-bold rounded-full cursor-pointer whitespace-nowrap shrink-0 ${
                          q.claimed
                            ? 'text-[var(--muted)] bg-white/[0.04]'
                            : q.ready
                              ? 'btn-gold'
                              : 'text-[var(--muted)] bg-white/[0.04] opacity-55 cursor-not-allowed'
                        }`}
                      >
                        {q.claimed ? 'Claimed' : q.ready ? 'Claim' : 'Active'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section
          aria-label="WhatsApp account sync"
          className="rounded-3xl bg-[#0a0908] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold">Sync your WhatsApp hunter account</h2>
            <p className="text-xs sm:text-sm text-[var(--muted)] max-w-xl">
              Sign in with your Astral username or phone OTP to view your real Solars, Gems, Inventory, Quests, and Spin eligibility.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLogin}
            className="btn-gold px-5 py-2.5 text-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign in
          </button>
        </section>
      )}
    </div>
  );
}
