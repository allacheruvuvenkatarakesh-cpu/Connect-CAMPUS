/**
 * CONTROLLER ADAPTER INTERFACE (hardware abstraction layer)
 *
 * Every way of delivering content to a screen implements the same five methods:
 *   connect()                       → { ok, detail }
 *   getStatus()                     → { reachable: boolean|null, detail }
 *   publishContent(item, ctx)       → async generator-free: returns an ordered list of evidence
 *                                     steps [{ state, detail, code? }] (see DELIVERY_STATES)
 *   clearContent(ctx)               → { ok }
 *   getCapabilities()               → { text, scrolling, image, video, displayConfirmation, simulated }
 *
 * Phase 5 ships exactly two adapters — and deliberately NO vendor adapters:
 *   SimulatedControllerAdapter  browser display pages (/display/<slug>) via Socket.IO "/display"
 *   GatewayRelayAdapter         hands content to the screen's gateway agent; the GATEWAY runs the
 *                               vendor adapter (Phase 8) built from that vendor's DOCUMENTED API/SDK.
 * The server never sends controller commands itself and never invents controller APIs.
 */
import { DELIVERY_STATES as D } from '../config/constants.js';
import { pushToScreen, receiverCount } from './displayService.js';
import { isGatewayConnected, markSimulated, sendClearToGateway, sendToGateway } from './gatewayService.js';

export class SimulatedControllerAdapter {
  constructor(screen) {
    this.screen = screen;
    this.name = 'simulated';
  }

  async connect() {
    return { ok: true, detail: 'In-process simulated gateway' };
  }

  async getStatus() {
    const n = receiverCount(this.screen._id);
    return { reachable: n > 0, detail: n ? `${n} simulated display page(s) open` : 'No simulated display page open' };
  }

  getCapabilities() {
    return { text: true, scrolling: true, image: true, video: true, displayConfirmation: true, simulated: true };
  }

  /** Evidence comes from the browser receiver's acknowledgement after it renders the item. */
  async publishContent(item) {
    const steps = [{ state: D.GATEWAY_RECEIVED, detail: 'In-process simulated gateway received the content' }];
    const { receivers, acks } = await pushToScreen(this.screen._id, item);
    if (receivers === 0) {
      steps.push({
        state: D.UNKNOWN,
        detail: 'No simulated display page is open for this screen. The content is stored and will appear when one connects.',
      });
      return steps;
    }
    const accepted = acks.filter((a) => a && a.accepted);
    const rendered = acks.filter((a) => a && a.rendered);
    if (!accepted.length) {
      const failure = acks.find((a) => a && a.accepted === false);
      steps.push(
        failure
          ? { state: D.FAILED, code: 'RECEIVER_REJECTED', detail: String(failure.reason || 'Simulated receiver could not render the content').slice(0, 300) }
          : { state: D.UNKNOWN, detail: 'Simulated display did not acknowledge in time' },
      );
      return steps;
    }
    steps.push({ state: D.ACCEPTED_BY_CONTROLLER, detail: `Accepted by ${accepted.length} simulated receiver(s)` });
    if (rendered.length) {
      steps.push({ state: D.DISPLAY_CONFIRMED, detail: `Rendered in ${rendered.length} browser simulator(s) — not a physical LED` });
    }
    return steps;
  }

  async clearContent() {
    return { ok: true }; // display pages re-sync automatically
  }
}

export class GatewayRelayAdapter {
  constructor(screen) {
    this.screen = screen;
    this.gateway = screen.gateway;
    this.name = `gateway:${screen.controller?.brand || 'unknown'}`;
  }

  async connect() {
    if (!this.gateway) return { ok: false, detail: 'No gateway assigned' };
    return { ok: isGatewayConnected(this.gateway._id ?? this.gateway), detail: 'Gateway connection' };
  }

  async getStatus() {
    return { reachable: this.gateway ? isGatewayConnected(this.gateway._id ?? this.gateway) : false, detail: 'Gateway-reported' };
  }

  getCapabilities() {
    return { ...(this.screen.capabilities?.toObject?.() || this.screen.capabilities || {}), simulated: false };
  }

  /**
   * Only "gateway received" is decided here (from the gateway's acknowledgement).
   * "Controller accepted" / "display confirmed" arrive later via the gateway's "gateway:delivery"
   * reports — and only if the controller can actually report them.
   */
  async publishContent(item, ctx) {
    if (!this.gateway) return [{ state: D.FAILED, code: 'NO_GATEWAY', detail: 'This hardware screen has no gateway assigned' }];
    if (this.gateway.isActive === false) return [{ state: D.FAILED, code: 'GATEWAY_DISABLED', detail: 'The assigned gateway is disabled' }];
    const gatewayId = this.gateway._id ?? this.gateway;
    const res = await sendToGateway(gatewayId, {
      logId: String(ctx.logId),
      attemptId: ctx.attemptId,
      screen: {
        id: String(this.screen._id),
        code: this.screen.code,
        dimensions: this.screen.dimensions,
        controller: {
          brand: this.screen.controller?.brand,
          model: this.screen.controller?.model,
          protocol: this.screen.controller?.protocol,
          connectionType: this.screen.controller?.connectionType,
        },
      },
      content: item,
    });
    if (res.ok) {
      // Phase 9: if the gateway handled it with a SIMULATED adapter, record the delivery as simulated.
      if (res.simulated) await markSimulated(ctx.logId, res.adapter);
      return [{ state: D.GATEWAY_RECEIVED, detail: `Gateway acknowledged receipt${res.adapter ? ` (adapter: ${res.adapter}${res.simulated ? ', SIMULATED' : ''})` : ''}${res.duplicate ? ' — already queued there, not sent twice' : ''}` }];
    }
    if (res.timedOut) return [{ state: D.UNKNOWN, code: res.code, detail: res.message }];
    return [{ state: D.FAILED, code: res.code, detail: res.message }];
  }

  async clearContent(ctx) {
    if (this.gateway) sendClearToGateway(this.gateway._id ?? this.gateway, { screenId: String(this.screen._id), contentId: ctx.contentId });
    return { ok: true };
  }
}

/** Pick the adapter for a screen. Simulated screens never touch hardware. */
export function adapterFor(screen) {
  return screen.integrationMode === 'simulated' ? new SimulatedControllerAdapter(screen) : new GatewayRelayAdapter(screen);
}
