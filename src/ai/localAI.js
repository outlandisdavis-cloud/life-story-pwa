/**
 * Local AI wrapper for Life Story PWA.
 *
 * Uses Transformers.js (ONNX Runtime Web) so everything runs in the browser.
 * Models are lazy-loaded on first use so the initial app download stays small.
 *
 * Privacy: no text leaves the device. No API keys required.
 *
 * Models used:
 *   - Summarization:    Xenova/distilbart-cnn-6-6 (small, fast)
 *   - Zero-shot tags:   Xenova/mobilebert-uncased-mnli
 *   - Embeddings:       Xenova/all-MiniLM-L6-v2 (semantic search)
 *   - Sentiment:        Xenova/distilbert-base-uncased-finetuned-sst-2-english
 *
 * To enable, run: npm install @xenova/transformers
 */

import { env, pipeline } from '@xenova/transformers'

// Missing local model paths fall through the SPA host to index.html, not a 404.
env.allowLocalModels = false

// Lazy singletons
let summarizer = null
let classifier = null
let featureExtractor = null
let sentiment = null

const MODEL_OPTIONS = {
  quantized: true,
  device: 'webgpu' // falls back to WASM if WebGPU unavailable
}

/**
 * Summarize a memory body into 1-2 sentences.
 * Returns undefined if summarization is not available.
 */
export async function summarizeText(text) {
  if (!text || text.trim().length < 50) {
    return ''
  }
  if (!summarizer) {
    summarizer = await pipeline('summarization', 'Xenova/distilbart-cnn-6-6', MODEL_OPTIONS)
  }
  const out = await summarizer(text, {
    max_length: 60,
    min_length: 15
  })
  return out[0].summary_text.trim()
}

/**
 * Suggest tags from a list of candidates using zero-shot classification.
 * Returns the top N tags sorted by score.
 */
export async function suggestTags(text, candidateTags, topN = 5) {
  if (!text || !candidateTags.length) {
    return []
  }
  if (!classifier) {
    classifier = await pipeline('zero-shot-classification', 'Xenova/mobilebert-uncased-mnli', MODEL_OPTIONS)
  }
  const out = await classifier(text, candidateTags, { multi_label: true })
  return out.labels
    .map((label, index) => ({ label, score: out.scores[index] }))
    .slice(0, topN)
    .map(r => ({ tag: r.label, score: Math.round(r.score * 100) / 100 }))
}

/**
 * Detect sentiment/mood of a text.
 * Returns { label, score } where label is POSITIVE/NEGATIVE/NEUTRAL.
 */
export async function detectSentiment(text) {
  if (!text || text.trim().length < 10) {
    return { label: 'NEUTRAL', score: 0 }
  }
  if (!sentiment) {
    sentiment = await pipeline('sentiment-analysis', 'Xenova/distilbert-base-uncased-finetuned-sst-2-english', MODEL_OPTIONS)
  }
  const out = await sentiment(text)
  return out[0]
}

/**
 * Generate an embedding vector for semantic search.
 * Returns a Float32Array of length 384.
 */
export async function embedText(text) {
  if (!featureExtractor) {
    featureExtractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', MODEL_OPTIONS)
  }
  const out = await featureExtractor(text, { pooling: 'mean', normalize: true })
  return out.data
}

/**
 * Check whether the browser supports WebGPU (for faster local AI).
 */
export function isWebGPUSupported() {
  return !!navigator.gpu
}

/**
 * Helper: map a sentiment label to one of our mood enum values.
 */
export function sentimentToMood(label) {
  const map = {
    POSITIVE: 'joyful',
    NEGATIVE: 'melancholy',
    NEUTRAL: 'neutral'
  }
  return map[label] || 'neutral'
}
