import React, { useEffect, useRef, useState } from 'react';
import type { OnlineEmote } from '../engine/emotes';
import {
  EMOTE_SEARCH_TAGS,
  fetchOnlineEmotes,
  QUICK_UNICODE_EMOJIS,
} from '../services/emoteApi';
import { GoldIcon } from './Icons';

interface DiscordEmotePickerProps {
  open: boolean;
  onClose: () => void;
  onSelectEmote: (emote: OnlineEmote, keepOpen?: boolean) => void;
  onSelectUnicode: (emoji: string, keepOpen?: boolean) => void;
}

export function DiscordEmotePicker({
  open,
  onClose,
  onSelectEmote,
  onSelectUnicode,
}: DiscordEmotePickerProps) {
  const [query, setQuery] = useState('');
  const [emotes, setEmotes] = useState<OnlineEmote[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<OnlineEmote | null>(null);
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const [retryTick, setRetryTick] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('[data-emote-trigger="true"]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose, open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const delay = query.trim() ? 220 : 0;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchOnlineEmotes(query, controller.signal)
        .then((list) => {
          setEmotes(list);
          setFailedIds(new Set());
          setHovered(list[0] ?? null);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          setError(err instanceof Error ? err.message : 'Unable to search emotes.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, delay);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query, retryTick]);

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Online emote picker"
      className="absolute bottom-full right-0 left-0 sm:left-auto sm:w-[400px] mb-2 z-40 rounded-xl bg-[#070709] border border-white/[0.12] shadow-[0_22px_60px_rgba(0,0,0,0.92)] overflow-hidden flex flex-col"
    >
      {/* Search Header */}
      <div className="p-2.5 border-b border-white/[0.07] bg-[#040406] space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <GoldIcon
              name="search"
              className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search online emotes (cat, anime, gg...)"
              aria-label="Search online emotes"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#0d0d11] border border-white/[0.08] focus:border-[var(--gold1)]/50 focus:outline-none text-xs text-white placeholder:text-white/35"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear emote search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/45 hover:text-white cursor-pointer"
              >
                <GoldIcon name="close" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emote picker"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white/45 hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
          >
            <GoldIcon name="close" className="w-4 h-4" />
          </button>
        </div>

        {/* Category Quick Filters */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {EMOTE_SEARCH_TAGS.map((tag) => {
            const active = query.trim().toLowerCase() === tag.id;
            return (
              <button
                key={tag.label}
                type="button"
                onClick={() => setQuery(tag.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-white/[0.14] text-white'
                    : 'text-white/50 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {tag.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Unicode Row */}
      <div className="px-2 py-1.5 border-b border-white/[0.06] bg-[#050507] grid grid-cols-12 gap-0.5">
        {QUICK_UNICODE_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={(e) => onSelectUnicode(emoji, e.shiftKey)}
            aria-label={`Insert ${emoji}`}
            className="h-8 rounded-md flex items-center justify-center text-base hover:bg-white/[0.08] cursor-pointer transition-transform active:scale-90"
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Online Emote Grid */}
      <div className="h-[220px] sm:h-[248px] overflow-y-auto p-2 bg-[#050507]">
        {loading && emotes.length === 0 ? (
          <div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: 18 }).map((_, i) => (
              <div
                key={i}
                className="aspect-square rounded-lg bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-2">
            <p className="text-xs text-[var(--bad)]">{error}</p>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="px-3 py-1 rounded-md bg-white/[0.07] text-xs text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : emotes.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-white/45 px-4 text-center">
            No online emotes matched &ldquo;{query}&rdquo;. Try cat, peepo, gg, or anime.
          </div>
        ) : (
          <div className="grid grid-cols-6 sm:grid-cols-7 gap-1">
            {emotes.map((emote) => {
              const key = `${emote.provider}:${emote.id}`;
              const broken = failedIds.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  title={`:${emote.name}: (${emote.provider.toUpperCase()})`}
                  aria-label={`Insert emote ${emote.name}`}
                  onMouseEnter={() => setHovered(emote)}
                  onFocus={() => setHovered(emote)}
                  onClick={(e) => onSelectEmote(emote, e.shiftKey)}
                  className="aspect-square rounded-lg flex items-center justify-center p-1.5 hover:bg-white/[0.09] focus:bg-white/[0.09] cursor-pointer transition-colors"
                >
                  {broken ? (
                    <span className="text-[10px] font-mono text-white/50 truncate">
                      :{emote.name}:
                    </span>
                  ) : (
                    <img
                      src={emote.url}
                      alt={emote.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={() =>
                        setFailedIds((prev) => new Set(prev).add(key))
                      }
                      className="w-8 h-8 object-contain select-none"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Discord-style Inspector Footer */}
      <div className="px-3 py-2 border-t border-white/[0.07] bg-[#040406] flex items-center justify-between gap-2 min-h-[38px]">
        {hovered ? (
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={hovered.url}
              alt=""
              referrerPolicy="no-referrer"
              className="w-5 h-5 object-contain shrink-0"
            />
            <span className="text-xs font-semibold text-white truncate font-mono">
              :{hovered.name}:
            </span>
            <span className="text-[10px] uppercase tracking-wider text-white/35 shrink-0">
              {hovered.provider}
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-white/40">
            Pick an emote or Shift+click for multiple
          </span>
        )}
        <span className="text-[10px] text-white/30 shrink-0 hidden sm:inline">
          Shift+click stays open
        </span>
      </div>
    </div>
  );
}
