import {
  CRITICAL_PART_SPECS,
  MS_PER_DAY,
} from '../domain/constants';
import {
  diffDays,
  formatDateTr,
  formatIsoDate,
  formatKm,
  formatTry,
  getVehicleDisplayLabel,
  groupLogsByVehicleId,
  isPeriodicMaintenanceLog,
  logMatchesKeywords,
  parseIsoDate,
  sortLogsAscending,
  sortLogsDescending,
} from '../domain/formatters';
import {
  MAINTENANCE_CATEGORIES,
  type CategorySpend,
  type CriticalPartHealth,
  type DeadlineItem,
  type MaintenanceCategory,
  type MaintenanceLog,
  type MaintenanceStatus,
  type OdometerPoint,
  type Vehicle,
} from '../types/vehicle';

// Re-export core formatters/date helpers to preserve engine public API (zero breaking changes)
export {
  diffDays,
  formatDateTr,
  formatIsoDate,
  formatKm,
  formatTry,
  parseIsoDate,
};

export function classifyStatusByDays(
  remainingDays: number,
  warnThresholdDays = 30,
): MaintenanceStatus {
  if (remainingDays < 0) return 'GECIKTI';
  if (remainingDays <= warnThresholdDays) return 'YAKLASIYOR';
  return 'OK';
}

export function classifyStatusByKm(
  remainingKm: number,
  warnThresholdKm = 1500,
): MaintenanceStatus {
  if (remainingKm <= 0) return 'GECIKTI';
  if (remainingKm <= warnThresholdKm) return 'YAKLASIYOR';
  return 'OK';
}

export function combineStatuses(statuses: readonly MaintenanceStatus[]): MaintenanceStatus {
  if (statuses.includes('GECIKTI')) return 'GECIKTI';
  if (statuses.includes('YAKLASIYOR')) return 'YAKLASIYOR';
  return 'OK';
}

/**
 * 1. Periodic Oil & Filter Service calculation (deterministic km + days rule).
 */
export function calculateOilMaintenance(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
): DeadlineItem {
  const intervalKm = Math.max(1000, vehicle.oilIntervalKm || 10_000);
  const intervalDays = Math.max(30, vehicle.oilIntervalDays || 365);

  const sorted = sortLogsDescending(logs);
  const lastOilLog = sorted.find(isPeriodicMaintenanceLog);

  if (!lastOilLog) {
    return {
      id: 'periodic-oil',
      title: 'Periyodik Yağ & Filtre Bakımı',
      subtitle: `${formatKm(intervalKm)} / ${intervalDays} gün kuralı`,
      status: 'YAKLASIYOR',
      remainingKm: null,
      remainingDays: null,
      dueDate: null,
      progressPercent: 50,
      detailText: 'Henüz periyodik yağ bakım kaydı girilmedi.',
    };
  }

  const targetKm =
    lastOilLog.recommendedNextKm && lastOilLog.recommendedNextKm > lastOilLog.odometerKm
      ? lastOilLog.recommendedNextKm
      : lastOilLog.odometerKm + intervalKm;

  const effectiveKmInterval = Math.max(1000, targetKm - lastOilLog.odometerKm);
  const remainingKm = targetKm - vehicle.currentOdometerKm;
  const kmUsedRatio = Math.min(
    1,
    Math.max(0, (vehicle.currentOdometerKm - lastOilLog.odometerKm) / effectiveKmInterval),
  );

  const lastDate = parseIsoDate(lastOilLog.date);
  let remainingDays: number | null = null;
  let dueDateStr: string | null = null;
  let dayUsedRatio = 0;

  if (lastDate) {
    const dueDate = new Date(lastDate.getTime() + intervalDays * MS_PER_DAY);
    dueDateStr = formatIsoDate(dueDate);
    remainingDays = diffDays(today, dueDate);
    dayUsedRatio = Math.min(1, Math.max(0, (intervalDays - remainingDays) / intervalDays));
  }

  const kmStatus = classifyStatusByKm(
    remainingKm,
    Math.min(2000, Math.round(effectiveKmInterval * 0.2)),
  );
  const dayStatus = remainingDays !== null ? classifyStatusByDays(remainingDays, 45) : 'OK';
  const status = combineStatuses([kmStatus, dayStatus]);
  const progressPercent = Math.round(Math.max(kmUsedRatio, dayUsedRatio) * 100);

  const kmText =
    remainingKm > 0
      ? `${formatKm(remainingKm)} kaldı`
      : `${formatKm(Math.abs(remainingKm))} aşıldı`;
  const dayText =
    remainingDays === null
      ? ''
      : remainingDays >= 0
        ? `veya ${remainingDays} gün`
        : `(${Math.abs(remainingDays)} gün gecikti)`;

  return {
    id: 'periodic-oil',
    title: 'Periyodik Yağ & Filtre Bakımı',
    subtitle: `Son bakım: ${formatDateTr(lastOilLog.date)} · ${formatKm(lastOilLog.odometerKm)}`,
    status,
    remainingKm,
    remainingDays,
    dueDate: dueDateStr,
    progressPercent,
    detailText: `${kmText} ${dayText}`.trim(),
  };
}

/**
 * 2 & 3. Date-based statutory deadlines (TÜVTÜRK, Trafik Sigortası, Kasko).
 */
export function calculateDateDeadline(
  id: string,
  title: string,
  dueDateStr: string,
  cycleDays: number,
  warnDays: number,
  today: Date = new Date(),
): DeadlineItem {
  const dueDate = parseIsoDate(dueDateStr);
  if (!dueDate) {
    return {
      id,
      title,
      subtitle: 'Tarih tanımlanmadı',
      status: 'OK',
      remainingKm: null,
      remainingDays: null,
      dueDate: null,
      progressPercent: 0,
      detailText: 'Araç profilinden bitiş tarihi ekleyin.',
    };
  }

  const remainingDays = diffDays(today, dueDate);
  const status = classifyStatusByDays(remainingDays, warnDays);
  const elapsed = cycleDays - remainingDays;
  const progressPercent = Math.round(Math.min(100, Math.max(0, (elapsed / cycleDays) * 100)));

  const detailText =
    remainingDays < 0
      ? `${Math.abs(remainingDays)} gün gecikti`
      : remainingDays === 0
        ? 'Son gün bugün'
        : `${remainingDays} gün kaldı`;

  return {
    id,
    title,
    subtitle: `Son geçerlilik: ${formatDateTr(dueDateStr)}`,
    status,
    remainingKm: null,
    remainingDays,
    dueDate: dueDateStr,
    progressPercent,
    detailText,
  };
}

/**
 * 4. Seasonal Tire Swap reminder (Turkey statutory/recommended windows: Dec 1 winter, Apr 1 summer).
 */
export function calculateSeasonalTireDeadline(
  vehicle: Vehicle,
  today: Date = new Date(),
): DeadlineItem {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth() + 1;
  const isWinterSeason = month === 12 || month <= 3;

  const nextSwapDate = isWinterSeason
    ? new Date(Date.UTC(month === 12 ? year + 1 : year, 3, 1, 12, 0, 0))
    : new Date(Date.UTC(year, 11, 1, 12, 0, 0));

  const targetTireLabel = isWinterSeason
    ? '1 Nisan Yaz Lastiği Geçişi'
    : '1 Aralık Kış Lastiği Geçişi';

  const daysUntilSwap = diffDays(today, nextSwapDate);
  const dueDateStr = formatIsoDate(nextSwapDate);

  if (vehicle.tireType === 'Dört Mevsim') {
    return {
      id: 'seasonal-tire',
      title: 'Mevsimsel Lastik Durumu',
      subtitle: 'Takılı: Dört Mevsim Lastik',
      status: 'OK',
      remainingKm: null,
      remainingDays: daysUntilSwap,
      dueDate: dueDateStr,
      progressPercent: 25,
      detailText: `Diş derinliği & balans kontrolü (${formatDateTr(dueDateStr)})`,
    };
  }

  if (isWinterSeason && vehicle.tireType === 'Yaz') {
    return {
      id: 'seasonal-tire',
      title: 'Mevsimsel Lastik Durumu',
      subtitle: 'Takılı: Yaz Lastiği (Kış Dönemi)',
      status: 'GECIKTI',
      remainingKm: null,
      remainingDays: 0,
      dueDate: dueDateStr,
      progressPercent: 100,
      detailText: '1 Aralık – 1 Nisan kış dönemindesiniz, kış lastiğine geçin.',
    };
  }

  if (!isWinterSeason && vehicle.tireType === 'Kış' && month >= 5 && month <= 10) {
    return {
      id: 'seasonal-tire',
      title: 'Mevsimsel Lastik Durumu',
      subtitle: 'Takılı: Kış Lastiği (Yaz Dönemi)',
      status: 'YAKLASIYOR',
      remainingKm: null,
      remainingDays: 0,
      dueDate: dueDateStr,
      progressPercent: 92,
      detailText: 'Yaz dönemindesiniz, yakıt ve fren performansı için yaz lastiğine geçin.',
    };
  }

  const status: MaintenanceStatus = daysUntilSwap <= 25 ? 'YAKLASIYOR' : 'OK';
  const windowTotal = isWinterSeason ? 121 : 244;
  const progressPercent = Math.round(
    Math.min(100, Math.max(0, ((windowTotal - daysUntilSwap) / windowTotal) * 100)),
  );

  return {
    id: 'seasonal-tire',
    title: 'Mevsimsel Lastik Durumu',
    subtitle: `Takılı: ${vehicle.tireType} Lastiği · ${targetTireLabel}`,
    status,
    remainingKm: null,
    remainingDays: daysUntilSwap,
    dueDate: dueDateStr,
    progressPercent,
    detailText: `Değişime ${daysUntilSwap} gün kaldı`,
  };
}

/**
 * 5. Critical Component Lifespan Tracking (Brake pads, Battery, Timing belt/chain).
 */
export function calculateCriticalPartsHealth(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
): CriticalPartHealth[] {
  const sorted = sortLogsDescending(logs);

  return CRITICAL_PART_SPECS.map((spec) => {
    const match = sorted.find((log) => logMatchesKeywords(log, spec.keywords));
    if (!match) {
      const remaining = spec.intervalKm - vehicle.currentOdometerKm;
      const usedPercent = Math.round(
        Math.min(100, Math.max(0, (vehicle.currentOdometerKm / spec.intervalKm) * 100)),
      );
      return {
        id: spec.id,
        name: spec.name,
        intervalKm: spec.intervalKm,
        lastReplacedKm: null,
        lastReplacedDate: null,
        remainingKm: remaining,
        usedPercent,
        status: classifyStatusByKm(remaining, spec.warnKm),
      };
    }

    const drivenSince = Math.max(0, vehicle.currentOdometerKm - match.odometerKm);
    const remainingKm = spec.intervalKm - drivenSince;
    const usedPercent = Math.round(
      Math.min(100, Math.max(0, (drivenSince / spec.intervalKm) * 100)),
    );

    return {
      id: spec.id,
      name: spec.name,
      intervalKm: spec.intervalKm,
      lastReplacedKm: match.odometerKm,
      lastReplacedDate: match.date,
      remainingKm,
      usedPercent,
      status: classifyStatusByKm(remainingKm, spec.warnKm),
    };
  });
}

export interface MaintenanceRadarSummary {
  oil: DeadlineItem;
  tuvturk: DeadlineItem;
  trafficInsurance: DeadlineItem;
  kasko: DeadlineItem;
  seasonalTire: DeadlineItem;
  criticalParts: CriticalPartHealth[];
  overallStatus: MaintenanceStatus;
}

/**
 * Full maintenance radar summary for a vehicle.
 */
export function buildMaintenanceRadar(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
): MaintenanceRadarSummary {
  const oil = calculateOilMaintenance(vehicle, logs, today);
  const tuvturk = calculateDateDeadline(
    'tuvturk',
    'TÜVTÜRK Muayene',
    vehicle.tuvturkDueDate,
    730,
    45,
    today,
  );
  const trafficInsurance = calculateDateDeadline(
    'traffic-insurance',
    'Zorunlu Trafik Sigortası',
    vehicle.trafficInsuranceDueDate,
    365,
    30,
    today,
  );
  const kasko = calculateDateDeadline(
    'kasko',
    'Kasko Poliçesi',
    vehicle.kaskoDueDate,
    365,
    30,
    today,
  );
  const seasonalTire = calculateSeasonalTireDeadline(vehicle, today);
  const criticalParts = calculateCriticalPartsHealth(vehicle, logs);

  const overallStatus = combineStatuses([
    oil.status,
    tuvturk.status,
    trafficInsurance.status,
    kasko.status,
    seasonalTire.status,
    ...criticalParts.map((p) => p.status),
  ]);

  return {
    oil,
    tuvturk,
    trafficInsurance,
    kasko,
    seasonalTire,
    criticalParts,
    overallStatus,
  };
}

/**
 * Category spending summary across all 5 canonical categories.
 */
export function calculateCategorySpend(logs: readonly MaintenanceLog[]): CategorySpend[] {
  const map = new Map<MaintenanceCategory, { totalTry: number; count: number }>();
  for (const cat of MAINTENANCE_CATEGORIES) {
    map.set(cat, { totalTry: 0, count: 0 });
  }

  for (const log of logs) {
    const entry = map.get(log.category);
    if (entry) {
      entry.totalTry += log.totalCostTry ?? 0;
      entry.count += 1;
    }
  }

  return MAINTENANCE_CATEGORIES.map((category) => {
    const stats = map.get(category)!;
    return {
      category,
      totalTry: stats.totalTry,
      count: stats.count,
    };
  });
}

export function calculateTotalSpend(logs: readonly MaintenanceLog[]): number {
  return logs.reduce((sum, l) => sum + (l.totalCostTry ?? 0), 0);
}

/**
 * Chronological odometer progression strip for the A4 Resale Maintenance Card.
 */
export function buildOdometerProgression(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
): OdometerPoint[] {
  const ascending = sortLogsAscending(logs);
  const points: OdometerPoint[] = [];

  for (let i = 0; i < ascending.length; i += 1) {
    const current = ascending[i];
    const prev = i > 0 ? ascending[i - 1] : null;
    const deltaKm = prev ? current.odometerKm - prev.odometerKm : null;
    points.push({
      date: current.date,
      odometerKm: current.odometerKm,
      label: current.category,
      deltaKm,
      isConsistent: deltaKm === null || deltaKm >= 0,
    });
  }

  const lastLoggedKm = ascending.length > 0 ? ascending[ascending.length - 1].odometerKm : null;
  if (lastLoggedKm === null || vehicle.currentOdometerKm > lastLoggedKm) {
    const deltaKm = lastLoggedKm !== null ? vehicle.currentOdometerKm - lastLoggedKm : null;
    points.push({
      date: formatIsoDate(new Date()),
      odometerKm: vehicle.currentOdometerKm,
      label: 'Güncel Sayaç',
      deltaKm,
      isConsistent: deltaKm === null || deltaKm >= 0,
    });
  }

  return points;
}

export type CriticalAlertType =
  | 'periodic-oil'
  | 'tuvturk'
  | 'traffic-insurance'
  | 'kasko'
  | 'seasonal-tire'
  | 'critical-part';

export type CriticalAlertAction = 'add-maintenance' | 'edit-dates' | 'export-calendar';

export interface CriticalAlert {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  type: CriticalAlertType;
  title: string;
  severity: 'GECIKTI' | 'YAKLASIYOR';
  summary: string;
  subtitle: string;
  actionHint: CriticalAlertAction;
  urgencyScore: number;
}

export interface GarageCriticalSummary {
  alertsByVehicleId: Record<string, CriticalAlert[]>;
  allAlerts: CriticalAlert[];
  criticalVehicleCount: number;
  overdueCount: number;
  approachingCount: number;
}

function computeUrgencyScore(
  severity: 'GECIKTI' | 'YAKLASIYOR',
  remainingDays: number | null,
  remainingKm: number | null,
): number {
  const base = severity === 'GECIKTI' ? 1000 : 500;
  const dayFactor =
    remainingDays !== null ? Math.max(-200, Math.min(200, 100 - remainingDays)) : 0;
  const kmFactor =
    remainingKm !== null ? Math.max(-200, Math.min(200, 100 - Math.round(remainingKm / 50))) : 0;
  return base + Math.max(dayFactor, kmFactor);
}

function extractCriticalAlertsFromVehicleLogs(
  vehicle: Vehicle,
  vehicleLogs: readonly MaintenanceLog[],
  today: Date,
): CriticalAlert[] {
  const radar = buildMaintenanceRadar(vehicle, vehicleLogs, today);
  const vehicleLabel = getVehicleDisplayLabel(vehicle, false);
  const alerts: CriticalAlert[] = [];

  const deadlineEntries: Array<{
    item: DeadlineItem;
    type: CriticalAlertType;
    actionHint: CriticalAlertAction;
  }> = [
    { item: radar.oil, type: 'periodic-oil', actionHint: 'add-maintenance' },
    { item: radar.trafficInsurance, type: 'traffic-insurance', actionHint: 'edit-dates' },
    { item: radar.kasko, type: 'kasko', actionHint: 'edit-dates' },
    { item: radar.tuvturk, type: 'tuvturk', actionHint: 'edit-dates' },
    { item: radar.seasonalTire, type: 'seasonal-tire', actionHint: 'add-maintenance' },
  ];

  for (const { item, type, actionHint } of deadlineEntries) {
    if (item.status === 'GECIKTI' || item.status === 'YAKLASIYOR') {
      alerts.push({
        id: `${vehicle.id}:${item.id}`,
        vehicleId: vehicle.id,
        vehicleLabel,
        type,
        title: item.title,
        severity: item.status,
        summary: item.detailText,
        subtitle: item.subtitle,
        actionHint,
        urgencyScore: computeUrgencyScore(item.status, item.remainingDays, item.remainingKm),
      });
    }
  }

  for (const part of radar.criticalParts) {
    if (
      part.lastReplacedKm !== null &&
      (part.status === 'GECIKTI' || part.status === 'YAKLASIYOR')
    ) {
      const summary =
        part.remainingKm !== null && part.remainingKm > 0
          ? `${formatKm(part.remainingKm)} kaldı`
          : 'Değişim ömrü doldu — kontrol edin';
      alerts.push({
        id: `${vehicle.id}:${part.id}`,
        vehicleId: vehicle.id,
        vehicleLabel,
        type: 'critical-part',
        title: part.name,
        severity: part.status,
        summary,
        subtitle: `Son değişim: ${formatKm(part.lastReplacedKm)}`,
        actionHint: 'add-maintenance',
        urgencyScore: computeUrgencyScore(part.status, null, part.remainingKm),
      });
    }
  }

  return alerts.sort((a, b) => b.urgencyScore - a.urgencyScore);
}

/**
 * Extracts all approaching and overdue alerts for a single vehicle, sorted by urgency.
 */
export function extractVehicleCriticalAlerts(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
): CriticalAlert[] {
  const vehicleLogs = logs.filter((l) => l.vehicleId === vehicle.id);
  return extractCriticalAlertsFromVehicleLogs(vehicle, vehicleLogs, today);
}

/**
 * Evaluates critical status across every vehicle in O(V + L) using pre-grouped logs.
 */
export function extractGarageCriticalSummary(
  vehicles: readonly Vehicle[],
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
): GarageCriticalSummary {
  const logsByVehicle = groupLogsByVehicleId(logs);
  const alertsByVehicleId: Record<string, CriticalAlert[]> = {};
  const allAlerts: CriticalAlert[] = [];
  let criticalVehicleCount = 0;

  for (const vehicle of vehicles) {
    const vehicleLogs = logsByVehicle.get(vehicle.id) ?? [];
    const vehicleAlerts = extractCriticalAlertsFromVehicleLogs(vehicle, vehicleLogs, today);
    alertsByVehicleId[vehicle.id] = vehicleAlerts;
    if (vehicleAlerts.length > 0) {
      criticalVehicleCount += 1;
      allAlerts.push(...vehicleAlerts);
    }
  }

  allAlerts.sort((a, b) => b.urgencyScore - a.urgencyScore);

  let overdueCount = 0;
  let approachingCount = 0;
  for (const alert of allAlerts) {
    if (alert.severity === 'GECIKTI') overdueCount += 1;
    else approachingCount += 1;
  }

  return {
    alertsByVehicleId,
    allAlerts,
    criticalVehicleCount,
    overdueCount,
    approachingCount,
  };
}

export interface ResaleSummaryStats {
  totalCostTry: number;
  totalDistanceSinceFirstServiceKm: number | null;
  firstServiceDate: string | null;
  firstServiceKm: number | null;
  latestOdometerKm: number;
  costPerKmTry: number | null;
  serviceCount: number;
  receiptCount: number;
}

/**
 * Calculates total documented maintenance cost, distance since first service,
 * and cost-per-km for the A4 Resale Report snapshot.
 */
export function calculateResaleSummaryStats(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
): ResaleSummaryStats {
  const vehicleLogs = logs.filter((l) => l.vehicleId === vehicle.id);
  const totalCostTry = calculateTotalSpend(vehicleLogs);
  const receiptCount = vehicleLogs.filter((l) => Boolean(l.receiptUrl)).length;

  if (vehicleLogs.length === 0) {
    return {
      totalCostTry,
      totalDistanceSinceFirstServiceKm: null,
      firstServiceDate: null,
      firstServiceKm: null,
      latestOdometerKm: vehicle.currentOdometerKm,
      costPerKmTry: null,
      serviceCount: 0,
      receiptCount: 0,
    };
  }

  const chronological = sortLogsAscending(vehicleLogs);
  const firstLog = chronological[0];
  const highestLoggedKm = chronological.reduce(
    (max, log) => (log.odometerKm > max ? log.odometerKm : max),
    firstLog.odometerKm,
  );
  const latestOdometerKm = Math.max(vehicle.currentOdometerKm, highestLoggedKm);
  const totalDistanceSinceFirstServiceKm = Math.max(0, latestOdometerKm - firstLog.odometerKm);
  const costPerKmTry =
    totalDistanceSinceFirstServiceKm > 0 && totalCostTry > 0
      ? Number((totalCostTry / totalDistanceSinceFirstServiceKm).toFixed(2))
      : null;

  return {
    totalCostTry,
    totalDistanceSinceFirstServiceKm,
    firstServiceDate: firstLog.date,
    firstServiceKm: firstLog.odometerKm,
    latestOdometerKm,
    costPerKmTry,
    serviceCount: vehicleLogs.length,
    receiptCount,
  };
}
