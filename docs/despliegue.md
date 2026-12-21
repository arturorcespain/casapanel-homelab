# Montar CasaPanel en tu servidor (Proxmox), paso a paso

CasaPanel es un contenedor Docker pequeño: el motor está escrito en **Rust**
(un binario nativo rápido que gasta muy poca memoria) y sirve la interfaz
web que usan el iPhone y la app Android. No hay que instalar Python ni
ninguna dependencia a mano.

## 1. Dónde ponerlo en Proxmox

Vale cualquiera de estas dos opciones:

- **Un LXC con Docker** (lo más ligero): crea un contenedor Debian/Ubuntu,
  instala Docker dentro y sigue abajo. Si Docker dentro del LXC te da
  problemas, marca *nesting* en las opciones del contenedor.
- **Una VM pequeña con Docker**: 1 CPU y 512 MB–1 GB de RAM sobran.

## 2. Descargar y arrancar (un comando por línea)

```bash
git clone https://github.com/arturorcespain/casapanel-homelab.git
cd casapanel-homelab
cp .env.example .env        # ajusta el puerto si el 8080 está ocupado
docker compose up -d --build
```

La primera compilación tarda unos minutos (compila Rust y SQLite); las
siguientes usan caché. Comprueba que está vivo:

```bash
docker compose ps           # debe decir "healthy"
curl http://localhost:8080/api/health
```

## 3. Crear tu cuenta y las de tu familia

1. Abre `http://IP-DE-TU-SERVIDOR:8080` en tu iPhone u ordenador.
2. La primera vez te pide crear **tu cuenta**: serás la persona
   administradora. Pon tu foto en «Mi perfil».
3. Entra en **Administrar** (solo lo ves tú) y crea las cuentas de tus
   padres con un usuario y una contraseña fáciles. Díselos una vez: en su
   móvil la sesión se recuerda sola (180 días, se renueva con el uso).
4. En Administrar también puedes **crear secciones nuevas** (Mascotas,
   Huerto, lo que sea) con su icono, color y forma de funcionar; aparecen
   al instante para toda la familia.

## 4. Publicarlo con tu dominio tras Zoraxy

Para entrar desde fuera de casa y que la app Android se conecte:

1. En Zoraxy crea un host nuevo, por ejemplo `casa.tudominio.example`,
   apuntando a `http://IP-DE-TU-SERVIDOR:8080`.
2. Activa el certificado HTTPS y el **geo-bloqueo** como en tus demás
   servicios (ver [zoraxy.md](zoraxy.md)).
3. Esa dirección es la que pondrás en la app Android la primera vez y la
   que guardarás en el iPhone con «Añadir a pantalla de inicio».

## 5. Dónde viven los datos y copia de seguridad

Todo lo importante está en el volumen Docker **`casapanel-data`**:
la base de datos (cuentas, fotos, compra, tareas, secciones…) y la carpeta
`actualizaciones/` con el APK para la app Android.

Copia de seguridad del volumen:

```bash
docker run --rm -v casapanel-homelab_casapanel-data:/data -v "$PWD":/copia \
  debian:bookworm-slim tar czf /copia/casapanel-copia.tar.gz -C /data .
```

Y desde la propia app, en **Administrar → Copia de seguridad**, puedes
descargar/restaurar un JSON con los datos de casa.

## 6. Actualizar

Un comando: `./actualizar.sh` — ver [actualizar.md](actualizar.md).
Nadie pierde su sesión ni sus datos al actualizar.
