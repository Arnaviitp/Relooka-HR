import type { AgentAction, HrDatabase } from '../shared/types.js';
import { saveDatabase } from './store.js';

export interface AgentResponsePayload {
  reply: string;
  actions: AgentAction[];
  suggestedPrompts: string[];
  mutated: boolean;
}

function formatPct(num: number, den: number): number {
  if (den === 0) return 0;
  return Math.round((num / den) * 100);
}

export async function runHrAgent(
  prompt: string,
  db: HrDatabase,
  apiKey?: string
): Promise<AgentResponsePayload> {
  const q = prompt.trim().toLowerCase();
  const actions: AgentAction[] = [];
  let mutated = false;

  // 1. Action: Create Onboarding Charter via natural language
  // e.g., "create onboarding charter for Rahul" or "onboard Priya as QA Tester"
  const onboardMatch = prompt.match(/(?:create|generate|start)\s+(?:an?\s+)?onboarding\s+charter\s+for\s+([A-Za-z ]+?)(?:\s+as\s+([A-Za-z &/-]+))?$/i);
  if (onboardMatch) {
    const name = onboardMatch[1].trim();
    const role = onboardMatch[2]?.trim() || 'Team Contributor';
    const existing = db.onboardingCharters.find(
      (c) => c.employeeName.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      actions.push({ label: `Open ${existing.employeeName}'s Charter`, module: 'onboarding' });
      return {
        reply: `**${existing.employeeName}** already has an Onboarding Charter (**${existing.role}**, status: \`${existing.status}\`).\n\n- **Lead:** ${existing.reportingLead}\n- **30-Day Goal:** ${existing.thirtyDayGoal}\n- **Checklist:** ${existing.checklist.filter((i) => i.done).length}/${existing.checklist.length} completed.`,
        actions,
        suggestedPrompts: [
          'Show all pending onboarding checklists',
          'Check recruitment status for Kamini & Rahul',
        ],
        mutated: false,
      };
    }

    const newCharter = {
      id: `onb-${Date.now()}`,
      employeeName: name,
      role,
      department: 'Operations & Growth',
      workMode: 'Remote' as const,
      duration: '6 months',
      compensationModel: 'Pro-Bono (Performance-based growth path)',
      reportingLead: 'Shubham Kumar',
      startDate: new Date().toISOString().slice(0, 10),
      status: 'Draft' as const,
      charterMission: `Own core deliverables for ${role} at Relooka with clear single-point accountability.`,
      decisionRights: 'Responsible for day-to-day execution; Escalation: Function Lead & Shubham Kumar.',
      thirtyDayGoal: 'Complete tool setup, shadow core workflows, and ship first milestone.',
      sixtyDayGoal: 'Own weekly KPI cadence independently with 90%+ commitment reliability.',
      ninetyDayGoal: 'Drive measurable pilot impact and document SOPs for scale.',
      checklist: [
        { id: 'c1', label: 'Send Calendar Invite & Welcome Email', category: 'Admin', done: true },
        { id: 'c2', label: 'Onboarding Charter Form Signed', category: 'Legal & Charter', done: false },
        { id: 'c3', label: 'NDA & IP Assignment Acknowledged', category: 'Legal & Charter', done: false },
        { id: 'c4', label: 'Provision Workspace & Tool Access', category: 'IT Access', done: false },
        { id: 'c5', label: 'Dispatch Official Relooka Merchandise Kit', category: 'Onboarding Kit', done: false },
      ],
    };
    db.onboardingCharters.unshift(newCharter);
    saveDatabase(db);
    mutated = true;
    actions.push({ label: `View ${name}'s Charter`, module: 'onboarding', mutated: true });

    return {
      reply: `Created a new **Onboarding Charter** for **${name}** (${role}) in \`Draft\` status.\n\n- **30-Day Goal:** ${newCharter.thirtyDayGoal}\n- **Checklist:** 5 onboarding steps initialized (Calendar Invite marked done).\n\nYou can customize or sign it in the **Onboarding Charter** module.`,
      actions,
      suggestedPrompts: [
        'Who is at high attrition risk?',
        'Summarize KPI & KRA health',
      ],
      mutated,
    };
  }

  // 2. Action: Award recognition points
  const rewardMatch = prompt.match(/(?:award|give|recognize)\s+([A-Za-z ]+?)\s+(\d+)\s*(?:points|pts)?\s*(?:for\s+(.+))?$/i);
  if (rewardMatch) {
    const empName = rewardMatch[1].trim();
    const pts = Math.min(1000, Math.max(10, Number(rewardMatch[2])));
    const reason = rewardMatch[3]?.trim() || 'Outstanding Pilot Execution';
    db.rewards.unshift({
      id: `rew-${Date.now()}`,
      employeeName: empName,
      title: reason,
      points: pts,
      category: 'Execution',
      awardedBy: 'HR AI Copilot',
      date: new Date().toISOString().slice(0, 10),
    });
    saveDatabase(db);
    mutated = true;
    actions.push({ label: 'Open Compensation & Rewards', module: 'compensation', mutated: true });
    return {
      reply: `Awarded **${pts} recognition points** to **${empName}** for *"${reason}"*. The reward ledger has been updated.`,
      actions,
      suggestedPrompts: ['Show compensation & merch kit status', 'Give me an executive HR brief'],
      mutated,
    };
  }

  // 3. Query: Retention / Attrition Risk / Burnout
  if (q.includes('retention') || q.includes('risk') || q.includes('attrition') || q.includes('burnout') || q.includes('workload')) {
    const highRisk = db.employees.filter((e) => e.retentionRisk === 'High');
    const medRisk = db.employees.filter((e) => e.retentionRisk === 'Medium');
    const overloaded = db.employees.filter((e) => e.workloadPercent >= 95);
    const avgPulse = (
      db.employees.reduce((acc, e) => acc + e.pulseScore, 0) / Math.max(1, db.employees.length)
    ).toFixed(1);

    actions.push({ label: 'Open Retention Metrics', module: 'retention' });
    actions.push({ label: 'Open Employee Relations', module: 'relations-succession' });

    const lines = [
      `### Retention & Workload Risk Brief`,
      `- **Average Team Pulse:** \`${avgPulse}/10\` across ${db.employees.length} active members`,
      `- **High Attrition Risk (${highRisk.length}):** ${
        highRisk.length
          ? highRisk.map((e) => `**${e.name}** (${e.role} — Pulse ${e.pulseScore}/10, Workload ${e.workloadPercent}%)`).join('; ')
          : 'None'
      }`,
      `- **Medium Risk (${medRisk.length}):** ${
        medRisk.length
          ? medRisk.map((e) => `${e.name} (${e.workloadPercent}% load)`).join(', ')
          : 'None'
      }`,
      `- **Over-Capacity (>=95% load):** ${overloaded.map((e) => `${e.name} (${e.workloadPercent}%)`).join(', ')}`,
      `\n**Recommended HR Action:** Prioritize closing the Full Stack Developer & QA Tester hires (Task 2 JDs) to relieve **Joel Nangsianlian Langel** (102% load, Pro-Bono) and **Ayan Panja** (98% load), and lock documented UX vs. marketing creative boundaries.`,
    ];
    return {
      reply: lines.join('\n'),
      actions,
      suggestedPrompts: [
        'Show recruitment pipeline for QA Tester & Full Stack',
        'Check succession gaps',
      ],
      mutated: false,
    };
  }

  // 4. Query: Recruitment / Kamini / Rahul / Hiring / JD
  if (
    q.includes('recruit') ||
    q.includes('hiring') ||
    q.includes('candidate') ||
    q.includes('kamini') ||
    q.includes('rahul') ||
    q.includes('interview') ||
    q.includes('jd') ||
    q.includes('job description')
  ) {
    actions.push({ label: 'Open Recruitment Checklist', module: 'recruitment' });
    const candSummary = db.candidates
      .map(
        (c) =>
          `- **${c.candidateName}** — *${c.roleApplied}* | Stage: \`${c.stage}\` | Score: **${c.score}/100** | Checklist: ${c.checklist.filter((s) => s.done).length}/${c.checklist.length}`
      )
      .join('\n');
    const jdSummary = db.jobDescriptions
      .map((j) => `- **${j.title}** (${j.workMode}, ${j.compensation}) — \`${j.status}\``)
      .join('\n');

    return {
      reply: `### Recruitment & Selection Pipeline (${db.candidates.length} Candidates)\n${candSummary}\n\n### Active Job Descriptions (${db.jobDescriptions.length})\n${jdSummary}`,
      actions,
      suggestedPrompts: [
        'Create onboarding charter for Rahul as Marketing Associate',
        'Show onboarding status for Kamini',
      ],
      mutated: false,
    };
  }

  // 5. Query: KPI & KRA
  if (q.includes('kpi') || q.includes('kra') || q.includes('target') || q.includes('metric')) {
    actions.push({ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' });
    const atRisk = db.kpis.filter((k) => k.status === 'At Risk' || k.status === 'Behind');
    const achieved = db.kpis.filter((k) => k.status === 'Achieved');
    return {
      reply: `### KPI & KRA Health (${db.kpis.length} Tracked)\n- **Achieved:** ${achieved.length} (${achieved.map((k) => k.employeeName).join(', ')})\n- **On Track:** ${db.kpis.filter((k) => k.status === 'On Track').length}\n- **At Risk / Behind (${atRisk.length}):**\n${atRisk
        .map(
          (k) =>
            `  - **${k.employeeName}** — *${k.kpiMetric}*: \`${k.current}/${k.target} ${k.unit}\` (${k.status}) — Guardrail: *${k.antiGamingGuardrail}*`
        )
        .join('\n')}`,
      actions,
      suggestedPrompts: ['Who is at high attrition risk?', 'Summarize performance appraisals'],
      mutated: false,
    };
  }

  // 6. Query: Learning & Development
  if (q.includes('learning') || q.includes('l&d') || q.includes('training') || q.includes('skill')) {
    actions.push({ label: 'Open L&D Checklist', module: 'learning' });
    const list = db.learningPlans
      .map(
        (l) =>
          `- **${l.employeeName}**: *${l.courseOrModule}* (${l.progressPercent}% — \`${l.status}\`, Priority: ${l.priority})`
      )
      .join('\n');
    return {
      reply: `### Learning & Development Checklist (${db.learningPlans.length} Active Plans)\n${list}`,
      actions,
      suggestedPrompts: ['Summarize KPI & KRA health', 'Give me an executive HR brief'],
      mutated: false,
    };
  }

  // 7. Query: Onboarding
  if (q.includes('onboard') || q.includes('charter') || q.includes('merch')) {
    actions.push({ label: 'Open Onboarding Charters', module: 'onboarding' });
    const list = db.onboardingCharters
      .map(
        (o) =>
          `- **${o.employeeName}** (${o.role}) — \`${o.status}\` | Checklist: ${o.checklist.filter((c) => c.done).length}/${o.checklist.length} done`
      )
      .join('\n');
    return {
      reply: `### Onboarding Charters (${db.onboardingCharters.length})\n${list}\n\nTip: You can say *"Create onboarding charter for [Name] as [Role]"* to generate one instantly.`,
      actions,
      suggestedPrompts: [
        'Create onboarding charter for Kamini as Social Media Manager',
        'Check recruitment status',
      ],
      mutated: false,
    };
  }

  // 8. Query: Performance & Appraisals
  if (q.includes('performance') || q.includes('appraisal') || q.includes('review') || q.includes('rating')) {
    actions.push({ label: 'Open Performance & Appraisals', module: 'performance' });
    const avgMgr = (
      db.appraisals.reduce((a, b) => a + b.managerRating, 0) / Math.max(1, db.appraisals.length)
    ).toFixed(2);
    return {
      reply: `### Performance Management & Appraisals (CoCreate Weekly & Panel 1)\n- **Average Manager Rating:** \`${avgMgr}/5.0\`\n${db.appraisals
        .map(
          (a) =>
            `- **${a.employeeName}** (${a.role}): Mgr \`${a.managerRating}/5\`, Reliability \`${a.commitmentReliability}%\`, Path: **${a.growthPath}** (\`${a.status}\`)`
        )
        .join('\n')}`,
      actions,
      suggestedPrompts: ['Award Joel Nangsianlian Langel 150 points for Brand Logo', 'Check retention risk'],
      mutated: false,
    };
  }

  // 9. Query: Compensation, Rewards & Benefits
  if (q.includes('comp') || q.includes('salary') || q.includes('stipend') || q.includes('reward') || q.includes('benefit') || q.includes('pro-bono')) {
    actions.push({ label: 'Open Compensation & Rewards', module: 'compensation' });
    const monthlySpend = db.compensations.reduce((s, c) => s + c.monthlyCostInr, 0);
    const pendingMerch = db.compensations.filter((c) => c.merchKitStatus !== 'Delivered');
    return {
      reply: `### Compensation, Rewards & Benefits\n- **Monthly Cash Burn (Stipends):** ₹${monthlySpend.toLocaleString('en-IN')}/mo (majority pre-launch Pro-Bono / Equity-Track)\n- **Official Merch Kits Pending/Dispatched:** ${pendingMerch.map((p) => `${p.employeeName} (${p.merchKitStatus})`).join(', ') || 'All delivered'}\n- **Recent Rewards:** ${db.rewards.slice(0, 3).map((r) => `${r.employeeName} (+${r.points} pts)`).join(', ')}`,
      actions,
      suggestedPrompts: ['Award Balaji 100 points for Hiring Excellence', 'Check offboarding status'],
      mutated: false,
    };
  }

  // 10. Query: Succession & Relations
  if (q.includes('succession') || q.includes('relation') || q.includes('1:1') || q.includes('raci') || q.includes('backup')) {
    actions.push({ label: 'Open Relations & Succession', module: 'relations-succession' });
    const critical = db.successionPlans.filter((s) => s.riskLevel === 'Critical');
    const openIssues = db.relations.filter((r) => !r.resolved);
    return {
      reply: `### Employee Relations & Succession Planning\n- **Critical Single-Point Succession Risks (${critical.length}):**\n${critical
        .map((c) => `  - **${c.functionName}** (Owner: ${c.criticalOwner}) → Successor: *${c.primarySuccessor}* (\`${c.readiness}\`)`)
        .join('\n')}\n- **Unresolved Relation Escalations (${openIssues.length}):** ${
        openIssues.map((i) => `**${i.employeeName}**: ${i.summary}`).join('; ') || 'None'
      }`,
      actions,
      suggestedPrompts: ['Who is at high attrition risk?', 'Show offboarding checklist'],
      mutated: false,
    };
  }

  // 11. Query: Offboarding
  if (q.includes('offboard') || q.includes('exit') || q.includes('handover')) {
    actions.push({ label: 'Open Offboarding Checklist', module: 'offboarding' });
    return {
      reply: `### Offboarding Checklist (${db.offboardings.length} Active)\n${db.offboardings
        .map(
          (o) =>
            `- **${o.employeeName}** (${o.role}) — LWD: ${o.lastWorkingDay} | Status: \`${o.status}\` | Steps: ${o.checklist.filter((c) => c.done).length}/${o.checklist.length} complete`
        )
        .join('\n')}`,
      actions,
      suggestedPrompts: ['Give me an executive HR brief', 'Check succession gaps'],
      mutated: false,
    };
  }

  // Optional live LLM enhancement if API key is provided
  const effectiveKey = apiKey || process.env.OPENAI_API_KEY;
  if (effectiveKey && effectiveKey.startsWith('sk-')) {
    try {
      const compactContext = {
        org: db.organization,
        headcount: db.employees.length,
        highRiskEmployees: db.employees.filter((e) => e.retentionRisk !== 'Low').map((e) => ({ name: e.name, role: e.role, risk: e.retentionRisk, workload: e.workloadPercent })),
        candidates: db.candidates.map((c) => ({ name: c.candidateName, role: c.roleApplied, stage: c.stage, score: c.score })),
        kpisAtRisk: db.kpis.filter((k) => k.status !== 'On Track' && k.status !== 'Achieved').map((k) => ({ name: k.employeeName, kpi: k.kpiMetric, current: k.current, target: k.target })),
        offboardings: db.offboardings.map((o) => ({ name: o.employeeName, status: o.status })),
      };
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${effectiveKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.3,
          messages: [
            {
              role: 'system',
              content: `You are Relooka's Executive HR AI Agent. Answer concisely using markdown bullets based on this live HR database snapshot:\n${JSON.stringify(compactContext)}`,
            },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          return {
            reply: text,
            actions: [{ label: 'View Executive Overview', module: 'overview' }],
            suggestedPrompts: ['Who is at high attrition risk?', 'Summarize KPI & KRA health'],
            mutated: false,
          };
        }
      }
    } catch {
      // Fallback to built-in executive brief below
    }
  }

  // Default: Executive HR Brief across all 9 modules
  const avgPulse = (
    db.employees.reduce((s, e) => s + e.pulseScore, 0) / Math.max(1, db.employees.length)
  ).toFixed(1);
  const kpiOnTrack = db.kpis.filter((k) => k.status === 'On Track' || k.status === 'Achieved').length;
  const activeOnb = db.onboardingCharters.filter((o) => o.status !== 'Completed').length;

  actions.push({ label: 'View Executive Overview', module: 'overview' });
  actions.push({ label: 'Open Retention Metrics', module: 'retention' });

  return {
    reply: `### Relooka Executive HR Brief\n- **Team:** ${db.employees.length} active members | Avg Pulse: \`${avgPulse}/10\`\n- **Onboarding Charters:** ${activeOnb} active/pending (Kamini, Rahul)\n- **KPI & KRA Health:** ${formatPct(kpiOnTrack, db.kpis.length)}% on track or achieved (${kpiOnTrack}/${db.kpis.length})\n- **Recruitment:** ${db.candidates.length} active candidates (Kamini & Rahul) across ${db.jobDescriptions.length} open JDs\n- **Top Priority:** Relieve **Joel Nangsianlian Langel**'s 102% workload (UI/UX + Front-End + Creatives) by closing Full Stack & QA Tester hires.\n\n*Try asking me to:* \`"Who is at high attrition risk?"\`, \`"Check recruitment status"\`, \`"Create onboarding charter for Rahul as Marketing Associate"\`, or \`"Award Balaji 150 points for Hiring"\`.`,
    actions,
    suggestedPrompts: [
      'Who is at high attrition risk?',
      'Check recruitment status for Kamini & Rahul',
      'Summarize KPI & KRA health',
      'Check succession gaps',
    ],
    mutated: false,
  };
}
