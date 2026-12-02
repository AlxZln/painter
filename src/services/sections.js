const endpoint = import.meta.env.QCLI_SECTION_URL
export const demoProfiles = !endpoint

function validPosition(point) {
  return point && [point.x, point.y, point.z].every(Number.isFinite)
}

function validPolygon(polygon) {
  return (
    Array.isArray(polygon) &&
    polygon.length >= 3 &&
    polygon.every(
      (point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite),
    )
  )
}

function validLayer(layer) {
  return (
    layer?.id != null &&
    typeof layer.name === 'string' &&
    typeof layer.color === 'string' &&
    Array.isArray(layer.polygons) &&
    layer.polygons.every(validPolygon) &&
    Array.isArray(layer.triangles) &&
    layer.triangles.length % 9 === 0 &&
    layer.triangles.every(Number.isFinite)
  )
}

// Coordinates in the response are ready for display. Only the server builds a section.
export async function fetchSection(geometry, signal) {
  const example = geometry.type === 'Polygon' ? 'polygon' : 'line'
  const url = endpoint || import.meta.env.BASE_URL + 'sections/' + example + '.json'
  const response = await fetch(
    url,
    endpoint
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ geometry }),
          signal,
        }
      : { signal },
  )
  if (!response.ok) throw new Error('Ошибка загрузки разреза (HTTP ' + response.status + ')')
  const data = await response.json()
  const { profile, scene, layers } = data ?? {}
  const validProfile =
    Number.isFinite(profile?.length) &&
    profile.length > 0 &&
    Number.isFinite(profile.depth) &&
    profile.depth > 0 &&
    Array.isArray(profile.wells) &&
    profile.wells.every((well) => Number.isFinite(well?.distance) && Number.isFinite(well.depth))
  const validScene =
    validPosition(scene?.camera) &&
    (scene.wells == null ||
      (Array.isArray(scene.wells) &&
        scene.wells.every(
          (well) =>
            validPosition(well?.position) &&
            Number.isFinite(well.radius) &&
            Number.isFinite(well.height),
        )))
  if (!validProfile || !validScene || !Array.isArray(layers) || !layers.every(validLayer)) {
    throw new Error('Ответ сервера содержит некорректную геометрию разреза')
  }
  return data
}
