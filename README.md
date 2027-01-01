<div align="center">
  <img src="public/mark.svg" width="96" height="96" alt="BriefReady mark" />

  # BriefReady

  ### Clarify. Align. Deliver.

  **The pre-kickoff requirement intelligence platform that turns vague client requests into evidence-backed briefs, iterative clarification rounds, and grounded execution plans.**

  [![Verify BriefReady](https://github.com/ananyakalia14/BriefReady/actions/workflows/ci.yml/badge.svg)](https://github.com/ananyakalia14/BriefReady/actions/workflows/ci.yml)

  [Live application](https://briefready-tau-eight.vercel.app) · [Quick start](#getting-started) · [Features](#complete-feature-list) · [Architecture](#architecture) · [Changes from Round 1](#changes-from-round-1-proposal) · [Testing](#testing) · [Roadmap](#roadmap)

</div>

---

## Overview

Projects often go wrong before development even starts. A client asks for a “modern website,” wants it delivered “quickly,” expects “all standard pages like home n all… etc.,” and says they will send content “tomorrow.” Those gaps turn into scope creep, missed expectations, and rework.

**BriefReady closes those gaps before kickoff.** It analyzes the client's original request, verifies every quoted piece of evidence in code, generates targeted clarification questions, collects replies through private one-time links (or connected email / manual logging), catches vague or incomplete answers automatically (queuing Round 2+ follow-ups instead of falsely inflating readiness), and converts the verified brief into a phased **Project Plan** whose open blockers automatically feed back into **Clarification questions**.

---

## Quick start (zero setup required)

Want to try BriefReady in under 60 seconds with **no `.env` or database**?

```bash
git clone https://github.com/ananyakalia14/BriefReady.git
cd BriefReady
npm install && npm run dev
```

Open [http://localhost:3000](http://localhost:3000) → click **Get started** → click **Demo** to enter the full workspace in browser-local mode (no sign-in needed).

For full Supabase Auth, PostgreSQL persistence, Groq AI inference, and email integrations, see [Getting started](#getting-started) below.

---

## Complete feature list

| Feature | Category | Why it matters |
| :--- | :--- | :--- |
| **Branded landing page (`/`)** | Onboarding | Introduces BriefReady with an animated hero before entering authentication. |
| **Flow-line `B` preloader** | UX | Two opposing flow lines trace and unite the capital `B` mark on load; skipped automatically on `/reply/[token]` so clients land straight on their questions. |
| **Glassmorphic Auth (`/login`)** | Auth | Email/password **Sign in**, **Sign up**, and **Password reset** powered by Supabase Auth with isolated per-user workspaces (`owner_id = auth.uid()`). |
| **One-click Demo mode** | Onboarding | Visitors and judges can click **Demo** on `/login` to explore the full workspace without creating an account (runs locally via `localStorage` + deterministic rules engine). |
| **Smooth Venom route transitions** | UX | Organic SVG metaball transition between `/`, `/login`, and `/workspace` (respects `prefers-reduced-motion`). |
| **Liquid glass workspace (`/workspace`)** | UI | Uniform pastel-lavender frosted glass surfaces over an interactive WebGL dithering shader (`@paper-design/shaders-react`) with high-contrast typography. |
| **Expandable liquid glass sidebar** | Navigation | Smooth GSAP `Flip` collapse/expand between full navigation and icon rail, nested project links, and mobile slide-over drawer. |
| **Overview command center** | Workspace | Interactive 3D evidence preview card, live average readiness ring, active briefs count, 3-step quick workflow launchers, and interactive coffee brand sample. |
| **My projects library** | Workspace | Dedicated view with real-time search, readiness filter pills (`All`, `Ready`, `In progress`, `Needs clarity`), sorting (`Recently updated`, `Highest readiness`, `Name A–Z`), and delete controls. |
| **Evidence-backed extraction** | Intelligence | Every confirmed or unclear requirement must match a verbatim quote from the source request; fabricated quotes are rejected server-side. |
| **6-area requirement checklist** | Intelligence | Tracks `deliverables`, `features`, `content`, `deadline`, `responsibilities`, and `acceptance` consistently with live readiness %. |
| **Strict reply verification** | Verification | Classifies client replies as `confirmed`, `unclear`, or `missing`. Open-ended phrases (`"etc."`, `"n all"`, `"all standard pages"`), undefined roles, and vague timelines are flagged instead of over-confirmed. |
| **Live readiness & requirement sync** | Sync | Accepting concrete replies updates the requirement, brief section (in place, preserving custom notes), confirmed count, and readiness % immediately. |
| **Multi-round follow-up automation** | Workflow | Vague or missing replies automatically generate **Round 2+** follow-up questions; multi-question categories preserve sibling open questions until all are resolved. |
| **Clarity re-audit (`Re-check clarity`)** | Verification | Re-evaluates already-confirmed requirements against strict vagueness rules and queues follow-ups for anything weak. |
| **Private one-time reply links** | Sharing | Clients answer without an account via a SHA-256 hashed, 14-day expiring, single-use `/reply/[token]` link (copy, WhatsApp, or optional email). |
| **Manual offline reply logging** | Workflow | Owners can record answers received via email, WhatsApp, or calls directly inside **Client replies** and review them through the same verification flow. |
| **Inline requirement editing** | Control | Owners can edit any requirement text/status directly in **Evidence review**, keeping brief, questions, and readiness in sync. |
| **5-phase Project Plan generator** | Planning | Produces a grounded execution roadmap with open blockers, checkable tasks, progress bar, deliverables sync, risks & mitigations, staleness warnings, Copy Markdown, and `.md` export. |
| **Plan blocker → Question auto-sync** | Sync | Every open blocker surfaced during plan generation is automatically deduplicated, saved, and pushed into **Clarification questions** (capped at 20). |
| **Inbox & Gmail integration UI** | Email | Dedicated **Inbox** view and **Settings** panel to manage client email threads, sync Gmail replies, send approved questionnaires, and promote emails into projects *(connected mode only)*. |

---

## How it works

```mermaid
flowchart LR
    A["Landing (/)"] --> B["/login (Sign in, Sign up, or Demo)"]
    B --> C["/workspace (Overview & My projects)"]
    C --> D["Paste client request or try sample"]
    D --> E["Extract & verify verbatim quotes"]
    E --> F["Generate 5-phase plan & sync blockers"]
    F --> G["Approve & share reply link / log reply"]
    G --> H{"Concrete answer?"}
    H -- "Yes" --> I["Confirm requirement & boost readiness %"]
    H -- "Vague / Missing" --> J["Mark unclear/missing & queue Round N+1"]
    J --> G
    I --> F

    classDef primary fill:#6358ed,stroke:#4f46e5,color:#fff
    classDef review fill:#ede9fe,stroke:#6358ed,color:#1b183a
    classDef confirmed fill:#d1fae5,stroke:#10b981,color:#064e3b
    class A,B,C primary
    class D,E,F,G,J review
    class H,I confirmed
```

The readiness indicator is intentionally transparent:

`Readiness = confirmed checklist areas ÷ 6 × 100`

Readiness measures verified evidence coverage across the six checklist areas — never an opaque AI guess.

---

## Architecture

BriefReady is a full-stack **Next.js App Router** application with server-side AI routes, deterministic verification guardrails, **Supabase PostgreSQL** persistence (plus browser-local **Demo mode**), and a cohesive liquid glass frontend.

```mermaid
flowchart TB
    Owner["Project owner (Auth or Demo)"]
    Client["Client (no account needed)"]
    Owner --> Landing["/ (Hero)"]
    Landing --> Login["/login (Glass Auth + Demo)"]
    Login --> UI["/workspace (Overview, Projects, Review, Plan, Inbox, Settings)"]
    Client --> Reply["/reply/[token]"]
    UI --> Auth["Supabase Auth (email/password)"]
    UI --> Local["localStorage + deterministic fallback (Demo mode)"]
    UI --> API["Next.js API routes (/api/*)"]
    Reply --> API
    API --> Engine["Deterministic engine (lib/engine.mjs)"]
    API --> AI["Groq · openai/gpt-oss-20b"]
    API --> DB[("Supabase PostgreSQL (RLS + private RPCs)")]
    UI --> DB
    API --> Email["Optional Resend / Gmail OAuth"]

    classDef core fill:#6358ed,stroke:#4f46e5,color:#fff
    classDef storage fill:#d1fae5,stroke:#10b981,color:#064e3b
    class Landing,Login,UI,Reply,API,Engine core
    class DB,Auth,Local storage
```

### Route map

| Route | Type | Purpose |
| :--- | :--- | :--- |
| `/` | Static | BriefReady hero landing page; auto-forwards `?gmail=...` callbacks to `/workspace`. |
| `/login` | Static | Glassmorphic email/password **Sign in**, **Sign up**, **Password reset**, and **Demo** mode entry. |
| `/workspace` | Static | Protected main workspace (Overview, My projects, New project, Evidence review, Brief, Questions, Replies, Plan, Inbox, Settings). |
| `/reply/[token]` | Dynamic | Public, account-free, single-use client clarification form (14-day expiry). |
| `/api/analyze` | Dynamic | Extract requirements from source text with server-side quote verification. |
| `/api/evaluate-reply` | Dynamic | Evaluate a client reply (`confirmed` / `unclear` / `missing`) with deterministic guardrails. |
| `/api/plan` | Dynamic | Generate a grounded 5-phase execution plan and `suggestedQuestions`. |
| `/api/share` | Dynamic | Create a 14-day single-use reply link (SHA-256 hashed at rest). |
| `/api/reply/[token]` | Dynamic | Load questions / atomically submit client answers and consume the token. |
| `/api/clients`, `/api/conversations`, `/api/communications/*`, `/api/integrations/gmail/*`, `/api/settings/automation` | Dynamic | Client directory, email threads, outbound/inbound communication, Gmail OAuth sync, and automation settings. |

### Technology stack

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| Frontend & API | Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9 | Multi-route workspace, client reply page, server API routes |
| Motion & Visuals | Framer Motion, GSAP (`@gsap/react`), `@paper-design/shaders-react`, Lucide React | Hero animations, Venom transitions, expandable glass sidebar (`Flip`), WebGL dithering backdrop, crisp UI icons |
| AI inference | Groq · `openai/gpt-oss-20b` | Structured requirement extraction, reply evaluation, grounded plan generation |
| Deterministic engine | JavaScript (`lib/engine.mjs`) | Quote verification, strict vagueness checks, blocker-to-question sync, in-place brief updates, readiness %, Demo & fallback planning |
| Database & Auth | Supabase (PostgreSQL + Auth + RLS) | Owner-scoped projects, reply links, rate limits, email/password sign-in & sign-up |
| Email (optional) | Resend & Gmail OAuth | Delivering approved client reply links and syncing client email threads |
| Hosting & CI | Vercel + GitHub Actions | Deployment, unit tests, PostgreSQL 17 migration/RLS checks, production build |

---

## Security & reliability

- **Owner-scoped RLS:** `br_projects` and `br_reply_links` restrict access to `owner_id = auth.uid()`.
- **Immutable source text:** A PostgreSQL trigger (`br_protect_original`) blocks modification of the original client request and enforces optimistic version locking (`version = old.version + 1`).
- **One-use expiring reply links:** Tokens are 32 random bytes, stored only as SHA-256 hashes, expire after 14 days, and are consumed atomically via `briefready_private.br_submit_reply`.
- **Server-side keys only:** Groq, Resend, and OAuth secrets never reach the browser bundle. No paid model fallback is configured.
- **Conservative AI guardrails:** Every quote is checked verbatim against source text; reply evaluation takes the stricter of AI and deterministic rules; all AI endpoints degrade cleanly to local deterministic logic on outage or rate limit.
- **Demo isolation:** Demo mode runs strictly inside browser `localStorage`/`sessionStorage` and skips authenticated database/AI endpoints so visitors never hit auth errors or leak demo drafts into production accounts.

---

## Getting started

### Prerequisites

- Node.js 22 or later and npm
- *(Optional for connected mode)* A Supabase project
- *(Optional for live AI)* A Groq free-tier API key

### 1. Clone and install

```bash
git clone https://github.com/ananyakalia14/BriefReady.git
cd BriefReady
npm install
```

### 2. Configure environment variables *(optional for Demo mode)*

Copy `.env.example` to `.env.local` (PowerShell: `Copy-Item .env.example .env.local`):

| Variable | Required? | Purpose |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Connected mode | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Connected mode | Supabase publishable/anon key (**never** a service-role key) |
| `GROQ_API_KEY` | Optional | Server-side Groq API key for hosted AI analysis, reply evaluation, and planning |
| `GROQ_FREE_TIER_CONFIRMED` | Optional | Set to `true` only after verifying Groq is on the free plan |
| `APP_ORIGIN` | Connected mode | Exact public origin used to construct client reply URLs (e.g., `http://localhost:3000` or your Vercel URL) |
| `RESEND_API_KEY` | Optional | Server-side Resend API key for emailing reply links |
| `RESEND_FROM_EMAIL` | Optional | Verified sender address for outbound email |

> Check `.env.example` for any additional optional email/Gmail OAuth integration variables. **Never commit `.env.local`.**

### 3. Set up the database *(connected mode only)*

1. Run [supabase/migrations/001_briefready.sql](supabase/migrations/001_briefready.sql) in the Supabase SQL Editor.
2. *(Optional)* Run [supabase/migrations/002_increase_rate_limit.sql](supabase/migrations/002_increase_rate_limit.sql) to raise the per-user daily AI analysis limit from `20` to `60`.
3. In **Supabase Dashboard → Authentication → Providers → Email**, turn **Enable Email provider** ON so visitors can use **Sign up** and **Sign in**. For instant testing, you can disable **Confirm email**; otherwise new users confirm via email before signing in.

### 4. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without `.env.local`, click **Get started → Demo** to use the full workspace locally.

---

## Testing

```bash
npm test
npm run typecheck
npm run build
```

- **Unit tests (`npm test` — 28/28 passing):**
  - **Engine verification & planning (14 tests):** fabricated-quote rejection, whitespace/punctuation normalization, vague deadlines, missing categories, reply suggestions, in-place brief updates preserving custom notes, readiness increases on concrete replies, real-world vague replies (`"all standard pages like home n all ... etc"`, `"i will give by tomorrow"`, undefined roles, `"no idea"`), Round 2+ follow-ups, multi-question sibling preservation, `reauditPoints`, blocker-to-question sync capped at 20, owner edits, and open-blocker plan warnings.
  - **Email, security & OAuth utilities (14 tests):** inbound alias uniqueness & validation, email syntax checks, recipient extraction, Svix webhook signature verification, AES-256-GCM token encryption/tamper rejection, OAuth state sealing/expiry, RFC 2822 MIME CRLF injection protection, questionnaire classification/preparation, sending policy enforcement, Gmail subject normalization, base64url UTF-8 decoding, and inbound domain cleaning.
- **Type checking & production build:** `npm run typecheck` (`0` errors) and `npm run build` (all `21` routes compiled cleanly).
- **PostgreSQL CI (`.github/workflows/ci.yml`):** Provisions disposable PostgreSQL 17, applies migrations, and verifies owner isolation, anon restrictions, expired/invalid tokens, invalid answer keys, and single-use atomic submission (`tests/database-check.sql`). **Never run `tests/*.sql` against production.**
- **Cold-start manual test checklist (Incognito):**
  1. Open `/` signed out → click **Get started** → arrive on `/login`.
  2. Test invalid email / short password validation on Sign in & mismatched password confirmation on Sign up.
  3. Click **Demo** → confirm `/workspace` opens without auth errors.
  4. Click **Try sample** (or **New project** with empty/short input to verify validation) → **Analyze request**.
  5. Inspect **Evidence review**, edit a requirement, sync **Editable brief**, review **Clarification questions**, log a **manual offline reply** (one vague, one concrete), accept both, and verify readiness % updates accurately and a Round 2 follow-up is queued.
  6. Generate the **Project plan**, toggle task checkboxes, test **Copy / Export Markdown**, and verify **My projects** search, filter pills, and sorting.
  7. Verify browser **Back** navigates cleanly: `/workspace` → `/login` → `/`.

---

## Changes from Round 1 proposal

| Area | What changed | Why |
| :--- | :--- | :--- |
| **Multi-route onboarding (`/`, `/login`, `/workspace`)** | Split the original single-page app into a dedicated landing hero, glassmorphic auth page, and protected workspace route. | Gives evaluators and first-time users a clear, structured journey with clean browser **Back** navigation. |
| **One-click Demo mode** | Added a **Demo** button on `/login` backed by browser `localStorage` and the deterministic rules engine. | Lets judges test the entire workflow cold without creating an account or requiring API keys. |
| **Email/password auth only (removed Google/Apple & Cal.com)** | Removed Google/Apple preview buttons from `/login` and the optional Cal.com booking row from Settings. | Keeps the UI honest and strictly aligned with implemented email/password auth and core scope. |
| **Expanded workspace UI & My projects** | Added a dedicated **My projects** view (search, filter, sort), liquid glass expandable sidebar, and **Inbox / Gmail settings** UI alongside the core workflow. | Improves day-to-day usability for managing multiple active client briefs in one place. |
| **No paid AI fallback** | Intentionally runs Groq free-tier only, falling back to deterministic rules on outages or rate limits. | Keeps hosting cost predictable and guarantees core functionality never hard-fails. |

---

## Known limitations

- **Plan & review-session persistence:** Projects, requirements, questions, briefs, accepted reply keys, and one-use reply links persist in Supabase PostgreSQL in connected mode. Generated project plans, task checkmarks, rejected reply flags, and manually logged offline replies are currently stored in browser `localStorage` (not yet synced across devices).
- **Demo mode scope:** Features requiring server authentication (private `/reply/[token]` link generation, Gmail sync, Resend email sending) require a signed-in connected workspace; Demo mode focuses on local brief analysis, editing, manual replies, and planning.
- **Automated browser E2E tests:** Unit and PostgreSQL RLS checks run in CI; automated Playwright browser E2E tests are planned next.
- **External hero media:** The landing page video streams from a hosted URL; a local fallback poster image is planned for offline/restricted networks.

---

## Roadmap

The next three concrete engineering milestones — and why each matters:

1. **Persist plans, tasks & offline replies in Supabase (`br_plans` + RLS):**
   Move generated plans, task progress, rejected reply flags, and manually logged offline replies out of `localStorage` into owner-scoped PostgreSQL tables so teams can switch devices without losing plan progress or audit history.
2. **Playwright E2E regression suite in GitHub Actions:**
   Automate the signed-out Incognito cold-start flow (landing → **Demo** & real **Sign up** → analyze → reply link → vague/concrete verification → Round 2 follow-up → plan generation → repeated-submit & bad-input checks) to catch UI/auth regressions before every deploy.
3. **Semantic entailment & local resilience polish:**
   Add a lightweight entailment check confirming each verbatim quote actually supports its interpreted claim, surface side-by-side Round 1/2/3 client answer diffs, and bundle a local fallback hero poster so the landing page never degrades on restricted networks.

---

## Project structure

```text
BriefReady/
├── app/
│   ├── api/                        # Server routes: analyze, evaluate-reply, plan, share, reply, clients, conversations, communications, gmail, settings
│   ├── components/
│   │   ├── WorkspaceApp.tsx        # Main protected & Demo workspace
│   │   ├── PlanView.tsx            # 5-phase Project Plan tab & Markdown export
│   │   ├── InboxView.tsx           # Client email thread & project-promotion UI
│   │   ├── EmailSettings.tsx       # Connected email & automation settings UI
│   │   └── Preloader.tsx           # Flow-line capital "B" loader (skipped on /reply/[token])
│   ├── login/page.tsx              # Glassmorphic Sign in, Sign up, Reset & Demo page
│   ├── workspace/page.tsx          # Protected /workspace route wrapper
│   ├── reply/[token]/page.tsx      # Public single-use client clarification page
│   ├── page.tsx                    # Hero landing page (forwards ?gmail=... callbacks)
│   ├── layout.tsx                  # Root layout, Instrument Serif font & VenomTransitionProvider
│   └── globals.css                 # Unified liquid glass design tokens & responsive styles
├── components/ui/
│   ├── prisma-hero.tsx / .css      # Hero landing component
│   ├── vesper-glass-auth.tsx       # Lavender liquid-glass 3D auth card
│   ├── venom-transition.tsx        # Organic SVG metaball route transition
│   ├── dithering-background.tsx    # Lazy WebGL 4×4 warp dithering backdrop
│   ├── liquid-glass-expandable-sidebar.tsx # GSAP Flip expandable glass sidebar
│   ├── workspace-overview.tsx / .css # Overview Bento command center
│   ├── projects-view.tsx / .css    # My projects search/filter/sort library
│   └── briefready-loader.css       # Scoped loader keyframes & reduced-motion rules
├── lib/
│   ├── engine.mjs                  # Verification, vagueness checks, sync & planner
│   ├── supabase.ts                 # Supabase browser/server clients
│   └── types.ts                    # Shared TypeScript interfaces
├── public/mark.svg                 # BriefReady logo mark
├── supabase/migrations/            # Core schema, RLS, triggers, RPCs & rate limit migration
├── tests/                          # 28 automated unit tests + PostgreSQL 17 RLS check SQL
└── .github/workflows/ci.yml        # Automated CI pipeline
```

---

<div align="center">

**BriefReady — because clarity should come before code.**

[Explore the live app](https://briefready-tau-eight.vercel.app)

</div>
