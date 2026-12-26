import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import './LoginPage.css';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [totpRequired, setTotpRequired] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const res = await login(email, password, totpRequired ? totpCode.trim() : undefined);
      if (res?.must_change_password || res?.totp_required) {
        navigate('/setup-security');
      } else {
        navigate(location.state?.from || '/');
      }
    } catch (err) {
      if (err.data?.totp_required) {
        setTotpRequired(true);
        setError('Two-factor authentication is enabled for this account — enter the 6-digit code from your authenticator app.');
      } else {
        setError(err.message || 'Authentication failed. Please verify your operator credentials.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <div className="login-badge">
            <span className="status-dot"></span>
            Limiance Protocol • Core Ops
          </div>
          <img
            src="/limiance-wordmark.png"
            alt="Limiance"
            className="logo-icon"
            style={{ height: '36px', width: 'auto', objectFit: 'contain' }}
          />
          <h1>Admin Console</h1>
          <p>Sign in to access privileged exchange operations</p>
        </div>

        {error && (
          <div className="login-error">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="login-form">
          <div className="form-group">
            <label>OPERATOR EMAIL</label>
            <input 
              type="email" 
              value={email} 
              onChange={e => setEmail(e.target.value)} 
              required 
              placeholder="operator@limiance.com"
              autoComplete="email"
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>PASSWORD</label>
            <input 
              type="password" 
              value={password} 
              onChange={e => setPassword(e.target.value)} 
              required 
              placeholder="••••••••••••"
              autoComplete="current-password"
            />
          </div>
          {totpRequired && (
            <div className="form-group">
              <label>TWO-FACTOR CODE</label>
              <input
                type="text"
                value={totpCode}
                onChange={e => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                placeholder="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
              />
            </div>
          )}

          <button type="submit" className="login-btn" disabled={isLoading || (totpRequired && totpCode.length !== 6)}>
            {isLoading ? (
              <>
                <span>Authenticating...</span>
              </>
            ) : totpRequired ? (
              'Verify & Sign In'
            ) : (
              'Sign In to Dashboard'
            )}
          </button>
        </form>

        <div className="login-footer-note">
          Restricted access. All actions are cryptographically signed and permanently recorded in the immutable audit ledger.
        </div>
      </div>
    </div>
  );
}
