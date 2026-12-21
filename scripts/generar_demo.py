"""Genera una carpeta demo estática de CasaPanel, sin backend.

Copia ``app/static`` a la carpeta destino, activa el modo demo
(``window.CASAPANEL_DEMO = true``) y convierte las rutas absolutas en
relativas, para poder publicar la demo en cualquier hosting estático
(GitHub Pages, un zip, abrirla desde el móvil…) y enseñarla a la familia
antes de instalarla en el servidor.

Uso:
    python3 scripts/generar_demo.py [carpeta-destino]   # por defecto: demo/
    python3 -m http.server -d demo 8000                 # para probarla
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ESTATICOS = RAIZ / "app" / "static"


def generar(destino: Path) -> Path:
    if destino.exists():
        shutil.rmtree(destino)
    destino.mkdir(parents=True)

    for archivo in ESTATICOS.iterdir():
        if archivo.name == "sw.js":
            continue  # la demo no registra service worker
        shutil.copy2(archivo, destino / archivo.name)

    # index.html: rutas relativas + flag de demo antes de app.js
    indice = destino / "index.html"
    html = indice.read_text(encoding="utf-8")
    html = html.replace('href="/static/', 'href="./')
    html = html.replace('src="/static/', 'src="./')
    html = html.replace('href="/manifest.webmanifest"', 'href="./manifest.webmanifest"')
    html = html.replace('href="/icon', 'href="./icon')
    html = html.replace(
        '<script src="./app.js" defer></script>',
        '<script>window.CASAPANEL_DEMO = true;</script>\n'
        '  <script src="./app.js" defer></script>',
    )
    indice.write_text(html, encoding="utf-8")

    # manifest: rutas relativas a la carpeta demo
    manifiesto = destino / "manifest.webmanifest"
    datos = json.loads(manifiesto.read_text(encoding="utf-8"))
    datos["start_url"] = "./index.html#/inicio"
    datos["scope"] = "./"
    for icono in datos.get("icons", []):
        icono["src"] = "." + icono["src"]
    for atajo in datos.get("shortcuts", []):
        atajo["url"] = "./index.html" + atajo["url"][1:]
        for icono in atajo.get("icons", []):
            icono["src"] = "." + icono["src"]
    manifiesto.write_text(
        json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return destino


if __name__ == "__main__":
    destino = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "demo"
    generar(destino)
    print(f"Demo generada en {destino}")
    print(f"Pruébala con: python3 -m http.server -d {destino} 8000")
