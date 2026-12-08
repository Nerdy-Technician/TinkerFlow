"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function RunWatcher({ status }: { status: string }) {
  const router = useRouter();
  useEffect(() => {
    if (status !== "queued" && status !== "running") return;
    const timer = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(timer);
  }, [router, status]);
  return null;
}
