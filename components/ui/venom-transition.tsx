"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

interface VenomOrigin {
  x: number;
  y: number;
}

interface VenomContextValue {
  navigateWithVenom: (href: string, origin?: VenomOrigin) => void;
  phase: "idle" | "engulf" | "reveal";
}

const VenomContext = createContext<VenomContextValue>({
  navigateWithVenom: () => {},
  phase: "idle",
});

export function useVenomTransition() {
  return useContext(VenomContext);
}

interface Tendril {
  angle: number;
  dist: number;
  scale: number;
  delay: number;
  duration: number;
}

const TENDRILS: Tendril[] = [
  { angle: 0, dist: 1.0, scale: 0.44, delay: 0.0, duration: 0.68 },
  { angle: 28, dist: 1.12, scale: 0.38, delay: 0.03, duration: 0.72 },
  { angle: 62, dist: 1.04, scale: 0.46, delay: 0.02, duration: 0.66 },
  { angle: 95, dist: 1.18, scale: 0.4, delay: 0.05, duration: 0.74 },
  { angle: 128, dist: 1.08, scale: 0.47, delay: 0.01, duration: 0.7 },
  { angle: 158, dist: 1.16, scale: 0.41, delay: 0.04, duration: 0.73 },
  { angle: 192, dist: 1.06, scale: 0.48, delay: 0.02, duration: 0.69 },
  { angle: 224, dist: 1.2, scale: 0.42, delay: 0.05, duration: 0.75 },
  { angle: 256, dist: 1.1, scale: 0.45, delay: 0.01, duration: 0.67 },
  { angle: 288, dist: 1.16, scale: 0.43, delay: 0.03, duration: 0.71 },
  { angle: 318, dist: 1.05, scale: 0.46, delay: 0.0, duration: 0.68 },
  { angle: 342, dist: 1.18, scale: 0.39, delay: 0.04, duration: 0.72 },
];

export function VenomTransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<"idle" | "engulf" | "reveal">("idle");
  const [origin, setOrigin] = useState<VenomOrigin>({ x: 1000, y: 760 });
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1440, h: 900 });
  const targetRef = useRef<string | null>(null);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach(window.clearTimeout);
    };
  }, []);

  useEffect(() => {
    if (phase === "engulf" && targetRef.current && pathname === targetRef.current) {
      const revealTimer = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setPhase("reveal");
        const doneTimer = window.setTimeout(() => {
          if (!mountedRef.current) return;
          setPhase("idle");
          targetRef.current = null;
        }, 820);
        timersRef.current.push(doneTimer);
      }, 120);
      timersRef.current.push(revealTimer);
    }
  }, [pathname, phase]);

  const navigateWithVenom = useCallback(
    (href: string, clickOrigin?: VenomOrigin) => {
      if (phase !== "idle") return;

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReduced) {
        router.push(href);
        return;
      }

      const w = typeof window !== "undefined" ? window.innerWidth : 1440;
      const h = typeof window !== "undefined" ? window.innerHeight : 900;
      setViewport({ w, h });
      setOrigin({
        x: clickOrigin ? clickOrigin.x : w * 0.72,
        y: clickOrigin ? clickOrigin.y : h * 0.84,
      });

      targetRef.current = href;
      timersRef.current.forEach(window.clearTimeout);
      timersRef.current = [];
      setPhase("engulf");

      const pushTimer = window.setTimeout(() => {
        if (!mountedRef.current) return;
        router.push(href);
      }, 650);

      const safetyTimer = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setPhase((prev) => (prev === "engulf" ? "reveal" : prev));
        const endTimer = window.setTimeout(() => {
          if (!mountedRef.current) return;
          setPhase("idle");
          targetRef.current = null;
        }, 820);
        timersRef.current.push(endTimer);
      }, 1300);

      timersRef.current.push(pushTimer, safetyTimer);
    },
    [phase, router]
  );

  const diag = Math.hypot(viewport.w, viewport.h);
  const blurAmount = Math.max(18, Math.round(diag * 0.018));

  return (
    <VenomContext.Provider value={{ navigateWithVenom, phase }}>
      {children}

      <AnimatePresence>
        {phase !== "idle" && (
          <motion.div
            key="venom-overlay"
            aria-hidden="true"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 9500,
              pointerEvents: phase === "engulf" ? "all" : "none",
              overflow: "hidden",
            }}
          >
            {/* Full obsidian fade to guarantee 100% seamless swap */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={
                phase === "engulf"
                  ? { opacity: [0, 0, 1] }
                  : { opacity: [1, 0.82, 0] }
              }
              transition={
                phase === "engulf"
                  ? { duration: 0.72, times: [0, 0.62, 1], ease: [0.22, 1, 0.36, 1] }
                  : { duration: 0.8, times: [0, 0.28, 1], ease: [0.16, 1, 0.3, 1] }
              }
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "radial-gradient(ellipse at 50% 45%, #070b18 0%, #03040a 65%, #000000 100%)",
              }}
            />

            {/* Gooey liquid symbiote tendrils in exact viewport pixels */}
            <svg
              viewBox={`0 0 ${viewport.w} ${viewport.h}`}
              width={viewport.w}
              height={viewport.h}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                filter: "url(#venom-goo)",
              }}
            >
              <defs>
                <filter id="venom-goo" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation={blurAmount} result="blur" />
                  <feColorMatrix
                    in="blur"
                    mode="matrix"
                    values="
                      1 0 0 0 0
                      0 1 0 0 0
                      0 0 1 0 0
                      0 0 0 28 -11"
                    result="goo"
                  />
                  <feComposite in="SourceGraphic" in2="goo" operator="atop" />
                </filter>

                <radialGradient id="venom-core-grad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#020308" />
                  <stop offset="80%" stopColor="#04060d" />
                  <stop offset="100%" stopColor="#141838" />
                </radialGradient>
              </defs>

              {/* Expanding symbiote core from the exact clicked button */}
              <motion.circle
                cx={origin.x}
                cy={origin.y}
                fill="url(#venom-core-grad)"
                initial={{ r: 0 }}
                animate={
                  phase === "engulf"
                    ? { r: diag * 1.12 }
                    : { cx: viewport.w / 2, cy: viewport.h / 2, r: 0, opacity: 0.15 }
                }
                transition={
                  phase === "engulf"
                    ? { duration: 0.72, ease: [0.64, 0, 0.24, 1] }
                    : { duration: 0.72, ease: [0.16, 1, 0.3, 1] }
                }
              />

              {/* Crawling organic tendrils merging via metaball filter */}
              {TENDRILS.map((t, idx) => {
                const rad = (t.angle * Math.PI) / 180;
                const endX = origin.x + Math.cos(rad) * diag * 0.92 * t.dist;
                const endY = origin.y + Math.sin(rad) * diag * 0.92 * t.dist;
                const midX = origin.x + Math.cos(rad) * diag * 0.44 * t.dist;
                const midY = origin.y + Math.sin(rad) * diag * 0.44 * t.dist;
                const revealX = viewport.w / 2 + Math.cos(rad) * diag * 0.78;
                const revealY = viewport.h / 2 + Math.sin(rad) * diag * 0.78;

                return (
                  <motion.circle
                    key={idx}
                    fill="#020207"
                    initial={{ cx: origin.x, cy: origin.y, r: 0 }}
                    animate={
                      phase === "engulf"
                        ? {
                            cx: [origin.x, midX, endX],
                            cy: [origin.y, midY, endY],
                            r: [12, diag * 0.28 * t.scale, diag * 0.48],
                          }
                        : {
                            cx: [viewport.w / 2, revealX],
                            cy: [viewport.h / 2, revealY],
                            r: [diag * 0.42, 0],
                          }
                    }
                    transition={
                      phase === "engulf"
                        ? {
                            duration: t.duration,
                            delay: t.delay,
                            ease: [0.55, 0, 0.18, 1],
                          }
                        : {
                            duration: 0.76,
                            delay: idx * 0.015,
                            ease: [0.22, 1, 0.36, 1],
                          }
                    }
                  />
                );
              })}
            </svg>

            {/* Glossy indigo-silver specular ripple ring at the peak of engulf/reveal */}
            <motion.div
              initial={{ opacity: 0, scale: 0.35 }}
              animate={
                phase === "engulf"
                  ? { opacity: [0, 0.6, 0], scale: [0.35, 2.2, 3.2] }
                  : { opacity: [0.5, 0], scale: [0.55, 2.5] }
              }
              transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
              style={{
                position: "absolute",
                left: phase === "engulf" ? origin.x : viewport.w / 2,
                top: phase === "engulf" ? origin.y : viewport.h / 2,
                width: diag * 0.42,
                height: diag * 0.42,
                marginLeft: -(diag * 0.21),
                marginTop: -(diag * 0.21),
                borderRadius: "50%",
                background:
                  "radial-gradient(circle, transparent 50%, rgba(167, 139, 250, 0.42) 66%, rgba(240, 171, 252, 0.34) 75%, transparent 86%)",
                filter: "blur(14px)",
                mixBlendMode: "screen",
                pointerEvents: "none",
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </VenomContext.Provider>
  );
}
