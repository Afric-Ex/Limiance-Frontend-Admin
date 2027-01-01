import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import './DepositsQueuePage.css';
import { ShimmerTableRows } from '../components/Shimmer';
import CopyButton from '../components/CopyButton';
import { exportToCsv, formatRelativeAge, getExplorerUrl } from '../utils/adminHelpers';
import { Search, RefreshCw, Download, ExternalLink, ArrowDownLeft, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

export default function DepositsQueuePage() {
  const navigate = useNavigate();
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [chainFilter, setChainFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchDeposits = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const statusParam = statusFilter === 'ALL' ? '' : statusFilter.toLowerCase();
      const res = await api(`/api/deposits?page=${currentPage}&limit=20&status=${statusParam}`);
      setDeposits(res.transactions || []);
      setTotalPages(res.total_pages || 1);
      setTotalRecords(res.total_records || 0);
    } catch (err) {
      console.error('Failed to fetch deposits', err);
      showToast(err.message || 'Failed to fetch deposits', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeposits();
  }, [statusFilter, currentPage]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => fetchDeposits(true), 20000);
    return () => clearInterval(timer);
  }, [autoRefresh, statusFilter, currentPage]);

  const availableChains = useMemo(() => {
    const set = new Set();
    deposits.forEach((d) => {
      if (d.chain) set.add(String(d.chain));
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [deposits]);

  const filteredDeposits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deposits.filter((d) => {
      if (chainFilter !== 'ALL' && String(d.chain || '').toLowerCase() !== chainFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      const hay = [
        d.id,
        d.tx_hash,
        d.user_id,
        d.from_user_id,
        d.asset,
        d.chain,
        d.to_address,
        d.from_address,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [deposits, chainFilter, searchQuery]);

  const kpis = useMemo(() => {
    let completed = 0;
    let pending = 0;
    let failed = 0;
    filteredDeposits.forEach((d) => {
      const s = (d.status || '').toLowerCase();
      if (s === 'completed' || s === 'confirmed' || s === 'credited') completed += 1;
      else if (s === 'failed' || s === 'dropped') failed += 1;
      else pending += 1;
    });
    return { completed, pending, failed };
  }, [filteredDeposits]);

  const handleExport = () => {
    if (filteredDeposits.length === 0) {
      showToast('No deposit rows to export', 'error');
      return;
    }
    exportToCsv(
      `limiance-deposits-p${currentPage}.csv`,
      ['ID', 'User ID', 'Asset', 'Chain', 'Amount', 'Fee', 'Status', 'Confirmations', 'Tx Hash', 'Timestamp'],
      filteredDeposits.map((d) => [
        d.id,
        d.user_id || d.from_user_id || '',
        d.asset || '',
        d.chain || '',
        d.amount || '0',
        d.fee || '0',
        d.status || '',
        d.confirmations ?? 0,
        d.tx_hash || '',
        d.created_at || '',
      ])
    );
    showToast(`Exported ${filteredDeposits.length} deposit rows`);
  };

  const statusBadge = (status) => {
    const s = (status || 'pending').toLowerCase();
    const bg = s === 'completed' || s === 'confirmed' || s === 'credited'
      ? 'var(--success)'
      : s === 'failed' || s === 'dropped'
      ? 'var(--danger)'
      : 'var(--warning)';
    return (
      <span
        style={{
          background: `color-mix(in srgb, ${bg} 13%, transparent)`,
          color: bg,
          border: `1px solid color-mix(in srgb, ${bg} 33%, transparent)`,
          padding: '2px 8px',
          borderRadius: '9999px',
          fontSize: '11px',
          fontWeight: '600',
          textTransform: 'uppercase',
        }}
      >
        {s}
      </span>
    );
  };

  return (
    <div className="dq-page">
      {toast && <div className={`dq-toast ${toast.type}`}>{toast.msg}</div>}

      <div className="dq-header">
        <div>
          <h1 className="dq-title">Deposit Ledger & Exceptions</h1>
          <p className="dq-subtitle">
            Live on-chain deposit events recorded across supported blockchain networks with confirmation tracking.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              border: '1px solid var(--border-medium)',
              cursor: 'pointer',
              background: autoRefresh ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-surface-2)',
              color: autoRefresh ? 'var(--success-text)' : 'var(--text-secondary)',
            }}
          >
            {autoRefresh ? '● Live 20s' : '○ Paused'}
          </button>
          <button
            type="button"
            onClick={() => fetchDeposits()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface-2)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExport}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface-2)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
          >
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Total Matching Records</span>
            <ArrowDownLeft size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {totalRecords.toLocaleString()}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Completed (Page)</span>
            <CheckCircle2 size={14} style={{ color: 'var(--success-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--success-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.completed}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Confirming / Pending (Page)</span>
            <Clock size={14} style={{ color: 'var(--warning-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--warning-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.pending}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Failed / Dropped (Page)</span>
            <AlertTriangle size={14} style={{ color: 'var(--danger-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--danger-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.failed}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: '10px',
          padding: '12px 14px',
          marginBottom: '14px',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter page by Tx ID, hash, user ID, asset, or address..."
            style={{
              width: '100%',
              padding: '7px 10px 7px 32px',
              borderRadius: '6px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <select
            value={chainFilter}
            onChange={(e) => setChainFilter(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            {availableChains.map((ch) => (
              <option key={ch} value={ch}>
                {ch === 'ALL' ? 'All Chains' : ch.toUpperCase()}
              </option>
            ))}
          </select>

          <div style={{ display: 'flex', gap: '4px' }}>
            {['ALL', 'COMPLETED', 'PENDING', 'FAILED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setCurrentPage(1);
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: '600',
                  border: 'none',
                  cursor: 'pointer',
                  background: statusFilter === st ? 'var(--primary-solid)' : 'var(--bg-surface-2)',
                  color: statusFilter === st ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="dq-table-wrap">
        <table className="dq-table">
          <thead>
            <tr>
              <th>Tx ID / Hash</th>
              <th>User ID</th>
              <th>Asset / Chain</th>
              <th>Amount</th>
              <th>Fee</th>
              <th>Status</th>
              <th>Confirmations</th>
              <th>Timestamp</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={6} cols={9} colWidths={['20%', '20%', '16%', '16%', '10%', '12%', '12%', '16%', '12%']} />
            ) : filteredDeposits.length === 0 ? (
              <tr>
                <td colSpan="9" className="dq-empty">
                  <div className="dq-empty-icon">✓</div>
                  No deposit transactions found matching these filters.
                </td>
              </tr>
            ) : (
              filteredDeposits.map((dep) => {
                const uid = dep.user_id || dep.from_user_id;
                const explorerTx = getExplorerUrl(dep.chain, 'tx', dep.tx_hash);
                return (
                  <tr key={dep.id} className="dq-row">
                    <td className="dq-mono" style={{ fontSize: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span title={dep.id}>{String(dep.id).slice(0, 12)}…</span>
                        <CopyButton text={dep.id} size={11} stopPropagation />
                      </div>
                      {dep.tx_hash && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px', color: 'var(--text-muted)', fontSize: '11px' }}>
                          <span title={dep.tx_hash}>{String(dep.tx_hash).slice(0, 10)}…</span>
                          {explorerTx && (
                            <a href={explorerTx} target="_blank" rel="noreferrer" title="View on block explorer" style={{ color: 'var(--info-text)' }}>
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="dq-mono" style={{ fontSize: '12px' }}>
                      {uid ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => navigate(`/users/${uid}`)}
                            style={{ background: 'none', border: 'none', padding: 0, color: 'var(--info-text)', cursor: 'pointer', fontFamily: 'monospace', fontSize: '12px' }}
                            title={`Inspect user ${uid}`}
                          >
                            {String(uid).slice(0, 10)}…
                          </button>
                          <CopyButton text={uid} size={11} stopPropagation />
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className="dq-asset-badge">{dep.asset}</span>
                      <span className="dq-network">{dep.chain}</span>
                    </td>
                    <td className="dq-amount">
                      {dep.amount} {dep.asset}
                    </td>
                    <td style={{ color: 'var(--text-tertiary)', fontSize: '13px' }}>{dep.fee || '0'}</td>
                    <td>{statusBadge(dep.status)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{dep.confirmations ?? 0}</td>
                    <td style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                      <div>{dep.created_at ? formatRelativeAge(dep.created_at) : '—'}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {dep.created_at ? new Date(dep.created_at).toLocaleString() : ''}
                      </div>
                    </td>
                    <td>
                      <button className="dq-btn-review" onClick={() => navigate(`/deposits-queue/${dep.id}`)}>
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '16px' }}>
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', borderRadius: '4px', border: 'none', cursor: currentPage <= 1 ? 'not-allowed' : 'pointer', opacity: currentPage <= 1 ? 0.5 : 1 }}
          >
            Previous
          </button>
          <span style={{ alignSelf: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
            Page {currentPage} of {totalPages}
          </span>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', borderRadius: '4px', border: 'none', cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer', opacity: currentPage >= totalPages ? 0.5 : 1 }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
