import { Moon, MoonStar, Sun } from 'lucide-react';
import type { AppThemeId } from '../../domain/themes';
import { useTheme } from '../../hooks/useTheme';

const THEME_ICONS: Readonly<Record<AppThemeId, typeof Moon>> = {
  dark: Moon,
  navy: MoonStar,
  light: Sun,
};

interface ThemeSwitcherProps {
  /** Show text labels next to icons on larger viewports */
  showLabelsOnWide?: boolean;
  className?: string;
}

/**
 * Accessible, responsive multi-theme toggle rendered from the central APP_THEMES registry.
 * - Mobile (< sm): compact 1-tap cycle button with swatch + active icon to keep headers clean.
 * - Tablet / Desktop (sm+): full segmented radiogroup showing every registered theme directly.
 */
export function ThemeSwitcher({ showLabelsOnWide = false, className = '' }: ThemeSwitcherProps) {
  const { theme, themeDef, themes, setTheme, cycleTheme } = useTheme();
  const ActiveIcon = THEME_ICONS[theme] ?? Moon;

  return (
    <div className={`inline-flex items-center shrink-0 ${className}`}>
      {/* Mobile (< sm): compact single-button theme cycler */}
      <button
        type="button"
        onClick={cycleTheme}
        data-testid="theme-toggle-mobile"
        aria-label={`Aktif tema: ${themeDef.label}. Temayı değiştirmek için dokunun`}
        title={`Tema: ${themeDef.label} (Değiştir)`}
        className="sm:hidden inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="w-2.5 h-2.5 rounded-full border border-white/[0.35] shrink-0"
          style={{
            backgroundColor: themeDef.swatchBg,
            boxShadow: `inset 0 0 0 1px ${themeDef.swatchAccent}`,
          }}
        />
        <ActiveIcon className="w-3.5 h-3.5 text-[#F5B038]" />
      </button>

      {/* Tablet & Desktop (sm+): direct segmented theme switcher */}
      <div
        role="radiogroup"
        aria-label="Görünüm teması seçimi"
        data-testid="theme-switcher"
        className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-lg cockpit-well"
      >
        {themes.map((item) => {
          const Icon = THEME_ICONS[item.id] ?? Moon;
          const active = theme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={item.label}
              title={`${item.label} — ${item.description}`}
              data-testid={`theme-option-${item.id}`}
              onClick={() => setTheme(item.id)}
              className={`inline-flex items-center justify-center gap-1.5 h-7 px-2 rounded-md text-[11px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'bg-white/[0.10] border-white/[0.14] text-[#F8FAFC] shadow-xs'
                  : 'border-transparent text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-white/[0.03]'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: item.swatchBg,
                  boxShadow: `0 0 0 1px ${item.swatchAccent}`,
                }}
              />
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F5B038]' : ''}`} />
              {showLabelsOnWide && <span className="hidden xl:inline">{item.shortLabel}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
