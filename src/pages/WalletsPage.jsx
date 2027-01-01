import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { getBlockchainNetwork } from '../utils/chain';
import { Wallet, Search, RefreshCw, ChevronLeft, ChevronRight, ShieldAlert, CheckCircle2, Layers, Download, ExternalLink } from 'lucide-react';
import { ShimmerTableRows } from '../components/Shimmer';
import CopyButton from '../components/CopyButton';
import { exportToCsv, getExplorerUrl } from '../utils/adminHelpers';

export default function WalletsPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [wallets, setWallets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [chainFilter, setChainFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchWallets = async (page = 1) => {
    setLoading(true);
    try {
      const q = searchQuery.trim() ? `&query=${encodeURIComponent(searchQuery.trim())}` : '';
      const res = await api(`/api/wallets?page=${page}&limit=20${q}`);
      setWallets(res.wallets || res.data || []);
      setTotalPages(res.total_pages || res.totalPages || 1);
      setTotalRecords(res.total_records || res.totalRecords || 0);
      setCurrentPage(res.current_page || res.currentPage || page);
    } catch (err) {
      console.error('Failed to load wallets', err);
      showToast(err.message || 'Failed to load custodial wallets', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWallets(currentPage);
  }, [currentPage]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchWallets(1);
  };

  const handleWalletAction = async (walletId, action, label) => {
    let payload = null;
    if (action === 'suspend') {
      const reason = await confirm({
        title: 'Suspend Custodial Wallet',
        message: 'Please provide an administrative or compliance reason for placing this wallet on hold:',
        confirmText: 'Suspend Wallet',
        variant: 'warning',
        prompt: true,
        promptPlaceholder: 'e.g. Admin compliance hold, AML surveillance flag',
        promptDefault: 'Admin compliance hold',
        promptRequired: true,
      });
      if (!reason) return;
      payload = { reason };
    } else {
      const ok = await confirm({
        title: `${label.charAt(0).toUpperCase() + label.slice(1)} Wallet`,
        message: `Are you sure you want to ${label} this custodial wallet?`,
        confirmText: `${label.charAt(0).toUpperCase() + label.slice(1)} Wallet`,
        variant: action === 'activate' || action === 'reactivate' ? 'success' : 'warning',
      });
      if (!ok) return;
    }
    try {
      const opts = { method: 'POST' };
      if (payload) {
        opts.body = JSON.stringify(payload);
      }
      await api(`/api/wallets/${walletId}/${action}`, opts);
      showToast(`Wallet ${label}d successfully.`);
      fetchWallets(currentPage);
    } catch (err) {
      showToast(err.message || `Failed to ${label} wallet`, 'error');
    }
  };

  const availableChains = useMemo(() => {
    const set = new Set();
    wallets.forEach((w) => {
      const net = getBlockchainNetwork(w, w.address);
      if (net.symbol) set.add(net.symbol);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [wallets]);

  const filteredWallets = useMemo(() => {
    return wallets.filter((w) => {
      const isWalletActive = (w.status || '').toUpperCase() === 'ACTIVE' || w.is_active === true;
      if (statusFilter === 'ACTIVE' && !isWalletActive) return false;
      if (statusFilter === 'SUSPENDED' && isWalletActive) return false;
      if (chainFilter !== 'ALL') {
        const net = getBlockchainNetwork(w, w.address);
        if (net.symbol !== chainFilter) return false;
      }
      return true;
    });
  }, [wallets, statusFilter, chainFilter]);

  const kpis = useMemo(() => {
    let active = 0;
    let suspended = 0;
    const chains = new Set();
    wallets.forEach((w) => {
      const isWalletActive = (w.status || '').toUpperCase() === 'ACTIVE' || w.is_active === true;
      if (isWalletActive) active += 1;
      else suspended += 1;
      const net = getBlockchainNetwork(w, w.address);
      if (net.symbol) chains.add(net.symbol);
    });
    return { active, suspended, chainCount: chains.size };
  }, [wallets]);

  const handleExport = () => {
    if (filteredWallets.length === 0) {
      showToast('No wallets to export', 'error');
      return;
    }
    exportToCsv(
      `limiance-wallets-p${currentPage}.csv`,
      ['Wallet ID', 'Network', 'Symbol', 'Address', 'Tag', 'User ID', 'Status'],
      filteredWallets.map((w) => {
        const net = getBlockchainNetwork(w, w.address);
        return [w.id || '', net.name, net.symbol, w.address || '', w.tag || '', w.user_id || '', w.status || (w.is_active ? 'ACTIVE' : 'SUSPENDED')];
      })
    );
    showToast(`Exported ${filteredWallets.length} wallet rows`);
  };

  return (
    <div className="wallets-page" style={{ maxWidth: '1400px', margin: '0 auto' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: '10px',
            background: toast.type === 'error' ? 'var(--danger-solid)' : 'var(--success-solid)',
            color: '#fff',
            boxShadow: 'var(--shadow-md)',
            backdropFilter: 'blur(10px)',
            fontWeight: '600',
            fontSize: '14px',
          }}
        >
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-primary)', fontWeight: 700 }}>Platform Custodial Wallets</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Inspect on-chain custodial addresses across networks, monitor status, and apply administrative locks.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={handleExport}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <Download size={13} /> Export CSV
          </button>
          <button
            onClick={() => fetchWallets(currentPage)}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Total Wallets</span>
            <Wallet size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {totalRecords.toLocaleString()}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Active (Page)</span>
            <CheckCircle2 size={14} style={{ color: 'var(--success-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--success-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.active}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Suspended / Locked (Page)</span>
            <ShieldAlert size={14} style={{ color: 'var(--danger-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: kpis.suspended > 0 ? 'var(--danger-text)' : 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.suspended}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Networks on Page</span>
            <Layers size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.chainCount}
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '14px 18px', marginBottom: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '10px', flex: '1 1 320px', maxWidth: '500px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search by user ID, chain, or on-chain address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                borderRadius: '8px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
          <button
            type="submit"
            style={{
              padding: '0 16px',
              borderRadius: '8px',
              background: 'var(--primary-solid)',
              color: '#fff',
              border: 'none',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            Search
          </button>
        </form>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={chainFilter}
            onChange={(e) => setChainFilter(e.target.value)}
            style={{
              padding: '7px 10px',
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
                {ch === 'ALL' ? 'All Chains' : ch}
              </option>
            ))}
          </select>

          <div style={{ display: 'flex', gap: '4px' }}>
            {['ALL', 'ACTIVE', 'SUSPENDED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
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

      {/* Wallets Table */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '14px', overflowX: 'auto', boxShadow: 'var(--shadow-md)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Blockchain Network</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Custodial Address</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Assigned User ID</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Status</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={6} cols={5} colWidths={['25%', '35%', '20%', '10%', '15%']} />
            ) : filteredWallets.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No custodial wallets found matching these filters
                </td>
              </tr>
            ) : (
              filteredWallets.map((w) => {
                const isWalletActive = (w.status || '').toUpperCase() === 'ACTIVE' || w.is_active === true;
                const net = getBlockchainNetwork(w, w.address);
                const explorerAddr = getExplorerUrl(w.chain || net.symbol, 'address', w.address);

                return (
                  <tr key={w.id || Math.random()} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ padding: '3px 8px', borderRadius: '4px', background: net.bg, color: net.color, fontWeight: 700, fontSize: '11px', letterSpacing: '0.04em' }}>
                          {net.symbol}
                        </span>
                        <span style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 600 }}>{net.name}</span>
                      </div>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: '12px', color: 'var(--text-primary)' }}>
                          {w.address || 'Pending HD Derivation'}
                        </span>
                        {w.address && (
                          <CopyButton text={w.address} size={12} title="Copy Address" onCopied={() => showToast('Copied to clipboard')} />
                        )}
                        {explorerAddr && (
                          <a href={explorerAddr} target="_blank" rel="noreferrer" title="View on block explorer" style={{ color: 'var(--info-text)' }}>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                      {w.tag && (
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                          Tag: {w.tag}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      {w.user_id ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => navigate(`/users/${w.user_id}`)}
                            style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'ui-monospace, monospace', fontSize: '12px', color: 'var(--info-text)', cursor: 'pointer' }}
                            title={`Inspect user ${w.user_id}`}
                          >
                            {String(w.user_id).slice(0, 12)}…
                          </button>
                          <CopyButton text={w.user_id} size={11} />
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <span style={{ padding: '3px 10px', borderRadius: '9999px', fontSize: '11px', fontWeight: 700, background: isWalletActive ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)', color: isWalletActive ? 'var(--success-text)' : 'var(--danger-text)' }}>
                        {w.status || (isWalletActive ? 'ACTIVE' : 'SUSPENDED')}
                      </span>
                    </td>

                    <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                        {isWalletActive ? (
                          <button
                            onClick={() => handleWalletAction(w.id, 'suspend', 'suspend')}
                            style={{ padding: '4px 10px', borderRadius: '4px', background: 'rgba(239,68,68,0.15)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            onClick={() => handleWalletAction(w.id, 'reactivate', 'reactivate')}
                            style={{ padding: '4px 10px', borderRadius: '4px', background: 'rgba(16,185,129,0.15)', border: '1px solid var(--success-border)', color: 'var(--success-text)', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                          >
                            Reactivate
                          </button>
                        )}
                        <button
                          onClick={() => handleWalletAction(w.id, 'deactivate', 'deactivate')}
                          style={{ padding: '4px 10px', borderRadius: '4px', background: 'var(--bg-surface-2)', border: '1px solid var(--border-medium)', color: 'var(--text-secondary)', fontSize: '11px', cursor: 'pointer' }}
                        >
                          Deactivate
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Pagination Bar */}
        <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-surface)' }}>
          <div style={{ fontSize: '13px', color: 'var(--text-tertiary)' }}>
            Page {currentPage} of {totalPages}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-medium)',
                color: currentPage <= 1 ? 'var(--text-faint)' : 'var(--text-primary)',
                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
              }}
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-medium)',
                color: currentPage >= totalPages ? 'var(--text-faint)' : 'var(--text-primary)',
                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
              }}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
