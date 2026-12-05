import React from 'react';
import { Menu, RefreshCw } from 'lucide-react';
import { CITIES, SERVERS } from '../data/albionData';
import { AlbionCity, GlobalMarketSettings, ServerRegion, TaxMode } from '../types/albion';

interface TopControlBarProps {
  settings: GlobalMarketSettings;
  onUpdateSettings: (patch: Partial<GlobalMarketSettings>) => void;
  onRefreshPrices: () => void;
  isFetching: boolean;
  lastUpdated: number | null;
  onOpenMobileMenu: () => void;
  activeModuleTitle: string;
}

export const TopControlBar: React.FC<TopControlBarProps> = ({
  settings,
  onUpdateSettings,
  onRefreshPrices,
  isFetching,
  lastUpdated,
  onOpenMobileMenu,
  activeModuleTitle,
}) => {
  const formattedTime = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Not synced';

  return (
    <header className="bg-[#161b22] border-b border-[#21262d] px-4 lg:px-6 py-2.5 shrink-0">
      <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
        {/* Left: Mobile Menu + Current Module Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg border border-[#21262d] bg-[#0f1117] text-slate-300 hover:text-white"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display font-semibold text-base lg:text-lg text-slate-100 truncate whitespace-nowrap">
              {activeModuleTitle}
            </h1>
          </div>
        </div>

        {/* Right: Global Controls */}
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 w-full xl:w-auto xl:shrink-0">
          {/* Server Switcher */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="global-server-select" className="text-xs text-slate-400 hidden 2xl:inline">
              Server
            </label>
            <select
              id="global-server-select"
              aria-label="Select Albion server"
              value={settings.server}
              onChange={(e) => onUpdateSettings({ server: e.target.value as ServerRegion })}
              className="bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              {SERVERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {/* Home City Selector */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="global-city-select" className="text-xs text-slate-400 hidden 2xl:inline">
              City
            </label>
            <select
              id="global-city-select"
              aria-label="Select Home City"
              value={settings.city}
              onChange={(e) => onUpdateSettings({ city: e.target.value as AlbionCity })}
              className="bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              {CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>

          {/* Tax Setting Toggle */}
          <div
            role="group"
            aria-label="Market tax setting"
            className="flex items-center bg-[#0f1117] border border-[#21262d] rounded-lg p-0.5"
          >
            {(
              [
                { id: 'premium', label: 'Premium (6.5%)' },
                { id: 'non-premium', label: 'Non-Prem (10.5%)' },
              ] as { id: TaxMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ taxMode: opt.id })}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  settings.taxMode === opt.id
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Live API vs Offline Demo Toggle */}
          <div
            role="group"
            aria-label="Data source mode"
            className="flex items-center bg-[#0f1117] border border-[#21262d] rounded-lg p-0.5"
          >
            <button
              type="button"
              onClick={() => onUpdateSettings({ useLiveApi: true })}
              className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                settings.useLiveApi
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Live AODP
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ useLiveApi: false })}
              className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                !settings.useLiveApi
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Demo Data
            </button>
          </div>

          {/* Refresh Prices Button + Timestamp */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshPrices}
              disabled={isFetching}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>{isFetching ? 'Syncing...' : 'Refresh'}</span>
            </button>
            <span
              className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap hidden xl:inline"
              title="Last market price sync timestamp"
            >
              {formattedTime}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
