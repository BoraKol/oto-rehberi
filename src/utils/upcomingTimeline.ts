import { MONTH_LONG_TR, MONTH_SHORT_TR } from '../domain/constants';
import {
  diffDays,
  formatDateTr,
  formatIsoDate,
  formatKm,
  parseIsoDate,
} from '../domain/formatters';
import {
  buildMaintenanceRadar,
  type MaintenanceRadarSummary,
} from '../engine/maintenanceEngine';
import type { MaintenanceLog, MaintenanceStatus, Vehicle } from '../types/vehicle';
import {
  calculateSmartMaintenanceForecast,
  type SmartMaintenanceForecast,
} from './maintenanceForecast';

export type TimelineCategory = 'bakim' | 'muayene' | 'sigorta';
export type TimelineFilter = 'all' | TimelineCategory;

export interface TimelineMilestone {
  id: 'periodic-oil' | 'tuvturk' | 'traffic-insurance' | 'kasko';
  category: TimelineCategory;
  categoryLabel: string;
  title: string;
  dueDateIso: string;
  dayNumber: string;
  monthShort: string;
  yearNumber: string;
  fullDateLabel: string;
  remainingDays: number;
  status: MaintenanceStatus;
  isEstimated: boolean;
  countdownLabel: string;
  statusLabel: string;
  subtitle: string;
  secondaryDetail: string;
  targetKm: number | null;
  progressPercent: number;
  actionType: 'add-maintenance' | 'edit-dates';
  actionLabel: string;
}

export interface UpcomingTimelineSummary {
  todayIso: string;
  todayLabel: string;
  milestones: TimelineMilestone[];
  missingLabels: string[];
  overdueCount: number;
  approachingCount: number;
  plannedCount: number;
  nextMilestone: TimelineMilestone | null;
  countsByCategory: Record<TimelineFilter, number>;
}

function splitDateParts(isoDate: string): {
  dayNumber: string;
  monthShort: string;
  yearNumber: string;
} {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) {
    return { dayNumber: '--', monthShort: '---', yearNumber: '----' };
  }
  return {
    dayNumber: String(parsed.getUTCDate()).padStart(2, '0'),
    monthShort: MONTH_SHORT_TR[parsed.getUTCMonth()] ?? '---',
    yearNumber: String(parsed.getUTCFullYear()),
  };
}

function buildCountdownLabel(remainingDays: number, isEstimated: boolean): string {
  const prefix = isEstimated ? '~' : '';
  if (remainingDays < 0) return `${Math.abs(remainingDays)} gün gecikti`;
  if (remainingDays === 0) return 'Son gün bugün';
  if (remainingDays === 1) return `${prefix}1 gün kaldı`;
  return `${prefix}${remainingDays} gün kaldı`;
}

function buildStatusLabel(status: MaintenanceStatus): string {
  if (status === 'GECIKTI') return 'Gecikti';
  if (status === 'YAKLASIYOR') return 'Yaklaşıyor';
  return 'Planlı';
}

export interface BuildTimelinePrecomputed {
  radar?: MaintenanceRadarSummary;
  forecast?: SmartMaintenanceForecast;
}

export function buildUpcomingCalendarTimeline(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
  precomputed?: BuildTimelinePrecomputed,
): UpcomingTimelineSummary {
  const vehicleLogs =
    precomputed?.radar && precomputed?.forecast
      ? []
      : logs.filter((l) => l.vehicleId === vehicle.id);
  const radar = precomputed?.radar ?? buildMaintenanceRadar(vehicle, vehicleLogs, today);
  const forecast =
    precomputed?.forecast ?? calculateSmartMaintenanceForecast(vehicle, vehicleLogs, today);

  const milestones: TimelineMilestone[] = [];
  const missingLabels: string[] = [];

  // 1. Periodic Maintenance
  const periodicDateIso = forecast.estimatedDateIso || radar.oil.dueDate;
  const periodicDateParsed = periodicDateIso ? parseIsoDate(periodicDateIso) : null;
  if (periodicDateIso && periodicDateParsed) {
    const remainingDays = diffDays(today, periodicDateParsed);
    const parts = splitDateParts(periodicDateIso);
    const isEstimated = forecast.trigger !== 'calendar';
    const kmDetail =
      forecast.remainingKm > 0
        ? `Hedef: ${formatKm(forecast.targetKm)} (${formatKm(forecast.remainingKm)} kaldı)`
        : `Hedef: ${formatKm(forecast.targetKm)} (${formatKm(Math.abs(forecast.remainingKm))} aşıldı)`;

    milestones.push({
      id: 'periodic-oil',
      category: 'bakim',
      categoryLabel: 'Periyodik Bakım',
      title: 'Periyodik Yağ & Filtre Bakımı',
      dueDateIso: periodicDateIso,
      dayNumber: parts.dayNumber,
      monthShort: parts.monthShort,
      yearNumber: parts.yearNumber,
      fullDateLabel: formatDateTr(periodicDateIso),
      remainingDays,
      status: forecast.status,
      isEstimated,
      countdownLabel: buildCountdownLabel(remainingDays, isEstimated),
      statusLabel: buildStatusLabel(forecast.status),
      subtitle: kmDetail,
      secondaryDetail: `${forecast.triggerLabel} · ${radar.oil.subtitle}`,
      targetKm: forecast.targetKm,
      progressPercent: radar.oil.progressPercent,
      actionType: 'add-maintenance',
      actionLabel: 'Bakım Kaydet',
    });
  } else {
    missingLabels.push('Periyodik Bakım');
  }

  // 2..4 Statutory Deadlines (DRY data-driven mapping)
  const statutorySpecs = [
    {
      id: 'tuvturk' as const,
      category: 'muayene' as const,
      categoryLabel: 'Muayene',
      title: 'TÜVTÜRK Araç Muayenesi',
      missingLabel: 'TÜVTÜRK Muayene',
      subtitlePrefix: 'Son geçerlilik',
      secondaryDetail:
        'Muayene randevusu ve egzoz emisyon ölçümünü bitiş tarihinden önce planlayın.',
      item: radar.tuvturk,
    },
    {
      id: 'traffic-insurance' as const,
      category: 'sigorta' as const,
      categoryLabel: 'Sigorta',
      title: 'Zorunlu Trafik Sigortası',
      missingLabel: 'Zorunlu Trafik Sigortası',
      subtitlePrefix: 'Poliçe bitiş',
      secondaryDetail:
        'Gecikme zammı yaşamamak için yenileme tekliflerini son günden önce karşılaştırın.',
      item: radar.trafficInsurance,
    },
    {
      id: 'kasko' as const,
      category: 'sigorta' as const,
      categoryLabel: 'Sigorta',
      title: 'Kasko Poliçesi',
      missingLabel: 'Kasko Poliçesi',
      subtitlePrefix: 'Poliçe bitiş',
      secondaryDetail:
        'Hasarsızlık indiriminizi korumak için yenileme tarihini önceden takip edin.',
      item: radar.kasko,
    },
  ];

  for (const spec of statutorySpecs) {
    if (spec.item.dueDate && parseIsoDate(spec.item.dueDate)) {
      const remainingDays = spec.item.remainingDays ?? 0;
      const parts = splitDateParts(spec.item.dueDate);
      const formattedDue = formatDateTr(spec.item.dueDate);

      milestones.push({
        id: spec.id,
        category: spec.category,
        categoryLabel: spec.categoryLabel,
        title: spec.title,
        dueDateIso: spec.item.dueDate,
        dayNumber: parts.dayNumber,
        monthShort: parts.monthShort,
        yearNumber: parts.yearNumber,
        fullDateLabel: formattedDue,
        remainingDays,
        status: spec.item.status,
        isEstimated: false,
        countdownLabel: buildCountdownLabel(remainingDays, false),
        statusLabel: buildStatusLabel(spec.item.status),
        subtitle: `${spec.subtitlePrefix}: ${formattedDue}`,
        secondaryDetail: spec.secondaryDetail,
        targetKm: null,
        progressPercent: spec.item.progressPercent,
        actionType: 'edit-dates',
        actionLabel: 'Tarih Güncelle',
      });
    } else {
      missingLabels.push(spec.missingLabel);
    }
  }

  const statusWeight: Record<MaintenanceStatus, number> = {
    GECIKTI: 0,
    YAKLASIYOR: 1,
    OK: 2,
  };

  milestones.sort((a, b) => {
    if (a.remainingDays !== b.remainingDays) return a.remainingDays - b.remainingDays;
    if (statusWeight[a.status] !== statusWeight[b.status]) {
      return statusWeight[a.status] - statusWeight[b.status];
    }
    return a.title.localeCompare(b.title, 'tr-TR');
  });

  let overdueCount = 0;
  let approachingCount = 0;
  let plannedCount = 0;
  const countsByCategory: Record<TimelineFilter, number> = {
    all: milestones.length,
    bakim: 0,
    muayene: 0,
    sigorta: 0,
  };

  for (const m of milestones) {
    if (m.status === 'GECIKTI') overdueCount += 1;
    else if (m.status === 'YAKLASIYOR') approachingCount += 1;
    else plannedCount += 1;
    countsByCategory[m.category] += 1;
  }

  const todayIso = formatIsoDate(today);

  return {
    todayIso,
    todayLabel: formatDateTr(todayIso),
    milestones,
    missingLabels,
    overdueCount,
    approachingCount,
    plannedCount,
    nextMilestone: milestones[0] ?? null,
    countsByCategory,
  };
}

export function filterTimelineMilestones(
  milestones: readonly TimelineMilestone[],
  filter: TimelineFilter,
): TimelineMilestone[] {
  if (filter === 'all') return [...milestones];
  return milestones.filter((m) => m.category === filter);
}

export interface CalendarDayCell {
  isoDate: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  milestones: TimelineMilestone[];
}

export interface CalendarMonthGrid {
  year: number;
  monthIndex: number;
  monthLabel: string;
  cells: CalendarDayCell[];
}

export interface PlanningHorizonMonth {
  key: string;
  year: number;
  monthIndex: number;
  shortLabel: string;
  yearShort: string;
  isCurrentMonth: boolean;
  milestones: TimelineMilestone[];
  highestUrgency: MaintenanceStatus | null;
}

export function getInitialCalendarMonth(
  milestones: readonly TimelineMilestone[],
  today: Date = new Date(),
): { year: number; monthIndex: number } {
  if (milestones.length > 0) {
    const parsed = parseIsoDate(milestones[0].dueDateIso);
    if (parsed) {
      return {
        year: parsed.getUTCFullYear(),
        monthIndex: parsed.getUTCMonth(),
      };
    }
  }
  return {
    year: today.getUTCFullYear(),
    monthIndex: today.getUTCMonth(),
  };
}

export function buildCalendarMonthGrid(
  year: number,
  monthIndex: number,
  milestones: readonly TimelineMilestone[],
  todayIso: string,
): CalendarMonthGrid {
  const normalized = new Date(Date.UTC(year, monthIndex, 1));
  const targetYear = normalized.getUTCFullYear();
  const targetMonth = normalized.getUTCMonth();

  const milestonesByIso = new Map<string, TimelineMilestone[]>();
  for (const m of milestones) {
    const existing = milestonesByIso.get(m.dueDateIso);
    if (existing) existing.push(m);
    else milestonesByIso.set(m.dueDateIso, [m]);
  }

  const firstDayOffset = (normalized.getUTCDay() + 6) % 7;
  const cells: CalendarDayCell[] = [];

  for (let slot = 0; slot < 42; slot += 1) {
    const dayOffset = slot - firstDayOffset + 1;
    const cellDate = new Date(Date.UTC(targetYear, targetMonth, dayOffset));
    const isoDate = formatIsoDate(cellDate);

    cells.push({
      isoDate,
      dayOfMonth: cellDate.getUTCDate(),
      inCurrentMonth:
        cellDate.getUTCFullYear() === targetYear && cellDate.getUTCMonth() === targetMonth,
      isToday: isoDate === todayIso,
      milestones: milestonesByIso.get(isoDate) ?? [],
    });
  }

  return {
    year: targetYear,
    monthIndex: targetMonth,
    monthLabel: `${MONTH_LONG_TR[targetMonth]} ${targetYear}`,
    cells,
  };
}

export function buildPlanningHorizon(
  milestones: readonly TimelineMilestone[],
  today: Date = new Date(),
  monthCount = 12,
): PlanningHorizonMonth[] {
  const startYear = today.getUTCFullYear();
  const startMonth = today.getUTCMonth();

  const byMonthKey = new Map<string, TimelineMilestone[]>();
  for (const m of milestones) {
    const key = m.dueDateIso.slice(0, 7);
    const list = byMonthKey.get(key);
    if (list) list.push(m);
    else byMonthKey.set(key, [m]);
  }

  const horizon: PlanningHorizonMonth[] = [];
  for (let i = 0; i < monthCount; i += 1) {
    const dt = new Date(Date.UTC(startYear, startMonth + i, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const items = byMonthKey.get(key) ?? [];

    let highestUrgency: MaintenanceStatus | null = null;
    if (items.some((x) => x.status === 'GECIKTI')) highestUrgency = 'GECIKTI';
    else if (items.some((x) => x.status === 'YAKLASIYOR')) highestUrgency = 'YAKLASIYOR';
    else if (items.length > 0) highestUrgency = 'OK';

    horizon.push({
      key,
      year: y,
      monthIndex: m,
      shortLabel: MONTH_SHORT_TR[m] ?? '---',
      yearShort: `'${String(y).slice(-2)}`,
      isCurrentMonth: i === 0,
      milestones: items,
      highestUrgency,
    });
  }

  return horizon;
}
