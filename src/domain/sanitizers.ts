import {
  FIELD_LIMITS,
  FUEL_TYPES,
  MAINTENANCE_CATEGORIES,
  TIRE_TYPES,
  TRANSMISSION_TYPES,
  type FuelType,
  type MaintenanceCategory,
  type MaintenanceLogInput,
  type TireType,
  type TransmissionType,
  type VehicleInput,
} from '../types/vehicle';
import { isSafeReceiptUrl } from './formatters';

export type DataOperationType = 'create' | 'update' | 'delete' | 'list' | 'get' | 'write';

/**
 * Structured, PII-free data layer error.
 * Never embeds user emails, UIDs, or internal provider credentials.
 */
export class AppDataError extends Error {
  readonly operation: DataOperationType;
  readonly code: string;

  constructor(operation: DataOperationType, code: string, userMessage: string) {
    super(userMessage);
    this.name = 'AppDataError';
    this.operation = operation;
    this.code = code;
  }
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, FIELD_LIMITS.ID_MAX);
}

export function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function sanitizeDateString(val: string | null | undefined, required: boolean): string {
  const trimmed = (val ?? '').trim();
  if (FIELD_LIMITS.DATE_PATTERN.test(trimmed)) return trimmed;
  if (required) return new Date().toISOString().slice(0, 10);
  return '';
}

export function sanitizeVehiclePayload(input: VehicleInput): VehicleInput {
  return {
    brand: input.brand.trim().slice(0, FIELD_LIMITS.BRAND_MAX) || 'Araç',
    model: input.model.trim().slice(0, FIELD_LIMITS.MODEL_MAX) || 'Model',
    year: clampInt(input.year, FIELD_LIMITS.YEAR_MIN, FIELD_LIMITS.YEAR_MAX, 2021),
    fuelType: FUEL_TYPES.includes(input.fuelType) ? input.fuelType : ('Benzin' as FuelType),
    transmission: TRANSMISSION_TYPES.includes(input.transmission)
      ? input.transmission
      : ('Otomatik' as TransmissionType),
    nickname: (input.nickname ?? '').trim().slice(0, FIELD_LIMITS.NICKNAME_MAX),
    currentOdometerKm: clampInt(
      input.currentOdometerKm,
      FIELD_LIMITS.ODOMETER_MIN,
      FIELD_LIMITS.ODOMETER_MAX,
      0,
    ),
    oilIntervalKm: clampInt(
      input.oilIntervalKm,
      FIELD_LIMITS.OIL_INTERVAL_KM_MIN,
      FIELD_LIMITS.OIL_INTERVAL_KM_MAX,
      10_000,
    ),
    oilIntervalDays: clampInt(
      input.oilIntervalDays,
      FIELD_LIMITS.OIL_INTERVAL_DAYS_MIN,
      FIELD_LIMITS.OIL_INTERVAL_DAYS_MAX,
      365,
    ),
    tuvturkDueDate: sanitizeDateString(input.tuvturkDueDate, false),
    trafficInsuranceDueDate: sanitizeDateString(input.trafficInsuranceDueDate, false),
    kaskoDueDate: sanitizeDateString(input.kaskoDueDate, false),
    tireType: TIRE_TYPES.includes(input.tireType) ? input.tireType : ('Yaz' as TireType),
  };
}

function sanitizeReceiptUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!isSafeReceiptUrl(trimmed)) return null;
  const maxLen = trimmed.startsWith('https://')
    ? FIELD_LIMITS.RECEIPT_HTTPS_URL_MAX
    : FIELD_LIMITS.RECEIPT_URL_MAX;
  // Never slice a base64 data URL (truncation would silently corrupt binary payloads)
  if (trimmed.length > maxLen) return null;
  return trimmed;
}

export function sanitizeLogPayload(input: MaintenanceLogInput): MaintenanceLogInput {
  const cleanedParts = (input.partsReplaced ?? [])
    .map((p) => p.trim().slice(0, FIELD_LIMITS.PART_ITEM_MAX))
    .filter((p) => p.length > 0)
    .slice(0, FIELD_LIMITS.PARTS_MAX_COUNT);

  return {
    vehicleId: input.vehicleId.trim().slice(0, FIELD_LIMITS.ID_MAX),
    date: sanitizeDateString(input.date, true),
    odometerKm: clampInt(
      input.odometerKm,
      FIELD_LIMITS.ODOMETER_MIN,
      FIELD_LIMITS.ODOMETER_MAX,
      0,
    ),
    category: MAINTENANCE_CATEGORIES.includes(input.category)
      ? input.category
      : ('Diğer' as MaintenanceCategory),
    partsReplaced: cleanedParts,
    fluidSpec:
      input.fluidSpec && input.fluidSpec.trim().length > 0
        ? input.fluidSpec.trim().slice(0, FIELD_LIMITS.FLUID_SPEC_MAX)
        : null,
    workshopName:
      input.workshopName && input.workshopName.trim().length > 0
        ? input.workshopName.trim().slice(0, FIELD_LIMITS.WORKSHOP_MAX)
        : null,
    totalCostTry:
      input.totalCostTry !== null && Number.isFinite(input.totalCostTry)
        ? Math.max(0, Math.min(FIELD_LIMITS.COST_MAX, Math.round(input.totalCostTry)))
        : null,
    recommendedNextKm:
      input.recommendedNextKm !== null && Number.isFinite(input.recommendedNextKm)
        ? Math.max(0, Math.min(2_500_000, Math.round(input.recommendedNextKm)))
        : null,
    notes: (input.notes ?? '').trim().slice(0, FIELD_LIMITS.NOTES_MAX),
    receiptUrl: sanitizeReceiptUrl(input.receiptUrl),
    receiptPath:
      input.receiptPath && input.receiptPath.length > 0
        ? input.receiptPath.slice(0, FIELD_LIMITS.RECEIPT_PATH_MAX)
        : null,
    receiptFileName:
      input.receiptFileName && input.receiptFileName.length > 0
        ? input.receiptFileName.slice(0, FIELD_LIMITS.RECEIPT_NAME_MAX)
        : null,
    receiptMimeType:
      input.receiptMimeType && input.receiptMimeType.length > 0
        ? input.receiptMimeType.slice(0, FIELD_LIMITS.RECEIPT_MIME_MAX)
        : null,
  };
}
