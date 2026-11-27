import { useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Edit3,
  PlusCircle,
  ShieldAlert,
} from 'lucide-react';
import type { CriticalAlert } from '../engine/maintenanceEngine';

interface CriticalStatusBadgeProps {
  alerts: CriticalAlert[];
  size?: 'sm' | 'md';
}

/**
 * Quiet editorial warning summary ("Kritik Durum") without pulsing arcade dots.
 */
export function CriticalStatusBadge({ alerts, size = 'md' }: CriticalStatusBadgeProps) {
  if (alerts.length === 0) return null;

  const hasOverdue = alerts.some((a) => a.severity === 'GECIKTI');
  const textColor = hasOverdue ? 'text-[#FCA5A5]' : 'text-[#F5B038]';
  const textSizing = size === 'sm' ? 'text-[11px]' : 'text-xs';

  return (
    <span
      data-testid="critical-status-badge"
      className={`inline-flex items-center gap-1.5 font-medium tabular-nums whitespace-nowrap shrink-0 ${textColor} ${textSizing}`}
    >
      {hasOverdue ? (
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>Kritik Durum</span>
      <span className="font-mono opacity-80">· {alerts.length}</span>
    </span>
  );
}

interface CriticalStatusBannerProps {
  activeVehicleAlerts: CriticalAlert[];
  otherVehicleAlerts?: CriticalAlert[];
  variant?: 'dashboard' | 'compact';
  onAddMaintenance?: () => void;
  onEditDates?: () => void;
  onExportCalendar?: () => void;
  onSelectVehicle?: (vehicleId: string) => void;
}

/**
 * Calm, high-clarity alert strip for approaching or overdue maintenance,
 * insurance, inspection, and seasonal tire deadlines.
 */
export function CriticalStatusBanner({
  activeVehicleAlerts,
  otherVehicleAlerts = [],
  variant = 'dashboard',
  onAddMaintenance,
  onEditDates,
  onExportCalendar,
  onSelectVehicle,
}: CriticalStatusBannerProps) {
  const [collapsed, setCollapsed] = useState(false);

  const hasActive = activeVehicleAlerts.length > 0;
  const hasOther = otherVehicleAlerts.length > 0;

  if (!hasActive && !hasOther) return null;

  const combined = [...activeVehicleAlerts, ...otherVehicleAlerts];
  const hasOverdue = combined.some((a) => a.severity === 'GECIKTI');

  const surfaceClass = hasOverdue ? 'cockpit-panel-crimson' : 'cockpit-panel-amber';
  const accentText = hasOverdue ? 'text-[#FCA5A5]' : 'text-[#F5B038]';

  const headline = hasOverdue
    ? 'Gecikmiş bakım veya süresi dolmuş sigorta/muayene var'
    : 'Yaklaşan periyodik bakım, sigorta veya mevsimsel geçiş uyarısı';

  const renderAction = (alert: CriticalAlert) => {
    if (alert.actionHint === 'add-maintenance' && onAddMaintenance) {
      return (
        <button
          type="button"
          onClick={onAddMaintenance}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cockpit-btn-secondary text-[11px] font-medium text-[#E2E8F0] hover:border-[#F59E0B]/45 hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PlusCircle className="w-3.5 h-3.5 text-[#F5B038]" />
          Bakım Kaydet
        </button>
      );
    }

    if (alert.actionHint === 'edit-dates' && onEditDates) {
      return (
        <button
          type="button"
          onClick={onEditDates}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cockpit-btn-secondary text-[11px] font-medium text-[#E2E8F0] hover:border-[#F59E0B]/45 hover:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5 text-[#F5B038]" />
          Tarih Güncelle
        </button>
      );
    }

    return null;
  };

  return (
    <section
      role="region"
      aria-label="Kritik durum uyarıları"
      data-testid="critical-status-banner"
      className={`rounded-xl overflow-hidden ${surfaceClass}`}
    >
      {/* Banner Header */}
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2 rounded-lg cockpit-well shrink-0 ${accentText}`}>
            {hasOverdue ? (
              <ShieldAlert className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`font-semibold ${accentText}`}>Kritik Durum</span>
              <span aria-hidden="true" className="text-[#475569]">
                ·
              </span>
              <span className="font-mono tabular-nums text-[#94A3B8]">
                {combined.length} aktif uyarı
              </span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#F8FAFC] leading-snug">
              {headline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onExportCalendar && hasActive && (
            <button
              type="button"
              onClick={onExportCalendar}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#F5B038] hover:border-[#F59E0B]/50 whitespace-nowrap cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Takvime Aktar
            </button>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            <span>{collapsed ? 'Detayları Göster' : 'Gizle'}</span>
            {collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Alert Rows with smooth CSS collapse/expand */}
      <div className="otokarne-collapse" data-open={!collapsed ? 'true' : 'false'}>
        <div>
          <div className="px-5 pb-4 pt-1 border-t border-white/[0.07] cockpit-subsurface space-y-2.5">
              {hasActive && (
                <div
                  className={
                    variant === 'compact'
                      ? 'grid grid-cols-1 md:grid-cols-2 gap-x-6 divide-y md:divide-y-0 divide-white/[0.06] pt-1'
                      : 'divide-y divide-white/[0.06]'
                  }
                >
                  {activeVehicleAlerts.map((alert) => {
                    const isOverdue = alert.severity === 'GECIKTI';
                    return (
                      <div
                        key={alert.id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 py-3 first:pt-2.5 last:pb-0.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-[#F8FAFC]">{alert.title}</span>
                            <span aria-hidden="true" className="text-[#475569]">
                              ·
                            </span>
                            <span
                              className={`font-medium ${
                                isOverdue ? 'text-[#FCA5A5]' : 'text-[#F5B038]'
                              }`}
                            >
                              {isOverdue ? 'Acil / Gecikti' : 'Yaklaşıyor'}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#CBD5E1]">
                            {alert.summary}
                            <span className="text-[#64748B] font-sans"> · {alert.subtitle}</span>
                          </div>
                        </div>

                        {renderAction(alert)}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Alerts on other vehicles in the user's garage */}
              {hasOther && (
                <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#94A3B8]">
                    Garajınızdaki diğer araçlarda bekleyen uyarı:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {Array.from(
                      new Map(otherVehicleAlerts.map((a) => [a.vehicleId, a])).values(),
                    ).map((sampleAlert) => {
                      const count = otherVehicleAlerts.filter(
                        (a) => a.vehicleId === sampleAlert.vehicleId,
                      ).length;
                      return (
                        <button
                          key={sampleAlert.vehicleId}
                          type="button"
                          onClick={() => onSelectVehicle?.(sampleAlert.vehicleId)}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg cockpit-btn-secondary text-xs text-[#F8FAFC] hover:border-[#F59E0B]/45 cursor-pointer"
                        >
                          <span className="font-medium">{sampleAlert.vehicleLabel}</span>
                          <span className="font-mono text-[11px] text-[#F5B038]">
                            {count} uyarı
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
        </div>
      </div>
    </section>
  );
}
