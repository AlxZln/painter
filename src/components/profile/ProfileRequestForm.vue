<template>
  <form
    class="profile-request"
    :class="{ 'profile-request--toolbar': rebuild }"
    :aria-label="rebuild ? 'Перестроение профиля' : 'Поиск скважин'"
    @submit.prevent="submit"
  >
    <h3 v-if="!rebuild">Поиск скважин</h3>
    <div class="profile-request-fields">
      <label class="workbench-field">
        Радиус, м
        <input
          v-model.number="radius"
          type="number"
          min="0"
          step="any"
          required
          :disabled="loading"
        />
      </label>
      <label class="workbench-field">
        Шаг, м
        <input
          v-model.number="step"
          type="number"
          min="0"
          step="any"
          required
          :disabled="loading"
        />
      </label>
    </div>
    <div class="profile-request-actions">
      <q-btn
        type="submit"
        unelevated
        no-caps
        no-wrap
        color="primary"
        :dense="rebuild"
        :icon="rebuild ? 'refresh' : 'layers'"
        :label="rebuild ? 'Перестроить' : 'Открыть профиль'"
        :disable="!canSubmit"
        :loading="loading"
      />
      <q-btn
        v-if="loading"
        type="button"
        flat
        no-caps
        no-wrap
        :dense="rebuild"
        color="primary"
        label="Отменить запрос"
        @click="emit('cancel')"
      />
    </div>
    <p v-if="!valid" class="profile-request-message" role="status">
      Введите радиус от нуля и шаг больше нуля.
    </p>
    <p v-if="error" class="profile-request-message text-negative" role="alert">{{ error }}</p>
  </form>
</template>

<script setup>
import { computed } from 'vue'
import { validProfileParameters } from './profile'

const props = defineProps({
  rebuild: Boolean,
  ready: { type: Boolean, default: true },
  loading: Boolean,
  error: { type: String, default: '' },
})
const radius = defineModel('radius', { type: [Number, String], required: true })
const step = defineModel('step', { type: [Number, String], required: true })
const emit = defineEmits(['submit', 'cancel'])
const valid = computed(() => validProfileParameters(radius.value, step.value))
const canSubmit = computed(() => valid.value && props.ready && !props.loading)

function submit() {
  if (canSubmit.value) emit('submit')
}
</script>

<style scoped lang="scss" src="../../css/profile-request-form.scss"></style>
