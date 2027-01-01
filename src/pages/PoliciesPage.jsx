import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import AuditReasonModal from '../components/AuditReasonModal';
import './PoliciesPage.css';

const SUBSYSTEMS = [
  {
    id: 'withdrawals',
    name: 'Withdrawals Gateway',
    scope: 'Wallet Service · Outbound Broadcasts & Queue',
    impact: 'Suspends all outbound crypto broadcasts and withdrawal queue execution; queued requests remain pending.',
    haltedKey: 'withdrawals_halted',
    haltLabel: 'Emergency Halt Outbound Withdrawals',
    resumeLabel: 'Resume Outbound Withdrawals',
    haltedBadge: 'HALTED',
    activeBadge: 'ACTIVE',
  },
  {
    id: 'deposits',
    name: 'Deposits Ingestion',
    scope: 'Chain Indexer · Auto-Credit Pipeline',
    impact: 'Pauses deposit indexing and automatic balance crediting; incoming transfers hold in pending review.',
    haltedKey: 'deposits_halted',
    haltLabel: 'Emergency Halt Inbound Deposits',
    resumeLabel: 'Resume Inbound Deposits',
    haltedBadge: 'HALTED',
    activeBadge: 'ACTIVE',
  },
  {
    id: 'cancel_only',
    name: 'Cancel-Only Order Mode',
    scope: 'Matching Engine · Order Entry Gate',
    impact: 'Rejects all new limit/market/conditional order placements while allowing users to cancel resting orders.',
    haltedKey: 'cancel_only',
    haltLabel: 'Enable Cancel-Only Order Mode',
    resumeLabel: 'Restore Standard Order Entry',
    haltedBadge: 'CANCEL-ONLY',
    activeBadge: 'STANDARD',
  },
];

const MARKETS = [
  { id: 'spot', title: 'Spot Market', desc: 'Orderbook matching, limit/market/stop/OCO spot execution.' },
  { id: 'margin', title: 'Margin Market', desc: 'Cross & isolated margin orders, auto-borrow, and repayments.' },
  { id: 'futures', title: 'Futures Market', desc: 'Perpetual contracts, leverage orders, and position updates.' },
];

const EMERGENCY_AUDIT_ACTIONS = new Set([
  'SET_KILL_SWITCH',
  'HALT_MARKET',
  'HALT_SYMBOL',
  'TRADING_HALT',
  'TRADING_RESUME',
]);

export default function PoliciesPage() {
  const [emergencyStatus, setEmergencyStatus] = useState(null);
  const [circuitBreaker, setCircuitBreaker] = useState(null);
  const [pairs, setPairs] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // Symbol controls
  const [selectedPair, setSelectedPair] = useState('');
  const [symbolSearch, setSymbolSearch] = useState('');

  // Modal audit state
  const [auditAction, setAuditAction] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [emRes, cbRes, pairsRes, auditRes] = await Promise.allSettled([
        api('/api/emergency/status'),
        api('/api/system/trading-status'),
        api('/api/pairs'),
        api('/api/audit-logs?limit=25'),
      ]);

      if (emRes.status === 'fulfilled') {
        setEmergencyStatus(emRes.value);
      } else {
        setError(emRes.reason?.message || 'Failed to load emergency status');
      }

      if (cbRes.status === 'fulfilled') {
        setCircuitBreaker(cbRes.value?.data || cbRes.value);
      }

      if (pairsRes.status === 'fulfilled') {
        const rawPairs = Array.isArray(pairsRes.value?.pairs)
          ? pairsRes.value.pairs
          : Array.isArray(pairsRes.value?.data)
            ? pairsRes.value.data
            : Array.isArray(pairsRes.value)
              ? pairsRes.value
              : [];
        const normalized = rawPairs
          .map((p) => {
            if (p.symbol) return String(p.symbol).toUpperCase();
            if (p.base && p.quote) return `${String(p.base).toUpperCase()}/${String(p.quote).toUpperCase()}`;
            return '';
          })
          .filter(Boolean);
        setPairs(Array.from(new Set(normalized)).sort());
      }

      if (auditRes.status === 'fulfilled') {
        const logs = auditRes.value?.logs || auditRes.value?.data || [];
        const filtered = Array.isArray(logs)
          ? logs.filter((l) => EMERGENCY_AUDIT_ACTIONS.has(String(l.action || '').toUpperCase())).slice(0, 12)
          : [];
        setAuditLogs(filtered);
      }

      setLastSyncedAt(new Date());
    } catch (err) {
      setError(err.message || 'Failed to fetch emergency controls');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus(false);
  }, [fetchStatus]);

  const openAuditModal = (action) => {
    setAuditAction(action);
    setIsModalOpen(true);
  };

  const handleConfirmAudit = async (reason) => {
    setIsModalOpen(false);
    if (!auditAction) return;

    const { kind, targetType, targetId, halt, symbol, market } = auditAction;
    try {
      if (kind === 'circuit_breaker') {
        if (halt) {
          await api('/api/system/trading-halt', { method: 'POST', body: JSON.stringify({ reason }) });
          showToast('Global Trading Circuit Breaker ACTIVATED.');
        } else {
          await api('/api/system/trading-resume', { method: 'POST' });
          showToast('Global Trading Resumed.');
        }
      } else if (kind === 'kill_switch') {
        await api('/api/emergency/kill-switch', {
          method: 'POST',
          body: JSON.stringify({ target_type: targetType, target_id: targetId, halt, reason }),
        });
        showToast(`Kill-switch for ${targetId} set to ${halt ? 'HALTED' : 'ACTIVE'}.`);
      } else if (kind === 'halt_market') {
        await api('/api/emergency/halt-market', {
          method: 'POST',
          body: JSON.stringify({ market, halt, reason }),
        });
        showToast(`${market.toUpperCase()} market set to ${halt ? 'HALTED' : 'RESUMED'}.`);
      } else if (kind === 'halt_symbol') {
        await api('/api/emergency/halt-symbol', {
          method: 'POST',
          body: JSON.stringify({ symbol, halt, reason }),
        });
        showToast(`Symbol ${symbol} set to ${halt ? 'HALTED' : 'RESUMED'}.`);
        setSelectedPair('');
      }
      await fetchStatus(true);
    } catch (err) {
      showToast(err.message || 'Action failed', 'error');
    } finally {
      setAuditAction(null);
    }
  };

  const haltedMarkets = (emergencyStatus?.halted_markets || []).map((m) => String(m).toLowerCase());
  const haltedSymbols = (emergencyStatus?.halted_symbols || []).map((s) => String(s).toUpperCase().replace('-', '/'));
  const activeSwitches = Array.isArray(emergencyStatus?.active_switches) ? emergencyStatus.active_switches : [];
  const findSwitchMeta = (targetType, targetId) => {
    const normId = String(targetId).toLowerCase().replace('/', '-');
    return activeSwitches.find(
      (sw) =>
        String(sw.target_type || '').toLowerCase() === String(targetType).toLowerCase() &&
        String(sw.target_id || '').toLowerCase().replace('/', '-') === normId
    );
  };
  const isGlobalHalted = Boolean(
    circuitBreaker?.halted ?? circuitBreaker?.is_halted ?? emergencyStatus?.trading_halted
  );
  const isMarketHalted = (m) => haltedMarkets.includes(String(m).toLowerCase());
  const isSymbolHalted = (sym) => {
    const norm = String(sym).toUpperCase().replace('-', '/');
    return haltedSymbols.includes(norm);
  };

  const activeSubHalts = SUBSYSTEMS.filter((s) => Boolean(emergencyStatus?.[s.haltedKey])).length;
  const totalActiveIncidents =
    (isGlobalHalted ? 1 : 0) + activeSubHalts + haltedMarkets.length + haltedSymbols.length;
  const exchangePosture = isGlobalHalted
    ? 'GLOBAL HALT'
    : totalActiveIncidents > 0
      ? 'DEGRADED / PARTIAL HALT'
      : 'NORMAL OPERATIONS';

  const allKnownPairs = Array.from(new Set([...pairs, ...haltedSymbols])).sort();
  const filteredPairs = allKnownPairs.filter((p) =>
    !symbolSearch.trim() ? true : p.includes(symbolSearch.trim().toUpperCase())
  );

  if (loading && !emergencyStatus) {
    return <div style={{ padding: '2rem', color: 'var(--text-primary)' }}>Loading emergency controls & circuit breakers...</div>;
  }

  return (
    <div className="policies-page">
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: '8px',
            background: toast.type === 'error' ? 'var(--danger-solid)' : 'var(--success-solid)',
            color: '#fff',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {toast.msg}
        </div>
      )}

      <div className="policies-header">
        <div>
          <h2 className="page-title">Platform Emergency Controls &amp; Circuit Breakers</h2>
          <p className="page-subtitle">
            Real-time Redis &amp; matching-engine kill-switches. Every state change requires an audit reason and is logged immutably.
          </p>
        </div>
        <div className="header-actions">
          {lastSyncedAt && <span className="sync-meta">Synced {lastSyncedAt.toLocaleTimeString()}</span>}
          <button type="button" className="refresh-btn" onClick={() => fetchStatus(true)}>
            Refresh State
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {/* Incident Posture Summary Strip */}
      <div className="status-strip">
        <div className="status-kpi">
          <span className="status-kpi-label">Exchange Posture</span>
          <div className="status-kpi-value">
            <span className={`status-pill ${isGlobalHalted ? 'danger' : totalActiveIncidents > 0 ? 'warn' : 'ok'}`}>
              {exchangePosture}
            </span>
          </div>
          <span className="status-kpi-sub">
            {totalActiveIncidents === 0 ? 'Zero active circuit breakers' : `${totalActiveIncidents} active control(s) engaged`}
          </span>
        </div>

        <div className="status-kpi">
          <span className="status-kpi-label">Subsystems Halted</span>
          <div className="status-kpi-value">{activeSubHalts} / {SUBSYSTEMS.length}</div>
          <span className="status-kpi-sub">Withdrawals · Deposits · Cancel-Only</span>
        </div>

        <div className="status-kpi">
          <span className="status-kpi-label">Markets Halted</span>
          <div className="status-kpi-value">{haltedMarkets.length} / {MARKETS.length}</div>
          <span className="status-kpi-sub">
            {haltedMarkets.length > 0 ? haltedMarkets.map((m) => m.toUpperCase()).join(', ') : 'Spot, Margin, Futures online'}
          </span>
        </div>

        <div className="status-kpi">
          <span className="status-kpi-label">Halted Trading Pairs</span>
          <div className="status-kpi-value">{haltedSymbols.length}</div>
          <span className="status-kpi-sub">
            {haltedSymbols.length > 0 ? haltedSymbols.join(', ') : 'All listed pairs active'}
          </span>
        </div>
      </div>

      {/* 1. Global Trading Circuit Breaker */}
      <div
        className="global-breaker-card"
        style={{
          borderLeft: `4px solid ${isGlobalHalted ? 'var(--danger)' : 'var(--success)'}`,
          background: isGlobalHalted ? 'rgba(239, 68, 68, 0.1)' : '#14161e',
        }}
      >
        <div style={{ flex: 1, minWidth: '280px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, color: isGlobalHalted ? 'var(--danger-text)' : '#ffffff', fontSize: '1.15rem' }}>
              Global Trading Circuit Breaker
            </h3>
            <span className={`status-pill ${isGlobalHalted ? 'danger' : 'ok'}`}>
              {isGlobalHalted ? 'HALTED (TRUE)' : 'OPERATIONAL (FALSE)'}
            </span>
          </div>
          <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            {isGlobalHalted
              ? `Halted by ${circuitBreaker?.halted_by || 'Risk Admin'}: "${circuitBreaker?.reason || 'No reason recorded'}" (${circuitBreaker?.halted_at ? new Date(circuitBreaker.halted_at).toLocaleString() : '—'})`
              : 'All Rust matching engines, gateway order entry routes, and settlement pipelines are operating normally.'}
          </p>
          <div className="blast-tags">
            <span className="blast-tag">Scope: Spot + Margin + Futures</span>
            <span className="blast-tag">Blocks: New Orders &amp; Amendments</span>
            <span className="blast-tag">Propagates: Redis → Rust Engine (&lt;1s)</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            openAuditModal({
              kind: 'circuit_breaker',
              halt: !isGlobalHalted,
              label: isGlobalHalted
                ? 'Resume Global Trading Platform-wide'
                : 'EMERGENCY HALT: Halt Global Trading Platform-wide',
            })
          }
          style={{
            padding: '11px 22px',
            borderRadius: '6px',
            fontWeight: '700',
            border: 'none',
            cursor: 'pointer',
            background: isGlobalHalted ? 'var(--success-solid)' : 'var(--danger-solid)',
            color: '#fff',
          }}
        >
          {isGlobalHalted ? 'GLOBAL HALT: ON — RESUME TRADING' : 'GLOBAL HALT: OFF — HALT TRADING'}
        </button>
      </div>

      {/* 2. Subsystem Kill Switches */}
      <div className="card">
        <div className="section-header">
          <div>
            <h3 className="card-title">Subsystem Kill-Switches</h3>
            <p className="card-desc">
              Isolate degraded custody, indexer, or order-entry subsystems without halting the entire platform.
            </p>
          </div>
        </div>
        <div className="subsystem-grid">
          {SUBSYSTEMS.map((sub) => {
            const halted = Boolean(emergencyStatus?.[sub.haltedKey]);
            const meta = halted ? findSwitchMeta('SERVICE', sub.id) : null;
            return (
              <div key={sub.id} className={`control-card ${halted ? 'halted' : ''}`}>
                <div>
                  <div className="control-card-top">
                    <h4>{sub.name}</h4>
                    <span className={`status-pill ${halted ? 'danger' : 'ok'}`}>
                      {halted ? `${sub.haltedBadge} (TRUE)` : `${sub.activeBadge} (FALSE)`}
                    </span>
                  </div>
                  <p>{sub.impact}</p>
                  {meta?.reason && (
                    <p style={{ marginTop: '0.5rem', color: '#fca5a5', fontSize: '0.75rem' }}>
                      Halted by {meta.halted_by || 'Admin'}: &ldquo;{meta.reason}&rdquo;
                    </p>
                  )}
                </div>
                <div className="control-card-footer">
                  <span>{sub.scope}</span>
                  <button
                    type="button"
                    className={`toggle-btn ${halted ? 'off' : 'on'}`}
                    onClick={() =>
                      openAuditModal({
                        kind: 'kill_switch',
                        targetType: 'SERVICE',
                        targetId: sub.id,
                        halt: !halted,
                        label: halted ? sub.resumeLabel : sub.haltLabel,
                      })
                    }
                  >
                    {halted ? 'ON · Resume' : 'OFF · Halt'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Market Compartment Halts */}
      <div className="card">
        <div className="section-header">
          <div>
            <h3 className="card-title">Segmented Market Halts</h3>
            <p className="card-desc">Halt or resume an entire trading compartment independently.</p>
          </div>
        </div>
        <div className="market-grid">
          {MARKETS.map((m) => {
            const halted = isMarketHalted(m.id);
            const meta = halted ? findSwitchMeta('MARKET', m.id) : null;
            return (
              <div key={m.id} className={`control-card ${halted ? 'halted' : ''}`}>
                <div>
                  <div className="control-card-top">
                    <h4>{m.title}</h4>
                    <span className={`status-pill ${halted ? 'danger' : 'ok'}`}>
                      {halted ? 'HALTED (TRUE)' : 'ONLINE (FALSE)'}
                    </span>
                  </div>
                  <p>{m.desc}</p>
                  {meta?.reason && (
                    <p style={{ marginTop: '0.5rem', color: '#fca5a5', fontSize: '0.75rem' }}>
                      Halted by {meta.halted_by || 'Admin'}: &ldquo;{meta.reason}&rdquo;
                    </p>
                  )}
                </div>
                <div className="control-card-footer">
                  <span>Compartment: {m.id.toUpperCase()}</span>
                  <button
                    type="button"
                    className={`toggle-btn ${halted ? 'off' : 'on'}`}
                    onClick={() =>
                      openAuditModal({
                        kind: 'halt_market',
                        market: m.id,
                        halt: !halted,
                        label: `${halted ? 'Resume' : 'Halt'} Trading on ${m.title}`,
                      })
                    }
                  >
                    {halted ? 'ON · Resume' : 'OFF · Halt'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Trading Pair / Symbol Halts */}
      <div className="card">
        <div className="section-header">
          <div>
            <h3 className="card-title">Trading Pair / Symbol Circuit Breakers</h3>
            <p className="card-desc">
              Targeted pair-level halt for oracle anomalies, stale feeds, or abnormal spread events.
            </p>
          </div>
        </div>

        <div className="pair-toolbar">
          <select
            value={selectedPair}
            onChange={(e) => setSelectedPair(e.target.value)}
            aria-label="Select trading pair"
          >
            <option value="">Select pair from catalog...</option>
            {allKnownPairs.map((sym) => (
              <option key={sym} value={sym}>
                {sym} {isSymbolHalted(sym) ? '(HALTED)' : '(ONLINE)'}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedPair}
            onClick={() =>
              selectedPair &&
              openAuditModal({
                kind: 'halt_symbol',
                symbol: selectedPair,
                halt: !isSymbolHalted(selectedPair),
                label: `${isSymbolHalted(selectedPair) ? 'Resume' : 'Halt'} Trading for ${selectedPair}`,
              })
            }
            style={{
              padding: '0.65rem 1.1rem',
              borderRadius: '6px',
              border: 'none',
              fontWeight: '700',
              fontSize: '0.8rem',
              cursor: selectedPair ? 'pointer' : 'not-allowed',
              opacity: selectedPair ? 1 : 0.45,
              background: selectedPair && isSymbolHalted(selectedPair) ? 'var(--success-solid)' : 'var(--danger-solid)',
              color: '#fff',
            }}
          >
            {selectedPair && isSymbolHalted(selectedPair) ? 'Resume Selected' : 'Halt Selected'}
          </button>
          <input
            type="text"
            placeholder="Filter pairs (e.g. BTC, ETH/BTC)..."
            value={symbolSearch}
            onChange={(e) => setSymbolSearch(e.target.value)}
          />
        </div>

        {filteredPairs.length > 0 && (
          <div className="pair-grid">
            {filteredPairs.map((sym) => {
              const halted = isSymbolHalted(sym);
              return (
                <div key={sym} className={`pair-tile ${halted ? 'halted' : ''}`}>
                  <div>
                    <div className="pair-tile-name">{sym}</div>
                    <span style={{ fontSize: '0.7rem', color: halted ? '#f87171' : '#34d399', fontWeight: 600 }}>
                      {halted ? 'HALTED' : 'ONLINE'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`pair-tile-btn ${halted ? 'resume' : 'halt'}`}
                    onClick={() =>
                      openAuditModal({
                        kind: 'halt_symbol',
                        symbol: sym,
                        halt: !halted,
                        label: `${halted ? 'Resume' : 'Halt'} Trading for ${sym}`,
                      })
                    }
                  >
                    {halted ? 'Resume' : 'Halt'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Recent Emergency Audit Trail */}
      <div className="card">
        <div className="section-header">
          <div>
            <h3 className="card-title">Recent Emergency Control Audit Trail</h3>
            <p className="card-desc">Latest operator kill-switch, market halt, and pair circuit-breaker events.</p>
          </div>
        </div>
        {auditLogs.length === 0 ? (
          <div style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', padding: '0.75rem 0' }}>
            No recent emergency control events recorded.
          </div>
        ) : (
          <div className="audit-table-wrap">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Operator</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log, idx) => (
                  <tr key={log.id || idx}>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
                    </td>
                    <td>{log.actor || log.admin_id || 'System'}</td>
                    <td>
                      <span className={`status-pill ${String(log.action || '').includes('HALT') || String(log.details || '').includes('halt=true') ? 'danger' : 'ok'}`}>
                        {log.action}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'monospace' }}>
                      {log.target_type ? `${log.target_type}:${log.target_id}` : log.target_id || '—'}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{log.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AuditReasonModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleConfirmAudit}
        title={auditAction?.label || 'Confirm Emergency Action'}
        actionLabel="Authorize & Log Decision"
      />
    </div>
  );
}
