"use client";

import { useState, type MouseEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileText,
  FolderOpen,
  MessageSquareText,
  Plus,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import type { Project } from "../../lib/types";
import { readiness } from "../../lib/engine.mjs";
import "./workspace-overview.css";

interface WorkspaceOverviewProps {
  projects: Project[];
  onCreate: () => void;
  onTrySample: () => void;
  onOpenProject: (project: Project) => void;
}

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

export function WorkspaceOverview({
  projects,
  onCreate,
  onTrySample,
  onOpenProject,
}: WorkspaceOverviewProps) {
  const [tilt, setTilt] = useState({ rx: -2, ry: -5 });

  const avgScore = projects.length
    ? Math.round(projects.reduce((acc, p) => acc + readiness(p.points), 0) / projects.length)
    : 0;

  const readyCount = projects.filter((p) => readiness(p.points) === 100).length;
  const openGaps = projects.reduce(
    (acc, p) => acc + p.points.filter((pt) => pt.status !== "confirmed").length,
    0
  );

  function handleStageMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width;
    const v = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - v) * 14,
      ry: (u - 0.5) * 18,
    });
  }

  function resetStageTilt() {
    setTilt({ rx: -2, ry: -5 });
  }

  function openLatestOrSample() {
    if (projects.length > 0) onOpenProject(projects[0]);
    else onTrySample();
  }

  return (
    <div className="wo">
      {/* Editorial Header */}
      <motion.div className="wo-header" initial="hidden" animate="visible" custom={0} variants={fadeUp}>
        <div>
          <h1 className="wo-title">
            Start with <em>clarity.</em>
          </h1>
          <p className="wo-subtitle">
            Know what&apos;s agreed, what&apos;s missing, and what needs a conversation before kickoff.
          </p>
        </div>
        <div className="wo-header-actions">
          <button type="button" className="wo-btn-ghost" onClick={onTrySample}>
            <BookOpen size={15} /> Try sample
          </button>
          <button type="button" className="wo-btn-primary" onClick={onCreate}>
            <Plus size={17} /> New project
          </button>
        </div>
      </motion.div>

      {/* Signature Bento Hero */}
      <motion.section className="wo-hero" initial="hidden" animate="visible" custom={0.08} variants={fadeUp}>
        <div className="wo-hero-aurora" aria-hidden="true" />
        <div className="wo-hero-grid-lines" aria-hidden="true" />

        <div className="wo-hero-left">
          <h2 className="wo-hero-title" style={{ marginTop: 0 }}>
            Great projects begin
            <br />
            with a <em>clear brief.</em>
          </h2>
          <p className="wo-hero-desc">
            Paste a messy client request, resolve every gap with structured client replies, and ship an execution plan grounded in verified quotes.
          </p>
          <div className="wo-hero-actions">
            <button type="button" className="wo-hero-cta" onClick={onCreate}>
              Analyze a request <ArrowRight size={16} />
            </button>
          </div>
        </div>

        {/* Interactive 3D Evidence Stage */}
        <div
          className="wo-stage"
          onMouseMove={handleStageMove}
          onMouseLeave={resetStageTilt}
        >
          <div className="wo-stage-halo" aria-hidden="true" />
          <div className="wo-evidence-back" aria-hidden="true" />

          <motion.div
            className="wo-float-chip wo-float-chip--top"
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
          >
            <CheckCircle2 size={14} /> +24% readiness synced
          </motion.div>

          <div
            className="wo-evidence-card"
            style={{
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) rotateZ(-2deg)`,
            }}
          >
            <div className="wo-ev-head">
              <div>
                <span className="wo-ev-brand">
                  <ShieldCheck size={17} /> Evidence check
                </span>
                <div style={{ fontSize: 11, color: "#777294", marginTop: 3 }}>
                  Verified directly from source
                </div>
              </div>
              <div className="wo-ev-ring">
                <span>88%</span>
              </div>
            </div>

            <div className="wo-ev-rows">
              <div className="wo-ev-row wo-ev-row--ok">
                <span className="wo-ev-row-left">
                  <CheckCircle2 size={15} /> Confirmed scope
                </span>
                <span className="wo-ev-pill">5 quotes</span>
              </div>
              <div className="wo-ev-row wo-ev-row--warn">
                <span className="wo-ev-row-left">
                  <AlertCircle size={15} /> Needs clarification
                </span>
                <span className="wo-ev-pill">2 open</span>
              </div>
              <div className="wo-ev-row wo-ev-row--plan">
                <span className="wo-ev-row-left">
                  <ClipboardList size={15} /> Phased project plan
                </span>
                <span className="wo-ev-pill">Ready</span>
              </div>
            </div>
          </div>

          <motion.div
            className="wo-float-chip wo-float-chip--bottom"
            animate={{ y: [0, 4, 0] }}
            transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
          >
            <ShieldCheck size={14} /> Zero assumptions · quote-backed
          </motion.div>
        </div>
      </motion.section>

      {/* Live Workspace Pulse Strip */}
      <motion.section className="wo-stats" initial="hidden" animate="visible" custom={0.14} variants={fadeUp}>
        <div className="wo-stat">
          <div
            className="wo-stat-ring"
            style={{
              background: `conic-gradient(#10b981 ${avgScore}%, #ede9fe ${avgScore}% 100%)`,
            }}
          >
            <span>{avgScore}%</span>
          </div>
          <div>
            <div className="wo-stat-label">Avg. Readiness</div>
            <div className="wo-stat-value">{projects.length ? `${avgScore}% clear` : "Fresh start"}</div>
            <div className="wo-stat-sub">
              {projects.length
                ? `${readyCount} of ${projects.length} ready for kickoff`
                : "Create a brief to track clarity"}
            </div>
          </div>
        </div>

        <div className="wo-stat">
          <div className="wo-stat-icon wo-stat-icon--orchid">
            <Briefcase size={21} />
          </div>
          <div>
            <div className="wo-stat-label">Active Briefs</div>
            <div className="wo-stat-value">{projects.length}</div>
            <div className="wo-stat-sub">
              {openGaps > 0
                ? `${openGaps} open item${openGaps === 1 ? "" : "s"} awaiting clarity`
                : "No unresolved gaps right now"}
            </div>
          </div>
        </div>

        <div className="wo-stat">
          <div className="wo-stat-icon">
            <Workflow size={21} />
          </div>
          <div>
            <div className="wo-stat-label">Clarity Flow</div>
            <div className="wo-pipeline">
              <span className="wo-pipe-step">Extract</span>
              <ChevronRight size={13} color="#a78bfa" />
              <span className="wo-pipe-step wo-pipe-step--mid">Clarify</span>
              <ChevronRight size={13} color="#a78bfa" />
              <span className="wo-pipe-step wo-pipe-step--end">Plan</span>
            </div>
            <div className="wo-stat-sub" style={{ marginTop: 6 }}>
              Every claim tied to client evidence
            </div>
          </div>
        </div>
      </motion.section>

      {/* Interactive 3-Step Workflow Cards */}
      <motion.div initial="hidden" animate="visible" custom={0.2} variants={fadeUp} style={{ display: "grid", gap: 14 }}>
        <div className="wo-section-head">
          <h2>Quick workflow</h2>
          <span className="wo-count-pill">3 steps to kickoff</span>
        </div>

        <div className="wo-steps">
          <button type="button" className="wo-step" onClick={onCreate}>
            <div className="wo-step-top">
              <span className="wo-step-icon wo-step-icon--1">
                <FileText size={19} />
              </span>
              <span className="wo-step-num">01</span>
            </div>
            <h3>Paste client request</h3>
            <p>Drop in an email, DM, or notes. We extract deliverables, assets, and gaps without inventing details.</p>
            <span className="wo-step-link">
              Start a brief <ArrowRight size={14} />
            </span>
          </button>

          <button type="button" className="wo-step" onClick={openLatestOrSample}>
            <div className="wo-step-top">
              <span className="wo-step-icon wo-step-icon--2">
                <MessageSquareText size={19} />
              </span>
              <span className="wo-step-num">02</span>
            </div>
            <h3>Resolve ambiguities</h3>
            <p>Send a private one-time reply link or log offline replies — readiness updates automatically.</p>
            <span className="wo-step-link">
              {projects.length ? "Open latest brief" : "Preview sample flow"} <ArrowRight size={14} />
            </span>
          </button>

          <button type="button" className="wo-step" onClick={openLatestOrSample}>
            <div className="wo-step-top">
              <span className="wo-step-icon wo-step-icon--3">
                <ClipboardList size={19} />
              </span>
              <span className="wo-step-num">03</span>
            </div>
            <h3>Ship phased plan</h3>
            <p>Turn confirmed requirements into actionable phases, deliverables, blockers, and exit criteria.</p>
            <span className="wo-step-link">
              {projects.length ? "View project plan" : "Try with sample"} <ArrowRight size={14} />
            </span>
          </button>
        </div>
      </motion.div>

      {/* Projects Section */}
      <motion.div initial="hidden" animate="visible" custom={0.26} variants={fadeUp} style={{ display: "grid", gap: 14 }}>
        <div className="wo-section-head">
          <h2>Projects</h2>
          <span className="wo-count-pill">{projects.length} total</span>
        </div>

        {projects.length === 0 ? (
          <div className="wo-empty-bento">
            <div className="wo-empty-main">
              <div className="wo-empty-icon">
                <FolderOpen size={25} />
              </div>
              <h3>Your clarity board is ready.</h3>
              <p>
                Create your first project brief from a real client message, or load our interactive coffee brand sample to watch evidence checking in action.
              </p>
              <div className="wo-header-actions" style={{ marginTop: 4 }}>
                <button type="button" className="wo-btn-primary" onClick={onCreate}>
                  <Plus size={16} /> Create first brief
                </button>
                <button type="button" className="wo-btn-ghost" onClick={onTrySample}>
                  Try sample <ArrowUpRight size={15} />
                </button>
              </div>
            </div>

            <button type="button" className="wo-sample-card" onClick={onTrySample}>
              <div className="wo-sample-top">
                <span className="wo-sample-tag">Interactive Sample</span>
              </div>
              <h4>Coffee brand website</h4>
              <p className="wo-sample-quote">
                &ldquo;We need a modern site for our roastery with product pages, subscriptions, and launch next month…&rdquo;
              </p>
              <div className="wo-sample-foot">
                <span>Load sample brief & analyze</span>
                <ArrowUpRight size={16} />
              </div>
            </button>
          </div>
        ) : (
          <div className="wo-projects">
            {projects.map((p) => {
              const sc = readiness(p.points);
              const ringColor = sc >= 80 ? "#10b981" : sc >= 45 ? "#6358ed" : "#f59e0b";
              return (
                <button
                  type="button"
                  key={p.id}
                  className="wo-project-card"
                  onClick={() => onOpenProject(p)}
                >
                  <div className="wo-project-icon wo-step-icon wo-step-icon--1">
                    <FileText size={20} />
                  </div>
                  <div className="wo-project-meta">
                    <h3>{p.title}</h3>
                    <p>{p.client_name || "No client name"}</p>
                    <span className="wo-project-mode">{p.mode}</span>
                  </div>
                  <div
                    className="wo-project-ring"
                    style={{
                      background: `conic-gradient(${ringColor} ${sc}%, #ede9fe ${sc}% 100%)`,
                    }}
                  >
                    <span>{sc}%</span>
                  </div>
                  <ChevronRight size={18} color="#9a95b5" />
                </button>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}

export default WorkspaceOverview;
