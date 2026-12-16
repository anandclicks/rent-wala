"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AuthModal from "@/components/AuthModal";
import { isStaff } from "@/lib/roles";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("signin");

  useEffect(() => {
    // Paint with the last known user at once (the server still checks every action), then refresh it.
    try {
      const cached = JSON.parse(sessionStorage.getItem("prw_user") || "null");
      if (cached?.id) {
        setUser(cached);
        setReady(true);
      }
    } catch {}
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setUser(d.user || null);
        try {
          if (d.user) sessionStorage.setItem("prw_user", JSON.stringify(d.user));
          else sessionStorage.removeItem("prw_user");
        } catch {}
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const openAuth = useCallback((mode = "signin") => {
    setModalMode(mode);
    setModalOpen(true);
  }, []);

  const closeAuth = useCallback(() => setModalOpen(false), []);

  const login = useCallback(
    (profile) => {
      setUser(profile);
      try {
        sessionStorage.setItem("prw_user", JSON.stringify(profile));
      } catch {}
      setModalOpen(false);
      // Team members land straight in their panel, not on the public site.
      if (isStaff(profile?.role)) router.push(profile?.isMainAdmin ? "/admin/main" : "/admin");
    },
    [router]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    try {
      sessionStorage.removeItem("prw_user");
    } catch {}
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, openAuth, closeAuth, login, logout }),
    [user, ready, openAuth, closeAuth, login, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthModal
        open={modalOpen}
        mode={modalMode}
        onClose={closeAuth}
        onLogin={login}
        onSwitchMode={setModalMode}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
