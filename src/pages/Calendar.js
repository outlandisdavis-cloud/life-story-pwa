import { db } from '../db.js'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default async function Calendar({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">Calendar</h1>
    </div>

    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm mb-6">
      <div class="flex justify-between items-center mb-4">
        <h2 class="text-lg font-semibold text-slate-900" id="calendar-month-year">Month Year</h2>
        <div class="flex gap-2">
          <button id="btn-calendar-prev" class="text-slate-600 hover:text-slate-900">&lt;</button>
          <button id="btn-calendar-today" class="text-xs border border-slate-300 px-3 py-1 rounded hover:bg-slate-50">Today</button>
          <button id="btn-calendar-next" class="text-slate-600 hover:text-slate-900">&gt;</button>
        </div>
      </div>

      <div class="grid grid-cols-7 gap-1 text-center mb-2">
        ${WEEKDAYS.map(d => `<div class="text-xs font-medium text-slate-500 uppercase">${d}</div>`).join('')}
      </div>

      <div id="calendar-grid" class="grid grid-cols-7 gap-1"></div>
    </div>

    <div id="day-memories" class="hidden">
      <div class="flex items-center gap-3 mb-3">
        <button id="btn-close-day" class="text-slate-500 hover:text-slate-900">&times;</button>
        <h2 class="text-lg font-semibold text-slate-900" id="day-title">Memories</h2>
      </div>
      <div id="day-list" class="space-y-3"></div>
    </div>
  `

  window.appNavigate = onNavigate

  let currentDate = new Date()
  currentDate.setDate(1)
  currentDate.setHours(0, 0, 0, 0)

  let selectedDate = null
  let allMemories = []

  const monthYearEl = section.querySelector('#calendar-month-year')
  const gridEl = section.querySelector('#calendar-grid')
  const dayMemoriesEl = section.querySelector('#day-memories')
  const dayTitleEl = section.querySelector('#day-title')
  const dayListEl = section.querySelector('#day-list')

  async function loadMemories() {
    allMemories = await db.memories.orderBy('occurred_at').toArray()
    render()
  }

  function daysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate()
  }

  function firstDayOfMonth(year, month) {
    return new Date(year, month, 1).getDay()
  }

  function formatDateKey(y, m, d) {
    return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }

  function getMemoriesForDate(y, m, d) {
    const key = formatDateKey(y, m, d)
    return allMemories.filter(mem => {
      const memDate = new Date(mem.occurred_at)
      return formatDateKey(memDate.getFullYear(), memDate.getMonth(), memDate.getDate()) === key
    })
  }

  function render() {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    const totalDays = daysInMonth(year, month)
    const startDay = firstDayOfMonth(year, month)

    monthYearEl.textContent = `${MONTHS[month]} ${year}`

    let cells = ''

    for (let i = 0; i < startDay; i++) {
      cells += `<div class="h-12"></div>`
    }

    const today = new Date()
    const isToday = (d) =>
      d === today.getDate() &&
      month === today.getMonth() &&
      year === today.getFullYear()

    for (let d = 1; d <= totalDays; d++) {
      const dayMems = getMemoriesForDate(year, month, d)
      const hasMemories = dayMems.length > 0
      const isSelected = selectedDate && selectedDate.year === year && selectedDate.month === month && selectedDate.day === d

      let dotHtml = ''
      if (hasMemories) {
        const moodColors = {
          joyful: '#22c55e', grateful: '#3b82f6', hopeful: '#a855f7',
          neutral: '#94a3b8', nostalgic: '#f59e0b', melancholy: '#64748b', angry: '#ef4444'
        }
        const moods = dayMems.map(m => m.mood || 'neutral')
        const dots = moods.map(mood => {
          const color = moodColors[mood] || '#94a3b8'
          return `<span class="w-1.5 h-1.5 rounded-full" style="background:${color}"></span>`
        }).join('')
        dotHtml = `<div class="absolute top-1 right-1 flex gap-0.5">${dots}</div>`
      }

      cells += `
        <div class="relative h-12 rounded-lg cursor-pointer flex items-center justify-center
          ${isSelected ? 'bg-slate-900 text-white' : 'bg-white text-slate-900 hover:bg-slate-50'}
          ${isToday ? 'ring-2 ring-slate-900' : ''}
          transition-colors"
        data-day="${d}"
      >
        <div class="text-sm font-medium">${d}</div>
        ${dotHtml}
      </div>`
    }

    gridEl.innerHTML = cells

    if (selectedDate) {
      const dayMems = getMemoriesForDate(selectedDate.year, selectedDate.month, selectedDate.day)
      dayTitleEl.textContent = `${MONTHS[selectedDate.month]} ${selectedDate.day}, ${selectedDate.year}`
      if (dayMems.length === 0) {
        dayListEl.innerHTML = '<p class="text-slate-500 italic text-center py-8">No memories on this day.</p>'
      } else {
        dayListEl.innerHTML = dayMems.map(m => `
          <div class="bg-white p-3 rounded-xl border border-slate-200 shadow-sm cursor-pointer hover:bg-slate-50" onclick="appNavigate('/memory/${m.id}')">
            <div class="font-medium text-slate-900">${escapeHtml(m.title || '(untitled)')}</div>
            <div class="text-xs text-slate-500">${new Date(m.occurred_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
            ${m.mood ? `<span class="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded mt-1 inline-block">${escapeHtml(m.mood)}</span>` : ''}
          </div>
        `).join('')
      }
      dayMemoriesEl.classList.remove('hidden')
    } else {
      dayMemoriesEl.classList.add('hidden')
    }
  }

  section.querySelector('#btn-calendar-prev').addEventListener('click', () => {
    currentDate.setMonth(currentDate.getMonth() - 1)
    render()
  })

  section.querySelector('#btn-calendar-next').addEventListener('click', () => {
    currentDate.setMonth(currentDate.getMonth() + 1)
    render()
  })

  section.querySelector('#btn-calendar-today').addEventListener('click', () => {
    currentDate = new Date()
    currentDate.setDate(1)
    currentDate.setHours(0, 0, 0, 0)
    render()
  })

  section.querySelector('#btn-close-day').addEventListener('click', () => {
    selectedDate = null
    render()
  })

  // Grid cells are rendered dynamically; attach click via event delegation
  gridEl.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-day]')
    if (!cell) return
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    const day = parseInt(cell.getAttribute('data-day'), 10)
    selectedDate = { year, month, day }
    render()
  })

  loadMemories()
  return section
}

function escapeHtml(text) {
  if (text == null) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}