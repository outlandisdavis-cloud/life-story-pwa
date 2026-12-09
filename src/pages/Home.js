import { db } from '../db.js'

export default async function Home({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'
  section.innerHTML = `
    <div class="text-center mb-10">
      <h1 class="text-4xl font-bold text-slate-900 mb-2">Life Story</h1>
      <p class="text-slate-600">Sort through your life, one memory at a time.</p>
    </div>

    <div class="grid md:grid-cols-2 gap-6">
      <button onclick="appNavigate('/capture')" class="btn-primary w-full py-4">
        + Capture a Memory
      </button>
      <button onclick="appNavigate('/timeline')" class="btn-primary w-full py-4 border border-slate-300 bg-white text-slate-900">
        View Timeline
      </button>
      <button onclick="appNavigate('/map')" class="btn-primary w-full py-4 border border-slate-300 bg-white text-slate-900">
        View Map
      </button>
      <button onclick="appNavigate('/people')" class="btn-primary w-full py-4 border border-slate-300 bg-white text-slate-900">
        People
      </button>
      <button onclick="appNavigate('/places')" class="btn-primary w-full py-4 border border-slate-300 bg-white text-slate-900">
        Places
      </button>
    </div>

    <div class="mt-10 border-t border-slate-200 pt-6">
      <h2 class="text-lg font-semibold text-slate-900 mb-4">Recent Memories</h2>
      <div id="recent-list" class="space-y-3">Loading...</div>
    </div>

    <div id="on-this-day" class="mt-10 border-t border-slate-200 pt-6 hidden">
      <h2 class="text-lg font-semibold text-slate-900 mb-4">On this day</h2>
      <div id="on-this-day-list" class="space-y-3"></div>
    </div>
  `

  // Expose navigate for inline handlers
  window.appNavigate = onNavigate

  const list = section.querySelector('#recent-list')

  try {
    const memories = await db.memories.orderBy('created_at').reverse().limit(5).toArray()
    if (memories.length === 0) {
      list.innerHTML = '<p class="text-slate-500 italic">No memories yet. Capture your first one!</p>'
    } else {
      list.innerHTML = memories.map(m => `
        <div class="flex justify-between items-center p-3 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50" onclick="appNavigate('/memory/${m.id}')">
          <div>
            <div class="font-medium text-slate-900">${escapeHtml(m.title || '(untitled)')}</div>
            <div class="text-sm text-slate-500">${new Date(m.created_at).toLocaleDateString()}</div>
          </div>
          <span class="text-xs px-2 py-1 bg-slate-100 text-slate-600 rounded-full">${escapeHtml(m.mood || 'neutral')}</span>
        </div>
      `).join('')
    }
  } catch (e) {
    list.innerHTML = '<p class="text-red-500">Error loading memories.</p>'
  }

  // ---------- On this day ----------
  const otdSection = section.querySelector('#on-this-day')
  const otdList = section.querySelector('#on-this-day-list')
  try {
    const today = new Date()
    const month = today.getMonth() + 1
    const day = today.getDate()
    const all = await db.memories.toArray()
    const otd = all.filter(m => {
      const d = new Date(m.occurred_at)
      return d.getMonth() + 1 === month && d.getDate() === day
    })
    if (otd.length === 0) {
      otdSection.classList.add('hidden')
    } else {
      otdSection.classList.remove('hidden')
      otdList.innerHTML = otd.map(m => `
        <div class="p-3 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50" onclick="appNavigate('/memory/${m.id}')">
          <div class="font-medium text-slate-900">${escapeHtml(m.title || '(untitled)')}</div>
          <div class="text-sm text-slate-500">${new Date(m.occurred_at).toLocaleDateString()}</div>
          ${m.summary ? `<div class="text-xs text-slate-500 italic mt-1">AI: ${escapeHtml(m.summary)}</div>` : ''}
        </div>
      `).join('')
    }
  } catch (e) {
    otdSection.classList.add('hidden')
  }

  return section
}

function escapeHtml(text) {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}
