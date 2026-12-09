import { db, getPersonMemories } from '../db.js'

export default async function PersonDetail({ onNavigate, personId }) {
  const section = document.createElement('section')
  section.className = 'max-w-2xl mx-auto p-6'

  let person = await db.people.get(personId)
  if (!person) {
    section.innerHTML = '<p class="text-red-500 text-center py-10">Person not found.</p>'
    return section
  }

  const memories = await getPersonMemories(person.id)

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/people')" class="text-slate-500 hover:text-slate-900">&larr; Back to People</button>
      <h1 class="text-2xl font-bold text-slate-900" id="person-name">${escapeHtml(person.name)}</h1>
    </div>

    <div class="mb-6 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <h3 class="font-semibold text-slate-900 mb-3">Details</h3>
      <div class="space-y-3">
        <div class="flex gap-4">
          <span class="text-slate-500">Relationship:</span>
          <span id="person-relationship" class="text-slate-900">${escapeHtml(person.relationship || '—')}</span>
        </div>
        <div class="flex gap-4">
          <span class="text-slate-500">Birth date:</span>
          <span id="person-birth" class="text-slate-900">${person.birth_date ? new Date(person.birth_date).toLocaleDateString() : '—'}</span>
        </div>
        <div class="flex gap-4">
          <span class="text-slate-500">Notes:</span>
          <span id="person-notes" class="text-slate-900 whitespace-pre-wrap">${escapeHtml(person.notes || '—')}</span>
        </div>
      </div>
      <div class="mt-4 flex justify-end gap-2">
        <button id="btn-edit-person" class="text-xs text-slate-600 hover:text-slate-900 underline">Edit details</button>
      </div>
    </div>

    <div class="mb-6">
      <h3 class="font-semibold text-slate-900 mb-3 flex justify-between items-center">
        <span>Memories with ${escapeHtml(person.name)}</span>
        <span class="text-xs text-slate-500">${memories.length}</span>
      </h3>
      <div id="person-memories" class="space-y-4">
        ${memories.length === 0
          ? '<p class="text-slate-500 italic text-center py-8">No memories with this person yet.</p>'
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
      <div id="person-edit" class="hidden mt-6 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Name</label>
          <input type="text" id="edit-person-name" class="input-field" value="${escapeHtml(person.name)}" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Relationship</label>
          <input type="text" id="edit-person-relationship" class="input-field" value="${escapeHtml(person.relationship || '')}" placeholder="e.g. Mother, Sister, Friend" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Birth date</label>
          <input type="date" id="edit-person-birth" class="input-field" value="${escapeHtml(person.birth_date || '')}" />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Notes</label>
          <textarea id="edit-person-notes" rows="3" class="input-field">${escapeHtml(person.notes || '')}</textarea>
        </div>
        <div class="flex justify-end gap-2 pt-3">
          <button id="btn-cancel-person-edit" class="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-sm">Cancel</button>
          <button id="btn-save-person-edit" class="btn-primary text-sm">Save</button>
        </div>
      </div>
    `
  window.appNavigate = onNavigate

  section.querySelector('#btn-edit-person').addEventListener('click', () => {
    document.getElementById('person-edit').classList.remove('hidden')
  })
  section.querySelector('#btn-cancel-person-edit').addEventListener('click', () => {
    document.getElementById('person-edit').classList.add('hidden')
  })
  section.querySelector('#btn-save-person-edit').addEventListener('click', async () => {
    const name = document.getElementById('edit-person-name').value.trim()
    if (!name) return alert('Name is required.')
    const updated = {
      name,
      relationship: document.getElementById('edit-person-relationship').value.trim(),
      birth_date: document.getElementById('edit-person-birth').value,
      notes: document.getElementById('edit-person-notes').value.trim()
    }
    try {
      await db.people.update(personId, updated)
      person = await db.people.get(personId)
      document.getElementById('person-name').textContent = person.name
      document.getElementById('person-relationship').textContent = person.relationship || '—'
      document.getElementById('person-birth').textContent = person.birth_date ? new Date(person.birth_date).toLocaleDateString() : '—'
      document.getElementById('person-notes').textContent = person.notes || '—'
      document.getElementById('person-edit').classList.add('hidden')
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
