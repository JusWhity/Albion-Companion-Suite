import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMarketTax,
  calculateAverageBuildIp,
  calculateFarmingEconomics,
  calculateFocusCost,
  calculateGatheringYield,
  calculateLaborerEconomics,
  calculateLootSplit,
  calculatePieceIp,
  calculateSpecPaybackDays,
  decodeMapFromHash,
  encodeMapToHash,
  findShortestSafePath,
} from './albionMath';
import { FARM_PRODUCTS, LABORER_DEFS } from '../data/albionData';
import { RoadGraph } from '../types/albion';

test('tax calculation deducts 6.5% for premium and 10.5% for non-premium', () => {
  assert.equal(Math.round(applyMarketTax(100000, 'premium')), 93500);
  assert.equal(Math.round(applyMarketTax(100000, 'non-premium')), 89500);
});

test('farming economics handles focus seed return and premium +50% yield', () => {
  const carrots = FARM_PRODUCTS.find((p) => p.id === 'carrot')!;
  const res = calculateFarmingEconomics({
    product: carrots,
    plotCount: 16,
    useFocus: true,
    hasPremium: true,
    seedPrice: 2000,
    productSellPrice: 400,
    feedPrice: 0,
    taxMode: 'premium',
  });
  // 16 plots * 9 * 1.5 = 216 carrots
  assert.equal(res.dailyYieldQty, 216);
  assert.equal(res.dailyFocusUsed, 16000);
  assert.ok(res.dailyNetProfit > 0);
  assert.ok(res.paybackDays > 0 && Number.isFinite(res.paybackDays));
});

test('laborer economics scales with happiness 100%-150%', () => {
  const tinker = LABORER_DEFS.find((l) => l.type === 'Tinker')!;
  const res100 = calculateLaborerEconomics({
    laborer: tinker,
    tier: 5,
    happinessPct: 100,
    housesCount: 2,
    laborersPerHouse: 3,
    filledJournalPrice: 30000,
    emptyJournalPrice: 3800,
    returnedResourcePrices: { T5_METALBAR: 2850, T5_CLOTH: 2680, T5_LEATHER: 2980 },
    taxMode: 'premium',
  });
  const res150 = calculateLaborerEconomics({
    laborer: tinker,
    tier: 5,
    happinessPct: 150,
    housesCount: 2,
    laborersPerHouse: 3,
    filledJournalPrice: 30000,
    emptyJournalPrice: 3800,
    returnedResourcePrices: { T5_METALBAR: 2850, T5_CLOTH: 2680, T5_LEATHER: 2980 },
    taxMode: 'premium',
  });
  assert.equal(res150.totalLaborers, 6);
  assert.ok(res150.dailyTotalProfit > res100.dailyTotalProfit);
});

test('Roads of Avalon BFS ignores expired portals and finds shortest safe route to Royal City', () => {
  const now = 1_000_000;
  const graph: RoadGraph = {
    nodes: [
      { id: 'n1', name: 'Conel-Osum', zoneType: 'Roads Blue Chest', tier: 6, x: 0, y: 0 },
      { id: 'n2', name: 'ExpiredShortcut', zoneType: 'Roads Green Chest', tier: 4, x: 1, y: 0 },
      { id: 'n3', name: 'SafeHop', zoneType: 'Roads Hideout Zone', tier: 7, x: 0, y: 1 },
      { id: 'royal', name: 'Fort Sterling', zoneType: 'Royal City', tier: 4, x: 2, y: 1 },
    ],
    edges: [
      { id: 'e1', fromId: 'n1', toId: 'n2', portalSize: '7-man', chargesRemaining: 5, expiresAt: now + 60000 },
      { id: 'e2', fromId: 'n2', toId: 'royal', portalSize: '7-man', chargesRemaining: 5, expiresAt: now - 1000 }, // EXPIRED
      { id: 'e3', fromId: 'n1', toId: 'n3', portalSize: '20-man', chargesRemaining: 10, expiresAt: now + 3600000 },
      { id: 'e4', fromId: 'n3', toId: 'royal', portalSize: '20-man', chargesRemaining: 10, expiresAt: now + 3600000 },
    ],
  };

  const path = findShortestSafePath(graph, 'n1', 'NEAREST_ROYAL', now);
  assert.equal(path.found, true);
  assert.deepEqual(path.nodeIds, ['n1', 'n3', 'royal']);
  assert.equal(path.hops, 2);

  // Hash round-trip
  const encoded = encodeMapToHash(graph);
  const decoded = decodeMapFromHash(encoded);
  assert.deepEqual(decoded, graph);
});

test('PvP Loot Split deducts taxes/repairs and splits evenly', () => {
  const split = calculateLootSplit({
    grossLootSilver: 10_000_000,
    guildTaxPct: 10,
    repairCostSilver: 500_000,
    scoutCutPct: 5,
    partySize: 5,
    applyMarketSellTax: false,
    taxMode: 'premium',
  });
  // 10M - 1M guild - 500k scout - 500k repairs = 8M / 5 = 1.6M
  assert.equal(split.netDistributable, 8_000_000);
  assert.equal(split.perPlayerPayout, 1_600_000);
});

test('Item Power simulator computes exact IP and 2H double-weight average', () => {
  const piece = calculatePieceIp({
    tier: 8,
    enchant: 3, // +300 -> 1400 base+enchant
    quality: 4, // Excellent +60 -> 1460
    masteryLevel: 100, // +20
    primarySpecLevel: 100, // +200
    crossSpecBonusLevels: 300, // +60 -> Destiny = 280; T8 +20% = 56 -> 336
    overcharge: true, // +100
  });
  assert.equal(piece.totalIp, 1400 + 60 + 280 + 56 + 100);

  const avg2h = calculateAverageBuildIp({
    mainhandIp: 1800,
    isTwoHanded: true,
    offhandIp: 0,
    headIp: 1500,
    chestIp: 1500,
    feetIp: 1500,
    capeIp: 1500,
  });
  assert.equal(avg2h, 1600);
});

test('Focus formula applies exact 0.5^(eff/10000) reduction and payback days', () => {
  // 100 mastery (3000) + 100 spec (25000) + 600 cross (18000) = 46000 eff
  // At Mastery 100 (3000) + Spec 100 (25000) + Mutual 0 = 28000 -> 0.5^2.8
  const res = calculateFocusCost({
    masteryLevel: 100,
    primarySpecLevel: 100,
    mutualSpecLevel: 0,
    baseFocusCost: 1000,
  });
  assert.equal(res.totalFocusEfficiency, 28000);
  const expected = 1000 * Math.pow(0.5, 2.8);
  assert.ok(Math.abs(res.actualFocusCost - expected) < 0.001);

  const payback = calculateSpecPaybackDays({
    investmentSilver: 10_000_000,
    silverPer10kFocusBefore: 500_000,
    silverPer10kFocusAfter: 1_500_000,
  });
  assert.equal(payback.paybackDays, 10);
});

test('Gathering yield stacks gear, tool, pie, and premium multipliers', () => {
  const gather = calculateGatheringYield({
    tier: 6,
    gearBonusPct: 50,
    toolBonusPct: 20,
    hasPorkPie: true,
    hasPremium: true,
    nodesPerHour: 30,
    baseUnitsPerNode: 5,
    baseFamePerUnit: 180,
    unitSellPrice: 2000,
    taxMode: 'premium',
    applyTax: false,
  });
  // Total bonus = 50+20+15+50 = 135% -> 2.35x -> 150 * 2.35 = 352.5 units/hr
  assert.equal(gather.totalYieldBonusPct, 135);
  assert.ok(Math.abs(gather.unitsPerHour - 352.5) < 0.001);
  assert.ok(Math.abs(gather.grossSilverPerHour - 705000) < 0.01);
});
