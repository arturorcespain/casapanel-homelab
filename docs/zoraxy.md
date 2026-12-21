# Publicar CasaPanel tras Zoraxy

Guía para acceder a CasaPanel desde fuera de casa sin abrir puertos extra:
Zoraxy actúa como único punto de entrada HTTPS y CasaPanel queda detrás.

> Todos los dominios de esta guía son ejemplos (`tudominio.example`).
> Sustitúyelos por los tuyos solo en tu configuración privada, nunca en el repo.

## Idea general

```
Internet ──443──▶ Zoraxy (HTTPS + geo-bloqueo + auth opcional)
                     │
                     ├── nextcloud.tudominio.example ─▶ Nextcloud
                     ├── gitea.tudominio.example ─────▶ Gitea
                     └── panel.tudominio.example ─────▶ CasaPanel :8080
Red local ─────────▶ CasaPanel :8080 (opcional, solo LAN)
```

## Pasos

1. **Arranca CasaPanel** con Docker Compose como indica el README y comprueba
   en local: `curl http://localhost:8080/api/health`.
2. **Define un PIN** en `.env` (`CASAPANEL_PIN=...`) aunque Zoraxy proteja el
   acceso: es defensa en profundidad.
3. **Crea el host en Zoraxy**: nuevo proxy inverso con
   - Dominio: `panel.tudominio.example`
   - Destino: `http://<ip-del-servidor-en-tu-LAN>:8080`
     (o `http://casapanel:8080` si Zoraxy y CasaPanel comparten red Docker).
4. **HTTPS**: activa el certificado Let's Encrypt para ese host en Zoraxy y
   fuerza la redirección de HTTP a HTTPS.
5. **Geo-bloqueo**: mantén la limitación por país que ya uses para el resto de
   servicios. Ten en cuenta que el geo-bloqueo también afecta a los chequeos
   del monitor si monitorizas URLs públicas desde una IP que Zoraxy bloquee.
6. **No abras el 8080 en el router.** Si quieres acceso directo en casa,
   deja el puerto publicado solo en la LAN; desde fuera se entra por Zoraxy.

## Monitorización y geo-bloqueo (importante)

CasaPanel comprueba los servicios haciendo peticiones HTTP. Si apuntas el
monitor a las URLs públicas (`https://gitea.tudominio.example`) y Zoraxy
responde `403` por geo-bloqueo o pide autenticación, el panel marcará esos
servicios como 🔴 aunque funcionen perfectamente para ti.

Soluciones, de mejor a peor:

1. **URLs internas**: en tu `config.json` privado pon las direcciones de la
   red local o de Docker (p. ej. `http://nextcloud:80` o
   `http://192.168.1.10:8081`). El chequeo no pasa por Zoraxy y refleja si el
   servicio vive de verdad. El enlace «Abrir servicio» apuntará a la URL
   interna, útil en casa pero no desde fuera.
2. **Permitir la IP del panel en Zoraxy**: si tu versión lo permite, exime la
   IP interna desde la que chequea CasaPanel del geo-bloqueo/auth para esos
   hosts.
3. **Aceptar el 403 como «vivo»**: no implementado a propósito; un 403 también
   puede ser un problema real de configuración.

## Comprobación final

- Desde fuera de casa (datos móviles): `https://panel.tudominio.example`
  pide el PIN y muestra los servicios en verde.
- Desde un país no permitido (o una VPN extranjera): Zoraxy corta antes de
  llegar al panel.
- `http://<tu-ip-pública>:8080` no responde: el puerto no está abierto.
