"use client";

import { Suspense, lazy, useEffect, useState } from "react";

const Dithering = lazy(() =>
  import("@paper-design/shaders-react").then((mod) => ({ default: mod.Dithering }))
);

interface DitheringBackgroundProps {
  /** Accent color of the dithering pattern. Defaults to BriefReady purple (#6358ed). */
  colorFront?: string;
  /** Animation speed. Defaults to 0.2. */
  speed?: number;
  /** Layer opacity (0 - 1). Defaults to 0.26. */
  opacity?: number;
}

export function DitheringBackground({
  colorFront = "#6358ed",
  speed = 0.2,
  opacity = 0.26,
}: DitheringBackgroundProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <div
      aria-hidden="true"
      className="dither-bg"
      style={{ opacity }}
    >
      <Suspense fallback={null}>
        <Dithering
          colorBack="#00000000"
          colorFront={colorFront}
          shape="warp"
          type="4x4"
          speed={speed}
          minPixelRatio={1}
          style={{ width: "100%", height: "100%", display: "block" }}
        />
      </Suspense>
    </div>
  );
}

export default DitheringBackground;
