import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

// Forced first-login security setup (temporary password accounts) and
// voluntary TOTP enrollment for existing operators. The backend enforces
// the same restriction server-side: until the password is changed and
// TOTP is enabled, every other route returns 403.
export default function SecuritySetupPage() {
  const { user, updateSecurityFlags, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  const [totpSecret, setTotpSecret] = useState('');
  const [totpUrl, setTotpUrl] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpError, setTotpError] = useState('');
  const [totpMsg, setTotpMsg] = useState('');

  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!user.must_change_password && !user.totp_required && user.totp_enabled) {
    return <Navigate to="/" replace />;
  }

  const inputStyle = {
    width: '100%', padding: '10px 12px', background: 'var(--bg-surface-2)',
    border: '1px solid var(--border-light)', color: 'var(--text-primary)',
    borderRadius: '6px', boxSizing: 'border-box',
  };
  const labelStyle = { display: 'block', fontSize: '13px', color: 'var(--text-tertiary)', marginBottom: '6px' };
  const btnStyle = {
    padding: '10px 18px', background: 'var(--primary-solid)', color: '#fff',
    border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer',
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwMsg('');
    if (newPassword.length < 12) {
      setPwError('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const res = await api('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      updateSecurityFlags({
        must_change_password: false,
        totp_required: !!res.totp_required,
        totp_enabled: !!res.totp_enabled,
      });
      setPwMsg('Password changed. Now enroll two-factor authentication below.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      if (!res.totp_required) navigate('/');
    } catch (err) {
      setPwError(err.message || 'Failed to change password.');
    } finally {
      setPwBusy(false);
    }
  };

  const handleTotpSetup = async () => {
    setTotpError('');
    setTotpMsg('');
    setTotpBusy(true);
    try {
      const res = await api('/api/auth/totp/setup', { method: 'POST', body: JSON.stringify({}) });
      setTotpSecret(res.secret || '');
      setTotpUrl(res.otpauth_url || '');
    } catch (err) {
      setTotpError(err.message || 'Failed to start TOTP setup.');
    } finally {
      setTotpBusy(false);
    }
  };

  const handleTotpEnable = async (e) => {
    e.preventDefault();
    setTotpError('');
    setTotpMsg('');
    setTotpBusy(true);
    try {
      await api('/api/auth/totp/enable', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      updateSecurityFlags({ totp_required: false, totp_enabled: true });
      setTotpMsg('Two-factor authentication enabled. Redirecting to dashboard…');
      setTotpSecret('');
      setTotpUrl('');
      setTotpCode('');
      setTimeout(() => navigate('/'), 600);
    } catch (err) {
      setTotpError(err.message || 'Invalid TOTP code. Try the current code shown in your app.');
    } finally {
      setTotpBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', padding: '2rem 1rem' }}>
      <h2 className="page-title">Security Setup</h2>
      <p style={{ color: 'var(--text-tertiary)', fontSize: '14px', marginBottom: '1.5rem' }}>
        {user.must_change_password || user.totp_required
          ? 'Your account was created with a temporary password. Complete both steps below before full access is granted.'
          : 'Enroll two-factor authentication to protect your operator account.'}
      </p>

      {user.must_change_password && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h3 className="card-title">Step 1 — Change your temporary password</h3>
          {pwError && <div className="error-banner">{pwError}</div>}
          {pwMsg && <div style={{ color: 'var(--success-text)', marginBottom: '1rem' }}>{pwMsg}</div>}
          <form onSubmit={handleChangePassword} style={{ display: 'grid', gap: '14px', marginTop: '1rem' }}>
            <div>
              <label style={labelStyle}>Current (temporary) password</label>
              <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required autoComplete="current-password" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>New password (min 12 characters)</label>
              <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={12} autoComplete="new-password" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Confirm new password</label>
              <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required autoComplete="new-password" style={inputStyle} />
            </div>
            <button type="submit" disabled={pwBusy} style={btnStyle}>
              {pwBusy ? 'Changing…' : 'Change Password'}
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">{user.must_change_password ? 'Step 2 — ' : ''}Two-factor authentication (TOTP)</h3>
        {user.totp_enabled ? (
          <p style={{ color: 'var(--success-text)', marginTop: '0.75rem' }}>✓ Two-factor authentication is active for your account.</p>
        ) : (
          <>
            {totpError && <div className="error-banner">{totpError}</div>}
            {totpMsg && <div style={{ color: 'var(--success-text)', marginBottom: '1rem' }}>{totpMsg}</div>}
            {!totpSecret ? (
              <div style={{ marginTop: '1rem' }}>
                <p style={{ color: 'var(--text-tertiary)', fontSize: '14px', marginBottom: '1rem' }}>
                  Click below to generate your TOTP secret, then add it to your authenticator app
                  (Google Authenticator, Authy, 1Password, …) as a manual entry key.
                </p>
                <button type="button" onClick={handleTotpSetup} disabled={totpBusy} style={btnStyle}>
                  {totpBusy ? 'Generating…' : 'Begin TOTP Setup'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleTotpEnable} style={{ display: 'grid', gap: '14px', marginTop: '1rem' }}>
                <div>
                  <label style={labelStyle}>Secret key (enter manually in your authenticator app)</label>
                  <input value={totpSecret} readOnly onFocus={(e) => e.target.select()} style={{ ...inputStyle, fontFamily: 'monospace' }} />
                </div>
                {totpUrl && (
                  <div>
                    <label style={labelStyle}>Or open this otpauth link on a phone with an authenticator app</label>
                    <a href={totpUrl} style={{ color: 'var(--accent-blue)', fontSize: '13px', wordBreak: 'break-all' }}>{totpUrl}</a>
                  </div>
                )}
                <div>
                  <label style={labelStyle}>Enter the current 6-digit code to verify & enable</label>
                  <input
                    type="text"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123456"
                    style={inputStyle}
                  />
                </div>
                <button type="submit" disabled={totpBusy || totpCode.length !== 6} style={btnStyle}>
                  {totpBusy ? 'Verifying…' : 'Verify & Enable TOTP'}
                </button>
              </form>
            )}
          </>
        )}
      </div>

      <button
        type="button"
        onClick={logout}
        style={{ marginTop: '1.5rem', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '13px' }}
      >
        Sign out instead
      </button>
    </div>
  );
}
