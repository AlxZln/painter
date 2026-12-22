<template>
  <ProfileWorkspace>
    <template #summary>
      <div class="section-stats">
        <span
          >Длина линии <b>{{ format.format(lineLength) }} м</b></span
        >
        <span
          >Мощность <b>{{ format.format(data.info.max_depth) }} м</b></span
        >
        <span
          >Ближайшие скважины <b>{{ data.wells.length }}</b></span
        >
      </div>
    </template>
    <template #layers>
      <div class="legend" aria-label="Легенда слоёв">
        <label
          v-for="{ key, lith, color } in materials"
          :key="key"
          class="material"
          :title="lith.comment"
        >
          <input type="checkbox" :checked="!hidden.has(key)" @change="toggleMaterial(key)" />
          <span class="sample" :style="{ backgroundColor: color }" title="Обозначение в 2D-профиле">
            <img
              v-if="images.has(lith.fill_pattern)"
              :src="images.get(lith.fill_pattern).src"
              alt=""
            />
          </span>
          <span
            class="material-color"
            :style="{ backgroundColor: color }"
            title="Цвет слоя в 3D-модели"
            aria-hidden="true"
          />
          <span>{{ lith.name }}</span>
        </label>
      </div>
    </template>
    <template #profile>
      <div class="section-chart-view">
        <ProfileScaleControls
          v-model:horizontal="horizontalScale"
          v-model:vertical="verticalScale"
          label="Масштаб 2D-профиля"
        />
        <div
          class="chart"
          role="region"
          tabindex="0"
          aria-label="Продольный геологический профиль со скважинами. Расстояние и глубина в метрах."
          @scroll.passive="scrollChart"
        >
          <div class="chart-window">
            <q-resize-observer :debounce="0" @resize="resizeChart" />
            <KStage :config="{ width: plotWidth, height: plotHeight }">
              <KLayer :config="{ listening: false }">
                <KText :config="{ ...textStyle, x: 8, y: 4, text: 'Глубина, м' }" />
                <template v-for="tick in visiblePlot.yTicks" :key="tick.value">
                  <KLine
                    :config="{
                      points: [chart.plotLeft, tick.y, visiblePlot.right, tick.y],
                      stroke: '#dce1e5',
                      strokeWidth: 1,
                    }"
                  />
                  <KText
                    :config="{
                      ...textStyle,
                      x: 0,
                      y: tick.y - 6,
                      width: chart.plotLeft - 7,
                      align: 'right',
                      text: format.format(tick.value),
                    }"
                  />
                </template>
                <template v-for="tick in visiblePlot.xTicks" :key="tick.value">
                  <KLine
                    :config="{
                      points: [tick.x, visiblePlot.top, tick.x, visiblePlot.bottom + 4],
                      stroke: '#e8ebee',
                      strokeWidth: 1,
                    }"
                  />
                  <KText
                    :config="{
                      ...textStyle,
                      x: Math.min(tick.x - 32, plotWidth - 64),
                      y: visiblePlot.bottom + 7,
                      width: 64,
                      align: 'center',
                      text: format.format(tick.value),
                    }"
                  />
                </template>
                <KText
                  :config="{
                    ...textStyle,
                    x: chart.plotLeft,
                    y: visiblePlot.bottom + 28,
                    text: 'Расстояние по линии, м',
                  }"
                />
              </KLayer>
              <KLayer :config="{ listening: false }">
                <KGroup :config="visiblePlot.clip">
                  <KGroup :config="{ x: -scrollX, y: -scrollY }">
                    <KLine
                      v-for="(path, index) in paths"
                      :key="index"
                      :config="{
                        name: path.well ? 'profile-well' : 'profile-layer',
                        visible: !hidden.has(path.key),
                        points: path.points,
                        closed: true,
                        fill: path.fill,
                        fillPriority: images.has(path.pattern) ? 'pattern' : 'color',
                        fillPatternImage: images.get(path.pattern),
                        stroke: path.well ? '#1c3143' : '#76838f',
                        strokeWidth: path.well ? 1.5 : 0.8,
                      }"
                    />
                  </KGroup>
                </KGroup>
                <KGroup
                  :config="{
                    clipX: 0,
                    clipY: 0,
                    clipWidth: plotWidth,
                    clipHeight: Math.max(0, visiblePlot.bottom + 1),
                  }"
                >
                  <KGroup :config="{ x: -scrollX, y: -scrollY }">
                    <template v-for="(well, index) in chart.wells" :key="index">
                      <KText
                        :config="{
                          ...textStyle,
                          x: well.labelX,
                          y: chart.plotTop - 18 - 15 * well.row,
                          width: well.labelWidth,
                          align: 'center',
                          text: well.name,
                          wrap: 'none',
                          ellipsis: true,
                        }"
                      />
                      <KLine
                        :config="{
                          points: [
                            well.marker,
                            chart.plotTop - 5,
                            well.marker,
                            well.hasLayers ? chart.plotTop : chart.y(well.depth),
                          ],
                          stroke: '#1c3143',
                          strokeWidth: 1,
                        }"
                      />
                    </template>
                  </KGroup>
                </KGroup>
              </KLayer>
            </KStage>
          </div>
          <div
            aria-hidden="true"
            :style="{
              width: chart.sheetWidth + 'px',
              height: Math.max(0, chart.sheetHeight - plotHeight) + 'px',
            }"
          />
        </div>
      </div>
    </template>
    <template #scene>
      <SectionSceneControls
        :data="data"
        :line="line"
        :hidden-lithologies="hidden"
        :station-step="chart.xTicks.step"
      />
    </template>
  </ProfileWorkspace>
</template>

<script setup>
import { computed, defineAsyncComponent, shallowReactive, shallowRef, watch } from 'vue'
import {
  Stage as KStage,
  Layer as KLayer,
  Group as KGroup,
  Line as KLine,
  Text as KText,
} from 'vue-konva'
import { chainageOf, lithColor, textureUrl } from './profile'

import ProfileWorkspace from './ProfileWorkspace.vue'
import ProfileScaleControls from './ProfileScaleControls.vue'

const SectionSceneControls = defineAsyncComponent(() => import('./SectionSceneControls.vue'))
const props = defineProps({
  data: { type: Object, required: true },
  line: { type: Array, required: true },
})

const plotWidth = shallowRef(650)
const plotHeight = shallowRef(320)
const horizontalScale = shallowRef(1)
const verticalScale = shallowRef(null)
const scrollX = shallowRef(0)
const scrollY = shallowRef(0)
const hidden = shallowRef(new Set())
const images = shallowReactive(new Map())
const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const textStyle = { fontFamily: 'Inter, Segoe UI, sans-serif', fontSize: 12, fill: '#1c3143' }
const lithKey = (lith) => JSON.stringify([lith.name, lith.fill_pattern])

const polygons = computed(() => [
  ...props.data.profile.map((lith) => ({ lith, well: false })),
  ...props.data.wells.flatMap((well) => well.lits.map((lith) => ({ lith, well: true }))),
])
const materials = computed(() => {
  const unique = new Map()
  for (const { lith } of polygons.value) {
    const key = lithKey(lith)
    if (!unique.has(key)) unique.set(key, { key, lith, color: lithColor(lith) })
  }
  return [...unique.values()]
})

watch(
  materials,
  (entries, _, onCleanup) => {
    hidden.value = new Set(entries.filter(({ key }) => hidden.value.has(key)).map(({ key }) => key))
    images.clear()
    const pending = []
    const patterns = new Set(entries.map(({ lith }) => lith.fill_pattern).filter(Boolean))
    for (const pattern of patterns) {
      const url = textureUrl(pattern)
      if (!url) continue
      const image = new Image()
      pending.push(image)
      image.onload = () => images.set(pattern, image)
      image.src = url
    }
    onCleanup(() => {
      for (const image of pending) image.onload = null
    })
  },
  { immediate: true },
)

function resizeChart({ width, height }) {
  if (width > 0 && height > 0) {
    plotWidth.value = width
    plotHeight.value = height
  }
}

function scrollChart({ currentTarget }) {
  scrollX.value = currentTarget.scrollLeft
  scrollY.value = currentTarget.scrollTop
}

function toggleMaterial(key) {
  const next = new Set(hidden.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  hidden.value = next
}

const lineLength = computed(() =>
  props.line.reduce(
    (sum, point, index, line) =>
      index ? sum + Math.hypot(point[0] - line[index - 1][0], point[1] - line[index - 1][1]) : sum,
    0,
  ),
)

const domain = computed(() => {
  let left = 0,
    right = lineLength.value,
    top = 0,
    bottom = props.data.info.max_depth
  for (const well of props.data.wells) bottom = Math.max(bottom, well.depth)
  for (const { lith } of polygons.value) {
    for (const [station, depth] of lith.vertex_list) {
      left = Math.min(left, station)
      right = Math.max(right, station)
      top = Math.min(top, depth)
      bottom = Math.max(bottom, depth)
    }
  }
  return { left, right, top, bottom }
})

function ticks(min, max, count) {
  const raw = (max - min) / Math.max(1, count)
  if (!(raw > 0)) return { values: [min], step: 1 }
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 5, 10].find((factor) => factor * magnitude >= raw) ?? 10) * magnitude
  const values = []
  for (let i = Math.ceil(min / step); i <= Math.floor(max / step); i++) values.push(i * step)
  return { values, step }
}

const stations = computed(() =>
  props.data.wells
    .map((well) => ({
      name: well.name,
      depth: well.depth,
      station: chainageOf([well.point_x, well.point_y], props.line),
      hasLayers: well.lits.length > 0,
    }))
    .sort((a, b) => a.station - b.station),
)

const chart = computed(() => {
  const width = plotWidth.value
  const plotLeft = 54
  const graphWidth = Math.max(1, width - 18 - plotLeft) * horizontalScale.value
  const plotRight = plotLeft + graphWidth
  const { left, right, top, bottom } = domain.value
  const x = (value) => plotLeft + ((value - left) * (plotRight - plotLeft)) / (right - left || 1)
  // Stagger nearby well labels while keeping their markers at the projected stations.
  const rowEnds = []
  const wells = stations.value.map((well) => {
    const marker = x(well.station)
    const labelWidth = Math.max(1, Math.min(width - 8, Math.max(50, well.name.length * 8 + 8)))
    const labelX = Math.max(4, Math.min(marker - labelWidth / 2, plotRight + 14 - labelWidth))
    let row = rowEnds.findIndex((end) => end + 4 < labelX)
    if (row === -1) row = rowEnds.length
    rowEnds[row] = labelX + labelWidth
    return { ...well, marker, labelX, labelWidth, row }
  })
  const plotTop = 33 + rowEnds.length * 15
  const fittedHeight = Math.max(40, plotHeight.value - 48 - plotTop)
  const graphHeight = fittedHeight * (verticalScale.value ?? 1)
  const plotBottom = plotTop + graphHeight
  const y = (value) => plotTop + ((value - top) * graphHeight) / (bottom - top || 1)
  return {
    sheetWidth: Math.ceil(plotRight + 18),
    sheetHeight: Math.ceil(plotBottom + 48),
    x,
    y,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    wells,
    xTicks: ticks(0, right, Math.floor((plotRight - plotLeft) / 82)),
    yTicks: ticks(top, bottom, Math.max(2, Math.floor(graphHeight / 45))).values,
  }
})

// Keep axes and labels at the viewport edges while the section moves underneath.
const visiblePlot = computed(() => {
  const layout = chart.value
  const top = Math.max(20, layout.plotTop - scrollY.value)
  const bottom = Math.min(plotHeight.value - 48, layout.plotBottom - scrollY.value)
  const right = Math.min(plotWidth.value - 18, layout.plotRight - scrollX.value)
  return {
    top,
    bottom,
    right,
    clip: {
      clipX: layout.plotLeft - 1,
      clipY: top,
      clipWidth: Math.max(0, right - layout.plotLeft + 2),
      clipHeight: Math.max(0, bottom - top + 1),
    },
    xTicks: layout.xTicks.values
      .map((value) => ({ value, x: layout.x(value) - scrollX.value }))
      .filter((tick) => tick.x >= layout.plotLeft && tick.x <= right + 1),
    yTicks: layout.yTicks
      .map((value) => ({ value, y: layout.y(value) - scrollY.value }))
      .filter((tick) => tick.y >= top && tick.y <= bottom + 1),
  }
})

const paths = computed(() =>
  polygons.value.map(({ lith, well }) => ({
    key: lithKey(lith),
    pattern: lith.fill_pattern,
    points: lith.vertex_list.flatMap(([station, depth]) => [
      chart.value.x(station),
      chart.value.y(depth),
    ]),
    fill: lithColor(lith),
    well,
  })),
)
</script>

<style scoped lang="scss" src="../../css/section-profile.scss"></style>
