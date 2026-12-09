import { db } from '../db.js'
import { loadLeaflet } from '../utils/leaflet.js'
import {
  getMediaForMemory,
  deleteMediaFile,
  revokeMediaUrls,
  addMediaFile
} from '../storage.js'
import {
  getAllPeople,
  getPersonByName,
  getAllPlaces,
  getPlaceByName,
  getPlaceCoord,
  addMemoryLink,
  getMemoryLinks,
  deleteMemoryLink
} from '../db.js'
import {
  summarizeText,
  suggestTags,
  detectSentiment,
  sentimentToMood
} from '../ai/localAI.js'
import {
  downloadMemoryMarkdown,
  downloadPDF
} from '../utils/export.js'

const DEFAULT_TAGS = [
  'childhood', 'family', 'friendship', 'love', 'relationship',
  'work', 'career', 'education', 'travel', 'moving',
  'loss', 'grief', 'joy', 'achievement', 'failure',
  'health', 'illness', 'recovery', 'spirituality', 'identity',
  'home', 'food', 'music', 'art', 'nature',
  'milestone', 'everyday', 'turning point', 'regret', 'gratitude'
]

export default async function MemoryDetail({ onNavigate, memoryId }) {
  const section = document.createElement('section')
  section.className = 'max-w-2xl mx-auto p-6'

  let memory = await db.memories.get(memoryId)
  if (!memory) {
    section.innerHTML = '<p class="text-red-500 text-center py-10">Memory not found.</p>'
    return section
  }

  let mediaRecords = await getMediaForMemory(memory.id)

  // Name -> id maps so chips can link to person/place pages
  const personMap = {}
  const placeMap = {}
  for (const p of await getAllPeople()) personMap[p.name.toLowerCase()] = p.id
  for (const p of await getAllPlaces()) placeMap[p.name.toLowerCase()] = p.id

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/timeline')" class="text-slate-500 hover:text-slate-900">&larr; Back to Timeline</button>
      <h1 class="text-2xl font-bold text-slate-900" id="detail-title">${escapeHtml(memory.title || '(untitled)')}</h1>
    </div>

    <!-- View mode -->
    <div id="view-mode" class="space-y-6">
      <div class="flex flex-wrap items-center gap-4 mb-4">
        <span class="text-xs font-medium text-slate-900 bg-slate-100 px-2 py-1 rounded-full border border-slate-200">
          ${new Date(memory.occurred_at).toLocaleDateString()}
        </span>
        <span class="text-xs px-2 py-1 bg-slate-100 text-slate-600 rounded-full">${escapeHtml(memory.mood || 'neutral')}</span>
        ${(memory.tags || []).map(t => `<span class="text-[10px] px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full">#${escapeHtml(t)}</span>`).join('')}
        ${(memory.people || []).map(p => {
          const pid = personMap[p.toLowerCase()]
          return `<button type="button" class="text-[10px] px-2 py-1 bg-slate-100 text-slate-700 rounded-full hover:bg-slate-200" ${pid ? `data-person-id="${pid}"` : ''}>${escapeHtml(p)}</button>`
        }).join('')}
        ${(memory.places || []).map(p => {
          const plid = placeMap[p.toLowerCase()]
          return `<button type="button" class="text-[10px] px-2 py-1 bg-slate-100 text-slate-700 rounded-full hover:bg-slate-200" ${plid ? `data-place-id="${plid}"` : ''}>${escapeHtml(p)}</button>`
        }).join('')}
      </div>

      <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h3 class="font-semibold text-slate-900 mb-2">Story</h3>
        <div class="text-slate-700 leading-relaxed whitespace-pre-wrap" id="detail-body">${escapeHtml(memory.body || '')}</div>
        ${memory.summary ? `
          <div class="mt-4 pt-4 border-t border-slate-100">
            <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">AI summary</p>
            <p class="text-slate-600 text-sm italic">${escapeHtml(memory.summary)}</p>
          </div>
        ` : ''}
      </div>

      <div id="detail-media" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        ${mediaRecords.map(r => {
          if (r.mime.startsWith('image/')) {
            return `<img src="${r.objectUrl}" class="w-full h-32 object-cover rounded border border-slate-200 hover:scale-105 transition-transform cursor-pointer" data-url="${r.objectUrl}" data-name="${escapeHtml(r.filename)}" alt="${escapeHtml(r.filename)}" />`
          }
          return `<div class="h-32 bg-slate-100 border border-slate-200 rounded flex flex-col items-center justify-center gap-1 cursor-pointer" data-url="${r.objectUrl}" data-name="${escapeHtml(r.filename)}">
            <span class="text-[10px] text-slate-400">📄</span>
            <span class="text-[10px] text-slate-600 truncate" title="${escapeHtml(r.filename)}">${escapeHtml(r.filename)}</span>
          </div>`
        }).join('')}
      </div>

      ${(memory.places || []).length ? `
      <div class="mt-6">
        <h3 class="font-semibold text-slate-900 mb-2">Location</h3>
        <div id="detail-map" class="w-full h-48 rounded-xl border border-slate-200 shadow-sm"></div>
      </div>
      ` : ''}

      <div class="flex justify-end gap-3">
        <button onclick="appNavigate('/timeline')" class="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Close</button>
        <button id="btn-export-md-single" class="text-xs border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50 text-slate-600">📄 Export Markdown</button>
        <button id="btn-export-pdf-single" class="text-xs border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50 text-slate-600">🖨️ Export PDF</button>
        <button id="btn-edit" class="btn-primary">Edit Memory</button>
        <button id="btn-delete" class="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg font-medium">Delete</button>
      </div>
    </div>

    <!-- Edit mode (hidden by default) -->
    <div id="edit-mode" class="hidden space-y-5 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Title</label>
        <input type="text" name="title" class="input-field" value="${escapeHtml(memory.title || '')}" />
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Story</label>
        <textarea name="body" rows="8" class="input-field">${escapeHtml(memory.body || '')}</textarea>
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Date</label>
          <input type="datetime-local" name="occurred_at" class="input-field" value="${new Date(memory.occurred_at).toISOString().slice(0, 16)}" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Mood</label>
          <select name="mood" class="input-field">
            <option value="neutral" ${memory.mood === 'neutral' ? 'selected' : ''}>Neutral</option>
            <option value="joyful" ${memory.mood === 'joyful' ? 'selected' : ''}>Joyful</option>
            <option value="melancholy" ${memory.mood === 'melancholy' ? 'selected' : ''}>Melancholy</option>
            <option value="grateful" ${memory.mood === 'grateful' ? 'selected' : ''}>Grateful</option>
            <option value="angry" ${memory.mood === 'angry' ? 'selected' : ''}>Angry</option>
            <option value="hopeful" ${memory.mood === 'hopeful' ? 'selected' : ''}>Hopeful</option>
            <option value="nostalgic" ${memory.mood === 'nostalgic' ? 'selected' : ''}>Nostalgic</option>
          </select>
        </div>
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Tags (comma-separated)</label>
        <input type="text" name="tags" class="input-field" value="${escapeHtml((memory.tags || []).join(', '))}" />
        <div id="edit-tag-suggestions" class="mt-2 flex flex-wrap gap-2 hidden"></div>
      </div>
      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">People involved</label>
          <input type="text" name="people" class="input-field" value="${escapeHtml((memory.people || []).join(', '))}" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Place</label>
          <input type="text" name="places" class="input-field" value="${escapeHtml((memory.places || []).join(', '))}" />
        </div>
      </div>

      <div class="mt-4 pt-4 border-t border-slate-200 flex flex-wrap gap-3">
        <button type="button" id="edit-btn-summarize" class="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">✨ AI: Summarize</button>
        <button type="button" id="edit-btn-suggest-tags" class="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">🏷️ AI: Suggest Tags</button>
        <button type="button" id="edit-btn-suggest-mood" class="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">🎭 AI: Suggest Mood</button>
        <span id="edit-ai-status" class="ml-auto text-xs text-slate-500"></span>
      </div>

      <div class="mt-4 pt-4 border-t border-slate-200">
        <h4 class="text-sm font-semibold text-slate-700 mb-3">Attachments</h4>
        <div id="edit-media-list" class="space-y-2">
          ${mediaRecords.map(r => `
            <div class="flex items-center gap-3 p-2 bg-slate-50 rounded border border-slate-100">
              <img src="${r.objectUrl}" class="w-10 h-10 object-cover rounded border border-slate-200" alt="" />
              <span class="text-sm text-slate-700 truncate">${escapeHtml(r.filename)}</span>
              <button type="button" class="ml-auto text-red-500 hover:text-red-700" data-media-id="${r.id}">&times;</button>
            </div>
          `).join('')}
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Add more photos/documents</label>
          <input type="file" name="edit-media" multiple accept="image/*,application/pdf" class="mt-2 block w-full text-sm text-slate-600
            file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold
            file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200" />
        </div>
      </div>

      <div class="flex justify-end gap-3 pt-4">
        <button type="button" id="btn-cancel-edit" class="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
        <button type="submit" id="btn-save-edit" class="btn-primary">Save Changes</button>
      </div>
    </div>
  `

  // Lightbox overlay (hidden by default)
  const lightbox = document.createElement('div')
  lightbox.id = 'media-lightbox'
  lightbox.className = 'fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 hidden'
  lightbox.innerHTML = `
    <button id="btn-close-lightbox" class="absolute top-4 right-4 text-white text-2xl">&times;</button>
    <div class="relative max-w-full max-h-full flex items-center justify-center gap-2">
      <button id="btn-prev-lightbox" class="absolute left-2 text-white bg-black/40 px-3 py-2 rounded-full hover:bg-black/60 hidden">‹</button>
      <img id="lightbox-img" src="" class="max-w-full max-h-[85vh] rounded-lg shadow-2xl object-contain" />
      <button id="btn-next-lightbox" class="absolute right-2 text-white bg-black/40 px-3 py-2 rounded-full hover:bg-black/60 hidden">›</button>
    </div>
    <p id="lightbox-caption" class="mt-4 text-center text-slate-300 text-sm"></p>
  `
  section.appendChild(lightbox)

  window.appNavigate = onNavigate

  // ---------- Small map for place context ----------
  if (memory.places && memory.places.length) {
    const leaflet = await loadLeaflet()
    const placeCoords = {}
    for (const p of memory.places) {
      const cached = await getPlaceCoord(p)
      if (cached) placeCoords[p] = cached
    }
    const coords = Object.values(placeCoords)
    const el = section.querySelector('#detail-map')
    if (el && coords.length) {
      const first = coords[0]
      const m = leaflet.map(el, { scrollWheelZoom: false }).setView([first.lat, first.lng], 13)
      leaflet.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18
      }).addTo(m)
      const bounds = []
      for (const p of memory.places) {
        const c = placeCoords[p]
        if (!c) continue
        leaflet.marker([c.lat, c.lng])
          .bindPopup(`<strong>${escapeHtml(p)}</strong>`)
          .addTo(m)
        bounds.push([c.lat, c.lng])
      }
      if (bounds.length > 1) m.fitBounds(bounds)
    }
  }

  // ---------- Chip navigation (person/place) ----------
  section.addEventListener('click', (e) => {
    const personBtn = e.target.closest('button[data-person-id]')
    if (personBtn) {
      appNavigate(`/person/${personBtn.dataset.personId}`)
      return
    }
    const placeBtn = e.target.closest('button[data-place-id]')
    if (placeBtn) {
      appNavigate(`/place/${placeBtn.dataset.placeId}`)
      return
    }
  })

  // ---------- Memory links (related memories) ----------
  const links = await getMemoryLinks(memory.id)
  const linkedIds = new Set()
  for (const l of links) {
    linkedIds.add(l.from_id === memory.id ? l.to_id : l.from_id)
  }
  const linkedMemories = linkedIds.size ? await db.memories.where('id').anyOf([...linkedIds]).toArray() : []

  // Insert related-memories block before the view-mode action buttons
  const viewActions = section.querySelector('.flex.justify-end.gap-3')
  if (viewActions) {
    const linksBlock = document.createElement('div')
    linksBlock.className = 'mt-4 pt-4 border-t border-slate-100'
    linksBlock.innerHTML = `
      <div class="flex items-center gap-2 mb-2">
        <span class="text-xs font-semibold text-slate-500 uppercase tracking-wider">Related memories</span>
        <button id="btn-add-link" type="button" class="ml-auto text-xs text-slate-500 hover:text-slate-900 underline">Add link →</button>
      </div>
      <div id="links-list" class="space-y-2 mb-4"></div>
      <div id="add-link-ui" class="hidden space-y-2">
        <select id="link-target-select" class="input-field"></select>
        <select id="link-type-select" class="input-field w-48">
          <option value="follows">Follows</option>
          <option value="inspires">Inspires</option>
          <option value="similar">Similar</option>
          <option value="contradicts">Contradicts</option>
        </select>
        <div class="flex justify-end gap-2">
          <button id="btn-cancel-link" type="button" class="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-sm">Cancel</button>
          <button id="btn-save-link" type="button" class="btn-primary text-sm">Link</button>
        </div>
      </div>
    `
    viewActions.parentNode.insertBefore(linksBlock, viewActions)

    const linksList = section.querySelector('#links-list')
    linksList.innerHTML = linkedMemories.length ? linkedMemories.map(lm => `
      <div class="flex items-center justify-between p-2 bg-slate-50 rounded border border-slate-100">
        <div>
          <div class="text-sm text-slate-900">${escapeHtml(lm.title || '(untitled)')}</div>
          <div class="text-xs text-slate-500">${new Date(lm.occurred_at).toLocaleDateString()}</div>
        </div>
        <button type="button" data-remove-link="${lm.id}" class="text-xs text-red-500 hover:text-red-700">&times;</button>
      </div>
    `).join('') : '<p class="text-xs text-slate-500">No related memories yet.</p>'
    linksList.querySelectorAll('button[data-remove-link]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        await deleteMemoryLink(parseInt(e.target.dataset.removeLink, 10))
        renderLinks()
      })
    })

    // Build target select: memories excluding self and already-linked
    const allMems = await db.memories.toArray()
    const targets = allMems.filter(m => m.id !== memory.id && !linkedIds.has(m.id))
    const targetSelect = section.querySelector('#link-target-select')
    targetSelect.innerHTML = '<option value="">-- select a memory --</option>' +
      targets.map(m => `<option value="${m.id}">${escapeHtml(m.title || '(untitled)')} (${new Date(m.occurred_at).toLocaleDateString()})</option>`).join('')
    targetSelect.disabled = targets.length === 0
    section.querySelector('#btn-save-link').disabled = targets.length === 0

    section.querySelector('#btn-add-link').addEventListener('click', () => {
      section.querySelector('#add-link-ui').classList.remove('hidden')
    })
    section.querySelector('#btn-cancel-link').addEventListener('click', () => {
      section.querySelector('#add-link-ui').classList.add('hidden')
    })
    section.querySelector('#btn-save-link').addEventListener('click', async () => {
      const toId = parseInt(targetSelect.value, 10)
      if (!toId) return
      const type = section.querySelector('#link-type-select').value
      await addMemoryLink(memory.id, toId, type)
      renderLinks()
    })

    function renderLinks() {
      // Re-fetch and re-render
      getMemoryLinks(memory.id).then(links => {
        const ids = new Set()
        for (const l of links) ids.add(l.from_id === memory.id ? l.to_id : l.from_id)
        db.memories.where('id').anyOf([...ids]).toArray().then(mems => {
          linksList.innerHTML = mems.length ? mems.map(lm => `
            <div class="flex items-center justify-between p-2 bg-slate-50 rounded border border-slate-100">
              <div>
                <div class="text-sm text-slate-900">${escapeHtml(lm.title || '(untitled)')}</div>
                <div class="text-xs text-slate-500">${new Date(lm.occurred_at).toLocaleDateString()}</div>
              </div>
              <button type="button" data-remove-link="${lm.id}" class="text-xs text-red-500 hover:text-red-700">&times;</button>
            </div>
          `).join('') : '<p class="text-xs text-slate-500">No related memories yet.</p>'
          linksList.querySelectorAll('button[data-remove-link]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
              await deleteMemoryLink(parseInt(e.target.dataset.removeLink, 10))
              renderLinks()
            })
          })
          // refresh targets
          linkedIds.clear()
          for (const l of links) linkedIds.add(l.from_id === memory.id ? l.to_id : l.from_id)
          const allMems2 = allMems.filter(m => m.id !== memory.id && !linkedIds.has(m.id))
          targetSelect.innerHTML = '<option value="">-- select a memory --</option>' +
            allMems2.map(m => `<option value="${m.id}">${escapeHtml(m.title || '(untitled)')} (${new Date(m.occurred_at).toLocaleDateString()})</option>`).join('')
          targetSelect.disabled = allMems2.length === 0
          section.querySelector('#btn-save-link').disabled = allMems2.length === 0
        })
      })
    }
  }

  // ---------- View-mode handlers ----------
  section.querySelector('#btn-edit').addEventListener('click', () => {
    section.querySelector('#view-mode').classList.add('hidden')
    section.querySelector('#edit-mode').classList.remove('hidden')
  })

  section.querySelector('#btn-delete').addEventListener('click', async () => {
    if (!confirm('Delete this memory and its attachments?')) return
    // Revoke media URLs first
    revokeMediaUrls(mediaRecords)
    for (const r of mediaRecords) {
      await deleteMediaFile(r.id)
    }
    await db.memories.delete(memory.id)
    appNavigate('/timeline')
  })

  section.querySelector('#btn-export-md-single').addEventListener('click', async () => {
    const btn = section.querySelector('#btn-export-md-single')
    const orig = btn.textContent
    btn.textContent = 'Exporting...'
    btn.disabled = true
    try {
      await downloadMemoryMarkdown(memory, mediaRecords)
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  section.querySelector('#btn-export-pdf-single').addEventListener('click', async () => {
    const btn = section.querySelector('#btn-export-pdf-single')
    const orig = btn.textContent
    btn.textContent = 'Generating PDF...'
    btn.disabled = true
    try {
      await downloadPDF([memory], `life-story-${(memory.title || 'memory').replace(/[^a-z0-9]/gi, '_').slice(0, 40)}-${new Date().toISOString().slice(0, 10)}.pdf`)
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  // Media click to open full image in lightbox
  const lightboxMedia = mediaRecords.filter(r => r.mime.startsWith('image/')).map(r => ({ url: r.objectUrl, name: r.filename }))
  let lightboxIndex = 0

  function openLightbox(index) {
    if (lightboxMedia.length === 0) return
    lightboxIndex = Math.max(0, Math.min(index, lightboxMedia.length - 1))
    const item = lightboxMedia[lightboxIndex]
    const img = section.querySelector('#lightbox-img')
    const caption = section.querySelector('#lightbox-caption')
    img.src = item.url
    caption.textContent = escapeHtml(item.name)
    const lightbox = section.querySelector('#media-lightbox')
    lightbox.classList.remove('hidden')
    section.querySelector('#btn-prev-lightbox').classList.toggle('hidden', lightboxIndex === 0)
    section.querySelector('#btn-next-lightbox').classList.toggle('hidden', lightboxIndex === lightboxMedia.length - 1)
  }

  function closeLightbox() {
    section.querySelector('#media-lightbox').classList.add('hidden')
    section.querySelector('#lightbox-img').src = ''
  }

  section.querySelector('#btn-close-lightbox').addEventListener('click', closeLightbox)
  section.querySelector('#btn-prev-lightbox').addEventListener('click', () => openLightbox(lightboxIndex - 1))
  section.querySelector('#btn-next-lightbox').addEventListener('click', () => openLightbox(lightboxIndex + 1))
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox()
  })

  section.querySelectorAll('#detail-media img, #detail-media div').forEach((el, idx) => {
    // Map DOM index to lightboxMedia index for images only
    el.addEventListener('click', () => {
      const url = el.dataset.url
      const name = el.dataset.name
      if (!url) return
      const mi = lightboxMedia.findIndex(r => r.url === url)
      openLightbox(mi >= 0 ? mi : 0)
    })
  })

  // ---------- Edit mode ----------
  const editForm = section.querySelector('#edit-mode')
  const editTitle = editForm.querySelector('input[name="title"]')
  const editBody = editForm.querySelector('textarea[name="body"]')
  const editOccurred = editForm.querySelector('input[name="occurred_at"]')
  const editMood = editForm.querySelector('select[name="mood"]')
  const editTags = editForm.querySelector('input[name="tags"]')
  const editPeople = editForm.querySelector('input[name="people"]')
  const editPlaces = editForm.querySelector('input[name="places"]')
  const editMediaInput = editForm.querySelector('input[name="edit-media"]')
  const editMediaList = section.querySelector('#edit-media-list')
  let newMediaFiles = Array.from(editMediaInput.files || [])
  let newMediaUrls = [] // object URLs created for new-file previews; revoked on cancel/save

  editMediaInput.addEventListener('change', (e) => {
    // Revoke previously created preview URLs for new files
    newMediaUrls.forEach(u => URL.revokeObjectURL(u))
    newMediaUrls = []
    newMediaFiles = Array.from(e.target.files || [])
    for (const f of newMediaFiles) {
      newMediaUrls.push(URL.createObjectURL(f))
    }
    renderEditMediaList()
  })

  // Delete existing attachment in edit mode
  editMediaList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-media-id]')
    if (!btn) return
    const mediaId = parseInt(btn.dataset.mediaId, 10)
    deleteMediaFile(mediaId)
    mediaRecords = mediaRecords.filter(r => r.id !== mediaId)
    renderEditMediaList()
  })

  function renderEditMediaList() {
    const all = [...mediaRecords, ...newMediaFiles.map((f, i) => ({
      id: `new-${i}`, filename: f.name, mime: f.type, size: f.size,
      objectUrl: newMediaUrls[i] || URL.createObjectURL(f)
    }))]
    editMediaList.innerHTML = all.map(r => `
      <div class="flex items-center gap-3 p-2 bg-slate-50 rounded border border-slate-100">
        ${r.mime.startsWith('image/') ? `<img src="${r.objectUrl}" class="w-10 h-10 object-cover rounded border border-slate-200" alt="" />` : `<span class="w-10 h-10 bg-slate-200 rounded flex items-center justify-center text-[10px] text-slate-500">📄</span>`}
        <span class="text-sm text-slate-700 truncate">${escapeHtml(r.filename)}</span>
        ${r.id.startsWith('new-') ? `<button type="button" class="ml-auto text-red-500 hover:text-red-700" data-new-index="${r.id.split('-')[1]}">&times;</button>` : `<button type="button" class="ml-auto text-red-500 hover:text-red-700" data-media-id="${r.id}">&times;</button>`}
      </div>
    `).join('')
    editMediaList.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.newIndex !== undefined) {
          const idx = parseInt(btn.dataset.newIndex, 10)
          URL.revokeObjectURL(newMediaUrls[idx])
          newMediaUrls.splice(idx, 1)
          newMediaFiles.splice(idx, 1)
        } else {
          const mediaId = parseInt(btn.dataset.mediaId, 10)
          deleteMediaFile(mediaId)
          mediaRecords = mediaRecords.filter(r => r.id !== mediaId)
        }
        renderEditMediaList()
      })
    })
  }

  // ---------- AI handlers in edit mode ----------
  editForm.querySelector('#edit-btn-summarize').addEventListener('click', async () => {
    const text = editBody.value.trim()
    if (!text) {
      section.querySelector('#edit-ai-status').textContent = 'Write something first.'
      return
    }
    const status = section.querySelector('#edit-ai-status')
    status.textContent = 'Summarizing...'
    try {
      const summary = await summarizeText(text)
      editBody.value = text + (text.endsWith('.') ? '' : '.') + '\n\n[AI summary: ' + summary + ']'
      status.textContent = 'Summary added.'
    } catch (err) {
      status.textContent = 'Summarization unavailable.'
      console.error(err)
    }
  })

  editForm.querySelector('#edit-btn-suggest-tags').addEventListener('click', async () => {
    const text = editBody.value.trim()
    if (!text) {
      section.querySelector('#edit-ai-status').textContent = 'Write something first.'
      return
    }
    const status = section.querySelector('#edit-ai-status')
    status.textContent = 'Suggesting tags...'
    try {
      const suggestions = await suggestTags(text, DEFAULT_TAGS, 5)
      const chipContainer = section.querySelector('#edit-tag-suggestions')
      chipContainer.classList.remove('hidden')
      chipContainer.innerHTML = suggestions.map(s =>
        `<button type="button" class="tag-chip text-xs px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full" data-tag="${escapeHtml(s.tag)}">
           #${escapeHtml(s.tag)} (${Math.round(s.score * 100)}%)
         </button>`
      ).join('')
      chipContainer.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          const tag = btn.dataset.tag
          const existing = editTags.value.split(',').map(t => t.trim()).filter(Boolean)
          if (!existing.includes(tag)) {
            editTags.value = [...existing, tag].join(', ')
          }
        })
      })
      status.textContent = 'Tag suggestions ready.'
    } catch (err) {
      status.textContent = 'Tag suggestions unavailable.'
      console.error(err)
    }
  })

  editForm.querySelector('#edit-btn-suggest-mood').addEventListener('click', async () => {
    const text = editBody.value.trim()
    if (!text) {
      section.querySelector('#edit-ai-status').textContent = 'Write something first.'
      return
    }
    const status = section.querySelector('#edit-ai-status')
    status.textContent = 'Detecting mood...'
    try {
      const { label, score } = await detectSentiment(text)
      const mood = sentimentToMood(label)
      editMood.value = mood
      status.textContent = `Suggested mood: ${mood} (${Math.round(score * 100)}%)`
    } catch (err) {
      status.textContent = 'Mood detection unavailable.'
      console.error(err)
    }
  })

  // ---------- Save edits ----------
  editForm.querySelector('#btn-save-edit').addEventListener('click', async () => {
    const formData = new FormData(editForm)
    const body = formData.get('body')
    const updated = {
      title: formData.get('title'),
      body,
      occurred_at: formData.get('occurred_at') || memory.occurred_at,
      updated_at: new Date().toISOString(),
      mood: formData.get('mood'),
      tags: formData.get('tags').split(',').map(t => t.trim()).filter(Boolean),
      people: formData.get('people').split(',').map(t => t.trim()).filter(Boolean),
      places: formData.get('places').split(',').map(t => t.trim()).filter(Boolean)
    }
    const bodyChanged = updated.body !== (memory.body || '')
    if (bodyChanged) updated.embedding = null

    const saveBtn = section.querySelector('#btn-save-edit')
    saveBtn.disabled = true
    saveBtn.textContent = 'Saving...'

    try {
      await db.memories.update(memory.id, updated)

      // Add new media
      for (const f of newMediaFiles) {
        await addMediaFile(memory.id, f)
      }

      const savedId = memory.id
      const savedUpdatedAt = updated.updated_at
      newMediaUrls.forEach(u => URL.revokeObjectURL(u))
      newMediaUrls = []
      newMediaFiles = []

      if (bodyChanged && updated.body.trim()) {
        import('../ai/localAI.js').then(({ embedText }) => embedText(updated.body))
          .then(async embedding => {
            const latest = await db.memories.get(savedId)
            if (latest?.updated_at === savedUpdatedAt) {
              await db.memories.update(savedId, { embedding: Array.from(embedding) })
            }
          })
          .catch(err => console.warn('Could not refresh memory embedding.', err))
      }

      await onNavigate.refresh?.()
    } catch (err) {
      alert('Failed to save changes. ' + err.message)
    } finally {
      saveBtn.disabled = false
      saveBtn.textContent = 'Save Changes'
    }
  })

  section.querySelector('#btn-cancel-edit').addEventListener('click', () => {
    // Revoke preview URLs for new (unsaved) media files
    newMediaUrls.forEach(u => URL.revokeObjectURL(u))
    newMediaUrls = []
    newMediaFiles = []
    section.querySelector('#view-mode').classList.remove('hidden')
    section.querySelector('#edit-mode').classList.add('hidden')
  })

  section.cleanup = () => {
    revokeMediaUrls(mediaRecords)
    newMediaUrls.forEach(u => URL.revokeObjectURL(u))
    newMediaUrls = []
    newMediaFiles = []
  }

  return section
}

function escapeHtml(text) {
  if (text == null) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

