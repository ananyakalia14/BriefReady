# BriefReady

Clarify · Align · Deliver. A pre-kickoff requirement intelligence workspace.

## Local development

```sh
npm install
cp .env.example .env.local
npm run dev
```

Without Supabase configuration the workspace runs in a clearly labeled local demo mode. Configure a dedicated Supabase project and run `supabase/migrations/001_briefready.sql` before enabling shared replies or authentication. Configure a Cloudflare Workers AI token and model for AI-driven analysis; otherwise the local rules-based preview is used. Real client email delivery requires a verified Resend sender domain. Never commit credentials.

## Security

Owner-scoped RLS, hashed one-use share tokens, expiry, server-side quote verification, explicit approval, and no automatic sending. Cloud-mode deployment requires a configured database and verified authentication. Only use synthetic briefs with unreviewed AI privacy terms.

Tests: `npm test`. Production check: `npm run build`.
