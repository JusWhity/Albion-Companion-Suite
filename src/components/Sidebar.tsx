import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  Compass,
  Flame,
  Pickaxe,
  Shield,
  Sprout,
  X,
} from 'lucide-react';
import { ModuleId } from '../types/albion';

export interface NavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const MODULE_NAV_ITEMS: NavItem[] = [
  { id: 'islands', label: 'Island & Laborers', shortLabel: 'Islands', icon: Sprout },
  { id: 'roads', label: 'Avalon Route Mapper', shortLabel: 'Avalon', icon: Compass },
  { id: 'loot-regear', label: 'PvP Split & Regear', shortLabel: 'PvP Split', icon: Coins },
  { id: 'ip-sim', label: 'Build & IP Simulator', shortLabel: 'IP Sim', icon: Shield },
  { id: 'focus-payback', label: 'Focus & Spec Payback', shortLabel: 'Focus', icon: Flame },
  { id: 'gathering-zvz', label: 'Gathering & ZvZ Loot', shortLabel: 'Gather/ZvZ', icon: Pickaxe },
];

interface SidebarProps {
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const handleSelect = (id: ModuleId) => {
    onSelectModule(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary module navigation"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#161b22] border-r border-[#21262d] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'w-[72px]' : 'w-64'}`}
      >
        {/* Brand Header */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-[#21262d] shrink-0">
          {!collapsed ? (
            <span className="font-display font-bold text-base tracking-tight text-slate-100 whitespace-nowrap">
              Albion Companion
            </span>
          ) : (
            <span
              className="font-display font-bold text-base text-emerald-400 mx-auto"
              title="Albion Companion Suite"
            >
              AC
            </span>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#21262d]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {MODULE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-500/12 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-300 hover:text-slate-100 hover:bg-[#21262d]/70 border border-transparent'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Collapse Button (Desktop) */}
        <div className="hidden lg:flex p-2.5 border-t border-[#21262d]">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-[#21262d] transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
};
