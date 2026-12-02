<template>
  <q-page class="flex flex-center">
    <div class="column items-center">
      <img
        alt="Quasar logo"
        src="~@/assets/quasar-logo-vertical.svg"
        style="width: 200px; height: 200px"
      />

      <q-btn class="q-mt-md" color="primary" to="/second" label="Go to Second Page" no-caps />
      <q-btn
        class="q-mt-md"
        color="primary"
        icon="map"
        label="Карта разрезов"
        no-caps
        @click="openMap"
      />
      <span v-if="mapBlocked" class="q-mt-sm text-negative" role="alert">
        Разрешите всплывающие окна для этого сайта и нажмите «Карта разрезов» ещё раз.
      </span>
      <q-btn
        class="q-mt-md"
        color="primary"
        icon="layers"
        label="Схема скважины"
        no-caps
        @click="showWell = true"
      />
    </div>
    <q-dialog v-model="showWell" aria-labelledby="well-title">
      <q-card class="well-dialog column no-wrap">
        <q-toolbar>
          <q-toolbar-title id="well-title">Схема скважины {{ well.message.name }}</q-toolbar-title>
          <q-btn v-close-popup flat round dense icon="close" aria-label="Закрыть" />
        </q-toolbar>
        <q-separator />
        <div class="well-controls">
          <label
            >Вертикальный масштаб
            <select v-model="scaleChoice">
              <option :value="null">Авто</option>
              <option v-for="n in scales" :key="n" :value="n">1:{{ n }}</option>
              <option value="custom">Другой…</option>
            </select>
          </label>
          <label v-if="scaleChoice === 'custom'"
            >1 :
            <input
              type="number"
              min="25"
              max="500"
              step="1"
              v-model.number="customScale"
              aria-label="Знаменатель масштаба"
          /></label>
          <span v-if="!validScale" role="status">Введите целое число от 25 до 500</span>
          <q-btn
            flat
            no-caps
            icon="print"
            label="Печать"
            :disable="!validScale || !wellDiagram?.readyToExport"
            @click="wellDiagram.print()"
          />
          <q-btn
            flat
            no-caps
            icon="file_download"
            label="Сохранить PNG"
            :disable="!validScale || !wellDiagram?.readyToExport"
            :loading="savingImage"
            @click="saveImage"
          />
          <span v-if="saveFailed" class="text-negative" role="alert"
            >Не удалось сохранить изображение.</span
          >
        </div>
        <div class="well-viewport scroll">
          <q-resize-observer
            @resize="({ height }) => (availableHeight = Math.max(100, height - 30))"
          />
          <WellDiagram
            ref="wellDiagram"
            :data="well"
            :texture-base="textureBase"
            :denominator="validScale ? denominator : null"
            :available-height="availableHeight"
          />
        </div>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { computed, ref } from 'vue'
import { exportFile } from 'quasar'
import { useRouter } from 'vue-router'
import { mapWindowName } from '@/router/mapWindow'
import WellDiagram from '@/components/WellDiagram.vue'
import well from '@/data/well-example.json'

const showWell = ref(false)
const wellDiagram = ref(null)
const savingImage = ref(false)
const saveFailed = ref(false)

async function saveImage() {
  if (savingImage.value || !validScale.value || !wellDiagram.value?.readyToExport) return
  savingImage.value = true
  saveFailed.value = false
  try {
    const blob = await wellDiagram.value.createPng()
    const filename = ['Схема скважины', well.message.name].filter(Boolean).join(' ') + '.png'
    saveFailed.value = exportFile(filename, blob, 'image/png') !== true
  } catch {
    saveFailed.value = true
  } finally {
    savingImage.value = false
  }
}
const scales = [25, 50, 75, 100, 150, 200, 250, 300, 400, 500]
const scaleChoice = ref(null)
const customScale = ref(125)
const denominator = computed(() =>
  scaleChoice.value === 'custom' ? customScale.value : scaleChoice.value,
)
const validScale = computed(
  () =>
    denominator.value === null ||
    (Number.isInteger(denominator.value) && denominator.value >= 25 && denominator.value <= 500),
)
const availableHeight = ref(690)
const textureBase = import.meta.env.BASE_URL + 'well-textures/'
const router = useRouter()
const mapBlocked = ref(false)

function openMap() {
  const url = new URL(router.resolve('/map').href, document.baseURI)
  // An empty URL reuses the named window without reloading its drawing.
  const { availWidth, availHeight } = window.screen
  const mapWindow = window.open(
    '',
    mapWindowName,
    `popup,width=${availWidth},height=${availHeight}`,
  )
  mapBlocked.value = !mapWindow
  if (!mapWindow) return

  if (mapWindow.location.href !== url.href) mapWindow.location.replace(url.href)
  mapWindow.focus()
}
</script>

<style scoped>
.well-dialog {
  width: max-content;
  max-width: 96vw;
  height: 92vh;
  max-height: 92vh;
}
.well-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 6px 12px;
}
.well-controls select,
.well-controls input {
  font: inherit;
  padding: 4px;
}
.well-controls input {
  width: 5em;
}
.well-viewport {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 6px;
}
</style>
