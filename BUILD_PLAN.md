# Life Story PWA — Build Plan

## Vision
A private, local-first Progressive Web App to help you sort through your life story. You write memories, events, people, and reflections; the app helps you organize, connect, search, and narrate them. Data lives on your device first (IndexedDB), syncs optionally to a server, and AI (local + server) assists with summarization, timeline extraction, writing suggestions, and memory linking.

---

## 1. Target Users & Use Cases
| Persona | Goal |
|---------|------|
| Memoir writer | Draft chapters from scattered memories |
| Family historian | Record ancestors, relationships, and stories |
| Therapy/journaling user | Process life events, identify patterns |
| Casual user | Keep a searchable scrapbook of life moments |

**Core user flows:**
1. Capture a memory (text, photo, date, people, tags, location)
2. Browse memories on a timeline or map
3. Link related memories into themes/chapters
4. Use AI to summarize, suggest connections, draft prose
5. Export to PDF/eBook or sync to server

---

## 2. High-Level Architecture

```
Client (PWA, HTML/JS/CSS)
├── Service Worker (offline cache, background sync)
├── IndexedDB (Dexie.js) — local-first database
├── Local AI (Transformers.js / ONNX Runtime Web) — client-side models
└── UI (vanilla JS)

Server (optional, Node.js/Express or Python/FastAPI)
├── REST API for sync
├── PostgreSQL + pgvector (semantic search)
├── Server AI (LLM API or self-hosted model)
└── Auth (email/password or OAuth)

Sync: CouchDB-style change feed or simple last-write-wins with conflict UI
```

---

## 3. Tech Stack (Recommended)

| Layer | Choice | Why |
|-------|--------|-----|
| App shell | Vite + vanilla JS | Fast, tiny, PWA-friendly |
| Styling | Tailwind CSS | Rapid UI, dark mode easy |
| Local DB | Dexie.js over IndexedDB | Offline-first, structured queries |
| Local AI | Transformers.js (ONNX) | Runs in browser, private |
| PWA | Vite PWA plugin / Workbox | Installable, offline |
| Server (opt) | Node.js + Express or Python + FastAPI | Familiar, easy to deploy |
| Server DB | PostgreSQL + pgvector | Relational + semantic search |
| Auth | Supabase Auth or custom JWT | Drop-in auth |
| Deployment | Vercel / Railway / Docker | Simple hosting |

---

## 4. Data Model

**Memory** (core entity)
- id, title, body (markdown), occurred_at (date), created_at, updated_at
- people (array of person IDs), places (array of place IDs), tags (array)
- media (array of photo/audio URLs), mood (enum), privacy (public/private)
- summary (AI-generated), embedding (vector for semantic search)

**Person**
- id, name, relationship, birth_date, notes, avatar_url

**Place**
- id, name, lat/lng, notes, photos

**Theme / Chapter**
- id, title, description, memory_ids (ordered), status (draft/published)

**Relationship** (between memories)
- from_id, to_id, type (follows, inspires, contradicts, similar, etc.)

**Media** (photo/document attachments)
- id, memoryId, blob, filename, mime, size, addedAt

---

## 5. MVP Feature Set (Phase 1 — Complete)

### A. Capture
- [x] Create/edit memory (title, body, date, people, tags, mood, photos/documents)
- [x] Auto-save drafts locally

### B. Organize
- [x] Timeline view (chronological list of memories)
- [x] Tag cloud / filter
- [x] Search (full-text + AI semantic)

### C. Connect
- [x] Memory detail page with media gallery
- [x] Chapters / themes for grouping memories

### D. Export
- [x] Export all memories as Markdown
- [x] Export all memories as PDF (client-side, jsPDF)

### E. PWA Foundation
- [x] Installable (manifest.json, service worker)
- [x] Offline-first (all CRUD works offline)
- [x] Dark mode
- [x] Responsive (mobile + desktop)

### F. Map View
- [x] Map view for location-tagged memories (Leaflet + OpenStreetMap, no API key)

---

## 6. Phase 2 — AI-Enhanced Features (Complete — Local AI)

### Local AI (client-side, private)
- [x] Auto-summarize long memories (Transformers.js summarization model)
- [x] Suggest tags from memory content (zero-shot classification)
- [x] Detect mood/sentiment from memory text
- [x] Semantic search ("find memories about my grandmother's kitchen")
- [x] Embedding generation on save for semantic search

### Server AI (optional, more powerful)
- [ ] Chapter drafting: "Write a chapter about my early career from these 12 memories"
- [ ] Memory synthesis: merge similar memories, resolve duplicates
- [ ] Life-theme detection
- [ ] Writing coach: tone, pacing, structure feedback
- [ ] Audio transcription for voice memos (Whisper)

---

## 7. Phase 3 — Sync & Collaboration
- [ ] User accounts + encrypted sync to server
- [ ] Cross-device (phone + desktop) sync
- [ ] Selective sharing: share one chapter with family
- [ ] Collaborative memoir (co-author with sibling/parent)

---

## 8. File Structure

```
life-story-pwa/
├── index.html
├── manifest.json (via Vite PWA plugin)
├── sw.js (via Workbox)
├── vite.config.js
├── package.json
├── postcss.config.js
├── README.md
├── BUILD_PLAN.md
├── AI_FEATURES.md
├── src/
│   ├── main.js
│   ├── db.js              # Dexie schema + instance
│   ├── storage.js         # Media blob storage
│   ├── ai/
│   │   └── localAI.js     # Transformers.js wrapper
│   ├── pages/
│   │   ├── Home.js
│   │   ├── Capture.js
│   │   ├── Timeline.js
│   │   ├── MemoryDetail.js
│   │   ├── Chapter.js
│   │   └── ChapterDetail.js
│   └── styles/
│       └── tailwind.css
├── icons/
```

---

## 9. Development Roadmap

| Week | Focus | Deliverable |
|------|-------|-------------|
| 1 | Scaffolding + PWA shell | Installable app, offline home page |
| 2 | Local DB + Capture | Create/save/edit memories, IndexedDB |
| 3 | Timeline + Search | Browse memories chronologically, full-text search |
| 4 | Map + Media | Location-tagged memories, photo uploads |
| 5 | Local AI integration | Summarization, tag suggestions, semantic search |
| 6 | Themes/Chapters + Detail | Group memories into chapters, view/edit memory |
| 7 | Map View | Location-tagged memories on OpenStreetMap |
| 8 | Export | Markdown + PDF export |
| 9 | Polish + testing | Mobile responsiveness, edge cases, bug fixes |
| 10+ | Server sync (optional) | Cross-device sync |

---

## 10. Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| IndexedDB storage quota (browser may clear) | Export backups regularly; prompt user to download JSON |
| Local AI model download size (~50-100MB) | Lazy-load models on first AI use; show progress |
| Server AI costs | Start with local AI; make server AI opt-in with API key |
| Privacy of life stories | End-to-end optional; local-first by default; no tracking |

---

## 11. Success Metrics (MVP)
- App installs as PWA on phone + desktop
- Create 10+ memories offline without errors
- Search returns relevant memory in < 1 second
- AI summary generates in < 5 seconds (local)
- Export produces readable Markdown/PDF
