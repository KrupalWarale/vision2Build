<div align="center">

<!-- Replace with your banner image URL -->
<!-- <img width="1912" height="417" alt="Vision2Build Banner" src="YOUR_BANNER_IMAGE_URL" /> -->

<br/>

# Vision2Build
**AI-Powered Living Software Specification Platform**

---

**LIVE DEMO** <!-- Add your deployed app URL here --> `https://your-live-demo-url`

<br/>

[![React](https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev)
[![Tailwind](https://img.shields.io/badge/Tailwind_v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Gemini](https://img.shields.io/badge/Gemini-4285F4?style=flat-square&logo=google&logoColor=white)](https://ai.google.dev)

<br/>

*Turn raw product documents into interactive, validated engineering blueprints*

</div>

---

### The Problem

Software specifications usually live in scattered PDFs, docs, and chat threads—making it hard to spot missing requirements, hidden dependencies, or downstream impacts before coding begins.

**Vision2Build closes this gap.**

---

### The Solution

One workspace that converts messy requirement documents into a structured, evolving dependency graph ready for engineering.

<!-- Replace with your solution / architecture diagram image -->
<!-- <img width="1236" height="292" alt="Solution Overview" src="YOUR_SOLUTION_DIAGRAM_URL" /> -->

```
Upload Docs (PDF / DOCX / TXT)  →  Extract Spec Graph  →  Enrich & Validate  →  Simulate Impact  →  Export Blueprint
```

---

### Features

- **Document Ingestion** — Parse PDF, DOCX, and text files directly into structured requirement nodes
- **Interactive Dependency Graph** — Explore and auto-layout architecture nodes with React Flow & Dagre
- **Serper Knowledge Enrichment** — Pull live web context to fill technical gaps on any node
- **Quality Validation** — Catch missing details, contradictions, and structural issues automatically
- **AI Clarification & Assistant** — Surface open questions and refine specs through guided drawers
- **What-If Impact Simulation** — Trace downstream effects before changing a single requirement
- **Version Control** — Save snapshots and review history across specification iterations
- **Blueprint Export** — Generate clean, shareable engineering specifications

---

### Specification Lifecycle

<!-- Replace with your lifecycle diagram image -->
<!-- <img width="836" height="302" alt="Specification Lifecycle" src="YOUR_LIFECYCLE_DIAGRAM_URL" /> -->

```
Ingest  →  Extract  →  Clarify  →  Enrich  →  Validate  →  Simulate  →  Snapshot  →  Export
```

---

### Screenshots

<table>
  <tr>
    <td width="33%" align="center">
      <!-- Replace src with your screenshot URL -->
      <img src="YOUR_GRAPH_WORKSPACE_SCREENSHOT" width="100%" alt="Graph Workspace" />
      <br/>
      <b>Graph Workspace</b>
      <br/>
      <sub>Interactive spec graph</sub>
    </td>
    <td width="33%" align="center">
      <!-- Replace src with your screenshot URL -->
      <img src="YOUR_INSPECTOR_VALIDATION_SCREENSHOT" width="100%" alt="Validation & Inspector" />
      <br/>
      <b>Node Inspector & Validation</b>
      <br/>
      <sub>Enrich & verify quality</sub>
    </td>
    <td width="33%" align="center">
      <!-- Replace src with your screenshot URL -->
      <img src="YOUR_BLUEPRINT_EXPORT_SCREENSHOT" width="100%" alt="Blueprint Export" />
      <br/>
      <b>Blueprint & History</b>
      <br/>
      <sub>Track versions & export</sub>
    </td>
  </tr>
</table>

---

### 🛠️ Technology Stack

| **Layer** | **Technologies** |
|:---|:---|
| 🎨 **Frontend** | React 19 · TypeScript · Vite 8 · Tailwind CSS v4 |
| 🕸️ **Graph & Layout** | `@xyflow/react` · Dagre |
| 🤖 **AI Integration** | Google Gemini (`@google/genai`) · Serper Search API |
| ⚙️ **Backend** | Express · Multer · `pdf-parse` · Mammoth · Zod |
| 📊 **UI & Motion** | Motion · Lucide React |
| 💾 **Data Persistence** | JSON File Store (`data/projects.json`) |

---

## Quick Start

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/Vision2Build.git

# Navigate to project
cd Vision2Build

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
# Add GEMINI_API_KEY and SERPER_API_KEY to .env

# Start development server
npm run dev
```

App runs at `http://localhost:3000`.
