import {
  CATEGORY_PRESENTATION,
  MONTH_SHORT_TR,
} from '../domain/constants';
import { diffDays, parseIsoDate, sortLogsAscending } from '../domain/formatters';
import type { MaintenanceCategory, MaintenanceLog, Vehicle } from '../types/vehicle';

export interface CategoryAnalyticsItem {
  category: MaintenanceCategory;
  shortLabel: string;
  totalTry: number;
  count: number;
  avgCostTry: number;
  sharePercent: number;
  color: string;
}

export interface UsageIntensityPoint {
  id: string;
  periodLabel: string;
  fullRangeLabel: string;
  kmPerMonth: number;
  distanceKm: number;
  daysElapsed: number;
  serviceCount: number;
  intensityLevel: 'low' | 'balanced' | 'high';
  intensityLabel: string;
}

export interface MaintenanceAnalyticsSummary {
  totalSpendTry: number;
  pricedLogCount: number;
  totalLogCount: number;
  avgSpendPerVisitTry: number | null;
  topCategory: CategoryAnalyticsItem | null;
  categories: CategoryAnalyticsItem[];
  usagePoints: UsageIntensityPoint[];
  averageMonthlyKm: number | null;
  overallIntensityLevel: 'low' | 'balanced' | 'high' | 'unknown';
  overallIntensityLabel: string;
  peakPeriodLabel: string | null;
}

function formatMonthYearShort(date: Date): string {
  const month = MONTH_SHORT_TR[date.getUTCMonth()] ?? '';
  const yearShort = String(date.getUTCFullYear()).slice(-2);
  return `${month} '${yearShort}`;
}

export function classifyUsageIntensity(kmPerMonth: number): {
  level: 'low' | 'balanced' | 'high';
  label: string;
} {
  if (kmPerMonth < 750) {
    return { level: 'low', label: 'Sakin Kullanım' };
  }
  if (kmPerMonth <= 1650) {
    return { level: 'balanced', label: 'Dengeli Kullanım' };
  }
  return { level: 'high', label: 'Yoğun Kullanım' };
}

export function buildMaintenanceAnalytics(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
): MaintenanceAnalyticsSummary {
  const vehicleLogs = sortLogsAscending(logs.filter((l) => l.vehicleId === vehicle.id));
  const grouped = new Map<
    MaintenanceCategory,
    { totalTry: number; count: number; pricedCount: number }
  >();

  let totalSpendTry = 0;
  let pricedLogCount = 0;

  for (const log of vehicleLogs) {
    const cost =
      typeof log.totalCostTry === 'number' && Number.isFinite(log.totalCostTry) && log.totalCostTry > 0
        ? log.totalCostTry
        : 0;
    if (cost > 0) {
      totalSpendTry += cost;
      pricedLogCount += 1;
    }

    const existing = grouped.get(log.category) ?? { totalTry: 0, count: 0, pricedCount: 0 };
    existing.totalTry += cost;
    existing.count += 1;
    if (cost > 0) existing.pricedCount += 1;
    grouped.set(log.category, existing);
  }

  const categories: CategoryAnalyticsItem[] = Array.from(grouped.entries())
    .map(([category, stats]) => {
      const presentation = CATEGORY_PRESENTATION[category];
      return {
        category,
        shortLabel: presentation?.shortLabel ?? category,
        totalTry: Math.round(stats.totalTry),
        count: stats.count,
        avgCostTry: stats.pricedCount > 0 ? Math.round(stats.totalTry / stats.pricedCount) : 0,
        sharePercent:
          totalSpendTry > 0 ? Math.round((stats.totalTry / totalSpendTry) * 1000) / 10 : 0,
        color: presentation?.color ?? '#94A3B8',
      };
    })
    .sort((a, b) => b.totalTry - a.totalTry || b.count - a.count);

  interface Checkpoint {
    date: Date;
    km: number;
    label: string;
    isCurrent: boolean;
  }

  const checkpoints: Checkpoint[] = [];
  for (const log of vehicleLogs) {
    const parsed = parseIsoDate(log.date);
    if (!parsed || !Number.isFinite(log.odometerKm)) continue;
    checkpoints.push({
      date: parsed,
      km: log.odometerKm,
      label: formatMonthYearShort(parsed),
      isCurrent: false,
    });
  }

  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate(), 12));
  const lastCp = checkpoints[checkpoints.length - 1];
  if (
    lastCp &&
    todayUtc.getTime() > lastCp.date.getTime() &&
    vehicle.currentOdometerKm >= lastCp.km
  ) {
    checkpoints.push({
      date: todayUtc,
      km: vehicle.currentOdometerKm,
      label: formatMonthYearShort(todayUtc),
      isCurrent: true,
    });
  }

  const usagePoints: UsageIntensityPoint[] = [];
  for (let i = 1; i < checkpoints.length; i += 1) {
    const prev = checkpoints[i - 1];
    const curr = checkpoints[i];
    const daysElapsed = diffDays(prev.date, curr.date);
    const distanceKm = curr.km - prev.km;

    if (daysElapsed < 7 || distanceKm < 0) continue;

    const kmPerMonth = Math.round((distanceKm / daysElapsed) * 30.4375);
    const classification = classifyUsageIntensity(kmPerMonth);

    usagePoints.push({
      id: `period-${i}`,
      periodLabel: curr.isCurrent ? 'Güncel' : curr.label,
      fullRangeLabel: `${prev.label} → ${curr.isCurrent ? 'Bugün' : curr.label}`,
      kmPerMonth,
      distanceKm,
      daysElapsed,
      serviceCount: curr.isCurrent ? 0 : 1,
      intensityLevel: classification.level,
      intensityLabel: classification.label,
    });
  }

  let averageMonthlyKm: number | null = null;
  let overallIntensityLevel: MaintenanceAnalyticsSummary['overallIntensityLevel'] = 'unknown';
  let overallIntensityLabel = 'Veri birikiyor';
  let peakPeriodLabel: string | null = null;

  if (usagePoints.length > 0) {
    const totalDist = usagePoints.reduce((acc, p) => acc + p.distanceKm, 0);
    const totalDays = usagePoints.reduce((acc, p) => acc + p.daysElapsed, 0);
    if (totalDays > 0) {
      averageMonthlyKm = Math.round((totalDist / totalDays) * 30.4375);
      const cls = classifyUsageIntensity(averageMonthlyKm);
      overallIntensityLevel = cls.level;
      overallIntensityLabel = cls.label;
    }

    const peak = usagePoints.reduce(
      (best, cur) => (cur.kmPerMonth > best.kmPerMonth ? cur : best),
      usagePoints[0],
    );
    peakPeriodLabel = peak.fullRangeLabel;
  }

  return {
    totalSpendTry: Math.round(totalSpendTry),
    pricedLogCount,
    totalLogCount: vehicleLogs.length,
    avgSpendPerVisitTry: pricedLogCount > 0 ? Math.round(totalSpendTry / pricedLogCount) : null,
    topCategory: categories[0] ?? null,
    categories,
    usagePoints,
    averageMonthlyKm,
    overallIntensityLevel,
    overallIntensityLabel,
    peakPeriodLabel,
  };
}
