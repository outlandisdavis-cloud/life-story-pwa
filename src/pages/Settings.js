import { db } from '../db.js'
import { estimateMediaSize } from '../storage.js'

export default async function Settings({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-2xl mx-auto p-6'

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">Settings</h1>
    </div>

    <!-- Appearance -->
    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm mb-6">
      <h2 class="text-lg font-semibold text-slate-900 mb-4">Appearance</h2>
      <div class="flex items-center justify-between gap-4">
        <div>
          <div class="font-medium text-slate-900">Dark mode</div>
          <div class="text-xs text-slate-500">Switch between light and dark themes.</div>
        </div>
        <label class="relative inline-flex items-center cursor-pointer">
          <input type="checkbox" id="toggle-dark" class="sr-only peer" />
          <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-slate-900"></div>
        </label>
      </div>
    </div>

    <!-- Install -->
    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm mb-6">
      <h2 class="text-lg font-semibold text-slate-900 mb-4">Install App</h2>
      <div class="flex items-center justify-between gap-4">
        <div>
          <div class="font-medium text-slate-900">Install Life Story</div>
          <div class="text-xs text-slate-500">Add to your home screen for offline use.</div>
        </div>
        <button id="btn-install-app" class="btn-primary text-sm">Install</button>
      </div>
      <p id="install-hint" class="text-xs text-slate-500 mt-3 hidden">Already installed or install via your browser's menu.</p>
    </div>
  `
  section.insertAdjacentHTML('beforeend', `
    <!-- Data & Storage -->
    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm mb-6">
      <h2 class="text-lg font-semibold text-slate-900 mb-4">Data & Storage</h2>
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <div class="font-medium text-slate-900">Local storage used</div>
            <div class="text-xs text-slate-500" id="storage-size">Calculating…</div>
          </div>
          <button id="btn-export-json" class="text-xs border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50 text-slate-600">Export JSON</button>
        </div>
        <div class="flex items-center justify-between">
          <div>
            <div class="font-medium text-slate-900">Import from backup</div>
            <div class="text-xs text-slate-500">Replace all data with a previously exported JSON file.</div>
          </div>
          <label class="cursor-pointer">
            <input type="file" id="file-import-json" accept=".json" class="sr-only" />
            <button class="text-xs border border-slate-300 px-3 py-1.5 rounded hover:bg-slate-50 text-slate-600">Choose file…</button>
          </label>
        </div>
        <div id="import-status" class="text-xs mt-2"></div>
        <div class="border-t border-slate-100 pt-4">
          <button id="btn-clear-all" class="text-xs text-red-600 hover:text-red-800 underline font-medium">Clear all data (reset app)</button>
        </div>
      </div>
    </div>

    <!-- About -->
    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <h2 class="text-lg font-semibold text-slate-900 mb-4">About</h2>
      <div class="space-y-3">
        <div class="flex justify-between items-start">
          <span class="text-sm text-slate-600">Version</span>
          <span class="text-sm text-slate-900">0.1.0</span>
        </div>
        <div class="flex justify-between items-start">
          <span class="text-sm text-slate-600">Local AI</span>
          <span class="text-sm text-slate-900">On-device (Transformers.js)</span>
        </div>
        <div class="flex justify-between items-start">
          <span class="text-sm text-slate-600">Map tiles</span>
          <span class="text-sm text-slate-900">OpenStreetMap</span>
        </div>
        <div class="flex justify-between items-start">
          <span class="text-sm text-slate-600">Privacy</span>
          <span class="text-sm text-slate-900 text-right">Stories stay local; map lookups share place names.</span>
        </div>
      </div>
    </div>
  `)

  window.appNavigate = onNavigate

  // ---------- Dark mode ----------
  const darkToggle = section.querySelector('#toggle-dark')
  const isDark = document.documentElement.classList.contains('dark')
  darkToggle.checked = isDark

  darkToggle.addEventListener('change', () => {
    const themeButton = document.getElementById('theme-toggle')
    if (darkToggle.checked) {
      document.documentElement.classList.add('dark')
      localStorage.setItem('ls-theme', 'dark')
      if (themeButton) themeButton.textContent = '☀️'
    } else {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('ls-theme', 'light')
      if (themeButton) themeButton.textContent = '🌙'
    }
  })

  // ---------- Install ----------
  const btnInstallApp = section.querySelector('#btn-install-app')
  const installHint = section.querySelector('#install-hint')

  function updateInstallUI() {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      btnInstallApp.classList.add('hidden')
      installHint.classList.remove('hidden')
      installHint.textContent = 'Life Story is already installed.'
      return
    }
    if (window.deferredInstallPrompt) {
      btnInstallApp.classList.remove('hidden')
      btnInstallApp.textContent = 'Install'
      installHint.classList.add('hidden')
    } else {
      btnInstallApp.classList.add('hidden')
      installHint.classList.remove('hidden')
      installHint.textContent = 'Install via your browser&rsquo;s menu.'
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    window.deferredInstallPrompt = e
    updateInstallUI()
  })

  window.addEventListener('appinstalled', () => {
    window.deferredInstallPrompt = null
    updateInstallUI()
  })

  btnInstallApp.addEventListener('click', async () => {
    if (!window.deferredInstallPrompt) return
    window.deferredInstallPrompt.prompt()
    const { outcome } = await window.deferredInstallPrompt.userChoice
    if (outcome === 'accepted') {
      updateInstallUI()
    }
    window.deferredInstallPrompt = null
  })

  updateInstallUI()

  // ---------- Storage ----------
  const storageSizeEl = section.querySelector('#storage-size')
  try {
    const bytes = await estimateMediaSize()
    const mb = (bytes / (1024 * 1024)).toFixed(2)
    storageSizeEl.textContent = `${mb} MB`
  } catch (e) {
    storageSizeEl.textContent = 'Unknown'
  }

  // ---------- Export JSON ----------
  section.querySelector('#btn-export-json').addEventListener('click', async () => {
    const btn = section.querySelector('#btn-export-json')
    const orig = btn.textContent
    btn.textContent = 'Exporting…'
    btn.disabled = true
    try {
      const { exportJSON } = await import('../utils/export.js')
      await exportJSON()
    } finally {
      btn.textContent = orig
      btn.disabled = false
    }
  })

  // ---------- Import JSON ----------
  const fileInput = section.querySelector('#file-import-json')
  const importStatus = section.querySelector('#import-status')
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!confirm('WARNING: Importing will REPLACE all memories and data on this device. Continue?')) return
    const label = e.target.closest('label')
    const btn = label.querySelector('button')
    const orig = btn.textContent
    btn.textContent = 'Importing…'
    btn.disabled = true
    importStatus.textContent = ''
    try {
      const { importJSON } = await import('../utils/export.js')
      const stats = await importJSON(file, { replaceAll: true })
      importStatus.textContent = `Imported: ${stats.memories} memories, ${stats.media} attachments.`
      importStatus.className = 'text-xs mt-2 text-green-600'
    } catch (err) {
      importStatus.textContent = `Import failed: ${err.message}`
      importStatus.className = 'text-xs mt-2 text-red-600'
    } finally {
      btn.textContent = orig
      btn.disabled = false
      fileInput.value = ''
    }
  })

  // ---------- Clear all ----------
  section.querySelector('#btn-clear-all').addEventListener('click', async () => {
    if (!confirm('This will permanently delete ALL memories, people, places, chapters, and media. This cannot be undone.')) return
    const confirmText = prompt('Type DELETE to confirm permanent erasure of all data:')
    if (confirmText !== 'DELETE') return
    try {
      await db.memories.clear()
      await db.people.clear()
      await db.places.clear()
      await db.themes.clear()
      await db.memory_links.clear()
      await db.media.clear()
      await db.place_coords.clear()
      alert('All data cleared.')
      onNavigate('/')
    } catch (err) {
      alert('Failed to clear data: ' + err.message)
    }
  })

  return section
}