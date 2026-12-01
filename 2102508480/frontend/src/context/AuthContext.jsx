import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

function readCachedUser() {
  try {
    const raw = localStorage.getItem('teammate_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const hasToken = Boolean(localStorage.getItem('teammate_token'));
  const cachedUser = hasToken ? readCachedUser() : null;

  const [user, setUser] = useState(cachedUser);
  const [loading, setLoading] = useState(hasToken && !cachedUser);

  const persistUser = (u) => {
    setUser(u);
    if (u) {
      localStorage.setItem('teammate_user', JSON.stringify(u));
    } else {
      localStorage.removeItem('teammate_user');
    }
  };

  const fetchCurrentUser = async () => {
    const token = localStorage.getItem('teammate_token');
    if (!token) {
      persistUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      persistUser(data);
    } catch (err) {
      if (err?.response?.status === 401) {
        localStorage.removeItem('teammate_token');
        persistUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('teammate_token', data.access_token);
    persistUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('teammate_token', data.access_token);
    persistUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('teammate_token');
    persistUser(null);
  };

  const updateUser = (updated) => {
    persistUser(updated);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, updateUser, refreshUser: fetchCurrentUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
