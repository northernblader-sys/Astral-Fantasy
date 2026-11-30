import React, { useEffect, useState } from 'react';
import {
  BANNER_PRESETS,
  PFP_PRESETS,
  RARITY_COLORS,
  type BotMetaInfo,
  type GemPackage,
  type PremiumPlan,
} from '../data/botData';
import {
  isSafeImageUrl,
  isValidBotUrl,
  type DisplayTheme,
  type InventoryStack,
  type PlayerSettings,
  type PlayerState,
} from '../engine/gameRules';
import { GoldIcon, PlayerAvatarImg, ShopItemArtwork } from './Icons';
import { LoginView } from './LoginView';

export type ProfileSubTab = 'overview' | 'settings';

interface ProfileViewProps {
  state: PlayerState;
  meta?: BotMetaInfo;
  premiumPlans: PremiumPlan[];
  gemPackages: GemPackage[];
  rankings?: Record<string, { position: number; of: number }>;
  subTab: ProfileSubTab;
  scrollToPremium?: boolean;
  onClearScrollPremium?: () => void;
  onChangeSubTab: (tab: ProfileSubTab) => void;
  onSyncBot: () => Promise<void>;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onSaveProfileText: (patch: { name?: string; bio?: string }) => Promise<void>;
  onUpdateMedia: (kind: 'pfp' | 'banner', value: string | null) => Promise<void>;
  onEquipItem: (stack: InventoryStack) => Promise<void>;
  onUnequipSlot: (slot: string) => Promise<void>;
  onUseItem: (stack: InventoryStack) => Promise<void>;
  onLogout: () => Promise<void>;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const EQUIP_SLOTS = ['weapon', 'armor', 'relic', 'helmet', 'chest', 'accessory'];

export function ProfileView({
  state,
  meta,
  premiumPlans,
  gemPackages,
  rankings,
  subTab,
  scrollToPremium,
  onClearScrollPremium,
  onChangeSubTab,
  onSyncBot,
  onUpdateSettings,
  onSaveProfileText,
  onUpdateMedia,
  onEquipItem,
  onUnequipSlot,
  onUseItem,
  onLogout,
  onBack,
  onToast,
}: ProfileViewProps) {
  const [nameDraft, setNameDraft] = useState(state.settings.name);
  const [bioDraft, setBioDraft] = useState(state.settings.bio);
  const [pfpDraft, setPfpDraft] = useState(state.pfpUrl ?? '');
  const [bannerDraft, setBannerDraft] = useState(state.bannerUrl ?? '');
  const [botUrlDraft, setBotUrlDraft] = useState(state.settings.botApiUrl);
  const [bannerLoadErr, setBannerLoadErr] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    setNameDraft(state.settings.name);
    setBioDraft(state.settings.bio);
  }, [state.settings.name, state.settings.bio]);

  useEffect(() => {
    setPfpDraft(state.pfpUrl ?? '');
  }, [state.pfpUrl]);

  useEffect(() => {
    setBannerDraft(state.bannerUrl ?? '');
    setBannerLoadErr(false);
  }, [state.bannerUrl]);

  useEffect(() => {
    setBotUrlDraft(state.settings.botApiUrl);
  }, [state.settings.botApiUrl]);

  useEffect(() => {
    if (subTab === 'settings' && scrollToPremium) {
      const el = document.getElementById('premium-plans-heading');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      onClearScrollPremium?.();
    }
  }, [subTab, scrollToPremium, onClearScrollPremium]);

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
    if (!isSafeImageUrl(trimmed)) {
      onToast('Enter a valid https:// image URL.');
      return;
    }
    try {
      setBusyAction(true);
      await onUpdateMedia(kind, trimmed || null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleFilePick = (kind: 'pfp' | 'banner', file: File | undefined) => {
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
        await onUpdateMedia(kind, reader.result);
      } else {
        onToast('Unable to read image.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveServerUrl = async () => {
    const trimmed = botUrlDraft.trim();
    if (!isValidBotUrl(trimmed)) {
      onToast('Enter a valid https:// Bot Server URL.');
      return;
    }
    onUpdateSettings({ botApiUrl: trimmed });
    await onSyncBot();
    onToast('Bot Server synced.');
  };

  const xpPct = Math.min(100, Math.round((state.xpIntoLevel / Math.max(1, state.xpForLevel)) * 100));
  const rankEntries = Object.entries(rankings ?? {}).filter(
    (entry): entry is [string, { position: number; of: number }] =>
      Boolean(entry[1] && typeof entry[1].position === 'number')
  );
  const displayName = state.settings.name || 'Hunter';

  return (
    <div className="space-y-8">
      {/* Profile Banner */}
      <section aria-label="Hunter profile">
        <div
          className="-mx-4 sm:-mx-6 -mt-6 h-40 sm:h-52 relative overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 82% 24%, rgba(229, 185, 74, 0.22), transparent 55%), linear-gradient(180deg, rgba(74, 53, 16, 0.72) 0%, var(--bg) 100%)',
          }}
        >
          {state.bannerUrl && !bannerLoadErr && (
            <img
              src={state.bannerUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBannerLoadErr(true)}
              className="w-full h-full object-cover opacity-85"
            />
          )}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.4) 45%, var(--bg) 100%)',
            }}
          />
          <div className="absolute top-4 inset-x-0 max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3 z-10">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-sm text-xs font-bold text-white cursor-pointer transition-colors"
              >
                <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                Back
              </button>
              <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-sm text-xs font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
                {state.rankTitle || `Lv ${state.level}`}
              </span>
            </div>
            {state.premiumActive && (
              <span className="px-3 py-1 rounded-full gold-fill text-xs font-extrabold">
                Premium
              </span>
            )}
          </div>
        </div>

        {/* Avatar, Bold Name & Sub-tab Switcher */}
        <div className="-mt-12 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-6">
          <div className="flex items-end gap-4">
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
                <PlayerAvatarImg src={state.pfpUrl} name={displayName} />
              </div>
            </div>

            <div className="pb-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-[var(--ink)]">
                {displayName}
              </h1>
              <div className="text-xs sm:text-sm text-[var(--muted)] mt-0.5 tabular-nums">
                Lv {state.level}
                {state.settings.handle ? ` · @${state.settings.handle}` : ''}
                {state.rankTitle ? ` · ${state.rankTitle}` : ''}
              </div>
            </div>
          </div>

          <div
            className="inline-flex p-1 rounded-full bg-white/[0.05] self-start sm:self-end"
            role="tablist"
            aria-label="Profile sections"
          >
            {(['overview', 'settings'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={subTab === t}
                onClick={() => onChangeSubTab(t)}
                className={`px-5 py-1.5 rounded-full text-xs font-bold capitalize cursor-pointer transition-colors whitespace-nowrap ${
                  subTab === t ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </section>

      {subTab === 'overview' && (
        <div className="space-y-8">
          {state.settings.bio && (
            <p className="text-sm sm:text-base text-[var(--ink)]/90 max-w-2xl leading-relaxed">
              {state.settings.bio}
            </p>
          )}

          {/* Real Wallet & Record */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                {state.solars.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">Solars</div>
            </div>
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                {state.gems.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">Gems</div>
            </div>
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                {state.wins}W / {state.losses}L
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">PvP Record</div>
            </div>
            <div className="rounded-2xl bg-[#0a0908] py-3.5 px-3">
              <div className="text-xl font-extrabold text-[var(--gold-ink)]">
                {state.fame.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-[var(--muted)] mt-0.5">
                {state.fameTitle || 'Fame'}
              </div>
            </div>
          </div>

          {/* XP + Base Stats */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#0a0908] p-4 space-y-3 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--gold-ink)]">Level {state.level} XP</span>
                <span className="text-[var(--muted)]">
                  {state.xpIntoLevel.toLocaleString('en-US')} /{' '}
                  {state.xpForLevel.toLocaleString('en-US')}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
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

            <div className="rounded-2xl bg-[#0a0908] p-4 grid grid-cols-5 gap-2 text-center tabular-nums">
              {(
                [
                  ['STR', state.stats.str],
                  ['AGI', state.stats.agi],
                  ['INT', state.stats.int],
                  ['DEF', state.stats.def],
                  ['LCK', state.stats.lck],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-black/50 py-2">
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
                  <div key={board} className="rounded-2xl bg-[#0a0908] p-3 text-center">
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

          {/* Equipped Gear Loadout */}
          <section aria-labelledby="equipped-gear-heading" className="space-y-3">
            <h2
              id="equipped-gear-heading"
              className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
            >
              Equipped Gear
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {EQUIP_SLOTS.filter((slot) => state.equippedGear[slot] !== undefined || ['weapon', 'armor', 'relic'].includes(slot)).map((slot) => {
                const eq = state.equippedGear[slot];
                return (
                  <div
                    key={slot}
                    className="rounded-2xl bg-[#0a0908] p-3.5 flex items-center justify-between gap-3"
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
                        <span className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center text-[var(--muted)] shrink-0">
                          <GoldIcon
                            name={slot === 'weapon' ? 'swords' : slot === 'armor' ? 'shield' : 'gem'}
                            className="w-5 h-5"
                          />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                          {slot}
                        </div>
                        <div className="font-bold text-sm truncate">
                          {eq ? eq.name : 'Empty Slot'}
                        </div>
                      </div>
                    </div>
                    {eq && (
                      <button
                        type="button"
                        onClick={() => onUnequipSlot(slot)}
                        className="btn-outline-gold px-3 py-1 text-[11px] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Unequip
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Live Inventory Bag */}
          <section aria-labelledby="profile-bag-heading" className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2
                id="profile-bag-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]"
              >
                Inventory ({state.inventory.length})
              </h2>
            </div>

            {state.inventory.length === 0 ? (
              <p className="text-sm text-[var(--muted)] py-6 rounded-2xl bg-[#0a0908] text-center">
                Your inventory bag is empty. Visit the Game Shop to buy weapons, armor, or potions.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {state.inventory.map((stack, idx) => (
                  <div
                    key={`${stack.instanceId ?? stack.id}_${idx}`}
                    className="rounded-2xl bg-[#0a0908] p-3.5 flex items-center justify-between gap-3"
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
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm truncate">{stack.name}</span>
                          {stack.qty > 1 && (
                            <span className="text-xs font-extrabold text-[var(--gold-ink)] tabular-nums shrink-0">
                              ×{stack.qty}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--muted)] capitalize truncate">
                          {stack.rarity} · {stack.type}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {stack.slot && stack.instanceId && (
                        <button
                          type="button"
                          onClick={() => onEquipItem(stack)}
                          className="btn-gold px-3.5 py-1.5 text-xs cursor-pointer whitespace-nowrap"
                        >
                          Equip
                        </button>
                      )}
                      {stack.type === 'consumable' && stack.instanceId && (
                        <button
                          type="button"
                          onClick={() => onUseItem(stack)}
                          className="btn-outline-gold px-3.5 py-1.5 text-xs cursor-pointer whitespace-nowrap"
                        >
                          Use
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'settings' && (
        <div className="space-y-10">
          {/* PFP & Banner Appearance Editor */}
          <section aria-labelledby="appearance-heading" className="space-y-4">
            <h2 id="appearance-heading" className="text-lg font-extrabold">
              Profile Avatar &amp; Banner
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Avatar Editor */}
              <div className="rounded-3xl bg-[#0a0908] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full overflow-hidden bg-black ring-1 ring-[var(--gold2)]/60 shrink-0 flex items-center justify-center font-extrabold text-sm text-[#0b0a09]">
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
                        onChange={(e) => handleFilePick('pfp', e.target.files?.[0])}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => onUpdateMedia('pfp', null)}
                      className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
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
                    className="flex-1 px-3.5 py-2 rounded-xl bg-black/60 border border-white/[0.08] text-xs text-[var(--ink)]"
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
                      className={`flex items-center gap-2 pr-3 pl-1 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        state.pfpUrl === preset.url
                          ? 'gold-fill'
                          : 'bg-black/60 text-[var(--muted)] hover:text-[var(--ink)]'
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
              <div className="rounded-3xl bg-[#0a0908] p-5 space-y-4">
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
                        onChange={(e) => handleFilePick('banner', e.target.files?.[0])}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => onUpdateMedia('banner', null)}
                      className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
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
                    className="flex-1 px-3.5 py-2 rounded-xl bg-black/60 border border-white/[0.08] text-xs text-[var(--ink)]"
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

          {/* Live Premium Plans & Gem Packages */}
          <section aria-labelledby="premium-plans-heading" className="space-y-4">
            <h2 id="premium-plans-heading" className="text-lg font-extrabold">
              Premium Plans
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {premiumPlans.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-3xl p-5 flex flex-col justify-between gap-4 bg-[#0a0908] ${
                    plan.popular ? 'ring-1 ring-[var(--gold2)]/65' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                        {plan.durationDays} Days
                      </span>
                      {plan.popular && (
                        <span className="text-[11px] font-extrabold uppercase text-[var(--gold-ink)]">
                          Popular
                        </span>
                      )}
                    </div>
                    <h3 className="text-xl font-extrabold mt-1.5">{plan.label}</h3>
                    <div className="text-2xl font-extrabold text-[var(--gold-ink)] mt-2 tabular-nums">
                      ₦{plan.priceNaira.toLocaleString('en-US')}
                    </div>

                    <ul className="mt-4 space-y-2 text-xs text-[var(--ink)]/90">
                      {plan.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-2">
                          <GoldIcon name="check" className="w-3.5 h-3.5 text-[var(--ok)] mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>

            {gemPackages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 tabular-nums">
                {gemPackages.slice(0, 5).map((pkg) => (
                  <div key={pkg.id} className="rounded-2xl bg-[#0a0908] p-3 text-center">
                    <div className="text-sm font-extrabold text-[var(--gold-ink)]">
                      {pkg.gems} Gems
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">
                      ₦{pkg.priceNaira.toLocaleString('en-US')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Profile Info, Display Settings & Bot Server Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section
              aria-labelledby="player-settings-heading"
              className="rounded-3xl bg-[#0a0908] p-5 space-y-4"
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
                    className="w-48 px-3 py-2 rounded-xl bg-black/60 border border-white/[0.08] text-sm text-[var(--ink)]"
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
                    className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/[0.08] text-sm text-[var(--ink)] resize-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onSaveProfileText({ name: nameDraft, bio: bioDraft })}
                  className="btn-gold px-4 py-2 text-xs cursor-pointer"
                >
                  Save Profile Text
                </button>

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/[0.06]">
                  <span className="text-sm font-semibold">Theme</span>
                  <div className="inline-flex p-1 rounded-full bg-black/60">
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
              aria-labelledby="bot-bridge-heading"
              className="rounded-3xl bg-[#0a0908] p-5 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <h2 id="bot-bridge-heading" className="text-lg font-extrabold">
                  Bot Server Sync
                </h2>
                <div>
                  <label
                    htmlFor="bot-api-url"
                    className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
                  >
                    Bot Server URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="bot-api-url"
                      type="url"
                      value={botUrlDraft}
                      onChange={(e) => setBotUrlDraft(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.08] text-sm text-[var(--ink)]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveServerUrl}
                      className="btn-outline-gold px-4 py-2.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Sync
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3">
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
      )}
    </div>
  );
}
