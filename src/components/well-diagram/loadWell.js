export async function loadWell(url, signal) {
  if (!url?.trim()) throw new Error('Для загрузки схемы задайте QCLI_WELL_URL.')

  const response = await fetch(url, {
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok)
    throw new Error(`Не удалось загрузить схему скважины (HTTP ${response.status}).`)

  const data = await response.json()
  const { cols, soils, row_spans: spans = [] } = data?.message ?? {}
  if (
    !Array.isArray(cols) ||
    !cols.every((column) => column && typeof column === 'object') ||
    !Array.isArray(soils) ||
    !soils.every((soil) => Array.isArray(soil?.row)) ||
    !Array.isArray(spans)
  ) {
    throw new Error('В ответе сервера неверный формат колонок или слоёв скважины.')
  }
  const columnCount = Math.max(spans.length, soils[0]?.row.length ?? 0)
  if (
    soils.length &&
    columnCount &&
    cols.some(({ colspan }) => Number.isSafeInteger(colspan) && colspan > columnCount)
  ) {
    throw new Error('Ширина заголовка превышает число колонок схемы.')
  }
  return data
}
