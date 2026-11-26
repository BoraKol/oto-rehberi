import {
  CRITICAL_PART_KEYWORDS_BY_ID,
  TIRE_KEYWORDS,
} from '../domain/constants';
import {
  formatKm,
  isPeriodicMaintenanceLog,
  logMatchesKeywords,
  normalizeTr,
  sortLogsDescending,
} from '../domain/formatters';
import {
  calculateCriticalPartsHealth,
  calculateOilMaintenance,
  calculateSeasonalTireDeadline,
  classifyStatusByKm,
  combineStatuses,
} from '../engine/maintenanceEngine';
import type {
  MaintenanceCategory,
  MaintenanceLog,
  MaintenanceStatus,
  Vehicle,
} from '../types/vehicle';

export type CriticalFilterMode = 'all' | 'critical' | 'overdue' | 'approaching';

export interface LogCriticalReason {
  source: 'periodic-oil' | 'seasonal-tire' | 'critical-part' | 'recommended-km';
  severity: 'GECIKTI' | 'YAKLASIYOR';
  label: string;
  detailText: string;
}

export interface LogCriticalAssessment {
  status: MaintenanceStatus;
  reasons: LogCriticalReason[];
  primaryLabel: string | null;
  primaryDetail: string | null;
}

export interface CriticalFilterCounts {
  all: number;
  critical: number;
  overdue: number;
  approaching: number;
}

export function assessVehicleLogsCriticalStatus(
  vehicle: Vehicle,
  allLogs: readonly MaintenanceLog[],
  today: Date = new Date(),
): Record<string, LogCriticalAssessment> {
  const vehicleLogs = sortLogsDescending(
    allLogs.filter((l) => l.vehicleId === vehicle.id),
  );

  const reasonsByLogId = new Map<string, LogCriticalReason[]>();
  const addReason = (logId: string, reason: LogCriticalReason) => {
    const existing = reasonsByLogId.get(logId);
    if (existing) existing.push(reason);
    else reasonsByLogId.set(logId, [reason]);
  };

  // 1. Periodic oil & filter maintenance status -> latest oil/periodic log
  const oil = calculateOilMaintenance(vehicle, vehicleLogs, today);
  if (oil.status === 'GECIKTI' || oil.status === 'YAKLASIYOR') {
    const latestOilLog = vehicleLogs.find(isPeriodicMaintenanceLog);
    if (latestOilLog) {
      addReason(latestOilLog.id, {
        source: 'periodic-oil',
        severity: oil.status,
        label: 'Periyodik Bakım',
        detailText: oil.detailText,
      });
    }
  }

  // 2. Seasonal tire transition status -> latest tire log
  const seasonalTire = calculateSeasonalTireDeadline(vehicle, today);
  if (seasonalTire.status === 'GECIKTI' || seasonalTire.status === 'YAKLASIYOR') {
    const latestTireLog = vehicleLogs.find(
      (l) => l.category === 'Lastik' || logMatchesKeywords(l, TIRE_KEYWORDS),
    );
    if (latestTireLog) {
      addReason(latestTireLog.id, {
        source: 'seasonal-tire',
        severity: seasonalTire.status,
        label: 'Mevsimsel Lastik',
        detailText: seasonalTire.detailText,
      });
    }
  }

  // 3. Critical component lifespans
  const criticalParts = calculateCriticalPartsHealth(vehicle, vehicleLogs);
  for (const part of criticalParts) {
    if (
      part.lastReplacedKm !== null &&
      (part.status === 'GECIKTI' || part.status === 'YAKLASIYOR')
    ) {
      const keywords = CRITICAL_PART_KEYWORDS_BY_ID[part.id] ?? [];
      const matchingLog = vehicleLogs.find((l) => logMatchesKeywords(l, keywords));
      if (matchingLog) {
        const detailText =
          part.remainingKm !== null && part.remainingKm > 0
            ? `${formatKm(part.remainingKm)} kaldı`
            : part.remainingKm !== null && part.remainingKm < 0
              ? `${formatKm(Math.abs(part.remainingKm))} aşıldı`
              : 'Değişim ömrü doldu';

        addReason(matchingLog.id, {
          source: 'critical-part',
          severity: part.status,
          label: part.name,
          detailText,
        });
      }
    }
  }

  // 4. Custom recommendedNextKm on the latest log of non-periodic categories
  const seenCategories = new Set<MaintenanceCategory>();
  for (const log of vehicleLogs) {
    if (seenCategories.has(log.category)) continue;
    seenCategories.add(log.category);

    if (log.category === 'Periyodik Bakım') continue;
    if (log.recommendedNextKm && log.recommendedNextKm > log.odometerKm) {
      const remainingKm = log.recommendedNextKm - vehicle.currentOdometerKm;
      const status = classifyStatusByKm(remainingKm, 2000);
      if (status === 'GECIKTI' || status === 'YAKLASIYOR') {
        addReason(log.id, {
          source: 'recommended-km',
          severity: status,
          label: 'Önerilen Bakım Kilometresi',
          detailText:
            remainingKm > 0
              ? `${formatKm(remainingKm)} kaldı`
              : `${formatKm(Math.abs(remainingKm))} aşıldı`,
        });
      }
    }
  }

  const assessments: Record<string, LogCriticalAssessment> = {};
  for (const log of vehicleLogs) {
    const reasons = (reasonsByLogId.get(log.id) ?? []).sort((a, b) => {
      if (a.severity === b.severity) return 0;
      return a.severity === 'GECIKTI' ? -1 : 1;
    });

    const status = combineStatuses(reasons.map((r) => r.severity));
    assessments[log.id] = {
      status,
      reasons,
      primaryLabel: reasons[0]?.label ?? null,
      primaryDetail: reasons[0]?.detailText ?? null,
    };
  }

  return assessments;
}

export function countCriticalStatuses(
  vehicleLogs: readonly MaintenanceLog[],
  assessments: Record<string, LogCriticalAssessment>,
): CriticalFilterCounts {
  let overdue = 0;
  let approaching = 0;

  for (const log of vehicleLogs) {
    const status = assessments[log.id]?.status ?? 'OK';
    if (status === 'GECIKTI') overdue += 1;
    else if (status === 'YAKLASIYOR') approaching += 1;
  }

  return {
    all: vehicleLogs.length,
    critical: overdue + approaching,
    overdue,
    approaching,
  };
}

export type HistorySortField = 'date' | 'cost' | 'odometer';
export type SortDirection = 'desc' | 'asc';

export interface HistoryFilterCriteria {
  search: string;
  categoryFilter: MaintenanceCategory | 'Tümü';
  onlyWithReceipt: boolean;
  criticalFilter: CriticalFilterMode;
  sortBy?: HistorySortField;
  sortDirection?: SortDirection;
}

export function countCategories(
  vehicleLogs: readonly MaintenanceLog[],
): Record<MaintenanceCategory | 'Tümü', number> {
  const counts: Record<MaintenanceCategory | 'Tümü', number> = {
    Tümü: vehicleLogs.length,
    'Periyodik Bakım': 0,
    'Fren & Yürüyen': 0,
    Lastik: 0,
    'Akü & Elektrik': 0,
    Diğer: 0,
  };

  for (const log of vehicleLogs) {
    if (log.category in counts) {
      counts[log.category] += 1;
    }
  }

  return counts;
}

export function sortMaintenanceLogs(
  logs: readonly MaintenanceLog[],
  sortBy: HistorySortField = 'date',
  sortDirection: SortDirection = 'desc',
): MaintenanceLog[] {
  const factor = sortDirection === 'asc' ? 1 : -1;

  return [...logs].sort((a, b) => {
    if (sortBy === 'cost') {
      const aHasCost = a.totalCostTry !== null && Number.isFinite(a.totalCostTry);
      const bHasCost = b.totalCostTry !== null && Number.isFinite(b.totalCostTry);
      if (aHasCost && !bHasCost) return -1;
      if (!aHasCost && bHasCost) return 1;
      if (aHasCost && bHasCost && a.totalCostTry !== b.totalCostTry) {
        return ((a.totalCostTry as number) - (b.totalCostTry as number)) * factor;
      }
      return b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm;
    }

    if (sortBy === 'odometer') {
      if (a.odometerKm !== b.odometerKm) {
        return (a.odometerKm - b.odometerKm) * factor;
      }
      return a.date.localeCompare(b.date) * factor;
    }

    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) {
      return dateDiff * factor;
    }
    return (a.odometerKm - b.odometerKm) * factor;
  });
}

export function filterMaintenanceLogs(
  vehicleId: string,
  allLogs: readonly MaintenanceLog[],
  assessments: Record<string, LogCriticalAssessment>,
  criteria: HistoryFilterCriteria,
): MaintenanceLog[] {
  const q = normalizeTr(criteria.search.trim());

  const filtered = allLogs.filter((l) => {
    if (l.vehicleId !== vehicleId) return false;
    if (criteria.categoryFilter !== 'Tümü' && l.category !== criteria.categoryFilter) return false;
    if (criteria.onlyWithReceipt && !l.receiptUrl) return false;

    const status = assessments[l.id]?.status ?? 'OK';
    if (criteria.criticalFilter === 'critical' && status !== 'GECIKTI' && status !== 'YAKLASIYOR') {
      return false;
    }
    if (criteria.criticalFilter === 'overdue' && status !== 'GECIKTI') return false;
    if (criteria.criticalFilter === 'approaching' && status !== 'YAKLASIYOR') return false;

    if (!q) return true;

    const assessment = assessments[l.id];
    const statusKeywords: string[] = [];
    if (assessment?.status === 'GECIKTI') {
      statusKeywords.push('kritik durum', 'gecikmiş', 'gecikti', 'acil');
    } else if (assessment?.status === 'YAKLASIYOR') {
      statusKeywords.push('kritik durum', 'yaklaşan', 'yaklaşıyor');
    }

    const reasonTexts = (assessment?.reasons ?? []).flatMap((r) => [r.label, r.detailText]);
    const haystack = normalizeTr(
      [
        l.category,
        l.fluidSpec ?? '',
        l.workshopName ?? '',
        l.notes,
        String(l.odometerKm),
        ...l.partsReplaced,
        ...statusKeywords,
        ...reasonTexts,
      ].join(' '),
    );
    return haystack.includes(q);
  });

  return sortMaintenanceLogs(
    filtered,
    criteria.sortBy ?? 'date',
    criteria.sortDirection ?? 'desc',
  );
}
