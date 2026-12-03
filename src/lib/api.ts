import type {
  AgentAction,
  AuthUser,
  DailyTask,
  EmailLogEntry,
  HrDatabase,
  QuarterlyFeedback,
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

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...extra,
  };
}

export async function loginUser(
  employeeId?: string,
  role?: UserRole
): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ employeeId, role }),
  });
  if (!res.ok) throw new Error('Login failed');
  const data = (await res.json()) as { user: AuthUser; token: string };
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
  if (!res.ok) throw new Error('Failed to load HR database');
  return res.json();
}

export async function resetDatabaseApi(): Promise<HrDatabase> {
  const res = await fetch('/api/db/reset', { method: 'POST', headers: authHeaders() });
  if (!res.ok) throw new Error('Failed to reset HR database');
  return res.json();
}

export async function saveSection<K extends keyof HrDatabase>(
  section: K,
  data: HrDatabase[K],
  actor?: AuthUser | null
): Promise<void> {
  const res = await fetch(`/api/section/${String(section)}`, {
    method: 'PUT',
    headers: authHeaders({
      'Content-Type': 'application/json',
      ...(actor ? { 'x-actor-name': actor.name, 'x-actor-role': actor.role } : {}),
    }),
    body: JSON.stringify({ data }),
  });
  if (!res.ok) throw new Error(`Failed to save ${String(section)}`);
}

export async function fetchLiveDriveFiles(): Promise<{
  connected: boolean;
  folderId: string;
  error?: string;
  files: Array<{ id: string; name: string; mimeType: string; size?: string }>;
}> {
  const res = await fetch('/api/drive/live-files', { headers: authHeaders() });
  if (!res.ok) throw new Error('Failed to inspect Drive folder');
  return res.json();
}

export async function verifyDriveSubmission(payload: {
  employeeId: string;
  assignedTask: string;
  expectedOutput: string;
  submissionLink: string;
  fileName: string;
  contentNotes?: string;
}): Promise<{ submission: WorkSubmission; workSubmissions: WorkSubmission[] }> {
  const res = await fetch('/api/drive/verify', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Drive verification failed');
  return res.json();
}

export async function overrideVerification(payload: {
  submissionId: string;
  trafficLight: TrafficLight;
  reason: string;
  reviewer: string;
}): Promise<{ workSubmissions: WorkSubmission[] }> {
  const res = await fetch('/api/drive/override', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Override failed');
  return res.json();
}

export async function recommendDailyTasks(
  employeeId?: string
): Promise<{ createdCount: number; dailyTasks: DailyTask[] }> {
  const res = await fetch('/api/tasks/recommend', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ employeeId }),
  });
  if (!res.ok) throw new Error('Task recommendation failed');
  return res.json();
}

export async function submitQuarterlyFeedback(
  payload: Omit<QuarterlyFeedback, 'id' | 'date'>
): Promise<{ feedback: QuarterlyFeedback; quarterlyFeedbacks: QuarterlyFeedback[] }> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json()) as { error?: string };
    throw new Error(err.error || 'Failed to submit feedback');
  }
  return res.json();
}

export async function triggerNotification(
  type: 'Test Email' | 'Daily Assignment' | 'Management Summary'
): Promise<{ emailLogs: EmailLogEntry[] }> {
  const res = await fetch('/api/notifications/send', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ type }),
  });
  if (!res.ok) throw new Error('Failed to trigger notification');
  return res.json();
}

export async function sendAgentMessage(
  message: string,
  apiKey?: string
): Promise<{
  reply: string;
  actions: AgentAction[];
  suggestedPrompts: string[];
  mutated: boolean;
  db?: HrDatabase;
}> {
  const res = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ message, apiKey: apiKey || undefined }),
  });
  if (!res.ok) throw new Error('AI Agent request failed');
  return res.json();
}
