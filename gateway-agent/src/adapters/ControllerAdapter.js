/**
 * CONTROLLER ADAPTER INTERFACE — the only place where controller-specific code may live.
 *
 * The gateway agent knows nothing about any LED controller. Each adapter translates a validated,
 * formatted message into ONE controller family's DOCUMENTED interface (vendor SDK, documented
 * network API, …). Rules for every adapter:
 *   - Implement only commands from the vendor's written documentation or official SDK.
 *     Never guess, sniff or replay traffic from a phone app.
 *   - Report evidence honestly:
 *       send() → { accepted: true }  only when the controller itself acknowledged the content;
 *       displayConfirmed: true      only when the controller can REALLY confirm it is on the
 *                                   panel (and capabilities().displayConfirmation is true).
 *   - Read credentials only through ctx.secret(name) (CONTROLLER_SECRET_* variables).
 *   - Never log secrets or full controller responses that may contain them.
 *
 * Methods (all async except capabilities):
 *   connect()            → { ok, detail }                 open a session if the protocol has one
 *   healthCheck()        → { reachable: true|false|null, detail }   null = cannot be determined
 *   send(message, meta)  → { accepted, displayConfirmed?, code?, detail, retryable? }
 *                           throw or return { accepted:false, retryable:true } for temporary errors
 *   clear(meta)          → { ok, detail? }
 *   close()              → void
 *   capabilities()       → { text, scrolling, image, video, maxTextLength, colors[], displayConfirmation, simulated }
 */
export class ControllerAdapter {
  /** Short id used in controllers.json, e.g. "mock". Lowercase letters, digits, - and _. */
  static id = 'base';
  static label = 'Base adapter';
  /** true for adapters that do NOT talk to real hardware. */
  static simulated = false;

  constructor({ screenId, label, settings = {}, secret = () => undefined, logger } = {}) {
    this.screenId = screenId;
    this.label = label;
    this.settings = settings;
    this.secret = secret;
    this.logger = logger;
  }

  capabilities() {
    return { text: true, scrolling: true, image: false, video: false, maxTextLength: 500, colors: [], displayConfirmation: false, simulated: this.constructor.simulated };
  }

  async connect() {
    throw new Error('connect() not implemented');
  }

  async healthCheck() {
    return { reachable: null, detail: 'Not implemented' };
  }

  // eslint-disable-next-line no-unused-vars
  async send(message, meta) {
    throw new Error('send() not implemented');
  }

  async clear() {
    return { ok: false, detail: 'Not supported' };
  }

  async close() {}
}

const REQUIRED = ['connect', 'healthCheck', 'send', 'clear', 'close', 'capabilities'];

/** Throws if a class does not implement the interface (used by the registry and tests). */
export function assertAdapterClass(Cls) {
  if (!(Cls.prototype instanceof ControllerAdapter)) throw new Error(`${Cls.name} must extend ControllerAdapter`);
  if (!/^[a-z0-9_-]{1,40}$/.test(Cls.id) || Cls.id === 'base') throw new Error(`${Cls.name} needs a static id (lowercase, 1–40 chars)`);
  for (const m of REQUIRED) if (typeof Cls.prototype[m] !== 'function') throw new Error(`${Cls.name} is missing ${m}()`);
  return Cls;
}
