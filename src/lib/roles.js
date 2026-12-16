/**
 * Who can do what in the admin panel. Safe to import in client components (no server code).
 * ADMIN can do everything; the other staff roles get the permissions listed here.
 */
export const STAFF_ROLES = ["ADMIN", "SECONDARY_ADMIN", "MANAGER", "SALES_MANAGER", "SALES_EXECUTIVE", "SUPPORT"];

export const ROLE_LABELS = {
  USER: "Customer",
  OWNER: "Owner",
  ADMIN: "Super Admin",
  SECONDARY_ADMIN: "Secondary Admin",
  MANAGER: "Manager",
  SALES_MANAGER: "Sales manager",
  SALES_EXECUTIVE: "Sales executive",
  SUPPORT: "Support (read-only)",
};

const PERMISSIONS = {
  // Approve / reject listings directly, add listings, keep rooms and beds up to date, record the
  // rent customers owe owners and see owner earnings. Deleting a listing needs the Super Admin's OK.
  SECONDARY_ADMIN: [
    "dashboard",
    "listings:view",
    "listings:add",
    "listings:review",
    "listings:delete_request",
    "inventory:edit",
    "payments:edit",
    "earnings:view",
    "bookings:edit",
    "owners:view",
    "activity:view",
  ],
  // Add listings, and ask for an approval or rejection (the Super Admin must confirm it).
  MANAGER: ["dashboard", "listings:view", "listings:add", "listings:review_request"],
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

/** Roles a Super Admin may give out and manage. Super Admin and Secondary Admin are the Main Admin's call. */
export const SUPER_ADMIN_ASSIGNS = ["MANAGER", "SALES_MANAGER", "SALES_EXECUTIVE", "SUPPORT"];

/** Which team roles this person may assign or change. The Main Admin: all. Super Admin: Manager level. */
export function assignableRoles(role, isMainAdmin) {
  if (isMainAdmin) return STAFF_ROLES;
  if (role === "ADMIN") return SUPER_ADMIN_ASSIGNS;
  return [];
}

/** The Super Admin (the original ADMIN role). */
export function isSuperAdmin(role) {
  return role === "ADMIN";
}
