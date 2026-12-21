# 🏠 CasaPanel Homelab

**El panel familiar de tu servidor doméstico, escrito en Rust** 🦀: un solo
binario nativo, rápido y con muy poca memoria, que sirve la misma interfaz
para el iPhone (web/PWA) y para la app Android de tus padres. Cada persona
entra con **su usuario, su contraseña y su foto**, saluda por su nombre
(«Buenos días, Arturo») y todo lo compartido dice **quién lo creó**, como
una pequeña red social de casa.

> 👉 **[Abrir la demo en vivo](https://arturorcespain.github.io/casapanel-homelab/demo/)**
> — entra como Arturo, Mamá o Papá y prueba a crear una sección en
> «Administrar». Sin instalar nada.
>
> 🔒 **Privacidad por diseño:** este repositorio no contiene dominios
> reales, IPs, contraseñas ni datos familiares. Los ejemplos usan
> placeholders como `casa.tudominio.example`.

![Inicio con perfil y actividad de la familia](docs/assets/inicio-perfil.svg)
![La app en el móvil](docs/assets/app-movil.svg)
![Panel de administrador: crear secciones](docs/assets/administrar.svg)
![Sorteos con historial, menú, casa al día y tiempo](docs/assets/novedades-060.svg)
![Mover, buscar, días especiales y sorteo familiar](docs/assets/novedades-050.svg)
![Entrar con tu usuario](docs/assets/login.svg)

## ✨ Qué hace

- **👤 Cuentas por persona**: usuario y contraseña (PBKDF2), foto de
  perfil, color de avatar y saludo según quién entra. La primera cuenta es
  la administradora; ella crea las demás. Sin registro abierto.
- **🔑 Sesión que se recuerda**: 180 días con renovación al usarla, guardada
  en la base de datos. Actualizar el servidor o la app **nunca** pide la
  contraseña otra vez; solo al cerrar sesión o si el admin la restablece.
- **🛒 Compra, ✅ Tareas, ⏰ Recordatorios, 📝 Notas, 👨‍👩‍👦 Familia y
  ❓ Ayuda**, cada cosa en su página con enlace propio (`#/recordatorios`
  para guardar en la tablet de tus padres), edición de **cualquier campo**,
  deshacer al borrar y «✓ Ya está hecho».
- **≡ Mover y añadir de todo**: arrastra con el dedo o el ratón (o con
  flechas ↑↓) la compra, las tareas, las notas, las secciones y tu Inicio;
  botón **«＋ Añadir»** global, **buscador de toda la casa**, duplicar con
  un toque y editar hasta la propia sección.
- **Útiles de verdad**: tareas con prioridad, responsable con foto y
  repetición diaria/semanal; compra con ⭐ habituales, cantidades +/− y
  compartir la lista; recordatorios que se **posponen** 10 min o 1 h y
  vista de la semana; notas con color y **foto adjunta**; Inicio y color
  de acento **a tu manera** en cada cuenta.
- **🎲 Sorteos de la casa**: ¿Quién friega hoy?, sacar la basura, cocinar
  el domingo, elegir película… Se crean y editan como categorías
  (participantes, cada día/semana/cuando queráis, **rueda justa** que
  reparte según el historial o azar puro), con «✓ Ya está hecho»,
  rehacer con ruleta de avatares e **historial de resultados antiguos**
  con fechas y quién lo hizo. Resumen en Inicio y Familia.
- **🗓️ Calendario familiar** mensual con tareas, recordatorios, días
  especiales, vencimientos y sorteos en una sola vista.
- **🍽️ Menú semanal** con comida y cena por día e ingredientes que pasan
  a la compra con un botón, sin duplicar.
- **🔧 Casa al día**: caldera, ITV, seguros y documentos con fecha, aviso
  en Inicio antes de que venzan y renovación de un toque.
- **🌤️ Tiempo de hoy en Inicio** (Open-Meteo, sin clave; ciudad elegida
  por el admin, con caché y sin romper nada si no hay internet) y barras
  de progreso de compra y tareas.
- **Caprichos de casa** 🎉: confeti al terminar las tareas o la compra,
  **días especiales** con cuenta atrás (plantilla 🎂 en Administrar),
  frase del día editable e insignias familiares en tu perfil.
- **🏷️ «Creado por» con avatar** en cada tarjeta compartida y
  **Actividad de la familia** en Inicio: quién añadió o terminó qué.
- **🛠️ Administrar** (solo admin): personas de la casa, **secciones nuevas
  sin tocar código** (nombre, icono, color y cómo funciona: lista con
  casillas, notas, recordatorios con hora o contactos con llamada),
  ocultar/reordenar/editar secciones, frase del día, ciudad del tiempo,
  comprobar actualizaciones y copia de seguridad. Al guardar, la sección
  aparece al instante para todos.
- **📱 Para tus padres, app Android** con icono y sin barra de navegador,
  que **se actualiza sola** avisando en pantalla cuando publicas una APK
  nueva en tu servidor. **Para tu iPhone**, web instalable (PWA) que se
  actualiza sola al abrirla.
- **♿ Pensado para padres**: letra grande, alto contraste, botones enormes
  y ayuda paso a paso. **Animaciones útiles y cortas** (entrar en una
  página, marcar hecho, arrastrar, avisos, progreso, ruleta del sorteo),
  sin rectángulos azules al pulsar y apagables en Mi perfil; se apagan
  solas con la letra grande o el movimiento reducido.
- **🦀 Motor Rust**: binario único, arranque instantáneo, SQLite incluido,
  sin dependencias que instalar en el servidor.

Sin sección de servicios ni estado del servidor: eso ya lo hace Homarr.
CasaPanel es solo lo familiar.

## 🚀 Montarlo en tu servidor (Proxmox)

Guía completa y simple en **[docs/despliegue.md](docs/despliegue.md)**.
Resumen:

```bash
git clone https://github.com/arturorcespain/casapanel-homelab.git
cd casapanel-homelab
cp .env.example .env
docker compose up -d --build
# Abre http://IP-DE-TU-SERVIDOR:8080 y crea tu cuenta (admin)
```

Después ponlo tras **Zoraxy** con un subdominio y geo-bloqueo
([docs/zoraxy.md](docs/zoraxy.md)). Actualizar es un comando:
`./actualizar.sh` ([docs/actualizar.md](docs/actualizar.md)).

| Variable | Defecto | Para qué |
|---|---|---|
| `CASAPANEL_PUERTO_HOST` | `8080` | Puerto en tu servidor (el contenedor escucha en 8080). |
| `CASAPANEL_SEED_DEMO` | `1` | Datos de ejemplo la primera vez. |
| `CASAPANEL_DB` | `/data/casapanel.db` | Base de datos (en el volumen). |
| `CASAPANEL_ACTUALIZACIONES` | `/data/actualizaciones` | APK + `version.json` para la app Android. |
| `CASAPANEL_CONFIG` | — | `config.json` privado con contactos iniciales. |

Ya no hay PIN: desde la 0.4.0 cada persona tiene su cuenta. Si vienes de
una versión anterior, tu base de datos se migra sola y lo que ya había
queda atribuido a «Casa».

## 📱 Cómo entra cada uno

- **Padres (Android):** instala la APK una vez, escribe la dirección de
  CasaPanel la primera vez y a partir de ahí abre directo con su icono.
  Cuando publiques una versión nueva, la app avisa y se actualiza encima
  sin perder sesión ni dirección. El código de la app está en
  [`android/`](android/README.md), con la guía de instalación paso a paso
  y cómo compilar el APK (`./android/compilar.sh`).
- **Tú (iPhone):** abre tu dirección en Safari → Compartir → **Añadir a
  pantalla de inicio**. Queda como una app y se actualiza sola.
- **Ordenador/tablet:** la misma web, adaptada a cada pantalla.

## 🔄 Actualizaciones

En **Administrar → Actualizaciones** puedes comprobar si hay versión nueva
en GitHub Releases. Actualizar el servidor es pegar `./actualizar.sh` en tu
Proxmox (un contenedor no debe sustituirse a sí mismo: necesitaría el
socket de Docker, un riesgo que no compensa). Publicar una APK nueva para
tus padres es dejar `CasaPanel.apk` + `version.json` en la carpeta de
actualizaciones del volumen. Todo explicado en
[docs/actualizar.md](docs/actualizar.md), incluido cómo activar el workflow
de releases ([docs/release-workflow.yml](docs/release-workflow.yml)).

## 🧑‍💻 Desarrollo

```bash
# Servidor Rust (necesitas Rust: https://rustup.rs)
cargo test --release
cargo run --release            # http://localhost:8080
CASAPANEL_SEED_DEMO=1 cargo run --release

# Demo estática para enseñar a la familia (herramienta, no la app)
python3 scripts/generar_demo.py
python3 -m http.server -d demo 8000

# App Android de tus padres (JDK 17 + SDK de Android, sin Gradle)
./android/compilar.sh   # deja dist/CasaPanel.apk firmado
```

La aplicación que corre es **solo el binario Rust** (`src/main.rs`) más la
interfaz web de `static/`. Los scripts de `scripts/` son herramientas de
desarrollo (generar la demo y los iconos).

Estructura:

```
src/main.rs          # servidor Rust: API, cuentas, secciones, SQLite
static/              # interfaz web (HTML/CSS/JS sin dependencias, PWA)
android/             # app Android (APK) que se actualiza sola
demo/ · docs/demo/   # demo estática publicada en GitHub Pages
docs/                # despliegue en Proxmox, Zoraxy, actualizar, seguridad
Dockerfile           # multi-etapa: compila Rust, imagen final mínima
docker-compose.yml   # despliegue guiado con volumen persistente
actualizar.sh        # actualizar con un comando
```

## 🔌 API (resumen)

JSON con `{"ok": true, ...}`; todo exige sesión salvo salud, login,
primera cuenta y el endpoint de actualización de la app.

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/health` | Salud y versión (healthcheck). |
| GET | `/api/auth/status` | Si hay cuentas, si has entrado y quién eres. |
| POST | `/api/auth/registro` | Crear la primera cuenta (admin). |
| POST | `/api/login` · `/api/logout` | Entrar / salir. |
| GET/PATCH | `/api/yo` · `/api/yo/foto` · `/api/yo/contrasena` | Tu perfil. |
| GET/POST | `/api/usuarios` | Personas de la casa (crear: solo admin). |
| GET | `/api/actividad` | Últimos movimientos de la familia. |
| GET | `/api/buscar?q=` | Buscador global de la casa. |
| POST | `/api/{recurso}/orden` · `/{id}/duplicar` | Reordenar arrastrando y duplicar. |
| GET | `/api/insignias` · `/api/frase` | Insignias del perfil y frase del día. |
| GET/POST | `/api/secciones` | Secciones (crear: solo admin). |
| GET/POST | `/api/secciones/{slug}/items` | Elementos de una sección nueva. |
| GET/POST/PATCH/DELETE | `/api/shopping` `/api/tasks` `/api/reminders` `/api/notes` `/api/contacts` | Lo de siempre, con «creado por». |
| GET/POST | `/api/export` · `/api/import` | Copia de seguridad (admin). |
| GET | `/api/actualizacion` · `/api/actualizacion/descargar` | APK nueva para la app Android. |

## 🔐 Seguridad

Ver [docs/seguridad.md](docs/seguridad.md). En corto: contraseñas con
PBKDF2-HMAC-SHA256 y sal, sesiones con token hasheado en BD y cookie
`HttpOnly`, límite de intentos de login, validación estricta, cabeceras de
seguridad y nada de secretos en el repo. Detrás de Zoraxy con geo-bloqueo,
defensa en profundidad.

## 📄 Licencia

MIT. Hecho en casa, para casa. 🏠
