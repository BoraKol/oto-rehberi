import {
  addDaysIso,
  downloadBlobFile,
  formatDateTr,
  formatKm,
  getVehicleDisplayLabel,
  parseIsoDate,
  slugifyAscii,
} from '../domain/formatters';
import { buildMaintenanceRadar } from '../engine/maintenanceEngine';
import type { MaintenanceLog, MaintenanceStatus, Vehicle } from '../types/vehicle';

export { addDaysIso, getVehicleDisplayLabel };

export type CalendarEventCategory =
  | 'tuvturk'
  | 'traffic-insurance'
  | 'kasko'
  | 'periodic-oil'
  | 'seasonal-tire';

export type CalendarEventGroup = 'statutory' | 'maintenance';

export interface VehicleCalendarEvent {
  id: CalendarEventCategory;
  group: CalendarEventGroup;
  title: string;
  summary: string;
  description: string;
  categoryLabel: string;
  dueDate: string; // YYYY-MM-DD
  remainingDays: number | null;
  status: MaintenanceStatus;
  defaultSelected: boolean;
}

export interface IcsExportOptions {
  reminderDaysBefore?: number[];
  now?: Date;
}

const UTF8_ENCODER = new TextEncoder();

/**
 * Extract exportable inspection, insurance, and maintenance dates for a vehicle.
 * Strictly Zero-KVKK: never references license plates, VIN/chassis, or personal IDs.
 */
export function buildVehicleCalendarEvents(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  today: Date = new Date(),
): VehicleCalendarEvent[] {
  const vehicleLogs = logs.filter((l) => l.vehicleId === vehicle.id);
  const radar = buildMaintenanceRadar(vehicle, vehicleLogs, today);
  const vehicleLabel = getVehicleDisplayLabel(vehicle);
  const kmText = formatKm(vehicle.currentOdometerKm);

  const candidates: Array<{
    id: CalendarEventCategory;
    group: CalendarEventGroup;
    title: string;
    categoryLabel: string;
    dueDate: string | null;
    remainingDays: number | null;
    status: MaintenanceStatus;
    defaultSelected: boolean;
    note: string;
  }> = [
    {
      id: 'tuvturk',
      group: 'statutory',
      title: 'TÜVTÜRK Muayene Bitiş',
      categoryLabel: 'Muayene',
      dueDate: radar.tuvturk.dueDate,
      remainingDays: radar.tuvturk.remainingDays,
      status: radar.tuvturk.status,
      defaultSelected: true,
      note: 'Muayene randevunuzu ve egzoz emisyon ölçümünü bitiş tarihinden önce planlayın.',
    },
    {
      id: 'traffic-insurance',
      group: 'statutory',
      title: 'Zorunlu Trafik Sigortası Bitiş',
      categoryLabel: 'Sigorta',
      dueDate: radar.trafficInsurance.dueDate,
      remainingDays: radar.trafficInsurance.remainingDays,
      status: radar.trafficInsurance.status,
      defaultSelected: true,
      note: 'Gecikme zammı yaşamamak için poliçe yenileme tekliflerini son günden önce kontrol edin.',
    },
    {
      id: 'kasko',
      group: 'statutory',
      title: 'Kasko Poliçesi Bitiş',
      categoryLabel: 'Sigorta',
      dueDate: radar.kasko.dueDate,
      remainingDays: radar.kasko.remainingDays,
      status: radar.kasko.status,
      defaultSelected: true,
      note: 'Hasarsızlık indiriminizi korumak için kasko yenileme tarihini takip edin.',
    },
    {
      id: 'periodic-oil',
      group: 'maintenance',
      title: 'Periyodik Yağ & Filtre Bakımı',
      categoryLabel: 'Bakım',
      dueDate: radar.oil.dueDate,
      remainingDays: radar.oil.remainingDays,
      status: radar.oil.status,
      defaultSelected: false,
      note: `${radar.oil.subtitle}. ${radar.oil.detailText}.`,
    },
    {
      id: 'seasonal-tire',
      group: 'maintenance',
      title: 'Mevsimsel Lastik Geçişi',
      categoryLabel: 'Lastik',
      dueDate: radar.seasonalTire.dueDate,
      remainingDays: radar.seasonalTire.remainingDays,
      status: radar.seasonalTire.status,
      defaultSelected: false,
      note: `${radar.seasonalTire.subtitle}. ${radar.seasonalTire.detailText}.`,
    },
  ];

  return candidates
    .filter((item): item is typeof item & { dueDate: string } =>
      Boolean(item.dueDate && parseIsoDate(item.dueDate)),
    )
    .map((item) => ({
      id: item.id,
      group: item.group,
      title: item.title,
      summary: `${item.title} — ${vehicleLabel}`,
      description: [
        `Araç: ${vehicleLabel}`,
        `Güncel Sayaç: ${kmText}`,
        `Son Tarih: ${formatDateTr(item.dueDate)}`,
        item.note,
        'OtoKarne bakım ve muayene hatırlatıcısı ile oluşturuldu.',
      ].join('\n'),
      categoryLabel: item.categoryLabel,
      dueDate: item.dueDate,
      remainingDays: item.remainingDays,
      status: item.status,
      defaultSelected: item.defaultSelected,
    }));
}

/** Escape text values per RFC 5545 Section 3.3.11. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Fold an iCalendar content line so no line exceeds 75 UTF-8 octets (RFC 5545 Section 3.1).
 * Safely splits on Unicode code points so multi-byte Turkish characters are never corrupted.
 */
export function foldIcsLine(line: string, maxOctets = 75): string {
  if (UTF8_ENCODER.encode(line).length <= maxOctets) {
    return line;
  }

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = UTF8_ENCODER.encode(ch).length;
    const limit = chunks.length === 0 ? maxOctets : maxOctets - 1;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks.map((chunk, idx) => (idx === 0 ? chunk : ` ${chunk}`)).join('\r\n');
}

/** Convert YYYY-MM-DD to YYYYMMDD. */
export function formatIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

/** Format UTC timestamp as YYYYMMDDTHHMMSSZ. */
export function formatIcsTimestampUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/** Generate RFC 5545 compliant .ics calendar string for selected vehicle events. */
export function generateIcsContent(
  vehicle: Vehicle,
  events: readonly VehicleCalendarEvent[],
  options: IcsExportOptions = {},
): string {
  const now = options.now ?? new Date();
  const dtStamp = formatIcsTimestampUtc(now);
  const reminders = Array.from(
    new Set((options.reminderDaysBefore ?? [30, 7]).filter((d) => Number.isFinite(d) && d > 0)),
  ).sort((a, b) => b - a);

  const calName = `OtoKarne — ${getVehicleDisplayLabel(vehicle)}`;
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OtoKarne//Arac Bakim Takvimi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  for (const evt of events) {
    const startCompact = formatIcsDate(evt.dueDate);
    const endCompact = formatIcsDate(addDaysIso(evt.dueDate, 1));
    const safeVehId = vehicle.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const uid = `otokarne-${safeVehId}-${evt.id}-${startCompact}@otokarne.app`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${startCompact}`);
    lines.push(`DTEND;VALUE=DATE:${endCompact}`);
    lines.push(`SUMMARY:${escapeIcsText(evt.summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(evt.description)}`);
    lines.push(`CATEGORIES:${escapeIcsText(`OtoKarne,${evt.categoryLabel}`)}`);
    lines.push('TRANSP:TRANSPARENT');
    lines.push('STATUS:CONFIRMED');

    for (const daysBefore of reminders) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:-P${Math.round(daysBefore)}D`);
      lines.push(
        `DESCRIPTION:${escapeIcsText(`${evt.summary} (${Math.round(daysBefore)} gün kaldı)`)}`,
      );
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');

  return `${lines.map((line) => foldIcsLine(line)).join('\r\n')}\r\n`;
}

/** Generate clean ASCII filename for .ics downloads. */
export function buildIcsFilename(vehicle: Vehicle, singleEventId?: CalendarEventCategory): string {
  const raw = `${vehicle.year}-${vehicle.brand}-${vehicle.model}${singleEventId ? `-${singleEventId}` : '-takvim'}`;
  const ascii = slugifyAscii(raw);
  return `otokarne-${ascii || 'arac-takvim'}.ics`;
}

/** Trigger browser download of an .ics calendar file. */
export function downloadIcsFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  downloadBlobFile(blob, filename);
}
