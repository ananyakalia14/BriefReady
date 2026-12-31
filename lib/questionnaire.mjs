import { rulesAnalysis, questionsFor } from "./engine.mjs";

export const QUESTIONNAIRE_TEMPLATES = {
  new_project: {
    label: "New project questionnaire",
    questions: [
      "What specific pages, screens, or deliverables are included in scope?",
      "Which features are must-haves for launch versus later phases?",
      "Who will supply final copy, logos, and images, and when will they be ready?",
      "What exact target date should we plan for launch?",
      "Who owns approvals, hosting setup, and final sign-off?",
      "What measurable checks will confirm the project is complete?",
    ],
  },
  presentation_modification: {
    label: "Presentation modification questionnaire",
    questions: [
      "Which exact slide numbers need updates, additions, or removal?",
      "Can you share the final wording, data points, or updated charts for each slide?",
      "Should the visual theme, fonts, and brand colors stay identical to the current deck?",
      "What output format do you need (PPTX, PDF, Google Slides)?",
      "By what exact date and time do you need the revised deck?",
    ],
  },
  website_change: {
    label: "Website change questionnaire",
    questions: [
      "Which exact page URLs or sections should be updated?",
      "What specific content, layout, or functional change is requested on each page?",
      "Are there any new third-party integrations, forms, or CMS fields required?",
      "Who will test and approve the changes on staging before going live?",
      "What exact deadline do you need these changes live by?",
    ],
  },
  scope_clarification: {
    label: "Scope clarification questionnaire",
    questions: [
      "Which requested items are mandatory additions to the current scope?",
      "Are you comfortable adjusting the timeline or budget to accommodate the change?",
      "Which existing items (if any) should be swapped out or deferred to keep the launch date?",
      "What exact criteria will confirm the updated scope is complete?",
    ],
  },
  content_revision: {
    label: "Content revision questionnaire",
    questions: [
      "Please share the exact final text, images, or files to replace existing content.",
      "Which specific pages, slides, or sections should each update apply to?",
      "Are all supplied assets final and approved by your team?",
      "What target date should the content updates be published by?",
    ],
  },
};

const SPAM_PATTERNS = [
  /\b(viagra|cialis|crypto\s*investment|double your bitcoin|wire transfer|lottery winner|claim your prize)\b/i,
  /\b(buy backlinks|guest post exchange|seo ranking guarantee|1000 leads for|casino bonus)\b/i,
  /\b(click here to verify your bank|suspended your account immediately)\b/i,
];

export function classifyClientRequest(subject = "", bodyText = "") {
  const combined = `${subject}\n${bodyText}`.trim();
  if (!combined) {
    return { kind: "general_followup", templateKey: "scope_clarification", confidence: "low", isSpam: false };
  }
  if (SPAM_PATTERNS.some((re) => re.test(combined))) {
    return { kind: "spam", templateKey: "scope_clarification", confidence: "high", isSpam: true };
  }
  if (/\b(slide|slides|deck|ppt|pptx|powerpoint|pitch deck|presentation)\b/i.test(combined)) {
    return { kind: "presentation_modification", templateKey: "presentation_modification", confidence: "high", isSpam: false };
  }
  if (/\b(scope change|change request|extra feature|additional feature|also add|new module)\b/i.test(combined)) {
    return { kind: "scope_change", templateKey: "scope_clarification", confidence: "high", isSpam: false };
  }
  if (/\b(new project|proposal|quote|estimate|kickoff|redesign)\b/i.test(combined)) {
    return { kind: "new_project", templateKey: "new_project", confidence: "high", isSpam: false };
  }
  if (/\b(typo|wording|replace text|swap image|update copy|banner text|caption|content revision|proofread)\b/i.test(combined)) {
    return { kind: "content_revision", templateKey: "content_revision", confidence: "medium", isSpam: false };
  }
  if (/\b(website|homepage|landing page|menu page|wordpress|responsive|bug fix|update page|fix the)\b/i.test(combined)) {
    return { kind: "website_change", templateKey: "website_change", confidence: "medium", isSpam: false };
  }
  if (/\b(build a|create a|need a)\b/i.test(combined)) {
    return { kind: "new_project", templateKey: "new_project", confidence: "high", isSpam: false };
  }
  if (/\b(missing|unclear|clarif|not sure|follow up|regarding)\b/i.test(combined)) {
    return { kind: "clarification", templateKey: "scope_clarification", confidence: "medium", isSpam: false };
  }
  return { kind: "general_followup", templateKey: "scope_clarification", confidence: "low", isSpam: false };
}

export function selectTemplateKey(classification, defaultTemplate = "new_project") {
  if (classification?.templateKey && QUESTIONNAIRE_TEMPLATES[classification.templateKey]) {
    return classification.templateKey;
  }
  return QUESTIONNAIRE_TEMPLATES[defaultTemplate] ? defaultTemplate : "new_project";
}

export function prepareQuestionnaireEmail({
  clientName,
  subject,
  bodyText,
  defaultTemplate = "new_project",
  replyLink = "",
}) {
  const classification = classifyClientRequest(subject, bodyText);
  const templateKey = selectTemplateKey(classification, defaultTemplate);
  const template = QUESTIONNAIRE_TEMPLATES[templateKey];

  // Reuse BriefReady's existing deterministic analysis engine (no invented details)
  const points = rulesAnalysis(`${subject}\n${bodyText}`);
  const gapQuestions = questionsFor(points).map((q) => q.text);

  // Merge detected gap questions + template questions, keeping unique items (max 6)
  const merged = [];
  const seen = new Set();
  for (const q of [...template.questions, ...gapQuestions]) {
    const key = q.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(q);
    }
    if (merged.length >= 6) break;
  }

  const greetingName = String(clientName || "").trim() || "there";
  const emailSubject = subject
    ? (/^re:/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`)
    : `Quick clarification questions — ${template.label}`;

  const lines = [
    `Hi ${greetingName},`,
    ``,
    `Thank you for reaching out regarding "${subject || "your project request"}". To make sure we align on every detail before starting, could you please reply with answers to the quick questions below?`,
    ``,
    ...merged.map((q, i) => `${i + 1}. ${q}`),
    ``,
  ];

  if (replyLink) {
    lines.push(`You can also reply securely using this private link: ${replyLink}`, ``);
  } else {
    lines.push(`Simply reply directly to this email and your answers will stay linked to this conversation.`, ``);
  }

  lines.push(`Looking forward to your reply!`, `Best regards`);

  return {
    classification,
    templateKey,
    templateLabel: template.label,
    subject: emailSubject.slice(0, 240),
    questions: merged,
    analysisPoints: points,
    bodyText: lines.join("\n"),
  };
}

export function evaluateSendingPolicy({
  settings,
  classification,
  alreadySentForMessage = false,
  ownerVerified = true,
  approveAndSend = false,
}) {
  if (!ownerVerified) {
    return { action: "skip", reason: "Ownership is ambiguous; refusing to send." };
  }
  if (classification?.isSpam) {
    return { action: "skip", reason: "Suspected spam message; automatic reply blocked." };
  }
  if (alreadySentForMessage) {
    return { action: "skip", reason: "A questionnaire was already sent for this client message." };
  }
  if (approveAndSend) {
    return { action: "send_approved", reason: "Approved manually by workspace owner." };
  }
  const autoGen = settings?.auto_generate_questionnaire ?? true;
  if (!autoGen) {
    return { action: "manual", reason: "Automatic questionnaire generation is turned off." };
  }
  const autoSend = Boolean(settings?.auto_send_enabled);
  const requireApproval = settings?.require_approval ?? true;
  if (autoSend && !requireApproval) {
    return { action: "send_auto", reason: "Automatic sending enabled and all safety checks passed." };
  }
  return { action: "await_approval", reason: "Approval mode enabled; waiting for owner confirmation." };
}
