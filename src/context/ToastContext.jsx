import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (msg, type = 'success', duration = 4500) => {
      if (!msg) return null;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, msg: String(msg), type }]);
      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  const value = useMemo(() => ({ showToast, dismiss }), [showToast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-live="polite"
            style={{
              position: 'fixed',
              top: '20px',
              right: '20px',
              zIndex: 99999,
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              maxWidth: '420px',
              width: 'calc(100vw - 32px)',
              pointerEvents: 'none',
            }}
          >
            {toasts.map((t) => {
              const isErr = t.type === 'error';
              const isWarn = t.type === 'warning';
              const isInfo = t.type === 'info';
              const accent = isErr
                ? '#ef4444'
                : isWarn
                ? '#f59e0b'
                : isInfo
                ? '#3b82f6'
                : '#10b981';
              const Icon = isErr || isWarn ? AlertTriangle : isInfo ? Info : CheckCircle2;

              return (
                <div
                  key={t.id}
                  role="status"
                  style={{
                    pointerEvents: 'auto',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(17, 24, 39, 0.96)',
                    border: `1px solid ${accent}`,
                    boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
                    backdropFilter: 'blur(12px)',
                    color: '#f9fafb',
                    fontSize: '13px',
                    fontWeight: 500,
                    lineHeight: 1.45,
                  }}
                >
                  <Icon size={17} style={{ color: accent, flexShrink: 0, marginTop: '1px' }} />
                  <span style={{ flex: 1, wordBreak: 'break-word' }}>{t.msg}</span>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    aria-label="Dismiss notification"
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '2px',
                      color: '#9ca3af',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
