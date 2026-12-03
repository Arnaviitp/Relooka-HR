import fs from 'node:fs';
import path from 'node:path';
import type { HrDatabase } from '../shared/types.js';
import { createSeedDatabase } from './seed.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'hr-database.json');

export function loadDatabase(): HrDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<HrDatabase>;
    const seed = createSeedDatabase();
    // Merge any newly added top-level collections without overwriting existing real records
    const merged: HrDatabase = {
      ...seed,
      ...parsed,
      organization: { ...seed.organization, ...(parsed.organization || {}) },
    };
    return merged;
  } catch {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(db: HrDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function resetDatabase(): HrDatabase {
  const seed = createSeedDatabase();
  saveDatabase(seed);
  return seed;
}
