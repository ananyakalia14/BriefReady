<div align="center">
  <img src="public/mark.svg" width="96" height="96" alt="BriefReady mark" />

  # BriefReady

  ### Clarify. Align. Deliver.

  **The pre-kickoff requirement intelligence platform that turns vague client requests into evidence-backed briefs, iterative clarification rounds, and grounded execution plans.**

  [![Verify BriefReady](https://github.com/ananyakalia14/BriefReady/actions/workflows/ci.yml/badge.svg)](https://github.com/ananyakalia14/BriefReady/actions/workflows/ci.yml)

  [Live application](https://briefready-tau-eight.vercel.app) · [How it works](#how-it-works) · [Architecture](#architecture) · [Getting started](#getting-started) · [Testing](#testing) · [Roadmap](#roadmap)

</div>

---

## Overview

Projects often go wrong before development even starts. A client asks for a “modern website,” wants it delivered “quickly,” expects “all standard pages like home n all… etc.,” and says they will send content “tomorrow.” Those gaps turn into scope creep, missed expectations, and rework.

**BriefReady closes those gaps before kickoff.** It analyzes the client's original request, verifies every quoted piece of evidence in code, generates targeted clarification questions, collects replies through private one-time links, catches vague or incomplete answers automatically (queuing Round 2+ follow-ups instead of falsely inflating readiness), and converts the verified brief into a phased **Project Plan** whose open blockers automatically feed back into **Clarification questions**.

## Complete feature list

| Feature | Why it matters |
| :--- | :--- |
| **Supabase Auth (Sign in & Sign up)** | Anyone can create a private, isolated account protected by PostgreSQL row-level security (`owner_id = auth.uid()`). |
| **Evidence-backed extraction** | Every confirmed or unclear requirement must match a verbatim quote from the source request; fabricated quotes are rejected server-side. |
| **6-area requirement checklist** | Tracks `deliverables`, `features`, `content`, `deadline`, `responsibilities`, and `acceptance` consistently with live readiness %. |
| **Strict reply verification** | Classifies client replies as `confirmed`, `unclear`, or `missing`. Open-ended phrases (`"etc."`, `"n all"`, `"all standard pages"`), undefined admin roles, and content replies lacking asset names are flagged instead of over-confirmed. |
| **Live readiness & requirement sync** | Accepting concrete replies updates the requirement, brief section (in place, preserving custom notes), confirmed count, and readiness % immediately. |
| **Multi-round follow-up automation** | Vague or missing replies automatically generate **Round 2+** follow-up questions; multi-question categories preserve sibling open questions until all are resolved. |
| **Clarity re-audit (`Re-check clarity`)** | Re-evaluates already-confirmed requirements against strict vagueness rules and queues follow-ups for anything weak. |
| **Private one-time reply links** | Clients answer without an account via a SHA-256 hashed, 14-day expiring, single-use link (shareable via copy, WhatsApp, or optional email). |
| **Manual offline reply logging** | Owners can record answers received via email, WhatsApp, or phone calls directly inside the Client replies tab. |
| **Inline requirement editing** | Owners can refine any requirement text/status directly in Evidence review, keeping brief, questions, and readiness in sync. |
| **5-phase Project Plan generator** | Produces a grounded execution roadmap with open blockers, checkable tasks, progress bar, deliverables sync, risks & mitigations, staleness warnings, Copy Markdown, and `.md` export. |
| **Plan blocker → Question auto-sync** | Every open blocker surfaced during plan generation is automatically deduplicated, saved, and pushed into **Clarification questions** (respecting the 20-question DB limit). |
| **Branded preloader** | Fast full-screen preloader on workspace load/refresh; automatically skipped on `/reply/[token]` so clients land straight on their questions. |

## How it works

```mermaid
flowchart LR
    A["Sign up / Sign in"] --> B["Paste client request"]
    B --> C["AI extracts & verifies quotes"]
    C --> D["Generate Plan & auto-sync blockers"]
    D --> E["Approve & send reply link"]
    E --> F["Client submits one-time reply"]
    F --> G{"Concrete answer?"}
    G -- "Yes" --> H["Confirm requirement & boost readiness %"]
    G -- "Vague / Missing" --> I["Mark unclear/missing & queue Round N+1"]
    I --> E
    H --> D

    classDef primary fill:#6366f1,stroke:#4f46e5,color:#fff
    classDef review fill:#ede9fe,stroke:#6366f1,color:#1b183a
    classDef confirmed fill:#d1fae5,stroke:#10b981,color:#064e3b
    class A,B primary
    class C,D,E,G,I review
    class F,H confirmed
```

The readiness indicator is intentionally transparent:

`Readiness = confirmed checklist areas ÷ 6 × 100`

Readiness measures verified evidence coverage across the six checklist areas — never an opaque AI guess.

## Architecture

BriefReady is a single full-stack **Next.js App Router** application with server-side AI routes, deterministic verification guardrails, and **Supabase PostgreSQL** persistence.

```mermaid
flowchart TB
    Owner["Project owner (authenticated)"]
    Client["Client (no account needed)"]
    Owner --> UI["Next.js workspace + PlanView"]
    Client --> Reply["/reply/[token] page"]
    UI --> Auth["Supabase Auth (Sign in / Sign up)"]
    UI --> API["Next.js API routes"]
    Reply --> API
    API --> Engine["Deterministic engine (lib/engine.mjs)"]
    API --> AI["Groq · openai/gpt-oss-20b"]
    API --> DB[("Supabase PostgreSQL (RLS + private RPCs)")]
    UI --> DB
    API --> Email["Optional Resend email"]

    classDef core fill:#6366f1,stroke:#4f46e5,color:#fff
    classDef storage fill:#d1fae5,stroke:#10b981,color:#064e3b
    class UI,Reply,API,Engine core
    class DB,Auth storage
```

### Technology stack

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| Frontend & API | Next.js 16 (App Router, Turbopack), React 19, TypeScript | Workspace dashboard, client reply page, API routes |
| AI inference | Groq · `openai/gpt-oss-20b` | Structured requirement extraction, reply evaluation, grounded plan generation |
| Deterministic engine | JavaScript (`lib/engine.mjs`) | Quote verification, strict vagueness checks, blocker-to-question sync, in-place brief updates, readiness %, fallback planning |
| Database & Auth | Supabase (PostgreSQL + Auth + RLS) | Owner-scoped projects, reply links, rate limits, email/password sign-in & sign-up |
| Email (optional) | Resend | Delivering approved client reply links |
| Hosting & CI | Vercel + GitHub Actions | Deployment, unit tests, PostgreSQL 17 migration/RLS checks, production build |

### API endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/analyze` | Extract requirements from the original request with strict JSON schema and server-side quote verification. |
| `POST` | `/api/evaluate-reply` | Evaluate a client reply (`confirmed` / `unclear` / `missing`) with deterministic guardrails preventing vague over-confirmation; falls back cleanly to rules engine when AI is unconfigured/429. |
| `POST` | `/api/plan` | Generate a 5-phase execution plan and `suggestedQuestions` grounded in current requirements; falls back cleanly to deterministic `generateProjectPlan`. |
| `POST` | `/api/share` | Create a 14-day, single-use private reply link (SHA-256 hashed at rest) after human approval. |
| `GET` | `/api/reply/[token]` | Load questions for a valid, unused, unexpired token. |
| `POST` | `/api/reply/[token]` | Validate and atomically submit client answers while consuming the token. |

## Security & reliability

- **Owner-scoped RLS:** `br_projects` and `br_reply_links` restrict access to `owner_id = auth.uid()`.
- **Immutable source text:** A PostgreSQL trigger (`br_protect_original`) blocks modification of the original client request and enforces optimistic version locking (`version = old.version + 1`).
- **One-use expiring reply links:** Tokens are 32 random bytes, stored only as SHA-256 hashes, expire after 14 days, and are consumed atomically via `briefready_private.br_submit_reply`.
- **Server-side keys only:** Groq and Resend keys never reach the browser bundle. No paid model fallback is configured.
- **Conservative AI guardrails:** Every quote is checked against source text; reply evaluation takes the stricter of AI and deterministic rules; all AI endpoints gracefully degrade to local deterministic logic on outage or rate limit.

## Getting started

### Prerequisites

- Node.js 22 or later and npm
- A Supabase project (for connected Auth + PostgreSQL mode)
- Optional: a Groq free-tier API key for hosted AI inference

### 1. Clone and install

```bash
git clone https://github.com/ananyakalia14/BriefReady.git
cd BriefReady
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` (PowerShell: `Copy-Item .env.example .env.local`):

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable/anon key (**never** a service-role key) |
| `GROQ_API_KEY` | Server-side Groq API key |
| `GROQ_FREE_TIER_CONFIRMED` | Set to `true` only after verifying Groq is on the free plan with no paid billing |
| `APP_ORIGIN` | Exact public origin used to construct client reply URLs (e.g., `http://localhost:3000` or your Vercel URL) |
| `RESEND_API_KEY` | Optional server-side email API key |
| `RESEND_FROM_EMAIL` | Optional verified sender address |
| `NEXT_PUBLIC_CAL_URL` | Optional Cal.com booking link |

Never commit `.env.local`.

### 3. Set up the database

1. Run [supabase/migrations/001_briefready.sql](supabase/migrations/001_briefready.sql) in the Supabase SQL Editor.
2. *(Optional, recommended for evaluation/demo testing)* Run [supabase/migrations/002_increase_rate_limit.sql](supabase/migrations/002_increase_rate_limit.sql) to raise the per-user daily AI analysis limit from `20` to `60`.
3. In **Supabase Dashboard → Authentication → Providers → Email**, make sure **Enable Email provider** is ON (so visitors can use **Sign up** and **Sign in**). For instant onboarding during testing, you can disable **Confirm email**; otherwise new users confirm via email before signing in.

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without `.env.local`, development mode runs a clearly labelled browser-local rules preview.

## Testing

```bash
npm test
npm run typecheck
npm run build
```

- **Unit tests (`tests/engine.test.mjs` — 14/14 passing):** Cover fabricated-quote rejection, normalization, vague deadlines, missing categories, reply suggestions, in-place brief updates preserving custom notes, readiness increases on concrete replies, real-world vague replies (`"all standard pages like home n all ... etc"`, `"i will give by tomorrow"`, undefined admin roles, `"no idea"`), Round 2+ follow-ups, multi-question sibling preservation, `reauditPoints`, blocker-to-question sync capped at 20, owner edits, and Markdown plan export.
- **PostgreSQL CI (`.github/workflows/ci.yml`):** Provisions disposable PostgreSQL 17, applies `001_briefready.sql`, and verifies owner isolation, anon restrictions, expired/invalid tokens, invalid answer keys, and single-use atomic submission (`tests/database-check.sql`). **Never run `tests/*.sql` against production.**
- **Manual cold-start checklist:** Test in a signed-out incognito window: Sign up → create project with empty/short input (validation check) → analyze sample → generate plan (verify blocker questions sync automatically) → share `/reply/[token]` → submit vague reply & concrete reply → confirm readiness increases only for concrete answers and Round 2 follow-ups are generated → verify reused link is rejected.

## Known limitations & changes from initial scope

- **Plan & review-session persistence:** Projects, requirements, questions, briefs, accepted reply keys, and one-use reply links persist in Supabase PostgreSQL. Generated project plans, task checkmarks, rejected reply flags, and manually logged offline replies are currently stored in browser `localStorage` (they do not yet sync across devices).
- **Automated E2E browser tests:** Unit and database RLS tests are automated in CI; full browser E2E testing (Playwright) is planned next.
- **Account model change:** Switched from closed single-account login back to open email/password **Sign in / Sign up** backed by owner-scoped RLS so new users and evaluators can create isolated accounts immediately without credentials being shared.
- **No paid AI fallback:** Intentionally uses Groq free-tier only, falling back gracefully to the deterministic rules engine if rate limits or outages occur.
- **Semantic verification boundary:** Verbatim quote checks prove a phrase appears in the source; strict vagueness guardrails reduce over-confirmation, and human review remains final.

## Roadmap (next 3 milestones)

1. **Persist plans & review history in Supabase (`br_plans` + RLS):** Move generated plans, task progress, rejected decisions, and manual offline replies out of `localStorage` so teams get full cross-device continuity and audit history.
2. **Playwright E2E test suite in CI:** Automate the signed-out cold-start journey (sign up → analyze → share link → client reply → follow-up → plan generation) plus repeated-submit and invalid-input regression checks.
3. **Semantic entailment & richer multi-round diffs:** Add a lightweight entailment check confirming each quote actually supports its interpreted claim, plus side-by-side diffs across Round 1/2/3 client answers and configurable per-workspace AI quotas.

## Project structure

```text
BriefReady/
├── app/
│   ├── api/
│   │   ├── analyze/          # AI extraction & quote verification
│   │   ├── evaluate-reply/   # Strict reply evaluation (confirmed/unclear/missing)
│   │   ├── plan/             # Grounded 5-phase plan + suggestedQuestions
│   │   ├── share/            # Approved 14-day single-use reply link creation
│   │   └── reply/[token]/    # Public token-scoped question & submission API
│   ├── components/
│   │   ├── PlanView.tsx      # Interactive Project Plan tab & Markdown export
│   │   └── Preloader.tsx     # Fast branded preloader (skipped on /reply/[token])
│   ├── reply/[token]/        # Client clarification experience
│   ├── page.tsx              # Auth (Sign in / Sign up) & project workspace
│   ├── layout.tsx            # Root layout & metadata
│   └── globals.css           # Responsive visual system
├── lib/
│   ├── engine.mjs            # Verification, vagueness checks, sync & planner
│   ├── supabase.ts           # Supabase browser/server clients
│   └── types.ts              # Shared TypeScript data shapes
├── public/mark.svg           # Brand mark
├── supabase/migrations/
│   ├── 001_briefready.sql    # Core schema, RLS, triggers & private RPCs
│   └── 002_increase_rate_limit.sql # Optional daily quota bump (20 -> 60)
├── tests/                    # Engine unit tests & PostgreSQL CI checks
└── .github/workflows/ci.yml  # CI verification pipeline
```

---

<div align="center">

**BriefReady — because clarity should come before code.**

[Explore the live app](https://briefready-tau-eight.vercel.app)

</div>
