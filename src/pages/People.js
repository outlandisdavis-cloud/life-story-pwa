import { db, getAllPeople, getPersonMemories } from '../db.js'

export default async function People({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">People</h1>
    </div>

    <div class="flex justify-between items-center mb-6">
      <div class="flex items-center gap-2">
        <span class="text-sm font-medium text-slate-700">People in your memories</span>
      </div>
      <button id="btn-new-person" class="btn-primary">+ Add person</button>
    </div>

    <div id="person-list" class="space-y-3">Loading...</div>
  `

  window.appNavigate = onNavigate

  const list = section.querySelector('#person-list')

  async function render() {
    const people = await getAllPeople()
    // Annotate memory counts
    const enriched = await Promise.all(people.map(async (p) => {
      const mems = await getPersonMemories(p.id)
      return { ...p, memoryCount: mems.length }
    }))

    if (enriched.length === 0) {
      list.innerHTML = '<p class="text-slate-500 italic text-center py-10">No people yet. Add people when capturing memories, or create one here.</p>'
      return
    }

    list.innerHTML = enriched.map(p => `
      <div class="person-row bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer flex justify-between items-center group" onclick="appNavigate('/person/${p.id}')">
        <div>
          <div class="flex items-center gap-3">
            <span class="font-semibold text-slate-900">${escapeHtml(p.name)}</span>
            ${p.relationship ? `<span class="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">${escapeHtml(p.relationship)}</span>` : ''}
          </div>
          <div class="text-xs text-slate-500 mt-1">${p.memoryCount} memory${p.memoryCount !== 1 ? 's' : ''}</div>
          ${p.notes ? `<div class="text-xs text-slate-400 mt-1 line-clamp-1">${escapeHtml(p.notes)}</div>` : ''}
        </div>
        <span class="text-slate-300 group-hover:text-slate-500">&rsaquo;</span>
      </div>
    `).join('')
  }

  section.querySelector('#btn-new-person').addEventListener('click', async () => {
    const name = prompt("Person's name:")
    if (!name) return
    await db.people.add({ name, relationship: '', birth_date: '', notes: '' })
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
