import { db, getPlaceMemories, getPlaceCoord, setPlaceCoord } from '../db.js'
import { toUrl } from '../paths.js'

export default async function PlaceDetail({ onNavigate, placeId }) {
  const section = document.createElement('section')
  section.className = 'max-w-2xl mx-auto p-6'

  let place = await db.places.get(placeId)
  if (!place) {
    section.innerHTML = '<p class="text-red-500 text-center py-10">Place not found.</p>'
    return section
  }

  const memories = await getPlaceMemories(place.id)
  const cachedCoord = await getPlaceCoord(place.name)
  const coord = cachedCoord || (
    Number.isFinite(place.lat) && Number.isFinite(place.lng) &&
    place.lat >= -90 && place.lat <= 90 && place.lng >= -180 && place.lng <= 180
      ? { lat: place.lat, lng: place.lng }
      : null
  )
  if (!cachedCoord && coord) {
    await setPlaceCoord(place.name, coord.lat, coord.lng)
  }

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/places')" class="text-slate-500 hover:text-slate-900">&larr; Back to Places</button>
      <h1 class="text-2xl font-bold text-slate-900" id="place-name">${escapeHtml(place.name)}</h1>
    </div>

    <div class="mb-6 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <h3 class="font-semibold text-slate-900 mb-3">Details</h3>
      <div class="space-y-3">
        <div class="flex gap-4">
          <span class="text-slate-500">Coordinates:</span>
          <span id="place-coord" class="text-slate-900">
            ${coord ? `${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}` : '— not mapped —'}
          </span>
        </div>
        <div class="flex gap-4">
          <span class="text-slate-500">Notes:</span>
          <span id="place-notes" class="text-slate-900 whitespace-pre-wrap">${escapeHtml(place.notes || '—')}</span>
        </div>
      </div>
      <div class="mt-4 flex justify-end gap-2">
        ${coord
          ? `<a href="${toUrl(`/map?place=${place.id}`)}" class="text-xs text-slate-600 hover:text-slate-900 underline">View on map →</a>`
          : `<button id="btn-map-this" class="text-xs text-slate-600 hover:text-slate-900 underline">Map this place</button>`}
        <button id="btn-edit-place" class="text-xs text-slate-600 hover:text-slate-900 underline ml-auto">Edit details</button>
      </div>
    </div>

    <div class="mb-6">
      <h3 class="font-semibold text-slate-900 mb-3 flex justify-between items-center">
        <span>Memories at ${escapeHtml(place.name)}</span>
        <span class="text-xs text-slate-500">${memories.length}</span>
      </h3>
      <div id="place-memories" class="space-y-4">
        ${memories.length === 0
          ? '<p class="text-slate-500 italic text-center py-8">No memories at this place yet.</p>'
          : memories.map(m => `
            <div class="memory-card border-l-4 border-l-slate-400">
              <div class="flex justify-between items-start mb-2">
                <h3 class="font-semibold text-slate-900">${escapeHtml(m.title || '(untitled)')}</h3>
                <span class="text-xs font-medium text-slate-900 bg-slate-100 px-2 py-0.5 rounded">${new Date(m.occurred_at).toLocaleDateString()}</span>
              </div>
              <p class="text-slate-600 text-sm mb-3 line-clamp-2">${escapeHtml(m.body || '')}</p>
              <div class="flex justify-end">
                <button onclick="appNavigate('/memory/${m.id}')" class="text-xs text-slate-600 hover:text-slate-900 underline">Open</button>
              </div>
            </div>
          `).join('')
      }
      <div id="place-edit" class="hidden mt-6 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Name</label>
          <input type="text" id="edit-place-name" class="input-field" value="${escapeHtml(place.name)}" />
        </div>
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">Latitude</label>
            <input type="number" id="edit-place-lat" step="any" class="input-field" value="${escapeHtml(place.lat != null ? place.lat : '')}" placeholder="e.g. 40.7128" />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">Longitude</label>
            <input type="number" id="edit-place-lng" step="any" class="input-field" value="${escapeHtml(place.lng != null ? place.lng : '')}" placeholder="e.g. -74.0060" />
          </div>
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Notes</label>
          <textarea id="edit-place-notes" rows="3" class="input-field">${escapeHtml(place.notes || '')}</textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3">
          <button id="btn-cancel-place-edit" class="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-sm">Cancel</button>
          <button id="btn-save-place-edit" class="btn-primary text-sm">Save</button>
        </div>
      </div>
    `
  window.appNavigate = onNavigate

  section.querySelector('#btn-edit-place').addEventListener('click', () => {
    document.getElementById('place-edit').classList.remove('hidden')
  })
  section.querySelector('#btn-map-this')?.addEventListener('click', async (event) => {
    const button = event.currentTarget
    button.disabled = true
    button.textContent = 'Finding place…'
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 10000)
      let response
      try {
        response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(place.name)}&limit=1`,
          { signal: controller.signal, headers: { 'Accept-Language': 'en' } }
        )
      } finally {
        clearTimeout(timeout)
      }
      if (!response.ok) throw new Error('The map service could not find this place.')
      const [match] = await response.json()
      const lat = Number(match?.lat)
      const lng = Number(match?.lon)
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new Error('No valid map coordinates were found for this place.')
      }
      await setPlaceCoord(place.name, lat, lng)
      document.getElementById('place-coord').textContent = `${lat.toFixed(4)}, ${lng.toFixed(4)}`
      const link = document.createElement('a')
      link.href = toUrl(`/map?place=${place.id}`)
      link.className = 'text-xs text-slate-600 hover:text-slate-900 underline'
      link.textContent = 'View on map →'
      button.replaceWith(link)
    } catch (err) {
      alert(err.message)
      button.disabled = false
      button.textContent = 'Map this place'
    }
  })
  section.querySelector('#btn-cancel-place-edit').addEventListener('click', () => {
    document.getElementById('place-edit').classList.add('hidden')
  })
  section.querySelector('#btn-save-place-edit').addEventListener('click', async () => {
    const name = document.getElementById('edit-place-name').value.trim()
    if (!name) return alert('Name is required.')
    const latRaw = document.getElementById('edit-place-lat').value
    const lngRaw = document.getElementById('edit-place-lng').value
    if ((latRaw === '') !== (lngRaw === '')) {
      return alert('Enter both latitude and longitude, or leave both blank.')
    }
    const lat = latRaw === '' ? null : parseFloat(latRaw)
    const lng = lngRaw === '' ? null : parseFloat(lngRaw)
    if ((latRaw !== '' && !Number.isFinite(lat)) || (lngRaw !== '' && !Number.isFinite(lng)) ||
        (lat != null && (lat < -90 || lat > 90)) || (lng != null && (lng < -180 || lng > 180))) {
      return alert('Invalid coordinates.')
    }
    const updated = { name, lat, lng, notes: document.getElementById('edit-place-notes').value.trim() }
    try {
      await db.places.update(placeId, updated)
      // Re-cache coords if provided
      if (lat != null && lng != null) await setPlaceCoord(name, lat, lng)
      place = await db.places.get(placeId)
      document.getElementById('place-name').textContent = place.name
      document.getElementById('place-coord').textContent = (updated.lat != null && updated.lng != null)
        ? `${updated.lat.toFixed(4)}, ${updated.lng.toFixed(4)}`
        : '— not mapped —'
      document.getElementById('place-notes').textContent = updated.notes || '—'
      const btnMap = section.querySelector('#btn-map-this')
      if (btnMap) btnMap.remove()
      document.getElementById('place-edit').classList.add('hidden')
    } catch (err) {
      alert('Failed to save. ' + err.message)
    }
  })

  return section
}

function escapeHtml(text) {
  if (text == null) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

