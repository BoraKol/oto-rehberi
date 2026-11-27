import { memo, useMemo, useState } from 'react';
import { Activity, Gauge } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatKm, formatNumberTr } from '../domain/formatters';
import { useTheme } from '../hooks/useTheme';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';
import {
  buildMonthlyOdometerSeries,
  sliceMonthlyOdometerSeries,
  type MonthlyOdometerPoint,
} from '../utils/monthlyOdometer';
import { SegmentedControl } from './ui/SegmentedControl';

interface MonthlyOdometerChartProps {
  vehicle: Vehicle;
  logs: MaintenanceLog[];
  onAddMaintenance: () => void;
}

type ChartMetricMode = 'cumulative' | 'monthlyDelta';
type ChartRangeMode = '12m' | 'all';

const METRIC_OPTIONS = [
  { id: 'cumulative', label: 'Toplam Km' },
  { id: 'monthlyDelta', label: 'Aylık Artış (+km)' },
] as const;

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: MonthlyOdometerPoint;
  dotCenterFill: string;
}

function CheckpointDot({ cx, cy, payload, dotCenterFill }: CustomDotProps) {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) return null;

  if (payload.isRecorded) {
    return (
      <g>
        <circle cx={cx} cy={cy} r={5} fill={dotCenterFill} stroke="#F59E0B" strokeWidth={2.5} />
        <circle cx={cx} cy={cy} r={2} fill="#F59E0B" />
      </g>
    );
  }

  return <circle cx={cx} cy={cy} r={2.5} fill="#38BDF8" stroke={dotCenterFill} strokeWidth={1.2} />;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonthlyOdometerPoint }>;
  metricMode: ChartMetricMode;
}

function OdometerTooltip({ active, payload, metricMode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="bg-[#0A0F1A]/95 backdrop-blur-md border border-white/[0.16] rounded-lg px-3.5 py-2.5 shadow-2xl space-y-1.5 min-w-[180px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#F8FAFC]">{point.fullLabel}</span>
        <span
          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
            point.isRecorded
              ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FCD34D]'
              : 'bg-[#12161F] border-[#1F2937] text-[#94A3B8]'
          }`}
        >
          {point.isRecorded ? point.checkpointLabel ?? 'Kayıtlı' : 'Aylık Eğri'}
        </span>
      </div>

      <div className="space-y-1 pt-1 border-t border-[#1F2937] text-xs font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-[#94A3B8]">Kilometre:</span>
          <span
            className={
              metricMode === 'cumulative'
                ? 'font-semibold text-[#F59E0B]'
                : 'font-medium text-[#F8FAFC]'
            }
          >
            {formatKm(point.odometerKm)}
          </span>
        </div>
        {point.monthlyDeltaKm !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans text-[#94A3B8]">Aylık Artış:</span>
            <span className="font-semibold text-[#10B981]">+{formatKm(point.monthlyDeltaKm)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export const MonthlyOdometerChart = memo(function MonthlyOdometerChart({
  vehicle,
  logs,
  onAddMaintenance,
}: MonthlyOdometerChartProps) {
  const { themeDef } = useTheme();
  const chartPalette = themeDef.chart;
  const [metricMode, setMetricMode] = useState<ChartMetricMode>('cumulative');
  const [rangeMode, setRangeMode] = useState<ChartRangeMode>('12m');

  const fullSeries = useMemo(() => buildMonthlyOdometerSeries(vehicle, logs), [vehicle, logs]);

  const activeSeries = useMemo(
    () => (rangeMode === '12m' ? sliceMonthlyOdometerSeries(fullSeries, 12) : fullSeries),
    [rangeMode, fullSeries],
  );

  const canToggleRange = fullSeries.points.length > 12;

  const chartData = useMemo(
    () =>
      activeSeries.points.map((pt) => ({
        ...pt,
        deltaValue: pt.monthlyDeltaKm ?? 0,
      })),
    [activeSeries.points],
  );

  const cumulativeDomain = useMemo<[number, number]>(() => {
    if (chartData.length === 0) return [0, 10_000];
    let min = Infinity;
    let max = -Infinity;
    for (const d of chartData) {
      if (d.odometerKm < min) min = d.odometerKm;
      if (d.odometerKm > max) max = d.odometerKm;
    }
    const span = Math.max(2_000, max - min);
    const pad = Math.round(span * 0.14);
    return [
      Math.max(0, Math.floor((min - pad) / 1000) * 1000),
      Math.ceil((max + pad) / 1000) * 1000,
    ];
  }, [chartData]);

  return (
    <section
      aria-label="Aylık kilometre artışı çizgi grafiği"
      data-testid="monthly-odometer-chart"
      className="cockpit-panel rounded-xl p-4 sm:p-5 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg cockpit-well flex items-center justify-center shrink-0 text-[#FBBF24]">
            <Activity className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Aylık Kilometre Artışı</h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Bakım kayıtları ve güncel sayaç üzerinden aylık kullanım eğrisi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {activeSeries.hasEnoughHistory && (
            <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1 px-3 sm:px-3.5 py-1.5 rounded-lg cockpit-well text-xs font-mono tabular-nums">
              <div>
                <span className="font-sans text-[#64748B] mr-1.5">Dönem Artışı:</span>
                <span
                  data-testid="odometer-period-increase"
                  className="font-semibold text-[#FBBF24]"
                >
                  +{formatKm(activeSeries.totalIncreaseKm)}
                </span>
              </div>
              <span aria-hidden="true" className="hidden sm:inline text-white/[0.12]">
                |
              </span>
              <div>
                <span className="font-sans text-[#64748B] mr-1.5">Aylık Ort.:</span>
                <span data-testid="odometer-monthly-avg" className="font-semibold text-[#34D399]">
                  ~{formatKm(activeSeries.averageMonthlyKm)}
                </span>
              </div>
            </div>
          )}

          <SegmentedControl
            options={METRIC_OPTIONS}
            value={metricMode}
            onChange={setMetricMode}
            ariaLabel="Grafik görünüm modu"
          />

          {canToggleRange && (
            <div
              role="group"
              aria-label="Grafik zaman aralığı"
              className="inline-flex items-center p-0.5 rounded-lg cockpit-well"
            >
              <button
                type="button"
                aria-pressed={rangeMode === '12m'}
                onClick={() => setRangeMode('12m')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  rangeMode === '12m'
                    ? 'bg-[#1E293B] text-[#F8FAFC] shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Son 12 Ay
              </button>
              <button
                type="button"
                aria-pressed={rangeMode === 'all'}
                onClick={() => setRangeMode('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  rangeMode === 'all'
                    ? 'bg-[#1E293B] text-[#F8FAFC] shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Tüm Dönem ({fullSeries.points.length} Ay)
              </button>
            </div>
          )}
        </div>
      </div>

      {!activeSeries.hasEnoughHistory ? (
        <div className="h-56 rounded-lg cockpit-well flex flex-col items-center justify-center text-center p-6 space-y-3">
          <Gauge className="w-6 h-6 text-[#475569]" />
          <div className="space-y-1 max-w-sm">
            <div className="text-sm font-medium text-[#F8FAFC]">
              Aylık kilometre eğrisi için veri birikiyor
            </div>
            <p className="text-xs text-[#94A3B8]">
              Farklı tarihlere ait en az bir bakım kaydı eklediğinizde aylık kilometre artış
              grafiğiniz otomatik çizilir.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddMaintenance}
            className="px-3.5 py-1.5 rounded-lg cockpit-btn-primary text-xs font-semibold cursor-pointer"
          >
            Bakım Kaydı Ekle
          </button>
        </div>
      ) : (
        <>
          <div className="h-56 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="otokarneOdoLineGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="55%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#FBBF24" />
                  </linearGradient>
                  <linearGradient id="otokarneDeltaLineGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="100%" stopColor="#34D399" />
                  </linearGradient>
                </defs>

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
                  interval="preserveStartEnd"
                  minTickGap={22}
                />

                <YAxis
                  domain={metricMode === 'cumulative' ? cumulativeDomain : [0, 'auto']}
                  tick={{ fill: chartPalette.tickFill, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tickFormatter={(v) => {
                    const num = Number(v);
                    if (metricMode === 'cumulative') {
                      return num >= 1000 ? `${Math.round(num / 1000)}b` : String(num);
                    }
                    return `+${formatNumberTr(num)}`;
                  }}
                />

                <Tooltip
                  cursor={{ stroke: chartPalette.cursorStroke, strokeDasharray: '4 4' }}
                  content={<OdometerTooltip metricMode={metricMode} />}
                />

                {metricMode === 'monthlyDelta' && activeSeries.averageMonthlyKm > 0 && (
                  <ReferenceLine
                    y={activeSeries.averageMonthlyKm}
                    stroke="#10B981"
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                  />
                )}

                <Line
                  type="monotone"
                  dataKey={metricMode === 'cumulative' ? 'odometerKm' : 'deltaValue'}
                  stroke={
                    metricMode === 'cumulative'
                      ? 'url(#otokarneOdoLineGrad)'
                      : 'url(#otokarneDeltaLineGrad)'
                  }
                  strokeWidth={2.75}
                  dot={<CheckpointDot dotCenterFill={chartPalette.dotCenterFill} />}
                  activeDot={{
                    r: 6,
                    fill: metricMode === 'cumulative' ? '#F59E0B' : '#10B981',
                    stroke: chartPalette.dotCenterFill,
                    strokeWidth: 2,
                  }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.08] text-[11px] text-[#94A3B8]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full bg-[#0B0E14] border-2 border-[#F59E0B]"
                />
                Kayıtlı bakım / güncel sayaç noktası
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                Aylık kullanım geçişi
              </span>
            </div>
            <span className="font-mono tabular-nums text-[#64748B]">
              {activeSeries.points[0]?.shortLabel} –{' '}
              {activeSeries.points[activeSeries.points.length - 1]?.shortLabel} ·{' '}
              {activeSeries.recordedAnchorCount} kayıt noktası
            </span>
          </div>
        </>
      )}
    </section>
  );
});
