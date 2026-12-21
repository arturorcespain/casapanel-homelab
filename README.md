# 🏠 CasaPanel Homelab

**El panel familiar de tu servidor doméstico**, pensado para que lo use toda la casa — también tus padres — sin complicaciones: lista de la compra compartida, tareas, recordatorios con letra grande, notas, contactos de emergencia y una página de ayuda explicada fácil. **Cada cosa tiene su propia página**, con su color y su interfaz, y se ve bien en el móvil, la tablet y el ordenador.

> CasaPanel es el complemento familiar de tu homelab: para ver y abrir los servicios del servidor ya está [Homarr](https://homarr.dev); CasaPanel se ocupa de lo de casa.

Sin dependencias externas: **solo Python 3.11+ (biblioteca estándar) + SQLite + HTML/CSS/JS vanilla**. Se instala en un minuto con Docker o directamente con Python, y su código es lo bastante pequeño como para leerlo entero y entender qué hace.

> 🔒 **Privacidad por diseño:** este repositorio no contiene dominios reales, IPs, PINes ni datos familiares. Todos los ejemplos usan placeholders como `panel.tudominio.example`. Tu configuración real vive en un `.env` / `config.json` local que está en `.gitignore`.

---

## 📸 Así se ve

<p align="center">
  <img src="docs/assets/inicio-movil.svg" width="260" alt="Pantalla de inicio de CasaPanel en el móvil, con tarjetas de colores para cada aplicación">
  <img src="docs/assets/recordatorios-padres.svg" width="260" alt="Recordatorios con letra grande: lo siguiente hoy y la línea de tiempo del día">
</p>

<p align="center"><em>Inicio en el móvil: cada aplicación es una tarjeta grande de su color. Recordatorios pensados para padres: la hora en enorme y lo siguiente, destacado.</em></p>

<p align="center">
  <img src="docs/assets/compra-tablet.svg" width="720" alt="Lista de la compra de CasaPanel en tablet, con raíl lateral y productos agrupados por categoría">
</p>

<p align="center"><em>La compra en tablet: raíl lateral de aplicaciones y productos agrupados por categoría con casillas táctiles grandes.</em></p>

> 🧪 **[Demo en vivo](https://arturorcespain.github.io/casapanel-homelab/demo/)** — pruébala sin instalar nada, con datos de ejemplo. También puedes abrir tu panel con `?demo=1` o generar la [demo estática](#-modo-demo-enseñarla-sin-instalar) y compartirla con la familia.

---

## ✨ Funciones

### 🧭 Cada aplicación en su propia página
- **Inicio** (`#/inicio`): saludo según la hora, reloj, resumen del día y tarjetas grandes de colores para entrar a cada aplicación.
- Cada app tiene **su ruta directa y compartible**, su color y su interfaz pensada para su tarea (ver tabla abajo). El botón atrás del navegador funciona como esperas.
- Fluida en móvil, tablet y ordenador: barra inferior en el móvil, raíl de iconos en tablet y barra lateral completa en escritorio. Sin recargar la página al añadir o marcar cosas.

| Página | Ruta | Para quién |
|---|---|---|
| 🏠 Inicio | `#/inicio` | Todos: el resumen del día y el lanzador de aplicaciones |
| 🛒 Compra | `#/compra` | Quien vaya al súper: lista compartida por categorías |
| ✅ Tareas | `#/tareas` | Toda la familia: lo que hay que hacer en casa |
| ⏰ Recordatorios | `#/recordatorios` | Padres: pastillas, citas y llamadas con letra enorme |
| 📝 Notas | `#/notas` | Familia: notas como las de la nevera |
| 👨‍👩‍👧 Familia | `#/familia` | Padres: teléfonos importantes, llamar con un toque |
| ❓ Ayuda | `#/ayuda` | Padres: todo explicado fácil, paso a paso y sin tecnicismos |

### 🛒 Lista de la compra compartida
- Añadir productos con cantidad y categoría, marcar como comprado, **editarlos**, borrar uno a uno o **borrar todos los comprados** de golpe.
- **Buscador** en la lista y **«Deshacer»** tras borrar, por si se toca sin querer.
- Ideal para que quien vaya al súper vea la misma lista que el resto de la familia.

### ✅ Tareas de casa
- Añadir y **editar** tareas con responsable opcional y fecha opcional, completarlas y borrarlas (también con «Deshacer»).
- Las tareas **vencidas** y las **de hoy** se destacan en color, y el Inicio avisa de cuántas están vencidas.

### ⏰ Recordatorios familiares
- Título, hora, días de la semana y activo/pausado, todo **editable**. Pensados para medicación, citas o la llamada del domingo.
- Botón **«✓ Ya está hecho»**: al marcarlo, deja de salir como próximo de hoy y pasa a mañana. Se puede deshacer.
- La pantalla principal muestra los **próximos recordatorios de hoy y mañana** ordenados por hora.
- Los datos de ejemplo son genéricos; edítalos o bórralos y pon los de tu familia solo en tu instalación privada.

### 📝 Notas y ☎️ contactos de emergencia
- Notas de familia con título y contenido (las fijadas salen primero), **editables y con buscador**.
- Contactos **editables desde la propia página Familia** (se guardan en la base de datos), con botón enorme de llamada `tel:` para llamar con un toque desde el móvil.

### 💾 Copia de seguridad desde el panel
- En **Ayuda** puedes **descargar una copia** de todo (compra, tareas, recordatorios, notas y contactos) en un archivo JSON y **restaurarla** cuando quieras, con confirmación previa. La importación valida la copia entera antes de tocar nada: o entra completa o no entra.

### 🔎 Modo accesible y temas
- Botón **«Aa Letra grande»**: aumenta el tamaño de letra, el contraste y el tamaño de los botones en todas las páginas. Se guarda en el navegador de cada persona.
- **Modo claro/oscuro** con botón propio, también persistente y combinable con el modo accesible.
- Botones táctiles de mínimo 48 px (64 px en modo accesible), foco visible para teclado, respeto a `prefers-reduced-motion` y textos en español llano.

### 📱 Instalable como app (PWA)
- Manifest e iconos propios, pantalla completa sin barra del navegador y accesos directos a Recordatorios, Compra y Ayuda.
- El service worker cachea solo el esqueleto de la app (HTML/CSS/JS/iconos) para que abra al instante; **los datos nunca se cachean**, siempre vienen frescos del servidor.

### 🔐 Autenticación opcional por PIN
- Si defines `CASAPANEL_PIN`, el panel pide un PIN familiar y mantiene la sesión con una cookie `HttpOnly` (7 días).
- Si no lo defines, no hay autenticación: úsalo solo en red local o tras un proxy inverso con autenticación (ver [Seguridad](#-seguridad)).

---

## 📱 Instálala como app en móvil, tablet y ordenador

CasaPanel es una PWA: se instala como una aplicación normal, sin tiendas.

- **Android (Chrome)**: abre el panel → menú ⋮ → **«Añadir a pantalla de inicio»** / **«Instalar aplicación»**.
- **iPhone/iPad (Safari)**: abre el panel → botón **Compartir** → **«Añadir a pantalla de inicio»**.
- **Ordenador (Chrome/Edge)**: abre el panel → icono de instalar en la barra de direcciones → **«Instalar»**.

Queda con su icono de casita, se abre a pantalla completa y, si mantienes pulsado el icono, ofrece accesos directos a **Recordatorios**, **Compra** y **Ayuda**.

## 👨‍👩‍👧 Un acceso directo solo para tus padres

Cada aplicación tiene su propia dirección, así que en la tablet de tus padres puedes dejar **un solo icono que abra directamente lo que necesitan**:

1. Abre en su tablet la página que quieras, por ejemplo `https://tu-panel.example/#/recordatorios` o `…/#/ayuda`.
2. Añádela a la pantalla de inicio como en el paso anterior.
3. Renombra el acceso a algo claro, como **«Mis pastillas»** o **«Ayuda CasaPanel»**.
4. Activa una vez el botón **«Aa Letra grande»**: queda guardado en ese dispositivo.

Ellos solo ven su página, con la letra enorme, y con el botón **Inicio** pueden llegar al resto si quieren.

## 🧪 Modo demo: enseñarla sin instalar

Para enseñar CasaPanel a la familia antes de montarla en el servidor:

- **Con el servidor en marcha**: añade `?demo=1` a la dirección (`https://tu-panel.example/?demo=1#/inicio`). Verás una banda «Modo demo · datos de ejemplo» y podrás tocar todo —añadir a la compra, marcar tareas, pausar recordatorios— sin tocar los datos reales.
- **Sin servidor, como archivos estáticos**: genera una carpeta demo lista para publicar en cualquier hosting estático o compartir tal cual:

  ```bash
  python3 scripts/generar_demo.py          # crea demo/ y docs/demo/ con el modo demo activado
  python3 -m http.server -d demo 8000      # pruébala en http://localhost:8000
  ```

  En este repositorio la demo ya viene generada en `demo/` y `docs/demo/` (la misma en las dos carpetas): con **GitHub Pages** activado (Settings → Pages → rama `main`, carpeta raíz o `/docs`) queda publicada para abrirla desde cualquier móvil sin instalar nada.

La carpeta `demo/` es autónoma (HTML/CSS/JS e iconos, rutas relativas): súbela donde quieras y manda el enlace a la familia para que la prueben en su móvil. Los datos de ejemplo viven solo en memoria; al recargar, vuelven a empezar.

---


## 🏗️ Arquitectura

```
Navegador (SPA HTML/CSS/JS vanilla, rutas #/compra, #/recordatorios…)
        │  fetch JSON
        ▼
app/server.py ── http.server.ThreadingHTTPServer (solo stdlib)
   ├── app/auth.py            PIN + sesiones cookie HttpOnly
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
- **Sin build de frontend**: archivos estáticos servidos tal cual (SPA + manifest + service worker + iconos).
- **Configuración fuera del código**: los contactos se editan en la propia app y viven en la BD; el repo solo trae ejemplos.
- **Validación estricta**: tipos, longitudes, fechas, horas y días se comprueban en el servidor con errores claros en español; cuerpo limitado, métodos no permitidos con 405 y cabeceras de seguridad en cada respuesta.

---

## 🚀 Instalación con Docker (recomendada)

Requisitos: Docker con Compose en tu servidor.

```bash
git clone <url-de-tu-repo-privado> casapanel-homelab
cd casapanel-homelab

# 1. Configura tu entorno (este archivo NO se sube a Git)
cp .env.example .env
nano .env        # pon un PIN familiar en CASAPANEL_PIN, ajusta el puerto…

# 2. (Opcional) Tus contactos reales
cp config.example.json config.json
nano config.json # contactos iniciales de tu familia (luego se editan en la app)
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
| `CASAPANEL_SEED_DEMO` | `0` (`1` en Compose) | `1` crea datos de ejemplo genéricos si la BD está vacía. |
| `CASAPANEL_CONFIG` | *(vacío)* | Ruta a tu `config.json` privado con los contactos iniciales. |

### Contactos iniciales en `config.json` (opcional)

Los contactos viven en la base de datos y se **añaden, editan y borran desde la página Familia**, sin tocar archivos. Si quieres que la primera vez ya salgan los de tu familia, copia `config.example.json` a `config.json` (ignorado por Git) y edítalo:

```json
{
  "contactos": [
    {"nombre": "Emergencias", "telefono": "112", "nota": "Emergencias en España"},
    {"nombre": "Mamá", "telefono": "600 123 456", "nota": "Para cualquier duda"}
  ]
}
```

Solo se usan para sembrar la base de datos la primera vez; a partir de ahí manda lo que haya en la app (si borras todos los contactos, no resucitan al reiniciar).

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

1. Déjales en su tablet un acceso directo a `#/recordatorios` (o a `#/ayuda`) y activa una vez **«Aa Letra grande»**.
2. La página **Ayuda** (`#/ayuda`) explica cada tarjeta en lenguaje llano, con pasos numerados y qué hacer si algo no funciona.
3. Para la compra: escribe el producto, pulsa **Añadir**; en el súper, toca el cuadrado grande de cada cosa al meterla en el carro.
4. Si algo no carga, la propia página de Ayuda les dice el orden: esperar, reabrir, mirar el wifi y, si sigue, llamar desde **Familia**.

---


## 🔌 API JSON

Todas las rutas devuelven JSON con `{"ok": true, ...}`. Si hay PIN, primero hay que iniciar sesión (la cookie se guarda sola en el navegador; con curl usa `-c`/`-b`).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Salud del panel (pública, la usa el healthcheck). |
| GET | `/api/auth/status` | Si hay PIN y si tu sesión es válida. |
| POST | `/api/login` | `{"pin": "1234"}` → cookie de sesión HttpOnly. |
| POST | `/api/logout` | Cierra la sesión. |
| GET / POST | `/api/contacts` | Listar / añadir `{"nombre","telefono","nota"}`. |
| PATCH / DELETE | `/api/contacts/{id}` | Editar / borrar (devuelve el contacto borrado). |
| GET / POST / DELETE | `/api/shopping` | Listar / añadir `{"nombre","cantidad","categoria"}` / borrar comprados. |
| PATCH / DELETE | `/api/shopping/{id}` | Editar / borrar uno (devuelve el producto borrado). |
| POST | `/api/shopping/{id}/toggle` | Marcar comprado o deshacer. |
| DELETE | `/api/shopping/comprados` | Borrar todos los comprados (los devuelve, para deshacer). |
| GET / POST | `/api/tasks` | Listar / añadir `{"titulo","responsable","fecha"}`. |
| PATCH / DELETE | `/api/tasks/{id}` | Editar / borrar. |
| POST | `/api/tasks/{id}/toggle` | Completar o deshacer. |
| GET / POST | `/api/reminders` | Listar (incluye `proximos`) / añadir `{"titulo","hora":"HH:MM","dias":[0..6],"nota"}`. |
| GET | `/api/reminders/upcoming` | Próximos recordatorios de hoy y mañana. |
| PATCH / DELETE | `/api/reminders/{id}` | Editar / borrar. |
| POST | `/api/reminders/{id}/toggle` | Pausar/activar. |
| POST | `/api/reminders/{id}/hecho` | `{"hecho": true}` marca el de hoy como hecho (o `false` para deshacer). |
| GET / POST | `/api/notes` | Listar / añadir `{"titulo","contenido","fijada"}`. |
| PATCH / DELETE | `/api/notes/{id}` | Editar / borrar una nota. |
| GET | `/api/export` | Copia de seguridad JSON de todos los datos. |
| POST | `/api/import` | `{"datos": <copia>}` restaura una copia (sustituye todo, validado y transaccional). |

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

# Copia de seguridad
curl -b cookies.txt http://localhost:8080/api/export -o casapanel-copia.json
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
│   ├── repositories.py      # CRUD validado: compra, tareas, recordatorios, notas, contactos
│   ├── reminders.py         # próximos recordatorios
│   ├── auth.py              # PIN y sesiones
│   ├── server.py            # servidor HTTP y API JSON
│   │   └── static/              # SPA: index.html, styles.css, app.js, manifest, sw.js, iconos
├── tests/                   # unittest: repos, recordatorios, API+PIN, PWA, validación, UI
├── docs/
│   ├── assets/              # vistas previas del README (SVG)
│   ├── zoraxy.md            # publicar tras Zoraxy con geo-bloqueo
│   └── seguridad.md         # PIN, backups, qué no subir a Git
├── scripts/
│   ├── seed.py              # datos de ejemplo si la BD está vacía
│   └── generar_demo.py      # carpeta demo estática para enseñar la app
├── .github/workflows/ci.yml # tests + compileall en cada push/PR
├── Dockerfile               # usuario no root + healthcheck
├── docker-compose.yml
├── config.example.json      # contactos iniciales de ejemplo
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

La suite cubre: CRUD, edición y validación estricta de los repositorios, cálculo de próximos recordatorios (hoy/mañana/días/pausados/hecho hoy), contactos en BD, exportar/importar con rollback, migración desde bases de datos de la 0.2.0, regresión de interfaz sin solapes y la API completa en un puerto efímero, incluido el flujo de PIN (401 sin sesión, login, cookie, logout), 405/413 y cabeceras de seguridad. La CI de GitHub Actions ejecuta lo mismo en Python 3.11 y 3.12 en cada push y pull request.

---

## 🛠️ Solución de problemas

| Síntoma | Causa probable | Arreglo |
|---|---|---|
| La app instalada no se actualiza | El service worker sirve el esqueleto cacheado | Cierra y reabre la app; el shell se revalida y la API nunca se cachea |
| Veo «Modo demo» y datos que no son los míos | Has abierto la dirección con `?demo=1` o la carpeta demo | Quita el `?demo=1` de la dirección para usar los datos reales |
| `401 PIN requerido` en curl | Hay PIN y no has iniciado sesión | `POST /api/login` guardando la cookie (`-c`/`-b`) |
| El puerto 8080 está ocupado | Otro servicio lo usa | Cambia `CASAPANEL_PUERTO_HOST` en `.env` (Compose) o `CASAPANEL_PORT` |
| La letra grande no se queda | Navegador en modo privado o datos borrados | Vuelve a pulsar «Letra grande»; se guarda por navegador |
| Datos desaparecidos tras actualizar | Volumen no persistente | Comprueba que Compose usa el volumen `casapanel-data` y no lo borres con `down -v` |

Logs: `docker compose logs -f casapanel` o la salida del proceso Python.

---

## 🗺️ Roadmap

- [ ] Avisos (p. ej. ntfy/Telegram) cuando toca un recordatorio.
- [ ] Varios perfiles familiares con PIN por persona.
- [ ] Widget de tiempo y calendario familiar (ICS) en el Inicio.

---

## 🤝 Contribuir

Es un proyecto familiar, pero las mejoras son bienvenidas: abre un issue describiendo el problema o un pull request con tests. Mantén la regla de oro: **sin dependencias externas y sin datos reales** en el código ni en los ejemplos.

## 📄 Licencia

[MIT](LICENSE) © Arturo ([@arturorcespain](https://github.com/arturorcespain)).
