# Relooka PeopleOS — HR AI Agent & Operations Platform

Production-ready internal operations, Leave Automation, Drive Verification, Google Sheets Sync, KPI/KRA & Performance Management, Onboarding/Offboarding, and AI HR Agent platform built for **Relooka** (`relooka.core@gmail.com`).

## Official Verified Data Sources
- **Official Brand Logo:** `public/relooka-logo.jpg` (aligned via `RelookaLogo` across Login, Sidebar, Header, Footer, and Employee Profile).
- **Google Drive Central Folder:** `https://drive.google.com/drive/folders/1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M`
- **Live Google Sheets Tracker:** `https://docs.google.com/spreadsheets/d/1Xc7ljHsxvu1RKtl7mJThOblaZ7fTgHijvF7cqSLiSBc/edit` (preserves original `Sheet1: Social Media handles` untouched while syncing structured tabs).
- **KPI & Performance Baseline:** `Relooka - KPI.xlsx` (28 Weekly Deliverables + 20%/40%/30%/10% Monthly Appraisal weights + operational `4/3/2/1` mapping).
- **Verified Team Emails (10 members imported from `Sheet1`):** Debojyoti Roy, Amrit Raj, Vijay Choudhary, Priyanshu Singh, Sudipta Parbat, Joel Nangsianlian Langel, Ayan Panja, Arnav Anand, Balaji (`gnanabalaji1195@gmail.com`), and Rahul Gugulothu (`rahul.gugulothu26-01@iimv.ac.in`).

## Confirmed Management Governance
- **Final Leave Approval Authority:** **Balaji** (`gnanabalaji1195@gmail.com`) — enforced on the backend (`/api/leaves/:id/decision` returns `403` for non-Balaji accounts), frontend UI, and audit logs.
- **Exclusive Management Daily Summary Recipient:** **Balaji** (`gnanabalaji1195@gmail.com`) — receives daily summaries covering new/pending leave requests, daily task completion, overdue/incomplete work, AI Drive verification results, performance metrics, upcoming leaves/returns, and HR alerts.
- **Individual Employee Notifications:** Sent strictly to each employee's own verified company email (`Asia/Kolkata`), gated behind initial test-email approval and deduplicated per day.

## Implemented Modules (19 Views)
1. **Executive Overview** — Live KPIs, retention & pulse charts, workload balance, hiring funnel, and alerts.
2. **Leave Management** — In-platform leave form, verified-sender Gmail leave email parser (`Pending Approval` only), Balaji-only approval workflow, responsibility handover acceptance, post-return catch-up checklist, Daily/Weekly/Monthly calendars, department availability, overlap alerts, and HR-configurable leave policy.
3. **Employee Profiles** — Unified profile view showing verified email, Day-1 assets, KRAs/KPIs, leave history, daily tasks, and Drive submissions.
4. **Departments & Roles** — 6 core teams (Technical, Marketing, Finance, Operations, HR, Legal) with default KRAs/KPIs.
5. **Drive Verification AI** — `gdrive` CLI read-only content extraction, duplicate detection, `Not Due` neutral state, `GREEN`/`YELLOW`/`RED` coding, honest authenticity limitations (`Verified`, `Partially Verified`, `Requires Human Review`, `Unable to Verify`), and audit-logged manager overrides retaining the original AI verdict.
6. **Google Sheets Sync** — Live `gsheets` CLI sync for `Master Employee Tracker`, `Daily Work Log`, `Leave Register`, `Performance Records`, and individual employee tabs, plus CSV exports and sync failure recovery logs.
7. **AI Daily Tasks** — Role-aligned task recommendations with manager approval gate.
8. **Email Notifications** — `Asia/Kolkata` schedule, Balaji-exclusive management summary lock, test-email approval gate, deduplication, and delivery/recovery logs.
9. **Onboarding & Assets** — Charter builder, 30-60-90 goals, status history, and Day-1 Asset & Access Register.
10. **Recruitment & JDs** — Drive JD templates, college/candidate targeting, and selection checklists.
11. **AI 1st-Round Interviews** — Consent-gated structured interviews and 2nd-round briefs.
12. **KPI & KRA Tracker** — Role scorecards, anti-gaming guardrails, and manager-approved AI KPI suggestions.
13. **Performance & 9-Box** — Weekly completion bands (`85%+` GREEN, `50–84%` YELLOW, `<50%` RED), 28 `Relooka - KPI.xlsx` milestones, `20/40/30/10` weighted Monthly Appraisals, **9-Box Talent Grid**, carry-forwards, and non-self Quarterly Feedback.
14. **Learning & Dev**, **Retention Metrics**, **Compensation & Rewards**, **Relations & Succession**, **Offboarding & KT** (linked to Day-1 Asset Register & open leaves), and **Security & Integrations** (HMAC RBAC, DB backups, System Audit Trail, and AI Agent Activity Log).

## Architecture & Security
- **Backend:** Express + TypeScript (`server/index.ts`, `server/leaveService.ts`, `server/googleWorkspace.ts`, `server/agent.ts`, `server/store.ts`, `server/seed.ts`).
- **Frontend:** React 18 + Vite + Tailwind CSS v4 (`src/App.tsx`, `src/components/*`, `src/lib/api.ts`).
- **RBAC & Auth:** Verified login screen (`LoginView.tsx`) issuing HMAC-SHA256 tokens (`SESSION_SECRET` / `data/.session-secret`), enforcing role checks on all mutating routes and confidential data redaction for `Employee`/`Recruiter` roles.

## Environment Variables & Google Workspace Setup
| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No (default `3001`) | Express API port |
| `NODE_ENV` | `production` in prod | Serves `dist/` static frontend |
| `SESSION_SECRET` | Recommended in prod | HMAC secret for auth tokens |
| `OPENAI_API_KEY` | Optional | Optional LLM enrichment in AI HR Agent |

### Google CLI Integrations
- **Google Drive (`gdrive`) & Google Sheets (`gsheets`):** Connected via Antigravity plugin CLI (`akapoor.kapoor73@gmail.com`).
- **Gmail (`gmail`) & Google Calendar (`gcalendar`):** Plugin CLIs installed; Gmail requires granting `gmail.modify`/`gmail.send` OAuth scopes in Antigravity Plugins Manager (currently returns `403 ACCESS_TOKEN_SCOPE_INSUFFICIENT`), and Google Calendar requires sign-in via Plugins Manager. Until authorized, automated emails log honestly as `Dry-Run (Needs Gmail OAuth)` / `Blocked (Needs Test Approval)` without faking sends.

## Commands
```bash
# Install dependencies
npm install --include=dev

# Development (API :3001 + Vite :5173)
npm run dev

# Type check & production build
npm run build

# Run isolated end-to-end test suite
npm test

# Start production server
npm start
```
