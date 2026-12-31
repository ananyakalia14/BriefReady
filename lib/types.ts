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

export type EmailConnectionStatus = "connected" | "needs_reauth" | "disconnected";

export type EmailAccount = {
  id: string;
  owner_id: string;
  provider: "gmail";
  email_address: string;
  connection_status: EmailConnectionStatus;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ClientRecord = {
  id: string;
  owner_id: string;
  name: string;
  email: string;
  created_at: string;
};

export type ConversationStatus =
  | "new_inquiry"
  | "questionnaire_prepared"
  | "awaiting_approval"
  | "questionnaire_sent"
  | "awaiting_client_reply"
  | "client_replied"
  | "in_progress"
  | "completed"
  | "archived";

export type ConversationRecord = {
  id: string;
  owner_id: string;
  client_id: string;
  project_id: string | null;
  subject: string;
  inbound_alias_token: string;
  status: ConversationStatus;
  last_message_at: string;
  created_at: string;
};

export type MessageDirection = "inbound" | "outbound";
export type MessageDeliveryStatus =
  | "pending"
  | "queued"
  | "sent"
  | "received"
  | "failed"
  | "retryable_failed";

export type MessageRecord = {
  id: string;
  conversation_id: string;
  owner_id: string;
  direction: MessageDirection;
  sender_email: string;
  recipient_email: string;
  subject: string;
  body_text: string;
  body_html: string | null;
  provider_message_id: string | null;
  idempotency_key: string | null;
  in_reply_to: string | null;
  references_header: string | null;
  delivery_status: MessageDeliveryStatus;
  created_at: string;
};

export type AutomationSettings = {
  owner_id: string;
  auto_generate_questionnaire: boolean;
  auto_send_enabled: boolean;
  require_approval: boolean;
  default_template:
    | "new_project"
    | "presentation_modification"
    | "website_change"
    | "scope_clarification"
    | "content_revision";
  response_delay_minutes: number;
  updated_at: string;
};

export type AutomationEvent = {
  id: string;
  owner_id: string;
  conversation_id: string | null;
  event_type: string;
  event_status: "info" | "ok" | "skipped" | "warning" | "error";
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};
