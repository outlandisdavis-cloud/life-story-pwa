# AI Features — Life Story PWA

## Design Principle: AI as Editor, Not Author
The AI helps you sort, summarize, and connect — but you remain the author. Every AI suggestion is opt-in, editable, and clearly labeled. Your raw memories never leave your device unless you explicitly opt into server sync.

---

## Local AI (Client-Side, Private, Free)
Runs in the browser via Transformers.js / ONNX Runtime Web. No API keys or server
cost; models are downloaded on first use and cached for later offline use.

### Implemented
| Feature | Model | What it does |
|---------|-------|--------------|
| Memory Summarization | Xenova/distilbart-cnn-6-6 | 1–2 sentence summary stored as `summary` field |
| Tag & Topic Suggestion | Xenova/mobilebert-uncased-mnli | Suggests tags from 30 life-story candidates |
| Mood / Sentiment Tagging | Xenova/distilbert-base-uncased-finetuned-sst-2-english | Detects POSITIVE/NEGATIVE → maps to mood enum |
| Semantic (Vector) Search | Xenova/all-MiniLM-L6-v2 | Ranked list of semantically similar memories |
| Embedding Generation | Xenova/all-MiniLM-L6-v2 | 384-dim vector auto-generated on save |

### Planned (Server AI — Optional)
- Chapter drafting from selected memories
- Life theme detection across all memories
- Writing coach feedback (pacing, show-vs-tell)
- Voice memo transcription (Whisper)
- Cross-memory synthesis (contradictions, evolving perspective)
- Family/social graph from people mentioned
- Export to narrative formats (EPUB, PDF book, audiobook script)

---

## Privacy & Consent Checklist
- [x] Local AI runs entirely in-browser; no data leaves device
- [x] First use downloads model files from Hugging Face; story text is not included in those requests
- [ ] Server AI requires explicit opt-in per memory or per batch
- [x] User can review and edit any AI-generated summary before saving
- [x] AI-generated content is clearly marked ("AI summary" badge)
- [ ] Export includes an option to strip AI metadata
- [ ] If syncing, data encrypted at rest and in transit
