import test from 'node:test';
import assert from 'node:assert/strict';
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
