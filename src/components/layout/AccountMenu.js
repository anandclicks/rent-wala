"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutDashboard, LogIn, LogOut, PlusCircle, ShieldCheck, UserPlus } from "lucide-react";
import Dropdown, { DropdownItem } from "@/components/ui/Dropdown";

const STAFF = ["ADMIN", "SECONDARY_ADMIN", "MANAGER", "SALES_MANAGER", "SALES_EXECUTIVE", "SUPPORT"];

/** "Login" button in the header: owner or admin login when signed out, quick links and logout when signed in. */
export default function AccountMenu({ className = "" }) {
  const router = useRouter();
  const [user, setUser] = useState(undefined); // undefined = still loading

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => alive && setUser(d.user || null))
      .catch(() => alive && setUser(null));
    return () => {
      alive = false;
    };
  }, []);

  const logout = async (close) => {
    close();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    router.push("/");
    router.refresh();
  };

  return (
    <Dropdown
      align="right"
      className={className}
      trigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label={user ? "Account" : "Login"}
          aria-expanded={open}
          aria-haspopup="menu"
          className={`relative inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition sm:px-4 ${
            user ? "bg-surface text-ink hover:bg-line" : "border border-brand text-brand hover:bg-brand hover:text-white"
          }`}
        >
          <LogIn className="h-[18px] w-[18px]" />
          {user ? (user.name?.split(" ")[0] || "Account") : "Login"}
          {user && <span className="h-2 w-2 rounded-full bg-success" />}
        </button>
      )}
    >
      {({ close }) =>
        user ? (
          <>
            <div className="px-3 pb-2 pt-1.5">
              <p className="truncate text-sm font-bold text-ink">{user.name || "My account"}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
            <div className="my-1 border-t border-line" />
            {user.role === "OWNER" && (
              <DropdownItem as="a" href="/owner" icon={LayoutDashboard} onClick={close}>
                Owner dashboard
              </DropdownItem>
            )}
            {STAFF.includes(user.role) && (
              <DropdownItem as="a" href="/admin" icon={ShieldCheck} onClick={close}>
                Admin panel
              </DropdownItem>
            )}
            <DropdownItem as="a" href="/list-your-property" icon={PlusCircle} onClick={close}>
              Post property
            </DropdownItem>
            <DropdownItem icon={LogOut} onClick={() => logout(close)}>
              Log out
            </DropdownItem>
          </>
        ) : (
          <>
            <p className="px-3 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Property owner</p>
            <DropdownItem as="a" href="/owner/login" icon={LogIn} onClick={close}>
              Login as Owner
            </DropdownItem>
            <DropdownItem as="a" href="/owner/login?mode=signup" icon={UserPlus} onClick={close}>
              Sign up as Owner
            </DropdownItem>
            <div className="my-1 border-t border-line" />
            <p className="px-3 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Team</p>
            <DropdownItem as="a" href="/admin" icon={ShieldCheck} onClick={close}>
              Login as Admin
            </DropdownItem>
          </>
        )
      }
    </Dropdown>
  );
}
