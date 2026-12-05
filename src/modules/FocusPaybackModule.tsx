import React, { useEffect, useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import { AlbionItemIcon } from '../components/AlbionItemIcon';
import { FOCUS_ACTIVITIES } from '../data/albionData';
import { resolveItemPrice } from '../services/albionApi';
import { FocusActivityDef, GlobalMarketSettings } from '../types/albion';
import {
  applyMarketTax,
  calculateFocusCost,
  calculateSpecPaybackDays,
  formatCompactSilver,
  formatSilver,
} from '../utils/albionMath';

interface FocusPaybackModuleProps {
  settings: GlobalMarketSettings;
  priceVersion: number;
  registerNeededItems: (itemIds: string[]) => void;
}

export const FocusPaybackModule: React.FC<FocusPaybackModuleProps> = ({
  settings,
  priceVersion,
  registerNeededItems,
}) => {
  const [masteryLevel, setMasteryLevel] = useState<number>(80);
  const [primarySpecLevel, setPrimarySpecLevel] = useState<number>(65);
  const [mutualSpecLevel, setMutualSpecLevel] = useState<number>(150);
  const [baseFocusInput, setBaseFocusInput] = useState<number>(1120);

  const [selectedActivityId, setSelectedActivityId] = useState<string>('refine_t6_bar');
  const [categoryFilter, setCategoryFilter] = useState<
    'All' | FocusActivityDef['category']
  >('All');

  // Spec-Up Payback Simulator
  const [specUpSilverCost, setSpecUpSilverCost] = useState<number>(18_000_000);

  useEffect(() => {
    const ids = new Set<string>();
    FOCUS_ACTIVITIES.forEach((act) => {
      ids.add(act.outputItemId);
      act.materials.forEach((m) => ids.add(m.itemId));
    });
    registerNeededItems(Array.from(ids));
  }, [registerNeededItems]);

  const focusMetrics = useMemo(() => {
    return calculateFocusCost({
      masteryLevel,
      primarySpecLevel,
      mutualSpecLevel,
      baseFocusCost: baseFocusInput,
    });
  }, [masteryLevel, primarySpecLevel, mutualSpecLevel, baseFocusInput]);

  const activityComparison = useMemo(() => {
    return FOCUS_ACTIVITIES.map((act) => {
      const outputUnitPrice = resolveItemPrice(
        act.outputItemId,
        settings.server,
        settings.city,
        1,
        settings.useLiveApi,
      ).effectivePrice;

      const materialsCost = act.materials.reduce((acc, m) => {
        const p = resolveItemPrice(
          m.itemId,
          settings.server,
          settings.city,
          1,
          settings.useLiveApi,
        ).effectivePrice;
        return acc + p * m.qty;
      }, 0);

      // Effective material cost after resource return rate (RRR): netMat = mat * (1 - RRR)
      const rrrFocus = act.cityBonusReturnPct / 100;
      const rrrNoFocus = act.noFocusReturnPct / 100;

      const netRevenuePerCraft = applyMarketTax(
        outputUnitPrice * act.outputQty,
        settings.taxMode,
      );
      const profitWithFocus = netRevenuePerCraft - materialsCost * (1 - rrrFocus);
      const profitWithoutFocus = netRevenuePerCraft - materialsCost * (1 - rrrNoFocus);

      // True Focus Value = profit gained per craft with focus divided by actual focus spent
      const focusCalcCurrent = calculateFocusCost({
        masteryLevel,
        primarySpecLevel,
        mutualSpecLevel,
        baseFocusCost: act.baseFocus,
      });
      const focusCalcAt100 = calculateFocusCost({
        masteryLevel: 100,
        primarySpecLevel: 100,
        mutualSpecLevel,
        baseFocusCost: act.baseFocus,
      });

      const marginalFocusProfit = Math.max(0, profitWithFocus - profitWithoutFocus);
      const silverPerFocus =
        focusCalcCurrent.actualFocusCost > 0
          ? marginalFocusProfit / focusCalcCurrent.actualFocusCost
          : 0;
      const silverPer10kFocus = silverPerFocus * 10000;

      const silverPer10kAt100 =
        focusCalcAt100.actualFocusCost > 0
          ? (marginalFocusProfit / focusCalcAt100.actualFocusCost) * 10000
          : 0;

      return {
        act,
        outputUnitPrice,
        materialsCost,
        profitWithFocus,
        profitWithoutFocus,
        actualFocusCost: focusCalcCurrent.actualFocusCost,
        silverPerFocus,
        silverPer10kFocus,
        silverPer10kAt100,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masteryLevel, primarySpecLevel, mutualSpecLevel, settings, priceVersion]);

  const filteredActivities = useMemo(() => {
    if (categoryFilter === 'All') return activityComparison;
    return activityComparison.filter((a) => a.act.category === categoryFilter);
  }, [activityComparison, categoryFilter]);

  const selectedActivityRow =
    activityComparison.find((a) => a.act.id === selectedActivityId) ??
    activityComparison[0];

  const payback = useMemo(() => {
    return calculateSpecPaybackDays({
      investmentSilver: specUpSilverCost,
      silverPer10kFocusBefore: selectedActivityRow.silverPer10kFocus,
      silverPer10kFocusAfter: selectedActivityRow.silverPer10kAt100,
    });
  }, [specUpSilverCost, selectedActivityRow]);

  return (
    <div className="space-y-6">
      {/* Top: Focus Formula Engine + Spec-Up Payback Simulator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-6 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="font-display font-semibold text-base text-slate-100">
                Focus Cost Efficiency Engine
              </h2>
              <p className="text-xs text-slate-400">
                Actual = Base × 0.5 ^ (Efficiency / 10,000) · Mastery +30/lvl · Primary Spec +250/lvl
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="focus-mastery" className="block text-xs text-slate-400 mb-1">
                Mastery (0–100)
              </label>
              <input
                id="focus-mastery"
                type="number"
                min={0}
                max={100}
                value={masteryLevel}
                onChange={(e) =>
                  setMasteryLevel(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                }
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="focus-primary-spec" className="block text-xs text-slate-400 mb-1">
                Primary Spec (0–100)
              </label>
              <input
                id="focus-primary-spec"
                type="number"
                min={0}
                max={100}
                value={primarySpecLevel}
                onChange={(e) =>
                  setPrimarySpecLevel(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                }
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="focus-mutual-spec" className="block text-xs text-slate-400 mb-1">
                Cross/Mutual (0–700)
              </label>
              <input
                id="focus-mutual-spec"
                type="number"
                min={0}
                max={700}
                value={mutualSpecLevel}
                onChange={(e) =>
                  setMutualSpecLevel(Math.max(0, Math.min(700, Number(e.target.value) || 0)))
                }
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="focus-base-cost" className="block text-xs text-slate-400 mb-1">
                Base Focus Cost
              </label>
              <input
                id="focus-base-cost"
                type="number"
                min={1}
                value={baseFocusInput}
                onChange={(e) =>
                  setBaseFocusInput(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Total Efficiency</div>
              <div className="mt-1 text-xl font-mono font-bold tabular-nums text-amber-400">
                {formatSilver(focusMetrics.totalFocusEfficiency)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                -{focusMetrics.focusReductionPct.toFixed(1)}% cost
              </div>
            </div>

            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Actual Focus Cost</div>
              <div className="mt-1 text-xl font-mono font-bold tabular-nums text-emerald-400">
                {Math.round(focusMetrics.actualFocusCost)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                vs {baseFocusInput} base
              </div>
            </div>

            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Crafts / 10k Focus</div>
              <div className="mt-1 text-xl font-mono font-bold tabular-nums text-slate-100">
                {focusMetrics.craftsPer10kFocus.toFixed(1)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Daily regen cap</div>
            </div>
          </div>
        </section>

        {/* Spec-Up Payback Simulator */}
        <section className="xl:col-span-6 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-5">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-100">
              Spec-Up Payback Simulator (Current → 100/100)
            </h2>
            <p className="text-xs text-slate-400">
              Estimate days of daily 10,000 Focus usage required to pay back Fame Credits / Tome investment
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="payback-activity-select" className="block text-xs text-slate-400 mb-1">
                Benchmark Activity
              </label>
              <select
                id="payback-activity-select"
                value={selectedActivityRow.act.id}
                onChange={(e) => {
                  const next = FOCUS_ACTIVITIES.find((a) => a.id === e.target.value);
                  setSelectedActivityId(e.target.value);
                  if (next) setBaseFocusInput(next.baseFocus);
                }}
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm text-slate-100"
              >
                {FOCUS_ACTIVITIES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="payback-investment" className="block text-xs text-slate-400 mb-1">
                Fame Credits / Tome Cost (Silver)
              </label>
              <input
                id="payback-investment"
                type="number"
                min={0}
                step={500000}
                value={specUpSilverCost}
                onChange={(e) => setSpecUpSilverCost(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Current 10k Focus</div>
              <div className="mt-1 text-xl font-mono font-bold tabular-nums text-slate-100">
                {formatCompactSilver(selectedActivityRow.silverPer10kFocus)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                {selectedActivityRow.silverPerFocus.toFixed(1)} Ag/Focus
              </div>
            </div>

            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">At 100/100 Spec</div>
              <div className="mt-1 text-xl font-mono font-bold tabular-nums text-emerald-400">
                {formatCompactSilver(selectedActivityRow.silverPer10kAt100)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-emerald-400/80 mt-0.5">
                +{formatCompactSilver(payback.dailyFocusGain)}/day gain
              </div>
            </div>

            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Payback Period</div>
              <div className="mt-1 text-xl font-mono font-bold tabular-nums text-amber-400">
                {Number.isFinite(payback.paybackDays)
                  ? `${Math.ceil(payback.paybackDays)} days`
                  : 'Already 100'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">At 10,000 Focus/day</div>
            </div>
          </div>
        </section>
      </div>

      {/* Live AODP Activity Comparison Table */}
      <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#21262d] flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display font-semibold text-sm text-slate-100">
            Silver per 10,000 Focus — Live {settings.city} Spreads
          </h3>
          <div className="flex items-center gap-1 bg-[#0f1117] border border-[#21262d] rounded-lg p-1">
            {(
              ['All', 'Refining', 'Gear Crafting', 'Food Cooking', 'Potion Brewing'] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#21262d] text-xs text-slate-400 bg-[#0f1117]/60">
                <th className="py-2.5 px-4 font-medium">Activity</th>
                <th className="py-2.5 px-4 font-medium">Category</th>
                <th className="py-2.5 px-4 font-medium text-right">Actual Focus</th>
                <th className="py-2.5 px-4 font-medium text-right">Profit / Craft (Focus)</th>
                <th className="py-2.5 px-4 font-medium text-right">Silver / Focus</th>
                <th className="py-2.5 px-4 font-medium text-right">Silver / 10k Focus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d] text-xs">
              {filteredActivities.map((row) => {
                const isSelected = row.act.id === selectedActivityRow.act.id;
                return (
                  <tr
                    key={row.act.id}
                    onClick={() => {
                      setSelectedActivityId(row.act.id);
                      setBaseFocusInput(row.act.baseFocus);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-500/8' : 'hover:bg-[#21262d]/40'
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <AlbionItemIcon
                          itemId={row.act.outputItemId}
                          name={row.act.name}
                          size="sm"
                        />
                        <div>
                          <div className="font-medium text-slate-100">{row.act.name}</div>
                          <div className="text-[11px] text-slate-400">
                            City RRR: {row.act.noFocusReturnPct}% → {row.act.cityBonusReturnPct}%
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-300">{row.act.category}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-400">
                      {Math.round(row.actualFocusCost)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                        row.profitWithFocus >= 0 ? 'text-slate-200' : 'text-rose-400'
                      }`}
                    >
                      {formatSilver(row.profitWithFocus)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                      {row.silverPerFocus.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-emerald-400">
                      {formatSilver(row.silverPer10kFocus)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
