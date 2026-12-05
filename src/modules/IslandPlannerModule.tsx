import React, { useEffect, useMemo, useState } from 'react';
import { Hammer, Home, Sprout } from 'lucide-react';
import { AlbionItemIcon } from '../components/AlbionItemIcon';
import { FARM_PRODUCTS, LABORER_DEFS, TIERS } from '../data/albionData';
import { resolveItemPrice } from '../services/albionApi';
import {
  FarmCategory,
  GlobalMarketSettings,
  LaborerType,
  Tier,
} from '../types/albion';
import {
  calculateFarmingEconomics,
  calculateLaborerEconomics,
  formatCompactSilver,
  formatSilver,
} from '../utils/albionMath';

interface IslandPlannerModuleProps {
  settings: GlobalMarketSettings;
  priceVersion: number;
  registerNeededItems: (itemIds: string[]) => void;
}

export const IslandPlannerModule: React.FC<IslandPlannerModuleProps> = ({
  settings,
  priceVersion,
  registerNeededItems,
}) => {
  const [activeTab, setActiveTab] = useState<'farming' | 'laborers'>('farming');
  const [islandCount, setIslandCount] = useState<number>(2);

  // Farming state
  const [farmCategory, setFarmCategory] = useState<FarmCategory>('crop');
  const [selectedProductId, setSelectedProductId] = useState<string>('pumpkin');
  const [plotCount, setPlotCount] = useState<number>(32);
  const [useFocusFarming, setUseFocusFarming] = useState<boolean>(true);
  const [hasPremiumYield, setHasPremiumYield] = useState<boolean>(true);

  // Laborer state
  const [selectedLaborerType, setSelectedLaborerType] = useState<LaborerType>('Tinker');
  const [journalTier, setJournalTier] = useState<Tier>(6);
  const [happinessPct, setHappinessPct] = useState<number>(150);
  const [housesPerIsland, setHousesPerIsland] = useState<number>(11);
  const [laborersPerHouse, setLaborersPerHouse] = useState<number>(3);

  // Sync plotCount default nicely when islandCount changes only if user clicks quick fill
  useEffect(() => {
    const ids = new Set<string>();
    FARM_PRODUCTS.forEach((p) => {
      ids.add(p.productId);
      ids.add(p.seedOrBabyId);
      if (p.feedId) ids.add(p.feedId);
    });
    LABORER_DEFS.forEach((l) => {
      TIERS.forEach((t) => {
        ids.add(`T${t}_${l.journalBaseId}_FULL`);
        ids.add(`T${t}_${l.journalBaseId}_EMPTY`);
        l.returnsByTier[t].forEach((r) => ids.add(r.itemId));
      });
    });
    registerNeededItems(Array.from(ids));
  }, [registerNeededItems]);

  const categoryProducts = useMemo(
    () => FARM_PRODUCTS.filter((p) => p.category === farmCategory),
    [farmCategory],
  );

  const selectedProduct = useMemo(
    () =>
      FARM_PRODUCTS.find((p) => p.id === selectedProductId) ??
      categoryProducts[0] ??
      FARM_PRODUCTS[0],
    [selectedProductId, categoryProducts],
  );

  const handleCategoryChange = (cat: FarmCategory) => {
    setFarmCategory(cat);
    const first = FARM_PRODUCTS.find((p) => p.category === cat);
    if (first) setSelectedProductId(first.id);
  };

  // Evaluate selected farming product + all items in category
  const farmCalculations = useMemo(() => {
    return categoryProducts.map((product) => {
      const productSell = resolveItemPrice(
        product.productId,
        settings.server,
        settings.city,
        1,
        settings.useLiveApi,
      ).effectivePrice;
      const seedMarket = resolveItemPrice(
        product.seedOrBabyId,
        settings.server,
        settings.city,
        1,
        settings.useLiveApi,
      ).effectivePrice;
      const feedMarket = product.feedId
        ? resolveItemPrice(
            product.feedId,
            settings.server,
            settings.city,
            1,
            settings.useLiveApi,
          ).effectivePrice
        : 0;

      const result = calculateFarmingEconomics({
        product,
        plotCount,
        useFocus: useFocusFarming,
        hasPremium: hasPremiumYield,
        seedPrice: seedMarket,
        productSellPrice: productSell,
        feedPrice: feedMarket,
        taxMode: settings.taxMode,
      });

      return {
        product,
        productSell,
        seedMarket,
        feedMarket,
        result,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    categoryProducts,
    plotCount,
    useFocusFarming,
    hasPremiumYield,
    settings,
    priceVersion,
  ]);

  const activeFarmRow =
    farmCalculations.find((r) => r.product.id === selectedProduct.id) ??
    farmCalculations[0];

  // Laborer calculations for selected + comparison across all 9 laborers
  const laborerComparison = useMemo(() => {
    const totalHouses = islandCount * housesPerIsland;
    return LABORER_DEFS.map((lab) => {
      const fullId = `T${journalTier}_${lab.journalBaseId}_FULL`;
      const emptyId = `T${journalTier}_${lab.journalBaseId}_EMPTY`;
      const filledPrice = resolveItemPrice(
        fullId,
        settings.server,
        settings.city,
        1,
        settings.useLiveApi,
      ).effectivePrice;
      const emptyPrice = resolveItemPrice(
        emptyId,
        settings.server,
        settings.city,
        1,
        settings.useLiveApi,
      ).effectivePrice;

      const returnedPrices: Record<string, number> = {};
      for (const bundle of lab.returnsByTier[journalTier]) {
        returnedPrices[bundle.itemId] = resolveItemPrice(
          bundle.itemId,
          settings.server,
          settings.city,
          1,
          settings.useLiveApi,
        ).effectivePrice;
      }

      const calc = calculateLaborerEconomics({
        laborer: lab,
        tier: journalTier,
        happinessPct,
        housesCount: totalHouses,
        laborersPerHouse,
        filledJournalPrice: filledPrice,
        emptyJournalPrice: emptyPrice,
        returnedResourcePrices: returnedPrices,
        taxMode: settings.taxMode,
      });

      return {
        laborer: lab,
        fullId,
        emptyId,
        filledPrice,
        emptyPrice,
        returnedPrices,
        calc,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    islandCount,
    housesPerIsland,
    laborersPerHouse,
    journalTier,
    happinessPct,
    settings,
    priceVersion,
  ]);

  const activeLaborerRow =
    laborerComparison.find((l) => l.laborer.type === selectedLaborerType) ??
    laborerComparison[0];

  return (
    <div className="space-y-6">
      {/* Sub-navigation & Island Count Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#161b22] border border-[#21262d] rounded-xl p-4">
        <div className="flex items-center gap-1 bg-[#0f1117] border border-[#21262d] rounded-lg p-1">
          <button
            type="button"
            onClick={() => setActiveTab('farming')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'farming'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sprout className="w-4 h-4" />
            <span>Farming & Animals</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('laborers')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'laborers'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Hammer className="w-4 h-4" />
            <span>Laborer Planner</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Home className="w-4 h-4 text-slate-400" />
            <label htmlFor="island-count-select" className="text-xs text-slate-300 font-medium">
              Islands Managed
            </label>
            <select
              id="island-count-select"
              value={islandCount}
              onChange={(e) => {
                const count = Number(e.target.value);
                setIslandCount(count);
                setPlotCount(count * 16);
              }}
              className="bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Island' : 'Islands'} ({n * 16} farm / {n * 11} house max)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {activeTab === 'farming' && (
        <>
          {/* Controls + KPI Strip */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Configuration Panel */}
            <section className="xl:col-span-5 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-5">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-100">
                  Plot Configuration
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Up to 16 farming plots per personal island · {settings.city} market
                </p>
              </div>

              {/* Category Tabs */}
              <div
                role="group"
                aria-label="Farming category"
                className="grid grid-cols-4 gap-1 bg-[#0f1117] border border-[#21262d] rounded-lg p-1"
              >
                {(
                  [
                    { id: 'crop', label: 'Crops' },
                    { id: 'herb', label: 'Herbs' },
                    { id: 'pasture', label: 'Pastures' },
                    { id: 'kennel', label: 'Kennels' },
                  ] as { id: FarmCategory; label: string }[]
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleCategoryChange(c.id)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
                      farmCategory === c.id
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {/* Product Selector + Plot Count */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="farm-product-select"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Crop / Animal
                  </label>
                  <select
                    id="farm-product-select"
                    value={selectedProduct.id}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    {categoryProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (T{p.tier})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="farm-plot-count"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Total Plots (Max {islandCount * 16})
                  </label>
                  <input
                    id="farm-plot-count"
                    type="number"
                    min={1}
                    max={96}
                    value={plotCount}
                    onChange={(e) =>
                      setPlotCount(Math.max(1, Math.min(96, Number(e.target.value) || 1)))
                    }
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setUseFocusFarming((v) => !v)}
                  aria-pressed={useFocusFarming}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                    useFocusFarming
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0f1117] border-[#21262d] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>Focus Water / Nurture</span>
                  <span className="font-mono font-semibold">
                    {useFocusFarming ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setHasPremiumYield((v) => !v)}
                  aria-pressed={hasPremiumYield}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                    hasPremiumYield
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0f1117] border-[#21262d] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>Premium Yield (+50%)</span>
                  <span className="font-mono font-semibold">
                    {hasPremiumYield ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {/* Seed / Return Math Breakdown */}
              <div className="border-t border-[#21262d] pt-4 flex items-center gap-3">
                <AlbionItemIcon
                  itemId={selectedProduct.productId}
                  name={selectedProduct.productName}
                  size="lg"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {selectedProduct.name}
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    Return chance:{' '}
                    {(
                      (useFocusFarming
                        ? selectedProduct.focusSeedReturnChance
                        : selectedProduct.baseSeedReturnChance) * 100
                    ).toFixed(1)}
                    % · Cycle: {selectedProduct.growthHours}h
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    Sell: {formatSilver(activeFarmRow.productSell)} · Seed/Baby:{' '}
                    {formatSilver(
                      Math.min(
                        activeFarmRow.seedMarket,
                        selectedProduct.seedCostFixed ?? activeFarmRow.seedMarket,
                      ),
                    )}
                    {selectedProduct.feedName
                      ? ` · Feed (${selectedProduct.feedName}): ${formatSilver(activeFarmRow.feedMarket)}`
                      : ''}
                  </div>
                </div>
              </div>
            </section>

            {/* KPI & Economics Breakdown */}
            <section className="xl:col-span-7 bg-[#161b22] border border-[#21262d] rounded-xl p-5 flex flex-col justify-between space-y-5">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-100">
                  Daily Island Projection
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Net after {settings.taxMode === 'premium' ? '6.5%' : '10.5%'} market tax & setup fee
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Daily Net Profit</div>
                  <div
                    className={`mt-1 text-xl font-mono font-bold tabular-nums ${
                      activeFarmRow.result.dailyNetProfit >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatCompactSilver(activeFarmRow.result.dailyNetProfit)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    {formatSilver(activeFarmRow.result.dailyNetProfit)} silver
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Daily Revenue (Net)</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-slate-100">
                    {formatCompactSilver(activeFarmRow.result.netHarvestSilver)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    {activeFarmRow.result.dailyYieldQty.toFixed(1)} units/day
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Focus Efficiency</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-amber-400">
                    {useFocusFarming
                      ? `${activeFarmRow.result.silverPerFocus.toFixed(1)}`
                      : '—'}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    {useFocusFarming
                      ? `silver/focus (${formatCompactSilver(activeFarmRow.result.dailyFocusUsed)} used)`
                      : 'Focus disabled'}
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Plot Payback</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-slate-100">
                    {Number.isFinite(activeFarmRow.result.paybackDays)
                      ? `${Math.ceil(activeFarmRow.result.paybackDays)}d`
                      : 'Never'}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    Setup: {formatCompactSilver(activeFarmRow.result.totalConstructionCost)}
                  </div>
                </div>
              </div>

              {/* Cost vs Revenue Breakdown Bar */}
              <div className="border-t border-[#21262d] pt-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    {activeFarmRow.result.netSeedCostPerDay < 0
                      ? 'Daily Seed Surplus Value'
                      : 'Daily Seed/Baby Replacement Cost'}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      activeFarmRow.result.netSeedCostPerDay < 0
                        ? 'text-emerald-400'
                        : 'text-slate-200'
                    }`}
                  >
                    {activeFarmRow.result.netSeedCostPerDay < 0
                      ? `+${formatSilver(Math.abs(activeFarmRow.result.netSeedCostPerDay))} silver`
                      : `${formatSilver(activeFarmRow.result.netSeedCostPerDay)} silver`}
                  </span>
                </div>
                {activeFarmRow.result.feedCostPerDay > 0 && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Daily Feed Cost</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {formatSilver(activeFarmRow.result.feedCostPerDay)} silver
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#21262d]">
                  <span className="text-slate-300 font-medium">30-Day Cumulative Net</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      activeFarmRow.result.dailyNetProfit >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatSilver(activeFarmRow.result.dailyNetProfit * 30)} silver
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Category Comparison Table */}
          <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#21262d] flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-100">
                All {farmCategory.charAt(0).toUpperCase() + farmCategory.slice(1)}s Comparison ({plotCount} Plots)
              </h3>
              <span className="text-xs text-slate-400">Click row to select</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#21262d] text-xs text-slate-400 bg-[#0f1117]/60">
                    <th className="py-2.5 px-4 font-medium">Item</th>
                    <th className="py-2.5 px-4 font-medium text-right">Sell Price</th>
                    <th className="py-2.5 px-4 font-medium text-right">Net Seed/Feed</th>
                    <th className="py-2.5 px-4 font-medium text-right">Daily Revenue</th>
                    <th className="py-2.5 px-4 font-medium text-right">Daily Net Profit</th>
                    <th className="py-2.5 px-4 font-medium text-right">Silver / Focus</th>
                    <th className="py-2.5 px-4 font-medium text-right">Payback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d] text-sm">
                  {farmCalculations.map((row) => {
                    const isSelected = row.product.id === selectedProduct.id;
                    const isSurplus = row.result.totalDailyCost < 0;
                    return (
                      <tr
                        key={row.product.id}
                        onClick={() => setSelectedProductId(row.product.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/8'
                            : 'hover:bg-[#21262d]/40'
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <AlbionItemIcon
                              itemId={row.product.productId}
                              name={row.product.productName}
                              size="sm"
                            />
                            <div>
                              <div className="font-medium text-slate-100 text-xs sm:text-sm">
                                {row.product.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Tier {row.product.tier}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-300">
                          {formatSilver(row.productSell)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs ${
                            isSurplus ? 'text-emerald-400' : 'text-slate-300'
                          }`}
                        >
                          {isSurplus
                            ? `+${formatSilver(Math.abs(row.result.totalDailyCost))}`
                            : `-${formatSilver(row.result.totalDailyCost)}`}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                          {formatSilver(row.result.netHarvestSilver)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-xs ${
                            row.result.dailyNetProfit >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {formatSilver(row.result.dailyNetProfit)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-amber-400">
                          {useFocusFarming ? row.result.silverPerFocus.toFixed(1) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-300">
                          {Number.isFinite(row.result.paybackDays)
                            ? `${Math.ceil(row.result.paybackDays)}d`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {activeTab === 'laborers' && (
        <>
          {/* Laborer Controls & Summary */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <section className="xl:col-span-5 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-5">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-100">
                  Laborer Setup
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Up to 11 houses per island · 3 laborers per house · {islandCount * housesPerIsland * laborersPerHouse} total laborers
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="laborer-type-select"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Laborer Profession
                  </label>
                  <select
                    id="laborer-type-select"
                    value={selectedLaborerType}
                    onChange={(e) => setSelectedLaborerType(e.target.value as LaborerType)}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    {LABORER_DEFS.map((l) => (
                      <option key={l.type} value={l.type}>
                        {l.type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="laborer-tier-select"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Journal Tier
                  </label>
                  <select
                    id="laborer-tier-select"
                    value={journalTier}
                    onChange={(e) => setJournalTier(Number(e.target.value) as Tier)}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    {TIERS.map((t) => (
                      <option key={t} value={t}>
                        Tier {t} Journal
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Happiness Slider */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="laborer-happiness-slider"
                    className="text-xs font-medium text-slate-300"
                  >
                    Trophy Happiness Yield Multiplier
                  </label>
                  <span className="text-xs font-mono font-semibold text-emerald-400 tabular-nums">
                    {happinessPct}%
                  </span>
                </div>
                <input
                  id="laborer-happiness-slider"
                  type="range"
                  min={100}
                  max={150}
                  step={5}
                  value={happinessPct}
                  onChange={(e) => setHappinessPct(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
                <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                  <span>100% Base</span>
                  <span>125% Beds+Tables</span>
                  <span>150% Max Trophies</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="houses-per-island"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Houses / Island (1–11)
                  </label>
                  <input
                    id="houses-per-island"
                    type="number"
                    min={1}
                    max={11}
                    value={housesPerIsland}
                    onChange={(e) =>
                      setHousesPerIsland(Math.max(1, Math.min(11, Number(e.target.value) || 1)))
                    }
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="laborers-per-house"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Laborers / House
                  </label>
                  <input
                    id="laborers-per-house"
                    type="number"
                    min={1}
                    max={15}
                    value={laborersPerHouse}
                    onChange={(e) =>
                      setLaborersPerHouse(Math.max(1, Math.min(15, Number(e.target.value) || 1)))
                    }
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </section>

            {/* Laborer KPI & Journal Breakdown */}
            <section className="xl:col-span-7 bg-[#161b22] border border-[#21262d] rounded-xl p-5 flex flex-col justify-between space-y-5">
              <div className="flex items-center gap-3">
                <AlbionItemIcon
                  itemId={activeLaborerRow.fullId}
                  name={activeLaborerRow.laborer.journalNamePrefix}
                  size="lg"
                />
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-100">
                    T{journalTier} {activeLaborerRow.laborer.type} Economics
                  </h2>
                  <p className="text-xs text-slate-400">
                    {activeLaborerRow.laborer.roleDescription}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Total Daily Profit</div>
                  <div
                    className={`mt-1 text-xl font-mono font-bold tabular-nums ${
                      activeLaborerRow.calc.dailyTotalProfit >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatCompactSilver(activeLaborerRow.calc.dailyTotalProfit)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    {activeLaborerRow.calc.totalLaborers} laborers
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Profit / House</div>
                  <div
                    className={`mt-1 text-xl font-mono font-bold tabular-nums ${
                      activeLaborerRow.calc.dailyProfitPerHouse >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatCompactSilver(activeLaborerRow.calc.dailyProfitPerHouse)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    {laborersPerHouse} laborers/house
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Filled Journal Buy</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-slate-100">
                    {formatCompactSilver(activeLaborerRow.filledPrice)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    Empty: {formatSilver(activeLaborerRow.emptyPrice)}
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
                  <div className="text-xs text-slate-400">Net / Journal</div>
                  <div
                    className={`mt-1 text-xl font-mono font-bold tabular-nums ${
                      activeLaborerRow.calc.profitPerJournal >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatSilver(activeLaborerRow.calc.profitPerJournal)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    ROI: {activeLaborerRow.calc.roiPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Expected Returns Breakdown */}
              <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4 space-y-2">
                <div className="text-xs font-medium text-slate-300 mb-2">
                  Expected Resource Return per Journal ({happinessPct}% yield)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {activeLaborerRow.laborer.returnsByTier[journalTier].map((b) => {
                    const qty = (b.avgQtyAt100 * (happinessPct / 100)).toFixed(1);
                    const price = activeLaborerRow.returnedPrices[b.itemId] ?? 0;
                    return (
                      <div
                        key={b.itemId}
                        className="flex items-center gap-2.5 bg-[#161b22] border border-[#21262d] rounded-lg p-2"
                      >
                        <AlbionItemIcon itemId={b.itemId} name={b.name} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-200 truncate">
                            {qty}x {b.name}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400">
                            {formatSilver(Number(qty) * price)} silver
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* All 9 Laborers Comparison Table */}
          <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#21262d] flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-100">
                All Laborers Ranked (Tier {journalTier} · {happinessPct}% Happiness)
              </h3>
              <span className="text-xs text-slate-400">
                {islandCount * housesPerIsland} houses total
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#21262d] text-xs text-slate-400 bg-[#0f1117]/60">
                    <th className="py-2.5 px-4 font-medium">Laborer</th>
                    <th className="py-2.5 px-4 font-medium text-right">Filled Journal</th>
                    <th className="py-2.5 px-4 font-medium text-right">Empty + Loot (Net)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Profit / Journal</th>
                    <th className="py-2.5 px-4 font-medium text-right">Daily / House</th>
                    <th className="py-2.5 px-4 font-medium text-right">Total Daily Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d] text-sm">
                  {laborerComparison.map((row) => {
                    const isSelected = row.laborer.type === selectedLaborerType;
                    return (
                      <tr
                        key={row.laborer.type}
                        onClick={() => setSelectedLaborerType(row.laborer.type)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-500/8' : 'hover:bg-[#21262d]/40'
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <AlbionItemIcon
                              itemId={row.fullId}
                              name={row.laborer.type}
                              size="sm"
                            />
                            <span className="font-medium text-slate-100 text-xs sm:text-sm">
                              {row.laborer.type}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-300">
                          {formatSilver(row.filledPrice)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                          {formatSilver(
                            row.calc.netReturnPerJournal + row.calc.emptyJournalRecovery,
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-xs ${
                            row.calc.profitPerJournal >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {formatSilver(row.calc.profitPerJournal)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                          {formatSilver(row.calc.dailyProfitPerHouse)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-xs ${
                            row.calc.dailyTotalProfit >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {formatSilver(row.calc.dailyTotalProfit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
