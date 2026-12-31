"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import "@/components/ui/briefready-loader.css";

const MIN_DURATION_MS = 2200;
const FADE_DURATION_MS = 480;

// Exact BriefReady capital "B" split into 2 halves starting from opposite corners:
// Line 1 starts at top-left corner (15, 13) -> down spine -> bottom -> lower bowl -> waist (41, 35)
// Line 2 starts at opposite waist corner (41, 35) -> upper bowl -> top bar -> top-left corner (15, 13)
const B_HALF_1 = "M15 13 V53 H42 C55 52 55 36 41 35";
const B_HALF_2 = "M41 35 L45 31 C52 24 47 13 37 13 H15";

export default function Preloader() {
  const pathname = usePathname();
  const isReplyPage = Boolean(pathname?.startsWith("/reply/"));
  const [phase, setPhase] = useState<"visible" | "fading" | "hidden">(
    isReplyPage ? "hidden" : "visible"
  );

  useEffect(() => {
    if (isReplyPage) {
      setPhase("hidden");
      return;
    }

    const start = Date.now();
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      const elapsed = Date.now() - start;
      const wait = Math.max(0, MIN_DURATION_MS - elapsed);
      fadeTimer = setTimeout(() => {
        setPhase("fading");
        hideTimer = setTimeout(() => setPhase("hidden"), FADE_DURATION_MS);
      }, wait);
    };

    if (document.readyState === "complete") {
      finish();
    } else {
      window.addEventListener("load", finish, { once: true });
    }

    return () => {
      window.removeEventListener("load", finish);
      if (fadeTimer) clearTimeout(fadeTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, [isReplyPage]);

  if (isReplyPage || phase === "hidden") return null;

  return (
    <div
      className={`br-loader${phase === "fading" ? " br-loader--fading" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Loading BriefReady"
    >
      <div className="br-loader__halo" aria-hidden="true" />

      <div className="br-loader__inner">
        <div className="br-loader__stage">
          <svg
            className="br-loader__svg"
            viewBox="0 0 64 64"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="br-loader-bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7955f5" />
                <stop offset="100%" stopColor="#1B183A" />
              </linearGradient>

              <linearGradient id="br-flow-iris" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#6358ed" />
                <stop offset="52%" stopColor="#c4b5fd" />
                <stop offset="100%" stopColor="#ffffff" />
              </linearGradient>

              <linearGradient id="br-flow-orchid" x1="100%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#a78bfa" />
                <stop offset="52%" stopColor="#f0abfc" />
                <stop offset="100%" stopColor="#ffffff" />
              </linearGradient>

              <filter id="br-glow" x="-35%" y="-35%" width="170%" height="170%">
                <feGaussianBlur stdDeviation="1.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Squircle card backdrop fading in right as the 2 lines meet */}
            <rect
              className="br-loader__card-bg"
              width="64"
              height="64"
              rx="14"
              fill="url(#br-loader-bg)"
            />

            {/* Soft rounded frame border tracing around the logo */}
            <rect
              className="br-loader__frame-stroke"
              pathLength={100}
              x="0.75"
              y="0.75"
              width="62.5"
              height="62.5"
              rx="13.25"
              fill="none"
              stroke="url(#br-flow-iris)"
              strokeWidth="1.15"
              opacity="0.78"
            />

            {/* EXACTLY 2 flow lines starting from opposite corners of B and meeting to form B */}
            <g filter="url(#br-glow)" fill="none" strokeLinecap="round" strokeLinejoin="round">
              {/* Line 1: Starts at Top-Left corner (15,13) -> flows down & around bottom to (41,35) */}
              <path
                className="br-loader__b-half"
                pathLength={100}
                d={B_HALF_1}
                stroke="url(#br-flow-iris)"
                strokeWidth="2.6"
              />
              <path
                className="br-loader__b-half"
                pathLength={100}
                d={B_HALF_1}
                stroke="#ffffff"
                strokeWidth="1.1"
              />

              {/* Line 2: Starts at opposite Waist corner (41,35) -> flows up & over top to (15,13) */}
              <path
                className="br-loader__b-half"
                pathLength={100}
                d={B_HALF_2}
                stroke="url(#br-flow-orchid)"
                strokeWidth="2.6"
              />
              <path
                className="br-loader__b-half"
                pathLength={100}
                d={B_HALF_2}
                stroke="#ffffff"
                strokeWidth="1.1"
              />
            </g>

            {/* Meeting sparks when both lines collide to seal the B */}
            <circle className="br-loader__spark" cx="15" cy="13" r="2.2" fill="#e9d5ff" />
            <circle className="br-loader__spark" cx="41" cy="35" r="2.2" fill="#f5d0fe" />

            {/* Final unified white capital B */}
            <path
              className="br-loader__b-fill"
              d="M15 43V13h22c10 0 15 11 8 18l-4 4c14 1 14 17 1 18H15"
              fill="white"
            />

            {/* Final unified BriefReady signature mark inside the B */}
            <path
              className="br-loader__check-solid"
              d="m10 44 17-17h12m-12 13 8 8 20-22"
              fill="none"
              stroke="#3725ad"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div className="br-loader__sheen" aria-hidden="true" />
        </div>

        <div className="br-loader__wordmark">
          <div className="br-loader__brand">
            Brief<span>Ready</span>
          </div>
          <div className="br-loader__tagline">CLARIFY · ALIGN · DELIVER</div>
          <div className="br-loader__bar" aria-hidden="true">
            <div className="br-loader__bar-fill" />
          </div>
        </div>
      </div>
    </div>
  );
}
