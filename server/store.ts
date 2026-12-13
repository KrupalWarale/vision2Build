import fs from 'fs';
import path from 'path';
import { createDemoProject } from '../src/data/demoProject.ts';
import type { ProjectRecord } from '../src/types.ts';

const BUNDLED_DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_DIR = process.env.VERCEL ? '/tmp/vision2build-data' : BUNDLED_DATA_DIR;
const DATA_FILE = path.join(DATA_DIR, 'projects.json');
const BUNDLED_DATA_FILE = path.join(BUNDLED_DATA_DIR, 'projects.json');

interface StoreState {
  projects: ProjectRecord[];
}

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    if (process.env.VERCEL && fs.existsSync(BUNDLED_DATA_FILE)) {
      fs.copyFileSync(BUNDLED_DATA_FILE, DATA_FILE);
      return;
    }
    const initial: StoreState = { projects: [createDemoProject()] };
    atomicWrite(initial);
  }
}

function atomicWrite(state: StoreState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function readAllProjects(): ProjectRecord[] {
  ensureStoreFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoreState;
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
      const seeded = [createDemoProject()];
      atomicWrite({ projects: seeded });
      return seeded;
    }
    return parsed.projects;
  } catch (err) {
    console.error('Failed to read projects store, re-seeding:', err);
    const seeded = [createDemoProject()];
    atomicWrite({ projects: seeded });
    return seeded;
  }
}

export function getProjectById(id: string): ProjectRecord | undefined {
  return readAllProjects().find((p) => p.id === id);
}

export function upsertProject(project: ProjectRecord): ProjectRecord {
  const projects = readAllProjects();
  const idx = projects.findIndex((p) => p.id === project.id);
  const updated: ProjectRecord = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    projects[idx] = updated;
  } else {
    projects.unshift(updated);
  }
  atomicWrite({ projects });
  return updated;
}

export function deleteProjectById(id: string): boolean {
  const projects = readAllProjects();
  const next = projects.filter((p) => p.id !== id);
  if (next.length === projects.length) return false;
  atomicWrite({ projects: next });
  return true;
}
