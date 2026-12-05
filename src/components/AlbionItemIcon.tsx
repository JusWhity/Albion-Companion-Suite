import React, { useEffect, useState } from 'react';
import { Coins, Package } from 'lucide-react';
import { getAlbionIconUrl } from '../data/albionData';
import { ItemQuality } from '../types/albion';

interface AlbionItemIconProps {
  itemId: string;
  name: string;
  quality?: ItemQuality;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const TIER_COLORS: Record<number, { bg: string; border: string; text: string }> = {
  1: { bg: 'bg-slate-800/80', border: 'border-slate-600', text: 'text-slate-300' },
  2: { bg: 'bg-zinc-800/80', border: 'border-zinc-500', text: 'text-zinc-200' },
  3: { bg: 'bg-emerald-950/60', border: 'border-emerald-700', text: 'text-emerald-300' },
  4: { bg: 'bg-sky-950/60', border: 'border-sky-600/70', text: 'text-sky-300' },
  5: { bg: 'bg-rose-950/60', border: 'border-rose-600/70', text: 'text-rose-300' },
  6: { bg: 'bg-amber-950/60', border: 'border-amber-600/70', text: 'text-amber-300' },
  7: { bg: 'bg-orange-950/60', border: 'border-orange-500/70', text: 'text-orange-300' },
  8: { bg: 'bg-slate-900', border: 'border-slate-300/60', text: 'text-slate-100' },
};

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
};

export const AlbionItemIcon: React.FC<AlbionItemIconProps> = ({
  itemId,
  name,
  quality = 1,
  size = 'md',
  className = '',
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [itemId, quality]);

  const tierMatch = itemId.match(/^T(\d)_/);
  const tier = tierMatch ? Number(tierMatch[1]) : 4;
  const tierStyle = TIER_COLORS[tier] ?? TIER_COLORS[4];
  const isSilverBag = itemId.startsWith('SILVER_BAG_');
  const sizeClass = SIZE_CLASSES[size];

  if (isSilverBag) {
    return (
      <div
        className={`${sizeClass} rounded-md border border-amber-500/40 bg-amber-950/40 flex items-center justify-center shrink-0 ${className}`}
        title={name}
      >
        <Coins className="w-4 h-4 text-amber-400" aria-hidden="true" />
      </div>
    );
  }

  if (hasError || !itemId) {
    return (
      <div
        className={`${sizeClass} rounded-md border ${tierStyle.border} ${tierStyle.bg} flex flex-col items-center justify-center shrink-0 select-none ${className}`}
        title={name}
      >
        <Package className={`w-3.5 h-3.5 ${tierStyle.text}`} aria-hidden="true" />
        <span className={`text-[9px] font-mono font-semibold leading-none mt-0.5 ${tierStyle.text}`}>
          T{tier}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-md border border-[#21262d] bg-[#0f1117] flex items-center justify-center overflow-hidden shrink-0 ${className}`}
    >
      <img
        src={getAlbionIconUrl(itemId, quality)}
        alt={name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setHasError(true)}
        className="w-full h-full object-contain p-0.5"
      />
    </div>
  );
};
