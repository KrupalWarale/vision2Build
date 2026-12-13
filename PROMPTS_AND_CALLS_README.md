# Vision2Build — Complete AI Prompts, Serper Queries & API Calls Reference

This document contains the complete, verbatim reference of every **LLM prompt**, **Serper search query template**, **local browser query rule**, and **server API call** used by Vision2Build. It is intended for independent analysis, auditing, and prompt engineering.

---

## 1. Runtime & Model Configuration

| Setting | Value | Source |
| :--- | :--- | :--- |
| LLM SDK | `@google/genai` (server-side only) | `server/ai.ts` |
| Model | `gemini-4-hydrogen` | `server/ai.ts:17` |
| Thinking Level | `ThinkingLevel.LOW` | All calls in `server/ai.ts` |
| Output Format | `responseMimeType: 'application/json'` with strict `responseSchema` | All calls in `server/ai.ts` |
| Web Search API | `https://google.serper.dev/search` (`X-API-KEY` header) | `server/serper.ts:3` |
| Persistence | Atomic JSON store (`data/projects.json`) | `server/store.ts` |
| Auth / Secrets | `process.env.GEMINI_API_KEY`, `process.env.SERPER_API_KEY` | `.env` / Settings > Secrets |

> **Important:** `GEMINI_API_KEY` and `SERPER_API_KEY` are never sent to the browser. All AI and Serper calls execute exclusively on the Express backend (`server.ts`).

---

## 2. All Server API Endpoints (`server.ts`)

| Method & Path | Rate Limit | Execution Mode | Calls Under the Hood |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | None | Sync | Returns `{ ok, geminiConfigured, serperConfigured }` |
| `GET /api/projects` | None | Sync | Reads all projects from `data/projects.json` |
| `GET /api/projects/:id` | None | Sync | Fetches one project by ID |
| `POST /api/projects` | None | Sync | Creates/imports a project record |
| `PUT /api/projects/:id` | None | Sync | Atomically updates a project record |
| `DELETE /api/projects/:id` | None | Sync | Deletes a project record |
| `POST /api/projects/extract` | 20/min | **Async (`202` + `jobId`)** | `parseUploadedFile` → `extractRequirementsWithGemini` → `computeAutoLayout` → `runDeterministicValidation` |
| `GET /api/projects/extract/:jobId` | None | Poll | Returns `{ status: 'running' | 'done' | 'error', elapsedSeconds, project?, error? }` |
| `POST /api/projects/:id/clarify/generate` | 20/min | Sync | `generateClarificationsWithGemini` |
| `POST /api/projects/:id/validate` | 25/min | Sync | `runDeterministicValidation` → (optional) `enhanceValidationWithGemini` |
| `POST /api/projects/:id/enrich` | 20/min | Sync (concurrency=2) | `buildSearchQueriesForNode` → `searchSerperWithCache` → `synthesizeEnrichmentWithGemini` |
| `POST /api/projects/:id/simulate` | 25/min | Sync | `findDownstreamDependencies` (BFS) → `analyzeImpactWithGemini` |
| `POST /api/projects/:id/chat` | 35/min | **Async (`202` + `jobId`)** | `runAssistantWithGemini` (read or write mode) |
| `GET /api/projects/chat/:jobId` | None | Poll | Returns `{ status: 'running' | 'done' | 'error', elapsedSeconds, project?, assistantMessage?, error? }` |
| `POST /api/projects/:id/nodes/:nodeId/queries` | 30/min | Sync | `generateSearchQueriesWithGemini` (suggestions only — browser executes search directly) |

---

## 3. Verbatim Gemini Prompts (`server/ai.ts`)

### 3.1 Full-Stack Specification Graph Extraction
- **Function:** `extractRequirementsWithGemini` (`server/ai.ts:82–229`)
- **Triggered by:** `POST /api/projects/extract` (New Project modal)
- **Context limit:** Each uploaded document or idea text is sliced to `12,000` characters.
- **Verbatim Prompt:**

```text
You are a Principal Full-Stack Software Architect designing a complete end-to-end specification graph for "${params.projectName}".
Project description: ${params.projectDescription}

Trace EVERYTHING in the system from the very moment a user opens the app all the way through client-side UI, API transport, server-side services, database/cache persistence, external integrations, observability, security, and verification.

Create as many rich, detailed, well-connected nodes as the actual project scope genuinely requires — do NOT artificially cap yourself or add filler. Let the complexity of the system dictate the size, spanning ALL relevant node types:
- client_statement (CS-001...): core client goals & constraints from the source material.
- user_story (US-001...): end-to-end journeys from opening the app (landing/onboarding/auth) through primary actions and confirmation/post-action views.
- functional_req (FR-001...): cover BOTH client-side flows (app launch, navigation, search/browse, forms, state/cart/booking, checkout/action screens, error/retry UI, user history/dashboard) AND server-side behaviors (session/auth, validation, orchestration, notifications, background jobs, admin/ops controls).
- non_functional_req (NFR-001...): latency/throughput, scalability, high availability, security/auth/RBAC, encryption/PCI/privacy compliance, rate limiting, observability/monitoring, and mobile/accessibility responsiveness.
- business_rule (BR-001...): critical domain policies, locks/timeouts, limits, pricing/refund rules, idempotency, and failure-handling rules.
- component (CMP-001...): clearly separate Client-Side UI components/modules (e.g., App Shell & Navigation, Core Flow UI, Client State/Store) from Server-Side services (e.g., API Gateway, Domain Orchestrator, Async Worker/Queue, Notification Service).
- api (API-001...): concrete HTTP/WebSocket endpoints with method, path, auth requirement, request/response summary, and error codes covering the full client-to-server lifecycle.
- db_entity (DB-001...): normalized tables/collections and cache/queue keys (e.g., users, core domain records, transactions/payments, audit logs, session/lock store) with key columns and indexes.
- acceptance_criteria (AC-001...): concrete Given/When/Then criteria covering UI behavior, API contracts, concurrency, and failure paths.
- test_case (TC-001...): unit, integration/API, E2E UI journey, security, and load/stress test cases.

Rules:
1. Cover the FULL vertical slice end-to-end: App Open → Client UI → Auth/Validation → API Request → Server Business Logic → DB/Cache/Queue → External Integration → Response/Notification → UI Confirmation & Error Recovery.
2. Clearly distinguish client-side vs server-side responsibilities inside titles/descriptions (e.g., prefix or state "Client UI:" vs "Server:" in detailedContent where helpful).
3. Do NOT invent client business decisions. Mark any inferred technical component, API, DB table, NFR, or edge case with source.isInferred = true.
4. Quote the original client statement in source.originalStatement where available, plus documentName and section.
5. Connect nodes thoroughly with meaningful typed edges (derives, depends_on, implements, constrained_by, reads_writes, verifies, exposes, triggers, relates_to) so the full client-to-server path is traceable. Every node ID in edges must exist in nodes.

Source material:
${docContext}
```

- **Structured Output Schema:**
  - `nodes[]`: `{ id, type, title, description, detailedContent, priority, status, source: { documentName, section?, page?, originalStatement, isInferred } }`
  - `edges[]`: `{ source, target, label, isInferred, description? }`
  - *(Clarifications are NOT generated eagerly here — they run lazily on demand when the user opens Clarify and clicks Generate.)*

---

### 3.2 Clarification Question Generator
- **Function:** `generateClarificationsWithGemini` (`server/ai.ts:231–282`)
- **Triggered by:** `POST /api/projects/:id/clarify/generate`
- **Verbatim Prompt:**

```text
Analyze this specification graph and generate as many high-impact clarification questions as are genuinely needed (no arbitrary fixed count; include only real gaps, no filler), prioritized by business importance and downstream risk. Focus on missing business rules, ambiguity, conflicts, incomplete workflows, security/performance, and missing acceptance criteria.

Nodes:
${nodeDigest}

Edges:
${edgeDigest}
```

- **Context format:**
  - `nodeDigest`: `${id} [${type}] (${status}, ${priority}): ${title} — ${description}`
  - `edgeDigest`: `${source} -[${label}]-> ${target}`
- **Structured Output Schema:**
  - Array of `{ targetNodeId, category, priority, question, context, suggestedOptions[] }`
  - Categories: `missing_business_rule`, `ambiguous`, `conflict`, `incomplete_workflow`, `security_performance`, `missing_ac`

---

### 3.3 Validation Findings Enhancer
- **Function:** `enhanceValidationWithGemini` (`server/ai.ts:284–366`)
- **Triggered by:** `POST /api/projects/:id/validate` (runs after local deterministic validation)
- **Verbatim Prompt:**

```text
Review this software specification and its deterministic validation findings.
Return every genuine, actionable validation finding the specification actually has (no arbitrary limit and no filler — include contradictions, missing dependencies, untestable wording, or upgrades for the issues below).
For each finding provide a concrete suggestedFix that improves clarity, measurability, and testability without inventing client business decisions.

Nodes:
${nodeDigest}

Existing findings:
${issueDigest || 'None'}
```

- **Context format:**
  - `nodeDigest`: `${id} [${type}] "${title}": ${description} | Details: ${detailedContent.slice(0, 220)}`
  - `issueDigest`: up to 10 deterministic issues as `- (${nodeId}) [${category}] ${reason}`
- **Structured Output Schema:**
  - Array of `{ nodeId, category, severity, reason, suggestedFix: { title, description, detailedContent, rationale } }`

---

### 3.4 Knowledge Enrichment Synthesizer (Post-Serper)
- **Function:** `synthesizeEnrichmentWithGemini` (`server/ai.ts:368–445`)
- **Triggered by:** `POST /api/projects/:id/enrich` (runs after Serper returns references + top page excerpt)
- **Verbatim Prompt:**

```text
You are enriching a software specification node using retrieved external technical documentation.
NEVER replace client business requirements. Extract concrete technical implementation guidance, API limitations, standards, security considerations, constraints, testing recommendations, and additional dependencies.

Node: ${params.node.id} [${params.node.type}] — ${params.node.title}
Description: ${params.node.description}
Details: ${params.node.detailedContent}

Search Query: ${params.query}
Retrieved References:
${refText}

${excerptText ? `Source Page Excerpts:\n${excerptText}` : ''}
```

- **Structured Output Schema:**
  - `{ summary, technicalDetails[], securityConsiderations[], constraintsAndLimits[], testingRecommendations[], suggestedDependencies[] }`

---

### 3.5 Change Impact & What-If Simulator
- **Function:** `analyzeImpactWithGemini` (`server/ai.ts:447–583`)
- **Triggered by:** `POST /api/projects/:id/simulate` (after deterministic BFS finds downstream nodes up to depth 6, capped at 14 candidates)
- **Verbatim Prompt:**

```text
Perform a rigorous software specification Change Impact Analysis.

TRIGGER NODE: ${params.triggerNode.id} [${params.triggerNode.type}]
BEFORE:
Title: ${params.triggerNode.title}
Description: ${params.triggerNode.description}
Details: ${params.triggerNode.detailedContent}

PROPOSED AFTER:
Summary: ${params.proposedChangeSummary}
Title: ${params.proposedNodeContent.title}
Description: ${params.proposedNodeContent.description}
Details: ${params.proposedNodeContent.detailedContent}

DETERMINISTICALLY REACHABLE DOWNSTREAM NODES:
${JSON.stringify(candidateList, null, 2)}

Analyze every genuinely affected downstream node (include APIs, DB entities, components, user stories, acceptance criteria, and test cases whose spec must change). For each affected node:
- Explain specifically WHY it is impacted.
- Assign severity (critical, high, medium, low).
- Provide concrete proposed afterTitle, afterDescription, and afterDetailedContent.
- Set relationshipKind to "confirmed_dependency" if isInferredPath is false, else "ai_inferred".
Only include nodes from the candidate list that actually need changes or review.
```

- **Structured Output Schema:**
  - `{ overallRisk, riskExplanation, recommendedActions[], impacts: [{ nodeId, severity, reason, afterTitle, afterDescription, afterDetailedContent }] }`

---

### 3.6 Project Assistant Chat — READ Mode
- **Function:** `runAssistantWithGemini` (`server/ai.ts:585–661`)
- **Triggered by:** `POST /api/projects/:id/chat` with `mode: 'read'` (async polled via `GET /api/projects/chat/:jobId`)
- **Context limit:** Last 6 chat messages (`300` chars each), full node/edge digest, open clarifications, up to 8 open validation findings.
- **Verbatim Prompt:**

```text
You are the Vision2Build Project Assistant operating strictly in READ MODE.
You MUST NOT propose modifying project data directly. Answer the user's question concisely and accurately using ONLY the live graph context below. Cite node IDs (like BR-001, FR-004, API-001) wherever relevant.

Project: ${project.name} (v${project.currentVersion}, Baseline: v${project.approvedBaselineVersion ?? 'none'})
Nodes (${project.nodes.length}):
${nodesContext}

Edges (${project.edges.length}):
${edgesContext}

Open Clarifications:
${openClarifications || 'None'}

Open Validation Findings:
${openIssues || 'None'}

Recent History:
${historyDigest || 'None'}

User Question: ${params.message}
```

- **Structured Output Schema:**
  - `{ reply, referencedNodeIds[] }`

---

### 3.7 Project Assistant Chat — WRITE Mode
- **Function:** `runAssistantWithGemini` (`server/ai.ts:663–748`)
- **Triggered by:** `POST /api/projects/:id/chat` with `mode: 'write'` (async polled via `GET /api/projects/chat/:jobId`)
- **Verbatim Prompt:**

```text
You are the Vision2Build Project Assistant operating in WRITE MODE.
The user wants to modify the specification graph. Do NOT claim the change is already saved — generate a clear, structured modification plan that the user will review and approve before execution.

Available action types:
- create_node: payloadJson has { type, title, description, detailedContent, priority, status }
- update_node: payloadJson has { nodeId, title?, description?, detailedContent?, priority?, status? }
- delete_node: payloadJson has { nodeId }
- create_edge: payloadJson has { source, target, label }
- enrich_nodes: payloadJson has { nodeIds: string[] }
- simulate_impact: payloadJson has { nodeId, summary, proposedTitle, proposedDescription, proposedDetailedContent }

Project: ${project.name} (v${project.currentVersion})
Nodes:
${nodesContext}

Edges:
${edgesContext}

Recent History:
${historyDigest || 'None'}

User Instruction: ${params.message}
```

- **Structured Output Schema:**
  - `{ reply, referencedNodeIds[], planSummary, actions: [{ action, summary, payloadJson }] }`
  - Every action is **approval-gated** on the client before mutating the project graph.

---

### 3.8 Node Web Search Query Generator
- **Function:** `generateSearchQueriesWithGemini` (`server/ai.ts:750–799`)
- **Triggered by:** `POST /api/projects/:id/nodes/:nodeId/queries` (Node Inspector → **Queries** tab → **AI Suggest**)
- **Execution note:** Only *generates* search strings. When clicked, the browser opens the search directly (`<a target="_blank" rel="noopener noreferrer">`) with zero external search API executed.
- **Verbatim Prompt:**

```text
Generate practical web search queries that help an engineer or learner deeply understand and implement this software specification node. Include as many genuinely useful, non-redundant queries as fit this node's complexity (no fixed count).
Mix relevant categories:
- Foundational "what is ..." queries (learn)
- Specific tools/technologies like Redis, Kafka, Postgres, JWT, Stripe, etc. (tools)
- Architecture & scaling patterns (architecture)
- Security & compliance concerns (security)
- Testing & load testing strategies (testing)

Keep every query short, natural, and directly searchable in a web browser (3–7 words each).

Node: ${node.id} [${node.type}] — ${node.title}
Description: ${node.description}
Details: ${node.detailedContent}
```

- **Structured Output Schema:**
  - Array of `{ query, category ('learn' | 'tools' | 'architecture' | 'security' | 'testing'), reason }`

---

## 4. Serper Search Queries & Pipeline (`server/serper.ts`)

Serper does **not** use LLM prompts. It builds deterministic Google search queries per node type (`buildSearchQueriesForNode`, `server/serper.ts:40–63`):

| Node Type | Query Template(s) |
| :--- | :--- |
| `api` | 1. `${base} official API documentation best practices`<br>2. `${base} security webhook idempotency rate limits` |
| `db_entity` | `PostgreSQL schema design ${base} indexing constraints best practices` |
| `non_functional_req` | `${base} technical standard OWASP NIST benchmark` |
| `component` | `${base} software architecture design pattern documentation` |
| `test_case`, `acceptance_criteria` | `${base} automated testing strategy edge cases` |
| All other types | `${base} software specification best practices official docs` |

*(Where `base = node.title.trim().replace(/[^\w\s/-]+/g, ' ').trim()`.)*

### Quota & Execution Rules
- **Skipped nodes** (`shouldSkipNodeForEnrichment`, `server/serper.ts:65–70`): `client_statement` nodes and any title shorter than 5 characters.
- **Batch scope cap** (`server.ts:562`): `"all"` scope enriches up to **6** eligible nodes per click.
- **Query cap per node** (`server.ts:584`): `2` queries for `single` scope, `1` query for `selected`/`all`/`outdated`.
- **Concurrency:** `2` nodes processed in parallel (`runWithConcurrency`).
- **Results per query:** `num = 5`.
- **Caching:** Normalized lowercase query key stored inside `project.serperUsage.cache` to avoid duplicate live API calls.
- **Page excerpt scraping:** Fetches the top-ranked URL with a `3000ms` abort timeout, strips `<script>`, `<style>`, and HTML tags, and passes up to `900` characters to Gemini for grounding.

### Domain Ranking Priority (`PRIORITY_DOMAINS`, `server/serper.ts:5–22`)
Results are sorted so higher-trust engineering sources rank first:
1. **Rank 0 (`official_docs` / `api_reference`)**: `docs.stripe.com`, `developer.mozilla.org`, `postgresql.org/docs`, `react.dev`, `nodejs.org/docs`, `cloud.google.com/docs`, `docs.github.com`, any `docs.*`
2. **Rank 1 (`standard` / `security`)**: `datatracker.ietf.org`, `owasp.org`, `nist.gov`, `w3.org`, `swagger.io`, `openapi`, `rfc-editor.org`, `auth0.com/docs`
3. **Rank 2 (`article`)**: Everything else.

---

## 5. Device-Level Local Browser Queries (`src/utils/specHelpers.ts`)

In the Node Inspector's **Queries** tab, instant suggestions are also computed **locally with zero API calls** (`generateLocalNodeQueries`):
- Always adds foundational queries: `what is ${cleanTitle}` and `${cleanTitle} architecture best practices`.
- Matches keywords in the node's title/description/details to append topic-specific queries across 9 domains:
  - Concurrency / locks / high traffic (e.g., `redis distributed lock redlock concurrency`, `optimistic vs pessimistic locking database`, `k6 load testing concurrent requests`)
  - Payments / webhooks (e.g., `idempotent payment api webhook retry pattern`, `pci dss payment security checklist`)
  - Auth / RBAC (e.g., `oauth2 pkce vs jwt session cookies`, `refresh token rotation best practices`)
  - Caching / rate limiting
  - Databases / transactions
  - APIs / WebSockets
  - Queues / async workers
  - Testing / QA
  - Security / compliance
- Caps at 8 deduplicated queries.

### Supported Browser Search Engines (`buildSearchUrl`)
- **Google:** `https://www.google.com/search?q={q}`
- **DuckDuckGo:** `https://duckduckgo.com/?q={q}`
- **Stack Overflow:** `https://stackoverflow.com/search?q={q}`
- **MDN:** `https://developer.mozilla.org/en-US/search?q={q}`
- **YouTube:** `https://www.youtube.com/results?search_query={q}`
