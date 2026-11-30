import React, { useEffect, useState } from 'react';
import type { BotMetaBoard, LeaderboardEntry } from '../data/botData';
import type { PlayerState } from '../engine/gameRules';
import {
  fetchBotLeaderboard,
  hydrateLeaderboardAvatars,
  searchBotPlayers,
  type LookupAccountResult,
} from '../services/botApi';
import { GoldIcon, PlayerAvatarImg } from './Icons';

interface LeaderboardViewProps {
  state: PlayerState;
  initialRows: LeaderboardEntry[];
  boards?: BotMetaBoard[];
  onBack: () => void;
  onOpenPlayer: (uid: string, lookupFallback?: LookupAccountResult | null) => void;
}

const DEFAULT_BOARDS: BotMetaBoard[] = [
  { id: 'wealth', label: 'Wealth', unit: 'Solars' },
  { id: 'level', label: 'Level', unit: 'Lv' },
  { id: 'fame', label: 'Fame', unit: 'Fame' },
  { id: 'floor', label: 'Floor', unit: 'Floor' },
  { id: 'wins', label: 'PvP Wins', unit: 'Wins' },
];

export function LeaderboardView({
  state,
  initialRows,
  boards,
  onBack,
  onOpenPlayer,
}: LeaderboardViewProps) {
  const boardTabs = boards && boards.length > 0 ? boards : DEFAULT_BOARDS;
  const [activeBoard, setActiveBoard] = useState<string>('wealth');
  const [rows, setRows] = useState<LeaderboardEntry[]>(initialRows);
  const [youRow, setYouRow] = useState<LeaderboardEntry | null>(null);
  const [loading, setLoading] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const [searchMatches, setSearchMatches] = useState<LeaderboardEntry[]>([]);
  const [lookupFallback, setLookupFallback] = useState<LookupAccountResult | null>(null);

  useEffect(() => {
    if (activeBoard === 'wealth' && initialRows.length > 0 && rows.length === 0) {
      setRows(initialRows);
    }
  }, [activeBoard, initialRows, rows.length]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchBotLeaderboard(state.settings.botApiUrl, activeBoard, 25)
      .then(async (res) => {
        if (!active) return;
        setRows(res.rows);
        setYouRow(res.you);
        const hydrated = await hydrateLeaderboardAvatars(
          state.settings.botApiUrl,
          res.rows,
          15
        ).catch(() => res.rows);
        if (active) setRows(hydrated);
      })
      .catch(() => {
        if (!active) return;
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeBoard, state.settings.botApiUrl, state.signedIn]);

  const handleSearchPlayers = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      setSearchSubmitted(false);
      setSearchMatches([]);
      setLookupFallback(null);
      return;
    }
    try {
      setSearching(true);
      setSearchSubmitted(true);
      const res = await searchBotPlayers(state.settings.botApiUrl, q);
      setSearchMatches(res.matches);
      setLookupFallback(res.lookupMatch);
    } finally {
      setSearching(false);
    }
  };

  const clearSearch = () => {
    setSearchInput('');
    setSearchSubmitted(false);
    setSearchMatches([]);
    setLookupFallback(null);
  };

  const currentBoardMeta = boardTabs.find((b) => b.id === activeBoard) ?? boardTabs[0];
  const topThree = rows.slice(0, 3);
  const remainingRows = rows.slice(3);
  const topScore = rows[0]?.score || 1;

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-bold text-[var(--ink)] cursor-pointer transition-colors shrink-0"
          >
            <GoldIcon name="back" className="w-4 h-4 text-[var(--gold-ink)]" />
            Back
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Leaderboard</h1>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Tap any player to inspect their banner &amp; mini-profile
            </p>
          </div>
        </div>

        <div className="flex flex-wrap p-1 rounded-full bg-white/[0.05] gap-1" role="tablist">
          {boardTabs.map((b) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={activeBoard === b.id}
              onClick={() => setActiveBoard(b.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer whitespace-nowrap ${
                activeBoard === b.id ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Player Search Bar */}
      <form onSubmit={handleSearchPlayers} className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <GoldIcon
            name="search"
            className="w-4 h-4 text-[var(--muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <label htmlFor="player-search-input" className="sr-only">
            Search players by name
          </label>
          <input
            id="player-search-input"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search player name or @username..."
            className="w-full pl-11 pr-4 py-2.5 rounded-full bg-[#0a0908] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] border border-white/[0.08]"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="btn-gold px-5 py-2.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
        {searchSubmitted && (
          <button
            type="button"
            onClick={clearSearch}
            className="px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            Clear
          </button>
        )}
      </form>

      {/* Player Search Results */}
      {searchSubmitted && (
        <section aria-label="Player search results" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <span className="font-bold uppercase tracking-wider text-[var(--gold-ink)]">
              Search Results
            </span>
            <span>
              {searching
                ? 'Scanning leaderboards...'
                : `${searchMatches.length + (searchMatches.length === 0 && lookupFallback ? 1 : 0)} found`}
            </span>
          </div>

          {!searching && searchMatches.length === 0 && !lookupFallback ? (
            <p className="py-6 px-4 text-center text-xs text-[var(--muted)] rounded-2xl bg-[#0a0908]">
              No hunter matched &ldquo;{searchInput.trim()}&rdquo;. Check spelling or try their exact display name.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {searchMatches.map((m) => (
                <button
                  key={`match_${m.uid}`}
                  type="button"
                  onClick={() => onOpenPlayer(m.uid)}
                  className="rounded-2xl bg-[#0a0908] hover:bg-[#14120f] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <span
                    className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0"
                    style={{
                      background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), ${m.accent} 45%, #0b0a09 135%)`,
                      border: '1.5px solid rgba(221, 174, 60, 0.5)',
                    }}
                  >
                    <PlayerAvatarImg src={m.avatarUrl} name={m.name} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm truncate">{m.name}</div>
                    <div className="text-xs text-[var(--muted)] truncate">
                      Lv {m.level}
                      {m.rankTitle ? ` · ${m.rankTitle}` : ''}
                    </div>
                  </div>
                  <GoldIcon name="chev" className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
                </button>
              ))}

              {searchMatches.length === 0 && lookupFallback && (
                <button
                  type="button"
                  onClick={() => onOpenPlayer('', lookupFallback)}
                  className="rounded-2xl bg-[#0a0908] hover:bg-[#14120f] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <span
                    className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0"
                    style={{
                      background:
                        'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), #DDAE3C 45%, #0b0a09 135%)',
                    }}
                  >
                    <PlayerAvatarImg src={lookupFallback.avatarUrl} name={lookupFallback.name} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm truncate">{lookupFallback.name}</div>
                    <div className="text-xs text-[var(--muted)] truncate">
                      {lookupFallback.username ? `@${lookupFallback.username}` : 'Registered Hunter'}
                      {lookupFallback.level != null ? ` · Lv ${lookupFallback.level}` : ''}
                    </div>
                  </div>
                  <GoldIcon name="chev" className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {loading && rows.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-[#0a0908] animate-pulse" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-[var(--muted)] rounded-3xl bg-[#0a0908]">
          No leaderboard entries available for this board right now.
        </p>
      ) : (
        <>
          {/* Compact Top 1, 2, 3 Spotlight Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {topThree.map((entry, idx) => {
              const rank = entry.position || idx + 1;
              const ringColor = rank === 1 ? '#DDAE3C' : rank === 2 ? '#8A93A3' : '#B86A35';
              const clickable = !entry.uid.startsWith('row_');
              return (
                <button
                  key={entry.uid}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && onOpenPlayer(entry.uid)}
                  className="rounded-2xl bg-[#0a0908] hover:bg-[#13110e] px-4 py-3.5 flex items-center gap-3.5 text-left cursor-pointer transition-colors"
                  style={{
                    background:
                      rank === 1
                        ? 'radial-gradient(circle at 0% 50%, rgba(221, 174, 60, 0.14), #0a0908 75%)'
                        : '#0a0908',
                  }}
                >
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-[11px] text-[#17110A] shrink-0 tabular-nums"
                    style={{
                      background:
                        rank === 1
                          ? 'linear-gradient(180deg, #F7DE86, #B3821C)'
                          : rank === 2
                            ? 'linear-gradient(180deg, #F4F6FA, #8A93A3)'
                            : 'linear-gradient(180deg, #F0B27A, #9A5520)',
                    }}
                  >
                    {rank}
                  </span>

                  <span
                    className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-sm text-[#0b0a09] shrink-0"
                    style={{
                      background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.65), ${entry.accent} 45%, #0b0a09 135%)`,
                      border: `2px solid ${ringColor}`,
                    }}
                  >
                    <PlayerAvatarImg src={entry.avatarUrl} name={entry.name} />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-sm truncate">{entry.name}</span>
                    <span className="block text-xs text-[var(--muted)] truncate">
                      Lv {entry.level}
                      {entry.rankTitle ? ` · ${entry.rankTitle}` : ''}
                    </span>
                  </span>

                  <span className="text-right shrink-0 tabular-nums">
                    <span className="block font-extrabold text-sm text-[var(--gold-ink)]">
                      {entry.score.toLocaleString('en-US')}
                    </span>
                    <span className="block text-[11px] text-[var(--muted)]">
                      {currentBoardMeta.unit}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Remaining Ranked Rows */}
          <div className="space-y-2">
            {remainingRows.map((u, idx) => {
              const rank = u.position || idx + 4;
              const pct = Math.max(8, Math.round((u.score / Math.max(1, topScore)) * 100));
              const clickable = !u.uid.startsWith('row_');
              return (
                <button
                  key={u.uid}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && onOpenPlayer(u.uid)}
                  className="w-full rounded-2xl bg-[#0a0908] hover:bg-[#13110e] flex items-center gap-4 py-3 px-4 text-left cursor-pointer transition-colors"
                >
                  <span className="w-8 text-center font-extrabold text-sm tabular-nums text-[var(--gold-ink)]">
                    #{rank}
                  </span>
                  <span
                    className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center font-extrabold text-xs text-[#0b0a09] shrink-0"
                    style={{
                      background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.6), ${u.accent} 45%, #0b0a09 135%)`,
                    }}
                  >
                    <PlayerAvatarImg src={u.avatarUrl} name={u.name} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-sm truncate">{u.name}</span>
                    <span className="block text-xs text-[var(--muted)] tabular-nums truncate">
                      Lv {u.level}
                      {u.rankTitle ? ` · ${u.rankTitle}` : ''}
                    </span>
                  </span>
                  <span className="w-28 sm:w-44 text-right shrink-0">
                    <span className="block font-bold text-sm tabular-nums text-[var(--gold-ink)]">
                      {u.score.toLocaleString('en-US')}
                    </span>
                    <span className="block h-1.5 rounded-full bg-white/[0.08] mt-1.5 overflow-hidden">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${pct}%`, background: 'var(--gold-grad)' }}
                      />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Signed-in user standing from server `you` */}
      {state.signedIn && youRow && (
        <button
          type="button"
          onClick={() => !youRow.uid.startsWith('row_') && onOpenPlayer(youRow.uid)}
          className="w-full py-3.5 px-4 rounded-2xl bg-[#12100c] hover:bg-[#1a1711] ring-1 ring-[var(--gold2)]/45 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-3.5">
            <span className="font-extrabold text-base text-[var(--gold-ink)] tabular-nums">
              #{youRow.position}
            </span>
            <span>
              <span className="block font-bold text-sm sm:text-base">{youRow.name} (You)</span>
              <span className="block text-xs text-[var(--muted)] tabular-nums">
                Lv {youRow.level}
                {youRow.rankTitle ? ` · ${youRow.rankTitle}` : ''}
              </span>
            </span>
          </span>
          <span className="font-extrabold text-base text-[var(--gold-ink)] tabular-nums">
            {youRow.score.toLocaleString('en-US')} {currentBoardMeta.unit}
          </span>
        </button>
      )}
    </div>
  );
}

