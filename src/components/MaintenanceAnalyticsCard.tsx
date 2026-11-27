import { memo, useMemo, useState } from 'react';
import { BarChart3, Gauge, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatDecimalTr,
  formatKm,
  formatNumberTr,
  formatTry,
} from '../domain/formatters';
import { useTheme } from '../hooks/useTheme';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';
import {
  buildMaintenanceAnalytics,
  type CategoryAnalyticsItem,
  type UsageIntensityPoint,
} from '../utils/maintenanceAnalytics';
import { SegmentedControl } from './ui/SegmentedControl';

interface MaintenanceAnalyticsCardProps {
  vehicle: Vehicle;
  logs: MaintenanceLog[];
  onAddMaintenance: () => void;
}

type AnalyticsViewMode = 'spend' | 'intensity';

const ANALYTICS_VIEW_OPTIONS = [
  { id: 'spend', label: 'Masraflar' },
  { id: 'intensity', label: 'Kullanım Yoğunluğu' },
] as const;

interface SpendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: CategoryAnalyticsItem }>;
}

function SpendTooltip({ active, payload }: SpendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="bg-[#0B101A]/95 backdrop-blur-md border border-white/[0.14] rounded-lg px-3.5 py-2.5 shadow-xl space-y-1.5 min-w-[190px]">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
          <span
            className="w-2 h-2 rounded-xs shrink-0"
            style={{ backgroundColor: item.color }}
            aria-hidden="true"
          />
          {item.category}
        </span>
        <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
          %{formatDecimalTr(item.sharePercent, 1)}
        </span>
      </div>

      <div className="pt-1.5 border-t border-white/[0.08] space-y-1 text-xs font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#94A3B8]">Toplam Harcama</span>
          <span className="font-semibold text-[#F8FAFC]">{formatTry(item.totalTry)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#94A3B8]">İşlem Sayısı</span>
          <span className="text-[#CBD5E1]">{item.count} kayıt</span>
        </div>
        {item.avgCostTry > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans text-[#94A3B8]">Ortalama</span>
            <span className="text-[#CBD5E1]">{formatTry(item.avgCostTry)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

interface IntensityTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: UsageIntensityPoint }>;
}

function IntensityTooltip({ active, payload }: IntensityTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;

  const levelColor =
    pt.intensityLevel === 'high'
      ? 'text-[#FBBF24]'
      : pt.intensityLevel === 'balanced'
        ? 'text-[#38BDF8]'
        : 'text-[#34D399]';

  return (
    <div className="bg-[#0B101A]/95 backdrop-blur-md border border-white/[0.14] rounded-lg px-3.5 py-2.5 shadow-xl space-y-1.5 min-w-[205px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#F8FAFC]">{pt.fullRangeLabel}</span>
      </div>
      <div className={`text-[11px] font-medium ${levelColor}`}>{pt.intensityLabel}</div>

      <div className="pt-1.5 border-t border-white/[0.08] space-y-1 text-xs font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#94A3B8]">Aylık Tempo</span>
          <span className="font-semibold text-[#F8FAFC]">~{formatKm(pt.kmPerMonth)} / ay</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#94A3B8]">Dönem Mesafesi</span>
          <span className="text-[#CBD5E1]">+{formatKm(pt.distanceKm)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#94A3B8]">Süre</span>
          <span className="text-[#CBD5E1]">{pt.daysElapsed} gün</span>
        </div>
      </div>
    </div>
  );
}

export const MaintenanceAnalyticsCard = memo(function MaintenanceAnalyticsCard({
  vehicle,
  logs,
  onAddMaintenance,
}: MaintenanceAnalyticsCardProps) {
  const { themeDef } = useTheme();
  const chartPalette = themeDef.chart;
  const [mode, setMode] = useState<AnalyticsViewMode>('spend');
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);

  const analytics = useMemo(() => buildMaintenanceAnalytics(vehicle, logs), [vehicle, logs]);

  const hasSpendData = analytics.categories.some((c) => c.totalTry > 0);
  const hasUsageData = analytics.usagePoints.length >= 2;

  const intensityColor =
    analytics.overallIntensityLevel === 'high'
      ? 'text-[#FBBF24]'
      : analytics.overallIntensityLevel === 'balanced'
        ? 'text-[#38BDF8]'
        : analytics.overallIntensityLevel === 'low'
          ? 'text-[#34D399]'
          : 'text-[#94A3B8]';

  return (
    <section
      aria-label="Bakım Analitiği"
      data-testid="maintenance-analytics-card"
      className="cockpit-panel rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#CBD5E1] shrink-0" />
            <h3 className="text-sm font-semibold text-[#F8FAFC] tracking-tight">Bakım Analitiği</h3>
          </div>
          <p className="text-xs text-[#94A3B8]">
            {mode === 'spend'
              ? `${analytics.totalLogCount} servis kaydının kategori bazlı masraf dağılımı`
              : 'Bakım dönemleri arasındaki aylık kilometre kullanım yoğunluğu'}
          </p>
        </div>

        <SegmentedControl
          options={ANALYTICS_VIEW_OPTIONS}
          value={mode}
          ariaLabel="Bakım analitiği görünümü"
          onChange={(nextMode) => {
            setMode(nextMode);
            setHoveredCategory(null);
          }}
        />
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4 py-3 border-y border-white/[0.07]">
        <div className="min-w-0">
          <div className="text-[10px] sm:text-[11px] text-[#64748B] truncate">Toplam Masraf</div>
          <div
            data-testid="analytics-total-spend"
            className="font-mono tabular-nums text-sm sm:text-lg font-semibold text-[#F8FAFC] mt-0.5 truncate"
          >
            {formatTry(analytics.totalSpendTry)}
          </div>
        </div>

        <div className="min-w-0 border-l border-white/[0.07] pl-2.5 sm:pl-4">
          <div className="text-[10px] sm:text-[11px] text-[#64748B] truncate">İşlem Ort.</div>
          <div className="font-mono tabular-nums text-sm sm:text-lg font-semibold text-[#CBD5E1] mt-0.5 truncate">
            {analytics.avgSpendPerVisitTry !== null
              ? formatTry(analytics.avgSpendPerVisitTry)
              : '—'}
          </div>
        </div>

        <div className="min-w-0 border-l border-white/[0.07] pl-2.5 sm:pl-4">
          <div className="text-[10px] sm:text-[11px] text-[#64748B] truncate">Tempo</div>
          <div
            data-testid="analytics-usage-pace"
            className="font-mono tabular-nums text-sm sm:text-lg font-semibold text-[#F8FAFC] mt-0.5 truncate"
          >
            {analytics.averageMonthlyKm !== null
              ? `${formatNumberTr(analytics.averageMonthlyKm)} km`
              : '—'}
            {analytics.averageMonthlyKm !== null && (
              <span className="text-[10px] sm:text-[11px] font-normal text-[#64748B]"> /ay</span>
            )}
          </div>
        </div>
      </div>

      {mode === 'spend' ? (
        <div key="spend-view" className="otokarne-fade-in space-y-4">
          {!hasSpendData ? (
            <div className="h-52 rounded-lg cockpit-well flex flex-col items-center justify-center text-center p-5 space-y-2.5">
              <Gauge className="w-5 h-5 text-[#475569]" />
              <div className="text-xs text-[#94A3B8] max-w-xs">
                Maliyet içeren bakım kayıtları eklendikçe kategori bazlı masraf grafiği burada
                oluşur.
              </div>
              <button
                type="button"
                onClick={onAddMaintenance}
                className="px-3.5 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#F8FAFC] hover:border-[#F59E0B]/50 cursor-pointer"
              >
                Bakım Kaydı Ekle
              </button>
            </div>
          ) : (
            <>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.categories}
                    margin={{ top: 8, right: 8, left: 0, bottom: 2 }}
                    onMouseLeave={() => setHoveredCategory(null)}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartPalette.gridStroke}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fill: chartPalette.tickFill, fontSize: 11 }}
                      axisLine={{ stroke: chartPalette.axisLineStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: chartPalette.mutedTickFill, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={42}
                      tickFormatter={(v) => {
                        const num = Number(v);
                        return num >= 1000 ? `${Math.round(num / 1000)}b` : String(num);
                      }}
                    />
                    <Tooltip
                      cursor={{ fill: chartPalette.barCursorFill }}
                      content={<SpendTooltip />}
                    />
                    <Bar
                      dataKey="totalTry"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={42}
                      isAnimationActive={false}
                      onMouseEnter={(_data, index) => {
                        const target = analytics.categories[index];
                        if (target) setHoveredCategory(target.category);
                      }}
                    >
                      {analytics.categories.map((entry) => {
                        const isDimmed =
                          hoveredCategory !== null && hoveredCategory !== entry.category;
                        return (
                          <Cell
                            key={entry.category}
                            fill={entry.color}
                            fillOpacity={isDimmed ? 0.35 : 0.92}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {analytics.categories.slice(0, 4).map((item) => {
                  const isActive = hoveredCategory === item.category;
                  return (
                    <button
                      key={item.category}
                      type="button"
                      onMouseEnter={() => setHoveredCategory(item.category)}
                      onMouseLeave={() => setHoveredCategory(null)}
                      onFocus={() => setHoveredCategory(item.category)}
                      onBlur={() => setHoveredCategory(null)}
                      className={`text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white/[0.05] border-white/[0.16]'
                          : 'bg-transparent border-white/[0.06] hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1] truncate">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.shortLabel}</span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-[#64748B] shrink-0">
                          %{Math.round(item.sharePercent)}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-xs font-semibold text-[#F8FAFC] mt-1">
                        {formatTry(item.totalTry)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : (
        <div key="intensity-view" className="otokarne-fade-in space-y-4">
          {!hasUsageData ? (
            <div className="h-52 rounded-lg cockpit-well flex flex-col items-center justify-center text-center p-5 space-y-2.5">
              <TrendingUp className="w-5 h-5 text-[#475569]" />
              <div className="text-xs text-[#94A3B8] max-w-xs">
                Periyodik kullanım yoğunluğunu görmek için farklı tarihlerde en az iki kilometre
                kaydı gereklidir.
              </div>
              <button
                type="button"
                onClick={onAddMaintenance}
                className="px-3.5 py-1.5 rounded-lg cockpit-btn-secondary text-xs font-medium text-[#F8FAFC] hover:border-[#F59E0B]/50 cursor-pointer"
              >
                Bakım Kaydı Ekle
              </button>
            </div>
          ) : (
            <>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={analytics.usagePoints}
                    margin={{ top: 10, right: 12, left: 0, bottom: 2 }}
                  >
                    <defs>
                      <linearGradient id="otokarneUsageGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartPalette.gridStroke}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="periodLabel"
                      tick={{ fill: chartPalette.tickFill, fontSize: 11 }}
                      axisLine={{ stroke: chartPalette.axisLineStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: chartPalette.mutedTickFill, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={44}
                      tickFormatter={(v) => formatNumberTr(Number(v))}
                    />
                    <Tooltip
                      cursor={{ stroke: chartPalette.cursorStroke, strokeDasharray: '3 3' }}
                      content={<IntensityTooltip />}
                    />
                    {analytics.averageMonthlyKm !== null && (
                      <ReferenceLine
                        y={analytics.averageMonthlyKm}
                        stroke={chartPalette.referenceStroke}
                        strokeDasharray="4 4"
                        strokeOpacity={0.5}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="kmPerMonth"
                      stroke="#38BDF8"
                      strokeWidth={2}
                      fill="url(#otokarneUsageGrad)"
                      dot={{
                        r: 3.5,
                        fill: chartPalette.dotCenterFill,
                        stroke: '#38BDF8',
                        strokeWidth: 2,
                      }}
                      activeDot={{
                        r: 5.5,
                        fill: '#38BDF8',
                        stroke: chartPalette.dotCenterFill,
                        strokeWidth: 2,
                      }}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07] text-xs">
                <div className="flex items-center gap-2 text-[#94A3B8]">
                  <span>Genel profil:</span>
                  <span className={`font-medium ${intensityColor}`}>
                    {analytics.overallIntensityLabel}
                  </span>
                </div>
                {analytics.peakPeriodLabel && (
                  <span className="font-mono tabular-nums text-[11px] text-[#64748B]">
                    En yoğun dönem: {analytics.peakPeriodLabel}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
});
