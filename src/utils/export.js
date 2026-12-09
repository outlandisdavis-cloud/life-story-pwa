/**
 * Export utilities for Life Story PWA.
 *
 * Provides Markdown and PDF export of all memories.
 * PDF export uses jsPDF — no server required.
 */

import { db } from '../db.js'
import { getMediaForMemory } from '../storage.js'

/**
 * Export all memories as a Markdown string.
 * Organizes by date, includes body, tags, people, places, mood, and media links.
 */
/**
 * Export memories as a Markdown string.
 * Organizes by date, includes body, tags, people, places, mood, and media links.
 * @param {Array} memories - if omitted, all memories are exported.
 */
export async function exportMarkdown(memories) {
  if (!memories) memories = await db.memories.orderBy('occurred_at').toArray()

  let md = `# Life Story\n\n`
  md += `Exported on ${new Date().toISOString()}\n\n`
  md += `---\n\n`

  if (memories.length === 0) {
    md += `No memories yet.\n`
    return md
  }

  // Group by year for structure
  const byYear = {}
  for (const m of memories) {
    const year = new Date(m.occurred_at).getFullYear()
    if (!byYear[year]) byYear[year] = []
    byYear[year].push(m)
  }

  for (const [year, items] of Object.entries(byYear).sort((a, b) => a - b)) {
    md += `## ${year}\n\n`
    for (const m of items) {
      md += `### ${escapeMd(m.title || '(untitled)')}\n\n`
      md += `*Date:* ${new Date(m.occurred_at).toLocaleDateString()}\n\n`
      if (m.mood) md += `*Mood:* ${m.mood}\n\n`
      if (m.tags && m.tags.length) md += `*Tags:* ${m.tags.map(t => `#${escapeMd(t)}`).join(' ')}\n\n`
      if (m.people && m.people.length) md += `*People:* ${m.people.map(escapeMd).join(', ')}\n\n`
      if (m.places && m.places.length) md += `*Places:* ${m.places.map(escapeMd).join(', ')}\n\n`
      md += `${escapeMd(m.body || '')}\n\n`
      if (m.summary) {
        md += `> **AI summary:** ${escapeMd(m.summary)}\n\n`
      }
      md += `---\n\n`
    }
  }

  return md
}

/**
 * Trigger a download of the Markdown file for a given set of memories.
 */
export async function downloadMarkdown(memories) {
  const md = await exportMarkdown(memories)
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `life-story-${new Date().toISOString().slice(0, 10)}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * Export all memories as a PDF using jsPDF.
 * Each memory gets its own page.
 */
export async function exportPDF(memories) {
  const { jsPDF } = await loadJSPDF()

  if (!memories) memories = await db.memories.orderBy('occurred_at').toArray()
  const doc = new jsPDF()

  const date = new Date().toISOString().slice(0, 10)
  doc.setFontSize(20)
  doc.text('Life Story', 20, 20)
  doc.setFontSize(12)
  doc.text(`Exported on ${date}`, 20, 32)

  let y = 50
  const pageHeight = doc.internal.pageSize.getHeight()
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 20
  const lineHeight = 7

  for (let i = 0; i < memories.length; i++) {
    const m = memories[i]

    if (i > 0) {
      doc.addPage()
      y = 40
    }

    doc.setFontSize(16)
    doc.text(m.title || '(untitled)', margin, y)
    y += lineHeight + 4

    doc.setFontSize(10)
    doc.setTextColor(100)
    doc.text(`Date: ${new Date(m.occurred_at).toLocaleDateString()}  |  Mood: ${m.mood || 'neutral'}`, margin, y)
    y += lineHeight

    if (m.tags && m.tags.length) {
      doc.text(`Tags: ${m.tags.join(', ')}`, margin, y)
      y += lineHeight
    }
    if (m.people && m.people.length) {
      doc.text(`People: ${m.people.join(', ')}`, margin, y)
      y += lineHeight
    }
    if (m.places && m.places.length) {
      doc.text(`Places: ${m.places.join(', ')}`, margin, y)
      y += lineHeight
    }
    y += 4

    doc.setTextColor(0)
    doc.setFontSize(12)
    const bodyLines = doc.splitTextToSize(m.body || '', pageWidth - 2 * margin)
    for (const line of bodyLines) {
      if (y + lineHeight > pageHeight - 30) {
        doc.addPage()
        y = 40
      }
      doc.text(line, margin, y)
      y += lineHeight
    }

    if (m.summary) {
      y += 4
      doc.setFontSize(10)
      doc.setTextColor(100)
      doc.text(`AI summary: ${m.summary}`, margin, y, { maxWidth: pageWidth - 2 * margin })
      y += lineHeight * 2
    }

    doc.setTextColor(0)
  }

  return doc.output('blob')
}

/**
 * Download a PDF blob as a file.
 */
export async function downloadPDF(memories, filename) {
  const blob = await exportPDF(memories)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || `life-story-${new Date().toISOString().slice(0, 10)}.pdf`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * Load jsPDF only when the user requests a PDF export.
 */
let jsPDFPromise = null
async function loadJSPDF() {
  if (jsPDFPromise) return jsPDFPromise
  jsPDFPromise = import('jspdf').catch(error => {
    jsPDFPromise = null
    throw error
  })
  return jsPDFPromise
}

function escapeMd(text) {
  if (text == null) return ''
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/(\[[^\]]*\])\(([^)]*)\)/g, '[$1]($2)') // preserve links
    .replace(/[*_`[\]()#]/g, '\\$&')
    .replace(/\|/g, '\\|')
}

function escapeXhtml(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Convert a Blob to a base64 data URL string for JSON serialization.
 */
async function blobToDataUrl(blob) {
  const ab = await blob.arrayBuffer()
  const bytes = new Uint8Array(ab)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i])
  return `data:${blob.type};base64,${btoa(binary)}`
}

/**
 * Convert a base64 data URL back into a Blob.
 */
function dataUrlToBlob(dataUrl) {
  const [header, b64] = dataUrl.split(',')
  const mime = header.split(':')[1].split(';')[0]
  const bin = atob(b64)
  const buf = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i)
  return new Blob([buf], { type: mime })
}

/**
 * Export the entire database as a JSON backup file, including media as
 * base64 data URLs so a restore fully reconstructs attachments.
 * Downloads `life-story-backup-<date>.json`.
 */
export async function exportJSON() {
  const [memories, people, places, themes, links, media] = await Promise.all([
    db.memories.toArray(),
    db.people.toArray(),
    db.places.toArray(),
    db.themes.toArray(),
    db.memory_links.toArray(),
    db.media.toArray()
  ])

  const mediaWithBase64 = await Promise.all(media.map(async (m) => {
    const dataUrl = await blobToDataUrl(m.blob)
    return {
      id: m.id,
      memoryId: m.memoryId,
      filename: m.filename,
      mime: m.mime,
      size: m.size,
      addedAt: m.addedAt,
      dataUrl
    }
  }))

  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'Life Story',
    memories,
    people,
    places,
    themes,
    links,
    media: mediaWithBase64
  }

  const json = JSON.stringify(backup, null, 2)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `life-story-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  return { memories: memories.length, media: media.length }
}

/**
 * Import a JSON backup file. By default this REPLACES all existing data
 * (destructive) so restored IDs/links stay intact. Returns import stats.
 * Throws on invalid or unsupported backup format.
 */
export async function importJSON(file, { replaceAll = true } = {}) {
  const text = await file.text()
  let backup
  try {
    backup = JSON.parse(text)
  } catch (e) {
    throw new Error('Invalid JSON file.')
  }

  if (!backup || backup.app !== 'Life Story' || backup.version !== 1) {
    throw new Error('Not a valid Life Story backup file.')
  }

  const arrays = ['memories', 'people', 'places', 'themes', 'links', 'media']
  for (const key of arrays) {
    if (backup[key] !== undefined && !Array.isArray(backup[key])) {
      throw new Error(`Invalid backup: ${key} must be an array.`)
    }
  }

  for (const key of ['memories', 'people', 'places', 'themes']) {
    for (const row of backup[key] || []) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`Invalid backup: ${key} contains an invalid record.`)
      }
      if (row.id != null && (!Number.isSafeInteger(row.id) || row.id < 1)) {
        throw new Error(`Invalid backup: ${key} contains an invalid record ID.`)
      }
    }
  }
  for (const memory of backup.memories || []) {
    if (typeof memory.occurred_at !== 'string' || Number.isNaN(Date.parse(memory.occurred_at))) {
      throw new Error('Invalid backup: memories must have a valid date.')
    }
    for (const field of ['title', 'body', 'mood', 'summary']) {
      if (memory[field] != null && typeof memory[field] !== 'string') {
        throw new Error(`Invalid backup: memory ${field} must be text.`)
      }
    }
    for (const field of ['tags', 'people', 'places']) {
      if (memory[field] != null && (!Array.isArray(memory[field]) || memory[field].some(value => typeof value !== 'string'))) {
        throw new Error(`Invalid backup: memory ${field} must be a list of text values.`)
      }
    }
    if (memory.embedding != null &&
        (!Array.isArray(memory.embedding) || memory.embedding.some(value => !Number.isFinite(value)))) {
      throw new Error('Invalid backup: memory embeddings must be lists of numbers.')
    }
  }
  for (const key of ['people', 'places', 'themes']) {
    const textFields = key === 'people'
      ? ['name', 'relationship', 'birth_date', 'notes']
      : key === 'places'
        ? ['name', 'notes']
        : ['title', 'description', 'status']
    for (const row of backup[key] || []) {
      const requiredField = key === 'themes' ? 'title' : 'name'
      if (typeof row[requiredField] !== 'string') {
        throw new Error(`Invalid backup: ${key} records must include ${requiredField}.`)
      }
      for (const field of textFields) {
        if (row[field] != null && typeof row[field] !== 'string') {
          throw new Error(`Invalid backup: ${key} ${field} must be text.`)
        }
      }
      if (key === 'places' &&
          ((row.lat != null && (!Number.isFinite(row.lat) || row.lat < -90 || row.lat > 90)) ||
           (row.lng != null && (!Number.isFinite(row.lng) || row.lng < -180 || row.lng > 180)))) {
        throw new Error('Invalid backup: place coordinates are out of range.')
      }
    }
  }
  for (const link of backup.links || []) {
    if (!link || typeof link !== 'object' || Array.isArray(link) ||
        !Number.isSafeInteger(link.from_id) || link.from_id < 1 ||
        !Number.isSafeInteger(link.to_id) || link.to_id < 1 ||
        (link.id != null && (!Number.isSafeInteger(link.id) || link.id < 1))) {
      throw new Error('Invalid backup: memory links contain an invalid record.')
    }
  }

  const mediaRows = (backup.media || []).map((media) => {
    if (!media || typeof media !== 'object' || Array.isArray(media) ||
        (media.id != null && (!Number.isSafeInteger(media.id) || media.id < 1)) ||
        (media.memoryId != null && (!Number.isSafeInteger(media.memoryId) || media.memoryId < 1)) ||
        (media.filename != null && typeof media.filename !== 'string') ||
        (media.mime != null && typeof media.mime !== 'string') ||
        (media.size != null && (!Number.isFinite(media.size) || media.size < 0)) ||
        typeof media.dataUrl !== 'string' ||
        !/^data:[^;,]+;base64,[A-Za-z0-9+/]*={0,2}$/.test(media.dataUrl)) {
      throw new Error('Invalid backup: attachment data is malformed.')
    }
    return {
      id: media.id,
      memoryId: media.memoryId,
      filename: media.filename || 'attachment',
      mime: media.mime || 'application/octet-stream',
      size: media.size || 0,
      addedAt: media.addedAt,
      blob: dataUrlToBlob(media.dataUrl)
    }
  })

  await db.transaction('rw', db.tables, async () => {
    if (replaceAll) {
      await Promise.all([
        db.memories.clear(),
        db.people.clear(),
        db.places.clear(),
        db.themes.clear(),
        db.memory_links.clear(),
        db.media.clear(),
        db.place_coords.clear()
      ])
    }
    if (backup.memories?.length) await db.memories.bulkAdd(backup.memories)
    if (backup.people?.length) await db.people.bulkAdd(backup.people)
    if (backup.places?.length) await db.places.bulkAdd(backup.places)
    if (backup.themes?.length) await db.themes.bulkAdd(backup.themes)
    if (backup.links?.length) await db.memory_links.bulkAdd(backup.links)
    if (mediaRows.length) await db.media.bulkAdd(mediaRows)
  })

  return {
    memories: backup.memories ? backup.memories.length : 0,
    people: backup.people ? backup.people.length : 0,
    places: backup.places ? backup.places.length : 0,
    themes: backup.themes ? backup.themes.length : 0,
    media: mediaRows.length
  }
}

/**
 * Export a single memory as Markdown (with its media as base64 data URLs
 * so the file is self-contained).
 */
export async function exportMemoryMarkdown(memory, mediaRecords = []) {
  let md = `# ${escapeMd(memory.title || '(untitled)')}\n\n`
  md += `*Date:* ${new Date(memory.occurred_at).toLocaleDateString()}\n\n`
  if (memory.mood) md += `*Mood:* ${memory.mood}\n\n`
  if (memory.tags && memory.tags.length) md += `*Tags:* ${memory.tags.map(t => `#${escapeMd(t)}`).join(' ')}\n\n`
  if (memory.people && memory.people.length) md += `*People:* ${memory.people.map(escapeMd).join(', ')}\n\n`
  if (memory.places && memory.places.length) md += `*Places:* ${memory.places.map(escapeMd).join(', ')}\n\n`
  md += `---\n\n`
  md += `${escapeMd(memory.body || '')}\n\n`
  if (memory.summary) {
    md += `> **AI summary:** ${escapeMd(memory.summary)}\n\n`
  }
  if (mediaRecords && mediaRecords.length) {
    md += `## Attachments\n\n`
    for (const r of mediaRecords) {
      md += `* ${escapeMd(r.filename)} (${r.mime}, ${r.size} bytes)\n`
    }
    md += `\n`
  }
  md += `---\n\n`
  md += `*Exported from Life Story on ${new Date().toLocaleDateString()}*\n`
  return md
}

/**
 * Download a single memory as Markdown.
 */
export async function downloadMemoryMarkdown(memory, mediaRecords = []) {
  const md = await exportMemoryMarkdown(memory, mediaRecords)
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const safe = (memory.title || 'memory').replace(/[^a-z0-9]/gi, '_').slice(0, 40)
  a.download = `life-story-${safe}-${new Date().toISOString().slice(0, 10)}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * Export a single memory as a PDF.
 */
export async function exportMemoryPDF(memory, mediaRecords = []) {
  const { jsPDF } = await loadJSPDF()
  const doc = new jsPDF()

  const date = new Date().toISOString().slice(0, 10)
  doc.setFontSize(20)
  doc.text(memory.title || '(untitled)', 20, 20)
  doc.setFontSize(11)
  doc.setTextColor(100)
  doc.text(`Date: ${new Date(memory.occurred_at).toLocaleDateString()}`, 20, 32)
  if (memory.mood) doc.text(`Mood: ${memory.mood}`, 20, 40)
  if (memory.tags && memory.tags.length) doc.text(`Tags: ${memory.tags.join(', ')}`, 20, 48)
  if (memory.people && memory.people.length) doc.text(`People: ${memory.people.join(', ')}`, 20, 56)
  if (memory.places && memory.places.length) doc.text(`Places: ${memory.places.join(', ')}`, 20, 64)

  let y = 76
  const pageHeight = doc.internal.pageSize.getHeight()
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 20
  const lineHeight = 6

  doc.setTextColor(0)
  doc.setFontSize(12)
  const bodyLines = doc.splitTextToSize(memory.body || '', pageWidth - 2 * margin)
  for (const line of bodyLines) {
    if (y + lineHeight > pageHeight - 30) {
      doc.addPage()
      y = 40
    }
    doc.text(line, margin, y)
    y += lineHeight
  }

  if (memory.summary) {
    y += 6
    doc.setFontSize(11)
    doc.setTextColor(100)
    const sumLines = doc.splitTextToSize(`AI summary: ${memory.summary}`, pageWidth - 2 * margin)
    for (const line of sumLines) {
      if (y + lineHeight > pageHeight - 30) {
        doc.addPage()
        y = 40
      }
      doc.text(line, margin, y)
      y += lineHeight
    }
    doc.setTextColor(0)
  }

  if (mediaRecords && mediaRecords.length) {
    y += 6
    doc.setFontSize(12)
    doc.text('Attachments:', margin, y)
    y += lineHeight
    for (const r of mediaRecords) {
      doc.setFontSize(10)
      doc.setTextColor(100)
      doc.text(`- ${r.filename} (${r.mime})`, margin, y)
      y += lineHeight
    }
    doc.setTextColor(0)
  }

  const blob = doc.output('blob')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const safe = (memory.title || 'memory').replace(/[^a-z0-9]/gi, '_').slice(0, 40)
  a.download = `life-story-${safe}-${date}.pdf`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/* ---------- Minimal ZIP writer (stored entries only) ---------- */

function zipLocalHeader(filename, compressedSize, uncompressedSize, offset) {
  const nameBytes = new TextEncoder().encode(filename)
  const extraLen = 0
  const flags = 0
  const method = 0 // stored
  const modTime = 0
  const modDate = 0
  const crc = 0
  const header = new ArrayBuffer(30 + nameBytes.length)
  const view = new DataView(header)
  view.setUint32(0, 0x04034b50, true) // signature
  view.setUint16(4, 20, true) // version needed
  view.setUint16(6, flags, true)
  view.setUint16(8, method, true)
  view.setUint16(10, modTime, true)
  view.setUint16(12, modDate, true)
  view.setUint32(14, crc, true)
  view.setUint32(18, compressedSize, true)
  view.setUint32(22, uncompressedSize, true)
  view.setUint16(26, nameBytes.length, true)
  view.setUint16(28, extraLen, true)
  for (let i = 0; i < nameBytes.length; i++) view.setUint8(30 + i, nameBytes[i])
  return header
}

function zipCentralHeader(filename, compressedSize, uncompressedSize, offset) {
  const nameBytes = new TextEncoder().encode(filename)
  const header = new ArrayBuffer(46 + nameBytes.length)
  const view = new DataView(header)
  view.setUint32(0, 0x02014b50, true)
  view.setUint16(4, 20, true)
  view.setUint16(6, 20, true)
  view.setUint16(8, 0, true)
  view.setUint16(10, 0, true)
  view.setUint16(12, 0, true)
  view.setUint16(14, 0, true)
  view.setUint32(16, 0, true)
  view.setUint32(20, compressedSize, true)
  view.setUint32(24, uncompressedSize, true)
  view.setUint16(28, nameBytes.length, true)
  view.setUint16(32, 0, true)
  view.setUint16(34, 0, true)
  view.setUint16(36, 0, true)
  view.setUint16(38, 0, true)
  view.setUint32(42, offset, true)
  for (let i = 0; i < nameBytes.length; i++) view.setUint8(46 + i, nameBytes[i])
  return header
}

function zipEndOfCentralDirectory(count, size, offset) {
  const header = new ArrayBuffer(22)
  const view = new DataView(header)
  view.setUint32(0, 0x06054b50, true)
  view.setUint16(4, 0, true)
  view.setUint16(6, 0, true)
  view.setUint16(8, count, true)
  view.setUint16(10, count, true)
  view.setUint32(12, size, true)
  view.setUint32(16, offset, true)
  view.setUint16(20, 0, true)
  return header
}

async function createZip(entries) {
  // entries: [{name, data: Uint8Array}, ...] ; first entry must be stored uncompressed
  const parts = []
  let offset = 0
  const central = []

  for (const entry of entries) {
    const localHeader = zipLocalHeader(entry.name, entry.data.byteLength, entry.data.byteLength, offset)
    parts.push(localHeader)
    parts.push(entry.data)
    central.push(zipCentralHeader(entry.name, entry.data.byteLength, entry.data.byteLength, offset))
    offset += localHeader.byteLength + entry.data.byteLength
  }

  const centralData = new Uint8Array(central.reduce((sum, h) => sum + h.byteLength, 0))
  let cOffset = 0
  for (const h of central) {
    centralData.set(new Uint8Array(h), cOffset)
    cOffset += h.byteLength
  }

  const end = zipEndOfCentralDirectory(central.length, centralData.byteLength, offset)
  parts.push(centralData)
  parts.push(end)

  return new Blob(parts, { type: 'application/zip' })
}

/**
 * EPUB export: export memories as a narrative EPUB ebook.
 * Organizes by chapter/themes, then by date. Self-contained (no external deps).
 */
export async function exportEPUB(memories, opts = {}) {
  if (!memories) memories = await db.memories.orderBy('occurred_at').toArray()
  const title = opts.title || 'Life Story'
  const author = opts.author || 'Life Story Author'
  const date = new Date().toISOString().slice(0, 10)
  const uid = `urn:uuid:${crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : Math.random() * 16) % 16
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })}`

  // Group memories: by theme first, then ungrouped by date
  const themes = await db.themes.toArray()
  const themeMemories = new Map()
  const assigned = new Set()
  for (const t of themes) {
    const ids = t.memory_ids || []
    const mems = ids.map(id => memories.find(m => m.id === id)).filter(Boolean)
    if (mems.length) {
      themeMemories.set(t.id, { title: t.title, desc: t.description || '', memories: mems })
      for (const m of mems) assigned.add(m.id)
    }
  }
  const ungrouped = memories.filter(m => !assigned.has(m.id)).sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at))

  const css = `
    body { font-family: Georgia, serif; line-height: 1.6; color: #1e293b; margin: 0; padding: 1em; }
    h1 { font-size: 2em; color: #0f172a; border-bottom: 2px solid #0f172a; padding-bottom: 0.3em; }
    h2 { font-size: 1.5em; color: #0f172a; margin-top: 2em; }
    h3 { font-size: 1.2em; color: #334155; }
    .meta { font-size: 0.9em; color: #64748b; font-style: italic; margin-bottom: 1.5em; }
    .memory { margin-bottom: 2.5em; page-break-inside: avoid; }
    .memory h3 { margin-bottom: 0.3em; }
    .memory .date { font-size: 0.85em; color: #64748b; }
    .memory .body { margin: 0.8em 0; }
    .memory .ai-summary { font-style: italic; color: #475569; border-left: 3px solid #94a3b8; padding-left: 1em; margin-top: 0.8em; }
    .tags { font-size: 0.8em; color: #64748b; margin-top: 0.5em; }
  `

  // Build content documents
  const files = []

  // mimetype (must be first, uncompressed)
  const mimetype = new TextEncoder().encode('application/epub+zip')
  files.push({ name: 'mimetype', data: mimetype })

  // META-INF/container.xml
  const container = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  files.push({ name: 'META-INF/container.xml', data: new TextEncoder().encode(container) })

  // Content documents
  const contentDocs = []
  let docIndex = 0

  const addContentDoc = (fileName, title, bodyHtml, isNav = false) => {
    const html = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>${escapeXhtml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
${isNav ? '<meta name="description" content="Table of contents"/>' : ''}
</head>
<body epub:type="${isNav ? 'frontmatter' : 'bodymatter'}">
${bodyHtml}
</body>
</html>`
    const data = new TextEncoder().encode(html)
    files.push({ name: fileName, data })
    contentDocs.push({ fileName, title, id: `doc${docIndex++}` })
  }

  // styles.css
  files.push({ name: 'OEBPS/styles.css', data: new TextEncoder().encode(css) })

  // Title page
  addContentDoc('OEBPS/title.xhtml', title, `
    <h1>${escapeXhtml(title)}</h1>
    <div class="meta">By ${escapeXhtml(author)}</div>
    <div class="meta">Exported ${date}</div>
    <p>A life story, one memory at a time.</p>
  `)

  // Table of contents (navigation document)
  let navItems = `<li><a href="OEBPS/title.xhtml">Title</a></li>`
  for (const cd of contentDocs) {
    // placeholder, filled below
  }
  // We'll build nav after knowing content docs

  // Chapter/theme documents
  for (const [tId, theme] of themeMemories) {
    const safeTitle = escapeXhtml(theme.title)
    let body = `<h2>${safeTitle}</h2>`
    if (theme.desc) body += `<div class="meta">${escapeXhtml(theme.desc)}</div>`
    for (const m of theme.memories) {
      body += buildMemoryHtml(m)
    }
    const fileName = `OEBPS/chapter-${tId}.xhtml`
    addContentDoc(fileName, theme.title, body)
    navItems += `<li><a href="${fileName}">${safeTitle}</a></li>`
  }

  // Ungrouped memories document
  if (ungrouped.length) {
    let body = `<h2>Memories</h2>`
    for (const m of ungrouped) body += buildMemoryHtml(m)
    addContentDoc('OEBPS/ungrouped.xhtml', 'Memories', body)
    navItems += `<li><a href="OEBPS/ungrouped.xhtml">Memories</a></li>`
  }

  // Navigation document
  const navHtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <title>Table of Contents</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body epub:type="frontmatter">
  <h1>Table of Contents</h1>
  <nav epub:type="toc">
    <ul>
${navItems}
    </ul>
  </nav>
</body>
</html>`
  files.push({ name: 'OEBPS/toc.xhtml', data: new TextEncoder().encode(navHtml) })

  // content.opf
  const manifestItems = []
  const spineItems = []
  for (const cd of contentDocs) {
    manifestItems.push(`<item id="${cd.id}" href="${cd.fileName}" media-type="application/xhtml+xml"/>`)
    spineItems.push(`<itemref idref="${cd.id}"/>`)
  }
  // toc is also a manifest item
  manifestItems.push('<item id="toc" href="OEBPS/toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>')
  manifestItems.push('<item id="css" href="OEBPS/styles.css" media-type="text/css"/>')

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">${escapeXhtml(uid)}</dc:identifier>
    <dc:title>${escapeXhtml(title)}</dc:title>
    <dc:creator>${escapeXhtml(author)}</dc:creator>
    <dc:date>${date}</dc:date>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
${manifestItems.join('\n')}
  </manifest>
  <spine toc="toc">
${spineItems.join('\n')}
  </spine>
</package>`
  files.push({ name: 'OEBPS/content.opf', data: new TextEncoder().encode(opf) })

  // Reorder: mimetype must be first (already is)
  const zipBlob = await createZip(files)
  const url = URL.createObjectURL(zipBlob)
  const a = document.createElement('a')
  a.href = url
  const safeTitle = title.replace(/[^a-z0-9]/gi, '_').slice(0, 40)
  a.download = `life-story-${safeTitle}-${date}.epub`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  return { memories: memories.length }
}

function buildMemoryHtml(m) {
  const date = new Date(m.occurred_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
  let html = `
    <div class="memory" id="mem-${m.id}">
      <h3>${escapeXhtml(m.title || '(untitled)')}</h3>
      <div class="date">${escapeXhtml(date)}</div>
      <div class="body">${escapeXhtml(m.body || '').replace(/\n/g, '<br>')}</div>
  `
  if (m.mood) html += `<div class="tags">Mood: ${escapeXhtml(m.mood)}</div>`
  if (m.tags && m.tags.length) html += `<div class="tags">Tags: ${m.tags.map(t => `#${escapeXhtml(t)}`).join(' ')}</div>`
  if (m.people && m.people.length) html += `<div class="tags">People: ${m.people.map(escapeXhtml).join(', ')}</div>`
  if (m.places && m.places.length) html += `<div class="tags">Places: ${m.places.map(escapeXhtml).join(', ')}</div>`
  if (m.summary) html += `<div class="ai-summary">AI summary: ${escapeXhtml(m.summary)}</div>`
  html += `</div>`
  return html
}
