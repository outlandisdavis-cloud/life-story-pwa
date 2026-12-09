import { db, getAllPlaces, getPlaceMemories } from '../db.js'

export default async function Places({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">Places</h1>
    </div>

    <div class="flex justify-between items-center mb-6">
      <span class="text-sm font-medium text-slate-700">Places in your memories</span>
      <button id="btn-new-place" class="btn-primary">+ Add place</button>
    </div>

    <div id="place-list" class="space-y-3">Loading...</div>
  `

  window.appNavigate = onNavigate

  const list = section.querySelector('#place-list')

  async function render() {
    const places = await getAllPlaces()
    const enriched = await Promise.all(places.map(async (p) => {
      const mems = await getPlaceMemories(p.id)
      return { ...p, memoryCount: mems.length }
    }))

    if (enriched.length === 0) {
      list.innerHTML = '<p class="text-slate-500 italic text-center py-10">No places yet. Add places when capturing memories, or create one here.</p>'
      return
    }

    list.innerHTML = enriched.map(p => `
      <div class="place-row bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer flex justify-between items-center group" onclick="appNavigate('/place/${p.id}')">
        <div>
          <div class="flex items-center gap-3">
            <span class="font-semibold text-slate-900">${escapeHtml(p.name)}</span>
            ${(p.lat != null && p.lng != null) ? `<span class="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded">📍 mapped</span>` : `<span class="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">unmapped</span>`}
          </div>
          <div class="text-xs text-slate-500 mt-1">${p.memoryCount} memory${p.memoryCount !== 1 ? 's' : ''}</div>
        </div>
        <span class="text-slate-300 group-hover:text-slate-500">&rsaquo;</span>
      </div>
    `).join('')
  }

  section.querySelector('#btn-new-place').addEventListener('click', async () => {
    const name = prompt("Place's name:")
    if (!name) return
    await db.places.add({ name, lat: null, lng: null, notes: '' })
    render()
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
