import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import './RolesPage.css';
import { ShimmerTableRows } from '../components/Shimmer';

const OPERATOR_ROLES = [
  {
    id: 'superadmin',
    name: 'Superadmin',
    badgeColor: '#7c3aed',
    desc: 'Unrestricted access across all routes, N-of-M Pending Approvals, Operator Provisioning, and Treasury sweeps/policies.',
    covers: [
      'Staff & RBAC (/operators, /admin/pending-approvals)',
      'Treasury Sweeps & Policies (/treasury)',
      'All Emergency, Config, Finance, KYC & Support routes',
    ],
  },
  {
    id: 'config_admin',
    name: 'Config Admin',
    badgeColor: '#2563eb',
    desc: 'Platform configuration: tokens, trading pairs, prices, networks/RPCs, fee tiers, withdrawal rules, and KYC rules.',
    covers: [
      'Markets & Listings (/tokens, /pairs, /prices, /networks)',
      'Financial & KYC Rules (/fee-tiers, /withdrawal-rules)',
      'Launchpad, Collection Accounts & Markets Analytics',
    ],
  },
  {
    id: 'finance_admin',
    name: 'Finance Admin',
    badgeColor: '#059669',
    desc: 'Custody & settlement operations: deposits/withdrawals queues, financial reports, fee rules, and collection accounts.',
    covers: [
      'Deposits, Withdrawals & On-chain Ledgers',
      'Treasury Read, Collection Accounts & Financial Reports',
      'Fee Tiers, Withdrawal Rules, Launchpad & Audit Logs',
    ],
  },
  {
    id: 'kyc_admin',
    name: 'KYC Admin',
    badgeColor: '#d97706',
    desc: 'Identity & compliance: KYC verification queue (approve/reject/reset), user compliance, and KYC tier configuration.',
    covers: [
      'KYC Queue (/kyc-queue) & Compliance Decisions',
      'User Accounts & KYC/AML Configuration',
      'Audit Logs & Operations Read',
    ],
  },
  {
    id: 'support',
    name: 'Support Admin',
    badgeColor: '#0284c7',
    desc: 'Customer & P2P operations: support tickets, FAQs, P2P disputes, user accounts, and order/futures/margin inspection.',
    covers: [
      'Support Tickets, FAQs & P2P Disputes',
      'User Accounts, Orders Explorer & Launchpad',
      'Futures/Margin Ops, Treasury Read & Audit Logs',
    ],
  },
  {
    id: 'risk',
    name: 'Risk & Emergency',
    badgeColor: '#dc2626',
    desc: 'Exchange safety & derivatives risk: global circuit breakers, kill-switches, market/pair halts, and risk limits.',
    covers: [
      'Emergency Controls (/emergency/*, /system/trading-halt)',
      'Futures & Margin Specs / Risk Limits',
      'P2P Disputes, Markets Analytics & Treasury Read',
    ],
  },
  {
    id: 'read_only',
    name: 'Read-Only Admin',
    badgeColor: '#6b7280',
    desc: 'Non-mutating audit & observer access across dashboards, ledgers, KYC, support, markets, and audit logs.',
    covers: [
      'View Dashboards, Orders, Wallets & Audit Logs',
      'View KYC Queue, Support Tickets & Launchpad',
      'Zero write, approve, sweep, or halt permissions',
    ],
  },
];

const COVERAGE_MATRIX = [
  { domain: 'Staff & Pending Approvals', superadmin: 'Full', config_admin: '—', finance_admin: '—', kyc_admin: '—', support: '—', risk: '—', read_only: '—' },
  { domain: 'Emergency & Circuit Breakers', superadmin: 'Full', config_admin: '—', finance_admin: '—', kyc_admin: '—', support: '—', risk: 'Full', read_only: '—' },
  { domain: 'Tokens, Pairs, Prices & RPCs', superadmin: 'Full', config_admin: 'Full', finance_admin: 'Read', kyc_admin: '—', support: 'Read', risk: 'Read', read_only: 'Read' },
  { domain: 'Treasury Sweeps & Policies', superadmin: 'Full', config_admin: 'Read', finance_admin: 'Read', kyc_admin: '—', support: 'Read', risk: 'Read', read_only: 'Read' },
  { domain: 'Deposits, Withdrawals & Fees', superadmin: 'Full', config_admin: 'Rules', finance_admin: 'Full', kyc_admin: '—', support: 'Read', risk: '—', read_only: 'Read' },
  { domain: 'KYC Queue & AML Rules', superadmin: 'Full', config_admin: 'Rules', finance_admin: '—', kyc_admin: 'Full', support: 'Read', risk: '—', read_only: 'Read' },
  { domain: 'Support Tickets, FAQs & P2P', superadmin: 'Full', config_admin: '—', finance_admin: '—', kyc_admin: '—', support: 'Full', risk: 'P2P', read_only: 'Read' },
  { domain: 'Futures & Margin Risk Ops', superadmin: 'Full', config_admin: '—', finance_admin: '—', kyc_admin: '—', support: 'Ops', risk: 'Full', read_only: '—' },
];

export default function RolesPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [operators, setOperators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  // New Operator Form state
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('support');
  const [creating, setCreating] = useState(false);
  const [resendingId, setResendingId] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchOperators = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api('/api/operators');
      setOperators(res.operators || []);
    } catch (err) {
      console.error('Failed to fetch operators', err);
      setError(err.message || 'Failed to load operators from Admin API');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOperators();
  }, []);

  const handleCreateOperator = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      showToast('Operator email is required.', 'error');
      return;
    }

    setCreating(true);
    try {
      const res = await api('/api/operators', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), role }),
      });
      if (res.temporary_password_sent) {
        showToast(
          `Operator ${email} provisioned. Temporary password emailed${
            res.temp_password_expires_at ? ` (expires ${new Date(res.temp_password_expires_at).toLocaleString()})` : ''
          } — they must change it and enroll TOTP on first login.`
        );
      } else {
        showToast(
          `Operator ${email} created, but the temporary-password email FAILED to send. Use "Resend Temp Password" once SMTP is fixed.`,
          'error'
        );
      }
      setEmail('');
      setRole('support');
      fetchOperators();
    } catch (err) {
      showToast(err.message || 'Failed to create operator', 'error');
    } finally {
      setCreating(false);
    }
  };

  const resendTempPassword = async (operator) => {
    const ok = await confirm({
      title: 'Resend Temporary Password',
      message: `Generate a fresh temporary password for ${operator.email} and email it? Their current password will stop working, and they will again be required to change password + (re)confirm TOTP setup on next login if TOTP is not yet enabled.`,
      confirmText: 'Resend Temp Password',
      variant: 'danger',
    });
    if (!ok) return;

    setResendingId(operator.id);
    try {
      const res = await api(`/api/operators/${operator.id}/resend-temp-password`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (res.temporary_password_sent) {
        showToast(`Fresh temporary password emailed to ${operator.email}.`);
      } else {
        showToast(`Temporary password reset for ${operator.email}, but the email FAILED to send. Check SMTP configuration.`, 'error');
      }
      fetchOperators();
    } catch (err) {
      showToast(err.message || 'Failed to resend temporary password', 'error');
    } finally {
      setResendingId(null);
    }
  };

  const toggleOperatorActive = async (operator) => {
    const nextState = !operator.is_active;
    const ok = await confirm({
      title: nextState ? 'Reactivate Operator' : 'Deactivate Operator',
      message: nextState
        ? `Re-activate operator ${operator.email}? They will regain access to their assigned operational permissions.`
        : `Deactivate operator ${operator.email}? They will immediately lose access to all admin tools and active sessions will be terminated.`,
      confirmText: nextState ? 'Reactivate' : 'Deactivate Operator',
      variant: nextState ? 'success' : 'danger',
    });
    if (!ok) return;

    try {
      await api(`/api/operators/${operator.id}/active`, {
        method: 'PATCH',
        body: JSON.stringify({ active: nextState }),
      });
      showToast(`Operator ${operator.email} is now ${nextState ? 'Active' : 'Disabled'}.`);
      setOperators((prev) =>
        prev.map((op) => (op.id === operator.id ? { ...op, is_active: nextState } : op))
      );
    } catch (err) {
      showToast(err.message || 'Failed to update operator status', 'error');
    }
  };

  const selectedRoleMeta = OPERATOR_ROLES.find((r) => r.id === role);
  const activeCount = operators.filter((o) => o.is_active).length;
  const totpEnrolledCount = operators.filter((o) => !o.totp_required && o.totp_enabled).length;
  const pendingOnboardingCount = operators.filter((o) => o.must_change_password || o.totp_required).length;

  const filteredOperators = operators.filter((op) => {
    const matchesRole = roleFilter === 'ALL' || op.role === roleFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch = !q || String(op.email || '').toLowerCase().includes(q) || String(op.id || '').toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  const cellColor = (val) => {
    if (val === 'Full') return '#34d399';
    if (val === 'Read') return '#60a5fa';
    if (val === '—') return 'var(--text-tertiary)';
    return '#fbbf24';
  };

  return (
    <div className="roles-page">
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

      <h2 className="page-title">Operator Accounts &amp; Roles</h2>
      {error && <div className="error-banner">{error}</div>}

      {/* KPI Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '1.5rem' }}>
        <div className="card" style={{ margin: 0, padding: '1rem 1.25rem' }}>
          <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: 600 }}>Total Operators</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#fff', marginTop: '4px' }}>{operators.length}</div>
        </div>
        <div className="card" style={{ margin: 0, padding: '1rem 1.25rem' }}>
          <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: 600 }}>Active Accounts</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#34d399', marginTop: '4px' }}>{activeCount}</div>
        </div>
        <div className="card" style={{ margin: 0, padding: '1rem 1.25rem' }}>
          <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: 600 }}>TOTP Enrolled</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#60a5fa', marginTop: '4px' }}>{totpEnrolledCount} / {operators.length}</div>
        </div>
        <div className="card" style={{ margin: 0, padding: '1rem 1.25rem' }}>
          <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: 600 }}>Pending Onboarding</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: pendingOnboardingCount > 0 ? '#fbbf24' : 'var(--text-secondary)', marginTop: '4px' }}>{pendingOnboardingCount}</div>
        </div>
      </div>

      {/* Provision New Operator (Superadmin only) */}
      <div className="card">
        <h3 className="card-title">Provision New Admin Operator</h3>
        <p className="card-desc">
          Admin accounts are created strictly by internal invitation. A temporary password is emailed to the new
          operator, who must change it and enroll two-factor authentication (TOTP) on first login before full access.
        </p>

        <form onSubmit={handleCreateOperator} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginTop: '1rem', alignItems: 'end' }}>
          <div>
            <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-tertiary)', marginBottom: '6px' }}>Operator Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@limiance.com"
              required
              style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border-light)', color: 'var(--text-primary)', borderRadius: '6px', boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-tertiary)', marginBottom: '6px' }}>System Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border-light)', color: 'var(--text-primary)', borderRadius: '6px', boxSizing: 'border-box' }}
            >
              {OPERATOR_ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              type="submit"
              disabled={creating}
              style={{
                width: '100%',
                padding: '10px 18px',
                background: 'var(--primary-solid)',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              {creating ? 'Provisioning...' : 'Provision Operator'}
            </button>
          </div>
        </form>

        {selectedRoleMeta && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '6px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-light)', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            <strong style={{ color: '#fff' }}>{selectedRoleMeta.name} Scope:</strong> {selectedRoleMeta.desc}
          </div>
        )}
      </div>

      {/* Operator List */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 className="card-title">Existing Admin Operators</h3>
            <p className="card-desc" style={{ marginBottom: 0 }}>
              Active staff members authorized to perform platform operations and access internal tools.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="Search email or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ padding: '8px 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border-light)', color: 'var(--text-primary)', borderRadius: '6px', fontSize: '13px' }}
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              style={{ padding: '8px 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border-light)', color: 'var(--text-primary)', borderRadius: '6px', fontSize: '13px' }}
            >
              <option value="ALL">All Roles</option>
              {OPERATOR_ROLES.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-tertiary)' }}>
                <th style={{ padding: '12px' }}>Operator ID</th>
                <th style={{ padding: '12px' }}>Email</th>
                <th style={{ padding: '12px' }}>Role</th>
                <th style={{ padding: '12px' }}>Status &amp; Security</th>
                <th style={{ padding: '12px' }}>Created At</th>
                <th style={{ padding: '12px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <ShimmerTableRows rows={5} cols={6} colWidths={['20%', '30%', '15%', '15%', '20%', '15%']} />
              ) : filteredOperators.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    No operators match the current filter.
                  </td>
                </tr>
              ) : (
                filteredOperators.map((op) => {
                  const isCurrent = op.email === user?.email;
                  return (
                    <tr key={op.id} style={{ borderBottom: '1px solid var(--border-medium)' }}>
                      <td style={{ padding: '12px', fontFamily: 'monospace', color: 'var(--text-tertiary)', fontSize: '12px' }}>
                        {op.id}
                      </td>
                      <td style={{ padding: '12px', fontWeight: '500', color: 'var(--text-primary)' }}>
                        {op.email} {isCurrent && <span style={{ color: 'var(--accent-blue)', fontSize: '11px' }}>(You)</span>}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            background: op.role === 'superadmin' ? '#7c3aed22' : '#2563eb22',
                            color: op.role === 'superadmin' ? 'var(--accent-purple)' : 'var(--accent-blue)',
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            fontSize: '12px',
                            fontWeight: '600',
                            border: `1px solid ${op.role === 'superadmin' ? '#7c3aed55' : '#2563eb55'}`,
                          }}
                        >
                          {op.role}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            color: op.is_active ? 'var(--success-text)' : 'var(--danger-text)',
                            fontWeight: '600',
                            fontSize: '13px',
                          }}
                        >
                          {op.is_active ? 'Active' : 'Disabled'}
                        </span>
                        {op.must_change_password && (
                          <span style={{ display: 'block', color: 'var(--warning-text, #d97706)', fontSize: '11px', fontWeight: '600', marginTop: '2px' }}>
                            Password change pending
                          </span>
                        )}
                        {op.totp_required && (
                          <span style={{ display: 'block', color: 'var(--warning-text, #d97706)', fontSize: '11px', fontWeight: '600', marginTop: '2px' }}>
                            TOTP setup pending
                          </span>
                        )}
                        {!op.totp_required && op.totp_enabled && (
                          <span style={{ display: 'block', color: 'var(--success-text)', fontSize: '11px', fontWeight: '600', marginTop: '2px' }}>
                            TOTP enabled
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px', color: 'var(--text-tertiary)', fontSize: '12px' }}>
                        {op.created_at ? new Date(op.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}>
                          <button
                            onClick={() => toggleOperatorActive(op)}
                            disabled={isCurrent}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '4px',
                              fontSize: '12px',
                              border: 'none',
                              cursor: isCurrent ? 'not-allowed' : 'pointer',
                              background: op.is_active ? 'var(--danger-solid)' : 'var(--success-solid)',
                              color: '#fff',
                              opacity: isCurrent ? 0.4 : 1,
                            }}
                          >
                            {op.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            onClick={() => resendTempPassword(op)}
                            disabled={isCurrent || resendingId === op.id}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '4px',
                              fontSize: '12px',
                              border: '1px solid var(--border-light)',
                              cursor: isCurrent || resendingId === op.id ? 'not-allowed' : 'pointer',
                              background: 'var(--bg-surface-2)',
                              color: 'var(--text-primary)',
                              opacity: isCurrent || resendingId === op.id ? 0.45 : 1,
                            }}
                          >
                            {resendingId === op.id ? 'Sending…' : 'Resend Temp Password'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Definitions & Coverage */}
      <div className="card">
        <h3 className="card-title">Role Definitions &amp; Operational Coverage</h3>
        <p className="card-desc">
          Enforced server-side by the Admin RBAC middleware. Every role below maps directly to its permitted route groups.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '12px', marginTop: '1rem' }}>
          {OPERATOR_ROLES.map((r) => {
            const count = operators.filter((op) => op.role === r.id && op.is_active).length;
            return (
              <div
                key={r.id}
                style={{
                  background: '#181a22',
                  border: '1px solid rgba(255,255,255,0.07)',
                  borderRadius: '8px',
                  padding: '1rem 1.15rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        background: `${r.badgeColor}22`,
                        color: '#fff',
                        border: `1px solid ${r.badgeColor}66`,
                        padding: '2px 9px',
                        borderRadius: '9999px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                      }}
                    >
                      {r.id}
                    </span>
                    <strong style={{ fontSize: '14px', color: '#fff' }}>{r.name}</strong>
                  </div>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-tertiary)' }}>{count} active</span>
                </div>
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {r.desc}
                </p>
                <ul style={{ margin: '4px 0 0', paddingLeft: '16px', fontSize: '12px', color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
                  {r.covers.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Permission Matrix Table */}
        <h4 style={{ margin: '1.5rem 0 0.75rem', fontSize: '13.5px', color: '#fff' }}>Permission Coverage Matrix</h4>
        <div style={{ overflowX: 'auto', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '8px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#14161e', borderBottom: '1px solid var(--border-light)', color: 'var(--text-tertiary)' }}>
                <th style={{ padding: '10px 12px' }}>Platform Domain</th>
                {OPERATOR_ROLES.map((r) => (
                  <th key={r.id} style={{ padding: '10px 10px', textAlign: 'center', fontFamily: 'monospace' }}>{r.id}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COVERAGE_MATRIX.map((row) => (
                <tr key={row.domain} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '9px 12px', fontWeight: 500, color: 'var(--text-primary)' }}>{row.domain}</td>
                  {OPERATOR_ROLES.map((r) => {
                    const val = row[r.id];
                    return (
                      <td key={r.id} style={{ padding: '9px 10px', textAlign: 'center', fontWeight: 700, color: cellColor(val) }}>
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
