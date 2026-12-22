function span(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 1
}

function offsets(sizes) {
  const result = [0]
  for (const size of sizes) result.push(result.at(-1) + size)
  return result
}

// Resolve individual tracks before distributing the size of merged cells.
function trackOffsets(cells, start, count, size, length, fallback) {
  const tracks = Array(length).fill(0)
  for (const cell of [...cells].sort((a, b) => a[count] - b[count])) {
    const first = cell[start]
    const end = first + cell[count]
    const current = tracks.slice(first, end)
    const missing = current.filter((value) => !value).length
    const extra = Math.max(0, cell[size] - current.reduce((sum, value) => sum + value, 0))
    for (let i = first; i < end; i++) {
      if (!missing || !tracks[i]) tracks[i] += extra / (missing || cell[count])
    }
  }
  return offsets(tracks.map((value) => value || fallback))
}

function meters(value) {
  if (value == null || String(value).trim() === '') return NaN
  return Number(String(value).replace(',', '.'))
}

function depthRuler(header, x, top, height, depth) {
  if (!header || !Number.isFinite(depth) || depth <= 0) return null
  // Keep the labels apart on deep wells while retaining metre bands at ordinary depths.
  const step = Math.max(1, Math.ceil((depth * 6) / height))
  const bands = []
  for (let i = 0; i < Math.ceil(depth / step); i++) {
    const start = i * step
    const end = Math.min(start + step, depth)
    bands.push({
      y: (start / depth) * height,
      height: ((end - start) / depth) * height,
      black: i % 2 === 1,
      label: (i + 1) % 2 === 0 && end === start + step ? String(end) : '',
    })
  }
  return { x: x[header.column], y: top, bands }
}

export const pixelsPerMetre = 96 / 0.0254

export function layoutWell(
  { cols, soils, depth, row_spans = [] },
  denominator = null,
  availableHeight = 690,
) {
  const columnCount = Math.max(row_spans.length, soils[0]?.row.length || 0)
  if (!columnCount || !cols.length || !soils.length) return null

  const occupiedUntil = Array(columnCount).fill(0)
  const headers = []
  let level = 0
  let column = 0
  for (const col of cols) {
    const across = span(col.colspan)
    if (across > columnCount) throw new Error('Ширина заголовка превышает число колонок')
    while (true) {
      if (column + across > columnCount) {
        column = 0
        level++
      }
      if (occupiedUntil.slice(column, column + across).every((end) => end <= level)) break
      column++
    }
    const down = span(col.rowspan)
    occupiedUntil.fill(level + down, column, column + across)
    headers.push({ ...col, level, column, across, down })
    column += across
  }

  const x = trackOffsets(headers, 'column', 'across', 'width', columnCount, 40)
  const y = trackOffsets(headers, 'level', 'down', 'height', Math.max(...occupiedUntil), 30)
  const cells = headers.map((cell) => ({
    x: x[cell.column],
    y: y[cell.level],
    width: x[cell.column + cell.across] - x[cell.column],
    height: y[cell.level + cell.down] - y[cell.level],
    text: cell.text,
    vertical: cell.vertical_orient,
    header: true,
  }))

  const top = y.at(-1)
  const bottomColumn = headers.find((cell) => cell.text === 'Глубина подошвы слоя, м')?.column
  const totalDepth = meters(depth ?? soils.at(-1).row[bottomColumn]?.value)
  const hasDepth = Number.isFinite(totalDepth) && totalDepth > 0
  const bodyHeight =
    denominator && hasDepth
      ? (totalDepth * pixelsPerMetre) / denominator
      : Math.max(1, availableHeight - top)
  const weights = soils.map(({ height }) => (Number(height) > 0 ? Number(height) : 1))
  const scale = bodyHeight / weights.reduce((sum, value) => sum + value, 0)
  const depths = offsets(weights.map((height) => height * scale))
  const rulerHeader =
    headers.find((cell) => cell.role === 'depth_ruler') ??
    headers.find((cell) => cell.text === 'Отбор образцов')
  const ruler = depthRuler(rulerHeader, x, top, bodyHeight, totalDepth)
  const waterColumn = (
    headers.find((cell) => cell.role === 'water_level') ??
    headers.find((cell) => cell.text === 'Устан. воды')
  )?.column
  for (let col = 0; col < columnCount; col++) {
    for (let row = 0; row < soils.length;) {
      const end = Math.min(row + span(row_spans[col]), soils.length)
      const cell = soils[row].row[col]
      const waterDepth = col === waterColumn && cell?.type === 'text' ? meters(cell.value) : NaN
      const waterY =
        Number.isFinite(totalDepth) && totalDepth > 0 && waterDepth >= 0 && waterDepth <= totalDepth
          ? (waterDepth / totalDepth) * bodyHeight - depths[row]
          : null
      cells.push({
        x: x[col],
        y: y.at(-1) + depths[row],
        width: x[col + 1] - x[col],
        height: depths[end] - depths[row],
        text: cell?.type === 'text' ? cell.value : null,
        row,
        end,
        textTrack: cell?.type !== 'texture' && col !== rulerHeader?.column && col !== waterColumn,
        texture: cell?.type === 'texture' ? cell.value : null,
        waterY,
      })
      row = end
    }
  }
  return {
    width: x.at(-1),
    height: top + bodyHeight,
    bodyTop: top,
    boundaries: depths.map((depth) => top + depth),
    denominator: hasDepth ? (totalDepth * pixelsPerMetre) / bodyHeight : null,
    cells,
    ruler,
  }
}
