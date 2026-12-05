import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { HrDatabase } from '../shared/types.js';
import { createSeedDatabase } from './seed.js';

function getDataDir(): string {
  return process.env.HR_DATA_DIR
    ? path.resolve(process.env.HR_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
}

function getDbPath(): string {
  return process.env.HR_DB_PATH
    ? path.resolve(process.env.HR_DB_PATH)
    : path.join(getDataDir(), 'hr-database.json');
}

export function getOrCreateSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const secretFile = path.join(dir, '.session-secret');
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, 'utf-8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretFile, generated, { encoding: 'utf-8', mode: 0o600 });
  return generated;
}

function applyVerifiedMigrations(parsed: Partial<HrDatabase>, seed: HrDatabase): HrDatabase {
  const merged: HrDatabase = {
    ...seed,
    ...parsed,
    organization: {
      ...seed.organization,
      ...(parsed.organization || {}),
      name: seed.organization.name,
      stage: seed.organization.stage,
      spreadsheetId: seed.organization.spreadsheetId,
      spreadsheetUrl: seed.organization.spreadsheetUrl,
      finalLeaveApprover: seed.organization.finalLeaveApprover,
      hrLeads: seed.organization.hrLeads,
    },
    leavePolicy: {
      ...seed.leavePolicy,
      ...(parsed.leavePolicy || {}),
      finalApproverName: seed.leavePolicy.finalApproverName,
      finalApproverEmail: seed.leavePolicy.finalApproverEmail,
    },
    notificationConfig: {
      ...seed.notificationConfig,
      ...(parsed.notificationConfig || {}),
      senderEmail:
        !parsed.notificationConfig?.senderEmail ||
        parsed.notificationConfig.senderEmail === 'akapoor.kapoor73@gmail.com'
          ? 'gnanabalaji1195@gmail.com'
          : parsed.notificationConfig.senderEmail,
      // Management confirmation: send daily summaries exclusively to Balaji
      adminEmails: ['gnanabalaji1195@gmail.com'],
    },
  };

  // Migrate verified emails from Google Sheets Sheet1 without overwriting custom edits to other fields
  const seedById = new Map(seed.employees.map((e) => [e.id, e]));
  merged.employees = (merged.employees || []).map((emp) => {
    const s = seedById.get(emp.id);
    if (!s) return emp;
    const hasPlaceholder =
      !emp.email ||
      emp.email.includes('Not recorded') ||
      (emp.id === 'emp-balaji' && emp.email === 'relooka.core@gmail.com');
    return {
      ...emp,
      email: hasPlaceholder ? s.email : emp.email,
      emailVerified: emp.emailVerified ?? s.emailVerified,
      instaHandle: emp.instaHandle ?? s.instaHandle,
      linkedinUrl: emp.linkedinUrl ?? s.linkedinUrl,
    };
  });

  // Ensure AI & ML department exists with AI Engineer role, remove deprecated Cybersecurity role, and map Arnav Anand
  merged.departments = merged.departments.map((d) => {
    if (d.id === 'dept-tech') {
      return { ...d, roles: d.roles.filter((r) => r.id !== 'role-sec' && r.title !== 'Cybersecurity & Fraud Detection Expert') };
    }
    if (d.id === 'dept-aiml' || d.name === 'AI & ML') {
      return {
        ...d,
        roles: d.roles.map((r) => (r.id === 'role-aiml' ? { ...r, title: 'AI Engineer' } : r)),
      };
    }
    return d;
  });
  if (!merged.departments.some((d) => d.id === 'dept-aiml' || d.name === 'AI & ML')) {
    const aimlDept = seed.departments.find((d) => d.id === 'dept-aiml');
    if (aimlDept) merged.departments = [...merged.departments, aimlDept];
  }
  merged.employees = merged.employees.map((emp) =>
    emp.id === 'emp-arnav'
      ? { ...emp, department: 'AI & ML', role: 'AI Engineer' }
      : emp
  );
  merged.workSubmissions = (merged.workSubmissions || []).map((s) =>
    s.employeeId === 'emp-arnav' ? { ...s, department: 'AI & ML' } : s
  );
  merged.kpis = (merged.kpis || []).map((k) =>
    k.employeeId === 'emp-arnav' ? { ...k, role: 'AI Engineer' } : k
  );
  merged.learningPlans = (merged.learningPlans || []).map((l) =>
    l.employeeId === 'emp-arnav' ? { ...l, role: 'AI Engineer' } : l
  );
  merged.appraisals = (merged.appraisals || []).map((a) =>
    a.employeeId === 'emp-arnav' ? { ...a, role: 'AI Engineer' } : a
  );
  merged.nineBoxGrid = (merged.nineBoxGrid || []).map((n) =>
    n.employeeId === 'emp-arnav' ? { ...n, role: 'AI Engineer' } : n
  );

  // Ensure Rahul Gugulothu (verified in Sheet1) exists in employees
  if (!merged.employees.some((e) => e.id === 'emp-rahul')) {
    const rahul = seedById.get('emp-rahul');
    if (rahul) merged.employees.push(rahul);
  }

  // Ensure new collections exist cleanly
  if (!Array.isArray(merged.leaveRequests)) merged.leaveRequests = [];
  if (!Array.isArray(merged.weeklyDeliverables) || merged.weeklyDeliverables.length === 0) {
    merged.weeklyDeliverables = seed.weeklyDeliverables;
  }
  if (!Array.isArray(merged.monthlyAppraisals) || merged.monthlyAppraisals.length === 0) {
    merged.monthlyAppraisals = seed.monthlyAppraisals;
  }
  if (!Array.isArray(merged.nineBoxGrid) || merged.nineBoxGrid.length === 0) {
    merged.nineBoxGrid = seed.nineBoxGrid;
  }
  if (!Array.isArray(merged.sheetsSyncLogs)) merged.sheetsSyncLogs = [];
  if (!Array.isArray(merged.dailyDeliverables)) merged.dailyDeliverables = [];
  if (!Array.isArray(merged.deliverableHelpRequests)) merged.deliverableHelpRequests = [];
  if (!Array.isArray(merged.agentActivityLogs)) merged.agentActivityLogs = seed.agentActivityLogs;

  // Refresh integration descriptions from seed while keeping lastChecked/status if connected
  const seedIntMap = new Map(seed.integrations.map((i) => [i.id, i]));
  merged.integrations = seed.integrations.map((si) => {
    const existing = (parsed.integrations || []).find((i) => i.id === si.id);
    if (!existing) return si;
    return {
      ...si,
      status: existing.status === 'Connected' ? 'Connected' : si.status,
      lastChecked: existing.lastChecked || si.lastChecked,
    };
  });
  for (const existing of parsed.integrations || []) {
    if (!seedIntMap.has(existing.id)) merged.integrations.push(existing);
  }

  return merged;
}

export function loadDatabase(): HrDatabase {
  const dataDir = getDataDir();
  const dbPath = getDbPath();
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(dbPath)) {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(dbPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<HrDatabase>;
    const seed = createSeedDatabase();
    return applyVerifiedMigrations(parsed, seed);
  } catch {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(db: HrDatabase): void {
  const dataDir = getDataDir();
  const dbPath = getDbPath();
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const tmpPath = `${dbPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, dbPath);
}

export function resetDatabase(): HrDatabase {
  const seed = createSeedDatabase();
  saveDatabase(seed);
  return seed;
}

export function backupDatabase(): string {
  const dataDir = getDataDir();
  const backupDir = path.join(dataDir, 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  const db = loadDatabase();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(backupDir, `hr-database-${stamp}.json`);
  fs.writeFileSync(outPath, JSON.stringify(db, null, 2), 'utf-8');
  return outPath;
}
