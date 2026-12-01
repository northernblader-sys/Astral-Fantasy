import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BANNER_PRESETS,
  PFP_PRESETS,
  RARITY_COLORS,
  type BotMetaInfo,
  type ShopEntry,
} from '../data/botData';
import {
  getEffectivePlayerCosmetics,
  isPlayerInTopTen,
  resolvePlayerAccessTier,
  type PlayerCosmetics,
  type ProfileThemeId,
} from '../data/goldStylePack';
import {
  ARMOR_SET_SLOTS,
  canDropItemOnSlot,
  computeEquipStatDelta,
  isSafeImageUrl,
  normalizeEquipSlot,
  resolveInventoryStackWithCatalog,
  sumEquippedStatBonuses,
  type DisplayTheme,
  type InventoryStack,
  type PlayerSettings,
  type PlayerState,
} from '../engine/gameRules';
import { GoldProfileCard } from './GoldElements';
import { GoldIcon, PlayerAvatarImg, ShopItemArtwork } from './Icons';
import { LoginView } from './LoginView';
import { StyleStudio } from './StyleStudio';

export type ProfileSubTab = 'overview' | 'style' | 'settings';
type InventoryFilter = 'all' | 'armor' | 'weapons' | 'consumables';

interface ProfileViewProps {
  state: PlayerState;
  meta?: BotMetaInfo;
  rankings?: Record<string, { position: number; of: number }>;
  shopItems?: ShopEntry[];
  playerStyles: Record<string, PlayerCosmetics>;
  subTab: ProfileSubTab;
  onChangeSubTab: (tab: ProfileSubTab) => void;
  onPreviewThemeChange?: (theme: ProfileThemeId | null) => void;
  onSyncBot: () => Promise<void>;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onSaveProfileText: (patch: { name?: string; bio?: string }) => Promise<void>;
  onUpdateMedia: (kind: 'pfp' | 'banner', value: string | null) => Promise<void>;
  onSaveCosmetics: (next: PlayerCosmetics) => Promise<void>;
  onResetCosmetics: () => Promise<void>;
  onOpenPremium: () => void;
  onOpenShop?: () => void;
  onEquipItem: (stack: InventoryStack, slotOverride?: string) => Promise<void>;
  onUnequipSlot: (slot: string) => Promise<void>;
  onUseItem: (stack: InventoryStack) => Promise<void>;
  onLogout: () => Promise<void>;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const SLOT_META: Record<string, { label: string; icon: 'shield' | 'crown' | 'sparkle' | 'swords' | 'gem' | 'sliders' }> = {
  helmet: { label: 'Helmet', icon: 'crown' },
  chestplate: { label: 'Chestplate', icon: 'shield' },
  boots: { label: 'Boots', icon: 'sparkle' },
  weapon: { label: 'Weapon', icon: 'swords' },
  offhand: { label: 'Offhand', icon: 'gem' },
  tool: { label: 'Tool', icon: 'sliders' },
  armor: { label: 'Armor', icon: 'shield' },
  relic: { label: 'Relic', icon: 'gem' },
};

export function ProfileView({
  state,
  meta,
  rankings,
  shopItems = [],
  playerStyles,
  subTab,
  onChangeSubTab,
  onPreviewThemeChange,
  onSyncBot,
  onUpdateSettings,
  onSaveProfileText,
  onUpdateMedia,
  onSaveCosmetics,
  onResetCosmetics,
  onOpenPremium,
  onOpenShop,
  onEquipItem,
  onUnequipSlot,
  onUseItem,
  onLogout,
  onBack,
  onToast,
}: ProfileViewProps) {
  const [nameDraft, setNameDraft] = useState(state.settings.name);
  const [bioDraft, setBioDraft] = useState(state.settings.bio);
  const [pfpDraft, setPfpDraft] = useState('');
  const [bannerDraft, setBannerDraft] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set());
  const [invFilter, setInvFilter] = useState<InventoryFilter>('all');
  const [slotFilter, setSlotFilter] = useState<string | null>(null);
  const [pickerSlot, setPickerSlot] = useState<string | null>(null);
  const slotPickerDialogRef = useRef<HTMLDialogElement>(null);
  const [draggingBagItem, setDraggingBagItem] = useState<InventoryStack | null>(null);
  const [draggingEquippedSlot, setDraggingEquippedSlot] = useState<string | null>(null);
  const [hoveredDropSlot, setHoveredDropSlot] = useState<string | null>(null);
  const [hoveredBagDrop, setHoveredBagDrop] = useState(false);

  const enrichedInventory = useMemo(
    () => state.inventory.map((st) => resolveInventoryStackWithCatalog(st, shopItems)),
    [state.inventory, shopItems]
  );

  const armorSlotKeys = useMemo(() => {
    const keys: string[] = [...ARMOR_SET_SLOTS];
    for (const [k, v] of Object.entries(state.equippedGear)) {
      if (v && !keys.includes(k)) keys.push(k);
    }
    return keys;
  }, [state.equippedGear]);

  const setBonusTotals = useMemo(
    () => sumEquippedStatBonuses(state.equippedGear),
    [state.equippedGear]
  );

  useEffect(() => {
    setNameDraft(state.settings.name);
    setBioDraft(state.settings.bio);
  }, [state.settings.name, state.settings.bio]);

  useEffect(() => {
    const dlg = slotPickerDialogRef.current;
    if (!dlg) return;
    if (pickerSlot) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [pickerSlot]);

  if (!state.signedIn) {
    return (
      <LoginView
        botApiUrl={state.settings.botApiUrl}
        meta={meta}
        initialNeedsRegistration={state.needsRegistration}
        onAuthComplete={onSyncBot}
        onCancel={onBack}
        onToast={onToast}
      />
    );
  }

  const handleApplyMediaUrl = async (kind: 'pfp' | 'banner', raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onToast('Enter an image URL or tap Clear.');
      return;
    }
    if (!isSafeImageUrl(trimmed)) {
      onToast('Enter a valid https:// image URL.');
      return;
    }
    try {
      setBusyAction(true);
      await onUpdateMedia(kind, trimmed);
      if (kind === 'pfp') setPfpDraft('');
      else setBannerDraft('');
    } finally {
      setBusyAction(false);
    }
  };

  const handleFilePick = (kind: 'pfp' | 'banner', input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      onToast('Choose a PNG, JPG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 5_000_000) {
      onToast('Image must be smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string' && isSafeImageUrl(reader.result)) {
        try {
          setBusyAction(true);
          await onUpdateMedia(kind, reader.result);
        } finally {
          setBusyAction(false);
        }
      } else {
        onToast('Unable to read image.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSyncAccount = async () => {
    try {
      setBusyAction(true);
      await onSyncBot();
      onToast('Account synced.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleItemAction = async (key: string, fn: () => Promise<void>) => {
    if (busyKeys.has(key)) return;
    setBusyKeys((prev) => new Set(prev).add(key));
    try {
      await fn();
    } finally {
      setBusyKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const xpPct = Math.min(100, Math.round((state.xpIntoLevel / Math.max(1, state.xpForLevel)) * 100));
  const rankEntries = Object.entries(rankings ?? {}).filter(
    (entry): entry is [string, { position: number; of: number }] =>
      Boolean(entry[1] && typeof entry[1].position === 'number')
  );
  const displayName = state.settings.name || 'Hunter';
  const isTopTen = isPlayerInTopTen(rankings);
  const profileAccess = resolvePlayerAccessTier({
    role: state.role,
    isMod: state.isMod,
    isStaff: state.isStaff,
    isAdmin: state.isAdmin,
    isTopTen,
    premiumActive: state.premiumActive,
    level: state.level,
    title: state.rankTitle,
    handle: state.settings.handle,
    name: displayName,
    rankings,
  });
  const hasSavedCosmetics = Boolean(state.uid && playerStyles[state.uid]);
  const activeCosmetics = getEffectivePlayerCosmetics(
    state.uid,
    state.premiumActive,
    playerStyles,
    profileAccess.isOwner
  );

  const topControls = (overBanner: boolean) => (
    <div className="flex items-center justify-between gap-1.5 sm:gap-2.5">
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer transition-colors shrink-0 ${
            overBanner
              ? 'bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white'
              : 'bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-[var(--ink)]'
          }`}
        >
          <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
          <span className="hidden sm:inline">Back</span>
        </button>

        <div
          className={`inline-flex p-0.5 sm:p-1 rounded-full shrink-0 ${
            overBanner
              ? 'bg-black/55 backdrop-blur-md border border-white/15'
              : 'bg-[var(--surface)] border border-[var(--border-soft)]'
          }`}
          role="tablist"
          aria-label="Profile sections"
        >
          {(['overview', 'style', 'settings'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={subTab === t}
              onClick={() => onChangeSubTab(t)}
              className={`px-2.5 sm:px-4 py-1 rounded-full text-[11px] sm:text-xs font-bold capitalize cursor-pointer transition-colors whitespace-nowrap ${
                subTab === t
                  ? 'gold-fill'
                  : overBanner
                    ? 'text-white/80 hover:text-white'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenPremium}
        className={`btn-outline-gold px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
          overBanner ? 'bg-black/45 backdrop-blur-md' : ''
        }`}
      >
        <GoldIcon name="crown" className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{state.premiumActive ? 'Sovereign Pass' : 'Premium Plans'}</span>
        <span className="sm:hidden">{state.premiumActive ? 'Pass' : 'Plans'}</span>
      </button>
    </div>
  );

  return (
    <div className="pb-6">
      {subTab === 'overview' && (
        <div className="space-y-5">
          <GoldProfileCard
            engraved
            name={displayName}
            handle={state.settings.handle}
            level={state.level}
            subtitle={`Lv ${state.level}${state.rankTitle ? ` · ${state.rankTitle}` : ''}`}
            bio={state.settings.bio}
            title={state.rankTitle}
            avatarUrl={state.pfpUrl}
            bannerUrl={state.bannerUrl}
            premiumActive={state.premiumActive}
            role={state.role}
            isMod={state.isMod}
            isStaff={state.isStaff}
            isAdmin={state.isAdmin}
            isTopTen={isTopTen}
            rankings={rankings}
            cosmetics={activeCosmetics}
            hasSavedCosmetics={hasSavedCosmetics}
            headerSlot={topControls(true)}
            stats={[
              { label: 'Solars', value: state.solars.toLocaleString('en-US') },
              { label: 'Gems', value: state.gems.toLocaleString('en-US') },
              { label: 'PvP Record', value: `${state.wins}W / ${state.losses}L` },
            ]}
            actions={
              <>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('style')}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <GoldIcon name="sparkle" className="w-3.5 h-3.5" />
                  Customize Style
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('settings')}
                  className="btn-outline-gold px-4 py-2 text-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <GoldIcon name="sliders" className="w-3.5 h-3.5" />
                  Edit Bio &amp; Media
                </button>
                {!state.premiumActive && !profileAccess.isOwner && (
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold text-[var(--gold-ink)] cursor-pointer transition-colors"
                  >
                    Unlock Gold Styles →
                  </button>
                )}
              </>
            }
          />

          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
            {/* XP + Base Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[var(--card)]/70 backdrop-blur-sm border border-[var(--border-soft)] p-4 space-y-3 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--gold-ink)]">Level {state.level} XP</span>
                <span className="text-[var(--muted)]">
                  {state.xpIntoLevel.toLocaleString('en-US')} /{' '}
                  {state.xpForLevel.toLocaleString('en-US')}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${xpPct}%`, background: 'var(--gold-grad)' }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-1">
                <span>
                  HP {state.hp}/{state.maxHp}
                </span>
                <span>
                  MP {state.mp}/{state.maxMp}
                </span>
                <span>
                  Stamina {state.stamina}/{state.maxStamina}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-4 grid grid-cols-5 gap-2 text-center tabular-nums">
              {(
                [
                  ['STR', state.stats.str],
                  ['AGI', state.stats.agi],
                  ['INT', state.stats.int],
                  ['DEF', state.stats.def],
                  ['LCK', state.stats.lck],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-[var(--surface)] py-2">
                  <div className="text-[10px] font-bold text-[var(--muted)]">{k}</div>
                  <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">{v}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Board Rankings */}
          {rankEntries.length > 0 && (
            <section aria-labelledby="profile-rankings-heading" className="space-y-3">
              <h2
                id="profile-rankings-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Your Rankings
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
                {rankEntries.map(([board, r]) => (
                  <div key={board} className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-3 text-center">
                    <div className="text-[11px] uppercase text-[var(--muted)]">{board}</div>
                    <div className="text-base font-extrabold text-[var(--gold-ink)] mt-0.5">
                      {r?.position != null ? `#${r.position}` : '—'}
                    </div>
                    <div className="text-[10px] text-[var(--muted)]">
                      {r?.of != null ? `of ${r.of}` : 'Unranked'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Interactive Armor Set & Loadout + Live Inventory Drag-and-Drop */}
          <section aria-labelledby="equipped-gear-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="equipped-gear-heading"
                  className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
                >
                  Armor Set &amp; Loadout
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Drag gear from your Inventory or tap any Armor Set slot to compare stat deltas and equip.
                </p>
              </div>
              {Object.keys(setBonusTotals).length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {Object.entries(setBonusTotals).map(([statKey, val]) => (
                    <span
                      key={statKey}
                      className="px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--gold2)]/30 text-[11px] font-bold text-[var(--gold-ink)] uppercase tabular-nums"
                    >
                      +{val} {statKey}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {armorSlotKeys.map((slot) => {
                const eqRaw = state.equippedGear[slot];
                const eq = eqRaw ? resolveInventoryStackWithCatalog(eqRaw, shopItems) : null;
                const unequipKey = `unequip:${slot}`;
                const metaSlot = SLOT_META[slot] ?? { label: slot, icon: 'shield' as const };
                const dragCheck = draggingBagItem
                  ? canDropItemOnSlot(draggingBagItem, slot, shopItems)
                  : null;
                const isCompatibleTarget = Boolean(dragCheck?.allowed);
                const isIncompatibleTarget = Boolean(draggingBagItem && !dragCheck?.allowed);
                const isHoveringThis = hoveredDropSlot === slot;
                const isSelectedSlotFilter = slotFilter === slot;
                const dragDeltas =
                  isCompatibleTarget && draggingBagItem
                    ? computeEquipStatDelta(draggingBagItem, eq).filter((d) => d.delta !== 0).slice(0, 3)
                    : [];

                return (
                  <div
                    key={slot}
                    data-armor-slot={slot}
                    draggable={Boolean(eq)}
                    onDragStart={(e) => {
                      if (!eq) return;
                      setDraggingEquippedSlot(slot);
                      setDraggingBagItem(null);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'unequip', slot }));
                    }}
                    onDragEnd={() => {
                      setDraggingEquippedSlot(null);
                      setHoveredBagDrop(false);
                    }}
                    onDragOver={(e) => {
                      if (draggingBagItem || e.dataTransfer.types.includes('text/plain')) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setHoveredDropSlot(slot);
                    }}
                    onDragLeave={() => {
                      setHoveredDropSlot((prev) => (prev === slot ? null : prev));
                    }}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setHoveredDropSlot(null);
                      let droppedStack = draggingBagItem;
                      if (!droppedStack) {
                        try {
                          const raw = e.dataTransfer.getData('text/plain');
                          const parsed = raw ? JSON.parse(raw) : null;
                          if (parsed?.kind === 'equip' && parsed.key) {
                            droppedStack =
                              enrichedInventory.find(
                                (it, i) => `${it.instanceId ?? it.id}_${i}` === parsed.key || it.id === parsed.id
                              ) ?? null;
                          }
                        } catch {
                          // ignore malformed drag payload
                        }
                      }
                      setDraggingBagItem(null);
                      if (!droppedStack) return;
                      const check = canDropItemOnSlot(droppedStack, slot, shopItems);
                      if (!check.allowed) {
                        const expectedLabel = check.expectedSlot
                          ? SLOT_META[check.expectedSlot]?.label ?? check.expectedSlot
                          : 'another';
                        onToast(`${droppedStack.name} belongs in the ${expectedLabel} slot.`);
                        return;
                      }
                      await handleItemAction(`equip:${droppedStack.instanceId ?? droppedStack.id}`, () =>
                        onEquipItem(droppedStack!, slot)
                      );
                    }}
                    onClick={() => setPickerSlot(slot)}
                    className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isCompatibleTarget
                        ? isHoveringThis
                          ? 'bg-[var(--gold2)]/18 border-dashed border-2 border-[var(--gold1)] scale-[1.01]'
                          : 'bg-[var(--gold2)]/10 border-dashed border-2 border-[var(--gold2)]/70'
                        : isIncompatibleTarget
                          ? 'bg-[var(--card)]/70 border-[var(--border-soft)] opacity-45'
                          : isSelectedSlotFilter || pickerSlot === slot
                            ? 'bg-[var(--card-hover)] border-[var(--gold1)]/75'
                            : 'bg-[var(--card)]/70 border-[var(--border-soft)] hover:border-[var(--gold2)]/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {eq ? (
                        <ShopItemArtwork
                          item={{
                            id: eq.id,
                            name: eq.name,
                            type: eq.type,
                            image: eq.image,
                            colors: RARITY_COLORS[eq.rarity] ?? RARITY_COLORS.common,
                          }}
                          className="w-12 h-12"
                        />
                      ) : (
                        <span
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                            isCompatibleTarget
                              ? 'bg-[var(--gold2)]/20 text-[var(--gold1)]'
                              : 'bg-[var(--surface)] text-[var(--muted)]'
                          }`}
                        >
                          <GoldIcon name={metaSlot.icon} className="w-5 h-5" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                          {metaSlot.label}
                        </div>
                        <div className="font-bold text-sm truncate">
                          {eq
                            ? eq.name
                            : isCompatibleTarget
                              ? 'Drop to Equip'
                              : 'Tap to Equip'}
                        </div>
                        {dragDeltas.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] font-bold uppercase tabular-nums">
                            {dragDeltas.map((d) => (
                              <span
                                key={d.stat}
                                className={d.delta > 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'}
                              >
                                {d.delta > 0 ? `+${d.delta}` : d.delta} {d.stat}
                              </span>
                            ))}
                          </div>
                        ) : eq?.statBonuses ? (
                          <div className="text-[10px] text-[var(--muted)] truncate mt-0.5 uppercase">
                            {Object.entries(eq.statBonuses)
                              .filter(([, v]) => Number(v) > 0)
                              .slice(0, 3)
                              .map(([k, v]) => `+${v} ${k}`)
                              .join(' · ')}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {eq && (
                      <button
                        type="button"
                        disabled={busyKeys.has(unequipKey)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleItemAction(unequipKey, () => onUnequipSlot(slot));
                        }}
                        className="btn-outline-gold px-3 py-1 text-[11px] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {busyKeys.has(unequipKey) ? '...' : 'Unequip'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Live Inventory Bag (Draggable into Armor Set + Drop target to Unequip) */}
          <section
            aria-labelledby="profile-bag-heading"
            onDragOver={(e) => {
              if (draggingEquippedSlot) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setHoveredBagDrop(true);
              }
            }}
            onDragLeave={() => setHoveredBagDrop(false)}
            onDrop={async (e) => {
              e.preventDefault();
              setHoveredBagDrop(false);
              const slotToRemove = draggingEquippedSlot;
              setDraggingEquippedSlot(null);
              if (slotToRemove) {
                await handleItemAction(`unequip:${slotToRemove}`, () => onUnequipSlot(slotToRemove));
              }
            }}
            className={`space-y-3 rounded-2xl transition-colors ${
              draggingEquippedSlot
                ? hoveredBagDrop
                  ? 'p-3 border-2 border-dashed border-[var(--gold1)] bg-[var(--gold2)]/10'
                  : 'p-3 border-2 border-dashed border-[var(--gold2)]/50 bg-[var(--gold2)]/5'
                : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <h2
                  id="profile-bag-heading"
                  className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
                >
                  Inventory ({enrichedInventory.length})
                </h2>
                {slotFilter && (
                  <button
                    type="button"
                    onClick={() => setSlotFilter(null)}
                    className="px-2.5 py-0.5 rounded-full gold-fill text-[10px] font-extrabold cursor-pointer"
                  >
                    Slot: {SLOT_META[slotFilter]?.label ?? slotFilter} ✕
                  </button>
                )}
              </div>

              {enrichedInventory.length > 0 && (
                <div className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-full bg-[var(--surface)] border border-[var(--border-soft)]">
                  {(
                    [
                      ['all', 'All'],
                      ['armor', 'Armor Set'],
                      ['weapons', 'Weapons'],
                      ['consumables', 'Potions'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setInvFilter(id);
                        setSlotFilter(null);
                      }}
                      className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        invFilter === id && !slotFilter
                          ? 'gold-fill'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(() => {
              const filteredInventory = enrichedInventory.filter((stack) => {
                const slotNorm = normalizeEquipSlot(stack.slot, stack.type);
                if (slotFilter) {
                  return slotNorm === slotFilter;
                }
                if (invFilter === 'armor') {
                  return slotNorm === 'helmet' || slotNorm === 'chestplate' || slotNorm === 'boots' || slotNorm === 'offhand';
                }
                if (invFilter === 'weapons') {
                  return slotNorm === 'weapon' || slotNorm === 'tool';
                }
                if (invFilter === 'consumables') {
                  return !slotNorm;
                }
                return true;
              });

              if (enrichedInventory.length === 0) {
                return (
                  <div className="py-7 px-4 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] text-center space-y-3">
                    <p className="text-sm text-[var(--muted)]">
                      Your inventory bag is empty. Visit the Game Shop to buy armor, weapons, or potions to drag into your Armor Set.
                    </p>
                    {onOpenShop && (
                      <button
                        type="button"
                        onClick={onOpenShop}
                        className="btn-outline-gold px-4 py-1.5 text-xs cursor-pointer"
                      >
                        Browse Armory &amp; Shop →
                      </button>
                    )}
                  </div>
                );
              }

              if (filteredInventory.length === 0) {
                return (
                  <div className="py-6 px-4 rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] text-center space-y-2">
                    <p className="text-xs text-[var(--muted)]">
                      No matching items in your inventory for this filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSlotFilter(null);
                        setInvFilter('all');
                      }}
                      className="btn-outline-gold px-3.5 py-1 text-[11px] cursor-pointer"
                    >
                      Show All Items
                    </button>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredInventory.map((stack, idx) => {
                    const resolvedSlot = normalizeEquipSlot(stack.slot, stack.type);
                    const instanceKey = stack.instanceId ?? stack.id;
                    const dragKey = `${instanceKey}_${idx}`;
                    const equipKey = `equip:${instanceKey}`;
                    const useKey = `use:${instanceKey}`;
                    const canEquip = Boolean(resolvedSlot && instanceKey);
                    const slotLabel = resolvedSlot ? SLOT_META[resolvedSlot]?.label ?? resolvedSlot : null;

                    return (
                      <div
                        key={dragKey}
                        data-inventory-item={stack.id}
                        draggable={canEquip}
                        onDragStart={(e) => {
                          if (!canEquip) return;
                          setDraggingBagItem(stack);
                          setDraggingEquippedSlot(null);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData(
                            'text/plain',
                            JSON.stringify({ kind: 'equip', key: dragKey, id: stack.id, slot: resolvedSlot })
                          );
                        }}
                        onDragEnd={() => {
                          setDraggingBagItem(null);
                          setHoveredDropSlot(null);
                        }}
                        className={`rounded-2xl bg-[var(--card)]/70 border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                          canEquip
                            ? 'border-[var(--border-soft)] hover:border-[var(--gold2)]/50 cursor-grab active:cursor-grabbing'
                            : 'border-[var(--border-soft)]'
                        } ${draggingBagItem?.id === stack.id && draggingBagItem?.instanceId === stack.instanceId ? 'opacity-60 border-[var(--gold1)]' : ''}`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ShopItemArtwork
                            item={{
                              id: stack.id,
                              name: stack.name,
                              type: stack.type,
                              image: stack.image,
                              colors: RARITY_COLORS[stack.rarity] ?? RARITY_COLORS.common,
                            }}
                            className="w-12 h-12"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-sm truncate">{stack.name}</span>
                              {stack.qty > 1 && (
                                <span className="text-xs font-extrabold text-[var(--gold-ink)] tabular-nums shrink-0">
                                  ×{stack.qty}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted)] capitalize truncate mt-0.5">
                              <span>{stack.rarity}</span>
                              {slotLabel && (
                                <span className="px-1.5 py-0 rounded bg-white/[0.06] text-[var(--gold-ink)] font-semibold">
                                  {slotLabel}
                                </span>
                              )}
                              {stack.statBonuses && (
                                <span className="uppercase text-[10px] text-[var(--gold-ink)]">
                                  {Object.entries(stack.statBonuses)
                                    .filter(([, v]) => Number(v) > 0)
                                    .slice(0, 2)
                                    .map(([k, v]) => `+${v} ${k}`)
                                    .join(' ')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {canEquip && (
                            <button
                              type="button"
                              disabled={busyKeys.has(equipKey)}
                              onClick={() =>
                                handleItemAction(equipKey, () => onEquipItem(stack, resolvedSlot!))
                              }
                              className="btn-gold px-3.5 py-1.5 text-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              {busyKeys.has(equipKey) ? '...' : 'Equip'}
                            </button>
                          )}
                          {stack.type === 'consumable' && stack.instanceId && (
                            <button
                              type="button"
                              disabled={busyKeys.has(useKey)}
                              onClick={() => handleItemAction(useKey, () => onUseItem(stack))}
                              className="btn-outline-gold px-3.5 py-1.5 text-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              {busyKeys.has(useKey) ? '...' : 'Use'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>
          </div>

          {/* Mobile & Desktop Slot Picker Dialog with Stat-Delta Comparison */}
          <dialog
            ref={slotPickerDialogRef}
            aria-label="Armor set slot picker"
            className="gold-dialog max-w-lg"
            onClick={(e) => {
              if (e.target === slotPickerDialogRef.current) setPickerSlot(null);
            }}
            onCancel={(e) => {
              e.preventDefault();
              setPickerSlot(null);
            }}
          >
            {pickerSlot && (() => {
              const metaSlot = SLOT_META[pickerSlot] ?? { label: pickerSlot, icon: 'shield' as const };
              const rawEq = state.equippedGear[pickerSlot];
              const eq = rawEq ? resolveInventoryStackWithCatalog(rawEq, shopItems) : null;
              const candidates = enrichedInventory.filter(
                (st) => canDropItemOnSlot(st, pickerSlot, shopItems).allowed
              );

              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--gold2)]/40 flex items-center justify-center text-[var(--gold-ink)]">
                        <GoldIcon name={metaSlot.icon} className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                          Armor Set Slot
                        </div>
                        <h3 className="text-lg font-extrabold leading-tight">{metaSlot.label}</h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickerSlot(null)}
                      aria-label="Close slot picker"
                      className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer"
                    >
                      <GoldIcon name="close" className="w-4 h-4" />
                    </button>
                  </div>

                  {eq && (
                    <div className="rounded-2xl bg-[var(--surface)] border border-[var(--gold2)]/45 p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ShopItemArtwork
                          item={{
                            id: eq.id,
                            name: eq.name,
                            type: eq.type,
                            image: eq.image,
                            colors: RARITY_COLORS[eq.rarity] ?? RARITY_COLORS.common,
                          }}
                          className="w-11 h-11 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--gold1)]">
                            Currently Equipped
                          </div>
                          <div className="text-sm font-bold truncate">{eq.name}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyKeys.has(`unequip:${pickerSlot}`)}
                        onClick={async () => {
                          await handleItemAction(`unequip:${pickerSlot}`, () => onUnequipSlot(pickerSlot));
                          setPickerSlot(null);
                        }}
                        className="btn-outline-gold px-3 py-1.5 text-xs cursor-pointer shrink-0"
                      >
                        {busyKeys.has(`unequip:${pickerSlot}`) ? '...' : 'Unequip'}
                      </button>
                    </div>
                  )}

                  <div className="space-y-2 max-h-[48vh] overflow-y-auto pr-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                      Compatible in Inventory ({candidates.length})
                    </div>
                    {candidates.length === 0 ? (
                      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] p-5 text-center space-y-2">
                        <p className="text-xs text-[var(--muted)]">
                          No compatible {metaSlot.label.toLowerCase()} gear in your inventory bag.
                        </p>
                        {onOpenShop && (
                          <button
                            type="button"
                            onClick={() => {
                              setPickerSlot(null);
                              onOpenShop();
                            }}
                            className="btn-outline-gold px-3.5 py-1.5 text-xs cursor-pointer"
                          >
                            Browse Shop →
                          </button>
                        )}
                      </div>
                    ) : (
                      candidates.map((cand, cIdx) => {
                        const instanceKey = cand.instanceId ?? cand.id;
                        const equipKey = `equip:${instanceKey}`;
                        const deltas = computeEquipStatDelta(cand, eq);
                        return (
                          <div
                            key={`${instanceKey}_${cIdx}`}
                            className="rounded-2xl bg-[var(--card)] border border-[var(--border-soft)] p-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <ShopItemArtwork
                                item={{
                                  id: cand.id,
                                  name: cand.name,
                                  type: cand.type,
                                  image: cand.image,
                                  colors: RARITY_COLORS[cand.rarity] ?? RARITY_COLORS.common,
                                }}
                                className="w-11 h-11 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-sm truncate">{cand.name}</div>
                                {deltas.length > 0 ? (
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] font-extrabold uppercase tabular-nums">
                                    {deltas.map((d) => (
                                      <span
                                        key={d.stat}
                                        className={
                                          d.delta > 0
                                            ? 'text-[var(--ok)]'
                                            : d.delta < 0
                                              ? 'text-[var(--bad)]'
                                              : 'text-[var(--muted)]'
                                        }
                                      >
                                        {d.delta > 0 ? `+${d.delta}` : d.delta} {d.stat}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-[var(--muted)] capitalize">
                                    {cand.rarity}
                                  </div>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyKeys.has(equipKey)}
                              onClick={async () => {
                                await handleItemAction(equipKey, () => onEquipItem(cand, pickerSlot));
                                setPickerSlot(null);
                              }}
                              className="btn-gold px-3.5 py-1.5 text-xs cursor-pointer shrink-0"
                            >
                              {busyKeys.has(equipKey) ? '...' : eq ? 'Swap' : 'Equip'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })()}
          </dialog>
        </div>
      )}

      {subTab === 'style' && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-5">
          {topControls(false)}
          <StyleStudio
            state={state}
            rankings={rankings}
            isTopTen={isTopTen}
            savedCosmetics={state.uid ? playerStyles[state.uid] : undefined}
            onSaveCosmetics={onSaveCosmetics}
            onResetCosmetics={onResetCosmetics}
            onPreviewThemeChange={onPreviewThemeChange}
            onOpenPremium={onOpenPremium}
            onToast={onToast}
          />
        </div>
      )}

      {subTab === 'settings' && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-6">
          {topControls(false)}
          <div className="space-y-6">
          {/* PFP & Banner Appearance Editor */}
          <section aria-labelledby="appearance-heading" className="space-y-4">
            <h2 id="appearance-heading" className="text-lg font-extrabold">
              Profile Avatar &amp; Banner
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Avatar Editor */}
              <div className="rounded-3xl bg-[var(--card)]/75 border border-[var(--border-soft)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-full overflow-hidden ring-1 ring-[var(--gold2)]/60 shrink-0 flex items-center justify-center font-extrabold text-sm text-[var(--gold-text)]"
                      style={{
                        background:
                          'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.75), var(--gold2) 55%, #17110a 150%)',
                      }}
                    >
                      <PlayerAvatarImg src={state.pfpUrl} name={displayName} />
                    </div>
                    <div>
                      <div className="font-bold text-sm">Profile Picture</div>
                      <div className="text-xs text-[var(--muted)]">Upload or choose preset</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="btn-outline-gold px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={(e) => handleFilePick('pfp', e.currentTarget)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => onUpdateMedia('pfp', null)}
                      className="px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={pfpDraft}
                    onChange={(e) => setPfpDraft(e.target.value)}
                    placeholder="https://..."
                    aria-label="Profile Picture URL"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleApplyMediaUrl('pfp', pfpDraft)}
                    className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {PFP_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateMedia('pfp', preset.url)}
                      className={`flex items-center gap-2 pr-3 pl-1 py-1 rounded-full text-xs font-semibold cursor-pointer border ${
                        state.pfpUrl === preset.url
                          ? 'gold-fill border-transparent'
                          : 'bg-[var(--surface)] border-[var(--border-soft)] text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover"
                      />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Banner Editor */}
              <div className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">Profile Banner</div>
                    <div className="text-xs text-[var(--muted)]">Header backdrop artwork</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="btn-outline-gold px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap">
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={(e) => handleFilePick('banner', e.currentTarget)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => onUpdateMedia('banner', null)}
                      className="px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-soft)] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={bannerDraft}
                    onChange={(e) => setBannerDraft(e.target.value)}
                    placeholder="https://..."
                    aria-label="Profile Banner URL"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleApplyMediaUrl('banner', bannerDraft)}
                    className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BANNER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateMedia('banner', preset.url)}
                      className={`relative h-12 rounded-xl overflow-hidden text-left cursor-pointer ${
                        state.bannerUrl === preset.url
                          ? 'ring-2 ring-[var(--gold1)]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                      <span className="absolute bottom-1 left-2 right-1 text-[10px] font-bold text-white truncate">
                        {preset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Profile Info & Display Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section
              aria-labelledby="player-settings-heading"
              className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4"
            >
              <h2 id="player-settings-heading" className="text-lg font-extrabold">
                Profile &amp; Display
              </h2>

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="set-name" className="text-sm font-semibold">
                    Display name
                  </label>
                  <input
                    id="set-name"
                    type="text"
                    maxLength={20}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="w-48 px-3 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-sm text-[var(--ink)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="set-bio" className="block text-sm font-semibold">
                    Bio
                  </label>
                  <textarea
                    id="set-bio"
                    rows={2}
                    maxLength={120}
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] text-sm text-[var(--ink)] resize-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onSaveProfileText({ name: nameDraft, bio: bioDraft })}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer"
                >
                  Save Profile Text
                </button>

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border-soft)]">
                  <span className="text-sm font-semibold">Theme</span>
                  <div className="inline-flex p-1 rounded-full bg-[var(--surface)] border border-[var(--border-soft)]">
                    {(['dark', 'light', 'auto'] as DisplayTheme[]).map((th) => (
                      <button
                        key={th}
                        type="button"
                        aria-pressed={state.settings.displayTheme === th}
                        onClick={() => onUpdateSettings({ displayTheme: th })}
                        className={`px-3.5 py-1 rounded-full text-xs font-bold capitalize cursor-pointer ${
                          state.settings.displayTheme === th ? 'gold-fill' : 'text-[var(--muted)]'
                        }`}
                      >
                        {th}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold">Reduce motion</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.reduceMotion}
                    aria-label="Reduce motion"
                    onClick={() =>
                      onUpdateSettings({ reduceMotion: !state.settings.reduceMotion })
                    }
                    className="tg-switch"
                  />
                </div>
              </div>
            </section>

            <section
              aria-labelledby="account-session-heading"
              className="rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] p-5 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <h2 id="account-session-heading" className="text-lg font-extrabold">
                  Account &amp; Sync
                </h2>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  Your character inventory, currency, quests, and standings stay synced with your WhatsApp hunter account.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleSyncAccount}
                    className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Refresh Sync
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="px-4 py-2 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-bold text-[var(--gold-ink)] cursor-pointer whitespace-nowrap"
                  >
                    Membership &amp; Pricing →
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-soft)] flex items-center justify-between gap-3">
                <span className="text-xs text-[var(--muted)]">Signed in via WhatsApp OTP</span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="btn-outline-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
                >
                  Sign out
                </button>
              </div>
            </section>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
