# Actualizar CasaPanel sin complicarse

## El camino de un comando (recomendado)

En tu Proxmox, dentro de la carpeta del proyecto:

```bash
./actualizar.sh
```

Eso descarga la última versión, reconstruye la imagen y reinicia el
contenedor. **Tus datos, cuentas, fotos y sesiones no se tocan**: viven en
el volumen `casapanel-data`, y las sesiones duran 180 días renovándose con
el uso, así que nadie tiene que volver a escribir su contraseña.

¿Hay versión nueva? En **Administrar → Actualizaciones** tienes el botón
«Comprobar si hay versión nueva»: consulta GitHub Releases y te avisa en
lenguaje simple, con el comando a pegar.

> ¿Por qué no se actualiza solo desde el botón? Porque un contenedor que se
> sustituye a sí mismo necesitaría acceso al socket de Docker, y eso es un
> riesgo de seguridad grande para un panel familiar. El botón te avisa y
> actualizar es pegar un comando; es el equilibrio seguro.

## Auto-actualizar la imagen con Watchtower (opcional)

Si publicas la imagen en GHCR (ver «Publicar versiones» abajo), puedes
añadir Watchtower a tu compose para que actualice el contenedor cuando
haya imagen nueva. Es opcional y viene desactivado: Watchtower necesita el
socket de Docker, así que actívalo solo si te compensa.

## Cómo llega la actualización a cada uno

- **Tu iPhone (web/PWA):** solo. Al abrir CasaPanel, el navegador pide la
  versión nueva al servidor; nunca se queda con la web vieja cacheada.
- **La app Android de tus padres:** al abrirla comprueba en tu servidor si
  hay APK nueva (`GET /api/actualizacion`). Si la hay, avisa en pantalla
  («Hay una versión nueva de CasaPanel») con botón para descargar e
  instalar encima, sin perder la sesión ni la dirección guardada.

## Publicar una versión nueva de la app Android

1. Sube `versionCode` y `versionName` en `android/AndroidManifest.xml`
   (la 0.6.0 es el 600; la siguiente podría ser 601 / 0.6.1) y compila
   con `./android/compilar.sh`, **siempre con la misma clave de firma**
   (`dist/casapanel.keystore`; sin ella Android no deja actualizar
   encima). El script deja `dist/CasaPanel.apk` y `dist/version.json`
   ya preparados.
2. Deja en la carpeta de actualizaciones del volumen esos dos archivos:
   `CasaPanel.apk` y `version.json`:

   ```json
   {"versionCode": 601, "versionName": "0.6.1", "notas": "Qué cambia"}
   ```

   Desde el host, por ejemplo:

   ```bash
   docker cp CasaPanel.apk casapanel:/data/actualizaciones/CasaPanel.apk
   docker cp version.json casapanel:/data/actualizaciones/version.json
   ```

3. La próxima vez que tus padres abran la app, les avisará sola.

## Publicar versiones en GitHub (release)

Cada versión debería publicar en GitHub Releases: el binario de Linux, el
APK, `SHA256SUMS.txt` con los checksums y las notas de cambios. El
workflow que lo automatiza está en
[release-workflow.yml](release-workflow.yml): como la app de Muse no puede
subir archivos de `.github/workflows`, pégalo tú una vez desde la web de
GitHub (Actions → New workflow) si quieres que se haga solo al crear una
etiqueta `vX.Y.Z`. Sin workflow, el paso manual es: Releases → Draft a new
release → etiqueta `v0.6.0` → adjuntar binario, APK y checksums.
