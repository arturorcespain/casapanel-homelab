"""Servidor HTTP y rutas de la API JSON de CasaPanel.

Usa ``http.server.ThreadingHTTPServer`` de la biblioteca estándar: sin
dependencias, suficiente para una red doméstica y fácil de auditar.
"""
from __future__ import annotations

import json
import mimetypes
import re
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from . import __version__
from .auth import AuthManager
from .config import Config
from .db import Database
from .monitor import ServiceMonitor
from .reminders import upcoming
from .repositories import (
    NoteRepository,
    ReminderRepository,
    ShoppingRepository,
    TaskRepository,
)
from .system_metrics import collect_metrics

STATIC_DIR = Path(__file__).parent / "static"
MAX_BODY_BYTES = 64 * 1024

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


class CasaPanelApp:
    """Agrupa configuración, BD, repositorios, monitor y autenticación."""

    def __init__(self, config: Config) -> None:
        self.config = config
        self.db = Database(config.db_path)
        if config.seed_demo:
            self.db.seed_demo()
        self.shopping = ShoppingRepository(self.db)
        self.tasks = TaskRepository(self.db)
        self.reminders = ReminderRepository(self.db)
        self.notes = NoteRepository(self.db)
        self.monitor = ServiceMonitor(
            self.db,
            config.services,
            interval_seconds=config.check_interval_seconds,
            timeout=config.check_timeout_seconds,
            slow_threshold_ms=config.slow_threshold_ms,
        )
        self.auth = AuthManager(config.pin, config.session_ttl_seconds)


def make_handler(app: CasaPanelApp) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        server_version = f"CasaPanel/{__version__}"
        protocol_version = "HTTP/1.1"

        # -- utilidades -----------------------------------------------------
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            # Log mínimo a stdout; sin cuerpos ni cookies.
            print(f"[casapanel] {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}")

        def _send_json(self, payload: Any, status: int = 200, extra_headers: dict | None = None) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Content-Type-Options", "nosniff")
            for key, value in (extra_headers or {}).items():
                self.send_header(key, value)
            self.end_headers()
            self.wfile.write(body)

        def _send_error_json(self, status: int, mensaje: str) -> None:
            self._send_json({"ok": False, "error": mensaje}, status=status)

        def _read_json_body(self) -> dict:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0:
                return {}
            if length > MAX_BODY_BYTES:
                raise ValueError("Cuerpo demasiado grande.")
            raw = self.rfile.read(length)
            if not raw:
                return {}
            data = json.loads(raw.decode("utf-8"))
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
            self.send_header("X-Content-Type-Options", "nosniff")
            if safe == "sw.js":
                # El service worker debe revalidarse siempre y controlar "/".
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Service-Worker-Allowed", "/")
            elif path.suffix.lower() in {".png", ".svg", ".webmanifest"}:
                self.send_header("Cache-Control", "public, max-age=86400")
            else:
                self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(body)

        # -- enrutado -------------------------------------------------------
        def do_GET(self) -> None:
            self._dispatch("GET")

        def do_POST(self) -> None:
            self._dispatch("POST")

        def do_PATCH(self) -> None:
            self._dispatch("PATCH")

        def do_PUT(self) -> None:
            self._dispatch("PUT")

        def do_DELETE(self) -> None:
            self._dispatch("DELETE")

        def _dispatch(self, method: str) -> None:
            parsed = urlparse(self.path)
            path = parsed.path.rstrip("/") or "/"
            query = parse_qs(parsed.query)
            try:
                self._route(method, path, query)
            except ValueError as exc:
                self._send_error_json(400, str(exc))
            except KeyError:
                self._send_error_json(404, "Elemento no encontrado.")
            except json.JSONDecodeError:
                self._send_error_json(400, "JSON no válido.")
            except BrokenPipeError:
                pass
            except Exception as exc:  # nunca filtrar trazas al cliente
                print(f"[casapanel] error interno: {exc!r}")
                self._send_error_json(500, "Error interno del servidor.")

        def _route(self, method: str, path: str, query: dict) -> None:
            # Página principal y estáticos (la API es la que exige PIN).
            if method == "GET" and path in {"/", "/index.html"}:
                self._serve_static("index.html")
                return
            if method == "GET" and path.startswith("/static/"):
                self._serve_static(path.removeprefix("/static/"))
                return
            if method == "GET" and path in ARCHIVOS_RAIZ:
                self._serve_static(ARCHIVOS_RAIZ[path])
                return

            # Salud: siempre pública (la usa el healthcheck de Docker).
            if method == "GET" and path == "/api/health":
                self._send_json({
                    "ok": True,
                    "servicio": "casapanel-homelab",
                    "version": __version__,
                    "hora": datetime.now().isoformat(timespec="seconds"),
                    "auth_activada": app.auth.enabled,
                })
                return

            # Autenticación.
            if method == "GET" and path == "/api/auth/status":
                self._send_json({
                    "ok": True,
                    "auth_activada": app.auth.enabled,
                    "autenticado": self._is_authenticated(),
                })
                return
            if method == "POST" and path == "/api/login":
                if not app.auth.enabled:
                    self._send_json({"ok": True, "mensaje": "Sin PIN configurado."})
                    return
                body = self._read_json_body()
                if not app.auth.check_pin(str(body.get("pin", ""))):
                    self._send_error_json(401, "PIN incorrecto.")
                    return
                token = app.auth.create_session()
                self._send_json(
                    {"ok": True, "mensaje": "Sesión iniciada."},
                    extra_headers={"Set-Cookie": app.auth.cookie_header(token)},
                )
                return
            if method == "POST" and path == "/api/logout":
                self._read_json_body()
                token = AuthManager.token_from_cookie_header(self.headers.get("Cookie"))
                app.auth.destroy_session(token)
                self._send_json(
                    {"ok": True},
                    extra_headers={"Set-Cookie": AuthManager.clear_cookie_header()},
                )
                return

            if not path.startswith("/api/"):
                self._send_error_json(404, "No encontrado.")
                return
            if not self._require_auth():
                return

            # Servicios y sistema.
            if method == "GET" and path == "/api/services":
                self._send_json({"ok": True, "servicios": app.monitor.status()})
                return
            if method == "POST" and path == "/api/services/check":
                self._read_json_body()
                self._send_json({"ok": True, "servicios": app.monitor.check_all()})
                return
            if method == "GET" and path == "/api/system":
                self._send_json({"ok": True, "sistema": collect_metrics()})
                return
            if method == "GET" and path == "/api/contacts":
                self._send_json({"ok": True, "contactos": app.config.contacts})
                return

            # Recursos CRUD con patrón uniforme.
            if self._crud(method, path, query):
                return

            self._send_error_json(404, "Ruta de API no encontrada.")

        def _crud(self, method: str, path: str, query: dict) -> bool:
            # Lista de la compra.
            if path == "/api/shopping":
                if method == "GET":
                    self._send_json({"ok": True, "items": app.shopping.list()})
                elif method == "POST":
                    body = self._read_json_body()
                    item = app.shopping.add(body.get("nombre", ""), body.get("cantidad", ""), body.get("categoria", "General"))
                    self._send_json({"ok": True, "item": item}, status=201)
                elif method == "DELETE":
                    borrados = app.shopping.delete_bought()
                    self._send_json({"ok": True, "borrados": borrados})
                else:
                    return False
                return True
            if path == "/api/shopping/comprados" and method == "DELETE":
                self._send_json({"ok": True, "borrados": app.shopping.delete_bought()})
                return True
            match = re.fullmatch(r"/api/shopping/(\d+)(/toggle)?", path)
            if match:
                item_id = int(match.group(1))
                if method in {"POST", "PATCH", "PUT"}:
                    self._read_json_body()
                    self._send_json({"ok": True, "item": app.shopping.toggle(item_id)})
                elif method == "DELETE":
                    app.shopping.delete(item_id)
                    self._send_json({"ok": True})
                else:
                    return False
                return True

            # Tareas de casa.
            if path == "/api/tasks":
                if method == "GET":
                    self._send_json({"ok": True, "items": app.tasks.list()})
                elif method == "POST":
                    body = self._read_json_body()
                    item = app.tasks.add(body.get("titulo", ""), body.get("responsable", ""), body.get("fecha"))
                    self._send_json({"ok": True, "item": item}, status=201)
                else:
                    return False
                return True
            match = re.fullmatch(r"/api/tasks/(\d+)(/toggle)?", path)
            if match:
                task_id = int(match.group(1))
                if method in {"POST", "PATCH", "PUT"}:
                    self._read_json_body()
                    self._send_json({"ok": True, "item": app.tasks.toggle(task_id)})
                elif method == "DELETE":
                    app.tasks.delete(task_id)
                    self._send_json({"ok": True})
                else:
                    return False
                return True

            # Recordatorios.
            if path == "/api/reminders/upcoming" and method == "GET":
                self._send_json({"ok": True, "proximos": upcoming(app.reminders.list())})
                return True
            if path == "/api/reminders":
                if method == "GET":
                    self._send_json({
                        "ok": True,
                        "items": app.reminders.list(),
                        "proximos": upcoming(app.reminders.list()),
                    })
                elif method == "POST":
                    body = self._read_json_body()
                    item = app.reminders.add(
                        body.get("titulo", ""), body.get("hora", ""),
                        body.get("dias"), body.get("nota", ""),
                    )
                    self._send_json({"ok": True, "item": item}, status=201)
                else:
                    return False
                return True
            match = re.fullmatch(r"/api/reminders/(\d+)(/toggle)?", path)
            if match:
                reminder_id = int(match.group(1))
                if method in {"POST", "PATCH", "PUT"}:
                    self._read_json_body()
                    self._send_json({"ok": True, "item": app.reminders.toggle(reminder_id)})
                elif method == "DELETE":
                    app.reminders.delete(reminder_id)
                    self._send_json({"ok": True})
                else:
                    return False
                return True

            # Notas de familia.
            if path == "/api/notes":
                if method == "GET":
                    self._send_json({"ok": True, "items": app.notes.list()})
                elif method == "POST":
                    body = self._read_json_body()
                    item = app.notes.add(body.get("titulo", ""), body.get("contenido", ""), bool(body.get("fijada")))
                    self._send_json({"ok": True, "item": item}, status=201)
                else:
                    return False
                return True
            match = re.fullmatch(r"/api/notes/(\d+)", path)
            if match and method == "DELETE":
                app.notes.delete(int(match.group(1)))
                self._send_json({"ok": True})
                return True

            return False

    return Handler


def create_server(config: Config) -> tuple[ThreadingHTTPServer, CasaPanelApp]:
    app = CasaPanelApp(config)
    server = ThreadingHTTPServer((config.host, config.port), make_handler(app))
    server.daemon_threads = True
    return server, app


def run(config: Config | None = None) -> None:
    config = config or Config.from_env()
    server, app = create_server(config)
    app.monitor.start_background()
    print(f"CasaPanel Homelab v{__version__} en http://{config.host}:{config.port}")
    if not app.auth.enabled:
        print("AVISO: sin CASAPANEL_PIN. No expongas el panel a Internet sin un proxy con autenticación (p. ej. Zoraxy).")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nApagando CasaPanel…")
    finally:
        app.monitor.stop()
        server.server_close()
        app.db.close()
