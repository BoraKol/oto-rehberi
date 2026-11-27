import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_THEMES,
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getNextThemeId,
  getThemeDefinition,
  isValidThemeId,
  loadStoredTheme,
  saveStoredTheme,
} from './themes';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

test('APP_THEMES registry exposes dark, navy, and light themes with distinct palettes', () => {
  const ids = APP_THEMES.map((t) => t.id);
  assert.deepEqual(ids, ['dark', 'navy', 'light']);

  assert.equal(getThemeDefinition('dark').colorScheme, 'dark');
  assert.equal(getThemeDefinition('navy').colorScheme, 'dark');
  assert.equal(getThemeDefinition('light').colorScheme, 'light');

  // Every theme must have distinct 3D background and meta theme color
  const metaColors = new Set(APP_THEMES.map((t) => t.metaThemeColor));
  const threeBgs = new Set(APP_THEMES.map((t) => t.threeScene.backgroundHex));
  assert.equal(metaColors.size, APP_THEMES.length);
  assert.equal(threeBgs.size, APP_THEMES.length);
});

test('theme validation, cycling, and storage persistence handle invalid values safely', () => {
  assert.equal(isValidThemeId('dark'), true);
  assert.equal(isValidThemeId('navy'), true);
  assert.equal(isValidThemeId('light'), true);
  assert.equal(isValidThemeId('neon-pink'), false);
  assert.equal(isValidThemeId(null), false);

  // Full deterministic cycle
  assert.equal(getNextThemeId('dark'), 'navy');
  assert.equal(getNextThemeId('navy'), 'light');
  assert.equal(getNextThemeId('light'), 'dark');

  const storage = createMemoryStorage();
  assert.equal(loadStoredTheme(storage), DEFAULT_THEME_ID);

  saveStoredTheme('navy', storage);
  assert.equal(loadStoredTheme(storage), 'navy');

  saveStoredTheme('light', storage);
  assert.equal(loadStoredTheme(storage), 'light');

  // Corrupted storage falls back cleanly to default
  storage.setItem(THEME_STORAGE_KEY, 'corrupted-theme');
  assert.equal(loadStoredTheme(storage), DEFAULT_THEME_ID);
});

test('applyThemeToDocument synchronizes data-theme, dark class, colorScheme, and meta theme-color', () => {
  const classes = new Set<string>();
  let metaContent = '';
  const fakeDoc = {
    documentElement: {
      dataset: {} as Record<string, string>,
      classList: {
        toggle: (name: string, force?: boolean) => {
          if (force) classes.add(name);
          else classes.delete(name);
          return classes.has(name);
        },
      },
      style: { colorScheme: '' },
    },
    querySelector: (selector: string) =>
      selector === 'meta[name="theme-color"]'
        ? {
            setAttribute: (_attr: string, value: string) => {
              metaContent = value;
            },
          }
        : null,
  } as unknown as Document;

  applyThemeToDocument('navy', fakeDoc);
  assert.equal(fakeDoc.documentElement.dataset.theme, 'navy');
  assert.equal(classes.has('dark'), true);
  assert.equal(fakeDoc.documentElement.style.colorScheme, 'dark');
  assert.equal(metaContent, getThemeDefinition('navy').metaThemeColor);

  applyThemeToDocument('light', fakeDoc);
  assert.equal(fakeDoc.documentElement.dataset.theme, 'light');
  assert.equal(classes.has('dark'), false);
  assert.equal(fakeDoc.documentElement.style.colorScheme, 'light');
  assert.equal(metaContent, getThemeDefinition('light').metaThemeColor);
});

test('every dark hex background class in components is covered by light theme CSS rules', () => {
  const srcRoot = path.join(process.cwd(), 'src');
  const css = fs.readFileSync(path.join(srcRoot, 'index.css'), 'utf8');
  const lightBlockStart = css.indexOf(':root[data-theme="light"] :where(');
  assert.ok(lightBlockStart > 0, 'Light theme adaptation block must exist in src/index.css');
  const lightBlock = css.slice(lightBlockStart);

  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      return entry.name.endsWith('.tsx') || entry.name.endsWith('.ts') ? [full] : [];
    });

  // Intentionally preserved dark brand emblem background (`theme-preserve-dark`)
  const allowedPreservedDark = new Set(['bg-[#131823]', 'bg-[#10B981]', 'bg-[#10B981]/10', 'bg-[#10B981]/12']);
  const missingInLight: string[] = [];

  for (const file of walk(srcRoot)) {
    if (file.endsWith('.test.ts')) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const match of content.matchAll(/\bbg-\[#[01][0-9A-Fa-f]{5}\](?:\/(?:\d+|\[[0-9.]+\]))?/g)) {
      const cls = match[0];
      if (allowedPreservedDark.has(cls)) continue;
      // Convert Tailwind class to escaped CSS selector fragment
      const escaped = cls
        .replace(/\[/g, '\\[')
        .replace(/\]/g, '\\]')
        .replace(/#/g, '\\#')
        .replace(/\//g, '\\/')
        .replace(/\./g, '\\.');
      if (!lightBlock.includes(`.${escaped}`)) {
        missingInLight.push(`${path.basename(file)}: ${cls}`);
      }
    }
  }

  assert.deepEqual(
    missingInLight,
    [],
    `Uncovered dark background classes found in Light Mode:\n${missingInLight.join('\n')}`,
  );
});
