import express, { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireJsonContentType } from '../middleware/security.ts';
import {
  ParserServiceError,
  type IMechanicNoteParser,
} from '../services/mechanicNoteParser.ts';

export interface ApiRouterDependencies {
  parser: IMechanicNoteParser;
  parseRateLimiter: RequestHandler;
}

export function createApiRouter({ parser, parseRateLimiter }: ApiRouterDependencies): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, service: 'otokarne-api' });
  });

  router.post(
    '/parse-mechanic-note',
    parseRateLimiter,
    requireJsonContentType,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      try {
        const text = typeof req.body?.text === 'string' ? req.body.text : '';
        const currentOdometerKm =
          typeof req.body?.currentOdometerKm === 'number' &&
          Number.isFinite(req.body.currentOdometerKm)
            ? Math.max(0, Math.min(2_000_000, Math.round(req.body.currentOdometerKm)))
            : null;

        const result = await parser.parse({ text, currentOdometerKm });
        res.setHeader('Cache-Control', 'no-store');
        res.json(result);
      } catch (err: unknown) {
        if (err instanceof ParserServiceError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({
          error: 'Bakım notu ayrıştırılırken beklenmeyen bir hata oluştu. Manuel form ile devam edebilirsiniz.',
        });
      }
    },
  );

  return router;
}
