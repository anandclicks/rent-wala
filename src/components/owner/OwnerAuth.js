"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

const post = async (url, body) => {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error || "Something went wrong");
  return data;
};

const field = "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-brand";

/** Owner sign-up (details → email OTP → set password), login, and forgot password. */
export default function OwnerAuth({ onDone }) {
  const [mode, setMode] = useState("login"); // login | signup | reset
  const [step, setStep] = useState("details"); // details | otp | password
  const [f, setF] = useState({ name: "", mobile: "", email: "", otp: "", password: "", confirm: "" });
  const [token, setToken] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const purpose = mode === "signup" ? "owner-signup" : "owner-reset";
  const switchMode = (m) => { setMode(m); setStep("details"); setErr(""); setInfo(""); };

  const run = (fn) => async (e) => {
    e?.preventDefault();
    setErr(""); setInfo(""); setBusy(true);
    try { await fn(); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  const login = run(async () => {
    const d = await post("/api/owner/auth/login", { email: f.email, password: f.password });
    onDone(d.user);
  });

  const sendOtp = run(async () => {
    const d = await post("/api/owner/auth/send-otp", { email: f.email, purpose, name: f.name || undefined, mobile: f.mobile || undefined });
    setDevOtp(d.devOtp || "");
    setStep("otp");
    setCooldown(30);
    setInfo("OTP sent to your email. It is valid for 5 minutes.");
  });

  const verify = run(async () => {
    const d = await post("/api/owner/auth/verify-otp", { email: f.email, otp: f.otp, purpose, name: f.name || undefined, mobile: f.mobile || undefined });
    setToken(d.signupToken);
    setStep("password");
  });

  const setPassword = run(async () => {
    if (f.password !== f.confirm) throw new Error("Passwords do not match");
    const d = await post("/api/owner/auth/set-password", { signupToken: token, password: f.password });
    onDone(d.user);
  });

  const submit = mode === "login" ? login : step === "details" ? sendOtp : step === "otp" ? verify : setPassword;
  const title = mode === "login" ? "Owner login" : mode === "signup" ? "Create owner account" : "Reset password";

  return (
    <form onSubmit={submit} className="card mx-auto w-full max-w-md space-y-4 p-6 shadow-card sm:p-8">
      <div>
        <h1 className="text-xl font-bold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-muted">List your property free. Manage leads and bookings from one dashboard.</p>
      </div>

      {(mode === "login" || step === "details") && (
        <>
          {mode === "signup" && (
            <>
              <input className={field} placeholder="Full name" value={f.name} onChange={set("name")} required />
              <input className={field} placeholder="Mobile number (10 digits)" inputMode="numeric" maxLength={10} value={f.mobile} onChange={set("mobile")} required />
            </>
          )}
          <input className={field} type="email" placeholder="Email address" value={f.email} onChange={set("email")} required />
          {mode === "login" && (
            <input className={field} type="password" placeholder="Password" value={f.password} onChange={set("password")} required />
          )}
        </>
      )}

      {mode !== "login" && step === "otp" && (
        <div className="space-y-2">
          <input className={field} placeholder="6-digit OTP" inputMode="numeric" maxLength={6} value={f.otp} onChange={set("otp")} autoFocus required />
          {devOtp && <p className="text-xs text-muted">Dev OTP: {devOtp}</p>}
          <button type="button" disabled={cooldown > 0 || busy} onClick={sendOtp} className="text-xs font-semibold text-brand disabled:text-muted">
            {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
          </button>
        </div>
      )}

      {mode !== "login" && step === "password" && (
        <>
          <input className={field} type="password" placeholder="New password (8+ chars, letter and number)" value={f.password} onChange={set("password")} required />
          <input className={field} type="password" placeholder="Confirm password" value={f.confirm} onChange={set("confirm")} required />
        </>
      )}

      {info && <p className="text-sm text-success">{info}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}

      <button type="submit" disabled={busy} className="btn btn-primary btn-lg w-full">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {mode === "login" ? "Log in" : step === "details" ? "Send OTP" : step === "otp" ? "Verify OTP" : "Save password"}
      </button>

      <div className="flex flex-wrap justify-between gap-2 text-sm">
        {mode === "login" ? (
          <>
            <button type="button" className="font-semibold text-brand" onClick={() => switchMode("signup")}>New owner? Sign up</button>
            <button type="button" className="text-muted" onClick={() => switchMode("reset")}>Forgot password?</button>
          </>
        ) : (
          <button type="button" className="font-semibold text-brand" onClick={() => switchMode("login")}>Back to login</button>
        )}
      </div>
    </form>
  );
}
