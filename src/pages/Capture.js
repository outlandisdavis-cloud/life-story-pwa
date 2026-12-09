import { db } from '../db.js'
import { addMediaFile, estimateMediaSize } from '../storage.js'
import {
  summarizeText,
  suggestTags,
  detectSentiment,
  sentimentToMood,
  embedText
} from '../ai/localAI.js'

// Default tag candidates for zero-shot tag suggestion
const DEFAULT_TAGS = [
  'childhood', 'family', 'friendship', 'love', 'relationship',
  'work', 'career', 'education', 'travel', 'moving',
  'loss', 'grief', 'joy', 'achievement', 'failure',
  'health', 'illness', 'recovery', 'spirituality', 'identity',
  'home', 'food', 'music', 'art', 'nature',
  'milestone', 'everyday', 'turning point', 'regret', 'gratitude'
]

export default async function Capture({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-xl mx-auto p-6'
  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">New Memory</h1>
    </div>

    <form id="memory-form" class="space-y-5 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Title</label>
        <input type="text" name="title" class="input-field" placeholder="What happened?" />
        <p id="title-error" class="text-xs text-red-600 mt-1"></p>
      </div>

      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">What happened?</label>
        <textarea name="body" rows="6" class="input-field" placeholder="Write freely... no structure needed."></textarea>
      </div>

      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Date</label>
          <input type="datetime-local" name="occurred_at" class="input-field" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Mood</label>
          <select name="mood" class="input-field">
            <option value="neutral">Neutral</option>
            <option value="joyful">Joyful</option>
            <option value="melancholy">Melancholy</option>
            <option value="grateful">Grateful</option>
            <option value="angry">Angry</option>
            <option value="hopeful">Hopeful</option>
            <option value="nostalgic">Nostalgic</option>
          </select>
        </div>
      </div>

      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Tags (comma-separated)</label>
        <input type="text" name="tags" class="input-field" placeholder="e.g. childhood, family, first job" />
        <div id="tag-suggestions" class="mt-2 flex flex-wrap gap-2 hidden"></div>
      </div>

      <div class="grid md:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">People involved</label>
          <input type="text" name="people" class="input-field" placeholder="e.g. Mom, Sarah" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Place</label>
          <input type="text" name="places" class="input-field" placeholder="e.g. Grandma's kitchen" />
        </div>
      </div>

      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Photos & Documents</label>
        <input type="file" name="media" multiple accept="image/*,application/pdf" capture="environment" class="mt-2 block w-full text-sm text-slate-600
          file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold
          file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200" />
        <div id="media-preview" class="mt-3 grid grid-cols-3 gap-2"></div>
        <div id="media-hint" class="text-xs text-slate-500 mt-1">Stored locally on your device only.</div>

        <!-- Camera capture -->
        <div id="camera-section" class="mt-4 border border-slate-200 rounded-xl p-4 bg-slate-50 hidden">
          <div class="flex items-center justify-between mb-2">
            <button id="btn-camera-toggle" class="px-3 py-1.5 text-sm border border-slate-300 rounded-lg hover:bg-slate-200 flex items-center gap-1">
              📷 Start Camera
            </button>
            <span id="camera-status" class="text-xs text-slate-500"></span>
          </div>
          <div id="camera-preview-wrap" class="w-full max-w-md aspect-video bg-black rounded-lg overflow-hidden relative mb-2">
            <video id="camera-video" class="w-full h-full object-cover" playsinline></video>
            <canvas id="camera-canvas" class="absolute inset-0 w-full h-full hidden"></canvas>
          </div>
          <div id="camera-controls" class="flex justify-center gap-2 hidden">
            <button id="btn-capture-photo" class="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 flex items-center gap-1">
              📸 Capture Photo
            </button>
            <button id="btn-camera-switch" class="px-3 py-1.5 text-sm border border-slate-300 rounded-lg hover:bg-slate-200">
              🔄 Switch Camera
            </button>
            <button id="btn-camera-stop" class="px-3 py-1.5 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
              ⏹ Stop
            </button>
          </div>
        </div>
      </div>

      <div id="ai-actions" class="mt-4 pt-4 border-t border-slate-200 flex flex-wrap gap-3">
        <button type="button" id="btn-summarize" class="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">
          ✨ AI: Summarize
        </button>
        <button type="button" id="btn-suggest-tags" class="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">
          🏷️ AI: Suggest Tags
        </button>
        <button type="button" id="btn-suggest-mood" class="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50">
          🎭 AI: Suggest Mood
        </button>
        <span id="ai-status" class="ml-auto text-xs text-slate-500"></span>
      </div>

      <div class="flex justify-end gap-3 pt-4">
        <button type="button" onclick="appNavigate('/')" class="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
        <button type="submit" id="btn-save" class="btn-primary">Save Memory</button>
      </div>
    </form>
  `

  window.appNavigate = onNavigate

  const form = section.querySelector('#memory-form')
  const bodyInput = form.querySelector('textarea[name="body"]')
  const tagsInput = form.querySelector('input[name="tags"]')
  const moodSelect = form.querySelector('select[name="mood"]')
  const tagSuggestionsEl = section.querySelector('#tag-suggestions')
  const mediaPreview = section.querySelector('#media-preview')
  const mediaInput = form.querySelector('input[name="media"]')
  const aiStatus = section.querySelector('#ai-status')
  const saveBtn = section.querySelector('#btn-save')

  // Pre-fill from shared content (PWA share target via sessionStorage or URL params)
  const sharedTitle = sessionStorage.getItem('ls-shared-title') || ''
  const sharedText = sessionStorage.getItem('ls-shared-text') || ''
  sessionStorage.removeItem('ls-shared-title')
  sessionStorage.removeItem('ls-shared-text')

  const params = new URLSearchParams(window.location.search)
  const urlTitle = params.get('title')
  const urlBody = params.get('body')
  const finalTitle = sharedTitle || urlTitle || ''
  const finalBody = sharedText || urlBody || ''
  if (finalTitle || finalBody) {
    if (finalTitle) form.querySelector('input[name="title"]').value = finalTitle
    if (finalBody) bodyInput.value = finalBody
    // Clean the URL so the share params don't linger
    window.history.replaceState({}, '', window.location.pathname)
  }

  let selectedFiles = [] // File objects pending save
  let pendingSummary = '' // AI summary awaiting save (kept out of the body)
  const previewUrls = new Map() // File -> object URL for previews

  // ---------- Media preview ----------
  mediaInput.addEventListener('change', async (e) => {
    // Revoke URLs from any previous selection
    previewUrls.forEach(u => URL.revokeObjectURL(u))
    previewUrls.clear()
    selectedFiles = Array.from(e.target.files || [])
    mediaPreview.innerHTML = ''
    for (const file of selectedFiles) {
      const url = URL.createObjectURL(file)
      previewUrls.set(file, url)
      const isImage = file.type.startsWith('image/')
      const el = document.createElement('div')
      el.className = 'relative rounded overflow-hidden border border-slate-200 bg-slate-100'
      el.innerHTML = isImage
        ? `<img src="${url}" class="w-full h-20 object-cover" />`
        : `<div class="flex h-20 items-center justify-center text-xs text-slate-500">${escapeHtml(file.name)}</div>`
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'absolute top-1 right-1 bg-red-500 text-white rounded p-1 hover:bg-red-600'
      btn.innerHTML = '&times;'
      btn.onclick = () => {
        selectedFiles = selectedFiles.filter(f => f !== file)
        URL.revokeObjectURL(url)
        el.remove()
      }
      el.appendChild(btn)
      mediaPreview.appendChild(el)
    }
  })

  // ---------- Camera capture ----------
  const cameraSection = section.querySelector('#camera-section')
  const btnCameraToggle = section.querySelector('#btn-camera-toggle')
  const btnCameraStop = section.querySelector('#btn-camera-stop')
  const btnCameraCapture = section.querySelector('#btn-capture-photo')
  const btnCameraSwitch = section.querySelector('#btn-camera-switch')
  const cameraStatus = section.querySelector('#camera-status')
  const cameraVideo = section.querySelector('#camera-video')
  const cameraCanvas = section.querySelector('#camera-canvas')
  const cameraControls = section.querySelector('#camera-controls')

  let cameraStream = null
  let facingMode = 'environment' // 'environment' = back camera, 'user' = front

  function addCameraFile(blob, filename) {
    const file = new File([blob], filename, { type: 'image/jpeg' })
    selectedFiles.push(file)
    const url = URL.createObjectURL(file)
    previewUrls.set(file, url)
    const el = document.createElement('div')
    el.className = 'relative rounded overflow-hidden border border-slate-200 bg-slate-100'
    el.innerHTML = `<img src="${url}" class="w-full h-20 object-cover" />`
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'absolute top-1 right-1 bg-red-500 text-white rounded p-1 hover:bg-red-600'
    btn.innerHTML = '&times;'
    btn.onclick = () => {
      selectedFiles = selectedFiles.filter(f => f !== file)
      previewUrls.delete(file)
      URL.revokeObjectURL(url)
      el.remove()
    }
    el.appendChild(btn)
    mediaPreview.appendChild(el)
    cameraStatus.textContent = `Photo captured (${selectedFiles.length} total).`
  }

  async function startCamera() {
    try {
      cameraStatus.textContent = 'Requesting camera access…'
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }
      })
      cameraStream = stream
      cameraVideo.srcObject = stream
      await cameraVideo.play()

      cameraSection.classList.remove('hidden')
      btnCameraToggle.classList.add('hidden')
      btnCameraStop.classList.remove('hidden')
      cameraControls.classList.remove('hidden')
      cameraStatus.textContent = 'Camera ready. Tap capture to take a photo.'

      // Try to get actual facing mode applied
      const settings = stream.getVideoTracks()[0].getSettings()
      if (settings.facingMode) facingMode = settings.facingMode
    } catch (err) {
      cameraStatus.textContent = 'Camera unavailable: ' + err.message
      console.error(err)
    }
  }

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop())
      cameraStream = null
    }
    cameraVideo.srcObject = null
    cameraSection.classList.add('hidden')
    btnCameraToggle.classList.remove('hidden')
    btnCameraStop.classList.add('hidden')
    cameraControls.classList.add('hidden')
    cameraStatus.textContent = ''
  }

  btnCameraToggle.addEventListener('click', () => {
    if (cameraStream) {
      stopCamera()
      btnCameraToggle.textContent = '📷 Start Camera'
    } else {
      startCamera()
      btnCameraToggle.textContent = '📷 Stop Camera'
    }
  })

  btnCameraStop.addEventListener('click', () => {
    stopCamera()
    btnCameraToggle.textContent = '📷 Start Camera'
    btnCameraToggle.classList.remove('hidden')
  })

  btnCameraSwitch.addEventListener('click', () => {
    const wasStreaming = !!cameraStream
    stopCamera()
    facingMode = facingMode === 'environment' ? 'user' : 'environment'
    if (wasStreaming) {
      startCamera()
      btnCameraToggle.textContent = '📷 Stop Camera'
      btnCameraToggle.classList.add('hidden')
    }
  })

  btnCameraCapture.addEventListener('click', () => {
    if (!cameraStream) return
    const canvas = cameraCanvas
    canvas.width = cameraVideo.videoWidth || 640
    canvas.height = cameraVideo.videoHeight || 480
    const ctx = canvas.getContext('2d')
    ctx.drawImage(cameraVideo, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => {
      if (!blob) return
      const filename = `photo-${new Date().toISOString().slice(0, 16).replace(/[:-]/g, '')}.jpg`
      addCameraFile(blob, filename)
    }, 'image/jpeg', 0.9)
  })

  // ---------- AI: summarize ----------
  section.querySelector('#btn-summarize').addEventListener('click', async () => {
    const text = bodyInput.value.trim()
    if (!text) {
      aiStatus.textContent = 'Write something first.'
      return
    }
    aiStatus.textContent = 'Summarizing...'
    saveBtn.disabled = true
    try {
      const summary = await summarizeText(text)
      pendingSummary = summary
      aiStatus.innerHTML = `Summary ready: <span class="font-medium italic">${escapeHtml(summary)}</span> <button type="button" class="ml-2 text-xs underline text-red-600 hover:text-red-800" onclick="window.__clearCaptureSummary?.()">clear</button>`
      window.__clearCaptureSummary = () => {
        pendingSummary = ''
        aiStatus.textContent = 'Summary cleared.'
      }
    } catch (err) {
      aiStatus.textContent = 'Summarization unavailable (model may still be downloading).'
      console.error(err)
    } finally {
      saveBtn.disabled = false
    }
  })

  // ---------- AI: suggest tags ----------
  section.querySelector('#btn-suggest-tags').addEventListener('click', async () => {
    const text = bodyInput.value.trim()
    if (!text) {
      aiStatus.textContent = 'Write something first.'
      return
    }
    aiStatus.textContent = 'Suggesting tags...'
    try {
      const suggestions = await suggestTags(text, DEFAULT_TAGS, 5)
      tagSuggestionsEl.classList.remove('hidden')
      tagSuggestionsEl.innerHTML = suggestions.map(s =>
        `<button type="button" class="tag-chip text-xs px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full" data-tag="${escapeHtml(s.tag)}">
           #${escapeHtml(s.tag)} (${Math.round(s.score * 100)}%)
         </button>`
      ).join('')
      tagSuggestionsEl.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          const tag = btn.dataset.tag
          const existing = tagsInput.value.split(',').map(t => t.trim()).filter(Boolean)
          if (!existing.includes(tag)) {
            tagsInput.value = [...existing, tag].join(', ')
          }
        })
      })
      aiStatus.textContent = 'Tag suggestions ready.'
    } catch (err) {
      aiStatus.textContent = 'Tag suggestions unavailable.'
      console.error(err)
    }
  })

  // ---------- AI: suggest mood ----------
  section.querySelector('#btn-suggest-mood').addEventListener('click', async () => {
    const text = bodyInput.value.trim()
    if (!text) {
      aiStatus.textContent = 'Write something first.'
      return
    }
    aiStatus.textContent = 'Detecting mood...'
    try {
      const { label, score } = await detectSentiment(text)
      const mood = sentimentToMood(label)
      moodSelect.value = mood
      aiStatus.textContent = `Suggested mood: ${mood} (${Math.round(score * 100)}%)`
    } catch (err) {
      aiStatus.textContent = 'Mood detection unavailable.'
      console.error(err)
    }
  })

  // ---------- Save ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const formData = new FormData(form)

    const title = formData.get('title')
    if (!title || !title.trim()) {
      saveBtn.focus()
      const errEl = document.getElementById('title-error')
      if (errEl) errEl.textContent = 'Title is required.'
      return
    }

    const memory = {
      title: title.trim(),
      body: formData.get('body'),
      occurred_at: formData.get('occurred_at') || new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      mood: formData.get('mood'),
      tags: formData.get('tags').split(',').map(t => t.trim()).filter(Boolean),
      media: [],
      people: formData.get('people').split(',').map(t => t.trim()).filter(Boolean),
      places: formData.get('places').split(',').map(t => t.trim()).filter(Boolean),
      summary: pendingSummary,
      embedding: null
    }

    try {
      saveBtn.disabled = true
      saveBtn.textContent = 'Saving...'

      const id = await db.memories.add(memory)

      // Generate embedding for semantic search (best-effort, non-blocking)
      ;(async () => {
        try {
          const emb = await embedText(memory.body)
          await db.memories.update(id, { embedding: Array.from(emb) })
        } catch (e) { /* embedding optional */ }
      })()

      // Attach media files
      for (const file of selectedFiles) {
        await addMediaFile(id, file)
      }

      // Warn if storage is getting large
      const totalSize = await estimateMediaSize()
      if (totalSize > 100 * 1024 * 1024) { // 100MB
        aiStatus.textContent = 'Local storage is large (~100MB+). Consider exporting a backup.'
      }

      appNavigate('/timeline')
    } catch (err) {
      alert('Failed to save memory. ' + err.message)
    } finally {
      saveBtn.disabled = false
      saveBtn.textContent = 'Save Memory'
    }
  })

  section.cleanup = () => {
    stopCamera()
    previewUrls.forEach(u => URL.revokeObjectURL(u))
    previewUrls.clear()
    selectedFiles = []
  }

  return section
}

function escapeHtml(text) {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}
