import React, { useEffect, useMemo, useState } from 'react';
import { Check, Coins, Copy, Plus, Shield, Trash2 } from 'lucide-react';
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
  KitSlotConfig,
  LootBagItem,
  Tier,
} from '../types/albion';
import {
  calculateLootSplit,
  formatCompactSilver,
  formatDiscordLootSplitMessage,
  formatSilver,
} from '../utils/albionMath';

interface LootSplitRegearModuleProps {
  settings: GlobalMarketSettings;
  priceVersion: number;
  registerNeededItems: (itemIds: string[]) => void;
}

const ALL_LOOTABLE_DEFS = Object.values(EQUIPMENT_CATALOG).flat();

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  mainhand: 'Main Hand',
  offhand: 'Off-Hand',
  head: 'Head',
  chest: 'Chest',
  feet: 'Feet',
  cape: 'Cape',
  bag: 'Bag',
  mount: 'Mount',
  food: 'Food',
  potion: 'Potion',
};

const DEFAULT_KIT: KitSlotConfig[] = [
  { slot: 'mainhand', baseId: '2H_HALBERD', name: 'Halberd', tier: 7, enchant: 1, quality: 3, isTwoHanded: true },
  { slot: 'offhand', baseId: 'OFF_HORN_KEEPER', name: 'Mistcaller', tier: 7, enchant: 1, quality: 3 },
  { slot: 'head', baseId: 'HEAD_PLATE_SET2', name: 'Knight Helmet', tier: 7, enchant: 1, quality: 3 },
  { slot: 'chest', baseId: 'ARMOR_LEATHER_HELL', name: 'Hellion Jacket', tier: 7, enchant: 1, quality: 3 },
  { slot: 'feet', baseId: 'SHOES_CLOTH_SET1', name: 'Scholar Sandals', tier: 7, enchant: 1, quality: 3 },
  { slot: 'cape', baseId: 'CAPEITEM_FW_MARTLOCK', name: 'Martlock Cape', tier: 6, enchant: 1, quality: 2 },
  { slot: 'bag', baseId: 'BAG', name: 'Adventurer Bag', tier: 6, enchant: 0, quality: 2 },
  { slot: 'mount', baseId: 'T5_MOUNT_COUGAR_KEEPER', name: 'Swiftclaw (T5)', tier: 5, enchant: 0, quality: 1 },
  { slot: 'food', baseId: 'T8_MEAL_STEW', name: 'Beef Stew (T8)', tier: 8, enchant: 0, quality: 1 },
  { slot: 'potion', baseId: 'T7_POTION_STONESKIN', name: 'Major Gigantify Potion (T7)', tier: 7, enchant: 0, quality: 1 },
];

export const LootSplitRegearModule: React.FC<LootSplitRegearModuleProps> = ({
  settings,
  priceVersion,
  registerNeededItems,
}) => {
  const [activeTab, setActiveTab] = useState<'split' | 'regear'>('split');

  // Loot Split State
  const [inputMode, setInputMode] = useState<'itemized' | 'quick'>('itemized');
  const [quickSilver, setQuickSilver] = useState<number>(12500000);
  const [lootBag, setLootBag] = useState<LootBagItem[]>([
    { id: 'l1', baseId: '2H_CLEAVER_HELL', name: 'Realmbreaker', tier: 8, enchant: 2, quality: 4, quantity: 1 },
    { id: 'l2', baseId: 'ARMOR_LEATHER_HELL', name: 'Hellion Jacket', tier: 7, enchant: 2, quality: 3, quantity: 2 },
    { id: 'l3', baseId: 'CAPEITEM_UNDEAD', name: 'Undead Cape', tier: 6, enchant: 1, quality: 3, quantity: 3 },
  ]);

  const [addItemBaseId, setAddItemBaseId] = useState<string>('2H_HALBERD');
  const [addTier, setAddTier] = useState<Tier>(7);
  const [addEnchant, setAddEnchant] = useState<Enchantment>(1);
  const [addQuality, setAddQuality] = useState<ItemQuality>(3);
  const [addQty, setAddQty] = useState<number>(1);

  const [guildTaxPct, setGuildTaxPct] = useState<number>(10);
  const [scoutCutPct, setScoutCutPct] = useState<number>(5);
  const [repairCost, setRepairCost] = useState<number>(450000);
  const [partySize, setPartySize] = useState<number>(7);
  const [applyMarketSellTax, setApplyMarketSellTax] = useState<boolean>(true);
  const [copiedDiscord, setCopiedDiscord] = useState<boolean>(false);

  // Kit Regear State
  const [kit, setKit] = useState<KitSlotConfig[]>(DEFAULT_KIT);

  useEffect(() => {
    const ids: string[] = [];
    lootBag.forEach((item) => {
      ids.push(buildAlbionItemId(item.baseId, item.tier, item.enchant));
    });
    kit.forEach((slot) => {
      ids.push(buildAlbionItemId(slot.baseId, slot.tier, slot.enchant));
    });
    registerNeededItems(ids);
  }, [lootBag, kit, registerNeededItems]);

  const resolvedLootBag = useMemo(() => {
    return lootBag.map((item) => {
      const itemId = buildAlbionItemId(item.baseId, item.tier, item.enchant);
      const market = resolveItemPrice(
        itemId,
        settings.server,
        settings.city,
        item.quality,
        settings.useLiveApi,
      );
      const unitPrice = item.manualPrice ?? market.effectivePrice;
      return {
        ...item,
        itemId,
        unitPrice,
        subtotal: unitPrice * item.quantity,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lootBag, settings, priceVersion]);

  const grossLootTotal = useMemo(() => {
    if (inputMode === 'quick') return quickSilver;
    return resolvedLootBag.reduce((acc, row) => acc + row.subtotal, 0);
  }, [inputMode, quickSilver, resolvedLootBag]);

  const splitResult = useMemo(() => {
    return calculateLootSplit({
      grossLootSilver: grossLootTotal,
      guildTaxPct,
      repairCostSilver: repairCost,
      scoutCutPct,
      partySize,
      applyMarketSellTax,
      taxMode: settings.taxMode,
    });
  }, [
    grossLootTotal,
    guildTaxPct,
    repairCost,
    scoutCutPct,
    partySize,
    applyMarketSellTax,
    settings.taxMode,
  ]);

  const handleAddLootItem = (e: React.FormEvent) => {
    e.preventDefault();
    const def = ALL_LOOTABLE_DEFS.find((d) => d.baseId === addItemBaseId);
    if (!def) return;
    setLootBag((prev) => [
      ...prev,
      {
        id: `loot-${Date.now().toString(36)}`,
        baseId: def.baseId,
        name: def.name,
        tier: def.defaultTier ?? addTier,
        enchant: addEnchant,
        quality: addQuality,
        quantity: Math.max(1, addQty),
      },
    ]);
  };

  const handleCopyDiscord = async () => {
    const msg = formatDiscordLootSplitMessage(settings.city, partySize, splitResult);
    try {
      await navigator.clipboard.writeText(msg);
    } catch {
      // Fallback ignored
    }
    setCopiedDiscord(true);
    setTimeout(() => setCopiedDiscord(false), 2000);
  };

  // Regear Calculations
  const mainhandIs2H = useMemo(() => {
    const mh = kit.find((s) => s.slot === 'mainhand');
    if (!mh) return false;
    return (
      EQUIPMENT_CATALOG.mainhand.find((d) => d.baseId === mh.baseId)?.isTwoHanded ??
      mh.baseId.startsWith('2H_')
    );
  }, [kit]);

  const resolvedKit = useMemo(() => {
    return kit.map((slot) => {
      const disabledOffhand = slot.slot === 'offhand' && mainhandIs2H;
      const itemId = buildAlbionItemId(slot.baseId, slot.tier, slot.enchant);
      const price = disabledOffhand
        ? 0
        : resolveItemPrice(
            itemId,
            settings.server,
            settings.city,
            slot.quality,
            settings.useLiveApi,
          ).effectivePrice;
      return {
        ...slot,
        itemId,
        price,
        disabledOffhand,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kit, mainhandIs2H, settings, priceVersion]);

  const singleKitCost = useMemo(
    () => resolvedKit.reduce((acc, s) => acc + s.price, 0),
    [resolvedKit],
  );

  const updateKitSlot = (slotName: EquipmentSlot, patch: Partial<KitSlotConfig>) => {
    setKit((prev) =>
      prev.map((s) => (s.slot === slotName ? { ...s, ...patch } : s)),
    );
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="bg-[#161b22] border border-[#21262d] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 bg-[#0f1117] border border-[#21262d] rounded-lg p-1 max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('split')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'split'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>PvP Loot Split</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('regear')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'regear'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Kit Regear Estimator (10-Slot)</span>
          </button>
        </div>

        <span className="text-xs text-slate-400">
          Pricing City: <strong className="text-slate-200">{settings.city}</strong>
        </span>
      </div>

      {activeTab === 'split' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Loot Input */}
          <section className="xl:col-span-7 bg-[#161b22] border border-[#21262d] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-100">
                  Loot Valuation
                </h2>
                <p className="text-xs text-slate-400">
                  Choose Quick Silver Total or build an itemized loot bag with live {settings.city} prices
                </p>
              </div>
              <div className="flex items-center bg-[#0f1117] border border-[#21262d] rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setInputMode('itemized')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    inputMode === 'itemized'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Itemized Bag
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('quick')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    inputMode === 'quick'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Quick Silver Total
                </button>
              </div>
            </div>

            {inputMode === 'quick' ? (
              <div className="bg-[#0f1117] border border-[#21262d] rounded-lg p-5 space-y-2">
                <label
                  htmlFor="quick-silver-input"
                  className="block text-xs font-medium text-slate-300"
                >
                  Estimated Chest / Bag Value (Silver)
                </label>
                <input
                  id="quick-silver-input"
                  type="number"
                  min={0}
                  step={50000}
                  value={quickSilver}
                  onChange={(e) => setQuickSilver(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-[#161b22] border border-[#21262d] rounded-lg px-4 py-3 text-xl font-mono font-bold tabular-nums text-emerald-400 focus:outline-none focus:border-emerald-500"
                />
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleAddLootItem}
                  className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 bg-[#0f1117] border border-[#21262d] rounded-lg p-3"
                >
                  <div className="col-span-2">
                    <label htmlFor="loot-add-item" className="block text-[11px] text-slate-400 mb-1">
                      Item
                    </label>
                    <select
                      id="loot-add-item"
                      value={addItemBaseId}
                      onChange={(e) => setAddItemBaseId(e.target.value)}
                      className="w-full bg-[#161b22] border border-[#21262d] rounded-md px-2 py-1.5 text-xs text-slate-100"
                    >
                      {ALL_LOOTABLE_DEFS.map((d) => (
                        <option key={d.baseId} value={d.baseId}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="loot-add-tier" className="block text-[11px] text-slate-400 mb-1">
                      Tier
                    </label>
                    <select
                      id="loot-add-tier"
                      value={addTier}
                      onChange={(e) => setAddTier(Number(e.target.value) as Tier)}
                      className="w-full bg-[#161b22] border border-[#21262d] rounded-md px-2 py-1.5 text-xs font-mono text-slate-100"
                    >
                      {TIERS.map((t) => (
                        <option key={t} value={t}>
                          T{t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="loot-add-enchant" className="block text-[11px] text-slate-400 mb-1">
                      Enchant
                    </label>
                    <select
                      id="loot-add-enchant"
                      value={addEnchant}
                      onChange={(e) => setAddEnchant(Number(e.target.value) as Enchantment)}
                      className="w-full bg-[#161b22] border border-[#21262d] rounded-md px-2 py-1.5 text-xs font-mono text-slate-100"
                    >
                      {ENCHANTS.map((en) => (
                        <option key={en} value={en}>
                          .{en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="loot-add-quality" className="block text-[11px] text-slate-400 mb-1">
                      Quality
                    </label>
                    <select
                      id="loot-add-quality"
                      value={addQuality}
                      onChange={(e) => setAddQuality(Number(e.target.value) as ItemQuality)}
                      className="w-full bg-[#161b22] border border-[#21262d] rounded-md px-2 py-1.5 text-xs text-slate-100"
                    >
                      {QUALITY_OPTIONS.map((q) => (
                        <option key={q.value} value={q.value}>
                          {q.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end gap-1.5">
                    <div className="w-14">
                      <label htmlFor="loot-add-qty" className="block text-[11px] text-slate-400 mb-1">
                        Qty
                      </label>
                      <input
                        id="loot-add-qty"
                        type="number"
                        min={1}
                        max={999}
                        value={addQty}
                        onChange={(e) => setAddQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full bg-[#161b22] border border-[#21262d] rounded-md px-2 py-1.5 text-xs font-mono text-slate-100"
                      />
                    </div>
                    <button
                      type="submit"
                      aria-label="Add item to loot bag"
                      className="flex-1 flex items-center justify-center py-1.5 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </form>

                {/* Loot Bag Items */}
                <div className="divide-y divide-[#21262d] border border-[#21262d] rounded-lg overflow-hidden">
                  {resolvedLootBag.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      Loot bag is empty. Add items above to value your PvP haul.
                    </div>
                  ) : (
                    resolvedLootBag.map((item) => (
                      <div
                        key={item.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-[#0f1117]/50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AlbionItemIcon
                            itemId={item.itemId}
                            name={item.name}
                            quality={item.quality}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-100 truncate">
                              {item.quantity}x {item.tier}.{item.enchant} {item.name}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                              {QUALITY_OPTIONS.find((q) => q.value === item.quality)?.label} ·{' '}
                              {formatSilver(item.unitPrice)} ea
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-mono font-semibold tabular-nums text-emerald-400">
                            {formatSilver(item.subtotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setLootBag((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            aria-label={`Remove ${item.name}`}
                            className="p-1 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </section>

          {/* Right: Split Deductions & Discord Export */}
          <section className="xl:col-span-5 bg-[#161b22] border border-[#21262d] rounded-xl p-5 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <h2 className="font-display font-semibold text-base text-slate-100">
                Payout & Deductions
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="split-party-size" className="block text-xs text-slate-400 mb-1">
                    Party Members
                  </label>
                  <input
                    id="split-party-size"
                    type="number"
                    min={1}
                    max={100}
                    value={partySize}
                    onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="split-guild-tax" className="block text-xs text-slate-400 mb-1">
                    Guild Tax (%)
                  </label>
                  <input
                    id="split-guild-tax"
                    type="number"
                    min={0}
                    max={100}
                    value={guildTaxPct}
                    onChange={(e) =>
                      setGuildTaxPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                    }
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="split-scout-cut" className="block text-xs text-slate-400 mb-1">
                    Scout / Bag Cut (%)
                  </label>
                  <input
                    id="split-scout-cut"
                    type="number"
                    min={0}
                    max={100}
                    value={scoutCutPct}
                    onChange={(e) =>
                      setScoutCutPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                    }
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="split-repair-cost" className="block text-xs text-slate-400 mb-1">
                    Repair Costs (Silver)
                  </label>
                  <input
                    id="split-repair-cost"
                    type="number"
                    min={0}
                    step={10000}
                    value={repairCost}
                    onChange={(e) => setRepairCost(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setApplyMarketSellTax((v) => !v)}
                aria-pressed={applyMarketSellTax}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                  applyMarketSellTax
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0f1117] border-[#21262d] text-slate-400'
                }`}
              >
                <span>
                  Deduct Market Sell Tax ({settings.taxMode === 'premium' ? '6.5%' : '10.5%'})
                </span>
                <span className="font-mono font-semibold">
                  {applyMarketSellTax ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            {/* Summary Card */}
            <div className="bg-[#0f1117] border border-[#21262d] rounded-xl p-4 space-y-2.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Gross Loot Value</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {formatSilver(splitResult.effectiveGross)}
                </span>
              </div>
              {splitResult.marketTaxDeducted > 0 && (
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Market Tax & Setup</span>
                  <span className="font-mono tabular-nums text-rose-400">
                    -{formatSilver(splitResult.marketTaxDeducted)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Guild Tax ({guildTaxPct}%)</span>
                <span className="font-mono tabular-nums text-rose-400">
                  -{formatSilver(splitResult.guildTaxSilver)}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Scout / Bag Cut ({scoutCutPct}%)</span>
                <span className="font-mono tabular-nums text-rose-400">
                  -{formatSilver(splitResult.scoutCutSilver)}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Repairs</span>
                <span className="font-mono tabular-nums text-rose-400">
                  -{formatSilver(splitResult.repairCostSilver)}
                </span>
              </div>

              <div className="pt-3 border-t border-[#21262d] flex items-baseline justify-between">
                <div>
                  <div className="text-xs text-slate-400">
                    Payout per Player ({partySize}x)
                  </div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-emerald-400 mt-0.5">
                    {formatSilver(splitResult.perPlayerPayout)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Net Pool</div>
                  <div className="text-xs font-mono tabular-nums text-slate-200">
                    {formatCompactSilver(splitResult.netDistributable)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyDiscord}
                className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
              >
                {copiedDiscord ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>
                  {copiedDiscord
                    ? 'Discord Split Copied!'
                    : 'Copy Discord Split Message'}
                </span>
              </button>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'regear' && (
        <div className="space-y-6">
          {/* Bulk Regear KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: '1x Full Kit Cost', mult: 1, highlight: true },
              { label: '5x Regear Sets', mult: 5, highlight: false },
              { label: '10x Regear Sets', mult: 10, highlight: false },
              { label: '20x Guild Regear', mult: 20, highlight: false },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-[#161b22] border border-[#21262d] rounded-xl p-4"
              >
                <div className="text-xs text-slate-400">{card.label}</div>
                <div
                  className={`mt-1 text-2xl font-mono font-bold tabular-nums ${
                    card.highlight ? 'text-emerald-400' : 'text-slate-100'
                  }`}
                >
                  {formatCompactSilver(singleKitCost * card.mult)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                  {formatSilver(singleKitCost * card.mult)} silver
                </div>
              </div>
            ))}
          </div>

          {/* 10-Slot Loadout Picker Table */}
          <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#21262d] flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm text-slate-100">
                10-Slot Regear Loadout ({settings.city} Prices)
              </h2>
              {mainhandIs2H && (
                <span className="text-xs text-amber-400">
                  2-Handed weapon equipped · Off-Hand slot excluded
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#21262d] text-xs text-slate-400 bg-[#0f1117]/60">
                    <th className="py-2.5 px-4 font-medium">Slot</th>
                    <th className="py-2.5 px-4 font-medium">Item</th>
                    <th className="py-2.5 px-4 font-medium">Tier</th>
                    <th className="py-2.5 px-4 font-medium">Enchant</th>
                    <th className="py-2.5 px-4 font-medium">Quality</th>
                    <th className="py-2.5 px-4 font-medium text-right">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d] text-sm">
                  {resolvedKit.map((row) => {
                    const options = EQUIPMENT_CATALOG[row.slot];
                    return (
                      <tr
                        key={row.slot}
                        className={row.disabledOffhand ? 'opacity-45' : 'hover:bg-[#21262d]/30'}
                      >
                        <td className="py-2.5 px-4 text-xs font-medium text-slate-300 whitespace-nowrap">
                          {SLOT_LABELS[row.slot]}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <AlbionItemIcon
                              itemId={row.itemId}
                              name={row.name}
                              quality={row.quality}
                              size="sm"
                            />
                            <select
                              aria-label={`${SLOT_LABELS[row.slot]} item`}
                              disabled={row.disabledOffhand}
                              value={row.baseId}
                              onChange={(e) => {
                                const def = options.find((o) => o.baseId === e.target.value);
                                updateKitSlot(row.slot, {
                                  baseId: e.target.value,
                                  name: def?.name ?? row.name,
                                  tier: def?.defaultTier ?? row.tier,
                                  isTwoHanded: def?.isTwoHanded,
                                });
                              }}
                              className="bg-[#0f1117] border border-[#21262d] rounded-md px-2.5 py-1.5 text-xs text-slate-100 min-w-[170px]"
                            >
                              {options.map((o) => (
                                <option key={o.baseId} value={o.baseId}>
                                  {o.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            aria-label={`${SLOT_LABELS[row.slot]} tier`}
                            disabled={row.disabledOffhand}
                            value={row.tier}
                            onChange={(e) =>
                              updateKitSlot(row.slot, { tier: Number(e.target.value) as Tier })
                            }
                            className="bg-[#0f1117] border border-[#21262d] rounded-md px-2 py-1.5 text-xs font-mono text-slate-100"
                          >
                            {TIERS.map((t) => (
                              <option key={t} value={t}>
                                T{t}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            aria-label={`${SLOT_LABELS[row.slot]} enchantment`}
                            disabled={row.disabledOffhand}
                            value={row.enchant}
                            onChange={(e) =>
                              updateKitSlot(row.slot, {
                                enchant: Number(e.target.value) as Enchantment,
                              })
                            }
                            className="bg-[#0f1117] border border-[#21262d] rounded-md px-2 py-1.5 text-xs font-mono text-slate-100"
                          >
                            {ENCHANTS.map((en) => (
                              <option key={en} value={en}>
                                .{en}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            aria-label={`${SLOT_LABELS[row.slot]} quality`}
                            disabled={row.disabledOffhand}
                            value={row.quality}
                            onChange={(e) =>
                              updateKitSlot(row.slot, {
                                quality: Number(e.target.value) as ItemQuality,
                              })
                            }
                            className="bg-[#0f1117] border border-[#21262d] rounded-md px-2 py-1.5 text-xs text-slate-100"
                          >
                            {QUALITY_OPTIONS.map((q) => (
                              <option key={q.value} value={q.value}>
                                {q.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-xs text-emerald-400">
                          {row.disabledOffhand ? '0 (2H)' : formatSilver(row.price)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
