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

const PLACEHOLDER_KEY_PATTERN = /^(MY_|YOUR_|REPLACE_|EXAMPLE_)/i;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function isConfiguredSecret(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && !PLACEHOLDER_KEY_PATTERN.test(trimmed);
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    port: parsePositiveInt(env.PORT, 3000),
    isProduction: env.NODE_ENV === 'production',
    geminiApiKey: (env.GEMINI_API_KEY ?? '').trim(),
    geminiModel: (env.GEMINI_MODEL ?? '').trim() || 'gemini-2.5-flash',
    corsOrigin: (env.CORS_ORIGIN ?? '').trim(),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    rateLimitMaxRequests: parsePositiveInt(env.RATE_LIMIT_MAX_REQUESTS, 20),
    aiRequestTimeoutMs: parsePositiveInt(env.AI_REQUEST_TIMEOUT_MS, 25_000),
  };
}
