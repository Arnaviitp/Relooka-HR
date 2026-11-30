# Relooka PeopleOS — HR AI Agent & Executive Dashboard

Production-ready HR AI Agent and People Operations Dashboard built for **Relooka (Closet Circle)**, covering all 9 core HR workflows and an action-enabled AI HR Copilot.

## Modules Included
1. **Executive Overview**: Live workforce KPIs, retention & pulse trend charts, workload vs. pulse comparison, hiring funnel, and priority HR alerts.
2. **Onboarding Charter Form**: Role mission, RACI decision rights, 30-60-90 day goals, NDA/IP sign-off, and official Relooka merchandise kit checklist.
3. **KPI & KRA Tracker (5)**: Individual role scorecards with anti-gaming guardrails and inline target-vs-actual updates.
4. **Learning & Development Checklist (6)**: Skill-gap plans, training modules, and interactive completion checklists.
5. **Recruitment & Selection Checklist (10)**: Candidate pipeline (including Kamini & Rahul), selection checklists, and active Job Descriptions (Social Media Manager, Full Stack Developer, QA Tester).
6. **Performance Management & Appraisals**: Quarterly pre-launch reviews, self vs. manager ratings, commitment reliability, and growth path tracking.
7. **Employee Retention Metrics (7)**: Retention trajectory, team pulse trends, and individual attrition risk matrix.
8. **Compensation, Reward Systems & Benefits**: Pro-bono/stipend/equity-track tiers, merch kit fulfillment, and recognition points ledger.
9. **Employee Relations & Succession Planning (8)**: 1:1 & escalation logs alongside critical single-point-of-failure succession plans.
10. **Offboarding Checklist (9)**: Handover, credential revocation, asset return, exit interview, and completion closure.
11. **AI HR Agent Copilot**: Works out-of-the-box against live persistent data (and optionally supports an OpenAI API key) to analyze risks and execute actions (creating onboarding charters, awarding recognition points).

## Running Locally

```bash
# Install dependencies
npm install

# Development mode (API on :3001 + Vite on :5173)
npm run dev

# Production build & single-server start (serves UI + API on :3001)
npm run build
npx tsx server/index.ts
```

Data is persisted automatically in `data/hr-database.json`.
