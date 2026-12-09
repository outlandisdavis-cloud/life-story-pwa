# Life Story PWA

A local-first Progressive Web App to help you sort through your life story. Write memories, attach photos/documents, organize them into chapters, view them on a map, and use on-device AI to summarize, tag, and semantically search your life.

## System Requirements (Linux Mint)

- Node.js 18+ and npm (install via `sudo apt install nodejs npm` or use NodeSource)
- A modern browser (Chrome, Firefox, Edge) with WebAssembly support (WebGPU is optional)
- Internet connection for map tiles, place lookup, and first AI model download
- ~100 MB disk space for local AI models (downloaded on first AI use)

## Getting Started

```bash
# From the repository root:
npm install

# Start development server
npm run dev

# Open http://localhost:5173/life-story-pwa/ in your browser
```

## Build for Production

```bash
npm ci               # install the exact versions in package-lock.json
npm run build         # output goes to dist/
npm run preview       # serve the production build locally
```

Open the preview at `http://localhost:4173/life-story-pwa/`.

## GitHub Pages

The public site is [https://outlandisdavis-cloud.github.io/life-story-pwa/](https://outlandisdavis-cloud.github.io/life-story-pwa/).

Pushes to `main` run [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which installs with `npm ci`, builds with `npm run build`, and deploys `dist/` using GitHub's Pages actions.

The site owner turns that on once, in the repository:

**Settings → Pages → Build and deployment → Source: GitHub Actions**

Vite's `base` is `/life-story-pwa/`, and the web app manifest scope, start URL, service worker, icons, and favicon use that prefix. The app keeps its history router. The production build copies `index.html` to `404.html`, which GitHub Pages serves for paths such as `/life-story-pwa/memory/1`, so a refresh or a shared link still loads the app. Hashed files under `dist/assets/` can be cached as immutable; keep `index.html` revalidatable so new releases are picked up promptly. The service worker requires HTTPS, except on localhost.

All memories and attachments are stored in the browser on the current device;
there is no server-side backup or account recovery. Users should regularly
export a backup from Settings. The map's tiles come from OpenStreetMap and
place lookup uses Nominatim, so map data requires a network connection. AI
models are downloaded on first AI use.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with hot reload |
| `npm run build` | Build for production |
| `npm run preview` | Preview production build |

## Features

### Core
- **Capture** — create memories with title, body, date, mood, tags, people, places
- **Timeline** — chronological browse with keyword + AI semantic search
- **Memory Detail** — view, edit, delete individual memories with attachments
- **Chapters** — group memories into draft/published chapters for your narrative
- **Media** — attach photos and PDFs to memories (stored locally in IndexedDB)
- **Map** — view location-tagged memories on OpenStreetMap (Leaflet, no API key)
- **Export** — download memories as Markdown, PDF, EPUB, or a JSON backup
- **PWA** — installable, offline-capable (Vite PWA plugin + Workbox)

### Local AI (runs in your browser, private, no API keys)
- **Summarize** — 1–2 sentence AI summary of a memory
- **Suggest Tags** — zero-shot tag suggestions from 30 life-story categories
- **Suggest Mood** — sentiment detection mapped to your mood enum
- **Semantic Search** — find memories by meaning, not just keywords ("my grandmother's kitchen")
- **Embeddings** — auto-generated on save for semantic search

### Tech Stack
- Vite + vanilla JS
- Dexie.js (IndexedDB) — local-first database
- Tailwind CSS
- Leaflet.js + OpenStreetMap — map view
- jsPDF — client-side PDF export
- Transformers.js / ONNX Runtime Web — local AI

## Privacy

Memories and attachments are stored in IndexedDB on your device, and AI runs
locally via Transformers.js. AI model files are downloaded from Hugging Face on
first use; story text is processed in the browser and is not sent with those
requests. Models are cached for later use. Map use makes requests to
OpenStreetMap for tiles and sends place names to Nominatim for geocoding; those
services can observe the corresponding requests.

Map tiles are loaded from OpenStreetMap (public), and place lookup uses
Nominatim. Both mapping and PDF export libraries are bundled with the app; PDF
generation is entirely in-browser.

## Project Structure

```
life-story-pwa/
├── index.html
├── package.json
├── vite.config.js
├── postcss.config.js
├── README.md
├── BUILD_PLAN.md
├── AI_FEATURES.md
├── src/
│   ├── main.js           # App router
│   ├── db.js             # Dexie.js IndexedDB schema
│   ├── storage.js        # Media blob storage
│   ├── utils/
│   │   └── export.js     # Markdown + PDF export
│   ├── ai/
│   │   └── localAI.js    # Transformers.js wrapper
│   ├── pages/
│   │   ├── Home.js
│   │   ├── Capture.js
│   │   ├── Timeline.js
│   │   ├── Map.js
│   │   ├── MemoryDetail.js
│   │   ├── Chapter.js
│   │   └── ChapterDetail.js
│   └── styles/
│       └── tailwind.css
└── public/
    └── icons/
        ├── icon-192.png
        └── icon-512.png
```

## Linux Mint Notes

- If `npm install` fails on native modules, try: `npm install --ignore-scripts`
- The Vite build may need `build-essential`: `sudo apt install build-essential`
- To install the PWA: open in Chrome/Edge, click the install icon in the address bar
- Map and PDF features load libraries from CDN on first use — an internet connection is needed for those features
