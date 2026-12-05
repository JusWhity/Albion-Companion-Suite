import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MODULE_NAV_ITEMS, Sidebar } from './components/Sidebar';
import { TopControlBar } from './components/TopControlBar';
import { AvalonMapperModule } from './modules/AvalonMapperModule';
import { FocusPaybackModule } from './modules/FocusPaybackModule';
import { GatheringZvZModule } from './modules/GatheringZvZModule';
import { IpSimulatorModule } from './modules/IpSimulatorModule';
import { IslandPlannerModule } from './modules/IslandPlannerModule';
import { LootSplitRegearModule } from './modules/LootSplitRegearModule';
import { fetchAlbionPrices } from './services/albionApi';
import { GlobalMarketSettings, ModuleId } from './types/albion';

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#map=')) {
      return 'roads';
    }
    return 'islands';
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<GlobalMarketSettings>({
    server: 'europe',
    city: 'Martlock',
    taxMode: 'premium',
    useLiveApi: true,
  });

  const [priceVersion, setPriceVersion] = useState(0);
  const [isFetching, setIsFetching] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(() => Date.now());
  const neededItemsRef = useRef<string[]>([]);

  const syncPrices = useCallback(
    async (itemIds: string[], forceRefresh = false) => {
      if (itemIds.length === 0) return;
      setIsFetching(true);
      try {
        const res = await fetchAlbionPrices(
          itemIds,
          settings.server,
          settings.city,
          settings.useLiveApi,
          forceRefresh,
        );
        setLastUpdated(res.lastUpdated);
        setPriceVersion((v) => v + 1);
      } finally {
        setIsFetching(false);
      }
    },
    [settings.server, settings.city, settings.useLiveApi],
  );

  const registerNeededItems = useCallback(
    (itemIds: string[]) => {
      neededItemsRef.current = itemIds;
      void syncPrices(itemIds, false);
    },
    [syncPrices],
  );

  // Re-sync when server, city, or live API toggle changes
  useEffect(() => {
    if (neededItemsRef.current.length > 0) {
      void syncPrices(neededItemsRef.current, false);
    }
  }, [settings.server, settings.city, settings.useLiveApi, syncPrices]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<GlobalMarketSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const handleRefreshPrices = useCallback(() => {
    void syncPrices(neededItemsRef.current, true);
  }, [syncPrices]);

  const activeModuleTitle = useMemo(() => {
    return (
      MODULE_NAV_ITEMS.find((item) => item.id === activeModule)?.label ??
      'Albion Companion Suite'
    );
  }, [activeModule]);

  return (
    <div className="min-h-screen flex bg-[#0f1117] text-slate-100">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopControlBar
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onRefreshPrices={handleRefreshPrices}
          isFetching={isFetching}
          lastUpdated={lastUpdated}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          activeModuleTitle={activeModuleTitle}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {activeModule === 'islands' && (
            <IslandPlannerModule
              settings={settings}
              priceVersion={priceVersion}
              registerNeededItems={registerNeededItems}
            />
          )}
          {activeModule === 'roads' && <AvalonMapperModule />}
          {activeModule === 'loot-regear' && (
            <LootSplitRegearModule
              settings={settings}
              priceVersion={priceVersion}
              registerNeededItems={registerNeededItems}
            />
          )}
          {activeModule === 'ip-sim' && (
            <IpSimulatorModule
              settings={settings}
              priceVersion={priceVersion}
              registerNeededItems={registerNeededItems}
            />
          )}
          {activeModule === 'focus-payback' && (
            <FocusPaybackModule
              settings={settings}
              priceVersion={priceVersion}
              registerNeededItems={registerNeededItems}
            />
          )}
          {activeModule === 'gathering-zvz' && (
            <GatheringZvZModule
              settings={settings}
              priceVersion={priceVersion}
              registerNeededItems={registerNeededItems}
            />
          )}
        </main>
      </div>
    </div>
  );
}
