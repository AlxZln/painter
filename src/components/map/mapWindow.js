export const mapWindowName = 'painter-section-map'

let mapWindow

export function openMapWindow(href) {
  if (!mapWindow || mapWindow.closed) {
    // Reuse the named window even when the main page has been reloaded.
    mapWindow = window.open(
      '',
      mapWindowName,
      `popup,width=${window.screen.availWidth},height=${window.screen.availHeight}`,
    )
    if (!mapWindow) return false
    const url = new URL(href, document.baseURI).href
    try {
      if (mapWindow.location.href !== url) mapWindow.location.replace(url)
    } catch {
      mapWindow.location.href = url
    }
  }
  mapWindow.focus()
  return true
}
