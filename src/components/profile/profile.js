import { mapSettings } from '../map/mapSettings'

const endpoint = import.meta.env.QCLI_PROFILE_URL || '/gisgeology/api/pr/profile2d'

function isPair(value) {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
}

function isLith(lith) {
  return (
    typeof lith?.name === 'string' &&
    Array.isArray(lith.vertex_list) &&
    lith.vertex_list.length >= 3 &&
    lith.vertex_list.every(isPair) &&
    (lith.fill_pattern == null || typeof lith.fill_pattern === 'string')
  )
}

function isWell(well) {
  return (
    typeof well?.name === 'string' &&
    [well.well_x, well.well_y, well.point_x, well.point_y, well.depth].every(Number.isFinite) &&
    Array.isArray(well.lits) &&
    well.lits.every(isLith)
  )
}

export function validProfileParameters(radius, step) {
  return Number.isFinite(radius) && radius >= 0 && Number.isFinite(step) && step > 0
}

export async function loadProfile({ line, radius, step }, signal) {
  if (
    !Array.isArray(line) ||
    line.length < 2 ||
    !line.every(isPair) ||
    !line.some(([x, y]) => x !== line[0][0] || y !== line[0][1])
  ) {
    throw new Error('Для профиля нужны хотя бы две разные точки.')
  }
  if (!validProfileParameters(radius, step)) {
    throw new Error('Проверьте радиус поиска и шаг профиля.')
  }
  const url = new URL(endpoint, document.baseURI)
  const response = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ sk: mapSettings.coordinateSystemName, line, radius, step }),
    signal,
  })
  if (!response.ok) throw new Error(`Не удалось загрузить профиль (HTTP ${response.status}).`)
  let result
  try {
    result = await response.json()
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('В ответе API профиля ожидался JSON.', { cause: error })
  }
  const message = result?.message
  if (
    !Number.isFinite(message?.info?.max_depth) ||
    message.info.max_depth < 0 ||
    !Array.isArray(message.profile) ||
    !message.profile.every(isLith) ||
    !Array.isArray(message.wells) ||
    !message.wells.every(isWell)
  ) {
    throw new Error('Ответ API не соответствует формату геологического профиля.')
  }
  if (!message.profile.length && !message.wells.length)
    throw new Error('На этой линии нет данных профиля.')
  return result
}

// Use the server's projected point for stationing. well_x/y can be off the line.
export function chainageOf(point, line) {
  let distance = 0
  let nearest = Infinity
  let station = 0
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i - 1]
    const dx = line[i][0] - x
    const dy = line[i][1] - y
    const length = Math.hypot(dx, dy)
    if (!length) continue
    const t = Math.max(0, Math.min(1, ((point[0] - x) * dx + (point[1] - y) * dy) / length ** 2))
    const offset = Math.hypot(point[0] - x - t * dx, point[1] - y - t * dy)
    if (offset < nearest) {
      nearest = offset
      station = distance + t * length
    }
    distance += length
  }
  return station
}

export function textureUrl(pattern) {
  if (!pattern) return null
  const base =
    import.meta.env.QCLI_PROFILE_TEXTURE_URL || import.meta.env.BASE_URL + 'well-textures/'
  return new URL(pattern, new URL(base.replace(/\/?$/, '/'), document.baseURI)).href
}

export function lithColor(lith) {
  const name = lith.name.toLowerCase()
  if (name.includes('торф')) return '#987557'
  if (name.includes('песок')) return '#decda5'
  if (name.includes('суглинок')) return '#cbab8d'
  if (name.includes('супесь')) return '#b5c29f'
  return '#abc1c2'
}
