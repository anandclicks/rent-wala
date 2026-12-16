/**
 * The Main Admin sits above the Super Admin. It is one fixed account (by email), so it needs no extra
 * database role: the account is a normal ADMIN that can never be demoted, blocked or edited by anyone else,
 * and it alone decides who becomes a Super Admin or Secondary Admin.
 * Server-side only (reads env).
 */
export const MAIN_ADMIN_NAME = "Main Admin";

export function mainAdminEmail() {
  return (process.env.MAIN_ADMIN_EMAIL || "satyaam.kumar8603@gmail.com").trim().toLowerCase();
}

export function isMainAdminEmail(email) {
  return !!email && String(email).trim().toLowerCase() === mainAdminEmail();
}
