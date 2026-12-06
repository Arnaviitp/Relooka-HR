import type { AgentAction, AuthUser, Employee, HrDatabase } from '../shared/types.js';
import { saveDatabase } from './store.js';
import {
  BALAJI_APPROVER,
  computeLeaveDashboard,
  createLeaveRequest,
  decideLeaveApproval,
  isBalajiApprover,
} from './leaveService.js';
import { getTodayKolkataDate } from './dailyDeliverablesService.js';

export interface AgentHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AgentRunOptions {
  history?: AgentHistoryTurn[];
  activeModule?: string;
}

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

function addDaysIso(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function parseFlexibleDate(raw: string | undefined, todayIso: string): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'today') return todayIso;
  if (cleaned === 'tomorrow') return addDaysIso(todayIso, 1);
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    const parsed = new Date(`${cleaned}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? null : cleaned;
  }
  const dmy = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return null;
}

interface EmployeeResolution {
  employee: Employee | null;
  ambiguous: Employee[];
}

function resolveEmployee(
  db: HrDatabase,
  rawQuery: string,
  user?: AuthUser | null,
  history: AgentHistoryTurn[] = []
): EmployeeResolution {
  const cleaned = rawQuery
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/'s$/i, '')
    .trim()
    .toLowerCase();

  if (!cleaned) return { employee: null, ambiguous: [] };

  if (['me', 'myself', 'my'].includes(cleaned) && user?.employeeId) {
    const self = db.employees.find((e) => e.id === user.employeeId) || null;
    return { employee: self, ambiguous: [] };
  }

  if (['him', 'her', 'them', 'this person', 'that person', 'that employee'].includes(cleaned)) {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const content = history[i].content;
      const lower = content.toLowerCase();
      // Prefer subject in markdown heading (e.g., "### Employee Dossier — Arnav Anand")
      const headingMatch = content.match(/^###\s+[^\n]*?[—-]\s+([A-Za-z ]+?)(?:\s*\(|$)/m);
      if (headingMatch) {
        const headingEmp = db.employees.find(
          (e) => e.name.toLowerCase() === headingMatch[1].trim().toLowerCase()
        );
        if (headingEmp) return { employee: headingEmp, ambiguous: [] };
      }
      // Otherwise pick the employee mentioned earliest in the message (subject before manager/handover)
      let earliestEmp: Employee | null = null;
      let earliestIdx = Infinity;
      for (const e of db.employees) {
        const fullIdx = lower.indexOf(e.name.toLowerCase());
        const firstIdx = lower.indexOf(e.name.split(' ')[0].toLowerCase());
        const idx = fullIdx >= 0 ? fullIdx : firstIdx;
        if (idx >= 0 && idx < earliestIdx) {
          earliestIdx = idx;
          earliestEmp = e;
        }
      }
      if (earliestEmp) return { employee: earliestEmp, ambiguous: [] };
    }
  }

  const exact = db.employees.find(
    (e) =>
      e.name.toLowerCase() === cleaned ||
      e.email.toLowerCase() === cleaned ||
      e.employeeCode.toLowerCase() === cleaned
  );
  if (exact) return { employee: exact, ambiguous: [] };

  const starts = db.employees.filter((e) => e.name.toLowerCase().startsWith(cleaned));
  if (starts.length === 1) return { employee: starts[0], ambiguous: [] };
  if (starts.length > 1) return { employee: null, ambiguous: starts };

  const tokenMatches = db.employees.filter((e) =>
    e.name
      .toLowerCase()
      .split(/\s+/)
      .some((part) => part === cleaned || part.startsWith(cleaned))
  );
  if (tokenMatches.length === 1) return { employee: tokenMatches[0], ambiguous: [] };
  if (tokenMatches.length > 1) return { employee: null, ambiguous: tokenMatches };

  return { employee: null, ambiguous: [] };
}

function findEmployeeMentionedInPrompt(
  db: HrDatabase,
  prompt: string,
  user?: AuthUser | null,
  history: AgentHistoryTurn[] = []
): Employee | null {
  const lower = prompt.toLowerCase();

  // Exact full name match first
  const fullMatch = db.employees.find((e) => lower.includes(e.name.toLowerCase()));
  if (fullMatch) return fullMatch;

  // Word-boundary first-name / unique token match
  for (const emp of db.employees) {
    const tokens = emp.name.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    for (const token of tokens) {
      const re = new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s)?\\b`, 'i');
      if (re.test(lower)) {
        return emp;
      }
    }
  }

  // Pronoun fallback from recent conversation
  if (/\b(his|her|him|their|them)\b/i.test(lower)) {
    const { employee } = resolveEmployee(db, 'them', user, history);
    if (employee) return employee;
  }

  return null;
}

function getDefaultSuggestions(user?: AuthUser | null): string[] {
  if (isBalajiApprover(user)) {
    return [
      'Show leave status',
      'Check overdue work & pending tasks',
      'Show daily deliverables & help requests',
      'Show compensation & merch kit status',
    ];
  }
  if (isPrivileged(user)) {
    return [
      'Give me an executive HR brief',
      'Check overdue work & pending tasks',
      'Who is at high attrition risk?',
      'Summarize KPI & KRA health',
    ];
  }
  return [
    'Check my pending tasks',
    'Show my leave status',
    'Show my daily deliverables',
    'What can you do?',
  ];
}

function buildRoleScopedContext(db: HrDatabase, user?: AuthUser | null) {
  const today = getTodayKolkataDate();
  const leaveDash = computeLeaveDashboard(db, today);

  if (isPrivileged(user)) {
    return {
      viewer: { name: user?.name, role: user?.role, isBalajiApprover: isBalajiApprover(user) },
      todayKolkata: today,
      org: { name: db.organization.name, officialEmail: db.organization.officialEmail },
      headcount: db.employees.length,
      leaves: {
        pendingCount: leaveDash.pendingApprovals.length,
        pending: leaveDash.pendingApprovals.map((l) => ({
          code: l.requestCode,
          name: l.employeeName,
          dates: `${l.startDate} to ${l.lastDate}`,
        })),
        onLeaveToday: leaveDash.onLeaveToday.map((l) => l.employeeName),
      },
      overdueTasksCount: db.dailyTasks.filter(
        (t) => t.deadline < today && t.status !== 'GREEN' && t.status !== 'Cancelled'
      ).length,
      deliverablesAwaitingReview: (db.dailyDeliverables || []).filter(
        (r) => r.status === 'Submitted' || r.status === 'Under Review'
      ).length,
      openHelpRequests: (db.deliverableHelpRequests || []).filter((h) => h.status !== 'Resolved').length,
      kpisAtRisk: db.kpis
        .filter((k) => k.status !== 'On Track' && k.status !== 'Achieved')
        .map((k) => ({ name: k.employeeName, kpi: k.kpiMetric, current: k.current, target: k.target })),
      employees: db.employees.map((e) => ({
        name: e.name,
        role: e.role,
        department: e.department,
        workloadPercent: e.workloadPercent,
        pulseScore: e.pulseScore,
        retentionRisk: e.retentionRisk,
      })),
    };
  }

  const empId = user?.employeeId;
  return {
    viewer: { name: user?.name, role: user?.role || 'Employee', employeeId: empId },
    todayKolkata: today,
    org: { name: db.organization.name, officialEmail: db.organization.officialEmail },
    directory: db.employees.map((e) => ({ name: e.name, role: e.role, department: e.department })),
    myTasks: db.dailyTasks
      .filter((t) => t.employeeId === empId && t.status !== 'Cancelled')
      .map((t) => ({ code: t.taskCode, title: t.title, deadline: t.deadline, status: t.status })),
    myLeaves: db.leaveRequests
      .filter((l) => l.employeeId === empId)
      .map((l) => ({ code: l.requestCode, dates: `${l.startDate} to ${l.lastDate}`, status: l.status })),
    myKpis: db.kpis
      .filter((k) => k.employeeId === empId)
      .map((k) => ({ metric: k.kpiMetric, current: k.current, target: k.target, status: k.status })),
    onLeaveTodayCount: leaveDash.onLeaveToday.length,
  };
}

function inferModuleActions(queryLower: string): AgentAction[] {
  const actions: AgentAction[] = [];
  if (queryLower.includes('leave') || queryLower.includes('absent')) {
    actions.push({ label: 'Open Leave Management', module: 'leave-management' });
  }
  if (queryLower.includes('deliverable') || queryLower.includes('help')) {
    actions.push({ label: 'Open Daily Deliverables', module: 'daily-deliverables' });
  }
  if (queryLower.includes('task')) {
    actions.push({ label: 'Open AI Daily Tasks', module: 'daily-tasks' });
  }
  if (queryLower.includes('kpi') || queryLower.includes('kra')) {
    actions.push({ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' });
  }
  if (queryLower.includes('drive')) {
    actions.push({ label: 'Open Drive Verification AI', module: 'drive-verifier' });
  }
  if (queryLower.includes('sheet')) {
    actions.push({ label: 'Open Google Sheets Sync', module: 'sheets-sync' });
  }
  if (actions.length === 0) {
    actions.push({ label: 'View Executive Overview', module: 'overview' });
  }
  return actions;
}

function buildEmployeeDossier(
  emp: Employee,
  db: HrDatabase,
  user?: AuthUser | null,
  today = getTodayKolkataDate()
): AgentResponsePayload {
  const privileged = isPrivileged(user) || user?.employeeId === emp.id;
  const actions: AgentAction[] = [
    { label: 'Open Employee Profiles', module: 'employee-profile' },
  ];

  const myTasks = db.dailyTasks.filter((t) => t.employeeId === emp.id && t.status !== 'Cancelled');
  const openTasks = myTasks.filter((t) => t.status !== 'GREEN');
  const overdueTasks = openTasks.filter((t) => t.deadline < today);
  const myKpis = db.kpis.filter((k) => k.employeeId === emp.id);
  const myLeaves = db.leaveRequests.filter((l) => l.employeeId === emp.id);
  const activeLeave = myLeaves.find(
    (l) => (l.status === 'Approved' || l.status === 'On Leave') && l.startDate <= today && l.lastDate >= today
  );

  if (!privileged) {
    return {
      reply: [
        `### Employee Directory Profile — ${emp.name}`,
        `- **Role & Department:** ${emp.role} (${emp.department})`,
        `- **Verified Email:** \`${emp.email}\``,
        `- **Work Mode:** ${emp.workMode} | **Manager:** ${emp.manager}`,
        `- **Status:** \`${emp.status}\`${activeLeave ? ` (On approved leave through ${activeLeave.lastDate})` : ''}`,
        `- **Accountability:** ${emp.accountability}`,
      ].join('\n'),
      actions,
      suggestedPrompts: getDefaultSuggestions(user),
      mutated: false,
    };
  }

  actions.push({ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' });
  const totalRewards = db.rewards
    .filter((r) => r.employeeName.toLowerCase() === emp.name.toLowerCase())
    .reduce((sum, r) => sum + r.points, 0);
  const deliverables = (db.dailyDeliverables || []).filter((d) => d.employeeId === emp.id);
  const openHelp = (db.deliverableHelpRequests || []).filter(
    (h) => h.status !== 'Resolved' && (h.requesterId === emp.id || h.recipientId === emp.id)
  );

  return {
    reply: [
      `### Employee Dossier — ${emp.name} (\`${emp.employeeCode}\`)`,
      `- **Role & Dept:** ${emp.role} • ${emp.department} (${emp.engagementType}, ${emp.workMode})`,
      `- **Verified Email:** \`${emp.email}\` | **Manager:** ${emp.manager}`,
      `- **Capacity & Pulse:** Workload \`${emp.workloadPercent}%\` | Pulse \`${emp.pulseScore}/10\` | Retention Risk: **${emp.retentionRisk}**`,
      `- **Tasks:** ${openTasks.length} open (${overdueTasks.length} overdue) across ${myTasks.length} total`,
      `- **KPIs (${myKpis.length}):** ${myKpis.map((k) => `*${k.kpiMetric}*: \`${k.current}/${k.target} ${k.unit}\` (**${k.status}**)`).join('; ') || 'None tracked'}`,
      `- **Daily Deliverables:** ${deliverables.length} logged | Open Help Requests: ${openHelp.length}`,
      `- **Leave Status:** ${activeLeave ? `On Leave (${activeLeave.startDate} to ${activeLeave.lastDate})` : `${myLeaves.filter((l) => l.status === 'Pending Approval').length} pending approval`}`,
      `- **Recognition Points:** ${totalRewards} pts`,
    ].join('\n'),
    actions,
    suggestedPrompts: [
      `Assign task to ${emp.name.split(' ')[0]}: Weekly sync prep by ${addDaysIso(today, 2)}`,
      `Show ${emp.name.split(' ')[0]}'s leaves`,
      'Give me an executive HR brief',
    ],
    mutated: false,
  };
}

export async function runHrAgent(
  prompt: string,
  db: HrDatabase,
  apiKey?: string,
  user?: AuthUser | null,
  confirmAction = false,
  options: AgentRunOptions = {}
): Promise<AgentResponsePayload> {
  const trimmed = prompt.trim();
  const q = trimmed.toLowerCase();
  const actions: AgentAction[] = [];
  const actorName = user?.name || 'Authorized User';
  const today = getTodayKolkataDate();
  const history = options.history || [];
  const privileged = isPrivileged(user);

  // =========================================================================
  // 1. CONVERSATIONAL MUTATIONS (Confirmation-Gated & Role-Enforced)
  // =========================================================================

  // 1a. Assign a daily task
  const assignTaskMatch = trimmed.match(
    /(?:assign|add|create)\s+(?:a\s+)?task\s+(?:to|for)\s+([A-Za-z0-9 ._'-]+?)\s*(?::|-|—)\s*(.+?)(?:\s+by\s+(\S+))?$/i
  );
  if (assignTaskMatch) {
    if (!privileged) {
      return {
        reply: 'Permission denied: Only Admin, HR, or Manager roles can assign tasks to team members.',
        actions: [],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    const { employee: emp, ambiguous } = resolveEmployee(db, assignTaskMatch[1], user, history);
    if (ambiguous.length > 0) {
      return {
        reply: `Multiple team members matched **"${assignTaskMatch[1].trim()}"**: ${ambiguous.map((e) => `**${e.name}**`).join(', ')}. Please specify the full name.`,
        actions: [{ label: 'Open Departments & Staff', module: 'departments' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    if (!emp) {
      return {
        reply: `Could not find verified employee matching **"${assignTaskMatch[1].trim()}"**.`,
        actions: [{ label: 'Open Departments & Staff', module: 'departments' }],
        suggestedPrompts: ['List team directory', 'Give me an executive HR brief'],
        mutated: false,
      };
    }
    const title = assignTaskMatch[2].trim();
    const rawDeadline = assignTaskMatch[3];
    const deadline = rawDeadline ? parseFlexibleDate(rawDeadline, today) : today;
    if (!deadline) {
      return {
        reply: `Invalid deadline **"${rawDeadline}"**. Use \`YYYY-MM-DD\`, \`today\`, or \`tomorrow\`.`,
        actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks' }],
        suggestedPrompts: [],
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
          command: trimmed,
        },
      };
    }
    db.dailyTasks.unshift({
      id: `dt-${Date.now()}`,
      taskCode: `TSK-${deadline.replace(/-/g, '')}-${db.dailyTasks.length + 1}`,
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department,
      date: today,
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
    logAgentAction(db, actorName, 'CONVERSATIONAL_TASK_ASSIGN', 'KPI/Tasks', emp.name, 'Success', false, `${title} (due ${deadline})`);
    saveDatabase(db);
    return {
      reply: `Assigned task **"${title}"** to **${emp.name}** (Due: \`${deadline}\`).`,
      actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks', mutated: true }],
      suggestedPrompts: ['Check overdue work', 'Summarize KPI & KRA health'],
      mutated: true,
    };
  }

  // 1b. Update daily task status
  const taskStatusMatch = trimmed.match(
    /(?:mark|set|update)\s+task\s+['"]?(.+?)['"]?\s+(?:as|to)\s+(submitted|green|yellow|red|cancelled|completed|done)$/i
  );
  if (taskStatusMatch) {
    const queryTask = taskStatusMatch[1].trim().toLowerCase();
    const rawTargetStatus = taskStatusMatch[2].toLowerCase();
    const mappedStatus: HrDatabase['dailyTasks'][number]['status'] =
      rawTargetStatus === 'completed' || rawTargetStatus === 'done'
        ? privileged
          ? 'GREEN'
          : 'Submitted'
        : rawTargetStatus === 'submitted'
        ? 'Submitted'
        : rawTargetStatus === 'cancelled'
        ? 'Cancelled'
        : (rawTargetStatus.toUpperCase() as 'GREEN' | 'YELLOW' | 'RED');

    if (!privileged && mappedStatus !== 'Submitted') {
      return {
        reply: 'Permission denied: Employees can only mark their own tasks as `Submitted`. Manager verification (`GREEN`/`YELLOW`/`RED`) requires HR/Manager.',
        actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }

    const pool = privileged
      ? db.dailyTasks
      : db.dailyTasks.filter((t) => t.employeeId === user?.employeeId);
    const task = pool.find(
      (t) =>
        (t.taskCode && t.taskCode.toLowerCase() === queryTask) ||
        t.id.toLowerCase() === queryTask ||
        t.title.toLowerCase().includes(queryTask)
    );
    if (!task) {
      return {
        reply: `No accessible task matched **"${taskStatusMatch[1].trim()}"**.`,
        actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    if (!confirmAction) {
      return {
        reply: `Confirm updating task **${task.title}** (${task.employeeName}) from \`${task.status}\` → \`${mappedStatus}\`?`,
        actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Update task "${task.title}" status to ${mappedStatus}`,
          command: trimmed,
        },
      };
    }
    task.status = mappedStatus;
    logAgentAction(db, actorName, 'CONVERSATIONAL_TASK_STATUS', 'KPI/Tasks', task.employeeName, 'Success', false, `${task.title} -> ${mappedStatus}`);
    saveDatabase(db);
    return {
      reply: `Updated task **${task.title}** (${task.employeeName}) to \`${mappedStatus}\`.`,
      actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks', mutated: true }],
      suggestedPrompts: getDefaultSuggestions(user),
      mutated: true,
    };
  }

  // 1c. Update KPI current value (with disambiguation if employee has multiple KPIs)
  const kpiUpdateMatch = trimmed.match(
    /update\s+([A-Za-z0-9 ._'-]+?)(?:'s)?\s+kpi(?:\s+(?:for\s+)?['"]?([^'"]+?)['"]?)?\s+to\s+(\d+(?:\.\d+)?)/i
  );
  if (kpiUpdateMatch) {
    if (!privileged) {
      return {
        reply: 'Permission denied: Only Admin, HR, or Manager roles can update official KPI values.',
        actions: [],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    const { employee: emp } = resolveEmployee(db, kpiUpdateMatch[1], user, history);
    const metricHint = kpiUpdateMatch[2]?.trim().toLowerCase();
    const val = Number(kpiUpdateMatch[3]);
    const empKpis = emp
      ? db.kpis.filter((k) => k.employeeId === emp.id || k.employeeName.toLowerCase() === emp.name.toLowerCase())
      : db.kpis.filter((k) => k.employeeName.toLowerCase().startsWith(kpiUpdateMatch[1].trim().toLowerCase()));

    if (empKpis.length === 0) {
      return {
        reply: `No KPI scorecard found matching **"${kpiUpdateMatch[1].trim()}"**.`,
        actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' }],
        suggestedPrompts: ['Summarize KPI & KRA health'],
        mutated: false,
      };
    }

    let kpi = empKpis[0];
    if (metricHint) {
      const matched = empKpis.find((k) => k.kpiMetric.toLowerCase().includes(metricHint));
      if (!matched) {
        return {
          reply: `No KPI metric matching **"${kpiUpdateMatch[2]}"** for **${empKpis[0].employeeName}**. Available KPIs:\n${empKpis.map((k) => `- **${k.kpiMetric}** (\`${k.current}/${k.target} ${k.unit}\`)`).join('\n')}`,
          actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' }],
          suggestedPrompts: empKpis.map((k) => `Update ${k.employeeName.split(' ')[0]}'s KPI "${k.kpiMetric}" to ${val}`),
          mutated: false,
        };
      }
      kpi = matched;
    }

    if (!confirmAction) {
      const otherNote =
        !metricHint && empKpis.length > 1
          ? `\n\n*Note: ${kpi.employeeName} has ${empKpis.length} KPIs; specify metric name to target another (e.g. \`Update ${kpi.employeeName.split(' ')[0]}'s KPI "${empKpis[1].kpiMetric}" to ${val}\`).*`
          : '';
      return {
        reply: `Please confirm KPI update:\n- **Employee:** ${kpi.employeeName}\n- **KPI:** ${kpi.kpiMetric}\n- **Change:** \`${kpi.current}\` → \`${val} ${kpi.unit}\` (Target: ${kpi.target})${otherNote}`,
        actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Update ${kpi.employeeName}'s KPI (${kpi.kpiMetric}) from ${kpi.current} to ${val}`,
          command: trimmed,
        },
      };
    }
    kpi.current = val;
    const ratio = kpi.target === 0 ? (val === 0 ? 1 : 0) : val / kpi.target;
    kpi.status = ratio >= 1 ? 'Achieved' : ratio >= 0.75 ? 'On Track' : ratio >= 0.5 ? 'At Risk' : 'Behind';
    kpi.lastUpdated = today;
    logAgentAction(db, actorName, 'CONVERSATIONAL_KPI_UPDATE', 'KPI/Tasks', kpi.employeeName, 'Success', false, `Set ${kpi.kpiMetric} = ${val}`);
    saveDatabase(db);
    return {
      reply: `Updated **${kpi.employeeName}**'s KPI (*${kpi.kpiMetric}*) to \`${val}/${kpi.target} ${kpi.unit}\` (**${kpi.status}**).`,
      actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra', mutated: true }],
      suggestedPrompts: ['Summarize KPI & KRA health', 'Who is at high attrition risk?'],
      mutated: true,
    };
  }

  // 1d. Update employee workload or status (strict validation before confirmation)
  const empEditMatch = trimmed.match(
    /update\s+([A-Za-z0-9 ._'-]+?)(?:'s)?\s+(workload|status)\s+(?:to\s+)?([A-Za-z0-9 %/-]+)$/i
  );
  if (empEditMatch) {
    if (!privileged) {
      return {
        reply: 'Permission denied: Employees cannot modify HR directory status or capacity metrics.',
        actions: [],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    const { employee: emp, ambiguous } = resolveEmployee(db, empEditMatch[1], user, history);
    if (ambiguous.length > 0) {
      return {
        reply: `Multiple employees matched **"${empEditMatch[1].trim()}"**: ${ambiguous.map((e) => `**${e.name}**`).join(', ')}.`,
        actions: [{ label: 'Open Departments & Staff', module: 'departments' }],
        suggestedPrompts: [],
        mutated: false,
      };
    }
    if (!emp) {
      return {
        reply: `No verified employee found matching **"${empEditMatch[1].trim()}"**.`,
        actions: [{ label: 'Open Departments & Staff', module: 'departments' }],
        suggestedPrompts: [],
        mutated: false,
      };
    }

    const field = empEditMatch[2].toLowerCase();
    const rawVal = empEditMatch[3].trim();
    const validStatuses = ['Active', 'Onboarding', 'Notice Period', 'Offboarded', 'Discontinued'] as const;

    if (field === 'workload') {
      const num = parseInt(rawVal.replace('%', ''), 10);
      if (Number.isNaN(num) || num < 0 || num > 150) {
        return {
          reply: `Invalid workload value **"${rawVal}"**. Please provide a percentage between \`0%\` and \`150%\`.`,
          actions: [{ label: 'Open Employee Profile', module: 'employee-profile' }],
          suggestedPrompts: [],
          mutated: false,
        };
      }
      if (!confirmAction) {
        return {
          reply: `Confirm update to **${emp.name}**'s **workload**: \`${emp.workloadPercent}%\` → \`${num}%\`?`,
          actions: [{ label: 'Open Employee Profile', module: 'employee-profile' }],
          suggestedPrompts: [],
          mutated: false,
          pendingConfirmation: {
            id: `conf-${Date.now()}`,
            summary: `Update ${emp.name}'s workload from ${emp.workloadPercent}% to ${num}%`,
            command: trimmed,
          },
        };
      }
      emp.workloadPercent = num;
    } else {
      const found = validStatuses.find((s) => s.toLowerCase() === rawVal.toLowerCase());
      if (!found) {
        return {
          reply: `Invalid status **"${rawVal}"**. Valid statuses are: ${validStatuses.map((s) => `\`${s}\``).join(', ')}.`,
          actions: [{ label: 'Open Employee Profile', module: 'employee-profile' }],
          suggestedPrompts: [],
          mutated: false,
        };
      }
      if (!confirmAction) {
        return {
          reply: `Confirm update to **${emp.name}**'s **status**: \`${emp.status}\` → \`${found}\`?`,
          actions: [{ label: 'Open Employee Profile', module: 'employee-profile' }],
          suggestedPrompts: [],
          mutated: false,
          pendingConfirmation: {
            id: `conf-${Date.now()}`,
            summary: `Update ${emp.name}'s status from ${emp.status} to ${found}`,
            command: trimmed,
          },
        };
      }
      emp.status = found;
    }

    logAgentAction(
      db,
      actorName,
      'CONVERSATIONAL_EMPLOYEE_UPDATE',
      'System',
      emp.name,
      'Success',
      false,
      `Updated ${field} to ${field === 'workload' ? `${emp.workloadPercent}%` : emp.status}`
    );
    saveDatabase(db);
    return {
      reply: `Updated **${emp.name}**'s ${field} to \`${field === 'workload' ? `${emp.workloadPercent}%` : emp.status}\`.`,
      actions: [{ label: 'Open Employee Profile', module: 'employee-profile', mutated: true }],
      suggestedPrompts: ['Who is at high attrition risk?', 'Give me an executive HR brief'],
      mutated: true,
    };
  }

  // 1e. Create Onboarding Charter
  const onboardMatch = trimmed.match(
    /(?:create|generate|start)\s+(?:an?\s+)?onboarding\s+charter\s+for\s+([A-Za-z ]+?)(?:\s+as\s+([A-Za-z &/-]+?))?(?:\s+in\s+([A-Za-z &/-]+))?$/i
  );
  if (onboardMatch) {
    if (!privileged) {
      return {
        reply: 'Permission denied: Only HR or Admin can create Onboarding Charters.',
        actions: [],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    const name = onboardMatch[1].trim();
    const role = onboardMatch[2]?.trim() || 'Team Contributor';
    const dept = onboardMatch[3]?.trim() || 'Operations Team';
    const existing = db.onboardingCharters.find(
      (c) => c.employeeName.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      actions.push({ label: `Open ${existing.employeeName}'s Charter`, module: 'onboarding' });
      return {
        reply: `**${existing.employeeName}** already has an Onboarding Charter (**${existing.role}**, status: \`${existing.status}\`).\n\n- **Lead:** ${existing.reportingLead}\n- **30-Day Goal:** ${existing.thirtyDayGoal}\n- **Checklist:** ${existing.checklist.filter((i) => i.done).length}/${existing.checklist.length} completed.`,
        actions,
        suggestedPrompts: ['Show onboarding & asset status', 'Show leave status'],
        mutated: false,
      };
    }

    if (!confirmAction) {
      return {
        reply: `Please confirm creating a new Onboarding Charter for **${name}** as **${role}** in **${dept}** (Reporting Lead: **Balaji**).`,
        actions: [{ label: 'Open Onboarding & Assets', module: 'onboarding' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Create Onboarding Charter for ${name} as ${role}`,
          command: trimmed,
        },
      };
    }

    const newCharter = {
      id: `onb-${Date.now()}`,
      employeeName: name,
      role,
      department: dept,
      workMode: 'Remote' as const,
      duration: '6 months',
      compensationModel: 'Pro-Bono (Performance-based growth path)',
      reportingLead: 'Balaji',
      startDate: today,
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
      suggestedPrompts: ['Show onboarding & asset status', 'Summarize KPI & KRA health'],
      mutated: true,
    };
  }

  // 1f. Award recognition points (validated against roster + confirmation-gated)
  const rewardMatch = trimmed.match(
    /(?:award|give|recognize)\s+([A-Za-z0-9 ._'-]+?)\s+(\d+)\s*(?:points|pts)?(?:\s+for\s+(.+))?$/i
  );
  if (rewardMatch) {
    if (!privileged) {
      return {
        reply: 'Permission denied: Only Admin, HR, or Manager roles can award recognition points.',
        actions: [],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    const { employee: emp, ambiguous } = resolveEmployee(db, rewardMatch[1], user, history);
    if (ambiguous.length > 0) {
      return {
        reply: `Multiple employees matched **"${rewardMatch[1].trim()}"**: ${ambiguous.map((e) => `**${e.name}**`).join(', ')}. Please specify the full name.`,
        actions: [{ label: 'Open Compensation & Rewards', module: 'compensation' }],
        suggestedPrompts: [],
        mutated: false,
      };
    }
    if (!emp) {
      return {
        reply: `Could not find verified employee matching **"${rewardMatch[1].trim()}"**.`,
        actions: [{ label: 'Open Departments & Staff', module: 'departments' }],
        suggestedPrompts: ['List team directory'],
        mutated: false,
      };
    }
    const pts = Math.min(1000, Math.max(10, Number(rewardMatch[2])));
    const reason = rewardMatch[3]?.trim() || 'Outstanding Execution';
    if (!confirmAction) {
      return {
        reply: `Please confirm awarding recognition points:\n- **Employee:** ${emp.name} (${emp.role})\n- **Points:** +${pts} pts\n- **Reason:** ${reason}`,
        actions: [{ label: 'Open Compensation & Rewards', module: 'compensation' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Award ${pts} recognition points to ${emp.name} for "${reason}"`,
          command: trimmed,
        },
      };
    }
    db.rewards.unshift({
      id: `rew-${Date.now()}`,
      employeeName: emp.name,
      title: reason,
      points: pts,
      category: 'Execution',
      awardedBy: actorName,
      date: today,
    });
    logAgentAction(db, actorName, 'AWARD_RECOGNITION', 'Chat', emp.name, 'Success', false, `+${pts} pts: ${reason}`);
    saveDatabase(db);
    actions.push({ label: 'Open Compensation & Rewards', module: 'compensation', mutated: true });
    return {
      reply: `Awarded **${pts} recognition points** to **${emp.name}** for *"${reason}"*.`,
      actions,
      suggestedPrompts: ['Show compensation & merch kit status', 'Give me an executive HR brief'],
      mutated: true,
    };
  }

  // 1g. Apply / Submit Leave Request via natural language
  const applyLeaveMatch = trimmed.match(
    /(?:apply|submit|request|create)\s+(?:a\s+)?leave(?:\s+for\s+([A-Za-z0-9 ._'-]+?))?\s+from\s+(\S+)\s+to\s+(\S+)(?:\s+for\s+(.+?))?(?:\s+handover\s+to\s+([A-Za-z .'-]+))?$/i
  );
  if (applyLeaveMatch) {
    const targetQuery = applyLeaveMatch[1]?.trim() || 'me';
    const { employee: targetEmp } = resolveEmployee(db, targetQuery, user, history);
    if (!targetEmp) {
      return {
        reply: `Could not find verified employee matching **"${targetQuery}"**.`,
        actions: [{ label: 'Open Leave Management', module: 'leave-management' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    if (!privileged && user?.employeeId !== targetEmp.id) {
      return {
        reply: 'Permission denied: Employees can only submit leave requests for themselves.',
        actions: [{ label: 'Open Leave Management', module: 'leave-management' }],
        suggestedPrompts: ['Show my leave status'],
        mutated: false,
      };
    }
    const startDate = parseFlexibleDate(applyLeaveMatch[2], today);
    const lastDate = parseFlexibleDate(applyLeaveMatch[3], today);
    if (!startDate || !lastDate || lastDate < startDate) {
      return {
        reply: `Invalid leave date range (\`${applyLeaveMatch[2]}\` to \`${applyLeaveMatch[3]}\`). Use \`YYYY-MM-DD\` with end date on or after start date.`,
        actions: [{ label: 'Open Leave Management', module: 'leave-management' }],
        suggestedPrompts: [],
        mutated: false,
      };
    }
    const reason = applyLeaveMatch[4]?.trim() || 'Planned leave';
    const handoverNameRaw = applyLeaveMatch[5]?.trim();
    const handoverRes = handoverNameRaw ? resolveEmployee(db, handoverNameRaw, user, history).employee : null;
    const handoverPersonName = handoverRes?.name || handoverNameRaw || 'Unassigned';

    if (!confirmAction) {
      return {
        reply: [
          `Please confirm submitting this leave request (routed to **Balaji** for final approval):`,
          `- **Employee:** ${targetEmp.name} (${targetEmp.department})`,
          `- **Dates:** \`${startDate}\` to \`${lastDate}\``,
          `- **Reason:** ${reason}`,
          `- **Handover Person:** ${handoverPersonName}`,
        ].join('\n'),
        actions: [{ label: 'Open Leave Management', module: 'leave-management' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Submit leave for ${targetEmp.name} (${startDate} to ${lastDate})`,
          command: trimmed,
        },
      };
    }

    const leave = createLeaveRequest(
      db,
      {
        employeeId: targetEmp.id,
        leaveType: 'Planned Leave',
        startDate,
        lastDate,
        reason,
        pendingResponsibilities: 'Scheduled deliverables during absence',
        handoverPersonId: handoverRes?.id,
        handoverPersonName,
        coveringResponsibilities: handoverRes
          ? `Cover scheduled tasks for ${targetEmp.name} during ${startDate} to ${lastDate}`
          : 'Pending handover assignment',
        postReturnWork: 'Complete post-return catch-up checklist',
        source: 'In-Platform',
      },
      actorName
    );
    logAgentAction(
      db,
      actorName,
      'CONVERSATIONAL_LEAVE_CREATE',
      'Leave',
      targetEmp.name,
      'Pending Approval',
      true,
      `${leave.requestCode}: ${startDate} to ${lastDate}`
    );
    saveDatabase(db);
    return {
      reply: `Created leave request **${leave.requestCode}** for **${targetEmp.name}** (\`${startDate}\` to \`${lastDate}\`) in **Pending Approval** status, routed to **Balaji** (\`${BALAJI_APPROVER.email}\`).`,
      actions: [{ label: 'Open Leave Management', module: 'leave-management', mutated: true }],
      suggestedPrompts: ['Show leave status', 'Check my pending tasks'],
      mutated: true,
    };
  }

  // 1h. Approve / Reject Leave Request (Strictly Balaji Only)
  const leaveDecisionMatch = trimmed.match(
    /^(approve|reject)\s+(?:the\s+)?leave(?:\s+(?:request\s+)?)?(?:for\s+)?([A-Za-z0-9 .-]+?)(?:\s*(?::|\bnote\b|\s+-\s+)\s*(.+))?$/i
  );
  if (leaveDecisionMatch) {
    if (!isBalajiApprover(user)) {
      logAgentAction(
        db,
        actorName,
        'CONVERSATIONAL_LEAVE_DECISION_DENIED',
        'Leave',
        leaveDecisionMatch[2].trim(),
        'Blocked',
        true,
        `Non-Balaji user (${actorName}) attempted conversational leave decision`
      );
      saveDatabase(db);
      return {
        reply: `Access Denied: Only **${BALAJI_APPROVER.name}** (\`${BALAJI_APPROVER.email}\`) holds final leave approval authority.`,
        actions: [{ label: 'Open Leave Management', module: 'leave-management' }],
        suggestedPrompts: ['Show leave status'],
        mutated: false,
      };
    }

    const decision = leaveDecisionMatch[1].toLowerCase() === 'approve' ? 'Approved' : 'Rejected';
    const ref = leaveDecisionMatch[2].trim().toLowerCase();
    const comment = leaveDecisionMatch[3]?.trim() || `${decision} by Balaji via HR AI Agent.`;

    const pendingLeaves = db.leaveRequests.filter((l) => l.status === 'Pending Approval');
    const matchedLeave = pendingLeaves.find(
      (l) =>
        l.requestCode.toLowerCase() === ref ||
        l.id.toLowerCase() === ref ||
        l.employeeName.toLowerCase() === ref ||
        l.employeeName.toLowerCase().startsWith(ref)
    );

    if (!matchedLeave) {
      return {
        reply:
          pendingLeaves.length === 0
            ? 'There are currently **0** leave requests in `Pending Approval` status.'
            : `No pending leave request matched **"${leaveDecisionMatch[2].trim()}"**. Pending requests:\n${pendingLeaves.map((l) => `- \`${l.requestCode}\` — **${l.employeeName}** (${l.startDate} to ${l.lastDate})`).join('\n')}`,
        actions: [{ label: 'Open Leave Management', module: 'leave-management' }],
        suggestedPrompts: pendingLeaves.slice(0, 2).map((l) => `Approve leave ${l.requestCode}`),
        mutated: false,
      };
    }

    if (!confirmAction) {
      return {
        reply: `Confirm **${decision}** decision for **${matchedLeave.employeeName}** (\`${matchedLeave.requestCode}\`, ${matchedLeave.startDate} to ${matchedLeave.lastDate})?\n- **Reason:** ${matchedLeave.reason}\n- **Handover:** ${matchedLeave.handoverPersonName}`,
        actions: [{ label: 'Open Leave Management', module: 'leave-management' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `${decision} leave ${matchedLeave.requestCode} for ${matchedLeave.employeeName}`,
          command: trimmed,
        },
      };
    }

    const updated = decideLeaveApproval(db, matchedLeave.id, decision, comment, user!);
    logAgentAction(
      db,
      actorName,
      'CONVERSATIONAL_LEAVE_DECISION',
      'Leave',
      updated.employeeName,
      'Success',
      true,
      `${updated.requestCode} ${decision} by Balaji`
    );
    saveDatabase(db);
    return {
      reply: `**${updated.requestCode}** for **${updated.employeeName}** has been **${decision}** by Balaji.`,
      actions: [{ label: 'Open Leave Management', module: 'leave-management', mutated: true }],
      suggestedPrompts: ['Show leave status', 'Give me an executive HR brief'],
      mutated: true,
    };
  }

  // 1i. Acknowledge / Resolve Help Request
  const helpActionMatch = trimmed.match(
    /^(acknowledge|resolve)\s+help\s+request\s+([A-Za-z0-9-]+)(?:\s*(?::|\bnote\b|\s+-\s+)\s*(.+))?$/i
  );
  if (helpActionMatch) {
    const nextStatus = helpActionMatch[1].toLowerCase() === 'resolve' ? 'Resolved' : 'Acknowledged';
    const ref = helpActionMatch[2].trim().toLowerCase();
    const note = helpActionMatch[3]?.trim();
    const helpReq = (db.deliverableHelpRequests || []).find(
      (h) => h.id.toLowerCase() === ref || h.submissionCode.toLowerCase() === ref
    );
    if (!helpReq) {
      return {
        reply: `No help request found matching **"${helpActionMatch[2].trim()}"**.`,
        actions: [{ label: 'Open Daily Deliverables', module: 'daily-deliverables' }],
        suggestedPrompts: ['Show daily deliverables & help requests'],
        mutated: false,
      };
    }
    const canAct =
      privileged ||
      helpReq.requesterId === user?.employeeId ||
      helpReq.recipientId === user?.employeeId;
    if (!canAct) {
      return {
        reply: 'Permission denied: You can only update help requests where you are the requester, recipient, or HR/Manager.',
        actions: [{ label: 'Open Daily Deliverables', module: 'daily-deliverables' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    if (!confirmAction) {
      return {
        reply: `Confirm marking help request **${helpReq.submissionCode}** (${helpReq.requesterName} → ${helpReq.recipientName}) as \`${nextStatus}\`?`,
        actions: [{ label: 'Open Daily Deliverables', module: 'daily-deliverables' }],
        suggestedPrompts: [],
        mutated: false,
        pendingConfirmation: {
          id: `conf-${Date.now()}`,
          summary: `Mark help request ${helpReq.submissionCode} as ${nextStatus}`,
          command: trimmed,
        },
      };
    }
    helpReq.status = nextStatus;
    if (nextStatus === 'Resolved') {
      helpReq.resolvedAt = new Date().toISOString();
      if (note) helpReq.resolutionNote = note;
    }
    logAgentAction(db, actorName, 'CONVERSATIONAL_HELP_ACTION', 'Daily Deliverables', helpReq.submissionCode, 'Success', false, `Marked ${nextStatus}`);
    saveDatabase(db);
    return {
      reply: `Help request **${helpReq.submissionCode}** (${helpReq.requesterName} → ${helpReq.recipientName}) is now \`${nextStatus}\`.`,
      actions: [{ label: 'Open Daily Deliverables', module: 'daily-deliverables', mutated: true }],
      suggestedPrompts: ['Show daily deliverables & help requests'],
      mutated: true,
    };
  }

  // =========================================================================
  // 2. HELP & CAPABILITIES COMMAND
  // =========================================================================
  if (/^(help|commands|what can you do|\?)$/i.test(trimmed) || q.includes('what can you do')) {
    const commonQueries = [
      `- \`"Show my leave status"\` / \`"Check my pending tasks"\` / \`"Show my daily deliverables"\``,
      `- \`"Tell me about <Name>"\` or \`"List team directory"\``,
      `- \`"Apply leave from 2026-12-10 to 2026-12-12 for <reason> handover to <Name>"\``,
      `- \`"Mark task <TSK-code or title> as Submitted"\``,
    ];
    const mgrExtras = privileged
      ? [
          `- \`"Assign task to <Name>: <Title> by 2026-12-10"\``,
          `- \`"Update <Name>'s KPI to 15"\` / \`"Update <Name>'s workload to 85%"\``,
          `- \`"Award <Name> 50 points for <reason>"\``,
          `- \`"Create onboarding charter for <Name> as <Role>"\``,
          `- \`"Show compensation & merch kit status"\` / \`"Show sheets sync status"\``,
          isBalajiApprover(user)
            ? `- \`"Approve leave <LVR-code or Name>"\` / \`"Reject leave <LVR-code>"\` *(Balaji-exclusive)*`
            : `- *Note: Final leave approval is exclusively restricted to Balaji.*`,
        ]
      : [];

    return {
      reply: [
        `### Relooka HR AI Agent — Supported Capabilities (${user?.role || 'User'})`,
        ...commonQueries,
        ...mgrExtras,
        `\n*All data-modifying actions require confirmation before execution and are logged to the Audit Trail.*`,
      ].join('\n'),
      actions: [{ label: 'View Executive Overview', module: 'overview' }],
      suggestedPrompts: getDefaultSuggestions(user),
      mutated: false,
    };
  }

  // =========================================================================
  // 3. OPTIONAL LLM MODE FOR OPEN-ENDED ANALYTICAL / DRAFTING PROMPTS
  // =========================================================================
  const effectiveKey = apiKey || process.env.OPENAI_API_KEY;
  const wantsAnalyticalLlm =
    /\b(draft|write|compose|analyze|analyse|recommend|suggest|explain why|strategy|agenda|compare)\b/i.test(trimmed);
  const mentionedEmployee = findEmployeeMentionedInPrompt(db, trimmed, user, history);
  const asksMy = /\b(my|mine|me)\b/i.test(trimmed);

  const tryOpenAiReply = async (): Promise<AgentResponsePayload | null> => {
    if (!effectiveKey || !effectiveKey.startsWith('sk-')) return null;
    try {
      const compactContext = buildRoleScopedContext(db, user);
      const llmMessages = [
        {
          role: 'system' as const,
          content:
            `You are Relooka's Executive HR AI Agent. Be concise, accurate, and strictly grounded in the provided JSON context. ` +
            `Final leave approver & daily management recipient is Balaji (gnanabalaji1195@gmail.com). ` +
            `Never invent records or leak restricted data not in the context.\nContext:\n${JSON.stringify(compactContext)}`,
        },
        ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
        { role: 'user' as const, content: trimmed },
      ];
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${effectiveKey}` },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.3,
          messages: llmMessages,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          return {
            reply: text,
            actions: inferModuleActions(q),
            suggestedPrompts: getDefaultSuggestions(user),
            mutated: false,
          };
        }
      }
    } catch {
      // Fallback to deterministic handlers
    }
    return null;
  };

  if (wantsAnalyticalLlm) {
    const llmReply = await tryOpenAiReply();
    if (llmReply) return llmReply;
  }

  // =========================================================================
  // 4. DETERMINISTIC HR QUERIES (RBAC-Scoped & Multi-Turn Aware)
  // =========================================================================

  // 4a. Leave Management / Absences / Handovers
  if (q.includes('leave') || q.includes('absent') || q.includes('holiday') || q.includes('handover')) {
    const dash = computeLeaveDashboard(db, today);
    actions.push({ label: 'Open Leave Management', module: 'leave-management' });

    if (mentionedEmployee && (!asksMy || mentionedEmployee.id !== user?.employeeId)) {
      const empLeaves = db.leaveRequests.filter((l) => l.employeeId === mentionedEmployee.id);
      const canSeePrivateReason = privileged || user?.employeeId === mentionedEmployee.id;
      return {
        reply: [
          `### Leave History — ${mentionedEmployee.name} (${empLeaves.length} Records)`,
          ...empLeaves.slice(0, 6).map(
            (l) =>
              `- \`${l.requestCode}\` | **${l.startDate} → ${l.lastDate}** (${l.numberOfDays}d) — \`${l.status}\`${canSeePrivateReason ? ` | Reason: *${l.reason}* | Handover: ${l.handoverPersonName}` : ` | Handover: ${l.handoverPersonName}`}`
          ),
          empLeaves.length === 0 ? '- No leave requests recorded.' : '',
        ]
          .filter(Boolean)
          .join('\n'),
        actions,
        suggestedPrompts: isBalajiApprover(user)
          ? [
              ...empLeaves
                .filter((l) => l.status === 'Pending Approval')
                .map((l) => `Approve leave ${l.requestCode}`),
              'Show leave status',
            ]
          : getDefaultSuggestions(user),
        mutated: false,
      };
    }

    if (asksMy || !privileged) {
      const myLeaves = db.leaveRequests.filter((l) => l.employeeId === user?.employeeId);
      return {
        reply: [
          `### My Leave Summary (${today})`,
          `- **Final Leave Approver:** ${BALAJI_APPROVER.name} (\`${BALAJI_APPROVER.email}\`)`,
          `- **My Leave Requests (${myLeaves.length}):**`,
          ...(myLeaves.length
            ? myLeaves.slice(0, 6).map(
                (l) => `  - \`${l.requestCode}\`: **${l.startDate} to ${l.lastDate}** (\`${l.status}\`) — Handover: ${l.handoverPersonName}`
              )
            : ['  - No leave requests submitted yet.']),
          `- **Team Members On Leave Today:** ${dash.onLeaveToday.map((l) => l.employeeName).join(', ') || 'None'}`,
        ].join('\n'),
        actions,
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }

    return {
      reply: [
        `### Leave & Availability Summary (${dash.referenceDate})`,
        `- **Final Leave Approver:** ${BALAJI_APPROVER.name} (\`${BALAJI_APPROVER.email}\`)`,
        `- **Pending Approval (${dash.pendingApprovals.length}):** ${dash.pendingApprovals.map((l) => `\`${l.requestCode}\` **${l.employeeName}** (${l.startDate} to ${l.lastDate})`).join(', ') || 'None'}`,
        `- **On Leave Today (${dash.onLeaveToday.length}):** ${dash.onLeaveToday.map((l) => `${l.employeeName} (returns ${l.expectedReturnDate})`).join(', ') || 'None'}`,
        `- **Returning Today (${dash.returningToday.length}):** ${dash.returningToday.map((l) => l.employeeName).join(', ') || 'None'}`,
        `- **Overlapping Absences:** ${dash.overlappingLeaves.length ? dash.overlappingLeaves.map((o) => `${o.department} (${o.dateOverlap})`).join('; ') : 'None'}`,
        `- **Unassigned Handovers:** ${dash.unassignedHandovers.length ? dash.unassignedHandovers.map((h) => `${h.employeeName} (${h.requestCode})`).join(', ') : 'None'}`,
      ].join('\n'),
      actions,
      suggestedPrompts: [
        ...(isBalajiApprover(user) && dash.pendingApprovals[0]
          ? [`Approve leave ${dash.pendingApprovals[0].requestCode}`]
          : []),
        'Check overdue work & pending tasks',
        'Give me an executive HR brief',
      ],
      mutated: false,
    };
  }

  // 4b. Pending / Overdue Tasks & Drive Verification
  if (q.includes('overdue') || q.includes('pending') || q.includes('task') || q.includes('drive') || q.includes('verif')) {
    if (!privileged && mentionedEmployee && mentionedEmployee.id !== user?.employeeId) {
      return {
        reply: `Access restricted: You can inspect your own pending tasks and Drive submissions, while another employee's task breakdown requires HR or Manager access.`,
        actions: [{ label: 'Open AI Daily Tasks', module: 'daily-tasks' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    const scopeEmpId = !privileged || asksMy ? user?.employeeId : mentionedEmployee?.id;
    const taskPool = scopeEmpId ? db.dailyTasks.filter((t) => t.employeeId === scopeEmpId) : db.dailyTasks;
    const carryPool = scopeEmpId
      ? db.pendingCarryForwards.filter((p) => p.employeeId === scopeEmpId)
      : db.pendingCarryForwards;
    const subPool = scopeEmpId
      ? db.workSubmissions.filter((s) => s.employeeId === scopeEmpId)
      : db.workSubmissions;

    const overdue = taskPool.filter((t) => t.deadline < today && t.status !== 'GREEN' && t.status !== 'Cancelled');
    const upcomingOpen = taskPool.filter((t) => t.deadline >= today && t.status !== 'GREEN' && t.status !== 'Cancelled');
    const flagged = subPool.filter((s) => s.trafficLight === 'RED' || s.trafficLight === 'YELLOW');

    actions.push({ label: 'Open AI Daily Tasks', module: 'daily-tasks' });
    actions.push({ label: 'Open Drive Verification AI', module: 'drive-verifier' });

    const scopeLabel = scopeEmpId
      ? db.employees.find((e) => e.id === scopeEmpId)?.name || 'My Tasks'
      : 'Team-Wide';

    return {
      reply: [
        `### Work Verification & Tasks (${scopeLabel})`,
        `- **Overdue Daily Tasks (${overdue.length}):** ${overdue.map((t) => `**${t.employeeName}**: ${t.title} (due ${t.deadline})`).join('; ') || 'None'}`,
        `- **Open Upcoming Tasks (${upcomingOpen.length}):** ${upcomingOpen.slice(0, 5).map((t) => `\`${t.taskCode || t.id}\` **${t.employeeName}**: ${t.title} (${t.status}, due ${t.deadline})`).join('; ') || 'None'}`,
        `- **Carry-Forward Items (${carryPool.length}):** ${carryPool.map((p) => `${p.employeeName}: ${p.pendingTask}`).join('; ') || 'None'}`,
        `- **Flagged Drive Submissions (${flagged.length}):** ${flagged.map((s) => `${s.employeeName} [${s.trafficLight} / ${s.aiVerificationStatus}]: ${s.fileName}`).join('; ') || 'None'}`,
      ].join('\n'),
      actions,
      suggestedPrompts: getDefaultSuggestions(user),
      mutated: false,
    };
  }

  // 4c. Daily Deliverables & Help Requests
  if (
    q.includes('deliverable') ||
    q.includes('daily report') ||
    q.includes('daily entry') ||
    q.includes('help request') ||
    q.includes('research entry')
  ) {
    const allReports = db.dailyDeliverables || [];
    const baseVisible = privileged
      ? allReports
      : allReports.filter((r) => r.employeeId === user?.employeeId);
    const visibleReports =
      mentionedEmployee && privileged
        ? baseVisible.filter((r) => r.employeeId === mentionedEmployee.id)
        : asksMy
        ? baseVisible.filter((r) => r.employeeId === user?.employeeId)
        : baseVisible;

    const submitted = visibleReports.filter((r) => r.status === 'Submitted' || r.status === 'Under Review');
    const returned = visibleReports.filter(
      (r) => r.status === 'Returned for Revision' || r.status === 'Additional Info Requested'
    );
    const approved = visibleReports.filter((r) => r.status === 'Approved');
    const scored = visibleReports.filter((r) => r.aiReview?.completenessScore !== undefined);
    const avgCompleteness = scored.length
      ? `${Math.round(scored.reduce((acc, r) => acc + (r.aiReview?.completenessScore || 0), 0) / scored.length)}%`
      : 'N/A';

    const openHelp = (db.deliverableHelpRequests || []).filter(
      (h) =>
        h.status !== 'Resolved' &&
        (privileged || h.requesterId === user?.employeeId || h.recipientId === user?.employeeId)
    );
    actions.push({ label: 'Open Daily Deliverables', module: 'daily-deliverables' });
    return {
      reply: [
        `### Daily Deliverables & Help Requests (${visibleReports.length} Visible Reports | Avg AI Completeness: \`${avgCompleteness}\`)`,
        `- **Awaiting Manager Review (${submitted.length}):** ${submitted.map((r) => `${r.employeeName}: ${r.submissionCode}`).join(', ') || 'None'}`,
        `- **Returned / Info Requested (${returned.length}):** ${returned.map((r) => `${r.employeeName}: ${r.submissionCode}`).join(', ') || 'None'}`,
        `- **Approved:** ${approved.length}`,
        `- **Outstanding Help Requests (${openHelp.length}):** ${
          openHelp
            .map((h) => `\`${h.submissionCode}\` **${h.requesterName}** → **${h.recipientName}** (Due ${h.requiredDeadline || 'ASAP'}, \`${h.status}\`): ${h.assistanceRequired}`)
            .join('; ') || 'None'
        }`,
      ].join('\n'),
      actions,
      suggestedPrompts: [
        ...(openHelp[0] ? [`Acknowledge help request ${openHelp[0].submissionCode}`] : []),
        'Show leave status',
        'Summarize KPI & KRA health',
      ],
      mutated: false,
    };
  }

  // 4d. Compensation, Rewards & Merch Kit Status
  if (q.includes('compensation') || q.includes('reward') || q.includes('merch') || q.includes('points') || q.includes('stipend')) {
    actions.push({ label: 'Open Compensation & Rewards', module: 'compensation' });
    const comps = privileged
      ? db.compensations
      : db.compensations.filter((c) => c.employeeId === user?.employeeId);
    const delivered = comps.filter((c) => c.merchKitStatus === 'Delivered').length;
    const dispatched = comps.filter((c) => c.merchKitStatus === 'Dispatched').length;
    const pending = comps.filter((c) => c.merchKitStatus === 'Pending').length;
    const recentRewards = db.rewards.slice(0, 5);

    return {
      reply: [
        `### Compensation, Merch Kit & Recognition Summary`,
        `- **Compensation Tiers Tracked:** ${comps.length} (${Array.from(new Set(comps.map((c) => c.tier))).join(', ') || 'None'})`,
        `- **Relooka Merch Kit Status:** Delivered: \`${delivered}\` | Dispatched: \`${dispatched}\` | Pending: \`${pending}\``,
        `- **Recent Recognition Awards (${db.rewards.length} total):**`,
        ...(recentRewards.length
          ? recentRewards.map((r) => `  - **${r.employeeName}**: +${r.points} pts — *${r.title}* (${r.date})`)
          : ['  - No recognition points awarded yet.']),
      ].join('\n'),
      actions,
      suggestedPrompts: privileged
        ? ['Show onboarding & asset status', 'Give me an executive HR brief']
        : getDefaultSuggestions(user),
      mutated: false,
    };
  }

  // 4e. Onboarding & Day-1 Assets
  if (q.includes('onboarding') || q.includes('charter') || q.includes('asset') || q.includes('nda') || q.includes('kit')) {
    actions.push({ label: 'Open Onboarding & Assets', module: 'onboarding' });
    const charters = privileged
      ? db.onboardingCharters
      : db.onboardingCharters.filter((c) => c.employeeName.toLowerCase() === user?.name.toLowerCase());
    const assets = privileged
      ? db.assets
      : db.assets.filter((a) => a.employeeId === user?.employeeId);
    const pendingAssets = assets.filter((a) => a.returnStatus === 'Pending');

    return {
      reply: [
        `### Onboarding Charters & Day-1 Asset Register`,
        `- **Onboarding Charters (${charters.length}):**`,
        ...(charters.length
          ? charters.map(
              (c) =>
                `  - **${c.employeeName}** (${c.role}) — \`${c.status}\` | Checklist: ${c.checklist.filter((i) => i.done).length}/${c.checklist.length}`
            )
          : ['  - No onboarding charters in your scope.']),
        `- **Day-1 Assets Tracked (${assets.length}):** ${pendingAssets.length} pending provisioning`,
      ].join('\n'),
      actions,
      suggestedPrompts: ['Show compensation & merch kit status', 'Give me an executive HR brief'],
      mutated: false,
    };
  }

  // 4f. Retention / Attrition Risk / Burnout (Privileged Only)
  if (q.includes('retention') || q.includes('risk') || q.includes('attrition') || q.includes('burnout') || q.includes('workload')) {
    if (!privileged) {
      return {
        reply: 'Access restricted: Team-wide attrition risk and pulse analytics are visible only to Admin, HR, and Manager roles.',
        actions: [{ label: 'Open Employee Profiles', module: 'employee-profile' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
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

  // 4g. Recruitment / Hiring / Candidates / JDs
  if (q.includes('recruit') || q.includes('hiring') || q.includes('candidate') || q.includes('kamini') || q.includes('rahul') || q.includes('interview') || q.includes('jd')) {
    actions.push({ label: 'Open Recruitment Checklist', module: 'recruitment' });
    const canViewCandidates = privileged || user?.role === 'Recruiter';
    const jdSummary = db.jobDescriptions
      .map((j) => `- **${j.title}** (${j.workMode}, ${j.compensation}) — \`${j.status}\``)
      .join('\n');
    if (!canViewCandidates) {
      return {
        reply: `### Open Job Descriptions (${db.jobDescriptions.length})\n${jdSummary}\n\n*Candidate pipeline scores are restricted to HR, Managers, and Recruiters.*`,
        actions,
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    const candSummary = db.candidates
      .map((c) => `- **${c.candidateName}** — *${c.roleApplied}* | Stage: \`${c.stage}\` | Score: **${c.score}/100**`)
      .join('\n');
    return {
      reply: `### Recruitment & Selection Pipeline (${db.candidates.length} Candidates)\n${candSummary}\n\n### Active Job Descriptions (${db.jobDescriptions.length})\n${jdSummary}`,
      actions,
      suggestedPrompts: ['Show leave status', 'Summarize KPI & KRA health'],
      mutated: false,
    };
  }

  // 4h. KPI & KRA
  if (q.includes('kpi') || q.includes('kra') || q.includes('target') || q.includes('metric')) {
    if (!privileged && mentionedEmployee && mentionedEmployee.id !== user?.employeeId) {
      return {
        reply: `Access restricted: Individual KPI scorecards for **${mentionedEmployee.name}** are visible only to Admin, HR, and Manager roles.`,
        actions: [{ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' }],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    actions.push({ label: 'Open KPI & KRA Tracker', module: 'kpi-kra' });
    const scopeEmpId = !privileged || asksMy ? user?.employeeId : mentionedEmployee?.id;
    const kpiPool = scopeEmpId ? db.kpis.filter((k) => k.employeeId === scopeEmpId) : db.kpis;
    const atRisk = kpiPool.filter((k) => k.status === 'At Risk' || k.status === 'Behind');
    const achieved = kpiPool.filter((k) => k.status === 'Achieved');
    return {
      reply: [
        `### KPI & KRA Health (${kpiPool.length} Tracked)`,
        `- **Achieved:** ${achieved.length} | **On Track:** ${kpiPool.filter((k) => k.status === 'On Track').length} | **At Risk / Behind:** ${atRisk.length}`,
        ...(atRisk.length
          ? atRisk.map((k) => `  - **${k.employeeName}** — *${k.kpiMetric}*: \`${k.current}/${k.target} ${k.unit}\` (${k.status})`)
          : kpiPool.slice(0, 5).map((k) => `  - **${k.employeeName}** — *${k.kpiMetric}*: \`${k.current}/${k.target} ${k.unit}\` (${k.status})`)),
      ].join('\n'),
      actions,
      suggestedPrompts: privileged
        ? ['Who is at high attrition risk?', 'Summarize performance appraisals']
        : getDefaultSuggestions(user),
      mutated: false,
    };
  }

  // 4i. Performance & Appraisals
  if (q.includes('performance') || q.includes('appraisal') || q.includes('review') || q.includes('rating') || q.includes('9-box')) {
    actions.push({ label: 'Open Performance & Reviews', module: 'performance' });
    const pool = privileged
      ? db.appraisals
      : db.appraisals.filter((a) => a.employeeId === user?.employeeId);
    const avgMgr = (
      pool.reduce((a, b) => a + b.managerRating, 0) / Math.max(1, pool.length)
    ).toFixed(2);
    return {
      reply: `### Performance & 9-Box Appraisal Brief\n- **Average Manager Rating:** \`${avgMgr}/4.0\`\n- **Weekly Deliverables Tracked:** ${db.weeklyDeliverables.length} milestones from \`Relooka - KPI.xlsx\`\n${pool.map((a) => `- **${a.employeeName}**: Mgr \`${a.managerRating}/4\`, Reliability \`${a.commitmentReliability}%\`, Path: **${a.growthPath}**`).join('\n') || '- No appraisal records in your scope.'}`,
      actions,
      suggestedPrompts: privileged ? ['Check overdue work', 'Check retention risk'] : getDefaultSuggestions(user),
      mutated: false,
    };
  }

  // 4j. Succession & Relations (Privileged Only)
  if (q.includes('succession') || q.includes('relation') || q.includes('1:1') || q.includes('backup')) {
    if (!privileged) {
      return {
        reply: 'Access restricted: Succession risk and employee relations logs are restricted to Admin, HR, and Manager roles.',
        actions: [],
        suggestedPrompts: getDefaultSuggestions(user),
        mutated: false,
      };
    }
    actions.push({ label: 'Open Relations & Succession', module: 'relations-succession' });
    const critical = db.successionPlans.filter((s) => s.riskLevel === 'Critical');
    return {
      reply: `### Employee Relations & Succession Planning\n- **Critical Succession Risks (${critical.length}):**\n${critical.map((c) => `  - **${c.functionName}** (Owner: ${c.criticalOwner}) → Successor: *${c.primarySuccessor}* (\`${c.readiness}\`)`).join('\n')}`,
      actions,
      suggestedPrompts: ['Show offboarding checklist', 'Give me an executive HR brief'],
      mutated: false,
    };
  }

  // 4k. Offboarding
  if (q.includes('offboard') || q.includes('exit')) {
    actions.push({ label: 'Open Offboarding Checklist', module: 'offboarding' });
    return {
      reply: `### Offboarding Checklist (${db.offboardings.length})\n${db.offboardings.map((o) => `- **${o.employeeName}** (${o.role}) — LWD: ${o.lastWorkingDay} | Status: \`${o.status}\` | Clearance Issued: \`${o.approvals?.clearanceIssued ? 'Yes' : 'Pending'}\``).join('\n')}`,
      actions,
      suggestedPrompts: ['Give me an executive HR brief'],
      mutated: false,
    };
  }

  // 4l. Learning & Development
  if (q.includes('learning') || q.includes('l&d') || q.includes('training') || q.includes('course')) {
    actions.push({ label: 'Open Learning & Dev', module: 'learning' });
    const plans = privileged
      ? db.learningPlans
      : db.learningPlans.filter((p) => p.employeeId === user?.employeeId);
    return {
      reply: [
        `### Learning & Development Plans (${plans.length})`,
        ...(plans.length
          ? plans.map(
              (p) => `- **${p.employeeName}**: *${p.courseOrModule}* (${p.provider}) — \`${p.status}\` (${p.progressPercent}%)`
            )
          : ['- No L&D plans assigned yet.']),
      ].join('\n'),
      actions,
      suggestedPrompts: getDefaultSuggestions(user),
      mutated: false,
    };
  }

  // 4m. Notifications & Google Sheets Sync
  if (q.includes('notification') || q.includes('email')) {
    actions.push({ label: 'Open Email Notifications', module: 'notifications' });
    const logs = privileged
      ? db.emailLogs
      : db.emailLogs.filter((l) => l.recipient.toLowerCase() === user?.email.toLowerCase());
    return {
      reply: [
        `### Email Notifications & Governance`,
        `- **Daily Schedule:** ${db.notificationConfig.dailySendTime} (${db.notificationConfig.timezone})`,
        `- **Mgmt Summary Recipient:** **${BALAJI_APPROVER.name}** (\`${BALAJI_APPROVER.email}\`)`,
        `- **Test-Email Approval Gate:** \`${db.notificationConfig.testEmailApproved ? 'Approved' : 'Blocked (Needs Test Approval)'}\``,
        `- **Visible Email Logs:** ${logs.length} (Latest: ${logs[0] ? `${logs[0].type} → \`${logs[0].status}\`` : 'None'})`,
      ].join('\n'),
      actions,
      suggestedPrompts: ['Show sheets sync status', 'Show leave status'],
      mutated: false,
    };
  }

  if (q.includes('sheet') || q.includes('sync')) {
    actions.push({ label: 'Open Google Sheets Sync', module: 'sheets-sync' });
    const latest = db.sheetsSyncLogs[0];
    return {
      reply: [
        `### Google Sheets Sync Status`,
        `- **Spreadsheet ID:** \`${db.organization.spreadsheetId}\` (Preserves \`Sheet1\`)`,
        `- **Sync Runs Logged:** ${db.sheetsSyncLogs.length}`,
        latest
          ? `- **Latest Sync:** \`${latest.status}\` by ${latest.triggeredBy} (${latest.rowsWritten} rows across ${latest.tabsSynced.length} tabs)`
          : '- **Latest Sync:** Not triggered in this session yet.',
      ].join('\n'),
      actions,
      suggestedPrompts: ['Show email notification status', 'Give me an executive HR brief'],
      mutated: false,
    };
  }

  // 4n. Employee Dossier / Department Directory Lookup
  if (mentionedEmployee && !wantsAnalyticalLlm) {
    return buildEmployeeDossier(mentionedEmployee, db, user, today);
  }

  if (q.includes('directory') || q.includes('team') || q.includes('department') || q.includes('roster') || q.includes('who is')) {
    actions.push({ label: 'Open Departments & Roles', module: 'departments' });
    actions.push({ label: 'Open Employee Profiles', module: 'employee-profile' });
    const matchedDept = db.departments.find((d) => q.includes(d.name.toLowerCase().replace(' team', '')));
    if (matchedDept) {
      const members = db.employees.filter((e) => e.department === matchedDept.name);
      return {
        reply: [
          `### ${matchedDept.name} (Lead: ${matchedDept.head})`,
          ...members.map((m) => `- **${m.name}** — ${m.role} (\`${m.email}\`, ${m.workMode})`),
        ].join('\n'),
        actions,
        suggestedPrompts: members.slice(0, 2).map((m) => `Tell me about ${m.name.split(' ')[0]}`),
        mutated: false,
      };
    }
    return {
      reply: [
        `### Relooka Verified Team Directory (${db.employees.length} Members across ${db.departments.length} Teams)`,
        ...db.employees.map((e) => `- **${e.name}** (\`${e.employeeCode}\`) — ${e.role} | ${e.department} | \`${e.email}\``),
      ].join('\n'),
      actions,
      suggestedPrompts: ['Tell me about Arnav', 'Show leave status'],
      mutated: false,
    };
  }

  // =========================================================================
  // 5. OPTIONAL LIVE LLM ENRICHMENT (Fallback for Unmatched Queries)
  // =========================================================================
  const llmFallback = await tryOpenAiReply();
  if (llmFallback) return llmFallback;

  // =========================================================================
  // 6. DEFAULT: ROLE-SCOPED EXECUTIVE HR BRIEF
  // =========================================================================
  const leaveDash = computeLeaveDashboard(db, today);

  if (!privileged) {
    const myTasks = db.dailyTasks.filter((t) => t.employeeId === user?.employeeId && t.status !== 'Cancelled');
    const myOpen = myTasks.filter((t) => t.status !== 'GREEN');
    const myLeaves = db.leaveRequests.filter((l) => l.employeeId === user?.employeeId);
    const myHelp = (db.deliverableHelpRequests || []).filter(
      (h) => h.status !== 'Resolved' && (h.requesterId === user?.employeeId || h.recipientId === user?.employeeId)
    );
    actions.push({ label: 'Open Daily Deliverables', module: 'daily-deliverables' });
    actions.push({ label: 'Open Leave Management', module: 'leave-management' });

    return {
      reply: [
        `### Relooka HR AI Agent — Personal Brief (${actorName})`,
        `- **My Open Tasks:** ${myOpen.length} (${myOpen.filter((t) => t.deadline < today).length} overdue)`,
        `- **My Leave Requests:** ${myLeaves.length} total (${myLeaves.filter((l) => l.status === 'Pending Approval').length} pending Balaji's approval)`,
        `- **Open Deliverable Help Requests:** ${myHelp.length}`,
        `\n*Commands you can use:*`,
        `- \`"Check my pending tasks"\` or \`"Show my leave status"\``,
        `- \`"Apply leave from 2026-12-10 to 2026-12-12 for exam handover to Arnav"\``,
        `- \`"What can you do?"\``,
      ].join('\n'),
      actions,
      suggestedPrompts: getDefaultSuggestions(user),
      mutated: false,
    };
  }

  const avgPulse = (
    db.employees.reduce((s, e) => s + e.pulseScore, 0) / Math.max(1, db.employees.length)
  ).toFixed(1);
  const kpiOnTrack = db.kpis.filter((k) => k.status === 'On Track' || k.status === 'Achieved').length;
  const openHelp = (db.deliverableHelpRequests || []).filter((h) => h.status !== 'Resolved').length;

  actions.push({ label: 'View Executive Overview', module: 'overview' });
  actions.push({ label: 'Open Leave Management', module: 'leave-management' });

  return {
    reply: [
      `### Relooka HR AI Agent — Operations Brief (${today})`,
      `- **Verified Workforce:** ${db.employees.length} members (all emails verified from Google Sheets) | Avg Pulse: \`${avgPulse}/10\``,
      `- **Leave Authority:** **Balaji** (\`gnanabalaji1195@gmail.com\`) | Pending Approvals: \`${leaveDash.pendingApprovals.length}\` | On Leave Today: \`${leaveDash.onLeaveToday.length}\``,
      `- **KPI & KRA Health:** ${formatPct(kpiOnTrack, db.kpis.length)}% on track (${kpiOnTrack}/${db.kpis.length})`,
      `- **Deliverables & Help:** ${(db.dailyDeliverables || []).length} daily reports | ${openHelp} open help requests | ${db.weeklyDeliverables.length} weekly milestones`,
      `\n*Conversational commands I support (with confirmation):*`,
      `- \`"Assign task to Amrit: Finalize partner SLA by ${today}"\``,
      `- \`"Update Arnav KPI to 15"\` or \`"Award Amrit 50 points for SLA delivery"\``,
      isBalajiApprover(user)
        ? `- \`"Approve leave ${leaveDash.pendingApprovals[0]?.requestCode || 'LVR-2026-001'}"\` *(Balaji-only)*`
        : `- \`"Show leave status"\`, \`"Tell me about Arnav"\`, or \`"What can you do?"\``,
    ].join('\n'),
    actions,
    suggestedPrompts: getDefaultSuggestions(user),
    mutated: false,
  };
}
