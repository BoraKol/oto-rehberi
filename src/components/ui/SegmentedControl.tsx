export interface SegmentedOption<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly count?: number;
  readonly testId?: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Reusable accessible segmented toggle control with responsive horizontal scrolling on narrow viewports.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center p-0.5 rounded-lg cockpit-well max-w-full overflow-x-auto no-scrollbar ${className}`}
    >
      {options.map((option) => {
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            data-testid={option.testId}
            onClick={() => onChange(option.id)}
            className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer border ${
              active
                ? 'bg-white/[0.10] border-white/[0.14] text-[#F8FAFC] shadow-xs'
                : 'border-transparent text-[#94A3B8] hover:text-[#E2E8F0]'
            }`}
          >
            {option.label}
            {typeof option.count === 'number' && (
              <span className="ml-1 font-mono tabular-nums text-[10px] opacity-75">
                ({option.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
