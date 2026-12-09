import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

let leafletPromise

export function loadLeaflet() {
  if (!leafletPromise) {
    leafletPromise = Promise.all([
      import('leaflet'),
      import('leaflet/dist/leaflet.css')
    ])
      .then(([{ default: leaflet }]) => {
        // Leaflet guesses icon URLs from its CSS filename. That guess is wrong
        // once Vite bundles the stylesheet under the GitHub Pages base path,
        // so point the default marker at the imported images instead.
        delete leaflet.Icon.Default.prototype._getIconUrl
        leaflet.Icon.Default.mergeOptions({
          iconUrl: markerIcon,
          iconRetinaUrl: markerIcon2x,
          shadowUrl: markerShadow
        })
        return leaflet
      })
      .catch(error => {
        leafletPromise = null
        throw error
      })
  }
  return leafletPromise
}
