<template>
  <div class="scene">
    <p v-if="failed" role="status">Для просмотра 3D-модели требуется WebGL.</p>
    <Renderer v-else antialias resize="parent" orbit-ctrl>
      <Camera
        :position="camera"
        :far="Math.max(2000, Math.hypot(camera.x, camera.y, camera.z) * 20)"
      />
      <Scene background="#ecf1f0">
        <Mesh v-for="mesh in meshes" :key="mesh.id">
          <BufferGeometry :attributes="mesh.attributes" />
          <BasicMaterial :color="mesh.color" :props="{ side: DoubleSide }" />
        </Mesh>
        <Cylinder
          v-for="(well, i) in wells"
          :key="i"
          :position="well.position"
          :radius-top="well.radius"
          :radius-bottom="well.radius"
          :height="well.height"
        >
          <BasicMaterial color="#384c4a" />
        </Cylinder>
      </Scene>
    </Renderer>
  </div>
</template>

<script setup>
import { computed, ref, onErrorCaptured } from 'vue'
import { Renderer, Camera, Scene, Mesh, BufferGeometry, Cylinder, BasicMaterial } from 'troisjs'
import { DoubleSide } from 'three'
const props = defineProps({ layers: Array, camera: Object, wells: Array })
const failed = ref(false)
onErrorCaptured((error) => {
  if (/webgl/i.test(error.message)) {
    failed.value = true
    return false
  }
})
const meshes = computed(() =>
  props.layers.map((layer) => ({
    id: layer.id,
    color: layer.color,
    attributes: [{ name: 'position', itemSize: 3, array: new Float32Array(layer.triangles) }],
  })),
)
</script>

<style scoped>
.scene {
  height: clamp(240px, 36vh, 460px);
  background: #ecf1f0;
  overflow: hidden;
}
.scene :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}
.scene p {
  padding: 24px;
}
</style>
