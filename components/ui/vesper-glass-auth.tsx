"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, InputHTMLAttributes, PropsWithChildren, ReactNode } from "react";

export type AuthMode = "signin" | "signup" | "reset";
export type AuthProvider = "google" | "apple";
export type AuthRequest =
  | { mode: "signin"; email: string; password: string; remember: boolean }
  | { mode: "signup"; name: string; email: string; password: string; acceptedTerms: true }
  | { mode: "reset"; email: string };

type AuthResult = void | string | Promise<void | string>;

export interface VesperGlassAuthProps {
  initialMode?: AuthMode;
  className?: string;
  /** Pointer tilt from 0 (flat) to 1 (full travel). Defaults to 0.7. */
  tiltStrength?: number;
  /** Pointer-driven glass highlights, from 0 to 1. Defaults to 0.75. */
  glareStrength?: number;
  onSubmit?: (request: AuthRequest) => AuthResult;
  onSocial?: (provider: AuthProvider, mode: "signin" | "signup") => AuthResult;
  onDemo?: () => void;
}

const copy = {
  signin: {
    title: ["Welcome", "back"],
    subtitle: "Sign in to your BriefReady workspace.",
    action: "Sign in",
    footer: "New to BriefReady?",
    switchLabel: "Sign up",
  },
  signup: {
    title: ["Create", "account"],
    subtitle: "Enter your details to get started.",
    action: "Create account",
    footer: "Already have an account?",
    switchLabel: "Sign in",
  },
  reset: {
    title: ["Reset", "password"],
    subtitle: "Enter your email to request a reset link.",
    action: "Send reset link",
    footer: "Remember your password?",
    switchLabel: "Sign in",
  },
};

type FieldProps = {
  label: string;
  icon: FieldIcon;
} & Pick<InputHTMLAttributes<HTMLInputElement>, "name" | "type" | "autoComplete" | "placeholder" | "pattern" | "title" | "defaultValue" | "disabled">;

function Field({ label, icon, type = "text", ...input }: FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const secret = type === "password";

  return (
    <div className="vg-field">
      <label className="vg-label" htmlFor={id}>{label}</label>
      <span className="vg-input-wrap">
        <AuthIcon name={icon} />
        <input id={id} {...input} required type={secret && visible ? "text" : type} />
        {secret && (
          <button
            type="button"
            className="vg-eye"
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            aria-controls={id}
            disabled={input.disabled}
            onClick={() => setVisible(!visible)}
          >
            <AuthIcon name={visible ? "eyeOff" : "eye"} />
          </button>
        )}
      </span>
    </div>
  );
}

type TransitionPhase = "idle" | "exit" | "enter";
type Notice = { text: string; isError: boolean } | null;
const swapAt = 490;
const finishAt = 1020;

export function VesperGlassAuth({
  initialMode = "signin",
  className = "",
  tiltStrength,
  glareStrength,
  onSubmit,
  onSocial,
  onDemo,
}: VesperGlassAuthProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [phase, setPhase] = useState<TransitionPhase>("idle");
  const [height, setHeight] = useState<number>();
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState<"form" | AuthProvider | null>(null);
  const [secretVersion, clearSecrets] = useState(0);
  const [remember, setRemember] = useState(true);
  const drafts = useRef({ name: "", email: "" });
  const timers = useRef<number[]>([]);
  const locked = useRef(false);
  const mounted = useRef(true);
  const restoreFocus = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const text = copy[mode];
  const switching = phase !== "idle";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      timers.current.forEach(window.clearTimeout);
    };
  }, []);

  useLayoutEffect(() => {
    const node = content.current;
    if (!node) return;
    const measure = () => setHeight(node.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [mode, notice]);

  useLayoutEffect(() => {
    content.current?.toggleAttribute("inert", switching);
  }, [switching]);

  useLayoutEffect(() => {
    if (switching || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body || content.current?.contains(document.activeElement)) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [mode, switching]);

  function switchMode(next: AuthMode) {
    if (locked.current || switching || next === mode) return;
    if (form.current) {
      const values = new FormData(form.current);
      drafts.current.email = String(values.get("email") ?? "");
      if (values.has("name")) drafts.current.name = String(values.get("name"));
    }
    restoreFocus.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setNotice(null);
      setMode(next);
      return;
    }
    locked.current = true;
    setPhase("exit");
    timers.current = [
      window.setTimeout(() => {
        setNotice(null);
        setMode(next);
        setPhase("enter");
      }, swapAt),
      window.setTimeout(() => {
        locked.current = false;
        timers.current = [];
        setPhase("idle");
      }, finishAt),
    ];
  }

  async function runAction(action: "form" | AuthProvider, task: () => AuthResult, fallback: string) {
    if (locked.current || switching) return;
    locked.current = true;
    setBusy(action);
    setNotice(null);
    try {
      const message = await task();
      if (mounted.current) {
        clearSecrets((version) => version + 1);
        setNotice({ text: message || fallback, isError: false });
      }
    } catch (error) {
      if (mounted.current) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : "Something went wrong. Please try again.";
        setNotice({ text: message, isError: true });
      }
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || switching) return;
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");
    let request: AuthRequest;
    if (mode === "signup") {
      const confirmation = event.currentTarget.elements.namedItem("confirmation") as HTMLInputElement;
      if (confirmation.value !== password) {
        confirmation.setCustomValidity("Enter the same password in both fields.");
        confirmation.reportValidity();
        return;
      }
      request = {
        mode,
        email,
        password,
        name: String(values.get("name") ?? "").trim(),
        acceptedTerms: true,
      };
    } else if (mode === "signin") {
      request = { mode, email, password, remember };
    } else {
      request = { mode, email };
    }
    const fallback = onSubmit
      ? { signin: "Signed in.", signup: "Account created.", reset: "Check your email for the next step." }[mode]
      : { signin: "Sign-in preview complete.", signup: "Account creation preview complete.", reset: "Password reset preview complete." }[mode];
    void runAction("form", () => onSubmit?.(request), fallback);
  }

  function social(provider: AuthProvider) {
    if (mode === "reset") return;
    const name = provider === "google" ? "Google" : "Apple";
    const fallback = onSocial ? `${name} sign-in request completed.` : `${name} sign-in preview complete.`;
    void runAction(provider, () => onSocial?.(provider, mode), fallback);
  }

  return (
    <TiltStage tiltStrength={tiltStrength} glareStrength={glareStrength}>
      <style>{glassStyles}</style>
      <section
        className={`vg-card ${className}`.trim()}
        aria-labelledby={titleId}
        data-phase={phase}
        data-mode={mode}
        data-switching={switching}
      >
        <GlassOptics />
        <div className="vg-viewport" style={{ height }}>
          <div ref={content} className="vg-content">
            <header className="vg-head">
              <div className="vg-emblem">
                <img src="/mark.svg" alt="" width={24} height={24} className="vg-emblem-mark" />
                <span>
                  Brief<span className="vg-emblem-accent">Ready</span>
                </span>
              </div>
              <h1 ref={heading} className="vg-title" id={titleId} tabIndex={-1}>
                {text.title[0]} <em>{text.title[1]}</em>
              </h1>
              <p className="vg-subtitle">{text.subtitle}</p>
            </header>
            <form
              ref={form}
              key={mode}
              className="vg-form"
              aria-label={text.action}
              aria-busy={busy === "form"}
              onSubmit={submit}
              onInput={(event) => {
                const confirmation = event.currentTarget.elements.namedItem("confirmation") as HTMLInputElement | null;
                confirmation?.setCustomValidity("");
                if (notice) setNotice(null);
              }}
            >
              {mode === "signup" && (
                <Field
                  label="Full name"
                  icon="person"
                  name="name"
                  autoComplete="name"
                  placeholder="Your full name"
                  pattern={".*\\S.*"}
                  title="Enter your full name."
                  defaultValue={drafts.current.name}
                  disabled={!!busy}
                />
              )}
              <Field
                label="Email address"
                icon="mail"
                name="email"
                type="email"
                autoComplete={mode === "signin" ? "username" : "email"}
                placeholder="you@example.com"
                defaultValue={drafts.current.email}
                disabled={!!busy}
              />
              {mode === "signin" && (
                <Field
                  key={secretVersion}
                  label="Password"
                  icon="lock"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  disabled={!!busy}
                />
              )}
              {mode === "signup" && (
                <div className="vg-pair" key={secretVersion}>
                  <Field
                    label="Password"
                    icon="lock"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Password"
                    disabled={!!busy}
                  />
                  <Field
                    label="Confirm password"
                    icon="lock"
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Confirm"
                    disabled={!!busy}
                  />
                </div>
              )}
              {mode !== "reset" && (
                <div className="vg-options">
                  {mode === "signin" ? (
                    <>
                      <label className="vg-check">
                        <input
                          type="checkbox"
                          name="remember"
                          checked={remember}
                          onChange={(event) => setRemember(event.target.checked)}
                          disabled={!!busy}
                        />
                        <span>Remember me</span>
                      </label>
                      <button
                        type="button"
                        className="vg-text-button"
                        onClick={() => switchMode("reset")}
                        disabled={!!busy}
                      >
                        Forgot password?
                      </button>
                    </>
                  ) : (
                    <label className="vg-check">
                      <input type="checkbox" name="terms" required disabled={!!busy} />
                      <span>I agree to the terms of use</span>
                    </label>
                  )}
                </div>
              )}
              <button type="submit" className="vg-submit" disabled={!!busy}>
                <span>{busy === "form" ? "Please wait…" : text.action}</span>
                <AuthIcon name="arrow" />
              </button>
            </form>
            {notice && (
              <p className="vg-status" role={notice.isError ? "alert" : "status"} data-error={notice.isError}>
                {notice.text}
              </p>
            )}
            <p className="vg-switch">
              {text.footer}{" "}
              <button
                className="vg-text-button"
                type="button"
                disabled={!!busy}
                onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
              >
                {text.switchLabel}
              </button>
            </p>
            {onDemo && (
              <div className="vg-demo-row">
                <button
                  type="button"
                  className="vg-demo-btn"
                  disabled={!!busy}
                  onClick={onDemo}
                >
                  <span>Demo</span>
                  <AuthIcon name="arrow" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </TiltStage>
  );
}

export default VesperGlassAuth;

interface TiltStageProps extends PropsWithChildren {
  tiltStrength?: number;
  glareStrength?: number;
}

const poseProperties = ["--vg-pitch", "--vg-yaw", "--vg-light-x", "--vg-light-y", "--vg-light-pitch", "--vg-light-yaw"];

function normalizedStrength(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function TiltStage({ children, tiltStrength = 0.7, glareStrength = 0.75 }: TiltStageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const tilt = normalizedStrength(tiltStrength);
  const glare = normalizedStrength(glareStrength);

  useLayoutEffect(() => {
    const stage = ref.current!;
    let frame = 0;

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      lastPoint.current = null;
      for (const name of poseProperties) stage.style.removeProperty(name);
    }

    if (tilt === 0 && glare === 0) {
      reset();
      return;
    }

    const canFollow = window.matchMedia(
      "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)"
    );

    function draw() {
      frame = 0;
      const point = lastPoint.current;
      if (!point) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const u = Math.max(0, Math.min(1, (point.x - rect.left) / rect.width));
      const v = Math.max(0, Math.min(1, (point.y - rect.top) / rect.height));
      const pitch = (0.5 - v) * 18;
      const yaw = (u - 0.5) * 26;
      stage.style.setProperty("--vg-pitch", (pitch * tilt).toFixed(2) + "deg");
      stage.style.setProperty("--vg-yaw", (yaw * tilt).toFixed(2) + "deg");
      stage.style.setProperty("--vg-light-pitch", (pitch * glare).toFixed(2) + "deg");
      stage.style.setProperty("--vg-light-yaw", (yaw * glare).toFixed(2) + "deg");
      stage.style.setProperty("--vg-light-x", (27 + (u * 100 - 27) * glare).toFixed(1) + "%");
      stage.style.setProperty("--vg-light-y", (33 + (v * 100 - 33) * glare).toFixed(1) + "%");
    }

    function move(event: PointerEvent) {
      if (event.pointerType === "touch" || !canFollow.matches) {
        reset();
        return;
      }
      lastPoint.current = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(draw);
    }

    if (canFollow.matches) draw();
    else reset();
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerleave", reset);
    stage.addEventListener("pointercancel", reset);
    window.addEventListener("blur", reset);
    canFollow.addEventListener("change", reset);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerleave", reset);
      stage.removeEventListener("pointercancel", reset);
      window.removeEventListener("blur", reset);
      canFollow.removeEventListener("change", reset);
    };
  }, [tilt, glare]);

  return (
    <div className="vg-stage" ref={ref} style={{ "--vg-glare-strength": glare } as CSSProperties}>
      {children}
    </div>
  );
}

function lensPath(w: number, h: number, cut: number, inset = 1) {
  const x = w - inset,
    y = h - inset;
  const radius = Math.max(4, 25 - inset);
  const bevel = 7;
  const notch = cut + inset * (Math.SQRT2 - 1);
  return [
    `M ${notch + bevel} ${inset}`,
    `H ${x - radius}`,
    `Q ${x} ${inset} ${x} ${inset + radius}`,
    `V ${h - notch - bevel}`,
    `Q ${x} ${h - notch} ${x - bevel} ${h - notch + bevel}`,
    `L ${w - notch + bevel} ${y - bevel}`,
    `Q ${w - notch} ${y} ${w - notch - bevel} ${y}`,
    `H ${inset + radius}`,
    `Q ${inset} ${y} ${inset} ${y - radius}`,
    `V ${notch + bevel}`,
    `Q ${inset} ${notch} ${inset + bevel} ${notch - bevel}`,
    `L ${notch - bevel} ${inset + bevel}`,
    `Q ${notch} ${inset} ${notch + bevel} ${inset} Z`,
  ].join(" ");
}

const fragment = "M 17 2 H 47 Q 56 2 49 9 L 10 48 Q 2 56 2 46 V 18 Q 2 2 17 2 Z";

function GlassOptics() {
  const ref = useRef<HTMLDivElement>(null);
  const id = "vesper-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [[width, height], setSize] = useState([450, 540]);
  useLayoutEffect(() => {
    const element = ref.current!;
    const measure = () => {
      const w = element.clientWidth,
        h = element.clientHeight;
      setSize((previous) => (previous[0] === w && previous[1] === h ? previous : [w, h]));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cut = Math.min(69, width * 0.155);
  const perimeter = lensPath(width, height, cut);
  const bevel = Math.min(14, width * 0.029);
  const innerEdge = lensPath(width, height, cut, bevel);
  const lensEdge = perimeter + " " + innerEdge;
  return (
    <div
      className="vg-optics"
      ref={ref}
      aria-hidden="true"
      style={{ "--vg-shard-size": cut - 6 + "px" } as CSSProperties}
    >
      <svg className="vg-defs" width="0" height="0" focusable="false">
        <defs>
          <clipPath id={id + "-shape"}>
            <path d={perimeter} />
          </clipPath>
          <clipPath id={id + "-core"}>
            <path d={innerEdge} />
          </clipPath>
          <clipPath id={id + "-edge"}>
            <path d={lensEdge} clipRule="evenodd" />
          </clipPath>
          <filter id={id + "-bend"} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".011 .016" numOctaves="2" seed="7" result="surface" />
            <feDisplacementMap in="SourceGraphic" in2="surface" scale="46" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <linearGradient id={id + "-rim"} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#f5eeff" stopOpacity=".95" />
            <stop offset=".16" stopColor="#d8b4fe" stopOpacity=".68" />
            <stop offset=".36" stopColor="#8b73b8" stopOpacity=".28" />
            <stop offset=".52" stopColor="#f3e8ff" stopOpacity=".80" />
            <stop offset=".68" stopColor="#6d4c9f" stopOpacity=".18" />
            <stop offset=".86" stopColor="#c4b5fd" stopOpacity=".72" />
            <stop offset="1" stopColor="#fae8ff" stopOpacity=".95" />
          </linearGradient>
          <linearGradient id={id + "-gem"} x1=".08" y1="0" x2=".86" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#f5ebff" stopOpacity=".46" />
            <stop offset=".18" stopColor="#d8b4fe" stopOpacity=".30" />
            <stop offset=".42" stopColor="#4c1d95" stopOpacity=".42" />
            <stop offset=".70" stopColor="#a78bfa" stopOpacity=".24" />
            <stop offset=".85" stopColor="#e9d5ff" stopOpacity=".76" />
            <stop offset="1" stopColor="#f5d0fe" stopOpacity=".42" />
          </linearGradient>
        </defs>
      </svg>
      <svg className="vg-back-rim" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill="none" stroke="#180a30" strokeWidth="3.2" />
        <path d={perimeter} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1" opacity=".68" />
      </svg>
      <div className="vg-shell" style={{ clipPath: `url(#${id}-core)` }} />
      <div className="vg-bent-light" style={{ clipPath: `url(#${id}-edge)`, backdropFilter: `url(#${id}-bend)` }} />
      <svg className="vg-glaze" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill={`url(#${id}-gem)`} opacity=".22" />
        <path d={lensEdge} fillRule="evenodd" fill={`url(#${id}-gem)`} opacity=".48" />
        <path
          className="vg-bevel-glint"
          d={lensPath(width, height, cut, bevel * 0.34)}
          fill="none"
          stroke={`url(#${id}-rim)`}
          strokeWidth={bevel * 0.28}
          opacity=".52"
        />
      </svg>
      <div className="vg-face" style={{ clipPath: `url(#${id}-shape)` }}>
        <div className="vg-reflections" />
      </div>
      <div className="vg-refraction" style={{ clipPath: `url(#${id}-edge)` }} />
      <svg className="vg-rim" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1.45" />
        <path d={innerEdge} fill="none" stroke={`url(#${id}-rim)`} strokeOpacity=".38" strokeWidth=".8" />
      </svg>
      {(["tl", "br"] as const).map((corner) => (
        <div key={corner} className={`vg-shard vg-shard--${corner}`}>
          <svg viewBox="0 0 56 56" focusable="false">
            <path d={fragment} fill={`url(#${id}-gem)`} stroke={`url(#${id}-rim)`} strokeWidth="1.25" />
            <path
              d="M 6 35 V 18 Q 6 6 18 6 H 34"
              fill="none"
              stroke="#fae8ff"
              strokeOpacity=".44"
              strokeWidth=".75"
            />
          </svg>
        </div>
      ))}
      <div className="vg-ripple-mask" style={{ clipPath: `url(#${id}-shape)` }}>
        <div className="vg-ripple" />
      </div>
    </div>
  );
}

const strokeIcons = {
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m4.5 7 6.4 5a1.8 1.8 0 0 0 2.2 0l6.4-5" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10" width="15" height="11" rx="3" />
      <path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20v-1.3c0-3 3.4-5.4 7.5-5.4s7.5 2.4 7.5 5.4V20" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.4-6.4 10-6.4S22 12 22 12s-3.4 6.4-10 6.4S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  eyeOff: (
    <>
      <path d="m3 3 18 18M9.6 5.9A12 12 0 0 1 12 5.6c6.6 0 10 6.4 10 6.4a16 16 0 0 1-3.1 3.8M6.1 7A17.4 17.4 0 0 0 2 12s3.4 6.4 10 6.4a11.6 11.6 0 0 0 5.1-1.3" />
    </>
  ),
  arrow: (
    <>
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </>
  ),
} satisfies Record<string, ReactNode>;

type FieldIcon = "mail" | "lock" | "person";

function AuthIcon({ name }: { name: keyof typeof strokeIcons }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {strokeIcons[name]}
    </svg>
  );
}

function ProviderMark({ provider }: { provider: "google" | "apple" }) {
  return (
    <svg aria-hidden="true" focusable="false" width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
      {provider === "google" ? (
        <path d="M21.81 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.49ZM12 22.2c2.75 0 5.06-.91 6.75-2.48l-3.3-2.56c-.92.62-2.1.98-3.45.98-2.66 0-4.92-1.8-5.73-4.21H2.86v2.64A10.2 10.2 0 0 0 12 22.2ZM6.27 13.93a6.13 6.13 0 0 1 0-3.86V7.43H2.86a10.2 10.2 0 0 0 0 9.14l3.41-2.64ZM12 5.86c1.5 0 2.84.52 3.9 1.52l2.93-2.93A9.81 9.81 0 0 0 12 1.8a10.2 10.2 0 0 0-9.14 5.63l3.41 2.64A6.05 6.05 0 0 1 12 5.86Z" />
      ) : (
        <path d="M17.5 12.62c.02 3.07 2.69 4.1 2.72 4.11-.02.08-.43 1.47-1.41 2.91-.85 1.25-1.73 2.5-3.13 2.52-1.38.03-1.82-.81-3.41-.81-1.58 0-2.08.79-3.39.85-1.35.05-2.39-1.36-3.25-2.6-1.76-2.54-3.1-7.2-1.3-10.33a5.03 5.03 0 0 1 4.26-2.59c1.33-.03 2.59.9 3.4.9.82 0 2.34-1.11 3.95-.94.68.03 2.55.28 3.75 2.04-.1.06-2.24 1.3-2.19 3.94ZM14.89 4.97c.71-.86 1.18-2.05 1.05-3.24-1.02.04-2.25.68-2.98 1.54-.66.76-1.23 1.97-1.08 3.13 1.13.08 2.29-.57 3.01-1.43Z" />
      )}
    </svg>
  );
}

const glassStyles = `
:where(.light, [data-theme="light"]) { --vg-color-scheme: light; }
:where(.dark, [data-theme="dark"]) { --vg-color-scheme: dark; }

.vg-stage {
  width: min(100%, 456px);
  min-width: 0;
  color-scheme: var(--vg-color-scheme, dark);
  perspective: 920px;
  perspective-origin: center;
}
.vg-card {
  --vg-pearl: light-dark(#22143d, #f8f4ff);
  --vg-silver-blue: light-dark(#6d28d9, #d8b4fe);
  --vg-muted: light-dark(#4c3970, #d6c8eb);
  --vg-focus: light-dark(#6358ed, #e9d5ff);
  --vg-link: light-dark(#5b21b6, #e2d4ff);
  --vg-link-hover: light-dark(#3b0764, #fae8ff);
  --vg-icon: light-dark(#6b5295, #cabbe3);
  --vg-line: light-dark(#6d28d94d, #e9d5ff3d);
  position: relative;
  width: 100%;
  transform: rotateX(var(--vg-pitch, 0deg)) rotateY(var(--vg-yaw, 0deg));
  transform-style: preserve-3d;
  transition: transform 240ms cubic-bezier(.2,.72,.25,1);
  color: var(--vg-pearl);
  font: 400 14px/1.45 "DM Sans", "Inter", "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
}
.vg-card[data-mode=signup] {
  --vg-silver-blue: light-dark(#9333ea, #f0abfc);
  --vg-focus: light-dark(#a21caf, #f5d0fe);
}
.vg-card[data-mode=reset] {
  --vg-silver-blue: light-dark(#4f46e5, #c4b5fd);
  --vg-focus: light-dark(#4338ca, #ddd6fe);
}

.vg-card, .vg-card *, .vg-card *::before, .vg-card *::after { box-sizing: border-box; }
:where(.vg-card) :where(button, input) { font: inherit; }
.vg-card button, .vg-card label, .vg-card input { -webkit-tap-highlight-color: transparent; }
.vg-card button { cursor: pointer; }
.vg-card button:disabled { cursor: wait; }
.vg-card ::selection { color: #221040; background: #e9d5ff; }

.vg-optics, .vg-back-rim, .vg-bent-light, .vg-shell, .vg-glaze, .vg-face, .vg-refraction, .vg-rim, .vg-ripple-mask { position: absolute; inset: 0; pointer-events: none; }
.vg-optics { transform-style: preserve-3d; }
.vg-back-rim { transform: translateZ(-9px); overflow: visible; }
.vg-back-rim path:first-child { stroke: light-dark(#9c82c9, #180a30); }
.vg-bevel-glint { filter: blur(1.4px); }
.vg-defs { position: absolute; }
.vg-shell {
  background:
    radial-gradient(ellipse at 51% 46%, light-dark(#f5eeffcf, #1c0e38a8), transparent 79%),
    linear-gradient(128deg, light-dark(#ede4ffcc, #5b21b642), light-dark(#e9dcffc4, #2e106570) 44%, light-dark(#ddd0f7bb, #1e0f3d70) 72%, light-dark(#fae8ffae, #6d28d94d));
  -webkit-backdrop-filter: blur(12px) saturate(135%);
  backdrop-filter: blur(12px) saturate(135%);
}
.vg-shell::after {
  content: ""; position: absolute; inset: 0; opacity: .018;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cfilter id='a'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Cpath fill='white' opacity='.85' filter='url(%23a)' d='M0 0h120v120H0z'/%3E%3C/svg%3E");
}
.vg-face { overflow: hidden; }
.vg-reflections {
  position: absolute; inset: 0;
  opacity: var(--vg-glare-strength, 1);
  mask-image: radial-gradient(ellipse 55% 65% at 50% 49%, #0006 12%, #000a 61%, #000 99%);
}
.vg-reflections::before, .vg-reflections::after {
  content: "";
  position: absolute;
  inset: -27%;
  transition: transform 240ms cubic-bezier(.2,.72,.25,1);
}
.vg-reflections::before {
  background:
    radial-gradient(ellipse 92% 113% at 3% -10%, transparent 55%, #a78bfa28 58%, #e9d5ff4d 61.2%, #faf5ff88 62.3%, #d8b4fe42 62.8%, #3b1d7a2b 63.8%, transparent 68%),
    linear-gradient(118deg, transparent 24%, #c4b5fd26 30%, #f3e8ff45 34.3%, #4c1d9514 34.8%, transparent 42%);
  transform: translate(calc((50% - var(--vg-light-x, 27%)) * .41), calc((50% - var(--vg-light-y, 33%)) * .23))
    rotate(calc(var(--vg-light-yaw, 0deg) * -.34));
}
.vg-reflections::after {
  background: radial-gradient(ellipse 94% 77% at 103% 110%, transparent 54%, #1e0a3d3d 58.5%, #c084fc42 60.2%, #f5d0fe68 60.8%, #c4b5fd29 62.3%, transparent 65.5%);
  transform: translate(calc((var(--vg-light-x, 27%) - 50%) * .28), calc((var(--vg-light-y, 33%) - 50%) * .18))
    rotate(calc(var(--vg-light-pitch, 0deg) * .45));
}
.vg-refraction {
  opacity: var(--vg-glare-strength, 1);
  background:
    radial-gradient(ellipse 47% 34% at var(--vg-light-x, 27%) var(--vg-light-y, 33%), #f8eeff99, #c4b5fd3a 47%, transparent 100%),
    radial-gradient(ellipse 40% 29% at calc(100% - var(--vg-light-x, 27%)) calc(100% - var(--vg-light-y, 33%)), #f5d0fe4a, transparent),
    linear-gradient(125deg, #ede9fe18, #2e106529 43%, #f3e8ff1a 83%, transparent);
}
.vg-shard {
  position: absolute;
  translate: 0 0 8px;
  width: var(--vg-shard-size);
  height: var(--vg-shard-size);
  filter: drop-shadow(0 3px 9px #0e051f80);
}
.vg-shard svg { display: block; width: 100%; height: 100%; }
.vg-shard--tl { left: 0; top: 0; }
.vg-shard--br { right: 0; bottom: 0; }
.vg-shard--br svg { transform: rotate(180deg); }
.vg-ripple-mask { overflow: hidden; }
.vg-ripple {
  position: absolute;
  top: 50%; left: 50%;
  width: 40px; height: 40px;
  margin: -20px;
  border-radius: 50%;
  opacity: 0;
  background: radial-gradient(circle closest-side, transparent 60%, #c4b5fd1a 72%, #e9d5ff52 83%, transparent 91%, #f5d0fe4f 95%, transparent);
}

.vg-viewport {
  position: relative;
  isolation: isolate;
  transform: translateZ(.02px);
  transition: height 420ms cubic-bezier(.22, 1, .36, 1);
}
.vg-content { padding: 33px 39px 32px; }
.vg-head { text-align: center; margin: 0 0 24px; }
.vg-emblem {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: light-dark(#1b183a, #ffffff);
  margin: 0 0 15px;
}
.vg-emblem-mark { width: 22px; height: 22px; border-radius: 6px; filter: drop-shadow(0 2px 10px rgba(139, 92, 246, 0.55)); }
.vg-emblem span { font-size: 11px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; }
.vg-emblem-accent { color: #c4b5fd; letter-spacing: .16em; }
.vg-title {
  margin: 0;
  font: 400 clamp(44px, 6vw, 56px)/1.02 var(--font-instrument-serif, "Instrument Serif"), Georgia, serif;
  letter-spacing: -.036em;
  text-wrap: balance;
}
.vg-title em {
  font-style: italic;
  font-weight: 400;
  color: var(--vg-silver-blue);
  background: linear-gradient(115deg, #e9d5ff 0%, #c4b5fd 48%, #f0abfc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}
.vg-title:focus { outline: none; }
.vg-subtitle { margin: 8px 0 0; color: var(--vg-muted); font-size: 13px; }
.vg-form { display: grid; gap: 14px; }
.vg-field { display: grid; min-width: 0; gap: 6px; }
.vg-label { color: var(--vg-pearl); font-size: 12px; font-weight: 550; margin-bottom: 0; }
.vg-pair, .vg-socials { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.vg-input-wrap {
  min-width: 0;
  display: flex;
  align-items: center;
  position: relative;
  color: var(--vg-icon);
  border: 1px solid var(--vg-line);
  border-top-color: light-dark(#8b5cf685, #f3e8ff47);
  border-radius: 10px;
  background: linear-gradient(168deg, rgba(233, 213, 255, 0.08), rgba(167, 139, 250, 0.04)), light-dark(#f8f4ff99, rgba(24, 12, 48, 0.56));
  box-shadow: inset 0 1px 3px rgba(10, 4, 24, 0.42), 0 1px rgba(245, 235, 255, 0.06);
  transition: border-color 160ms, background-color 160ms, box-shadow 160ms;
}
.vg-input-wrap:focus-within {
  border-color: var(--vg-focus);
  background-color: light-dark(#fbf8ffc4, rgba(46, 22, 86, 0.62));
  box-shadow: 0 0 0 3px light-dark(rgba(139, 92, 246, 0.2), rgba(216, 180, 254, 0.22));
}
.vg-input-wrap > svg { flex: none; width: 16px; height: 16px; margin-left: 13px; }
.vg-input-wrap input {
  width: 100%; min-width: 0; height: 42px;
  margin-top: 0;
  border: 0; border-radius: inherit; outline: none;
  color: var(--vg-pearl); background: transparent;
  padding: 0 11px 0 10px; caret-color: var(--vg-silver-blue);
  font-size: 13px;
}
.vg-input-wrap input:focus { outline: none; }
.vg-card input::placeholder { color: light-dark(#6a568f, #b9a7d6); opacity: 1; }
.vg-card input::-ms-reveal { display: none; }
.vg-card input:-webkit-autofill,
.vg-card input:-webkit-autofill:hover,
.vg-card input:-webkit-autofill:focus {
  -webkit-text-fill-color: var(--vg-pearl);
  -webkit-box-shadow: 0 0 0 60px rgba(35, 18, 66, 0.92) inset;
  box-shadow: 0 0 0 60px rgba(35, 18, 66, 0.92) inset;
  transition: background-color 9999s ease-in-out 0s;
}
.vg-eye {
  flex-shrink: 0; align-self: stretch;
  display: grid; place-items: center;
  width: 38px; padding: 0;
  border: none; border-radius: 7px; color: var(--vg-icon); background: transparent;
}
.vg-eye svg { width: 16px; height: 16px; }
.vg-options { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 2px 8px; margin: -5px 0 -4px; font-size: 12px; }
.vg-check { min-height: 30px; display: inline-flex; align-items: center; gap: 8px; color: var(--vg-pearl); cursor: pointer; margin-bottom: 0; font-weight: 400; }
.vg-check input {
  flex-shrink: 0; appearance: none; width: 15px; height: 15px; margin: 0;
  border: 1px solid light-dark(#7c5ab8, #c4b5fdb0); border-radius: 4px;
  background-color: light-dark(#f5eeffbd, rgba(30, 16, 56, 0.85)); cursor: pointer;
}
.vg-check input:checked {
  background: linear-gradient(135deg, #e9d5ff, #c4b5fd) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='m3.8 8 2.6 2.6 5.8-5.8' fill='none' stroke='%232e1065' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 14px;
  background-color: #d8b4fe;
  border-color: #e9d5ff;
}
.vg-text-button {
  padding: 5px 0; border: none; border-radius: 2px;
  font-size: inherit; font-weight: 550;
  color: var(--vg-link); background: transparent;
  text-underline-offset: 3px;
}
.vg-text-button:hover { color: var(--vg-link-hover); text-decoration: underline; }
.vg-submit {
  position: relative;
  display: flex; align-items: center; justify-content: center; gap: 10px;
  min-height: 45px; padding: 9px 18px; overflow: hidden;
  border: 1px solid light-dark(#5b21b6, #f3e8ff); border-radius: 11px;
  color: light-dark(#ffffff, #220e44); font-weight: 650;
  background: linear-gradient(125deg, #f5eeff 0%, #ddd6fe 32%, #c4b5fd 64%, #f0abfc 100%);
  background-size: 160% 160%;
  background-position: 0% 50%;
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.85), inset 0 -2px 4px rgba(109, 40, 217, 0.28), 0 4px 18px rgba(167, 139, 250, 0.35), 0 8px 22px rgba(16, 6, 36, 0.45);
  transition: transform 120ms ease-out, background-position 360ms ease, filter 150ms ease-out, box-shadow 180ms;
}
.vg-card[data-mode=signup] .vg-submit {
  background: linear-gradient(125deg, #fdf4ff 0%, #e9d5ff 35%, #f0abfc 72%, #c4b5fd 100%);
  background-size: 160% 160%;
}
.vg-submit:hover {
  background-position: 100% 50%;
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.9), inset 0 -2px 4px rgba(109, 40, 217, 0.3), 0 6px 24px rgba(192, 132, 252, 0.5), 0 8px 24px rgba(16, 6, 36, 0.5);
}
.vg-submit svg { width: 16px; height: 16px; transition: transform 180ms; }
.vg-submit::before {
  content: ""; position: absolute; pointer-events: none; inset: 0;
  background: linear-gradient(109deg, transparent 22%, rgba(255, 250, 255, 0.55) 45%, transparent 66%);
  transform: translateX(-80%); transition: transform 500ms ease-out;
}
.vg-submit:hover::before { transform: translateX(80%); }
.vg-submit:hover svg { transform: translateX(2px); }
.vg-submit:active, .vg-social:active, .vg-text-button:active { transform: scale(.98); }
.vg-divider { display: flex; align-items: center; gap: 12px; margin: 18px 0 12px; color: var(--vg-muted); }
.vg-divider span { font-size: 10px; text-transform: uppercase; letter-spacing: .12em; }
.vg-divider::before, .vg-divider::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, var(--vg-line)); }
.vg-divider::after { transform: rotate(180deg); }
.vg-social {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 40px; padding: 8px 12px;
  border: 1px solid var(--vg-line); border-top-color: light-dark(#8b5cf675, #f3e8ff52); border-radius: 9px;
  color: var(--vg-pearl); font-size: 13px; font-weight: 550;
  background: linear-gradient(165deg, light-dark(#faf5ff8c, rgba(216, 180, 254, 0.12)), light-dark(#e9d5ff3d, rgba(167, 139, 250, 0.05)));
  box-shadow: inset 0 1px rgba(255, 245, 255, 0.09);
  transition: background-color 150ms, border-color 150ms, transform 120ms;
}
.vg-social:hover, .vg-eye:hover { background-color: light-dark(#f3e8ff80, rgba(233, 213, 255, 0.14)); color: var(--vg-link-hover); }
.vg-social:hover { border-color: light-dark(#7c3aedbb, rgba(216, 180, 254, 0.6)); }
.vg-social svg { width: 16px; height: 16px; }
.vg-switch { text-align: center; color: var(--vg-muted); margin: 15px 0 0; font-size: 12px; }
.vg-switch button { margin-left: 3px; }
.vg-demo-row { display: flex; justify-content: center; margin-top: 12px; }
.vg-demo-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  padding: 7px 18px; border-radius: 9999px;
  border: 1px solid rgba(233, 213, 255, 0.3);
  background: rgba(233, 213, 255, 0.1);
  color: #f3e8ff; font-size: 12.5px; font-weight: 600;
  transition: background 160ms, border-color 160ms, transform 120ms;
}
.vg-demo-btn svg { width: 14px; height: 14px; transition: transform 160ms; }
.vg-demo-btn:hover { background: rgba(233, 213, 255, 0.2); border-color: rgba(240, 171, 252, 0.56); color: #ffffff; }
.vg-demo-btn:hover svg { transform: translateX(2px); }
.vg-demo-btn:active { transform: scale(.97); }
.vg-card :is(button, input[type=checkbox]):focus-visible { outline: 2px solid var(--vg-focus); outline-offset: 3px; }
.vg-status { padding: 9px 12px; margin: 12px 0 0; border-left: 2px solid var(--vg-silver-blue); color: var(--vg-pearl); font-size: 12px; background: light-dark(#f5eeff70, rgba(196, 181, 253, 0.1)); }
.vg-status[data-error=true] { border-color: light-dark(#a34438, #fda4af); }
.vg-card[data-mode=reset] .vg-switch { margin-top: 22px; }

.vg-card[data-switching=true] .vg-shard--tl { animation: vg-dock-tl 1020ms both; }
.vg-card[data-switching=true] .vg-shard--br { animation: vg-dock-br 1020ms both; }
.vg-card[data-switching=true] .vg-shard svg { animation: vg-flare 1020ms both; }
.vg-card[data-switching=true] .vg-ripple { animation: vg-wave 1020ms both; }
.vg-card[data-phase=exit] .vg-content { animation: vg-dissolve 220ms cubic-bezier(.4,0,1,1) both; }
.vg-card[data-phase=enter] :is(.vg-head, .vg-form > *, .vg-divider, .vg-socials, .vg-switch) {
  animation: vg-reveal 330ms cubic-bezier(.22,1,.36,1) both;
}
.vg-card[data-phase=enter] .vg-form > :nth-child(1) { animation-delay: 35ms; }
.vg-card[data-phase=enter] .vg-form > :nth-child(2) { animation-delay: 65ms; }
.vg-card[data-phase=enter] .vg-form > :nth-child(3) { animation-delay: 95ms; }
.vg-card[data-phase=enter] .vg-form > :nth-child(n+4) { animation-delay: 125ms; }
.vg-card[data-phase=enter] :is(.vg-divider, .vg-socials, .vg-switch) { animation-delay: 155ms; }
@keyframes vg-dock-tl {
  0%, 12% { left: 0; top: 0; transform: translate(0,0); animation-timing-function: cubic-bezier(.49,0,.18,1); }
  45%, 55% { left: 50%; top: 50%; transform: translate(-50%,-50%); animation-timing-function: cubic-bezier(.52,0,.18,1); }
  91%, 100% { left: 0; top: 0; transform: translate(0,0); }
}
@keyframes vg-dock-br {
  0%, 12% { right: 0; bottom: 0; transform: translate(0,0); animation-timing-function: cubic-bezier(.49,0,.18,1); }
  45%, 55% { right: 50%; bottom: 50%; transform: translate(50%,50%); animation-timing-function: cubic-bezier(.52,0,.18,1); }
  91%, 100% { right: 0; bottom: 0; transform: translate(0,0); }
}
@keyframes vg-flare {
  0%, 100% { filter: none; }
  28%, 65% { filter: brightness(1.66) saturate(1.28) drop-shadow(0 0 9px #d8b4feaa); }
}
@keyframes vg-wave {
  0%, 47% { transform: scale(.35); opacity: 0; }
  53% { opacity: .8; }
  90%, 100% { transform: scale(18); opacity: 0; }
}
@keyframes vg-dissolve { to { opacity: 0; filter: blur(8px); transform: scale(.99); } }
@keyframes vg-reveal { from { opacity: 0; filter: blur(5px); transform: translateY(7px); } }

@media (max-width: 520px) {
  .vg-content { padding: 30px clamp(20px, 6.1vw, 30px) 27px; }
  .vg-input-wrap input { font-size: 16px; }
  .vg-pair input { padding-left: 6px; padding-right: 0; }
  .vg-pair .vg-eye { width: 32px; }
  .vg-pair .vg-input-wrap > svg { margin-left: 8px; width: 14px; }
}
@media (max-width: 360px) {
  .vg-pair { grid-template-columns: 1fr; gap: 14px; }
  .vg-pair .vg-input-wrap > svg { margin-left: 13px; width: 16px; }
}
@media (hover: none) {
  .vg-card { transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .vg-card { transform: none; transition: none; }
  .vg-shard { translate: none; }
  .vg-back-rim { transform: none; }
  .vg-card *, .vg-card *::before, .vg-card *::after { animation: none !important; transition: none !important; }
}
@media (forced-colors: active) {
  .vg-card { transform: none; border: 1px solid CanvasText; background: Canvas; color: CanvasText; }
  .vg-optics { display: none; }
  .vg-card .vg-check input { appearance: auto; }
  .vg-card :is(.vg-input-wrap, .vg-submit, .vg-social) { border: 1px solid ButtonText; }
}
`;
