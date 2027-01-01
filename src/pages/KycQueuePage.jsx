import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import './KycQueuePage.css';
import { api } from '../api/client';
import { ShimmerTableRows } from '../components/Shimmer';
import CopyButton from '../components/CopyButton';
import { exportToCsv, formatRelativeAge } from '../utils/adminHelpers';
import { Search, RefreshCw, Download, Clock, CheckCircle2, AlertTriangle, FileCheck } from 'lucide-react';

export default function KycQueuePage() {
  const navigate = useNavigate();
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('PENDING'); // PENDING, VERIFIED, REJECTED, RESUBMIT, or ALL
  const [searchQuery, setSearchQuery] = useState('');
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchCases = async () => {
    setLoading(true);
    try {
      const statusParam = statusFilter === 'ALL' ? '' : statusFilter;
      const res = await api(`/api/kyc?status=${statusParam}&page=${currentPage}&limit=20`);
      const list = (res.submissions || []).map((c) => ({
        id: c.id || c.submission_id || c.SubmissionID || c.ID || '—',
        user_id: c.user_id || c.userId || c.UserID || '—',
        applicant_id: c.applicant_id || c.applicantId || c.ApplicantID || '—',
        status: c.status || c.Status || '',
        submitted_at: c.submitted_at || c.SubmittedAt || c.created_at || c.CreatedAt || null,
        reviewed_at: c.reviewed_at || c.ReviewedAt || null,
      }));
      setCases(list);
      setTotalPages(res.total_pages || 1);
      setTotalRecords(res.total_records ?? list.length);
    } catch (err) {
      console.error('Failed to fetch KYC submissions', err);
      showToast(err.message || 'Failed to fetch KYC queue', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, [statusFilter, currentPage]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((c) =>
      [c.id, c.user_id, c.applicant_id, c.status].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [cases, searchQuery]);

  const kpis = useMemo(() => {
    let pendingCount = 0;
    let verifiedCount = 0;
    let rejectedCount = 0;
    let oldestPendingTs = Infinity;
    cases.forEach((c) => {
      const s = (c.status || '').toUpperCase();
      if (s === 'PENDING') {
        pendingCount += 1;
        if (c.submitted_at) {
          const ts = new Date(c.submitted_at).getTime();
          if (!Number.isNaN(ts) && ts < oldestPendingTs) oldestPendingTs = ts;
        }
      } else if (s === 'VERIFIED' || s === 'APPROVED') {
        verifiedCount += 1;
      } else if (s === 'REJECTED' || s === 'RESUBMIT') {
        rejectedCount += 1;
      }
    });
    return {
      pendingCount,
      verifiedCount,
      rejectedCount,
      oldestWait: oldestPendingTs !== Infinity ? formatRelativeAge(oldestPendingTs) : '—',
    };
  }, [cases]);

  const handleExport = () => {
    if (filteredCases.length === 0) {
      showToast('No KYC cases to export', 'error');
      return;
    }
    exportToCsv(
      `limiance-kyc-${statusFilter.toLowerCase()}-p${currentPage}.csv`,
      ['Submission ID', 'User ID', 'Applicant ID', 'Status', 'Submitted At', 'Reviewed At'],
      filteredCases.map((c) => [c.id, c.user_id, c.applicant_id, c.status, c.submitted_at || '', c.reviewed_at || ''])
    );
    showToast(`Exported ${filteredCases.length} KYC rows`);
  };

  const renderStatus = (status) => {
    const s = (status || 'UNVERIFIED').toUpperCase();
    const className =
      s === 'VERIFIED' || s === 'APPROVED'
        ? 'approved'
        : s === 'REJECTED'
        ? 'rejected'
        : s === 'PENDING'
        ? 'pending'
        : 'on_hold';
    return <span className={`status-badge ${className}`}>{s}</span>;
  };

  return (
    <div className="kyc-queue-page">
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

      <div className="kyc-header" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="kyc-title">KYC Review Queue</h1>
          <p className="kyc-subtitle">Live identity submissions from users connected to Sumsub verification.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleExport}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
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
          <button
            type="button"
            onClick={fetchCases}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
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
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Queue Total ({statusFilter})</span>
            <FileCheck size={14} style={{ color: 'var(--info-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {totalRecords}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Oldest Pending Wait</span>
            <Clock size={14} style={{ color: 'var(--warning-text)' }} />
          </div>
          <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--warning-text)', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
            {kpis.oldestWait}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Verified (Page)</span>
            <CheckCircle2 size={14} style={{ color: 'var(--success-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--success-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.verifiedCount}
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', padding: '14px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Rejected / Resubmit (Page)</span>
            <AlertTriangle size={14} style={{ color: 'var(--danger-text)' }} />
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--danger-text)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
            {kpis.rejectedCount}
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
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '400px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter page by Submission ID, User ID, or Applicant ID..."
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

        <div className="kyc-filters">
          {['PENDING', 'VERIFIED', 'REJECTED', 'RESUBMIT', 'ALL'].map((status) => (
            <button
              key={status}
              className={`kyc-filter-btn ${statusFilter === status ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter(status);
                setCurrentPage(1);
              }}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="kyc-table-container">
        <table className="kyc-table">
          <thead>
            <tr>
              <th>Submission ID</th>
              <th>User ID</th>
              <th>Applicant ID</th>
              <th>Status</th>
              <th>Submitted / Wait</th>
              <th>Reviewed At</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <ShimmerTableRows rows={6} cols={7} colWidths={['20%', '20%', '20%', '12%', '18%', '18%', '12%']} />
            ) : filteredCases.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>
                  No KYC submissions found in this queue.
                </td>
              </tr>
            ) : (
              filteredCases.map((c) => (
                <tr key={c.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span title={c.id}>{String(c.id).slice(0, 14)}…</span>
                      <CopyButton text={c.id} size={11} stopPropagation />
                    </div>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                    {c.user_id && c.user_id !== '—' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <button
                          type="button"
                          onClick={() => navigate(`/users/${c.user_id}`)}
                          style={{ background: 'none', border: 'none', padding: 0, color: 'var(--info-text)', cursor: 'pointer', fontFamily: 'monospace', fontSize: '12px' }}
                        >
                          {String(c.user_id).slice(0, 12)}…
                        </button>
                        <CopyButton text={c.user_id} size={11} stopPropagation />
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px', color: 'var(--text-tertiary)' }}>
                    {c.applicant_id || '—'}
                  </td>
                  <td>{renderStatus(c.status)}</td>
                  <td style={{ fontSize: '12px' }}>
                    {c.submitted_at ? (
                      <>
                        <div style={{ color: String(c.status).toUpperCase() === 'PENDING' ? 'var(--warning-text)' : 'var(--text-secondary)', fontWeight: 600 }}>
                          {formatRelativeAge(c.submitted_at)}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {new Date(c.submitted_at).toLocaleString()}
                        </div>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                    {c.reviewed_at ? new Date(c.reviewed_at).toLocaleString() : '—'}
                  </td>
                  <td>
                    <button className="action-btn view" onClick={() => navigate(`/kyc-queue/${c.id}`)}>
                      Review
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '16px' }}>
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', borderRadius: '4px', border: 'none' }}
          >
            Previous
          </button>
          <span style={{ alignSelf: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
            Page {currentPage} of {totalPages}
          </span>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            style={{ padding: '6px 12px', background: '#374151', color: '#fff', borderRadius: '4px', border: 'none' }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
