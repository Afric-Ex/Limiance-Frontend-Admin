import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

const FLAG_KEYS = {
  must_change_password: 'admin_must_change_password',
  totp_required: 'admin_totp_required',
  totp_enabled: 'admin_totp_enabled',
};

function readFlags() {
  return {
    must_change_password: localStorage.getItem(FLAG_KEYS.must_change_password) === '1',
    totp_required: localStorage.getItem(FLAG_KEYS.totp_required) === '1',
    totp_enabled: localStorage.getItem(FLAG_KEYS.totp_enabled) === '1',
  };
}

function storeSession(res) {
  localStorage.setItem('admin_token', res.token);
  if (res.refresh_token) localStorage.setItem('admin_refresh_token', res.refresh_token);
  if (res.role) localStorage.setItem('admin_role', res.role);
  if (res.email) localStorage.setItem('admin_email', res.email);
  const flags = {
    must_change_password: !!res.must_change_password,
    totp_required: !!res.totp_required,
    totp_enabled: !!res.totp_enabled,
  };
  for (const [k, storageKey] of Object.entries(FLAG_KEYS)) {
    localStorage.setItem(storageKey, flags[k] ? '1' : '0');
  }
  return { email: res.email, role: res.role, token: res.token, ...flags };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    const role = localStorage.getItem('admin_role');
    const email = localStorage.getItem('admin_email');

    if (token && role && email) {
      setUser({ email, role, token, ...readFlags() });
      setRoles([role]);
    } else {
      setUser(null);
      setRoles([]);
    }
    setLoading(false);
  }, []);

  const login = async (email, password, totpCode) => {
    const res = await api('/api/login', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        ...(totpCode ? { totp_code: totpCode } : {}),
      }),
    });

    if (res && res.token) {
      const sessionUser = storeSession(res);
      setUser(sessionUser);
      setRoles([res.role]);
    }
    return res;
  };

  // Merge security-state flags (post change-password / TOTP enable) into
  // the in-memory user + storage so ProtectedRoute unlocks immediately.
  const updateSecurityFlags = (partial) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...partial };
      for (const k of Object.keys(FLAG_KEYS)) {
        if (k in partial) localStorage.setItem(FLAG_KEYS[k], partial[k] ? '1' : '0');
      }
      return next;
    });
  };

  const logout = async () => {
    try {
      await api('/api/admin/logout', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: localStorage.getItem('admin_refresh_token') || '' }),
      });
    } catch {
      // Ignore errors on logout
    } finally {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_refresh_token');
      localStorage.removeItem('admin_role');
      localStorage.removeItem('admin_email');
      for (const k of Object.values(FLAG_KEYS)) localStorage.removeItem(k);
      setUser(null);
      setRoles([]);
    }
  };

  const hasRole = (requiredRoles) => {
    if (!user || !user.role) return false;
    if (user.role === 'superadmin' || user.role === 'admin') return true;
    if (!requiredRoles) return true;
    const required = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
    return required.includes(user.role);
  };

  return (
    <AuthContext.Provider value={{ user, roles, loading, login, logout, hasRole, updateSecurityFlags }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
