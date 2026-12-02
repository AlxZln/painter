<template>
  <div class="profile">
    <aside>
      <h2>Слои разреза</h2>
      <label v-for="layer in section.layers" :key="layer.id" class="legend-row">
        <input v-model="visible" type="checkbox" :value="layer.id" />
        <span class="swatch" :style="{ backgroundColor: layer.color }"></span>{{ layer.name }}
      </label>
    </aside>
    <main>
      <h2>Продольный профиль</h2>
      <div class="plot">
        <q-resize-observer @resize="({ width }) => (plotWidth = Math.max(width, 420))" />
        <KStage :config="{ width: plotWidth, height: 282 }">
          <KLayer :config="{ listening: false }">
            <KText :config="{ x: 8, y: 4, text: 'Глубина, м', fontSize: 12 }" />
            <template v-for="layer in shown" :key="layer.id">
              <KLine
                v-for="(polygon, i) in layer.polygons"
                :key="i"
                :config="{
                  points: polygon.flatMap(([distance, depth]) => [x(distance), y(depth)]),
                  closed: true,
                  fill: layer.color,
                  stroke: '#4b493c',
                  strokeWidth: 1,
                }"
              />
            </template>
            <template v-for="tick in [0, 1, 2, 3, 4]" :key="tick">
              <KText
                :config="{
                  x: 0,
                  width: 37,
                  align: 'right',
                  y: y((profile.depth * tick) / 4) - 6,
                  text: format((profile.depth * tick) / 4),
                  fontSize: 11,
                }"
              />
              <KText
                :config="{
                  x: x((profile.length * tick) / 4) - 30,
                  width: 60,
                  align: 'center',
                  y: 237,
                  text: format((profile.length * tick) / 4),
                  fontSize: 11,
                }"
              />
            </template>
            <KLine
              :config="{
                points: [45, 45, 45, 230, x(profile.length), 230],
                stroke: '#495955',
                strokeWidth: 1,
              }"
            />
            <template v-for="(well, i) in profile.wells" :key="i">
              <KLine
                :config="{
                  points: [x(well.distance), 45, x(well.distance), y(well.depth)],
                  stroke: '#273b36',
                  strokeWidth: 3,
                }"
              />
              <KText
                :config="{
                  x: x(well.distance) - 36,
                  y: 24,
                  width: 72,
                  align: 'center',
                  text: well.name,
                  fontSize: 11,
                }"
              />
            </template>
            <KText :config="{ x: 45, y: 260, text: 'Расстояние по контуру, м', fontSize: 12 }" />
          </KLayer>
        </KStage>
      </div>
      <h2>Трёхмерная модель</h2>
      <SectionScene
        :layers="shown"
        :camera="section.scene.camera"
        :wells="section.scene.wells ?? []"
      />
    </main>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { Stage as KStage, Layer as KLayer, Text as KText, Line as KLine } from 'vue-konva'
import SectionScene from './SectionScene.vue'

const props = defineProps({ section: { type: Object, required: true } })
const profile = computed(() => props.section.profile)
const visible = ref(props.section.layers.map((layer) => layer.id))
const shown = computed(() =>
  props.section.layers.filter((layer) => visible.value.includes(layer.id)),
)
const plotWidth = ref(800)
const format = (value) => value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
const x = (distance) => 45 + (distance / profile.value.length) * (plotWidth.value - 85)
const y = (depth) => 45 + (depth / profile.value.depth) * 185
</script>

<style scoped>
.profile {
  display: grid;
  grid-template-columns: minmax(140px, 190px) minmax(0, 1fr);
  gap: 24px;
  padding: 20px;
  align-items: start;
}
h2 {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.4;
  margin: 0 0 12px;
}
.legend-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0;
  cursor: pointer;
}
.swatch {
  width: 18px;
  height: 13px;
  border: 1px solid #0003;
}
input {
  accent-color: #00695c;
}
.plot {
  border: 1px solid #d6ddd9;
  position: relative;
  overflow-x: auto;
  margin-bottom: 20px;
}
@media (max-width: 700px) {
  .profile {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    padding: 12px;
  }
  .legend-row {
    display: inline-flex;
    margin: 3px 14px 0 0;
  }
}
</style>
