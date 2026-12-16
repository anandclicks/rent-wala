function normalizeMobile(mobile) {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return digits;
}

export async function sendOtpSms(mobile, code) {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = process.env.BREVO_SMS_SENDER || "PRWALA";

  if (!apiKey) {
    if (process.env.NODE_ENV === "development") {
      console.log(`[DEV OTP SMS] ${mobile}: ${code}`);
      return { ok: true, dev: true };
    }
    throw new Error("BREVO_API_KEY is not configured");
  }

  const res = await fetch("https://api.brevo.com/v3/transactionalSMS/sms", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender,
      recipient: normalizeMobile(mobile),
      content: `Your Property Rent Wala OTP is ${code}. Valid for 10 minutes. Do not share.`,
      type: "transactional",
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Brevo SMS failed: ${err}`);
  }
  return { ok: true };
}

/**
 * Email a one-time code through Brevo. The code only ever travels in this email: it is never
 * returned to the browser. Locally, with no Brevo key set, it is printed to the server terminal
 * (never the page) so sign-in can still be tested.
 */
export async function sendOtpEmail(email, name, code, minutes = 5) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_EMAIL_SENDER;
  const senderName = process.env.BREVO_EMAIL_SENDER_NAME || "Property Rent Wala";

  if (!apiKey || !senderEmail) {
    if (process.env.NODE_ENV === "development") {
      console.log(`[DEV OTP EMAIL — Brevo not configured] ${email}: ${code}`);
      return { ok: true, dev: true };
    }
    throw new Error("Brevo email is not configured (BREVO_API_KEY / BREVO_EMAIL_SENDER missing)");
  }

  const hi = escapeHtml(name || "there");
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email, name: name || email }],
      subject: `${code} is your ${senderName} verification code`,
      htmlContent: `<div style="font-family:sans-serif;font-size:15px;color:#222">
<p>Hi ${hi},</p>
<p>Your verification code is:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px;margin:16px 0">${code}</p>
<p>It expires in ${minutes} minutes. Don't share this code with anyone — our team will never ask for it.</p>
<p style="color:#888;font-size:13px">If you didn't request this, you can ignore this email.</p>
</div>`,
      textContent: `Hi ${name || "there"}, your ${senderName} verification code is ${code}. It expires in ${minutes} minutes. Don't share it with anyone.`,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Brevo email failed (${res.status}): ${err}`);
  }
  return { ok: true };
}

function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function rowsTable(rows) {
  return rows
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#666">${escapeHtml(k)}</td><td style="padding:4px 0"><b>${escapeHtml(v)}</b></td></tr>`
    )
    .join("");
}

/**
 * Send a short notification email: a heading, an optional line of text, a label/value table and
 * an optional button. `rows` is [label, value][]. Never throws: a failed alert must not fail the
 * request that triggered it. Outside production it only logs (unless SEND_EMAILS_IN_DEV=1), so testing never emails anyone by accident.
 */
export async function sendNotification({ to, subject, intro = "", rows = [], link = "", linkLabel = "Open" }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_EMAIL_SENDER;
  const senderName = process.env.BREVO_EMAIL_SENDER_NAME || "Property Rent Wala";

  const sendInDev = process.env.SEND_EMAILS_IN_DEV === "1";
  if ((process.env.NODE_ENV !== "production" && !sendInDev) || !to || !apiKey || !senderEmail) {
    console.log(`[EMAIL → ${to || "nobody"}] ${subject}`, Object.fromEntries(rows));
    return;
  }

  const button = link
    ? `<p><a href="${escapeHtml(link)}" style="background:#0066ff;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">${escapeHtml(linkLabel)}</a></p>`
    : "";
  const text = intro ? `<p style="font-family:sans-serif;font-size:14px">${escapeHtml(intro)}</p>` : "";

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: `<h2 style="font-family:sans-serif">${escapeHtml(subject)}</h2>${text}<table style="font-family:sans-serif;font-size:14px">${rowsTable(rows)}</table>${button}`,
      }),
    });
    if (!res.ok) console.error("Notification email failed", await res.text());
  } catch (err) {
    console.error("Notification email failed", err.message);
  }
}

/** Full URL of a site path for email links ("" when NEXT_PUBLIC_APP_URL is not set). */
export function appUrl(path) {
  const base = process.env.NEXT_PUBLIC_APP_URL;
  return base ? `${base.replace(/\/$/, "")}${path}` : "";
}

/** Email the sales team (SALES_EMAIL, else ADMIN_EMAIL) about a new listing, lead or paid-plan request. */
export async function notifySalesTeam(subject, rows, link) {
  await sendNotification({
    to: process.env.SALES_EMAIL || process.env.ADMIN_EMAIL,
    subject,
    rows,
    link,
    linkLabel: "Open in admin",
  });
}

/** Email a property owner (skipped for bulk-imported owners who have no real email yet). */
export async function notifyOwner(email, subject, intro, rows = [], link = appUrl("/owner")) {
  if (!email || email.endsWith(".invalid")) return;
  await sendNotification({ to: email, subject, intro, rows, link, linkLabel: "Open my dashboard" });
}

/**
 * The "your property is live" email an owner gets the moment an admin approves a listing.
 * Branded HTML with a clear headline, the listing details and two buttons (view it / open dashboard).
 * Never throws: a failed email must not fail the approval itself.
 */
export async function sendListingLiveEmail({ to, ownerName, title, location, rent, extra = [], listingUrl, dashboardUrl }) {
  if (!to || to.endsWith(".invalid")) return;
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_EMAIL_SENDER;
  const senderName = process.env.BREVO_EMAIL_SENDER_NAME || "Property Rent Wala";
  const subject = `Congratulations! "${title}" is now live on Property Rent Wala`;

  const sendInDev = process.env.SEND_EMAILS_IN_DEV === "1";
  if ((process.env.NODE_ENV !== "production" && !sendInDev) || !apiKey || !senderEmail) {
    console.log(`[EMAIL → ${to}] ${subject}`, { listingUrl });
    return;
  }

  const hi = escapeHtml(ownerName || "there");
  const details = rowsTable(
    [["Property", title], ["Location", location], ["Rent", rent], ...extra]
  );
  const btn = (href, label, bg, color, border) =>
    href
      ? `<a href="${escapeHtml(href)}" style="display:inline-block;margin:4px 6px 4px 0;padding:12px 22px;border-radius:8px;background:${bg};color:${color};border:1px solid ${border};font-weight:600;font-size:14px;text-decoration:none">${label}</a>`
      : "";

  const html = `<div style="background:#f3f6fb;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e3e8f0">
  <div style="background:#0b5fff;padding:22px 28px;color:#fff">
    <div style="font-size:13px;letter-spacing:1px;opacity:.85">PROPERTY RENT WALA</div>
    <div style="font-size:24px;font-weight:700;margin-top:6px">Your property is live! &#127881;</div>
  </div>
  <div style="padding:26px 28px;color:#1f2937;font-size:15px;line-height:1.6">
    <p style="margin:0 0 12px">Hi ${hi},</p>
    <p style="margin:0 0 16px">Great news! Our team has reviewed and <b>approved your listing</b>. It is now <b>live on Property Rent Wala</b>, and tenants and buyers can find it and contact you.</p>
    <div style="background:#f6f9ff;border:1px solid #dbe6ff;border-radius:10px;padding:14px 16px;margin:0 0 20px">
      <table style="font-size:14px;color:#1f2937">${details}</table>
    </div>
    <p style="margin:0 0 20px">${btn(listingUrl, "View my live listing", "#0b5fff", "#ffffff", "#0b5fff")}${btn(dashboardUrl, "Open my dashboard", "#ffffff", "#0b5fff", "#0b5fff")}</p>
    <p style="margin:0 0 6px;font-weight:600">Tips to get more enquiries</p>
    <ul style="margin:0 0 18px;padding-left:20px;color:#4b5563;font-size:14px">
      <li>Keep your phone reachable &mdash; interested people may call you directly.</li>
      <li>Update rent or availability from your dashboard whenever it changes.</li>
      <li>Want us to fill your rooms for you? Check the paid plan in your dashboard.</li>
    </ul>
    <p style="margin:0;color:#6b7280;font-size:13px">Thank you for choosing Property Rent Wala.<br>Team Property Rent Wala</p>
  </div>
</div></div>`;

  const text = `Hi ${ownerName || "there"}, your property "${title}" (${location}) has been approved and is now live on Property Rent Wala.${listingUrl ? ` View it: ${listingUrl}` : ""}${dashboardUrl ? ` Dashboard: ${dashboardUrl}` : ""}`;

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to, name: ownerName || to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!res.ok) console.error("Listing-live email failed", await res.text());
  } catch (err) {
    console.error("Listing-live email failed", err.message);
  }
}
