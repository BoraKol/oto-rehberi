import { MS_PER_DAY } from '../domain/constants';
import {
  diffDays,
  formatDateTr,
  formatIsoDate,
  formatKm,
  isPeriodicMaintenanceLog,
  parseIsoDate,
  sortLogsAscending,
} from '../domain/formatters';
import {
  classifyStatusByDays,
  classifyStatusByKm,
  combineStatuses,
} from '../engine/maintenanceEngine';
import type { MaintenanceLog, MaintenanceStatus, Vehicle } from '../types/vehicle';

export type ForecastConfidence = 'high' | 'medium' | 'baseline';
export type ForecastTrigger = 'odometer' | 'calendar' | 'overdue' | 'baseline';

export interface SmartMaintenanceForecast {
  estimatedDateIso: string;
  estimatedDateLabel: string;
  targetKm: number;
  remainingKm: number;
  remainingDays: number;
  status: MaintenanceStatus;
  trigger: ForecastTrigger;
  triggerLabel: string;
  confidence: ForecastConfidence;
  confidenceLabel: string;
  dailyKmRate: number;
  monthlyKmRate: number;
  effectiveIntervalKm: number;
  effectiveIntervalDays: number;
  learnedFromHistory: boolean;
  historicalPeriodicCount: number;
  totalLogCount: number;
  calendarDueDateIso: string | null;
  kmDueDateIso: string | null;
  daysEarlierThanCalendar: number | null;
  insightText: string;
}

function addDays(baseDate: Date, days: number): Date {
  return new Date(baseDate.getTime() + days * MS_PER_DAY);
}

/**
 * Predicts the next periodic maintenance date and target odometer reading
 * by analyzing historical periodic intervals and observed driving pace.
 */
export function calculateSmartMaintenanceForecast(
  vehicle: Vehicle,
  allLogs: readonly MaintenanceLog[],
  today: Date = new Date(),
): SmartMaintenanceForecast {
  const configuredIntervalKm = Math.max(1000, vehicle.oilIntervalKm || 10_000);
  const configuredIntervalDays = Math.max(30, vehicle.oilIntervalDays || 365);

  const vehicleLogs = sortLogsAscending(
    allLogs.filter((l) => l.vehicleId === vehicle.id && parseIsoDate(l.date) !== null),
  );

  const periodicLogs = vehicleLogs.filter(isPeriodicMaintenanceLog);
  const lastPeriodicLog = periodicLogs.length > 0 ? periodicLogs[periodicLogs.length - 1] : null;

  // 1. Analyze consecutive historical periodic maintenance intervals
  const validPeriodicKmDeltas: number[] = [];
  const validPeriodicDayDeltas: number[] = [];

  for (let i = 1; i < periodicLogs.length; i += 1) {
    const prev = periodicLogs[i - 1];
    const curr = periodicLogs[i];
    const deltaKm = curr.odometerKm - prev.odometerKm;
    const prevDate = parseIsoDate(prev.date);
    const currDate = parseIsoDate(curr.date);
    const deltaDays = prevDate && currDate ? diffDays(prevDate, currDate) : 0;

    if (deltaKm >= configuredIntervalKm * 0.5 && deltaKm <= configuredIntervalKm * 1.55) {
      validPeriodicKmDeltas.push(deltaKm);
    }
    if (
      deltaDays >= Math.max(60, configuredIntervalDays * 0.35) &&
      deltaDays <= configuredIntervalDays * 1.6
    ) {
      validPeriodicDayDeltas.push(deltaDays);
    }
  }

  const learnedIntervalKm =
    validPeriodicKmDeltas.length > 0
      ? Math.round(
          validPeriodicKmDeltas.reduce((sum, v) => sum + v, 0) /
            validPeriodicKmDeltas.length /
            100,
        ) * 100
      : null;

  const learnedIntervalDays =
    validPeriodicDayDeltas.length > 0
      ? Math.round(
          validPeriodicDayDeltas.reduce((sum, v) => sum + v, 0) / validPeriodicDayDeltas.length,
        )
      : null;

  const learnedFromHistory = learnedIntervalKm !== null || learnedIntervalDays !== null;

  // 2. Determine target odometer km & effective interval
  let targetKm: number;
  let effectiveIntervalKm: number;

  if (lastPeriodicLog) {
    if (
      lastPeriodicLog.recommendedNextKm &&
      lastPeriodicLog.recommendedNextKm > lastPeriodicLog.odometerKm &&
      !learnedIntervalKm
    ) {
      targetKm = lastPeriodicLog.recommendedNextKm;
      effectiveIntervalKm = targetKm - lastPeriodicLog.odometerKm;
    } else {
      effectiveIntervalKm = learnedIntervalKm ?? configuredIntervalKm;
      targetKm = lastPeriodicLog.odometerKm + effectiveIntervalKm;
    }
  } else {
    effectiveIntervalKm = configuredIntervalKm;
    targetKm = vehicle.currentOdometerKm + configuredIntervalKm;
  }

  const effectiveIntervalDays = learnedIntervalDays ?? configuredIntervalDays;
  const remainingKm = targetKm - vehicle.currentOdometerKm;

  // 3. Estimate driving pace (km/day)
  const paceSamples: Array<{ rate: number; weight: number }> = [];

  if (vehicleLogs.length > 0) {
    const earliest = vehicleLogs[0];
    const latest = vehicleLogs[vehicleLogs.length - 1];
    const earliestDate = parseIsoDate(earliest.date);
    const latestDate = parseIsoDate(latest.date);

    if (latestDate) {
      const recentDays = diffDays(latestDate, today);
      const recentKm = vehicle.currentOdometerKm - latest.odometerKm;
      if (recentDays >= 14 && recentKm > 0) {
        paceSamples.push({ rate: recentKm / recentDays, weight: 0.6 });
      }
    }

    if (earliestDate) {
      const overallDays = diffDays(earliestDate, today);
      const overallKm = vehicle.currentOdometerKm - earliest.odometerKm;
      if (overallDays >= 30 && overallKm > 0) {
        paceSamples.push({ rate: overallKm / overallDays, weight: 0.4 });
      } else if (vehicleLogs.length >= 2 && latestDate) {
        const logSpanDays = diffDays(earliestDate, latestDate);
        const logSpanKm = latest.odometerKm - earliest.odometerKm;
        if (logSpanDays >= 30 && logSpanKm > 0) {
          paceSamples.push({ rate: logSpanKm / logSpanDays, weight: 0.4 });
        }
      }
    }
  }

  let dailyKmRate: number;
  let hasObservedPace = false;

  if (paceSamples.length > 0) {
    const totalWeight = paceSamples.reduce((s, p) => s + p.weight, 0);
    const weightedRate = paceSamples.reduce((s, p) => s + p.rate * p.weight, 0) / totalWeight;
    dailyKmRate = Math.max(3, Math.min(450, weightedRate));
    hasObservedPace = true;
  } else {
    dailyKmRate = configuredIntervalKm / configuredIntervalDays;
  }

  const monthlyKmRate = Math.round((dailyKmRate * 30) / 10) * 10;

  // 4. Project KM-based & Calendar-based due dates
  const lastPeriodicDate = lastPeriodicLog ? parseIsoDate(lastPeriodicLog.date) : null;
  const calendarDueDate = lastPeriodicDate
    ? addDays(lastPeriodicDate, effectiveIntervalDays)
    : addDays(today, effectiveIntervalDays);
  const calendarRemainingDays = diffDays(today, calendarDueDate);
  const calendarDueDateIso = formatIsoDate(calendarDueDate);

  const kmRemainingDays =
    remainingKm <= 0 ? 0 : Math.max(1, Math.round(remainingKm / dailyKmRate));
  const kmDueDate = addDays(today, kmRemainingDays);
  const kmDueDateIso = formatIsoDate(kmDueDate);

  // 5. Combine forecasts (whichever arrives first)
  const kmStatus = classifyStatusByKm(
    remainingKm,
    Math.min(2000, Math.round(effectiveIntervalKm * 0.2)),
  );
  const dayStatus = classifyStatusByDays(calendarRemainingDays, 45);
  const predictedStatus = combineStatuses([
    kmStatus,
    dayStatus,
    classifyStatusByDays(kmRemainingDays, 30),
  ]);

  const isOverdue = remainingKm <= 0 || calendarRemainingDays < 0;

  let estimatedDateIso: string;
  let remainingDays: number;
  let trigger: ForecastTrigger;
  let triggerLabel: string;
  let daysEarlierThanCalendar: number | null = null;

  if (!lastPeriodicLog) {
    estimatedDateIso = kmDueDateIso;
    remainingDays = kmRemainingDays;
    trigger = 'baseline';
    triggerLabel = 'Standart Aralık Tahmini';
  } else if (isOverdue) {
    estimatedDateIso = calendarRemainingDays < 0 ? calendarDueDateIso : formatIsoDate(today);
    remainingDays = calendarRemainingDays < 0 ? calendarRemainingDays : 0;
    trigger = 'overdue';
    triggerLabel = remainingKm <= 0 ? 'Kilometre Sınırı Aşıldı' : 'Süre Sınırı Aşıldı';
  } else if (kmRemainingDays <= calendarRemainingDays) {
    estimatedDateIso = kmDueDateIso;
    remainingDays = kmRemainingDays;
    trigger = 'odometer';
    triggerLabel = 'Kilometre Temposuna Göre';
    const diff = calendarRemainingDays - kmRemainingDays;
    daysEarlierThanCalendar = diff >= 3 ? diff : null;
  } else {
    estimatedDateIso = calendarDueDateIso;
    remainingDays = calendarRemainingDays;
    trigger = 'calendar';
    triggerLabel = 'Yıllık Süre Sınırına Göre';
  }

  // 6. Confidence score
  let confidence: ForecastConfidence;
  let confidenceLabel: string;

  if (vehicleLogs.length >= 3 && hasObservedPace && lastPeriodicLog) {
    confidence = 'high';
    confidenceLabel = `Yüksek Güven · ${vehicleLogs.length} kayıt`;
  } else if (vehicleLogs.length >= 1 && hasObservedPace && lastPeriodicLog) {
    confidence = 'medium';
    confidenceLabel = `Orta Güven · ${vehicleLogs.length} kayıt`;
  } else {
    confidence = 'baseline';
    confidenceLabel = 'Temel Tahmin';
  }

  // 7. Human-readable Turkish insight summary
  const estimatedDateLabel = formatDateTr(estimatedDateIso);
  let insightText: string;

  if (!lastPeriodicLog) {
    insightText = `Henüz geçmiş periyodik bakım kaydı bulunmadığından ${formatKm(effectiveIntervalKm)} standart aralığına göre temel tahmin oluşturuldu.`;
  } else if (isOverdue) {
    insightText =
      remainingKm <= 0
        ? `Hedef bakım kilometresi (${formatKm(targetKm)}) ${formatKm(Math.abs(remainingKm))} aşıldı. Motor sağlığı için periyodik bakımı geciktirmeden planlayın.`
        : `Son bakımdan bu yana ${effectiveIntervalDays} günlük süre ${Math.abs(calendarRemainingDays)} gün aşıldı. Yağ ömrü için bakım zamanı geldi.`;
  } else if (trigger === 'odometer') {
    const intervalSource = learnedFromHistory
      ? `geçmiş bakım alışkanlığınıza (${formatKm(effectiveIntervalKm)})`
      : `${formatKm(effectiveIntervalKm)} bakım aralığına`;
    insightText = daysEarlierThanCalendar
      ? `Aylık ortalama ${formatKm(monthlyKmRate)} sürüş temponuzla ${intervalSource} yıllık takvim tarihinden (${formatDateTr(calendarDueDateIso)}) ${daysEarlierThanCalendar} gün önce ulaşmanız bekleniyor.`
      : `Aylık ortalama ${formatKm(monthlyKmRate)} sürüş temponuzla ${formatKm(targetKm)} hedefine yaklaşık ${remainingDays} gün içinde ulaşmanız öngörülüyor.`;
  } else {
    insightText = `Mevcut sürüş temponuz (${formatKm(monthlyKmRate)}/ay) düşük seyrettiği için ${formatKm(targetKm)} sınırından önce ${formatDateTr(calendarDueDateIso)} yıllık bakım tarihi öne çıkıyor.`;
  }

  return {
    estimatedDateIso,
    estimatedDateLabel,
    targetKm,
    remainingKm,
    remainingDays,
    status: isOverdue ? 'GECIKTI' : predictedStatus,
    trigger,
    triggerLabel,
    confidence,
    confidenceLabel,
    dailyKmRate: Number(dailyKmRate.toFixed(1)),
    monthlyKmRate,
    effectiveIntervalKm,
    effectiveIntervalDays,
    learnedFromHistory,
    historicalPeriodicCount: periodicLogs.length,
    totalLogCount: vehicleLogs.length,
    calendarDueDateIso,
    kmDueDateIso,
    daysEarlierThanCalendar,
    insightText,
  };
}
