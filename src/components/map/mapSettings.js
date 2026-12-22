// The map and WMS use the same planar metre coordinates as the profile API.
export const mapSettings = {
  coordinateSystemName: import.meta.env.QCLI_PROFILE_SK || 'МСК-86 зона 3',
  wmsUrl: import.meta.env.QCLI_WMS_URL || '',
  wmsLayers: import.meta.env.QCLI_WMS_LAYERS || '',
  crs: import.meta.env.QCLI_MAP_CRS || 'LOCAL:MSK86-3',
  center: [
    Number(import.meta.env.QCLI_MAP_CENTER_X || 3450570),
    Number(import.meta.env.QCLI_MAP_CENTER_Y || 1098730),
  ],
  resolution: Number(import.meta.env.QCLI_MAP_RESOLUTION || 1),
}
