import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Printer,
  Trash2,
  ChevronUp,
  ChevronDown,
  ArrowUp,
  Brain,
  X,
} from 'lucide-react';
import { useLocale } from '../context/LocaleContext';

/**
 * GBS Enterprise System Feedback Brain
 * Authoritative central command-response monitor across every dashboard & role.
 */
export function emitBrainEvent(payload) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('gbs-brain-event', {
      detail: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString(),
        type: payload?.type || 'info',
        title: payload?.title || 'System Action',
        message: payload?.message || 'Action processed by GBS Core Engine.',
        code: payload?.code || '',
        requestId: payload?.requestId || '',
        endpoint: payload?.endpoint || '',
        method: payload?.method || '',
        status: payload?.status ?? null,
        module: payload?.module || 'SYSTEM',
        role: payload?.role || 'ACTIVE_USER',
      },
    })
  );
}

if (typeof window !== 'undefined') {
  window.gbsBrainNotify = emitBrainEvent;
}

export default function SystemFeedbackBrain({ currentRole, activeModule, dockInline = false }) {
  const { t } = useLocale();
  const [events, setEvents] = useState([
    {
      id: 'boot-brain',
      timestamp: new Date().toLocaleTimeString(),
      type: 'success',
      title: 'System Ready',
      message: 'Connected to hospital records — ready when you are.',
      code: 'SUCCESS',
      requestId: '',
      endpoint: '/api/v1/health',
      method: 'READY',
      status: 200,
      module: activeModule || 'OVERVIEW',
      role: currentRole || 'GUEST',
    },
  ]);
  const [toasts, setToasts] = useState([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const handler = (ev) => {
      const detail = ev?.detail;
      if (!detail) return;
      const enriched = {
        ...detail,
        module: detail.module && detail.module !== 'SYSTEM' ? detail.module : activeModule || 'OVERVIEW',
        role: detail.role && detail.role !== 'ACTIVE_USER' ? detail.role : currentRole || 'GUEST',
      };
      setEvents((prev) => [enriched, ...prev].slice(0, 35));

      const shouldToast =
        enriched.type === 'error' ||
        enriched.type === 'warning' ||
        (enriched.method && enriched.method !== 'GET') ||
        enriched.forceToast;

      if (shouldToast) {
        setToasts((prev) => [enriched, ...prev].slice(0, 3));
        setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== enriched.id));
        }, 5200);
      }
    };

    window.addEventListener('gbs-brain-event', handler);
    return () => window.removeEventListener('gbs-brain-event', handler);
  }, [activeModule, currentRole]);

  const latest = events[0];

  const getColors = (type) => {
    if (type === 'success') return { border: 'rgba(52,211,153,0.75)', bg: 'rgba(67,6,10,0.96)', text: '#6ee7b7', Icon: CheckCircle2 };
    if (type === 'warning') return { border: 'rgba(231,207,136,0.82)', bg: 'rgba(67,6,10,0.96)', text: '#FCD34D', Icon: AlertTriangle };
    if (type === 'error') return { border: 'rgba(252,165,165,0.82)', bg: 'rgba(67,6,10,0.96)', text: '#FCA5A5', Icon: XCircle };
    return { border: 'rgba(217,138,22,0.78)', bg: 'rgba(67,6,10,0.96)', text: '#E7CF88', Icon: Activity };
  };

  const handleCopyText = async (txt, label) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
      }
      emitBrainEvent({
        type: 'success',
        method: 'CLIPBOARD',
        title: `Copied ${label}`,
        message: `Copied to clipboard: ${String(txt).slice(0, 90)}`,
        module: activeModule,
        role: currentRole,
        forceToast: true,
      });
    } catch (err) {
      emitBrainEvent({
        type: 'warning',
        method: 'CLIPBOARD',
        title: 'Clipboard Copy Notice',
        message: err?.message || 'Clipboard permission denied in this browser frame.',
        module: activeModule,
        role: currentRole,
        forceToast: true,
      });
    }
  };

  return (
    <>
      {/* Live Toast Feedback Stack */}
      <div
        className="no-print"
        style={{
          position: 'fixed',
          top: '76px',
          right: '16px',
          zIndex: 9998,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          maxWidth: '390px',
          width: 'calc(100vw - 32px)',
          pointerEvents: 'none',
        }}
      >
        {toasts.map((toast) => {
          const { border, bg, text, Icon } = getColors(toast.type);
          return (
            <div
              key={toast.id}
              style={{
                pointerEvents: 'auto',
                background: bg,
                border: `1px solid ${border}`,
                borderRadius: '10px',
                padding: '10px 12px',
                boxShadow: '0 10px 26px rgba(0,0,0,0.75)',
                backdropFilter: 'blur(8px)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
              }}
            >
              <Icon size={18} style={{ color: text, flexShrink: 0, marginTop: '2px' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fff', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span>{toast.title}</span>
                  <span style={{ fontSize: '0.7rem', color: text }}>{toast.type === 'error' ? 'Needs Attention' : toast.type === 'warning' ? 'Notice' : 'Done'}</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#f5f5f4', marginTop: '3px', wordBreak: 'break-word' }}>
                  {toast.message}
                </div>
                <div style={{ fontSize: '0.68rem', color: '#d6d3d1', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  <span>{toast.role?.replace(/_/g, ' ')} • {toast.timestamp}</span>
                  {toast.code && (
                    <span style={{ fontFamily: 'var(--font-mono)', color: text }}>{toast.code}</span>
                  )}
                  {toast.requestId && (
                    <span style={{ fontFamily: 'var(--font-mono)' }}>Ref: {String(toast.requestId).slice(0, 8)}</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                style={{ background: 'none', border: 'none', color: '#e7e5e4', cursor: 'pointer', padding: '2px' }}
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Persistent Collapsible System Brain Command & Feedback Bar */}
      <div
        className="gbs-brain-bar no-print"
        style={
          dockInline
            ? {
                position: 'relative',
                width: '100%',
                maxWidth: '1560px',
                margin: '10px auto 14px',
                padding: '0 22px',
                zIndex: 30,
              }
            : {
                position: 'fixed',
                bottom: '8px',
                right: '14px',
                left: '14px',
                maxWidth: '1560px',
                margin: '0 auto',
                zIndex: 9990,
                pointerEvents: 'none',
              }
        }
      >
        {expanded && (
          <div
            className="glass-panel header-3d-panel"
            style={{
              marginBottom: '8px',
              padding: '12px 14px',
              maxHeight: '290px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              pointerEvents: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid rgba(243,217,126,0.35)', paddingBottom: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Brain size={17} style={{ color: '#fde68a' }} />
                <span className="header-3d-gold" style={{ fontSize: '0.92rem' }}>
                  GBS CENTRAL FEEDBACK BRAIN • LIVE RESPONSE LEDGER ({events.length})
                </span>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handleCopyText(window.location.href, 'System URL')}
                  className="btn-outline-gold"
                  style={{ fontSize: '0.72rem', padding: '4px 9px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <Copy size={12} /> Copy URL
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    emitBrainEvent({ type: 'info', method: 'SCROLL', title: 'Scrolled to Top', message: `Returned to top of ${activeModule} dashboard.`, forceToast: false });
                  }}
                  className="btn-outline-gold"
                  style={{ fontSize: '0.72rem', padding: '4px 9px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <ArrowUp size={12} /> Top
                </button>
                <button
                  type="button"
                  onClick={() => {
                    emitBrainEvent({ type: 'info', method: 'PRINT', title: 'Print Dialog Triggered', message: `Preparing ${activeModule} view in Times New Roman print format.`, forceToast: true });
                    window.print();
                  }}
                  className="btn-outline-gold"
                  style={{ fontSize: '0.72rem', padding: '4px 9px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <Printer size={12} /> Print View
                </button>
                <button
                  type="button"
                  onClick={() => setEvents([])}
                  className="btn-outline-gold"
                  style={{ fontSize: '0.72rem', padding: '4px 9px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <Trash2 size={12} /> Clear Log
                </button>
              </div>
            </div>

            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '5px', paddingRight: '4px' }}>
              {events.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '12px', textAlign: 'center' }}>
                  {t('detail.noRecords', 'No records available')}
                </div>
              ) : (
                events.map((ev) => {
                  const { text } = getColors(ev.type);
                  return (
                    <div
                      key={ev.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        background: 'rgba(67,6,10,0.92)',
                        border: '1px solid rgba(217,138,22,0.32)',
                        fontSize: '0.76rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '220px', flexWrap: 'wrap' }}>
                        <span style={{ color: text, fontWeight: 800 }}>[{ev.method || ev.type.toUpperCase()}]</span>
                        {ev.code && (
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(255,255,255,0.08)', color: text }}>
                            {ev.code}
                          </span>
                        )}
                        <span style={{ color: '#fff', fontWeight: 700 }}>{ev.title}:</span>
                        <span style={{ color: '#e7e2d8' }}>{ev.message}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-gold)', fontSize: '0.7rem' }}>
                        {ev.requestId && (
                          <span style={{ fontFamily: 'var(--font-mono)', color: '#d6d3d1' }}>#{String(ev.requestId).slice(0, 8)}</span>
                        )}
                        <span>{ev.role}</span>
                        <span>•</span>
                        <span>{ev.module}</span>
                        <span>•</span>
                        <span>{ev.timestamp}</span>
                        <button
                          type="button"
                          aria-label="Copy response entry"
                          onClick={() => handleCopyText(`${ev.title} [${ev.code || 'INFO'}]${ev.requestId ? ` (${ev.requestId})` : ''} - ${ev.message}`, 'Response Entry')}
                          style={{ background: 'none', border: 'none', color: '#fde68a', cursor: 'pointer' }}
                        >
                          <Copy size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Compact Status Strip */}
        <div
          onClick={() => setExpanded((v) => !v)}
          style={{
            cursor: 'pointer',
            pointerEvents: 'auto',
            background: 'linear-gradient(90deg, #6E0D14 0%, #4D060B 50%, #6E0D14 100%)',
            border: '1.5px solid #D98A16',
            borderRadius: '8px',
            padding: '5px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '6px 12px',
            boxShadow: '0 6px 20px rgba(77,6,11,0.42)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '180px', flex: '1 1 240px', overflow: 'hidden' }}>
            <Brain size={15} style={{ color: '#fde68a', flexShrink: 0 }} />
            <span style={{ color: '#fde68a', fontWeight: 700, fontSize: '0.74rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
              LIVE STATUS:
            </span>
            <span style={{ color: '#fff', fontSize: '0.76rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
              {latest ? `${latest.title} — ${latest.message}` : 'Everything is connected and ready.'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 10px', flexShrink: 0, fontSize: '0.72rem', color: '#e7e2d8' }}>
            <span>Account: <strong style={{ color: '#fde68a' }}>{(currentRole || 'GUEST').replace(/_/g, ' ')}</strong></span>
            <span>Area: <strong style={{ color: '#fde68a' }}>{(activeModule || 'HOME').replace(/_/g, ' ')}</strong></span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fde68a', fontWeight: 700, whiteSpace: 'nowrap' }}>
              {expanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              {expanded ? 'Hide Activity' : 'Activity Log'}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

