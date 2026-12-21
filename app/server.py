"""Servidor HTTP y rutas de la API JSON de CasaPanel.

Usa ``http.server.ThreadingHTTPServer`` de la biblioteca estándar: sin
dependencias, suficiente para una red doméstica y fácil de auditar.

Endurecimiento (0.3.0):
- Validación estricta en los repositorios + campos desconocidos rechazados.
- Cuerpo limitado (64 KB; 1 MB solo para importar una copia), JSON inválido
  y tipos incorrectos devuelven 400 con mensaje claro en español.
- Métodos no permitidos en rutas conocidas: 405 con cabecera ``Allow``.
- Cabeceras de seguridad en todas las respuestas y ``Cache-Control:
  no-store`` en la API. Los logs no llevan query string ni cuerpos.
"""
from __future__ import annotations

import json
import mimetypes
import re
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from . import __version__
from .auth import AuthManager
from .config import Config
from .db import Database
from .reminders import upcoming
from .repositories import (
    ContactRepository,
    NoteRepository,
    ReminderRepository,
    ShoppingRepository,
    TaskRepository,
)

STATIC_DIR = Path(__file__).parent / "static"
MAX_BODY_BYTES = 64 * 1024
MAX_IMPORT_BYTES = 1024 * 1024

# Archivos PWA servidos desde la raíz (el service worker necesita ese ámbito).
ARCHIVOS_RAIZ = {
    "/manifest.webmanifest": "manifest.webmanifest",
    "/sw.js": "sw.js",
    "/icon.svg": "icon.svg",
    "/icon-192.png": "icon-192.png",
    "/icon-512.png": "icon-512.png",
}
TIPOS_MIME = {
    ".webmanifest": "application/manifest+json",
    ".svg": "image/svg+xml",
    ".js": "text/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".png": "image/png",
}
CABECERAS_SEGURIDAD = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    # Todo sale del propio servidor: sin CDN ni fuentes externas. El script
    # inline del index (tema sin parpadeo) y los style="--grad:…" obligan a
    # permitir inline en script/estilos; el resto queda cerrado.
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
        "connect-src 'self'; manifest-src 'self'; worker-src 'self'; "
        "base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    ),
}


class CasaPanelApp:
    """Agrupa configuración, BD, repositorios y autenticación."""

    def __init__(self, config: Config) -> None:
        self.config = config
        self.db = Database(config.db_path)
        if config.seed_demo:
            self.db.seed_demo()
        self.shopping = ShoppingRepository(self.db)
        self.tasks = TaskRepository(self.db)
        self.reminders = ReminderRepository(self.db)
        self.notes = NoteRepository(self.db)
        self.contacts = ContactRepository(self.db)
        self.contacts.seed_if_new(config.contacts)
        self.auth = AuthManager(config.pin, config.session_ttl_seconds)

    # -- copia de seguridad -------------------------------------------------
    def exportar(self) -> dict:
        return {
            "aplicacion": "casapanel-homelab",
            "version": __version__,
            "exportado_en": datetime.now().isoformat(timespec="seconds"),
            "compra": self.shopping.list(),
            "tareas": self.tasks.list(),
            "recordatorios": self.reminders.list(),
            "notas": self.notes.list(),
            "contactos": self.contacts.list(),
        }

    def importar(self, datos: object) -> dict:
        """Reemplaza todos los datos por los de una copia exportada.

        Valida todo antes de tocar la BD y aplica el cambio en una sola
        transacción: o entra la copia entera o no entra nada.
        """
        if not isinstance(datos, dict):
            raise ValueError("La copia no tiene el formato esperado.")
        if datos.get("aplicacion") not in (None, "casapanel-homelab"):
            raise ValueError("Ese archivo no es una copia de CasaPanel.")
        listas = {}
        for clave in ("compra", "tareas", "recordatorios", "notas", "contactos"):
            valor = datos.get(clave, [])
            if not isinstance(valor, list) or len(valor) > 5000:
                raise ValueError(f"La copia tiene una lista «{clave}» no válida.")
            if not all(isinstance(item, dict) for item in valor):
                raise ValueError(f"La copia tiene elementos no válidos en «{clave}».")
            listas[clave] = valor

        # Validación previa con una BD temporal en memoria: si algo falla,
        # la BD real queda intacta.
        temporal = Database(":memory:")
        try:
            self._volcar(temporal, listas)
        finally:
            temporal.close()

        with self.db.transaction():
            for tabla in ("shopping_items", "tasks", "reminders", "notes", "contacts"):
                self.db.execute(f"DELETE FROM {tabla}")  # noqa: S608 - nombre fijo
            self._volcar(self.db, listas)
        return {clave: len(valor) for clave, valor in listas.items()}

    @staticmethod
    def _volcar(db: Database, listas: dict) -> None:
        compra = ShoppingRepository(db)
        for item in listas["compra"]:
            compra.add(item.get("nombre"), item.get("cantidad", ""),
                       item.get("categoria", "General"), item.get("comprado", False))
        tareas = TaskRepository(db)
        for item in listas["tareas"]:
            tareas.add(item.get("titulo"), item.get("responsable", ""),
                       item.get("fecha"), item.get("completada", False))
        recordatorios = ReminderRepository(db)
        for item in listas["recordatorios"]:
            recordatorios.add(item.get("titulo"), item.get("hora"), item.get("dias"),
                              item.get("nota", ""), item.get("activo", True),
                              item.get("ultimo_hecho"))
        notas = NoteRepository(db)
        for item in listas["notas"]:
            notas.add(item.get("titulo"), item.get("contenido", ""), item.get("fijada", False))
        contactos = ContactRepository(db)
        for item in listas["contactos"]:
            contactos.add(item.get("nombre"), item.get("telefono"), item.get("nota", ""))


def _solo_campos(body: dict, permitidos: set[str]) -> dict:
    desconocidos = set(body) - permitidos
    if desconocidos:
        raise ValueError(f"Campo no reconocido: {sorted(desconocidos)[0]}.")
    return body


def make_handler(app: CasaPanelApp) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        server_version = f"CasaPanel/{__version__}"
        protocol_version = "HTTP/1.1"

        # -- utilidades -----------------------------------------------------
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            # Log mínimo a stdout; sin query string, cuerpos ni cookies.
            ruta = urlparse(self.path).path
            print(f"[casapanel] {self.command} {ruta} -> {args[1] if len(args) > 1 else ''}")

        def _cabeceras(self, extra: dict | None = None) -> None:
            for key, value in CABECERAS_SEGURIDAD.items():
                self.send_header(key, value)
            for key, value in (extra or {}).items():
                self.send_header(key, value)

        def _send_json(self, payload: Any, status: int = 200, extra_headers: dict | None = None) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self._cabeceras(extra_headers)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _send_error_json(self, status: int, mensaje: str, extra: dict | None = None) -> None:
            self._send_json({"ok": False, "error": mensaje}, status=status, extra_headers=extra)

        def _read_json_body(self, maximo: int = MAX_BODY_BYTES) -> dict:
            tipo = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            bruto = self.headers.get("Content-Length")
            try:
                length = int(bruto) if bruto is not None else 0
            except ValueError:
                raise ValueError("Cabecera Content-Length no válida.") from None
            if length < 0:
                raise ValueError("Cabecera Content-Length no válida.")
            if length == 0:
                return {}
            if tipo and tipo != "application/json":
                raise ValueError("El cuerpo debe enviarse como JSON (application/json).")
            if length > maximo:
                # No se lee el cuerpo entero: se responde 413 y se cierra
                # la conexión para que no queden restos sin consumir.
                self.close_connection = True
                raise _CuerpoDemasiadoGrande()
            raw = self.rfile.read(length)
            if not raw:
                return {}
            try:
                data = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                raise ValueError("El cuerpo no es JSON válido.") from None
            if not isinstance(data, dict):
                raise ValueError("Se esperaba un objeto JSON.")
            return data

        def _is_authenticated(self) -> bool:
            token = AuthManager.token_from_cookie_header(self.headers.get("Cookie"))
            return app.auth.is_valid_session(token)

        def _require_auth(self) -> bool:
            if self._is_authenticated():
                return True
            self._send_error_json(401, "PIN requerido. Inicia sesión en /api/login.")
            return False

        def _es_https(self) -> bool:
            # Detrás de Zoraxy la petición llega por HTTP pero con esta
            # cabecera; sirve para marcar la cookie como Secure.
            return (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip() == "https"

        def _serve_static(self, name: str) -> None:
            # Solo archivos conocidos dentro de static/, sin traversal.
            safe = Path(name).name
            path = STATIC_DIR / safe
            if not path.is_file():
                self._send_error_json(404, "No encontrado.")
                return
            body = path.read_bytes()
            content_type = (
                TIPOS_MIME.get(path.suffix.lower())
                or mimetypes.guess_type(path.name)[0]
                or "application/octet-stream"
            )
            if content_type.startswith("text/") or content_type in {
                "application/javascript", "application/manifest+json",
            }:
                content_type += "; charset=utf-8"
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            if safe == "sw.js":
                # El service worker debe revalidarse siempre y controlar "/".
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Service-Worker-Allowed", "/")
            elif path.suffix.lower() in {".png", ".svg", ".webmanifest"}:
                self.send_header("Cache-Control", "public, max-age=86400")
            else:
                self.send_header("Cache-Control", "no-cache")
            self._cabeceras()
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        # -- enrutado -------------------------------------------------------
        def do_GET(self) -> None:
            self._dispatch("GET")

        def do_HEAD(self) -> None:
            self._dispatch("HEAD")

        def do_POST(self) -> None:
            self._dispatch("POST")

        def do_PATCH(self) -> None:
            self._dispatch("PATCH")

        def do_PUT(self) -> None:
            self._dispatch("PUT")

        def do_DELETE(self) -> None:
            self._dispatch("DELETE")

        def do_OPTIONS(self) -> None:
            self._dispatch("OPTIONS")

        def _dispatch(self, method: str) -> None:
            path = urlparse(self.path).path.rstrip("/") or "/"
            try:
                self._route(method, path)
            except _CuerpoDemasiadoGrande:
                self._send_error_json(413, "El cuerpo de la petición es demasiado grande.",
                                      extra={"Connection": "close"})
            except ValueError as exc:
                self._send_error_json(400, str(exc))
            except KeyError:
                self._send_error_json(404, "Elemento no encontrado.")
            except BrokenPipeError:
                pass
            except Exception as exc:  # nunca filtrar trazas al cliente
                print(f"[casapanel] error interno: {type(exc).__name__}")
                self._send_error_json(500, "Error interno del servidor.")

        def _metodo_no_permitido(self, permitidos: list[str]) -> None:
            self._send_error_json(
                405, "Método no permitido en esta ruta.",
                extra={"Allow": ", ".join(permitidos)},
            )

        def _route(self, method: str, path: str) -> None:
            lectura = method in {"GET", "HEAD"}
            # Página principal y estáticos (la API es la que exige PIN).
            if path in {"/", "/index.html"}:
                if not lectura:
                    return self._metodo_no_permitido(["GET", "HEAD"])
                return self._serve_static("index.html")
            if path.startswith("/static/"):
                if not lectura:
                    return self._metodo_no_permitido(["GET", "HEAD"])
                return self._serve_static(path.removeprefix("/static/"))
            if path in ARCHIVOS_RAIZ:
                if not lectura:
                    return self._metodo_no_permitido(["GET", "HEAD"])
                return self._serve_static(ARCHIVOS_RAIZ[path])

            # Salud: siempre pública (la usa el healthcheck de Docker).
            if path == "/api/health":
                if not lectura:
                    return self._metodo_no_permitido(["GET", "HEAD"])
                return self._send_json({
                    "ok": True,
                    "servicio": "casapanel-homelab",
                    "version": __version__,
                    "hora": datetime.now().isoformat(timespec="seconds"),
                    "auth_activada": app.auth.enabled,
                })

            # Autenticación.
            if path == "/api/auth/status":
                if method != "GET":
                    return self._metodo_no_permitido(["GET"])
                return self._send_json({
                    "ok": True,
                    "auth_activada": app.auth.enabled,
                    "autenticado": self._is_authenticated(),
                })
            if path == "/api/login":
                if method != "POST":
                    return self._metodo_no_permitido(["POST"])
                if not app.auth.enabled:
                    return self._send_json({"ok": True, "mensaje": "Sin PIN configurado."})
                body = _solo_campos(self._read_json_body(), {"pin"})
                pin = body.get("pin", "")
                if not isinstance(pin, str) or not app.auth.check_pin(pin):
                    return self._send_error_json(401, "PIN incorrecto.")
                token = app.auth.create_session()
                return self._send_json(
                    {"ok": True, "mensaje": "Sesión iniciada."},
                    extra_headers={"Set-Cookie": app.auth.cookie_header(token, seguro=self._es_https())},
                )
            if path == "/api/logout":
                if method != "POST":
                    return self._metodo_no_permitido(["POST"])
                self._read_json_body()
                token = AuthManager.token_from_cookie_header(self.headers.get("Cookie"))
                app.auth.destroy_session(token)
                return self._send_json(
                    {"ok": True},
                    extra_headers={"Set-Cookie": AuthManager.clear_cookie_header()},
                )

            if not path.startswith("/api/"):
                return self._send_error_json(404, "No encontrado.")
            if not self._require_auth():
                return

            if self._crud(method, path):
                return
            self._send_error_json(404, "Ruta de API no encontrada.")

        # -- recursos -------------------------------------------------------
        def _crud(self, method: str, path: str) -> bool:
            # Copia de seguridad: exportar / importar todo.
            if path == "/api/export":
                if method != "GET":
                    self._metodo_no_permitido(["GET"])
                else:
                    self._send_json(
                        {"ok": True, "datos": app.exportar()},
                        extra_headers={
                            "Content-Disposition": 'attachment; filename="casapanel-copia.json"'
                        },
                    )
                return True
            if path == "/api/import":
                if method != "POST":
                    self._metodo_no_permitido(["POST"])
                else:
                    body = _solo_campos(self._read_json_body(MAX_IMPORT_BYTES), {"datos"})
                    conteo = app.importar(body.get("datos"))
                    self._send_json({"ok": True, "importado": conteo})
                return True

            if path == "/api/reminders/upcoming":
                if method != "GET":
                    self._metodo_no_permitido(["GET"])
                else:
                    self._send_json({"ok": True, "proximos": upcoming(app.reminders.list())})
                return True

            # Colecciones: GET lista, POST crea.
            colecciones = {
                "/api/shopping": (
                    app.shopping, {"nombre", "cantidad", "categoria", "comprado"},
                    lambda b: app.shopping.add(b.get("nombre"), b.get("cantidad", ""),
                                               b.get("categoria", "General"),
                                               b.get("comprado", False)),
                ),
                "/api/tasks": (
                    app.tasks, {"titulo", "responsable", "fecha", "completada"},
                    lambda b: app.tasks.add(b.get("titulo"), b.get("responsable", ""),
                                            b.get("fecha"), b.get("completada", False)),
                ),
                "/api/reminders": (
                    app.reminders, {"titulo", "hora", "dias", "nota", "activo"},
                    lambda b: app.reminders.add(b.get("titulo"), b.get("hora"), b.get("dias"),
                                                b.get("nota", ""), b.get("activo", True)),
                ),
                "/api/notes": (
                    app.notes, {"titulo", "contenido", "fijada"},
                    lambda b: app.notes.add(b.get("titulo"), b.get("contenido", ""),
                                            b.get("fijada", False)),
                ),
                "/api/contacts": (
                    app.contacts, {"nombre", "telefono", "nota"},
                    lambda b: app.contacts.add(b.get("nombre"), b.get("telefono"),
                                               b.get("nota", "")),
                ),
            }
            if path in colecciones:
                repo, campos, crear = colecciones[path]
                if method == "GET":
                    extra = {}
                    if path == "/api/reminders":
                        extra["proximos"] = upcoming(app.reminders.list())
                    self._send_json({"ok": True, "items": repo.list(), **extra})
                elif method == "POST":
                    body = _solo_campos(self._read_json_body(), campos)
                    self._send_json({"ok": True, "item": crear(body)}, status=201)
                elif path == "/api/shopping" and method == "DELETE":
                    borrados = app.shopping.delete_bought()
                    self._send_json({"ok": True, "borrados": len(borrados), "items": borrados})
                else:
                    permitidos = ["GET", "POST"] + (["DELETE"] if path == "/api/shopping" else [])
                    self._metodo_no_permitido(permitidos)
                return True

            if path == "/api/shopping/comprados":
                if method != "DELETE":
                    self._metodo_no_permitido(["DELETE"])
                else:
                    borrados = app.shopping.delete_bought()
                    self._send_json({"ok": True, "borrados": len(borrados), "items": borrados})
                return True

            # Elemento: PATCH/PUT edita, DELETE borra (devuelve lo borrado
            # para poder deshacer), POST …/toggle marca/desmarca.
            match = re.fullmatch(
                r"/api/(shopping|tasks|reminders|notes|contacts)/(\d+)(/toggle|/hecho)?", path
            )
            if not match:
                return False
            recurso, item_id, accion = match.group(1), int(match.group(2)), match.group(3)
            repos = {
                "shopping": (app.shopping, {"nombre", "cantidad", "categoria", "comprado"}),
                "tasks": (app.tasks, {"titulo", "responsable", "fecha", "completada"}),
                "reminders": (app.reminders, {"titulo", "hora", "dias", "nota", "activo"}),
                "notes": (app.notes, {"titulo", "contenido", "fijada"}),
                "contacts": (app.contacts, {"nombre", "telefono", "nota"}),
            }
            repo, campos = repos[recurso]

            if accion == "/toggle":
                if recurso == "notes" or recurso == "contacts":
                    return False
                if method != "POST":
                    self._metodo_no_permitido(["POST"])
                else:
                    _solo_campos(self._read_json_body(), set())
                    self._send_json({"ok": True, "item": repo.toggle(item_id)})
                return True
            if accion == "/hecho":
                if recurso != "reminders":
                    return False
                if method != "POST":
                    self._metodo_no_permitido(["POST"])
                else:
                    body = _solo_campos(self._read_json_body(), {"hecho"})
                    item = app.reminders.marcar_hecho(item_id, body.get("hecho", True))
                    self._send_json({"ok": True, "item": item,
                                     "proximos": upcoming(app.reminders.list())})
                return True
            if method == "GET":
                self._send_json({"ok": True, "item": repo.get(item_id)})
            elif method in {"PATCH", "PUT"}:
                body = _solo_campos(self._read_json_body(), campos)
                if not body:
                    raise ValueError("No has enviado ningún cambio.")
                self._send_json({"ok": True, "item": repo.update(item_id, body)})
            elif method == "DELETE":
                self._send_json({"ok": True, "item": repo.delete(item_id)})
            else:
                self._metodo_no_permitido(["GET", "PATCH", "PUT", "DELETE"])
            return True

    return Handler


class _CuerpoDemasiadoGrande(Exception):
    pass


def create_server(config: Config) -> tuple[ThreadingHTTPServer, CasaPanelApp]:
    app = CasaPanelApp(config)
    server = ThreadingHTTPServer((config.host, config.port), make_handler(app))
    server.daemon_threads = True
    return server, app


def run(config: Config | None = None) -> None:
    config = config or Config.from_env()
    server, app = create_server(config)
    print(f"CasaPanel Homelab v{__version__} en http://{config.host}:{config.port}")
    if not app.auth.enabled:
        print("AVISO: sin CASAPANEL_PIN. No expongas el panel a Internet sin un proxy con autenticación (p. ej. Zoraxy).")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nApagando CasaPanel…")
    finally:
        server.server_close()
        app.db.close()
