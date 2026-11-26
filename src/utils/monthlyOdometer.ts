import { MONTH_LONG_TR, MONTH_SHORT_TR } from '../domain/constants';
import { diffDays, formatIsoDate, parseIsoDate } from '../domain/formatters';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';

export interface MonthlyOdometerPoint {
  monthKey: string; // YYYY-MM
  shortLabel: string; // e.g. "Kas '26"
  fullLabel: string; // e.g. "Kasım 2026"
  odometerKm: number;
  monthlyDeltaKm: number | null;
  isRecorded: boolean;
  checkpointLabel: string | null;
}

export interface MonthlyOdometerSeries {
  points: MonthlyOdometerPoint[];
  totalIncreaseKm: number;
  averageMonthlyKm: number;
  recordedAnchorCount: number;
  hasEnoughHistory: boolean;
}

function formatMonthKey(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
}

function formatShortMonthLabel(year: number, monthIndex0: number): string {
  return `${MONTH_SHORT_TR[monthIndex0]} '${String(year).slice(-2)}`;
}

function formatFullMonthLabel(year: number, monthIndex0: number): string {
  return `${MONTH_LONG_TR[monthIndex0]} ${year}`;
}

interface OdometerAnchor {
  dateIso: string;
  date: Date;
  monthKey: string;
  odometerKm: number;
  label: string;
}

/**
 * Slices a precomputed full series to the last `maxMonths` entries in O(maxMonths)
 * without recomputing interpolation or anchor grouping.
 */
export function sliceMonthlyOdometerSeries(
  fullSeries: MonthlyOdometerSeries,
  maxMonths: number,
): MonthlyOdometerSeries {
  if (fullSeries.points.length <= maxMonths) {
    return fullSeries;
  }

  const slicedPoints = fullSeries.points.slice(fullSeries.points.length - maxMonths);
  const totalIncreaseKm =
    slicedPoints.length >= 2
      ? Math.max(
          0,
          slicedPoints[slicedPoints.length - 1].odometerKm - slicedPoints[0].odometerKm,
        )
      : 0;

  const deltaPoints = slicedPoints.filter((p) => p.monthlyDeltaKm !== null);
  const averageMonthlyKm =
    deltaPoints.length > 0
      ? Math.round(
          deltaPoints.reduce((sum, p) => sum + (p.monthlyDeltaKm ?? 0), 0) /
            deltaPoints.length /
            10,
        ) * 10
      : 0;

  return {
    points: slicedPoints,
    totalIncreaseKm,
    averageMonthlyKm,
    recordedAnchorCount: fullSeries.recordedAnchorCount,
    hasEnoughHistory: slicedPoints.length >= 2,
  };
}

/**
 * Builds a continuous monthly odometer progression series for the active vehicle.
 */
export function buildMonthlyOdometerSeries(
  vehicle: Vehicle,
  allLogs: readonly MaintenanceLog[],
  options?: {
    today?: Date;
    maxMonths?: number;
  },
): MonthlyOdometerSeries {
  const today = options?.today ?? new Date();
  const maxMonths = options?.maxMonths;

  const validLogs = allLogs
    .filter((l) => l.vehicleId === vehicle.id)
    .map((l) => ({ log: l, parsed: parseIsoDate(l.date) }))
    .filter((item): item is { log: MaintenanceLog; parsed: Date } => item.parsed !== null)
    .sort((a, b) => a.log.date.localeCompare(b.log.date) || a.log.odometerKm - b.log.odometerKm);

  const anchorsByDate = new Map<string, OdometerAnchor>();
  for (const { log, parsed } of validLogs) {
    const existing = anchorsByDate.get(log.date);
    if (!existing || log.odometerKm >= existing.odometerKm) {
      anchorsByDate.set(log.date, {
        dateIso: log.date,
        date: parsed,
        monthKey: formatMonthKey(parsed.getUTCFullYear(), parsed.getUTCMonth()),
        odometerKm: log.odometerKm,
        label: log.category,
      });
    }
  }

  const todayIso = formatIsoDate(today);
  const todayUtc = parseIsoDate(todayIso) ?? today;
  const todayMonthKey = formatMonthKey(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth());

  const existingAnchors = Array.from(anchorsByDate.values()).sort((a, b) =>
    a.dateIso.localeCompare(b.dateIso),
  );
  const lastLogAnchor = existingAnchors[existingAnchors.length - 1] ?? null;

  if (
    !lastLogAnchor ||
    (todayIso >= lastLogAnchor.dateIso && vehicle.currentOdometerKm >= lastLogAnchor.odometerKm)
  ) {
    const existingToday = anchorsByDate.get(todayIso);
    if (!existingToday || vehicle.currentOdometerKm >= existingToday.odometerKm) {
      anchorsByDate.set(todayIso, {
        dateIso: todayIso,
        date: todayUtc,
        monthKey: todayMonthKey,
        odometerKm: vehicle.currentOdometerKm,
        label: 'Güncel Sayaç',
      });
    }
  }

  const anchors = Array.from(anchorsByDate.values()).sort((a, b) =>
    a.dateIso.localeCompare(b.dateIso),
  );

  if (anchors.length === 0) {
    return {
      points: [],
      totalIncreaseKm: 0,
      averageMonthlyKm: 0,
      recordedAnchorCount: 0,
      hasEnoughHistory: false,
    };
  }

  const recordedByMonth = new Map<string, OdometerAnchor>();
  for (const anchor of anchors) {
    const existing = recordedByMonth.get(anchor.monthKey);
    if (
      !existing ||
      anchor.dateIso > existing.dateIso ||
      (anchor.dateIso === existing.dateIso && anchor.odometerKm >= existing.odometerKm)
    ) {
      recordedByMonth.set(anchor.monthKey, anchor);
    }
  }

  const firstAnchor = anchors[0];
  const lastAnchor = anchors[anchors.length - 1];

  const startYear = firstAnchor.date.getUTCFullYear();
  const startMonth = firstAnchor.date.getUTCMonth();
  const endYear = lastAnchor.date.getUTCFullYear();
  const endMonth = lastAnchor.date.getUTCMonth();

  const rawPoints: Omit<MonthlyOdometerPoint, 'monthlyDeltaKm'>[] = [];
  let cursorYear = startYear;
  let cursorMonth = startMonth;
  let anchorCursor = 0;

  let guard = 0;
  while (
    (cursorYear < endYear || (cursorYear === endYear && cursorMonth <= endMonth)) &&
    guard < 180
  ) {
    guard += 1;
    const monthKey = formatMonthKey(cursorYear, cursorMonth);
    const recorded = recordedByMonth.get(monthKey);

    if (recorded) {
      rawPoints.push({
        monthKey,
        shortLabel: formatShortMonthLabel(cursorYear, cursorMonth),
        fullLabel: formatFullMonthLabel(cursorYear, cursorMonth),
        odometerKm: Math.round(recorded.odometerKm),
        isRecorded: true,
        checkpointLabel: recorded.label,
      });
    } else {
      const midDate = new Date(Date.UTC(cursorYear, cursorMonth, 15, 12, 0, 0));
      while (anchorCursor < anchors.length - 2 && anchors[anchorCursor + 1].date < midDate) {
        anchorCursor += 1;
      }
      const prevAnchor = anchors[anchorCursor] ?? firstAnchor;
      const nextAnchor = anchors[anchorCursor + 1] ?? lastAnchor;

      const spanDays = Math.max(1, diffDays(prevAnchor.date, nextAnchor.date));
      const elapsedDays = Math.max(0, Math.min(spanDays, diffDays(prevAnchor.date, midDate)));
      const interpolated =
        prevAnchor.odometerKm + (nextAnchor.odometerKm - prevAnchor.odometerKm) * (elapsedDays / spanDays);

      rawPoints.push({
        monthKey,
        shortLabel: formatShortMonthLabel(cursorYear, cursorMonth),
        fullLabel: formatFullMonthLabel(cursorYear, cursorMonth),
        odometerKm: Math.round(interpolated / 10) * 10,
        isRecorded: false,
        checkpointLabel: null,
      });
    }

    cursorMonth += 1;
    if (cursorMonth > 11) {
      cursorMonth = 0;
      cursorYear += 1;
    }
  }

  const fullPoints: MonthlyOdometerPoint[] = rawPoints.map((pt, idx) => {
    if (idx === 0) {
      return { ...pt, monthlyDeltaKm: null };
    }
    return {
      ...pt,
      monthlyDeltaKm: Math.max(0, pt.odometerKm - rawPoints[idx - 1].odometerKm),
    };
  });

  const fullSeries: MonthlyOdometerSeries = {
    points: fullPoints,
    totalIncreaseKm:
      fullPoints.length >= 2
        ? Math.max(0, fullPoints[fullPoints.length - 1].odometerKm - fullPoints[0].odometerKm)
        : 0,
    averageMonthlyKm: (() => {
      const deltas = fullPoints.filter((p) => p.monthlyDeltaKm !== null);
      if (deltas.length === 0) return 0;
      return (
        Math.round(
          deltas.reduce((sum, p) => sum + (p.monthlyDeltaKm ?? 0), 0) / deltas.length / 10,
        ) * 10
      );
    })(),
    recordedAnchorCount: recordedByMonth.size,
    hasEnoughHistory: fullPoints.length >= 2,
  };

  return maxMonths ? sliceMonthlyOdometerSeries(fullSeries, maxMonths) : fullSeries;
}
