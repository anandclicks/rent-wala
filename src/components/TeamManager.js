"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ROLE_LABELS } from "@/lib/roles";
import { api, formatDate } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";

const ROLE_HELP = {
  ADMIN: "Super Admin: everything, including approvals, deletes, settings, import, earnings, rooms and beds. Can add and manage Managers.",
  SECONDARY_ADMIN: "Approve, reject and add listings, update vacant rooms and beds, record rent dues and see owner earnings. Deleting a listing needs the Super Admin's OK.",
  MANAGER: "Add listings. Approving or rejecting a listing is sent to the Super Admin to confirm.",
  SALES_MANAGER: "All leads, assigning leads, owners, visits, bookings and paid plans.",
  SALES_EXECUTIVE: "Only the leads assigned to them: status, notes and visits.",
  SUPPORT: "Read-only view of listings, leads and owners.",
};

/** Team accounts and roles (admins only). */
export default function TeamManager({ embedded = false, onLoaded }) {
  const { user } = useAuth();
  const [staff, setStaff] = useState(null);
  const [assignable, setAssignable] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", mobile: "", role: "MANAGER" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const load = useCallback(() => {
    api("/api/admin/staff")
      .then((d) => {
        setStaff(d.staff);
        setAssignable(d.assignable || []);
        onLoaded?.(d);
      })
      .catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  const run = async (fn, done) => {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await fn();
      if (done) setInfo(done);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const add = (e) => {
    e.preventDefault();
    run(async () => {
      await api("/api/admin/staff", { method: "POST", body: form });
      setForm({ name: "", email: "", mobile: "", role: form.role });
    }, `${form.name} added. They sign in on the site with ${form.email} (email OTP) and open /admin.`);
  };
  const patch = async (s, body, ask) => {
    if (ask && !(await confirmAction(ask))) return;
    run(() => api(`/api/admin/staff/${s.id}`, { method: "PATCH", body }));
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-8">
      {!embedded && (
        <div>
          <h1 className="text-2xl font-bold text-ink">Team</h1>
          <p className="mt-1 text-sm text-muted">
            {user?.isMainAdmin
              ? "Add team members and decide their role. Team members sign in with their email and an OTP, then open /admin."
              : "You can add and manage Managers and the sales and support team. Super Admin and Secondary Admin roles are given only by the Main Admin."}
          </p>
        </div>
      )}

      <form onSubmit={add} className="card grid gap-3 p-5 sm:grid-cols-2">
        <p className="font-semibold text-ink sm:col-span-2">Add a team member</p>
        <label className="block">
          <span className="label">Name</span>
          <input required value={form.name} onChange={set("name")} className="input" />
        </label>
        <label className="block">
          <span className="label">Email (used to sign in)</span>
          <input required type="email" value={form.email} onChange={set("email")} className="input" />
        </label>
        <label className="block">
          <span className="label">Mobile (optional)</span>
          <input value={form.mobile} onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, "").slice(-10) }))} className="input" />
        </label>
        <label className="block">
          <span className="label">Role</span>
          <select value={form.role} onChange={set("role")} className="input">
            {assignable.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-muted">{ROLE_HELP[form.role]}</span>
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Add to team
          </button>
        </div>
      </form>

      {info && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">{info}</p>}
      {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

      {!staff ? (
        <p className="text-muted">Loading...</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-surface text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Open leads</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.id} className={`border-b border-line last:border-0 ${s.blocked ? "opacity-60" : ""}`}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{s.name}{s.locked && " 👑"}</p>
                    <p className="text-xs text-muted">
                      {s.email}
                      {s.mobile ? ` · ${s.mobile}` : ""} · added {formatDate(s.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={s.role}
                      disabled={busy || s.id === user?.id || s.locked || !assignable.includes(s.role)}
                      onChange={(e) =>
                        patch(
                          s,
                          { role: e.target.value },
                          {
                            title: "Change this person's role?",
                            message: `${s.name} becomes ${ROLE_LABELS[e.target.value]} and gets that role's access straight away.`,
                            details: [["From", ROLE_LABELS[s.role]], ["To", ROLE_LABELS[e.target.value]]],
                            confirmLabel: "Change role",
                          }
                        )
                      }
                      className="input h-9 text-sm"
                      aria-label={`Role of ${s.name}`}
                    >
                      {(assignable.includes(s.role) ? assignable : [s.role]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">{s._count.assignedLeads}</td>
                  <td className="px-4 py-3">
                    {s.locked ? (
                      <span className="text-xs font-semibold text-brand">Main Admin (locked)</span>
                    ) : s.id === user?.id ? (
                      <span className="text-xs text-muted">You</span>
                    ) : !assignable.includes(s.role) ? (
                      <span className="text-xs text-muted">Main Admin only</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          patch(
                            s,
                            { blocked: !s.blocked },
                            s.blocked
                              ? { title: "Re-activate this account?", message: `${s.name} can sign in to the admin panel again.`, confirmLabel: "Re-activate" }
                              : {
                                  title: "Deactivate this account?",
                                  message: `${s.name} loses access to the admin panel and their leads become unassigned.`,
                                  confirmLabel: "Deactivate",
                                  tone: "danger",
                                }
                          )
                        }
                        className={`text-sm font-semibold ${s.blocked ? "text-brand" : "text-danger"}`}
                      >
                        {s.blocked ? "Re-activate" : "Deactivate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
