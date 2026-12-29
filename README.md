# BriefReady

Evidence-first requirement intelligence: Clarify · Align · Deliver.

## Run

`npm install`, copy `.env.example` to `.env.local`, and `npm run dev`. Run `npm test` and `npm run build`.

Use the Supabase migration only in an authorized project. `br_projects` and `br_reply_links` use owner-scoped RLS; privileged functions and quotas are in a non-exposed schema. Existing app tables are untouched. Shared Supabase authentication means existing accounts can authenticate but cannot read another user's BriefReady projects.

## Free-only AI

Cloudflare Workers AI is no longer required. Configure `GROQ_API_KEY` only from an account verified to be on the Free plan with no billing enabled, then set `GROQ_FREE_TIER_CONFIRMED=true`. The server uses `openai/gpt-oss-20b` with structured output. There is no automatic paid fallback. If quota is exhausted, the app retains the draft and offers a clearly labelled local rules preview. Never commit credentials. Verify applicable provider privacy terms before sending confidential client data.

Real automated email requires a verified Resend sender domain; manual sharing is available without any paid email service. Configure `APP_ORIGIN` to the trusted deployment URL. Deployment should remain private until authentication and the database are tested.
