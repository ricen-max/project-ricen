import { useState } from 'react';
import { ROBUX_ICON_URL, formatRobux } from '../data/seedData';
import type { RobuxPackage } from '../types/ricen';

interface ProductArtworkProps {
  pkg: RobuxPackage;
  className?: string;
}

export function ProductArtwork({ pkg, className = 'w-12 h-12' }: ProductArtworkProps) {
  const [imgError, setImgError] = useState(false);
  const src = ROBUX_ICON_URL;

  if (!imgError) {
    return (
      <div
        className={`${className} overflow-hidden rounded-lg bg-white border border-light-outline-variant p-1 flex items-center justify-center shrink-0`}
      >
        <img
          src={src}
          alt={pkg.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${className} rounded-lg bg-light-primary text-light-on-primary flex items-center justify-center font-display font-bold text-label-md shrink-0`}
      aria-label={formatRobux(pkg.robuxAmount)}
    >
      R$
    </div>
  );
}
