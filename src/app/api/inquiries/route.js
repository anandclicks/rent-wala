import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { appUrl, notifyOwner, notifySalesTeam } from "@/lib/brevo";
import { getSettings } from "@/lib/settings";
import { isPlanActive } from "@/lib/plans";

const schema = z.object({
  propertyId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  mobile: z.string().regex(/^[6-9]\d{9}$/),
  email: z.string().email().optional().or(z.literal("")),
  message: z.string().max(1000).optional(),
});

export async function POST(request) {
  const body = await parseBody(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid inquiry details");

  if (!(await rateLimit(`inquiry:${clientIp(request)}`, 20, 60 * 60 * 1000))) {
    return jsonError("Too many enquiries from this network. Please try again later or call us.", 429);
  }

  const { propertyId, name, mobile, email, message } = parsed.data;
  const property = await prisma.property.findFirst({
    where: { id: propertyId, status: "PUBLISHED" },
  });
  if (!property) return jsonError("Property not found", 404);

  const inquiry = await prisma.inquiry.create({
    data: {
      propertyId,
      name,
      mobile,
      email: email || null,
      message: message || null,
    },
  });

  const where = `${property.title} (${property.locality}, ${property.city})`;
  await notifySalesTeam(
    `New lead: ${name} for ${where}`,
    [
      ["Customer", name],
      ["Mobile", mobile],
      ["Email", email],
      ["Message", message],
      ["Property", where],
      ["Owner", property.ownerName ? `${property.ownerName} · ${property.ownerMobile || ""}` : ""],
      ["Plan", property.plan],
    ],
    appUrl("/admin/inquiries")
  );

  if (property.ownerEmail) {
    const settings = await getSettings();
    const showDetails = settings.freeOwnerLeadDetails || isPlanActive(property);
    await notifyOwner(
      property.ownerEmail,
      `New enquiry for ${property.title}`,
      showDetails
        ? "A customer is interested in your property."
        : "A customer is interested in your property. Upgrade to the paid plan to see their details, or our team will follow up.",
      showDetails
        ? [
            ["Customer", name],
            ["Mobile", mobile],
            ["Message", message],
          ]
        : [["Property", property.title]]
    );
  }

  return jsonOk({ inquiry: { id: inquiry.id }, message: "Inquiry submitted successfully" });
}
