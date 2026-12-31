"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FileText,
  FolderOpen,
  HelpCircle,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Project } from "../../lib/types";
import { readiness } from "../../lib/engine.mjs";
import "./projects-view.css";

interface ProjectsViewProps {
  projects: Project[];
  onCreate: () => void;
  onTrySample: () => void;
  onOpenProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
}

type FilterKey = "all" | "ready" | "progress" | "clarity";
type SortKey = "updated" | "score" | "title";

export function ProjectsView({
  projects,
  onCreate,
  onTrySample,
  onOpenProject,
  onDeleteProject,
}: ProjectsViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sortBy, setSortBy] = useState<SortKey>("updated");

  const counts = useMemo(() => {
    let ready = 0;
    let progress = 0;
    let clarity = 0;
    for (const p of projects) {
      const sc = readiness(p.points);
      if (sc === 100) ready++;
      else if (sc >= 45) progress++;
      else clarity++;
    }
    return { all: projects.length, ready, progress, clarity };
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (q) {
        const hay = `${p.title} ${p.client_name || ""} ${p.client_email || ""} ${p.mode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const sc = readiness(p.points);
      if (filter === "ready") return sc === 100;
      if (filter === "progress") return sc >= 45 && sc < 100;
      if (filter === "clarity") return sc < 45;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "score") return readiness(b.points) - readiness(a.points);
      if (sortBy === "title") return a.title.localeCompare(b.title);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [projects, query, filter, sortBy]);

  return (
    <div className="pv">
      <motion.div
        className="pv-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <div>
          <div className="pv-eyebrow">
            <FolderOpen size={13} /> Project Library
          </div>
          <h1 className="pv-title">
            My <em>projects.</em>
          </h1>
          <p className="pv-subtitle">
            Browse, filter, and jump straight into any evidence review or execution plan.
          </p>
        </div>

        <div className="pv-actions">
          <button type="button" className="wo-btn-ghost" onClick={onTrySample}>
            <BookOpen size={15} /> Try sample
          </button>
          <button type="button" className="wo-btn-primary" onClick={onCreate}>
            <Plus size={17} /> New project
          </button>
        </div>
      </motion.div>

      <div className="pv-toolbar">
        <div className="pv-search">
          <Search size={15} />
          <input
            type="search"
            placeholder="Search projects or clients…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search projects"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="pv-filters" role="tablist" aria-label="Filter projects by readiness">
          {(
            [
              { id: "all", label: "All" },
              { id: "ready", label: "Ready" },
              { id: "progress", label: "In progress" },
              { id: "clarity", label: "Needs clarity" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`pv-chip${filter === f.id ? " active" : ""}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label} <span>{counts[f.id]}</span>
            </button>
          ))}
        </div>

        <select
          className="pv-sort"
          aria-label="Sort projects"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
        >
          <option value="updated">Recently updated</option>
          <option value="score">Highest readiness</option>
          <option value="title">Name A–Z</option>
        </select>
      </div>

      {projects.length === 0 ? (
        <div className="pv-empty-box">
          <div className="wo-empty-icon">
            <FolderOpen size={24} />
          </div>
          <h3>No projects yet</h3>
          <p>
            Start by pasting a real client request or load our interactive coffee brand sample to see evidence review in action.
          </p>
          <div className="pv-actions" style={{ marginTop: 4 }}>
            <button type="button" className="wo-btn-primary" onClick={onCreate}>
              <Plus size={16} /> New project
            </button>
            <button type="button" className="wo-btn-ghost" onClick={onTrySample}>
              Try coffee sample <ArrowUpRight size={15} />
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="pv-empty-box">
          <Search size={28} color="#7c73d6" />
          <h3>No matching projects</h3>
          <p>No projects matched your current search or readiness filter.</p>
          <button
            type="button"
            className="wo-btn-ghost"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="pv-grid">
          {filtered.map((p, idx) => {
            const sc = readiness(p.points);
            const ringColor = sc >= 80 ? "#10b981" : sc >= 45 ? "#6358ed" : "#f59e0b";
            const confirmed = p.points.filter((pt) => pt.status === "confirmed").length;
            const unclear = p.points.filter((pt) => pt.status === "unclear").length;
            const missing = p.points.filter((pt) => pt.status === "missing").length;

            return (
              <motion.article
                key={p.id}
                className="pv-card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: Math.min(idx * 0.04, 0.25), ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="pv-card-top">
                  <div className="pv-card-icon">
                    <FileText size={20} />
                  </div>
                  <div className="pv-card-title-wrap">
                    <h3>{p.title}</h3>
                    <p>
                      {p.client_name || "No client name"} · {p.mode}
                    </p>
                  </div>
                  <div
                    className="pv-ring"
                    style={{
                      background: `conic-gradient(${ringColor} ${sc}%, #ede9fe ${sc}% 100%)`,
                    }}
                  >
                    <span>{sc}%</span>
                  </div>
                </div>

                <div className="pv-metrics">
                  <span className="pv-metric pv-metric--ok">
                    <CheckCircle2 size={12} /> {confirmed} confirmed
                  </span>
                  {unclear > 0 && (
                    <span className="pv-metric pv-metric--warn">
                      <AlertCircle size={12} /> {unclear} unclear
                    </span>
                  )}
                  {missing > 0 && (
                    <span className="pv-metric pv-metric--miss">
                      <AlertCircle size={12} /> {missing} missing
                    </span>
                  )}
                  {p.questions.length > 0 && (
                    <span className="pv-metric pv-metric--q">
                      <HelpCircle size={12} /> {p.questions.length} question{p.questions.length === 1 ? "" : "s"}
                    </span>
                  )}
                </div>

                <div className="pv-card-foot">
                  <span className="pv-updated">
                    Updated {new Date(p.updated_at).toLocaleDateString()}
                  </span>
                  <div className="pv-card-btns">
                    <button
                      type="button"
                      className="pv-del-btn"
                      aria-label={`Delete ${p.title}`}
                      title="Delete project"
                      onClick={() => onDeleteProject(p)}
                    >
                      <Trash2 size={14} />
                    </button>
                    <button type="button" className="pv-open-btn" onClick={() => onOpenProject(p)}>
                      Open <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ProjectsView;
