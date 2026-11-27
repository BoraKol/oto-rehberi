import { BRAND_ICON_URL } from '../../domain/constants';

interface BrandMarkProps {
  size?: 'sm' | 'md';
  gradientWordmark?: boolean;
}

/**
 * Single source of truth for the OtoKarne brand icon and wordmark across headers.
 */
export function BrandMark({ size = 'md', gradientWordmark = false }: BrandMarkProps) {
  const iconDimensions = size === 'sm' ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-8 h-8';

  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 text-base sm:text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0">
      <span
        className={`theme-preserve-dark relative inline-flex ${iconDimensions} rounded-lg overflow-hidden border border-white/[0.14] bg-[#131823] shrink-0 transition-colors group-hover:border-[#F5B038]/45`}
      >
        <img
          src={BRAND_ICON_URL}
          alt=""
          aria-hidden="true"
          width={32}
          height={32}
          decoding="async"
          className="w-full h-full object-cover object-center scale-[1.85] select-none pointer-events-none"
        />
      </span>
      <span>
        Oto
        <span
          className={
            gradientWordmark
              ? 'bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] bg-clip-text text-transparent'
              : 'text-[#F5B038]'
          }
        >
          Karne
        </span>
      </span>
    </span>
  );
}
