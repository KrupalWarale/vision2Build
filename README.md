 <div align="center">

<img width="100%" src="https://github.com/user-attachments/assets/4cb2c2be-b93a-4c8b-8883-7ed46b0e9772" alt="Vision2Build Banner">

<br>

<h1>Vision2Build</h1>

<h3>AI-Powered Living Software Specification Platform</h3>

<p>Transform raw product requirements into interactive, validated engineering blueprints.</p>

<br>
<a href="https://vision-2-build.vercel.app/">Explore the Live Demo</a>
<br><br>

<img src="https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React">
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/Vite_8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite">
<img src="https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
<img src="https://img.shields.io/badge/Google_Gemini-4285F4?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini">
<img src="https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white" alt="Express">

</div>

---

## 01 — The Problem

Many software projects begin with an idea, but that idea is not always clearly defined. Clients often know what they want to achieve but struggle to explain every feature, business rule, constraint, or expected behavior. As a result, developers must interpret incomplete descriptions, make assumptions, and repeatedly go back to clients for clarification.

This gap in communication can lead to misunderstood requirements, overlooked features, conflicting expectations, project delays, and costly rework. Even when requirements are documented, they are often scattered across conversations and documents, making it difficult to understand how different requirements relate to one another or how a change in one area may affect the rest of the project.

The real challenge is not just collecting requirements; it is turning an evolving idea into a clear, consistent, and traceable understanding of what needs to be built. This challenge affects software development companies, freelance developers, startups, student project teams, and clients alike.



## 02 — The Solution

## The Solution

Vision2Build is an AI-powered requirement engineering platform that transforms unclear project ideas into structured, traceable, and research-supported software development blueprints.

1. **Project Idea Analysis:** AI agents analyze the client's project description and uploaded documents to understand the project scope and objectives.

2. **Requirement Extraction:** Extracts functional and non-functional requirements and organizes them into structured nodes such as client statements, user stories, business rules, and acceptance criteria.

3. **Ambiguity Detection and Clarification:** Identifies missing information, ambiguities, and conflicts, then generates priority-based questions to clarify client expectations.

4. **Requirement DNA and Traceability:** Assigns each requirement a unique ID, source, status, and dependencies. Connects nodes such as components, APIs, database entities, and test cases through relationships in an interactive dependency graph.

5. **What-if Impact Simulation:** Analyzes downstream dependencies to identify how proposed changes to one requirement or node may affect other parts of the system.

6. **Blueprint Generation and Approval:** Generates a structured, versioned software blueprint for review, approval, and PDF export.

**Research and Technical Discovery:** Vision2Build also supports technical research through implementation queries and web-grounded enrichment. Users can explore relevant technologies, discover official documentation, and attach verified references to individual nodes, helping them make informed technical decisions and build a stronger foundation for implementation.
  <br>

<div align="center">
 
## VIDEO DEMO


https://github.com/user-attachments/assets/a3247d62-5244-484e-b6ca-5d546eeabe4e



</div>

---

## 03 — Project Architecture

The platform combines document processing, interactive graph visualization, AI-powered analysis, web-based technical enrichment and persistent project data.

<div align="center">

<img width="100%" src="https://github.com/user-attachments/assets/2dd30b8d-7aef-4453-92df-1931fced3103" alt="Vision2Build system architecture">

</div>

---

## 04 — Core Features

<table>
<tr>
<td width="50%" valign="top">

### Document Ingestion

Import PDF, DOCX and TXT documents and extract structured requirements.

</td>
<td width="50%" valign="top">

### Interactive Dependency Graph

Explore connected requirements and architecture nodes with automatic graph layout.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Knowledge Enrichment

Use Serper Search API to retrieve relevant technical information and references.

</td>
<td width="50%" valign="top">

### Quality Validation

Identify missing details, contradictions and structural issues in specifications.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### AI Clarification & Assistant

Identify unresolved questions and refine specifications through guided interactions.

</td>
<td width="50%" valign="top">

### What-If Impact Simulation

Trace downstream dependencies and evaluate potential changes before approval.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Version History

Save specification snapshots and review changes across project iterations.

</td>
<td width="50%" valign="top">

### Engineering Blueprint Export

Generate shareable engineering specifications and export graph visualizations.

</td>
</tr>
</table>

---

## 05 — Specification Lifecycle

The complete workflow takes a project from document ingestion to an exportable engineering blueprint.

<div align="center">

<img width="100%" src="https://github.com/user-attachments/assets/3fee5e6c-43f0-4e01-819c-213b37635b39" alt="Specification lifecycle">

</div>

---

## 06 — Technology Stack

| Layer | Technologies |
|:---|:---|
| **Frontend** | React 19 · TypeScript · Vite 8 · Tailwind CSS v4 |
| **Graph & Layout** | `@xyflow/react` · Dagre |
| **AI Integration** | Google Gemini · `@google/genai` |
| **Web Search** | Serper Search API |
| **Backend** | Express · Multer |
| **Document Processing** | `pdf-parse` · Mammoth · Zod |
| **UI & Animation** | Motion · Lucide React |
| **Data Persistence** | JSON File Store |

---



## 08 — Getting Started

### Prerequisites

- Node.js and npm
- Google Gemini API key
- Serper API key

### Installation

**Step 1 — Clone the repository**

```bash
git clone https://github.com/YOUR_USERNAME/Vision2Build.git
cd Vision2Build
```

**Step 2 — Install dependencies**

```bash
npm install
```

**Step 3 — Configure environment variables**

```bash
cp .env.example .env
```

Add your API credentials to `.env`:

```env
GEMINI_API_KEY=your_gemini_api_key
SERPER_API_KEY=your_serper_api_key
```

**Step 4 — Start the development server**

```bash
npm run dev
```

The application runs at:

`http://localhost:3000`

---

<div align="center">

<br>

<h3>From Ideas to Intelligent Software Blueprints.</h3>

<strong>Vision2Build</strong>



<sub>Transforming requirements into engineering clarity.</sub>

</div>

<div align="center">

<img width="100%" src="https://github.com/user-attachments/assets/6af42766-a193-466e-92f4-12a7fd5cca8a" alt="Vision2Build application interface">

<br>

</div>

---
