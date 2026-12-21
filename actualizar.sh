#!/bin/sh
# Actualizar CasaPanel en tu servidor (Proxmox LXC/VM con Docker) con un
# solo comando:  ./actualizar.sh
# Descarga la última versión del código, reconstruye la imagen y reinicia
# el contenedor. Tus datos, cuentas, fotos y sesiones viven en el volumen
# casapanel-data y NO se tocan: nadie tiene que volver a iniciar sesión.
set -eu
cd "$(dirname "$0")"
echo "⬇  Descargando la última versión de CasaPanel…"
git pull --ff-only
echo "🔨 Construyendo la nueva imagen (el motor es Rust: tarda un poco la primera vez)…"
docker compose build
echo "🔄 Reiniciando CasaPanel con la versión nueva…"
docker compose up -d
echo "✅ CasaPanel actualizado. La web del iPhone se actualiza sola al abrirla;"
echo "   la app Android de la familia avisará en pantalla si hay APK nueva."
docker compose ps
