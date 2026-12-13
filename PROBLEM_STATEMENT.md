# Problem Statement — Vision2Build

## 1. The Core Problem

Software projects rarely fail because teams cannot write code—they fail because **requirements start fragmented, ambiguous, and disconnected from technical reality**, and stay that way as the product evolves.

Today, product specifications live across scattered PDFs, Word documents, meeting notes, spreadsheets, and ad-hoc AI chat threads. By the time engineering begins:
* **Hidden dependencies are missed** — changing one business rule silently breaks an API contract, database schema, security requirement, or test case.
* **Ambiguities and contradictions surface too late** — teams discover conflicting rules or missing acceptance criteria mid-sprint, causing expensive rework.
* **Specs drift from real-world documentation & technologies** — requirements reference APIs, payment standards, databases, or security controls without verified links, constraints, or rate limits.
* **Edits happen blindly without impact visibility** — stakeholders ask for *"one small change"* with no way to simulate what downstream components and tests will be affected before committing.
* **No living source of truth exists** — static documents immediately go stale, while chat-based AI edits overwrite requirements without version history, audit trails, or human approval.

**In short:** Teams lack a **living, visual, web-grounded specification workspace** that bridges messy human ideas and production-ready engineering blueprints—without turning every change into guesswork.

---

## 2. Who Experiences This Problem?

| Role | Daily Pain Point |
| :--- | :--- |
| **Product Managers & Founders** | Turning raw client briefs and PDFs into complete specs without missing edge cases or hidden engineering dependencies. |
| **Software Architects & Tech Leads** | Translating functional goals into APIs, data models, non-functional security/latency requirements, and verified tech stacks. |
| **Developers & QA Engineers** | Receiving vague, untestable requirements with no traceability between user stories, API endpoints, database tables, and test cases. |
| **Consultancies & Agencies** | Managing frequent client scope changes where a single change impacts multiple modules, timelines, and compliance rules. |

---

## 3. Why Existing Approaches Fall Short

| Approach | Where It Breaks |
| :--- | :--- |
| **Static Docs (PDF, Word, Notion, Confluence)** | Linear walls of text hide dependency graphs; updates don't propagate; no automated contradiction checks or what-if simulation. |
| **Plain Diagramming Tools (Miro, Lucidchart, Excalidraw)** | Visually helpful, but diagrams are passive pictures—no requirement versioning, validation, live web docs grounding, or AI impact analysis. |
| **Standard AI Chatbots** | Great for brainstorming, terrible as a system of record—context gets lost in long threads, hallucinated technical details aren't verified against live docs, and edits lack approval gates or graph traceability. |

---

## 4. Our Solution: Vision2Build

**Vision2Build** reframes software specification from a **static document** into a **living, interactive, approval-gated dependency graph**:

| Problem | How Vision2Build Solves It |
| :--- | :--- |
| **Messy, scattered requirements** | Ingests client briefs plus PDF, DOCX, and TXT files and extracts a structured, scope-aware specification graph (`client_statement` → `user_story` → `functional_req` / `business_rule` → `api` / `component` / `db_entity` → `acceptance_criteria` / `test_case`). |
| **Hidden dependencies across UI, API, DB & QA** | Visualizes every relationship on an interactive React Flow canvas with Dagre auto-layout, 5-column architectural swimlanes, Flow Pulse dependency tracing, and Executive stakeholder view. |
| **Vague, conflicting, or untestable specs** | Combines deterministic structural checks with AI validation audits and structured Clarification drawers so gaps are resolved explicitly before coding starts. |
| **Outdated or hallucinated technical details** | Uses on-demand **Serper** live web search + **Gemini** synthesis to attach official documentation, security considerations, rate-limit constraints, and concrete technology stacks with logos and official links—all strictly approval-gated so client intent is never overwritten. |
| **Risky requirement changes mid-project** | Provides a **What-If & Direct-Edit Impact Simulator** that traverses downstream dependencies, previews proposed before/after changes per impacted node, and commits updates atomically. |
| **Lack of governance & token waste** | Enforces human-in-the-loop approval for AI Write plans and enrichments, tracks node & project version snapshots with diff comparison, and uses persistent content-hash + Serper caching so teams never waste AI tokens or search credits. |

---

## 5. Target Outcome

Transform raw product ideas into **validated, dependency-aware, web-grounded engineering blueprints** in minutes—so teams spot risks before writing a single line of code, trace every requirement end to end, and evolve specs safely as products grow.
