import { Maximize2, Wrench, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { displayApi } from '../../api/endpoints.js';
import DisplayEngine from '../../components/led/DisplayEngine.jsx';
import { absoluteMediaUrl, socketUrl } from '../../realtime/socketUrl.js';

/**
 * LIVE SIMULATED DISPLAY PAGE  —  /display/:slug   (e.g. /display/main-gate, /display/cse)
 *
 * Open this full-screen on a TV / monitor / phone to stand in for a campus LED screen.
 *  - Loads the screen's approved, published content over REST, then stays in sync over
 *    Socket.IO (namespace "/display").
 *  - Plays scheduled items when their window opens and drops them when it ends, using the
 *    server clock — even while the network is down.
 *  - Acknowledges every pushed item ({ accepted, rendered }) so the backend can record
 *    "Display confirmed (simulated)". It never claims to be a physical LED.
 *  - Survives interruptions: keeps showing the last content (also cached locally) and
 *    reconnects automatically.
 * Screens with a display key must be opened as /display/<slug>?key=<key>.
 */
const HEARTBEAT_MS = 30000;
const CACHE_PREFIX = 'display-feed:';

function readCache(slug) {
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + slug);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeCache(slug, feed) {
  try {
    window.localStorage.setItem(CACHE_PREFIX + slug, JSON.stringify(feed));
  } catch {
    // storage full or blocked (private mode) — the page still works without it
  }
}

function withAbsoluteMedia(item) {
  return item?.media?.url ? { ...item, media: { ...item.media, url: absoluteMediaUrl(item.media.url) } } : item;
}

/** Wait until an image/video can be shown, so "rendered" in the ack is true. */
function preloadMedia(item, timeoutMs = 8000) {
  const media = item?.media;
  if (!media?.url || (item.contentType !== 'image' && item.contentType !== 'video')) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (ok) => {
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), timeoutMs);
    if (item.contentType === 'image') {
      const img = new Image();
      img.onload = () => done(true);
      img.onerror = () => done(false);
      img.src = media.url;
    } else {
      const v = document.createElement('video');
      v.preload = 'auto';
      v.muted = true;
      v.oncanplay = () => done(true);
      v.onerror = () => done(false);
      v.src = media.url;
    }
  });
}

function useClock(timeZone, offsetMs) {
  const [now, setNow] = useState(() => new Date(Date.now() + offsetMs));
  useEffect(() => {
    const t = setInterval(() => setNow(new Date(Date.now() + offsetMs)), 1000);
    return () => clearInterval(t);
  }, [offsetMs]);
  const fmt = (opts) => {
    try {
      return new Intl.DateTimeFormat('en-IN', { timeZone, ...opts }).format(now);
    } catch {
      return new Intl.DateTimeFormat('en-IN', opts).format(now);
    }
  };
  return {
    time: fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    date: fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  };
}

export default function LiveDisplayPage() {
  const { slug, screenId } = useParams(); // /display/:slug, or legacy /simulator/:screenId
  const ident = slug || screenId;
  const [params] = useSearchParams();
  const key = params.get('key') || undefined;

  const [feed, setFeed] = useState(() => readCache(ident));
  const [fromCache, setFromCache] = useState(() => Boolean(readCache(ident)));
  const [fatal, setFatal] = useState(null);
  const [conn, setConn] = useState('connecting'); // connecting | live | reconnecting | offline
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const socketRef = useRef(null);
  const feedRef = useRef(feed);
  feedRef.current = feed;

  const applyFeed = useCallback(
    (next) => {
      if (!next) return;
      const normalised = { ...next, playlist: (next.playlist || []).map(withAbsoluteMedia) };
      if (normalised.branding?.logoUrl) normalised.branding = { ...normalised.branding, logoUrl: absoluteMediaUrl(normalised.branding.logoUrl) };
      if (next.serverTime) setClockOffsetMs(new Date(next.serverTime).getTime() - Date.now());
      feedRef.current = normalised;
      setFeed(normalised);
      setFromCache(false);
      setFatal(null);
      writeCache(ident, normalised);
    },
    [ident],
  );

  // 1) Initial REST load (also the fallback while the socket is down).
  useEffect(() => {
    const controller = new AbortController();
    displayApi
      .feed(ident, key, { signal: controller.signal })
      .then(({ data }) => applyFeed(data))
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err.status === 404) setFatal('This display was not found, or the display key is missing or wrong.');
        else setConn('offline');
      });
    return () => controller.abort();
  }, [ident, key, applyFeed]);

  // 2) Live connection.
  useEffect(() => {
    const socket = io(`${socketUrl()}/display`, {
      path: '/socket.io',
      auth: { screen: ident, key },
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConn('live'));
    socket.on('disconnect', () => setConn('reconnecting'));
    socket.io.on('reconnect_attempt', () => setConn('reconnecting'));
    socket.on('connect_error', (err) => {
      if (err?.data?.code === 'DISPLAY_NOT_FOUND') {
        setFatal('This display was not found, or the display key is missing or wrong.');
        socket.disconnect(); // a wrong key will not fix itself
        return;
      }
      setConn((c) => (c === 'live' ? 'reconnecting' : 'offline'));
    });

    // Full state (on connect, after removals/expiry/branding changes, scheduled starts).
    socket.on('display:sync', (data) => applyFeed(data));

    // One newly published item: show it, then acknowledge what actually happened.
    socket.on('display:content', async (rawItem, ack) => {
      const item = withAbsoluteMedia(rawItem);
      const prev = feedRef.current;
      const status = prev?.screen?.displayStatus;
      const accepted = Boolean(prev) && (!status || status === 'active');
      const reason = !prev ? 'Display not initialised yet' : accepted ? '' : `Screen is in ${status} mode`;
      if (accepted) {
        // one copy per announcement AND source (manual / a schedule / an emergency), like the server
        const rest = (prev.playlist || []).filter((p) => p.id !== item.id && !(p.announcementId === item.announcementId && (p.sourceKey || 'manual') === (item.sourceKey || 'manual')));
        const next = { ...prev, playlist: [...rest, item] };
        feedRef.current = next;
        setFeed(next);
        writeCache(ident, next);
      }
      const rendered = accepted ? await preloadMedia(item) : false;
      if (typeof ack === 'function') ack({ accepted, rendered, reason, at: new Date().toISOString(), receiver: 'browser-simulator' });
    });

    const hb = setInterval(() => socket.connected && socket.emit('display:heartbeat'), HEARTBEAT_MS);
    return () => {
      clearInterval(hb);
      socket.removeAllListeners();
      socket.io.off('reconnect_attempt');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [ident, key, applyFeed]);

  useEffect(() => {
    document.title = feed?.screen ? `[SIMULATION] ${feed.screen.name}` : 'Campus display (simulation)';
  }, [feed]);

  const timezone = feed?.screen?.timezone || 'Asia/Kolkata';
  const clock = useClock(timezone, clockOffsetMs);
  const items = useMemo(() => feed?.playlist || [], [feed]);
  const enterFullscreen = () => document.documentElement.requestFullscreen?.().catch(() => {});

  if (fatal && !feed) {
    return (
      <div className="flex h-full items-center justify-center bg-black p-6 text-center text-slate-300">
        <div>
          <p className="text-lg font-semibold text-red-400">Display cannot be loaded</p>
          <p className="mt-2 text-sm">{fatal}</p>
        </div>
      </div>
    );
  }
  if (!feed) {
    return (
      <div className="flex h-full items-center justify-center bg-black text-sm text-slate-500">
        {conn === 'offline' ? 'Cannot reach the server — retrying…' : 'Connecting to display feed…'}
      </div>
    );
  }

  const s = feed.screen;
  const portrait = s.orientation === 'portrait';
  const maintenance = s.displayStatus && s.displayStatus !== 'active';
  const idle = (
    <div className="led-dots relative flex h-full w-full flex-col items-center justify-center bg-black text-center font-led" style={{ containerType: 'size' }}>
      {feed.branding?.collegeName && <p className="text-[6cqh] font-bold text-amber-200/90">{feed.branding.collegeName}</p>}
      <p className="text-[14cqh] font-bold text-amber-300">{clock.time}</p>
      <p className="mt-[2cqh] text-[5cqh] text-amber-200/80">{clock.date}</p>
    </div>
  );

  return (
    <div className="display-root group relative flex h-full w-full items-center justify-center bg-black">
      {/* Keep the screen's aspect ratio (letterbox) so the preview matches the real panel shape. */}
      <div
        className="relative max-h-full max-w-full"
        style={{
          aspectRatio: `${s.dimensions?.widthPx || 16} / ${s.dimensions?.heightPx || 9}`,
          width: portrait ? 'auto' : '100%',
          height: portrait ? '100%' : 'auto',
        }}
      >
        {maintenance ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-900 text-center text-slate-300" style={{ containerType: 'size' }}>
            <Wrench className="h-[12cqh] w-[12cqh] text-amber-400" aria-hidden />
            <p className="text-[6cqh] font-semibold">{s.displayStatus === 'maintenance' ? 'Under maintenance' : 'Display disabled'}</p>
          </div>
        ) : (
          <DisplayEngine items={items} dimensions={s.dimensions} logoUrl={feed.branding?.logoUrl} clockOffsetMs={clockOffsetMs} idle={idle} />
        )}
      </div>

      {/* Always-visible marker: a browser simulation is never a physical LED screen. */}
      <div className="pointer-events-none absolute left-2 top-2 rounded bg-violet-600/90 px-2 py-0.5 font-sans text-[11px] font-bold uppercase tracking-wider text-white">
        Simulation · {s.name}
        {s.isDemo ? ' · Demo' : ''}
      </div>

      {conn !== 'live' && (
        <div className="absolute right-2 top-2 flex items-center gap-1 rounded bg-red-600/90 px-2 py-0.5 font-sans text-[11px] font-semibold text-white" role="status">
          <WifiOff className="h-3 w-3" aria-hidden />
          {conn === 'connecting' ? 'Connecting…' : 'Connection lost — showing last content, reconnecting'}
          {fromCache ? ' (cached)' : ''}
        </div>
      )}

      <button
        type="button"
        onClick={enterFullscreen}
        className="absolute bottom-3 right-3 rounded-lg bg-white/10 p-2 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
        aria-label="Enter full screen"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </div>
  );
}
