import React, { createContext, useContext, useEffect, useState, useMemo, type ReactNode } from "react";
import { AuthService, type MobileUser, type RegisterPayload, type GoogleAuthPayload } from "../services/auth.service";
import { onAuthExpired } from "../services/api";

interface AuthContextValue {
  user: MobileUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string, deviceLabel?: string) => Promise<MobileUser>;
  register: (payload: RegisterPayload) => Promise<MobileUser>;
  googleLogin: (payload: GoogleAuthPayload) => Promise<MobileUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Listen for automatic token expiration / refresh failures
    const unsubscribe = onAuthExpired(() => {
      setUser(null);
    });

    // Attempt cold-boot session restoration
    AuthService.restoreSession()
      .then((restoredUser) => {
        setUser(restoredUser);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => {
      unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string, deviceLabel?: string) => {
    setIsLoading(true);
    try {
      const loggedInUser = await AuthService.login(email, password, deviceLabel);
      setUser(loggedInUser);
      return loggedInUser;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (payload: RegisterPayload) => {
    setIsLoading(true);
    try {
      const registeredUser = await AuthService.register(payload);
      setUser(registeredUser);
      return registeredUser;
    } finally {
      setIsLoading(false);
    }
  };

  const googleLogin = async (payload: GoogleAuthPayload) => {
    setIsLoading(true);
    try {
      const gUser = await AuthService.googleLogin(payload);
      setUser(gUser);
      return gUser;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await AuthService.logout();
    } finally {
      setUser(null);
      setIsLoading(false);
    }
  };

  const logoutAll = async () => {
    setIsLoading(true);
    try {
      await AuthService.logoutAll();
    } finally {
      setUser(null);
      setIsLoading(false);
    }
  };

  const refreshProfile = async () => {
    if (!user) return;
    try {
      const updated = await AuthService.getCurrentUser();
      setUser(updated);
    } catch {
      // Ignore
    }
  };

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      register,
      googleLogin,
      logout,
      logoutAll,
      refreshProfile,
    }),
    [user, isLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
