<template>
  <div class="profile-workspace">
    <div class="profile-workspace-tools">
      <slot name="summary" />
      <q-btn
        ref="panelMenu"
        flat
        dense
        no-caps
        icon="view_quilt"
        label="Панели"
        aria-haspopup="menu"
      >
        <q-menu
          role="menu"
          aria-label="Видимые панели"
          :transition-duration="0"
          @keydown="moveMenuFocus"
        >
          <q-list role="presentation" dense>
            <q-item
              v-for="(title, id) in panels"
              :key="id"
              clickable
              role="menuitemcheckbox"
              :data-autofocus="visible.length > 1 || !visible.includes(id) ? '' : undefined"
              :aria-checked="visible.includes(id)"
              :disable="visible.includes(id) && visible.length === 1"
              @click="togglePanel(id)"
            >
              <q-item-section avatar
                ><q-icon
                  :name="visible.includes(id) ? 'check_box' : 'check_box_outline_blank'"
                  size="18px"
              /></q-item-section>
              <q-item-section>{{ title }}</q-item-section>
            </q-item>
          </q-list>
        </q-menu>
      </q-btn>
    </div>

    <div ref="dock" class="profile-dock" :style="gridStyle">
      <q-resize-observer :debounce="0" @resize="({ width }) => (compact = width < 720)" />
      <section
        v-for="(title, id) in panels"
        :key="id"
        v-show="visible.includes(id)"
        class="profile-panel"
        :data-panel="id"
        :aria-label="title"
        :style="{ gridArea: id }"
      >
        <header class="profile-panel-titlebar">
          <h3 class="panel-heading ellipsis">{{ title }}</h3>
          <q-btn
            dense
            flat
            class="panel-action"
            :icon="maximized === id ? 'close_fullscreen' : 'open_in_full'"
            :disable="visible.length === 1 && !maximized"
            :title="maximized === id ? 'Восстановить расположение' : 'Развернуть панель'"
            :aria-label="
              (maximized === id ? 'Восстановить панель «' : 'Развернуть панель «') + title + '»'
            "
            @click="toggleMaximized(id)"
          />
          <q-btn
            dense
            flat
            class="panel-action"
            icon="close"
            :disable="visible.length === 1"
            title="Скрыть панель"
            :aria-label="'Скрыть панель «' + title + '»'"
            @click="hidePanel(id)"
          />
        </header>
        <div class="profile-panel-body"><slot :name="id" /></div>
      </section>
      <div
        v-for="split in dividers"
        :key="split.key"
        class="profile-divider"
        tabindex="0"
        role="separator"
        :style="{ gridArea: split.key }"
        :aria-label="split.side ? 'Размер первой панели' : 'Размер верхней панели'"
        :aria-orientation="split.vertical ? 'vertical' : 'horizontal'"
        :aria-valuemin="limits.min"
        :aria-valuemax="limits.max"
        :aria-valuenow="Math.round(split.value)"
        @pointerdown.prevent="beginResize($event, split.side)"
        @pointermove="moveResize"
        @lostpointercapture="resize = null"
        @keydown="resizeKey($event, split.side)"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, shallowRef, useTemplateRef } from 'vue'

const panels = {
  layers: 'Слои разреза',
  profile: '2D-профиль',
  scene: '3D-модель',
}
const panelIds = Object.keys(panels)
const hidden = shallowRef([])
const maximized = shallowRef('')
const dock = useTemplateRef('dock')
const panelMenu = useTemplateRef('panelMenu')
const compact = shallowRef(false)
const sidebarWidth = shallowRef(22)
const sidebarHeight = shallowRef(24)
const upperHeight = shallowRef(52)
const limits = { min: 12, max: 85 }
const gutter = 6

const visible = computed(() =>
  maximized.value ? [maximized.value] : panelIds.filter((id) => !hidden.value.includes(id)),
)
const sideSplit = computed(() => visible.value.includes('layers') && visible.value.length > 1)
const upperSplit = computed(
  () => visible.value.includes('profile') && visible.value.includes('scene'),
)
const sideSize = computed(() => (compact.value ? sidebarHeight.value : sidebarWidth.value))
const track = (share) => `minmax(0, ${share}fr)`

const gridStyle = computed(() => {
  const paired = upperSplit.value
  const side = sideSplit.value
  const left = sideSize.value
  const upper = upperHeight.value
  const gap = gutter + 'px'
  if (compact.value) {
    const areas = []
    const sizes = []
    const remaining = side ? 100 - left : 100
    for (const id of visible.value) {
      areas.push(`"${id}"`)
      const share =
        id === 'layers' ? left : (remaining * (id === 'profile' ? upper : 100 - upper)) / 100
      sizes.push(track(id !== 'layers' && !paired ? remaining : share))
      if ((id === 'layers' && side) || (id === 'profile' && paired)) {
        areas.push(`"${id}-split"`)
        sizes.push(gap)
      }
    }
    return {
      gridTemplateAreas: areas.join(' '),
      gridTemplateRows: sizes.join(' '),
      gridTemplateColumns: track(1),
    }
  }
  const mainRows = paired ? ['profile', 'profile-split', 'scene'] : [visible.value.at(-1)]
  const areas = mainRows.map((region) => (side ? `"layers layers-split ${region}"` : `"${region}"`))
  return {
    gridTemplateAreas: areas.join(' '),
    gridTemplateRows: paired ? `${track(upper)} ${gap} ${track(100 - upper)}` : track(1),
    gridTemplateColumns: side ? `${track(left)} ${gap} ${track(100 - left)}` : track(1),
  }
})

function togglePanel(id) {
  const shown = visible.value
  if (shown.length === 1 && shown.includes(id)) return
  const hide = shown.includes(id)
  hidden.value = panelIds.filter((key) => (key === id ? hide : !shown.includes(key)))
  maximized.value = ''
}

function toggleMaximized(id) {
  maximized.value = maximized.value === id ? '' : id
}

function moveMenuFocus(event) {
  const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End']
  if (!keys.includes(event.key)) return
  const items = [
    ...event.currentTarget.querySelectorAll('[role^="menuitem"]:not([aria-disabled="true"])'),
  ]
  if (!items.length) return
  event.preventDefault()
  const current = items.indexOf(document.activeElement)
  let next = 0
  if (event.key === 'End') next = items.length - 1
  if (event.key === 'ArrowDown') next = (current + 1) % items.length
  if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
  items[next].focus()
}

function hidePanel(id) {
  togglePanel(id)
  panelMenu.value.$el.focus()
}

let resize = null
function beginResize(event, side) {
  if (event.button !== 0 || !event.isPrimary) return
  const horizontalMotion = side && !compact.value
  const total = horizontalMotion ? dock.value.clientWidth : dock.value.clientHeight
  const spacing = horizontalMotion || !compact.value ? gutter : gutter * (visible.value.length - 1)
  const available = total - spacing
  const share = !side && compact.value && sideSplit.value ? (100 - sideSize.value) / 100 : 1
  resize = {
    axis: horizontalMotion ? 'clientX' : 'clientY',
    size: side ? sideSize.value : upperHeight.value,
    length: Math.max(1, available * share),
    side,
  }
  resize.origin = event[resize.axis]
  event.currentTarget.focus()
  event.currentTarget.setPointerCapture(event.pointerId)
}

function adjustSplit(side, value) {
  const target = side ? (compact.value ? sidebarHeight : sidebarWidth) : upperHeight
  target.value = Math.max(limits.min, Math.min(limits.max, value))
}

function moveResize(event) {
  if (!resize || !event.currentTarget.hasPointerCapture(event.pointerId)) return
  adjustSplit(
    resize.side,
    resize.size + ((event[resize.axis] - resize.origin) * 100) / resize.length,
  )
}

function resizeKey(event, side) {
  const keys = side && !compact.value ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
  const current = side ? sideSize.value : upperHeight.value
  if (keys.includes(event.key)) adjustSplit(side, current + (event.key === keys[0] ? -5 : 5))
  else if (event.key === 'Home') adjustSplit(side, limits.min)
  else if (event.key === 'End') adjustSplit(side, limits.max)
  else return
  event.preventDefault()
}

const dividers = computed(() => [
  ...(sideSplit.value
    ? [{ key: 'layers-split', side: true, vertical: !compact.value, value: sideSize.value }]
    : []),
  ...(upperSplit.value
    ? [{ key: 'profile-split', side: false, vertical: false, value: upperHeight.value }]
    : []),
])
</script>

<style scoped lang="scss" src="../../css/profile-workspace.scss"></style>
