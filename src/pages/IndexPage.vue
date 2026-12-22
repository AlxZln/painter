<template>
  <q-page class="flex flex-center">
    <div class="launcher-actions">
      <q-btn
        color="primary"
        unelevated
        icon="layers"
        label="Схема скважины"
        no-caps
        @click="showWell = true"
      />
      <q-btn outline color="primary" icon="map" label="Карта" no-caps @click="openMap" />
      <span v-if="mapBlocked" class="text-negative" role="alert"
        >Разрешите открытие окна карты в браузере.</span
      >
    </div>
    <q-dialog v-model="showWell" aria-labelledby="well-title">
      <q-card class="well-dialog column no-wrap">
        <q-toolbar class="dialog-toolbar bg-primary text-white">
          <q-toolbar-title id="well-title">Схема скважины {{ well?.message.name }}</q-toolbar-title>
          <q-btn v-close-popup flat round dense icon="close" aria-label="Закрыть" title="Закрыть" />
        </q-toolbar>
        <q-separator />
        <div v-if="well" class="well-controls">
          <label class="workbench-field"
            >Вертикальный масштаб
            <select v-model="scaleChoice">
              <option :value="null">Авто</option>
              <option v-for="n in scales" :key="n" :value="n">1:{{ n }}</option>
              <option value="custom">Другой…</option>
            </select>
          </label>
          <label class="workbench-field" v-if="scaleChoice === 'custom'"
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
            no-wrap
            color="primary"
            icon="print"
            label="Печать"
            :disable="!validScale || !wellDiagram?.readyToExport"
            @click="wellDiagram.print()"
          />
          <q-btn
            flat
            no-caps
            no-wrap
            color="primary"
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
            v-if="well"
            ref="wellDiagram"
            :data="well"
            :texture-base="textureBase"
            :denominator="validScale ? denominator : null"
            :available-height="availableHeight"
          />
          <div v-else-if="wellError" class="q-pa-md text-negative" role="alert">
            {{ wellError }}
          </div>
          <div v-else class="q-pa-md row items-center q-gutter-sm" role="status">
            <q-spinner color="primary" aria-hidden="true" />
            <span>Загрузка схемы скважины…</span>
          </div>
        </div>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { exportFile } from 'quasar'
import { useRouter } from 'vue-router'
import { openMapWindow } from '@/components/map/mapWindow'
import WellDiagram from '@/components/well-diagram/WellDiagram.vue'
import { loadWell } from '@/components/well-diagram/loadWell'

const showWell = ref(false)
const router = useRouter()
const mapBlocked = ref(false)
function openMap() {
  mapBlocked.value = !openMapWindow(router.resolve({ name: 'section-map' }).href)
}
const wellDiagram = ref(null)
const well = shallowRef(null)
const wellError = ref('')
const savingImage = ref(false)
const saveFailed = ref(false)

watch(showWell, async (open, _, onCleanup) => {
  well.value = null
  wellError.value = ''
  savingImage.value = false
  saveFailed.value = false
  if (!open) return

  const controller = new AbortController()
  onCleanup(() => controller.abort())
  try {
    const data = await loadWell(import.meta.env.QCLI_WELL_URL, controller.signal)
    if (!controller.signal.aborted) well.value = data
  } catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof SyntaxError) wellError.value = 'Сервер вернул некорректный JSON схемы.'
    else if (error instanceof TypeError)
      wellError.value = 'Не удалось получить схему скважины от сервера.'
    else wellError.value = error.message
  }
})

async function saveImage() {
  const diagram = wellDiagram.value
  if (savingImage.value || !validScale.value || !diagram?.readyToExport) return
  savingImage.value = true
  saveFailed.value = false
  try {
    const blob = await diagram.createPng()
    if (diagram !== wellDiagram.value || !well.value) return
    const filename = ['Схема скважины', well.value.message.name].filter(Boolean).join(' ') + '.png'
    saveFailed.value = exportFile(filename, blob, 'image/png') !== true
  } catch {
    if (diagram === wellDiagram.value) saveFailed.value = true
  } finally {
    if (diagram === wellDiagram.value) savingImage.value = false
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
</script>

<style scoped lang="scss" src="../css/index-page.scss"></style>
