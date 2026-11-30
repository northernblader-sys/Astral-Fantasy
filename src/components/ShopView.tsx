import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ShopEntry } from '../data/botData';
import { filterShopItems, type PlayerState } from '../engine/gameRules';
import { GoldIcon, ShopItemArtwork } from './Icons';

interface ShopViewProps {
  state: PlayerState;
  items: ShopEntry[];
  loading: boolean;
  onRefresh: () => void;
  onBuyItem: (item: ShopEntry) => Promise<void>;
  onRequireLogin: () => void;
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
  onBack,
}: ShopViewProps) {
  const [shelfKey, setShelfKey] = useState<string>('all');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<ShopEntry | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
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
    try {
      setBuyingId(item.id);
      await onBuyItem(item);
      setSelectedItem(null);
    } finally {
      setBuyingId(null);
    }
  };

  const totalOwnedCount = state.inventory.reduce((acc, s) => acc + s.qty, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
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
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Game Shop</h1>
            <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
              {items.length > 0
                ? `${items.length} live items across ${shelves.length} shelves`
                : 'Live catalog from Astral Bot'}
            </p>
          </div>
        </div>

        {state.signedIn ? (
          <div className="flex flex-wrap items-center gap-4 text-sm font-bold tabular-nums">
            <span className="text-[var(--gold-ink)] inline-flex items-center gap-1.5">
              <GoldIcon name="gem" className="w-4 h-4" />
              {state.gems.toLocaleString('en-US')} Gems
            </span>
            <span className="text-[var(--muted)]" aria-hidden="true">
              ·
            </span>
            <span className="text-[var(--ink)] inline-flex items-center gap-1.5">
              <GoldIcon name="coin" className="w-4 h-4 text-[var(--gold-ink)]" />
              {state.solars.toLocaleString('en-US')} Solars
            </span>
            <span className="text-[var(--muted)]" aria-hidden="true">
              ·
            </span>
            <span className="text-[var(--muted)]">Bag ({totalOwnedCount})</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequireLogin}
            className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
          >
            Sign in to buy
          </button>
        )}
      </div>

      {/* Search & Shelf Tabs */}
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
              className="w-full px-4 py-2.5 rounded-full bg-[#0a0908] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] border border-white/[0.08]"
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
              className="px-3.5 py-2 rounded-full bg-[#0a0908] border border-white/[0.08] text-xs font-bold text-[var(--ink)] capitalize cursor-pointer"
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
                : 'bg-[#0a0908] text-[var(--muted)] hover:text-[var(--ink)]'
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
                  : 'bg-[#0a0908] text-[var(--muted)] hover:text-[var(--ink)]'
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
            <div key={idx} className="h-64 rounded-3xl bg-[#0a0908] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-3xl bg-[#0a0908] space-y-3">
          <p className="text-sm font-semibold text-[var(--ink)]">
            Unable to load shop items from the Bot Server right now.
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
        <p className="py-12 text-center text-sm text-[var(--muted)] rounded-3xl bg-[#0a0908]">
          No items match your current filter.
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredItems.map((item) => {
            const ownedQty = state.inventory.find((s) => s.id === item.id)?.qty ?? 0;
            const levelLocked = state.signedIn && state.level < item.levelReq;
            const canAfford =
              !state.signedIn ||
              (item.currency === 'gems' ? state.gems >= item.price : state.solars >= item.price);

            return (
              <div
                key={item.id}
                className="rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 relative overflow-hidden transition-transform hover:-translate-y-0.5"
                style={{
                  background: `radial-gradient(circle at 50% 0%, ${item.colors[0]}28 0%, #0a0908 68%)`,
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
                    <ShopItemArtwork item={item} className="w-20 h-20 sm:w-24 sm:h-24" />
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
                      {item.currency === 'gems' ? 'Gems' : 'Solars'}
                    </div>
                    {item.levelReq > 1 && (
                      <div className="text-[10px] text-[var(--muted)]">Lv {item.levelReq}+</div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBuy(item)}
                    disabled={buyingId === item.id || levelLocked || (state.signedIn && !canAfford)}
                    className="btn-gold px-3.5 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {levelLocked
                      ? `Lv ${item.levelReq}`
                      : buyingId === item.id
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
              <ShopItemArtwork item={selectedItem} className="w-28 h-28" />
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

            <button
              type="button"
              disabled={buyingId === selectedItem.id}
              onClick={() => handleBuy(selectedItem)}
              className="btn-gold w-full py-2.5 text-sm cursor-pointer"
            >
              {!state.signedIn
                ? 'Sign in to buy'
                : buyingId === selectedItem.id
                  ? 'Purchasing...'
                  : `Buy for ${selectedItem.price.toLocaleString('en-US')} ${
                      selectedItem.currency === 'gems' ? 'Gems' : 'Solars'
                    }`}
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
