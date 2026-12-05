import { QUALITY_OPTIONS } from '../data/albionData';
import {
  Enchantment,
  FarmProductDef,
  ItemQuality,
  LaborerDef,
  RoadEdge,
  RoadGraph,
  RoadNode,
  TaxMode,
  Tier,
} from '../types/albion';

export function formatSilver(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  return rounded.toLocaleString('en-US');
}

export function formatCompactSilver(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}k`;
  return `${sign}${Math.round(abs)}`;
}

/**
 * Albion Market Tax + Setup Fee:
 * Premium: 4% Sales Tax + 2.5% Setup Fee = 6.5% total deduction
 * Non-Premium: 8% Sales Tax + 2.5% Setup Fee = 10.5% total deduction
 */
export function getTaxRate(taxMode: TaxMode): number {
  return taxMode === 'premium' ? 0.065 : 0.105;
}

export function applyMarketTax(grossSilver: number, taxMode: TaxMode): number {
  return Math.max(0, grossSilver * (1 - getTaxRate(taxMode)));
}

// --- MODULE 1: FARMING & LABORER MATH ---

export interface FarmingCalculationInput {
  product: FarmProductDef;
  plotCount: number;
  useFocus: boolean;
  hasPremium: boolean;
  seedPrice: number;
  productSellPrice: number;
  feedPrice: number;
  taxMode: TaxMode;
}

export interface FarmingCalculationResult {
  dailyCycles: number;
  dailyYieldQty: number;
  grossHarvestSilver: number;
  netHarvestSilver: number;
  netSeedCostPerDay: number;
  feedCostPerDay: number;
  totalDailyCost: number;
  dailyNetProfit: number;
  dailyFocusUsed: number;
  silverPerFocus: number;
  paybackDays: number;
  totalConstructionCost: number;
}

export function calculateFarmingEconomics(input: FarmingCalculationInput): FarmingCalculationResult {
  const {
    product,
    plotCount,
    useFocus,
    hasPremium,
    seedPrice,
    productSellPrice,
    feedPrice,
    taxMode,
  } = input;

  const plots = Math.max(1, plotCount);
  // Standard island cycle is ~1 harvest per day for 22h crops/pastures, scaled by 24/growthHours for multi-day kennels
  const dailyCycles = Math.min(1, 24 / Math.max(1, product.growthHours));
  const yieldMultiplier = hasPremium ? 1.5 : 1.0;

  // For crops/herbs/milk/eggs, premium gives +50% yield; for saddled mounts, yield is 1 mount per cycle
  const isMount = product.baseYieldPerPlot === 1;
  const yieldPerPlotPerCycle = isMount
    ? 1
    : product.baseYieldPerPlot * yieldMultiplier;

  const dailyYieldQty = plots * yieldPerPlotPerCycle * dailyCycles;
  const grossHarvestSilver = dailyYieldQty * productSellPrice;
  const netHarvestSilver = applyMarketTax(grossHarvestSilver, taxMode);

  // Seed/offspring replacement net of return chance
  const returnChance = useFocus
    ? product.focusSeedReturnChance
    : product.baseSeedReturnChance;
  const effectiveSeedUnitCost = Math.min(
    seedPrice > 0 ? seedPrice : product.seedCostFixed ?? 0,
    product.seedCostFixed ?? Number.MAX_SAFE_INTEGER,
  );
  // If returnChance > 1.0 (like 1.40), you actually generate surplus seeds worth 90% after tax/market
  const netSeedsNeededPerPlotCycle = 1 - returnChance;
  const netSeedCostPerDay =
    plots * dailyCycles * netSeedsNeededPerPlotCycle * effectiveSeedUnitCost;

  const feedCostPerDay =
    product.feedPerDay && product.feedPerDay > 0
      ? plots * product.feedPerDay * feedPrice
      : 0;

  const totalDailyCost = netSeedCostPerDay + feedCostPerDay;
  const dailyNetProfit = netHarvestSilver - totalDailyCost;

  const dailyFocusUsed = useFocus ? plots * product.focusCostPerPlot * dailyCycles : 0;

  // Compare profit with focus vs without focus to compute true Silver/Focus value
  let silverPerFocus = 0;
  if (useFocus && dailyFocusUsed > 0) {
    const noFocusSeedCost =
      plots * dailyCycles * (1 - product.baseSeedReturnChance) * effectiveSeedUnitCost;
    const noFocusProfit = netHarvestSilver - (noFocusSeedCost + feedCostPerDay);
    const focusMarginalGain = dailyNetProfit - noFocusProfit;
    silverPerFocus = focusMarginalGain / dailyFocusUsed;
  }

  const totalConstructionCost = plots * product.plotConstructionCost;
  const paybackDays =
    dailyNetProfit > 0 ? totalConstructionCost / dailyNetProfit : Infinity;

  return {
    dailyCycles,
    dailyYieldQty,
    grossHarvestSilver,
    netHarvestSilver,
    netSeedCostPerDay,
    feedCostPerDay,
    totalDailyCost,
    dailyNetProfit,
    dailyFocusUsed,
    silverPerFocus,
    paybackDays,
    totalConstructionCost,
  };
}

export interface LaborerCalculationInput {
  laborer: LaborerDef;
  tier: Tier;
  happinessPct: number; // 100 to 150
  housesCount: number;
  laborersPerHouse: number; // typically 3
  filledJournalPrice: number;
  emptyJournalPrice: number;
  returnedResourcePrices: Record<string, number>;
  taxMode: TaxMode;
}

export interface LaborerCalculationResult {
  totalLaborers: number;
  yieldMultiplier: number;
  grossReturnPerJournal: number;
  netReturnPerJournal: number;
  emptyJournalRecovery: number;
  profitPerJournal: number;
  dailyProfitPerHouse: number;
  dailyTotalProfit: number;
  roiPct: number;
}

export function calculateLaborerEconomics(input: LaborerCalculationInput): LaborerCalculationResult {
  const {
    laborer,
    tier,
    happinessPct,
    housesCount,
    laborersPerHouse,
    filledJournalPrice,
    emptyJournalPrice,
    returnedResourcePrices,
    taxMode,
  } = input;

  const yieldMultiplier = Math.max(1, Math.min(1.5, happinessPct / 100));
  const bundles = laborer.returnsByTier[tier] ?? [];

  let grossReturnPerJournal = 0;
  for (const b of bundles) {
    const unitPrice = returnedResourcePrices[b.itemId] ?? 0;
    grossReturnPerJournal += b.avgQtyAt100 * yieldMultiplier * unitPrice;
  }

  const isMercenary = laborer.type === 'Mercenary';
  // Mercenary returns pure silver (no market tax)
  const netReturnPerJournal = isMercenary
    ? grossReturnPerJournal
    : applyMarketTax(grossReturnPerJournal, taxMode);

  const emptyJournalRecovery = applyMarketTax(emptyJournalPrice, taxMode);
  const profitPerJournal =
    netReturnPerJournal + emptyJournalRecovery - filledJournalPrice;

  const perHouse = Math.max(1, laborersPerHouse);
  const totalLaborers = Math.max(1, housesCount) * perHouse;
  const dailyProfitPerHouse = profitPerJournal * perHouse;
  const dailyTotalProfit = profitPerJournal * totalLaborers;
  const roiPct =
    filledJournalPrice > 0 ? (profitPerJournal / filledJournalPrice) * 100 : 0;

  return {
    totalLaborers,
    yieldMultiplier,
    grossReturnPerJournal,
    netReturnPerJournal,
    emptyJournalRecovery,
    profitPerJournal,
    dailyProfitPerHouse,
    dailyTotalProfit,
    roiPct,
  };
}

// --- MODULE 2: ROADS OF AVALON BFS & URL HASH COMPRESSION ---

export interface ShortestPathResult {
  found: boolean;
  nodeIds: string[];
  edgeIds: string[];
  hops: number;
}

/**
 * Breadth-First Search shortest path ignoring expired portals (expiresAt <= nowMs)
 * and depleted portals (chargesRemaining <= 0).
 * Roads portals are treated as bidirectional links.
 */
export function findShortestSafePath(
  graph: RoadGraph,
  startNodeId: string,
  targetNodeIdOrRoyal: string | 'NEAREST_ROYAL',
  nowMs: number = Date.now(),
): ShortestPathResult {
  const nodeMap = new Map<string, RoadNode>();
  for (const n of graph.nodes) nodeMap.set(n.id, n);

  if (!nodeMap.has(startNodeId)) {
    return { found: false, nodeIds: [], edgeIds: [], hops: 0 };
  }

  const isTarget = (nodeId: string): boolean => {
    const node = nodeMap.get(nodeId);
    if (!node) return false;
    if (targetNodeIdOrRoyal === 'NEAREST_ROYAL') {
      return node.zoneType === 'Royal City';
    }
    return node.id === targetNodeIdOrRoyal;
  };

  if (isTarget(startNodeId)) {
    return { found: true, nodeIds: [startNodeId], edgeIds: [], hops: 0 };
  }

  const adj = new Map<string, { neighborId: string; edgeId: string }[]>();
  for (const edge of graph.edges) {
    if (edge.expiresAt <= nowMs || edge.chargesRemaining <= 0) continue;
    const listA = adj.get(edge.fromId) ?? [];
    listA.push({ neighborId: edge.toId, edgeId: edge.id });
    adj.set(edge.fromId, listA);

    const listB = adj.get(edge.toId) ?? [];
    listB.push({ neighborId: edge.fromId, edgeId: edge.id });
    adj.set(edge.toId, listB);
  }

  const visited = new Set<string>([startNodeId]);
  const parent = new Map<string, { prevNodeId: string; edgeId: string }>();
  const queue: string[] = [startNodeId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors = adj.get(curr) ?? [];
    for (const next of neighbors) {
      if (visited.has(next.neighborId)) continue;
      visited.add(next.neighborId);
      parent.set(next.neighborId, { prevNodeId: curr, edgeId: next.edgeId });

      if (isTarget(next.neighborId)) {
        const nodeIds: string[] = [next.neighborId];
        const edgeIds: string[] = [];
        let trace = next.neighborId;
        while (trace !== startNodeId) {
          const p = parent.get(trace)!;
          edgeIds.unshift(p.edgeId);
          nodeIds.unshift(p.prevNodeId);
          trace = p.prevNodeId;
        }
        return {
          found: true,
          nodeIds,
          edgeIds,
          hops: edgeIds.length,
        };
      }
      queue.push(next.neighborId);
    }
  }

  return { found: false, nodeIds: [], edgeIds: [], hops: 0 };
}

export function encodeMapToHash(graph: RoadGraph): string {
  const json = JSON.stringify(graph);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `#map=${b64}`;
}

export function decodeMapFromHash(hash: string): RoadGraph | null {
  try {
    const clean = hash.startsWith('#map=') ? hash.slice(5) : hash;
    if (!clean) return null;
    const padded = clean.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((clean.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as RoadGraph;
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function formatCountdownHMS(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00:00';
  const totalSec = Math.floor(msRemaining / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

// --- MODULE 3: PVP LOOT SPLIT MATH ---

export interface LootSplitInput {
  grossLootSilver: number;
  guildTaxPct: number; // 0-100
  repairCostSilver: number;
  scoutCutPct: number; // 0-100 (or flat bag/scout cut %)
  partySize: number;
  applyMarketSellTax: boolean;
  taxMode: TaxMode;
}

export interface LootSplitResult {
  effectiveGross: number;
  marketTaxDeducted: number;
  guildTaxSilver: number;
  scoutCutSilver: number;
  repairCostSilver: number;
  netDistributable: number;
  perPlayerPayout: number;
}

export function calculateLootSplit(input: LootSplitInput): LootSplitResult {
  const gross = Math.max(0, input.grossLootSilver);
  const marketTaxDeducted = input.applyMarketSellTax
    ? gross * getTaxRate(input.taxMode)
    : 0;
  const afterMarket = Math.max(0, gross - marketTaxDeducted);
  const guildTaxSilver = afterMarket * (Math.max(0, Math.min(100, input.guildTaxPct)) / 100);
  const scoutCutSilver = afterMarket * (Math.max(0, Math.min(100, input.scoutCutPct)) / 100);
  const repairs = Math.max(0, input.repairCostSilver);
  const netDistributable = Math.max(
    0,
    afterMarket - guildTaxSilver - scoutCutSilver - repairs,
  );
  const players = Math.max(1, Math.floor(input.partySize));
  const perPlayerPayout = netDistributable / players;

  return {
    effectiveGross: gross,
    marketTaxDeducted,
    guildTaxSilver,
    scoutCutSilver,
    repairCostSilver: repairs,
    netDistributable,
    perPlayerPayout,
  };
}

export function formatDiscordLootSplitMessage(
  city: string,
  partySize: number,
  result: LootSplitResult,
): string {
  return [
    `**Albion PvP Loot Split (${city})**`,
    `Gross Loot: **${formatSilver(result.effectiveGross)}** silver`,
    result.marketTaxDeducted > 0
      ? `Market Tax: -${formatSilver(result.marketTaxDeducted)} silver`
      : null,
    result.guildTaxSilver > 0
      ? `Guild Tax: -${formatSilver(result.guildTaxSilver)} silver`
      : null,
    result.scoutCutSilver > 0
      ? `Scout / Bag Cut: -${formatSilver(result.scoutCutSilver)} silver`
      : null,
    result.repairCostSilver > 0
      ? `Repairs: -${formatSilver(result.repairCostSilver)} silver`
      : null,
    `Net Pool: **${formatSilver(result.netDistributable)}** silver`,
    `Split (${partySize} players): **${formatSilver(result.perPlayerPayout)} silver / player**`,
  ]
    .filter(Boolean)
    .join('\n');
}

// --- MODULE 4: ITEM POWER (IP) SIMULATOR MATH ---

export interface PieceIpInput {
  tier: Tier;
  enchant: Enchantment;
  quality: ItemQuality;
  masteryLevel: number; // 0-120
  primarySpecLevel: number; // 0-120
  crossSpecBonusLevels: number; // 0-360
  overcharge: boolean;
}

/**
 * Exact Albion Online Item Power Math:
 * - Base IP by Tier: T4=700, T5=800, T6=900, T7=1000, T8=1100
 * - Enchantment: +100 IP per enchantment level (.1 to .4)
 * - Quality: Normal +0, Good +20, Outstanding +40, Excellent +60, Masterpiece +100
 * - Mastery: +0.2 IP per level (0-120)
 * - Primary Spec: +2.0 IP per level (0-120)
 * - Cross Spec: +0.2 IP per level (0-360)
 * - Mastery Modifier on Tier (T5 +5%, T6 +10%, T7 +15%, T8 +20%) applied to Destiny Board IP bonus!
 * - Overcharge: +100 IP
 */
export function calculatePieceIp(input: PieceIpInput): {
  baseTierIp: number;
  enchantIp: number;
  qualityIp: number;
  destinyBoardIp: number;
  masteryTierBonusIp: number;
  overchargeIp: number;
  totalIp: number;
} {
  const baseTierIp = 300 + input.tier * 100; // T4=700, T5=800, T6=900, T7=1000, T8=1100
  const enchantIp = input.enchant * 100;
  const qualityIp = QUALITY_OPTIONS.find((q) => q.value === input.quality)?.ipBonus ?? 0;

  const mastery = Math.max(0, Math.min(120, input.masteryLevel));
  const spec = Math.max(0, Math.min(120, input.primarySpecLevel));
  const cross = Math.max(0, Math.min(360, input.crossSpecBonusLevels));

  const destinyBoardIp = mastery * 0.2 + spec * 2.0 + cross * 0.2;
  const masteryModifierByTier: Record<Tier, number> = {
    4: 0,
    5: 0.05,
    6: 0.1,
    7: 0.15,
    8: 0.2,
  };
  const masteryTierBonusIp = destinyBoardIp * (masteryModifierByTier[input.tier] ?? 0);
  const overchargeIp = input.overcharge ? 100 : 0;

  const totalIp = Math.round(
    baseTierIp + enchantIp + qualityIp + destinyBoardIp + masteryTierBonusIp + overchargeIp,
  );

  return {
    baseTierIp,
    enchantIp,
    qualityIp,
    destinyBoardIp: Math.round(destinyBoardIp),
    masteryTierBonusIp: Math.round(masteryTierBonusIp),
    overchargeIp,
    totalIp,
  };
}

/**
 * Computes Average IP across combat slots:
 * 1H Weapon + Offhand + Head + Chest + Feet + Cape = 6 slots.
 * 2H Weapon counts double (weight 2) + Head + Chest + Feet + Cape = 6 weights total!
 */
export function calculateAverageBuildIp(params: {
  mainhandIp: number;
  isTwoHanded: boolean;
  offhandIp: number;
  headIp: number;
  chestIp: number;
  feetIp: number;
  capeIp: number;
}): number {
  if (params.isTwoHanded) {
    return Math.round(
      (params.mainhandIp * 2 +
        params.headIp +
        params.chestIp +
        params.feetIp +
        params.capeIp) /
        6,
    );
  }
  return Math.round(
    (params.mainhandIp +
      params.offhandIp +
      params.headIp +
      params.chestIp +
      params.feetIp +
      params.capeIp) /
      6,
  );
}

// --- MODULE 5: FOCUS EFFICIENCY & SPEC PAYBACK ---

export interface FocusCalcInput {
  masteryLevel: number; // 0-100
  primarySpecLevel: number; // 0-100
  mutualSpecLevel: number; // 0-100 (or total cross-spec sum)
  baseFocusCost: number;
}

export interface FocusCalcResult {
  totalFocusEfficiency: number;
  actualFocusCost: number;
  focusReductionPct: number;
  craftsPer10kFocus: number;
}

/**
 * Albion Focus Formula:
 * Mastery: +30 Focus Cost Efficiency / level
 * Primary Spec: +250 Focus Cost Efficiency / level
 * Mutual/Cross Spec: +30 Focus Cost Efficiency / level
 * Actual Focus Cost = Base Focus Cost * 0.5 ^ (Total Focus Efficiency / 10000)
 */
export function calculateFocusCost(input: FocusCalcInput): FocusCalcResult {
  const mastery = Math.max(0, Math.min(100, input.masteryLevel));
  const primary = Math.max(0, Math.min(100, input.primarySpecLevel));
  const mutual = Math.max(0, Math.min(700, input.mutualSpecLevel));
  const base = Math.max(1, input.baseFocusCost);

  const totalFocusEfficiency = mastery * 30 + primary * 250 + mutual * 30;
  const actualFocusCost = base * Math.pow(0.5, totalFocusEfficiency / 10000);
  const focusReductionPct = (1 - actualFocusCost / base) * 100;
  const craftsPer10kFocus = 10000 / Math.max(1, actualFocusCost);

  return {
    totalFocusEfficiency,
    actualFocusCost,
    focusReductionPct,
    craftsPer10kFocus,
  };
}

export function calculateSpecPaybackDays(params: {
  investmentSilver: number;
  silverPer10kFocusBefore: number;
  silverPer10kFocusAfter: number;
}): {
  dailyFocusGain: number;
  paybackDays: number;
} {
  const dailyGain = Math.max(
    0,
    params.silverPer10kFocusAfter - params.silverPer10kFocusBefore,
  );
  const paybackDays =
    dailyGain > 0 ? params.investmentSilver / dailyGain : Infinity;
  return { dailyFocusGain: dailyGain, paybackDays };
}

// --- MODULE 6: GATHERING YIELD MATH ---

export interface GatheringInput {
  tier: Tier;
  gearBonusPct: number; // 0 to 70
  toolBonusPct: number; // 0 (Standard) or 10 / 15 / 20 (Avalonian)
  hasPorkPie: boolean; // +15%
  hasPremium: boolean; // +50%
  nodesPerHour: number;
  baseUnitsPerNode: number; // e.g., 5 ticks avg
  baseFamePerUnit: number;
  unitSellPrice: number;
  taxMode: TaxMode;
  applyTax: boolean;
}

export interface GatheringResult {
  totalYieldBonusPct: number;
  yieldMultiplier: number;
  unitsPerHour: number;
  grossSilverPerHour: number;
  netSilverPerHour: number;
  famePerHour: number;
}

export function calculateGatheringYield(input: GatheringInput): GatheringResult {
  const pieBonus = input.hasPorkPie ? 15 : 0;
  const premBonus = input.hasPremium ? 50 : 0;
  const totalYieldBonusPct =
    Math.max(0, input.gearBonusPct) +
    Math.max(0, input.toolBonusPct) +
    pieBonus +
    premBonus;
  const yieldMultiplier = 1 + totalYieldBonusPct / 100;
  const unitsPerHour =
    Math.max(0, input.nodesPerHour) *
    Math.max(1, input.baseUnitsPerNode) *
    yieldMultiplier;
  const grossSilverPerHour = unitsPerHour * Math.max(0, input.unitSellPrice);
  const netSilverPerHour = input.applyTax
    ? applyMarketTax(grossSilverPerHour, input.taxMode)
    : grossSilverPerHour;
  const famePerHour = unitsPerHour * Math.max(0, input.baseFamePerUnit);

  return {
    totalYieldBonusPct,
    yieldMultiplier,
    unitsPerHour,
    grossSilverPerHour,
    netSilverPerHour,
    famePerHour,
  };
}
