import { inject } from 'vue'

export const mapPanelKey = Symbol('mapPanel')

export function useMapPanel() {
  const context = inject(mapPanelKey)
  if (!context) throw new Error('Панель должна находиться внутри страницы карты.')
  return context
}
