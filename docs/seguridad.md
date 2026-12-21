# Seguridad de CasaPanel

## Lo básico

1. **Nada de secretos en Git**: ni contraseñas, ni tu dominio real, ni
   contactos reales, ni la base de datos. `.env`, `config.json`, `data/`,
   el APK y su clave de firma están en `.gitignore`.
2. **Tras Zoraxy con geo-bloqueo** si lo publicas fuera de casa
   (ver [zoraxy.md](zoraxy.md)), y con HTTPS siempre.
3. **Cada persona con su cuenta**: la primera que crees es la
   administradora; crea las demás desde Administrar con contraseñas
   distintas. No hay registro abierto.

## Cuentas y sesiones

- Contraseñas guardadas con **PBKDF2-HMAC-SHA256** y sal aleatoria por
  persona; nunca en texto plano.
- Sesiones con token aleatorio del que solo se guarda el hash en la base
  de datos, cookie `HttpOnly` + `SameSite=Lax` (+ `Secure` tras HTTPS).
- Duran **180 días con renovación al usarlas**: actualizar el servidor o la
  app no echa a nadie. Solo se pide la contraseña al cerrar sesión, si el
  admin la restablece o tras medio año sin entrar.
- El login no revela si un usuario existe y bloquea temporalmente tras
  varios intentos fallidos.
- La foto de perfil se reduce en el navegador (256 px) y el servidor solo
  acepta JPEG/PNG de verdad, con límite de tamaño; solo la ven personas
  con sesión.

## Actualizaciones

- El endpoint `/api/actualizacion` y la descarga del APK son públicos a
  propósito (el APK no contiene secretos y la app lo comprueba antes de
  entrar); tras Zoraxy quedan protegidos por el geo-bloqueo.
- La APK debe firmarse **siempre con la misma clave**: guárdala fuera del
  repo y haz copia; sin ella, Android no dejará actualizar encima.
- CasaPanel **no** se actualiza solo desde dentro ni monta el socket de
  Docker: actualizar es `./actualizar.sh` en tu Proxmox.

## Si algo se filtra

1. Cambia las contraseñas afectadas desde Administrar (restablecer cierra
   las sesiones de esa persona).
2. Rota cualquier secreto que estuviera en un commit.
3. Revisa los registros de Zoraxy.
