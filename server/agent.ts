import type { AgentAction, AuthUser, HrDatabase } from '../shared/types.js';
import { saveDatabase } from './store.js';
import { BALAJI_APPROVER, computeLeaveDashboard } from './leaveService.js';

export interface AgentResponsePayload {
  reply: string;
  actions: AgentAction[];
  suggestedPrompts: string[];
  mutated: boolean;
  pendingConfirmation?: {
    id: string;
    summary: string;
    command: string;
  };
}

function formatPct(num: number, den: number): number {
  if (den === 0) return 0;
  return Math.round((num / den) * 100);
}

function logAgentAction(
  db: HrDatabase,
  actor: string,
  actionType: string,
  category: HrDatabase['agentActivityLogs'][number]['category'],
  target: string,
  result: HrDatabase['agentActivityLogs'][number]['result'],
  requiresApproval: boolean,
  details: string
) {
  db.agentActivityLogs = [
    {
      id: `agl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      actor,
      actionType,
      category,
      target,
      result,
      requiresApproval,
      details,
    },
    ...(db.agentActivityLogs || []),
  ].slice(0, 300);
}

function isPrivileged(user?: AuthUser | null): boolean {
  if (!user) return false;
  return user.role === 'Admin' || user.role === 'HR' || user.role === 'Manager';
}

export async function runHrAgent(
  prompt: string,
  db: HrDatabase,
  apiKey?: string,
  user?: AuthUser | null,
  confirmAction = false
): Promise<AgentResponsePayload> {
  const q = prompt.trim().toLowerCase();
  const actions: AgentAction[] = [];
  const actorName = user?.name || 'Authorized User';

  // 1. Conversational Edit: Assign a daily task
  const assignTaskMatch = prompt.match(
    /(?:assign|add)\s+(?:a\s+)?task\s+(?:to|for)\s+([A-Za-z ]+?)\s*:\s*(.+?)(?:\s+by\s+(\d{4}-\d{2}-\d{2}))?$/i
  );
  if (assignTaskMatch) {
    if (!isPrivileged(user)) {
      return {
        reply: 'Permission denied: Only Admin, HR, or Manager roles can assign tasks to team members.',
        actions: [],
        suggestedPrompts: ['Check my pending tasks', 'Show leave status'],
        mutated: false,
      };
    }
    const targetName = assignTaskMatch[1].trim().toLowerCase();
    const title = assignTaskMatch[2].trim();
    const deadline = assignTaskMatch[3] || new Date().toISOString().slice(0, 10);
    const emp = db.employees.find(
      (e) => e.name.toLowerCase() === targetName || e.name.toLowerCase().startsWith(targetName)
    );
    if (!emp) {
      return {
        reply: `Could not find verified employee matching **"${assignTaskMatch[1].trim()}"**.`,
        actions: [{ label: 'Open Departments & Staff', module: 'departments' }],
        suggestedPrompts: ['Give me an executive HR brief'],
        mutated: false,
      };
    }
    const duplicate = db.dailyTasks.some(
      (t) => t.employeeId === emp.id && t.title.toLowerCase() === title.toLowerCase() && t.status !== 'Cancelled'
    );
    if (duplicate) {
      return {
        reply: `An identical active task **"${title}"** is already assigned to **${emp.name}** (duplicate assignment skipped).`,
        actions: [{ label: 'Open Daily Tasks', module: 'daily-tasks' }],
        suggestedPrompts: ['Show pending leaves', 'Check overdue work'],
        mutated: false,
      };
    }
    if (!confirmAction) {
      return {
        reply: `Please confirm creating this task:\n- **Employee:** ${emp.name} (${emp.role})\n- **Task:** ${title}\n- **Deadline:** ${deadline}`,
        actions: [{ label: 'Open Daily Tasks', module: 'daily-tasks' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Assign task "${title}" to ${emp.name} (due ${deadline})`,
          command: prompt,
        },
      };
    }
    db.dailyTasks.unshift({
      id: `dt-${Date.now()}`,
      taskCode: `TSK-${deadline.replace(/-/g, '')}-${db.dailyTasks.length + 1}`,
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department,
      date: new Date().toISOString().slice(0, 10),
      title,
      description: emp.accountability,
      expectedOutput: `Deliverable uploaded to Relooka Drive folder for ${emp.role}.`,
      priority: 'High',
      deadline,
      kra: emp.role,
      kpi: 'Assigned Deliverable Completion',
      source: 'Manual',
      approvedByManager: true,
      status: 'Assigned',
    });
    logAgentAction(db, actorName, 'CONVERSATIONAL_TASK_ASSIGN', 'KPI/Tasks', emp.name, 'Success', false, title);
    saveDatabase(db);
    return {
      reply: `Assigned task **"${title}"** to **${emp.name}** (Due: \`${deadline}\`).`,
      actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks', mutated: true }],
      suggestedPrompts: ['Check overdue work', 'Summarize KPI & KRA health'],
      mutated: true,
    };
  }

  // 2. Conversational Edit: Update KPI current value
  const kpiUpdateMatch = prompt.match(
    /update\s+([A-Za-z ]+?)(?:'s)?\s+kpi\s+(?:current\s+)?to\s+(\d+(?:\.\d+)?)/i
  );
  if (kpiUpdateMatch) {
    if (!isPrivileged(user)) {
      return {
        reply: 'Permission denied: Only Admin, HR, or Manager roles can update official KPI values.',
        actions: [],
        suggestedPrompts: ['Summarize KPI & KRA health'],
        mutated: false,
      };
    }
    const targetName = kpiUpdateMatch[1].trim().toLowerCase();
    const val = Number(kpiUpdateMatch[2]);
    const kpi = db.kpis.find(
      (k) => k.employeeName.toLowerCase() === targetName || k.employeeName.toLowerCase().startsWith(targetName)
    );
    if (!kpi) {
      return {
        reply: `No KPI scorecard found matching **"${kpiUpdateMatch[1].trim()}"**.`,
        actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' }],
        suggestedPrompts: ['Summarize KPI & KRA health'],
        mutated: false,
      };
    }
    if (!confirmAction) {
      return {
        reply: `Please confirm KPI update:\n- **Employee:** ${kpi.employeeName}\n- **KPI:** ${kpi.kpiMetric}\n- **Change:** \`${kpi.current}\` → \`${val} ${kpi.unit}\` (Target: ${kpi.target})`,
        actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Update ${kpi.employeeName}'s KPI (${kpi.kpiMetric}) from ${kpi.current} to ${val}`,
          command: prompt,
        },
      };
    }
    kpi.current = val;
    const ratio = kpi.target === 0 ? (val === 0 ? 1 : 0) : val / kpi.target;
    kpi.status = ratio >= 1 ? 'Achieved' : ratio >= 0.75 ? 'On Track' : ratio >= 0.5 ? 'At Risk' : 'Behind';
    kpi.lastUpdated = new Date().toISOString().slice(0, 10);
    logAgentAction(db, actorName, 'CONVERSATIONAL_KPI_UPDATE', 'KPI/Tasks', kpi.employeeName, 'Success', false, `Set ${kpi.kpiMetric} = ${val}`);
    saveDatabase(db);
    return {
      reply: `Updated **${kpi.employeeName}**'s KPI (*${kpi.kpiMetric}*) to \`${val}/${kpi.target} ${kpi.unit}\` (**${kpi.status}**).`,
      actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra', mutated: true }],
      suggestedPrompts: ['Summarize KPI & KRA health', 'Who is at high attrition risk?'],
      mutated: true,
    };
  }

  // 3. Conversational Edit: Update employee workload or status
  const empEditMatch = prompt.match(
    /update\s+([A-Za-z ]+?)(?:'s)?\s+(workload|status)\s+(?:to\s+)?([A-Za-z0-9 %/-]+)/i
  );
  if (empEditMatch) {
    if (!isPrivileged(user)) {
      return {
        reply: 'Permission denied: Employees cannot modify HR directory status or capacity metrics.',
        actions: [],
        suggestedPrompts: ['Give me an executive HR brief'],
        mutated: false,
      };
    }
    const targetName = empEditMatch[1].trim().toLowerCase();
    const field = empEditMatch[2].toLowerCase();
    const rawVal = empEditMatch[3].trim();
    const emp = db.employees.find(
      (e) => e.name.toLowerCase() === targetName || e.name.toLowerCase().startsWith(targetName)
    );
    if (!emp) {
      return {
        reply: `No verified employee found matching **"${empEditMatch[1].trim()}"**.`,
        actions: [{ label: 'Open Departments & Staff', module: 'departments' }],
        suggestedPrompts: [],
        mutated: false,
      };
    }
    if (!confirmAction) {
      return {
        reply: `Confirm update to **${emp.name}**'s **${field}** → \`${rawVal}\`?`,
        actions: [{ label: 'Open Employee Profile', module: 'employee-profile' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Update ${emp.name}'s ${field} to ${rawVal}`,
          command: prompt,
        },
      };
    }
    if (field === 'workload') {
      const num = parseInt(rawVal.replace('%', ''), 10);
      if (!Number.isNaN(num) && num >= 0 && num <= 150) {
        emp.workloadPercent = num;
      }
    } else if (field === 'status') {
      const validStatuses = ['Active', 'Onboarding', 'Notice Period', 'Offboarded', 'Discontinued'] as const;
      const found = validStatuses.find((s) => s.toLowerCase() === rawVal.toLowerCase());
      if (found) emp.status = found;
    }
    logAgentAction(db, actorName, 'CONVERSATIONAL_EMPLOYEE_UPDATE', 'System', emp.name, 'Success', false, `Updated ${field} to ${rawVal}`);
    saveDatabase(db);
    return {
      reply: `Updated **${emp.name}**'s ${field} to \`${field === 'workload' ? `${emp.workloadPercent}%` : emp.status}\`.`,
      actions: [{ label: 'Open Employee Profile', module: 'employee-profile', mutated: true }],
      suggestedPrompts: ['Who is at high attrition risk?', 'Give me an executive HR brief'],
      mutated: true,
    };
  }

  // 4. Action: Create Onboarding Charter via natural language
  const onboardMatch = prompt.match(/(?:create|generate|start)\s+(?:an?\s+)?onboarding\s+charter\s+for\s+([A-Za-z ]+?)(?:\s+as\s+([A-Za-z &/-]+))?$/i);
  if (onboardMatch) {
    if (!isPrivileged(user)) {
      return {
        reply: 'Permission denied: Only HR or Admin can create Onboarding Charters.',
        actions: [],
        suggestedPrompts: ['Check my pending tasks'],
        mutated: false,
      };
    }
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
        suggestedPrompts: ['Show all pending leave requests', 'Check recruitment status for Kamini & Rahul'],
        mutated: false,
      };
    }

    if (!confirmAction) {
      return {
        reply: `Please confirm creating a new Onboarding Charter for **${name}** as **${role}** (Reporting Lead: **Balaji**).`,
        actions: [{ label: 'Open Onboarding & Assets', module: 'onboarding' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Create Onboarding Charter for ${name} as ${role}`,
          command: prompt,
        },
      };
    }

    const newCharter = {
      id: `onb-${Date.now()}`,
      employeeName: name,
      role,
      department: 'Operations Team',
      workMode: 'Remote' as const,
      duration: '6 months',
      compensationModel: 'Pro-Bono (Performance-based growth path)',
      reportingLead: 'Balaji',
      startDate: new Date().toISOString().slice(0, 10),
      status: 'Draft' as const,
      charterMission: `Own core deliverables for ${role} at Relooka with clear single-point accountability.`,
      decisionRights: 'Responsible for day-to-day execution; Escalation: Function Lead & Balaji (HR).',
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
    logAgentAction(db, actorName, 'CREATE_ONBOARDING_CHARTER', 'Onboarding/Offboarding', name, 'Success', false, `Created draft charter for ${role}`);
    saveDatabase(db);
    actions.push({ label: `View ${name}'s Charter`, module: 'onboarding', mutated: true });

    return {
      reply: `Created a new **Onboarding Charter** for **${name}** (${role}) in \`Draft\` status.\n\n- **Reporting Lead:** Balaji\n- **30-Day Goal:** ${newCharter.thirtyDayGoal}`,
      actions,
      suggestedPrompts: ['Who is at high attrition risk?', 'Summarize KPI & KRA health'],
      mutated: true,
    };
  }

  // 5. Action: Award recognition points
  const rewardMatch = prompt.match(/(?:award|give|recognize)\s+([A-Za-z ]+?)\s+(\d+)\s*(?:points|pts)?\s*(?:for\s+(.+))?$/i);
  if (rewardMatch) {
    if (!isPrivileged(user)) {
      return {
        reply: 'Permission denied: Only Admin, HR, or Manager roles can award recognition points.',
        actions: [],
        suggestedPrompts: [],
        mutated: false,
      };
    }
    const empName = rewardMatch[1].trim();
    const pts = Math.min(1000, Math.max(10, Number(rewardMatch[2])));
    const reason = rewardMatch[3]?.trim() || 'Outstanding Pilot Execution';
    db.rewards.unshift({
      id: `rew-${Date.now()}`,
      employeeName: empName,
      title: reason,
      points: pts,
      category: 'Execution',
      awardedBy: actorName,
      date: new Date().toISOString().slice(0, 10),
    });
    logAgentAction(db, actorName, 'AWARD_RECOGNITION', 'Chat', empName, 'Success', false, `+${pts} pts: ${reason}`);
    saveDatabase(db);
    actions.push({ label: 'Open Compensation & Rewards', module: 'compensation', mutated: true });
    return {
      reply: `Awarded **${pts} recognition points** to **${empName}** for *"${reason}"*.`,
      actions,
      suggestedPrompts: ['Show compensation & merch kit status', 'Give me an executive HR brief'],
      mutated: true,
    };
  }

  // 6. Query: Leave Management / Absences / Handovers
  if (q.includes('leave') || q.includes('absent') || q.includes('holiday') || q.includes('return')) {
    const dash = computeLeaveDashboard(db);
    actions.push({ label: 'Open Leave Management', module: 'leave-management' });
    return {
      reply: [
        `### Leave & Availability Summary (${dash.referenceDate})`,
        `- **Final Leave Approver:** ${BALAJI_APPROVER.name} (\`${BALAJI_APPROVER.email}\`)`,
        `- **Pending Approval (${dash.pendingApprovals.length}):** ${dash.pendingApprovals.map((l) => `**${l.employeeName}** (${l.startDate} to ${l.lastDate})`).join(', ') || 'None'}`,
        `- **On Leave Today (${dash.onLeaveToday.length}):** ${dash.onLeaveToday.map((l) => `${l.employeeName} (returns ${l.expectedReturnDate})`).join(', ') || 'None'}`,
        `- **Returning Today (${dash.returningToday.length}):** ${dash.returningToday.map((l) => l.employeeName).join(', ') || 'None'}`,
        `- **Overlapping Absences:** ${dash.overlappingLeaves.length ? dash.overlappingLeaves.map((o) => `${o.department} (${o.dateOverlap})`).join('; ') : 'None'}`,
        `- **Unassigned Handovers:** ${dash.unassignedHandovers.length ? dash.unassignedHandovers.map((h) => `${h.employeeName} (${h.requestCode})`).join(', ') : 'None'}`,
      ].join('\n'),
      actions,
      suggestedPrompts: ['Check overdue work & pending tasks', 'Give me an executive HR brief'],
      mutated: false,
    };
  }

  // 7. Query: Pending / Overdue Tasks & Drive Verification
  if (q.includes('overdue') || q.includes('pending') || q.includes('drive') || q.includes('verif')) {
    const today = new Date().toISOString().slice(0, 10);
    const overdue = db.dailyTasks.filter((t) => t.deadline < today && t.status !== 'GREEN' && t.status !== 'Cancelled');
    const flagged = db.workSubmissions.filter((s) => s.trafficLight === 'RED' || s.trafficLight === 'YELLOW');
    actions.push({ label: 'Open Drive Verification AI', module: 'drive-verifier' });
    actions.push({ label: 'Open AI Daily Tasks', module: 'daily-tasks' });
    return {
      reply: [
        `### Work Verification & Overdue Tasks`,
        `- **Overdue Daily Tasks (${overdue.length}):** ${overdue.map((t) => `**${t.employeeName}**: ${t.title} (due ${t.deadline})`).join('; ') || 'None'}`,
        `- **Carry-Forward Items (${db.pendingCarryForwards.length}):** ${db.pendingCarryForwards.map((p) => `${p.employeeName}: ${p.pendingTask}`).join('; ')}`,
        `- **Flagged Drive Submissions (${flagged.length}):** ${flagged.map((s) => `${s.employeeName} [${s.trafficLight} / ${s.aiVerificationStatus}]: ${s.fileName}`).join('; ') || 'None'}`,
      ].join('\n'),
      actions,
      suggestedPrompts: ['Show leave status', 'Summarize KPI & KRA health'],
      mutated: false,
    };
  }

  // 8. Query: Retention / Attrition Risk / Burnout
  if (q.includes('retention') || q.includes('risk') || q.includes('attrition') || q.includes('burnout') || q.includes('workload')) {
    const highRisk = db.employees.filter((e) => e.retentionRisk === 'High');
    const medRisk = db.employees.filter((e) => e.retentionRisk === 'Medium');
    const overloaded = db.employees.filter((e) => e.workloadPercent >= 95);
    const avgPulse = (
      db.employees.reduce((acc, e) => acc + e.pulseScore, 0) / Math.max(1, db.employees.length)
    ).toFixed(1);

    actions.push({ label: 'Open Retention Metrics', module: 'retention' });
    actions.push({ label: 'Open Employee Relations', module: 'relations-succession' });

    return {
      reply: [
        `### Retention & Workload Risk Brief`,
        `- **Average Team Pulse:** \`${avgPulse}/10\` across ${db.employees.length} team members`,
        `- **High Attrition Risk (${highRisk.length}):** ${highRisk.map((e) => `**${e.name}** (${e.role} — Pulse ${e.pulseScore}/10, Workload ${e.workloadPercent}%)`).join('; ') || 'None'}`,
        `- **Medium Risk (${medRisk.length}):** ${medRisk.map((e) => `${e.name} (${e.workloadPercent}% load)`).join(', ') || 'None'}`,
        `- **Over-Capacity (>=95% load):** ${overloaded.map((e) => `${e.name} (${e.workloadPercent}%)`).join(', ') || 'None'}`,
      ].join('\n'),
      actions,
      suggestedPrompts: ['Show recruitment pipeline for Kamini & Rahul', 'Check succession gaps'],
      mutated: false,
    };
  }

  // 9. Query: Recruitment / Kamini / Rahul / Hiring / JD
  if (q.includes('recruit') || q.includes('hiring') || q.includes('candidate') || q.includes('kamini') || q.includes('rahul') || q.includes('interview') || q.includes('jd')) {
    actions.push({ label: 'Open Recruitment Checklist', module: 'recruitment' });
    const candSummary = db.candidates
      .map((c) => `- **${c.candidateName}** — *${c.roleApplied}* | Stage: \`${c.stage}\` | Score: **${c.score}/100**`)
      .join('\n');
    const jdSummary = db.jobDescriptions
      .map((j) => `- **${j.title}** (${j.workMode}, ${j.compensation}) — \`${j.status}\``)
      .join('\n');
    return {
      reply: `### Recruitment & Selection Pipeline (${db.candidates.length} Candidates)\n${candSummary}\n\n### Active Job Descriptions (${db.jobDescriptions.length})\n${jdSummary}`,
      actions,
      suggestedPrompts: ['Show leave status', 'Summarize KPI & KRA health'],
      mutated: false,
    };
  }

  // 9b. Query: Daily Deliverables & Help Requests
  if (
    q.includes('deliverable') ||
    q.includes('daily report') ||
    q.includes('daily entry') ||
    q.includes('help request') ||
    q.includes('research entry')
  ) {
    const allReports = db.dailyDeliverables || [];
    const visibleReports = isPrivileged(user)
      ? allReports
      : allReports.filter((r) => r.employeeId === user?.employeeId);
    const submitted = visibleReports.filter((r) => r.status === 'Submitted' || r.status === 'Under Review');
    const returned = visibleReports.filter(
      (r) => r.status === 'Returned for Revision' || r.status === 'Additional Info Requested'
    );
    const approved = visibleReports.filter((r) => r.status === 'Approved');
    const openHelp = (db.deliverableHelpRequests || []).filter(
      (h) =>
        h.status !== 'Resolved' &&
        (isPrivileged(user) || h.requesterId === user?.employeeId || h.recipientId === user?.employeeId)
    );
    actions.push({ label: 'Open Daily Deliverables', module: 'daily-deliverables' });
    return {
      reply: [
        `### Daily Deliverables & Help Requests (${visibleReports.length} Visible Reports)`,
        `- **Awaiting Manager Review:** ${submitted.length} (${submitted.map((r) => `${r.employeeName}: ${r.submissionCode}`).join(', ') || 'None'})`,
        `- **Returned / Info Requested:** ${returned.length} (${returned.map((r) => `${r.employeeName}: ${r.submissionCode}`).join(', ') || 'None'})`,
        `- **Approved:** ${approved.length}`,
        `- **Outstanding Help Requests (${openHelp.length}):** ${
          openHelp
            .map((h) => `**${h.requesterName}** → **${h.recipientName}** (Due ${h.requiredDeadline || 'ASAP'}): ${h.assistanceRequired}`)
            .join('; ') || 'None'
        }`,
      ].join('\n'),
      actions,
      suggestedPrompts: ['Show leave status', 'Summarize KPI & KRA health', 'Check overdue work & pending tasks'],
      mutated: false,
    };
  }

  // 10. Query: KPI & KRA
  if (q.includes('kpi') || q.includes('kra') || q.includes('target') || q.includes('metric')) {
    actions.push({ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' });
    const atRisk = db.kpis.filter((k) => k.status === 'At Risk' || k.status === 'Behind');
    const achieved = db.kpis.filter((k) => k.status === 'Achieved');
    return {
      reply: `### KPI & KRA Health (${db.kpis.length} Tracked)\n- **Achieved:** ${achieved.length}\n- **On Track:** ${db.kpis.filter((k) => k.status === 'On Track').length}\n- **At Risk / Behind (${atRisk.length}):**\n${atRisk.map((k) => `  - **${k.employeeName}** — *${k.kpiMetric}*: \`${k.current}/${k.target} ${k.unit}\` (${k.status})`).join('\n')}`,
      actions,
      suggestedPrompts: ['Who is at high attrition risk?', 'Summarize performance appraisals'],
      mutated: false,
    };
  }

  // 11. Query: Performance & Appraisals
  if (q.includes('performance') || q.includes('appraisal') || q.includes('review') || q.includes('rating') || q.includes('9-box')) {
    actions.push({ label: 'Open Performance & Reviews', module: 'performance' });
    const avgMgr = (
      db.appraisals.reduce((a, b) => a + b.managerRating, 0) / Math.max(1, db.appraisals.length)
    ).toFixed(2);
    return {
      reply: `### Performance & 9-Box Appraisal Brief\n- **Average Manager Rating:** \`${avgMgr}/4.0\`\n- **Weekly Deliverables Tracked:** ${db.weeklyDeliverables.length} milestones from \`Relooka - KPI.xlsx\`\n${db.appraisals.map((a) => `- **${a.employeeName}**: Mgr \`${a.managerRating}/4\`, Reliability \`${a.commitmentReliability}%\`, Path: **${a.growthPath}**`).join('\n')}`,
      actions,
      suggestedPrompts: ['Check overdue work', 'Check retention risk'],
      mutated: false,
    };
  }

  // 12. Query: Succession & Relations
  if (q.includes('succession') || q.includes('relation') || q.includes('1:1') || q.includes('backup')) {
    actions.push({ label: 'Open Relations & Succession', module: 'relations-succession' });
    const critical = db.successionPlans.filter((s) => s.riskLevel === 'Critical');
    return {
      reply: `### Employee Relations & Succession Planning\n- **Critical Succession Risks (${critical.length}):**\n${critical.map((c) => `  - **${c.functionName}** (Owner: ${c.criticalOwner}) → Successor: *${c.primarySuccessor}* (\`${c.readiness}\`)`).join('\n')}`,
      actions,
      suggestedPrompts: ['Show offboarding checklist', 'Give me an executive HR brief'],
      mutated: false,
    };
  }

  // 13. Query: Offboarding
  if (q.includes('offboard') || q.includes('exit')) {
    actions.push({ label: 'Open Offboarding Checklist', module: 'offboarding' });
    return {
      reply: `### Offboarding Checklist (${db.offboardings.length})\n${db.offboardings.map((o) => `- **${o.employeeName}** (${o.role}) — LWD: ${o.lastWorkingDay} | Status: \`${o.status}\` | Clearance Issued: \`${o.approvals?.clearanceIssued ? 'Yes' : 'Pending'}\``).join('\n')}`,
      actions,
      suggestedPrompts: ['Give me an executive HR brief'],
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
        pendingLeaves: db.leaveRequests.filter((l) => l.status === 'Pending Approval').length,
        kpisAtRisk: db.kpis.filter((k) => k.status !== 'On Track' && k.status !== 'Achieved').map((k) => ({ name: k.employeeName, kpi: k.kpiMetric, current: k.current, target: k.target })),
      };
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${effectiveKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.3,
          messages: [
            { role: 'system', content: `You are Relooka's Executive HR AI Agent. Final leave approver & daily management recipient is Balaji (gnanabalaji1195@gmail.com). Context:\n${JSON.stringify(compactContext)}` },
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
            suggestedPrompts: ['Show leave status', 'Summarize KPI & KRA health'],
            mutated: false,
          };
        }
      }
    } catch {
      // Fallback to built-in brief
    }
  }

  // Default: Executive HR Brief
  const avgPulse = (
    db.employees.reduce((s, e) => s + e.pulseScore, 0) / Math.max(1, db.employees.length)
  ).toFixed(1);
  const kpiOnTrack = db.kpis.filter((k) => k.status === 'On Track' || k.status === 'Achieved').length;
  const leaveDash = computeLeaveDashboard(db);

  actions.push({ label: 'View Executive Overview', module: 'overview' });
  actions.push({ label: 'Open Leave Management', module: 'leave-management' });

  return {
    reply: [
      `### Relooka HR AI Agent — Operations Brief`,
      `- **Verified Workforce:** ${db.employees.length} members (all emails verified from Google Sheets) | Avg Pulse: \`${avgPulse}/10\``,
      `- **Leave Authority:** **Balaji** (\`gnanabalaji1195@gmail.com\`) | Pending Approvals: \`${leaveDash.pendingApprovals.length}\` | On Leave Today: \`${leaveDash.onLeaveToday.length}\``,
      `- **KPI & KRA Health:** ${formatPct(kpiOnTrack, db.kpis.length)}% on track (${kpiOnTrack}/${db.kpis.length})`,
      `- **Weekly Deliverables:** ${db.weeklyDeliverables.length} milestones synced from \`Relooka - KPI.xlsx\``,
      `\n*Conversational commands I support (with confirmation):*`,
      `- \`"Assign task to Amrit: Finalize partner SLA by 2026-12-06"\``,
      `- \`"Update Arnav KPI to 15"\``,
      `- \`"Show leave status"\` or \`"Check overdue work"\``,
    ].join('\n'),
    actions,
    suggestedPrompts: [
      'Show leave status',
      'Check overdue work & pending tasks',
      'Who is at high attrition risk?',
      'Summarize KPI & KRA health',
    ],
    mutated: false,
  };
}
