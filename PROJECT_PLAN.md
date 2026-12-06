# Property Rent Wala — Project Plan, Features & Modules

Last updated: 5 Dec 2026 (modules M1–M9 built and tested) · Branch: `owner-admin-v2`
Stack: Next.js 16 (App Router), React 19, Prisma 6 + PostgreSQL (Neon), Tailwind 4, jose (JWT cookie `prw_session`), zod 4, Brevo (OTP email).

Legend: ✅ done · 🟡 partly done · ⬜ to do

---

## 1. Business model

| Item | Detail |
|---|---|
| What | Rent / sell marketplace for PG, flat, villa, kothi, land (OLX / NoBroker style). HQ Noida, all-India. |
| Owner, free | Lists property free. Gets basic leads. |
| Owner, paid ("Go Paid") | ₹1100 per property per month (editable in Settings). Property Rent Wala sales team does lead generation, property visits and bookings. Owner also sees rooms filled / vacant. |
| Booking commission | 10% one-time (editable). Whether it also applies on paid plan = open question for the client. |
| Customer | Search free. ₹5 call-connect fee is optional in phase 1 (rate editable). |
| Existing data | ~800 PGs (exact number not confirmed) to be bulk-imported by the internal team. |

---

## 2. User roles

| Role | Access |
|---|---|
| USER (customer) | Search, wishlist, enquiry, call connect. |
| OWNER | Own dashboard: list property, edit, de-list, leads, Go Paid, occupancy (paid only). |
| ADMIN | Everything. |
| SALES_MANAGER | Leads, owners, assign leads, visits, bookings, subscriptions. |
| SALES_EXECUTIVE | Only leads assigned to them; update status, notes, visits. |
| SUPPORT | Read-only view. |

---

## 3. Modules and status

### M1. Auth and accounts
| Feature | Status |
|---|---|
| Customer OTP login (existing) | ✅ |
| OTP: 5 min validity, 5 wrong attempts then locked, 30 s resend gap | ✅ |
| Owner sign-up: name + mobile + email → email OTP → set password | ✅ |
| Owner login with email + password (scrypt hash, no extra package) | ✅ |
| 5 wrong passwords → 15 min lock | ✅ |
| Forgot password via email OTP | ✅ |
| Any email allowed (Gmail-only rule removed; confirm with client) | ✅ |
| Rate limit on send-otp (per IP, 10 per 15 min, DB-backed) | ✅ |
| Role helpers `requireRole()` / `requireStaff(permission)` + `lib/roles.js` permission map | ✅ |

### M2. Owner dashboard
| Feature | Status |
|---|---|
| `/owner/login` (sign up, login, forgot password) | ✅ |
| `/owner` own listings with approval status (Draft / Waiting / Live / Rejected / De-listed) | ✅ |
| List a property: PG, flat, villa, kothi, land; rent or sell; photos, amenities, price | ✅ `/list-your-property`, linked from the dashboard |
| New listing goes to admin approval (status PENDING) | ✅ |
| Edit price, beds, amenities, photos (re-approval switch in Settings) | ✅ `/owner/listings/[id]/edit` |
| List / de-list | ✅ |
| Rejection reason shown to owner | ✅ |
| My leads (enquiries on my property) | ✅ (details hidden for free owners if the Settings switch is off) |
| Go Paid button + plan status + expiry | ✅ |
| Rooms filled / vacant — visible only to paid owners | ✅ |

### M3. Admin panel
| Feature | Status |
|---|---|
| Admin dashboard, listings, settings, enquiries (existing) | ✅ |
| Approve / reject listing with reason | ✅ |
| Owners list: verify, block, see their properties | ✅ `/admin/owners` |
| Leads: status NEW → CALLED → VISITED → BOOKED → CLOSED (+ LOST), notes | ✅ `/admin/inquiries` (Customer Leads); `/admin/leads` is now Paid Plans |
| Assign lead to sales user | ✅ (assignee emailed) |
| Staff management (create sales users and roles) | ✅ `/admin/staff` (staff sign in with email OTP) |
| Activity log (who changed what) | ✅ `/admin/activity` |
| Dashboard numbers: listings, owners, leads, paid owners, revenue | ✅ `/admin` |

### M4. Paid plan ("Go Paid") and sales workflow
| Feature | Status |
|---|---|
| Plan field on property (FREE / PAID_REQUESTED / PAID) | ✅ in DB |
| `planExpiresAt` | ✅ in DB |
| Owner clicks Go Paid → request created, sales team emailed | ✅ |
| Admin activates plan (30 days per month paid, extendable) after manual payment | ✅ Paid Plans page |
| Subscription and Payment records | ✅ |
| Auto-expire to FREE | ✅ on every admin/owner read + daily Vercel cron (`vercel.json`, needs `CRON_SECRET`) |
| Online payment (Razorpay) | ⬜ phase 2, needs client keys |
| Visits (schedule, status, notes) | ✅ `/admin/visits` |
| Bookings (amount, commission %, status, commission payments) | ✅ `/admin/bookings` |

### M5. Occupancy (paid owners only)
| Feature | Status |
|---|---|
| Occupied = totalBeds − availableBeds | ✅ |
| Locked at API level unless plan is PAID and not expired | ✅ |
| Free owner sees a locked card with Go Paid button | ✅ |
| Who updates numbers (owner or sales team) | ✅ both by default; Settings switch to make it sales-team only (client to confirm) |

### M6. Bulk import (800 PGs)
| Feature | Status |
|---|---|
| CSV template download | ✅ `/admin/import` |
| Upload + preview (valid / invalid / duplicate) | ✅ |
| Confirm, saved in chunks of 25 rows | ✅ |
| Duplicate rule: lower(title + locality + city) | ✅ (spacing ignored too) |
| Owner created by mobile number (source "import", unapproved) | ✅ owner can claim it by signing up with the same mobile |
| Placeholder image if no photo | ✅ |
| Download failed rows as CSV | ✅ |

### M7. Customer site
| Feature | Status |
|---|---|
| Home, search, filters, PG card, detail page, wishlist | ✅ |
| Enquiry form → lead in admin | ✅ |
| Call connect with ₹5 fee | 🟡 fee + on/off switch in Settings; charging needs Razorpay (phase 2) |
| Owner phone visibility rules | ❓ open question |

### M8. Notifications
| Feature | Status |
|---|---|
| Email to sales team on new listing (existing) | ✅ |
| Email on Go Paid request and new lead (sales team + owner), approve/reject, plan activated | ✅ (emails only send in production) |
| WhatsApp / SMS | ⬜ phase 2 |

### M9. Security and quality
| Feature | Status |
|---|---|
| Passwords hashed (scrypt), OTP hashed (sha256) | ✅ |
| Role check on every `/api/admin` and `/api/owner` route | ✅ (checked against the DB, so blocks/role changes apply at once) |
| Owner can edit only their own property | ✅ |
| zod validation on every API input | ✅ |
| Lint + build clean | ✅ (5 Dec 2026) |
| Neon password rotated before launch | ⬜ |
| Scraped competitor data removed from `src/data` | ⬜ (legal risk) |

---

## 4. Database changes already in `prisma/schema.prisma`
- `UserRole`: OWNER, SALES_MANAGER, SALES_EXECUTIVE, SUPPORT added.
- `PublishStatus`: PENDING, REJECTED, DELISTED added.
- `User`: passwordHash, emailVerifiedAt, failedLogins, lockedUntil.
- `OtpCode`: attempts.
- `Property`: planExpiresAt, rejectionReason.

Added 5 Dec 2026 (pushed to the Neon DB): Inquiry status / notes / assignedToId, Visit, Booking, Subscription, Payment, ActivityLog, RateLimitHit; User ownerVerified / blocked / source; Property availableBeds / occupancyUpdatedAt / source; SiteSetting premiumMonthlyPrice, commissionPercent, commissionOnPaidPlan, callConnectFee, callConnectEnabled, reApprovalOnEdit, freeOwnerLeadDetails, ownerCanUpdateOccupancy.

---

## 5. Build order
1. ✅ Test what exists (setup-db.bat, owner signup/login).
2. ✅ M2 owner flow + M3 approve/reject.
3. ✅ M4 Go Paid + M5 occupancy gate.
4. ✅ M3 staff roles, lead assignment, M4 visits and bookings.
5. ✅ M6 bulk import.
6. ✅ M8 notifications, M9 security pass, lint + build.
7. ⬜ Push branch → Vercel preview → push schema to production DB → merge.

## 6. Launch checklist
- [ ] `npx prisma db push` on production DB before deploying code.
- [ ] Vercel env: DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, NEXT_PUBLIC_ADMIN_EMAIL, BREVO_API_KEY, BREVO_EMAIL_SENDER, NEXT_PUBLIC_APP_URL, CRON_SECRET (plan expiry cron), optional SALES_EMAIL.
- [ ] Rotate Neon password.
- [ ] Replace scraped data with owner-provided data.
- [ ] Client sign-off on open questions below.

## 7. Open questions for the client
1. Gmail-only OTP, or any email?
2. Does re-approval happen when an owner edits a live listing?
3. Does the 10% booking commission still apply to paid-plan owners?
4. Renewal, refund and GST rules for the ₹1100 plan?
5. Can free owners see lead details, or only a count?
6. Who updates rooms filled / vacant: owner or sales team?
7. Is the ₹5 call-connect fee live in phase 1?
8. Exact number of PGs and source of their photos?
9. Is the owner's phone number public on the listing?
10. Which sales roles and permissions does the client want?

## 8. Local note
Some Indian ISP DNS servers refuse `*.neon.tech`. If `npx prisma db push` says "Can't reach database server", set Windows DNS to 1.1.1.1 / 8.8.8.8 (or use mobile data) and retry.
