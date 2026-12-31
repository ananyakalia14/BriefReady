"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { VesperGlassAuth, type AuthRequest } from "@/components/ui/vesper-glass-auth";
import { useVenomTransition } from "@/components/ui/venom-transition";
import { browserDb } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const { navigateWithVenom } = useVenomTransition();

  async function handleSubmit(request: AuthRequest): Promise<string | void> {
    if (!browserDb) {
      // Local demo preview mode (no Supabase env configured)
      if (request.mode === "reset") {
        return "Password reset preview complete.";
      }
      try {
        sessionStorage.setItem("briefready-entered", "1");
      } catch {}
      navigateWithVenom("/workspace");
      return request.mode === "signup"
        ? "Workspace ready! Opening BriefReady…"
        : "Signed in! Opening BriefReady…";
    }

    if (request.mode === "reset") {
      const { error } = await browserDb.auth.resetPasswordForEmail(request.email);
      if (error) throw error;
      return "Check your email for a password reset link.";
    }

    if (request.mode === "signup") {
      const { data, error } = await browserDb.auth.signUp({
        email: request.email,
        password: request.password,
      });
      if (error) throw error;
      if (data.session) {
        try {
          sessionStorage.setItem("briefready-entered", "1");
        } catch {}
        navigateWithVenom("/workspace");
        return "Account created! Opening your workspace…";
      }
      return "Account created! Check your email to confirm your address, then sign in.";
    }

    const { error } = await browserDb.auth.signInWithPassword({
      email: request.email,
      password: request.password,
    });
    if (error) throw error;
    try {
      sessionStorage.setItem("briefready-entered", "1");
      sessionStorage.removeItem("briefready-demo-mode");
    } catch {}
    navigateWithVenom("/workspace");
    return "Signed in! Opening your workspace…";
  }

  function handleDemo() {
    try {
      sessionStorage.setItem("briefready-entered", "1");
      sessionStorage.setItem("briefready-demo-mode", "1");
    } catch {}
    navigateWithVenom("/workspace");
  }

  return (
    <main className="vesper-scene" data-theme="dark">
      <style>{sceneStyles}</style>

      {/* Atmospheric silk-ribbon backdrop */}
      <div className="vesper-atmosphere" aria-hidden="true">
        <div className="vesper-ribbon vesper-ribbon--1" />
        <div className="vesper-ribbon vesper-ribbon--2" />
        <div className="vesper-ribbon vesper-ribbon--3" />
        <div className="vesper-ribbon vesper-ribbon--4" />
        <div className="vesper-noise" />
      </div>

      {/* Subtle back link */}
      <button
        type="button"
        className="vesper-back"
        onClick={(e) => {
          if (typeof window !== "undefined" && window.history.length > 1) {
            const rect = e.currentTarget.getBoundingClientRect();
            navigateWithVenom("/", { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
          } else {
            router.push("/");
          }
        }}
      >
        <ArrowLeft size={15} />
        <span>Back</span>
      </button>

      {/* Smooth card reveal emerging from the Venom transition */}
      <motion.div
        className="vesper-card-shell"
        initial={{ opacity: 0, scale: 0.94, y: 14, filter: "blur(10px)" }}
        animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
        transition={{ duration: 0.72, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
      >
        <VesperGlassAuth
          initialMode="signin"
          tiltStrength={0.7}
          glareStrength={0.75}
          onSubmit={handleSubmit}
          onDemo={handleDemo}
        />
      </motion.div>
    </main>
  );
}

const sceneStyles = `
.vesper-scene {
  position: relative;
  isolation: isolate;
  display: grid;
  place-items: center;
  width: 100%;
  min-width: 0;
  min-height: 100vh;
  min-height: 100svh;
  box-sizing: border-box;
  overflow: hidden;
  padding: max(34px, env(safe-area-inset-top)) max(22px, env(safe-area-inset-right)) max(34px, env(safe-area-inset-bottom)) max(22px, env(safe-area-inset-left));
  color-scheme: dark;
  background: radial-gradient(ellipse at 50% 0%, #241247 0%, #120926 52%, #0a0516 100%);
}

.vesper-atmosphere {
  position: absolute;
  z-index: -1;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.vesper-ribbon {
  position: absolute;
  border-radius: 50%;
  filter: blur(82px);
  will-change: transform, opacity;
}

.vesper-ribbon--1 {
  width: 84vw;
  height: 48vw;
  min-width: 680px;
  min-height: 360px;
  top: -14%;
  left: -18%;
  opacity: 0.72;
  background: linear-gradient(125deg, #2e1065 0%, #6358ed 38%, #a78bfa 72%, #e9d5ff 100%);
  transform: rotate(-18deg);
  animation: vesper-drift-1 18s ease-in-out infinite alternate;
}

.vesper-ribbon--2 {
  width: 78vw;
  height: 46vw;
  min-width: 640px;
  min-height: 340px;
  bottom: -18%;
  right: -14%;
  opacity: 0.58;
  background: linear-gradient(135deg, #3b0764 0%, #7c3aed 40%, #d8b4fe 74%, #f5d0fe 100%);
  transform: rotate(16deg);
  animation: vesper-drift-2 22s ease-in-out infinite alternate;
}

.vesper-ribbon--3 {
  width: 60vw;
  height: 40vw;
  min-width: 480px;
  min-height: 300px;
  top: 24%;
  left: 20%;
  background: radial-gradient(ellipse at center, rgba(216, 180, 254, 0.42) 0%, rgba(139, 92, 246, 0.24) 46%, transparent 74%);
  animation: vesper-drift-3 14s ease-in-out infinite alternate;
}

.vesper-ribbon--4 {
  width: 44vw;
  height: 34vw;
  min-width: 340px;
  min-height: 260px;
  top: 8%;
  right: 8%;
  opacity: 0.48;
  background: radial-gradient(ellipse at center, rgba(240, 171, 252, 0.36) 0%, rgba(196, 181, 253, 0.2) 50%, transparent 76%);
  animation: vesper-drift-4 19s ease-in-out infinite alternate;
}

.vesper-noise {
  position: absolute;
  inset: 0;
  opacity: 0.16;
  mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.6'/%3E%3C/svg%3E");
}

@keyframes vesper-drift-1 {
  from { transform: rotate(-18deg) translate3d(0, 0, 0); }
  to { transform: rotate(-11deg) translate3d(5%, 7%, 0); }
}
@keyframes vesper-drift-2 {
  from { transform: rotate(16deg) translate3d(0, 0, 0); }
  to { transform: rotate(10deg) translate3d(-6%, -5%, 0); }
}
@keyframes vesper-drift-3 {
  from { transform: scale(1) translate3d(0, 0, 0); opacity: 0.56; }
  to { transform: scale(1.16) translate3d(-4%, 5%, 0); opacity: 0.82; }
}
@keyframes vesper-drift-4 {
  from { transform: translate3d(0, 0, 0) scale(0.95); opacity: 0.38; }
  to { transform: translate3d(-6%, 8%, 0) scale(1.15); opacity: 0.62; }
}

.vesper-back {
  position: fixed;
  top: max(22px, env(safe-area-inset-top));
  left: max(22px, env(safe-area-inset-left));
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 9999px;
  border: 1px solid rgba(233, 213, 255, 0.28);
  background: rgba(24, 12, 48, 0.58);
  backdrop-filter: blur(10px);
  color: rgba(245, 238, 255, 0.9);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}

.vesper-back:hover {
  background: rgba(76, 29, 149, 0.62);
  border-color: rgba(240, 171, 252, 0.52);
  color: #ffffff;
}

.vesper-card-shell {
  width: min(100%, 456px);
  display: flex;
  justify-content: center;
}

@media (max-width: 520px) {
  .vesper-scene { padding: max(24px, env(safe-area-inset-top)) 16px max(24px, env(safe-area-inset-bottom)); }
}
@media (prefers-reduced-motion: reduce) {
  .vesper-ribbon { animation: none !important; }
}
`;
