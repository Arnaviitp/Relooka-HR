import type {
  AgentAction,
  AuthUser,
  DailyDeliverableReport,
  DailyTask,
  DeliverableHelpRequest,
  DeliverableReviewDecision,
  DeliverableSections,
  EmailLogEntry,
  HrDatabase,
  KpiKraItem,
  LeavePolicyConfig,
  LeaveRequest,
  ModuleId,
  NineBoxEntry,
  QuarterlyFeedback,
  SheetsSyncRecord,
  TrafficLight,
  UserRole,
  WorkSubmission,
} from '../../shared/types';

let authToken: string | null =
  typeof window !== 'undefined' ? localStorage.getItem('relooka_token') : null;

export function setAuthToken(token: string | null) {
  authToken = token;
  if (typeof window !== 'undefined') {
    if (token) localStorage.setItem('relooka_token', token);
    else localStorage.removeItem('relooka_token');
  }
}

export function getAuthToken(): string | null {
  return authToken;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...extra,
  };
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (!res.ok) {
    let msg = fallbackMsg;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) msg = err.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export interface RosterItem {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  role: string;
  department: string;
  accessRole: UserRole;
  status: string;
}

export async function fetchAuthRoster(): Promise<{
  organization: HrDatabase['organization'];
  roster: RosterItem[];
}> {
  const res = await fetch('/api/auth/roster');
  return parseJsonOrThrow(res, 'Failed to load verified roster');
}

export async function loginUser(
  employeeId?: string,
  email?: string
): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ employeeId, email }),
  });
  const data = await parseJsonOrThrow<{ user: AuthUser; token: string }>(res, 'Login failed');
  setAuthToken(data.token);
  return data;
}

export async function switchAdminRole(role: UserRole): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/switch-role', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ role }),
  });
  const data = await parseJsonOrThrow<{ user: AuthUser; token: string }>(res, 'Role switch failed');
  setAuthToken(data.token);
  return data;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (!authToken) return null;
  const res = await fetch('/api/auth/me', { headers: authHeaders() });
  if (!res.ok) return null;
  const data = (await res.json()) as { user: AuthUser };
  return data.user;
}

export async function fetchDatabase(): Promise<HrDatabase> {
  const res = await fetch('/api/db', { headers: authHeaders() });
  return parseJsonOrThrow(res, 'Failed to load HR database');
}

export async function resetDatabaseApi(): Promise<HrDatabase> {
  const res = await fetch('/api/db/reset', { method: 'POST', headers: authHeaders() });
  return parseJsonOrThrow(res, 'Failed to reset HR database');
}

export async function backupDatabaseApi(): Promise<{ ok: boolean; backupFile: string }> {
  const res = await fetch('/api/db/backup', { method: 'POST', headers: authHeaders() });
  return parseJsonOrThrow(res, 'Failed to create backup');
}

export async function saveSection<K extends keyof HrDatabase>(
  section: K,
  data: HrDatabase[K]
): Promise<void> {
  const res = await fetch(`/api/section/${String(section)}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ data }),
  });
  await parseJsonOrThrow(res, `Failed to save ${String(section)}`);
}

// Leave Management APIs
export async function fetchLeaveDashboard(date?: string) {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  const res = await fetch(`/api/leaves/dashboard${qs}`, { headers: authHeaders() });
  return parseJsonOrThrow<Record<string, unknown>>(res, 'Failed to fetch leave dashboard');
}

export async function createLeaveRequestApi(payload: {
  employeeId: string;
  leaveType: string;
  startDate: string;
  lastDate: string;
  expectedReturnDate?: string;
  reason: string;
  pendingResponsibilities: string;
  handoverPersonId?: string;
  handoverPersonName: string;
  coveringResponsibilities: string;
  coveringDeadline?: string;
  postReturnWork: string;
}): Promise<{ leave: LeaveRequest; leaveRequests: LeaveRequest[] }> {
  const res = await fetch('/api/leaves', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to submit leave request');
}

export async function parseLeaveEmailApi(payload: {
  senderEmail: string;
  subject: string;
  body: string;
}): Promise<{ leave: LeaveRequest; leaveRequests: LeaveRequest[] }> {
  const res = await fetch('/api/leaves/parse-email', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to process leave email');
}

export async function pollGmailLeavesApi(): Promise<{
  connected: boolean;
  scannedCount: number;
  imported: LeaveRequest[];
  error?: string;
  leaveRequests: LeaveRequest[];
}> {
  const res = await fetch('/api/leaves/poll-gmail', {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJsonOrThrow(res, 'Failed to poll Gmail');
}

export async function decideLeaveApi(
  leaveId: string,
  decision: 'Approved' | 'Rejected',
  comments: string
): Promise<{ leave: LeaveRequest; leaveRequests: LeaveRequest[] }> {
  const res = await fetch(`/api/leaves/${leaveId}/decision`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ decision, comments }),
  });
  return parseJsonOrThrow(res, 'Leave approval failed');
}

export async function updateLeaveStatusApi(
  leaveId: string,
  status: 'Cancelled' | 'On Leave' | 'Returned',
  actualReturnDate?: string
): Promise<{ leave: LeaveRequest; leaveRequests: LeaveRequest[] }> {
  const res = await fetch(`/api/leaves/${leaveId}/status`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status, actualReturnDate }),
  });
  return parseJsonOrThrow(res, 'Failed to update leave status');
}

export async function respondHandoverApi(
  leaveId: string,
  handoverId: string,
  acceptanceStatus: 'Accepted' | 'Declined',
  note?: string
): Promise<{ leave: LeaveRequest; leaveRequests: LeaveRequest[] }> {
  const res = await fetch(`/api/leaves/${leaveId}/handovers/${handoverId}/respond`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ acceptanceStatus, note }),
  });
  return parseJsonOrThrow(res, 'Failed to respond to handover');
}

export async function togglePostReturnItemApi(
  leaveId: string,
  itemId: string
): Promise<{ leave: LeaveRequest; leaveRequests: LeaveRequest[] }> {
  const res = await fetch(`/api/leaves/${leaveId}/return-checklist/${itemId}`, {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJsonOrThrow(res, 'Failed to update checklist item');
}

export async function saveLeavePolicyApi(
  policy: LeavePolicyConfig
): Promise<{ leavePolicy: LeavePolicyConfig }> {
  const res = await fetch('/api/leaves/policy', {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(policy),
  });
  return parseJsonOrThrow(res, 'Failed to update leave policy');
}

// Drive & Sheets
export async function fetchLiveDriveFiles(): Promise<{
  connected: boolean;
  folderId: string;
  error?: string;
  files: Array<{
    id: string;
    name: string;
    mimeType: string;
    size?: string;
    extractedPreview?: string;
    duplicateOf?: string;
  }>;
}> {
  const res = await fetch('/api/drive/live-files', { headers: authHeaders() });
  return parseJsonOrThrow(res, 'Failed to inspect Drive folder');
}

export async function verifyDriveSubmission(payload: {
  employeeId: string;
  assignedTask: string;
  expectedOutput: string;
  submissionLink: string;
  fileName: string;
  contentNotes?: string;
  dueDate?: string;
}): Promise<{ submission: WorkSubmission; workSubmissions: WorkSubmission[] }> {
  const res = await fetch('/api/drive/verify', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Drive verification failed');
}

export async function overrideVerification(payload: {
  submissionId: string;
  trafficLight: TrafficLight;
  reason: string;
}): Promise<{ workSubmissions: WorkSubmission[] }> {
  const res = await fetch('/api/drive/override', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Override failed');
}

export async function syncGoogleSheetsApi(tabs?: string[]): Promise<{
  syncRecord: SheetsSyncRecord;
  sheetsSyncLogs: SheetsSyncRecord[];
}> {
  const res = await fetch('/api/sheets/sync', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ tabs }),
  });
  return parseJsonOrThrow(res, 'Google Sheets sync failed');
}

export async function recommendDailyTasks(
  employeeId?: string
): Promise<{ createdCount: number; dailyTasks: DailyTask[] }> {
  const res = await fetch('/api/tasks/recommend', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ employeeId }),
  });
  return parseJsonOrThrow(res, 'Task recommendation failed');
}

export async function recommendKpiApi(
  employeeId: string
): Promise<{ created: KpiKraItem | null; kpis: KpiKraItem[] }> {
  const res = await fetch('/api/kpis/recommend', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ employeeId }),
  });
  return parseJsonOrThrow(res, 'KPI recommendation failed');
}

export async function saveNineBoxEntryApi(
  entry: NineBoxEntry
): Promise<{ nineBoxGrid: NineBoxEntry[] }> {
  const res = await fetch('/api/performance/nine-box', {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(entry),
  });
  return parseJsonOrThrow(res, 'Failed to save 9-Box Grid placement');
}

export async function submitQuarterlyFeedback(
  payload: Omit<QuarterlyFeedback, 'id' | 'date'>
): Promise<{ feedback: QuarterlyFeedback; quarterlyFeedbacks: QuarterlyFeedback[] }> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to submit feedback');
}

export async function approveTestEmailApi(): Promise<{
  notificationConfig: HrDatabase['notificationConfig'];
}> {
  const res = await fetch('/api/notifications/approve-test', {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJsonOrThrow(res, 'Failed to approve test email');
}

export async function triggerNotification(
  type: 'Test Email' | 'Daily Assignment' | 'Daily Deliverables Reminder' | 'Management Summary'
): Promise<{ emailLogs: EmailLogEntry[]; notificationConfig: HrDatabase['notificationConfig'] }> {
  const res = await fetch('/api/notifications/send', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ type }),
  });
  return parseJsonOrThrow(res, 'Failed to trigger notification');
}

// Daily Deliverables APIs
export interface DeliverablePayload {
  id?: string;
  employeeId?: string;
  reportingDate?: string;
  reportingDateOverrideReason?: string;
  workAssociationType: DailyDeliverableReport['workAssociationType'];
  linkedTaskId?: string;
  linkedTaskTitle?: string;
  linkedKpiId?: string;
  linkedKpiTitle?: string;
  linkedKraTitle?: string;
  projectName?: string;
  unplannedExplanation?: string;
  sections: DeliverableSections;
  changeSummary?: string;
}

export async function fetchDeliverablesApi(): Promise<{
  reports: DailyDeliverableReport[];
  helpRequests: DeliverableHelpRequest[];
  todayKolkata: string;
}> {
  const res = await fetch('/api/deliverables', { headers: authHeaders() });
  return parseJsonOrThrow(res, 'Failed to load daily deliverables');
}

export async function uploadDeliverableEvidenceApi(payload: {
  fileName: string;
  mimeType: string;
  base64Data: string;
}): Promise<{
  fileId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  localUrl: string;
  uploadedAt: string;
}> {
  const res = await fetch('/api/deliverables/upload', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Evidence upload failed');
}

export async function fetchEvidenceFileBlobUrl(localUrl: string): Promise<string> {
  const res = await fetch(localUrl, { headers: authHeaders() });
  if (!res.ok) throw new Error('Unable to load evidence file');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function saveDeliverableDraftApi(payload: DeliverablePayload): Promise<{
  report: DailyDeliverableReport;
  dailyDeliverables: DailyDeliverableReport[];
}> {
  const res = await fetch('/api/deliverables/draft', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to save draft');
}

export async function submitDeliverableReportApi(payload: DeliverablePayload): Promise<{
  report: DailyDeliverableReport;
  helpRequest?: DeliverableHelpRequest | null;
  syncWarning?: string;
  dailyDeliverables: DailyDeliverableReport[];
  deliverableHelpRequests: DeliverableHelpRequest[];
}> {
  const res = await fetch('/api/deliverables/submit', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to submit daily deliverable');
}

export async function reviewDeliverableReportApi(
  reportId: string,
  action: DeliverableReviewDecision['action'],
  comment: string
): Promise<{
  report: DailyDeliverableReport;
  dailyDeliverables: DailyDeliverableReport[];
}> {
  const res = await fetch(`/api/deliverables/${reportId}/review`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ action, comment }),
  });
  return parseJsonOrThrow(res, 'Failed to submit review decision');
}

export async function actOnHelpRequestApi(
  helpId: string,
  payload: { action: 'Acknowledged' | 'Escalated' | 'Resolved'; escalatedTo?: string; note?: string }
): Promise<{
  helpRequest: DeliverableHelpRequest;
  deliverableHelpRequests: DeliverableHelpRequest[];
}> {
  const res = await fetch(`/api/deliverables/help-requests/${helpId}/action`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Failed to update help request');
}

export async function retryDeliverableSyncApi(reportId: string): Promise<{
  report: DailyDeliverableReport;
}> {
  const res = await fetch(`/api/deliverables/${reportId}/retry-sync`, {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJsonOrThrow(res, 'Retry sync failed');
}

export async function sendAgentMessage(
  message: string,
  apiKey?: string,
  confirmAction = false,
  options?: {
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    activeModule?: ModuleId;
  }
): Promise<{
  reply: string;
  actions: AgentAction[];
  suggestedPrompts: string[];
  mutated: boolean;
  pendingConfirmation?: { id: string; summary: string; command: string };
  db?: HrDatabase;
}> {
  const res = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      message,
      apiKey: apiKey || undefined,
      confirmAction,
      history: options?.history,
      activeModule: options?.activeModule,
    }),
  });
  return parseJsonOrThrow(res, 'AI Agent request failed');
}
