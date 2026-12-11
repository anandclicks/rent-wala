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
