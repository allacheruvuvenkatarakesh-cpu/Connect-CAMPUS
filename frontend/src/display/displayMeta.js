// Display-engine vocabulary shared by the studio, previews and live display pages.
// Values mirror backend/src/config/constants.js and backend/src/services/displayPolicy.js.

export const FONT_STACKS = {
  led_mono: '"Courier New", ui-monospace, monospace',
  sans: 'Inter, ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  condensed: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif',
  rounded: '"Nunito", "Arial Rounded MT Bold", "Segoe UI", sans-serif',
};

export const FONT_OPTIONS = [
  { value: 'led_mono', label: 'LED mono' },
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'condensed', label: 'Condensed' },
  { value: 'rounded', label: 'Rounded' },
];

export const TRANSITION_OPTIONS = [
  { value: 'none', label: 'Cut (none)' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide_left', label: 'Slide left' },
  { value: 'slide_up', label: 'Slide up' },
  { value: 'zoom', label: 'Zoom' },
];

export const ANIMATION_OPTIONS = {
  scrolling_text: [
    { value: 'scroll_left', label: 'Scroll right → left' },
    { value: 'scroll_right', label: 'Scroll left → right' },
  ],
  static_text: [
    { value: 'none', label: 'None' },
    { value: 'fade', label: 'Pulse (fade)' },
    { value: 'blink', label: 'Blink' },
  ],
};

export const TEMPLATE_PRESETS = {
  none: { label: 'No template' },
  exam_notice: { label: 'EXAMINATION', textColor: '#FFFFFF', backgroundColor: '#0B1F4B', accent: '#FFD400', fontFamily: 'sans' },
  holiday: { label: 'HOLIDAY', textColor: '#14532D', backgroundColor: '#ECFDF5', accent: '#16A34A', fontFamily: 'rounded' },
  event: { label: 'COLLEGE EVENT', textColor: '#FFFFFF', backgroundColor: '#4C1D95', accent: '#F0ABFC', fontFamily: 'rounded' },
  placement: { label: 'PLACEMENTS', textColor: '#FFFFFF', backgroundColor: '#064E3B', accent: '#34D399', fontFamily: 'sans' },
  department_notice: { label: 'DEPARTMENT NOTICE', textColor: '#0B1F4B', backgroundColor: '#F1F5F9', accent: '#2A4A8F', fontFamily: 'serif' },
  emergency_alert: { label: 'EMERGENCY', textColor: '#FFFFFF', backgroundColor: '#B91C1C', accent: '#FDE047', fontFamily: 'condensed' },
};

export const TEMPLATE_OPTIONS = Object.entries(TEMPLATE_PRESETS).map(([value, p]) => ({
  value,
  label: value === 'none' ? 'No template' : p.label.charAt(0) + p.label.slice(1).toLowerCase(),
}));

export const SCREEN_TYPES = [
  { value: 'outdoor_led', label: 'Outdoor LED display' },
  { value: 'indoor_led', label: 'Indoor LED display' },
  { value: 'scrolling_board', label: 'Scrolling LED board' },
  { value: 'digital_notice', label: 'Digital notice display' },
];

export const CONNECTION_TYPES = [
  { value: 'simulated', label: 'Simulated (browser)' },
  { value: 'lan', label: 'LAN (Ethernet)' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'usb', label: 'USB (file transfer)' },
  { value: 'rs485', label: 'RS-485 / serial' },
  { value: 'cellular', label: 'Cellular (4G)' },
  { value: 'other', label: 'Other' },
];

export const CONTROLLER_BRANDS = ['simulated', 'unknown', 'novastar', 'colorlight', 'huidu', 'linsn', 'onbon', 'other'];
export const CONTROLLER_PROTOCOLS = ['simulated', 'unknown', 'lan_http', 'lan_tcp', 'vendor_sdk', 'usb_file', 'other'];
export const DISPLAY_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'disabled', label: 'Disabled' },
];

export const DELIVERY_STATES = {
  queued: { label: 'Queued', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  gateway_received: { label: 'Gateway received', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  accepted_by_controller: { label: 'Controller accepted', cls: 'bg-indigo-50 text-indigo-800 ring-indigo-200' },
  display_confirmed: { label: 'Display confirmed', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  unknown: { label: 'Unknown', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
};

export const labelOf = (list, v) => list.find((x) => x.value === v)?.label || v;
