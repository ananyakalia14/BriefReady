"use client";

import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  ArrowRight,
} from "lucide-react";
import type { Project, ProjectPlan } from "../../lib/types";
import { categoryLabel, formatPlanMarkdown, readiness } from "../../lib/engine.mjs";

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={"status " + status}>
      <span className="dot" />
      {status}
    </span>
  );
}

export default function PlanView({
  project,
  plan,
  busy,
  onGenerate,
  onSyncBlockers,
  onToggleTask,
  onCopy,
  onGoToQuestions,
}: {
  project: Project;
  plan: ProjectPlan | null;
  busy: boolean;
  onGenerate: (useLocal?: boolean) => void;
  onSyncBlockers: () => void;
  onToggleTask: (phaseId: string, taskId: string) => void;
  onCopy: (text: string) => void;
  onGoToQuestions: () => void;
}) {
  const score = readiness(project.points);
  const isOutdated = Boolean(plan && plan.readinessAtGeneration !== score);

  function downloadMarkdown() {
    if (!plan) return;
    const md = formatPlanMarkdown(project, plan);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
    a.href = url;
    a.download = `${slug}-plan.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  if (!plan) {
    return (
      <section className="panel plan-empty">
        <div className="plan-empty__icon">
          <ClipboardList size={30} />
        </div>
        <h2>Turn your verified brief into an execution plan</h2>
        <p className="muted">
          BriefReady generates a phased roadmap, task checklist, deliverables matrix, and risk list
          directly from your confirmed requirements — and flags open blockers when readiness is below 100%.
        </p>
        <div className="plan-empty__meta">
          <span>
            <ShieldCheck size={15} /> Current readiness: <b>{score}%</b>
          </span>
          <span>
            <CheckCircle2 size={15} /> {project.points.filter((p) => p.status === "confirmed").length} of{" "}
            {project.points.length} confirmed
          </span>
        </div>
        <div className="actions" style={{ justifyContent: "center" }}>
          <button className="primary" disabled={busy} onClick={() => onGenerate(false)}>
            <Sparkles size={17} /> {busy ? "Generating plan…" : "Generate project plan"}
          </button>
          {score < 100 && (
            <button className="secondary" onClick={onGoToQuestions}>
              Resolve open questions <ArrowRight size={15} />
            </button>
          )}
        </div>
      </section>
    );
  }

  const allTasks = plan.phases.flatMap((ph) => ph.tasks);
  const completedCount = allTasks.filter((t) => t.completed).length;
  const progressPct = allTasks.length ? Math.round((completedCount / allTasks.length) * 100) : 0;

  return (
    <div className="plan-wrap">
      {isOutdated && (
        <div className="plan-stale">
          <AlertTriangle size={17} />
          <div>
            <b>Requirements updated since this plan was created.</b> Readiness moved from{" "}
            {plan.readinessAtGeneration}% to {score}%. Regenerate to pull in the latest confirmed items.
          </div>
          <button className="secondary" disabled={busy} onClick={() => onGenerate(false)}>
            <RefreshCw size={15} /> Update plan
          </button>
        </div>
      )}

      <section className="panel plan-header">
        <div className="plan-header__top">
          <div>
            <div className="eyebrow">EXECUTION PLAN</div>
            <h2>{project.title} — Roadmap</h2>
            <p className="muted small">
              {plan.mode} · Built at {plan.readinessAtGeneration}% readiness ·{" "}
              {new Date(plan.generatedAt).toLocaleString()}
            </p>
          </div>
          <div className="actions" style={{ marginTop: 0 }}>
            <button className="secondary" disabled={busy} onClick={() => onGenerate(false)}>
              <RefreshCw size={15} /> {busy ? "Updating…" : "Regenerate"}
            </button>
            <button className="secondary" onClick={() => onCopy(formatPlanMarkdown(project, plan))}>
              <Copy size={15} /> Copy Markdown
            </button>
            <button className="primary" onClick={downloadMarkdown}>
              <Download size={15} /> Export .md
            </button>
          </div>
        </div>

        <p className="plan-summary">{plan.summary}</p>

        <div className="plan-stats">
          <div className="plan-stat">
            <Calendar size={16} />
            <div>
              <small>Timeline</small>
              <b>{plan.timelineNote}</b>
            </div>
          </div>
          <div className="plan-stat">
            <CheckCircle2 size={16} />
            <div>
              <small>Task progress</small>
              <b>
                {completedCount}/{allTasks.length} completed ({progressPct}%)
              </b>
              <div className="plan-progress">
                <div className="plan-progress__fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {plan.openBlockers.length > 0 && (
        <section className="panel plan-blockers">
          <div className="sectionhead" style={{ marginTop: 0 }}>
            <div>
              <h3>Open blockers before kickoff ({plan.openBlockers.length})</h3>
              <p className="muted small">
                {project.questions.some((q) => q.origin === "plan_blocker")
                  ? `${project.questions.filter((q) => q.origin === "plan_blocker").length} blocker question(s) synced automatically to Clarification questions.`
                  : "Move these blockers straight into Clarification questions to ask the client."}
              </p>
            </div>
            <div className="actions" style={{ marginTop: 0 }}>
              <button className="secondary" disabled={busy} onClick={onSyncBlockers}>
                <RefreshCw size={14} /> Sync to questions
              </button>
              <button className="primary" onClick={onGoToQuestions}>
                Open questions ({project.questions.length}) <ArrowRight size={15} />
              </button>
            </div>
          </div>
          <ul>
            {plan.openBlockers.map((b, i) => (
              <li key={i}>
                <AlertCircle size={15} />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="plan-phases">
        <div className="sectionhead" style={{ marginTop: 6 }}>
          <h2>Phased roadmap</h2>
          <span>{plan.phases.length} phases</span>
        </div>
        {plan.phases.map((phase) => {
          const done = phase.tasks.filter((t) => t.completed).length;
          return (
            <article className="panel plan-phase" key={phase.id}>
              <div className="plan-phase__head">
                <div>
                  <div className="plan-phase__title">
                    <h3>{phase.name}</h3>
                    <span className={"plan-badge plan-badge--" + phase.status}>
                      {phase.status === "ready" ? "Ready" : phase.status === "blocked" ? "Needs input" : "Upcoming"}
                    </span>
                  </div>
                  <p className="muted small">{phase.goal}</p>
                </div>
                <div className="plan-phase__meta">
                  <span>
                    <Calendar size={14} /> {phase.duration}
                  </span>
                  <span>
                    <UserCheck size={14} /> {phase.owner}
                  </span>
                  <span className="plan-phase__count">
                    {done}/{phase.tasks.length} done
                  </span>
                </div>
              </div>

              <div className="plan-tasks">
                {phase.tasks.map((task) => (
                  <label
                    className={"plan-task" + (task.completed ? " plan-task--done" : "")}
                    key={task.id}
                  >
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => onToggleTask(phase.id, task.id)}
                    />
                    <div>
                      <div className="plan-task__top">
                        <span>{task.title}</span>
                        <span className="plan-cat">{categoryLabel(task.category)}</span>
                      </div>
                      {task.note && <small>{task.note}</small>}
                    </div>
                  </label>
                ))}
              </div>

              <div className="plan-exit">
                <ShieldCheck size={14} />
                <b>Exit criteria:</b> {phase.exitCriteria}
              </div>
            </article>
          );
        })}
      </section>

      <div className="plan-two-col">
        <section className="panel">
          <div className="sectionhead" style={{ marginTop: 0 }}>
            <h3>Deliverables & requirements sync</h3>
            <span className="small muted">Live status</span>
          </div>
          <div className="plan-deliverables">
            {project.points.map((p) => (
              <div className="plan-deliverable" key={p.category}>
                <div className="pointtop">
                  <b>{p.label}</b>
                  <StatusBadge status={p.status} />
                </div>
                <p className="small muted">{p.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="sectionhead" style={{ marginTop: 0 }}>
            <h3>Risks & mitigations</h3>
            <span className="small muted">{plan.risks.length} flagged</span>
          </div>
          {plan.risks.length === 0 ? (
            <div className="empty" style={{ padding: 24 }}>
              <CheckCircle2 size={26} color="#10b981" />
              <h3>No open requirement risks</h3>
              <p className="small">All checklist areas are confirmed.</p>
            </div>
          ) : (
            <div className="plan-risks">
              {plan.risks.map((r, i) => (
                <div className="plan-risk" key={i}>
                  <div className="pointtop">
                    <b>{categoryLabel(r.category)}</b>
                    <span className={"status " + (r.level === "high" ? "missing" : "unclear")}>
                      {r.level} risk
                    </span>
                  </div>
                  <p className="small">{r.issue}</p>
                  <p className="small muted">
                    <b>Next step:</b> {r.mitigation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
