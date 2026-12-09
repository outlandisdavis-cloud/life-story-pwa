import { db } from '../db.js'
import { toUrl } from '../paths.js'

const MOODS = ['joyful', 'grateful', 'hopeful', 'neutral', 'nostalgic', 'melancholy', 'angry']

export default async function Stats({ onNavigate }) {
  const section = document.createElement('section')
  section.className = 'max-w-3xl mx-auto p-6'

  section.innerHTML = `
    <div class="flex items-center gap-3 mb-6">
      <button onclick="appNavigate('/')" class="text-slate-500 hover:text-slate-900">&larr; Back</button>
      <h1 class="text-2xl font-bold text-slate-900">Stats</h1>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div class="text-xs text-slate-500 uppercase tracking-wider font-semibold">Total memories</div>
        <div class="text-3xl font-bold text-slate-900" id="stat-total">—</div>
      </div>
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div class="text-xs text-slate-500 uppercase tracking-wider font-semibold">Date range</div>
        <div class="text-lg font-semibold text-slate-900" id="stat-range">—</div>
      </div>
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div class="text-xs text-slate-500 uppercase tracking-wider font-semibold">AI summaries</div>
        <div class="text-3xl font-bold text-slate-900" id="stat-summaries">—</div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Mood over time -->
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 class="font-semibold text-slate-900 mb-4">Mood over time</h3>
        <div class="h-64 flex items-end gap-2" id="mood-chart"></div>
        <div class="mt-3 flex flex-wrap gap-2 justify-center" id="mood-legend"></div>
      </div>

      <!-- Mood distribution -->
      <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 class="font-semibold text-slate-900 mb-4">Mood distribution</h3>
        <div class="space-y-3" id="mood-dist"></div>
      </div>
    </div>

    <div class="mt-8 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <h3 class="font-semibold text-slate-900 mb-4">Tag cloud</h3>
      <div id="tag-cloud" class="flex flex-wrap gap-2"></div>
    </div>
  `

  window.appNavigate = onNavigate

  const memories = await db.memories.orderBy('occurred_at').toArray()

  // ---- Basic stats ----
  const total = memories.length
  section.querySelector('#stat-total').textContent = total

  const withSummary = memories.filter(m => m.summary).length
  section.querySelector('#stat-summaries').textContent = withSummary

  if (total > 0) {
    const dates = memories.map(m => new Date(m.occurred_at)).sort((a, b) => a - b)
    const fmt = d => d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    section.querySelector('#stat-range').textContent = `${fmt(dates[0])} → ${fmt(dates[dates.length - 1])}`
  }

  // ---- Mood over time (monthly) ----
  const moodChart = section.querySelector('#mood-chart')
  const moodLegend = section.querySelector('#mood-legend')
  const moodColors = {
    joyful: '#22c55e', grateful: '#3b82f6', hopeful: '#a855f7',
    neutral: '#94a3b8', nostalgic: '#f59e0b', melancholy: '#64748b', angry: '#ef4444'
  }

  // Aggregate by month
  const byMonth = {}
  for (const m of memories) {
    const d = new Date(m.occurred_at)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (!byMonth[key]) byMonth[key] = {}
    byMonth[key][m.mood] = (byMonth[key][m.mood] || 0) + 1
  }

  const months = Object.keys(byMonth).sort()
  const maxCount = Math.max(...months.map(m => Object.values(byMonth[m]).reduce((a, b) => a + b, 0)), 1)

  moodChart.innerHTML = months.map(month => {
    const counts = byMonth[month]
    const totalMonth = Object.values(counts).reduce((a, b) => a + b, 0)
    return MOODS.map(mood => {
      const c = counts[mood] || 0
      const h = Math.max(4, (c / maxCount) * 100)
      return `<div class="flex flex-col items-center gap-1" title="${escapeHtml(month)}: ${escapeHtml(mood)} ${c}">
        <div class="w-6 rounded-t" style="height:${h}%;background:${moodColors[mood] || '#94a3b8'}" data-tip="${escapeHtml(month)}: ${escapeHtml(mood)} ${c}"></div>
        <span class="text-[10px] text-slate-500">${c}</span>
      </div>`
    }).join('')
  }).join('')

  // Mood legend
  moodLegend.innerHTML = MOODS.map(mood => `
    <span class="text-xs flex items-center gap-1.5">
      <span class="w-3 h-3 rounded-full" style="background:${moodColors[mood]}"></span>
      ${escapeHtml(mood)}
    </span>
  `).join('')

  // ---- Mood distribution ----
  const moodDist = section.querySelector('#mood-dist')
  const moodTotals = {}
  for (const m of memories) moodTotals[m.mood] = (moodTotals[m.mood] || 0) + 1
  moodDist.innerHTML = MOODS.map(mood => {
    const c = moodTotals[mood] || 0
    const pct = total ? Math.round((c / total) * 100) : 0
    const barW = total ? (c / total) * 100 : 0
    return `
      <div class="flex items-center gap-3">
        <span class="w-3 h-3 rounded-full shrink-0" style="background:${moodColors[mood]}"></span>
        <span class="text-sm text-slate-700 w-14">${escapeHtml(mood)}</span>
        <div class="flex-1 bg-slate-100 rounded-full h-2">
          <div class="bg-slate-900 h-2 rounded-full" style="width:${barW}%"></div>
        </div>
        <span class="text-sm text-slate-500 w-8 text-right">${c}</span>
      </div>
    `
  }).join('')

  // ---- Tag cloud ----
  const tagCounts = {}
  for (const m of memories) {
    for (const t of (m.tags || [])) tagCounts[t] = (tagCounts[t] || 0) + 1
  }
  const tags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 40)
  const tagCloud = section.querySelector('#tag-cloud')
  if (tags.length === 0) {
    tagCloud.innerHTML = '<p class="text-slate-500 italic">No tags yet.</p>'
  } else {
    const max = Math.max(...tags.map(([, c]) => c))
    tagCloud.innerHTML = tags.map(([tag, c]) => {
      const size = 0.85 + (c / max) * 1.35 // 0.85rem - 2.2rem
      return `<a href="${toUrl(`/timeline?search=${encodeURIComponent(tag)}`)}" onclick="appNavigate('/timeline?search=${encodeURIComponent(tag)}'); return false;" class="inline-block px-2 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium hover:bg-blue-100 transition-colors" style="font-size:${size}rem">${escapeHtml(tag)} <span class="text-[10px] opacity-60 ml-1">(${c})</span></a>`
    }).join('')
  }

  // ---- Life theme detection ----
  const themesSection = document.createElement('div')
  themesSection.className = 'mt-8 bg-white p-5 rounded-xl border border-slate-200 shadow-sm'
  themesSection.innerHTML = `
    <h3 class="font-semibold text-slate-900 mb-4">Recurring life themes</h3>
    <p class="text-sm text-slate-600 mb-3">Themes detected from your tags and memory content.</p>
    <div id="theme-list" class="space-y-2"></div>
  `
  section.querySelector('#tag-cloud').parentElement.after(themesSection)

  const themeList = themesSection.querySelector('#theme-list')

  // Build themes from tag co-occurrence
  const tagCoOccur = {}
  for (const m of memories) {
    const ts = m.tags || []
    for (let i = 0; i < ts.length; i++) {
      for (let j = i + 1; j < ts.length; j++) {
        const a = ts[i].toLowerCase(), b = ts[j].toLowerCase()
        const key = [a, b].sort().join(' + ')
        tagCoOccur[key] = (tagCoOccur[key] || 0) + 1
      }
    }
  }

  const themeEntries = Object.entries(tagCoOccur).sort((a, b) => b[1] - a[1]).slice(0, 10)
  if (themeEntries.length === 0) {
    themeList.innerHTML = '<p class="text-slate-500 italic">No recurring themes detected yet. Add tags to your memories.</p>'
  } else {
    themeList.innerHTML = themeEntries.map(([theme, count]) => `
      <div class="flex justify-between items-center p-3 bg-slate-50 rounded border border-slate-100">
        <span class="text-sm font-medium text-slate-900">${escapeHtml(theme)}</span>
        <span class="text-xs text-slate-500">${count} memory${count !== 1 ? 'ies' : ''} pair${count !== 1 ? 's' : ''}</span>
      </div>
    `).join('')
  }

  return section
}

function escapeHtml(text) {
  if (text == null) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}
