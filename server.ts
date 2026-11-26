import 'dotenv/config';
import express from 'express';
import type { Server } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadServerConfig } from './server/config.ts';
import {
  createCorsMiddleware,
  createRateLimitMiddleware,
  createSecurityHeadersMiddleware,
  SlidingWindowRateLimiter,
} from './server/middleware/security.ts';
import { createApiRouter } from './server/routes/api.ts';
import { GeminiMechanicNoteParser } from './server/services/mechanicNoteParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function bootstrapServer(): Promise<void> {
  const config = loadServerConfig();
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(createSecurityHeadersMiddleware(config.isProduction));

  const rateLimiter = new SlidingWindowRateLimiter({
    windowMs: config.rateLimitWindowMs,
    maxRequests: config.rateLimitMaxRequests,
  });

  const parser = new GeminiMechanicNoteParser({
    apiKey: config.geminiApiKey,
    modelName: config.geminiModel,
    timeoutMs: config.aiRequestTimeoutMs,
  });

  app.use(
    '/api',
    createCorsMiddleware(config.corsOrigin),
    createApiRouter({
      parser,
      parseRateLimiter: createRateLimitMiddleware(rateLimiter),
    }),
  );

  if (!config.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        index: false,
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server: Server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`OtoKarne server listening on http://localhost:${config.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[OtoKarne] Received ${signal}, shutting down gracefully...`);
    rateLimiter.dispose();
    server.close(() => {
      process.exit(0);
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrapServer().catch((err) => {
  console.error('[OtoKarne] Fatal startup error:', err);
  process.exit(1);
});
