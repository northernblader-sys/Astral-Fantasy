import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ShopEntry } from '../data/botData';
import {
  checkShopPurchaseEligibility,
  filterShopItems,
  type PlayerState,
} from '../engine/gameRules';
import { GoldIcon, ShopHeroBackdrop, ShopItemArtwork } from './Icons';

interface ShopViewProps {
  state: PlayerState;
  items: ShopEntry[];
  loading: boolean;
  onRefresh: () => void;
  onBuyItem: (item: ShopEntry) => Promise<void>;
  onRequireLogin: () => void;
  onOpenPremium?: () => void;
  onBack: () => void;
}

const RARITY_FILTERS = ['all', 'mythic', 'legendary', 'epic', 'rare', 'uncommon', 'common'] as const;

export function ShopView({
  state,
  items,
  loading,
  onRefresh,
  onBuyItem,
  onRequireLogin,
  onOpenPremium,
  onBack,
}: ShopViewProps) {
  const [shelfKey, setShelfKey] = useState<string>('all');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<ShopEntry | null>(null);
  const [buyingIds, setBuyingIds] = useState<Set<string>>(() => new Set());
  const dialogRef = useRef<HTMLDialogElement>(null);

  const shelves = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const item of items) {
      const existing = map.get(item.shelfKey);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.shelfKey, { key: item.shelfKey, label: item.shelfLabel, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [items]);

  const filteredItems = useMemo(
    () => filterShopItems(items, shelfKey, rarityFilter, searchQuery),
    [items, shelfKey, rarityFilter, searchQuery]
  );

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (selectedItem) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [selectedItem]);

  const handleBuy = async (item: ShopEntry) => {
    if (!state.signedIn) {
      setSelectedItem(null);
      onRequireLogin();
      return;
    }
    if (buyingIds.has(item.id)) return;
    setBuyingIds((prev) => new Set(prev).add(item.id));
    try {
      await onBuyItem(item);
      setSelectedItem(null);
    } finally {
      setBuyingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const totalOwnedCount = state.inventory.reduce((acc, s) => acc + s.qty, 0);

  return (
    <div className="space-y-5 pb-6">
      {/* Engraved Full-Bleed Shop Hero */}
      <section
        aria-label="Game Shop"
        className="relative w-full overflow-hidden pt-5 sm:pt-7 pb-7 sm:pb-9 min-h-[210px] sm:min-h-[250px] flex flex-col justify-between"
      >
        <ShopHeroBackdrop />

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 flex-1 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-bold text-white cursor-pointer transition-colors shrink-0"
            >
              <GoldIcon name="back" className="w-4 h-4 text-[var(--gold1)]" />
              Back
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              {onOpenPremium && (
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="btn-outline-gold px-3.5 py-1.5 text-xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap bg-black/45 backdrop-blur-md"
                >
                  <GoldIcon name="crown" className="w-3.5 h-3.5" />
                  Premium Plans
                </button>
              )}
              {state.signedIn ? (
                <div className="inline-flex items-center gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap shrink-0">
                  <span className="text-[var(--gold1)] inline-flex items-center gap-1.5">
                    <GoldIcon name="gem" className="w-3.5 h-3.5" />
                    {state.gems.toLocaleString('en-US')} Gems
                  </span>
                  <span className="text-white/40" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-white inline-flex items-center gap-1.5">
                    <GoldIcon name="coin" className="w-3.5 h-3.5 text-[var(--gold1)]" />
                    {state.solars.toLocaleString('en-US')} Solars
                  </span>
                  <span className="text-white/40 hidden sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-white/75 hidden sm:inline">Bag ({totalOwnedCount})</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="btn-gold px-4 py-1.5 text-xs cursor-pointer whitespace-nowrap"
                >
                  Sign in to buy
                </button>
              )}
            </div>
          </div>

          <div className="max-w-lg space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--gold1)]">
              Armory, Potions &amp; Relics
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.9)]">
              Game Shop
            </h1>
            <p className="text-xs sm:text-sm text-white/80 tabular-nums drop-shadow-[0_1px_10px_rgba(0,0,0,0.85)]">
              {items.length > 0
                ? `${items.length} live items across ${shelves.length} shelves`
                : 'Live catalog from Astral Bot'}
            </p>
          </div>
        </div>
      </section>

      {/* Search & Shelf Tabs */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <label htmlFor="shop-search" className="sr-only">
              Search shop items
            </label>
              <input
                id="shop-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search weapons, armor, potions, relics, tools..."
                className="w-full px-4 py-2.5 rounded-full bg-[var(--card)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] border border-[var(--border-soft)]"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <label htmlFor="shop-rarity-select" className="sr-only">
                Filter by rarity
              </label>
              <select
                id="shop-rarity-select"
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value)}
                className="px-3.5 py-2 rounded-full bg-[var(--card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] capitalize cursor-pointer"
              >
                {RARITY_FILTERS.map((r) => (
                  <option key={r} value={r} className="capitalize">
                    {r === 'all' ? 'All Rarities' : r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Shop shelves">
            <button
              type="button"
              aria-pressed={shelfKey === 'all'}
              onClick={() => setShelfKey('all')}
              className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                shelfKey === 'all'
                  ? 'gold-fill'
                  : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--border-soft)]'
              }`}
            >
              All ({items.length})
            </button>
            {shelves.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={shelfKey === s.key}
                onClick={() => setShelfKey(s.key)}
                className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  shelfKey === s.key
                    ? 'gold-fill'
                    : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--border-soft)]'
                }`}
              >
                {s.label} ({s.count})
              </button>
            ))}
          </div>
        </div>

      {/* Loading / Empty / Full Live Grid */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-64 rounded-3xl bg-[var(--card)] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
          <p className="text-sm font-semibold text-[var(--ink)]">
            Unable to load shop items right now.
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
          <p className="text-sm text-[var(--muted)]">
            No items match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setShelfKey('all');
              setRarityFilter('all');
              setSearchQuery('');
            }}
            className="btn-outline-gold px-4 py-2 text-xs cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredItems.map((item, idx) => {
            const ownedQty = state.inventory.find((s) => s.id === item.id)?.qty ?? 0;
            const eligibility = checkShopPurchaseEligibility(item, state);
            const isBuying = buyingIds.has(item.id);

            return (
              <div
                key={item.id}
                className="rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 relative overflow-hidden transition-transform hover:-translate-y-0.5 border border-white/[0.06]"
                style={{
                  background: `radial-gradient(circle at 50% 18%, ${item.colors[0]}26 0%, transparent 72%)`,
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className="text-left space-y-3 cursor-pointer flex-1 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2 min-h-[20px] w-full">
                    <span className="text-[11px] font-semibold capitalize text-[var(--muted)]">
                      {item.rarity} · {item.shelfLabel}
                    </span>
                    {ownedQty > 0 && (
                      <span className="text-[11px] font-bold text-[var(--gold-ink)] tabular-nums">
                        ×{ownedQty}
                      </span>
                    )}
                  </div>

                  <div className="py-1.5 flex items-center justify-center w-full">
                    <ShopItemArtwork
                      item={item}
                      bare
                      eager={idx < 12}
                      className="w-20 h-20 sm:w-24 sm:h-24"
                    />
                  </div>

                  <div className="w-full">
                    <h2 className="font-bold text-sm sm:text-base leading-snug line-clamp-1">
                      {item.name}
                    </h2>
                    <p className="text-xs text-[var(--muted)] mt-1 line-clamp-2">{item.desc}</p>
                  </div>
                </button>

                <div className="pt-2 flex items-center justify-between gap-2">
                  <div className="tabular-nums min-w-0">
                    <div className="text-sm font-extrabold text-[var(--gold-ink)] truncate">
                      {item.price.toLocaleString('en-US')}{' '}
                      {eligibility.currencyLabel}
                    </div>
                    {eligibility.reason ? (
                      <div className="text-[10px] text-[var(--bad)] font-semibold truncate">
                        {eligibility.reason}
                      </div>
                    ) : item.levelReq > 1 ? (
                      <div className="text-[10px] text-[var(--muted)]">Lv {item.levelReq}+</div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBuy(item)}
                    disabled={isBuying || !eligibility.canBuy}
                    title={eligibility.reason}
                    className="btn-gold px-3.5 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {eligibility.levelLocked
                      ? `Lv ${item.levelReq}`
                      : eligibility.insufficientFunds
                        ? `Low ${eligibility.currencyLabel}`
                        : isBuying
                          ? '...'
                          : 'Buy'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Item Detail Modal */}
      <dialog
        ref={dialogRef}
        className="gold-dialog"
        onClick={(e) => {
          if (e.target === dialogRef.current) setSelectedItem(null);
        }}
        onCancel={(e) => {
          e.preventDefault();
          setSelectedItem(null);
        }}
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                  {selectedItem.rarity} · {selectedItem.type}
                  {selectedItem.slot ? ` · ${selectedItem.slot} slot` : ''}
                </div>
                <h3 className="text-xl font-extrabold mt-0.5">{selectedItem.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Close item details"
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
              >
                <GoldIcon name="close" className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center py-2">
              <ShopItemArtwork item={selectedItem} bare eager className="w-28 h-28" />
            </div>

            <p className="text-sm text-[#D6CEC0] leading-relaxed">{selectedItem.desc}</p>

            {selectedItem.statBonuses &&
              Object.values(selectedItem.statBonuses).some((v) => Number(v) !== 0) && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 tabular-nums">
                  {Object.entries(selectedItem.statBonuses)
                    .filter(([, v]) => Number(v) !== 0)
                    .map(([k, v]) => (
                      <div key={k} className="rounded-xl bg-white/[0.04] py-2 px-2.5 text-center">
                        <div className="text-[10px] uppercase text-[var(--muted)]">{k}</div>
                        <div className="text-sm font-extrabold text-[var(--gold-ink)]">
                          {Number(v) > 0 ? `+${v}` : v}
                        </div>
                      </div>
                    ))}
                </div>
              )}

            <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-2 border-t border-white/[0.08] tabular-nums">
              <span>
                Price:{' '}
                <strong className="text-[var(--gold-ink)]">
                  {selectedItem.price.toLocaleString('en-US')}{' '}
                  {selectedItem.currency === 'gems' ? 'Gems' : 'Solars'}
                </strong>
              </span>
              {selectedItem.sellPrice != null && (
                <span>Sells for {selectedItem.sellPrice.toLocaleString('en-US')} Solars</span>
              )}
            </div>

            {(() => {
              const eligibility = checkShopPurchaseEligibility(selectedItem, state);
              const isBuying = buyingIds.has(selectedItem.id);
              return (
                <button
                  type="button"
                  disabled={isBuying || !eligibility.canBuy}
                  onClick={() => handleBuy(selectedItem)}
                  className="btn-gold w-full py-2.5 text-sm cursor-pointer"
                >
                  {!state.signedIn
                    ? 'Sign in to buy'
                    : eligibility.reason
                      ? eligibility.reason
                      : isBuying
                        ? 'Purchasing...'
                        : `Buy for ${selectedItem.price.toLocaleString('en-US')} ${eligibility.currencyLabel}`}
                </button>
              );
            })()}
          </div>
        )}
      </dialog>
      </div>
    </div>
  );
}
