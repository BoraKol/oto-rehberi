export interface ServerConfig {
  readonly port: number;
  readonly isProduction: boolean;
  readonly geminiApiKey: string;
  readonly geminiModel: string;
  readonly corsOrigin: string;
  readonly rateLimitWindowMs: number;
  readonly rateLimitMaxRequests: number;
  readonly aiRequestTimeoutMs: number;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const MIN_GEMINI_MAJOR = 3;
const MIN_GEMINI_MINOR = 5;
const PLACEHOLDER_KEY_PATTERN = /^(MY_|YOUR_|REPLACE_|EXAMPLE_)/i;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function isConfiguredSecret(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && !PLACEHOLDER_KEY_PATTERN.test(trimmed);
}

/**
 * Enforces the minimum stable Gemini model policy (>= gemini-3.5-* or gemini-4-*+).
 * Rejects legacy/unstable models such as gemini-2.5-flash, gemini-3.1-flash-lite, or gemini-3-flash-preview.
 */
export function isAllowedGeminiModel(model: string): boolean {
  const normalized = model.trim().toLowerCase().replace(/^models\//, '');
  const match = /^gemini-(\d+)(?:\.(\d+))?(?:-|$)/.exec(normalized);
  if (!match) return false;

  const major = Number(match[1]);
  const minor = match[2] !== undefined ? Number(match[2]) : 0;

  if (major > MIN_GEMINI_MAJOR) return true;
  if (major === MIN_GEMINI_MAJOR) return minor >= MIN_GEMINI_MINOR;
  return false;
}

export function resolveSafeGeminiModel(raw?: string): string {
  const trimmed = (raw ?? '').trim().replace(/^models\//, '');
  if (!trimmed) return DEFAULT_GEMINI_MODEL;
  if (!isAllowedGeminiModel(trimmed)) {
    console.warn(
      `[OtoKarne] Eski veya 3.5 altı GEMINI_MODEL ("${trimmed}") reddedildi; "${DEFAULT_GEMINI_MODEL}" kullanılıyor.`,
    );
    return DEFAULT_GEMINI_MODEL;
  }
  return trimmed;
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    port: parsePositiveInt(env.PORT, 3000),
    isProduction: env.NODE_ENV === 'production',
    geminiApiKey: (env.GEMINI_API_KEY ?? '').trim(),
    geminiModel: resolveSafeGeminiModel(env.GEMINI_MODEL),
    corsOrigin: (env.CORS_ORIGIN ?? '').trim(),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    rateLimitMaxRequests: parsePositiveInt(env.RATE_LIMIT_MAX_REQUESTS, 20),
    aiRequestTimeoutMs: parsePositiveInt(env.AI_REQUEST_TIMEOUT_MS, 25_000),
  };
}
