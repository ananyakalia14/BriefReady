export type PointStatus = "confirmed" | "unclear" | "missing";

export type Point = {
  id: string;
  category: string;
  label: string;
  status: PointStatus;
  text: string;
  quote: string;
  conflict: boolean;
  secondaryQuote: string;
  source?: "original" | "client_reply" | "owner_update";
  previousText?: string;
  previousQuote?: string;
  updatedAt?: string;
  replyKeys?: string[];
  history?: Array<{
    text: string;
    quote: string;
    status: PointStatus;
    source: string;
    at: string;
  }>;
};

export type Question = {
  id: string;
  category: string;
  text: string;
  selected: boolean;
  priority: number;
  round?: number;
  reason?: string;
  parentAnswer?: string;
  origin?: "checklist" | "follow_up" | "plan_blocker";
};

export type Project = {
  id: string;
  title: string;
  client_name: string;
  client_email: string;
  original: string;
  points: Point[];
  questions: Question[];
  brief: string;
  version: number;
  updated_at: string;
  mode: string;
};

export type AnswerRow = {
  id: string;
  project_id: string;
  questions: Question[];
  answers: Record<string, string>;
  used_at: string;
  manual?: boolean;
};

export type PlanTask = {
  id: string;
  title: string;
  category: string;
  completed: boolean;
  note?: string;
};

export type PlanPhase = {
  id: string;
  name: string;
  duration: string;
  goal: string;
  owner: string;
  status: "ready" | "blocked" | "upcoming";
  tasks: PlanTask[];
  exitCriteria: string;
};

export type PlanDeliverable = {
  category: string;
  label: string;
  status: PointStatus;
  detail: string;
};

export type PlanRisk = {
  category: string;
  level: "high" | "medium";
  issue: string;
  mitigation: string;
};

export type PlanSuggestedQuestion = {
  category: string;
  question: string;
  reason?: string;
};

export type ProjectPlan = {
  summary: string;
  readinessAtGeneration: number;
  generatedAt: string;
  mode: string;
  timelineNote: string;
  openBlockers: string[];
  suggestedQuestions?: PlanSuggestedQuestion[];
  phases: PlanPhase[];
  deliverables: PlanDeliverable[];
  risks: PlanRisk[];
};
