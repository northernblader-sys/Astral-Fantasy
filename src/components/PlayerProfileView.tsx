import React, { useEffect, useState } from 'react';
import type { PublicPlayerProfile } from '../data/botData';
import { fetchBotPublicPlayer, type LookupAccountResult } from '../services/botApi';
import { CharacterPortraitImg, GoldIcon, PlayerAvatarImg } from './Icons';

interface PlayerProfileViewProps {
  botApiUrl: string;
  playerUid: string | null;
  lookupFallback?: LookupAccountResult | null;
  onBack: () => void;
  onOpenCharacter?: (characterId: string) => void;
}

const BOARD_LABELS: Record<string, string> = {
  wealth: 'Wealth',
  level: 'Level',
  fame: 'Fame',
  floor: 'Floor',
  wins: 'PvP Wins',
  season: 'Battle Pass',
};

export function PlayerProfileView({
  botApiUrl,
  playerUid,
  lookupFallback,
  onBack,
  onOpenCharacter,
}: PlayerProfileViewProps) {
  const [profile, setProfile] = useState<PublicPlayerProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(playerUid));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState(false);

  useEffect(() => {
    setBannerErr(false);
    if (!playerUid) {
      setProfile(null);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg(null);
    fetchBotPublicPlayer(botApiUrl, playerUid)
      .then((res) => {
        if (!active) return;
        setProfile(res);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load player profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [botApiUrl, playerUid]);

  const titleCase = (s?: string) =>
    s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';

  const xpPct = profile
    ? profile.xpMaxed
      ? 100
      : Math.min(100, Math.round((profile.xpIntoLevel / Math.max(1, profile.xpForLevel)) * 100))
    : 0;

  const rankEntries = Object.entries(profile?.rankings ?? {}).filter(
    (entry): entry is [string, { position: number; of: number }] =>
      Boolean(entry[1] && typeof entry[1].position === 'number')
  );

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors"
        >
          <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
          Back
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-48 rounded-3xl bg-[#0a0908] animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 rounded-2xl bg-[#0a0908] animate-pulse" />
            ))}
          </div>
        </div>
      ) : errorMsg ? (
        <div className="rounded-3xl bg-[#0a0908] p-8 text-center space-y-3">
          <div className="text-base font-extrabold text-[var(--ink)]">Player unavailable</div>
          <p className="text-xs text-[var(--muted)]">{errorMsg}</p>
        </div>
      ) : !profile && lookupFallback ? (
        <div className="rounded-3xl bg-[#0a0908] overflow-hidden">
          <div
            className="h-32 sm:h-40"
            style={{
              background:
                'radial-gradient(circle at 80% 25%, rgba(229, 185, 74, 0.24), transparent 58%), linear-gradient(180deg, rgba(74, 53, 16, 0.72) 0%, var(--bg) 100%)',
            }}
          />
          <div className="px-6 pb-6 -mt-12 space-y-4">
            <div className="flex items-end gap-4">
              <div
                className="w-24 h-24 rounded-full p-1 shrink-0"
                style={{ background: 'linear-gradient(180deg, #F7DE86, #B3821C)' }}
              >
                <div
                  className="w-full h-full rounded-full flex items-center justify-center font-extrabold text-2xl text-[#0b0a09] overflow-hidden"
                  style={{
                    background:
                      'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.75), #E5B94A 55%, #17110a 150%)',
                  }}
                >
                  <PlayerAvatarImg src={lookupFallback.avatarUrl} name={lookupFallback.name} />
                </div>
              </div>
              <div className="pb-1 min-w-0">
                <h1 className="text-2xl font-extrabold truncate">{lookupFallback.name}</h1>
                <div className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                  {lookupFallback.username ? `@${lookupFallback.username} · ` : ''}
                  {lookupFallback.level != null ? `Lv ${lookupFallback.level}` : ''}
                  {lookupFallback.rank?.title ? ` · ${lookupFallback.rank.title}` : ''}
                </div>
              </div>
            </div>
            <p className="text-xs text-[var(--muted)]">
              Player found by name lookup. Detailed public stats show once they appear on an active leaderboard.
            </p>
          </div>
        </div>
      ) : profile ? (
        <div className="space-y-8">
          {/* Banner + Avatar Header */}
          <section aria-label="Public player banner">
            <div
              className="-mx-4 sm:-mx-6 -mt-2 h-40 sm:h-52 relative overflow-hidden"
              style={{
                background:
                  'radial-gradient(circle at 82% 24%, rgba(229, 185, 74, 0.22), transparent 55%), linear-gradient(180deg, rgba(74, 53, 16, 0.72) 0%, var(--bg) 100%)',
              }}
            >
              {profile.bannerUrl && !bannerErr && (
                <img
                  src={profile.bannerUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setBannerErr(true)}
                  className="w-full h-full object-cover opacity-85"
                />
              )}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.38) 45%, var(--bg) 100%)',
                }}
              />
              <div className="absolute top-4 inset-x-0 max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-2 z-10">
                <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-sm text-xs font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                  {profile.rankTitle || `Lv ${profile.level}`}
                </span>
                <div className="flex items-center gap-2">
                  {profile.isSelf && (
                    <span className="px-3 py-1 rounded-full bg-black/65 text-xs font-bold text-white">
                      You
                    </span>
                  )}
                  {profile.premiumActive && (
                    <span className="px-3 py-1 rounded-full gold-fill text-xs font-extrabold">
                      Premium
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="-mt-12 relative z-10 flex items-end gap-4 pb-2">
              <div
                className="w-24 h-24 rounded-full p-1 shrink-0 shadow-[0_0_28px_rgba(0,0,0,0.75)]"
                style={{ background: 'linear-gradient(180deg, #F7DE86, #B3821C)' }}
              >
                <div
                  className="w-full h-full rounded-full flex items-center justify-center font-extrabold text-3xl text-[#0b0a09] overflow-hidden"
                  style={{
                    background:
                      'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.75), #E5B94A 55%, #17110a 150%)',
                  }}
                >
                  <PlayerAvatarImg src={profile.avatarUrl} name={profile.name} />
                </div>
              </div>

              <div className="pb-1 min-w-0">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)] truncate">
                  {profile.name}
                </h1>
                {profile.title && (
                  <div className="text-xs font-bold text-[var(--gold-ink)] truncate mt-0.5">
                    {profile.title}
                  </div>
                )}
                <div className="text-xs sm:text-sm text-[var(--muted)] mt-0.5 tabular-nums truncate">
                  Lv {profile.level}
                  {profile.classId ? ` · ${titleCase(profile.classId)}` : ''}
                  {profile.raceId ? ` · ${titleCase(profile.raceId)}` : ''}
                  {profile.rankEpithet ? ` · ${profile.rankEpithet}` : ''}
                </div>
              </div>
            </div>
          </section>

          {profile.bio && (
            <p className="text-sm sm:text-base text-[var(--ink)]/90 max-w-2xl leading-relaxed">
              &ldquo;{profile.bio}&rdquo;
            </p>
          )}

          {/* Combat & Standing Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                {profile.fameDisplay || profile.fame.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">
                {profile.fameTitle || 'Fame'}
              </div>
            </div>
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                {profile.wins}W / {profile.losses}L
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">PvP Record</div>
            </div>
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                Floor {profile.deepestFloor}
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">Deepest Floor</div>
            </div>
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                {profile.conquered}
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">Dungeons Cleared</div>
            </div>
          </div>

          {/* XP + Base Stats */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#0a0908] p-4 space-y-3 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--gold-ink)]">
                  {profile.xpMaxed ? `Level ${profile.level} (Max)` : `Level ${profile.level} XP`}
                </span>
                {!profile.xpMaxed && (
                  <span className="text-[var(--muted)]">
                    {profile.xpIntoLevel.toLocaleString('en-US')} /{' '}
                    {profile.xpForLevel.toLocaleString('en-US')}
                  </span>
                )}
              </div>
              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${xpPct}%`, background: 'var(--gold-grad)' }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-1">
                <span>
                  HP {profile.hp.toLocaleString('en-US')}/{profile.maxHp.toLocaleString('en-US')}
                </span>
                <span>
                  MP {profile.mp.toLocaleString('en-US')}/{profile.maxMp.toLocaleString('en-US')}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0a0908] p-4 grid grid-cols-5 gap-2 text-center tabular-nums">
              {(
                [
                  ['STR', profile.stats.str],
                  ['AGI', profile.stats.agi],
                  ['INT', profile.stats.int],
                  ['DEF', profile.stats.def],
                  ['LCK', profile.stats.lck],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-black/50 py-2">
                  <div className="text-[10px] font-bold text-[var(--muted)]">{k}</div>
                  <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">{v}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Equipped Character */}
          {profile.equippedCharacter && (
            <section aria-labelledby="public-char-heading" className="space-y-3">
              <h2
                id="public-char-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Equipped Character
              </h2>
              <button
                type="button"
                onClick={() => onOpenCharacter?.(profile.equippedCharacter!.id)}
                className="w-full rounded-2xl bg-[#0a0908] hover:bg-[#13110e] p-4 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-20 rounded-xl overflow-hidden bg-black shrink-0">
                    <CharacterPortraitImg
                      src={profile.equippedCharacter.image ?? ''}
                      alt={profile.equippedCharacter.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-extrabold truncate">
                      {profile.equippedCharacter.name}
                    </div>
                    <div className="text-xs text-[var(--gold-ink)] capitalize mt-0.5">
                      {profile.equippedCharacter.rarity ?? 'Character'}
                    </div>
                    {profile.equippedCharacter.ability && (
                      <div className="text-xs text-[var(--muted)] mt-1 truncate">
                        {profile.equippedCharacter.ability}
                      </div>
                    )}
                  </div>
                </div>
                <GoldIcon name="chev" className="w-4 h-4 text-[var(--muted)] shrink-0" />
              </button>
            </section>
          )}

          {/* Board Rankings */}
          {rankEntries.length > 0 && (
            <section aria-labelledby="public-rankings-heading" className="space-y-3">
              <h2
                id="public-rankings-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Board Rankings
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
                {rankEntries.map(([board, r]) => (
                  <div key={board} className="rounded-2xl bg-[#0a0908] p-3 text-center">
                    <div className="text-[11px] uppercase text-[var(--muted)]">
                      {BOARD_LABELS[board] ?? board}
                    </div>
                    <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">
                      #{r.position}
                    </div>
                    <div className="text-[10px] text-[var(--muted)]">of {r.of}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
