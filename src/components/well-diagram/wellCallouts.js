import { Text } from 'konva/lib/shapes/Text'

export const rowText = {
  fontSize: 13,
  fontFamily: 'Roboto, Arial, sans-serif',
  lineHeight: 1.15,
  padding: 2,
  fill: '#242a2a',
}

// The outer ends of every shelf stay at geological depth. Its inner
// horizontal segment can borrow space from neighbouring text rows.
export function placeWellCallouts(diagram) {
  if (!diagram) return null
  const { boundaries, cells } = diagram
  const starts = boundaries.map(() => [])
  const ends = boundaries.map(() => [])
  const labelledColumns = new Set(
    cells.filter((c) => c.textTrack && String(c.text ?? '').trim()).map((c) => c.x),
  )
  const probe = new Text(rowText)
  for (const cell of cells) {
    if (!cell.textTrack || !labelledColumns.has(cell.x)) continue
    cell.inset = Math.min(5, cell.width * 0.1)
    probe.width(cell.width - 2 * cell.inset)
    probe.text(String(cell.text ?? ''))
    cell.textHeight = probe.text() ? probe.height() : 0
    cell.numeric = /^[-+]?\d+(?:[.,]\d+)?$/.test(String(cell.text).trim())
    starts[cell.row].push(cell)
    ends[cell.end].push(cell)
  }
  probe.destroy()

  // Merged cells constrain the distance between their own start and end.
  const earliest = [boundaries[0]]
  for (let i = 1; i < boundaries.length; i++) {
    earliest[i] = ends[i].reduce(
      (y, c) => Math.max(y, earliest[c.row] + c.textHeight),
      earliest[i - 1],
    )
  }
  const latest = []
  const last = boundaries.length - 1
  latest[last] = Math.max(boundaries[last], earliest[last])
  for (let i = last - 1; i >= 0; i--) {
    latest[i] = starts[i].reduce((y, c) => Math.min(y, latest[c.end] - c.textHeight), latest[i + 1])
  }
  const shelves = [boundaries[0]]
  for (let i = 1; i <= last; i++) {
    const minimum = ends[i].reduce(
      (y, c) => Math.max(y, shelves[c.row] + c.textHeight),
      shelves[i - 1],
    )
    shelves[i] = Math.max(minimum, Math.min(boundaries[i], latest[i]))
    // Leave the bottom rule in the padding between labels when a shelf overflows.
    for (const cell of ends[i]) {
      const y = cell.numeric ? shelves[i] - cell.textHeight : shelves[cell.row]
      if (
        y + rowText.padding < diagram.height &&
        y + cell.textHeight - rowText.padding > diagram.height
      ) {
        shelves[i] = Math.max(shelves[i], diagram.height + cell.textHeight)
        cell.belowFrame = true
      }
    }
  }

  const labels = []
  for (const cell of cells) {
    if (cell.textHeight == null) continue
    const top = shelves[cell.row] - cell.y
    const bottom = shelves[cell.end] - cell.y
    const bent = Math.abs(top) > 0.01 || Math.abs(bottom - cell.height) > 0.01
    const inset = bent ? cell.inset : 0
    if (bent) {
      const right = cell.width - inset
      cell.outline = [
        0,
        0,
        inset,
        top,
        right,
        top,
        cell.width,
        0,
        cell.width,
        cell.height,
        right,
        bottom,
        inset,
        bottom,
        0,
        cell.height,
      ]
    }
    if (!cell.textHeight) continue
    const y = cell.numeric
      ? bottom - cell.textHeight
      : cell.belowFrame
        ? diagram.height - cell.y
        : top
    cell.label = {
      x: inset,
      y,
      width: cell.width - 2 * inset,
      align: cell.numeric ? 'center' : 'left',
    }
    labels.push({ y: cell.y + y, height: cell.textHeight })
  }
  return { ...diagram, drawingHeight: Math.max(diagram.height, shelves[last]), labels }
}
