<template>
  <main class="map-page" aria-label="Карта разрезов">
    <div ref="target" class="map" :class="{ drawing: mode }" tabindex="0" aria-label="Карта скважин"
      @keydown.esc="stop"></div>
    <div class="map-dock">
      <nav class="function-tabs map-panel" aria-label="Функции карты">
        <button v-for="item in functions" :key="item.id" :aria-pressed="task === item.id" @click="chooseTask(item.id)">
          {{ item.label }}
        </button>
      </nav>
      <div v-if="task === 'profile'" class="map-tools map-panel row items-center">
        <q-btn v-for="tool in tools" :key="tool.type" no-caps :outline="mode !== tool.type" color="teal-9"
          :icon="tool.icon" :label="tool.label" @click="start(tool.type)" />
        <q-btn v-if="mode" flat no-caps label="Отменить" @click="stop" />
        <q-btn v-if="geometry && !mode" flat round icon="delete_outline" aria-label="Удалить контур" @click="clear" />
        <q-btn unelevated no-caps color="teal-9" icon="layers" label="Открыть профиль" :disable="!geometry || !!mode"
          :loading="loading" @click="openProfile" />
      </div>
      <q-btn v-else-if="mode" dense color="white" text-color="teal-9" no-caps label="Отменить рисование"
        @click="stop" />
      <section v-if="well" class="attributes map-panel" aria-label="Атрибуты скважины">
        <header class="row items-center justify-between">
          <strong>Скважина {{ well.name }}</strong>
          <q-btn dense flat round icon="close" aria-label="Закрыть атрибуты" @click="well = null" />
        </header>
        <details open>
          <summary>Атрибуты</summary>
          <dl>
            <template v-for="(value, key) in well.attributes" :key="key">
              <dt>{{ key }}</dt>
              <dd>{{ value }}</dd>
            </template>
          </dl>
        </details>
        <details v-if="well.soils" open>
          <summary>Слои грунта</summary>
          <dl>
            <template v-for="[name, thickness] in well.soils" :key="name">
              <dt>{{ name }}</dt>
              <dd>{{ thickness.toLocaleString('ru-RU') }} м</dd>
            </template>
          </dl>
        </details>
      </section>
      <template v-if="mapInstance">
        <MapWorkflow v-for="kind in ['reserves', 'search']" v-show="task === kind" :key="kind" :kind="kind"
          :active="task === kind" :map="mapInstance" @draw="start" />
      </template>
    </div>
    <div class="map-status text-body2">
      <span aria-live="polite">{{
        mode
          ? mode === 'Point'
            ? 'Укажите центр на карте.'
            : 'Отмечайте вершины. Двойной щелчок завершает контур.'
          : task !== 'profile'
            ? 'Выберите этап в панели параметров. Щелчок по скважине открывает атрибуты.'
            : geometry
              ? 'Контур готов к построению профиля.'
              : 'Нажмите на скважину для просмотра атрибутов или нарисуйте контур профиля.'
      }}</span>
      <span class="text-grey-7">{{ wmsUrl ? 'GeoServer WMS' : 'Демонстрационная подложка' }}</span>
      <p v-if="mapError" role="alert" class="text-negative q-ma-none">{{ mapError }}</p>
      <p v-if="error" role="alert" class="text-negative q-ma-none">{{ error }}</p>
    </div>
    <q-dialog v-model="showProfile" maximized>
      <q-card v-if="section" class="column no-wrap">
        <q-toolbar class="bg-teal-10 text-white">
          <q-toolbar-title>{{
            demoProfiles ? 'Пример геологического разреза' : 'Геологический разрез'
          }}</q-toolbar-title>
          <q-btn v-close-popup flat round icon="close" aria-label="Закрыть профиль" />
        </q-toolbar>
        <SectionProfile :section="section" class="scroll" />
      </q-card>
    </q-dialog>
  </main>
</template>

<script setup>
import { ref, shallowRef, onMounted, onBeforeUnmount, defineAsyncComponent, watch } from 'vue'
import Map from 'ol/Map.js'
import Overlay from 'ol/Overlay.js'
import View from 'ol/View.js'
import TileLayer from 'ol/layer/Tile.js'
import ImageLayer from 'ol/layer/Image.js'
import VectorLayer from 'ol/layer/Vector.js'
import TileWMS from 'ol/source/TileWMS.js'
import ImageStatic from 'ol/source/ImageStatic.js'
import VectorSource from 'ol/source/Vector.js'
import Draw from 'ol/interaction/Draw.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import ScaleLine from 'ol/control/ScaleLine.js'
import { fromLonLat } from 'ol/proj.js'
import 'ol/ol.css'
import { fetchSection, demoProfiles } from '@/services/sections'
import MapWorkflow from '@/components/MapWorkflow.vue'
import { demoWellAt, wmsWellAt } from '@/components/mapWells'

const SectionProfile = defineAsyncComponent(() => import('@/components/SectionProfile.vue'))
const functions = [
  { id: 'profile', label: 'Профиль' },
  { id: 'reserves', label: 'Подсчёт запасов' },
  { id: 'search', label: 'Схема поиска' },
]
const task = ref('profile')
const mapInstance = shallowRef(null)
const well = shallowRef(null)
const tools = [
  { type: 'LineString', label: 'Линия', icon: 'timeline' },
  { type: 'Polygon', label: 'Полигон', icon: 'pentagon' },
]
const wmsUrl = import.meta.env.QCLI_WMS_URL
const wmsLayers = import.meta.env.QCLI_WMS_LAYERS
const target = ref(null)
const geometry = shallowRef(null)
const section = shallowRef(null)
const mode = ref('')
const error = ref('')
const mapError = ref('')
const loading = ref(false)
const showProfile = ref(false)
const source = new VectorSource({ wrapX: false })
let map, draw, request, identifyRequest, profileLayer

onMounted(() => {
  const center = fromLonLat([
    Number(import.meta.env.QCLI_MAP_LON || 73.1),
    Number(import.meta.env.QCLI_MAP_LAT || 61.2),
  ])
  const [x, y] = center
  const extent = [x - 1600, y - 900, x + 1600, y + 900]
  let base
  if (wmsUrl) {
    const wms = new TileWMS({
      url: wmsUrl,
      params: { LAYERS: wmsLayers, TILED: true },
      serverType: 'geoserver',
    })
    if (!wmsLayers) mapError.value = 'Укажите слои GeoServer в QCLI_WMS_LAYERS.'
    wms.on('tileloaderror', () => {
      mapError.value = 'Не удалось загрузить подложку GeoServer.'
    })
    base = new TileLayer({ source: wms })
  } else {
    base = new ImageLayer({
      source: new ImageStatic({
        url: import.meta.env.BASE_URL + 'sections/map.png',
        imageExtent: extent,
        projection: 'EPSG:3857',
      }),
    })
  }
  profileLayer = new VectorLayer({
    source,
    style: {
      'stroke-color': '#006760',
      'stroke-width': 3,
      'fill-color': 'rgba(0,103,96,0.16)',
    },
  })
  map = new Map({
    target: target.value,
    layers: [base, profileLayer],
    view: new View({ center, zoom: Number(import.meta.env.QCLI_MAP_ZOOM || 15) }),
  })
  map.addControl(new ScaleLine())
  const marker = document.createElement('div')
  marker.className = 'well-marker'
  const selection = new Overlay({ element: marker, positioning: 'center-center', stopEvent: false })
  map.addOverlay(selection)
  watch(well, (selected) => selection.setPosition(selected?.coordinate))
  if (!wmsUrl) map.getView().fit(extent, { size: map.getSize() })
  mapInstance.value = map
  map.on('singleclick', async (event) => {
    if (mode.value) return
    identifyRequest?.abort()
    if (!wmsUrl) {
      well.value = demoWellAt(map, extent, event.pixel)
      return
    }
    well.value = null
    const active = new AbortController()
    identifyRequest = active
    try {
      const result = await wmsWellAt(
        base.getSource(),
        map.getView(),
        event.coordinate,
        active.signal,
      )
      if (!active.signal.aborted) well.value = result
    } catch {
      if (!active.signal.aborted) error.value = 'Не удалось получить атрибуты скважины.'
    }
  })
})

function chooseTask(next) {
  if (next === task.value) return
  stop()
  request?.abort()
  identifyRequest?.abort()
  well.value = null
  error.value = ''
  task.value = next
  profileLayer.setVisible(next === 'profile')
}

function stop() {
  if (draw) {
    draw.abortDrawing()
    map.removeInteraction(draw)
    draw = null
  }
  mode.value = ''
}
function invalidate() {
  request?.abort()
  request = null
  loading.value = false
  section.value = null
  error.value = ''
}
function clear() {
  stop()
  invalidate()
  source.clear()
  geometry.value = null
}
function start(type, onFinish) {
  stop()
  identifyRequest?.abort()
  well.value = null
  if (!onFinish) invalidate()
  mode.value = type
  draw = new Draw({ type, stopClick: true })
  draw.on('drawend', ({ feature }) => {
    if (onFinish) {
      onFinish(feature)
      stop()
      return
    }
    source.clear()
    source.addFeature(feature)
    geometry.value = new GeoJSON().writeGeometryObject(feature.getGeometry(), {
      featureProjection: map.getView().getProjection(),
      dataProjection: 'EPSG:4326',
    })
    stop()
  })
  map.addInteraction(draw)
  target.value.focus()
}
async function openProfile() {
  if (section.value) {
    showProfile.value = true
    return
  }
  const active = new AbortController()
  request = active
  loading.value = true
  error.value = ''
  try {
    const result = await fetchSection(geometry.value, active.signal)
    if (active.signal.aborted) return
    section.value = result
    showProfile.value = true
  } catch (e) {
    if (!active.signal.aborted) error.value = e.message
  } finally {
    if (request === active) {
      loading.value = false
      request = null
    }
  }
}
onBeforeUnmount(() => {
  identifyRequest?.abort()
  request?.abort()
  stop()
  map?.dispose()
})
</script>

<style scoped>
.map-page {
  position: fixed;
  inset: 0;
}

.map-panel,
.map-status {
  padding: 8px;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px #18372a33;
}

.map-dock {
  position: absolute;
  top: 12px;
  right: 12px;
  width: max-content;
  max-width: calc(100% - 60px);
  max-height: calc(100% - 110px);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  overflow: auto;
  padding: 2px;
}

.function-tabs {
  display: flex;
  gap: 2px;
  max-width: 100%;
}

.function-tabs button {
  font: inherit;
  line-height: 1.2;
  padding: 8px;
  color: #23483f;
  background: white;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}

.function-tabs button[aria-pressed='true'] {
  background: #075e56;
  color: white;
}

.workflow,
.attributes {
  width: 330px;
  max-width: 100%;
  padding: 0;
  flex-shrink: 0;
}

.attributes {
  padding: 8px 12px;
}

.attributes summary {
  cursor: pointer;
  font-weight: 600;
}

.attributes dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin: 5px 0 10px;
}

.attributes dt,
.attributes dd {
  padding: 3px 4px;
  margin: 0;
  border-bottom: 1px solid #e1e7e4;
  overflow-wrap: anywhere;
}

.map-tools {
  gap: 8px;
  max-width: 100%;
}

.map-status {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: grid;
  gap: 2px;
  max-width: calc(100% - 24px);
  pointer-events: none;
}

@media (max-width: 700px) {
  .map-dock {
    max-height: 52dvh;
  }

  .map-status {
    bottom: 36px;
  }
}

.map {
  height: 100%;
  background: #e2e8de;
}

.drawing {
  cursor: crosshair;
}

.map :deep(.well-marker) {
  width: 25px;
  height: 25px;
  border: 3px solid #00695c;
  border-radius: 50%;
  box-shadow: 0 0 0 2px white;
  pointer-events: none;
}
</style>
