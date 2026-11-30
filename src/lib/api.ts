import type { AgentAction, HrDatabase } from '../../shared/types';

export async function fetchDatabase(): Promise<HrDatabase> {
  const res = await fetch('/api/db');
  if (!res.ok) throw new Error('Failed to load HR database');
  return res.json();
}

export async function resetDatabaseApi(): Promise<HrDatabase> {
  const res = await fetch('/api/db/reset', { method: 'POST' });
  if (!res.ok) throw new Error('Failed to reset HR database');
  return res.json();
}

export async function saveSection<K extends keyof HrDatabase>(
  section: K,
  data: HrDatabase[K]
): Promise<void> {
  const res = await fetch(`/api/section/${String(section)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  if (!res.ok) throw new Error(`Failed to save ${String(section)}`);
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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, apiKey: apiKey || undefined }),
  });
  if (!res.ok) throw new Error('AI Agent request failed');
  return res.json();
}
