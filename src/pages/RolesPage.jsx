import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import './RolesPage.css';
import { ShimmerTableRows } from '../components/Shimmer';

const OPERATOR_ROLES = [
  { id: 'superadmin', name: 'Superadmin', desc: 'Full uncontrolled access to all operations, emergency controls, config, and staff management' },
  { id: 'config_admin', name: 'Config Admin', desc: 'Manage trading fees, RPCs, tokens, trading pairs, and chain parameters' },
  { id: 'finance_admin', name: 'Finance Admin', desc: 'Manage treasury views, withdrawals, deposits, fee tiers, and financial/revenue reports' },
  { id: 'kyc_admin', name: 'KYC Admin', desc: 'Review, approve, reject, and manage KYC/AML queues, limits, and user verification' },
  { id: 'support', name: 'Support Admin', desc: 'Manage support tickets, P2P disputes, user account controls, and operations queues' },
  { id: 'risk', name: 'Risk & Emergency', desc: 'Operate global circuit breakers, kill-switches, market halts, and symbol halts' },
  { id: 'read_only', name: 'Read-Only Admin', desc: 'View-only access across dashboards, wallets, KYC, orders, reports, and audit logs' },
];

export default function RolesPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [operators, setOperators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // New Operator Form state. No password is collected here: the backend
  // generates a temporary password and emails it to the new operator,
  // who must change it and enroll TOTP on first login.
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
        showToast(`Operator ${email} provisioned. Temporary password emailed${res.temp_password_expires_at ? ` (expires ${new Date(res.temp_password_expires_at).toLocaleString()})` : ''} — they must change it and enroll TOTP on first login.`);
      } else {
        showToast(`Operator ${email} created, but the temporary-password email FAILED to send. Use "Resend Temp Password" once SMTP is fixed.`, 'error');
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

      <h2 className="page-title">Operator Accounts & Roles</h2>
      {error && <div className="error-banner">{error}</div>}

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
      </div>

      {/* Operator List */}
      <div className="card">
        <h3 className="card-title">Existing Admin Operators</h3>
        <p className="card-desc">Active staff members authorized to perform platform operations and access internal tools.</p>

        <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-tertiary)' }}>
                <th style={{ padding: '12px' }}>Operator ID</th>
                <th style={{ padding: '12px' }}>Email</th>
                <th style={{ padding: '12px' }}>Role</th>
                <th style={{ padding: '12px' }}>Status</th>
                <th style={{ padding: '12px' }}>Created At</th>
                <th style={{ padding: '12px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <ShimmerTableRows rows={5} cols={6} colWidths={['20%', '30%', '15%', '15%', '20%', '15%']} />
              ) : operators.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    No operators found.
                  </td>
                </tr>
              ) : (
                operators.map((op) => {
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
                            disabled={resendingId === op.id}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '4px',
                              fontSize: '12px',
                              border: '1px solid var(--border-light)',
                              cursor: resendingId === op.id ? 'not-allowed' : 'pointer',
                              background: 'var(--bg-surface-2)',
                              color: 'var(--text-primary)',
                              opacity: resendingId === op.id ? 0.5 : 1,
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
    </div>
  );
}
