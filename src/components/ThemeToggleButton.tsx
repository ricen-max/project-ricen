interface ThemeToggleButtonProps {
  isDark: boolean;
  onToggle: () => void;
  compact?: boolean;
  className?: string;
}

export function ThemeToggleButton({
  isDark,
  onToggle,
  compact = false,
  className = '',
}: ThemeToggleButtonProps) {
  const label = isDark ? 'Mode Terang' : 'Mode Gelap';
  const ariaLabel = isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={ariaLabel}
      aria-pressed={isDark}
      title={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-on-surface font-label text-label-md transition-colors duration-150 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary ${
        compact ? 'px-2.5 sm:px-3 py-2' : 'px-3 py-2'
      } ${className}`}
    >
      <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
        {isDark ? 'light_mode' : 'dark_mode'}
      </span>
      <span className={compact ? 'hidden sm:inline' : 'inline'}>{label}</span>
    </button>
  );
}
