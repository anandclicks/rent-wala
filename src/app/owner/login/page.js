"use client";

import { useRouter } from "next/navigation";
import OwnerAuth from "@/components/owner/OwnerAuth";

export default function OwnerLoginPage() {
  const router = useRouter();
  return (
    <main className="px-4 py-12">
      <OwnerAuth onDone={() => { router.push("/owner"); router.refresh(); }} />
    </main>
  );
}
