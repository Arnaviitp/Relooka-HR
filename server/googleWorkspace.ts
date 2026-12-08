import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AuthenticityLabel,
  DailyDeliverableReport,
  DailyTask,
  EmailLogEntry,
  HrDatabase,
  LeaveRequest,
  SheetsSyncRecord,
  TrafficLight,
  WorkSubmission,
} from '../shared/types.js';
import { BALAJI_APPROVER, computeLeaveDashboard, parseLeaveEmailContent, createLeaveRequest } from './leaveService.js';
import {
  getTodayKolkataDate,
  getUploadedEvidenceFileMeta,
  serializeReportToMarkdown,
} from './dailyDeliverablesService.js';

const execFileAsync = promisify(execFile);
const DRIVE_FOLDER_ID = '1o-OsgbFI9evmj7qJ28LrbG7b7stb-y-M';

type WorkspaceCliTool = 'gsheets' | 'gdrive' | 'gmail' | 'gcalendar' | 'gdocs' | 'gslides';

function resolveWorkspaceCli(tool: WorkspaceCliTool): {
  command: string;
  prefixArgs: string[];
  shell: boolean;
} {
  if (process.platform !== 'win32') {
    return { command: tool, prefixArgs: [], shell: false };
  }

  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const userProfile = process.env.USERPROFILE || process.env.HOME || '';
  const appDataDir =
    process.env.ANTIGRAVITY_APP_DATA_DIR ||
    (userProfile ? path.join(userProfile, '.gemini', 'antigravity') : '');

  const candidates: string[] = [];
  for (const dir of pathDirs) {
    candidates.push(path.join(dir, `${tool}.exe`));
    candidates.push(path.join(dir, `${tool}.cmd`));
  }
  if (appDataDir) {
    candidates.push(path.join(appDataDir, 'bin', `${tool}.cmd`));
  }
  if (userProfile) {
    candidates.push(
      path.join(userProfile, '.gemini', 'config', 'plugins', tool, 'skills', tool, 'scripts', `${tool}.cmd`)
    );
  }

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    if (candidate.toLowerCase().endsWith('.exe')) {
      return { command: candidate, prefixArgs: [], shell: false };
    }
    try {
      const content = fs.readFileSync(candidate, 'utf-8');
      const match = content.match(/@?"([^"\r\n]+language_server\.exe)"\s+plugin-cli\s+(\S+)/i);
      if (match && fs.existsSync(match[1])) {
        return { command: match[1], prefixArgs: ['plugin-cli', tool], shell: false };
      }
    } catch {
      // Fall through to shell execution of .cmd
    }
    return { command: candidate, prefixArgs: [], shell: true };
  }

  return { command: tool, prefixArgs: [], shell: true };
}

async function execWorkspaceCli(
  tool: WorkspaceCliTool,
  args: string[],
  options: { timeout?: number } = {}
): Promise<{ stdout: string; stderr: string }> {
  const { command, prefixArgs, shell } = resolveWorkspaceCli(tool);
  const fullArgs = [...prefixArgs, ...args];
  if (shell && process.platform === 'win32') {
    const quotedCmd = command.includes(' ') && !command.startsWith('"') ? `"${command}"` : command;
    const quotedArgs = fullArgs.map((arg) =>
      /[\s"&|<>^()']/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg
    );
    return execFileAsync(quotedCmd, quotedArgs, { ...options, shell: true });
  }
  return execFileAsync(command, fullArgs, { ...options, shell });
}

function getCacheDir(sub: string): string {
  const base = process.env.HR_DATA_DIR
    ? path.resolve(process.env.HR_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
  const dir = path.join(base, sub);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function logAgentActivity(
  db: HrDatabase,
  entry: Omit<HrDatabase['agentActivityLogs'][number], 'id' | 'timestamp'>
) {
  db.agentActivityLogs = [
    {
      id: `agl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    },
    ...(db.agentActivityLogs || []),
  ].slice(0, 300);
}

export function extractGoogleFileId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (/^[A-Za-z0-9_-]{20,}$/.test(trimmed)) return trimmed;
  const m =
    trimmed.match(/\/d\/([A-Za-z0-9_-]{15,})/) ||
    trimmed.match(/\/folders\/([A-Za-z0-9_-]{15,})/) ||
    trimmed.match(/[?&]id=([A-Za-z0-9_-]{15,})/);
  return m ? m[1] : null;
}

async function extractLocalFileText(filePath: string): Promise<{ text: string; hash: string }> {
  const buf = fs.readFileSync(filePath);
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  const ext = path.extname(filePath).toLowerCase();

  if (ext === '.txt' || ext === '.md' || ext === '.csv' || ext === '.json') {
    return { text: buf.toString('utf-8').slice(0, 4000), hash };
  }

  // Use Python stdlib / openpyxl / pypdf when available for docx, xlsx, pdf inspection
  if (ext === '.docx' || ext === '.xlsx' || ext === '.pdf') {
    try {
      const pyScript = `
import sys, os
p = sys.argv[1]
ext = os.path.splitext(p)[1].lower()
if ext == '.docx':
    import zipfile, xml.etree.ElementTree as ET
    with zipfile.ZipFile(p) as z:
        tree = ET.fromstring(z.read('word/document.xml'))
    ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    lines = [''.join([t.text for t in el.findall('.//w:t', ns) if t.text]) for el in tree.findall('.//w:p', ns)]
    print('\\n'.join([l for l in lines if l])[:3500])
elif ext == '.xlsx':
    import openpyxl
    wb = openpyxl.load_workbook(p, data_only=True)
    out = []
    for name in wb.sheetnames[:4]:
        ws = wb[name]
        out.append('Sheet: ' + name)
        for r in range(1, min(ws.max_row+1, 15)):
            vals = [str(ws.cell(r, c).value or '') for c in range(1, min(ws.max_column+1, 8))]
            if any(vals): out.append(' | '.join(vals))
    print('\\n'.join(out)[:3500])
elif ext == '.pdf':
    import pypdf
    reader = pypdf.PdfReader(p)
    print('\\n'.join([page.extract_text() or '' for page in reader.pages[:3]])[:3500])
`;
      const { stdout } = await execFileAsync('python', ['-c', pyScript, filePath], { timeout: 8000 });
      return { text: stdout.trim(), hash };
    } catch {
      return { text: '', hash };
    }
  }
  return { text: '', hash };
}

export interface DriveScanFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  extractedPreview?: string;
  contentHash?: string;
  duplicateOf?: string;
}

/**
 * Lists files in the authorized Relooka Drive folder and extracts readable previews
 * without altering original Drive files.
 */
export async function scanDriveFolderAndExtract(db: HrDatabase): Promise<{
  connected: boolean;
  folderId: string;
  files: DriveScanFile[];
  error?: string;
}> {
  try {
    const { stdout } = await execWorkspaceCli(
      'gdrive',
      ['readonly', 'ls', DRIVE_FOLDER_ID, '--json'],
      { timeout: 15000 }
    );
    const rawFiles = JSON.parse(stdout) as DriveScanFile[];
    const cacheDir = getCacheDir('.drive_cache');
    const seenHashes = new Map<string, string>();
    const enriched: DriveScanFile[] = [];

    for (const f of rawFiles) {
      const item: DriveScanFile = { ...f };
      try {
        const safeName = f.name.replace(/[^A-Za-z0-9._-]/g, '_');
        if (f.mimeType === 'application/vnd.google-apps.document') {
          const outPath = path.join(cacheDir, `${f.id}-${safeName}.txt`);
          await execWorkspaceCli('gdrive', ['readonly', 'export', f.id, outPath, '--format', 'txt'], {
            timeout: 15000,
          });
          const { text, hash } = await extractLocalFileText(outPath);
          item.extractedPreview = text.slice(0, 600);
          item.contentHash = hash;
        } else if (f.mimeType === 'application/vnd.google-apps.spreadsheet') {
          const outPath = path.join(cacheDir, `${f.id}-${safeName}.csv`);
          await execWorkspaceCli('gdrive', ['readonly', 'export', f.id, outPath, '--format', 'csv'], {
            timeout: 15000,
          });
          const { text, hash } = await extractLocalFileText(outPath);
          item.extractedPreview = text.slice(0, 600);
          item.contentHash = hash;
        } else if (!f.mimeType.includes('folder')) {
          const outPath = path.join(cacheDir, `${f.id}-${safeName}`);
          await execWorkspaceCli('gdrive', ['readonly', 'download', f.id, '--out', outPath], {
            timeout: 15000,
          });
          const { text, hash } = await extractLocalFileText(outPath);
          item.extractedPreview = text.slice(0, 600);
          item.contentHash = hash;
        }
        if (item.contentHash) {
          if (seenHashes.has(item.contentHash)) {
            item.duplicateOf = seenHashes.get(item.contentHash);
          } else {
            seenHashes.set(item.contentHash, f.name);
          }
        }
      } catch {
        // Keep metadata even if binary download/export cannot be extracted
      }
      enriched.push(item);
    }

    const driveInt = db.integrations.find((i) => i.id === 'gdrive');
    if (driveInt) {
      driveInt.status = 'Connected (CLI)';
      driveInt.lastChecked = new Date().toISOString().slice(0, 10);
      driveInt.note = `Verified ${enriched.length} Drive files with local read-only content extraction.`;
    }
    logAgentActivity(db, {
      actor: 'Drive Verification Agent',
      actionType: 'DRIVE_FOLDER_SCAN',
      category: 'Drive',
      target: DRIVE_FOLDER_ID,
      result: 'Success',
      requiresApproval: false,
      details: `Scanned ${enriched.length} files in Relooka Drive folder.`,
    });

    return { connected: true, folderId: DRIVE_FOLDER_ID, files: enriched };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google Drive CLI unavailable.';
    logAgentActivity(db, {
      actor: 'Drive Verification Agent',
      actionType: 'DRIVE_FOLDER_SCAN',
      category: 'Drive',
      target: DRIVE_FOLDER_ID,
      result: 'Error',
      requiresApproval: false,
      details: msg,
    });
    return { connected: false, folderId: DRIVE_FOLDER_ID, files: [], error: msg };
  }
}

export interface VerifyWorkInput {
  employeeId: string;
  assignedTask: string;
  expectedOutput: string;
  submissionLink: string;
  fileName: string;
  contentNotes?: string;
  dueDate?: string;
}

/**
 * Verifies a submitted work item against expected deliverables and Drive evidence.
 * Enforces NOT_DUE before deadline and honest authenticity limitations.
 */
export async function verifyWorkSubmission(
  db: HrDatabase,
  input: VerifyWorkInput
): Promise<WorkSubmission> {
  const emp = db.employees.find((e) => e.id === input.employeeId);
  if (!emp) {
    throw new Error('Employee not found');
  }

  const today = new Date().toISOString().slice(0, 10);
  const hasLink = Boolean(input.submissionLink && input.submissionLink.trim().startsWith('http'));
  const hasContent = Boolean(input.contentNotes && input.contentNotes.trim().length >= 20);
  const notYetDue = Boolean(input.dueDate && input.dueDate > today && !hasLink && !hasContent);

  const missingItems: string[] = [];
  const limitations: string[] = [];
  let contentInspected = false;
  let metadataChecked = false;
  let versionOrModifiedTime: string | undefined;
  let extractedText = '';
  let duplicateDetected = false;

  const driveFileId = hasLink ? extractGoogleFileId(input.submissionLink) : null;
  if (driveFileId) {
    try {
      const { stdout } = await execWorkspaceCli(
        'gdrive',
        ['readonly', 'info', driveFileId, '--json'],
        { timeout: 10000 }
      );
      const info = JSON.parse(stdout) as { name?: string; modifiedTime?: string; mimeType?: string };
      metadataChecked = true;
      versionOrModifiedTime = info.modifiedTime;

      const cacheDir = getCacheDir('.drive_cache');
      const safe = (info.name || driveFileId).replace(/[^A-Za-z0-9._-]/g, '_');
      if (info.mimeType === 'application/vnd.google-apps.document') {
        const outPath = path.join(cacheDir, `${driveFileId}-${safe}.txt`);
        await execWorkspaceCli('gdrive', ['readonly', 'export', driveFileId, outPath, '--format', 'txt'], {
          timeout: 12000,
        });
        const ext = await extractLocalFileText(outPath);
        extractedText = ext.text;
        contentInspected = extractedText.length > 0;
      } else if (info.mimeType === 'application/vnd.google-apps.spreadsheet') {
        const outPath = path.join(cacheDir, `${driveFileId}-${safe}.csv`);
        await execWorkspaceCli('gdrive', ['readonly', 'export', driveFileId, outPath, '--format', 'csv'], {
          timeout: 12000,
        });
        const ext = await extractLocalFileText(outPath);
        extractedText = ext.text;
        contentInspected = extractedText.length > 0;
      } else if (info.mimeType && !info.mimeType.includes('folder')) {
        const outPath = path.join(cacheDir, `${driveFileId}-${safe}`);
        await execWorkspaceCli('gdrive', ['readonly', 'download', driveFileId, '--out', outPath], {
          timeout: 12000,
        });
        const ext = await extractLocalFileText(outPath);
        extractedText = ext.text;
        contentInspected = extractedText.length > 0;
      } else {
        limitations.push('Submission URL points to a folder rather than a specific deliverable file.');
      }
    } catch {
      limitations.push(
        'Could not inspect Drive file content via CLI (link may be external, restricted, or folder-level).'
      );
    }
  } else if (hasLink) {
    limitations.push('Non-Drive URL provided; automated Drive file extraction not possible.');
  }

  // Check duplicate submission links/names
  duplicateDetected = db.workSubmissions.some(
    (s) =>
      s.employeeId === emp.id &&
      ((hasLink && s.submissionLink === input.submissionLink && s.assignedTask !== input.assignedTask) ||
        (input.fileName && s.fileName.toLowerCase() === input.fileName.toLowerCase() && s.assignedTask !== input.assignedTask))
  );
  if (duplicateDetected) {
    missingItems.push('Potential duplicate file/link previously submitted for a different task.');
  }

  // Keyword alignment check against expectedOutput
  const combinedEvidence = `${input.contentNotes || ''} ${extractedText}`.toLowerCase();
  const expectedKeywords = input.expectedOutput
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 5);
  const matchedKeywords = expectedKeywords.filter((kw) => combinedEvidence.includes(kw));
  const alignmentRatio =
    expectedKeywords.length === 0 ? 1 : matchedKeywords.length / expectedKeywords.length;

  let trafficLight: TrafficLight = 'RED';
  let aiVerificationStatus: AuthenticityLabel = 'Unable to Verify';

  if (notYetDue) {
    trafficLight = 'NOT_DUE';
    aiVerificationStatus = 'Unable to Verify';
    limitations.push(`Task deadline (${input.dueDate}) is in the future; marked Not Due.`);
  } else {
    if (!hasLink) missingItems.push('Valid Google Drive submission link is missing.');
    if (!hasContent && !contentInspected) {
      missingItems.push('Deliverable evidence notes or extractable file text is missing.');
    }
    if (duplicateDetected) {
      trafficLight = 'YELLOW';
      aiVerificationStatus = 'Requires Human Review';
    } else if (hasLink && (contentInspected || hasContent)) {
      if (alignmentRatio < 0.2 && expectedKeywords.length >= 3) {
        trafficLight = 'YELLOW';
        aiVerificationStatus = 'Requires Human Review';
        missingItems.push('Submitted content shows low keyword overlap with expected output.');
      } else if (contentInspected && metadataChecked) {
        trafficLight = 'GREEN';
        aiVerificationStatus = 'Verified';
      } else {
        // Link + notes provided, but Drive file content could not be directly extracted
        trafficLight = 'YELLOW';
        aiVerificationStatus = 'Requires Human Review';
        limitations.push(
          'Marked YELLOW / Requires Human Review: file upload/notes exist, but Drive content could not be independently verified without direct file extraction.'
        );
      }
    } else if (hasLink || hasContent) {
      trafficLight = 'YELLOW';
      aiVerificationStatus = 'Partially Verified';
    } else {
      trafficLight = 'RED';
      aiVerificationStatus = 'Unable to Verify';
    }
  }

  const aiExplanation =
    trafficLight === 'NOT_DUE'
      ? `Task is not due yet (deadline ${input.dueDate}). Neutral Not Due status assigned.`
      : trafficLight === 'GREEN'
      ? `Verified against expected output ("${input.expectedOutput}") via Drive content inspection and metadata check.`
      : `Flagged ${trafficLight} (${aiVerificationStatus}): ${[...missingItems, ...limitations].join(' ')}`;

  const submission: WorkSubmission = {
    id: `sub-${Date.now()}`,
    taskCode: `TSK-${today.replace(/-/g, '')}-${String(db.workSubmissions.length + 1).padStart(3, '0')}`,
    employeeId: emp.id,
    employeeName: emp.name,
    department: emp.department,
    date: today,
    dueDate: input.dueDate,
    assignedTask: input.assignedTask,
    kra: emp.role,
    kpi: 'Assigned Deliverable Completion',
    expectedOutput: input.expectedOutput,
    driveFolder: DRIVE_FOLDER_ID,
    driveFileId: driveFileId || undefined,
    submissionLink: input.submissionLink || '',
    fileName: input.fileName || 'Submitted Deliverable',
    aiVerificationStatus,
    trafficLight,
    aiExplanation,
    missingItems,
    authenticityChecks: {
      contentInspected,
      metadataChecked,
      duplicateDetected,
      versionOrModifiedTime,
      evidenceSummary: contentInspected
        ? `Extracted ${extractedText.length} characters from Drive document.`
        : hasContent
        ? 'Employee-provided evidence notes evaluated; Drive binary/content not directly extracted.'
        : 'No inspectable content available.',
      limitations,
    },
    aiOriginalResult: {
      trafficLight,
      aiVerificationStatus,
      aiExplanation,
    },
    verifiedAt: new Date().toISOString(),
  };

  db.workSubmissions = [submission, ...db.workSubmissions];
  logAgentActivity(db, {
    actor: 'Drive Verification Agent',
    actionType: 'VERIFY_SUBMISSION',
    category: 'Drive',
    target: `${emp.name} — ${submission.fileName}`,
    result: aiVerificationStatus === 'Verified' ? 'Success' : 'Pending Approval',
    requiresApproval: aiVerificationStatus === 'Requires Human Review',
    details: `${trafficLight} (${aiVerificationStatus}): ${submission.assignedTask}`,
  });

  return submission;
}

/**
 * Attempts to send an email via `gmail` CLI while enforcing test-email approval gate,
 * verified recipients, deduplication, and Balaji-only management summaries.
 */
export async function dispatchEmailWithGate(
  db: HrDatabase,
  params: {
    to: string;
    type: EmailLogEntry['type'];
    subject: string;
    markdownBody: string;
    dedupeKey?: string;
    isTestEmail?: boolean;
  }
): Promise<EmailLogEntry> {
  const now = new Date().toISOString();

  if (params.dedupeKey && db.emailLogs.some((l) => l.dedupeKey === params.dedupeKey && l.status === 'Sent')) {
    const skipped: EmailLogEntry = {
      id: `eml-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now,
      recipient: params.to,
      type: params.type,
      subject: params.subject,
      status: 'Blocked (Needs Test Approval)',
      dedupeKey: params.dedupeKey,
      note: `Duplicate send prevented for dedupeKey="${params.dedupeKey}".`,
    };
    return skipped;
  }

  // Management summaries MUST go exclusively to Balaji
  const recipient =
    params.type === 'Management Summary' ? BALAJI_APPROVER.email : params.to.trim();

  if (!params.isTestEmail && !db.notificationConfig.testEmailApproved) {
    const blocked: EmailLogEntry = {
      id: `eml-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now,
      recipient,
      type: params.type,
      subject: params.subject,
      status: 'Blocked (Needs Test Approval)',
      dedupeKey: params.dedupeKey,
      note: 'Blocked: Initial test-email approval must be confirmed in Email Notifications before automated company-wide sends.',
    };
    db.emailLogs = [blocked, ...db.emailLogs].slice(0, 200);
    return blocked;
  }

  const mailTmpDir = getCacheDir('.mail_tmp');
  const bodyFile = path.join(mailTmpDir, `mail-${Date.now()}.md`);
  fs.writeFileSync(bodyFile, params.markdownBody, 'utf-8');

  try {
    await execWorkspaceCli(
      'gmail',
      ['mutate', 'send', '--to', recipient, '--subject', params.subject, '--md', '--body-file', bodyFile],
      { timeout: 15000 }
    );
    const entry: EmailLogEntry = {
      id: `eml-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now,
      recipient,
      type: params.type,
      subject: params.subject,
      status: 'Sent',
      dedupeKey: params.dedupeKey,
      note: 'Delivered via Gmail CLI.',
    };
    db.emailLogs = [entry, ...db.emailLogs].slice(0, 200);
    const gmailInt = db.integrations.find((i) => i.id === 'gmail');
    if (gmailInt) {
      gmailInt.status = 'Connected (CLI)';
      gmailInt.lastChecked = now.slice(0, 10);
      gmailInt.note = 'Gmail CLI connected and sending authorized emails.';
    }
    return entry;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const isScopeIssue = /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|needs authentication/i.test(errMsg);
    const entry: EmailLogEntry = {
      id: `eml-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now,
      recipient,
      type: params.type,
      subject: params.subject,
      status: isScopeIssue ? 'Dry-Run (Needs Gmail OAuth)' : 'Failed',
      dedupeKey: params.dedupeKey,
      note: isScopeIssue
        ? `Gmail scope/auth unavailable (${errMsg.split('\n')[0]}). Logged honestly for retry once Gmail scope is authorized.`
        : `Delivery failed (recoverable): ${errMsg.split('\n')[0]}`,
    };
    db.emailLogs = [entry, ...db.emailLogs].slice(0, 200);
    logAgentActivity(db, {
      actor: 'Notification Service',
      actionType: 'EMAIL_DISPATCH_FAILED',
      category: 'Email',
      target: recipient,
      result: 'Error',
      requiresApproval: false,
      details: entry.note || errMsg,
    });
    return entry;
  } finally {
    if (fs.existsSync(bodyFile)) {
      fs.unlinkSync(bodyFile);
    }
  }
}

/**
 * Builds Balaji's exclusive daily management summary covering all HR, Leave, Task, and Verification signals.
 */
export function buildBalajiManagementSummary(db: HrDatabase): string {
  const today = getTodayKolkataDate();
  const leaveDash = computeLeaveDashboard(db, today);
  const completedTasks = db.dailyTasks.filter((t) => t.status === 'GREEN');
  const pendingTasks = db.dailyTasks.filter((t) => t.status === 'Assigned' || t.status === 'Submitted');
  const partialTasks = db.dailyTasks.filter((t) => t.status === 'YELLOW');
  const overdueTasks = db.dailyTasks.filter(
    (t) => t.deadline < today && t.status !== 'GREEN' && t.status !== 'Cancelled'
  );
  const flaggedSubs = db.workSubmissions.filter(
    (s) => s.trafficLight === 'RED' || s.trafficLight === 'YELLOW' || s.aiVerificationStatus === 'Requires Human Review'
  );
  const highRisk = db.employees.filter((e) => e.retentionRisk === 'High' || e.workloadPercent >= 95);

  const reports = db.dailyDeliverables || [];
  const activeEmployees = db.employees.filter(
    (e) => e.status !== 'Offboarded' && e.status !== 'Discontinued'
  );
  const todayReports = reports.filter((r) => r.reportingDate === today && r.status !== 'Draft');
  const submittedEmpIds = new Set(todayReports.map((r) => r.employeeId));
  const notSubmitted = activeEmployees.filter((e) => !submittedEmpIds.has(e.id));
  const awaitingReview = reports.filter((r) => r.status === 'Submitted' || r.status === 'Under Review');
  const returnedReports = reports.filter(
    (r) => r.status === 'Returned for Revision' || r.status === 'Additional Info Requested'
  );
  const approvedToday = todayReports.filter((r) => r.status === 'Approved');
  const openHelp = (db.deliverableHelpRequests || []).filter((h) => h.status !== 'Resolved');
  const aiFlaggedReports = reports.filter(
    (r) =>
      r.status !== 'Draft' &&
      r.aiReview &&
      (r.aiReview.duplicateOrContradictionWarnings.length > 0 || r.aiReview.missingInformation.length > 0)
  );

  const lines = [
    `# Relooka Daily Management & HR Summary (${today} IST)`,
    `Recipient: **${BALAJI_APPROVER.name}** (${BALAJI_APPROVER.email}) — Final Leave Approval & HR Authority`,
    '',
    '## 1. Leave & Availability',
    `- **On Leave Today:** ${leaveDash.onLeaveToday.map((l) => `${l.employeeName} (${l.startDate} to ${l.lastDate})`).join(', ') || 'None'}`,
    `- **Pending Balaji Approval (${leaveDash.pendingApprovals.length}):** ${leaveDash.pendingApprovals.map((l) => `${l.employeeName} (${l.startDate}–${l.lastDate})`).join(', ') || 'None'}`,
    `- **Upcoming Leaves:** ${leaveDash.upcomingLeaves.map((l) => `${l.employeeName} (${l.startDate})`).join(', ') || 'None'}`,
    `- **Returning Today:** ${leaveDash.returningToday.map((l) => l.employeeName).join(', ') || 'None'}`,
    `- **Handover Issues:** ${leaveDash.unassignedHandovers.map((h) => `${h.employeeName} (${h.reason})`).join('; ') || 'None'}`,
    '',
    '## 2. Daily Deliverables & Research Reports (7-Section Template)',
    `- **Submitted Today (${todayReports.length}):** ${todayReports.map((r) => `${r.employeeName} (${r.submissionCode}, ${r.status})`).join('; ') || 'None'}`,
    `- **Not Yet Submitted Today (${notSubmitted.length}):** ${notSubmitted.map((e) => e.name).join(', ') || 'All submitted'}`,
    `- **Reports Awaiting Review (${awaitingReview.length}):** ${awaitingReview.map((r) => `${r.employeeName} (${r.submissionCode})`).join(', ') || 'None'}`,
    `- **Returned for Corrections (${returnedReports.length}):** ${returnedReports.map((r) => `${r.employeeName} (${r.submissionCode})`).join(', ') || 'None'}`,
    `- **Approved Today (${approvedToday.length}):** ${approvedToday.map((r) => r.employeeName).join(', ') || 'None'}`,
    `- **Important AI Review Issues (${aiFlaggedReports.length}):** ${aiFlaggedReports.map((r) => `${r.employeeName} [${r.submissionCode}]: ${r.aiReview?.duplicateOrContradictionWarnings[0] || r.aiReview?.missingInformation[0]}`).join('; ') || 'None'}`,
    `- **Unresolved Help Requests (${openHelp.length}):** ${openHelp.map((h) => `${h.requesterName} -> ${h.recipientName} (due ${h.requiredDeadline || 'ASAP'}): ${h.assistanceRequired}`).join('; ') || 'None'}`,
    '',
    '## 3. Daily Work & Task Status',
    `- **Completed (GREEN):** ${completedTasks.length}`,
    `- **Partially Completed (YELLOW):** ${partialTasks.length}`,
    `- **Pending / Active:** ${pendingTasks.length}`,
    `- **Overdue Tasks (${overdueTasks.length}):** ${overdueTasks.map((t) => `${t.employeeName}: ${t.title} (due ${t.deadline})`).join('; ') || 'None'}`,
    '',
    '## 4. AI Document Verification Problems',
    flaggedSubs.length
      ? flaggedSubs.map((s) => `- **${s.employeeName}** [${s.trafficLight} / ${s.aiVerificationStatus}]: ${s.assignedTask}`).join('\n')
      : '- No flagged submissions.',
    '',
    '## 5. Important HR Alerts',
    highRisk.length
      ? highRisk.map((e) => `- **${e.name}** (${e.role}): Workload ${e.workloadPercent}%, Risk ${e.retentionRisk}`).join('\n')
      : '- No critical workload alerts.',
  ];
  return lines.join('\n');
}

/**
 * Builds an individual employee's daily notification containing ONLY their own tasks, Daily Deliverables reminder, KPIs, and leaves.
 */
export function buildEmployeeDailyNotification(db: HrDatabase, employeeId: string): string {
  const emp = db.employees.find((e) => e.id === employeeId);
  if (!emp) return '';
  const today = getTodayKolkataDate();
  const myTasks = db.dailyTasks.filter((t) => t.employeeId === emp.id && t.status !== 'Cancelled');
  const myPending = db.pendingCarryForwards.filter((p) => p.employeeId === emp.id && p.currentStatus !== 'Resolved');
  const myLeaves = db.leaveRequests.filter(
    (l) => l.employeeId === emp.id && (l.status === 'Pending Approval' || l.status === 'Approved' || l.status === 'On Leave')
  );
  const myReports = (db.dailyDeliverables || []).filter((r) => r.employeeId === emp.id);
  const myReturnedReports = myReports.filter(
    (r) => r.status === 'Returned for Revision' || r.status === 'Additional Info Requested'
  );
  const myTodaySubmitted = myReports.some((r) => r.reportingDate === today && r.status !== 'Draft');
  const myOpenHelp = (db.deliverableHelpRequests || []).filter(
    (h) => (h.requesterId === emp.id || h.recipientId === emp.id) && h.status !== 'Resolved'
  );

  return [
    `# Good morning, ${emp.name}`,
    `**Reporting Date:** ${today} (Asia/Kolkata) | **Role:** ${emp.role} (${emp.department})`,
    '',
    '## Daily Deliverables (7-Section Research & Work Entry)',
    `- **Today's Submission Status:** ${myTodaySubmitted ? 'Submitted' : 'Pending — Please submit before 19:00 IST'}`,
    `- **Submission Deadline:** ${today} 19:00 IST`,
    `- **Daily Deliverables Form Link:** Relooka REMS -> Daily Deliverables (\`${db.organization.driveFolderUrl}\`)`,
    ...(myReturnedReports.length
      ? myReturnedReports.map(
          (r) =>
            `- **ACTION REQUIRED (Returned Report):** ${r.submissionCode} (${r.reportingDate}) — ${r.status}: ${r.reviewHistory[0]?.comment || 'See manager feedback'}`
        )
      : []),
    '',
    '## Assigned Tasks & Priorities',
    myTasks.length
      ? myTasks
          .map(
            (t) =>
              `- **[${t.priority}] ${t.title}** — Due: ${t.deadline} | KRA/KPI: ${t.kra} / ${t.kpi} | Expected Deliverable: ${t.expectedOutput}`
          )
          .join('\n')
      : '- No active tasks assigned yet today.',
    '',
    '## Outstanding Help Requests',
    myOpenHelp.length
      ? myOpenHelp
          .map(
            (h) =>
              `- **[${h.status}] ${h.submissionCode}:** ${h.requesterName} requested help from ${h.recipientName} (Due ${h.requiredDeadline || 'ASAP'}): ${h.assistanceRequired}`
          )
          .join('\n')
      : '- No outstanding help requests.',
    '',
    '## Pending Previous Work',
    myPending.length
      ? myPending.map((p) => `- ${p.pendingTask} (Original due: ${p.originalDeadline}, Revised: ${p.revisedDeadline})`).join('\n')
      : '- No overdue carry-forwards.',
    '',
    '## Leave & Handover Updates',
    myLeaves.length
      ? myLeaves.map((l) => `- ${l.requestCode}: ${l.startDate} to ${l.lastDate} — Status: **${l.status}** (Approver: Balaji)`).join('\n')
      : '- No active leave requests.',
    '',
    `**Submit completed work to Relooka Drive:** ${db.organization.driveFolderUrl}`,
  ].join('\n');
}

/**
 * Polls Gmail for incoming leave requests, parses verified employee emails, and creates Pending Approval leaves.
 */
export async function pollGmailForLeaveRequests(db: HrDatabase): Promise<{
  connected: boolean;
  scannedCount: number;
  imported: LeaveRequest[];
  skippedUnverified: Array<{ from: string; subject: string; reason: string }>;
  error?: string;
}> {
  try {
    const { stdout } = await execWorkspaceCli(
      'gmail',
      ['readonly', 'search', 'subject:(leave OR absence OR holiday OR off) newer_than:14d', '--max', '10', '--json'],
      { timeout: 15000 }
    );
    const messages = JSON.parse(stdout || '[]') as Array<{
      id: string;
      from?: string;
      subject?: string;
      snippet?: string;
      body?: string;
    }>;

    const imported: LeaveRequest[] = [];
    const skippedUnverified: Array<{ from: string; subject: string; reason: string }> = [];

    for (const msg of messages) {
      if (db.leaveRequests.some((l) => l.sourceEmailMessageId === msg.id)) {
        continue;
      }
      let fullBody = msg.body || msg.snippet || '';
      let fromHeader = msg.from || '';
      let subject = msg.subject || 'Leave Request';
      if (!fullBody && msg.id) {
        try {
          const { stdout: detailOut } = await execWorkspaceCli(
            'gmail',
            ['readonly', 'get', msg.id],
            { timeout: 10000 }
          );
          fullBody = detailOut;
        } catch {
          // keep snippet
        }
      }
      const emailMatch = fromHeader.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      const senderEmail = emailMatch ? emailMatch[0] : fromHeader;
      const parsed = parseLeaveEmailContent(senderEmail, subject, fullBody, db);
      if (!parsed.matchedEmployee) {
        skippedUnverified.push({
          from: senderEmail,
          subject,
          reason: 'Sender email does not match any verified employee record.',
        });
        continue;
      }
      if (!parsed.startDate || !parsed.lastDate) {
        skippedUnverified.push({
          from: senderEmail,
          subject,
          reason: `Missing leave dates (${parsed.missingFields.join(', ')}). Clarification required.`,
        });
        continue;
      }
      const created = createLeaveRequest(
        db,
        {
          employeeId: parsed.matchedEmployee.id,
          leaveType: parsed.leaveType,
          startDate: parsed.startDate,
          lastDate: parsed.lastDate,
          expectedReturnDate: parsed.expectedReturnDate,
          reason: parsed.reason || subject,
          pendingResponsibilities: parsed.pendingResponsibilities || 'To be confirmed prior to leave',
          handoverPersonId: parsed.handoverPerson?.id,
          handoverPersonName: parsed.handoverPersonName || 'Unassigned',
          coveringResponsibilities: parsed.coveringResponsibilities || 'See handover notes',
          postReturnWork: parsed.postReturnWork || 'Catch up on missed tasks upon return',
          source: 'Email',
          sourceEmailMessageId: msg.id,
          clarificationNeeded:
            parsed.missingFields.length > 0
              ? `Clarification requested for: ${parsed.missingFields.join(', ')}`
              : undefined,
        },
        'Gmail Leave Poller'
      );
      imported.push(created);
    }

    logAgentActivity(db, {
      actor: 'Leave Automation Agent',
      actionType: 'GMAIL_LEAVE_POLL',
      category: 'Leave',
      target: 'Gmail Inbox',
      result: 'Success',
      requiresApproval: imported.length > 0,
      details: `Scanned ${messages.length} email(s); imported ${imported.length} pending leave request(s).`,
    });

    return { connected: true, scannedCount: messages.length, imported, skippedUnverified };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logAgentActivity(db, {
      actor: 'Leave Automation Agent',
      actionType: 'GMAIL_LEAVE_POLL',
      category: 'Leave',
      target: 'Gmail Inbox',
      result: 'Error',
      requiresApproval: false,
      details: msg.split('\n')[0],
    });
    return {
      connected: false,
      scannedCount: 0,
      imported: [],
      skippedUnverified: [],
      error: msg.split('\n')[0],
    };
  }
}

export interface SheetsTabMatrix {
  tabName: string;
  headers: string[];
  rows: string[][];
}

/**
 * Generates structured Google Sheets matrices preserving unique IDs, hyperlinks, and date-wise history.
 * Never alters Sheet1 ("Social Media handles").
 */
export function buildAllSheetsMatrices(db: HrDatabase): SheetsTabMatrix[] {
  const matrices: SheetsTabMatrix[] = [];

  // 1. Master Employee Tracker
  matrices.push({
    tabName: 'Master Employee Tracker',
    headers: [
      'Employee ID',
      'Employee Name',
      'Email',
      'Department',
      'Designation',
      'Joining Date',
      'Reporting Manager',
      'Employment Status',
      'Assigned KRAs',
      'Assigned KPIs',
    ],
    rows: db.employees.map((e) => {
      const empKpis = db.kpis.filter((k) => k.employeeId === e.id);
      return [
        e.employeeCode,
        e.name,
        e.email,
        e.department,
        e.role,
        e.startDate,
        e.manager,
        e.status,
        empKpis.map((k) => k.kraTitle).join('; ') || e.accountability,
        empKpis.map((k) => `${k.kpiMetric} (${k.current}/${k.target} ${k.unit})`).join('; ') || 'Role Scorecard',
      ];
    }),
  });

  // 2. Daily Work Log
  const logRows: string[][] = [];
  const seenLogKeys = new Set<string>();
  db.workSubmissions.forEach((s) => {
    const key = `${s.date}|${s.employeeId}|${s.assignedTask}`;
    seenLogKeys.add(key);
    logRows.push([
      s.taskCode || s.id,
      s.date,
      s.employeeName,
      s.department,
      s.assignedTask,
      s.expectedOutput,
      s.submissionLink,
      s.aiVerificationStatus,
      s.trafficLight,
      s.dueDate || s.date,
      s.managerOverride?.reason || s.managerFeedback || '',
    ]);
  });
  db.dailyTasks.forEach((t) => {
    const key = `${t.date}|${t.employeeId}|${t.title}`;
    if (seenLogKeys.has(key)) return;
    logRows.push([
      t.taskCode || t.id,
      t.date,
      t.employeeName,
      t.department,
      t.title,
      t.expectedOutput,
      '',
      'Pending Submission',
      t.status,
      t.deadline,
      t.approvedByManager ? 'Approved Task' : 'Awaiting Approval',
    ]);
  });
  matrices.push({
    tabName: 'Daily Work Log',
    headers: [
      'Task ID',
      'Date',
      'Employee',
      'Department',
      'Assigned Work',
      'Expected Deliverable',
      'Submission Link',
      'Verification Outcome',
      'Status',
      'Deadline',
      'Manager Comments',
    ],
    rows: logRows,
  });

  // 3. Leave Register
  matrices.push({
    tabName: 'Leave Register',
    headers: [
      'Leave Request ID',
      'Employee ID',
      'Employee Name',
      'Department',
      'Official Email',
      'Leave Type',
      'Request Date',
      'Start Date',
      'Last Date',
      'Expected Return Date',
      'Actual Return Date',
      'Days',
      'Reason',
      'Handover Person',
      'Covering Responsibilities',
      'Post-Return Work',
      'Approving Manager',
      'Decision Date',
      'Approval Comments',
      'Current Status',
    ],
    rows: db.leaveRequests.map((l) => [
      l.requestCode,
      l.employeeCode,
      l.employeeName,
      l.department,
      l.officialEmail,
      l.leaveType,
      l.requestDate,
      l.startDate,
      l.lastDate,
      l.expectedReturnDate,
      l.actualReturnDate || '',
      String(l.numberOfDays),
      l.reason,
      l.handoverPersonName,
      l.coveringResponsibilities,
      l.postReturnWork,
      l.approvingManager,
      l.approvalDecisionDate || '',
      l.approvalComments || '',
      l.status,
    ]),
  });

  // 4. Performance Records
  matrices.push({
    tabName: 'Performance Records',
    headers: [
      'Employee ID',
      'Employee Name',
      'Role',
      'Weekly Tasks Assigned',
      'Completed (GREEN)',
      'Partial (YELLOW)',
      'Not Completed / Pending',
      'Weekly Rate %',
      'Monthly Appraisal (/100)',
      'Overall Rating',
      'Manager Feedback',
    ],
    rows: db.employees.map((e) => {
      const empTasks = db.dailyTasks.filter((t) => t.employeeId === e.id && t.status !== 'Cancelled');
      const g = empTasks.filter((t) => t.status === 'GREEN').length;
      const y = empTasks.filter((t) => t.status === 'YELLOW').length;
      const rem = empTasks.length - g - y;
      const pct = empTasks.length > 0 ? Math.round((g / empTasks.length) * 100) : 0;
      const ma = db.monthlyAppraisals.find((m) => m.employeeId === e.id);
      const apr = db.appraisals.find((a) => a.employeeId === e.id);
      return [
        e.employeeCode,
        e.name,
        e.role,
        String(empTasks.length),
        String(g),
        String(y),
        String(rem),
        `${pct}%`,
        ma?.scoreOutOf100 !== null && ma?.scoreOutOf100 !== undefined ? String(ma.scoreOutOf100) : 'Unrated',
        ma?.overallRating || apr?.status || 'Unrated',
        ma?.managerFeedback || apr?.strengths || '',
      ];
    }),
  });

  // 5. Daily Deliverables Tab (exact standardized 7-section columns + links, deduplicated by submissionCode)
  const deliverableRows: string[][] = [];
  const seenSubmissionCodes = new Set<string>();
  (db.dailyDeliverables || []).forEach((r) => {
    if (r.status === 'Draft') return;
    if (seenSubmissionCodes.has(r.submissionCode)) return;
    seenSubmissionCodes.add(r.submissionCode);

    const taskOrProj =
      r.linkedTaskTitle ||
      r.linkedKpiTitle ||
      r.projectName ||
      (r.workAssociationType === 'Unplanned Initiative / Additional Work'
        ? `Unplanned: ${r.unplannedExplanation || ''}`
        : r.workAssociationType);

    const sourcesSummary = [
      r.sections.section03DataAndSources.plainText.slice(0, 180),
      ...r.sections.section03DataAndSources.sources.map(
        (s) => `${s.sourceName} (${s.dateAccessedOrPublished}): ${s.sourceLink}`
      ),
      ...r.sections.section03DataAndSources.visuals.map(
        (v) => `[${v.kind}: ${v.title} | Src: ${v.sourceAttribution}] ${v.driveLink || v.externalUrl || v.localUrl || ''}`
      ),
    ]
      .filter(Boolean)
      .join(' | ');

    const argsSummary = `Supporting: ${r.sections.section05Arguments.supportingPlainText.slice(0, 120)} | Challenging: ${r.sections.section05Arguments.challengingPlainText.slice(0, 120)} | Verdict: ${r.sections.section05Arguments.verdict} (${r.sections.section05Arguments.verdictExplanation})`;
    const impactsSummary = [
      r.sections.section06UpcomingImpacts.plainText.slice(0, 140),
      r.sections.section06UpcomingImpacts.expectedImpactDate ? `Target Date: ${r.sections.section06UpcomingImpacts.expectedImpactDate}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    const helpSummary = r.sections.section07ImmediateHelpNeeded.noHelpNeeded
      ? 'None'
      : `${r.sections.section07ImmediateHelpNeeded.requestedRecipientName}: ${r.sections.section07ImmediateHelpNeeded.assistanceRequired} (By ${r.sections.section07ImmediateHelpNeeded.requiredDeadline || 'ASAP'})`;

    const linksSummary = [
      r.driveReference?.reportDriveUrl ? `Report: ${r.driveReference.reportDriveUrl}` : '',
      ...(r.driveReference?.attachmentDriveFiles || [])
        .map((a) => (a.driveUrl ? `${a.fileName}: ${a.driveUrl}` : '')),
      ...r.sections.section03DataAndSources.sources.map((s) => s.sourceLink),
    ]
      .filter(Boolean)
      .join(' ; ');

    deliverableRows.push([
      r.submissionCode,
      r.reportingDate,
      `${r.employeeName} (${r.employeeCode})`,
      r.department,
      taskOrProj,
      r.sections.section01Problem.plainText.slice(0, 280) || r.sections.section01Problem.whatIsGoingWrong,
      r.sections.section02Hypothesis.ifWeDoX
        ? `If ${r.sections.section02Hypothesis.ifWeDoX}, then ${r.sections.section02Hypothesis.thenYWillHappen}, because ${r.sections.section02Hypothesis.becauseZ}`
        : r.sections.section02Hypothesis.plainText.slice(0, 280),
      sourcesSummary,
      r.sections.section04Conclusion.plainText.slice(0, 280) || r.sections.section04Conclusion.findingsIndication,
      argsSummary,
      impactsSummary,
      helpSummary,
      `${r.status} (v${r.currentVersion})`,
      r.currentReviewerName || r.reportingManager,
      linksSummary || db.organization.driveFolderUrl,
    ]);
  });

  matrices.push({
    tabName: 'Daily Deliverables',
    headers: [
      'Submission ID',
      'Date',
      'Employee',
      'Department',
      'Task/Project',
      'Problem',
      'Hypothesis',
      'Data & Sources',
      'Conclusion',
      'Arguments',
      'Upcoming Impacts',
      'Help Needed',
      'Status',
      'Reviewer',
      'Report & Evidence Links',
    ],
    rows: deliverableRows,
  });

  // 6. Individual Employee Tabs
  db.employees.forEach((e) => {
    const subs = db.workSubmissions.filter((s) => s.employeeId === e.id);
    const empTasks = db.dailyTasks.filter((t) => t.employeeId === e.id);
    const empDeliverables = (db.dailyDeliverables || []).filter(
      (r) => r.employeeId === e.id && r.status !== 'Draft'
    );
    const rows: string[][] = [];
    const seen = new Set<string>();
    empDeliverables.forEach((r) => {
      if (seen.has(r.submissionCode)) return;
      seen.add(r.submissionCode);
      rows.push([
        r.reportingDate,
        `[Daily Deliverable ${r.submissionCode}] ${r.linkedTaskTitle || r.linkedKpiTitle || r.projectName || r.workAssociationType}`,
        r.linkedKpiTitle || r.linkedKraTitle || e.role,
        r.sections.section04Conclusion.plainText.slice(0, 140) || r.sections.section01Problem.plainText.slice(0, 140),
        r.driveReference?.reportDriveUrl || r.sections.section03DataAndSources.sources[0]?.sourceLink || '',
        r.aiReview ? `${r.aiReview.completenessScore}% AI Reviewed` : 'Pending AI Review',
        `${r.status} (v${r.currentVersion})`,
        r.reviewHistory[0]?.comment || '',
      ]);
    });
    subs.forEach((s) => {
      seen.add(`${s.date}:${s.assignedTask}`);
      rows.push([
        s.date,
        s.assignedTask,
        `${s.kra} / ${s.kpi}`,
        s.expectedOutput,
        s.submissionLink,
        s.aiVerificationStatus,
        s.trafficLight,
        s.managerOverride?.reason || s.managerFeedback || '',
      ]);
    });
    empTasks.forEach((t) => {
      if (seen.has(`${t.date}:${t.title}`)) return;
      rows.push([
        t.date,
        t.title,
        `${t.kra} / ${t.kpi}`,
        t.expectedOutput,
        '',
        'Pending Submission',
        t.status,
        '',
      ]);
    });
    matrices.push({
      tabName: e.name.slice(0, 30),
      headers: [
        'Date',
        'Assigned Work',
        'KPI/KRA',
        'Expected Result',
        'Submission Link',
        'AI Verification',
        'Status',
        'Manager Feedback',
      ],
      rows,
    });
  });

  return matrices;
}

/**
 * Synchronizes structured HR tabs to the live Google Sheet (1Xc7ljHsxvu1RKtl7mJThOblaZ7fTgHijvF7cqSLiSBc)
 * without touching Sheet1 ("Social Media handles").
 */
export async function syncLiveGoogleSheets(
  db: HrDatabase,
  triggeredBy: string,
  tabFilter?: string[]
): Promise<SheetsSyncRecord> {
  const spreadsheetId = db.organization.spreadsheetId;
  const allMatrices = buildAllSheetsMatrices(db);
  const targetMatrices = tabFilter?.length
    ? allMatrices.filter((m) => tabFilter.includes(m.tabName))
    : allMatrices;

  const tmpDir = getCacheDir('.sheets_tmp');
  const syncedTabs: string[] = [];
  let rowsWritten = 0;

  try {
    const { stdout: sheetsOut } = await execWorkspaceCli(
      'gsheets',
      ['readonly', 'list-sheets', spreadsheetId, '--json'],
      { timeout: 15000 }
    );
    const existingList = JSON.parse(sheetsOut || '[]') as Array<{
      properties?: { title?: string; sheetId?: number };
      title?: string;
    }>;
    const existingTitles = new Set(
      existingList.map((s) => s.properties?.title || s.title || '').filter(Boolean)
    );

    for (const mat of targetMatrices) {
      if (mat.tabName === 'Sheet1') continue; // Never alter original Sheet1
      if (!existingTitles.has(mat.tabName)) {
        await execWorkspaceCli(
          'gsheets',
          ['mutate', 'add-sheet', spreadsheetId, '--title', mat.tabName],
          { timeout: 15000 }
        );
        existingTitles.add(mat.tabName);
      }

      const data = [mat.headers, ...mat.rows];
      const ops = [
        { op: 'clear', range: `'${mat.tabName}'` },
        { op: 'write', range: `'${mat.tabName}'!A1`, data },
      ];
      const batchFile = path.join(tmpDir, `batch-${Date.now()}-${Math.floor(Math.random() * 1000)}.json`);
      fs.writeFileSync(batchFile, JSON.stringify(ops), 'utf-8');
      try {
        await execWorkspaceCli(
          'gsheets',
          ['mutate', 'batch', spreadsheetId, '-f', batchFile],
          { timeout: 15000 }
        );
        syncedTabs.push(mat.tabName);
        rowsWritten += data.length;
      } finally {
        if (fs.existsSync(batchFile)) fs.unlinkSync(batchFile);
      }
    }

    const record: SheetsSyncRecord = {
      id: `sync-${Date.now()}`,
      timestamp: new Date().toISOString(),
      spreadsheetId,
      tabsSynced: syncedTabs,
      rowsWritten,
      status: 'Synced',
      triggeredBy,
    };
    db.sheetsSyncLogs = [record, ...(db.sheetsSyncLogs || [])].slice(0, 50);
    const sheetsInt = db.integrations.find((i) => i.id === 'gsheets');
    if (sheetsInt) {
      sheetsInt.status = 'Connected (CLI)';
      sheetsInt.lastChecked = record.timestamp.slice(0, 10);
      sheetsInt.note = `Synced ${syncedTabs.length} tab(s), ${rowsWritten} row(s) written (Sheet1 preserved).`;
    }
    logAgentActivity(db, {
      actor: 'Sheets Sync Engine',
      actionType: 'SHEETS_LIVE_SYNC',
      category: 'Sheets',
      target: spreadsheetId,
      result: 'Success',
      requiresApproval: false,
      details: `Synced ${syncedTabs.length} tab(s), ${rowsWritten} row(s) written (Sheet1 preserved).`,
    });
    return record;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const record: SheetsSyncRecord = {
      id: `sync-${Date.now()}`,
      timestamp: new Date().toISOString(),
      spreadsheetId,
      tabsSynced: syncedTabs,
      rowsWritten,
      status: syncedTabs.length > 0 ? 'Partial' : 'Failed',
      error: errMsg.split('\n')[0],
      triggeredBy,
    };
    db.sheetsSyncLogs = [record, ...(db.sheetsSyncLogs || [])].slice(0, 50);
    const sheetsInt = db.integrations.find((i) => i.id === 'gsheets');
    if (sheetsInt) {
      sheetsInt.status = 'Connected (CLI)';
      sheetsInt.lastChecked = record.timestamp.slice(0, 10);
      sheetsInt.note = `Synced ${syncedTabs.length} tab(s), ${rowsWritten} row(s) written (Sheet1 preserved).`;
    }
    logAgentActivity(db, {
      actor: 'Sheets Sync Engine',
      actionType: 'SHEETS_LIVE_SYNC',
      category: 'Sheets',
      target: spreadsheetId,
      result: 'Error',
      requiresApproval: false,
      details: record.error || 'Sync failed',
    });
    return record;
  }
}

async function ensureDriveChildFolder(parentId: string, folderName: string): Promise<string> {
  const { stdout } = await execWorkspaceCli(
    'gdrive',
    ['readonly', 'ls', parentId, '--json'],
    { timeout: 12000 }
  );
  const children = JSON.parse(stdout || '[]') as Array<{ id: string; name: string; mimeType: string }>;
  const found = children.find(
    (c) => c.mimeType === 'application/vnd.google-apps.folder' && c.name.toLowerCase() === folderName.toLowerCase()
  );
  if (found) return found.id;

  const { stdout: mkOut } = await execWorkspaceCli(
    'gdrive',
    ['mutate', 'mkdir', folderName, '--parent', parentId, '--json'],
    { timeout: 12000 }
  );
  const created = JSON.parse(mkOut || '{}') as { id?: string };
  if (!created.id) {
    throw new Error(`Failed to create Drive folder "${folderName}"`);
  }
  return created.id;
}

/**
 * Uploads a Daily Deliverable report snapshot and its local visual evidence files to the structured
 * Relooka Google Drive hierarchy: Relooka / Daily Deliverables / Year / Month / Employee.
 * Preserves versioned history (never overwrites previous versions) and fails safely if Drive CLI is offline.
 */
export async function uploadDailyDeliverableToDrive(
  db: HrDatabase,
  report: DailyDeliverableReport
): Promise<DailyDeliverableReport['driveReference']> {
  const [year = '2026', month = '12'] = report.reportingDate.split('-');
  const folderPath = `Relooka / Daily Deliverables / ${year} / ${month} / ${report.employeeName}`;
  const tmpDir = getCacheDir('.drive_deliverables_tmp');
  const mdPath = path.join(
    tmpDir,
    `${report.submissionCode}_v${report.currentVersion}_${report.reportingDate}.md`
  );
  fs.writeFileSync(mdPath, serializeReportToMarkdown(report), 'utf-8');

  try {
    const deliverablesRootId = await ensureDriveChildFolder(DRIVE_FOLDER_ID, 'Daily Deliverables');
    const yearFolderId = await ensureDriveChildFolder(deliverablesRootId, year);
    const monthFolderId = await ensureDriveChildFolder(yearFolderId, month);
    const empFolderId = await ensureDriveChildFolder(monthFolderId, report.employeeName);

    const { stdout: uploadOut } = await execWorkspaceCli(
      'gdrive',
      ['mutate', 'upload', mdPath, '--parent', empFolderId, '--json'],
      { timeout: 15000 }
    );
    const uploadedReport = JSON.parse(uploadOut || '{}') as { id?: string };
    const reportDriveFileId = uploadedReport.id;
    const reportDriveUrl = reportDriveFileId
      ? `https://drive.google.com/file/d/${reportDriveFileId}/view`
      : undefined;

    const attachmentDriveFiles = [...(report.driveReference?.attachmentDriveFiles || [])];
    for (const vis of report.sections.section03DataAndSources.visuals) {
      if (!vis.localUrl) continue;
      if (attachmentDriveFiles.some((a) => a.visualId === vis.id && a.driveFileId)) continue;
      const fileId = vis.localUrl.split('/').pop() || '';
      const meta = getUploadedEvidenceFileMeta(fileId);
      if (!meta || !fs.existsSync(meta.localPath)) continue;
      try {
        const { stdout: visOut } = await execWorkspaceCli(
          'gdrive',
          ['mutate', 'upload', meta.localPath, '--parent', empFolderId, '--json'],
          { timeout: 15000 }
        );
        const visUploaded = JSON.parse(visOut || '{}') as { id?: string };
        if (visUploaded.id) {
          const driveUrl = `https://drive.google.com/file/d/${visUploaded.id}/view`;
          vis.driveFileId = visUploaded.id;
          vis.driveLink = driveUrl;
          attachmentDriveFiles.push({
            visualId: vis.id,
            fileName: vis.fileName || vis.title,
            driveFileId: visUploaded.id,
            driveUrl,
          });
        }
      } catch {
        // Keep local file reference even if one attachment upload fails
      }
    }

    const driveRef: DailyDeliverableReport['driveReference'] = {
      folderPath,
      rootFolderId: empFolderId,
      reportDriveFileId,
      reportDriveUrl,
      attachmentDriveFiles,
      syncStatus: 'Synced',
      lastSyncedAt: new Date().toISOString(),
    };
    report.driveReference = driveRef;

    logAgentActivity(db, {
      actor: 'Drive Sync Engine',
      actionType: 'DELIVERABLE_DRIVE_UPLOAD',
      category: 'Drive',
      target: `${report.submissionCode} (${report.employeeName})`,
      result: 'Success',
      requiresApproval: false,
      details: `Uploaded v${report.currentVersion} to ${folderPath}`,
    });

    return driveRef;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const driveRef: DailyDeliverableReport['driveReference'] = {
      ...(report.driveReference || {
        folderPath,
        rootFolderId: DRIVE_FOLDER_ID,
        attachmentDriveFiles: [],
      }),
      folderPath,
      syncStatus: 'Failed (Retry Queued)',
      syncError: errMsg.split('\n')[0],
    };
    report.driveReference = driveRef;
    logAgentActivity(db, {
      actor: 'Drive Sync Engine',
      actionType: 'DELIVERABLE_DRIVE_UPLOAD',
      category: 'Drive',
      target: `${report.submissionCode} (${report.employeeName})`,
      result: 'Error',
      requiresApproval: false,
      details: `Stored locally in REMS DB; Drive sync queued for retry (${driveRef.syncError}).`,
    });
    return driveRef;
  } finally {
    if (fs.existsSync(mdPath)) {
      fs.unlinkSync(mdPath);
    }
  }
}
