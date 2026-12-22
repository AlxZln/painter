<template>
  <div class="profile-scale-controls" role="group" :aria-label="label">
    <label class="workbench-field">
      По горизонтали
      <select v-model="horizontal" aria-label="Масштаб по горизонтали">
        <option v-for="factor in factors" :key="factor" :value="factor">
          ×{{ format.format(factor) }}
        </option>
      </select>
    </label>
    <label class="workbench-field">
      По вертикали
      <select v-model="vertical" aria-label="Масштаб по вертикали">
        <option :value="null">Авто</option>
        <option v-for="factor in factors" :key="factor" :value="factor">
          ×{{ format.format(factor) }}
        </option>
      </select>
    </label>
    <slot />
  </div>
</template>

<script setup>
defineProps({
  label: { type: String, required: true },
})
const horizontal = defineModel('horizontal', { type: Number, required: true })
const vertical = defineModel('vertical', { type: [Number, null], required: true })
const factors = [0.25, 0.5, 1, 2, 5, 10, 20]
const format = new Intl.NumberFormat('ru-RU')
</script>

<style scoped lang="scss" src="../../css/profile-scale-controls.scss"></style>
