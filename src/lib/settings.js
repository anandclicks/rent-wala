import { prisma } from "@/lib/db";

/** Site settings (one row), created with defaults the first time. */
export async function getSettings() {
  return (
    (await prisma.siteSetting.findUnique({ where: { id: "default" } })) ||
    (await prisma.siteSetting.create({ data: { id: "default" } }))
  );
}
