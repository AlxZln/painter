<template>
  <aside class="workflow map-panel" :aria-label="title">
    <header class="row items-center justify-between">
      <h2>{{ title }}</h2>
      <q-btn
        dense
        flat
        round
        :icon="folded ? 'expand_more' : 'expand_less'"
        :aria-label="folded ? 'Развернуть параметры' : 'Свернуть параметры'"
        @click="folded = !folded"
      />
    </header>
    <div v-show="!folded" class="workflow-body">
      <div class="text-caption text-grey-8">Демонстрационный режим</div>
      <template v-if="search">
        <details>
          <summary>Критерии поиска</summary>
          <div class="text-caption text-right">Буфер, м</div>
          <div v-for="name in criteria" :key="name" class="criterion">
            <label
              ><input type="checkbox" v-model="params.criteria" :value="name" /> {{ name }}</label
            >
            <input
              type="number"
              min="0"
              v-model.number="params.buffers[name]"
              :aria-label="'Буфер в метрах — ' + name"
              :disabled="!params.criteria.includes(name)"
            />
          </div>
        </details>
        <q-btn outline no-caps label="Нанести запретную зону" @click="drawArea" />
        <fieldset>
          <legend>Радиусы поиска</legend>
          <label>Основной, м<input type="number" v-model.number="params.radius" min="1" /></label>
          <label
            >Дополнительный, м<input type="number" v-model.number="params.extra" min="1"
          /></label>
          <label
            >Число дополнительных<input
              type="number"
              v-model.number="params.count"
              min="0"
              max="10"
          /></label>
          <q-btn
            outline
            no-caps
            label="Указать центр радиусов"
            :disable="!validRadii"
            @click="drawCenter"
          />
        </fieldset>
        <fieldset>
          <legend>Участки поиска</legend>
          <label
            >Мин. площадь, га<input type="number" min="0" v-model.number="params.area"
          /></label>
          <label>Шаг сетки, м<input type="number" min="1" v-model.number="params.step" /></label>
          <label
            >Мощность, м<input type="number" min="0" v-model.number="params.thickness"
          /></label>
          <label
            >Классификация<select v-model="params.classification">
              <option>Нет</option>
              <option>По мощности</option>
            </select></label
          >
          <q-btn
            outline
            no-caps
            label="Выделить участок поиска"
            :disable="!hasCenter || !validSites"
            @click="drawSite"
          />
        </fieldset>
        <fieldset>
          <legend>Оформление схемы</legend>
          <label>Название<input v-model.trim="params.name" /></label>
          <label
            >Масштаб<select v-model="params.scale">
              <option>1:25000</option>
              <option>1:50000</option>
              <option>1:100000</option>
            </select></label
          >
          <label
            >Формат<select v-model="params.sheet">
              <option>А4</option>
              <option>А3</option>
            </select></label
          >
          <label
            >Ориентация<select v-model="params.orientation">
              <option>Альбомная</option>
              <option>Книжная</option>
            </select></label
          >
          <q-btn
            unelevated
            color="teal-9"
            no-caps
            label="Построить схему"
            :disable="!hasSite || !params.name"
            @click="finishSearch"
          />
        </fieldset>
      </template>
      <template v-else>
        <fieldset>
          <legend>Контур подсчёта</legend>
          <q-btn outline no-caps label="Нанести контур" @click="drawArea" />
        </fieldset>
        <fieldset>
          <legend>Параметры запасов</legend>
          <label
            >Грунт<select v-model="params.soil">
              <option>Песок</option>
              <option>Супесь</option>
              <option>Суглинок</option>
            </select></label
          >
          <label
            >Мощность, м<input type="number" min="0" v-model.number="params.thickness"
          /></label>
          <q-btn
            unelevated
            color="teal-9"
            no-caps
            label="Подсчитать запасы"
            :disable="!hasArea || !(params.thickness > 0)"
            @click="finishReserves"
          />
        </fieldset>
      </template>
      <p v-if="message" class="result" role="status">{{ message }}</p>
    </div>
  </aside>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import Feature from 'ol/Feature.js'
import Circle from 'ol/geom/Circle.js'
import { getPointResolution } from 'ol/proj.js'
import { getArea } from 'ol/sphere.js'
import VectorSource from 'ol/source/Vector.js'
import VectorLayer from 'ol/layer/Vector.js'

const props = defineProps({ kind: String, active: Boolean, map: Object })
const emit = defineEmits(['draw'])
const search = props.kind === 'search'
const title = search ? 'Схема поиска' : 'Подсчёт запасов'
const folded = ref(false)
const message = ref('')
const hasArea = ref(false),
  hasCenter = ref(false),
  hasSite = ref(false)
const criteria = [
  'Лицензионные участки',
  'Населённые пункты',
  'Промышленные объекты',
  'Трубопроводы',
  'ЛЭП',
  'Дороги',
  'Водоохранные зоны',
]
const params = reactive({
  criteria: [...criteria],
  buffers: Object.fromEntries(criteria.map((name) => [name, 50])),
  radius: 1000,
  extra: 500,
  count: 3,
  area: 10,
  step: 500,
  thickness: 15,
  classification: 'Нет',
  name: 'Схема поиска',
  scale: '1:50000',
  sheet: 'А4',
  orientation: 'Альбомная',
  soil: 'Песок',
})
const validRadii = computed(
  () =>
    params.radius > 0 &&
    params.extra > 0 &&
    Number.isInteger(params.count) &&
    params.count >= 0 &&
    params.count <= 10,
)
const validSites = computed(() => params.area > 0 && params.step > 0 && params.thickness > 0)
const source = new VectorSource()
const layer = new VectorLayer({
  source,
  style: {
    'stroke-color': ['match', ['get', 'role'], 'zone', '#b44835', 'radii', '#337ca1', '#78652f'],
    'fill-color': [
      'match',
      ['get', 'role'],
      'zone',
      'rgba(180,72,53,.17)',
      'radii',
      'rgba(51,124,161,.035)',
      'rgba(163,138,63,.24)',
    ],
    'stroke-width': 2,
    'text-value': ['coalesce', ['get', 'caption'], ''],
    'text-font': '600 13px Roboto, sans-serif',
    'text-fill-color': '#273a31',
    'text-stroke-color': '#fff',
    'text-stroke-width': 3,
  },
})
props.map.addLayer(layer)
watch(
  () => props.active,
  (active) => layer.setVisible(active),
  { immediate: true },
)
onBeforeUnmount(() => props.map.removeLayer(layer))
watch(params, () => {
  message.value = ''
  for (const feature of source.getFeatures()) feature.unset('caption')
})
function remove(role) {
  for (const f of source.getFeatures()) if (f.get('role') === role) source.removeFeature(f)
}
function polygon(role, done) {
  emit('draw', 'Polygon', (feature) => {
    remove(role)
    feature.set('role', role)
    source.addFeature(feature)
    done()
  })
}
function resetSite() {
  remove('site')
  hasSite.value = false
  message.value = ''
}
watch(
  () => [params.radius, params.extra, params.count],
  () => {
    remove('radii')
    hasCenter.value = false
    resetSite()
  },
)
watch(
  () => [
    params.area,
    params.step,
    params.thickness,
    params.classification,
    ...params.criteria,
    ...Object.values(params.buffers),
  ],
  resetSite,
)
function drawArea() {
  polygon(search ? 'zone' : 'reserve', () => {
    resetSite()
    hasArea.value = true
    message.value = search ? 'Запретная зона нанесена.' : 'Контур подсчёта нанесён.'
  })
}
function drawCenter() {
  emit('draw', 'Point', (feature) => {
    if (!validRadii.value) return
    remove('radii')
    resetSite()
    const center = feature.getGeometry().getCoordinates()
    const unit = getPointResolution(props.map.getView().getProjection(), 1, center, 'm')
    for (let i = 0; i <= params.count; i++) {
      source.addFeature(
        new Feature({
          role: 'radii',
          geometry: new Circle(center, (params.radius + i * params.extra) / unit),
        }),
      )
    }
    hasCenter.value = true
    message.value = 'Радиусы поиска нанесены.'
  })
}
function drawSite() {
  polygon('site', () => {
    hasSite.value = true
    message.value = 'Участок поиска отмечен.'
  })
}
function finishSearch() {
  source
    .getFeatures()
    .find((f) => f.get('role') === 'site')
    .set('caption', params.name + ' · ' + params.scale)
  message.value =
    params.name +
    ' · ' +
    params.sheet +
    ' · ' +
    params.orientation +
    ' · ' +
    params.scale +
    '. Критериев поиска: ' +
    params.criteria.length +
    '.'
}
function finishReserves() {
  const contour = source.getFeatures().find((f) => f.get('role') === 'reserve')
  const area = getArea(contour.getGeometry(), { projection: props.map.getView().getProjection() })
  const volume = Math.round(area * params.thickness).toLocaleString('ru-RU')
  contour.set('caption', params.soil + ' · ' + volume + ' м³ (демо)')
  message.value =
    params.soil +
    ' · площадь ' +
    (area / 10000).toFixed(2) +
    ' га · пример объёма ' +
    volume +
    ' м³.'
}
</script>
<style scoped>
.workflow header {
  display: flex;
  padding: 7px 12px;
  border-bottom: 1px solid #d6dfdc;
}
h2 {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.4;
  margin: 0;
}
.workflow-body {
  padding: 10px 12px;
  display: grid;
  gap: 12px;
  overflow: auto;
  min-height: 0;
}
details summary {
  cursor: pointer;
  font-weight: 550;
}
.criterion {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}
.criterion input[type='number'] {
  width: 64px;
}
fieldset {
  margin: 0;
  padding: 9px 0 0;
  border: 0;
  border-top: 1px solid #d1dbd6;
  display: grid;
  gap: 7px;
  min-width: 0;
}
legend {
  font-weight: 600;
  padding: 0 6px 0 0;
}
fieldset label {
  display: grid;
  grid-template-columns: 1fr 105px;
  align-items: center;
  gap: 6px;
}
input,
select {
  min-width: 0;
  border: 1px solid #aebfb7;
  border-radius: 4px;
  padding: 4px;
  color: #21382f;
  background: white;
}
.result {
  background: #e8f4ee;
  padding: 8px;
  margin: 0;
}
</style>
