import { CheckCircle2, X, XCircle } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ToastContext } from './ToastContext.js';

/** App-wide success/error notifications. Sits above the mobile bottom nav. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (type, message, ms = 4000) => {
      idRef.current += 1;
      const id = idRef.current;
      setToasts((t) => [...t.slice(-2), { id, type, message }]);
      setTimeout(() => dismiss(id), ms);
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({ success: (m) => push('success', m), error: (m) => push('error', m, 6000) }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end">
        {toasts.map((t) => {
          const ok = t.type === 'success';
          const Icon = ok ? CheckCircle2 : XCircle;
          return (
            <div
              key={t.id}
              role={ok ? 'status' : 'alert'}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm shadow-lg ring-1 ${
                ok ? 'bg-emerald-600 text-white ring-emerald-700' : 'bg-red-600 text-white ring-red-700'
              }`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p className="flex-1">{t.message}</p>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="opacity-80 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
