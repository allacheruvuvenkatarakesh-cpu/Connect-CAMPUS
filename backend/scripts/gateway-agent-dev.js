/**
 * DEVELOPMENT gateway agent — exercises the gateway protocol WITHOUT any LED hardware.
 *
 * It connects to the backend exactly like the real Phase 8 agent will (outbound Socket.IO to
 * "/gateway", authenticated with the gateway's API key), sends heartbeats, and answers every
 * "gateway:publish" honestly:
 *     ack { received: true }   → the platform records "Gateway received"
 *     then reports  failed / NO_ADAPTER  ("no controller adapter installed")
 * It NEVER claims that a controller accepted or displayed anything, because there is no
 * controller adapter yet (adapters are written from a vendor's documented API in Phase 8).
 *
 * Usage (PowerShell, from backend/):
 *   $env:GATEWAY_ID="<id>"; $env:GATEWAY_KEY="<key from registration>"; node scripts/gateway-agent-dev.js
 * Optional: $env:API_ORIGIN="http://localhost:5000"
 */
import { io } from 'socket.io-client';

const ORIGIN = process.env.API_ORIGIN || 'http://localhost:5000';
const GATEWAY_ID = process.env.GATEWAY_ID;
const GATEWAY_KEY = process.env.GATEWAY_KEY;
if (!GATEWAY_ID || !GATEWAY_KEY) {
  console.error('Set GATEWAY_ID and GATEWAY_KEY');
  process.exit(1);
}

const socket = io(`${ORIGIN}/gateway`, {
  auth: { gatewayId: GATEWAY_ID, apiKey: GATEWAY_KEY },
  transports: ['websocket'],
  reconnectionDelayMax: 10000, // keeps retrying: survives backend restarts / network drops
});

socket.on('connect', () => console.log(`[agent] connected as gateway ${GATEWAY_ID}`));
socket.on('disconnect', (reason) => console.log(`[agent] disconnected (${reason}) — will reconnect`));
socket.on('connect_error', (err) => console.log(`[agent] connection refused: ${err?.data?.code || err.message}`));

setInterval(() => {
  if (socket.connected) socket.emit('gateway:heartbeat', { softwareVersion: 'dev-agent-0.5' }, () => {});
}, 30000);

socket.on('gateway:publish', (job, ack) => {
  const brand = job?.screen?.controller?.brand || 'unknown';
  console.log(`[agent] received "${job?.content?.title}" for screen ${job?.screen?.code} (controller: ${brand})`);
  ack({ received: true });
  // Honest outcome: no vendor adapter exists in this development agent.
  setTimeout(() => {
    socket.emit(
      'gateway:delivery',
      { logId: job.logId, state: 'failed', code: 'NO_ADAPTER', detail: `No controller adapter installed for "${brand}" (development agent)` },
      (res) => console.log(`[agent] reported failure → server: ${JSON.stringify(res)}`),
    );
  }, 300);
});

socket.on('gateway:clear', (job) => console.log(`[agent] clear requested for screen ${job?.screenId}`));
