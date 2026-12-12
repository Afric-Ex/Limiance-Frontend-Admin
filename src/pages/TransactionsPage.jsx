import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import {
  ArrowRightLeft,
  Search,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle,
  Clock,
  XCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import { getBlockchainNetwork } from '../utils/chain';
import { ShimmerTableRows } from '../components/Shimmer';
import CopyButton from '../components/CopyButton';

// Wallet transaction types surfaced by the admin ledger (backend unions
// user_related_db wallet history with platform-DB futures_trade rows).
const TYPE_FILTERS = [
  { value: 'ALL', label: 'All Types' },
  { value: 'deposit', label: 'Deposit' },
  { value: 'withdrawal', label: 'Withdrawal' },
  { value: 'conversion', label: 'Conversion' },
  { value: 'p2p_trade', label: 'P2P Trade' },
  { value: 'internal_transfer', label: 'Internal Transfer' },
  { value: 'futures_trade', label: 'Futures Trade' },
];

export default function TransactionsPage() {
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('ALL'); // ALL, deposit, withdrawal
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [searchId, setSearchId] = useState('');

  // Single transaction inspection drawer / modal
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchTransactions = async (signal) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(currentPage), limit: '25' });
      if (typeFilter !== 'ALL') params.set('type', typeFilter.toLowerCase());
      if (statusFilter !== 'ALL') params.set('status', statusFilter.toLowerCase());
      if (searchId.trim()) params.set('search', searchId.trim());

      const res = await api(`/api/transactions?${params.toString()}`, { signal });
      const list = Array.isArray(res.transactions) ? res.transactions : [];
      setTransactions(list);
      setTotalPages(res.total_pages ?? 1);
      setTotalRecords(res.total_records ?? list.length);
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Failed to load transactions', err);
        showToast(err.message || 'Failed to load transactions', 'error');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchTransactions(controller.signal);
    return () => controller.abort();
  }, [currentPage, statusFilter, typeFilter, searchId]);

  const openTransactionDetail = async (txn) => {
    setSelectedTxn(txn);
    setDetailLoading(true);
    try {
      // Fetch fresh transaction row by ID
      const res = await api(`/api/transactions/${txn.id}`);
      setSelectedTxn(res.transaction || res);
    } catch (err) {
      console.warn('Could not fetch single transaction details', err);
    } finally {
      setDetailLoading(false);
    }
  };

  const getStatusBadge = (st) => {
    const s = (st || 'PENDING').toLowerCase();
    if (s === 'completed' || s === 'confirmed' || s === 'success') {
      return {
        label: 'COMPLETED',
        bg: 'rgba(16, 185, 129, 0.12)',
        color: 'var(--success-text)',
        border: 'rgba(16, 185, 129, 0.25)',
        icon: <CheckCircle size={12} />,
      };
    }
    if (s === 'pending' || s === 'processing') {
      return {
        label: 'PENDING',
        bg: 'rgba(245, 158, 11, 0.12)',
        color: 'var(--warning-text)',
        border: 'rgba(245, 158, 11, 0.25)',
        icon: <Clock size={12} />,
      };
    }
    return {
      label: s.toUpperCase(),
      bg: 'rgba(239, 68, 68, 0.12)',
      color: 'var(--danger-text)',
      border: 'rgba(239, 68, 68, 0.25)',
      icon: <XCircle size={12} />,
    };
  };

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', position: 'relative' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            right: '24px',
            background: toast.type === 'error' ? 'var(--danger-solid)' : 'var(--success-solid)',
            color: '#fff',
            padding: '12px 20px',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: 600,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <CheckCircle size={16} />
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Transactions & Treasury Ledger
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--text-tertiary)', fontSize: '13px' }}>
            Inspect on-chain and off-chain cashflows, deposit confirmations, network hashes, and single transaction state.
          </p>
        </div>

        <button
          onClick={() => fetchTransactions()}
          style={{
            padding: '8px 16px',
            background: 'var(--bg-surface-2)',
            border: '1px solid var(--border-medium)',
            borderRadius: '8px',
            color: 'var(--text-primary)',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} /> Refresh Ledger
        </button>
      </div>

      {/* Filter Controls Bar */}
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          padding: '16px 20px',
          marginBottom: '20px',
          display: 'flex',
          gap: '12px',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
          <div style={{ position: 'relative', minWidth: '320px', flex: 1 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              placeholder="Search by TxID, TxHash, User UUID or Address..."
              value={searchId}
              onChange={(e) => {
                setSearchId(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                width: '100%',
                padding: '8px 12px 8px 36px',
                borderRadius: '8px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                outline: 'none',
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {TYPE_FILTERS.map((t) => (
              <button
                key={t.value}
                onClick={() => {
                  setTypeFilter(t.value);
                  setCurrentPage(1);
                }}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  background: typeFilter === t.value ? 'var(--primary-solid)' : 'var(--overlay-2)',
                  border: 'none',
                  color: typeFilter === t.value ? '#fff' : 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              outline: 'none',
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
          Showing {transactions.length} of {totalRecords} records
        </div>
      </div>

      {/* Transactions Table */}
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          overflowX: 'auto',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>TxID / Type</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>User UUID</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Asset / Network</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Amount</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Destination Address</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Status</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Date & Time</th>
              <th style={{ padding: '12px 18px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={7} cols={8} colWidths={['15%', '25%', '25%', '20%', '35%', '20%', '25%', '15%']} />
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No transactions found matching your filter criteria.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => {
                const badge = getStatusBadge(tx.status);
                const txType = (tx.type || '').toLowerCase();
                const isCredit = txType === 'deposit' || txType === 'deposit_fiat';
                const isDebit = txType === 'withdrawal';
                const typeBadgeStyle = isCredit
                  ? { background: 'rgba(16, 185, 129, 0.12)', color: 'var(--success-text)', border: '1px solid var(--success-border)' }
                  : isDebit
                    ? { background: 'rgba(239, 68, 68, 0.12)', color: 'var(--danger-text)', border: '1px solid var(--danger-border)' }
                    : { background: 'rgba(99, 102, 241, 0.12)', color: 'var(--info-text)', border: '1px solid var(--border-medium)' };
                const userId = tx.user_id || tx.from_user_id || tx.to_user_id || 'N/A';
                const net = getBlockchainNetwork(tx, tx.address || tx.to_address || tx.toAddress || tx.wallet_id);
                const assetSymbol = tx.asset || tx.currency || tx.symbol || net.symbol || 'TOKEN';
                const destination = tx.address || tx.to_address || tx.toAddress || tx.wallet_id || '—';
                return (
                  <tr key={tx.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            ...typeBadgeStyle,
                          }}
                        >
                          {isCredit ? <ArrowDownLeft size={11} /> : <ArrowUpRight size={11} />}
                          {(tx.type || 'TXN').toUpperCase()}
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                          {(tx.id || '').slice(0, 8)}...
                        </span>
                      </div>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--info-text)' }}>
                          {(userId || 'N/A').slice(0, 10)}...
                        </span>
                        <CopyButton
                          text={userId}
                          size={11}
                          color="var(--text-faint)"
                          title="Copy User ID"
                          onCopied={() => showToast('Copied to clipboard!')}
                        />
                      </div>
                    </td>

                    <td style={{ padding: '14px 18px', fontWeight: 600, color: 'var(--text-primary)', fontSize: '13px' }}>
                      <>
                        <span style={{ padding: '2px 6px', background: 'rgba(99,102,241,0.15)', color: 'var(--info-text)', borderRadius: '4px', marginRight: '6px' }}>
                          {assetSymbol}
                        </span>
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '12px' }}>
                          {tx.network || tx.chain || net.name}
                        </span>
                      </>
                    </td>

                    <td style={{ padding: '14px 18px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {tx.amount || '0.00'}
                    </td>

                    <td style={{ padding: '14px 18px', maxWidth: '240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {destination}
                        </span>
                        {destination !== '—' && (
                          <CopyButton
                            text={destination}
                            size={11}
                            color="var(--text-faint)"
                            title="Copy Destination Address"
                            onCopied={() => showToast('Copied to clipboard!')}
                          />
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`,
                        }}
                      >
                        {badge.icon}
                        {badge.label}
                      </span>
                    </td>

                    <td style={{ padding: '14px 18px', fontSize: '12px', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                      {tx.created_at ? new Date(tx.created_at).toLocaleString() : '—'}
                    </td>

                    <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                      <button
                        onClick={() => navigate(`/transactions/${tx.id}`)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '6px',
                          background: 'var(--bg-surface-2)',
                          border: '1px solid var(--border-medium)',
                          color: 'var(--text-primary)',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <Eye size={12} /> Inspect
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Pagination Controls */}
        <div
          style={{
            padding: '16px 20px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--bg-surface)',
          }}
        >
          <div style={{ fontSize: '13px', color: 'var(--text-tertiary)' }}>
            Showing page {currentPage} of {totalPages} ({totalRecords.toLocaleString()} transactions)
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                background: currentPage <= 1 ? 'var(--overlay-1)' : 'var(--overlay-2)',
                border: '1px solid var(--border-medium)',
                color: currentPage <= 1 ? 'var(--text-faint)' : 'var(--text-primary)',
                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                fontSize: '12px',
              }}
            >
              Previous
            </button>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                background: currentPage >= totalPages ? 'var(--overlay-1)' : 'var(--overlay-2)',
                border: '1px solid var(--border-medium)',
                color: currentPage >= totalPages ? 'var(--text-faint)' : 'var(--text-primary)',
                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                fontSize: '12px',
              }}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
