import { getWidth, getHeight } from 'ol/extent.js'

// Pixel centres of the six labelled wells on the 1600 × 900 demonstration raster.
const locations = [
  ['5231', 250, 595],
  ['5241', 540, 360],
  ['5253', 1020, 422],
  ['5263', 1300, 280],
  ['5244', 755, 685],
  ['5260', 1240, 635],
]

export function demoWellAt(map, extent, pixel) {
  let closest = 14
  let result = null
  for (const [index, [name, x, y]] of locations.entries()) {
    const coordinate = [
      extent[0] + (x / 1600) * getWidth(extent),
      extent[3] - (y / 900) * getHeight(extent),
    ]
    const [px, py] = map.getPixelFromCoordinate(coordinate)
    const distance = Math.hypot(px - pixel[0], py - pixel[1])
    if (distance > closest) continue
    closest = distance
    result = {
      name,
      coordinate,
      attributes: {
        Месторождение: 'Фёдоровское',
        'Тип выработки': 'Скважина',
        'Дата бурения': '15.06.2021',
        'Глубина, м': 20 + index,
        'Уровень воды, м': (1.4 + index * 0.1).toFixed(2).replace('.', ','),
      },
      soils: [
        ['Мох', 0.1],
        ['Супесь', 0.4 + index * 0.1],
        ['Песок', 19.5 + index * 0.9],
      ],
    }
  }
  return result
}

export async function wmsWellAt(source, view, coordinate, signal) {
  const url = source.getFeatureInfoUrl(coordinate, view.getResolution(), view.getProjection(), {
    INFO_FORMAT: 'application/json',
    FEATURE_COUNT: 1,
  })
  if (!url) return null
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Не удалось получить атрибуты из GeoServer.')
  const [feature] = (await response.json()).features
  if (!feature) return null
  const attributes = Object.fromEntries(
    Object.entries(feature.properties ?? {}).filter(([, value]) =>
      ['string', 'number', 'boolean'].includes(typeof value),
    ),
  )
  return { name: attributes.name ?? feature.id, coordinate, attributes }
}
