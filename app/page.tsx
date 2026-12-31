"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PrismaHero } from "@/components/ui/prisma-hero";
import { useVenomTransition } from "@/components/ui/venom-transition";

export default function LandingPage() {
  const router = useRouter();
  const { navigateWithVenom } = useVenomTransition();

  // Preserve Gmail OAuth callback redirects (?gmail=...) without modifying backend
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("gmail")) {
      router.replace("/workspace" + url.search + url.hash);
    }
  }, [router]);

  return (
    <PrismaHero
      onGetStarted={(e) => {
        const rect = e?.currentTarget?.getBoundingClientRect();
        const origin = rect
          ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
          : undefined;
        navigateWithVenom("/login", origin);
      }}
    />
  );
}
