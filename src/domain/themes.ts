export interface ThemeThreeScenePalette {
  readonly backgroundHex: number;
  readonly fogHex: number;
  readonly gridCenterHex: number;
  readonly gridOuterHex: number;
  readonly exposure: number;
  readonly hemiSkyHex: number;
  readonly hemiGroundHex: number;
  readonly bodyPaintHex: number;
}

export interface ThemeChartPalette {
  readonly gridStroke: string;
  readonly axisLineStroke: string;
  readonly tickFill: string;
  readonly mutedTickFill: string;
  readonly cursorStroke: string;
  readonly barCursorFill: string;
  readonly dotCenterFill: string;
  readonly referenceStroke: string;
}

export interface ThemeDefinition<Id extends string = string> {
  readonly id: Id;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly colorScheme: 'dark' | 'light';
  readonly metaThemeColor: string;
  readonly swatchBg: string;
  readonly swatchAccent: string;
  readonly threeScene: ThemeThreeScenePalette;
  readonly chart: ThemeChartPalette;
}

/**
 * Open/Closed Theme Registry — adding a new theme only requires appending a definition
 * here and adding its matching `[data-theme="<id>"]` token block in `src/index.css`.
 */
export const APP_THEMES = [
  {
    id: 'dark',
    label: 'Karanlık Mod',
    shortLabel: 'Karanlık',
    description: 'Obsidyen karbon karanlık arayüz',
    colorScheme: 'dark',
    metaThemeColor: '#07080B',
    swatchBg: '#0B0C10',
    swatchAccent: '#F5B038',
    threeScene: {
      backgroundHex: 0x0b0c10,
      fogHex: 0x0b0c10,
      gridCenterHex: 0x52525b,
      gridOuterHex: 0x27272a,
      exposure: 1.22,
      hemiSkyHex: 0xd4d4d8,
      hemiGroundHex: 0x09090b,
      bodyPaintHex: 0x334155,
    },
    chart: {
      gridStroke: 'rgba(161, 161, 170, 0.1)',
      axisLineStroke: 'rgba(161, 161, 170, 0.16)',
      tickFill: '#A1A1AA',
      mutedTickFill: '#71717A',
      cursorStroke: '#3F3F46',
      barCursorFill: 'rgba(255, 255, 255, 0.04)',
      dotCenterFill: '#0B0C10',
      referenceStroke: '#A1A1AA',
    },
  },
  {
    id: 'navy',
    label: 'Koyu Lacivert',
    shortLabel: 'Lacivert',
    description: 'Derin gece laciverti kokpit teması',
    colorScheme: 'dark',
    metaThemeColor: '#060E1F',
    swatchBg: '#0F2248',
    swatchAccent: '#38BDF8',
    threeScene: {
      backgroundHex: 0x09162e,
      fogHex: 0x09162e,
      gridCenterHex: 0x476898,
      gridOuterHex: 0x1c3158,
      exposure: 1.28,
      hemiSkyHex: 0xbfdbfe,
      hemiGroundHex: 0x0a162e,
      bodyPaintHex: 0x2d466d,
    },
    chart: {
      gridStroke: 'rgba(148, 163, 184, 0.1)',
      axisLineStroke: 'rgba(148, 163, 184, 0.18)',
      tickFill: '#94A3B8',
      mutedTickFill: '#64748B',
      cursorStroke: '#334E7A',
      barCursorFill: 'rgba(56, 189, 248, 0.06)',
      dotCenterFill: '#0B162C',
      referenceStroke: '#94A3B8',
    },
  },
  {
    id: 'light',
    label: 'Beyaz Mod',
    shortLabel: 'Beyaz',
    description: 'Aydınlık, yüksek kontrastlı saf beyaz tema',
    colorScheme: 'light',
    metaThemeColor: '#F4F7FB',
    swatchBg: '#FFFFFF',
    swatchAccent: '#D97706',
    threeScene: {
      backgroundHex: 0xeef3f9,
      fogHex: 0xeef3f9,
      gridCenterHex: 0x94a3b8,
      gridOuterHex: 0xcbd5e1,
      exposure: 1.12,
      hemiSkyHex: 0xffffff,
      hemiGroundHex: 0xdbeafe,
      bodyPaintHex: 0x1e293b,
    },
    chart: {
      gridStroke: 'rgba(15, 23, 42, 0.08)',
      axisLineStroke: 'rgba(15, 23, 42, 0.16)',
      tickFill: '#475569',
      mutedTickFill: '#64748B',
      cursorStroke: '#94A3B8',
      barCursorFill: 'rgba(15, 23, 42, 0.04)',
      dotCenterFill: '#FFFFFF',
      referenceStroke: '#64748B',
    },
  },
] as const satisfies readonly ThemeDefinition[];

export type AppThemeId = (typeof APP_THEMES)[number]['id'];

export const DEFAULT_THEME_ID: AppThemeId = 'dark';
export const THEME_STORAGE_KEY = 'otokarne_theme_v1';

const THEME_MAP: Readonly<Record<AppThemeId, (typeof APP_THEMES)[number]>> = APP_THEMES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AppThemeId, (typeof APP_THEMES)[number]>,
);

export function isValidThemeId(raw: unknown): raw is AppThemeId {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(THEME_MAP, raw);
}

export function getThemeDefinition(id: AppThemeId): (typeof APP_THEMES)[number] {
  return THEME_MAP[id] ?? THEME_MAP[DEFAULT_THEME_ID];
}

export function getNextThemeId(current: AppThemeId): AppThemeId {
  const idx = APP_THEMES.findIndex((t) => t.id === current);
  if (idx < 0) return DEFAULT_THEME_ID;
  return APP_THEMES[(idx + 1) % APP_THEMES.length].id;
}

export function loadStoredTheme(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): AppThemeId {
  if (!storage) return DEFAULT_THEME_ID;
  try {
    const saved = storage.getItem(THEME_STORAGE_KEY);
    return isValidThemeId(saved) ? saved : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function saveStoredTheme(
  themeId: AppThemeId,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage quota or private-browsing exceptions
  }
}

export function applyThemeToDocument(
  themeId: AppThemeId,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
): void {
  if (!doc) return;
  const def = getThemeDefinition(themeId);
  const root = doc.documentElement;
  root.dataset.theme = def.id;
  root.classList.toggle('dark', def.colorScheme === 'dark');
  root.style.colorScheme = def.colorScheme;

  const metaTheme = doc.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', def.metaThemeColor);
  }
}
