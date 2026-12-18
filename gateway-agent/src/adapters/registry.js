/**
 * ADAPTER REGISTRY. Only adapters listed here can be used in controllers.json.
 *
 * Phase 9 ships ONLY the mock (simulated) adapter. A real adapter (e.g. for the college's
 * controller) may be added here only after the controller's manufacturer, model and a
 * DOCUMENTED integration method (SDK / network API) are confirmed — see VENDOR_ADAPTER_GUIDE.md.
 */
import { assertAdapterClass } from './ControllerAdapter.js';
import { MockLedControllerAdapter } from './MockLedControllerAdapter.js';

const ADAPTERS = new Map([[MockLedControllerAdapter.id, assertAdapterClass(MockLedControllerAdapter)]]);

export const adapterIds = () => [...ADAPTERS.keys()];

export function adapterInfo() {
  return [...ADAPTERS.values()].map((C) => ({ id: C.id, label: C.label, simulated: C.simulated }));
}

/** For tests or a future vendor adapter. Validates the class. */
export function registerAdapter(Cls) {
  assertAdapterClass(Cls);
  ADAPTERS.set(Cls.id, Cls);
}

/**
 * Create one adapter instance per configured screen.
 * @param controllers output of loadControllers()
 * @returns Map<screenId, adapter>
 */
export function createAdapters(controllers, { secrets = {}, logger, mockMode } = {}) {
  const out = new Map();
  for (const [screenId, c] of Object.entries(controllers)) {
    const Cls = ADAPTERS.get(c.adapter);
    if (!Cls) continue;
    const secret = (name) => (/^CONTROLLER_SECRET_[A-Z0-9_]+$/.test(String(name)) ? secrets[name] : undefined);
    const settings = Cls.simulated && mockMode && !c.settings.mode ? { ...c.settings, mode: mockMode } : c.settings;
    out.set(screenId, new Cls({ screenId, label: c.label, settings, secret, logger }));
  }
  return out;
}
