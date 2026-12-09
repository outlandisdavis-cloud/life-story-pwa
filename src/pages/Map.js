import { db, getPlaceCoord, setPlaceCoord } from '../db.js'
import { loadLeaflet } from '../utils/leaflet.js'

export default async function Map({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-5xl mx-auto p-4'
  section.innerHTML = `
    <div class="flex items-center gap-3 mb-4">
      <button onclick="appNavigate('/timeline')" class="text-slate-500 hover:text-slate-900">&larr; Back to Timeline</button>
      <h1 class="text-2xl font-bold text-slate-900">Map</h1>
      <button id="btn-map-fullscreen" class="text-slate-500 hover:text-slate-900" title="Fullscreen">⛶</button>
    </div>

    <div class="mb-4 text-sm text-slate-600">
      Memories with a place are shown as markers. Click a marker to open the memory.
    </div>

    <div id="map-wrap" class="relative w-full h-[600px] rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div id="map" class="w-full h-full"></div>
      <div id="map-empty" class="absolute inset-0 flex flex-col items-center justify-center text-slate-500 bg-slate-50/50 hidden">
        <p class="text-sm">No mapped memories yet</p>
        <p class="text-xs mt-1">Add a place when capturing a memory to see it here.</p>
      </div>
    </div>

    <div id="map-list" class="mt-6 space-y-3">
      <h2 class="text-lg font-semibold text-slate-900 mb-3">Memories and Mapped Places</h2>
      <div id="map-memory-list" class="space-y-2">Loading...</div>
    </div>
  `

  window.appNavigate = onNavigate

  let map = null
  let leaflet = null
  let markers = {}
  const memoryList = section.querySelector('#map-memory-list')
  const mapEmpty = section.querySelector('#map-empty')
  const mapWrap = section.querySelector('#map-wrap')
  const btnFullscreen = section.querySelector('#btn-map-fullscreen')
  let isFullscreen = false

  async function render() {
    try {
      leaflet = await loadLeaflet()
    } catch (e) {
      section.innerHTML = `
        <div class="text-center py-10">
          <h2 class="text-xl font-bold text-slate-900 mb-2">Map Unavailable</h2>
          <p class="text-slate-600">Could not load Leaflet mapping library. Check your internet connection.</p>
          <button onclick="appNavigate('/timeline')" class="btn-primary mt-4">Back to Timeline</button>
        </div>
      `
      window.appNavigate = onNavigate
      return
    }

    // Fetch memories that have places
    const all = await db.memories.orderBy('occurred_at').reverse().toArray()
    const withPlaces = all.filter(m => m.places && m.places.length > 0)
    const savedPlaces = await db.places.toArray()
    for (const place of savedPlaces) {
      if (Number.isFinite(place.lat) && Number.isFinite(place.lng) &&
          place.lat >= -90 && place.lat <= 90 && place.lng >= -180 && place.lng <= 180) {
        await setPlaceCoord(place.name, place.lat, place.lng)
      }
    }

    // Build a simple geocoding lookup: place name -> lat/lng
    const placeCoords = await resolvePlaceCoords(withPlaces)
    const mappedPlaces = []
    for (const place of savedPlaces) {
      const coord = await getPlaceCoord(place.name)
      if (coord) mappedPlaces.push({ place, coord })
    }
    const requestedPlaceId = Number(new URLSearchParams(window.location.search).get('place'))
    const requestedPlace = mappedPlaces.find(({ place }) => place.id === requestedPlaceId)

    // Initialize map (always, even with no memories — shows an empty map)
    const center = (() => {
      if (requestedPlace) return [requestedPlace.coord.lat, requestedPlace.coord.lng]
      if (withPlaces.length > 0) {
        const firstKey = withPlaces[0].places[0].toLowerCase().trim()
        const c = placeCoords[firstKey]
        if (c) return [c.lat, c.lng]
      }
      if (mappedPlaces.length) return [mappedPlaces[0].coord.lat, mappedPlaces[0].coord.lng]
      return [20, 0]
    })()

    map = leaflet.map('map', { scrollWheelZoom: false }).setView(center, requestedPlace ? 13 : 2)

    leaflet.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(map)

    // Ensure the map renders correctly in its container
    setTimeout(() => map.invalidateSize(), 50)

    const markersGroup = leaflet.layerGroup().addTo(map)
    const bounds = []

    if (withPlaces.length === 0 && mappedPlaces.length === 0) {
      mapEmpty.classList.remove('hidden')
      memoryList.innerHTML = '<p class="text-slate-500 italic">No memories with places yet. Add a place when capturing a memory.</p>'
    } else {
      mapEmpty.classList.add('hidden')

      for (const m of withPlaces) {
        for (const place of m.places) {
          const key = place.toLowerCase().trim()
          const coord = placeCoords[key]
          if (!coord) continue
          const marker = leaflet.marker([coord.lat, coord.lng])
            .bindPopup(`<strong>${escapeHtml(m.title || '(untitled)')}</strong><br>${escapeHtml((m.body || '').slice(0, 120))}...`)
            .on('click', () => appNavigate(`/memory/${m.id}`))
          markersGroup.addLayer(marker)
          bounds.push([coord.lat, coord.lng])
          markers[`${m.id}-${place}`] = marker
        }
      }

      const memoryPlaceNames = new Set(withPlaces.flatMap(m => (m.places || []).map(p => p.toLowerCase().trim())))
      for (const { place, coord } of mappedPlaces) {
        if (memoryPlaceNames.has(place.name.toLowerCase().trim())) continue
        leaflet.marker([coord.lat, coord.lng])
          .bindPopup(`<strong>${escapeHtml(place.name)}</strong>`)
          .on('click', () => appNavigate(`/place/${place.id}`))
          .addTo(markersGroup)
        bounds.push([coord.lat, coord.lng])
      }
      mapEmpty.classList.toggle('hidden', bounds.length > 0)
      if (!requestedPlace && bounds.length > 1) {
        map.fitBounds(bounds)
      } else if (!requestedPlace && bounds.length === 1) {
        map.setView(bounds[0], 13)
      }

      // Render list
      memoryList.innerHTML = withPlaces.length ? withPlaces.map(m => `
        <div class="p-3 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50" onclick="appNavigate('/memory/${m.id}')">
          <div class="font-medium text-slate-900">${escapeHtml(m.title || '(untitled)')}</div>
          <div class="text-sm text-slate-500">${new Date(m.occurred_at).toLocaleDateString()}</div>
          <div class="text-xs text-slate-500 mt-1">${(m.places || []).map(p => escapeHtml(p)).join(', ')}</div>
        </div>
      `).join('') : mappedPlaces.map(({ place, coord }) => `
        <div class="p-3 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50" onclick="appNavigate('/place/${place.id}')">
          <div class="font-medium text-slate-900">${escapeHtml(place.name)}</div>
          <div class="text-sm text-slate-500">${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}</div>
        </div>
      `).join('')
    }

    // Fullscreen toggle
    btnFullscreen.addEventListener('click', () => {
      if (!isFullscreen) {
        mapWrap.classList.add('fixed', 'inset-0', 'z-50', 'bg-white', 'w-full', 'h-full', 'rounded-none', 'border-none', 'shadow-2xl')
        mapWrap.classList.remove('h-[600px]', 'rounded-xl', 'border', 'border-slate-200', 'shadow-sm')
        document.body.style.overflow = 'hidden'
        isFullscreen = true
        btnFullscreen.textContent = '✕'
        btnFullscreen.title = 'Exit fullscreen'
        setTimeout(() => map.invalidateSize(), 100)
      } else {
        mapWrap.classList.remove('fixed', 'inset-0', 'z-50', 'bg-white', 'w-full', 'h-full', 'rounded-none', 'border-none', 'shadow-2xl')
        mapWrap.classList.add('h-[600px]', 'rounded-xl', 'border', 'border-slate-200', 'shadow-sm')
        document.body.style.overflow = ''
        isFullscreen = false
        btnFullscreen.textContent = '⛶'
        btnFullscreen.title = 'Fullscreen'
        setTimeout(() => map.invalidateSize(), 100)
      }
    })
  }

  // ---- Geocoding helpers ----

  // Built-in coordinates for common places (fallback when Nominatim is unavailable)
  const KNOWN_PLACES = {
    // Cities
    'new york': { lat: 40.7128, lng: -74.0060 },
    'london': { lat: 51.5074, lng: -0.1278 },
    'paris': { lat: 48.8566, lng: 2.3522 },
    'tokyo': { lat: 35.6762, lng: 139.6503 },
    'sydney': { lat: -33.8688, lng: 151.2093 },
    'berlin': { lat: 52.5200, lng: 13.4050 },
    'rome': { lat: 41.9028, lng: 12.4964 },
    'madrid': { lat: 40.4168, lng: -3.7038 },
    'amsterdam': { lat: 52.3676, lng: 4.9041 },
    'venice': { lat: 45.4408, lng: 12.3155 },
    'florence': { lat: 43.7696, lng: 11.2558 },
    'prague': { lat: 50.0755, lng: 14.4378 },
    'vienna': { lat: 48.2082, lng: 16.3738 },
    'budapest': { lat: 47.4979, lng: 19.0402 },
    'istanbul': { lat: 41.0082, lng: 28.9784 },
    'cairo': { lat: 30.0444, lng: 31.2357 },
    'marrakech': { lat: 31.6295, lng: -7.9811 },
    'cape town': { lat: -33.9249, lng: 18.4241 },
    'nairobi': { lat: -1.2921, lng: 36.8219 },
    'mumbai': { lat: 19.0760, lng: 72.8777 },
    'bangkok': { lat: 13.7563, lng: 100.5018 },
    'singapore': { lat: 1.3521, lng: 103.8198 },
    'melbourne': { lat: -37.8136, lng: 144.9631 },
    'auckland': { lat: -36.8485, lng: 174.7633 },
    'rio de janeiro': { lat: -22.9068, lng: -43.1729 },
    'buenos aires': { lat: -34.6037, lng: -58.3816 },
    'mexico city': { lat: 19.4326, lng: -99.1332 },
    'toronto': { lat: 43.6532, lng: -79.3832 },
    'vancouver': { lat: 49.2827, lng: -123.1207 },
    'san francisco': { lat: 37.7749, lng: -122.4194 },
    'los angeles': { lat: 34.0522, lng: -118.2437 },
    'chicago': { lat: 41.8781, lng: -87.6298 },
    'seattle': { lat: 47.6062, lng: -122.3321 },
    'miami': { lat: 25.7617, lng: -80.1918 },
    'dubai': { lat: 25.2048, lng: 55.2708 },
    'jerusalem': { lat: 31.7683, lng: 35.2137 },
    'rome': { lat: 41.9028, lng: 12.4964 },
    'athens': { lat: 37.9838, lng: 23.7275 },
    'cairo': { lat: 30.0444, lng: 31.2357 },
    'moscow': { lat: 55.7558, lng: 37.6173 },
    'beijing': { lat: 39.9042, lng: 116.4074 },
    'shanghai': { lat: 31.2304, lng: 121.4737 },
    'seoul': { lat: 37.5665, lng: 126.9780 },
    'hong kong': { lat: 22.3193, lng: 114.1694 },
    'sydney opera house': { lat: -33.8568, lng: 151.2153 },
    'grand canyon': { lat: 36.0544, lng: -112.1401 },
    'machu picchu': { lat: -13.1631, lng: -72.5450 },
    'great wall of china': { lat: 40.4319, lng: 116.5704 },
    'eiffel tower': { lat: 48.8584, lng: 2.2945 },
    'statue of liberty': { lat: 40.6892, lng: -74.0445 },
    'taj mahal': { lat: 27.1751, lng: 78.0421 },
    'pyramids of giza': { lat: 29.9792, lng: 31.1342 },
    'colosseum': { lat: 41.8902, lng: 12.4922 },
    'sagrada familia': { lat: 41.4036, lng: 2.1744 },
    'mount fuji': { lat: 35.3606, lng: 138.7274 },
    'great barrier reef': { lat: -18.2871, lng: 147.6992 },
    'uluru': { lat: -25.3444, lng: 131.0369 },
    'niagara falls': { lat: 43.0828, lng: -79.0742 },
    'yellowstone': { lat: 44.6000, lng: -110.5000 },
    'banff': { lat: 51.1784, lng: -115.5719 },
    'queenstown': { lat: -45.0312, lng: 168.6626 },
    'iceland': { lat: 64.9631, lng: -19.0208 },
    'greenland': { lat: 71.7069, lng: -42.6000 },
    'antartica': { lat: -75.2500, lng: -75.0000 },
    'himalayas': { lat: 27.9881, lng: 86.9250 },
    'alps': { lat: 46.5, lng: 8.0 },
    'andes': { lat: -36.0, lng: -70.0 },
    'rockies': { lat: 42.0, lng: -108.0 },
    'sahara': { lat: 23.0, lng: 11.0 },
    'amazon rainforest': { lat: -3.0, lng: -60.0 },
    'congo basin': { lat: 0.0, lng: 20.0 },
    'serengeti': { lat: -2.3333, lng: 34.8333 },
    'great rift valley': { lat: -1.0, lng: 35.0 },
    'dead sea': { lat: 31.5, lng: 35.5 },
    'lake victoria': { lat: -1.0, lng: 33.0 },
    'lake baikal': { lat: 53.5, lng: 108.0 },
    'nile river': { lat: 26.0, lng: 32.0 },
    'amazon river': { lat: -3.0, lng: -60.0 },
    'yangtze river': { lat: 30.0, lng: 115.0 },
    'mississippi river': { lat: 35.0, lng: -90.0 },
    'danube river': { lat: 45.0, lng: 25.0 },
    'rhine river': { lat: 51.0, lng: 7.0 },
    'thames river': { lat: 51.5, lng: -0.1 },
    'seine river': { lat: 48.8, lng: 2.3 },
    'tiber river': { lat: 41.9, lng: 12.5 },
    'ganges river': { lat: 25.0, lng: 85.0 },
    'mekong river': { lat: 15.0, lng: 105.0 },
    'congo river': { lat: -4.0, lng: 15.0 },
    'niger river': { lat: 10.0, lng: 5.0 },
    'zambezi river': { lat: -18.0, lng: 33.0 },
    'orange river': { lat: -28.0, lng: 20.0 },
    'lure river': { lat: 48.0, lng: 6.0 },
    'moselle river': { lat: 49.0, lng: 6.5 },
    'main river': { lat: 50.0, lng: 9.0 },
    'neckar river': { lat: 49.0, lng: 9.0 },
    'saale river': { lat: 51.0, lng: 12.0 },
    'elk river': { lat: 45.0, lng: -93.0 },
    'colorado river': { lat: 36.0, lng: -114.0 },
    'hudson river': { lat: 41.0, lng: -74.0 },
    'potomac river': { lat: 38.0, lng: -77.0 },
    'savannah river': { lat: 32.0, lng: -81.0 },
    'st lawrence river': { lat: 45.0, lng: -75.0 },
    'fraser river': { lat: 49.0, lng: -123.0 },
    'columbia river': { lat: 46.0, lng: -123.0 },
    'sacramento river': { lat: 38.0, lng: -122.0 },
    'san joaquin river': { lat: 37.0, lng: -121.0 },
    'willamette river': { lat: 45.0, lng: -123.0 },
    'snake river': { lat: 43.0, lng: -116.0 },
    'platte river': { lat: 41.0, lng: -100.0 },
    'arkansas river': { lat: 37.0, lng: -100.0 },
    'red river': { lat: 33.0, lng: -96.0 },
    'rio grande': { lat: 26.0, lng: -99.0 },
    'okavango river': { lat: -19.0, lng: 22.0 },
    'limpopo river': { lat: -25.0, lng: 32.0 },
    'volta river': { lat: 6.0, lng: 0.0 },
    'senegal river': { lat: 16.0, lng: -16.0 },
    'gambia river': { lat: 13.0, lng: -16.0 },
    'guinea highlands': { lat: 10.0, lng: -10.0 },
    'fouta djallon': { lat: 10.5, lng: -12.5 },
    'adamawa plateau': { lat: 7.0, lng: 13.0 },
    'cameroon highlands': { lat: 6.0, lng: 10.0 },
    'ethiopian highlands': { lat: 10.0, lng: 39.0 },
    'east african rift': { lat: -5.0, lng: 35.0 },
    'drakensberg': { lat: -29.0, lng: 29.0 },
    'cape folds': { lat: -33.0, lng: 20.0 },
    'kalahari': { lat: -23.0, lng: 22.0 },
    'namib': { lat: -23.0, lng: 15.0 },
    'libyan desert': { lat: 26.0, lng: 28.0 },
    'nubian desert': { lat: 22.0, lng: 32.0 },
    'arabian desert': { lat: 23.0, lng: 46.0 },
    'syrian desert': { lat: 32.0, lng: 39.0 },
    'negev': { lat: 30.5, lng: 35.0 },
    'judean desert': { lat: 31.5, lng: 35.5 },
    'galilee': { lat: 32.8, lng: 35.5 },
    'golan heights': { lat: 33.0, lng: 35.8 },
    'west bank': { lat: 32.0, lng: 35.2 },
    'gaza strip': { lat: 31.5, lng: 34.4 },
    'sinai peninsula': { lat: 30.0, lng: 33.5 },
    'levante': { lat: 34.0, lng: 36.0 },
    'anatolia': { lat: 39.0, lng: 34.0 },
    'mesopotamia': { lat: 33.0, lng: 44.0 },
    'persian gulf': { lat: 26.0, lng: 51.0 },
    'red sea': { lat: 22.0, lng: 38.0 },
    'mediterranean sea': { lat: 35.0, lng: 18.0 },
    'black sea': { lat: 43.0, lng: 35.0 },
    'caspian sea': { lat: 40.0, lng: 50.0 },
    'arabian sea': { lat: 15.0, lng: 65.0 },
    'bay of bengal': { lat: 18.0, lng: 88.0 },
    'indian ocean': { lat: -20.0, lng: 80.0 },
    'atlantic ocean': { lat: 15.0, lng: -35.0 },
    'pacific ocean': { lat: 0.0, lng: -160.0 },
    'arctic ocean': { lat: 80.0, lng: 0.0 },
    'southern ocean': { lat: -60.0, lng: 0.0 },
    'caribbean sea': { lat: 15.0, lng: -70.0 },
    'gulf of mexico': { lat: 25.0, lng: -90.0 },
    'hudson bay': { lat: 60.0, lng: -85.0 },
    'bering sea': { lat: 56.0, lng: -170.0 },
    'sea of okhotsk': { lat: 52.0, lng: 150.0 },
    'east china sea': { lat: 30.0, lng: 125.0 },
    'south china sea': { lat: 15.0, lng: 115.0 },
    'java sea': { lat: -5.0, lng: 110.0 },
    'coral sea': { lat: -15.0, lng: 155.0 },
    'tasman sea': { lat: -40.0, lng: 160.0 },
    'philippine sea': { lat: 20.0, lng: 130.0 },
    'yellow sea': { lat: 35.0, lng: 124.0 },
    'sea of japan': { lat: 40.0, lng: 135.0 },
    'andaman sea': { lat: 10.0, lng: 95.0 },
    'gulf of thailand': { lat: 10.0, lng: 102.0 },
    'gulf of oman': { lat: 25.0, lng: 58.0 },
    'gulf of aden': { lat: 12.0, lng: 45.0 },
    'gulf of aqaba': { lat: 29.0, lng: 35.0 },
    'gulf of suez': { lat: 29.0, lng: 33.0 },
    'gulf of gabes': { lat: 34.0, lng: 11.0 },
    'gulf of sidra': { lat: 31.0, lng: 18.0 },
    'alboran sea': { lat: 36.0, lng: -4.0 },
    'balearic sea': { lat: 40.0, lng: 3.0 },
    'ligurian sea': { lat: 43.5, lng: 8.5 },
    'tyrrhenian sea': { lat: 41.0, lng: 12.5 },
    'adriatic sea': { lat: 43.0, lng: 15.0 },
    'ionian sea': { lat: 37.5, lng: 19.0 },
    'aegean sea': { lat: 38.5, lng: 25.0 },
    'sea of marmara': { lat: 40.7, lng: 28.0 },
    'adriatic': { lat: 43.0, lng: 15.0 },
    'tyrrenian': { lat: 41.0, lng: 12.5 },
    'ionian': { lat: 37.5, lng: 19.0 },
    'aegean': { lat: 38.5, lng: 25.0 },
    'balearic': { lat: 40.0, lng: 3.0 },
    'ligurian': { lat: 43.5, lng: 8.5 },
    'alboran': { lat: 36.0, lng: -4.0 },
    'marmara': { lat: 40.7, lng: 28.0 },
    'black': { lat: 43.0, lng: 35.0 },
    'caspian': { lat: 40.0, lng: 50.0 },
    'aral sea': { lat: 45.0, lng: 60.0 },
    'lake michigan': { lat: 44.0, lng: -87.5 },
    'lake superior': { lat: 47.5, lng: -86.5 },
    'lake huron': { lat: 45.0, lng: -83.0 },
    'lake erie': { lat: 42.0, lng: -81.0 },
    'lake ontario': { lat: 43.5, lng: -78.0 },
    'lake winnipeg': { lat: 52.0, lng: -98.0 },
    'lake athabasca': { lat: 59.0, lng: -109.0 },
    'lake great bear': { lat: 65.0, lng: -122.0 },
    'lake great slave': { lat: 62.0, lng: -114.0 },
    'lake manitoba': { lat: 51.0, lng: -99.0 },
    'lake nipigon': { lat: 49.0, lng: -88.5 },
    'lake champlain': { lat: 44.5, lng: -73.5 },
    'lake george': { lat: 43.5, lng: -73.5 },
    'lake tahoe': { lat: 39.0, lng: -120.0 },
    'lake mead': { lat: 36.0, lng: -114.5 },
    'lake powell': { lat: 37.0, lng: -111.5 },
    'lake salton': { lat: 33.0, lng: -115.5 },
    'lake travis': { lat: 30.5, lng: -98.0 },
    'lake conroe': { lat: 30.5, lng: -95.5 },
    'lake of the ozarks': { lat: 38.0, lng: -92.5 },
    'lake lanier': { lat: 34.5, lng: -84.0 },
    'lake hartwell': { lat: 34.5, lng: -83.0 },
    'lake murray': { lat: 34.0, lng: -81.0 },
    'lake jackson': { lat: 33.5, lng: -83.5 },
    'lake allatoona': { lat: 34.0, lng: -84.5 },
    'lake seminole': { lat: 30.5, lng: -85.0 },
    'lake ouachita': { lat: 34.5, lng: -93.5 },
    'lake norfork': { lat: 36.0, lng: -92.5 },
    'lake bull shoals': { lat: 36.5, lng: -92.5 },
    'lake table rock': { lat: 36.5, lng: -93.5 },
    'lake norris': { lat: 36.0, lng: -84.0 },
    'lake chatuge': { lat: 35.0, lng: -83.5 },
    'lake nottely': { lat: 34.5, lng: -84.0 },
    'lake blue ridge': { lat: 34.5, lng: -84.5 },
    'lake carters': { lat: 34.5, lng: -84.5 },
    'lake allatoona': { lat: 34.0, lng: -84.5 },
    'lake sydney': { lat: -33.9, lng: 151.2 },
    'lake geneva': { lat: 46.5, lng: 6.5 },
    'lake constance': { lat: 47.5, lng: 9.0 },
    'lake lugano': { lat: 46.0, lng: 9.0 },
    'lake maggiore': { lat: 45.5, lng: 8.5 },
    'lake como': { lat: 46.0, lng: 9.0 },
    'lake garda': { lat: 45.5, lng: 10.5 },
    'lake iseo': { lat: 45.5, lng: 10.0 },
    "lake brienz": { lat: 46.5, lng: 8.0 },
    "lake thun": { lat: 46.5, lng: 7.5 },
    "lake lucerne": { lat: 47.0, lng: 8.5 },
    "lake neuchatel": { lat: 47.0, lng: 7.0 },
    "lake zurich": { lat: 47.0, lng: 8.5 },
    "lake annecy": { lat: 45.5, lng: 6.0 },
    "lake bourget": { lat: 45.5, lng: 5.5 },
    "lake aiguebelette": { lat: 45.5, lng: 5.5 },
    "lake paladru": { lat: 45.5, lng: 5.5 },
    "lake sainte croix": { lat: 43.5, lng: 6.0 },
    "lake serre poncon": { lat: 44.5, lng: 6.0 },
    "lake lemont": { lat: 44.0, lng: 6.0 },
    "lake castillon": { lat: 43.5, lng: 6.0 },
    "lake orcieres": { lat: 44.5, lng: 6.5 },
    "lake chamonix": { lat: 45.5, lng: 6.5 },
    "lake avoriaz": { lat: 46.0, lng: 6.5 },
    "lake megeve": { lat: 45.5, lng: 6.5 },
    "lake evian": { lat: 46.5, lng: 6.5 },
    "lake yvoire": { lat: 46.5, lng: 6.5 },
    "lake thonon": { lat: 46.5, lng: 6.5 },
    "lake neuveglise": { lat: 45.0, lng: 3.0 },
    "lake guery": { lat: 45.5, lng: 2.5 },
    "lake pavin": { lat: 45.5, lng: 2.5 },
    "lake bouchet": { lat: 45.0, lng: 4.0 },
    "lake issarlès": { lat: 44.5, lng: 4.0 },
    "lake saint-front": { lat: 44.5, lng: 4.0 },
    "lake montbel": { lat: 43.0, lng: 2.0 },
    "lake salagou": { lat: 43.5, lng: 3.5 },
    "lake vassiviere": { lat: 45.5, lng: 2.0 },
    "lake maurienne": { lat: 45.0, lng: 6.5 },
    "lake roselend": { lat: 45.5, lng: 6.5 },
    "lake montcenis": { lat: 45.0, lng: 7.0 },
    "lake st-croix": { lat: 43.5, lng: 6.0 },
    "lake serre-poncon": { lat: 44.5, lng: 6.0 },
    "lake orcières": { lat: 44.5, lng: 6.5 },
    "lake annecy": { lat: 45.5, lng: 6.0 },
    "lake le bourget": { lat: 45.5, lng: 5.5 },
    "lake geneva": { lat: 46.5, lng: 6.5 },
    "lake constance": { lat: 47.5, lng: 9.0 },
    "lake zurich": { lat: 47.0, lng: 8.5 },
    "lake lucerne": { lat: 47.0, lng: 8.5 },
    "lake lugano": { lat: 46.0, lng: 9.0 },
    "lake maggiore": { lat: 45.5, lng: 8.5 },
    "lake como": { lat: 46.0, lng: 9.0 },
    "lake garda": { lat: 45.5, lng: 10.5 },
    "lake iseo": { lat: 45.5, lng: 10.0 },
    "lake brienz": { lat: 46.5, lng: 8.0 },
    "lake thun": { lat: 46.5, lng: 7.5 },
    "lake neuchatel": { lat: 47.0, lng: 7.0 },
    "lake annecy": { lat: 45.5, lng: 6.0 },
    "lake paladru": { lat: 45.5, lng: 5.5 },
    "lake bouchet": { lat: 45.0, lng: 4.0 },
    "lake issarles": { lat: 44.5, lng: 4.0 },
    "lake saint-front": { lat: 44.5, lng: 4.0 },
    "lake montbel": { lat: 43.0, lng: 2.0 },
    "lake salagou": { lat: 43.5, lng: 3.5 },
    "lake vassiviere": { lat: 45.5, lng: 2.0 },
  }

  const cache = {}

  async function resolvePlaceCoords(memories) {
    const result = {}
    const toResolve = new Set()
    for (const m of memories) {
      for (const p of m.places || []) {
        const key = p.toLowerCase().trim()
        const cached = await getPlaceCoord(p)
        if (cached) {
          result[key] = cached
        } else if (KNOWN_PLACES[key]) {
          result[key] = KNOWN_PLACES[key]
          await setPlaceCoord(p, KNOWN_PLACES[key].lat, KNOWN_PLACES[key].lng)
        } else if (!cache[key]) {
          toResolve.add(key)
          cache[key] = null
        }
      }
    }

    // Try Nominatim for unknown places (OpenStreetMap, no API key, rate-limited).
    // A User-Agent header is required by the Nominatim usage policy.
    if (toResolve.size > 0) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 8000)
      for (const key of toResolve) {
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(key)}&limit=1`,
            {
              signal: controller.signal,
              headers: {
                'Accept-Language': 'en',
                'User-Agent': 'LifeStoryPWA/1.0 (local-first personal app; contact: none)'
              }
            }
          )
          if (resp.ok) {
            const data = await resp.json()
            if (data[0]) {
              const coord = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) }
              cache[key] = coord
              result[key] = coord
              await setPlaceCoord(key, coord.lat, coord.lng)
            }
          }
        } catch (e) {
          // Ignore geocoding failures
        }
        await new Promise(r => setTimeout(r, 1100)) // Nominatim rate limit: 1 req/sec
      }
      clearTimeout(timeout)
    }

    for (const [k, v] of Object.entries(cache)) {
      if (v) result[k] = v
    }
    return result
  }

  render()

  // ---------- Cleanup ----------
  section.cleanup = () => {
    if (map) {
      map.remove()
      map = null
    }
    // Exit fullscreen if active
    if (isFullscreen) {
      mapWrap.classList.remove('fixed', 'inset-0', 'z-50', 'bg-white', 'w-full', 'h-full', 'rounded-none', 'border-none', 'shadow-2xl')
      mapWrap.classList.add('h-[600px]', 'rounded-xl', 'border', 'border-slate-200', 'shadow-sm')
      document.body.style.overflow = ''
      isFullscreen = false
      btnFullscreen.textContent = '⛶'
      btnFullscreen.title = 'Fullscreen'
    }
    document.removeEventListener('keydown', exitFullscreenOnEscape)
  }

  // Escape key exits fullscreen
  function exitFullscreenOnEscape(e) {
    if (e.key === 'Escape' && isFullscreen) {
      btnFullscreen.click()
    }
  }
  document.addEventListener('keydown', exitFullscreenOnEscape)

  return section
}

function escapeHtml(text) {
  if (text == null) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}
