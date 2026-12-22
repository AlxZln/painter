<template>
  <aside class="map-attributes" aria-label="Атрибуты скважины">
    <header>
      <h2>Атрибуты скважины</h2>
      <q-btn
        flat
        dense
        round
        type="button"
        icon="close"
        title="Закрыть атрибуты"
        aria-label="Закрыть атрибуты"
        @click="$emit('close')"
      />
    </header>
    <div class="attribute-body">
      <p v-if="status" role="status">{{ status }}</p>
      <template v-else-if="well">
        <h3 v-if="well.name">{{ well.name }}</h3>
        <dl>
          <template v-for="[key, value] in attributes" :key="key">
            <dt>{{ titles[key] ?? key }}</dt>
            <dd>{{ value }}</dd>
          </template>
        </dl>
        <template v-if="Array.isArray(well.lits) && well.lits.length">
          <h3>Литология</h3>
          <ul>
            <li v-for="(layer, i) in well.lits" :key="i">{{ layer.comment || layer.name }}</li>
          </ul>
        </template>
      </template>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ well: Object, status: String })
defineEmits(['close'])
const titles = {
  well_x: 'X скважины',
  well_y: 'Y скважины',
  depth: 'Глубина, м',
  abs_otm: 'Абсолютная отметка, м',
  point_x: 'X проекции',
  point_y: 'Y проекции',
}
const attributes = computed(() =>
  Object.entries(props.well ?? {}).filter(
    ([key, value]) => key !== 'name' && value != null && typeof value !== 'object',
  ),
)
</script>

<style scoped lang="scss" src="../../css/map-well-attributes.scss"></style>
