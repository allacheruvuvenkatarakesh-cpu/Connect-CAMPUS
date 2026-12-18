import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const message = (msg) => ({ success: false, error: { code: 'RATE_LIMITED', message: msg } });

/** Brute-force protection for login: counts only FAILED attempts per IP. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.loginRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => env.isTest,
  message: message('Too many failed sign-in attempts. Please wait 15 minutes and try again.'),
});

/** Password change / sensitive auth actions. */
export const sensitiveAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.isTest,
  message: message('Too many requests. Please wait and try again.'),
});
