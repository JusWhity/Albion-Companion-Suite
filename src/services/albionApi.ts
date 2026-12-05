import { getDemoFallbackPrice, SERVERS } from '../data/albionData';
import {
  AlbionCity,
  AodpPriceEntry,
  ItemQuality,
  ResolvedPrice,
  ServerRegion,
} from '../types/albion';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const BATCH_SIZE = 50;
const BATCH_DELAY_MS = 250;
const STORAGE_KEY_PREFIX = 'albion_companion_aodp_v2_';

interface CachedRecord {
  entries: AodpPriceEntry[];
  fetchedAt: number;
}

const memoryCache = new Map<string, CachedRecord>();

function makeCacheKey(server: ServerRegion, itemId: string, city: AlbionCity): string {
  return `${server}::${city}::${itemId}`;
}

function readFromLocalStorage(key: string): CachedRecord | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRecord;
    if (!parsed || typeof parsed.fetchedAt !== 'number') return null;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) {
      window.localStorage.removeItem(STORAGE_KEY_PREFIX + key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeToLocalStorage(key: string, record: CachedRecord): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY_PREFIX + key, JSON.stringify(record));
  } catch {
    // Ignore quota exceeded
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function clearPriceCache(): void {
  memoryCache.clear();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(STORAGE_KEY_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    }
  } catch {
    // Ignore
  }
}

export interface FetchBatchResult {
  fetchedCount: number;
  usedFallback: boolean;
  lastUpdated: number;
  error?: string;
}

/**
 * Fetches AODP v2 prices in batches of max 50 items with 250ms spacing.
 * Uses 5-minute in-memory + localStorage cache and gracefully falls back if offline/rate-limited.
 */
export async function fetchAlbionPrices(
  itemIds: string[],
  server: ServerRegion,
  city: AlbionCity,
  useLiveApi: boolean,
  forceRefresh = false,
): Promise<FetchBatchResult> {
  const uniqueIds = Array.from(
    new Set(
      itemIds.filter(
        (id) =>
          Boolean(id) &&
          !id.startsWith('SILVER_BAG_') &&
          !id.includes('_TRASH') &&
          id !== 'T3_RUNE',
      ),
    ),
  );

  const now = Date.now();
  if (!useLiveApi || uniqueIds.length === 0) {
    return { fetchedCount: 0, usedFallback: true, lastUpdated: now };
  }

  const missingIds: string[] = [];
  for (const id of uniqueIds) {
    const key = makeCacheKey(server, id, city);
    if (!forceRefresh) {
      const mem = memoryCache.get(key);
      if (mem && now - mem.fetchedAt < CACHE_TTL_MS) {
        continue;
      }
      const ls = readFromLocalStorage(key);
      if (ls) {
        memoryCache.set(key, ls);
        continue;
      }
    }
    missingIds.push(id);
  }

  if (missingIds.length === 0) {
    return { fetchedCount: uniqueIds.length, usedFallback: false, lastUpdated: now };
  }

  const serverInfo = SERVERS.find((s) => s.id === server) ?? SERVERS[0];
  const chunks: string[][] = [];
  for (let i = 0; i < missingIds.length; i += BATCH_SIZE) {
    chunks.push(missingIds.slice(i, i + BATCH_SIZE));
  }

  let fetchedCount = 0;
  let hadError = false;
  let errorMsg: string | undefined;

  for (let idx = 0; idx < chunks.length; idx++) {
    if (idx > 0) {
      await sleep(BATCH_DELAY_MS);
    }
    const chunk = chunks[idx];
    const url = `${serverInfo.endpoint}${encodeURIComponent(chunk.join(','))}.json?locations=${encodeURIComponent(city)}&qualities=1,2,3,4,5`;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!res.ok) {
        hadError = true;
        errorMsg = `AODP HTTP ${res.status}`;
        continue;
      }

      const data = (await res.json()) as AodpPriceEntry[];
      if (Array.isArray(data)) {
        const grouped = new Map<string, AodpPriceEntry[]>();
        for (const row of data) {
          const arr = grouped.get(row.item_id) ?? [];
          arr.push(row);
          grouped.set(row.item_id, arr);
        }

        const stamp = Date.now();
        for (const id of chunk) {
          const entries = grouped.get(id) ?? [];
          const rec: CachedRecord = { entries, fetchedAt: stamp };
          const key = makeCacheKey(server, id, city);
          memoryCache.set(key, rec);
          writeToLocalStorage(key, rec);
          if (entries.length > 0) fetchedCount++;
        }
      }
    } catch (err) {
      hadError = true;
      errorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  return {
    fetchedCount,
    usedFallback: hadError && fetchedCount === 0,
    lastUpdated: Date.now(),
    error: errorMsg,
  };
}

/**
 * Synchronous, zero-crash price resolver.
 * Never returns 0/NaN/undefined unless item is genuinely worthless trash.
 */
export function resolveItemPrice(
  itemId: string,
  server: ServerRegion,
  city: AlbionCity,
  quality: ItemQuality = 1,
  useLiveApi = true,
): ResolvedPrice {
  const now = Date.now();
  const fallback = getDemoFallbackPrice(itemId, city, quality);

  if (!useLiveApi || itemId.startsWith('SILVER_BAG_')) {
    return {
      itemId,
      city,
      quality,
      sellMin: fallback,
      buyMax: Math.round(fallback * 0.92),
      effectivePrice: fallback,
      isDemo: true,
      updatedAt: now,
    };
  }

  const key = makeCacheKey(server, itemId, city);
  let rec = memoryCache.get(key);
  if (!rec) {
    rec = readFromLocalStorage(key) ?? undefined;
    if (rec) memoryCache.set(key, rec);
  }

  if (rec && rec.entries.length > 0) {
    // Find exact quality match, or fall back to quality 1
    const exact = rec.entries.find((e) => e.quality === quality && e.sell_price_min > 0);
    const anyValid =
      exact ??
      rec.entries.find((e) => e.quality === 1 && e.sell_price_min > 0) ??
      rec.entries.find((e) => e.sell_price_min > 0 || e.buy_price_max > 0);

    if (anyValid) {
      const sellMin = anyValid.sell_price_min > 0 ? anyValid.sell_price_min : fallback;
      const buyMax = anyValid.buy_price_max > 0 ? anyValid.buy_price_max : Math.round(sellMin * 0.9);
      return {
        itemId,
        city,
        quality,
        sellMin,
        buyMax,
        effectivePrice: sellMin,
        isDemo: false,
        updatedAt: rec.fetchedAt,
      };
    }
  }

  return {
    itemId,
    city,
    quality,
    sellMin: fallback,
    buyMax: Math.round(fallback * 0.92),
    effectivePrice: fallback,
    isDemo: true,
    updatedAt: now,
  };
}
