<div align="center">
  <img src="public/mark.svg" width="96" height="96" alt="BriefReady mark" />

  # BriefReady

  ### Clarify. Align. Deliver.

  **The pre-kickoff requirement intelligence platform that turns vague client requests into evidence-backed, actionable project briefs.**

  [![Verify BriefReady](https://github.com/ananyakalia14/BriefReady/actions/workflows/ci.yml/badge.svg)](https://github.com/ananyakalia14/BriefReady/actions/workflows/ci.yml)
  
  [Live application](https://briefready-tau-eight.vercel.app) · [How it works](#how-it-works) · [Architecture](#architecture) · [Getting started](#getting-started)

</div>

---

## Overview

Projects often go wrong before development even starts. A client asks for a “modern website,” wants it delivered “quickly,” and expects the development team to fill in the details. Those assumptions lead to unclear scope, repeated revisions, missed expectations and unnecessary rework.

**BriefReady identifies those gaps before kickoff.** It analyzes a client's original request, classifies requirements according to available evidence, proposes targeted clarification questions, and produces an editable brief that both sides can progressively refine.

Unlike a conventional AI summarizer, BriefReady keeps the source request visible alongside its findings. It verifies quoted evidence in code, requires human approval before sharing clarification questions, and never silently overwrites the freelancer's edited brief when a client responds.

## What makes BriefReady different?

| Feature | Why it matters |
| :--- | :--- |
| **Evidence-backed analysis** | Every confirmed or unclear requirement must have a matching quote from the original client request. Unverified quotes are rejected. |
| **Requirement classification** | Separates confirmed, unclear and missing information so teams can see the difference between facts and gaps. |
| **Readiness assessment** | Quantifies the proportion of six checklist areas with confirmed evidence, without pretending to guarantee project success. |
| **Targeted clarification** | Generates editable, prioritized questions based on outstanding requirements. |
| **Private client replies** | Clients respond through a unique, expiring link without needing a BriefReady account. |
| **Human-in-the-loop review** | Client answers are surfaced as suggested changes; the project owner decides whether to incorporate them. |
| **Editable project brief** | Turns the reviewed requirements into a practical document that can be saved and copied. |

## How it works

```mermaid
flowchart LR
    A["Paste client request"] --> B["AI extracts requirements"]
    B --> C["Server validates evidence"]
    C --> D["Review & edit brief"]
    D --> E["Approve clarification questions"]
    E --> F["Client submits private reply"]
    F --> G["Review suggested changes"]
    G --> D

    classDef primary fill:#6366f1,stroke:#4f46e5,color:#fff
    classDef review fill:#ede9fe,stroke:#6366f1,color:#1b183a
    classDef confirmed fill:#d1fae5,stroke:#10b981,color:#064e3b
    class A,B primary
    class C,D,E review
    class F,G confirmed
```

1. **Capture** — Paste the client's email, message or initial project request. The original text is preserved as evidence.
2. **Analyze** — GPT-OSS extracts requirements across a consistent checklist of six project dimensions.
3. **Verify** — The application checks quoted phrases against the original source and rejects fabricated evidence.
4. **Clarify** — Review the readiness score, edit the brief, and approve the questions that should go back to the client.
5. **Collect** — Share an expiring reply link using email or WhatsApp. The client can answer without signing in.
6. **Align** — Review the answers as proposed changes and manually incorporate accepted information into the brief.

## Example: from a vague request to a review

> We need a modern website for our boutique coffee brand. It should have a homepage, a menu page and a contact form. We want it done quickly. We will provide our logo but the other content isn't ready.

A BriefReady review can surface the following distinctions:

| Requirement | Classification | Evidence / next action |
| :--- | :--- | :--- |
| Homepage, menu page, contact form | Confirmed | The client explicitly named the features. |
| Delivery timeline | Unclear | “We want it done quickly.” Ask for a specific delivery date. |
| Content ownership | Unclear | Clarify who supplies the remaining copy and images. |
| Final acceptance criteria | Missing | Ask what measurable conditions determine completion. |

The readiness indicator is deliberately simple:

`Readiness = confirmed checklist areas ÷ total checklist areas × 100`

The six areas are **deliverables, features, content and assets, timeline, responsibilities, and definition of done**. Readiness measures evidence coverage, not delivery risk or a guarantee of quality.

## Architecture

BriefReady uses a single full-stack Next.js application with a server-side AI integration and Supabase-backed persistence. This minimizes deployment complexity and supports a free-tier MVP.

```mermaid
flowchart TB
    Owner["Freelancer / project owner"]
    Client["Client"]
    Owner --> UI["Next.js workspace"]
    Client --> Reply["Private reply page"]
    UI --> API["Next.js server API"]
    Reply --> API
    UI --> Auth["Supabase Auth"]
    API --> AI["Groq · GPT-OSS 20B"]
    AI --> Verify["Structured output + quote verification"]
    Verify --> UI
    API --> DB[("Supabase PostgreSQL")]
    UI --> DB
    API --> Email["Optional Resend email"]

    classDef core fill:#6366f1,stroke:#4f46e5,color:#fff
    classDef storage fill:#d1fae5,stroke:#10b981,color:#064e3b
    class UI,Reply,API,Verify core
    class DB,Auth storage
```

### Technology stack

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| Application | Next.js App Router, React, TypeScript | Responsive dashboard, client reply page, server routes |
| AI inference | Groq · GPT-OSS 20B | Structured requirement extraction |
| Evidence engine | JavaScript | Quote matching, classification validation, checklist and scoring |
| Database | PostgreSQL via Supabase | Projects, questions, replies and quota tracking |
| Authentication | Supabase Auth | Authenticated project ownership |
| Email integration | Resend (optional) | Delivery of approved client reply links |
| Deployment | Vercel | Hosting and automatic Git-based deployments |
| Quality checks | Node test runner, GitHub Actions, PostgreSQL | Unit, migration, access-control and build verification |

### API endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| POST | `/api/analyze` | Analyze an authenticated client's request and verify extracted evidence. |
| POST | `/api/share` | Create a private reply link after the project owner approves questions. |
| GET | `/api/reply/[token]` | Load only the questions associated with a valid reply token. |
| POST | `/api/reply/[token]` | Submit answers and atomically consume the one-use token. |

Project drafts and editable briefs are persisted through Supabase's authenticated Data API under row-level security.

## Security & reliability

- **Owner-scoped access:** row-level security restricts projects and associated replies to their authenticated owner.
- **Immutable source requests:** the stored original client request cannot be overwritten during normal project edits.
- **Private reply links:** random tokens are hashed at rest, expire after 14 days, and accept a single submission.
- **Server-side credentials:** model and email API keys never enter the browser bundle or source repository.
- **Controlled database functions:** privileged reply handling and analysis quota functions reside in a private database schema.
- **Conflict-aware saves:** version checks prevent an outdated edit from silently overwriting a newer project version.
- **Failure handling:** a failed AI request preserves the original draft; failed email delivery leaves a copyable reply link.
- **Human approval:** the AI has no tools for sending messages, and questions must be explicitly approved.

> Quote matching establishes that a phrase appears in the source. It does not independently prove that an AI interpretation is semantically accurate. BriefReady retains human review for that reason.

## Getting started

### Prerequisites

- Node.js 22 or later
- npm
- A Supabase project for connected mode
- A Groq API key from an eligible free plan for hosted AI inference (optional for local rules preview)

### 1. Clone and install

```bash
git clone https://github.com/ananyakalia14/BriefReady.git
cd BriefReady
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local`.

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable or legacy anon key; **never** a service-role key |
| `GROQ_API_KEY` | Server-side Groq API key |
| `GROQ_FREE_TIER_CONFIRMED` | Set to `true` only after verifying that Groq is on the free plan with no paid billing |
| `APP_ORIGIN` | Trusted application URL, e.g. `http://localhost:3000` |
| `RESEND_API_KEY` | Optional server-side email API key |
| `RESEND_FROM_EMAIL` | Optional verified sender address |
| `NEXT_PUBLIC_CAL_URL` | Optional Cal.com scheduling link |

Never commit `.env.local`. Leave the Groq confirmation flag disabled until its account plan is verified.

### 3. Set up the database

For connected mode, run [the BriefReady migration](supabase/migrations/001_briefready.sql) in an authorized Supabase project. Prefer a dedicated project for a new installation.

The migration creates the BriefReady-specific tables, policies, indexes and reply functions. It does not need a service-role key in the application. Configure an approved Supabase Auth user for the hosted workspace; self-registration is intentionally disabled in the current UI.

### 4. Run the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without Supabase configuration, development mode provides a clearly labelled browser-local rules preview. Connected mode enables persisted projects, authentication and private client replies; adding Groq enables actual AI inference.

### 5. Verify the build

```bash
npm test
npm run typecheck
npm run build
```

GitHub Actions also applies the migration to a disposable PostgreSQL instance and checks owner isolation, invalid and expired tokens, answer validation, and one-use submissions. The SQL fixtures in `tests/` are for isolated test databases only; **do not run those fixtures against production**.

## Project structure

```text
BriefReady/
├── app/
│   ├── api/
│   │   ├── analyze/          # AI extraction and evidence validation
│   │   ├── share/            # Approved client reply link generation
│   │   └── reply/[token]/    # Secure question and answer endpoints
│   ├── reply/[token]/        # Client clarification experience
│   ├── page.tsx              # Authenticated project workspace
│   ├── layout.tsx            # Application layout and metadata
│   └── globals.css           # Responsive visual system
├── lib/
│   ├── engine.mjs            # Evidence checks, classification and readiness
│   ├── supabase.ts           # Database and authentication clients
│   └── types.ts              # Application data shapes
├── public/                   # Brand assets
├── supabase/migrations/      # Database schema and security policies
├── tests/                    # Engine and PostgreSQL integration tests
└── .github/workflows/        # Continuous integration
```

## Free-tier deployment strategy

The hackathon MVP uses Vercel Hobby, Supabase Free, and Groq Free where eligible. Email is optional; approved links can be copied and shared manually. No paid model fallback is configured.

Free quotas, eligibility and service terms can change. If inference reaches its free rate limit, BriefReady keeps the request and allows a labelled rules preview rather than automatically switching to a paid provider. The application still requires an account owner to keep their external service plans free.

## Current status & roadmap

**Implemented and verified in the MVP**

- Responsive project dashboard and authentication
- Real Groq inference with structured output
- Evidence matching, requirement classification and readiness calculation
- Editable briefs and targeted questions
- Private reply links with expiry and single-use enforcement
- Owner isolation and migration tests in PostgreSQL CI
- Vercel production deployment

**Next improvements**

- Stronger semantic entailment checks so a real quote cannot support an unrelated inferred claim.
- More robust change and contradiction detection across multiple reply rounds.
- Persistent review decisions and a more detailed brief revision history.
- Additional evaluation examples, authenticated end-to-end tests and optional email delivery verification.

---

<div align="center">

**BriefReady — because clarity should come before code.**

[Explore the application](https://briefready-tau-eight.vercel.app)

</div>
