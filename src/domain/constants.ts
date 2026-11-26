import type { MaintenanceCategory } from '../types/vehicle';

export const BRAND_ICON_URL = '/brand/otokarne-icon-192.png';
export const BRAND_SHARE_ICON_URL = '/brand/otokarne-icon.png';

export const MS_PER_DAY = 86_400_000;

export const MONTH_SHORT_TR = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
] as const;

export const MONTH_LONG_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const;

export const WEEKDAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;

export const TURKISH_CHAR_MAP: Readonly<Record<string, string>> = {
  ç: 'c',
  Ç: 'c',
  ğ: 'g',
  Ğ: 'g',
  ı: 'i',
  I: 'i',
  İ: 'i',
  ö: 'o',
  Ö: 'o',
  ş: 's',
  Ş: 's',
  ü: 'u',
  Ü: 'u',
};

export const OIL_KEYWORDS: readonly string[] = [
  'motor yağı',
  'yağ değişim',
  'yağ filtresi',
  '5w-',
  '0w-',
  '10w-',
];

export const TIRE_KEYWORDS: readonly string[] = [
  'lastik',
  'yaz lastiği',
  'kış lastiği',
  'dört mevsim',
];

export interface CriticalPartSpec {
  readonly id: string;
  readonly name: string;
  readonly intervalKm: number;
  readonly warnKm: number;
  readonly keywords: readonly string[];
}

export const CRITICAL_PART_SPECS: readonly CriticalPartSpec[] = [
  {
    id: 'brake-pads',
    name: 'Fren Balataları',
    intervalKm: 40_000,
    warnKm: 6_000,
    keywords: ['balata', 'fren', 'disk'],
  },
  {
    id: 'battery',
    name: 'Akü (12V)',
    intervalKm: 60_000,
    warnKm: 8_000,
    keywords: ['akü', 'aku', 'varta', 'mutlu', 'inci akü'],
  },
  {
    id: 'timing-kit',
    name: 'Triger Seti / Zincir',
    intervalKm: 90_000,
    warnKm: 12_000,
    keywords: ['triger', 'zincir', 'devirdaim', 'v kayış', 'kayış'],
  },
];

export const CRITICAL_PART_KEYWORDS_BY_ID: Readonly<Record<string, readonly string[]>> =
  Object.fromEntries(CRITICAL_PART_SPECS.map((spec) => [spec.id, spec.keywords]));

export interface CategoryPresentation {
  readonly shortLabel: string;
  readonly filterLabel: string;
  readonly color: string;
}

export const CATEGORY_PRESENTATION: Readonly<Record<MaintenanceCategory, CategoryPresentation>> = {
  'Periyodik Bakım': {
    shortLabel: 'Periyodik',
    filterLabel: 'Yağ & Periyodik',
    color: '#E5A032',
  },
  'Fren & Yürüyen': {
    shortLabel: 'Fren & Yür.',
    filterLabel: 'Fren & Yürüyen',
    color: '#4EA8DE',
  },
  Lastik: {
    shortLabel: 'Lastik',
    filterLabel: 'Lastik',
    color: '#34B399',
  },
  'Akü & Elektrik': {
    shortLabel: 'Akü & Elek.',
    filterLabel: 'Akü & Elektrik',
    color: '#94A3B8',
  },
  Diğer: {
    shortLabel: 'Diğer',
    filterLabel: 'Diğer',
    color: '#64748B',
  },
};
