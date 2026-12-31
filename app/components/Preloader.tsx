"use client";

import { useEffect, useState } from "react";

const MIN_DURATION_MS = 1100;
const FADE_DURATION_MS = 400;

export default function Preloader() {
  const [phase, setPhase] = useState<"visible" | "fading" | "hidden">("visible");

  useEffect(() => {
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
  }, []);

  if (phase === "hidden") return null;

  return (
    <div
      className={`preloader${phase === "fading" ? " preloader--fading" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Loading BriefReady"
    >
      <div className="preloader__inner">
        <div className="preloader__mark-wrap">
          <span className="preloader__ring" aria-hidden="true" />
          <img src="/mark.svg" alt="" width={58} height={58} className="preloader__mark" />
        </div>
        <div className="preloader__brand">
          Brief<span>Ready</span>
        </div>
        <div className="preloader__tagline">CLARIFY · ALIGN · DELIVER</div>
        <div className="preloader__bar" aria-hidden="true">
          <div className="preloader__bar-fill" />
        </div>
      </div>
    </div>
  );
}
