#!/usr/bin/env node
/**
 * CampusConnect LED gateway agent.
 *
 *   npm start                 run the agent (reads .env and controllers.json)
 *   npm run check             validate configuration and exit (prints no secrets)
 *
 * See README.md for setup on a Windows PC or Raspberry Pi.
 */
import path from 'node:path';
import { adapterIds, adapterInfo } from './adapters/registry.js';
import { AGENT_VERSION, GatewayAgent } from './agent.js';
import { ConfigError, loadConfig, loadControllers } from './config.js';
import { loadDotEnv } from './dotenv.js';
import { createLogger } from './log.js';
import { startPreview } from './preview.js';

loadDotEnv(path.resolve(process.cwd(), '.env'));
const checkOnly = process.argv.includes('--check');

let config;
let controllers;
try {
  config = loadConfig(process.env);
  controllers = loadControllers(config.controllersFile, { known: adapterIds() });
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(err.message);
    process.exit(2);
  }
  throw err;
}

const secrets = [config.apiKey, ...Object.values(config.controllerSecrets)];
const logger = createLogger({ dir: config.dataDir, level: config.logLevel, secrets, file: !checkOnly });

const simulatedOnly = Object.values(controllers).every((c) => adapterInfo().find((a) => a.id === c.adapter)?.simulated);
const summary = {
  agentVersion: AGENT_VERSION,
  server: config.serverUrl,
  gatewayId: config.gatewayId,
  apiKey: `${config.apiKey.slice(0, 6)}…`,
  screens: Object.entries(controllers).map(([id, c]) => `${id} → ${c.adapter} (${c.label})`),
  installedAdapters: adapterInfo().map((a) => `${a.id}${a.simulated ? ' (SIMULATED)' : ''}`),
  mockMode: config.mockMode,
  preview: config.previewPort ? `http://127.0.0.1:${config.previewPort}` : 'off',
};

if (checkOnly) {
  console.log('Configuration OK');
  console.log(JSON.stringify(summary, null, 2));
  if (simulatedOnly) console.log('\nNOTE: every configured screen uses a SIMULATED adapter. No physical LED board will be addressed.');
  process.exit(0);
}

logger.info('Starting CampusConnect gateway agent', summary);
if (simulatedOnly) logger.warn('SIMULATOR MODE: all screens use the mock adapter. No physical LED board is addressed.');

const agent = new GatewayAgent({ config, controllers, logger });
await agent.start();
const preview = startPreview(agent, { port: config.previewPort, host: config.previewHost, logger });

const shutdown = async (signal) => {
  logger.info(`Stopping (${signal}); unfinished jobs stay in the queue`);
  preview?.close();
  await agent.stop();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
