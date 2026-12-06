import { prisma } from "@/lib/db";

export async function GET(_request, { params }) {
  const { id } = await params;
  const image = await prisma.uploadedImage.findUnique({ where: { id } });
  if (!image) return new Response("Not found", { status: 404 });

  return new Response(image.data, {
    headers: {
      "Content-Type": image.mimeType,
      // Each upload gets its own id and never changes.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
