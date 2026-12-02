interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'w-16 h-16' }: BrandLogoProps) {
  return (
    <div
      className={`${className} rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-1 flex items-center justify-center shrink-0`}
      role="img"
      aria-label="Logo Ricen Pedia"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="10" fill="#FFFFFF" />
        {/* Stylized geometric emblem */}
        <path
          d="M32 9c2.5 0 4.5 2 4.5 4.5S34.5 18 32 18s-4.5-2-4.5-4.5S29.5 9 32 9Z"
          fill="#004E9F"
        />
        <path
          d="M21.5 16.5c2 0 3.6 1.6 3.6 3.6s-1.6 3.6-3.6 3.6-3.6-1.6-3.6-3.6 1.6-3.6 3.6-3.6Zm21 0c2 0 3.6 1.6 3.6 3.6s-1.6 3.6-3.6 3.6-3.6-1.6-3.6-3.6 1.6-3.6 3.6-3.6Z"
          fill="#0066CC"
        />
        <path
          d="M32 19.5c3.8 0 6.8 2.8 6.8 6.4 0 2.5-1.5 4.6-3.6 5.6V35h-6.4v-3.5c-2.1-1-3.6-3.1-3.6-5.6 0-3.6 3-6.4 6.8-6.4Z"
          fill="#004E9F"
        />
        <path
          d="M20 27.5c2.3 0 4.2 1.7 4.2 3.9 0 1.6-1 3-2.5 3.6H26v3h-6.5c-2.2 0-3.7-1.6-3.7-3.7 0-3.8 1.9-6.8 4.2-6.8Zm24 0c2.3 0 4.2 3 4.2 6.8 0 2.1-1.5 3.7-3.7 3.7H38v-3h4.3c-1.5-.6-2.5-2-2.5-3.6 0-2.2 1.9-3.9 4.2-3.9Z"
          fill="#0066CC"
        />
        <text
          x="32"
          y="48"
          textAnchor="middle"
          fill="#004E9F"
          fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="10.5"
          letterSpacing="0.8"
        >
          RICEN
        </text>
        <text
          x="32"
          y="57.5"
          textAnchor="middle"
          fill="#004E9F"
          fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
          fontWeight="800"
          fontSize="9.5"
          letterSpacing="0.8"
        >
          PEDIA
        </text>
      </svg>
    </div>
  );
}
