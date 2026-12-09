import { db } from './db.js'
import { routePathname, toUrl } from './paths.js'

// Minimal router
const routes = {
  '/': () => import('./pages/Home.js'),
  '/capture': () => import('./pages/Capture.js'),
  '/timeline': () => import('./pages/Timeline.js'),
  '/map': () => import('./pages/Map.js'),
  '/chapters': () => import('./pages/Chapter.js'),
  '/people': () => import('./pages/People.js'),
  '/person/:id': () => import('./pages/PersonDetail.js'),
  '/places': () => import('./pages/Places.js'),
  '/place/:id': () => import('./pages/PlaceDetail.js'),
  '/stats': () => import('./pages/Stats.js'),
  '/calendar': () => import('./pages/Calendar.js'),
  '/settings': () => import('./pages/Settings.js'),
  '/memory/:id': () => import('./pages/MemoryDetail.js'),
  '/chapter/:id': () => import('./pages/ChapterDetail.js')
}

const app = document.getElementById('app')

function pathParams(path) {
  // Match detail routes such as /memory/:id or /person/:id.
  for (const pattern of Object.keys(routes)) {
    const regex = new RegExp('^' + pattern.replace(/:id/g, '([^/]+)') + '$')
    const match = path.match(regex)
    if (match) {
      return { pattern, id: match[1] }
    }
  }
  return null
}

async function navigate(path) {
  window.history.pushState({}, '', toUrl(path))
  render()
}

// ---------- App shell ----------
const shell = document.createElement('header')
shell.className = 'fixed top-0 w-full border-b border-slate-200 bg-white/90 backdrop-blur-md z-40 dark:border-slate-800 dark:bg-slate-950/90'
shell.innerHTML = `
  <div class="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
    <div class="flex items-center gap-3 cursor-pointer" onclick="appNavigate('/')">
      <span class="font-bold text-xl text-slate-900 tracking-tight">Life Story</span>
    </div>
    <nav aria-label="Primary" class="hidden lg:flex items-center gap-1">
      <a href="${toUrl('/timeline')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">Timeline</a>
      <a href="${toUrl('/map')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">Map</a>
      <a href="${toUrl('/calendar')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">Calendar</a>
      <a href="${toUrl('/chapters')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">Chapters</a>
      <a href="${toUrl('/people')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">People</a>
      <a href="${toUrl('/places')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">Places</a>
      <a href="${toUrl('/stats')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">Stats</a>
      <a href="${toUrl('/settings')}" class="nav-link text-sm text-slate-600 hover:text-slate-900 px-2 py-2 rounded-lg transition-colors">Settings</a>
      <a href="${toUrl('/capture')}" class="btn-primary text-sm">+ Capture</a>
    </nav>
    <div class="flex items-center gap-2">
      <button id="theme-toggle" class="text-slate-600 hover:text-slate-900" aria-label="Toggle dark mode">🌙</button>
      <button id="btn-menu" class="text-slate-600 hover:text-slate-900" aria-label="Open menu" aria-controls="menu-dropdown" aria-expanded="false">☰</button>
      <span id="status-badge" class="text-xs px-2 py-1 rounded-full bg-slate-100 text-slate-600">● Online</span>
    </div>
  </div>
`

const pageRoot = document.createElement('main')
pageRoot.className = 'pt-14'

app.appendChild(shell)
app.appendChild(pageRoot)

// Shell nav links drive the client router (no full reloads)
shell.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return
  const link = e.target.closest('a.nav-link')
  if (!link) return
  e.preventDefault()
  closeMenu()
  navigate(link.getAttribute('href'))
})

// Expose navigate for inline handlers in pages
window.appNavigate = navigate

// ---------- Online / offline ----------
const statusBadge = shell.querySelector('#status-badge')
function updateOnlineStatus() {
  statusBadge.textContent = navigator.onLine ? '● Online' : '● Offline'
  statusBadge.className = navigator.onLine
    ? 'text-xs px-2 py-1 rounded-full bg-green-100 text-green-700'
    : 'text-xs px-2 py-1 rounded-full bg-red-100 text-red-700'
}
window.addEventListener('online', updateOnlineStatus)
window.addEventListener('offline', updateOnlineStatus)
updateOnlineStatus()

// ---------- Dark mode ----------
const themeToggle = shell.querySelector('#theme-toggle')
function applyTheme(theme) {
  if (theme === 'dark') {
    document.documentElement.classList.add('dark')
    themeToggle.textContent = '☀️'
  } else {
    document.documentElement.classList.remove('dark')
    themeToggle.textContent = '🌙'
  }
  localStorage.setItem('ls-theme', theme)
}
const savedTheme = localStorage.getItem('ls-theme')
if (savedTheme) {
  applyTheme(savedTheme)
} else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
  applyTheme('dark')
}
themeToggle.addEventListener('click', () => {
  const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark'
  applyTheme(next)
})

// ---------- More options menu ----------
const btnMenu = shell.querySelector('#btn-menu')
const menuHtml = `
  <div id="menu-dropdown" class="fixed top-14 right-3 sm:right-6 w-64 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-lg z-50 hidden dark:bg-slate-900 dark:border-slate-700">
    <div class="p-2 space-y-1">
      <nav aria-label="Mobile primary" class="lg:hidden space-y-1 pb-2">
        <a href="${toUrl('/')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Home</a>
        <a href="${toUrl('/timeline')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Timeline</a>
        <a href="${toUrl('/map')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Map</a>
        <a href="${toUrl('/calendar')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Calendar</a>
        <a href="${toUrl('/chapters')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Chapters</a>
        <a href="${toUrl('/people')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">People</a>
        <a href="${toUrl('/places')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Places</a>
        <a href="${toUrl('/stats')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Stats</a>
        <a href="${toUrl('/settings')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Settings</a>
        <a href="${toUrl('/capture')}" class="nav-link block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">Capture a memory</a>
      </nav>
      <div class="border-t border-slate-100 dark:border-slate-700"></div>
      <button id="menu-install" class="w-full text-left px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">📱 Install App</button>
      <button id="menu-theme" class="w-full text-left px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg dark:hover:bg-slate-800">🎨 Toggle Dark Mode</button>
    </div>
  </div>
`
shell.insertAdjacentHTML('beforeend', menuHtml)
const menuDropdown = shell.querySelector('#menu-dropdown')
let menuOpen = false

function setMenuOpen(isOpen) {
  menuOpen = isOpen
  menuDropdown.classList.toggle('hidden', !isOpen)
  btnMenu.setAttribute('aria-expanded', String(isOpen))
}

function closeMenu() {
  setMenuOpen(false)
}

btnMenu.addEventListener('click', (e) => {
  e.stopPropagation()
  setMenuOpen(!menuOpen)
})

// Close menu when clicking outside
document.addEventListener('click', (e) => {
  if (!menuDropdown.contains(e.target) && e.target !== btnMenu) {
    closeMenu()
  }
})

document.getElementById('menu-install').addEventListener('click', () => {
  closeMenu()
  if (window.deferredInstallPrompt) {
    window.deferredInstallPrompt.prompt()
    window.deferredInstallPrompt.userChoice.then(() => { window.deferredInstallPrompt = null })
  } else {
    // Already installed or prompt not available
    if (window.matchMedia('(display-mode: standalone)').matches) {
      alert('Life Story is already installed.')
    } else {
      alert('Use your browser\'s "Add to Home Screen" option to install Life Story.')
    }
  }
})
document.getElementById('menu-theme').addEventListener('click', () => {
  closeMenu()
  const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark'
  applyTheme(next)
})

// ---------- PWA update toast ----------
let updateToast = null
const updateToastHtml = `
  <div id="update-toast" class="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 hidden">
    <div class="bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <span class="text-sm">A new version of Life Story is ready.</span>
      <button id="btn-update-reload" class="text-xs text-blue-400 hover:text-white underline font-medium">Reload</button>
      <button id="btn-update-dismiss" class="ml-auto text-xs text-slate-400 hover:text-white">&times;</button>
    </div>
  </div>
`

if ('serviceWorker' in navigator) {
  shell.insertAdjacentHTML('beforeend', updateToastHtml)
  updateToast = document.getElementById('update-toast')
  const btnReload = document.getElementById('btn-update-reload')
  const btnDismiss = document.getElementById('btn-update-dismiss')
  btnReload.addEventListener('click', () => window.location.reload())
  btnDismiss.addEventListener('click', () => { updateToast.classList.add('hidden') })

  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      updateToast.classList.remove('hidden')
    })
  }
}

// ---------- Install prompt ----------
let deferredInstallPrompt = null
// Shared install prompt state (used by both shell toast and Settings page)
window.deferredInstallPrompt = null

const installToastHtml = `
  <div id="install-toast" class="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 hidden">
    <div class="bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <span class="text-sm">Install Life Story as an app?</span>
      <button id="btn-install" class="text-xs text-blue-400 hover:text-white underline font-medium">Install</button>
      <button id="btn-install-dismiss" class="ml-auto text-xs text-slate-400 hover:text-white">&times;</button>
    </div>
  </div>
`
shell.insertAdjacentHTML('beforeend', installToastHtml)
const installToast = document.getElementById('install-toast')
const btnInstall = document.getElementById('btn-install')
const btnInstallDismiss = document.getElementById('btn-install-dismiss')

window.addEventListener('beforeinstallprompt', (e) => {
  // Don't show install prompt when already running as installed PWA
  if (window.matchMedia('(display-mode: standalone)').matches) return
  e.preventDefault()
  window.deferredInstallPrompt = e
  installToast.classList.remove('hidden')
})
btnInstall.addEventListener('click', async () => {
  if (!window.deferredInstallPrompt) return
  window.deferredInstallPrompt.prompt()
  const { outcome } = await window.deferredInstallPrompt.userChoice
  if (outcome === 'accepted') {
    installToast.classList.add('hidden')
  }
  window.deferredInstallPrompt = null
})
btnInstallDismiss.addEventListener('click', () => { installToast.classList.add('hidden') })

// ---------- Keyboard shortcuts ----------
const navShortcuts = {
  c: '/capture',
  t: '/timeline',
  m: '/map',
  v: '/calendar',
  p: '/people',
  l: '/places',
  a: '/stats',
  s: '/settings',
  h: '/'
}
window.addEventListener('keydown', (e) => {
  // Ignore when the user is typing in an input/textarea/select
  const target = e.target
  const editable = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable
  if (editable) return

  const key = e.key.toLowerCase()
  if (key === 'escape') {
    // Close any open lightbox on the current page
    const lb = document.getElementById('media-lightbox')
    if (lb && !lb.classList.contains('hidden')) {
      document.getElementById('btn-close-lightbox').click()
      return
    }
    if (menuOpen) {
      closeMenu()
      btnMenu.focus()
      return
    }
    navigate('/')
    return
  }
  const route = navShortcuts[key]
  if (route) {
    e.preventDefault()
    closeMenu()
    navigate(route)
  }
})

// ---------- Router render ----------
async function render() {
  const current = pageRoot.firstElementChild
  if (current && current.cleanup) {
    current.cleanup()
  }
  pageRoot.innerHTML = ''

  const path = routePathname()
  const matched = pathParams(path)

  let mod
  if (matched && routes[matched.pattern]) {
    mod = await routes[matched.pattern]()
  } else {
    mod = await routes['/']()
  }

  const { default: Page } = mod

  let pageEl
  if (matched && matched.id) {
    const id = Number(matched.id)
    const idParams = {
      '/memory/:id': 'memoryId',
      '/chapter/:id': 'chapterId',
      '/person/:id': 'personId',
      '/place/:id': 'placeId'
    }
    pageEl = await Page({
      onNavigate: navigate,
      [idParams[matched.pattern]]: Number.isSafeInteger(id) ? id : NaN
    })
  } else {
    pageEl = await Page({ onNavigate: navigate })
  }

  pageRoot.appendChild(pageEl)
  // Highlight active nav link
  shell.querySelectorAll('a.nav-link').forEach(a => {
    const linkPath = routePathname(new URL(a.getAttribute('href'), window.location.origin).pathname)
    const isActive = linkPath === path
    a.classList.toggle('bg-slate-900/10', isActive)
    a.classList.toggle('text-slate-900', isActive)
    a.classList.toggle('font-medium', isActive)
    if (isActive) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  })
}

// Allow detail pages to refresh their current route after an in-place save.
navigate.refresh = render

window.addEventListener('popstate', render)

// ---------- Share target handler ----------
// When the app is launched via the Web Share Target API, URL params
// contain the shared title and text. Pre-fill the capture form.
const params = new URLSearchParams(window.location.search)
const sharedTitle = params.get('title')
const sharedText = params.get('text') || params.get('body') || params.get('url')
const appPath = routePathname()
const isShareTarget = appPath === '/' || appPath === '/capture'
if ((sharedTitle || sharedText) && isShareTarget) {
  // Store in session storage so Capture.js can read it on navigation
  sessionStorage.setItem('ls-shared-title', sharedTitle || '')
  sessionStorage.setItem('ls-shared-text', sharedText || '')
  // Clean up the URL without reloading
  window.history.replaceState({}, '', window.location.pathname)
}

render()
