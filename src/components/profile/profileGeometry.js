import * as THREE from 'three'

// Projected coordinates can be several million metres. Keep mesh positions local
// to the first vertex before sending them to single-precision GPU buffers.
export function makeSegments(line) {
  const segments = []
  let distance = 0
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i - 1]
    const dx = line[i][0] - x
    const dy = line[i][1] - y
    const length = Math.hypot(dx, dy)
    if (!length) continue
    segments.push({
      x: x - line[0][0],
      z: line[0][1] - y,
      dx: dx / length,
      dz: -dy / length,
      start: distance,
      end: distance + length,
      length,
    })
    distance += length
  }
  return segments
}

function clipAtStation(vertices, station, keepAfter) {
  const clipped = []
  let a = vertices.at(-1)
  for (const b of vertices) {
    const aInside = keepAfter ? a.x >= station : a.x <= station
    const bInside = keepAfter ? b.x >= station : b.x <= station
    if (aInside !== bInside) {
      const t = (station - a.x) / (b.x - a.x)
      clipped.push(new THREE.Vector2(station, a.y + t * (b.y - a.y)))
    }
    if (bInside) clipped.push(b)
    a = b
  }
  return clipped
}

// Triangulate in the supplied distance/depth plane first. At bends, clip each
// triangle to its route segment so the section follows the entire polyline.
export function sectionGeometry(lith, segments, tileSize) {
  const contour = lith.vertex_list.map(([x, y]) => new THREE.Vector2(x, y))
  const faces = THREE.ShapeUtils.triangulateShape(contour, [])
  const positions = []
  const uvs = []
  for (const face of faces) {
    const triangle = face.map((i) => contour[i])
    const min = Math.min(...triangle.map((p) => p.x))
    const max = Math.max(...triangle.map((p) => p.x))

    for (const segment of segments) {
      let polygon = triangle

      if (min >= segment.end || max <= segment.start) continue
      if (min < segment.start) polygon = clipAtStation(polygon, segment.start, true)
      if (max > segment.end) polygon = clipAtStation(polygon, segment.end, false)
      for (let i = 1; i + 1 < polygon.length; i++) {
        for (const p of [polygon[0], polygon[i], polygon[i + 1]]) {
          const along = p.x - segment.start
          positions.push(segment.x + along * segment.dx, -p.y, segment.z + along * segment.dz)
          uvs.push(p.x / tileSize, -p.y / tileSize)
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  return geometry
}

// A rectangular lith interval revolves into a round, capped well symbol. For
// irregular intervals, a closed extrusion preserves the supplied profile face.
export function wellGeometry(lith, station, segment) {
  const polygon = lith.vertex_list.map(([x, depth]) => new THREE.Vector2(x - station, -depth))
  if (polygon.length > 3 && polygon[0].equals(polygon.at(-1))) polygon.pop()
  const bounds = new THREE.Box2().setFromPoints(polygon)
  const size = bounds.getSize(new THREE.Vector2())
  if (!size.x || !size.y || !THREE.ShapeUtils.area(polygon)) return null
  const corners = new Set(polygon.map((p) => p.x + '/' + p.y))
  const rectangular =
    polygon.length === 4 &&
    corners.size === 4 &&
    polygon.every(
      (p) =>
        (p.x === bounds.min.x || p.x === bounds.max.x) &&
        (p.y === bounds.min.y || p.y === bounds.max.y),
    )
  let geometry
  if (rectangular) {
    geometry = new THREE.CylinderGeometry(size.x / 2, size.x / 2, size.y, 36)
    const center = bounds.getCenter(new THREE.Vector2())
    geometry.translate(center.x, center.y, 0)
  } else {
    geometry = new THREE.ExtrudeGeometry(new THREE.Shape(polygon), {
      depth: size.x,
      bevelEnabled: false,
    })
    geometry.translate(0, 0, -size.x / 2)
  }
  geometry.rotateY(-Math.atan2(segment.dz, segment.dx))
  return geometry
}
