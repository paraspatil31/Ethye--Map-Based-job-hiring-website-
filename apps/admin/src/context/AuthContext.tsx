import React, { createContext, useContext, useState, useEffect } from "react";
import {
  authApi,
  setAccessToken,
  setReauthToken,
  getAccessToken,
  getReauthToken,
} from "../api/client.js";

interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  status: string;
}

interface AuthContextType {
  user: AdminUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  reauthModalOpen: boolean;
  reauthPendingAction: (() => Promise<void>) | null;
  setUserSession: (user: AdminUser, accessToken: string, reauthToken?: string) => void;
  logout: () => Promise<void>;
  promptReauth: (action: () => Promise<void>) => void;
  closeReauthModal: () => void;
  submitReauth: (password: string, code: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reauthModalOpen, setReauthModalOpen] = useState(false);
  const [reauthPendingAction, setReauthPendingAction] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    // Attempt initial session restore on mount
    authApi
      .getMe()
      .then((data) => {
        setUser(data.user);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const setUserSession = (
    newUser: AdminUser,
    accessToken: string,
    reauthToken?: string
  ) => {
    setAccessToken(accessToken);
    if (reauthToken) setReauthToken(reauthToken);
    setUser(newUser);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setReauthToken(null);
      setUser(null);
    }
  };

  const promptReauth = (action: () => Promise<void>) => {
    setReauthPendingAction(() => action);
    setReauthModalOpen(true);
  };

  const closeReauthModal = () => {
    setReauthModalOpen(false);
    setReauthPendingAction(null);
  };

  const submitReauth = async (password: string, code: string) => {
    const res = await authApi.reauth(password, code);
    setReauthToken(res.reauthToken);
    setReauthModalOpen(false);
    if (reauthPendingAction) {
      await reauthPendingAction();
      setReauthPendingAction(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        reauthModalOpen,
        reauthPendingAction,
        setUserSession,
        logout,
        promptReauth,
        closeReauthModal,
        submitReauth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAdminAuth must be used within an AuthProvider");
  }
  return context;
}
