# painter (painter)

## Install the dependencies

```bash
pnpm install
# or: yarn/npm/bun install
```

### Start the app in development mode (HMR, error reporting, etc.)

```bash
quasar dev
```

### Format & Lint the files

```bash
pnpm run lint
# or: yarn/npm/bun run lint
```

...or just check formatting & linting:

```bash
pnpm run lint:check
# or: yarn/npm/bun run lint:check
```

### Build the app for production

```bash
quasar build
```

### Customize the configuration

See [Configuring quasar.config.js](https://v2.quasar.dev/quasar-cli-vite/quasar-config-file).

### Карта и геологический профиль

Маршрут `/#/map` доступен по кнопке «Карта разрезов». Выберите линию или полигон, отметьте вершины, завершите рисунок двойным щелчком и нажмите «Открыть профиль». В легенде можно переключать слои одновременно на 2D-профиле и на вращаемой 3D-модели.

Настройки подключения читаются из `.env` при запуске или сборке. Пример для сервисов за прокси приложения:

```dotenv
QCLI_WMS_URL=/geoserver/geology/wms
QCLI_WMS_LAYERS=geology:wells
QCLI_MAP_LON=73.1
QCLI_MAP_LAT=61.2
QCLI_MAP_ZOOM=15
QCLI_SECTION_URL=/api/section
```

GeoServer отдаёт растровые тайлы WMS в EPSG:3857. Подложка и API разрезов настраиваются независимо. Без URL подложки отображается локальная карта с условными скважинами. Без URL API приложение загружает фиксированный пример для выбранного типа контура.

На `QCLI_SECTION_URL` отправляется POST с телом `{ "geometry": ... }`. Поле `geometry` содержит GeoJSON LineString или Polygon в WGS 84, координаты идут в порядке долгота, широта. Для полигона передаётся замкнутое кольцо.

Сервер возвращает готовые границы слоёв и треугольники модели. Примеры полного ответа находятся в [line.json](public/sections/line.json) и [polygon.json](public/sections/polygon.json).

- `profile.length`, `profile.depth` задают пределы осей в метрах. У каждой скважины в `profile.wells` есть имя, расстояние от начала контура и глубина.
- Каждый элемент `layers` содержит уникальный `id`, название `name`, цвет `color`, массив 2D-полигонов `polygons` с парами [расстояние, глубина] и плоский массив `triangles` с девятью числами XYZ на треугольник.
- 3D-координаты локальные, ось Y направлена вверх, центр вращения в начале координат. `scene.camera` задаёт начальную позицию камеры, необязательный массив `scene.wells` задаёт центр, радиус и высоту цилиндров скважин в тех же единицах.
