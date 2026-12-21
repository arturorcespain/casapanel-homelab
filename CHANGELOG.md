# Changelog

Todos los cambios relevantes de CasaPanel Homelab se anotan aquí.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el versionado es [semántico](https://semver.org/lang/es/).

## [Sin publicar]

## [0.3.0] - 2026-12-21

### Añadido
- **Editar** productos, tareas, recordatorios, notas y contactos ya
  creados, desde la propia lista.
- **«Deshacer»** al borrar (también al vaciar los comprados): el aviso
  inferior ofrece recuperar lo borrado durante unos segundos.
- **Buscador** en la compra y en las notas, filtrando al escribir.
- Tareas **vencidas** y **de hoy** destacadas en color, con aviso en el
  Inicio de cuántas están vencidas.
- Recordatorios con **«✓ Ya está hecho»**: al marcar el de hoy deja de
  salir como próximo hasta mañana; se puede deshacer.
- **Contactos editables desde Familia**, guardados en la base de datos
  (los de `config.json` solo siembran la primera vez).
- **Copia de seguridad desde Ayuda**: descargar todos los datos en JSON
  y restaurarlos con confirmación; la importación se valida entera y se
  aplica en una transacción (o entra completa o no entra nada).

### Cambiado
- **Fuera el estado del servidor**: se retira la página Sistema y la API
  de servicios/sistema con sus módulos; para eso ya está Homarr. La ruta
  antigua `#/sistema` lleva al Inicio y la migración borra la tabla de
  estado de servicios de bases de datos anteriores.
- Backend más sólido: validación estricta de tipos/longitudes/fechas/
  horas/días con errores 400 claros en español, campos desconocidos
  rechazados, límite de cuerpo (413), métodos no permitidos (405 con
  `Allow`), cabeceras de seguridad (CSP, `X-Frame-Options`, …),
  `Cache-Control: no-store` en la API, cookie `Secure` tras HTTPS,
  SQLite con WAL + `busy_timeout` y migraciones idempotentes.
- Interfaz sin solapes: auditoría responsive (móvil/tablet/ordenador)
  con barra inferior y toasts sin tapar contenido, formularios que
  envuelven sin desbordar, textos largos que parten, botones táctiles
  de 48 px y modo accesible que no rompe la disposición.

## [0.2.0] - 2026-12-21

### Añadido
- Rediseño completo del frontend: SPA visual e intuitiva donde cada
  aplicación tiene su propia página con ruta directa compartible
  (`#/inicio`, `#/compra`, `#/tareas`, `#/recordatorios`, `#/notas`,
  `#/familia`, `#/sistema`, `#/ayuda`), su color y su interfaz.
- Inicio como lanzador: saludo según la hora, reloj en vivo, resumen del
  día y tarjetas grandes con contadores en vivo.
- Página de Ayuda para padres en lenguaje llano, con pasos numerados,
  explicación de cada tarjeta y qué hacer si algo no funciona.
- Responsive real: barra inferior en móvil (5 accesos + «Más»), raíl de
  iconos en tablet y barra lateral completa en ordenador.
- Modo claro/oscuro y modo accesible (letra grande + alto contraste),
  persistentes y combinables; toasts, skeletons y transiciones suaves
  con respeto a `prefers-reduced-motion`.
- PWA instalable: manifest con accesos directos, iconos SVG/PNG propios
  y service worker que cachea solo el shell, nunca la API.
- Modo demo (`?demo=1` o carpeta estática con
  `scripts/generar_demo.py`): datos de ejemplo en memoria e
  interacciones funcionando para enseñar la app sin instalarla.
- Vistas previas del diseño en `docs/assets/` incrustadas en el README.

### Cambiado
- CasaPanel se centra en lo familiar: la monitorización de servicios
  sale de la interfaz (para eso está Homarr) y queda solo como API
  opcional (`/api/services`) sin pantalla propia. Sistema queda como
  página secundaria informativa.

## [0.1.0] - 2026-12-21

### Añadido
- Panel web familiar en español, sin dependencias: Python 3.11+ stdlib,
  SQLite y HTML/CSS/JS vanilla.
- Monitorización HTTP de servicios configurables (online/lento/offline,
  latencia, código HTTP, último chequeo) con chequeo en segundo plano y
  botón de comprobación manual.
- Métricas del sistema: CPU, carga, memoria, disco, uptime y temperatura
  desde `/proc` y `/sys`, con degradación elegante.
- Lista de la compra compartida (cantidad/categoría, marcar comprado,
  borrar comprados), tareas de casa (responsable y fecha opcionales),
  recordatorios familiares por hora y días de semana con vista de
  próximos (hoy/mañana), notas de familia y contactos de emergencia.
- Modo accesible para padres: letra grande y alto contraste persistentes
  en el navegador, botones grandes y navegación simple.
- Autenticación opcional por PIN (`CASAPANEL_PIN`) con sesiones en cookie
  HttpOnly.
- API JSON documentada (`/api/health`, `/api/services`, `/api/system`,
  `/api/shopping`, `/api/tasks`, `/api/reminders`, `/api/notes`, …).
- Docker: `Dockerfile` con usuario no root y healthcheck,
  `docker-compose.yml` con volumen de datos y puerto configurable.
- Datos de ejemplo genéricos solo si la BD está vacía (`CASAPANEL_SEED_DEMO`
  o `scripts/seed.py`).
- Tests con `unittest` (repositorios, recordatorios, monitor con servidor
  local, API y PIN en puerto efímero) y CI en GitHub Actions.
- Documentación: README completo, guía de Zoraxy con geo-bloqueo y guía
  de seguridad.
