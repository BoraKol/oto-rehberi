import { loadServerConfig } from '../server/config.ts';
import { SlidingWindowRateLimiter } from '../server/middleware/security.ts';
import {
  GeminiMechanicNoteParser,
  ParserServiceError,
  type IMechanicNoteParser,
} from '../server/services/mechanicNoteParser.ts';

const MAX_BODY_BYTES = 16 * 1024; // 16 KB hard cap

const BASE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export interface VercelParseHandlerDeps {
  parser: IMechanicNoteParser;
  limiter: SlidingWindowRateLimiter;
  allowedOrigins: readonly string[];
}

function resolveAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const origins: string[] = [];
  const candidates = [
    env.CORS_ORIGIN,
    env.APP_URL,
    env.VERCEL_URL ? `https://${env.VERCEL_URL}` : '',
    env.VERCEL_BRANCH_URL ? `https://${env.VERCEL_BRANCH_URL}` : '',
    env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '',
  ];

  for (const raw of candidates) {
    const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
    if (trimmed) origins.push(trimmed);
  }
  return origins;
}

function isOriginAllowed(request: Request, configuredOrigins: readonly string[]): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;

  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  try {
    const reqOrigin = new URL(request.url).origin;
    if (normalizedOrigin === reqOrigin) return true;
  } catch {
    // Fallback to configured origins list
  }

  return configuredOrigins.includes(normalizedOrigin);
}

function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  if (!origin) return { ...BASE_HEADERS };
  return {
    ...BASE_HEADERS,
    'Access-Control-Allow-Origin': origin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function createParseMechanicNoteHandlers(deps: VercelParseHandlerDeps) {
  function handleOptions(request: Request): Response {
    if (!isOriginAllowed(request, deps.allowedOrigins)) {
      return Response.json(
        { error: 'Bu kökenden API erişimine izin verilmiyor.' },
        { status: 403, headers: BASE_HEADERS },
      );
    }
    return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
  }

  async function handlePost(request: Request): Promise<Response> {
    if (!isOriginAllowed(request, deps.allowedOrigins)) {
      return Response.json(
        { error: 'Bu kökenden API erişimine izin verilmiyor.' },
        { status: 403, headers: BASE_HEADERS },
      );
    }

    const headers = buildCorsHeaders(request);

    const limitResult = deps.limiter.check(extractClientIp(request));
    headers['X-RateLimit-Remaining'] = String(limitResult.remaining);
    if (!limitResult.allowed) {
      headers['Retry-After'] = String(limitResult.retryAfterSeconds);
      return Response.json(
        {
          error:
            'Kısa sürede çok fazla ayrıştırma isteği gönderildi. Lütfen biraz bekleyip tekrar deneyin.',
        },
        { status: 429, headers },
      );
    }

    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return Response.json(
        { error: 'Yalnızca application/json içerik türü desteklenir.' },
        { status: 415, headers },
      );
    }

    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_BODY_BYTES) {
      return Response.json(
        { error: 'İstek boyutu izin verilen 16 KB sınırını aşıyor.' },
        { status: 413, headers },
      );
    }

    let rawBody: string;
    try {
      rawBody = await request.text();
    } catch {
      return Response.json({ error: 'İstek gövdesi okunamadı.' }, { status: 400, headers });
    }

    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return Response.json(
        { error: 'İstek boyutu izin verilen 16 KB sınırını aşıyor.' },
        { status: 413, headers },
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return Response.json(
          { error: 'Geçerli bir JSON nesnesi gönderilmelidir.' },
          { status: 400, headers },
        );
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return Response.json(
        { error: 'Geçersiz JSON biçimi gönderildi.' },
        { status: 400, headers },
      );
    }

    try {
      const text = typeof body.text === 'string' ? body.text : '';
      const currentOdometerKm =
        typeof body.currentOdometerKm === 'number' && Number.isFinite(body.currentOdometerKm)
          ? Math.max(0, Math.min(2_000_000, Math.round(body.currentOdometerKm)))
          : null;

      const result = await deps.parser.parse({ text, currentOdometerKm });
      return Response.json(result, { status: 200, headers });
    } catch (err: unknown) {
      if (err instanceof ParserServiceError) {
        return Response.json({ error: err.message }, { status: err.statusCode, headers });
      }
      return Response.json(
        {
          error:
            'Bakım notu ayrıştırılırken beklenmeyen bir hata oluştu. Manuel form ile devam edebilirsiniz.',
        },
        { status: 500, headers },
      );
    }
  }

  return { OPTIONS: handleOptions, POST: handlePost };
}

// Warm-instance singletons reused across Vercel Serverless Function invocations
const config = loadServerConfig();
const defaultHandlers = createParseMechanicNoteHandlers({
  parser: new GeminiMechanicNoteParser({
    apiKey: config.geminiApiKey,
    modelName: config.geminiModel,
    timeoutMs: config.aiRequestTimeoutMs,
  }),
  limiter: new SlidingWindowRateLimiter({
    windowMs: config.rateLimitWindowMs,
    maxRequests: config.rateLimitMaxRequests,
  }),
  allowedOrigins: resolveAllowedOrigins(),
});

export const OPTIONS = defaultHandlers.OPTIONS;
export const POST = defaultHandlers.POST;
