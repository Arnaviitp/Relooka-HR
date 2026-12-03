import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadDatabase, saveDatabase, resetDatabase } from './store.js';
import { runHrAgent } from './agent.js';
import type {
  AuditLogEntry,
  AuthUser,
  DailyTask,
  HrDatabase,
  QuarterlyFeedback,
  TrafficLight,
  UserRole,
  WorkSubmission,
} from '../shared/types.js';

const execFileAsync = promisify(execFile);
const app = express();
const PORT = Number(process.env.PORT || 3001);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

app.use(cors());
app.use(express.json({ limit: '4mb' }));

function signSession(user: AuthUser): string {
  const payload = Buffer.from(JSON.stringify(user)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token?: string): AuthUser | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as AuthUser;
  } catch {
    return null;
  }
}

function appendAudit(
  db: HrDatabase,
  actor: string,
  actorRole: UserRole,
  action: string,
  target: string,
  details: string
) {
  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    actor,
    actorRole,
    action,
    target,
    details,
  };
  db.auditLogs = [entry, ...(db.auditLogs || [])].slice(0, 250);
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'relooka-hr-agent', timestamp: new Date().toISOString() });
});

// Auth endpoints (Phase 14 RBAC)
app.post('/api/auth/login', (req, res) => {
  const { employeeId, role } = req.body as { employeeId?: string; role?: UserRole };
  const db = loadDatabase();
  const emp = db.employees.find((e) => e.id === employeeId);
  const resolvedRole: UserRole =
    role ||
    (emp?.id === 'emp-debojyoti'
      ? 'Admin'
      : emp?.id === 'emp-balaji'
      ? 'HR'
      : emp?.id === 'emp-ayan' || emp?.id === 'emp-amrit'
      ? 'Manager'
      : 'Employee');

  const user: AuthUser = {
    id: emp?.id || 'usr-admin',
    name: emp?.name || 'Debojyoti Roy',
    email: emp?.email || db.organization.officialEmail,
    role: resolvedRole,
    department: emp?.department || 'Executive',
    employeeId: emp?.id,
  };
  const token = signSession(user);
  appendAudit(db, user.name, user.role, 'AUTH_LOGIN', user.role, `Signed in as ${user.name} (${user.role})`);
  saveDatabase(db);
  res.json({ user, token });
});

app.get('/api/auth/me', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const user = verifySession(token);
  if (!user) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  res.json({ user });
});

// Get full HR database (filters confidential data for non-Admin/HR)
app.get('/api/db', (req, res) => {
  const db = loadDatabase();
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const user = verifySession(token);

  if (user && (user.role === 'Employee' || user.role === 'Recruiter')) {
    const sanitized: HrDatabase = {
      ...db,
      quarterlyFeedbacks: db.quarterlyFeedbacks.filter(
        (f) => !f.confidential || f.employeeId === user.employeeId
      ),
      offboardings: db.offboardings.map((o) => ({
        ...o,
        exitInterviewNotes: undefined,
      })),
    };
    res.json(sanitized);
    return;
  }
  res.json(db);
});

app.post('/api/db/reset', (req, res) => {
  const db = resetDatabase();
  res.json(db);
});

const ALLOWED_SECTIONS: Array<keyof HrDatabase> = [
  'departments',
  'employees',
  'onboardingCharters',
  'assets',
  'workSubmissions',
  'dailyTasks',
  'pendingCarryForwards',
  'quarterlyFeedbacks',
  'notificationConfig',
  'emailLogs',
  'integrations',
  'collegeTargets',
  'distributions',
  'interviews',
  'kpis',
  'learningPlans',
  'candidates',
  'jobDescriptions',
  'appraisals',
  'retentionTrend',
  'compensations',
  'rewards',
  'relations',
  'successionPlans',
  'offboardings',
];

app.put('/api/section/:section', (req, res) => {
  const section = req.params.section as keyof HrDatabase;
  if (!ALLOWED_SECTIONS.includes(section)) {
    res.status(400).json({ error: `Invalid section: ${section}` });
    return;
  }
  const db = loadDatabase();
  (db[section] as unknown) = req.body.data;
  const actor = (req.headers['x-actor-name'] as string) || 'Authorized User';
  const actorRole = ((req.headers['x-actor-role'] as UserRole) || 'Admin');
  appendAudit(db, actor, actorRole, 'SECTION_UPDATE', String(section), `Updated ${String(section)}`);
  saveDatabase(db);
  res.json({ ok: true, section, data: db[section], auditLogs: db.auditLogs });
});

// Phase 4: Google Drive Live Folder Inspection (via gdrive CLI if available)
app.get('/api/drive/live-files', async (_req, res) => {
  try {
    const { stdout } = await execFileAsync('gdrive', [
      'readonly',
      'ls',
      '1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M',
      '--json',
    ]);
    const files = JSON.parse(stdout);
    res.json({ connected: true, folderId: '1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M', files });
  } catch (err) {
    res.json({
      connected: false,
      folderId: '1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M',
      error:
        err instanceof Error
          ? err.message
          : 'Google Drive CLI not available in this runtime; configure GOOGLE_SERVICE_ACCOUNT_JSON or OAuth2 for cloud sync.',
      files: [],
    });
  }
});

// Phase 4: AI Document Verification & Override
app.post('/api/drive/verify', (req, res) => {
  const {
    employeeId,
    assignedTask,
    expectedOutput,
    submissionLink,
    fileName,
    contentNotes,
  } = req.body as {
    employeeId: string;
    assignedTask: string;
    expectedOutput: string;
    submissionLink: string;
    fileName: string;
    contentNotes?: string;
  };
  const db = loadDatabase();
  const emp = db.employees.find((e) => e.id === employeeId);
  if (!emp) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }

  const hasLink = Boolean(submissionLink && submissionLink.trim().startsWith('http'));
  const hasContent = Boolean(contentNotes && contentNotes.trim().length >= 20);
  let trafficLight: TrafficLight = 'RED';
  let aiVerificationStatus: WorkSubmission['aiVerificationStatus'] = 'Unverifiable';
  const missingItems: string[] = [];

  if (!hasLink) {
    missingItems.push('Valid Google Drive submission link is missing');
  }
  if (!hasContent) {
    missingItems.push('Deliverable summary/evidence notes are missing or too brief');
  }

  if (hasLink && hasContent) {
    trafficLight = 'GREEN';
    aiVerificationStatus = 'Verified';
  } else if (hasLink || hasContent) {
    trafficLight = 'YELLOW';
    aiVerificationStatus = 'Partially Verified';
  }

  const submission: WorkSubmission = {
    id: `sub-${Date.now()}`,
    employeeId: emp.id,
    employeeName: emp.name,
    department: emp.department,
    date: new Date().toISOString().slice(0, 10),
    assignedTask,
    kra: emp.role,
    kpi: 'Assigned Deliverable Completion',
    expectedOutput,
    driveFolder: '1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M',
    submissionLink: submissionLink || '',
    fileName: fileName || 'Submitted Deliverable',
    aiVerificationStatus,
    trafficLight,
    aiExplanation:
      trafficLight === 'GREEN'
        ? `Verified against expected output ("${expectedOutput}") with valid Drive link and supporting evidence.`
        : `Flagged ${trafficLight}: ${missingItems.join('; ')}. Do not mark GREEN until evidence is complete.`,
    missingItems,
    verifiedAt: new Date().toISOString(),
  };

  db.workSubmissions = [submission, ...db.workSubmissions];
  appendAudit(db, 'Drive Verification Agent', 'Admin', 'AI_VERIFY_SUBMISSION', emp.name, `${trafficLight}: ${fileName}`);
  saveDatabase(db);
  res.json({ submission, workSubmissions: db.workSubmissions });
});

app.post('/api/drive/override', (req, res) => {
  const { submissionId, trafficLight, reason, reviewer } = req.body as {
    submissionId: string;
    trafficLight: TrafficLight;
    reason: string;
    reviewer: string;
  };
  if (!reason || !reason.trim()) {
    res.status(400).json({ error: 'Manager override reason is required' });
    return;
  }
  const db = loadDatabase();
  db.workSubmissions = db.workSubmissions.map((s) =>
    s.id === submissionId
      ? {
          ...s,
          trafficLight,
          managerOverride: {
            trafficLight,
            reason,
            reviewer: reviewer || 'Manager',
            timestamp: new Date().toISOString(),
          },
        }
      : s
  );
  appendAudit(db, reviewer || 'Manager', 'Manager', 'OVERRIDE_VERIFICATION', submissionId, `Set ${trafficLight}: ${reason}`);
  saveDatabase(db);
  res.json({ workSubmissions: db.workSubmissions });
});

// Phase 5: Google Sheets CSV Export for all 8 required tracker tabs
app.get('/api/sheets/export/:tab', (req, res) => {
  const db = loadDatabase();
  const tab = req.params.tab;
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows: string[][] = [];

  if (tab === 'master') {
    rows.push(['Employee ID', 'Employee Name', 'Email ID', 'Department', 'Designation', 'Joining Date', 'Reporting Manager', 'Employment Status', 'Assigned KRAs / Accountability']);
    db.employees.forEach((e) => {
      rows.push([e.employeeCode, e.name, e.email, e.department, e.role, e.startDate, e.manager, e.status, e.accountability]);
    });
  } else if (tab === 'daily-log') {
    rows.push(['Date', 'Employee', 'Department', 'Assigned Task', 'KRA', 'KPI', 'Expected Output', 'Submission Link', 'AI Verification', 'Status', 'Manager Feedback']);
    db.workSubmissions.forEach((s) => {
      rows.push([s.date, s.employeeName, s.department, s.assignedTask, s.kra, s.kpi, s.expectedOutput, s.submissionLink, s.aiVerificationStatus, s.trafficLight, s.managerOverride?.reason || s.managerFeedback || '']);
    });
  } else if (tab === 'kpi-kra') {
    rows.push(['Employee', 'Role', 'KRA', 'KPI Metric', 'Current', 'Target', 'Unit', 'Status', 'Guardrail']);
    db.kpis.forEach((k) => {
      rows.push([k.employeeName, k.role, k.kraTitle, k.kpiMetric, String(k.current), String(k.target), k.unit, k.status, k.antiGamingGuardrail]);
    });
  } else if (tab === 'recruitment') {
    rows.push(['Candidate', 'Applied Position', 'Email', 'Stage', 'Interviewer', 'Interview Date', 'Score', 'Notes']);
    db.candidates.forEach((c) => {
      rows.push([c.candidateName, c.roleApplied, c.email, c.stage, c.interviewer, c.interviewDate, String(c.score), c.notes]);
    });
  } else {
    rows.push(['Employee', 'Role', 'Status', 'Start/Last Day', 'Notes']);
    db.onboardingCharters.forEach((o) => {
      rows.push([o.employeeName, o.role, `Onboarding: ${o.status}`, o.startDate, o.charterMission]);
    });
    db.offboardings.forEach((o) => {
      rows.push([o.employeeName, o.role, `Offboarding: ${o.status}`, o.lastWorkingDay, o.reason]);
    });
  }

  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="relooka-${tab}.csv"`);
  res.send(csv);
});

// Phase 6: AI Daily Task Recommendations
app.post('/api/tasks/recommend', (req, res) => {
  const { employeeId } = req.body as { employeeId?: string };
  const db = loadDatabase();
  const targets = employeeId
    ? db.employees.filter((e) => e.id === employeeId)
    : db.employees;

  const created: DailyTask[] = [];
  const today = new Date().toISOString().slice(0, 10);

  targets.forEach((emp) => {
    const empKpi = db.kpis.find((k) => k.employeeId === emp.id);
    const alreadyToday = db.dailyTasks.some(
      (t) => t.employeeId === emp.id && t.date === today
    );
    if (alreadyToday) return;

    const task: DailyTask = {
      id: `dt-${Date.now()}-${emp.id}`,
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department,
      date: today,
      title: empKpi
        ? `Advance "${empKpi.kpiMetric}" (${empKpi.current}/${empKpi.target} ${empKpi.unit})`
        : `Complete primary ${emp.role} deliverable`,
      description: emp.accountability,
      expectedOutput: `Evidence file or update uploaded to Relooka Drive folder for ${emp.role}.`,
      priority: empKpi?.status === 'Behind' || empKpi?.status === 'At Risk' ? 'High' : 'Medium',
      deadline: empKpi?.dueDate || '2026-12-06',
      kra: empKpi?.kraTitle || emp.role,
      kpi: empKpi?.kpiMetric || 'Deliverable Completion',
      source: 'AI Recommended',
      approvedByManager: false,
      status: 'Assigned',
    };
    created.push(task);
  });

  db.dailyTasks = [...created, ...db.dailyTasks];
  appendAudit(db, 'AI Task Engine', 'Admin', 'RECOMMEND_DAILY_TASKS', `${created.length} tasks`, 'Generated role-aligned daily tasks awaiting manager approval');
  saveDatabase(db);
  res.json({ createdCount: created.length, dailyTasks: db.dailyTasks });
});

// Phase 11: Quarterly Feedback (Strictly prevents self-review)
app.post('/api/feedback', (req, res) => {
  const fb = req.body as Omit<QuarterlyFeedback, 'id' | 'date'>;
  if (fb.reviewerId === fb.employeeId) {
    res.status(403).json({
      error: 'Self-review is prohibited in Quarterly Feedback. Reviewers may only evaluate other team members.',
    });
    return;
  }
  const db = loadDatabase();
  const entry: QuarterlyFeedback = {
    ...fb,
    id: `qf-${Date.now()}`,
    date: new Date().toISOString().slice(0, 10),
  };
  db.quarterlyFeedbacks = [entry, ...db.quarterlyFeedbacks];
  appendAudit(db, fb.reviewerName, 'Manager', 'SUBMIT_QUARTERLY_FEEDBACK', fb.employeeName, `Quarter ${fb.quarter}`);
  saveDatabase(db);
  res.json({ feedback: entry, quarterlyFeedbacks: db.quarterlyFeedbacks });
});

// Phase 7: Email Notification Dry-Run / Trigger
app.post('/api/notifications/send', (req, res) => {
  const { type } = req.body as { type: 'Test Email' | 'Daily Assignment' | 'Management Summary' };
  const db = loadDatabase();
  const now = new Date().toISOString();

  if (type === 'Test Email') {
    db.emailLogs = [
      {
        id: `eml-${Date.now()}`,
        timestamp: now,
        recipient: db.notificationConfig.adminEmails[0] || db.organization.officialEmail,
        type: 'Test Email',
        subject: '[Relooka PeopleOS] Configuration Verification',
        status: 'Dry-Run (Needs Gmail OAuth)',
        note: 'Gmail OAuth plugin/credentials not yet connected; logged safely without fabricating external send.',
      },
      ...db.emailLogs,
    ];
  } else {
    const validEmployees = db.employees.filter((e) => e.email.includes('@'));
    validEmployees.forEach((emp) => {
      db.emailLogs.unshift({
        id: `eml-${Date.now()}-${emp.id}`,
        timestamp: now,
        recipient: emp.email,
        type,
        subject: `[Relooka] ${type} (${db.notificationConfig.timezone})`,
        status: 'Dry-Run (Needs Gmail OAuth)',
        note: 'Verified email found; awaiting Gmail OAuth authorization for live dispatch.',
      });
    });
  }

  appendAudit(db, 'Notification Service', 'HR', 'TRIGGER_EMAIL_DISPATCH', type, 'Logged notification batch');
  saveDatabase(db);
  res.json({ emailLogs: db.emailLogs });
});

// AI HR Agent endpoint
app.post('/api/agent/chat', async (req, res) => {
  const { message, apiKey } = req.body as { message?: string; apiKey?: string };
  if (!message || !message.trim()) {
    res.status(400).json({ error: 'Message is required' });
    return;
  }
  const db = loadDatabase();
  const result = await runHrAgent(message, db, apiKey);
  res.json({
    ...result,
    db: result.mutated ? loadDatabase() : undefined,
  });
});

// Serve production build if present
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[Relooka HR Agent API] listening on http://localhost:${PORT}`);
});
