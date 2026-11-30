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

