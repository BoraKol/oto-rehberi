export type FuelType = 'Benzin' | 'Dizel' | 'Hibrit' | 'Elektrik' | 'LPG';

export type TransmissionType = 'Otomatik' | 'Manuel' | 'Yarı Otomatik';

export type TireType = 'Yaz' | 'Kış' | 'Dört Mevsim';

export type MaintenanceCategory =
  | 'Periyodik Bakım'
  | 'Fren & Yürüyen'
  | 'Lastik'
  | 'Akü & Elektrik'
  | 'Diğer';

export type MaintenanceStatus = 'OK' | 'YAKLASIYOR' | 'GECIKTI';

export type AppTab = 'dashboard' | 'add' | 'history' | 'report';

export const FUEL_TYPES: readonly FuelType[] = ['Benzin', 'Dizel', 'Hibrit', 'Elektrik', 'LPG'];

export const TRANSMISSION_TYPES: readonly TransmissionType[] = [
  'Otomatik',
  'Manuel',
  'Yarı Otomatik',
];

export const TIRE_TYPES: readonly TireType[] = ['Yaz', 'Kış', 'Dört Mevsim'];

export const MAINTENANCE_CATEGORIES: readonly MaintenanceCategory[] = [
  'Periyodik Bakım',
  'Fren & Yürüyen',
  'Lastik',
  'Akü & Elektrik',
  'Diğer',
];

/** Validation constants synchronized with Firestore security rules. */
export const FIELD_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  BRAND_MAX: 50,
  MODEL_MAX: 60,
  NICKNAME_MAX: 60,
  FLUID_SPEC_MAX: 80,
  WORKSHOP_MAX: 100,
  NOTES_MAX: 1000,
  PARTS_MAX_COUNT: 20,
  PART_ITEM_MAX: 80,
  RECEIPT_URL_MAX: 350_000,
  RECEIPT_HTTPS_URL_MAX: 2048,
  RECEIPT_INLINE_PDF_MAX_BYTES: 250 * 1024,
  RECEIPT_PATH_MAX: 300,
  RECEIPT_NAME_MAX: 160,
  RECEIPT_MIME_MAX: 60,
  ODOMETER_MIN: 0,
  ODOMETER_MAX: 2_000_000,
  YEAR_MIN: 1970,
  YEAR_MAX: 2030,
  OIL_INTERVAL_KM_MIN: 3000,
  OIL_INTERVAL_KM_MAX: 50000,
  OIL_INTERVAL_DAYS_MIN: 90,
  OIL_INTERVAL_DAYS_MAX: 1095,
  COST_MAX: 5_000_000,
} as const;

export interface Vehicle {
  id: string;
  userId: string;
  brand: string;
  model: string;
  year: number;
  fuelType: FuelType;
  transmission: TransmissionType;
  nickname: string;
  currentOdometerKm: number;
  oilIntervalKm: number;
  oilIntervalDays: number;
  tuvturkDueDate: string; // YYYY-MM-DD or ''
  trafficInsuranceDueDate: string; // YYYY-MM-DD or ''
  kaskoDueDate: string; // YYYY-MM-DD or ''
  tireType: TireType;
  createdAt: string;
  updatedAt: string;
}

export type VehicleInput = Omit<Vehicle, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export interface MaintenanceLog {
  id: string;
  userId: string;
  vehicleId: string;
  date: string; // YYYY-MM-DD
  odometerKm: number;
  category: MaintenanceCategory;
  partsReplaced: string[];
  fluidSpec: string | null;
  workshopName: string | null;
  totalCostTry: number | null;
  recommendedNextKm: number | null;
  notes: string;
  receiptUrl: string | null;
  receiptPath: string | null;
  receiptFileName: string | null;
  receiptMimeType: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MaintenanceLogInput = Omit<MaintenanceLog, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export interface ParsedNote {
  odometerKm: number | null;
  date: string | null;
  category: MaintenanceCategory;
  partsReplaced: string[];
  fluidSpec: string | null;
  workshopName: string | null;
  totalCostTry: number | null;
  recommendedNextKm: number | null;
  notes: string;
}

export interface DeadlineItem {
  id: string;
  title: string;
  subtitle: string;
  status: MaintenanceStatus;
  remainingKm: number | null;
  remainingDays: number | null;
  dueDate: string | null;
  progressPercent: number; // 0 to 100 (100 = fully consumed / due)
  detailText: string;
}

export interface CriticalPartHealth {
  id: string;
  name: string;
  intervalKm: number;
  lastReplacedKm: number | null;
  lastReplacedDate: string | null;
  remainingKm: number | null;
  usedPercent: number;
  status: MaintenanceStatus;
}

export interface CategorySpend {
  category: MaintenanceCategory;
  totalTry: number;
  count: number;
}

export interface OdometerPoint {
  date: string;
  odometerKm: number;
  label: string;
  deltaKm: number | null;
  isConsistent: boolean;
}
