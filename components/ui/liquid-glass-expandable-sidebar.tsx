"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { ArrowLeftToLine, ArrowRightFromLine, ChevronDown, ChevronRight, PanelsTopLeft, Search, X } from "lucide-react";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

const navigationStyles = `
.gn-scope {
  --gn-card: var(--color-card, #ffffff);
  --gn-ink: var(--color-card-foreground, #1b183a);
  --gn-muted: color-mix(in srgb, var(--gn-ink) 66%, var(--gn-card));
  --gn-accent: var(--color-primary, #6358ed);
  --gn-ring: color-mix(in srgb, var(--gn-accent) 55%, var(--gn-ink));
  --gn-line: rgba(99, 88, 237, 0.16);
  --gn-tint: #f5f3ff;
  --gn-edge-light: #ffffff;
  --gn-shadow: #1b183a;
  --gn-selection: color-mix(in srgb, var(--gn-accent) 16%, var(--gn-card));
  color: var(--gn-ink);
  font: inherit;
  min-inline-size: 0;
  max-inline-size: 100%;
}

.gn-scope[data-gn-theme="light"] { color-scheme: light; }
.gn-scope[data-gn-theme="dark"] {
  color-scheme: dark;
  --gn-card: #120926;
  --gn-ink: #f8f5ff;
  --gn-edge-light: #e9d5ff;
  --gn-shadow: #05020d;
  --gn-line: rgba(233, 213, 255, 0.22);
}
.gn-scope *, .gn-scope *::before, .gn-scope *::after { box-sizing: border-box; }
.gn-scope [hidden] { display: none !important; }
.gn-scope a { color: inherit; text-decoration: none; }
.gn-scope button, .gn-scope input { font: inherit; color: inherit; }
.gn-scope button { cursor: pointer; }
.gn-scope :focus-visible {
  outline: 2px solid var(--gn-ring);
  outline-offset: 2px;
  box-shadow: 0 0 0 2px var(--gn-card);
}
.gn-scope ::selection { background: var(--gn-accent); color: #ffffff; }

.gn-material {
  --gn-scrim: 56%;
  --gn-face-light: 18%;
  background:
    linear-gradient(150deg, color-mix(in srgb, var(--gn-edge-light) var(--gn-face-light), transparent), transparent 44%),
    linear-gradient(color-mix(in srgb, var(--gn-card) var(--gn-scrim), transparent), color-mix(in srgb, var(--gn-card) var(--gn-scrim), transparent)),
    color-mix(in srgb, var(--gn-tint) calc(var(--gn-opacity) * 100%), transparent);
  -webkit-backdrop-filter: blur(var(--gn-blur)) saturate(var(--gn-saturation));
  backdrop-filter: blur(var(--gn-blur)) saturate(var(--gn-saturation)) var(--gn-displacement, blur(0px));
  mask-image: var(--gn-lens-mask, none);
  box-shadow:
    inset 0 0 0 .75px color-mix(in srgb, var(--gn-edge-light) calc(var(--gn-edge) * 65%), transparent),
    inset 0 1px 1px color-mix(in srgb, var(--gn-edge-light) calc(var(--gn-edge) * 95%), transparent),
    inset 0 -1px 1px color-mix(in srgb, var(--gn-edge-light) calc(var(--gn-edge) * 65%), transparent),
    inset 0 7px 10px -7px color-mix(in srgb, var(--gn-edge-light) calc(var(--gn-bend) * 60%), transparent),
    inset 0 -7px 10px -7px color-mix(in srgb, var(--gn-shadow) calc(var(--gn-bend) * 20%), transparent),
    0 14px 30px -16px color-mix(in srgb, var(--gn-shadow) 32%, transparent);
}

.gn-filter-defs { position: absolute; pointer-events: none; }
.gn-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .gn-material { background: var(--gn-card); }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .gn-material {
    background: var(--gn-card);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}
@media (forced-colors: active) {
  .gn-material { border: 1px solid CanvasText; box-shadow: none; }
  .gn-scope :focus-visible { outline-color: Highlight; }
}

.gn-sidebar {
  --gn-sidebar-limit: max(212px, calc(100svh - var(--gn-sidebar-inset, 28px)));
  position: relative;
  inline-size: 286px;
  max-inline-size: 100%;
  min-block-size: min(520px, var(--gn-sidebar-limit));
  max-block-size: var(--gn-sidebar-limit);
  block-size: var(--gn-sidebar-limit);
  padding: 14px;
  border-radius: 26px;
  display: flex;
  flex-direction: column;
}
.gn-sidebar-surface {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: var(--lg-bg);
  -webkit-backdrop-filter: var(--lg-blur);
  backdrop-filter: var(--lg-blur) var(--gn-displacement, blur(0px));
  mask-image: var(--gn-lens-mask, none);
  border: var(--lg-border);
  box-shadow: var(--lg-shadow);
}
.gn-sidebar > :not(.gn-sidebar-surface) { position: relative; }
.gn-sidebar[data-expanded="false"] { inline-size: 68px; padding-inline: 8px; border-radius: 32px; }
.gn-sidebar :is(button, input, a) { min-block-size: 42px; }
.gn-sidebar :is(button, a) { min-inline-size: 42px; touch-action: manipulation; }
.gn-sidebar button {
  display: grid;
  place-items: center;
  background: transparent;
  border: 0;
  border-radius: 12px;
  inline-size: 40px;
  padding: 0;
  flex: 0 0 40px;
}
.gn-sidebar :is(button, a):hover { background: rgba(99, 88, 237, 0.08); }
.gn-sidebar :is(a, button, input):focus-visible { position: relative; z-index: 1; outline-offset: -2px; box-shadow: none; }
.gn-sidebar svg { inline-size: 17px; block-size: 17px; stroke-width: 1.8; flex: none; }

.gn-sidebar-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 4px 0 16px;
}
.gn-sidebar-brand button { margin-inline-start: auto; }
.gn-sidebar[data-expanded="false"] .gn-sidebar-brand { flex-direction: column; gap: 6px; padding-block-end: 12px; }
.gn-sidebar[data-expanded="false"] .gn-sidebar-brand button { margin: 0; }
.gn-sidebar-mark, .gn-sidebar-avatar {
  display: grid;
  place-items: center;
  flex: none;
  inline-size: 36px;
  block-size: 36px;
  border-radius: 12px;
  background: var(--gn-selection);
  color: var(--gn-accent);
  box-shadow: inset 0 1px 1px color-mix(in srgb, var(--gn-edge-light) 70%, transparent);
}
.gn-sidebar-mark {
  inline-size: 44px;
  block-size: 44px;
  border-radius: 13px;
}
.gn-sidebar[data-expanded="false"] .gn-sidebar-mark {
  inline-size: 38px;
  block-size: 38px;
}
.gn-sidebar-mark img { inline-size: 100%; block-size: 100%; object-fit: contain; border-radius: inherit; }
.gn-sidebar-brand-copy, .gn-sidebar-label { min-inline-size: 0; }
.gn-sidebar-brand-copy strong {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 1.22rem;
  font-weight: 800;
  font-family: Manrope, "DM Sans", sans-serif;
  letter-spacing: -.035em;
  line-height: 1.05;
}
.gn-sidebar-label strong {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: .9rem;
  font-weight: 800;
  font-family: Manrope, "DM Sans", sans-serif;
  letter-spacing: -.02em;
}
.gn-sidebar-brand-copy small {
  display: block;
  margin-block-start: 3px;
  color: var(--gn-muted);
  font-size: .56rem;
  font-weight: 700;
  letter-spacing: .04em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.gn-sidebar-account small {
  display: block;
  margin-block-start: 1px;
  color: var(--gn-muted);
  font-size: .62rem;
  letter-spacing: .04em;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.gn-sidebar-search {
  min-inline-size: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  margin-block-end: 13px;
  padding-inline-start: 11px;
  border: 1px solid rgba(255, 255, 255, 0.72);
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.34);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), inset 0 -1px 2px rgba(45, 24, 104, 0.05);
}
.gn-sidebar-search svg { color: var(--gn-muted); }
.gn-sidebar-search input {
  inline-size: 100%;
  min-inline-size: 0;
  margin-top: 0;
  padding: 0 6px 0 0;
  background: transparent;
  border: 0;
  border-radius: 10px;
  font-size: .8125rem;
  line-height: 1.4;
}
.gn-sidebar-search input:focus { outline: none; }
.gn-sidebar-search input::placeholder { color: var(--gn-muted); opacity: 0.8; }
.gn-sidebar-search input::-webkit-search-cancel-button { display: none; }
.gn-sidebar-search button { margin-inline-start: -7px; }

.gn-sidebar-body {
  --gn-list-start-fade: 0px;
  --gn-list-end-fade: 0px;
  position: relative;
  flex: 1 1 auto;
  min-block-size: 0;
  display: flex;
  flex-direction: column;
  padding-top: 4px;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--gn-accent) 28%, transparent) transparent;
}
.gn-sidebar-group--bottom {
  margin-block-start: auto;
  padding-block-start: 14px;
  border-block-start: 1px solid var(--gn-line);
}
.gn-sidebar-note {
  margin: 14px 2px 2px;
  padding: 12px 13px;
  border-radius: 15px;
  background: rgba(255, 255, 255, 0.36);
  border: 1px solid rgba(255, 255, 255, 0.7);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
  display: flex;
  align-items: flex-start;
  gap: 10px;
  color: var(--gn-accent);
  font-size: 11.5px;
  line-height: 1.45;
}
.gn-sidebar-note b { display: block; color: var(--gn-ink); font-size: 12px; font-weight: 800; }
.gn-sidebar-note small { display: block; color: var(--gn-muted); font-size: 11px; margin-top: 2px; }
.gn-sidebar-note svg { width: 18px; height: 18px; flex-shrink: 0; margin-top: 2px; }
.gn-sidebar-body[data-scrollable="true"] {
  mask-image: linear-gradient(transparent, black var(--gn-list-start-fade),
    black calc(100% - var(--gn-list-end-fade)), transparent);
}
.gn-sidebar-body[data-scroll-start="true"] { --gn-list-start-fade: 12px; }
.gn-sidebar-body[data-scroll-end="true"] { --gn-list-end-fade: 16px; }
.gn-sidebar-body:focus-within { mask-image: none; }
.gn-sidebar[data-expanded="false"] .gn-sidebar-body[data-scrollable="false"] { overflow: visible; }
.gn-sidebar-brand, .gn-sidebar-search, .gn-sidebar-account { flex-shrink: 0; }
.gn-sidebar-selection {
  position: absolute;
  inset: 0 0 auto;
  height: 42px;
  opacity: 0;
  border-radius: 15px;
  pointer-events: none;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.72), rgba(237, 233, 254, 0.56));
  border: 1px solid rgba(255, 255, 255, 0.82);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.96),
    0 6px 16px -6px rgba(99, 88, 237, 0.28);
}
.gn-sidebar-group + .gn-sidebar-group {
  margin-block-start: 10px;
  padding-block-start: 10px;
  border-block-start: 1px solid var(--gn-line);
}
.gn-sidebar-group p {
  margin: 0 10px 4px;
  color: var(--gn-muted);
  font-size: .65rem;
  font-weight: 800;
  letter-spacing: .09em;
  text-transform: uppercase;
}
.gn-sidebar-group ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
.gn-sidebar-row { display: flex; align-items: center; }
.gn-sidebar-row a, .gn-sidebar-children a, .gn-sidebar-account {
  display: flex;
  align-items: center;
  position: relative;
  gap: 9px;
  padding-inline: 10px;
  border-radius: 15px;
  min-inline-size: 0;
}
.gn-sidebar-row a { flex: 1; }
.gn-sidebar-icon { display: grid; place-items: center; flex: 0 0 18px; color: var(--gn-ink); opacity: .78; }
.gn-sidebar a[data-selected="true"] .gn-sidebar-icon { color: var(--gn-accent); opacity: 1; }
.gn-sidebar-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: .8125rem;
  font-weight: 600;
}
.gn-sidebar a[data-selected="true"] { font-weight: 750; color: var(--gn-accent); }
.gn-sidebar-disclosure[aria-expanded="false"] svg { transform: rotate(-90deg); }
.gn-sidebar-group .gn-sidebar-children {
  margin-inline-start: 18px;
  border-inline-start: 1px solid var(--gn-line);
  padding-inline-start: 5px;
}
.gn-sidebar-children a { padding-inline-start: 8px; }
.gn-sidebar-children svg { inline-size: 14px; block-size: 14px; }
.gn-sidebar-badge { inline-size: 6px; block-size: 6px; flex: none; border-radius: 50%; background: var(--gn-accent); }
.gn-sidebar-empty { margin: 0; padding: 10px 6px; color: var(--gn-muted); font-size: .8125rem; }
.gn-sidebar-account {
  min-block-size: 54px;
  margin-block-start: 12px;
  padding: 8px 4px 2px;
  border-block-start: 1px solid var(--gn-line);
  border-radius: 0 0 14px 14px;
}
.gn-sidebar-account[aria-current] { background: var(--gn-selection); }
.gn-sidebar-avatar { border-radius: 50%; font-size: .6875rem; font-weight: 800; color: var(--gn-accent); }
.gn-sidebar-account > svg { margin-inline-start: auto; color: var(--gn-muted); }
.gn-sidebar[data-expanded="false"] :is(.gn-sidebar-row a, .gn-sidebar-account) { justify-content: center; padding-inline: 0; }
.gn-sidebar[data-expanded="false"] .gn-sidebar-row a[data-selected="true"]::after { position: absolute; inset-inline-end: 5px; }
.gn-sidebar[data-expanded="false"] .gn-sidebar-label {
  display: none;
  position: absolute;
  inset-inline-start: calc(100% + 10px);
  z-index: 30;
  inline-size: max-content;
  max-inline-size: 164px;
  padding: 6px 10px;
  color: var(--gn-ink);
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--gn-line);
  border-radius: 8px;
  box-shadow: 0 8px 20px rgba(27, 24, 58, 0.14);
}
.gn-sidebar[data-expanded="false"] a:is(:hover, :focus-visible) .gn-sidebar-label { display: block; }

@media (forced-colors: active) {
  .gn-sidebar a { color: LinkText; }
  .gn-sidebar a[data-selected="true"], .gn-sidebar-account[aria-current] { border: 1px solid Highlight; }
  .gn-sidebar-search { border-color: CanvasText; }
}
`;

const notchGeometry = { top: 24, bottom: 78, middle: 51, radius: 27 };
const clampEffect = (value = 1) => Number.isFinite(value) ? Math.max(0, Math.min(1.5, value)) : 1;
function notchScoop(width: number, count: number, center: number) {
  return Math.max(1, Math.min(48, (width - 24) / Math.max(1, count) * 0.72, center - 4, width - center - 4));
}

const clearNavigationGlass = {
  blur: 10,
  opacity: 0.22,
  saturation: 1.4,
  edge: 0.9,
  distortion: 20,
};

type GlassSettings = {
  blur: number;
  opacity: number;
  saturation: number;
  tint: string;
  edge: number;
  distortion: number;
};

type GlassNavItem = {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  badge?: string;
};

type NavigationGlassProps = {
  glass?: Partial<GlassSettings>;
  theme?: "light" | "dark";
  accent?: string;
  motion?: boolean;
  effects?: { speed?: number };
  className?: string;
  style?: CSSProperties;
};

function isPlainNavigation(event: MouseEvent<HTMLAnchorElement>) {
  return !event.defaultPrevented && event.button === 0 &&
    !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
    event.currentTarget.target !== "_blank";
}

const range = (value: number | undefined, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const navigationSpeed = (speed?: number) => range(speed, 1, 0.5, 2);

function useNavigationReducedMotion(motion: boolean) {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced || !motion;
}

const svgNamespace = "http://www.w3.org/2000/svg";

function roundedDistance(x: number, y: number, halfWidth: number, halfHeight: number, radius: number) {
  const dx = Math.abs(x) - halfWidth + radius;
  const dy = Math.abs(y) - halfHeight + radius;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
}

function useNavigationRefraction(scope: RefObject<HTMLDivElement | null>, distortion: number) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  useEffect(() => {
    const root = scope.current;
    const svgBackdrop = /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/CriOS/.test(navigator.userAgent);
    if (!root || distortion === 0 || !svgBackdrop || !CSS.supports("backdrop-filter", "url(#lens)")) return;

    const preference = window.matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)");
    const svg = document.createElementNS(svgNamespace, "svg");
    svg.setAttribute("class", "gn-filter-defs");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    const definitions = document.createElementNS(svgNamespace, "defs");
    svg.append(definitions);
    root.append(svg);

    let frame = 0;
    const surfaces = Array.from(root.querySelectorAll<HTMLElement>("[data-gn-lens]"));
    const signatures = new Map<HTMLElement, string>();
    const clear = (surface: HTMLElement) => {
      surface.style.removeProperty("--gn-displacement");
      surface.style.removeProperty("--gn-lens-mask");
      signatures.delete(surface);
    };

    function build() {
      frame = 0;
      for (const [index, surface] of surfaces.entries()) {
        if (preference.matches || !surface.offsetWidth || !surface.offsetHeight) {
          clear(surface);
          continue;
        }
        const width = surface.offsetWidth;
        const height = surface.offsetHeight;
        const rail = surface.closest<HTMLElement>('[data-variant="notched"][data-shaped="true"]');
        const notched = rail && surface.dataset.gnLens === "rail";
        const center = Number(rail?.dataset.center ?? width / 2);
        const depth = Number(rail?.dataset.notchDepth ?? 32);
        const scoop = notchScoop(width, rail?.querySelectorAll(".gn-rail-link").length ?? 1, center);
        const radius = Math.min(parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 26, width / 2, height / 2);
        const signature = [width, height, radius, notched ? center : 0, notched ? depth : 0].join(":");
        if (signatures.get(surface) === signature) continue;

        const map = document.createElement("canvas");
        map.width = Math.min(224, Math.ceil(width / 2));
        map.height = Math.min(256, Math.ceil(height / 2));
        const ctx = map.getContext("2d");
        if (!ctx) continue;
        const image = ctx.createImageData(map.width, map.height);
        const bevel = Math.min(18, height / 4);
        const distance = notched
          ? (x: number, y: number) => {
              const offset = Math.min(Math.abs(x - center) / scoop, 1);
              const bowl = (1 - offset * offset) ** 2;
              const { middle, radius: edge, top } = notchGeometry;
              return Math.max(roundedDistance(x - width / 2, y - middle, width / 2, edge, edge), top + depth * bowl - y);
            }
          : (x: number, y: number) => roundedDistance(x - width / 2, y - height / 2, width / 2, height / 2, radius);

        for (let row = 0; row < map.height; row++) {
          for (let column = 0; column < map.width; column++) {
            const x = (column + 0.5) * width / map.width;
            const y = (row + 0.5) * height / map.height;
            const d = distance(x, y);
            const bend = d < 0 ? Math.sin(Math.min(1, -d / bevel) * Math.PI) : 0;
            const dx = distance(x + 1, y) - distance(x - 1, y);
            const dy = distance(x, y + 1) - distance(x, y - 1);
            const length = Math.hypot(dx, dy) || 1;
            const pixel = (row * map.width + column) * 4;
            image.data[pixel] = 128 + dx / length * bend * 110;
            image.data[pixel + 1] = 128 + dy / length * bend * 110;
            image.data[pixel + 2] = 128;
            image.data[pixel + 3] = 255;
          }
        }

        ctx.putImageData(image, 0, 0);
        const filterId = `gn-optics-${id}-${index}`;
        const maskId = `${filterId}-boundary`;
        const filter = document.createElementNS(svgNamespace, "filter");
        const lens = document.createElementNS(svgNamespace, "feImage");
        const displacement = document.createElementNS(svgNamespace, "feDisplacementMap");
        const attributes = (element: SVGElement, values: Record<string, string>) => {
          for (const [key, value] of Object.entries(values)) element.setAttribute(key, value);
        };
        attributes(filter, { id: filterId, x: "0", y: "0", width: "100%", height: "100%", "color-interpolation-filters": "sRGB" });
        attributes(lens, { href: map.toDataURL(), width: "100%", height: "100%", preserveAspectRatio: "none", result: "lens" });
        attributes(displacement, { in: "SourceGraphic", in2: "lens", scale: String(distortion), xChannelSelector: "R", yChannelSelector: "G" });
        filter.append(lens, displacement);
        definitions.querySelector(`#${filterId}`)?.remove();
        definitions.append(filter);

        definitions.querySelector(`#${maskId}`)?.remove();
        if (notched) {
          surface.style.removeProperty("--gn-lens-mask");
        } else {
          const bounds = document.createElementNS(svgNamespace, "mask");
          const shape = document.createElementNS(svgNamespace, "rect");
          attributes(bounds, {
            id: maskId, maskUnits: "userSpaceOnUse", maskContentUnits: "userSpaceOnUse",
            x: "0", y: "0", width: String(width), height: String(height),
          });
          attributes(shape, { width: String(width), height: String(height), rx: String(radius), fill: "white" });
          bounds.append(shape);
          definitions.append(bounds);
          surface.style.setProperty("--gn-lens-mask", `url(#${maskId})`);
        }

        surface.style.setProperty("--gn-displacement", `url(#${filterId})`);
        signatures.set(surface, signature);
      }
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(build);
    };
    const observer = new ResizeObserver(schedule);
    surfaces.forEach(surface => observer.observe(surface));
    preference.addEventListener("change", schedule);
    root.addEventListener("glass:settled", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      preference.removeEventListener("change", schedule);
      root.removeEventListener("glass:settled", schedule);
      surfaces.forEach(clear);
      svg.remove();
    };
  }, [scope, id, distortion]);
}

function NavigationGlass({
  glass, theme, accent, motion = true, className = "", style, children,
}: NavigationGlassProps & { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const material = clearNavigationGlass;
  const distortion = range(glass?.distortion, material.distortion, 0, 60);
  useNavigationRefraction(root, distortion);
  const materialStyle = {
    "--gn-blur": `${range(glass?.blur, material.blur, 0, 40)}px`,
    "--gn-opacity": range(glass?.opacity, material.opacity, 0.04, 0.95),
    "--gn-saturation": range(glass?.saturation, material.saturation, 0.5, 2),
    "--gn-edge": range(glass?.edge, material.edge, 0, 1),
    "--gn-bend": distortion / 60,
    ...(glass?.tint ? { "--gn-tint": glass.tint } : {}),
    ...(accent ? { "--gn-accent": accent } : {}),
    ...style,
  } as CSSProperties;
  return (
    <div ref={root} className={`gn-scope ${className}`} data-gn-theme={theme} data-motion={motion ? "on" : "off"} style={materialStyle}>
      <style>{navigationStyles}</style>
      {children}
    </div>
  );
}

gsap.registerPlugin(Flip, useGSAP);

type GlassSidebarItem = GlassNavItem & { children?: GlassNavItem[] };
type GlassNavGroup = { label: string; items: GlassSidebarItem[] };
type ExpandableGlassSidebarProps = NavigationGlassProps & {
  groups: GlassNavGroup[];
  activeId?: string;
  brand?: string;
  brandDetail?: string;
  brandIcon?: ReactNode;
  footerNote?: ReactNode;
  account?: { id?: string; name: string; detail: string; initials: string; href: string };
  expanded?: boolean;
  defaultExpanded?: boolean;
  selectionLight?: number;
  onExpandedChange?: (expanded: boolean) => void;
  onNavigate?: (item: GlassNavItem, event: MouseEvent<HTMLAnchorElement>) => void;
};

function LiquidGlassExpandableSidebar({
  groups, activeId, brand = "BriefReady", brandDetail, brandIcon, footerNote, account, expanded: controlled,
  defaultExpanded = true, onExpandedChange, onNavigate, motion = true, selectionLight = 1, effects, ...material
}: ExpandableGlassSidebarProps) {
  const [localExpanded, setLocalExpanded] = useState(defaultExpanded);
  const [search, setSearch] = useState("");
  const [closedGroups, setClosedGroups] = useState<Set<string>>(() => new Set());
  const expanded = controlled ?? localExpanded;
  const query = expanded ? search.trim().toLowerCase() : "";
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const searchBox = useRef<HTMLDivElement>(null);
  const bodyId = useId();
  const flip = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const reduced = useNavigationReducedMotion(motion);
  const speed = navigationSpeed(effects?.speed);

  const filtered = groups.map(group => ({
    label: group.label,
    items: group.items.filter(item => item.label.toLowerCase().includes(query) ||
      item.children?.some(child => child.label.toLowerCase().includes(query))),
  }));
  const hasResults = filtered.some(group => group.items.length > 0);

  const toggle = () => {
    if (root.current && !reduced) flip.current = Flip.getState(root.current);
    if (controlled === undefined) setLocalExpanded(!expanded);
    onExpandedChange?.(!expanded);
  };
  const clearSearch = () => {
    setSearch("");
    input.current?.focus();
  };
  const toggleGroup = (id: string) => {
    setClosedGroups(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const navigate = (item: GlassNavItem, event: MouseEvent<HTMLAnchorElement>) => {
    if (isPlainNavigation(event)) onNavigate?.(item, event);
  };

  useEffect(() => {
    if (expanded) return;
    setSearch("");
    if (searchBox.current?.contains(document.activeElement) || body.current?.contains(document.activeElement) &&
      (document.activeElement instanceof HTMLButtonElement || document.activeElement?.closest(".gn-sidebar-children"))) {
      toggleButton.current?.focus();
    }
  }, [expanded]);

  useGSAP(() => {
    const snapshot = flip.current;
    flip.current = null;
    if (snapshot && root.current && !reduced) {
      Flip.from(snapshot, { targets: root.current, duration: .5 / speed, ease: "power2.inOut", scale: false });
    } else if (reduced && root.current) {
      Flip.killFlipsOf(root.current, true);
    }
  }, { scope: root, dependencies: [expanded, reduced, speed] });

  useGSAP(context => {
    const list = body.current;
    const light = marker.current;
    if (!list || !light) return;
    let tween: gsap.core.Tween | undefined;
    const updateScrollEdges = () => {
      const remaining = list.scrollHeight - list.clientHeight;
      list.dataset.scrollable = String(remaining > 1);
      list.dataset.scrollStart = String(list.scrollTop > 1);
      list.dataset.scrollEnd = String(remaining - list.scrollTop > 1);
    };
    const update = () => {
      updateScrollEdges();
      const selected = list.querySelector<HTMLElement>('[data-selected="true"]');
      tween?.kill();
      if (!selected) {
        light.style.opacity = "0";
        return;
      }
      let top = 0;
      for (let node: HTMLElement | null = selected; node && node !== list; node = node.offsetParent as HTMLElement | null) {
        top += node.offsetTop;
      }
      const animate = !reduced && light.style.opacity === "1";
      context.ignore(() => {
        tween = gsap.to(light, { y: top, height: selected.offsetHeight, opacity: 1, duration: animate ? .4 / speed : 0, ease: "power2.out" });
      });
    };
    update();
    const resize = new ResizeObserver(entries => {
      if (entries.some(entry => entry.target === list)) update();
    });
    resize.observe(list);
    list.addEventListener("scroll", updateScrollEdges, { passive: true });
    return () => {
      resize.disconnect();
      list.removeEventListener("scroll", updateScrollEdges);
      tween?.kill();
    };
  }, { scope: root, dependencies: [activeId, query, expanded, closedGroups, groups, reduced, speed], revertOnUpdate: true });

  const currentAccount = account?.id !== undefined && account.id === activeId;
  return (
    <NavigationGlass {...material} motion={motion}>
      <nav className="gn-sidebar" ref={root} data-expanded={expanded}
        aria-label={`${brand} navigation`} style={{ "--gn-strength": clampEffect(selectionLight) } as CSSProperties}>
        <div className="gn-sidebar-surface gn-material" data-gn-lens="sidebar" aria-hidden="true" />
        <div className="gn-sidebar-brand">
          <span className="gn-sidebar-mark" aria-hidden="true">{brandIcon ?? <PanelsTopLeft />}</span>
          {expanded && <div className="gn-sidebar-brand-copy"><strong>{brand}</strong>{brandDetail && <small>{brandDetail}</small>}</div>}
          <button type="button" ref={toggleButton} aria-expanded={expanded} aria-controls={bodyId}
            aria-label={expanded ? "Collapse navigation" : "Expand navigation"} onClick={toggle}>
            {expanded ? <ArrowLeftToLine aria-hidden="true" /> : <ArrowRightFromLine aria-hidden="true" />}
          </button>
        </div>
        <div className="gn-sidebar-body" ref={body} id={bodyId}>
          <div className="gn-sidebar-selection" ref={marker} aria-hidden="true" />
          {filtered.filter(group => group.items.length > 0).map((group, gIdx, arr) => (
            <div className={`gn-sidebar-group${arr.length > 1 && gIdx === arr.length - 1 ? " gn-sidebar-group--bottom" : ""}`} key={group.label}>
              {expanded && <p>{group.label}</p>}
              <ul aria-label={group.label}>
                {group.items.map(item => {
                  const children = item.label.toLowerCase().includes(query) ? item.children :
                    item.children?.filter(child => child.label.toLowerCase().includes(query));
                  const open = expanded && (!!query || !closedGroups.has(item.id));
                  const childIsCurrent = item.children?.some(child => child.id === activeId);
                  const current = item.id === activeId;
                  const currentBranch = childIsCurrent && !open;
                  const panelId = `${bodyId}-${encodeURIComponent(item.id)}`;
                  return (
                    <li key={item.id}>
                      <div className="gn-sidebar-row">
                        <a href={item.href} data-selected={current || !!currentBranch}
                          aria-label={item.badge ? `${item.label}, ${item.badge}` : item.label}
                          aria-current={current ? "page" : currentBranch ? "location" : undefined}
                          onClick={event => navigate(item, event)}>
                          <span className="gn-sidebar-icon" aria-hidden="true">{item.icon}</span>
                          <span className="gn-sidebar-label" aria-hidden="true">{item.label}</span>
                          {expanded && item.badge && <span className="gn-sidebar-badge" aria-hidden="true" />}
                        </a>
                        {expanded && !!children?.length && !query && (
                          <button type="button" className="gn-sidebar-disclosure" aria-label={`${item.label} subpages`}
                            aria-expanded={open} aria-controls={panelId} onClick={() => toggleGroup(item.id)}>
                            <ChevronDown aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {!!children?.length && (
                        <ul className="gn-sidebar-children" id={panelId} hidden={!open}>
                          {children.map(child => (
                            <li key={child.id}>
                              <a href={child.href} aria-current={child.id === activeId ? "page" : undefined} data-selected={child.id === activeId}
                                onClick={event => navigate(child, event)}>
                                <span className="gn-sidebar-icon" aria-hidden="true">{child.icon}</span>
                                <span className="gn-sidebar-label">{child.label}</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <p role="status" className={hasResults ? "gn-sr-only" : "gn-sidebar-empty"}>
            {!hasResults && (query ? "No matching pages. Try another name." : "No pages available.")}
            {hasResults && query && "Matching pages shown."}
          </p>
        </div>
        {expanded && footerNote && <div className="gn-sidebar-note">{footerNote}</div>}
        {account && (
          <a className="gn-sidebar-account" href={account.href} aria-label={expanded ? undefined : account.name}
            aria-current={currentAccount ? "page" : undefined}
            onClick={event => { if (account.id) navigate({ id: account.id, label: account.name, href: account.href, icon: null }, event); }}>
            <span className="gn-sidebar-avatar" aria-hidden="true">{account.initials}</span>
            <span className="gn-sidebar-label" aria-hidden={!expanded || undefined}><strong>{account.name}</strong>{" "}<small>{account.detail}</small></span>
            {expanded && <ChevronRight aria-hidden="true" />}
          </a>
        )}
      </nav>
    </NavigationGlass>
  );
}

export default LiquidGlassExpandableSidebar;
export { LiquidGlassExpandableSidebar };
export type { ExpandableGlassSidebarProps, GlassNavItem, NavigationGlassProps, GlassSettings, GlassNavGroup, GlassSidebarItem };
