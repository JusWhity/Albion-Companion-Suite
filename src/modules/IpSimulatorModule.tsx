import React, { useEffect, useMemo, useState } from 'react';
import { Shield, Zap } from 'lucide-react';
import { AlbionItemIcon } from '../components/AlbionItemIcon';
import {
  buildAlbionItemId,
  ENCHANTS,
  EQUIPMENT_CATALOG,
  QUALITY_OPTIONS,
  TIERS,
} from '../data/albionData';
import { resolveItemPrice } from '../services/albionApi';
import {
  Enchantment,
  EquipmentSlot,
  GlobalMarketSettings,
  ItemQuality,
  Tier,
} from '../types/albion';
import {
  calculateAverageBuildIp,
  calculatePieceIp,
  formatCompactSilver,
  formatSilver,
} from '../utils/albionMath';

interface IpSimulatorModuleProps {
  settings: GlobalMarketSettings;
  priceVersion: number;
  registerNeededItems: (itemIds: string[]) => void;
}

type CombatSlot = 'mainhand' | 'offhand' | 'head' | 'chest' | 'feet' | 'cape';

interface SimSlotState {
  slot: CombatSlot;
  label: string;
  baseId: string;
  name: string;
  tier: Tier;
  enchant: Enchantment;
  quality: ItemQuality;
  mastery: number;
  spec: number;
  crossSpec: number;
  isTwoHanded?: boolean;
}

const INITIAL_SIM_SLOTS: SimSlotState[] = [
  { slot: 'mainhand', label: 'Main Hand', baseId: '2H_CLEAVER_HELL', name: 'Realmbreaker', tier: 6, enchant: 2, quality: 4, mastery: 100, spec: 100, crossSpec: 210, isTwoHanded: true },
  { slot: 'offhand', label: 'Off-Hand', baseId: 'OFF_HORN_KEEPER', name: 'Mistcaller', tier: 6, enchant: 2, quality: 3, mastery: 100, spec: 95, crossSpec: 180 },
  { slot: 'head', label: 'Head', baseId: 'HEAD_PLATE_KEEPER', name: 'Judicator Helmet', tier: 6, enchant: 1, quality: 3, mastery: 100, spec: 100, crossSpec: 240 },
  { slot: 'chest', label: 'Chest', baseId: 'ARMOR_LEATHER_HELL', name: 'Hellion Jacket', tier: 6, enchant: 2, quality: 4, mastery: 100, spec: 105, crossSpec: 260 },
  { slot: 'feet', label: 'Feet', baseId: 'SHOES_CLOTH_SET1', name: 'Scholar Sandals', tier: 6, enchant: 1, quality: 3, mastery: 100, spec: 100, crossSpec: 220 },
  { slot: 'cape', label: 'Cape', baseId: 'CAPEITEM_FW_MARTLOCK', name: 'Martlock Cape', tier: 6, enchant: 1, quality: 3, mastery: 0, spec: 0, crossSpec: 0 },
];

const BREAKPOINT_PRESETS: { label: string; tier: Tier; enchant: Enchantment; quality: ItemQuality }[] = [
  { label: '5.2 Excellent', tier: 5, enchant: 2, quality: 4 },
  { label: '6.1 Outstanding', tier: 6, enchant: 1, quality: 3 },
  { label: '6.2 Excellent', tier: 6, enchant: 2, quality: 4 },
  { label: '7.1 Excellent', tier: 7, enchant: 1, quality: 4 },
  { label: '7.2 Good', tier: 7, enchant: 2, quality: 2 },
  { label: '8.0 Outstanding', tier: 8, enchant: 0, quality: 3 },
  { label: '8.1 Excellent', tier: 8, enchant: 1, quality: 4 },
];

export const IpSimulatorModule: React.FC<IpSimulatorModuleProps> = ({
  settings,
  priceVersion,
  registerNeededItems,
}) => {
  const [slots, setSlots] = useState<SimSlotState[]>(INITIAL_SIM_SLOTS);
  const [overcharge, setOvercharge] = useState<boolean>(false);

  // Global quick-apply sliders
  const [globalMastery, setGlobalMastery] = useState<number>(100);
  const [globalSpec, setGlobalSpec] = useState<number>(100);
  const [globalCrossSpec, setGlobalCrossSpec] = useState<number>(210);

  useEffect(() => {
    const ids: string[] = [];
    slots.forEach((s) => {
      ids.push(buildAlbionItemId(s.baseId, s.tier, s.enchant));
      BREAKPOINT_PRESETS.forEach((bp) => {
        ids.push(buildAlbionItemId(s.baseId, bp.tier, bp.enchant));
      });
    });
    registerNeededItems(ids);
  }, [slots, registerNeededItems]);

  const mainhandSlot = slots.find((s) => s.slot === 'mainhand')!;
  const isTwoHanded =
    EQUIPMENT_CATALOG.mainhand.find((m) => m.baseId === mainhandSlot.baseId)?.isTwoHanded ??
    mainhandSlot.baseId.startsWith('2H_');

  const evaluatedSlots = useMemo(() => {
    return slots.map((s) => {
      const disabledOffhand = s.slot === 'offhand' && isTwoHanded;
      const itemId = buildAlbionItemId(s.baseId, s.tier, s.enchant);
      const isCape = s.slot === 'cape';
      const ipBreakdown = calculatePieceIp({
        tier: s.tier,
        enchant: s.enchant,
        quality: s.quality,
        masteryLevel: isCape ? 0 : s.mastery,
        primarySpecLevel: isCape ? 0 : s.spec,
        crossSpecBonusLevels: isCape ? 0 : s.crossSpec,
        overcharge: isCape ? false : overcharge,
      });
      const price = disabledOffhand
        ? 0
        : resolveItemPrice(
            itemId,
            settings.server,
            settings.city,
            s.quality,
            settings.useLiveApi,
          ).effectivePrice;

      return {
        ...s,
        itemId,
        disabledOffhand,
        ipBreakdown,
        price,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots, isTwoHanded, overcharge, settings, priceVersion]);

  const averageIp = useMemo(() => {
    const getIp = (slot: CombatSlot) =>
      evaluatedSlots.find((s) => s.slot === slot)?.ipBreakdown.totalIp ?? 0;

    return calculateAverageBuildIp({
      mainhandIp: getIp('mainhand'),
      isTwoHanded,
      offhandIp: getIp('offhand'),
      headIp: getIp('head'),
      chestIp: getIp('chest'),
      feetIp: getIp('feet'),
      capeIp: getIp('cape'),
    });
  }, [evaluatedSlots, isTwoHanded]);

  const totalKitCost = useMemo(
    () => evaluatedSlots.reduce((acc, s) => acc + s.price, 0),
    [evaluatedSlots],
  );

  const silverPerIp = averageIp > 0 ? totalKitCost / averageIp : 0;

  // Breakpoint efficiency comparison across full build
  const breakpointRows = useMemo(() => {
    return BREAKPOINT_PRESETS.map((bp) => {
      let cost = 0;
      const slotIps: Record<CombatSlot, number> = {
        mainhand: 0,
        offhand: 0,
        head: 0,
        chest: 0,
        feet: 0,
        cape: 0,
      };

      slots.forEach((s) => {
        const disabled = s.slot === 'offhand' && isTwoHanded;
        if (disabled) return;
        const itemId = buildAlbionItemId(s.baseId, bp.tier, bp.enchant);
        const price = resolveItemPrice(
          itemId,
          settings.server,
          settings.city,
          bp.quality,
          settings.useLiveApi,
        ).effectivePrice;
        cost += price;

        const isCape = s.slot === 'cape';
        slotIps[s.slot] = calculatePieceIp({
          tier: bp.tier,
          enchant: bp.enchant,
          quality: bp.quality,
          masteryLevel: isCape ? 0 : s.mastery,
          primarySpecLevel: isCape ? 0 : s.spec,
          crossSpecBonusLevels: isCape ? 0 : s.crossSpec,
          overcharge: isCape ? false : overcharge,
        }).totalIp;
      });

      const avg = calculateAverageBuildIp({
        mainhandIp: slotIps.mainhand,
        isTwoHanded,
        offhandIp: slotIps.offhand,
        headIp: slotIps.head,
        chestIp: slotIps.chest,
        feetIp: slotIps.feet,
        capeIp: slotIps.cape,
      });

      return {
        ...bp,
        avgIp: avg,
        cost,
        silverPerIp: avg > 0 ? cost / avg : 0,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots, isTwoHanded, overcharge, settings, priceVersion]);

  const updateSlot = (slot: CombatSlot, patch: Partial<SimSlotState>) => {
    setSlots((prev) => prev.map((s) => (s.slot === slot ? { ...s, ...patch } : s)));
  };

  const applyGlobalSpecs = () => {
    setSlots((prev) =>
      prev.map((s) =>
        s.slot === 'cape'
          ? s
          : {
              ...s,
              mastery: globalMastery,
              spec: globalSpec,
              crossSpec: globalCrossSpec,
            },
      ),
    );
  };

  return (
    <div className="space-y-6">
      {/* Top KPI & Global Spec Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-5 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-100">
                Destiny Board & Overcharge
              </h2>
              <p className="text-xs text-slate-400">
                Set global specs to apply across gear or customize individual slots below
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOvercharge((v) => !v)}
              aria-pressed={overcharge}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                overcharge
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#0f1117] border-[#21262d] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Overcharge (+100 IP)</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="sim-global-mastery" className="block text-xs text-slate-400 mb-1">
                Mastery (0–120)
              </label>
              <input
                id="sim-global-mastery"
                type="number"
                min={0}
                max={120}
                value={globalMastery}
                onChange={(e) =>
                  setGlobalMastery(Math.max(0, Math.min(120, Number(e.target.value) || 0)))
                }
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="sim-global-spec" className="block text-xs text-slate-400 mb-1">
                Primary Spec (0–120)
              </label>
              <input
                id="sim-global-spec"
                type="number"
                min={0}
                max={120}
                value={globalSpec}
                onChange={(e) =>
                  setGlobalSpec(Math.max(0, Math.min(120, Number(e.target.value) || 0)))
                }
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="sim-global-cross" className="block text-xs text-slate-400 mb-1">
                Cross-Spec (0–360)
              </label>
              <input
                id="sim-global-cross"
                type="number"
                min={0}
                max={360}
                value={globalCrossSpec}
                onChange={(e) =>
                  setGlobalCrossSpec(Math.max(0, Math.min(360, Number(e.target.value) || 0)))
                }
                className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={applyGlobalSpecs}
            className="w-full py-2 px-3 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-xs font-semibold text-slate-100 transition-colors"
          >
            Apply Mastery & Specs to All Combat Slots
          </button>
        </section>

        {/* IP & Efficiency KPIs */}
        <section className="xl:col-span-7 bg-[#161b22] border border-[#21262d] rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <h2 className="font-display font-semibold text-base text-slate-100">
                Combat Build Summary
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              {isTwoHanded ? '2H Weapon (2x Weight)' : '1H + Off-Hand'} · {settings.city}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
              <div className="text-xs text-slate-400">Average Item Power</div>
              <div className="mt-1 text-3xl font-mono font-bold tabular-nums text-emerald-400">
                {averageIp}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {overcharge ? 'Overcharged (+100 IP active)' : 'Base combat IP'}
              </div>
            </div>

            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
              <div className="text-xs text-slate-400">Build Replacement Cost</div>
              <div className="mt-1 text-3xl font-mono font-bold tabular-nums text-slate-100">
                {formatCompactSilver(totalKitCost)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                {formatSilver(totalKitCost)} silver
              </div>
            </div>

            <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-4">
              <div className="text-xs text-slate-400">Silver per IP Efficiency</div>
              <div className="mt-1 text-3xl font-mono font-bold tabular-nums text-amber-400">
                {formatSilver(silverPerIp)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Lower = better value per IP
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Per-Slot Loadout & IP Table */}
      <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#21262d] flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-slate-100">
            Per-Piece IP Breakdown
          </h3>
          <span className="text-xs text-slate-400">Includes Tier Mastery Modifier (+5% to +20%)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#21262d] text-xs text-slate-400 bg-[#0f1117]/60">
                <th className="py-2.5 px-3 font-medium">Slot</th>
                <th className="py-2.5 px-3 font-medium">Item</th>
                <th className="py-2.5 px-3 font-medium">Tier / Ench / Qual</th>
                <th className="py-2.5 px-3 font-medium text-right">Mastery</th>
                <th className="py-2.5 px-3 font-medium text-right">Spec</th>
                <th className="py-2.5 px-3 font-medium text-right">Cross-Spec</th>
                <th className="py-2.5 px-3 font-medium text-right">Piece IP</th>
                <th className="py-2.5 px-3 font-medium text-right">Est. Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d] text-xs">
              {evaluatedSlots.map((row) => {
                const catalog = EQUIPMENT_CATALOG[row.slot as EquipmentSlot];
                const isCape = row.slot === 'cape';
                return (
                  <tr
                    key={row.slot}
                    className={row.disabledOffhand ? 'opacity-40' : 'hover:bg-[#21262d]/30'}
                  >
                    <td className="py-2.5 px-3 font-medium text-slate-300 whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <AlbionItemIcon
                          itemId={row.itemId}
                          name={row.name}
                          quality={row.quality}
                          size="sm"
                        />
                        <select
                          aria-label={`${row.label} gear piece`}
                          disabled={row.disabledOffhand}
                          value={row.baseId}
                          onChange={(e) => {
                            const def = catalog.find((c) => c.baseId === e.target.value);
                            updateSlot(row.slot, {
                              baseId: e.target.value,
                              name: def?.name ?? row.name,
                              isTwoHanded: def?.isTwoHanded,
                            });
                          }}
                          className="bg-[#0f1117] border border-[#21262d] rounded-md px-2 py-1.5 text-xs text-slate-100 min-w-[145px]"
                        >
                          {catalog.map((c) => (
                            <option key={c.baseId} value={c.baseId}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1">
                        <select
                          aria-label={`${row.label} tier`}
                          disabled={row.disabledOffhand}
                          value={row.tier}
                          onChange={(e) =>
                            updateSlot(row.slot, { tier: Number(e.target.value) as Tier })
                          }
                          className="bg-[#0f1117] border border-[#21262d] rounded px-1.5 py-1 font-mono text-slate-100"
                        >
                          {TIERS.map((t) => (
                            <option key={t} value={t}>
                              T{t}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={`${row.label} enchant`}
                          disabled={row.disabledOffhand}
                          value={row.enchant}
                          onChange={(e) =>
                            updateSlot(row.slot, {
                              enchant: Number(e.target.value) as Enchantment,
                            })
                          }
                          className="bg-[#0f1117] border border-[#21262d] rounded px-1.5 py-1 font-mono text-slate-100"
                        >
                          {ENCHANTS.map((en) => (
                            <option key={en} value={en}>
                              .{en}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={`${row.label} quality`}
                          disabled={row.disabledOffhand}
                          value={row.quality}
                          onChange={(e) =>
                            updateSlot(row.slot, {
                              quality: Number(e.target.value) as ItemQuality,
                            })
                          }
                          className="bg-[#0f1117] border border-[#21262d] rounded px-1.5 py-1 text-slate-100"
                        >
                          {QUALITY_OPTIONS.map((q) => (
                            <option key={q.value} value={q.value}>
                              {q.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        aria-label={`${row.label} mastery`}
                        type="number"
                        min={0}
                        max={120}
                        disabled={row.disabledOffhand || isCape}
                        value={isCape ? 0 : row.mastery}
                        onChange={(e) =>
                          updateSlot(row.slot, {
                            mastery: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-16 bg-[#0f1117] border border-[#21262d] rounded px-2 py-1 text-right font-mono tabular-nums text-slate-100"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        aria-label={`${row.label} primary spec`}
                        type="number"
                        min={0}
                        max={120}
                        disabled={row.disabledOffhand || isCape}
                        value={isCape ? 0 : row.spec}
                        onChange={(e) =>
                          updateSlot(row.slot, {
                            spec: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-16 bg-[#0f1117] border border-[#21262d] rounded px-2 py-1 text-right font-mono tabular-nums text-slate-100"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        aria-label={`${row.label} cross spec`}
                        type="number"
                        min={0}
                        max={360}
                        disabled={row.disabledOffhand || isCape}
                        value={isCape ? 0 : row.crossSpec}
                        onChange={(e) =>
                          updateSlot(row.slot, {
                            crossSpec: Math.max(0, Math.min(360, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-16 bg-[#0f1117] border border-[#21262d] rounded px-2 py-1 text-right font-mono tabular-nums text-slate-100"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-emerald-400">
                      {row.disabledOffhand ? '—' : row.ipBreakdown.totalIp}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {row.disabledOffhand ? '0' : formatSilver(row.price)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Enchantment & Quality Cost-Efficiency Breakpoints */}
      <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#21262d] flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-slate-100">
            Tier / Enchantment / Quality Breakpoints (Full Build Comparison)
          </h3>
          <span className="text-xs text-slate-400">Spot the lowest Silver / IP sweet spots</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#21262d] text-xs text-slate-400 bg-[#0f1117]/60">
                <th className="py-2.5 px-4 font-medium">Preset Tier</th>
                <th className="py-2.5 px-4 font-medium text-right">Average IP</th>
                <th className="py-2.5 px-4 font-medium text-right">Full Build Cost</th>
                <th className="py-2.5 px-4 font-medium text-right">Silver / IP</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d] text-xs">
              {breakpointRows.map((bp) => (
                <tr key={bp.label} className="hover:bg-[#21262d]/30">
                  <td className="py-2.5 px-4 font-medium text-slate-100">{bp.label}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-400">
                    {bp.avgIp}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                    {formatSilver(bp.cost)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-400">
                    {formatSilver(bp.silverPerIp)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setSlots((prev) =>
                          prev.map((s) => ({
                            ...s,
                            tier: bp.tier,
                            enchant: bp.enchant,
                            quality: bp.quality,
                          })),
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#21262d] hover:bg-[#30363d] text-slate-200 font-medium transition-colors"
                    >
                      Load Preset
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
