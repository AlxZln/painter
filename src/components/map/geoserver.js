import ImageLayer from 'ol/layer/Image.js'
import ImageWMS from 'ol/source/ImageWMS.js'

export function createWmsLayer({ wmsUrl, wmsLayers }, projection) {
  if (!wmsUrl || !wmsLayers) return null
  const source = new ImageWMS({
    url: wmsUrl,
    params: { LAYERS: wmsLayers },
    projection,
    serverType: 'geoserver',
  })
  return new ImageLayer({ source })
}

export async function fetchWellAttributes(layer, coordinate, view, signal) {
  const url = layer
    .getSource()
    .getFeatureInfoUrl(coordinate, view.getResolution(), view.getProjection(), {
      INFO_FORMAT: 'application/json',
      FEATURE_COUNT: 1,
    })
  if (!url) return null

  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const result = await response.json()
  if (!Array.isArray(result?.features)) throw new Error('В ответе WMS отсутствует массив features.')
  const feature = result.features[0]
  return feature ? { name: feature.id, ...feature.properties } : null
}
