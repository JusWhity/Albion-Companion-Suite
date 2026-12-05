export type ServerRegion = 'west' | 'europe' | 'east';

export type AlbionCity =
  | 'Caerleon'
  | 'Bridgewatch'
  | 'Fort Sterling'
  | 'Lymhurst'
  | 'Martlock'
  | 'Thetford'
  | 'Brecilien';

export type TaxMode = 'premium' | 'non-premium';

export type ModuleId =
  | 'islands'
  | 'roads'
  | 'loot-regear'
  | 'ip-sim'
  | 'focus-payback'
  | 'gathering-zvz';

export type Tier = 4 | 5 | 6 | 7 | 8;
export type Enchantment = 0 | 1 | 2 | 3 | 4;
export type ItemQuality = 1 | 2 | 3 | 4 | 5; // 1=Normal, 2=Good, 3=Outstanding, 4=Excellent, 5=Masterpiece

export interface GlobalMarketSettings {
  server: ServerRegion;
  city: AlbionCity;
  taxMode: TaxMode;
  useLiveApi: boolean;
}

export interface AodpPriceEntry {
  item_id: string;
  city: string;
  quality: number;
  sell_price_min: number;
  sell_price_min_date: string;
  sell_price_max: number;
  buy_price_min: number;
  buy_price_max: number;
  buy_price_max_date: string;
}

export interface ResolvedPrice {
  itemId: string;
  city: AlbionCity;
  quality: ItemQuality;
  sellMin: number;
  buyMax: number;
  effectivePrice: number;
  isDemo: boolean;
  updatedAt: number;
}

export interface ItemDefinition {
  baseId: string;
  name: string;
  category:
    | 'mainhand'
    | 'offhand'
    | 'head'
    | 'chest'
    | 'feet'
    | 'cape'
    | 'bag'
    | 'mount'
    | 'food'
    | 'potion'
    | 'resource'
    | 'refined'
    | 'farm'
    | 'journal'
    | 'artifact'
    | 'trash';
  isTwoHanded?: boolean;
  slot?: EquipmentSlot;
  baseFocus?: number;
  weight?: number;
  defaultTier?: Tier;
  defaultEnchant?: Enchantment;
}

export type EquipmentSlot =
  | 'mainhand'
  | 'offhand'
  | 'head'
  | 'chest'
  | 'feet'
  | 'cape'
  | 'bag'
  | 'mount'
  | 'food'
  | 'potion';

export type FarmCategory = 'crop' | 'herb' | 'pasture' | 'kennel';

export interface FarmProductDef {
  id: string;
  name: string;
  category: FarmCategory;
  tier: Tier;
  seedOrBabyId: string;
  seedOrBabyName: string;
  seedCostFixed?: number; // Farming Merchant silver price if cheaper/applicable
  productId: string;
  productName: string;
  feedId?: string;
  feedName?: string;
  feedPerDay?: number;
  baseYieldPerPlot: number; // Average harvest or 1 grown animal
  growthHours: number;
  baseSeedReturnChance: number; // e.g., 0.60, 0.8667, etc.
  focusSeedReturnChance: number; // e.g., 0.9333 or 1.40
  focusCostPerPlot: number;
  plotConstructionCost: number;
  famePerPlot: number;
}

export type LaborerType =
  | 'Tinker'
  | 'Fletcher'
  | 'Imbuer'
  | 'Blacksmith'
  | 'Gamekeeper'
  | 'Mercenary'
  | 'Stonecutter'
  | 'Lumberjack'
  | 'Cropper';

export interface LaborerReturnBundle {
  itemId: string;
  name: string;
  avgQtyAt100: number;
}

export interface LaborerDef {
  type: LaborerType;
  roleDescription: string;
  journalBaseId: string;
  journalNamePrefix: string;
  returnsByTier: Record<Tier, LaborerReturnBundle[]>;
}

export type RoadZoneType =
  | 'Royal City'
  | 'Outlands Black Zone'
  | 'Roads Green Chest'
  | 'Roads Blue Chest'
  | 'Roads Gold Chest'
  | 'Roads Hideout Zone';

export type PortalSize = '2-man' | '7-man' | '20-man';

export interface RoadNode {
  id: string;
  name: string;
  zoneType: RoadZoneType;
  tier: Tier;
  x: number;
  y: number;
}

export interface RoadEdge {
  id: string;
  fromId: string;
  toId: string;
  portalSize: PortalSize;
  chargesRemaining: number;
  expiresAt: number; // Unix timestamp ms
}

export interface RoadGraph {
  nodes: RoadNode[];
  edges: RoadEdge[];
}

export interface LootBagItem {
  id: string;
  baseId: string;
  name: string;
  tier: Tier;
  enchant: Enchantment;
  quality: ItemQuality;
  quantity: number;
  manualPrice?: number;
}

export interface KitSlotConfig {
  slot: EquipmentSlot;
  baseId: string;
  name: string;
  tier: Tier;
  enchant: Enchantment;
  quality: ItemQuality;
  isTwoHanded?: boolean;
}

export interface FocusActivityDef {
  id: string;
  category: 'Refining' | 'Gear Crafting' | 'Food Cooking' | 'Potion Brewing';
  name: string;
  outputItemId: string;
  outputQty: number;
  baseFocus: number;
  cityBonusReturnPct: number; // e.g., 36.7 base in bonus city -> 53.9% with focus
  noFocusReturnPct: number; // e.g., 36.7% in bonus city without focus
  materials: { itemId: string; name: string; qty: number }[];
}
