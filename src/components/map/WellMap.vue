<template>
  <div class="map-surface">
    <div
      ref="mapTarget"
      class="map-target"
      :class="{ drawing }"
      tabindex="0"
      aria-label="Карта скважин"
      @keydown.esc="drawing = false"
    >
      <div v-if="wmsStatus" class="wms-status" role="status">{{ wmsStatus }}</div>
    </div>
    <MapWellAttributes
      v-if="selectedWell || attributeStatus"
      :well="selectedWell"
      :status="attributeStatus"
      @close="clearAttributes"
    />
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import Map from 'ol/Map.js'
import View from 'ol/View.js'
import Feature from 'ol/Feature.js'
import Point from 'ol/geom/Point.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import Draw from 'ol/interaction/Draw.js'
import { defaults as mapInteractions } from 'ol/interaction/defaults.js'
import ScaleLine from 'ol/control/ScaleLine.js'
import Projection from 'ol/proj/Projection.js'
import { addProjection, get as getProjection } from 'ol/proj.js'
import 'ol/ol.css'
import MapWellAttributes from './MapWellAttributes.vue'
import { createWmsLayer, fetchWellAttributes } from './geoserver'
import { mapSettings } from './mapSettings'

const props = defineProps({ wells: { type: Array, required: true } })
const drawing = defineModel('drawing', { type: Boolean, required: true })
const emit = defineEmits(['ready', 'line-drawn'])

const mapTarget = ref(null)
const selectedWell = shallowRef(null)
const attributeStatus = ref('')
const wmsStatus = ref('')
const lineSource = new VectorSource({ wrapX: false })
const wellsSource = new VectorSource({ wrapX: false })
let map, draw, attributeRequest, wmsLayer

function clearAttributes() {
  attributeRequest?.abort()
  attributeRequest = null
  selectedWell.value = null
  attributeStatus.value = ''
}

async function selectWell(event, wellsLayer) {
  if (drawing.value) return
  clearAttributes()
  const well = map.forEachFeatureAtPixel(event.pixel, (feature) => feature.get('well'), {
    hitTolerance: 6,
    layerFilter: (layer) => layer === wellsLayer,
  })
  if (well) {
    selectedWell.value = well
    return
  }
  if (!wmsLayer) return
  const request = new AbortController()
  attributeRequest = request
  attributeStatus.value = 'Загрузка атрибутов…'
  try {
    const attributes = await fetchWellAttributes(
      wmsLayer,
      event.coordinate,
      map.getView(),
      request.signal,
    )
    if (request.signal.aborted) return
    selectedWell.value = attributes
    attributeStatus.value = ''
  } catch {
    if (!request.signal.aborted) attributeStatus.value = 'Не удалось получить атрибуты слоя WMS.'
  } finally {
    if (attributeRequest === request) attributeRequest = null
  }
}

function removeDrawingTool() {
  if (!draw) return
  draw.abortDrawing()
  map.removeInteraction(draw)
  draw = null
}

function setDrawing(active) {
  removeDrawingTool()
  if (!active) return
  clearAttributes()
  draw = new Draw({ type: 'LineString', stopClick: true })
  draw.on('drawend', ({ feature }) => {
    lineSource.clear()
    lineSource.addFeature(feature)
    drawing.value = false
    emit('line-drawn', feature.getGeometry().getCoordinates())
  })
  map.addInteraction(draw)
  mapTarget.value.focus()
}

function clearLine() {
  lineSource.clear()
}

defineExpose({ clearLine })

function setWells(wells) {
  clearAttributes()
  wellsSource.clear()
  wellsSource.addFeatures(
    wells.map(
      (well) =>
        new Feature({
          geometry: new Point([well.well_x, well.well_y]),
          name: String(well.name ?? ''),
          well,
        }),
    ),
  )
}

watch(() => props.wells, setWells, { immediate: true })

onMounted(() => {
  let projection = getProjection(mapSettings.crs)
  if (!projection) {
    projection = new Projection({
      code: mapSettings.crs,
      units: 'm',
      getPointResolution: (resolution) => resolution,
    })
    addProjection(projection)
  }
  const layers = []
  wmsLayer = createWmsLayer(mapSettings, projection)
  if (wmsLayer) {
    const source = wmsLayer.getSource()
    source.on('imageloaderror', () => {
      wmsStatus.value = 'Не удалось загрузить WMS-подложку.'
    })
    source.on('imageloadend', () => {
      wmsStatus.value = ''
    })
    layers.push(wmsLayer)
  } else {
    wmsStatus.value = 'WMS-подложка не подключена'
  }
  layers.push(
    new VectorLayer({
      source: lineSource,
      style: {
        'stroke-color': '#416c8c',
        'stroke-width': 3,
      },
    }),
  )
  const wellsLayer = new VectorLayer({
    source: wellsSource,
    style: {
      'circle-radius': 5,
      'circle-fill-color': '#1c3143',
      'circle-stroke-color': 'white',
      'circle-stroke-width': 2,
      'text-value': ['get', 'name'],
      'text-fill-color': '#1c3143',
      'text-stroke-color': 'white',
      'text-stroke-width': 3,
      'text-offset-y': -14,
      'text-font': '500 12px Inter, "Segoe UI", sans-serif',
    },
  })
  layers.push(wellsLayer)
  map = new Map({
    target: mapTarget.value,
    interactions: mapInteractions({ onFocusOnly: false }),
    layers,
    view: new View({
      projection,
      center: mapSettings.center,
      resolution: mapSettings.resolution,
    }),
  })
  map.addControl(new ScaleLine())
  map.on('singleclick', (event) => selectWell(event, wellsLayer))
  watch(drawing, setDrawing, { immediate: true })
  emit('ready', map)
})

onBeforeUnmount(() => {
  clearAttributes()
  removeDrawingTool()
  map?.dispose()
})
</script>

<style scoped lang="scss" src="../../css/well-map.scss"></style>
