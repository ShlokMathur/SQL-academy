# SQL Academy — GCP deployment edition

An independently hosted version of the premium SQL Academy: 12 units, 48 lessons, 144 original videos, 403 SQL challenges, personalized dashboard, seven business projects, eight timed assessments, and ₹99 Basic / ₹299 Pro monthly plans.

This branch is separate from the original private hosted website. It starts with a clean SQLite database. Existing account data on the original site is not automatically migrated. The browser export/import feature can recover personal study progress if requested; no private learner records or secrets are included.

## Architecture

- Node.js 24 HTTP application, existing backend logic adapted to local HTTP.
- Persistent SQLite with WAL and ordered migrations. Run **one application instance** per database; use a dedicated persistent disk for the VM.
- Google OAuth authorization-code + PKCE, signed HttpOnly/SameSite session cookie, verified Google profile. The server discards forged hosting identity headers.
- 24 free videos in `public/`, 120 premium videos and lesson/case content in `protected/` (never web root). The backend checks subscription/tier before delivery, including byte ranges/seek requests.
- Razorpay recurrent subscriptions, provider-verified captured invoices, signature/HMAC verification, idempotent webhooks, cancellations. Test and live modes are separate; live requires explicit approval, HTTPS and configured login.
- No paid provider keys, OAuth client secrets, personal database or previous site tokens in this repository. **Keep repository and Artifact Registry private.**

## Local preview (Node 24+)

```bash
npm run verify
npm test
cp .env.example .env
# Node can load a dotenv file directly:
node --env-file=.env server/index.mjs
```

Open http://localhost:8080/academy/. Free lessons work without credentials; checkout/login remain intentionally unavailable until configured.

## Docker

```bash
docker build -t sql-academy:local .
# Linux/macOS: cp .env.example .env
# Windows PowerShell: Copy-Item .env.example .env
docker compose up -d
docker compose logs -f academy
```

The compose service listens on localhost and persists SQLite in a named volume. Never use `docker compose down -v` on production data. Do not place the protected folder under an nginx/CDN document root.

## GCP deployment

See [deploy/GCP.md](deploy/GCP.md) for the Compute Engine + Artifact Registry + GitHub Actions setup, domain DNS, HTTPS, rollback and backup requirements. The CI workflow runs checks and a Docker smoke test on each push/PR to main. The production deployment workflow is manual, only on main, and uses Google Workload Identity Federation, not a long-lived GCP service-account key.

**Deployment is not yet performed.** You must configure the GCP project, VM, persistent disk, Artifact Registry, WIF IAM, secure environment variables and DNS. Real OAuth sign-in, payment sandbox/webhooks and live merchant approval need provider-side setup and actual end-to-end verification before launch.

## Membership and merchant review

Free: Units 1–2. Basic ₹99/month: all 12 units, full videos and practice. Pro ₹299/month: additionally projects, timed assessments and portfolio tools. Real payment activation is off until Razorpay approves the new site. Review the merchant checklist in [deploy/GCP.md](deploy/GCP.md). Confirm actual merchant legal name, customer support contact, terms and refund/cancellation policy before submissions.

## Verification

`npm run verify` validates free/protected separation and media counts. `npm test` exercises the actual localhost server: signed-session authentication and forged-header rejection, 401/402 gates, public pages, 206 ranges, authorized Basic/Pro access, cross-user denial, expiry, admin authorization, CSRF rejection, and restart persistence. Local fixtures are not real payments. The Docker build and production GCP run will execute in GitHub Actions after authentication; no Docker daemon is available in the assistant's current environment.
