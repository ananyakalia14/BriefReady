"use client";

import { motion, useInView } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import "./prisma-hero.css";

/* ---------------- WordsPullUp ---------------- */
interface WordsPullUpProps {
  text: string;
  className?: string;
  showAsterisk?: boolean;
  style?: React.CSSProperties;
}

export const WordsPullUp = ({ text, className = "", showAsterisk = false, style }: WordsPullUpProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });
  const words = text.split(" ");

  return (
    <div ref={ref} className={`prisma-hero__words ${className}`} style={style}>
      {words.map((word, i) => {
        const isLast = i === words.length - 1;
        return (
          <motion.span
            key={i}
            initial={{ y: 20, opacity: 0 }}
            animate={isInView ? { y: 0, opacity: 1 } : {}}
            transition={{ duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="prisma-hero__word"
            style={{ marginRight: isLast ? 0 : "0.25em" }}
          >
            {word}
            {showAsterisk && isLast && (
              <span className="prisma-hero__asterisk">*</span>
            )}
          </motion.span>
        );
      })}
    </div>
  );
};

/* ---------------- WordsPullUpMultiStyle ---------------- */
interface Segment {
  text: string;
  className?: string;
}

interface WordsPullUpMultiStyleProps {
  segments: Segment[];
  className?: string;
  style?: React.CSSProperties;
}

export const WordsPullUpMultiStyle = ({ segments, className = "", style }: WordsPullUpMultiStyleProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });

  const words: { word: string; className?: string }[] = [];
  segments.forEach((seg) => {
    seg.text.split(" ").forEach((w) => {
      if (w) words.push({ word: w, className: seg.className });
    });
  });

  return (
    <div ref={ref} className={`prisma-hero__words prisma-hero__words--center ${className}`} style={style}>
      {words.map((w, i) => (
        <motion.span
          key={i}
          initial={{ y: 20, opacity: 0 }}
          animate={isInView ? { y: 0, opacity: 1 } : {}}
          transition={{ duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
          className={`prisma-hero__word ${w.className ?? ""}`}
        >
          {w.word}
        </motion.span>
      ))}
    </div>
  );
};

/* ---------------- Hero ---------------- */
interface PrismaHeroProps {
  onGetStarted?: (e?: React.MouseEvent<HTMLElement>) => void;
}

const PrismaHero = ({ onGetStarted }: PrismaHeroProps) => {
  return (
    <section className="prisma-hero">
      <div className="prisma-hero__frame">
        {/* Background video */}
        <video
          autoPlay
          loop
          muted
          playsInline
          className="prisma-hero__video"
          src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260405_170732_8a9ccda6-5cff-4628-b164-059c500a2b41.mp4"
        />

        {/* Noise overlay */}
        <div className="prisma-hero__noise" />

        {/* Gradient overlay */}
        <div className="prisma-hero__gradient" />

        {/* Hero content */}
        <div className="prisma-hero__content">
          <div className="prisma-hero__grid">
            <div className="prisma-hero__title-col">
              <h1 className="prisma-hero__title">
                <WordsPullUpMultiStyle
                  className="prisma-hero__words--left"
                  segments={[
                    { text: "Brief", className: "prisma-hero__brand-brief" },
                    { text: "Ready", className: "prisma-hero__brand-ready" },
                  ]}
                />
              </h1>
            </div>

            <div className="prisma-hero__copy-col">
              <motion.p
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="prisma-hero__desc"
              >
                BriefReady transforms vague client requests into evidence-verified project briefs. Resolve gaps with structured client replies and ship execution plans grounded in confirmed clarity.
              </motion.p>

              <motion.button
                type="button"
                onClick={(e) => onGetStarted?.(e)}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="prisma-hero__cta"
              >
                Get started
                <span className="prisma-hero__cta-icon">
                  <ArrowRight className="prisma-hero__cta-arrow" />
                </span>
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export { PrismaHero };
