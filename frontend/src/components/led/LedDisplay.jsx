import { useEffect, useRef } from 'react';
import { FONT_STACKS, TEMPLATE_PRESETS } from '../../display/displayMeta.js';

/**
 * Renders ONE piece of LED content inside a box with the screen's aspect ratio.
 * Sizes are relative to the panel's pixel height (fontSizePx / heightPx), so the same item scales
 * identically on a phone, a laptop or a full-screen TV browser.
 *
 * Supports: scrolling and static text, images, videos, fonts, colours, alignment, templates
 * (header band + preset colours), college logo, dot-matrix look.
 * This is a VISUAL SIMULATION only. It never talks to an LED controller.
 */
export const DEFAULT_SETTINGS = {
  textColor: '#FFD400',
  backgroundColor: '#000000',
  fontSizePx: 48,
  fontWeight: 'bold',
  fontFamily: 'led_mono',
  animation: 'scroll_left',
  scrollSpeed: 5,
  durationSeconds: 30,
  textAlign: 'center',
  transition: 'fade',
  showLogo: false,
  logoPosition: 'left',
  mediaFit: 'contain',
};

function scrollSeconds(text, speed) {
  // Longer text and lower speed → longer pass. speed 1..10
  const base = 6 + (text?.length || 0) * 0.18;
  return Math.max(3, (base * (11 - (Number(speed) || 5))) / 5);
}

/** Merge template preset → defaults → explicit settings (explicit wins). */
export function resolveSettings(item) {
  const preset = TEMPLATE_PRESETS[item?.template] || {};
  const fromPreset = preset.textColor ? { textColor: preset.textColor, backgroundColor: preset.backgroundColor, fontFamily: preset.fontFamily } : {};
  return { ...DEFAULT_SETTINGS, ...fromPreset, ...(item?.displaySettings || {}) };
}

function MediaView({ type, url, fit, title, onReady, onError, muted = true }) {
  const ref = useRef(null);
  useEffect(() => {
    if (type !== 'video' || !ref.current) return;
    ref.current.play?.().catch(() => {}); // autoplay may need muted; we are muted
  }, [type, url]);
  if (!url) {
    return <span className="px-4 text-center text-[8cqh] text-slate-400">Media preview unavailable</span>;
  }
  const cls = `h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`;
  return type === 'image' ? (
    <img src={url} alt={title || 'Announcement image'} className={cls} onLoad={onReady} onError={onError} />
  ) : (
    <video ref={ref} src={url} className={cls} autoPlay muted={muted} loop playsInline onCanPlay={onReady} onError={onError} />
  );
}

export default function LedDisplay({
  item,
  dimensions = { widthPx: 384, heightPx: 96 },
  mediaUrl = null, // overrides item.media.url (e.g. a local blob in the studio)
  logoUrl = null,
  dotMatrix = true,
  fill = false,
  className = '',
  onMediaReady,
  onMediaError,
}) {
  const s = resolveSettings(item);
  const preset = TEMPLATE_PRESETS[item?.template] || {};
  const text = item?.text ?? item?.content?.text ?? '';
  const type = item?.contentType || 'scrolling_text';
  const heightPx = Math.max(8, Number(dimensions?.heightPx) || 96);
  const headerBand = Boolean(preset.label && preset.label !== 'No template' && item?.template !== 'none');
  const bandPct = headerBand ? Math.min(28, Math.max(14, (heightPx < 160 ? 26 : 14))) : 0;
  const relFont = Math.min(90 - bandPct, (Number(s.fontSizePx) / heightPx) * 100);
  const showLogo = Boolean(s.showLogo && logoUrl);
  const url = mediaUrl || item?.media?.url || item?.content?.mediaUrl || null;
  const dotted = dotMatrix && (type === 'scrolling_text' || type === 'static_text');

  const boxStyle = fill
    ? { width: '100%', height: '100%' }
    : { aspectRatio: `${dimensions?.widthPx || 384} / ${heightPx}`, width: '100%' };

  const textStyle = {
    color: s.textColor,
    fontSize: `${relFont}cqh`,
    fontWeight: s.fontWeight,
    fontFamily: FONT_STACKS[s.fontFamily] || FONT_STACKS.led_mono,
    lineHeight: 1.1,
  };

  let body;
  if (type === 'image' || type === 'video') {
    body = (
      <div className="relative flex h-full w-full items-center justify-center">
        <MediaView type={type} url={url} fit={s.mediaFit} title={item?.title} onReady={onMediaReady} onError={onMediaError} />
        {text && (
          <p className="absolute inset-x-0 bottom-0 bg-black/60 px-[2cqh] py-[1cqh] text-center" style={{ ...textStyle, fontSize: `${Math.min(relFont, 12)}cqh` }}>
            {text}
          </p>
        )}
      </div>
    );
  } else if (type === 'scrolling_text') {
    const dir = s.animation === 'scroll_right' ? 'led-marquee-right' : 'led-marquee-left';
    body = (
      <div className="w-full overflow-hidden">
        <span className="led-marquee" style={{ ...textStyle, animation: `${dir} ${scrollSeconds(text, s.scrollSpeed)}s linear infinite` }}>
          {text}
        </span>
      </div>
    );
  } else {
    const anim = s.animation === 'blink' ? 'led-blink 1s step-end infinite' : s.animation === 'fade' ? 'led-fade 3s ease-in-out infinite' : undefined;
    body = (
      <p className="w-full whitespace-pre-line break-words px-[3cqh]" style={{ ...textStyle, textAlign: s.textAlign, animation: anim }}>
        {text}
      </p>
    );
  }

  return (
    <div
      className={`relative flex flex-col overflow-hidden ${dotted ? 'led-dots' : ''} ${className}`}
      style={{ ...boxStyle, backgroundColor: s.backgroundColor, containerType: 'size' }}
    >
      {headerBand && (
        <div
          className="flex shrink-0 items-center justify-between px-[3cqh] font-bold uppercase tracking-wider"
          style={{ height: `${bandPct}%`, backgroundColor: preset.accent, color: s.backgroundColor, fontSize: `${bandPct * 0.55}cqh`, fontFamily: FONT_STACKS.sans }}
        >
          <span className="truncate">{preset.label}</span>
          {item?.isEmergency && <span aria-hidden>⚠</span>}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {showLogo && (
          <img
            src={logoUrl}
            alt="College logo"
            className={`absolute top-1/2 z-10 h-[60%] max-h-[60%] w-auto -translate-y-1/2 object-contain ${s.logoPosition === 'right' ? 'right-[2cqh]' : 'left-[2cqh]'}`}
          />
        )}
        <div className={`flex h-full w-full items-center justify-center ${showLogo ? (s.logoPosition === 'right' ? 'pr-[22%]' : 'pl-[22%]') : ''}`}>{body}</div>
      </div>
    </div>
  );
}
