import { useState } from 'react';
import { formatRobux } from '../data/seedData';
import type { RobuxPackage } from '../types/ricen';

interface ProductArtworkProps {
  pkg: RobuxPackage;
  className?: string;
}

export function ProductArtwork({ pkg, className = 'w-full aspect-[4/3]' }: ProductArtworkProps) {
  const [imgError, setImgError] = useState(false);

  if (pkg.imageUrl && !imgError) {
    return (
      <div className={`${className} overflow-hidden bg-light-surface-container-low relative`}>
        <img
          src={pkg.imageUrl}
          alt={pkg.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className={`${className} overflow-hidden bg-light-surface-container-low relative flex flex-col items-center justify-center p-gutter-lg border-b border-light-surface-container`}>
      <div className="w-16 h-16 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center font-display font-bold text-title-lg tracking-tight shadow-sm mb-gutter-sm">
        R$
      </div>
      <span className="font-mono text-title-md font-semibold text-light-on-surface tabular-nums">
        {formatRobux(pkg.robuxAmount)}
      </span>
      <span className="font-label text-label-sm text-light-on-surface-variant">
        Roblox Official Currency
      </span>
    </div>
  );
}
