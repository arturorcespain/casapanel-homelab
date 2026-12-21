# CasaPanel para Android (app de tus padres)

Una aplicación de verdad, con su icono y sin barra de navegador, para que
tus padres entren en CasaPanel tocando un icono, igual que en cualquier
red social. Por dentro abre tu CasaPanel (el de tu servidor) a pantalla
completa, así que todo lo que compartís —compra, tareas, recordatorios,
notas— es lo mismo que ves tú en el iPhone.

- **Inicia sesión una sola vez.** La sesión se recuerda aunque la app se
  actualice: nunca les pedirá la contraseña otra vez por actualizar.
- **Se actualiza sola.** Al abrirla pregunta a tu servidor si hay una
  versión nueva; si la hay, avisa en pantalla («Hay una versión nueva de
  CasaPanel») y con un botón la descarga de tu servidor y la instala
  encima, sin perder usuario ni datos.
- Botón atrás normal, enlaces de teléfono que llaman, foto de perfil
  desde la galería o la cámara, y copia de seguridad que se guarda en
  Descargas. Permisos mínimos: internet e instalar su actualización.

## Instalarla en el Android de tus padres (una sola vez)

1. Pásales el archivo **`CasaPanel.apk`** (por WhatsApp, cable, correo…
   como prefieras) y que lo toquen para abrirlo.
2. Android avisará de que es una app de fuera de la tienda. Toca
   **Ajustes** en ese aviso, activa **«Permitir instalar aplicaciones»**
   (o «Instalar aplicaciones desconocidas») para la app desde la que lo
   abrieron, vuelve atrás y toca **Instalar**. Es normal: la app es
   tuya, no viene de Google Play.
3. Abre **CasaPanel** desde su icono nuevo.
4. La primera vez pide la **dirección de tu servidor**, por ejemplo
   `https://casa.tudominio.example` (la misma que usas en el iPhone).
   Escríbela y toca **Empezar**.
5. Inicia sesión con **su usuario y su contraseña** (los que les creaste
   en Administrar → Personas). Ya está: a partir de ahora solo tocar el
   icono.

Si un día cambias la dirección del servidor, mantén pulsada la esquina
superior izquierda de la pantalla dentro de la app: ahí puedes cambiarla,
recargar o buscar una actualización a mano.

## Cómo se actualiza sola después

Cuando publiques una versión nueva (ver
[../docs/actualizar.md](../docs/actualizar.md)), dejas el APK nuevo y su
`version.json` en la carpeta de actualizaciones de tu servidor. La
próxima vez que tus padres abran la app les saldrá el aviso con el botón
**Actualizar**. La primera vez Android les pedirá permiso para que
CasaPanel pueda instalar aplicaciones: la propia app se lo explica en
pantalla y les lleva al ajuste. Después ya no lo vuelve a pedir.

## Compilar el APK

Sin Gradle ni librerías: solo el JDK 17 y el SDK de Android (platform
android-34 y build-tools 34.0.0).

```bash
./android/compilar.sh   # deja dist/CasaPanel.apk y dist/version.json
```

La primera vez crea la clave de firma en `dist/casapanel.keystore` y su
contraseña en `dist/clave-firma.txt`. **Guarda los dos archivos fuera del
repo y haz copia**: todas las versiones deben firmarse con la misma
clave, porque sin ella Android no deja actualizar encima y tus padres
tendrían que desinstalar (perdiendo la sesión).

Para una versión nueva: sube `versionCode` y `versionName` en
`AndroidManifest.xml` (0.6.0 = 600; la siguiente podría ser 601 / 0.6.1),
compila y publica `dist/CasaPanel.apk` + `dist/version.json` en tu
servidor. El esquema es `versionCode = mayor*10000 + menor*100 + parche`
… o simplemente un número mayor que el anterior: lo único que importa es
que crezca.
