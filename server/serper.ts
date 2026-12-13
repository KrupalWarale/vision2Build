import type {
  ExternalReference,
  NodeTechnology,
  SerperCacheEntry,
  SpecNode,
} from '../src/types.ts';
import { getCachedSerperEntry, setCachedSerperEntry } from './cache.ts';

const SERPER_ENDPOINT = 'https://google.serper.dev/search';

const PRIORITY_DOMAINS: Array<{ match: string; category: ExternalReference['category'] }> = [
  { match: 'docs.stripe.com', category: 'api_reference' },
  { match: 'stripe.com', category: 'api_reference' },
  { match: 'developer.mozilla.org', category: 'official_docs' },
  { match: 'datatracker.ietf.org', category: 'standard' },
  { match: 'owasp.org', category: 'security' },
  { match: 'nist.gov', category: 'standard' },
  { match: 'pcisecuritystandards.org', category: 'security' },
  { match: 'w3.org', category: 'standard' },
  { match: 'postgresql.org', category: 'official_docs' },
  { match: 'redis.io', category: 'official_docs' },
  { match: 'react.dev', category: 'official_docs' },
  { match: 'nextjs.org', category: 'official_docs' },
  { match: 'tailwindcss.com', category: 'official_docs' },
  { match: 'typescriptlang.org', category: 'official_docs' },
  { match: 'nodejs.org', category: 'official_docs' },
  { match: 'expressjs.com', category: 'official_docs' },
  { match: 'fastapi.tiangolo.com', category: 'official_docs' },
  { match: 'kubernetes.io', category: 'official_docs' },
  { match: 'docs.docker.com', category: 'official_docs' },
  { match: 'grafana.com', category: 'official_docs' },
  { match: 'playwright.dev', category: 'official_docs' },
  { match: 'vitest.dev', category: 'official_docs' },
  { match: 'jestjs.io', category: 'official_docs' },
  { match: 'graphql.org', category: 'official_docs' },
  { match: 'grpc.io', category: 'official_docs' },
  { match: 'swagger.io', category: 'standard' },
  { match: 'openapis.org', category: 'standard' },
  { match: 'jwt.io', category: 'standard' },
  { match: 'oauth.net', category: 'standard' },
  { match: 'prisma.io', category: 'official_docs' },
  { match: 'orm.drizzle.team', category: 'official_docs' },
  { match: 'supabase.com', category: 'official_docs' },
  { match: 'firebase.google.com', category: 'official_docs' },
  { match: 'mongodb.com', category: 'official_docs' },
  { match: 'dev.mysql.com', category: 'official_docs' },
  { match: 'sqlite.org', category: 'official_docs' },
  { match: 'elastic.co', category: 'official_docs' },
  { match: 'kafka.apache.org', category: 'official_docs' },
  { match: 'rabbitmq.com', category: 'official_docs' },
  { match: 'twilio.com', category: 'api_reference' },
  { match: 'auth0.com/docs', category: 'security' },
  { match: 'clerk.com/docs', category: 'official_docs' },
  { match: 'sentry.io', category: 'official_docs' },
  { match: 'opentelemetry.io', category: 'official_docs' },
  { match: 'cloud.google.com/docs', category: 'official_docs' },
  { match: 'docs.aws.amazon.com', category: 'official_docs' },
  { match: 'docs.github.com', category: 'api_reference' },
  { match: 'rfc-editor.org', category: 'standard' },
  { match: 'webhooks.fyi', category: 'standard' },
  { match: 'docs.', category: 'official_docs' },
];

function classifyReference(url: string): ExternalReference['category'] {
  const lower = url.toLowerCase();
  for (const rule of PRIORITY_DOMAINS) {
    if (lower.includes(rule.match)) return rule.category;
  }
  return 'article';
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

export function buildSearchQueriesForNode(node: SpecNode): string[] {
  const title = node.title.trim();
  const base = title.replace(/[^\w\s/-]+/g, ' ').trim();

  if (node.type === 'api') {
    return [
      `${base} official API documentation best practices`,
      `${base} security webhook idempotency rate limits`,
    ];
  }
  if (node.type === 'db_entity') {
    return [`PostgreSQL schema design ${base} indexing constraints best practices`];
  }
  if (node.type === 'non_functional_req') {
    return [`${base} technical standard OWASP NIST benchmark`];
  }
  if (node.type === 'component') {
    return [`${base} software architecture design pattern documentation`];
  }
  if (node.type === 'test_case' || node.type === 'acceptance_criteria') {
    return [`${base} automated testing strategy edge cases`];
  }
  return [`${base} software specification best practices official docs`];
}

export function shouldSkipNodeForEnrichment(node: SpecNode): boolean {
  // Don't waste Serper searches on pure client statements or tiny draft placeholders
  if (node.type === 'client_statement') return true;
  if (node.title.trim().length < 5) return true;
  return false;
}

async function fetchPageExcerpt(url: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Vision2Build-SpecEnricher/1.0',
        Accept: 'text/html,text/plain;q=0.9',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return '';
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('text/plain')) return '';
    const html = await res.text();
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return stripped.slice(0, 500);
  } catch {
    return '';
  }
}

export interface SerperKnowledgeGraph {
  title?: string;
  type?: string;
  website?: string;
  imageUrl?: string;
  description?: string;
}

export interface SerperSearchResult {
  query: string;
  references: ExternalReference[];
  knowledgeGraph?: SerperKnowledgeGraph;
  pageExcerpts: Array<{ url: string; excerpt: string }>;
  fromCache: boolean;
}

export async function searchSerperWithCache(
  query: string,
  cache: Record<string, SerperCacheEntry>,
  numResults = 5,
  options?: { skipExcerpt?: boolean },
): Promise<SerperSearchResult> {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) {
    throw new Error('SERPER_API_KEY is not configured in the server environment.');
  }

  const normalizedKey = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const cached = cache[normalizedKey] ?? getCachedSerperEntry(normalizedKey);
  if (cached && cached.results.length > 0) {
    if (!cache[normalizedKey]) {
      cache[normalizedKey] = cached;
    }
    return {
      query,
      references: cached.results,
      knowledgeGraph: cached.knowledgeGraph,
      pageExcerpts: [],
      fromCache: true,
    };
  }

  const response = await fetch(SERPER_ENDPOINT, {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: query,
      num: numResults,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Serper API error (${response.status}): ${errText || response.statusText}`);
  }

  const data = (await response.json()) as {
    knowledgeGraph?: {
      title?: string;
      type?: string;
      website?: string;
      imageUrl?: string;
      description?: string;
    };
    organic?: Array<{ title?: string; link?: string; snippet?: string }>;
  };

  const now = new Date().toISOString();
  const organic = (data.organic ?? []).filter((item) => item.link && item.title);
  const knowledgeGraph: SerperKnowledgeGraph | undefined = data.knowledgeGraph
    ? {
        title: data.knowledgeGraph.title,
        type: data.knowledgeGraph.type,
        website: data.knowledgeGraph.website,
        imageUrl: data.knowledgeGraph.imageUrl,
        description: data.knowledgeGraph.description,
      }
    : undefined;

  // Rank official docs, API refs, standards, and security sources higher
  const scored = organic
    .map((item) => {
      const url = item.link!;
      const category = classifyReference(url);
      const rank =
        category === 'official_docs' || category === 'api_reference'
          ? 0
          : category === 'standard' || category === 'security'
            ? 1
            : 2;
      return { item, url, category, rank };
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, numResults);

  const references: ExternalReference[] = scored.map((entry, idx) => ({
    id: `ref-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    title: entry.item.title || hostnameOf(entry.url),
    url: entry.url,
    source: hostnameOf(entry.url),
    snippet: entry.item.snippet || '',
    retrievedAt: now,
    category: entry.category,
  }));

  // Fetch excerpt from top authoritative URL only when needed for AI synthesis
  const pageExcerpts: Array<{ url: string; excerpt: string }> = [];
  if (!options?.skipExcerpt && references[0] && references[0].snippet.length < 160) {
    const excerpt = await fetchPageExcerpt(references[0].url);
    if (excerpt) {
      pageExcerpts.push({ url: references[0].url, excerpt });
    }
  }

  const cacheEntry: SerperCacheEntry = {
    query,
    results: references,
    knowledgeGraph,
    fetchedAt: now,
  };
  cache[normalizedKey] = cacheEntry;
  if (references.length > 0) {
    setCachedSerperEntry(normalizedKey, cacheEntry);
  }

  return {
    query,
    references,
    knowledgeGraph,
    pageExcerpts,
    fromCache: false,
  };
}

export interface TechCandidateInput {
  name: string;
  category?: string;
  searchQuery?: string;
}

const AGGREGATOR_HOSTS = [
  'medium.com',
  'reddit.com',
  'quora.com',
  'youtube.com',
  'stackoverflow.com',
  'geeksforgeeks.org',
  'w3schools.com',
  'tutorialspoint.com',
  'linkedin.com',
  'facebook.com',
  'x.com',
  'twitter.com',
];

function isAggregatorHost(host: string): boolean {
  const lower = host.toLowerCase();
  return AGGREGATOR_HOSTS.some((bad) => lower === bad || lower.endsWith(`.${bad}`));
}

function faviconUrlForDomain(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

function pickBestReferenceForTech(refs: ExternalReference[]): ExternalReference | undefined {
  if (refs.length === 0) return undefined;
  const nonAggregator = refs.filter((r) => !isAggregatorHost(r.source));
  const pool = nonAggregator.length > 0 ? nonAggregator : refs;
  const official = pool.find(
    (r) => r.category === 'official_docs' || r.category === 'api_reference' || r.category === 'standard' || r.category === 'security',
  );
  return official ?? pool[0];
}

function slugifyTechId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tech';
}

export async function discoverNodeTechnologiesWithSerper(
  node: SpecNode,
  cache: Record<string, SerperCacheEntry>,
  identified?: TechCandidateInput[],
): Promise<{
  technologies: NodeTechnology[];
  searchesExecuted: number;
  cacheHits: number;
}> {
  const now = new Date().toISOString();
  const candidates: TechCandidateInput[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(identified)) {
    for (const item of identified) {
      const name = (item.name || '').trim();
      if (!name) continue;
      const id = slugifyTechId(name);
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      candidates.push({
        name,
        category: item.category?.trim() || 'Technology',
        searchQuery: item.searchQuery?.trim() || `${name} official documentation`,
      });
    }
  } else {
    // Lightweight fallback only if Gemini was unavailable: check existing externalReferences or explicit dotted tokens
    for (const ref of node.externalReferences ?? []) {
      const domain = ref.source;
      const id = slugifyTechId(domain);
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      candidates.push({
        name: ref.title.split(/\s+[|\-–—:]\s+/)[0].trim() || domain,
        category: ref.category.replace('_', ' '),
        searchQuery: `${domain} official documentation`,
      });
    }
  }

  const technologies: NodeTechnology[] = [];
  const resolvedIds = new Set<string>();
  let searchesExecuted = 0;
  let cacheHits = 0;

  if (candidates.length > 0) {
    const limited = candidates.slice(0, 4);
    const results = await Promise.all(
      limited.map(async (cand) => ({
        cand,
        res: await searchSerperWithCache(
          cand.searchQuery || `${cand.name} official documentation`,
          cache,
          5,
          { skipExcerpt: true },
        ),
      })),
    );

    for (const { cand, res } of results) {
      if (res.fromCache) cacheHits += 1;
      else searchesExecuted += 1;

      const bestRef = pickBestReferenceForTech(res.references);
      const kg = res.knowledgeGraph;
      const chosenUrl = bestRef?.url || kg?.website || '';
      const domain = chosenUrl ? hostnameOf(chosenUrl) : '';
      const kgImg = kg?.imageUrl && /^https:\/\//i.test(kg.imageUrl) ? kg.imageUrl : undefined;
      const iconUrl = kgImg || (domain && domain !== 'web' ? faviconUrlForDomain(domain) : undefined);

      const id = slugifyTechId(cand.name);
      if (!resolvedIds.has(id)) {
        resolvedIds.add(id);
        technologies.push({
          id,
          name: cand.name,
          category: cand.category || kg?.type || 'Technology',
          url: chosenUrl || undefined,
          domain: domain && domain !== 'web' ? domain : undefined,
          iconUrl,
          snippet: bestRef?.snippet || kg?.description || undefined,
          source: kg ? 'serper_kg' : 'serper',
          fetchedAt: now,
        });
      }
    }
  }

  return { technologies, searchesExecuted, cacheHits };
}

export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;

  async function next(): Promise<void> {
    while (nextIdx < items.length) {
      const current = nextIdx++;
      results[current] = await worker(items[current]);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

