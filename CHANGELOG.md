# Changelog

Todos los cambios relevantes de CasaPanel Homelab se anotan aquí.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el versionado es [semántico](https://semver.org/lang/es/).

## [0.6.0] - 2026-12-21

### Añadido
- **Intro ARC de apertura**: animación en blanco y negro de 2,4 s al
  abrir CasaPanel (foto redonda con anillo girando y letras ARC que
  pasan de contorno a relleno), hecha en CSS sin vídeo para que pese
  poco y se vea nítida en móvil y ordenador. Se salta tocando y no
  sale con letra grande ni con movimiento reducido.
- **🎲 Sorteos como categorías de verdad**: varios sorteos (¿Quién friega
  hoy?, Sacar la basura, Cocinar el domingo, Elegir película y los que
  cree la familia), editables (nombre, icono, color, participantes,
  frecuencia diaria/semanal/manual, **rueda justa** que reparte según el
  historial o **azar puro**), ocultables, reordenables y borrables con
  doble toque. Cada uno muestra a quién le toca con su avatar, botón
  «✓ Ya está hecho», «Rehacer sorteo» (admin o a quien le había tocado,
  con ruleta de avatares) e **historial de resultados antiguos** con
  fechas y quién lo hizo. El antiguo «¿Quién friega hoy?» se migra solo
  a este sistema. Resumen en Inicio y Familia.
- **🗓️ Calendario familiar mensual** que junta tareas con fecha,
  recordatorios, días especiales, vencimientos y sorteos; toca un día
  para ver qué hay.
- **🍽️ Menú semanal** (comida y cena por día) con ingredientes que pasan
  a la lista de la compra con un botón, sin duplicar.
- **🌤️ Tiempo de hoy en Inicio** (Open-Meteo, sin clave): ciudad elegida
  por el admin en Administrar, caché de 30 minutos y sin bloquear nada
  si no hay internet. En la demo, datos de ejemplo.
- **🔧 Casa al día**: mantenimiento y documentos (caldera, ITV, seguros,
  DNI…) con fecha, aviso anticipado en Inicio y botón «Renovar» que suma
  los meses. Editable, duplicable y reordenable.
- **Animaciones útiles y cortas** (<300 ms): transición entre páginas,
  tarjetas que entran escalonadas, casilla con «pop» y tachado, arrastrar
  con sombra y escala, avisos que entran y salen, barras de progreso de
  compra/tareas en Inicio, ruleta del sorteo y confeti pulido. Sin
  rectángulo azul; se apagan con movimiento reducido, con la letra
  grande o con el ajuste «Animaciones: sí/no» de Mi perfil.
- Investigación previa de paneles familiares y apps del hogar resumida
  en [docs/ideas.md](docs/ideas.md), con fuentes.
- La copia de seguridad incluye sorteos con su historial, menú,
  vencimientos y la ciudad del tiempo. El buscador también los encuentra.
- APK Android 0.6.0 (versionCode 600), firmada con la misma clave: se
  actualiza encima sin perder sesión.

## [0.5.0] - 2026-12-21

### Añadido
- **Mover todo arrastrando** (asa ≡ con dedo o ratón, o flechas ↑↓):
  compra, tareas, notas, contactos, elementos de sección, secciones en
  Administrar y bloques de Inicio. El orden se guarda en la base de datos
  y vale para toda la familia.
- **Editar cualquier campo** y **duplicar** con un toque; editar también
  la propia sección (nombre, icono, color, plantilla) y el perfil
  completo (frase de saludo, color de acento, preferencias de Inicio).
- **Botón «＋ Añadir» global** y **buscador de toda la casa** con avatar
  de quién creó cada resultado.
- **Tareas** con prioridad, responsable elegido entre las personas de la
  casa y repetición diaria/semanal (al completarla nace la siguiente).
- **Compra** con ⭐ habituales («Añadir habituales»), cantidades con
  botones +/− y compartir la lista como texto.
- **Recordatorios** que se posponen 10 minutos o 1 hora y vista de la
  semana.
- **Notas** con color editable y **foto adjunta** (reducida en el móvil,
  validada en el servidor).
- **Inicio personalizable por persona**: bloques visibles, orden de
  tarjetas y color de acento propios, guardados en su cuenta.
- **Caprichos**: confeti breve al completar las tareas o la compra
  (respetando movimiento reducido y modo accesible), sorteo «¿Quién
  friega hoy?», **días especiales** con cuenta atrás (plantilla 🎂
  fechas en Administrar), frase del día editable por el admin e
  insignias familiares en el perfil.
- La copia de seguridad incluye ahora las secciones personalizadas y sus
  elementos, además de todos los campos nuevos.
- APK Android 0.5.0 (versionCode 500), firmada con la misma clave: se
  actualiza encima sin perder sesión.

## [0.4.0] - 2026-12-21

### Añadido
- **Cuentas por persona** con usuario, contraseña (PBKDF2-HMAC-SHA256),
  foto de perfil y color de avatar. La primera cuenta es la administradora
  y crea las demás; sustituye al PIN único.
- **Sesiones persistentes de 180 días** con renovación deslizante en la
  base de datos: actualizar el servidor o la app nunca pide la contraseña
  otra vez.
- **Formato red social familiar**: saludo con tu nombre y foto, «creado
  por» con avatar en cada tarjeta y actividad de la familia en Inicio.
- **Panel Administrar** (solo admin): personas, **secciones nuevas sin
  código** (icono, color y plantilla: lista, notas, recordatorios o
  contactos) que aparecen al instante para todos, ocultar/reordenar
  secciones, comprobar actualizaciones y copia de seguridad.
- **Endpoint de actualización de la app Android** (`/api/actualizacion`)
  para que la APK se actualice sola desde tu servidor.
- **App Android** (`android/`, APK de 59 KB firmado): icono y pantalla
  completa sin barra de navegador, primera vez pide la dirección del
  servidor, sesión recordada al actualizar, auto-actualización desde tu
  servidor con aviso en lenguaje simple, foto de perfil con galería o
  cámara, llamadas `tel:` y copia de seguridad a Descargas. Se compila
  con `./android/compilar.sh` (JDK + SDK, sin Gradle ni librerías).
- Guías de despliegue en Proxmox y de actualización con un comando
  (`actualizar.sh`), y vistas previas nuevas en el README.

### Cambiado
- **El servidor está reescrito en Rust**: binario nativo único, rápido y
  con poca memoria; misma API y misma base de datos SQLite (migración
  automática). Dockerfile multi-etapa con imagen final mínima.
- **Sin animaciones** y sin el rectángulo azul al pulsar: todo responde al
  instante, con foco discreto solo para teclado.
- Service worker con red primero: la web/PWA nunca se queda con una
  versión vieja cacheada.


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
