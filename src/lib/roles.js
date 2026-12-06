/**
 * Who can do what in the admin panel. Safe to import in client components (no server code).
 * ADMIN can do everything; the other staff roles get the permissions listed here.
 */
export const STAFF_ROLES = ["ADMIN", "SALES_MANAGER", "SALES_EXECUTIVE", "SUPPORT"];

export const ROLE_LABELS = {
  USER: "Customer",
  OWNER: "Owner",
  ADMIN: "Admin",
  SALES_MANAGER: "Sales manager",
  SALES_EXECUTIVE: "Sales executive",
  SUPPORT: "Support (read-only)",
};

const PERMISSIONS = {
  SALES_MANAGER: [
    "dashboard",
    "listings:view",
    "leads:view",
    "leads:all",
    "leads:edit",
    "leads:assign",
    "owners:view",
    "owners:edit",
    "visits:edit",
    "bookings:edit",
    "subscriptions:edit",
    "activity:view",
  ],
  // Sees and works only the leads assigned to them.
  SALES_EXECUTIVE: ["dashboard", "listings:view", "leads:view", "leads:edit", "visits:edit"],
  SUPPORT: ["dashboard", "listings:view", "leads:view", "leads:all", "owners:view"],
};

/** Does this role have this permission? (e.g. can("SUPPORT", "leads:edit") === false) */
export function can(role, permission) {
  if (role === "ADMIN") return true;
  return (PERMISSIONS[role] || []).includes(permission);
}

export function isStaff(role) {
  return STAFF_ROLES.includes(role);
}
