import { memo } from 'react';
import {
  CalendarDays,
  ChevronRight,
  FileText,
  Gauge,
  ReceiptText,
} from 'lucide-react';
import { formatKm } from '../domain/formatters';

interface QuickActionsBarProps {
  currentOdometerKm: number;
  nextMilestoneSummary: string;
  totalLogCount: number;
  onQuickOdometer: () => void;
  onQuickReceipt: () => void;
  onJumpToCalendar: () => void;
  onOpenReport: () => void;
}

export const QuickActionsBar = memo(function QuickActionsBar({
  currentOdometerKm,
  nextMilestoneSummary,
  totalLogCount,
  onQuickOdometer,
  onQuickReceipt,
  onJumpToCalendar,
  onOpenReport,
}: QuickActionsBarProps) {
  const actions = [
    {
      id: 'odometer',
      testId: 'quick-action-odometer',
      label: 'Hızlı KM Güncelle',
      sublabel: formatKm(currentOdometerKm),
      icon: Gauge,
      iconColor: 'text-[#F5B038]',
      iconBg: 'bg-[#F59E0B]/10 border-[#F59E0B]/20',
      onClick: onQuickOdometer,
    },
    {
      id: 'receipt',
      testId: 'quick-action-receipt',
      label: 'Hızlı Fiş Ekle',
      sublabel: 'Fatura & bakım kaydı',
      icon: ReceiptText,
      iconColor: 'text-[#34D399]',
      iconBg: 'bg-[#10B981]/10 border-[#10B981]/20',
      onClick: onQuickReceipt,
    },
    {
      id: 'calendar',
      testId: 'quick-action-calendar',
      label: 'Bakım Takvimi',
      sublabel: nextMilestoneSummary,
      icon: CalendarDays,
      iconColor: 'text-[#38BDF8]',
      iconBg: 'bg-[#38BDF8]/10 border-[#38BDF8]/20',
      onClick: onJumpToCalendar,
    },
    {
      id: 'report',
      testId: 'quick-action-report',
      label: 'A4 PDF Karne',
      sublabel: totalLogCount > 0 ? `${totalLogCount} kayıt hazır` : 'Satış özeti oluştur',
      icon: FileText,
      iconColor: 'text-[#CBD5E1]',
      iconBg: 'bg-white/[0.05] border-white/[0.10]',
      onClick: onOpenReport,
    },
  ];

  return (
    <section
      aria-label="Hızlı erişim çubuğu"
      data-testid="quick-actions-bar"
      className="cockpit-panel rounded-xl px-3.5 sm:px-4 py-3.5 flex flex-col xl:flex-row xl:items-center gap-3"
    >
      <div className="flex items-center justify-between xl:justify-start gap-2 xl:w-28 shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B] whitespace-nowrap">
          Hızlı Erişim
        </span>
        <span className="xl:hidden text-[11px] text-[#475569]">Tek tıkla işlemler</span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 flex-1">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.id}
              type="button"
              data-testid={action.testId}
              onClick={action.onClick}
              className="group flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-3.5 py-2.5 rounded-lg bg-[#0A0E17] border border-white/[0.08] hover:border-white/[0.18] hover:bg-white/[0.035] transition-all duration-150 text-left cursor-pointer min-w-0"
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${action.iconBg}`}
                >
                  <Icon className={`w-4 h-4 ${action.iconColor}`} />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F8FAFC] group-hover:text-white truncate">
                    {action.label}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#94A3B8] truncate mt-0.5">
                    {action.sublabel}
                  </div>
                </div>
              </div>

              <ChevronRight className="hidden sm:block w-3.5 h-3.5 text-[#475569] group-hover:text-[#CBD5E1] group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          );
        })}
      </div>
    </section>
  );
});
