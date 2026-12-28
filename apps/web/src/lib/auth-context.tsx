'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getDefaultDashboardConfigForRole,
  RoleCode,
  RoleDashboardConfig,
  UserSummary,
} from '@minecolabs/shared';
import {
  apiFetch,
  AUTH_EXPIRED_EVENT,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from './api';

export interface PovPreviewState {
  label: string;
  role: RoleCode;
  permissions: string[];
  dashboardConfig: RoleDashboardConfig;
  userId?: string;
}

interface AuthContextValue {
  user: UserSummary | null;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
  effectiveRole: RoleCode | null;
  effectiveDashboardConfig: RoleDashboardConfig | null;
  povPreview: PovPreviewState | null;
  setPovPreview: (preview: PovPreviewState | null) => void;
  clearPovPreview: () => void;
  login: (email: string, password: string) => Promise<UserSummary>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<UserSummary | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [povPreview, setPovPreviewState] = useState<PovPreviewState | null>(null);

  const setPovPreview = useCallback(
    (preview: PovPreviewState | null) => {
      if (preview && user?.role !== RoleCode.SUPER_ADMIN) return;
      setPovPreviewState(preview);
    },
    [user?.role],
  );

  const clearPovPreview = useCallback(() => {
    setPovPreviewState(null);
  }, []);

  const refreshMe = useCallback(async (): Promise<UserSummary | null> => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setPovPreviewState(null);
      return null;
    }
    try {
      const me = await apiFetch<UserSummary>('/auth/me');
      setUser(me);
      if (me.role !== RoleCode.SUPER_ADMIN) {
        setPovPreviewState(null);
      }
      return me;
    } catch {
      clearTokens();
      setUser(null);
      setPovPreviewState(null);
      return null;
    }
  }, []);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    refreshMe().finally(() => setIsLoading(false));
  }, [refreshMe]);

  // Immediately clear stale auth state if single-flight token refresh fails
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onExpired = () => {
      setUser(null);
      setPovPreviewState(null);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.role === RoleCode.SUPER_ADMIN && povPreview) {
        return povPreview.permissions.includes(permission);
      }
      if (user.role === RoleCode.SUPER_ADMIN) return true;
      return (user.permissions ?? []).includes(permission);
    },
    [user, povPreview],
  );

  const effectiveRole = useMemo<RoleCode | null>(() => {
    if (!user) return null;
    if (user.role === RoleCode.SUPER_ADMIN && povPreview) {
      return povPreview.role;
    }
    return user.role;
  }, [user, povPreview]);

  const effectiveDashboardConfig = useMemo<RoleDashboardConfig | null>(() => {
    if (!user) return null;
    if (user.role === RoleCode.SUPER_ADMIN && povPreview) {
      return povPreview.dashboardConfig;
    }
    if (user.dashboardConfig) return user.dashboardConfig;
    return getDefaultDashboardConfigForRole(user.role);
  }, [user, povPreview]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{
      accessToken: string;
      refreshToken: string;
      user: UserSummary;
    }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    );
    setTokens(res.accessToken, res.refreshToken);
    setPovPreviewState(null);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) {
        await apiFetch('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // always clear local session even if server unreachable
    } finally {
      clearTokens();
      setPovPreviewState(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        hasPermission,
        effectiveRole,
        effectiveDashboardConfig,
        povPreview,
        setPovPreview,
        clearPovPreview,
        login,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
