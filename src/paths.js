/** Deploy prefix from Vite. "/" in a root deploy, "/life-story-pwa/" on GitHub Pages. */
export const BASE_URL = import.meta.env.BASE_URL || '/'

function prefix() {
  if (BASE_URL === '/') return ''
  return BASE_URL.endsWith('/') ? BASE_URL.slice(0, -1) : BASE_URL
}

/**
 * In-app route pathname ("/", "/timeline", "/memory/1").
 * Strips the GitHub Pages project prefix from a browser pathname.
 */
export function routePathname(pathname = window.location.pathname) {
  const base = prefix()
  let path = pathname || '/'
  if (base) {
    if (path === base || path === `${base}/`) path = '/'
    else if (path.startsWith(`${base}/`)) path = path.slice(base.length)
  }
  if (!path.startsWith('/')) path = `/${path}`
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1)
  return path
}

/**
 * Browser URL path for an in-app route, including any query or hash.
 * Paths that already include the deploy prefix are left unchanged.
 */
export function toUrl(appPath) {
  if (appPath == null || appPath === '') return BASE_URL
  if (/^[a-z][a-z0-9+.-]*:/i.test(appPath)) return appPath

  const base = prefix()
  if (base && (appPath === base || appPath === `${base}/` || appPath.startsWith(`${base}/`) || appPath.startsWith(`${base}?`))) {
    return appPath
  }

  if (BASE_URL === '/') return appPath.startsWith('/') ? appPath : `/${appPath}`
  if (appPath.startsWith('/')) return `${base}${appPath}`
  if (appPath.startsWith('?') || appPath.startsWith('#')) return `${base}/${appPath}`
  return `${base}/${appPath}`
}
