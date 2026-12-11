import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, initApi, setToken, setUnauthorizedHandler } from '@/services/api';
import type { Business, Session, User } from '@/services/types';

type RegisterBody = {
  email: string;
  password: string;
  owner_name: string;
  business_name: string;
  business_type: string;
  currency: string;
  city?: string;
  phone?: string;
};

type Ctx = {
  ready: boolean;
  user: User | null;
  business: Business | null;
  login: (email: string, password: string) => Promise<void>;
  register: (b: RegisterBody) => Promise<void>;
  startDemo: (type: 'grocery' | 'medical') => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setSession: (u: User, b: Business) => void;
};

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);

  const logout = useCallback(async () => {
    await setToken(null);
    setUser(null);
    setBusiness(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    (async () => {
      const t = await initApi();
      if (t) {
        try {
          const me = await api<{ user: User; business: Business }>('/api/auth/me');
          setUser(me.user);
          setBusiness(me.business);
        } catch (e: any) {
          if (e?.status === 401) await setToken(null);
          // offline: keep token, screens will show connection errors
          else if (e?.status === 0) setUser({ id: '', email: '', owner_name: '', is_demo: false });
        }
      }
      setReady(true);
    })();
  }, [logout]);

  const apply = async (s: Session) => {
    await setToken(s.access_token);
    setUser(s.user);
    setBusiness(s.business);
  };

  const value: Ctx = {
    ready,
    user,
    business,
    login: async (email, password) => apply(await api<Session>('/api/auth/login', { body: { email, password }, auth: false })),
    register: async (b) => apply(await api<Session>('/api/auth/register', { body: b, auth: false })),
    startDemo: async (type) =>
      apply(await api<Session>('/api/auth/demo', { body: { business_type: type }, auth: false, timeoutMs: 120000 })),
    logout,
    refresh: async () => {
      const me = await api<{ user: User; business: Business }>('/api/auth/me');
      setUser(me.user);
      setBusiness(me.business);
    },
    setSession: (u, b) => {
      setUser(u);
      setBusiness(b);
    },
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
