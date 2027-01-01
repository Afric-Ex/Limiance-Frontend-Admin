import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import './WithdrawalsQueuePage.css';
import { ShimmerTableRows } from '../components/Shimmer';
import CopyButton from '../components/CopyButton';
import { exportToCsv, formatRelativeAge, getExplorerUrl } from '../utils/adminHelpers';
import { Search, RefreshCw, Download, ExternalLink, ShieldAlert, Clock, CheckCircle2, Coins } from 'lucide-react';

export default function WithdrawalsQueuePage() {
  const navigate = useNavigate();
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [stuckWithdrawals, setStuckWithdrawals] = useState([]);
  const [retryingId, setRetryingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [chainFilter, setChainFilter] = useState('ALL');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchWithdrawals = useCallback(async (signal, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api(`/api/withdrawals/pending?page=${currentPage}&limit=25`, { signal });
      const items = (res.pending || []).map((item) => {
        const req = item.request || {};
        return {
          approval_id: item.approval_id,
          wallet_id: req.WalletID || req.wallet_id || '—',
          user_id: req.UserID || req.user_id || '—',
          amount: req.Amount || req.amount || '0',
          destination: req.DestinationAddress || req.destination_address || req.to_address || '—',
          chain: req.Chain || req.chain || '—',
          asset: req.Asset || req.asset || '—',
          token_address: req.TokenAddress || req.token_address || '',
          idempotency_key: req.IdempotencyKey || req.idempotency_key || '—',
          created_at: item.created_at || req.CreatedAt || req.created_at || null,
          raw: req,
        };
      });
      setWithdrawals(items);
      setTotalRecords(res.total_records ?? items.length);
      const pages = Math.max(1, res.total_pages ?? 1);
      setTotalPages(pages);
      if (currentPage > pages) setCurrentPage(pages);

      try {
        const stuckRes = await api('/api/withdrawals/stuck?page=1&limit=50', { signal });
        setStuckWithdrawals(stuckRes.transactions || stuckRes.data || []);
      } catch {
        // non-fatal if stuck endpoint fails
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Failed to fetch pending withdrawals', err);
        showToast(err.message || 'Failed to load pending withdrawals', 'error');
      }
    } finally {
      if (!signal?.aborted && !silent) setLoading(false);
    }
  }, [currentPage]);

  useEffect(() => {
    const controller = new AbortController();
    fetchWithdrawals(controller.signal);
    if (!autoRefresh) return () => controller.abort();
    const interval = setInterval(() => fetchWithdrawals(controller.signal, true), 20000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [fetchWithdrawals, autoRefresh]);

  const availableChains = useMemo(() => {
    const set = new Set();
    withdrawals.forEach((w) => {
      if (w.chain && w.chain !== '—') set.add(String(w.chain));
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [withdrawals]);

  const filteredWithdrawals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (chainFilter !== 'ALL' && String(w.chain).toLowerCase() !== chainFilter.toLowerCase()) return false;
      if (!q) return true;
      const hay = [w.approval_id, w.user_id, w.asset, w.chain, w.destination, w.idempotency_key]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [withdrawals, chainFilter, searchQuery]);

  const uniqueAssets = useMemo(() => {
    return new Set(withdrawals.map((w) => w.asset).filter((a) => a && a !== '—')).size;
  }, [withdrawals]);

  const handleRetryBroadcast = async (id) => {
    setRetryingId(id);
    try {
      const res = await api(`/api/withdrawals/${encodeURIComponent(id)}/retry`, { method: 'POST' });
      showToast(`Rebroadcast succeeded (txHash: ${res.txHash})`, 'success');
      setStuckWithdrawals((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      showToast(err.message || 'Retry broadcast failed', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  const handleExportPending = () => {
    if (filteredWithdrawals.length === 0) {
      showToast('No pending withdrawals to export', 'error');
      return;
    }
    exportToCsv(
      `limiance-pending-withdrawals-p${currentPage}.csv`,
      ['Approval ID', 'User ID', 'Asset', 'Chain', 'Amount', 'Destination Address', 'Idempotency Key', 'Created At'],
      filteredWithdrawals.map((w) => [
        w.approval_id,
        w.user_id,
        w.asset,
        w.chain,
        w.amount,
        w.destination,
        w.idempotency_key,
        w.created_at || '',
      ])
    );
    showToast(`Exported ${filteredWithdrawals.length} pending withdrawal rows`);
  };

  return (
    <div className="wq-page">
      {toast && <div className={`wq-toast ${toast.type}`}>{toast.msg}</div>}

      <div className="wq-header">
        <div>
          <h1 className="wq-title">Withdrawals Approval Queue</h1>
          <p className="wq-subtitle">
            Pending large-value withdrawals requiring dual-control compliance and risk approval before on-chain broadcast.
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
            onClick={() => fetchWithdrawals()}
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
            onClick={handleExportPending}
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

      {/* KPI Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Awaiting Approval</span>
            <Clock size={14} style={{ color: 'var(--warning-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: totalRecords > 0 ? 'var(--warning-text)' : 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {totalRecords}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Stuck Broadcasts</span>
            <ShieldAlert size={14} style={{ color: 'var(--danger-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: stuckWithdrawals.length > 0 ? 'var(--danger-text)' : 'var(--success-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {stuckWithdrawals.length}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Unique Assets in Queue</span>
            <Coins size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {uniqueAssets}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Queue SLA Status</span>
            <CheckCircle2 size={14} style={{ color: 'var(--success-text)' }} />
          </div>
          <div style={{ fontSize: '14px', fontWeight: 700, color: totalRecords === 0 && stuckWithdrawals.length === 0 ? 'var(--success-text)' : 'var(--warning-text)', marginTop: '8px' }}>
            {totalRecords === 0 && stuckWithdrawals.length === 0 ? 'All Clear' : 'Action Required'}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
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
        <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '440px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by Approval ID, User ID, Asset, Address, or Idempotency Key..."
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
      </div>

      <div className="wq-table-wrap">
        <table className="wq-table">
          <thead>
            <tr>
              <th>Approval ID</th>
              <th>User ID</th>
              <th>Asset / Chain</th>
              <th>Amount</th>
              <th>Destination Address</th>
              <th>Age / Key</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={5} cols={7} colWidths={['18%', '18%', '16%', '14%', '22%', '16%', '12%']} />
            ) : filteredWithdrawals.length === 0 ? (
              <tr>
                <td colSpan="7" className="wq-empty">
                  <div className="wq-empty-icon">✓</div>
                  No withdrawals pending approval matching this filter.
                </td>
              </tr>
            ) : (
              filteredWithdrawals.map((w) => {
                const explorerAddr = getExplorerUrl(w.chain, 'address', w.destination);
                return (
                  <tr key={w.approval_id} className="wq-row">
                    <td className="wq-mono">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span title={w.approval_id}>{String(w.approval_id).slice(0, 12)}…</span>
                        <CopyButton text={w.approval_id} size={11} stopPropagation />
                      </div>
                    </td>
                    <td className="wq-mono">
                      {w.user_id && w.user_id !== '—' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => navigate(`/users/${w.user_id}`)}
                            style={{ background: 'none', border: 'none', padding: 0, color: 'var(--info-text)', cursor: 'pointer', fontFamily: 'monospace', fontSize: '12px' }}
                            title={`Inspect user ${w.user_id}`}
                          >
                            {String(w.user_id).slice(0, 10)}…
                          </button>
                          <CopyButton text={w.user_id} size={11} stopPropagation />
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className="wq-asset-badge">{w.asset}</span>
                      <span className="wq-network">{w.chain}</span>
                    </td>
                    <td className="wq-amount">
                      {w.amount} {w.asset}
                    </td>
                    <td className="wq-mono-sm" style={{ maxWidth: '220px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="wq-truncate" title={w.destination} style={{ maxWidth: '165px' }}>
                          {w.destination}
                        </span>
                        {w.destination && w.destination !== '—' && <CopyButton text={w.destination} size={11} stopPropagation />}
                        {explorerAddr && (
                          <a href={explorerAddr} target="_blank" rel="noreferrer" title="Inspect address on explorer" style={{ color: 'var(--info-text)' }}>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="wq-mono-sm">
                      {w.created_at && <div style={{ color: 'var(--warning-text)', fontWeight: 600 }}>{formatRelativeAge(w.created_at)}</div>}
                      <div className="wq-truncate" title={w.idempotency_key} style={{ maxWidth: '140px', color: 'var(--text-muted)' }}>
                        {w.idempotency_key}
                      </div>
                    </td>
                    <td>
                      <button className="wq-btn-review" onClick={() => navigate(`/withdrawals-queue/${w.approval_id}`)}>
                        Review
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
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '16px' }}>
          <button
            type="button"
            disabled={loading || currentPage <= 1}
            onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', borderRadius: '4px', border: 'none', cursor: loading || currentPage <= 1 ? 'not-allowed' : 'pointer', opacity: loading || currentPage <= 1 ? 0.5 : 1 }}
          >
            Previous
          </button>
          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
            Page {currentPage} of {totalPages} ({totalRecords.toLocaleString()} requests)
          </span>
          <button
            type="button"
            disabled={loading || currentPage >= totalPages}
            onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', borderRadius: '4px', border: 'none', cursor: loading || currentPage >= totalPages ? 'not-allowed' : 'pointer', opacity: loading || currentPage >= totalPages ? 0.5 : 1 }}
          >
            Next
          </button>
        </div>
      )}

      <div className="wq-header" style={{ marginTop: '32px' }}>
        <div>
          <h2 className="wq-title" style={{ fontSize: '1.25rem' }}>Stuck Withdrawals (Broadcast Pending)</h2>
          <p className="wq-subtitle">
            Withdrawals that encountered a 5xx/timeout during broadcast. Retry rebroadcasting once the chain/node issue is resolved.
          </p>
        </div>
        <div className="wq-count-badge">{stuckWithdrawals.length} Stuck</div>
      </div>

      <div className="wq-table-wrap">
        <table className="wq-table">
          <thead>
            <tr>
              <th>Transaction ID</th>
              <th>User ID</th>
              <th>Asset / Chain</th>
              <th>Amount</th>
              <th>Destination Address</th>
              <th>Age / Created At</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {stuckWithdrawals.length === 0 ? (
              <tr>
                <td colSpan="7" className="wq-empty">
                  <div className="wq-empty-icon">✓</div>
                  No stuck broadcast_pending withdrawals.
                </td>
              </tr>
            ) : (
              stuckWithdrawals.map((w) => {
                const dest = w.to_address || w.to_balance || '—';
                const explorerAddr = getExplorerUrl(w.chain, 'address', dest);
                return (
                  <tr key={w.id} className="wq-row">
                    <td className="wq-mono">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span title={w.id}>{String(w.id).slice(0, 12)}…</span>
                        <CopyButton text={w.id} size={11} stopPropagation />
                      </div>
                    </td>
                    <td className="wq-mono">
                      <button
                        type="button"
                        onClick={() => navigate(`/users/${w.user_id}`)}
                        style={{ background: 'none', border: 'none', padding: 0, color: 'var(--info-text)', cursor: 'pointer', fontFamily: 'monospace', fontSize: '12px' }}
                      >
                        {String(w.user_id || '').slice(0, 10)}…
                      </button>
                    </td>
                    <td>
                      <span className="wq-asset-badge">{w.asset}</span>
                      <span className="wq-network">{w.chain}</span>
                    </td>
                    <td className="wq-amount">
                      {w.amount} {w.asset}
                    </td>
                    <td className="wq-mono-sm" style={{ maxWidth: '220px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="wq-truncate" title={dest} style={{ maxWidth: '165px' }}>
                          {dest}
                        </span>
                        {dest !== '—' && <CopyButton text={dest} size={11} stopPropagation />}
                        {explorerAddr && (
                          <a href={explorerAddr} target="_blank" rel="noreferrer" style={{ color: 'var(--info-text)' }}>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="wq-mono-sm">
                      <div>{w.created_at ? formatRelativeAge(w.created_at) : '—'}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {w.created_at ? new Date(w.created_at).toLocaleString() : ''}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="wq-btn-review"
                        disabled={retryingId === w.id}
                        onClick={() => handleRetryBroadcast(w.id)}
                      >
                        {retryingId === w.id ? 'Retrying…' : 'Retry Broadcast'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
