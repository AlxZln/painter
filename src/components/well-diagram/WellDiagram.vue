<template>
  <div v-if="diagram" role="img" aria-label="Литологический разрез скважины">
    <KStage
      ref="stage"
      :config="{
        width: Math.ceil(diagram.width) + 2,
        height: Math.ceil(diagram.drawingHeight) + 2,
      }"
    >
      <KLayer :config="{ x: 1, y: 1, listening: false }">
        <KGroup
          v-for="(cell, index) in diagram.cells"
          :key="index"
          :config="{ x: cell.x, y: cell.y }"
        >
          <KLine
            v-if="cell.outline"
            :config="{
              name: 'well-shelf',
              points: cell.outline,
              closed: true,
              fill: 'white',
              stroke: '#414747',
              strokeWidth: 0.8,
            }"
          />
          <KRect
            v-else
            :config="{
              width: cell.width,
              height: cell.height,
              fill: cell.header ? '#f3f5f5' : 'white',
              fillPriority: textures.get(cell.texture) ? 'pattern' : 'color',
              fillPatternImage: textures.get(cell.texture) || undefined,
              stroke: '#414747',
              strokeWidth: 0.8,
            }"
          />
          <KText
            v-if="cell.waterY == null && (cell.text != null || textures.get(cell.texture) === null)"
            :config="label(cell)"
          />
        </KGroup>
        <KRect
          :config="{
            name: 'well-frame',
            width: diagram.width,
            height: diagram.height,
            stroke: '#414747',
            strokeWidth: 1,
          }"
        />
      </KLayer>
      <KLayer :config="{ x: 1, y: 1, listening: false }">
        <KGroup v-if="diagram.ruler" :config="{ x: diagram.ruler.x, y: diagram.ruler.y }">
          <KGroup v-for="band in diagram.ruler.bands" :key="band.y" :config="{ y: band.y }">
            <KRect
              :config="{
                width: 5,
                height: band.height,
                fill: band.black ? '#161616' : '#fff',
                stroke: '#161616',
                strokeWidth: 0.6,
              }"
            />
            <template v-if="band.label">
              <KLine
                :config="{
                  points: [5, band.height, 9, band.height],
                  stroke: '#161616',
                  strokeWidth: 1,
                }"
              />
              <KText
                :config="{
                  x: 10,
                  y: band.height - 11,
                  text: band.label,
                  fontSize: 11,
                  fill: '#161616',
                }"
              />
            </template>
          </KGroup>
        </KGroup>
        <KGroup
          v-for="cell in waterMarks"
          :key="cell.x + '/' + cell.y"
          :config="{ x: cell.x, y: cell.y + cell.waterY }"
        >
          <KLine :config="{ points: [0, 0, cell.width, 0], stroke: '#414747', strokeWidth: 1 }" />
          <KText
            :config="{
              width: cell.width,
              y: cell.y + cell.waterY < diagram.bodyTop + 15 ? 2 : -15,
              text: String(cell.text),
              fontSize: 12,
              align: 'center',
              fill: '#242a2a',
            }"
          />
        </KGroup>
      </KLayer>
    </KStage>
  </div>
  <div v-else class="q-pa-md text-grey-8">Нет данных для построения схемы</div>
</template>

<script setup>
import { computed, ref, shallowReactive, watch } from 'vue'
import {
  Stage as KStage,
  Layer as KLayer,
  Group as KGroup,
  Line as KLine,
  Rect as KRect,
  Text as KText,
} from 'vue-konva'
import { layoutWell } from './wellLayout'
import { placeWellCallouts, rowText } from './wellCallouts'
import { printWellPages } from './printWellPages'

const props = defineProps({
  data: Object,
  denominator: Number,
  availableHeight: Number,
  textureBase: { type: String, default: './' },
})
const diagram = computed(() => {
  const message = props.data?.message
  return message?.cols && message?.soils
    ? placeWellCallouts(layoutWell(message, props.denominator, props.availableHeight))
    : null
})
const waterMarks = computed(() => diagram.value?.cells.filter((cell) => cell.waterY != null) ?? [])

const stage = ref(null)
const readyToExport = computed(
  () => !!stage.value && !!diagram.value && textureNames.value.every((name) => textures.has(name)),
)
function print() {
  if (readyToExport.value)
    printWellPages(stage.value.getStage(), diagram.value, props.data.message.name, {
      fitToPage: props.denominator == null,
    })
}
function createPng() {
  return stage.value.getStage().toBlob({ mimeType: 'image/png', pixelRatio: 2 })
}
defineExpose({ print, createPng, readyToExport })

const textureNames = computed(() => [
  ...new Set(
    props.data?.message?.soils?.flatMap((soil) =>
      soil.row.filter((cell) => cell?.type === 'texture' && cell.value).map((cell) => cell.value),
    ),
  ),
])
const textures = shallowReactive(new Map())
watch(
  [textureNames, () => props.textureBase],
  ([names, base], _, onCleanup) => {
    textures.clear()
    const images = []
    onCleanup(() => {
      for (const image of images) image.onload = image.onerror = null
    })
    const directory = new URL(base.endsWith('/') ? base : base + '/', document.baseURI)
    for (const name of names) {
      const image = new Image()
      image.crossOrigin = 'anonymous'
      images.push(image)
      image.onload = () => textures.set(name, image)
      image.onerror = () => textures.set(name, null)
      image.src = new URL(name, directory).href
    }
  },
  { immediate: true },
)

function label(cell) {
  if (!cell.header && cell.text != null) {
    return {
      ...rowText,
      text: String(cell.text),
      width: cell.width,
      ...cell.label,
    }
  }
  const width = cell.vertical ? cell.height : cell.width
  const height = cell.vertical ? cell.width : cell.height
  return {
    text: String(cell.text ?? '?'),
    x: cell.vertical ? cell.width : 0,
    rotation: cell.vertical ? 90 : 0,
    width,
    height,
    fontSize: Math.max(1, Math.min(13, height * 0.8)),
    fontFamily: 'Roboto, Arial, sans-serif',
    fill: '#242a2a',
    align: !cell.header && cell.width > 140 ? 'left' : 'center',
    verticalAlign: cell.header ? 'middle' : 'top',
    padding: Math.min(3, height / 10),
  }
}
</script>
