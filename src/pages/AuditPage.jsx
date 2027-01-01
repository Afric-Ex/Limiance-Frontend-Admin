import React, { useState, useEffect, useRef, useMemo } from 'react';
import { api } from '../api/client';
import './AuditPage.css';
import { Shimmer } from '../components/Shimmer';
import CopyButton from '../components/CopyButton';
import { exportToCsv } from '../utils/adminHelpers';
import { Download } from 'lucide-react';

const TARGET_TYPES = ['All', 'admin_operator', 'kyc_submission', 'withdrawal_approval', 'SYSTEM', 'USER', 'CONFIG'];
const ERROR_SEVERITIES = ['All', 'critical', 'error'];
const ERROR_SERVICES = ['All', 'gateway', 'trading', 'matching-engine', 'data-manager', 'wallet', 'ums', 'notification'];
const JAEGER_UI_URL = import.meta.env.VITE_JAEGER_URL || 'http://206.189.82.103:16686';

export default function AuditPage() {
  const [activeTab, setActiveTab] = useState('audit'); // 'audit' | 'errors'
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [filters, setFilters] = useState({ target_type: 'All', actor: '', action: '' });
  const [liveFilters, setLiveFilters] = useState({ target_type: 'All', actor: '', action: '' });

  const [errEvents, setErrEvents] = useState([]);
  const [errLoading, setErrLoading] = useState(false);
  const [errPage, setErrPage] = useState(1);
  const [errTotal, setErrTotal] = useState(0);
  const [errFilters, setErrFilters] = useState({ service: 'All', severity: 'All', search: '' });
  const [liveErrFilters, setLiveErrFilters] = useState({ service: 'All', severity: 'All', search: '' });
  const debounceRef = useRef(null);

  const fetchAuditLogs = async (f, page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (f.target_type && f.target_type !== 'All') params.set('target_type', f.target_type);
      if (f.actor && f.actor.trim()) params.set('actor', f.actor.trim());
      if (f.action && f.action.trim()) params.set('action', f.action.trim());

      const res = await api(`/api/audit-logs?${params.toString()}`);
      setEvents(res.data || []);
      setTotalRecords(res.totalRecords || 0);
      setCurrentPage(res.currentPage || 1);
    } catch (err) {
      console.error('Failed to load audit logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'audit') {
      fetchAuditLogs(filters, currentPage);
    }
  }, [activeTab, filters, currentPage]);

  const fetchSystemErrors = async (f, page = 1) => {
    setErrLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (f.service && f.service !== 'All') params.set('service', f.service);
      if (f.severity && f.severity !== 'All') params.set('severity', f.severity);
      if (f.search && f.search.trim()) params.set('search', f.search.trim());
      const res = await api(`/api/system-errors?${params.toString()}`);
      setErrEvents(res.data || []);
      setErrTotal(res.totalRecords || 0);
      setErrPage(res.currentPage || 1);
    } catch (err) {
      console.error('Failed to load system errors', err);
    } finally {
      setErrLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'errors') {
      fetchSystemErrors(errFilters, errPage);
    }
  }, [activeTab, errFilters, errPage]);

  const handleErrFilterChange = (key, value) => {
    const next = { ...liveErrFilters, [key]: value };
    setLiveErrFilters(next);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setErrFilters(next);
      setErrPage(1);
    }, 400);
  };

  const handleFilterChange = (key, value) => {
    const next = { ...liveFilters, [key]: value };
    setLiveFilters(next);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setFilters(next);
      setCurrentPage(1);
    }, 400);
  };

  const handleCategoryClick = (type) => {
    const next = { ...liveFilters, target_type: type };
    setLiveFilters(next);
    setFilters(next);
    setCurrentPage(1);
  };

  const toggle = (id) => setExpandedId((prev) => (prev === id ? null : id));

  const actionColor = (action = '') => {
    const a = action.toLowerCase();
    if (a.includes('reject') || a.includes('halt') || a.includes('suspend') || a.includes('freeze') || a.includes('deactivate')) {
      return 'var(--danger-text)';
    }
    if (a.includes('approve') || a.includes('resume') || a.includes('create') || a.includes('unfreeze') || a.includes('enable')) {
      return 'var(--success-text)';
    }
    return 'var(--accent-blue)';
  };

  const errKpis = useMemo(() => {
    let critical = 0;
    let fiveXx = 0;
    let latencySum = 0;
    errEvents.forEach((ev) => {
      if (ev.severity === 'critical') critical += 1;
      if (Number(ev.status_code) >= 500) fiveXx += 1;
      latencySum += Number(ev.latency_ms) || 0;
    });
    return {
      critical,
      fiveXx,
      avgLatency: errEvents.length > 0 ? Math.round(latencySum / errEvents.length) : 0,
    };
  }, [errEvents]);

  const handleExportAudit = () => {
    if (activeTab === 'audit') {
      exportToCsv(
        `limiance-audit-logs-p${currentPage}.csv`,
        ['Event ID', 'Action', 'Actor', 'Target Type', 'Target ID', 'IP Address', 'Details', 'Created At'],
        events.map((e) => [e.id, e.action, e.actor, e.target_type, e.target_id || '', e.ip_address || '', e.details || '', e.created_at || ''])
      );
    } else {
      exportToCsv(
        `limiance-system-errors-p${errPage}.csv`,
        ['ID', 'Service', 'Severity', 'Status', 'Method', 'Path', 'User ID', 'Latency (ms)', 'Trace ID', 'Error', 'Created At'],
        errEvents.map((e) => [e.id, e.service, e.severity, e.status_code, e.method, e.path, e.user_id || '', e.latency_ms || 0, e.trace_id || '', e.error || e.message || '', e.created_at || ''])
      );
    }
  };

  const totalPages = Math.ceil(totalRecords / 20) || 1;
  const errTotalPages = Math.ceil(errTotal / 20) || 1;

  return (
    <div className="al-page">
      <div className="al-header">
        <div>
          <h1 className="al-title">
            {activeTab === 'audit' ? 'Immutable Admin Audit Log' : 'System Errors & Failures'}
          </h1>
          <p className="al-subtitle">
            {activeTab === 'audit'
              ? 'Cryptographically signed and tamper-evident audit record of every administrative action on the Limiance platform.'
              : 'Real-time centralized capture of every 4xx/5xx API and system failure across services, with trace_id and request_id.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`al-pill ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => setActiveTab('audit')}
          >
            Admin Audit Log
          </button>
          <button
            type="button"
            className={`al-pill ${activeTab === 'errors' ? 'active' : ''}`}
            onClick={() => setActiveTab('errors')}
          >
            System Errors &amp; Failures
          </button>
          <button
            type="button"
            className="al-pill"
            onClick={handleExportAudit}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <Download size={12} /> Export CSV
          </button>
          <div className="al-record-count">
            {activeTab === 'audit' ? `${totalRecords} Total Recorded Events` : `${errTotal} Recorded Failures`}
          </div>
        </div>
      </div>

      {activeTab === 'errors' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '14px' }}>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Total Failures</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>{errTotal}</div>
            </div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Critical (Page)</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: errKpis.critical > 0 ? 'var(--danger-text)' : 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>{errKpis.critical}</div>
            </div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>5xx Server Errors (Page)</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: errKpis.fiveXx > 0 ? 'var(--warning-text)' : 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>{errKpis.fiveXx}</div>
            </div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px 16px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Avg Error Latency</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>{errKpis.avgLatency}ms</div>
            </div>
          </div>
          <div className="al-filter-bar">
            <div className="al-filter-group">
              <label>Service</label>
              <div className="al-category-pills">
                {ERROR_SERVICES.map((svc) => (
                  <button
                    key={svc}
                    className={`al-pill ${liveErrFilters.service === svc ? 'active' : ''}`}
                    onClick={() => {
                      const next = { ...liveErrFilters, service: svc };
                      setLiveErrFilters(next);
                      setErrFilters(next);
                      setErrPage(1);
                    }}
                  >
                    {svc}
                  </button>
                ))}
              </div>
            </div>
            <div className="al-filter-group">
              <label>Severity</label>
              <div className="al-category-pills">
                {ERROR_SEVERITIES.map((sev) => (
                  <button
                    key={sev}
                    className={`al-pill ${liveErrFilters.severity === sev ? 'active' : ''}`}
                    onClick={() => {
                      const next = { ...liveErrFilters, severity: sev };
                      setLiveErrFilters(next);
                      setErrFilters(next);
                      setErrPage(1);
                    }}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>
            <div className="al-filter-inputs">
              <div className="al-filter-field" style={{ flex: 1 }}>
                <label>Search (path, user ID, trace ID, error)</label>
                <input
                  type="text"
                  className="al-input"
                  value={liveErrFilters.search}
                  onChange={(e) => handleErrFilterChange('search', e.target.value)}
                  placeholder="e.g. /api/v1/launchpad, trace_id, 500..."
                />
              </div>
              <div className="al-filter-field" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="al-pill"
                  onClick={() => fetchSystemErrors(errFilters, errPage)}
                >
                  Refresh
                </button>
              </div>
            </div>
          </div>

          <div className="al-event-list">
            {errLoading ? (
              <div className="al-empty">Loading system errors…</div>
            ) : errEvents.length === 0 ? (
              <div className="al-empty">No system errors recorded for the selected filters.</div>
            ) : (
              errEvents.map((ev) => (
                <div key={ev.id} className="al-event-card">
                  <div className="al-event-main" onClick={() => toggle(ev.id)}>
                    <div className="al-event-left">
                      <div
                        className="al-action-dot"
                        style={{ background: ev.severity === 'critical' ? 'var(--danger-text)' : 'var(--warning-text, #f59e0b)' }}
                      />
                      <div>
                        <div
                          className="al-event-action"
                          style={{ color: ev.severity === 'critical' ? 'var(--danger-text)' : 'var(--warning-text, #f59e0b)' }}
                        >
                          [{ev.status_code}] {ev.method} {ev.path}
                        </div>
                        <div className="al-event-meta">
                          <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{ev.service}</span>
                          <span className="al-sep">·</span>
                          <span>User: {ev.user_id || 'anonymous'}</span>
                          <span className="al-sep">·</span>
                          <span>{ev.latency_ms}ms</span>
                          {ev.trace_id && (
                            <>
                              <span className="al-sep">·</span>
                              <span style={{ fontFamily: 'monospace' }}>trace: {ev.trace_id.slice(0, 12)}…</span>
                            </>
                          )}
                        </div>
                        {(ev.error || ev.message) && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                            {ev.error || ev.message}
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>
                      {ev.created_at ? new Date(ev.created_at).toLocaleString() : ''}
                    </div>
                  </div>
                  {expandedId === ev.id && (
                    <div style={{ padding: '12px 18px', borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: '0.78rem', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'var(--text-secondary)' }}>
                      {ev.trace_id && (
                        <div style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <a
                            href={`${JAEGER_UI_URL}/trace/${ev.trace_id}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: 'var(--accent-blue)', textDecoration: 'underline', fontFamily: 'inherit' }}
                          >
                            Open Trace in Jaeger ({ev.trace_id})
                          </a>
                          <CopyButton text={ev.trace_id} size={12} title="Copy Trace ID" />
                        </div>
                      )}
                      {`trace_id: ${ev.trace_id || '—'}\nrequest_id: ${ev.request_id || '—'}\nraw_body: ${ev.raw_body || '—'}`}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {errTotalPages > 1 && (
            <div className="al-pagination">
              <button
                className="al-page-btn"
                disabled={errPage <= 1}
                onClick={() => setErrPage((p) => p - 1)}
              >
                Previous
              </button>
              <span className="al-page-status">
                Page {errPage} of {errTotalPages}
              </span>
              <button
                className="al-page-btn"
                disabled={errPage >= errTotalPages}
                onClick={() => setErrPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <>

      {/* Filter bar */}
      <div className="al-filter-bar">
        <div className="al-filter-group">
          <label>Target Category</label>
          <div className="al-category-pills">
            {TARGET_TYPES.map((type) => (
              <button
                key={type}
                className={`al-pill ${liveFilters.target_type === type ? 'active' : ''}`}
                onClick={() => handleCategoryClick(type)}
              >
                {type}
              </button>
            ))}
          </div>
        </div>
        <div className="al-filter-inputs">
          <div className="al-filter-field">
            <label>Actor / Operator</label>
            <input
              type="text"
              className="al-input"
              value={liveFilters.actor}
              onChange={(e) => handleFilterChange('actor', e.target.value)}
              placeholder="e.g. admin@..."
            />
          </div>
          <div className="al-filter-field">
            <label>Action Query</label>
            <input
              type="text"
              className="al-input"
              value={liveFilters.action}
              onChange={(e) => handleFilterChange('action', e.target.value)}
              placeholder="e.g. approve, halt..."
            />
          </div>
        </div>
      </div>

      {/* Event list */}
      <div className="al-event-list">
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="al-event-card"
                style={{ padding: '16px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', width: '60%' }}>
                  <Shimmer width="8px" height="8px" borderRadius="50%" />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
                    <Shimmer width="140px" height="14px" />
                    <Shimmer width="240px" height="11px" />
                  </div>
                </div>
                <Shimmer width="100px" height="12px" />
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="al-empty">No audit events match the selected filters.</div>
        ) : (
          events.map((event) => (
            <div key={event.id} className="al-event-card">
              <div className="al-event-main" onClick={() => toggle(event.id)}>
                <div className="al-event-left">
                  <div className="al-action-dot" style={{ background: actionColor(event.action) }} />
                  <div>
                    <div className="al-event-action" style={{ color: actionColor(event.action) }}>
                      {event.action}
                    </div>
                    <div className="al-event-meta">
                      <span style={{ fontWeight: '500', color: 'var(--text-primary)' }}>{event.actor}</span>
                      <span className="al-sep">·</span>
                      <span className="al-resource-type">{event.target_type}</span>
                      <span className="al-sep">·</span>
                      <span className="al-resource-id" style={{ fontFamily: 'monospace' }}>
                        {event.target_id || '—'}
                      </span>
                      {event.ip_address && (
                        <>
                          <span className="al-sep">·</span>
                          <span className="al-ip" style={{ fontFamily: 'monospace', opacity: 0.85 }}>
                            IP: {event.ip_address}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="al-event-right">
                  <span className="al-timestamp">
                    {event.created_at ? new Date(event.created_at).toLocaleString() : '—'}
                  </span>
                  <svg
                    className={`al-chevron ${expandedId === event.id ? 'open' : ''}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    width="16"
                    height="16"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </div>
              </div>

              {expandedId === event.id && (
                <div className="al-event-expanded">
                  <div className="al-note">
                    <span className="al-note-label">Event Details:</span> {event.details || 'No additional payload notes'}
                  </div>
                  <div className="al-expanded-meta" style={{ marginTop: '12px' }}>
                    <span>
                      <strong>Event ID:</strong> {event.id}
                    </span>
                    <span>
                      <strong>Target Type:</strong> {event.target_type}
                    </span>
                    <span>
                      <strong>Target ID:</strong> {event.target_id}
                    </span>
                    <span>
                      <strong>IP Address:</strong> {event.ip_address || '—'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="al-pagination">
          <button
            className="al-page-btn"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
          >
            Previous
          </button>
          <span className="al-page-status">
            Page {currentPage} of {totalPages}
          </span>
          <button
            className="al-page-btn"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
      </>
      )}
    </div>
  );
}
