import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);

const STATE_NAMES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

export function getDbState() {
  return STATE_NAMES[mongoose.connection.readyState] || 'unknown';
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

let listenersAttached = false;
function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('connected', () => console.log('[db] MongoDB connected'));
  mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('[db] MongoDB reconnected'));
  mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));
}

/**
 * Connect to MongoDB, retrying with exponential backoff.
 * The HTTP server keeps running while this retries; DB-backed routes answer 503 until connected.
 */
export async function connectWithRetry(uri = env.mongodbUri, { maxDelayMs = 30000 } = {}) {
  attachListeners();
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: env.mongodbMaxPoolSize });
      return mongoose.connection;
    } catch (err) {
      const delay = Math.min(1000 * 2 ** (attempt - 1), maxDelayMs);
      console.error(`[db] Connection attempt ${attempt} failed: ${err.message}. Retrying in ${delay / 1000}s`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
