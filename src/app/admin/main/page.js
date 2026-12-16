"use client";

import Link from "next/link";
import { useState } from "react";
import { Crown, ShieldCheck, UserCog, Users } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import TeamManager from "@/components/TeamManager";
import { ROLE_LABELS } from "@/lib/roles";
import { formatDate } from "@/lib/client-api";

const LEVELS = [
  { role: "ADMIN", icon: ShieldCheck, text: "Everything in the panel. Can add and manage Managers." },
  { role: "SECONDARY_ADMIN", icon: UserCog, text: "Approve, reject, add listings, rooms and beds, rent dues, earnings." },
  { role: "MANAGER", icon: Users, text: "Add listings. Approve or reject only with the Super Admin's OK." },
];

function describe(row) {
  const d = row.details || {};
  const who = d.name || d.email || "a team member";
  if (row.action === "staff.created") return `${who} added as ${ROLE_LABELS[d.role] || d.role}`;
  if (d.role && d.previousRole) return `${who}: ${ROLE_LABELS[d.previousRole] || d.previousRole} → ${ROLE_LABELS[d.role] || d.role}`;
  if (d.blocked === true) return `${who} deactivated`;
  if (d.blocked === false) return `${who} re-activated`;
  return `${who} updated`;
}

/** Main Admin dashboard: decides who is a Super Admin, Secondary Admin or Manager. */
export default function MainAdminPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);

  if (!user?.isMainAdmin) return <p className="card p-6 text-sm text-muted">Only the Main Admin can open this page.</p>;

  const active = (data?.staff || []).filter((s) => !s.blocked);
  const count = (role) => active.filter((s) => s.role === role).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
            <Crown className="h-6 w-6 text-brand" /> Main Admin
          </h1>
          <p className="mt-1 text-sm text-muted">
            You decide who becomes a Super Admin, Secondary Admin or Manager. A Super Admin can then manage Managers.
          </p>
        </div>
        <Link href="/admin" className="btn btn-secondary">Open panel dashboard</Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {LEVELS.map(({ role, icon: Icon, text }) => (
          <div key={role} className="card p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 font-semibold text-ink">
                <Icon className="h-4 w-4 text-brand" /> {ROLE_LABELS[role]}
              </p>
              <p className="text-2xl font-bold text-brand">{data ? count(role) : "–"}</p>
            </div>
            <p className="mt-2 text-xs text-muted">{text}</p>
          </div>
        ))}
      </div>

      <TeamManager embedded onLoaded={setData} />

      <div className="card p-5">
        <p className="font-semibold text-ink">Recent access changes</p>
        {!data?.recent?.length ? (
          <p className="mt-2 text-sm text-muted">No changes yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {data.recent.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="text-ink">{describe(r)}</span>
                <span className="text-xs text-muted">
                  by {r.actorName || "System"} · {formatDate(r.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
