<template>
  <main class="map-page" aria-label="Карта скважин">
    <header class="map-header">
      <h1><q-icon name="map" /> Карта скважин</h1>
      <nav class="tool-nav" aria-label="Инструменты карты">
        <q-btn
          v-for="tool in mapTools"
          :key="tool.id"
          flat
          no-caps
          no-wrap
          :label="tool.label"
          :icon="tool.icon"
          color="primary"
          :class="{ selected: activeTool === tool }"
          :aria-expanded="activeTool === tool"
          aria-controls="map-tool-panel"
          @click="selectTool(tool)"
        />
      </nav>
    </header>
    <div class="workspace">
      <WellMap
        ref="wellMap"
        v-model:drawing="drawing"
        :wells="wells"
        @ready="olMap = $event"
        @line-drawn="setLine"
      />
      <aside
        v-show="activeTool"
        id="map-tool-panel"
        class="settings"
        aria-labelledby="tool-heading"
      >
        <header v-if="activeTool" class="panel-heading">
          <h2 id="tool-heading">{{ activeTool.title ?? activeTool.label }}</h2>
          <q-btn
            flat
            dense
            round
            icon="close"
            aria-label="Скрыть параметры"
            title="Скрыть параметры"
            @click="selectTool(null)"
          />
        </header>
        <KeepAlive>
          <component :is="activeTool.panel" v-if="activeTool" :key="activeTool.id" />
        </KeepAlive>
      </aside>
    </div>
    <footer>{{ mapSettings.coordinateSystemName }}</footer>
  </main>
</template>

<script setup>
import { provide, ref, shallowReadonly, shallowRef, useTemplateRef } from 'vue'
import WellMap from '@/components/map/WellMap.vue'
import { mapSettings } from '@/components/map/mapSettings'
import { mapTools } from '@/components/map/mapTools'
import { mapPanelKey } from '@/components/map/useMapPanel'

const wellMap = useTemplateRef('wellMap')
const activeTool = shallowRef(mapTools[0] ?? null)
const olMap = shallowRef(null)
const drawing = ref(false)
const line = shallowRef(null)
const wells = shallowRef([])

provide(mapPanelKey, {
  olMap: shallowReadonly(olMap),
  line: shallowReadonly(line),
  drawing,
  clearLine,
  showWells,
})

function selectTool(tool) {
  drawing.value = false
  activeTool.value = activeTool.value === tool ? null : tool
}

function setLine(coordinates) {
  line.value = coordinates
  wells.value = []
}

function clearLine() {
  wellMap.value?.clearLine()
  setLine(null)
}

function showWells(items) {
  wells.value = items
}
</script>

<style scoped lang="scss" src="../css/section-map.scss"></style>
