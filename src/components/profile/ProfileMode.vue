<template>
  <div class="drawing-tools">
    <q-btn
      outline
      dense
      no-caps
      color="primary"
      :icon="drawing ? 'close' : 'timeline'"
      :label="drawing ? 'Отменить рисование' : 'Нарисовать линию'"
      @click="toggleDrawing"
    />
    <q-btn
      v-if="line && !drawing"
      flat
      dense
      no-caps
      color="negative"
      icon="delete_outline"
      label="Удалить линию"
      @click="removeLine"
    />
  </div>
  <ProfileRequestForm
    v-model:radius="radius"
    v-model:step="step"
    :ready="Boolean(line) && !drawing"
    :loading="loading"
    :error="error"
    @submit="requestProfile(line)"
    @cancel="cancelRequest"
  />
  <q-dialog
    v-model="showProfile"
    maximized
    aria-labelledby="profile-title"
    @before-hide="leaveProfile"
    @hide="!showProfile && (profile = null)"
  >
    <q-card class="profile-window">
      <q-toolbar class="dialog-toolbar bg-primary text-white">
        <q-toolbar-title id="profile-title">Геологический профиль</q-toolbar-title>
        <q-btn
          v-close-popup
          flat
          dense
          round
          icon="close"
          aria-label="Закрыть профиль"
          title="Закрыть профиль"
        />
      </q-toolbar>
      <q-separator />
      <template v-if="profile">
        <ProfileRequestForm
          v-model:radius="radius"
          v-model:step="step"
          rebuild
          :loading="loading"
          :error="error"
          @submit="requestProfile(profile.request.line)"
          @cancel="cancelRequest"
        />
        <div class="profile-content">
          <SectionProfile :data="profile.message" :line="profile.request.line" />
        </div>
      </template>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { defineAsyncComponent, onDeactivated, ref, shallowRef } from 'vue'
import { useMapPanel } from '@/components/map/useMapPanel'
import ProfileRequestForm from './ProfileRequestForm.vue'
import { loadProfile } from './profile'

const { line, drawing, clearLine, showWells } = useMapPanel()
const SectionProfile = defineAsyncComponent(() => import('./SectionProfile.vue'))
const radius = ref(25)
const step = ref(500)
const profile = shallowRef(null)
const showProfile = ref(false)
const loading = ref(false)
const error = ref('')
let activeRequest

function cancelRequest() {
  activeRequest?.abort()
  activeRequest = null
  loading.value = false
}

function removeLine() {
  cancelRequest()
  error.value = ''
  clearLine()
}

function toggleDrawing() {
  cancelRequest()
  error.value = ''
  drawing.value = !drawing.value
}

async function requestProfile(selectedLine) {
  if (loading.value) return
  const request = { line: selectedLine, radius: radius.value, step: step.value }
  const controller = new AbortController()
  activeRequest = controller
  loading.value = true
  error.value = ''
  try {
    const result = await loadProfile(request, controller.signal)
    if (controller.signal.aborted) return
    profile.value = { request, message: result.message }
    showWells(result.message.wells)
    showProfile.value = true
  } catch (reason) {
    if (!controller.signal.aborted) error.value = reason.message || 'Не удалось получить профиль.'
  } finally {
    if (activeRequest === controller) {
      loading.value = false
      activeRequest = null
    }
  }
}
function leaveProfile() {
  cancelRequest()
  error.value = ''
  if (profile.value) {
    radius.value = profile.value.request.radius
    step.value = profile.value.request.step
  }
}

onDeactivated(() => {
  cancelRequest()
  showProfile.value = false
})
</script>

<style scoped lang="scss" src="../../css/profile-mode.scss"></style>
