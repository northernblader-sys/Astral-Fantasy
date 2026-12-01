import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_PLAYER_STATE,
  canSpinCharacter,
  cleanServerText,
  filterShopItems,
  formatSeasonTagline,
  formatTimeRemaining,
  getAccountNavLabel,
  getBattlePassProgress,
  getHunterRank,
  isCharacterClaimed,
  isSafeImageUrl,
  isValidBotUrl,
  isValidPhoneInput,
  resolveItemArtUrl,
  toggleMonsterInTeam,
} from './gameRules';
import type { ShopEntry } from '../data/botData';

test('EMPTY_PLAYER_STATE initializes signed out with zero fake balances', () => {
  assert.equal(EMPTY_PLAYER_STATE.signedIn, false);
  assert.equal(EMPTY_PLAYER_STATE.solars, 0);
  assert.equal(EMPTY_PLAYER_STATE.gems, 0);
  assert.equal(EMPTY_PLAYER_STATE.settings.name, '');
  assert.equal(EMPTY_PLAYER_STATE.inventory.length, 0);
});

test('resolveItemArtUrl re-bases dead item, avatar, and banner hosts onto the same-origin bot proxy', () => {
  const api = 'https://astral-bot-production-afb0.up.railway.app';
  assert.equal(
    resolveItemArtUrl('https://animeastral.qzz.io/assets/items/eternal_spear.png?v=2', api),
    '/bot-proxy/assets/items/eternal_spear.png'
  );
  assert.equal(
    resolveItemArtUrl('https://animeastral.qzz.io/assets/season-02/kim_dokja_commuter.jpg', api),
    '/bot-proxy/assets/season-02/kim_dokja_commuter.jpg'
  );
  assert.equal(
    resolveItemArtUrl('/assets/pfp/hunter_01.png', api),
    '/bot-proxy/assets/pfp/hunter_01.png'
  );
  assert.equal(
    resolveItemArtUrl('/uploads/banners/custom.webp', api),
    '/bot-proxy/uploads/banners/custom.webp'
  );
  assert.equal(
    resolveItemArtUrl('/assets/login-art.jpg', api),
    '/assets/login-art.jpg'
  );
  assert.equal(
    resolveItemArtUrl('https://i.ibb.co/cc3q6bHP/King.webp', api),
    'https://i.ibb.co/cc3q6bHP/King.webp'
  );
  assert.equal(
    resolveItemArtUrl('https://animeastral.qzz.io/api/guilds/emberwake/image', api),
    '/bot-proxy/api/guilds/emberwake/image'
  );
  assert.equal(
    resolveItemArtUrl('/api/guilds/shadow_covenant/image?type=banner', api),
    '/bot-proxy/api/guilds/shadow_covenant/image?type=banner'
  );
  assert.equal(
    resolveItemArtUrl('/api/guilds/emberwake/image?type=pfp', 'https://custom-bot.example.com'),
    '/bot-proxy/api/guilds/emberwake/image?type=pfp&botBase=https%3A%2F%2Fcustom-bot.example.com'
  );
  assert.equal(
    resolveItemArtUrl('https://i.ibb.co/Hpt1t8LG/Emberwake.jpg', api),
    'https://i.ibb.co/Hpt1t8LG/Emberwake.jpg'
  );
});

test('isCharacterClaimed and canSpinCharacter strictly prevent spinning claimed, owned, locked, or depleted characters', () => {
  assert.equal(isCharacterClaimed({ id: 'a', claimed: true }), true);
  assert.equal(isCharacterClaimed({ id: 'b', claimedBy: 'Jasyne' }), true);
  assert.equal(isCharacterClaimed({ id: 'c', claimed: false, claimedBy: null }), false);

  assert.equal(canSpinCharacter({ id: 'open', canSpin: true, spinsLeft: 3 }), true);
  assert.equal(canSpinCharacter({ id: 'claimed_flag', canSpin: true, claimed: true }), false);
  assert.equal(canSpinCharacter({ id: 'claimed_owner', canSpin: true, claimedBy: 'Ryuzen' }), false);
  assert.equal(canSpinCharacter({ id: 'owned_flag', canSpin: true, owned: true }), false);
  assert.equal(canSpinCharacter({ id: 'owned_list', canSpin: true }, ['owned_list']), false);
  assert.equal(canSpinCharacter({ id: 'locked', canSpin: true, locked: true }), false);
  assert.equal(canSpinCharacter({ id: 'unreleased', canSpin: true, unreleased: true }), false);
  assert.equal(canSpinCharacter({ id: 'depleted', canSpin: true, spinsLeft: 0 }), false);
});

test('cleanServerText strips unresolved braces and control characters', () => {
  assert.equal(cleanServerText('Ashen {{Court}}'), 'Ashen Court');
  assert.equal(cleanServerText(null, 'Fallback'), 'Fallback');
});

test('getHunterRank resolves level tiers accurately', () => {
  assert.equal(getHunterRank(1).title, 'E-Rank Hunter');
  assert.equal(getHunterRank(14).title, 'D-Rank Hunter');
  assert.equal(getHunterRank(55).title, 'S-Rank Hunter');
  assert.equal(getHunterRank(200).title, 'Shadow Sovereign');
});

test('getBattlePassProgress advances tiers along the season curve', () => {
  const zero = getBattlePassProgress(0, 40, 150, 10);
  assert.equal(zero.tier, 0);
  assert.equal(zero.nextTierCost, 150);

  const tierTwo = getBattlePassProgress(150 + 160, 40, 150, 10);
  assert.equal(tierTwo.tier, 2);
  assert.equal(tierTwo.currentTierXp, 0);
});

test('filterShopItems filters by shelf, rarity, and search query', () => {
  const sample: ShopEntry[] = [
    {
      id: 'eternal_spear',
      name: 'Eternal Spear',
      shelfKey: 'weapons',
      shelfLabel: 'Weapons',
      type: 'weapon',
      currency: 'solars',
      price: 4459,
      levelReq: 80,
      rarity: 'legendary',
      desc: 'A spear said to pierce time.',
      colors: ['#ddae3c', '#291c04'],
    },
    {
      id: 'health_potion',
      name: 'Health Potion',
      shelfKey: 'potions',
      shelfLabel: 'Potions',
      type: 'consumable',
      currency: 'solars',
      price: 50,
      levelReq: 1,
      rarity: 'common',
      desc: 'Restores HP.',
      colors: ['#9a9283', '#161412'],
    },
  ];
  assert.equal(filterShopItems(sample, 'all', 'all', '').length, 2);
  assert.equal(filterShopItems(sample, 'weapons', 'all', '').length, 1);
  assert.equal(filterShopItems(sample, 'all', 'legendary', '').length, 1);
  assert.equal(filterShopItems(sample, 'all', 'all', 'potion').length, 1);
});

test('toggleMonsterInTeam enforces 6-slot cap and toggles membership', () => {
  const removed = toggleMonsterInTeam([392, 130, 407], 130);
  assert.deepEqual(removed.nextTeam, [392, 407]);

  const full = toggleMonsterInTeam([1, 2, 3, 4, 5, 6], 7);
  assert.equal(full.ok, false);
});

test('formatTimeRemaining and validators enforce expected constraints', () => {
  assert.equal(formatTimeRemaining(0), 'Ended');
  assert.equal(formatTimeRemaining(26 * 3_600_000), '1d 2h left');

  assert.equal(isValidBotUrl(''), false);
  assert.equal(isValidBotUrl('https://astral-bot-production-afb0.up.railway.app'), true);
  assert.equal(isValidBotUrl('javascript:alert(1)'), false);

  assert.equal(isSafeImageUrl('https://i.postimg.cc/test.png'), true);
  assert.equal(isSafeImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);

  assert.equal(isValidPhoneInput('2348012345678'), true);
  assert.equal(isValidPhoneInput('12345'), false);

  assert.equal(
    formatSeasonTagline(
      'The world already ended once. The System calls it a regression: your abilities came back, the gates did not close, and the Grand Tower of Gates is the only way up. Climb it before the next warning becomes a breach.'
    ),
    'The world already ended once.'
  );
  assert.equal(formatSeasonTagline(''), 'Climb the Grand Tower of Gates.');
  assert.equal(getAccountNavLabel(false), 'Sign in');
  assert.equal(getAccountNavLabel(true), 'Profile');
});

import {
  DEFAULT_PLAYER_COSMETICS,
  PROFILE_THEMES,
  canCustomizeCosmetics,
  canUseGoldTag,
  getEffectivePlayerCosmetics,
  isPlayerInTopTen,
  resolveActiveAppTheme,
  resolveDisplayedProfileTags,
  resolvePlayerAccessTier,
  resolvePlayerRoleBadge,
  sanitizePlayerCosmetics,
} from '../data/goldStylePack';

test('Gold UI style pack enforces themes, Owner/Mod/Top10/Free badge tiers, and sanitization', () => {
  assert.equal(canCustomizeCosmetics(false), false);
  assert.equal(canCustomizeCosmetics(true), true);
  assert.equal(canCustomizeCosmetics(false, true), true);

  const themeIds = PROFILE_THEMES.map((t) => t.id);
  assert.ok(themeIds.includes('crimson'));
  assert.ok(themeIds.includes('emerald'));
  assert.ok(themeIds.includes('amber'));

  const sanitized = sanitizePlayerCosmetics({
    nameStyleId: 'not_real',
    profileThemeId: 'crimson',
    containerShapeId: 'chamfer',
    tagIds: ['vip', 'supreme', 'dj', 'extra_tag', 'vip'],
    avatarDeco: 'crown',
    statusBubble: '  In tower\u0000  ',
  });
  assert.equal(sanitized.nameStyleId, DEFAULT_PLAYER_COSMETICS.nameStyleId);
  assert.equal(sanitized.profileThemeId, 'crimson');
  assert.equal(sanitized.containerShapeId, 'chamfer');
  assert.deepEqual(sanitized.tagIds, ['vip', 'supreme', 'dj']);
  assert.equal(sanitized.avatarDeco, 'crown');
  assert.equal(sanitized.statusBubble, 'In tower');

  assert.equal(resolvePlayerRoleBadge({ isMod: true, premiumActive: false }).id, 'moderator');
  assert.equal(resolvePlayerRoleBadge({ isAdmin: true }).id, 'celestial');
  assert.equal(resolvePlayerRoleBadge({ name: 'Nieves1' }).id, 'celestial');
  assert.equal(resolvePlayerRoleBadge({ premiumActive: true, level: 20 }).id, 'vip');
  assert.equal(resolvePlayerRoleBadge({ premiumActive: false, level: 20 }).id, 'hunter');

  // Owner defaults: Celestial, Active, Royal, Support, Supreme (even if legacy ['vip','supreme'] stored)
  const ownerTags = resolveDisplayedProfileTags({ name: 'Nieves1', level: 100 }, ['vip', 'supreme'], true).map(
    (t) => t.id
  );
  assert.deepEqual(ownerTags, ['celestial', 'active', 'royal', 'support', 'supreme']);

  // Mod defaults: Moderator, Staff, Support, Updates
  const modTags = resolveDisplayedProfileTags({ isMod: true, level: 50 }).map((t) => t.id);
  assert.deepEqual(modTags, ['moderator', 'staff', 'support', 'updates']);

  // Regular free player: Hunter + Elite only
  const freeTags = resolveDisplayedProfileTags({ premiumActive: false, level: 25 }).map((t) => t.id);
  assert.deepEqual(freeTags, ['hunter', 'elite']);

  // Top 10 regular player: Hunter + Elite + Veteran + Mythic
  assert.equal(isPlayerInTopTen({ wealth: { position: 7 } }), true);
  assert.equal(isPlayerInTopTen({ wealth: { position: 15 } }), false);
  const top10FreeTags = resolveDisplayedProfileTags({
    premiumActive: false,
    rankings: { floor: { position: 4 } },
    level: 80,
  }).map((t) => t.id);
  assert.deepEqual(top10FreeTags, ['hunter', 'elite', 'veteran', 'mythic']);

  // Role locks on tag selection + server sanitization
  const premAccess = resolvePlayerAccessTier({ premiumActive: true, isTopTen: false });
  assert.equal(canUseGoldTag('moderator', premAccess).allowed, false);
  assert.equal(canUseGoldTag('staff', premAccess).allowed, false);
  assert.equal(canUseGoldTag('support', premAccess).allowed, false);
  assert.equal(canUseGoldTag('updates', premAccess).allowed, false);
  assert.equal(canUseGoldTag('veteran', premAccess).allowed, false);
  assert.equal(canUseGoldTag('mythic', premAccess).allowed, false);
  assert.equal(canUseGoldTag('celestial', premAccess).allowed, false);
  assert.equal(canUseGoldTag('dj', premAccess).allowed, true);

  const sanitizedPrem = sanitizePlayerCosmetics(
    { tagIds: ['moderator', 'veteran', 'celestial', 'dj', 'supreme'] },
    premAccess
  );
  assert.deepEqual(sanitizedPrem.tagIds, ['dj', 'supreme']);

  const stored = { u1: sanitized };
  assert.equal(getEffectivePlayerCosmetics('u1', false, stored), null);
  assert.equal(getEffectivePlayerCosmetics('u1', false, stored, true)?.profileThemeId, 'crimson');
  assert.equal(getEffectivePlayerCosmetics('u1', true, stored)?.profileThemeId, 'crimson');
  assert.equal(getEffectivePlayerCosmetics('u2', true, stored)?.nameStyleId, 'gold_foil');

  assert.equal(resolveActiveAppTheme(false, true, 'u1', stored), 'gold');
  assert.equal(resolveActiveAppTheme(true, false, 'u1', stored), 'gold');
  assert.equal(resolveActiveAppTheme(true, false, 'u1', stored, null, true), 'crimson');
  assert.equal(resolveActiveAppTheme(true, true, 'u1', stored), 'crimson');
  assert.equal(resolveActiveAppTheme(true, true, 'u1', stored, 'emerald'), 'emerald');
});

import {
  ARMOR_SET_SLOTS,
  canDropItemOnSlot,
  normalizeEquipSlot,
  resolveInventoryStackWithCatalog,
  sumEquippedStatBonuses,
} from './gameRules';

test('Armor Set helpers normalize slots, enrich inventory from catalog, and validate drag-and-drop', () => {
  assert.deepEqual([...ARMOR_SET_SLOTS], ['helmet', 'chestplate', 'boots', 'weapon', 'offhand', 'tool']);
  assert.equal(normalizeEquipSlot('chest'), 'chestplate');
  assert.equal(normalizeEquipSlot('shield'), 'offhand');
  assert.equal(normalizeEquipSlot(null, 'weapon'), 'weapon');

  const catalog: ShopEntry[] = [
    {
      id: 'titan_plate',
      name: 'Titan Chestplate',
      shelfKey: 'armor',
      shelfLabel: 'Armor',
      type: 'armor',
      slot: 'chestplate',
      currency: 'solars',
      price: 1800,
      levelReq: 20,
      rarity: 'rare',
      desc: 'Heavy forged chest armor.',
      image: '/bot-proxy/assets/items/titan_plate.png',
      statBonuses: { def: 32, maxHp: 120 },
      colors: ['#5bc0ff', '#102438'],
    },
  ];

  const enriched = resolveInventoryStackWithCatalog(
    { id: 'titan_plate', name: 'Titan Chestplate', type: 'armor', slot: null, rarity: 'rare', qty: 1 },
    catalog
  );
  assert.equal(enriched.slot, 'chestplate');
  assert.equal(enriched.image, '/bot-proxy/assets/items/titan_plate.png');
  assert.equal(enriched.statBonuses?.def, 32);

  assert.equal(canDropItemOnSlot(enriched, 'chestplate', catalog).allowed, true);
  assert.equal(canDropItemOnSlot(enriched, 'helmet', catalog).allowed, false);

  const totals = sumEquippedStatBonuses({
    chestplate: enriched,
    weapon: {
      id: 'blade',
      name: 'Blade',
      type: 'weapon',
      slot: 'weapon',
      rarity: 'epic',
      qty: 1,
      statBonuses: { str: 40, def: 8 },
    },
  });
  assert.equal(totals.def, 40);
  assert.equal(totals.str, 40);
  assert.equal(totals.maxHp, 120);
});

import { buildAppRouteUrl, parseAppRoute } from './navigation';
import { checkShopPurchaseEligibility, computeEquipStatDelta } from './gameRules';

test('parseAppRoute and buildAppRouteUrl handle deep-linked tabs, guilds, players, characters, and profile subtabs', () => {
  assert.deepEqual(parseAppRoute('/'), { tab: 'home' });
  assert.deepEqual(parseAppRoute('/shop'), { tab: 'shop' });
  assert.deepEqual(parseAppRoute('/season', '?char=kim_dokja'), {
    tab: 'season',
    characterId: 'kim_dokja',
  });
  assert.deepEqual(parseAppRoute('/guilds/shadow_covenant'), {
    tab: 'guilds',
    guildId: 'shadow_covenant',
  });
  assert.deepEqual(parseAppRoute('/players/234801%2B1'), {
    tab: 'player',
    playerUid: '234801+1',
  });
  assert.deepEqual(parseAppRoute('/profile/style'), {
    tab: 'profile',
    profileSubTab: 'style',
  });
  assert.deepEqual(parseAppRoute('/unknown/route'), { tab: 'home' });

  assert.equal(buildAppRouteUrl({ tab: 'guilds', guildId: 'emberwake' }), '/guilds/emberwake');
  assert.equal(buildAppRouteUrl({ tab: 'season', characterId: 'sung jinwoo' }), '/season?char=sung%20jinwoo');
  assert.equal(buildAppRouteUrl({ tab: 'profile', profileSubTab: 'settings' }), '/profile/settings');
});

test('computeEquipStatDelta computes exact upgrades, downgrades, and empty-slot gains', () => {
  const candidate = {
    id: 'monarch_blade',
    name: 'Monarch Blade',
    type: 'weapon',
    slot: 'weapon',
    rarity: 'mythic',
    qty: 1,
    statBonuses: { str: 55, agi: 12, def: 4 },
  };
  const current = {
    id: 'iron_sword',
    name: 'Iron Sword',
    type: 'weapon',
    slot: 'weapon',
    rarity: 'common',
    qty: 1,
    statBonuses: { str: 20, def: 10 },
  };

  const deltas = computeEquipStatDelta(candidate, current);
  assert.deepEqual(
    deltas.map((d) => [d.stat, d.delta]),
    [
      ['str', 35],
      ['agi', 12],
      ['def', -6],
    ]
  );

  const emptySlotDeltas = computeEquipStatDelta(candidate, null);
  assert.equal(emptySlotDeltas.find((d) => d.stat === 'str')?.delta, 55);
});

test('checkShopPurchaseEligibility validates level lock and currency shortfalls accurately', () => {
  const sword = { price: 5000, currency: 'solars' as const, levelReq: 30 };

  assert.equal(
    checkShopPurchaseEligibility(sword, { signedIn: false, level: 1, solars: 0, gems: 0 }).canBuy,
    true
  );

  const lowLevel = checkShopPurchaseEligibility(sword, {
    signedIn: true,
    level: 12,
    solars: 9000,
    gems: 0,
  });
  assert.equal(lowLevel.canBuy, false);
  assert.equal(lowLevel.levelLocked, true);
  assert.equal(lowLevel.reason, 'Requires Lv 30');

  const broke = checkShopPurchaseEligibility(sword, {
    signedIn: true,
    level: 40,
    solars: 3200,
    gems: 0,
  });
  assert.equal(broke.canBuy, false);
  assert.equal(broke.insufficientFunds, true);
  assert.equal(broke.missingAmount, 1800);
  assert.equal(broke.reason, 'Need 1,800 more Solars');

  const ok = checkShopPurchaseEligibility(sword, {
    signedIn: true,
    level: 40,
    solars: 6000,
    gems: 0,
  });
  assert.equal(ok.canBuy, true);
  assert.equal(ok.reason, undefined);
});



