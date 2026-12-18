import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import compression from 'compression';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { sanitizeBody } from './middleware/validationMiddleware.js';
import { accessLog, requestId } from './observability/logging.js';
import apiRoutes from './routes/index.js';
import { ApiError } from './utils/ApiError.js';

export function createApp() {
  const app = express();

  // Number of reverse proxies in front of the API (Render/Nginx/Caddy = 1), so rate limiting and
  // audit logs see the real client IP. Phase 11: configurable with TRUST_PROXY.
  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');

  app.use(requestId); // Phase 11: X-Request-Id for log correlation
  app.use(helmet());
  // Phase 11: gzip JSON responses (mobile data). Socket.IO is not affected.
  app.use(compression({ threshold: 1024 }));

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (curl, gateway) that send no Origin header.
        if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
        return callback(new ApiError(403, 'CORS_BLOCKED', `Origin ${origin} is not allowed`));
      },
      credentials: true, // allow the refresh cookie on cross-site requests from listed origins
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      maxAge: 600,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser()); // reads the httpOnly refresh-token cookie
  app.use(sanitizeBody); // strip $operators / dotted keys from every JSON body

  if (!env.isTest) app.use(accessLog(env.logFormat)); // never logs bodies, cookies or credentials in URLs

  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: env.apiRateLimit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip: () => env.isTest,
      message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' } },
    }),
  );

  app.use('/api', apiRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
