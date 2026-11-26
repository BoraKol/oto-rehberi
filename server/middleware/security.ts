import type { NextFunction, Request, RequestHandler, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  maxTrackedClients?: number;
}

interface ClientBucket {
  timestamps: number[];
  lastSeen: number;
}

/**
 * Memory-bounded sliding-window rate limiter.
 * Periodically evicts expired buckets and caps total tracked keys to prevent OOM under IP-spoofing floods.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, ClientBucket>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxTrackedClients: number;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RateLimitOptions) {
    this.windowMs = Math.max(1000, options.windowMs);
    this.maxRequests = Math.max(1, options.maxRequests);
    this.maxTrackedClients = Math.max(100, options.maxTrackedClients ?? 5_000);

    const intervalMs = Math.min(this.windowMs, 5 * 60 * 1000);
    this.cleanupTimer = setInterval(() => this.prune(), intervalMs);
    this.cleanupTimer.unref?.();
  }

  check(key: string, now: number = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const windowStart = now - this.windowMs;
    const existing = this.buckets.get(key);
    const activeTimestamps = existing
      ? existing.timestamps.filter((ts) => ts > windowStart)
      : [];

    if (activeTimestamps.length >= this.maxRequests) {
      const oldestActive = activeTimestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestActive + this.windowMs - now) / 1000));
      this.buckets.set(key, { timestamps: activeTimestamps, lastSeen: now });
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    if (!existing && this.buckets.size >= this.maxTrackedClients) {
      this.prune(now);
      if (this.buckets.size >= this.maxTrackedClients) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey) this.buckets.delete(oldestKey);
      }
    }

    activeTimestamps.push(now);
    this.buckets.set(key, { timestamps: activeTimestamps, lastSeen: now });

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - activeTimestamps.length),
      retryAfterSeconds: 0,
    };
  }

  prune(now: number = Date.now()): void {
    const windowStart = now - this.windowMs;
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.lastSeen <= windowStart) {
        this.buckets.delete(key);
      }
    }
  }

  get trackedClientsCount(): number {
    return this.buckets.size;
  }

  dispose(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.buckets.clear();
  }
}

export function extractClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createRateLimitMiddleware(limiter: SlidingWindowRateLimiter): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = limiter.check(extractClientKey(req));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({
        error: 'Kısa sürede çok fazla ayrıştırma isteği gönderildi. Lütfen biraz bekleyip tekrar deneyin.',
      });
      return;
    }

    next();
  };
}

export function createSecurityHeadersMiddleware(isProduction: boolean): RequestHandler {
  const cspDirectives = [
    "default-src 'self'",
    // Vite dev HMR injects inline preamble; production bundle allows self + Google Auth popup helper
    isProduction
      ? "script-src 'self' https://apis.google.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://firebasestorage.googleapis.com https://*.firebasestorage.app https://lh3.googleusercontent.com",
    "connect-src 'self' ws: wss: https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://firebasestorage.googleapis.com https://*.firebasestorage.app https://identitytoolkit.googleapis.com https://securetoken.googleapis.com",
    "frame-src 'self' blob: data: https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

  return (_req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    // Required so Firebase Google Auth popup window can communicate back to the opener
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Content-Security-Policy', cspDirectives);

    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    next();
  };
}

export function createCorsMiddleware(allowedOrigin: string): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const requestOrigin = req.headers.origin;
    if (!requestOrigin) {
      next();
      return;
    }

    const expectedHostOrigin = `${req.protocol}://${req.get('host') ?? ''}`;
    const isAllowed =
      requestOrigin === expectedHostOrigin ||
      (allowedOrigin.length > 0 && requestOrigin === allowedOrigin);

    if (!isAllowed) {
      res.status(403).json({ error: 'Bu kökenden API erişimine izin verilmiyor.' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}

export function requireJsonContentType(req: Request, res: Response, next: NextFunction): void {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Yalnızca application/json içerik türü desteklenir.' });
    return;
  }
  next();
}
