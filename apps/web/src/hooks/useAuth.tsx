/**
 * Authentication hook for the Adaptive Learning Platform.
 */

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { UserView, Role } from "@al/shared";
import {
  getStoredUser,
  login as authLogin,
  logout as authLogout,
  verifyTfa as authVerifyTfa,
  type LoginResult,
} from "../lib/auth";

interface AuthContextValue {
  user: UserView | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  verifyTfa: (sessionId: string, code: string) => Promise<LoginResult>;
  hasRole: (role: Role) => boolean;
  hasAnyRole: (roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserView | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Initialize auth state from sessionStorage (cookie is HttpOnly, not readable from JS)
    const storedUser = getStoredUser();
    if (storedUser) {
      setUser(storedUser);
    }
    setIsLoading(false);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    const result = await authLogin(email, password);
    if (result.success && result.user) {
      setUser(result.user);
    }
    return result;
  }, []);

  const logout = useCallback(async () => {
    await authLogout();
    setUser(null);
  }, []);

  const verifyTfa = useCallback(async (sessionId: string, code: string): Promise<LoginResult> => {
    const result = await authVerifyTfa(sessionId, code);
    if (result.success && result.user) {
      setUser(result.user);
    }
    return result;
  }, []);

  const hasRole = useCallback(
    (role: Role): boolean => {
      return user?.role === role;
    },
    [user]
  );

  const hasAnyRole = useCallback(
    (roles: Role[]): boolean => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user]
  );

  const value: AuthContextValue = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
    verifyTfa,
    hasRole,
    hasAnyRole,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
