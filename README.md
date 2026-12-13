






<div align="center">

<!-- <img width="1254" height="1254" alt="image" src=https://github.com/user-attachments/assets/8331d192-09ad-4f75-967d-82936938d33f/>
 -->
<!-- <img width="1912" height="417" alt="Vision2Build Banner" src="<img width="1254" height="1254" alt="image" src="https://github.com/user-attachments/assets/bdf58e6f-5ffc-4f6c-8e9c-bdba126d53ed" />
" /> -->

<br/>

# Vision2Build
**AI-Powered Living Software Specification Platform**

---

**LIVE DEMO** <!--vision-2-build.vercel.app  --> `vision-2-build`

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

https://github.com/user-attachments/assets/554c3a75-1a2e-4fd6-9891-08a92fdba8c6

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

<img width="1910" height="1004" alt="{2380D969-3FB9-4FBE-86D9-61056B1F9D86}" src="https://github.com/user-attachments/assets/c5095725-d5db-4ed9-8ec1-8f186017034e" />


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
