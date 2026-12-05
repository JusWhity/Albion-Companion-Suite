import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pickaxe, Play, RotateCcw, Skull, Volume2, VolumeX } from 'lucide-react';
import { AlbionItemIcon } from '../components/AlbionItemIcon';
import { GATHERING_RESOURCES, ResourceType, TIERS, ZVZ_LOOT_POOL, ZvZLootTemplate } from '../data/albionData';
import { resolveItemPrice } from '../services/albionApi';
import { GlobalMarketSettings, Tier } from '../types/albion';
import {
  calculateGatheringYield,
  formatCompactSilver,
  formatSilver,
} from '../utils/albionMath';

interface GatheringZvZModuleProps {
  settings: GlobalMarketSettings;
  priceVersion: number;
  registerNeededItems: (itemIds: string[]) => void;
}

interface LootGridSlot {
  slotIndex: number;
  template: ZvZLootTemplate;
  looted: boolean;
  rejectedOverweight?: boolean;
}

const MAX_WEIGHT_KG = 65;
const ROUND_DURATION_MS = 3000;

function generateZvZLootGrid(): LootGridSlot[] {
  const highPool = ZVZ_LOOT_POOL.filter((i) => i.rarity === 'jackpot' || i.rarity === 'high');
  const medPool = ZVZ_LOOT_POOL.filter((i) => i.rarity === 'medium');
  const trashPool = ZVZ_LOOT_POOL.filter((i) => i.rarity === 'trash');

  const picked: ZvZLootTemplate[] = [];
  // Ensure 4-6 high-value items, 5 medium items, rest trash
  const highCount = 5;
  const medCount = 5;
  for (let i = 0; i < highCount; i++) {
    picked.push(highPool[Math.floor(Math.random() * highPool.length)]);
  }
  for (let i = 0; i < medCount; i++) {
    picked.push(medPool[Math.floor(Math.random() * medPool.length)]);
  }
  while (picked.length < 24) {
    picked.push(trashPool[Math.floor(Math.random() * trashPool.length)]);
  }

  // Fisher-Yates shuffle
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }

  return picked.map((template, slotIndex) => ({
    slotIndex,
    template,
    looted: false,
  }));
}

function playLootChime(isHighValue: boolean, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isHighValue ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isHighValue ? 740 : 420, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(isHighValue ? 1120 : 520, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  } catch {
    // Ignore audio context restrictions
  }
}

export const GatheringZvZModule: React.FC<GatheringZvZModuleProps> = ({
  settings,
  priceVersion,
  registerNeededItems,
}) => {
  const [activeTab, setActiveTab] = useState<'gathering' | 'zvz'>('gathering');

  // Tab A: Gathering State
  const [resourceType, setResourceType] = useState<ResourceType>('Hide');
  const [tier, setTier] = useState<Tier>(6);
  const [gearBonusPct, setGearBonusPct] = useState<number>(50);
  const [toolBonusPct, setToolBonusPct] = useState<number>(20); // 0=Std, 10/15/20=Avalonian
  const [hasPorkPie, setHasPorkPie] = useState<boolean>(true);
  const [hasPremium, setHasPremium] = useState<boolean>(true);
  const [nodesPerHour, setNodesPerHour] = useState<number>(40);
  const [applyMarketTax, setApplyMarketTax] = useState<boolean>(true);

  // Tab B: ZvZ Looting Mini-Game State
  const [grid, setGrid] = useState<LootGridSlot[]>(() => generateZvZLootGrid());
  const [gameState, setGameState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [timeLeftMs, setTimeLeftMs] = useState<number>(ROUND_DURATION_MS);
  const [currentWeightKg, setCurrentWeightKg] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [lastFeedback, setLastFeedback] = useState<string>('');
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    const ids: string[] = [];
    (Object.keys(GATHERING_RESOURCES) as ResourceType[]).forEach((res) => {
      TIERS.forEach((t) => {
        ids.push(GATHERING_RESOURCES[res].baseIds[t]);
      });
    });
    registerNeededItems(ids);
  }, [registerNeededItems]);

  // Gathering Calculations across all Tiers for current Resource
  const gatheringByTier = useMemo(() => {
    const resDef = GATHERING_RESOURCES[resourceType];
    return TIERS.map((t) => {
      const itemId = resDef.baseIds[t];
      const name = resDef.names[t];
      const price = resolveItemPrice(
        itemId,
        settings.server,
        settings.city,
        1,
        settings.useLiveApi,
      ).effectivePrice;

      const calc = calculateGatheringYield({
        tier: t,
        gearBonusPct,
        toolBonusPct,
        hasPorkPie,
        hasPremium,
        nodesPerHour,
        baseUnitsPerNode: 5,
        baseFamePerUnit: resDef.baseFamePerTick[t],
        unitSellPrice: price,
        taxMode: settings.taxMode,
        applyTax: applyMarketTax,
      });

      return { tier: t, itemId, name, price, calc };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    resourceType,
    gearBonusPct,
    toolBonusPct,
    hasPorkPie,
    hasPremium,
    nodesPerHour,
    applyMarketTax,
    settings,
    priceVersion,
  ]);

  const activeGatherRow =
    gatheringByTier.find((r) => r.tier === tier) ?? gatheringByTier[0];

  // ZvZ Game Timer loop
  useEffect(() => {
    if (gameState !== 'playing') return;
    startTimeRef.current = performance.now();
    const interval = setInterval(() => {
      const elapsed = performance.now() - startTimeRef.current;
      const remaining = Math.max(0, ROUND_DURATION_MS - elapsed);
      setTimeLeftMs(remaining);
      if (remaining <= 0) {
        setGameState('finished');
        clearInterval(interval);
      }
    }, 30);
    return () => clearInterval(interval);
  }, [gameState]);

  const startZvZRound = () => {
    setGrid(generateZvZLootGrid());
    setCurrentWeightKg(0);
    setTimeLeftMs(ROUND_DURATION_MS);
    setLastFeedback('Shift-click or click high-value items before the 3.0s timer expires!');
    setGameState('playing');
  };

  const handleLootSlotClick = (slotIndex: number) => {
    if (gameState !== 'playing') return;
    const slot = grid[slotIndex];
    if (!slot || slot.looted) return;

    if (currentWeightKg + slot.template.weightKg > MAX_WEIGHT_KG) {
      setLastFeedback(
        `Overweight! ${slot.template.name} (${slot.template.weightKg}kg) exceeds ${MAX_WEIGHT_KG}kg bag cap.`,
      );
      setGrid((prev) =>
        prev.map((s) =>
          s.slotIndex === slotIndex ? { ...s, rejectedOverweight: true } : s,
        ),
      );
      return;
    }

    const isHigh =
      slot.template.rarity === 'jackpot' || slot.template.rarity === 'high';
    playLootChime(isHigh, soundEnabled);

    setCurrentWeightKg((w) => Number((w + slot.template.weightKg).toFixed(1)));
    setGrid((prev) =>
      prev.map((s) => (s.slotIndex === slotIndex ? { ...s, looted: true } : s)),
    );
    setLastFeedback(
      `Looted ${slot.template.name} (+${formatCompactSilver(slot.template.silverValue)})`,
    );
  };

  const zvzResults = useMemo(() => {
    const lootedItems = grid.filter((s) => s.looted);
    const totalSilverLooted = lootedItems.reduce(
      (acc, s) => acc + s.template.silverValue,
      0,
    );
    const missedHighValue = grid.filter(
      (s) =>
        !s.looted &&
        (s.template.rarity === 'jackpot' || s.template.rarity === 'high'),
    );
    const elapsedSec = Math.max(0.1, (ROUND_DURATION_MS - timeLeftMs) / 1000);
    const silverPerSecond = totalSilverLooted / (gameState === 'finished' ? 3.0 : elapsedSec);

    return {
      lootedCount: lootedItems.length,
      totalSilverLooted,
      missedHighValue,
      silverPerSecond,
    };
  }, [grid, timeLeftMs, gameState]);

  return (
    <div className="space-y-6">
      {/* Tab Switcher */}
      <div className="bg-[#161b22] border border-[#21262d] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 bg-[#0f1117] border border-[#21262d] rounded-lg p-1 max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('gathering')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'gathering'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Pickaxe className="w-4 h-4" />
            <span>Gathering Yield Estimator</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('zvz')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'zvz'
                ? 'bg-amber-500/15 text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Skull className="w-4 h-4" />
            <span>ZvZ Looting Speed Trainer</span>
          </button>
        </div>

        <span className="text-xs text-slate-400">
          {activeTab === 'gathering'
            ? `Live ${settings.city} raw resource valuation`
            : '4x6 Dead-Body Grid · 3.0s Timer · 65 kg Carry Limit'}
        </span>
      </div>

      {activeTab === 'gathering' && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Gathering Controls */}
            <section className="xl:col-span-5 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-4">
              <h2 className="font-display font-semibold text-base text-slate-100">
                Gathering Loadout
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gather-resource" className="block text-xs text-slate-400 mb-1">
                    Resource Type
                  </label>
                  <select
                    id="gather-resource"
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value as ResourceType)}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-2 text-sm text-slate-100"
                  >
                    {(Object.keys(GATHERING_RESOURCES) as ResourceType[]).map((r) => (
                      <option key={r} value={r}>
                        {GATHERING_RESOURCES[r].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="gather-tier" className="block text-xs text-slate-400 mb-1">
                    Resource Tier
                  </label>
                  <select
                    id="gather-tier"
                    value={tier}
                    onChange={(e) => setTier(Number(e.target.value) as Tier)}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-2 text-sm font-mono text-slate-100"
                  >
                    {TIERS.map((t) => (
                      <option key={t} value={t}>
                        Tier {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="gather-gear-bonus" className="text-slate-300 font-medium">
                    Gathering Gear Yield Bonus
                  </label>
                  <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                    +{gearBonusPct}%
                  </span>
                </div>
                <input
                  id="gather-gear-bonus"
                  type="range"
                  min={0}
                  max={70}
                  step={5}
                  value={gearBonusPct}
                  onChange={(e) => setGearBonusPct(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gather-tool" className="block text-xs text-slate-400 mb-1">
                    Tool Type
                  </label>
                  <select
                    id="gather-tool"
                    value={toolBonusPct}
                    onChange={(e) => setToolBonusPct(Number(e.target.value))}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-2 text-xs text-slate-100"
                  >
                    <option value={0}>Standard Tool (+0%)</option>
                    <option value={10}>Avalonian T4-T5 (+10%)</option>
                    <option value={15}>Avalonian T6-T7 (+15%)</option>
                    <option value={20}>Avalonian T8 (+20%)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="gather-nodes" className="block text-xs text-slate-400 mb-1">
                    Nodes / Hour (5 ticks/node)
                  </label>
                  <input
                    id="gather-nodes"
                    type="number"
                    min={1}
                    max={300}
                    value={nodesPerHour}
                    onChange={(e) => setNodesPerHour(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setHasPorkPie((v) => !v)}
                  aria-pressed={hasPorkPie}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                    hasPorkPie
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0f1117] border-[#21262d] text-slate-400'
                  }`}
                >
                  Pork Pie (+15%)
                </button>
                <button
                  type="button"
                  onClick={() => setHasPremium((v) => !v)}
                  aria-pressed={hasPremium}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                    hasPremium
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0f1117] border-[#21262d] text-slate-400'
                  }`}
                >
                  Premium (+50%)
                </button>
                <button
                  type="button"
                  onClick={() => setApplyMarketTax((v) => !v)}
                  aria-pressed={applyMarketTax}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                    applyMarketTax
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0f1117] border-[#21262d] text-slate-400'
                  }`}
                >
                  Market Tax
                </button>
              </div>
            </section>

            {/* Gathering Output KPIs */}
            <section className="xl:col-span-7 bg-[#161b22] border border-[#21262d] rounded-xl p-5 flex flex-col justify-between space-y-5">
              <div className="flex items-center gap-3">
                <AlbionItemIcon
                  itemId={activeGatherRow.itemId}
                  name={activeGatherRow.name}
                  size="lg"
                />
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-100">
                    T{tier} {activeGatherRow.name} Hourly Output
                  </h2>
                  <p className="text-xs text-slate-400 font-mono tabular-nums">
                    Total Yield Bonus: +{activeGatherRow.calc.totalYieldBonusPct}% ({activeGatherRow.calc.yieldMultiplier.toFixed(2)}x) · {formatSilver(activeGatherRow.price)} silver/unit
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
                  <div className="text-xs text-slate-400">Silver / Hour</div>
                  <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-emerald-400">
                    {formatCompactSilver(activeGatherRow.calc.netSilverPerHour)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                    {formatSilver(activeGatherRow.calc.netSilverPerHour)} silver
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
                  <div className="text-xs text-slate-400">Raw Units / Hour</div>
                  <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-slate-100">
                    {Math.round(activeGatherRow.calc.unitsPerHour)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    From {nodesPerHour} nodes/hr
                  </div>
                </div>

                <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
                  <div className="text-xs text-slate-400">Gathering Fame / Hour</div>
                  <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-amber-400">
                    {formatCompactSilver(activeGatherRow.calc.famePerHour)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                    {formatSilver(activeGatherRow.calc.famePerHour)} fame
                  </div>
                </div>
              </div>

              {/* Tier Breakdown Table */}
              <div className="overflow-x-auto border border-[#21262d] rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#21262d] bg-[#0f1117] text-slate-400">
                      <th className="py-2 px-3 font-medium">Resource</th>
                      <th className="py-2 px-3 font-medium text-right">Unit Price</th>
                      <th className="py-2 px-3 font-medium text-right">Units/hr</th>
                      <th className="py-2 px-3 font-medium text-right">Fame/hr</th>
                      <th className="py-2 px-3 font-medium text-right">Silver/hr</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {gatheringByTier.map((row) => (
                      <tr
                        key={row.tier}
                        onClick={() => setTier(row.tier)}
                        className={`cursor-pointer ${
                          row.tier === tier ? 'bg-emerald-500/8' : 'hover:bg-[#21262d]/40'
                        }`}
                      >
                        <td className="py-2 px-3 font-medium text-slate-200">
                          T{row.tier} {row.name}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-300">
                          {formatSilver(row.price)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-300">
                          {Math.round(row.calc.unitsPerHour)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-400">
                          {formatCompactSilver(row.calc.famePerHour)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-emerald-400">
                          {formatSilver(row.calc.netSilverPerHour)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}

      {activeTab === 'zvz' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: 4x6 Loot Grid */}
          <section className="xl:col-span-8 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-100">
                  Dead Body Loot Bag (4×6)
                </h2>
                <p className="text-xs text-slate-400">
                  Grab Battlemounts & 8.3/7.2 artifacts first. Avoid heavy broken trash!
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  aria-label={soundEnabled ? 'Mute loot sound' : 'Enable loot sound'}
                  className="p-2 rounded-lg border border-[#21262d] bg-[#0f1117] text-slate-300 hover:text-white"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={startZvZRound}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
                >
                  {gameState === 'idle' ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {gameState === 'idle'
                      ? 'Start 3.0s Loot Drill'
                      : 'Restart Drill'}
                  </span>
                </button>
              </div>
            </div>

            {/* Timer & Weight Bar */}
            <div className="grid grid-cols-2 gap-4 bg-[#0f1117] border border-[#21262d] rounded-lg p-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-400">Time Remaining</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      timeLeftMs <= 1000 && gameState === 'playing'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {(timeLeftMs / 1000).toFixed(2)}s
                  </span>
                </div>
                <div className="h-2 bg-[#161b22] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-75"
                    style={{ width: `${(timeLeftMs / ROUND_DURATION_MS) * 100}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-400">Carry Weight</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      currentWeightKg >= MAX_WEIGHT_KG * 0.85
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {currentWeightKg.toFixed(1)} / {MAX_WEIGHT_KG} kg
                  </span>
                </div>
                <div className="h-2 bg-[#161b22] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-75"
                    style={{
                      width: `${Math.min(100, (currentWeightKg / MAX_WEIGHT_KG) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 4x6 Loot Grid */}
            <div
              data-testid="zvz-loot-grid"
              className="grid grid-cols-3 sm:grid-cols-6 gap-2.5"
            >
              {grid.map((slot) => {
                const isHigh =
                  slot.template.rarity === 'jackpot' ||
                  slot.template.rarity === 'high';
                const borderStyle = slot.looted
                  ? 'border-emerald-500/40 bg-emerald-500/10 opacity-45'
                  : slot.rejectedOverweight
                    ? 'border-rose-500/60 bg-rose-500/10'
                    : isHigh
                      ? 'border-amber-500/50 bg-[#0f1117] hover:border-amber-400'
                      : 'border-[#21262d] bg-[#0f1117] hover:border-slate-500';

                return (
                  <button
                    key={slot.slotIndex}
                    type="button"
                    disabled={gameState !== 'playing' || slot.looted}
                    onClick={(e) => {
                      e.preventDefault();
                      handleLootSlotClick(slot.slotIndex);
                    }}
                    className={`flex flex-col items-center justify-between p-2 rounded-lg border text-center transition-transform active:scale-95 min-h-[86px] ${borderStyle}`}
                  >
                    <AlbionItemIcon
                      itemId={slot.template.itemId}
                      name={slot.template.name}
                      quality={slot.template.quality}
                      size="sm"
                    />
                    <div className="mt-1 w-full">
                      <div className="text-[11px] font-medium text-slate-200 truncate">
                        {slot.template.name}
                      </div>
                      <div
                        className={`text-[10px] font-mono font-semibold tabular-nums whitespace-nowrap ${
                          isHigh ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        {formatCompactSilver(slot.template.silverValue)} · {slot.template.weightKg}kg
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {lastFeedback && (
              <div className="text-xs font-mono text-slate-300 bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2">
                {lastFeedback}
              </div>
            )}
          </section>

          {/* Right: End-of-Round Scoreboard */}
          <section className="xl:col-span-4 bg-[#161b22] border border-[#21262d] rounded-xl p-5 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <h3 className="font-display font-semibold text-base text-slate-100">
                Round Telemetry
              </h3>

              <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
                <div className="text-xs text-slate-400">Total Silver Looted</div>
                <div className="mt-1 text-3xl font-mono font-bold tabular-nums text-emerald-400">
                  {formatCompactSilver(zvzResults.totalSilverLooted)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                  {formatSilver(zvzResults.totalSilverLooted)} silver ({zvzResults.lootedCount} items)
                </div>
              </div>

              <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
                <div className="text-xs text-slate-400">Silver / Second Efficiency</div>
                <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-amber-400">
                  {formatCompactSilver(zvzResults.silverPerSecond)}/s
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {gameState === 'finished'
                    ? 'Round complete (3.0s)'
                    : gameState === 'playing'
                      ? 'Looting in progress...'
                      : 'Press Start to test your reflexes'}
                </div>
              </div>
            </div>

            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Missed High-Value Targets</span>
                <span className="font-mono text-rose-400">
                  {zvzResults.missedHighValue.length}
                </span>
              </div>
              {zvzResults.missedHighValue.length === 0 ? (
                <p className="text-xs text-emerald-400">
                  Clean sweep! All high-value artifacts & mounts secured.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {zvzResults.missedHighValue.map((m) => (
                    <div
                      key={m.slotIndex}
                      className="flex items-center justify-between text-xs text-slate-300 py-1 border-b border-[#21262d] last:border-0"
                    >
                      <span className="truncate pr-2">{m.template.name}</span>
                      <span className="font-mono text-amber-400 shrink-0">
                        {formatCompactSilver(m.template.silverValue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
