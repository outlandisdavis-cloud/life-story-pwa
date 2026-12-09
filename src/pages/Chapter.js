import { db } from '../db.js'

export default async function Chapter({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'
  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/timeline')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">Chapters</h1>
    </div>

    <div class="flex justify-between items-center mb-6">
      <button id="btn-new-chapter" class="btn-primary">+ New Chapter</button>
    </div>

    <div id="new-chapter-form" class="hidden mb-6 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
      <input type="text" id="new-chapter-title" class="input-field" placeholder="Chapter title" />
      <textarea id="new-chapter-desc" rows="2" class="input-field" placeholder="Description (optional)"></textarea>
      <div class="flex justify-end gap-2">
        <button type="button" id="btn-cancel-new-chapter" class="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-sm">Cancel</button>
        <button type="button" id="btn-save-new-chapter" class="btn-primary text-sm">Create</button>
      </div>
      <p id="new-chapter-error" class="text-xs text-red-600 hidden"></p>
    </div>

    <div id="chapter-list" class="space-y-4">Loading...</div>
  `

  window.appNavigate = onNavigate

  const list = section.querySelector('#chapter-list')

  async function render() {
    const themes = await db.themes.orderBy('title').toArray()
    if (themes.length === 0) {
      list.innerHTML = '<p class="text-slate-500 italic text-center py-8">No chapters yet. Create your first one to group memories.</p>'
      return
    }

    list.innerHTML = themes.map(t => `
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div class="flex justify-between items-start mb-2">
          <h3 class="font-semibold text-slate-900">${escapeHtml(t.title)}</h3>
          <span class="text-xs font-medium text-slate-900 bg-${t.status === 'published' ? 'green' : 'slate'}-100 text-${t.status === 'published' ? 'green' : 'slate'}-700 px-2 py-0.5 rounded">${escapeHtml(t.status || 'draft')}</span>
        </div>
        <p class="text-slate-600 text-sm mb-3 line-clamp-2">${escapeHtml(t.description || '')}</p>
        <div class="flex justify-end gap-2">
          <button onclick="appNavigate('/chapter/${t.id}')" class="text-sm text-slate-600 hover:text-slate-900">View memories</button>
        </div>
      </div>
    `).join('')
  }

  section.querySelector('#btn-new-chapter').addEventListener('click', () => {
    section.querySelector('#btn-new-chapter').classList.add('hidden')
    section.querySelector('#new-chapter-form').classList.remove('hidden')
    section.querySelector('#new-chapter-title').focus()
    section.querySelector('#new-chapter-error').classList.add('hidden')
  })

  section.querySelector('#btn-cancel-new-chapter').addEventListener('click', () => {
    section.querySelector('#new-chapter-form').classList.add('hidden')
    section.querySelector('#btn-new-chapter').classList.remove('hidden')
    section.querySelector('#new-chapter-title').value = ''
    section.querySelector('#new-chapter-desc').value = ''
    section.querySelector('#new-chapter-error').classList.add('hidden')
  })

  section.querySelector('#btn-save-new-chapter').addEventListener('click', async () => {
    const titleInput = section.querySelector('#new-chapter-title')
    const descInput = section.querySelector('#new-chapter-desc')
    const errEl = section.querySelector('#new-chapter-error')
    const title = titleInput.value.trim()
    if (!title) {
      errEl.textContent = 'Chapter title is required.'
      errEl.classList.remove('hidden')
      titleInput.focus()
      return
    }
    errEl.classList.add('hidden')
    await db.themes.add({ title, description: descInput.value.trim(), status: 'draft' })
    titleInput.value = ''
    descInput.value = ''
    section.querySelector('#new-chapter-form').classList.add('hidden')
    section.querySelector('#btn-new-chapter').classList.remove('hidden')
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
