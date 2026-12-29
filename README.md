# BriefReady

Clarify · Align · Deliver. Evidence-first requirement intelligence.

## Run

`npm install`, copy `.env.example` to `.env.local`, and `npm run dev`. Run `npm test` and `npm run build`.

The unconfigured app runs a local, rules-based demonstration, not AI. For connected use, choose a separate Supabase project, apply `supabase/migrations/001_briefready.sql`, configure server environment variables, and set APP_ORIGIN to the trusted deployed URL. Configure a free-tier Cloudflare model supporting JSON output. Real email delivery needs a verified Resend domain. Keep keys server-side. Client request analysis sends text to the configured AI provider. Use synthetic data for demonstrations.

Database RLS restricts projects to their owner; original requests are immutable, writes use optimistic version checks, reply tokens are hashed at rest and expire after 14 days. Replies are submitted atomically once and require human review. The app uses project JSON records and reply rows rather than the six-table design in this first iteration. The local demo stores data on the current browser only. No commercial uptime or security-audit guarantees.
