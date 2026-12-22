<template>
  <div class="scene-workspace">
    <ProfileScaleControls
      v-model:horizontal="horizontal"
      v-model:vertical="vertical"
      label="Масштаб 3D-модели"
    >
      <span v-if="stationStep > 0">Шаг отметок {{ format.format(stationStep) }} м</span>
    </ProfileScaleControls>
    <SectionScene
      class="scene-view"
      :data="data"
      :line="line"
      :station-step="stationStep"
      :hidden-lithologies="hiddenLithologies"
      :horizontal-scale="horizontal"
      :vertical-scale="vertical"
    />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import ProfileScaleControls from './ProfileScaleControls.vue'
import SectionScene from './SectionScene.vue'

defineProps({
  data: { type: Object, required: true },
  line: { type: Array, required: true },
  hiddenLithologies: { type: Set, required: true },
  stationStep: { type: Number, required: true },
})
const horizontal = ref(1)
const vertical = ref(null)
const format = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 6 })
</script>

<style scoped lang="scss" src="../../css/scene-controls.scss"></style>
