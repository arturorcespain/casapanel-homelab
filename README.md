# 🏠 CasaPanel Homelab

**Un panel web familiar para tu servidor doméstico**, pensado para que lo use toda la casa — también tus padres — sin complicaciones: estado de tus servicios self-hosted, lista de la compra compartida, tareas, recordatorios, notas y contactos de emergencia, todo en una sola página clara y con letra grande si hace falta.

Sin dependencias externas: **solo Python 3.11+ (biblioteca estándar) + SQLite + HTML/CSS/JS vanilla**. Se instala en un minuto con Docker o directamente con Python, y su código es lo bastante pequeño como para leerlo entero y entender qué hace.

> 🔒 **Privacidad por diseño:** este repositorio no contiene dominios reales, IPs, PINes ni datos familiares. Todos los ejemplos usan placeholders como `nextcloud.tudominio.example`. Tu configuración real vive en un `.env` / `config.json` local que está en `.gitignore`.

---

## ✨ Funciones

### 🖥️ Monitorización de servicios
- Servicios configurables (nombre, URL, icono y descripción): Nextcloud, Immich, AdGuard Home, Plex, Gitea, Zoraxy… o lo que tengas en tu homelab.
- Comprobación HTTP con timeout, en segundo plano cada X segundos (configurable) y botón **«Comprobar ahora»**.
- Estado **🟢 en línea / 🟡 lento / 🔴 sin respuesta**, latencia en ms, código HTTP, error si lo hay y hora del último chequeo. El estado se guarda en SQLite, así el panel muestra datos al instante al abrirlo.

### 📊 Métricas del servidor
- CPU %, carga media, memoria, disco (usado/libre), tiempo encendido (uptime) y temperatura si el hardware la expone (típico en Raspberry Pi y mini-PC).
- Se lee de `/proc` y `/sys` en Linux; en otros sistemas los campos no disponibles se muestran como «—» sin romper nada.

### 🛒 Lista de la compra compartida
- Añadir productos con cantidad y categoría, marcar como comprado, borrar uno a uno o **borrar todos los comprados** de golpe.
- Ideal para que quien vaya al súper vea la misma lista que el resto de la familia.

### ✅ Tareas de casa
- Añadir tareas con responsable opcional y fecha opcional, completarlas y borrarlas.

### ⏰ Recordatorios familiares
- Título, hora, días de la semana y activo/pausado. Pensados para medicación, citas o la llamada del domingo.
- La pantalla principal muestra los **próximos recordatorios de hoy y mañana** ordenados por hora.
- Los datos de ejemplo son genéricos; edítalos o bórralos y pon los de tu familia solo en tu instalación privada.

### 📝 Notas y ☎️ contactos de emergencia
- Notas de familia con título y contenido (las fijadas salen primero).
- Contactos de emergencia configurables con enlace `tel:` para llamar con un toque desde el móvil.

### 🔎 Modo accesible para padres
- Botón **«Letra grande»**: aumenta el tamaño de letra, el contraste y el tamaño de los botones. La preferencia se guarda en el navegador de cada persona.
- Navegación simple por secciones, botones grandes (mínimo 48 px, 64 px en modo accesible), foco visible para teclado y textos en español llano.

### 🔐 Autenticación opcional por PIN
- Si defines `CASAPANEL_PIN`, el panel pide un PIN familiar y mantiene la sesión con una cookie `HttpOnly` (7 días).
- Si no lo defines, no hay autenticación: úsalo solo en red local o tras un proxy inverso con autenticación (ver [Seguridad](#-seguridad)).

---

## 🖼️ Cómo se ve

La página principal, de arriba abajo:

1. **Cabecera** con el botón de letra grande y el de actualizar.
2. **📌 Hoy en casa**: próximos recordatorios (hoy/mañana) y tarjetas con CPU, memoria, disco, temperatura y uptime.
3. **🖥️ Servicios del servidor**: una tarjeta por servicio con su semáforo 🟢🟡🔴, latencia y enlace para abrirlo.
4. **🛒 Compra, ✅ Tareas, ⏰ Recordatorios, 📝 Notas y ☎️ Contactos**, cada uno con su formulario corto y botones grandes.

*(Cuando lo tengas funcionando, añade aquí tus capturas en una carpeta `docs/capturas/` — revisa antes que no se vea ningún dominio real ni dato familiar.)*

---

## 🏗️ Arquitectura

```
Navegador (HTML/CSS/JS vanilla)
        │  fetch JSON
        ▼
app/server.py ── http.server.ThreadingHTTPServer (solo stdlib)
   ├── app/auth.py            PIN + sesiones cookie HttpOnly
   ├── app/monitor.py         chequeos HTTP en segundo plano (hilo + pool)
   ├── app/system_metrics.py  CPU/memoria/disco/uptime/temperatura (/proc, /sys)
   ├── app/reminders.py       cálculo de próximos recordatorios
   ├── app/repositories.py    CRUD con validación
   ├── app/db.py              SQLite + migraciones + datos de ejemplo
   └── app/config.py          variables de entorno + config.json privado
        │
        ▼
SQLite (un solo archivo, fácil de copiar para backup)
```

Decisiones de diseño:

- **Cero dependencias**: nada que instalar ni que se rompa con una actualización; auditar el código es viable.
- **SQLite**: un archivo, transacciones, WAL; perfecto para una familia y para hacer backup copiando un fichero.
- **Sin build de frontend**: tres archivos estáticos servidos tal cual.
- **Configuración fuera del código**: servicios y contactos reales van en un JSON privado; el repo solo trae ejemplos `.example`.

---

## 🚀 Instalación con Docker (recomendada)

Requisitos: Docker con Compose en tu servidor.

```bash
git clone <url-de-tu-repo-privado> casapanel-homelab
cd casapanel-homelab

# 1. Configura tu entorno (este archivo NO se sube a Git)
cp .env.example .env
nano .env        # pon un PIN familiar en CASAPANEL_PIN, ajusta el puerto…

# 2. (Opcional) Tus servicios y contactos reales
cp config.example.json config.json
nano config.json # cambia los .example por tus subdominios reales
# y descomenta en docker-compose.yml las dos líneas de CASAPANEL_CONFIG / volumen

# 3. Arranca
docker compose up -d --build

# 4. Comprueba que vive
curl http://localhost:8080/api/health
docker compose logs -f casapanel
```

Abre `http://<ip-de-tu-servidor>:8080` en el navegador. La base de datos queda en el volumen `casapanel-data` (sobrevive a actualizaciones del contenedor), el contenedor corre como usuario sin privilegios y tiene `healthcheck` y `restart: unless-stopped`.

Para actualizar:

```bash
git pull
docker compose up -d --build
```

## 🐍 Instalación sin Docker

Requisitos: Python 3.11 o superior. Nada más.

```bash
git clone <url-de-tu-repo-privado> casapanel-homelab
cd casapanel-homelab

CASAPANEL_PIN=1234 CASAPANEL_SEED_DEMO=1 python3 run.py
# o equivalentemente: python3 -m app
```

Abre `http://localhost:8080`. La base de datos se crea en `data/casapanel.db`.

Para dejarlo como servicio en un Linux con systemd, crea `/etc/systemd/system/casapanel.service`:

```ini
[Unit]
Description=CasaPanel Homelab
After=network.target

[Service]
WorkingDirectory=/opt/casapanel-homelab
Environment=CASAPANEL_PIN=1234
ExecStart=/usr/bin/python3 run.py
Restart=on-failure
User=casapanel

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now casapanel
```

---

## ⚙️ Configuración

### Variables de entorno

| Variable | Por defecto | Qué hace |
|---|---|---|
| `CASAPANEL_HOST` | `0.0.0.0` | Interfaz en la que escucha. Usa `127.0.0.1` si solo debe entrar el proxy inverso. |
| `CASAPANEL_PORT` | `8080` | Puerto del panel dentro del contenedor / proceso. |
| `CASAPANEL_PUERTO_HOST` | `8080` | Solo Compose: puerto publicado en el servidor. |
| `CASAPANEL_DB` | `data/casapanel.db` | Ruta del archivo SQLite. |
| `CASAPANEL_PIN` | *(vacío)* | PIN familiar. Vacío = sin autenticación (ver Seguridad). |
| `CASAPANEL_CHECK_INTERVAL` | `60` | Segundos entre chequeos automáticos de servicios (mín. 10). |
| `CASAPANEL_CHECK_TIMEOUT` | `5` | Timeout en segundos de cada chequeo HTTP. |
| `CASAPANEL_SLOW_MS` | `1500` | Latencia (ms) a partir de la cual un servicio es «lento». |
| `CASAPANEL_SEED_DEMO` | `0` (`1` en Compose) | `1` crea datos de ejemplo genéricos si la BD está vacía. |
| `CASAPANEL_CONFIG` | *(vacío)* | Ruta a tu `config.json` privado con servicios/contactos. |

### Servicios y contactos (`config.json`)

Copia `config.example.json` a `config.json` (ignorado por Git) y edítalo:

```json
{
  "servicios": [
    {"nombre": "Nextcloud", "url": "https://nextcloud.tudominio.example",
     "icono": "☁️", "descripcion": "Archivos y fotos de la familia"},
    {"nombre": "Gitea", "url": "https://gitea.tudominio.example",
     "icono": "🧑‍💻", "descripcion": "Repositorios Git privados"}
  ],
  "contactos": [
    {"nombre": "Emergencias", "telefono": "112", "nota": "Emergencias en España"}
  ]
}
```

Consejo de monitorización: si tus servicios están tras un proxy con geo-bloqueo o autenticación, el chequeo puede recibir un `403`/`401` y marcarlos offline aunque funcionen. En ese caso monitoriza las **URLs internas** (red local/Docker) o permite la IP del panel en tu proxy. Ver [docs/zoraxy.md](docs/zoraxy.md).

---

## 🔀 Publicarlo tras Zoraxy (proxy inverso)

La forma recomendada de acceder desde fuera de casa **no** es abrir el puerto del panel, sino ponerlo detrás de tu proxy inverso (Zoraxy) como un subdominio más, p. ej. `panel.tudominio.example`:

1. En Zoraxy crea un host de proxy inverso `panel.tudominio.example` → `http://<ip-del-servidor>:8080` (o el nombre del contenedor si comparten red Docker).
2. Activa el certificado HTTPS (Let's Encrypt) en Zoraxy para ese host.
3. Mantén el **geo-bloqueo** (limitar por país) y, si Zoraxy lo ofrece en tu versión, su autenticación de acceso delante del panel.
4. Aun así, define `CASAPANEL_PIN`: defensa en profundidad, por si el proxy falla o alguien entra en tu red local.
5. No publiques el puerto 8080 en el router. El único puerto abierto a Internet debería ser el 443 de Zoraxy.

Guía paso a paso y notas de geo-bloqueo: [docs/zoraxy.md](docs/zoraxy.md).

---

## 🔐 Seguridad

- **PIN**: define siempre `CASAPANEL_PIN` si el panel es accesible fuera de tu red local. El PIN se compara en tiempo constante y la sesión viaja en cookie `HttpOnly` + `SameSite=Lax`. Es un PIN familiar, no sustituye a la autenticación del proxy: usa ambos.
- **Sin PIN = solo red local o tras proxy con auth.** El propio servidor avisa por consola al arrancar sin PIN.
- **Secretos fuera de Git**: `.env` y `config.json` están en `.gitignore`. Antes de hacer el repo público (si algún día), revisa el historial completo.
- **Backups de la BD**: la base de datos es un solo archivo. Con Docker:
  ```bash
  docker compose exec casapanel python -c "import sqlite3; sqlite3.connect('/data/casapanel.db').backup(sqlite3.connect('/data/backup.db'))"
  docker compose cp casapanel:/data/backup.db ./backup-casapanel.db
  ```
  Sin Docker, copia `data/casapanel.db` con el panel parado, o usa el mismo truco de `sqlite3.backup`. Guarda la copia con el resto de backups de tu homelab (p. ej. en Nextcloud) y prueba a restaurarla alguna vez.
- **Actualizaciones**: al no tener dependencias, basta mantener Python/Docker al día y hacer `git pull`.
- Más detalle en [docs/seguridad.md](docs/seguridad.md).

---

## 👨‍👩‍👧 Uso para padres (y para cualquiera)

1. Abre el panel y pulsa **«🔎 Letra grande»** una vez: queda guardado en ese navegador.
2. Guarda la página en la pantalla de inicio del móvil/tablet («Añadir a pantalla de inicio») para abrirla como una app.
3. Lo importante está arriba: recordatorios de hoy/mañana y si los servicios están en verde.
4. Para la compra: escribe el producto, pulsa **Añadir**; en el súper, pulsa **✔ Comprado** en cada cosa.
5. Si algo sale 🔴 rojo en Servicios, avisa a quien lleve el servidor: el panel ya le dice qué falla.

---

## 🔌 API JSON

Todas las rutas devuelven JSON con `{"ok": true, ...}`. Si hay PIN, primero hay que iniciar sesión (la cookie se guarda sola en el navegador; con curl usa `-c`/`-b`).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Salud del panel (pública, la usa el healthcheck). |
| GET | `/api/auth/status` | Si hay PIN y si tu sesión es válida. |
| POST | `/api/login` | `{"pin": "1234"}` → cookie de sesión HttpOnly. |
| POST | `/api/logout` | Cierra la sesión. |
| GET | `/api/services` | Servicios con su último estado conocido. |
| POST | `/api/services/check` | Fuerza un chequeo ahora y devuelve los estados. |
| GET | `/api/system` | CPU, memoria, disco, uptime, temperatura. |
| GET | `/api/contacts` | Contactos de emergencia configurados. |
| GET / POST / DELETE | `/api/shopping` | Listar / añadir `{"nombre","cantidad","categoria"}` / borrar comprados. |
| POST / DELETE | `/api/shopping/{id}/toggle` · `/api/shopping/{id}` | Marcar comprado o deshacer / borrar uno. |
| DELETE | `/api/shopping/comprados` | Borrar todos los comprados. |
| GET / POST | `/api/tasks` | Listar / añadir `{"titulo","responsable","fecha"}`. |
| POST / DELETE | `/api/tasks/{id}/toggle` · `/api/tasks/{id}` | Completar o deshacer / borrar. |
| GET / POST | `/api/reminders` | Listar (incluye `proximos`) / añadir `{"titulo","hora":"HH:MM","dias":[0..6],"nota"}`. |
| GET | `/api/reminders/upcoming` | Próximos recordatorios de hoy y mañana. |
| POST / DELETE | `/api/reminders/{id}/toggle` · `/api/reminders/{id}` | Pausar/activar / borrar. |
| GET / POST | `/api/notes` | Listar / añadir `{"titulo","contenido","fijada"}`. |
| DELETE | `/api/notes/{id}` | Borrar una nota. |

Días de la semana: `0`=lunes … `6`=domingo.

Ejemplos con curl:

```bash
# Salud
curl http://localhost:8080/api/health

# Iniciar sesión si hay PIN (guarda la cookie)
curl -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"pin":"1234"}' http://localhost:8080/api/login

# Añadir a la compra y listar
curl -b cookies.txt -H 'Content-Type: application/json' \
  -d '{"nombre":"Huevos","cantidad":"12","categoria":"Frescos"}' \
  http://localhost:8080/api/shopping
curl -b cookies.txt http://localhost:8080/api/shopping

# Estado de servicios y del sistema
curl -b cookies.txt http://localhost:8080/api/services
curl -b cookies.txt -X POST -H 'Content-Type: application/json' -d '{}' \
  http://localhost:8080/api/services/check
curl -b cookies.txt http://localhost:8080/api/system
```

---

## 🗂️ Estructura del repositorio

```
casapanel-homelab/
├── app/
│   ├── __init__.py
│   ├── __main__.py          # python -m app
│   ├── config.py            # entorno + config.json privado
│   ├── db.py                # SQLite, migraciones, datos de ejemplo
│   ├── repositories.py      # CRUD: compra, tareas, recordatorios, notas
│   ├── monitor.py           # chequeos HTTP de servicios
│   ├── system_metrics.py    # CPU/memoria/disco/uptime/temperatura
│   ├── reminders.py         # próximos recordatorios
│   ├── auth.py              # PIN y sesiones
│   ├── server.py            # servidor HTTP y API JSON
│   └── static/              # index.html, styles.css, app.js
├── tests/                   # unittest: repos, recordatorios, monitor, API+PIN
├── docs/
│   ├── zoraxy.md            # publicar tras Zoraxy con geo-bloqueo
│   └── seguridad.md         # PIN, backups, qué no subir a Git
├── scripts/seed.py          # datos de ejemplo si la BD está vacía
├── .github/workflows/ci.yml # tests + compileall en cada push/PR
├── Dockerfile               # usuario no root + healthcheck
├── docker-compose.yml
├── config.example.json      # servicios/contactos de ejemplo (.example)
├── .env.example
├── pyproject.toml
├── run.py
├── CHANGELOG.md
└── LICENSE                  # MIT
```

---

## 🧪 Tests

Sin dependencias también para testear (`unittest` de la stdlib):

```bash
python3 -m unittest discover -s tests -v
python3 -m compileall app tests run.py scripts
```

La suite cubre: CRUD y validación de los repositorios, cálculo de próximos recordatorios (hoy/mañana/días/pausados), el monitor contra un servidor HTTP local real (online, error 500, puerto cerrado, persistencia del estado) y la API completa en un puerto efímero, incluido el flujo de PIN (401 sin sesión, login, cookie, logout). La CI de GitHub Actions ejecuta lo mismo en Python 3.11 y 3.12 en cada push y pull request.

---

## 🛠️ Solución de problemas

| Síntoma | Causa probable | Arreglo |
|---|---|---|
| Un servicio sale 🔴 pero funciona en el navegador | El proxy devuelve 401/403 al chequeo (geo-bloqueo o auth), o certificado autofirmado | Monitoriza la URL interna o permite la IP del panel en Zoraxy; revisa el campo `error` de la tarjeta |
| Todo sale 🔴 | URLs de ejemplo `.example` sin cambiar | Crea tu `config.json` con tus subdominios reales |
| `401 PIN requerido` en curl | Hay PIN y no has iniciado sesión | `POST /api/login` guardando la cookie (`-c`/`-b`) |
| El puerto 8080 está ocupado | Otro servicio lo usa | Cambia `CASAPANEL_PUERTO_HOST` en `.env` (Compose) o `CASAPANEL_PORT` |
| Temperatura «—» | El hardware no expone `/sys/class/thermal` | Normal en muchos PC/virtualizados; no es un error |
| La letra grande no se queda | Navegador en modo privado o datos borrados | Vuelve a pulsar «Letra grande»; se guarda por navegador |
| Datos desaparecidos tras actualizar | Volumen no persistente | Comprueba que Compose usa el volumen `casapanel-data` y no lo borres con `down -v` |

Logs: `docker compose logs -f casapanel` o la salida del proceso Python.

---

## 🗺️ Roadmap

- [ ] Avisos (p. ej. ntfy/Telegram) cuando un servicio cae o toca un recordatorio.
- [ ] Historial de disponibilidad de servicios (gráfica de 24 h / 7 días).
- [ ] Editar elementos existentes desde la interfaz (ahora: añadir, marcar, borrar).
- [ ] PWA instalable con icono y modo sin conexión para la lista de la compra.
- [ ] Varios perfiles familiares con PIN por persona.
- [ ] Widget de tiempo y calendario familiar (ICS) en «Hoy en casa».
- [ ] Exportar/importar la base de datos desde el propio panel.

---

## 🤝 Contribuir

Es un proyecto familiar, pero las mejoras son bienvenidas: abre un issue describiendo el problema o un pull request con tests. Mantén la regla de oro: **sin dependencias externas y sin datos reales** en el código ni en los ejemplos.

## 📄 Licencia

[MIT](LICENSE) © Arturo ([@arturorcespain](https://github.com/arturorcespain)).
