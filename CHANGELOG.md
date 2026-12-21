# Changelog

Todos los cambios relevantes de CasaPanel Homelab se anotan aquí.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el versionado es [semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Añadido
- Roadmap en el README: avisos, historial de disponibilidad, PWA y perfiles.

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
