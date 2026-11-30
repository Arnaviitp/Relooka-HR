import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { loadDatabase, saveDatabase, resetDatabase } from './store.js';
import { runHrAgent } from './agent.js';
import type { HrDatabase } from '../shared/types.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'relooka-hr-agent', timestamp: new Date().toISOString() });
});

// Get full HR database
app.get('/api/db', (_req, res) => {
  const db = loadDatabase();
  res.json(db);
});

// Reset to clean seed
app.post('/api/db/reset', (_req, res) => {
  const db = resetDatabase();
  res.json(db);
});

// Generic section update helper for clean, validated persistence
const ALLOWED_SECTIONS: Array<keyof HrDatabase> = [
  'employees',
  'onboardingCharters',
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
  saveDatabase(db);
  res.json({ ok: true, section, data: db[section] });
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
