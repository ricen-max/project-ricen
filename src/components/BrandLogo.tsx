import { useState } from 'react';
import { RICEN_LOGO_URL } from '../data/seedData';

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'w-16 h-16' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xs flex items-center justify-center`}
        aria-label="Logo Ricen Pedia"
      >
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect x="2" y="2" width="36" height="36" rx="8" fill="#004E9F" />
          <path
            d="M12 28V12h9.5c3.5 0 5.5 1.9 5.5 4.9 0 2.3-1.2 4-3.4 4.6L27.5 28h-4.2l-3.4-5.9H15.8V28H12zm3.8-9h5.1c1.5 0 2.3-.7 2.3-1.9 0-1.2-.8-1.9-2.3-1.9h-5.1V19z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={RICEN_LOGO_URL}
      alt="Logo Ricen Pedia"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-contain rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xs`}
    />
  );
}
