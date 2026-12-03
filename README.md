# Relooka PeopleOS — AI-Powered Company Management, HRMS & Operations Platform

Production-ready internal operations, HRMS, recruitment, performance evaluation, and Google Drive verification platform built for **Relooka (Closet Circle / Loopwear)**.

## Verified Company Data & Branding
- **Official Logo:** Extracted from `Onboarding_form.docx` in Google Drive (`public/relooka-logo.jpg`).
- **Google Drive Source:** `https://drive.google.com/drive/folders/1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M`
  - `Full Stake Developer JD.pdf`
  - `Onboarding_form.docx`
  - `Organisational charter.docx`
  - `Relooka - KPI.xlsx`
  - `Relooka Certificate of Completion.pdf`
- **No Dummy Data:** Seeded strictly from verified team records (Debojyoti Roy, Amrit Raj, Vijay Choudhary, Priyanshu Singh, Sudipta Parbat, Joel Nangsianlian Langel, Ayan Panja, Arnav Anand, Balaji), with Kamini's onboarding status updated to `Discontinued / Withdrawn` (history preserved) and Shubham Kumar's offboarding handover tracked.

## Implemented Modules (17 Views)
1. **Executive Overview** — Live KPIs, retention & pulse charts, workload balance, hiring funnel, and alerts.
2. **Departments & Roles** — 6 Core Teams (Technical, Marketing, Finance, Operations, Human Resource, Legal with 6 governance sub-areas), verified employee directory, default KRAs/KPIs, and pending work.
3. **Drive Verification AI** — Verifies submitted work against expected outputs & KPIs using mandatory **GREEN / YELLOW / RED** coding, missing-item explanations, and audit-logged Manager Overrides.
4. **Google Sheets Sync** — 8 structured workbook views (Master, Individual Employee, Daily Log, Weekly, Monthly, KPI/KRA, Recruitment, Onboarding/Offboarding) with CSV export.
5. **AI Daily Tasks** — Role-aligned daily task recommendations requiring manager approval.
6. **Email Notifications** — `Asia/Kolkata` schedule, verified-email-only checks, dry-run/test email, and delivery logs.
7. **Onboarding & Assets** — Charter builder, 30-60-90 goals, status history, and Day-1 Asset & Access Register (never stores passwords/secrets).
8. **Recruitment & JDs** — Official Drive JD templates, LinkedIn/Naukri status, College & Candidate Targeting popup, and selection checklists.
9. **AI 1st-Round Interviews** — Consent-gated structured interviews, verbatim transcripts, and 2nd-round manager review briefs.
10. **KPI & KRA Tracker** — Role scorecards with anti-gaming guardrails and inline actuals.
11. **Performance & Reviews** — Weekly/Monthly scoring (85%+ GREEN, 50–84% YELLOW, <50% RED), pending carry-forwards, and non-self Quarterly Feedback.
12. **Learning & Development** — Skill-gap checklists.
13. **Retention Metrics** — Pulse trends and attrition risk matrix.
14. **Compensation & Rewards** — Zero-budget/Pro-Bono & Equity-Track ledger + recognition points.
15. **Relations & Succession** — 1:1 escalation logs & single-point-of-failure succession plans.
16. **Offboarding & KT** — Confidential exit interviews, asset recovery, receiver-accepted Knowledge Transfer, and conditional final clearance gate.
17. **Security & Integrations** — HMAC session RBAC (`Admin`, `HR`, `Manager`, `Recruiter`, `Employee`), live integration status, and audit trail.

## Environment Variables
| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No (default `3001`) | Express server port |
| `NODE_ENV` | Production (`production`) | Serves built `dist/` static frontend |
| `SESSION_SECRET` | Recommended in prod | HMAC secret for RBAC session tokens |
| `OPENAI_API_KEY` | Optional | Enables live LLM reasoning in the AI HR Agent drawer |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Optional (for cloud sync) | Live Drive/Sheets/Gmail/Calendar API access from cloud host |
| `LINKEDIN_ACCESS_TOKEN` | Optional | Official Relooka LinkedIn Company Page publishing |

## Running Locally & Deploying
```bash
# Install all dependencies
npm install --include=dev

# Development (API :3001 + Vite :5173)
npm run dev

# Production build & start
npm run build
npm start
```
Deployed via `render.yaml` on branch `project`.
