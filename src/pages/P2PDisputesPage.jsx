import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { ShimmerTableRows } from '../components/Shimmer';
import CopyButton from '../components/CopyButton';
import { exportToCsv, formatRelativeAge } from '../utils/adminHelpers';
import { ShieldAlert, RefreshCw, ArrowLeft, ExternalLink, Search, Download, Clock, Users } from 'lucide-react';

export default function P2PDisputesPage() {
  const navigate = useNavigate();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [assetFilter, setAssetFilter] = useState('ALL');
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchDisputes = async (page = 1) => {
    setLoading(true);
    try {
      const res = await api(`/api/p2p/disputes?page=${page}&limit=20`);
      setMatches(res.matches || []);
      setTotalRecords(res.total_records || 0);
      setCurrentPage(res.current_page || page);
    } catch (err) {
      showToast(err.message || 'Failed to load disputed P2P orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDisputes(currentPage);
  }, [currentPage]);

  const availableAssets = useMemo(() => {
    const set = new Set();
    matches.forEach((m) => {
      if (m.asset) set.add(String(m.asset).toUpperCase());
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return matches.filter((m) => {
      if (roleFilter !== 'ALL' && String(m.disputed_by_role || '').toUpperCase() !== roleFilter) return false;
      if (assetFilter !== 'ALL' && String(m.asset || '').toUpperCase() !== assetFilter) return false;
      if (!q) return true;
      const hay = [m.id, m.order_id, m.buyer_id, m.buyer_name, m.seller_id, m.seller_name, m.asset, m.fiat_currency]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [matches, roleFilter, assetFilter, searchQuery]);

  const kpis = useMemo(() => {
    let buyerRaised = 0;
    let sellerRaised = 0;
    let oldestTs = Infinity;
    matches.forEach((m) => {
      const r = String(m.disputed_by_role || '').toUpperCase();
      if (r === 'BUYER') buyerRaised += 1;
      else if (r === 'SELLER') sellerRaised += 1;
      if (m.created_at) {
        const ts = new Date(m.created_at).getTime();
        if (!Number.isNaN(ts) && ts < oldestTs) oldestTs = ts;
      }
    });
    return {
      buyerRaised,
      sellerRaised,
      oldestAge: oldestTs !== Infinity ? formatRelativeAge(oldestTs) : '—',
    };
  }, [matches]);

  const handleExport = () => {
    if (filteredMatches.length === 0) {
      showToast('No disputes to export', 'error');
      return;
    }
    exportToCsv(
      `limiance-p2p-disputes-p${currentPage}.csv`,
      ['Match ID', 'Order ID', 'Asset', 'Quantity', 'Fiat Currency', 'Fiat Amount', 'Buyer ID', 'Seller ID', 'Raised By', 'Ticket ID', 'Created At'],
      filteredMatches.map((m) => [
        m.id,
        m.order_id || '',
        (m.asset || '').toUpperCase(),
        m.quantity || '0',
        (m.fiat_currency || '').toUpperCase(),
        m.fiat_amount || '0',
        m.buyer_id || '',
        m.seller_id || '',
        m.disputed_by_role || 'DISPUTED',
        m.support_ticket_id || '',
        m.created_at || '',
      ])
    );
    showToast(`Exported ${filteredMatches.length} P2P dispute rows`);
  };

  const getSlaColor = (createdAt) => {
    if (!createdAt) return 'var(--text-tertiary)';
    const ageHours = (Date.now() - new Date(createdAt).getTime()) / 3600000;
    if (ageHours >= 24) return 'var(--danger-text)';
    if (ageHours >= 4) return 'var(--warning-text)';
    return 'var(--success-text)';
  };

  const totalPages = Math.ceil(totalRecords / 20) || 1;

  return (
    <div style={{ padding: '1.5rem 0', maxWidth: '1400px', margin: '0 auto' }}>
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

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShieldAlert size={22} style={{ color: 'var(--danger-text)' }} />
            <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-primary)' }}>P2P Escrow Disputes Queue</h1>
          </div>
          <p style={{ margin: '4px 0 0', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
            All P2P order matches currently in DISPUTED status requiring escrow release, seller refund, or dispute dismissal.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            onClick={() => navigate('/support-tickets?category=P2P_DISPUTE')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '600',
              border: '1px solid var(--border-light)',
              background: 'var(--bg-surface-2)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={14} /> All P2P Dispute Tickets
          </button>
          <button
            onClick={handleExport}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '600',
              border: '1px solid var(--border-light)',
              background: 'var(--bg-surface-2)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
          >
            <Download size={14} /> Export CSV
          </button>
          <button
            onClick={() => fetchDisputes(currentPage)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '600',
              border: '1px solid var(--border-light)',
              background: 'var(--bg-surface-2)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Open Escrow Disputes</span>
            <ShieldAlert size={14} style={{ color: 'var(--danger-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: totalRecords > 0 ? 'var(--danger-text)' : 'var(--success-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {totalRecords}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Raised by Buyer (Page)</span>
            <Users size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.buyerRaised}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Raised by Seller (Page)</span>
            <Users size={14} style={{ color: 'var(--warning-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.sellerRaised}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Oldest Dispute Age</span>
            <Clock size={14} style={{ color: 'var(--warning-text)' }} />
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--warning-text)', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
            {kpis.oldestAge}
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
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by Match ID, Order ID, Buyer, Seller, Asset, or Fiat..."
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
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={assetFilter}
            onChange={(e) => setAssetFilter(e.target.value)}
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
            {availableAssets.map((a) => (
              <option key={a} value={a}>
                {a === 'ALL' ? 'All Assets' : a}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', gap: '4px' }}>
            {['ALL', 'BUYER', 'SELLER'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer',
                  background: roleFilter === r ? 'var(--primary-solid)' : 'var(--bg-surface-2)',
                  color: roleFilter === r ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {r === 'ALL' ? 'All Parties' : `By ${r}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ background: 'var(--bg-surface-2)', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-medium)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-tertiary)', background: 'var(--bg-surface)' }}>
              <th style={{ padding: '12px 16px' }}>Match / Order ID</th>
              <th style={{ padding: '12px 16px' }}>Escrow Locked</th>
              <th style={{ padding: '12px 16px' }}>Fiat Value</th>
              <th style={{ padding: '12px 16px' }}>Buyer</th>
              <th style={{ padding: '12px 16px' }}>Seller</th>
              <th style={{ padding: '12px 16px' }}>Raised By</th>
              <th style={{ padding: '12px 16px' }}>SLA / Age</th>
              <th style={{ padding: '12px 16px' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={5} cols={8} colWidths={['14%', '14%', '14%', '14%', '14%', '10%', '10%', '10%']} />
            ) : filteredMatches.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  No active P2P disputes found matching these filters.
                </td>
              </tr>
            ) : (
              filteredMatches.map((m) => (
                <tr key={m.id} style={{ borderBottom: '1px solid var(--border-medium)', background: 'rgba(239, 68, 68, 0.04)' }}>
                  <td style={{ padding: '12px 16px', fontFamily: 'monospace', color: 'var(--text-primary)', fontSize: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span title={m.id}>{m.id.slice(0, 12)}…</span>
                      <CopyButton text={m.id} size={11} stopPropagation />
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Order: {m.order_id?.slice(0, 8)}…</div>
                  </td>
                  <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {m.quantity} {(m.asset || '').toUpperCase()}
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--accent-blue)', fontWeight: 600 }}>
                    {m.fiat_amount} {(m.fiat_currency || '').toUpperCase()}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: '12px' }}>
                    <div style={{ color: 'var(--success-text)', fontWeight: 600 }}>{m.buyer_name || 'Buyer'}</div>
                    {m.buyer_id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/users/${m.buyer_id}`)}
                        style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'monospace', color: 'var(--info-text)', fontSize: '11px', cursor: 'pointer' }}
                      >
                        {m.buyer_id.slice(0, 10)}…
                      </button>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: '12px' }}>
                    <div style={{ color: 'var(--warning-text)', fontWeight: 600 }}>{m.seller_name || 'Seller'}</div>
                    {m.seller_id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/users/${m.seller_id}`)}
                        style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'monospace', color: 'var(--info-text)', fontSize: '11px', cursor: 'pointer' }}
                      >
                        {m.seller_id.slice(0, 10)}…
                      </button>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        background: 'rgba(239, 68, 68, 0.16)',
                        color: 'var(--danger-text)',
                        border: '1px solid var(--danger-border)',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      {m.disputed_by_role || 'DISPUTED'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: '12px' }}>
                    <div style={{ color: getSlaColor(m.created_at), fontWeight: 700 }}>
                      {m.created_at ? formatRelativeAge(m.created_at) : '—'}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                      {m.created_at ? new Date(m.created_at).toLocaleString() : ''}
                    </div>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {m.support_ticket_id ? (
                      <button
                        onClick={() => navigate(`/support-tickets/${m.support_ticket_id}`)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          background: 'var(--danger-solid)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: 600,
                        }}
                      >
                        Remediate & Chat <ExternalLink size={12} />
                      </button>
                    ) : (
                      <button
                        onClick={() => navigate(`/support-tickets?category=P2P_DISPUTE`)}
                        style={{
                          padding: '6px 12px',
                          background: '#374151',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontSize: '12px',
                        }}
                      >
                        Open Ticket
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '20px' }}>
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', border: 'none', borderRadius: '4px' }}
          >
            Previous
          </button>
          <span style={{ alignSelf: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
            Page {currentPage} of {totalPages}
          </span>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', border: 'none', borderRadius: '4px' }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
