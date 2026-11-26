import { memo } from 'react';
import { CalendarClock, Gauge, PlusCircle, TrendingUp } from 'lucide-react';
import { formatDecimalTr, formatKm } from '../domain/formatters';
import type { SmartMaintenanceForecast } from '../utils/maintenanceForecast';

interface SmartForecastCardProps {
  forecast: SmartMaintenanceForecast;
  onPlanMaintenance: () => void;
  onUpdateOdometer: () => void;
}

export const SmartForecastCard = memo(function SmartForecastCard({
  forecast,
  onPlanMaintenance,
  onUpdateOdometer,
}: SmartForecastCardProps) {
  const isOverdue = forecast.status === 'GECIKTI';
  const isApproaching = forecast.status === 'YAKLASIYOR';

  const containerSurface = isOverdue
    ? 'cockpit-panel-crimson'
    : isApproaching
      ? 'cockpit-panel-amber'
      : 'cockpit-panel';

  const statusMeta = isOverdue
    ? { label: 'Bakım Zamanı Geldi', color: 'text-[#FCA5A5]' }
    : isApproaching
      ? { label: 'Yaklaşan Bakım', color: 'text-[#F5B038]' }
      : { label: 'Planlı Öngörü', color: 'text-[#34D399]' };

  const confidenceColor =
    forecast.confidence === 'high'
      ? 'text-[#34D399]'
      : forecast.confidence === 'medium'
        ? 'text-[#F5B038]'
        : 'text-[#94A3B8]';

  return (
    <section
      aria-label="Akıllı Öngörü — Sonraki periyodik bakım tahmini"
      className={`${containerSurface} rounded-xl p-4 sm:p-5 space-y-4`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg cockpit-well flex items-center justify-center shrink-0 text-[#CBD5E1]">
            <TrendingUp className="w-4.5 h-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">Akıllı Öngörü</h3>
              <span aria-hidden="true" className="text-[#475569] text-xs">
                ·
              </span>
              <span className={`text-xs font-medium ${statusMeta.color}`}>{statusMeta.label}</span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Geçmiş bakım aralıkları ve güncel sürüş temponuza göre bir sonraki periyodik bakım
              tahmini
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
          <span className={confidenceColor}>{forecast.confidenceLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="cockpit-well rounded-lg p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              Tahmini Bakım Tarihi
            </span>
            <CalendarClock className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
          </div>
          <div
            data-testid="forecast-estimated-date"
            className={`font-mono tabular-nums text-lg font-semibold ${
              isOverdue ? 'text-[#FCA5A5]' : 'text-[#F8FAFC]'
            }`}
          >
            {isOverdue ? 'Hemen Planlayın' : forecast.estimatedDateLabel}
          </div>
          <div className="text-xs font-mono tabular-nums text-[#94A3B8]">
            {isOverdue
              ? forecast.remainingDays < 0
                ? `${Math.abs(forecast.remainingDays)} gün gecikti · ${forecast.triggerLabel}`
                : forecast.triggerLabel
              : `~${forecast.remainingDays} gün sonra · ${forecast.triggerLabel}`}
          </div>
        </div>

        <div className="cockpit-well rounded-lg p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              Hedef Bakım Kilometresi
            </span>
            <Gauge className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
          </div>
          <div
            data-testid="forecast-target-km"
            className="font-mono tabular-nums text-lg font-semibold text-[#FBBF24]"
          >
            {formatKm(forecast.targetKm)}
          </div>
          <div className="text-xs font-mono tabular-nums text-[#94A3B8]">
            {forecast.remainingKm > 0
              ? `${formatKm(forecast.remainingKm)} kaldı`
              : `${formatKm(Math.abs(forecast.remainingKm))} aşıldı`}{' '}
            ·{' '}
            {forecast.learnedFromHistory
              ? `Öğrenilen aralık: ${formatKm(forecast.effectiveIntervalKm)}`
              : `Aralık: ${formatKm(forecast.effectiveIntervalKm)}`}
          </div>
        </div>

        <div className="cockpit-well rounded-lg p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              Ortalama Sürüş Temposu
            </span>
            <TrendingUp className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
          </div>
          <div
            data-testid="forecast-monthly-pace"
            className="font-mono tabular-nums text-lg font-semibold text-[#F8FAFC]"
          >
            ~{formatKm(forecast.monthlyKmRate)}{' '}
            <span className="text-xs font-normal text-[#94A3B8]">/ ay</span>
          </div>
          <div className="text-xs font-mono tabular-nums text-[#94A3B8]">
            Günlük ort. {formatDecimalTr(forecast.dailyKmRate, 1)} km ·{' '}
            {forecast.historicalPeriodicCount > 0
              ? `${forecast.historicalPeriodicCount} periyodik kayıt`
              : 'Standart profil'}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
        <p className="text-xs text-[#CBD5E1] leading-relaxed">{forecast.insightText}</p>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onUpdateOdometer}
            className="px-3 py-2 sm:py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap cursor-pointer flex-1 sm:flex-none"
          >
            Km Güncelle
          </button>
          <button
            type="button"
            onClick={onPlanMaintenance}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg cockpit-btn-primary text-xs font-semibold whitespace-nowrap cursor-pointer flex-1 sm:flex-none"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Bakım Kaydet
          </button>
        </div>
      </div>
    </section>
  );
});
