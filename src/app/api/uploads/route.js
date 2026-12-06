import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Upload one listing photo (signed-in users). Returns the URL it is served from. */
export async function POST(request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Please sign in to upload photos", 401);

  let file;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return jsonError("No photo received");
  }
  if (!file || typeof file === "string") return jsonError("No photo received");
  if (!ALLOWED.has(file.type)) return jsonError("Only JPG, PNG or WebP photos are allowed");
  if (file.size > MAX_BYTES) return jsonError("Photo is too large (max 4 MB)");

  const image = await prisma.uploadedImage.create({
    data: {
      ownerId: user.id,
      mimeType: file.type,
      data: Buffer.from(await file.arrayBuffer()),
    },
    select: { id: true },
  });

  return jsonOk({ url: `/api/uploads/${image.id}` }, 201);
}
