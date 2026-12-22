<template>
  <div class="section-scene">
    <p v-if="unavailable" class="scene-message" role="status">
      Для просмотра 3D-модели включите WebGL в браузере.
    </p>
    <Renderer
      v-else
      antialias
      :pixel-ratio="pixelRatio"
      :orbit-ctrl="{ minZoom: 0.15, maxZoom: 60 }"
      :on-ready="ready"
      class="scene-canvas"
      tabindex="0"
      aria-label="Трёхмерная модель разреза. Перетащите для вращения, используйте колесо для масштабирования."
    >
      <OrthographicCamera />
      <Scene background="#f7f7fb">
        <AmbientLight :intensity="0.88" />
        <DirectionalLight :intensity="0.55" :position="{ x: 2, y: 4, z: 3 }" />
      </Scene>
    </Renderer>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onErrorCaptured, shallowRef, watch } from 'vue'
import { Renderer, Scene, OrthographicCamera, AmbientLight, DirectionalLight } from 'troisjs'
import * as THREE from 'three'
import { chainageOf, lithColor, textureUrl } from './profile'
import { makeSegments, sectionGeometry, wellGeometry } from './profileGeometry'
import { makeStationRuler } from './profileRuler'

const props = defineProps({
  data: { type: Object, required: true },
  line: { type: Array, required: true },
  stationStep: { type: Number, required: true },
  hiddenLithologies: { type: Set, default: () => new Set() },
  horizontalScale: { type: Number, default: 1 },
  verticalScale: { type: Number, default: null },
})
const unavailable = shallowRef(false)
const view = shallowRef(null)
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)

function ready(renderer) {
  // Static geological data only needs a new frame on navigation or state changes.
  renderer.raf = false
  view.value = renderer
}
onErrorCaptured((error) => {
  if (unavailable.value || /webgl/i.test(error.message)) {
    unavailable.value = true
    return false
  }
})

function disposeGroup(group) {
  const materials = new Set()
  group.traverse((object) => {
    object.geometry?.dispose()
    if (object.material) materials.add(object.material)
  })
  for (const material of materials) material.dispose()
  group.removeFromParent()
}

watch(
  [view, () => props.data, () => props.line],
  ([renderer, data, line], _, onCleanup) => {
    if (!renderer) return
    const segments = makeSegments(line)
    if (!segments.length) return
    const { scene, camera, cameraCtrl: controls } = renderer.three
    const canvas = renderer.canvas
    const model = new THREE.Group()
    scene.add(model)
    const length = segments.at(-1).end
    const tileSize = length / 55
    const autoScale = Math.max(
      1,
      Math.min(20, Math.round((length * 0.1) / (data.info.max_depth || length))),
    )
    const lithMeshes = []
    const textures = new Map()
    const loader = new THREE.TextureLoader()
    let disposed = false
    const render = () => {
      if (!disposed) renderer.renderer.render(scene, camera)
    }

    function addLith(geometry, lith, well) {
      if (!geometry?.getAttribute('position').count) {
        geometry?.dispose()
        return
      }
      const options = {
        color: lithColor(lith),
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }
      const material = well
        ? new THREE.MeshLambertMaterial(options)
        : new THREE.MeshBasicMaterial(options)
      const mesh = new THREE.Mesh(geometry, material)
      if (well) mesh.position.copy(well)
      mesh.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(geometry),
          new THREE.LineBasicMaterial({ color: well ? 0x324a5b : 0x70818c }),
        ),
      )
      model.add(mesh)
      lithMeshes.push({ mesh, key: JSON.stringify([lith.name, lith.fill_pattern]) })
      const url = textureUrl(lith.fill_pattern)
      if (!url) return
      if (!textures.has(url)) {
        const entry = { materials: [], texture: null }
        textures.set(url, entry)
        entry.texture = loader.load(url, (texture) => {
          if (disposed) return
          for (const target of entry.materials) {
            target.map = texture
            target.needsUpdate = true
          }
          render()
        })
        entry.texture.wrapS = entry.texture.wrapT = THREE.RepeatWrapping
      }
      textures.get(url).materials.push(material)
    }

    for (const lith of data.profile) addLith(sectionGeometry(lith, segments, tileSize), lith)
    for (const well of data.wells) {
      const station = chainageOf([well.point_x, well.point_y], line)
      const segment = segments.find((seg) => seg.end >= station) ?? segments.at(-1)
      const origin = new THREE.Vector3(well.well_x - line[0][0], 0, line[0][1] - well.well_y)
      let top = Infinity
      for (const lith of well.lits) {
        addLith(wellGeometry(lith, station, segment), lith, origin)
        for (const [, depth] of lith.vertex_list) top = Math.min(top, depth)
      }
      if (!Number.isFinite(top)) {
        top = 0
        if (well.depth > 0) {
          const radius = tileSize * 0.12
          const shaft = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius, well.depth, 24),
            new THREE.MeshLambertMaterial({ color: 0x62798a }),
          )
          shaft.position.copy(origin)
          shaft.position.y = -well.depth / 2
          model.add(shaft)
        }
      }
      const collar = origin.clone().setY(-top)
      const projection = new THREE.Vector3(
        well.point_x - line[0][0],
        -top,
        line[0][1] - well.point_y,
      )
      const connector = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([projection, collar]),
        new THREE.LineDashedMaterial({
          color: 0x416c8c,
          dashSize: tileSize * 0.22,
          gapSize: tileSize * 0.11,
        }),
      )
      connector.computeLineDistances()
      model.add(connector)
    }

    const rawBox = new THREE.Box3().setFromObject(model)
    if (rawBox.isEmpty()) {
      for (const [x, y] of line)
        rawBox.expandByPoint(new THREE.Vector3(x - line[0][0], 0, line[0][1] - y))
    }
    const pivot = rawBox.getCenter(new THREE.Vector3())
    model.scale.y = autoScale
    const box = rawBox.clone()
    box.min.y *= autoScale
    box.max.y *= autoScale
    const center = box.getCenter(new THREE.Vector3())
    const span = Math.max(1, box.getSize(new THREE.Vector3()).length())
    const grid = new THREE.GridHelper(span * 1.5, 24, 0xb9c6d1, 0xd7dfe6)
    scene.add(grid)
    const axis = segments.reduce((a, b) => (a.length >= b.length ? a : b))
    const direction = new THREE.Vector3(
      -axis.dz + axis.dx * 0.26,
      0.55,
      axis.dx + axis.dz * 0.26,
    ).normalize()
    // Keep the entire depth range in front of the orthographic camera even at ×20.
    camera.position.copy(center).addScaledVector(direction, span * 24)
    camera.near = span * 0.001
    camera.far = span * 100
    camera.zoom = 1
    controls.target.copy(center)
    controls.update()
    model.updateMatrixWorld(true)
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
    const vertex = new THREE.Vector3()
    let fitWidth = span * 0.03,
      fitHeight = span * 0.03
    model.traverse((object) => {
      const positions = object.geometry?.getAttribute('position')
      if (!positions) return
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld).sub(center)
        fitWidth = Math.max(fitWidth, Math.abs(vertex.dot(right)))
        fitHeight = Math.max(fitHeight, Math.abs(vertex.dot(up)))
      }
    })
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = canvas.parentElement
      if (!width || !height) return
      renderer.three.setSize(width, height)
      const aspect = width / height
      const half = Math.max(fitWidth / aspect, fitHeight) * 1.14
      camera.left = -half * aspect
      camera.right = half * aspect
      camera.top = half
      camera.bottom = -half
      camera.updateProjectionMatrix()
      render()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas.parentElement)
    resize()
    controls.addEventListener('change', render)
    const stopScale = watch(
      [() => props.horizontalScale, () => props.verticalScale],
      ([horizontal, vertical]) => {
        const scaleY = vertical ?? autoScale
        model.scale.set(horizontal, scaleY, horizontal)
        model.position.copy(center).sub(pivot.clone().multiply(model.scale))
        grid.position.set(
          center.x,
          rawBox.min.y * scaleY + model.position.y - span * 0.012,
          center.z,
        )
        render()
      },
      { immediate: true },
    )
    const stopRuler = watch(
      () => props.stationStep,
      (step, _, cleanup) => {
        const ruler = makeStationRuler(line, step, data.info.max_depth)
        model.add(ruler)
        render()
        cleanup(() => disposeGroup(ruler))
      },
      { immediate: true },
    )
    const stopVisibility = watch(
      () => props.hiddenLithologies,
      (hidden) => {
        for (const { mesh, key } of lithMeshes) mesh.visible = !hidden.has(key)
        render()
      },
      { immediate: true },
    )
    onCleanup(() => {
      disposed = true
      observer.disconnect()
      controls.removeEventListener('change', render)
      stopScale()
      stopRuler()
      stopVisibility()
      disposeGroup(model)
      disposeGroup(grid)
      for (const entry of textures.values()) entry.texture.dispose()
    })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  // The renderer owns the context; releasing it also supports repeated panel restores.
  view.value?.renderer.forceContextLoss()
})
</script>

<style scoped lang="scss" src="../../css/section-scene.scss"></style>
