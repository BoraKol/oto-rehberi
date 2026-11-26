import type { MaintenanceLog, Vehicle } from '../types/vehicle';
import { MS_PER_DAY, OIL_KEYWORDS, TURKISH_CHAR_MAP } from './constants';

// Singleton Intl formatters — avoids costly per-call ICU instantiation inside render loops
const INT_FORMATTER_TR = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const DEC1_FORMATTER_TR = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const DEC2_FORMATTER_TR = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const SHORT_DATE_FORMATTER_TR = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const LONG_DATE_FORMATTER_TR = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
});

/** Parse YYYY-MM-DD safely in UTC noon to avoid local timezone drift. */
export function parseIsoDate(dateStr: string): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return null;
  // Reject calendar rollovers such as 2026-02-31
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDays(fromDate: Date, toDate: Date): number {
  const fromUtc = Date.UTC(
    fromDate.getUTCFullYear(),
    fromDate.getUTCMonth(),
    fromDate.getUTCDate(),
  );
  const toUtc = Date.UTC(
    toDate.getUTCFullYear(),
    toDate.getUTCMonth(),
    toDate.getUTCDate(),
  );
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

export function addDaysIso(isoDate: string, days: number): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  const shifted = new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + days),
  );
  return formatIsoDate(shifted);
}

export function subtractDaysIso(isoDate: string, days: number): string {
  return addDaysIso(isoDate, -days);
}

export function formatNumberTr(value: number): string {
  return INT_FORMATTER_TR.format(Math.round(value));
}

export function formatDecimalTr(value: number, fractionDigits: 1 | 2 = 1): string {
  return fractionDigits === 2
    ? DEC2_FORMATTER_TR.format(value)
    : DEC1_FORMATTER_TR.format(value);
}

export function formatKm(km: number): string {
  return `${INT_FORMATTER_TR.format(Math.round(km))} km`;
}

export function formatTry(amount: number): string {
  return `${INT_FORMATTER_TR.format(Math.round(amount))} TL`;
}

export function formatDateTr(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Belirtilmedi';
  const dt = parseIsoDate(dateStr);
  if (!dt) return dateStr;
  return SHORT_DATE_FORMATTER_TR.format(dt);
}

export function formatDateLongTr(date: Date): string {
  return LONG_DATE_FORMATTER_TR.format(date);
}

export function normalizeTr(text: string): string {
  return text.toLocaleLowerCase('tr-TR');
}

export function slugifyAscii(input: string): string {
  const transliterated = input.replace(
    /[çÇğĞıIİöÖşŞüÜ]/g,
    (ch) => TURKISH_CHAR_MAP[ch] ?? ch,
  );
  return transliterated
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getVehicleDisplayLabel(
  vehicle: Pick<Vehicle, 'year' | 'brand' | 'model' | 'nickname'>,
  includeNickname = true,
): string {
  const base = `${vehicle.year} ${vehicle.brand} ${vehicle.model}`.trim();
  const nick = vehicle.nickname?.trim();
  return includeNickname && nick ? `${base} (${nick})` : base;
}

export function sortLogsDescending(logs: readonly MaintenanceLog[]): MaintenanceLog[] {
  return [...logs].sort(
    (a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm,
  );
}

export function sortLogsAscending(logs: readonly MaintenanceLog[]): MaintenanceLog[] {
  return [...logs].sort(
    (a, b) => a.date.localeCompare(b.date) || a.odometerKm - b.odometerKm,
  );
}

export function groupLogsByVehicleId(
  logs: readonly MaintenanceLog[],
): Map<string, MaintenanceLog[]> {
  const map = new Map<string, MaintenanceLog[]>();
  for (const log of logs) {
    const bucket = map.get(log.vehicleId);
    if (bucket) {
      bucket.push(log);
    } else {
      map.set(log.vehicleId, [log]);
    }
  }
  return map;
}

export function logMatchesKeywords(
  log: MaintenanceLog,
  keywords: readonly string[],
): boolean {
  const combined = normalizeTr(
    [log.category, ...log.partsReplaced, log.fluidSpec ?? '', log.notes].join(' '),
  );
  return keywords.some((kw) => combined.includes(kw));
}

export function isPeriodicMaintenanceLog(log: MaintenanceLog): boolean {
  return log.category === 'Periyodik Bakım' || logMatchesKeywords(log, OIL_KEYWORDS);
}

/**
 * Security check: prevents javascript:, data:text/html, or untrusted protocol URLs
 * from being bound to <img>, <iframe>, or download <a> elements.
 */
export function isSafeReceiptUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://')) return true;
  if (trimmed.startsWith('blob:')) return true;
  if (
    /^data:(image\/(jpeg|png|webp|svg\+xml)|application\/pdf);/i.test(trimmed)
  ) {
    return true;
  }
  return false;
}

/** Shared browser download helper with guaranteed object URL cleanup. */
export function downloadBlobFile(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}
