import { BufferGeometry, Group, Line, LineBasicMaterial, LineSegments, Vector3 } from 'three'
import { makeSegments } from './profileGeometry.js'

// Coordinates use the same local origin and north direction as the section mesh.
export function makeStationRuler(line, step, depth) {
  const ruler = new Group()
  const segments = makeSegments(line)
  if (!segments.length || !Number.isFinite(step) || step <= 0) return ruler
  const length = segments.at(-1).end
  const tickHeight = Math.min(step / 6, (depth || length / 20) * 0.08)
  const material = new LineBasicMaterial({ color: '#416c8c' })
  const baseline = line.map(([x, y]) => new Vector3(x - line[0][0], 0, line[0][1] - y))
  ruler.add(new Line(new BufferGeometry().setFromPoints(baseline), material))
  let segmentIndex = 0
  const ticks = []
  for (let index = 0; index * step <= length; index++) {
    const station = index * step
    while (segmentIndex < segments.length - 1 && station > segments[segmentIndex].end) {
      segmentIndex++
    }
    const segment = segments[segmentIndex]
    const offset = station - segment.start
    const x = segment.x + segment.dx * offset
    const z = segment.z + segment.dz * offset
    ticks.push(new Vector3(x, 0, z), new Vector3(x, tickHeight, z))
  }
  ruler.add(new LineSegments(new BufferGeometry().setFromPoints(ticks), material))
  return ruler
}
