import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  backupDatabase,
  getOrCreateSessionSecret,
  loadDatabase,
  resetDatabase,
  saveDatabase,
} from './store.js';
import { runHrAgent } from './agent.js';
import {
  BALAJI_APPROVER,
  computeLeaveDashboard,
  createLeaveRequest,
  decideLeaveApproval,
  isBalajiApprover,
  parseLeaveEmailContent,
  updateLeaveLifecycleStatus,
} from './leaveService.js';
import {
  buildAllSheetsMatrices,
  buildBalajiManagementSummary,
  buildEmployeeDailyNotification,
  dispatchEmailWithGate,
  pollGmailForLeaveRequests,
  scanDriveFolderAndExtract,
  syncLiveGoogleSheets,
  uploadDailyDeliverableToDrive,
  verifyWorkSubmission,
} from './googleWorkspace.js';
import {
  applyReportDecision,
  buildDriveFolderPath,
  canReviewDeliverableReport,
  canViewDeliverableReport,
  createVersionSnapshot,
  generateSubmissionCode,
  getTodayKolkataDate,
  getUploadedEvidenceFileMeta,
  normalizeSections,
  resolveEmployeeForDeliverable,
  reviewDailyDeliverableWithAI,
  saveUploadedEvidenceFile,
  upsertHelpRequestFromReport,
  validateSectionsForSubmission,
} from './dailyDeliverablesService.js';
import type {
  AuditLogEntry,
  AuthUser,
  DailyDeliverableReport,
  DailyTask,
  DeliverableReviewDecision,
  DeliverableSections,
  Employee,
  HrDatabase,
  KpiKraItem,
  LeavePolicyConfig,
  NineBoxEntry,
  QuarterlyFeedback,
  TrafficLight,
  UserRole,
  WorkSubmission,
} from '../shared/types.js';

const SESSION_SECRET = getOrCreateSessionSecret();

function resolveEmployeeRole(emp?: Employee): UserRole {
  if (!emp) return 'Employee';
  if (emp.id === 'emp-debojyoti') return 'Admin';
  if (emp.id === 'emp-balaji') return 'HR';
  if (['emp-amrit', 'emp-ayan', 'emp-sudipta', 'emp-vijay'].includes(emp.id)) return 'Manager';
  return 'Employee';
}

export function signSession(user: AuthUser): string {
  const payload = Buffer.from(JSON.stringify(user)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySession(token?: string): AuthUser | null {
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

function getRequestUser(req: express.Request): AuthUser | null {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  return verifySession(token);
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in with your verified Relooka profile.' });
    return;
  }
  (req as express.Request & { authUser: AuthUser }).authUser = user;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const user = (req as express.Request & { authUser?: AuthUser }).authUser || getRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({
        error: `Access denied for role "${user.role}". Required: ${roles.join(', ')}.`,
      });
      return;
    }
    (req as express.Request & { authUser: AuthUser }).authUser = user;
    next();
  };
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
  db.auditLogs = [entry, ...(db.auditLogs || [])].slice(0, 300);
}

const ALLOWED_SECTIONS: Array<keyof HrDatabase> = [
  'departments',
  'employees',
  'leavePolicy',
  'leaveRequests',
  'onboardingCharters',
  'assets',
  'workSubmissions',
  'dailyTasks',
  'weeklyDeliverables',
  'monthlyAppraisals',
  'nineBoxGrid',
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

function sanitizeDatabaseForUser(db: HrDatabase, user: AuthUser): HrDatabase {
  if (user.role === 'Employee' || user.role === 'Recruiter') {
    return {
      ...db,
      quarterlyFeedbacks: db.quarterlyFeedbacks.filter(
        (f) => !f.confidential || f.employeeId === user.employeeId
      ),
      offboardings: db.offboardings.map((o) => ({
        ...o,
        exitInterviewNotes: undefined,
      })),
      emailLogs: db.emailLogs.filter(
        (l) => l.recipient.toLowerCase() === user.email.toLowerCase()
      ),
      dailyDeliverables: (db.dailyDeliverables || []).filter((r) =>
        canViewDeliverableReport(user, r, db)
      ),
      deliverableHelpRequests: (db.deliverableHelpRequests || []).filter(
        (h) => h.requesterId === user.employeeId || h.recipientId === user.employeeId
      ),
    };
  }
  return db;
}

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'relooka-hr-agent', timestamp: new Date().toISOString() });
  });

  // Public minimal sign-in roster (names, IDs, departments, verified emails for login selector)
  app.get('/api/auth/roster', (_req, res) => {
    const db = loadDatabase();
    res.json({
      organization: db.organization,
      roster: db.employees.map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        name: e.name,
        email: e.email,
        role: e.role,
        department: e.department,
        accessRole: resolveEmployeeRole(e),
        status: e.status,
      })),
    });
  });

  // Verified login endpoint (derives RBAC role from employee record; never grants arbitrary privilege escalation)
  app.post('/api/auth/login', (req, res) => {
    const { employeeId, email } = req.body as { employeeId?: string; email?: string };
    const db = loadDatabase();
    const emp =
      (employeeId && db.employees.find((e) => e.id === employeeId)) ||
      (email && db.employees.find((e) => e.email.toLowerCase() === email.trim().toLowerCase()));

    if (!emp) {
      res.status(401).json({ error: 'Verified employee record not found.' });
      return;
    }
    if (email && emp.email.toLowerCase() !== email.trim().toLowerCase()) {
      res.status(401).json({ error: 'Entered email does not match verified employee email.' });
      return;
    }

    const user: AuthUser = {
      id: emp.id,
      name: emp.name,
      email: emp.email,
      role: resolveEmployeeRole(emp),
      department: emp.department,
      employeeId: emp.id,
    };
    const token = signSession(user);
    appendAudit(db, user.name, user.role, 'AUTH_LOGIN', user.email, `Signed in as ${user.name} (${user.role})`);
    saveDatabase(db);
    res.json({ user, token });
  });

  // Admin-only RBAC view switcher for security testing
  app.post('/api/auth/switch-role', requireRoles('Admin'), (req, res) => {
    const current = (req as express.Request & { authUser: AuthUser }).authUser;
    const { role } = req.body as { role: UserRole };
    const validRoles: UserRole[] = ['Admin', 'HR', 'Manager', 'Recruiter', 'Employee'];
    if (!validRoles.includes(role)) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }
    const nextUser: AuthUser = { ...current, role };
    const token = signSession(nextUser);
    const db = loadDatabase();
    appendAudit(db, current.name, current.role, 'RBAC_ROLE_PREVIEW', role, `Admin switched view role to ${role}`);
    saveDatabase(db);
    res.json({ user: nextUser, token });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user });
  });

  // Get HR database (requires auth; filters confidential data for non-Admin/HR/Manager)
  app.get('/api/db', requireAuth, (req, res) => {
    const db = loadDatabase();
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    res.json(sanitizeDatabaseForUser(db, user));
  });

  app.post('/api/db/reset', requireRoles('Admin'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = resetDatabase();
    appendAudit(db, user.name, user.role, 'DB_RESET', 'HrDatabase', 'Administrator reset database to verified baseline');
    saveDatabase(db);
    res.json(db);
  });

  app.post('/api/db/backup', requireRoles('Admin', 'HR'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const backupPath = backupDatabase();
    const db = loadDatabase();
    appendAudit(db, user.name, user.role, 'DB_BACKUP', path.basename(backupPath), 'Created database backup snapshot');
    saveDatabase(db);
    res.json({ ok: true, backupFile: path.basename(backupPath) });
  });

  app.put('/api/section/:section', requireRoles('Admin', 'HR', 'Manager'), (req, res) => {
    const section = req.params.section as keyof HrDatabase;
    if (!ALLOWED_SECTIONS.includes(section)) {
      res.status(400).json({ error: `Invalid section: ${section}` });
      return;
    }
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    if (section === 'notificationConfig') {
      const incoming = req.body.data as HrDatabase['notificationConfig'];
      db.notificationConfig = {
        ...incoming,
        // Exclusively Balaji per confirmed management decision
        adminEmails: [BALAJI_APPROVER.email],
      };
    } else {
      (db[section] as unknown) = req.body.data;
    }
    appendAudit(db, user.name, user.role, 'SECTION_UPDATE', String(section), `Updated ${String(section)}`);
    saveDatabase(db);
    res.json({ ok: true, section, data: db[section], auditLogs: db.auditLogs });
  });

  // =========================================================================
  // DAILY DELIVERABLES & 7-SECTION EMPLOYEE RESEARCH REPORTING MODULE
  // =========================================================================
  app.get('/api/deliverables', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    const reports = (db.dailyDeliverables || []).filter((r) =>
      canViewDeliverableReport(user, r, db)
    );
    const helpRequests = (db.deliverableHelpRequests || []).filter((h) => {
      if (user.role === 'Admin' || user.role === 'HR') return true;
      if (user.role === 'Manager') {
        const rep = (db.dailyDeliverables || []).find((r) => r.id === h.reportId);
        return (
          h.requesterId === user.employeeId ||
          h.recipientId === user.employeeId ||
          h.requesterDepartment === user.department ||
          rep?.reportingManager.toLowerCase() === user.name.toLowerCase()
        );
      }
      return h.requesterId === user.employeeId || h.recipientId === user.employeeId;
    });
    res.json({
      reports,
      helpRequests,
      todayKolkata: getTodayKolkataDate(),
    });
  });

  app.get('/api/deliverables/files/:fileId', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const fileId = String(req.params.fileId);
    const meta = getUploadedEvidenceFileMeta(fileId);
    if (!meta) {
      res.status(404).json({ error: 'Evidence file not found.' });
      return;
    }
    const db = loadDatabase();
    const relatedReport = (db.dailyDeliverables || []).find((r) =>
      r.sections.section03DataAndSources.visuals.some((v) => v.localUrl?.endsWith(`/${fileId}`))
    );
    const allowed =
      user.role === 'Admin' ||
      user.role === 'HR' ||
      meta.employeeId === user.employeeId ||
      (relatedReport ? canViewDeliverableReport(user, relatedReport, db) : false);
    if (!allowed) {
      res.status(403).json({ error: 'Unauthorized to access this evidence file.' });
      return;
    }
    res.setHeader('Content-Type', meta.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${meta.fileName.replace(/"/g, '')}"`);
    res.sendFile(meta.localPath);
  });

  app.get('/api/deliverables/:id', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    const report = (db.dailyDeliverables || []).find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Daily deliverable report not found.' });
      return;
    }
    if (!canViewDeliverableReport(user, report, db)) {
      res.status(403).json({ error: 'Unauthorized: You do not have permission to view this confidential report.' });
      return;
    }
    res.json({ report });
  });

  app.post('/api/deliverables/upload', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { fileName, mimeType, base64Data } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
    };
    if (!fileName || !base64Data) {
      res.status(400).json({ error: 'fileName and base64Data are required.' });
      return;
    }
    try {
      const meta = saveUploadedEvidenceFile({
        fileName,
        mimeType: mimeType || 'application/octet-stream',
        base64Data,
        employeeId: user.employeeId || user.id,
      });
      res.json({
        fileId: meta.fileId,
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        fileSize: meta.fileSize,
        localUrl: meta.localUrl,
        uploadedAt: meta.uploadedAt,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'File upload rejected.' });
    }
  });

  app.post('/api/deliverables/draft', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const body = req.body as {
      id?: string;
      employeeId?: string;
      reportingDate?: string;
      reportingDateOverrideReason?: string;
      workAssociationType?: DailyDeliverableReport['workAssociationType'];
      linkedTaskId?: string;
      linkedTaskTitle?: string;
      linkedKpiId?: string;
      linkedKpiTitle?: string;
      linkedKraTitle?: string;
      projectName?: string;
      unplannedExplanation?: string;
      sections?: Partial<DeliverableSections>;
    };
    const db = loadDatabase();
    if (!Array.isArray(db.dailyDeliverables)) db.dailyDeliverables = [];

    try {
      const emp = resolveEmployeeForDeliverable(db, user, body.employeeId);
      const todayIst = getTodayKolkataDate();
      const requestedDate = body.reportingDate?.trim() || todayIst;
      if (requestedDate !== todayIst && user.role !== 'Admin' && user.role !== 'HR' && !body.reportingDateOverrideReason?.trim()) {
        res.status(400).json({
          error: 'Changing the Asia/Kolkata reporting date requires a correction reason or HR/Admin authorization.',
        });
        return;
      }

      const now = new Date().toISOString();
      const existing = body.id
        ? db.dailyDeliverables.find((r) => r.id === body.id)
        : undefined;

      if (existing) {
        if (existing.employeeId !== emp.id && user.role !== 'Admin' && user.role !== 'HR') {
          res.status(403).json({ error: 'Unauthorized to edit another employee’s report.' });
          return;
        }
        if (existing.status !== 'Draft' && existing.status !== 'Returned for Revision' && existing.status !== 'Additional Info Requested') {
          res.status(400).json({
            error: 'Submitted or Approved reports cannot be overwritten as drafts. Use Submit Revision to create a new tracked version.',
          });
          return;
        }
        existing.reportingDate = requestedDate;
        existing.reportingDateOverrideReason = body.reportingDateOverrideReason;
        existing.workAssociationType = body.workAssociationType || existing.workAssociationType;
        existing.linkedTaskId = body.linkedTaskId;
        existing.linkedTaskTitle = body.linkedTaskTitle;
        existing.linkedKpiId = body.linkedKpiId;
        existing.linkedKpiTitle = body.linkedKpiTitle;
        existing.linkedKraTitle = body.linkedKraTitle;
        existing.projectName = body.projectName;
        existing.unplannedExplanation = body.unplannedExplanation;
        existing.sections = normalizeSections(body.sections);
        existing.updatedAt = now;
        saveDatabase(db);
        res.json({ report: existing, dailyDeliverables: db.dailyDeliverables.filter((r) => canViewDeliverableReport(user, r, db)) });
        return;
      }

      const created: DailyDeliverableReport = {
        id: `ddr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        submissionCode: generateSubmissionCode(db, emp, requestedDate),
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        department: emp.department,
        designation: emp.role,
        reportingManager: emp.manager,
        reportingDate: requestedDate,
        reportingDateOverrideReason: body.reportingDateOverrideReason,
        workAssociationType: body.workAssociationType || 'Assigned Task',
        linkedTaskId: body.linkedTaskId,
        linkedTaskTitle: body.linkedTaskTitle,
        linkedKpiId: body.linkedKpiId,
        linkedKpiTitle: body.linkedKpiTitle,
        linkedKraTitle: body.linkedKraTitle,
        projectName: body.projectName,
        unplannedExplanation: body.unplannedExplanation,
        status: 'Draft',
        currentVersion: 0,
        sections: normalizeSections(body.sections),
        versions: [],
        reviewHistory: [],
        driveReference: {
          folderPath: buildDriveFolderPath(requestedDate, emp.name),
          rootFolderId: '1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M',
          attachmentDriveFiles: [],
          syncStatus: 'Pending Sync (Local Stored)',
        },
        sheetsSync: {
          synced: false,
          tabName: 'Daily Deliverables',
          employeeTabName: emp.name.slice(0, 30),
          rowKey: '',
        },
        createdAt: now,
        updatedAt: now,
      };
      created.sheetsSync.rowKey = created.submissionCode;
      db.dailyDeliverables = [created, ...db.dailyDeliverables];
      appendAudit(db, user.name, user.role, 'DELIVERABLE_DRAFT_SAVED', created.submissionCode, `Saved draft for ${requestedDate}`);
      saveDatabase(db);
      res.json({
        report: created,
        dailyDeliverables: db.dailyDeliverables.filter((r) => canViewDeliverableReport(user, r, db)),
      });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Draft save failed.' });
    }
  });

  app.post('/api/deliverables/submit', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const body = req.body as {
      id?: string;
      employeeId?: string;
      reportingDate?: string;
      reportingDateOverrideReason?: string;
      workAssociationType?: DailyDeliverableReport['workAssociationType'];
      linkedTaskId?: string;
      linkedTaskTitle?: string;
      linkedKpiId?: string;
      linkedKpiTitle?: string;
      linkedKraTitle?: string;
      projectName?: string;
      unplannedExplanation?: string;
      sections?: Partial<DeliverableSections>;
      changeSummary?: string;
      apiKey?: string;
      simulateGoogleFailure?: boolean;
    };
    const db = loadDatabase();
    if (!Array.isArray(db.dailyDeliverables)) db.dailyDeliverables = [];
    if (!Array.isArray(db.deliverableHelpRequests)) db.deliverableHelpRequests = [];

    try {
      const emp = resolveEmployeeForDeliverable(db, user, body.employeeId);
      const todayIst = getTodayKolkataDate();
      const requestedDate = body.reportingDate?.trim() || todayIst;
      if (requestedDate !== todayIst && user.role !== 'Admin' && user.role !== 'HR' && !body.reportingDateOverrideReason?.trim()) {
        res.status(400).json({
          error: 'Changing the Asia/Kolkata reporting date requires a correction reason or HR/Admin authorization.',
        });
        return;
      }

      const workType = body.workAssociationType || 'Assigned Task';
      if (workType === 'Unplanned Initiative / Additional Work' && !body.unplannedExplanation?.trim()) {
        res.status(400).json({
          error: 'An explanation is required when selecting "Unplanned Initiative / Additional Work".',
        });
        return;
      }

      const sections = normalizeSections(body.sections);
      const validationErrors = validateSectionsForSubmission(sections);
      if (validationErrors.length > 0) {
        res.status(400).json({
          error: validationErrors[0],
          validationErrors,
        });
        return;
      }

      const existing = body.id ? db.dailyDeliverables.find((r) => r.id === body.id) : undefined;
      if (existing && existing.employeeId !== emp.id && user.role !== 'Admin' && user.role !== 'HR') {
        res.status(403).json({ error: 'Unauthorized to submit another employee’s report.' });
        return;
      }

      // Duplicate submission guard (same employee + same date + identical problem statement across separate submissions)
      const problemFingerprint = sections.section01Problem.plainText.trim().toLowerCase();
      if (problemFingerprint.length >= 15) {
        const duplicate = db.dailyDeliverables.find(
          (r) =>
            r.id !== existing?.id &&
            r.employeeId === emp.id &&
            r.reportingDate === requestedDate &&
            r.status !== 'Draft' &&
            r.sections.section01Problem.plainText.trim().toLowerCase() === problemFingerprint
        );
        if (duplicate) {
          res.status(409).json({
            error: `Duplicate submission blocked: ${duplicate.submissionCode} already covers this problem statement for ${requestedDate}. Edit or revise the existing report instead.`,
          });
          return;
        }
      }

      const now = new Date().toISOString();
      let report: DailyDeliverableReport;
      const isRevision = Boolean(existing && existing.currentVersion >= 1);

      if (existing) {
        existing.reportingDate = requestedDate;
        existing.reportingDateOverrideReason = body.reportingDateOverrideReason;
        existing.workAssociationType = workType;
        existing.linkedTaskId = body.linkedTaskId;
        existing.linkedTaskTitle = body.linkedTaskTitle;
        existing.linkedKpiId = body.linkedKpiId;
        existing.linkedKpiTitle = body.linkedKpiTitle;
        existing.linkedKraTitle = body.linkedKraTitle;
        existing.projectName = body.projectName;
        existing.unplannedExplanation = body.unplannedExplanation;
        existing.sections = sections;
        existing.currentVersion = (existing.currentVersion || 0) + 1;
        existing.status = 'Submitted';
        existing.submittedAt = existing.submittedAt || now;
        existing.updatedAt = now;
        report = existing;
      } else {
        const code = generateSubmissionCode(db, emp, requestedDate);
        report = {
          id: `ddr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          submissionCode: code,
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          employeeName: emp.name,
          department: emp.department,
          designation: emp.role,
          reportingManager: emp.manager,
          reportingDate: requestedDate,
          reportingDateOverrideReason: body.reportingDateOverrideReason,
          workAssociationType: workType,
          linkedTaskId: body.linkedTaskId,
          linkedTaskTitle: body.linkedTaskTitle,
          linkedKpiId: body.linkedKpiId,
          linkedKpiTitle: body.linkedKpiTitle,
          linkedKraTitle: body.linkedKraTitle,
          projectName: body.projectName,
          unplannedExplanation: body.unplannedExplanation,
          status: 'Submitted',
          currentVersion: 1,
          sections,
          versions: [],
          reviewHistory: [],
          driveReference: {
            folderPath: buildDriveFolderPath(requestedDate, emp.name),
            rootFolderId: '1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M',
            attachmentDriveFiles: [],
            syncStatus: 'Pending Sync (Local Stored)',
          },
          sheetsSync: {
            synced: false,
            tabName: 'Daily Deliverables',
            employeeTabName: emp.name.slice(0, 30),
            rowKey: code,
          },
          createdAt: now,
          updatedAt: now,
          submittedAt: now,
        };
        db.dailyDeliverables = [report, ...db.dailyDeliverables];
      }

      // 1. Run AI Review (strictly advisory, never auto-approves)
      report.aiReview = await reviewDailyDeliverableWithAI(report, db, body.apiKey);

      // 2. Append version snapshot & review history entry (preserving all historical versions)
      const snapshot = createVersionSnapshot(
        report,
        user.name,
        body.changeSummary?.trim() || (isRevision ? `Submitted revision v${report.currentVersion}` : 'Initial submission v1')
      );
      report.versions = [...(report.versions || []), snapshot];
      const submitDecision: DeliverableReviewDecision = {
        id: `drd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        versionNumber: report.currentVersion,
        action: isRevision ? 'Resubmitted' : 'Submitted',
        reviewerId: user.employeeId || user.id,
        reviewerName: user.name,
        reviewerRole: user.role,
        comment: snapshot.changeSummary,
        timestamp: now,
      };
      report.reviewHistory = [submitDecision, ...(report.reviewHistory || [])];

      // 3. Route immediate help request if needed
      const helpReq = upsertHelpRequestFromReport(db, report);

      // 4. Persist transactional DB before external Google syncs
      saveDatabase(db);

      // 5. Google Drive & Google Sheets Sync (resilient to API outage)
      let syncWarning: string | undefined;
      if (body.simulateGoogleFailure) {
        report.driveReference.syncStatus = 'Failed (Retry Queued)';
        report.driveReference.syncError = 'Simulated Google API outage (stored safely in REMS DB).';
        report.sheetsSync = {
          synced: false,
          tabName: 'Daily Deliverables',
          employeeTabName: emp.name.slice(0, 30),
          rowKey: report.submissionCode,
          error: 'Simulated Google Sheets API outage; queued for retry.',
        };
        syncWarning = 'Report saved in REMS DB; Google Drive/Sheets sync failed and is queued for retry.';
      } else {
        await uploadDailyDeliverableToDrive(db, report);
        const sheetRecord = await syncLiveGoogleSheets(db, user.name, [
          'Daily Deliverables',
          emp.name.slice(0, 30),
        ]);
        report.sheetsSync = {
          synced: sheetRecord.status === 'Synced',
          lastSyncedAt: sheetRecord.status === 'Synced' ? new Date().toISOString() : undefined,
          tabName: 'Daily Deliverables',
          employeeTabName: emp.name.slice(0, 30),
          rowKey: report.submissionCode,
          error: sheetRecord.error,
        };
        if (report.driveReference.syncStatus !== 'Synced' || !report.sheetsSync.synced) {
          syncWarning =
            'Report saved in REMS database. Google Drive/Sheets live sync is queued for retry until Google Workspace OAuth is signed in.';
        }
      }

      // 6. Notify Manager / Balaji & Help Request Recipient
      const managerEmp = db.employees.find(
        (e) => e.name.toLowerCase() === emp.manager.toLowerCase()
      );
      const notifyTarget = managerEmp?.email || BALAJI_APPROVER.email;
      await dispatchEmailWithGate(db, {
        to: notifyTarget,
        type: 'Deliverable Review',
        subject: `[Relooka Daily Deliverable ${isRevision ? 'Revised' : 'Submitted'}] ${emp.name} (${report.submissionCode} v${report.currentVersion})`,
        markdownBody: `### Daily Deliverable Ready for Manager Review\n- **Employee:** ${emp.name} (${emp.role}, ${emp.department})\n- **Reporting Date:** ${report.reportingDate} (IST)\n- **Submission ID:** ${report.submissionCode} (v${report.currentVersion})\n- **AI Completeness Score:** ${report.aiReview.completenessScore}% (Human approval required)\n- **Verdict (Section 05):** ${report.sections.section05Arguments.verdict || 'N/A'}\n- **Help Requested:** ${helpReq ? `${helpReq.assistanceRequired} (From ${helpReq.recipientName})` : 'None'}`,
        dedupeKey: `ddr-mgr-${report.id}-v${report.currentVersion}`,
      });

      if (helpReq && helpReq.recipientEmail && helpReq.recipientEmail.includes('@')) {
        await dispatchEmailWithGate(db, {
          to: helpReq.recipientEmail,
          type: 'Help Request',
          subject: `[Relooka Immediate Help Needed] From ${emp.name} (${report.submissionCode})`,
          markdownBody: `Hi ${helpReq.recipientName},\n\n**${emp.name}** requested immediate assistance in Daily Deliverable **${report.submissionCode}**:\n- **Ask:** ${helpReq.assistanceRequired}\n- **Why Needed:** ${helpReq.whyNeeded || 'See report'}\n- **Already Tried:** ${helpReq.alreadyTried || 'See report'}\n- **Deadline:** ${helpReq.requiredDeadline || 'ASAP'}\n- **Consequence if delayed:** ${helpReq.consequence || 'Pilot schedule impact'}`,
          dedupeKey: `ddr-help-${helpReq.id}-v${report.currentVersion}`,
        });
      }

      appendAudit(
        db,
        user.name,
        user.role,
        isRevision ? 'DELIVERABLE_RESUBMITTED' : 'DELIVERABLE_SUBMITTED',
        report.submissionCode,
        `Submitted v${report.currentVersion} for ${report.reportingDate}; AI score ${report.aiReview.completenessScore}% (autoApproved=false).`
      );
      saveDatabase(db);

      res.json({
        report,
        helpRequest: helpReq,
        syncWarning,
        dailyDeliverables: db.dailyDeliverables.filter((r) => canViewDeliverableReport(user, r, db)),
        deliverableHelpRequests: db.deliverableHelpRequests,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit deliverable.' });
    }
  });

  app.post('/api/deliverables/:id/review', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { action, comment } = req.body as {
      action: DeliverableReviewDecision['action'];
      comment?: string;
    };
    const db = loadDatabase();
    const report = (db.dailyDeliverables || []).find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Daily deliverable report not found.' });
      return;
    }

    const perm = canReviewDeliverableReport(user, report);
    if (!perm.allowed) {
      res.status(403).json({ error: perm.reason });
      return;
    }

    try {
      applyReportDecision({
        report,
        action,
        comment: comment || '',
        reviewer: user,
      });

      const emp = db.employees.find((e) => e.id === report.employeeId);
      if (emp?.email) {
        await dispatchEmailWithGate(db, {
          to: emp.email,
          type: 'Deliverable Review',
          subject: `[Relooka Deliverable ${report.status}] ${report.submissionCode} (${report.reportingDate})`,
          markdownBody: `Hi ${report.employeeName},\n\nYour Daily Deliverable **${report.submissionCode}** (v${report.currentVersion}) has been marked **${report.status}** by **${user.name} (${user.role})**.\n- **Reviewer Comments:** ${comment?.trim() || 'None'}`,
          dedupeKey: `ddr-dec-${report.id}-${report.status}-${report.reviewHistory.length}`,
        });
      }

      // Sync updated status to Sheets without duplicating row
      const sheetRecord = await syncLiveGoogleSheets(db, user.name, [
        'Daily Deliverables',
        report.employeeName.slice(0, 30),
      ]);
      report.sheetsSync = {
        ...report.sheetsSync,
        synced: sheetRecord.status === 'Synced',
        lastSyncedAt: sheetRecord.status === 'Synced' ? new Date().toISOString() : report.sheetsSync.lastSyncedAt,
        error: sheetRecord.error,
      };

      appendAudit(
        db,
        user.name,
        user.role,
        `DELIVERABLE_${action.toUpperCase().replace(/\s+/g, '_')}`,
        report.submissionCode,
        `${user.name} marked v${report.currentVersion} as ${report.status}: ${comment || ''}`
      );
      saveDatabase(db);

      res.json({
        report,
        dailyDeliverables: db.dailyDeliverables.filter((r) => canViewDeliverableReport(user, r, db)),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Review action failed.' });
    }
  });

  app.post('/api/deliverables/help-requests/:helpId/action', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { action, escalatedTo, note } = req.body as {
      action: 'Acknowledged' | 'Escalated' | 'Resolved';
      escalatedTo?: string;
      note?: string;
    };
    const db = loadDatabase();
    const helpReq = (db.deliverableHelpRequests || []).find((h) => h.id === req.params.helpId);
    if (!helpReq) {
      res.status(404).json({ error: 'Help request not found.' });
      return;
    }

    const isPrivilegedUser = user.role === 'Admin' || user.role === 'HR' || user.role === 'Manager';
    const isParty = user.employeeId === helpReq.requesterId || user.employeeId === helpReq.recipientId;
    if (!isPrivilegedUser && !isParty) {
      res.status(403).json({ error: 'Unauthorized to update this help request.' });
      return;
    }

    const now = new Date().toISOString();
    helpReq.status = action;
    if (action === 'Escalated') {
      helpReq.escalatedTo = escalatedTo || 'Balaji & Debojyoti Roy';
      helpReq.escalatedAt = now;
      const report = (db.dailyDeliverables || []).find((r) => r.id === helpReq.reportId);
      if (report) {
        report.reviewHistory = [
          {
            id: `drd-${Date.now()}`,
            versionNumber: report.currentVersion,
            action: 'Help Escalated',
            reviewerId: user.employeeId || user.id,
            reviewerName: user.name,
            reviewerRole: user.role,
            comment: `Escalated help request to ${helpReq.escalatedTo}: ${note || helpReq.assistanceRequired}`,
            timestamp: now,
          },
          ...(report.reviewHistory || []),
        ];
      }
      await dispatchEmailWithGate(db, {
        to: BALAJI_APPROVER.email,
        type: 'Help Request',
        subject: `[Relooka Help Escalation] ${helpReq.submissionCode} (${helpReq.requesterName})`,
        markdownBody: `Help request **${helpReq.submissionCode}** has been escalated to **${helpReq.escalatedTo}** by **${user.name}**.\n- **Original Recipient:** ${helpReq.recipientName}\n- **Ask:** ${helpReq.assistanceRequired}\n- **Note:** ${note || 'Requires immediate resolution'}`,
        dedupeKey: `ddr-esc-${helpReq.id}-${now.slice(0, 16)}`,
      });
    } else if (action === 'Resolved') {
      helpReq.resolvedAt = now;
      helpReq.resolutionNote = note || `Resolved by ${user.name}`;
    }

    appendAudit(db, user.name, user.role, `HELP_REQUEST_${action.toUpperCase()}`, helpReq.submissionCode, note || action);
    saveDatabase(db);
    res.json({ helpRequest: helpReq, deliverableHelpRequests: db.deliverableHelpRequests });
  });

  app.post('/api/deliverables/:id/retry-sync', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    const report = (db.dailyDeliverables || []).find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    if (!canViewDeliverableReport(user, report, db)) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    await uploadDailyDeliverableToDrive(db, report);
    const sheetRecord = await syncLiveGoogleSheets(db, user.name, [
      'Daily Deliverables',
      report.employeeName.slice(0, 30),
    ]);
    report.sheetsSync = {
      ...report.sheetsSync,
      synced: sheetRecord.status === 'Synced',
      lastSyncedAt: sheetRecord.status === 'Synced' ? new Date().toISOString() : report.sheetsSync.lastSyncedAt,
      error: sheetRecord.error,
    };
    saveDatabase(db);
    res.json({ report, sheetRecord });
  });

  // =========================================================================
  // PHASE 3: LEAVE MANAGEMENT & GMAIL EMAIL-TO-LEAVE AUTOMATION
  // =========================================================================
  app.get('/api/leaves/dashboard', requireAuth, (req, res) => {
    const db = loadDatabase();
    const refDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    res.json(computeLeaveDashboard(db, refDate));
  });

  app.post('/api/leaves', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    try {
      const body = req.body as Parameters<typeof createLeaveRequest>[1];
      // Employees can only apply for themselves unless HR/Admin
      if (user.role === 'Employee' && body.employeeId !== user.employeeId) {
        res.status(403).json({ error: 'Employees may only submit leave requests for themselves.' });
        return;
      }
      const leave = createLeaveRequest(db, body, user.name);
      appendAudit(
        db,
        user.name,
        user.role,
        'LEAVE_CREATED',
        leave.requestCode,
        `${leave.employeeName} requested ${leave.numberOfDays} day(s) (${leave.startDate} to ${leave.lastDate}); pending Balaji approval.`
      );

      // Notify Balaji (gnanabalaji1195@gmail.com)
      await dispatchEmailWithGate(db, {
        to: BALAJI_APPROVER.email,
        type: 'Leave Request',
        subject: `[Relooka Leave Approval Needed] ${leave.employeeName} (${leave.requestCode})`,
        markdownBody: `### New Leave Request Pending Final Approval\n- **Employee:** ${leave.employeeName} (${leave.designation}, ${leave.department})\n- **Dates:** ${leave.startDate} to ${leave.lastDate} (${leave.numberOfDays} working days)\n- **Expected Return:** ${leave.expectedReturnDate}\n- **Reason:** ${leave.reason}\n- **Handover Person:** ${leave.handoverPersonName}\n- **Covering Responsibilities:** ${leave.coveringResponsibilities}\n- **Post-Return Work:** ${leave.postReturnWork}`,
        dedupeKey: `leave-req-${leave.id}-${BALAJI_APPROVER.email}`,
      });

      // Notify covering employee if verified email exists
      for (const h of leave.handovers) {
        if (h.coveringEmployeeEmail && h.coveringEmployeeEmail.includes('@')) {
          await dispatchEmailWithGate(db, {
            to: h.coveringEmployeeEmail,
            type: 'Leave Handover',
            subject: `[Relooka Handover Request] Coverage for ${leave.employeeName} (${leave.startDate}–${leave.lastDate})`,
            markdownBody: `### Work Handover Request\nHi ${h.coveringEmployeeName},\n\n**${leave.employeeName}** has listed you to cover the following during their leave (${leave.startDate} to ${leave.lastDate}):\n- **Responsibility:** ${h.taskOrResponsibility}\n- **Expected Deliverable:** ${h.expectedDeliverable}\n- **Deadline:** ${h.deadline}\n\nPlease log into Relooka PeopleOS → Leave Management to accept or flag this handover.`,
            dedupeKey: `leave-ho-${leave.id}-${h.id}`,
          });
        }
      }

      saveDatabase(db);
      res.json({ leave, leaveRequests: db.leaveRequests, dashboard: computeLeaveDashboard(db) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create leave request' });
    }
  });

  // Email-to-Leave parser endpoint (parses an incoming email payload or webhook)
  app.post('/api/leaves/parse-email', requireRoles('Admin', 'HR', 'Manager'), async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { senderEmail, subject, body, messageId } = req.body as {
      senderEmail: string;
      subject: string;
      body: string;
      messageId?: string;
    };
    if (!senderEmail || !body) {
      res.status(400).json({ error: 'senderEmail and email body are required.' });
      return;
    }
    const db = loadDatabase();
    const parsed = parseLeaveEmailContent(senderEmail, subject || 'Leave Request', body, db);

    if (!parsed.matchedEmployee) {
      appendAudit(
        db,
        'Leave Automation Agent',
        'HR',
        'LEAVE_EMAIL_REJECTED_UNVERIFIED',
        senderEmail,
        'Rejected incoming leave email from unverified sender address.'
      );
      saveDatabase(db);
      res.status(403).json({
        error: `Unverified sender "${senderEmail}". Leave requests can only be created from verified company employee email IDs.`,
        parsed,
      });
      return;
    }

    if (!parsed.startDate || !parsed.lastDate) {
      res.status(422).json({
        error: `Missing required leave information (${parsed.missingFields.join(', ')}). Clarification needed from ${parsed.matchedEmployee.email}.`,
        parsed,
      });
      return;
    }

    const leave = createLeaveRequest(
      db,
      {
        employeeId: parsed.matchedEmployee.id,
        leaveType: parsed.leaveType,
        startDate: parsed.startDate,
        lastDate: parsed.lastDate,
        expectedReturnDate: parsed.expectedReturnDate,
        reason: parsed.reason || subject || 'Leave request via email',
        pendingResponsibilities: parsed.pendingResponsibilities || 'Pending work listed in email',
        handoverPersonId: parsed.handoverPerson?.id,
        handoverPersonName: parsed.handoverPersonName || 'Unassigned',
        coveringResponsibilities: parsed.coveringResponsibilities || 'See email handover details',
        postReturnWork: parsed.postReturnWork || 'Complete catch-up tasks upon return',
        source: 'Email',
        sourceEmailMessageId: messageId || `mail-${Date.now()}`,
        clarificationNeeded:
          parsed.missingFields.length > 0
            ? `Clarification needed: ${parsed.missingFields.join(', ')}`
            : undefined,
      },
      user.name
    );

    appendAudit(
      db,
      'Leave Automation Agent',
      'HR',
      'LEAVE_EMAIL_PROCESSED',
      leave.requestCode,
      `Parsed email from ${parsed.matchedEmployee.email}; created Pending Approval request routed to Balaji.`
    );

    await dispatchEmailWithGate(db, {
      to: BALAJI_APPROVER.email,
      type: 'Leave Request',
      subject: `[Relooka Leave Email Processed] ${leave.employeeName} (${leave.requestCode})`,
      markdownBody: `An incoming leave email from **${leave.employeeName}** (\`${leave.officialEmail}\`) was processed into a **Pending Approval** request (${leave.startDate} to ${leave.lastDate}).`,
      dedupeKey: `leave-email-balaji-${leave.id}`,
    });

    saveDatabase(db);
    res.json({ leave, parsed, leaveRequests: db.leaveRequests, dashboard: computeLeaveDashboard(db) });
  });

  app.post('/api/leaves/poll-gmail', requireRoles('Admin', 'HR'), async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    const result = await pollGmailForLeaveRequests(db);
    appendAudit(
      db,
      user.name,
      user.role,
      'GMAIL_LEAVE_POLL',
      'Gmail Inbox',
      result.connected
        ? `Scanned ${result.scannedCount} email(s), imported ${result.imported.length} leave request(s).`
        : `Poll failed: ${result.error}`
    );
    saveDatabase(db);
    res.json({ ...result, leaveRequests: db.leaveRequests, dashboard: computeLeaveDashboard(db) });
  });

  // Final Leave Approval / Rejection — STRICTLY BALAJI ONLY
  app.post('/api/leaves/:id/decision', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { decision, comments } = req.body as { decision: 'Approved' | 'Rejected'; comments?: string };
    const leaveId = String(req.params.id);
    const db = loadDatabase();
    try {
      const updated = decideLeaveApproval(db, leaveId, decision, comments || '', user);
      appendAudit(
        db,
        user.name,
        user.role,
        `LEAVE_${decision.toUpperCase()}`,
        updated.requestCode,
        `Balaji ${decision.toLowerCase()} leave for ${updated.employeeName} (${updated.startDate}–${updated.lastDate}).`
      );

      // Notify requesting employee
      await dispatchEmailWithGate(db, {
        to: updated.officialEmail,
        type: 'Leave Approval',
        subject: `[Relooka Leave ${decision}] ${updated.requestCode} (${updated.startDate} to ${updated.lastDate})`,
        markdownBody: `Hi ${updated.employeeName},\n\nYour leave request **${updated.requestCode}** (${updated.startDate} to ${updated.lastDate}) has been **${decision}** by **Balaji (HR)**.\n- **Comments:** ${updated.approvalComments || 'None'}\n- **Expected Return Date:** ${updated.expectedReturnDate}`,
        dedupeKey: `leave-decision-${updated.id}-${decision}`,
      });

      saveDatabase(db);
      res.json({ leave: updated, leaveRequests: db.leaveRequests, dashboard: computeLeaveDashboard(db) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Approval failed';
      res.status(isBalajiApprover(user) ? 400 : 403).json({ error: msg });
    }
  });

  app.post('/api/leaves/:id/status', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { status, actualReturnDate } = req.body as {
      status: 'Cancelled' | 'On Leave' | 'Returned';
      actualReturnDate?: string;
    };
    const leaveId = String(req.params.id);
    const db = loadDatabase();
    try {
      const updated = updateLeaveLifecycleStatus(db, leaveId, status, user, actualReturnDate);
      appendAudit(
        db,
        user.name,
        user.role,
        `LEAVE_STATUS_${status.toUpperCase().replace(/\s+/g, '_')}`,
        updated.requestCode,
        `Updated ${updated.employeeName}'s leave status to ${status}.`
      );

      if (status === 'Returned') {
        const checklistText = updated.postReturnChecklist
          .map((item) => `- [${item.source}] ${item.title}`)
          .join('\n');
        await dispatchEmailWithGate(db, {
          to: updated.officialEmail,
          type: 'Return-to-Work',
          subject: `[Relooka Welcome Back] Post-Return Checklist (${updated.requestCode})`,
          markdownBody: `Welcome back, **${updated.employeeName}**!\nActual return date recorded: **${updated.actualReturnDate}**.\n\n### Your Post-Return Catch-Up Checklist\n${checklistText}`,
          dedupeKey: `leave-return-emp-${updated.id}-${updated.actualReturnDate}`,
        });
        await dispatchEmailWithGate(db, {
          to: BALAJI_APPROVER.email,
          type: 'Return-to-Work',
          subject: `[Relooka Return Notice] ${updated.employeeName} returned on ${updated.actualReturnDate}`,
          markdownBody: `**${updated.employeeName}** has returned from leave (${updated.requestCode}). Generated ${updated.postReturnChecklist.length} catch-up item(s).`,
          dedupeKey: `leave-return-balaji-${updated.id}-${updated.actualReturnDate}`,
        });
      }

      saveDatabase(db);
      res.json({ leave: updated, leaveRequests: db.leaveRequests, dashboard: computeLeaveDashboard(db) });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Status update failed' });
    }
  });

  app.post('/api/leaves/:id/handovers/:handoverId/respond', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { acceptanceStatus, note } = req.body as {
      acceptanceStatus: 'Accepted' | 'Declined';
      note?: string;
    };
    const db = loadDatabase();
    const leave = db.leaveRequests.find((l) => l.id === req.params.id);
    if (!leave) {
      res.status(404).json({ error: 'Leave request not found' });
      return;
    }
    const ho = leave.handovers.find((h) => h.id === req.params.handoverId);
    if (!ho) {
      res.status(404).json({ error: 'Handover item not found' });
      return;
    }
    const isCovering = user.employeeId === ho.coveringEmployeeId || isBalajiApprover(user) || user.role === 'Admin';
    if (!isCovering) {
      res.status(403).json({ error: 'Only the designated covering employee or Balaji/Admin can acknowledge this handover.' });
      return;
    }
    ho.acceptanceStatus = acceptanceStatus;
    ho.acceptedAt = new Date().toISOString();
    ho.acceptanceNote = note;
    leave.auditHistory.push({
      action: `HANDOVER_${acceptanceStatus.toUpperCase()}`,
      actor: user.name,
      actorEmail: user.email,
      timestamp: ho.acceptedAt,
      comment: note || `${ho.coveringEmployeeName} ${acceptanceStatus.toLowerCase()} coverage.`,
    });
    appendAudit(db, user.name, user.role, 'HANDOVER_RESPONSE', leave.requestCode, `${acceptanceStatus}: ${ho.taskOrResponsibility}`);
    saveDatabase(db);
    res.json({ leave, leaveRequests: db.leaveRequests });
  });

  app.post('/api/leaves/:id/return-checklist/:itemId', requireAuth, (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    const leave = db.leaveRequests.find((l) => l.id === req.params.id);
    if (!leave) {
      res.status(404).json({ error: 'Leave request not found' });
      return;
    }
    if (user.employeeId !== leave.employeeId && !isBalajiApprover(user) && user.role !== 'Admin') {
      res.status(403).json({ error: 'Not authorized to update this post-return checklist.' });
      return;
    }
    const item = leave.postReturnChecklist.find((p) => p.id === req.params.itemId);
    if (!item) {
      res.status(404).json({ error: 'Checklist item not found' });
      return;
    }
    item.completed = !item.completed;
    item.completedAt = item.completed ? new Date().toISOString() : undefined;
    appendAudit(db, user.name, user.role, 'POST_RETURN_TASK_TOGGLE', leave.requestCode, `${item.completed ? 'Completed' : 'Reopened'}: ${item.title}`);
    saveDatabase(db);
    res.json({ leave, leaveRequests: db.leaveRequests });
  });

  app.put('/api/leaves/policy', requireRoles('Admin', 'HR'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const policy = req.body as LeavePolicyConfig;
    const db = loadDatabase();
    db.leavePolicy = {
      ...policy,
      finalApproverName: BALAJI_APPROVER.name,
      finalApproverEmail: BALAJI_APPROVER.email,
    };
    appendAudit(db, user.name, user.role, 'LEAVE_POLICY_UPDATE', 'LeavePolicy', 'Updated leave policy configuration');
    saveDatabase(db);
    res.json({ leavePolicy: db.leavePolicy });
  });

  // =========================================================================
  // PHASE 5: GOOGLE DRIVE EXTRACTION & WORK VERIFICATION
  // =========================================================================
  app.get('/api/drive/live-files', requireAuth, async (_req, res) => {
    const db = loadDatabase();
    const result = await scanDriveFolderAndExtract(db);
    saveDatabase(db);
    res.json(result);
  });

  app.post('/api/drive/verify', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    try {
      const submission = await verifyWorkSubmission(db, req.body);
      appendAudit(
        db,
        user.name,
        user.role,
        'AI_VERIFY_SUBMISSION',
        submission.employeeName,
        `${submission.trafficLight} (${submission.aiVerificationStatus}): ${submission.fileName}`
      );
      saveDatabase(db);
      res.json({ submission, workSubmissions: db.workSubmissions });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Verification failed' });
    }
  });

  app.post('/api/drive/override', requireRoles('Admin', 'HR', 'Manager'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { submissionId, trafficLight, reason } = req.body as {
      submissionId: string;
      trafficLight: TrafficLight;
      reason: string;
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
            aiOriginalResult: s.aiOriginalResult || {
              trafficLight: s.trafficLight,
              aiVerificationStatus: s.aiVerificationStatus,
              aiExplanation: s.aiExplanation,
            },
            trafficLight,
            managerOverride: {
              trafficLight,
              reason: reason.trim(),
              reviewer: user.name,
              timestamp: new Date().toISOString(),
            },
          }
        : s
    );
    appendAudit(db, user.name, user.role, 'OVERRIDE_VERIFICATION', submissionId, `Set ${trafficLight}: ${reason}`);
    saveDatabase(db);
    res.json({ workSubmissions: db.workSubmissions });
  });

  // =========================================================================
  // PHASE 6: GOOGLE SHEETS LIVE SYNC & CSV EXPORTS
  // =========================================================================
  app.post('/api/sheets/sync', requireRoles('Admin', 'HR', 'Manager'), async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { tabs } = req.body as { tabs?: string[] };
    const db = loadDatabase();
    const record = await syncLiveGoogleSheets(db, user.name, tabs);
    appendAudit(
      db,
      user.name,
      user.role,
      'GOOGLE_SHEETS_SYNC',
      db.organization.spreadsheetId,
      `${record.status}: ${record.tabsSynced.length} tabs, ${record.rowsWritten} rows`
    );
    saveDatabase(db);
    res.json({ syncRecord: record, sheetsSyncLogs: db.sheetsSyncLogs });
  });

  app.get('/api/sheets/export/:tab', requireAuth, (req, res) => {
    const db = loadDatabase();
    const tab = String(req.params.tab);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const matrices = buildAllSheetsMatrices(db);

    const slugMap: Record<string, string> = {
      master: 'Master Employee Tracker',
      'daily-log': 'Daily Work Log',
      'daily-deliverables': 'Daily Deliverables',
      'leave-register': 'Leave Register',
      performance: 'Performance Records',
    };

    let rows: string[][] = [];
    if (slugMap[tab]) {
      const mat = matrices.find((m) => m.tabName === slugMap[tab]);
      if (mat) rows = [mat.headers, ...mat.rows];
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
    } else if (tab.startsWith('employee-')) {
      const empId = tab.replace('employee-', '');
      const emp = db.employees.find((e) => e.id === empId);
      const mat = emp ? matrices.find((m) => m.tabName === emp.name.slice(0, 30)) : undefined;
      if (mat) rows = [mat.headers, ...mat.rows];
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

  // =========================================================================
  // PHASE 7 & 9: AI TASK / KPI RECOMMENDATIONS & 9-BOX TALENT GRID
  // =========================================================================
  app.post('/api/tasks/recommend', requireRoles('Admin', 'HR', 'Manager'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { employeeId } = req.body as { employeeId?: string };
    const db = loadDatabase();
    const targets = employeeId ? db.employees.filter((e) => e.id === employeeId) : db.employees;

    const created: DailyTask[] = [];
    const today = new Date().toISOString().slice(0, 10);

    targets.forEach((emp) => {
      const empKpi = db.kpis.find((k) => k.employeeId === emp.id);
      const alreadyToday = db.dailyTasks.some((t) => t.employeeId === emp.id && t.date === today);
      if (alreadyToday) return;

      const task: DailyTask = {
        id: `dt-${Date.now()}-${emp.id}`,
        taskCode: `TSK-${today.replace(/-/g, '')}-${emp.employeeCode}`,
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
    appendAudit(db, user.name, user.role, 'RECOMMEND_DAILY_TASKS', `${created.length} tasks`, 'Generated role-aligned daily tasks awaiting manager approval');
    saveDatabase(db);
    res.json({ createdCount: created.length, dailyTasks: db.dailyTasks });
  });

  app.post('/api/kpis/recommend', requireRoles('Admin', 'HR', 'Manager'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { employeeId } = req.body as { employeeId?: string };
    const db = loadDatabase();
    const emp = db.employees.find((e) => e.id === employeeId) || db.employees[0];
    if (!emp) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    const existingKpiTitles = new Set(db.kpis.filter((k) => k.employeeId === emp.id).map((k) => k.kpiMetric.toLowerCase()));
    const suggestionTitle = `Weekly Sunday Handover Evidence Compliance (${emp.role})`;
    if (existingKpiTitles.has(suggestionTitle.toLowerCase())) {
      res.json({ created: null, kpis: db.kpis, note: 'Role KPI suggestion already exists.' });
      return;
    }
    const suggested: KpiKraItem = {
      id: `kpi-ai-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      role: emp.role,
      kraTitle: 'Weekly Operating Rhythm & Central Folder Evidence',
      kpiMetric: suggestionTitle,
      target: 4,
      current: 0,
      unit: 'weeks',
      weightPercent: 20,
      dueDate: '2026-12-31',
      antiGamingGuardrail: 'Must be uploaded to Relooka Drive before Sunday review; requires manager approval.',
      status: 'On Track',
      approvedByManager: false,
      aiRecommended: true,
      lastUpdated: new Date().toISOString().slice(0, 10),
    };
    db.kpis = [suggested, ...db.kpis];
    appendAudit(db, user.name, user.role, 'AI_SUGGEST_KPI', emp.name, `Suggested KPI "${suggestionTitle}" awaiting manager approval.`);
    saveDatabase(db);
    res.json({ created: suggested, kpis: db.kpis });
  });

  app.put('/api/performance/nine-box', requireRoles('Admin', 'HR', 'Manager'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const entry = req.body as NineBoxEntry;
    const db = loadDatabase();
    const idx = db.nineBoxGrid.findIndex((n) => n.employeeId === entry.employeeId);
    const updatedEntry: NineBoxEntry = {
      ...entry,
      updatedBy: user.name,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    if (idx >= 0) db.nineBoxGrid[idx] = updatedEntry;
    else db.nineBoxGrid.push(updatedEntry);
    appendAudit(db, user.name, user.role, 'UPDATE_NINE_BOX', entry.employeeName, `Perf: ${entry.performance}, Pot: ${entry.potential}`);
    saveDatabase(db);
    res.json({ nineBoxGrid: db.nineBoxGrid });
  });

  app.post('/api/feedback', requireRoles('Admin', 'HR', 'Manager'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const fb = req.body as Omit<QuarterlyFeedback, 'id' | 'date'>;
    if (fb.reviewerId === fb.employeeId || user.employeeId === fb.employeeId) {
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
    appendAudit(db, user.name, user.role, 'SUBMIT_QUARTERLY_FEEDBACK', fb.employeeName, `Quarter ${fb.quarter}`);
    saveDatabase(db);
    res.json({ feedback: entry, quarterlyFeedbacks: db.quarterlyFeedbacks });
  });

  // =========================================================================
  // PHASE 8: DAILY EMAIL NOTIFICATIONS (BALAJI EXCLUSIVE MGMT SUMMARY + TEST GATE)
  // =========================================================================
  app.post('/api/notifications/approve-test', requireRoles('Admin', 'HR'), (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const db = loadDatabase();
    db.notificationConfig.testEmailApproved = true;
    db.notificationConfig.testEmailApprovedAt = new Date().toISOString();
    db.notificationConfig.testEmailApprovedBy = user.name;
    appendAudit(db, user.name, user.role, 'APPROVE_TEST_EMAIL', BALAJI_APPROVER.email, 'Approved automated notifications after test verification.');
    saveDatabase(db);
    res.json({ notificationConfig: db.notificationConfig });
  });

  app.post('/api/notifications/send', requireRoles('Admin', 'HR'), async (req, res) => {
    const user = (req as express.Request & { authUser: AuthUser }).authUser;
    const { type } = req.body as {
      type: 'Test Email' | 'Daily Assignment' | 'Daily Deliverables Reminder' | 'Management Summary';
    };
    const db = loadDatabase();
    const today = getTodayKolkataDate();

    if (type === 'Test Email') {
      await dispatchEmailWithGate(db, {
        to: BALAJI_APPROVER.email,
        type: 'Test Email',
        subject: `[Relooka PeopleOS] Test Notification Verification (${today})`,
        markdownBody: `Hi Balaji,\n\nThis is a configuration verification email for Relooka HR AI Agent.\n- **Exclusive Management Summary Recipient:** ${BALAJI_APPROVER.email}\n- **Final Leave Approver:** Balaji\n- **Timezone:** ${db.notificationConfig.timezone}`,
        isTestEmail: true,
      });
    } else if (type === 'Management Summary') {
      await dispatchEmailWithGate(db, {
        to: BALAJI_APPROVER.email,
        type: 'Management Summary',
        subject: `[Relooka Daily Management Summary] ${today} (${db.notificationConfig.timezone})`,
        markdownBody: buildBalajiManagementSummary(db),
        dedupeKey: `mgmt-${today}-${BALAJI_APPROVER.email}`,
      });
    } else if (type === 'Daily Deliverables Reminder') {
      const validEmployees = db.employees.filter(
        (e) => e.emailVerified !== false && e.email.includes('@') && e.status !== 'Offboarded' && e.status !== 'Discontinued'
      );
      for (const emp of validEmployees) {
        await dispatchEmailWithGate(db, {
          to: emp.email,
          type: 'Daily Deliverables Reminder',
          subject: `[Relooka Daily Deliverables Reminder] ${today} IST — Submit 7-Section Report`,
          markdownBody: buildEmployeeDailyNotification(db, emp.id),
          dedupeKey: `ddr-reminder-${today}-${emp.id}`,
        });
      }
    } else {
      const validEmployees = db.employees.filter(
        (e) => e.emailVerified !== false && e.email.includes('@') && e.status !== 'Offboarded' && e.status !== 'Discontinued'
      );
      for (const emp of validEmployees) {
        await dispatchEmailWithGate(db, {
          to: emp.email,
          type: 'Daily Assignment',
          subject: `[Relooka] Your Daily Tasks & Updates — ${today}`,
          markdownBody: buildEmployeeDailyNotification(db, emp.id),
          dedupeKey: `daily-${today}-${emp.id}`,
        });
      }
      // Also send Balaji's management summary in the daily batch
      await dispatchEmailWithGate(db, {
        to: BALAJI_APPROVER.email,
        type: 'Management Summary',
        subject: `[Relooka Daily Management Summary] ${today} (${db.notificationConfig.timezone})`,
        markdownBody: buildBalajiManagementSummary(db),
        dedupeKey: `mgmt-${today}-${BALAJI_APPROVER.email}`,
      });
    }

    appendAudit(db, user.name, user.role, 'TRIGGER_EMAIL_DISPATCH', type, 'Executed email notification batch with dedup & Balaji exclusivity');
    saveDatabase(db);
    res.json({ emailLogs: db.emailLogs, notificationConfig: db.notificationConfig });
  });

  // =========================================================================
  // PHASE 4: CENTRAL AI HR AGENT
  // =========================================================================
  app.post('/api/agent/chat', requireAuth, async (req, res) => {
    try {
      const user = (req as express.Request & { authUser: AuthUser }).authUser;
      const { message, apiKey, confirmAction, history, activeModule } = req.body as {
        message?: string;
        apiKey?: string;
        confirmAction?: boolean;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        activeModule?: string;
      };
      if (!message || !message.trim()) {
        res.status(400).json({ error: 'Message is required' });
        return;
      }
      const db = loadDatabase();
      const result = await runHrAgent(message, db, apiKey, user, Boolean(confirmAction), {
        history,
        activeModule,
      });
      res.json({
        ...result,
        db: result.mutated ? sanitizeDatabaseForUser(loadDatabase(), user) : undefined,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'HR Agent failed to process request',
      });
    }
  });

  // Serve production build if present
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isMainModule || process.env.NODE_ENV !== 'test') {
  const PORT = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[Relooka HR Agent API] listening on http://localhost:${PORT}`);
  });
}
