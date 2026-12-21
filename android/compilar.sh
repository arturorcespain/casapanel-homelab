#!/usr/bin/env bash
# Compila CasaPanel.apk sin Gradle ni dependencias: solo el JDK y las
# herramientas del SDK de Android (aapt2, d8, zipalign, apksigner).
#
# Requisitos:
#   - JDK 17 (JAVA_HOME o java en el PATH)
#   - SDK de Android con platform android-34 y build-tools 34.0.0
#     (ANDROID_HOME; por defecto ~/workspace/android-sdk o ~/Android/Sdk)
#
# Firma: usa dist/casapanel.keystore. Si no existe, lo crea y guarda la
# contraseña en dist/clave-firma.txt. GUARDA AMBOS ARCHIVOS fuera del repo:
# sin esa clave, Android no dejará actualizar la app encima y tus padres
# tendrían que desinstalar y perder la sesión.
# La contraseña también puede venir de la variable CASAPANEL_CLAVE_FIRMA.
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/.." && pwd)"
DIST="$RAIZ/dist"
TRABAJO="$AQUI/build"
mkdir -p "$DIST" "$TRABAJO"

ANDROID_HOME="${ANDROID_HOME:-}"
if [ -z "$ANDROID_HOME" ]; then
  for candidato in "$HOME/workspace/android-sdk" "$HOME/Android/Sdk"; do
    if [ -d "$candidato" ]; then ANDROID_HOME="$candidato"; break; fi
  done
fi
if [ -z "$ANDROID_HOME" ] || [ ! -d "$ANDROID_HOME" ]; then
  echo "No encuentro el SDK de Android. Define ANDROID_HOME." >&2
  exit 1
fi

if [ -n "${JAVA_HOME:-}" ]; then
  JAVAC="$JAVA_HOME/bin/javac"; KEYTOOL="$JAVA_HOME/bin/keytool"; JAVA="$JAVA_HOME/bin/java"
  export PATH="$JAVA_HOME/bin:$PATH"  # d8/apksigner buscan java en el PATH
else
  JAVAC=javac; KEYTOOL=keytool; JAVA=java
fi

PLATAFORMA="$ANDROID_HOME/platforms/android-34/android.jar"
HERRAMIENTAS="$ANDROID_HOME/build-tools/34.0.0"
for f in "$PLATAFORMA" "$HERRAMIENTAS/aapt2" "$HERRAMIENTAS/d8" \
         "$HERRAMIENTAS/zipalign" "$HERRAMIENTAS/apksigner"; do
  if [ ! -e "$f" ]; then
    echo "Falta $f (instala platform android-34 y build-tools 34.0.0)." >&2
    exit 1
  fi
done

# --- Clave de firma -------------------------------------------------------
KEYSTORE="${CASAPANEL_KEYSTORE:-$DIST/casapanel.keystore}"
CLAVE="${CASAPANEL_CLAVE_FIRMA:-}"
if [ -z "$CLAVE" ] && [ -f "$DIST/clave-firma.txt" ]; then
  CLAVE="$(cat "$DIST/clave-firma.txt")"
fi
if [ ! -f "$KEYSTORE" ]; then
  if [ -z "$CLAVE" ]; then
    CLAVE="$(head -c 24 /dev/urandom | base64 | tr -d '/+=' | head -c 24)"
    printf '%s' "$CLAVE" > "$DIST/clave-firma.txt"
    chmod 600 "$DIST/clave-firma.txt"
    echo "Clave de firma creada; contraseña guardada en dist/clave-firma.txt"
    echo "GUÁRDALA junto al keystore: sin ella no se podrá actualizar encima."
  fi
  "$KEYTOOL" -genkeypair -keystore "$KEYSTORE" -alias casapanel \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$CLAVE" -keypass "$CLAVE" \
    -dname "CN=CasaPanel Homelab, O=Casa, C=ES" >/dev/null
fi
if [ -z "$CLAVE" ]; then
  echo "Falta la contraseña de la clave (CASAPANEL_CLAVE_FIRMA o dist/clave-firma.txt)." >&2
  exit 1
fi

# --- Iconos PNG heredados (Android < 8; los nuevos usan el adaptativo) ---
# No van en el repo (binarios): se generan desde static/icon-512.png.
if [ ! -f "$AQUI/res/mipmap-xxxhdpi/ic_launcher.png" ]; then
  if [ ! -f "$RAIZ/static/icon-512.png" ] && [ -f "$RAIZ/scripts/generar_iconos.py" ]; then
    python3 "$RAIZ/scripts/generar_iconos.py" || true
  fi
  python3 - "$RAIZ" <<'PYEOF'
import os, sys
from PIL import Image
raiz = sys.argv[1]
src = Image.open(os.path.join(raiz, "static/icon-512.png")).convert("RGBA")
for carpeta, tam in [("mdpi",48),("hdpi",72),("xhdpi",96),("xxhdpi",144),("xxxhdpi",192)]:
    d = os.path.join(raiz, "android/res", f"mipmap-{carpeta}")
    os.makedirs(d, exist_ok=True)
    img = src.resize((tam, tam), Image.LANCZOS)
    img.save(os.path.join(d, "ic_launcher.png"))
    img.save(os.path.join(d, "ic_launcher_round.png"))
PYEOF
fi

# --- Recursos y manifiesto ------------------------------------------------
rm -rf "$TRABAJO/res-compilados" "$TRABAJO/clases" "$TRABAJO/dex"
mkdir -p "$TRABAJO/res-compilados" "$TRABAJO/clases" "$TRABAJO/dex"
"$HERRAMIENTAS/aapt2" compile --dir "$AQUI/res" -o "$TRABAJO/res-compilados"
"$HERRAMIENTAS/aapt2" link \
  -o "$TRABAJO/casapanel-sin-dex.apk" \
  -I "$PLATAFORMA" \
  --manifest "$AQUI/AndroidManifest.xml" \
  --java "$TRABAJO/clases" \
  --min-sdk-version 24 --target-sdk-version 34 \
  "$TRABAJO"/res-compilados/*.flat

# --- Código Java -> dex ---------------------------------------------------
find "$AQUI/src" "$TRABAJO/clases" -name '*.java' > "$TRABAJO/fuentes.txt"
"$JAVAC" -source 8 -target 8 -encoding UTF-8 \
  -bootclasspath "$PLATAFORMA" -classpath "$PLATAFORMA" \
  -d "$TRABAJO/clases" @"$TRABAJO/fuentes.txt" 2>/dev/null || \
"$JAVAC" --release 8 -encoding UTF-8 \
  -classpath "$PLATAFORMA" \
  -d "$TRABAJO/clases" @"$TRABAJO/fuentes.txt"
"$HERRAMIENTAS/d8" --lib "$PLATAFORMA" --min-api 24 \
  --output "$TRABAJO/dex" $(find "$TRABAJO/clases" -name '*.class')

# --- Empaquetar, alinear y firmar ----------------------------------------
cp "$TRABAJO/casapanel-sin-dex.apk" "$TRABAJO/casapanel-sin-firmar.apk"
(cd "$TRABAJO/dex" && zip -q "$TRABAJO/casapanel-sin-firmar.apk" classes.dex)
"$HERRAMIENTAS/zipalign" -f -p 4 \
  "$TRABAJO/casapanel-sin-firmar.apk" "$TRABAJO/casapanel-alineado.apk"
"$HERRAMIENTAS/apksigner" sign \
  --ks "$KEYSTORE" --ks-key-alias casapanel \
  --ks-pass "pass:$CLAVE" --key-pass "pass:$CLAVE" \
  --out "$DIST/CasaPanel.apk" "$TRABAJO/casapanel-alineado.apk"
rm -f "$DIST/CasaPanel.apk.idsig"  # firma v4: no hace falta para instalar
"$HERRAMIENTAS/apksigner" verify --verbose "$DIST/CasaPanel.apk" | head -4

# version.json listo para dejar junto al APK en el servidor.
CODIGO="$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' "$AQUI/AndroidManifest.xml" | head -1)"
NOMBRE="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' "$AQUI/AndroidManifest.xml" | head -1)"
printf '{"versionCode": %s, "versionName": "%s", "notas": ""}\n' "$CODIGO" "$NOMBRE" \
  > "$DIST/version.json"

echo "Listo: $DIST/CasaPanel.apk (versionCode $CODIGO, versionName $NOMBRE)"
ls -lh "$DIST/CasaPanel.apk"
