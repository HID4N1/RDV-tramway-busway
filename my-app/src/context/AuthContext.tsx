import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import * as authApi from '../services/AuthApi';
import { clearUnauthorizedHandler, setUnauthorizedHandler } from '../services/authEvents';

type AuthUser = authApi.AuthUser;

type AuthState = {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
};

type AuthContextValue = AuthState & {
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: false,
  });

  const login = useCallback(async (username: string, password: string) => {
    const res = await authApi.login(username, password);
    setState({
      user: res.user,
      accessToken: res.access,
      refreshToken: res.refresh,
      isLoading: false,
    });
  }, []);

  const logout = useCallback(() => {
    setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isLoading: false,
    });
  }, []);

  useEffect(() => {
    // Centralize 401 handling: any API service can call `notifyUnauthorized()`.
    // We first try to refresh the access token using the stored refresh token.
    // If refresh fails or we don't have a refresh token, we force a logout.
    setUnauthorizedHandler(async () => {
      // No refresh token available => nothing we can do, log out.
      if (!state.refreshToken) {
        logout();
        return;
      }

      try {
        const res = await authApi.refreshToken(state.refreshToken);
        // Only update the access token; keep the current user & refresh token.
        setState((prev) => ({
          ...prev,
          accessToken: res.access,
          isLoading: false,
        }));
      } catch {
        // Refresh failed (expired / revoked refresh token, network error, etc.)
        // In this case, we clear auth state so the user is taken back to login.
        logout();
      }
    });
    return () => {
      clearUnauthorizedHandler();
    };
  }, [state.refreshToken, logout]);

  const value: AuthContextValue = {
    ...state,
    login,
    logout,
    isAuthenticated: !!state.user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
