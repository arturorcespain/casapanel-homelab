# Seguridad de CasaPanel

CasaPanel guarda cosas de familia (compra, tareas, recordatorios, notas).
No es información crítica, pero merece el mismo cuidado que el resto del
homelab. Esta guía resume las reglas.

## Reglas de oro

1. **Nunca subas datos reales al repositorio**: ni tu dominio, ni IPs, ni el
   PIN, ni contactos reales, ni la base de datos. `.env`, `config.json` y
   `data/` están en `.gitignore`; los ejemplos usan `.example`.
2. **No expongas el panel directamente a Internet.** Entra por Zoraxy
   (HTTPS + geo-bloqueo) o quédate en la red local. Ver [zoraxy.md](zoraxy.md).
3. **Define `CASAPANEL_PIN`** siempre que el panel sea accesible fuera de tu
   red local. Sin PIN, cualquiera que alcance el puerto ve y modifica todo.

## El PIN y las sesiones

- El PIN se lee de la variable de entorno `CASAPANEL_PIN`; no se guarda en la
  base de datos ni en el código.
- La comparación es en tiempo constante (`hmac.compare_digest`).
- Tras iniciar sesión se crea un token aleatorio de 32 bytes guardado en
  memoria del servidor; el navegador lo recibe en una cookie `HttpOnly`
  (no accesible desde JavaScript) con `SameSite=Lax` y caducidad de 7 días.
- Al reiniciar el contenedor, las sesiones se pierden y hay que volver a
  introducir el PIN. Es intencionado: simple y seguro.
- Un PIN corto es cómodo para la familia pero débil frente a fuerza bruta:
  por eso debe ir **detrás** del geo-bloqueo/auth de Zoraxy, no en solitario
  frente a Internet.

## Backups

Desde la página **Ayuda** del panel puedes descargar una copia JSON de
todos los datos y restaurarla cuando quieras. Para una copia completa del
archivo, la base de datos es un único SQLite: hazla con el mecanismo de
backup en caliente de SQLite (no copies el archivo a pelo con el panel
escribiendo):

```bash
# Con Docker Compose
docker compose exec casapanel python -c \
  "import sqlite3; sqlite3.connect('/data/casapanel.db').backup(sqlite3.connect('/data/backup.db'))"
docker compose cp casapanel:/data/backup.db ./backup-casapanel.db

# Sin Docker
python3 -c "import sqlite3; sqlite3.connect('data/casapanel.db').backup(sqlite3.connect('backup-casapanel.db'))"
```

Guarda la copia junto al resto de backups del homelab y prueba a restaurarla
(parando el panel y sustituyendo el archivo) al menos una vez.

## Qué hace y qué no hace el panel

- No hace ninguna petición saliente: solo responde a quien le habla.
- No incluye analítica, fuentes externas ni CDN: todo se sirve desde tu servidor.
- Escapa el HTML de todo lo que muestra, para que una nota con `<script>`
  sea solo texto.
- Limita el tamaño del cuerpo de las peticiones (64 KB; 1 MB solo para
  importar una copia) y valida entradas con tipos estrictos (hora `HH:MM`,
  días 0–6, fechas ISO reales, textos con longitud máxima, campos
  desconocidos rechazados). Métodos no permitidos: 405.
- Cabeceras de seguridad en cada respuesta (CSP cerrada al propio origen,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`) y
  cookie de sesión `Secure` cuando la petición llega por HTTPS.

## Si algún día haces público el repositorio

1. Revisa todo el historial de Git en busca de dominios/IPs/datos reales
   (`git log -p | grep -i tudominio` con tu dominio real).
2. Rota el PIN si alguna vez estuvo en un commit.
3. Comprueba que `config.json`, `.env` y `data/` nunca se commitearon:
   `git log --all -- .env config.json data/`.
