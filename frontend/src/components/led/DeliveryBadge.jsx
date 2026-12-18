import { DELIVERY_STATES } from '../../display/displayMeta.js';

/**
 * Delivery state of one publish attempt on one screen.
 * "(simulated)" is shown for browser-simulator deliveries so they are never mistaken for a
 * physical LED update. The label comes from the server when available.
 */
export default function DeliveryBadge({ state, label, isSimulated }) {
  const meta = DELIVERY_STATES[state] || DELIVERY_STATES.unknown;
  const text = label || `${meta.label}${isSimulated ? ' (simulated)' : ''}`;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.cls}`}>{text}</span>;
}
