import fs from 'fs';
import path from 'path';
import type { EnrichmentSuggestion, SerperCacheEntry, SpecNode } from '../src/types.ts';

export interface CachedIdentifiedTech {
  name: string;
  category: string;
  searchQuery: string;
}

export interface CachedSearchQuery {
  query: string;
  category: 'learn' | 'tools' | 'architecture' | 'security' | 'testing';
  reason: string;
}

interface CacheEnvelope<T> {
  value: T;
  updatedAt: number;
}

interface PersistentCacheState {
  serper: Record<string, CacheEnvelope<SerperCacheEntry>>;
  techIdentify: Record<string, CacheEnvelope<CachedIdentifiedTech[]>>;
  nodeQueries: Record<string, CacheEnvelope<CachedSearchQuery[]>>;
  enrichments: Record<string, CacheEnvelope<EnrichmentSuggestion>>;
  fingerprints: Record<string, string>;
}

const BUNDLED_DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_DIR = process.env.VERCEL ? '/tmp/vision2build-data' : BUNDLED_DATA_DIR;
const CACHE_FILE = path.join(DATA_DIR, 'cache.json');
const BUNDLED_CACHE_FILE = path.join(BUNDLED_DATA_DIR, 'cache.json');
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

let memoryCache: PersistentCacheState | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function emptyState(): PersistentCacheState {
  return {
    serper: {},
    techIdentify: {},
    nodeQueries: {},
    enrichments: {},
    fingerprints: {},
  };
}

function loadState(): PersistentCacheState {
  if (memoryCache) return memoryCache;
  try {
    const sourceFile = fs.existsSync(CACHE_FILE)
      ? CACHE_FILE
      : process.env.VERCEL && fs.existsSync(BUNDLED_CACHE_FILE)
        ? BUNDLED_CACHE_FILE
        : null;
    if (sourceFile) {
      const raw = fs.readFileSync(sourceFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistentCacheState>;
      memoryCache = {
        serper: parsed.serper ?? {},
        techIdentify: parsed.techIdentify ?? {},
        nodeQueries: parsed.nodeQueries ?? {},
        enrichments: parsed.enrichments ?? {},
        fingerprints: parsed.fingerprints ?? {},
      };
      return memoryCache;
    }
  } catch (err) {
    console.warn('Could not read cache.json, starting fresh:', err);
  }
  memoryCache = emptyState();
  return memoryCache;
}

function pruneMap<T>(record: Record<string, CacheEnvelope<T>>, maxEntries: number): void {
  const cutoff = Date.now() - CACHE_TTL_MS;
  const entries = Object.entries(record).filter(([, v]) => v && v.updatedAt >= cutoff);
  if (entries.length > maxEntries) {
    entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
    entries.length = maxEntries;
  }
  for (const key of Object.keys(record)) {
    delete record[key];
  }
  for (const [k, v] of entries) {
    record[k] = v;
  }
}

function flushNow(): void {
  if (!memoryCache) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    pruneMap(memoryCache.serper, 400);
    pruneMap(memoryCache.techIdentify, 500);
    pruneMap(memoryCache.nodeQueries, 300);
    pruneMap(memoryCache.enrichments, 200);
    const tmp = `${CACHE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(memoryCache, null, 2), 'utf-8');
    fs.renameSync(tmp, CACHE_FILE);
  } catch (err) {
    console.warn('Failed to persist cache.json:', err);
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushNow();
  }, 250);
}

export function hashText(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function getNodeContentHash(
  node: Pick<SpecNode, 'type' | 'title' | 'description' | 'detailedContent'>,
): string {
  return hashText(
    `${node.type}|${node.title.trim()}|${node.description.trim()}|${node.detailedContent.trim()}`,
  );
}

function isFresh<T>(entry: CacheEnvelope<T> | undefined): entry is CacheEnvelope<T> {
  return Boolean(entry && Date.now() - entry.updatedAt < CACHE_TTL_MS);
}

export function getCachedSerperEntry(normalizedQuery: string): SerperCacheEntry | undefined {
  const state = loadState();
  const entry = state.serper[normalizedQuery];
  if (isFresh(entry) && entry.value.results.length > 0) {
    return entry.value;
  }
  return undefined;
}

export function setCachedSerperEntry(normalizedQuery: string, value: SerperCacheEntry): void {
  const state = loadState();
  state.serper[normalizedQuery] = { value, updatedAt: Date.now() };
  scheduleFlush();
}

export function getCachedTechIdentification(contentHash: string): CachedIdentifiedTech[] | undefined {
  const state = loadState();
  const entry = state.techIdentify[contentHash];
  return isFresh(entry) ? entry.value : undefined;
}

export function setCachedTechIdentification(
  contentHash: string,
  value: CachedIdentifiedTech[],
): void {
  const state = loadState();
  state.techIdentify[contentHash] = { value, updatedAt: Date.now() };
  scheduleFlush();
}

export function getCachedNodeQueries(contentHash: string): CachedSearchQuery[] | undefined {
  const state = loadState();
  const entry = state.nodeQueries[contentHash];
  return isFresh(entry) && entry.value.length > 0 ? entry.value : undefined;
}

export function setCachedNodeQueries(contentHash: string, value: CachedSearchQuery[]): void {
  const state = loadState();
  state.nodeQueries[contentHash] = { value, updatedAt: Date.now() };
  scheduleFlush();
}

export function getCachedEnrichment(key: string): EnrichmentSuggestion | undefined {
  const state = loadState();
  const entry = state.enrichments[key];
  return isFresh(entry) ? entry.value : undefined;
}

export function setCachedEnrichment(key: string, value: EnrichmentSuggestion): void {
  const state = loadState();
  state.enrichments[key] = { value, updatedAt: Date.now() };
  scheduleFlush();
}

export function getProjectFingerprint(
  kind: 'clarify' | 'validate',
  projectId: string,
): string | undefined {
  const state = loadState();
  return state.fingerprints[`${kind}:${projectId}`];
}

export function setProjectFingerprint(
  kind: 'clarify' | 'validate',
  projectId: string,
  fingerprint: string,
): void {
  const state = loadState();
  state.fingerprints[`${kind}:${projectId}`] = fingerprint;
  scheduleFlush();
}
