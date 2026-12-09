import { db } from '../db.js'
import {
  summarizeText,
  suggestTags,
  detectSentiment,
  sentimentToMood
} from '../ai/localAI.js'

export default async function ChapterDetail({ onNavigate, chapterId }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/chapters')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900" id="chapter-title">Chapter</h1>
    </div>

    <div class="mb-6 bg-white p-4 rounded-xl border border-slate-200">
      <label class="block text-sm font-medium text-slate-700 mb-1">Description</label>
      <textarea id="chapter-desc" rows="3" class="input-field"></textarea>
    </div>

    <div class="flex justify-between items-center mb-4">
      <span id="chapter-count" class="text-sm text-slate-500">0 memories</span>
      <select id="chapter-status" class="text-sm border border-slate-300 px-2 py-1 rounded">
        <option value="draft">Draft</option>
        <option value="published">Published</option>
      </select>
    </div>

    <div class="mb-8">
      <h3 class="text-lg font-semibold text-slate-900 mb-3">Memories in this chapter</h3>
      <div id="chapter-memories" class="space-y-4">Loading...</div>
    </div>

    <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <h3 class="text-lg font-semibold text-slate-900 mb-4">Add a memory to this chapter</h3>
      <div class="flex gap-3 max-w-md">
        <select id="add-memory-select" class="input-field flex-1"></select>
        <button id="btn-add-memory" class="btn-primary">Add</button>
      </div>
      <p id="add-memory-hint" class="text-xs text-slate-500 mt-2">Pick a memory that isn&rsquo;t already in this chapter.</p>
    </div>

    <!-- AI chapter drafting -->
    <div id="chapter-draft-card" class="mb-8 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <div class="flex justify-between items-center mb-4">
        <h3 class="text-lg font-semibold text-slate-900">AI Chapter Draft</h3>
        <button id="btn-draft-chapter" class="text-xs border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50 text-slate-600 flex items-center gap-1">
          ✨ Draft narrative
        </button>
      </div>
      <p class="text-sm text-slate-600 mb-3">Generate a narrative draft from this chapter&rsquo;s memories. Review and edit before saving.</p>
      <textarea id="chapter-draft" rows="8" class="input-field w-full mb-3" placeholder="Draft will appear here..."></textarea>
      <div class="flex gap-2">
        <span id="draft-status" class="ml-auto text-xs text-slate-500"></span>
        <button id="btn-save-draft" class="btn-primary hidden">Save as chapter description</button>
        <button id="btn-clear-draft" class="text-xs text-slate-600 hover:text-slate-900 underline hidden">Clear</button>
      </div>
    </div>
  `

  window.appNavigate = onNavigate

  let chapter = await db.themes.get(chapterId)
  if (!chapter) {
    section.innerHTML = '<p class="text-red-500 text-center py-10">Chapter not found.</p>'
    return section
  }

  section.querySelector('#chapter-title').textContent = chapter.title
  section.querySelector('#chapter-desc').value = chapter.description || ''
  section.querySelector('#chapter-status').value = chapter.status

  const select = section.querySelector('#add-memory-select')

  async function render() {
    chapter = await db.themes.get(chapterId)
    section.querySelector('#chapter-title').textContent = chapter.title
    section.querySelector('#chapter-desc').value = chapter.description || ''
    section.querySelector('#chapter-status').value = chapter.status

    const memoryIds = chapter.memory_ids || []
    const memories = await db.memories.where('id').anyOf(memoryIds).toArray()
    section.querySelector('#chapter-count').textContent = `${memories.length} memory${memories.length !== 1 ? 's' : ''}`

    const list = section.querySelector('#chapter-memories')
    if (memories.length === 0) {
      list.innerHTML = '<p class="text-slate-500 italic text-center py-8">No memories in this chapter yet.</p>'
    } else {
      list.innerHTML = memories.map(m => `
        <div class="memory-card border-l-4 border-l-slate-400">
          <div class="flex justify-between items-start mb-2">
            <h3 class="font-semibold text-slate-900">${escapeHtml(m.title || '(untitled)')}</h3>
            <span class="text-xs font-medium text-slate-900 bg-slate-100 px-2 py-0.5 rounded">${new Date(m.occurred_at).toLocaleDateString()}</span>
          </div>
          <p class="text-slate-600 text-sm mb-3 line-clamp-2">${escapeHtml(m.body || '')}</p>
          <div class="flex justify-between items-end">
            <div class="flex flex-wrap gap-1">
              ${(m.tags || []).map(t => `<span class="text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded-full">#${escapeHtml(t)}</span>`).join('')}
            </div>
            <div class="flex gap-2">
              <button onclick="appNavigate('/memory/${m.id}')" class="text-xs text-slate-600 hover:text-slate-900">Open</button>
              <button type="button" data-remove-id="${m.id}" class="text-xs text-red-600 hover:text-red-800 underline">Remove from chapter</button>
            </div>
          </div>
        </div>
      `).join('')
      list.querySelectorAll('button[data-remove-id]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const id = parseInt(btn.dataset.removeId, 10)
          chapter.memory_ids = (chapter.memory_ids || []).filter(x => x !== id)
          await db.themes.update(chapterId, { memory_ids: chapter.memory_ids })
          render()
        })
      })
    }

    // Rebuild the "add memory" dropdown with memories not already in this chapter
    const all = await db.memories.orderBy('occurred_at').reverse().toArray()
    const inChapter = new Set(memoryIds)
    const available = all.filter(m => !inChapter.has(m.id))
    select.innerHTML = '<option value="">-- select a memory --</option>' +
      available.map(m => `<option value="${m.id}">${escapeHtml(m.title || '(untitled)')} (${new Date(m.occurred_at).toLocaleDateString()})</option>`).join('')
    if (available.length === 0) {
      select.disabled = true
      section.querySelector('#btn-add-memory').disabled = true
      section.querySelector('#add-memory-hint').textContent = 'No memories available to add.'
    } else {
      select.disabled = false
      section.querySelector('#btn-add-memory').disabled = false
    }
  }

  // Save description/status
  section.querySelector('#chapter-desc').addEventListener('blur', async (e) => {
    chapter.memory_ids = chapter.memory_ids || []
    await db.themes.update(chapterId, { description: e.target.value })
  })
  section.querySelector('#chapter-status').addEventListener('change', async (e) => {
    chapter.memory_ids = chapter.memory_ids || []
    await db.themes.update(chapterId, { status: e.target.value })
  })

  section.querySelector('#btn-add-memory').addEventListener('click', async () => {
    const id = parseInt(select.value, 10)
    if (!id) return
    chapter.memory_ids = chapter.memory_ids || []
    if (chapter.memory_ids.includes(id)) return
    chapter.memory_ids.push(id)
    await db.themes.update(chapterId, { memory_ids: chapter.memory_ids })
    select.value = ''
    render()
  })

  // ---------- AI chapter drafting ----------
  const draftCard = section.querySelector('#chapter-draft-card')
  const btnDraft = section.querySelector('#btn-draft-chapter')
  const draftTextarea = section.querySelector('#chapter-draft')
  const draftStatus = section.querySelector('#draft-status')
  const btnSaveDraft = section.querySelector('#btn-save-draft')
  const btnClearDraft = section.querySelector('#btn-clear-draft')

  async function buildDraft(memories) {
    // Build a chronological narrative from chapter memories
    const ordered = [...memories].sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at))
    const parts = ordered.map(m => {
      const date = new Date(m.occurred_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
      return `On ${date}, ${(m.title || '(untitled)')}: ${(m.body || '').trim()}`
    })
    const combined = parts.join('\n\n')

    // Try AI summarization first; fall back to a simple concatenation
    let draft = ''
    try {
      draft = await summarizeText(combined)
    } catch (e) {
      draft = ''
    }
    if (!draft) {
      draft = ordered.map(m => `- ${new Date(m.occurred_at).toLocaleDateString()}: ${m.title || '(untitled)'}`).join('\n')
    }
    return draft
  }

  btnDraft.addEventListener('click', async () => {
    const memoryIds = chapter.memory_ids || []
    if (memoryIds.length === 0) {
      draftStatus.textContent = 'Add memories to this chapter first.'
      return
    }
    btnDraft.disabled = true
    btnDraft.textContent = 'Drafting...'
    draftStatus.textContent = ''
    try {
      const memories = await db.memories.where('id').anyOf(memoryIds).toArray()
      const draft = await buildDraft(memories)
      draftTextarea.value = draft
      draftStatus.textContent = 'Draft ready.'
      btnSaveDraft.classList.remove('hidden')
      btnClearDraft.classList.remove('hidden')
    } catch (err) {
      draftStatus.textContent = 'Drafting unavailable.'
      console.error(err)
    } finally {
      btnDraft.disabled = false
      btnDraft.textContent = '✨ Draft narrative'
    }
  })

  btnSaveDraft.addEventListener('click', async () => {
    const text = draftTextarea.value.trim()
    if (!text) return
    chapter.memory_ids = chapter.memory_ids || []
    await db.themes.update(chapterId, { description: text })
    section.querySelector('#chapter-desc').value = text
    draftStatus.textContent = 'Saved as chapter description.'
    btnSaveDraft.classList.add('hidden')
  })

  btnClearDraft.addEventListener('click', () => {
    draftTextarea.value = ''
    draftStatus.textContent = ''
    btnSaveDraft.classList.add('hidden')
    btnClearDraft.classList.add('hidden')
  })

  render()
  return section
}

function escapeHtml(text) {
  if (text == null) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}
