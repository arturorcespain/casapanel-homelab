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
2. **Crea tu cuenta de administrador** al abrir CasaPanel la primera vez, aunque Zoraxy proteja el
   acceso: es defensa en profundidad.
3. **Crea el host en Zoraxy**: nuevo proxy inverso con
   - Dominio: `panel.tudominio.example`
   - Destino: `http://<ip-del-servidor-en-tu-LAN>:8080`
     (o `http://casapanel:8080` si Zoraxy y CasaPanel comparten red Docker).
4. **HTTPS**: activa el certificado Let's Encrypt para ese host en Zoraxy y
   fuerza la redirección de HTTP a HTTPS.
5. **Geo-bloqueo**: mantén la limitación por país que ya uses para el resto de
   servicios. CasaPanel no hace peticiones salientes, así que el geo-bloqueo
   no le afecta en nada: solo corta a quien intenta entrar desde fuera.
6. **No abras el 8080 en el router.** Si quieres acceso directo en casa,
   deja el puerto publicado solo en la LAN; desde fuera se entra por Zoraxy.

## Comprobación final

- Desde fuera de casa (datos móviles): `https://panel.tudominio.example`
  pide tu usuario y contraseña y muestra el panel familiar.
- Desde un país no permitido (o una VPN extranjera): Zoraxy corta antes de
  llegar al panel.
- `http://<tu-ip-pública>:8080` no responde: el puerto no está abierto.
