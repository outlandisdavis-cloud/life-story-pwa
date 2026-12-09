import { db } from '../db.js'
import { getMediaForMemory, revokeMediaUrls } from '../storage.js'
import { embedText } from '../ai/localAI.js'
import { downloadMarkdown, downloadPDF, exportPDF, exportJSON, importJSON, exportEPUB } from '../utils/export.js'

const MOODS = ['joyful', 'grateful', 'hopeful', 'neutral', 'nostalgic', 'melancholy', 'angry']

export default async function Timeline({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">Timeline</h1>
    </div>

    <div class="mb-4 space-y-3">
      <div class="flex flex-col sm:flex-row gap-2">
        <input type="text" id="timeline-search" class="input-field min-w-0 flex-1" placeholder="Search memories..." aria-label="Search memories" />
        <div class="flex items-center gap-2">
          <button id="btn-semantic-search" aria-pressed="false" class="flex-1 sm:flex-none whitespace-nowrap text-xs border border-slate-300 px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-600">
            AI semantic search
          </button>
          <span id="search-mode" class="text-xs text-slate-500 whitespace-nowrap">(keyword)</span>
        </div>
      </div>
      <div class="flex flex-col sm:flex-row sm:items-center gap-2">
        <button id="btn-toggle-filters" type="button" aria-controls="filter-bar" aria-expanded="false" class="lg:hidden self-start inline-flex items-center gap-2 text-sm border border-slate-300 px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 dark:text-slate-200">
          Filters <span id="filter-count" class="hidden min-w-5 rounded-full bg-slate-200 px-1.5 text-center text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-100"></span>
        </button>
        <div class="grid grid-cols-3 gap-2 sm:ml-auto sm:flex">
          <button id="btn-export-md" aria-label="Export Markdown" title="Export Markdown" class="inline-flex items-center justify-center gap-1 text-xs border border-slate-300 px-2 sm:px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-600"><span aria-hidden="true">📄</span><span class="hidden sm:inline">Markdown</span></button>
          <button id="btn-export-pdf" aria-label="Export PDF" title="Export PDF" class="inline-flex items-center justify-center gap-1 text-xs border border-slate-300 px-2 sm:px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-600"><span aria-hidden="true">🖨️</span><span class="hidden sm:inline">PDF</span></button>
          <button id="btn-export-epub" aria-label="Export EPUB" title="Export EPUB" class="inline-flex items-center justify-center gap-1 text-xs border border-slate-300 px-2 sm:px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-600"><span aria-hidden="true">📖</span><span class="hidden sm:inline">EPUB</span></button>
        </div>
      </div>
    </div>

    <div id="filter-bar" class="mb-6 hidden lg:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
      <label class="col-span-full text-xs font-medium text-slate-500 uppercase tracking-wider">Filter memories</label>
      <select id="filter-mood" aria-label="Filter by mood" class="input-field text-sm">
        <option value="">All moods</option>
      </select>
      <select id="filter-person" aria-label="Filter by person" class="input-field text-sm">
        <option value="">All people</option>
      </select>
      <select id="filter-place" aria-label="Filter by place" class="input-field text-sm">
        <option value="">All places</option>
      </select>
      <input type="date" id="filter-from" aria-label="Filter from date" class="input-field text-sm" />
      <input type="date" id="filter-to" aria-label="Filter to date" class="input-field text-sm" />
      <button id="btn-clear-filters" class="justify-self-start text-xs text-red-600 hover:text-red-800 underline">Clear filters</button>
    </div>

    <div id="active-filters" class="mb-4 flex flex-wrap gap-2"></div>

    <div id="duplicates-card" class="mb-6 hidden bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <div class="flex justify-between items-center mb-3">
        <h3 class="font-semibold text-slate-900">Potential duplicate memories</h3>
        <button id="btn-find-duplicates" class="text-xs text-slate-600 hover:text-slate-900 underline">Refresh</button>
      </div>
      <p class="text-sm text-slate-600 mb-3">Memories with similar content (embedding similarity &gt; 85%). Review and merge.</p>
      <div id="duplicates-list" class="space-y-3"></div>
    </div>

    <div id="timeline-list" class="space-y-6">Loading...</div>
  `

  window.appNavigate = onNavigate

  const list = section.querySelector('#timeline-list')
  const search = section.querySelector('#timeline-search')
  const btnSemantic = section.querySelector('#btn-semantic-search')
  const modeBadge = section.querySelector('#search-mode')
  const btnToggleFilters = section.querySelector('#btn-toggle-filters')
  const filterCount = section.querySelector('#filter-count')
  const filterBar = section.querySelector('#filter-bar')
  const filterMood = section.querySelector('#filter-mood')
  const filterPerson = section.querySelector('#filter-person')
  const filterPlace = section.querySelector('#filter-place')
  const filterFrom = section.querySelector('#filter-from')
  const filterTo = section.querySelector('#filter-to')
  const btnClearFilters = section.querySelector('#btn-clear-filters')
  const activeFiltersEl = section.querySelector('#active-filters')
  const btnFindDuplicates = section.querySelector('#btn-find-duplicates')
  const duplicatesCard = section.querySelector('#duplicates-card')
  const duplicatesList = section.querySelector('#duplicates-list')

  let useSemantic = false
  let activeMediaRecords = []
  let searchDebounceTimer = null

  async function loadFilterOptions() {
    const people = await db.people.orderBy('name').toArray()
    const places = await db.places.orderBy('name').toArray()

    filterMood.innerHTML = '<option value="">All moods</option>' +
      MOODS.map(m => `<option value="${m}">${m.charAt(0).toUpperCase() + m.slice(1)}</option>`).join('')

    filterPerson.innerHTML = '<option value="">All people</option>' +
      people.map(p => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`).join('')

    filterPlace.innerHTML = '<option value="">All places</option>' +
      places.map(p => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)}</option>`).join('')
  }

  function getActiveFilters() {
    return {
      search: search.value.trim(),
      mood: filterMood.value,
      person: filterPerson.value,
      place: filterPlace.value,
      from: filterFrom.value,
      to: filterTo.value
    }
  }

  function renderActiveFilters(f) {
    const chips = []
    if (f.mood) chips.push({ label: `Mood: ${f.mood}`, key: 'mood' })
    if (f.person) chips.push({ label: `Person: ${f.person}`, key: 'person' })
    if (f.place) chips.push({ label: `Place: ${f.place}`, key: 'place' })
    if (f.from) chips.push({ label: `From: ${f.from}`, key: 'from' })
    if (f.to) chips.push({ label: `To: ${f.to}`, key: 'to' })
    if (f.search) chips.push({ label: `Search: "${f.search}"`, key: 'search' })

    filterCount.textContent = String(chips.length)
    filterCount.classList.toggle('hidden', chips.length === 0)
    btnToggleFilters.setAttribute('aria-label', chips.length ? `Filters, ${chips.length} active` : 'Filters')

    activeFiltersEl.innerHTML = chips.map(c => `
      <span class="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-blue-50 text-blue-700 text-xs border border-blue-200">
        ${escapeHtml(c.label)}
        <button type="button" data-remove="${c.key}" class="ml-1 text-blue-500 hover:text-blue-800">&times;</button>
      </span>
    `).join('')

    activeFiltersEl.querySelectorAll('button[data-remove]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const key = e.target.dataset.remove
        if (key === 'mood') filterMood.value = ''
        else if (key === 'person') filterPerson.value = ''
        else if (key === 'place') filterPlace.value = ''
        else if (key === 'from') filterFrom.value = ''
        else if (key === 'to') filterTo.value = ''
        else if (key === 'search') search.value = ''
        applyFilters()
      })
    })
  }

  async function getFilteredMemories(searchOverride) {
    const f = getActiveFilters()
    if (searchOverride !== undefined) f.search = searchOverride

    let memories = await db.memories.orderBy('occurred_at').reverse().toArray()

    // Apply keyword / semantic search
    if (f.search) {
      if (useSemantic) {
        memories = await semanticRank(f.search, memories)
      } else {
        const q = f.search.toLowerCase()
        memories = memories.filter(m =>
          (m.title || '').toLowerCase().includes(q) ||
          (m.body || '').toLowerCase().includes(q) ||
          m.tags.some(t => t.toLowerCase().includes(q)) ||
          m.people.some(p => p.toLowerCase().includes(q)) ||
          m.places.some(p => p.toLowerCase().includes(q))
        )
      }
    }

    // Apply mood filter
    if (f.mood) {
      memories = memories.filter(m => m.mood === f.mood)
    }

    // Apply person filter
    if (f.person) {
      memories = memories.filter(m => (m.people || []).includes(f.person))
    }

    // Apply place filter
    if (f.place) {
      memories = memories.filter(m => (m.places || []).includes(f.place))
    }

    // Apply date range
    if (f.from) {
      memories = memories.filter(m => new Date(m.occurred_at).toISOString().slice(0, 10) >= f.from)
    }
    if (f.to) {
      memories = memories.filter(m => new Date(m.occurred_at).toISOString().slice(0, 10) <= f.to)
    }

    return memories
  }

  async function render(filter = '') {
    revokeMediaUrls(activeMediaRecords)
    activeMediaRecords = []

    const memories = await getFilteredMemories(filter)
    const f = getActiveFilters()
    renderActiveFilters(f)

    if (memories.length === 0) {
      list.innerHTML = '<p class="text-slate-500 italic text-center py-8">No memories found.</p>'
      return
    }

    list.innerHTML = memories.map((m, i) => `
      <div class="memory-card border-l-4 border-l-slate-900" id="card-${i}">
        <div class="flex justify-between items-start mb-2">
          <h3 class="font-semibold text-slate-900">${escapeHtml(m.title || '(untitled)')}</h3>
          <span class="text-xs font-medium text-slate-900 bg-slate-100 px-2 py-0.5 rounded">${new Date(m.occurred_at).toLocaleDateString()}</span>
        </div>
        <p class="text-slate-600 text-sm mb-3 line-clamp-2">${escapeHtml(m.body || '')}</p>
        <div class="flex flex-wrap gap-2 mb-3">
          ${(m.tags || []).map(t => `<span class="text-[10px] px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full">#${escapeHtml(t)}</span>`).join('')}
          ${(m.people || []).map(p => `<span class="text-[10px] px-2 py-1 bg-slate-100 text-slate-700 rounded-full">${escapeHtml(p)}</span>`).join('')}
        </div>
        <div id="media-${i}" class="mb-3"></div>
          ${m.summary ? `<div class="mt-3 pt-2 border-t border-slate-100 text-xs text-slate-500 italic">AI summary: ${escapeHtml(m.summary)}</div>` : ''}
        <div class="mt-2 text-right">
          <button onclick="appNavigate('/memory/${m.id}')" class="text-xs text-slate-600 hover:text-slate-900 underline">View memory →</button>
        </div>
      </div>
    `).join('')

    for (let i = 0; i < memories.length; i++) {
      const m = memories[i]
      const mediaEl = list.querySelector(`#media-${i}`)
      if (!mediaEl) continue
      try {
        const media = await getMediaForMemory(m.id)
        activeMediaRecords = activeMediaRecords.concat(media)
        if (media.length) {
          mediaEl.innerHTML = media.map(r => {
            if (r.mime.startsWith('image/')) {
              return `<img src="${r.objectUrl}" class="w-24 h-24 object-cover rounded border border-slate-200" alt="${escapeHtml(r.filename)}" />`
            }
            return `<a href="${r.objectUrl}" download="${escapeHtml(r.filename)}" class="block w-24 h-24 bg-slate-100 border border-slate-200 rounded flex flex-col items-center justify-center gap-1">
              <span class="text-[10px] text-slate-500">📄</span>
              <span class="text-[10px] text-slate-600 truncate" title="${escapeHtml(r.filename)}">${escapeHtml(r.filename)}</span>
            </a>`
          }).join('')
        }
      } catch (err) {
        console.error('Failed to load media for memory', m.id, err)
      }
    }
  }

  async function semanticRank(query, memories) {
    let queryEmbedding
    try {
      queryEmbedding = await embedText(query)
    } catch (e) {
      modeBadge.textContent = '(embedding unavailable, falling back to keyword)'
      const q = query.toLowerCase()
      return memories.filter(m =>
        (m.title || '').toLowerCase().includes(q) ||
        (m.body || '').toLowerCase().includes(q)
      )
    }

    const scored = await Promise.all(memories.map(async (m) => {
      if (!m.embedding) return { memory: m, score: 0 }
      const sim = cosineSimilarity(queryEmbedding, Float32Array.from(m.embedding))
      return { memory: m, score: sim }
    }))

    return scored
      .sort((a, b) => b.score - a.score)
      .map(x => x.memory)
  }

  function cosineSimilarity(a, b) {
    let dot = 0, na = 0, nb = 0
    const len = Math.min(a.length, b.length)
    for (let i = 0; i < len; i++) {
      dot += a[i] * b[i]
      na += a[i] * a[i]
      nb += b[i] * b[i]
    }
    return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1)
  }

  // ---------- Duplicate detection ----------
  async function renderDuplicates() {
    const all = await db.memories.toArray()
    const withEmbed = all.filter(m => m.embedding)
    if (withEmbed.length < 2) {
      duplicatesList.innerHTML = '<p class="text-slate-500 italic">Not enough memories with AI embeddings to detect duplicates.</p>'
      return
    }

    const pairs = []
    const seen = new Set()
    for (let i = 0; i < withEmbed.length; i++) {
      for (let j = i + 1; j < withEmbed.length; j++) {
        const a = withEmbed[i], b = withEmbed[j]
        const key = `${a.id}-${b.id}`
        if (seen.has(key)) continue
        seen.add(key)
        const sim = cosineSimilarity(Float32Array.from(a.embedding), Float32Array.from(b.embedding))
        if (sim > 0.85) pairs.push({ a, b, sim })
      }
    }

    pairs.sort((x, y) => y.sim - x.sim)

    if (pairs.length === 0) {
      duplicatesList.innerHTML = '<p class="text-slate-500 italic">No potential duplicates found.</p>'
      return
    }

    duplicatesList.innerHTML = pairs.map(({ a, b, sim }) => {
      const newer = new Date(a.created_at) > new Date(b.created_at) ? a : b
      const older = newer === a ? b : a
      return `
        <div class="p-3 bg-slate-50 border border-slate-200 rounded-lg">
          <div class="text-xs text-slate-500 mb-2">Similarity: ${Math.round(sim * 100)}%</div>
          <div class="grid md:grid-cols-2 gap-4">
            <div class="p-3 bg-white rounded border border-slate-200">
              <div class="font-medium text-slate-900 text-sm">${escapeHtml(a.title || '(untitled)')}</div>
              <div class="text-xs text-slate-500">${new Date(a.occurred_at).toLocaleDateString()}</div>
              <div class="text-xs text-slate-600 mt-1 line-clamp-2">${escapeHtml((a.body || '').slice(0, 120))}</div>
            </div>
            <div class="p-3 bg-white rounded border border-slate-200">
              <div class="font-medium text-slate-900 text-sm">${escapeHtml(b.title || '(untitled)')}</div>
              <div class="text-xs text-slate-500">${new Date(b.occurred_at).toLocaleDateString()}</div>
              <div class="text-xs text-slate-600 mt-1 line-clamp-2">${escapeHtml((b.body || '').slice(0, 120))}</div>
            </div>
          </div>
          <div class="mt-3 flex justify-end gap-2">
            <button type="button" data-keep="${newer.id}" data-drop="${older.id}" class="btn-primary text-xs">Keep newer &amp; merge</button>
            <button type="button" data-keep="${older.id}" data-drop="${newer.id}" class="text-xs border border-slate-300 px-3 py-1 rounded hover:bg-slate-100 text-slate-600">Keep other</button>
          </div>
        </div>
      `
    }).join('')

    duplicatesList.querySelectorAll('button[data-keep]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const keepId = parseInt(e.target.dataset.keep, 10)
        const dropId = parseInt(e.target.dataset.drop, 10)
        if (!confirm('Merge this memory into the kept one? The other will be deleted.')) return
        try {
          await mergeMemories(keepId, dropId)
          renderDuplicates()
          render()
        } catch (err) {
          alert('Merge failed: ' + err.message)
        }
      })
    })
  }

  async function mergeMemories(keepId, dropId) {
    const keep = await db.memories.get(keepId)
    const drop = await db.memories.get(dropId)
    if (!keep || !drop) throw new Error('Memory not found')

    // Merge arrays (union), keep the kept memory's fields, prefer non-empty
    const merged = {
      title: keep.title || drop.title,
      body: keep.body || drop.body,
      occurred_at: keep.occurred_at || drop.occurred_at,
      mood: keep.mood !== 'neutral' ? keep.mood : drop.mood,
      tags: [...new Set([...(keep.tags || []), ...(drop.tags || [])])],
      people: [...new Set([...(keep.people || []), ...(drop.people || [])])],
      places: [...new Set([...(keep.places || []), ...(drop.places || [])])],
      summary: keep.summary || drop.summary,
      updated_at: new Date().toISOString()
    }

    // Move media from drop to keep
    const dropMedia = await db.media.where('memoryId').equals(dropId).toArray()
    for (const m of dropMedia) {
      await db.media.update(m.id, { memoryId: keepId })
    }

    // Move memory links
    const dropLinks = await db.memory_links.filter(l => l.from_id === dropId || l.to_id === dropId).toArray()
    for (const l of dropLinks) {
      const other = l.from_id === dropId ? l.to_id : l.from_id
      if (other === keepId) {
        await db.memory_links.delete(l.id) // avoid self-link
      } else {
        await db.memory_links.update(l.id, { from_id: keepId, to_id: other })
      }
    }

    // Update themes memory_ids
    const themes = await db.themes.toArray()
    for (const t of themes) {
      if (t.memory_ids && t.memory_ids.includes(dropId)) {
        const ids = t.memory_ids.map(id => id === dropId ? keepId : id)
        await db.themes.update(t.id, { memory_ids: [...new Set(ids)] })
      }
    }

    await db.memories.update(keepId, merged)
    await db.memories.delete(dropId)
  }

  btnSemantic.addEventListener('click', () => {
    useSemantic = !useSemantic
    btnSemantic.setAttribute('aria-pressed', String(useSemantic))
    btnSemantic.classList.toggle('bg-slate-100')
    btnSemantic.classList.toggle('text-slate-900')
    btnSemantic.classList.toggle('font-medium')
    modeBadge.textContent = useSemantic ? '(AI semantic)' : '(keyword)'
    render(search.value)
  })

  btnToggleFilters.addEventListener('click', () => {
    const isExpanded = btnToggleFilters.getAttribute('aria-expanded') === 'true'
    btnToggleFilters.setAttribute('aria-expanded', String(!isExpanded))
    filterBar.classList.toggle('hidden', isExpanded)
    filterBar.classList.toggle('grid', !isExpanded)
  })

  const filterInputs = [filterMood, filterPerson, filterPlace, filterFrom, filterTo]
  filterInputs.forEach(el => {
    el.addEventListener('change', () => render(search.value))
    el.addEventListener('input', () => render(search.value))
  })

  search.addEventListener('input', (e) => {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = setTimeout(() => render(e.target.value), 300)
  })

  btnClearFilters.addEventListener('click', () => {
    filterMood.value = ''
    filterPerson.value = ''
    filterPlace.value = ''
    filterFrom.value = ''
    filterTo.value = ''
    search.value = ''
    render()
  })

  btnFindDuplicates.addEventListener('click', () => {
    duplicatesCard.classList.toggle('hidden')
    if (!duplicatesCard.classList.contains('hidden')) renderDuplicates()
  })

  section.querySelector('#btn-export-md').addEventListener('click', async () => {
    const btn = section.querySelector('#btn-export-md')
    const orig = btn.textContent
    btn.textContent = 'Exporting...'
    btn.disabled = true
    try {
      const filtered = await getFilteredMemories()
      await downloadMarkdown(filtered)
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  section.querySelector('#btn-export-pdf').addEventListener('click', async () => {
    const btn = section.querySelector('#btn-export-pdf')
    const orig = btn.textContent
    btn.textContent = 'Generating PDF...'
    btn.disabled = true
    try {
      const filtered = await getFilteredMemories()
      const blob = await exportPDF(filtered)
      showPdfPreview(blob, `life-story-${new Date().toISOString().slice(0, 10)}.pdf`)
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  section.querySelector('#btn-export-epub').addEventListener('click', async () => {
    const btn = section.querySelector('#btn-export-epub')
    const orig = btn.textContent
    btn.textContent = 'Generating EPUB...'
    btn.disabled = true
    try {
      const filtered = await getFilteredMemories()
      await exportEPUB(filtered, { title: 'Life Story' })
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  // ---------- Backup / restore ----------
  const backupCard = document.createElement('div')
  backupCard.className = 'mt-8 pt-6 border-t border-slate-200'
  backupCard.innerHTML = `
    <h3 class="text-lg font-semibold text-slate-900 mb-3">Backup &amp; Restore</h3>
    <p class="text-sm text-slate-600 mb-4">Your data lives in IndexedDB on this device. Browsers may clear storage, so download a backup regularly.</p>
    <div class="flex flex-wrap gap-3 mb-4">
      <button id="btn-backup-download" class="btn-primary">⬇️ Download JSON backup</button>
      <button id="btn-backup-restore" class="text-xs border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50 text-slate-600">⬆️ Restore from backup</button>
    </div>
    <input type="file" id="backup-file-input" accept=".json" class="hidden" />
    <div id="backup-status" class="mt-2 text-sm"></div>
  `
  section.querySelector('#timeline-list').after(backupCard)

  const backupStatus = backupCard.querySelector('#backup-status')
  const fileInput = backupCard.querySelector('#backup-file-input')

  backupCard.querySelector('#btn-backup-download').addEventListener('click', async () => {
    const btn = backupCard.querySelector('#btn-backup-download')
    const orig = btn.textContent
    btn.textContent = 'Preparing backup...'
    btn.disabled = true
    backupStatus.textContent = ''
    try {
      const stats = await exportJSON()
      backupStatus.textContent = `Backup ready (${stats.memories} memories, ${stats.media} attachments).`
      backupStatus.className = 'text-xs mt-2 text-green-600'
    } catch (err) {
      backupStatus.textContent = `Backup failed: ${err.message}`
      backupStatus.className = 'text-xs mt-2 text-red-600'
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  backupCard.querySelector('#btn-backup-restore').addEventListener('click', () => {
    fileInput.value = ''
    fileInput.click()
  })

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!confirm('WARNING: Restoring will REPLACE all memories and attachments on this device. Continue?')) return

    const btn = backupCard.querySelector('#btn-backup-restore')
    const orig = btn.textContent
    btn.textContent = 'Restoring...'
    btn.disabled = true
    backupStatus.textContent = ''
    try {
      const stats = await importJSON(file, { replaceAll: true })
      backupStatus.textContent = `Restored: ${stats.memories} memories, ${stats.media} attachments.`
      backupStatus.className = 'text-xs mt-2 text-green-600'
      await loadFilterOptions()
      render()
    } catch (err) {
      backupStatus.textContent = `Restore failed: ${err.message}`
      backupStatus.className = 'text-xs mt-2 text-red-600'
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  // ---------- PDF preview modal ----------
  const pdfModal = document.createElement('div')
  pdfModal.id = 'pdf-preview-modal'
  pdfModal.className = 'fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 hidden'
  pdfModal.innerHTML = `
    <div class="relative w-full max-w-[90vw] max-h-[90vh] bg-white rounded-xl shadow-2xl flex flex-col">
      <div class="flex justify-between items-start p-4 border-b border-slate-200">
        <h3 class="font-semibold text-slate-900">PDF Preview</h3>
        <div class="flex gap-2">
          <button id="btn-pdf-download" class="btn-primary text-sm">Download</button>
          <button id="btn-pdf-close" class="text-slate-600 hover:text-slate-900 text-2xl">&times;</button>
        </div>
      </div>
      <div class="flex-1 overflow-auto p-4">
        <object id="pdf-object" type="application/pdf" class="w-full h-[70vh]"></object>
      </div>
    </div>
  `
  section.appendChild(pdfModal)

  const pdfObject = pdfModal.querySelector('#pdf-object')
  const pdfDownloadBtn = pdfModal.querySelector('#btn-pdf-download')
  const pdfCloseBtn = pdfModal.querySelector('#btn-pdf-close')
  let pdfBlobUrl = null

  function showPdfPreview(blob, filename) {
    pdfBlobUrl = URL.createObjectURL(blob)
    pdfObject.data = pdfBlobUrl
    pdfDownloadBtn.onclick = () => {
      const a = document.createElement('a')
      a.href = pdfBlobUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
    pdfModal.classList.remove('hidden')
  }

  pdfCloseBtn.addEventListener('click', () => {
    pdfModal.classList.add('hidden')
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl)
      pdfBlobUrl = null
      pdfObject.data = ''
    }
  })
  pdfModal.addEventListener('click', (e) => {
    if (e.target === pdfModal) pdfCloseBtn.click()
  })

  await loadFilterOptions()
  render()

  section.cleanup = () => {
    clearTimeout(searchDebounceTimer)
    revokeMediaUrls(activeMediaRecords)
    activeMediaRecords = []
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl)
      pdfBlobUrl = null
    }
    pdfModal.classList.add('hidden')
  }

  return section
}

function escapeHtml(text) {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}
