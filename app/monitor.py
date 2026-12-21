"""Monitorización HTTP de los servicios del homelab.

Cada servicio se comprueba con una petición GET (con timeout). El estado
resultante es:
- ``online``: responde con código < 400 y dentro del umbral de lentitud.
- ``lento``: responde, pero tarda más que el umbral configurado.
- ``offline``: error de red, timeout o código >= 400.

Nota: un 401/403 de un proxy inverso (p. ej. geo-bloqueo) cuenta como
offline desde el punto de vista del chequeo; si monitorizas desde dentro de
casa, usa las URLs internas o deja pasar la IP del panel en tu proxy.
"""
from __future__ import annotations

import ssl
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any, Callable

from .db import Database

USER_AGENT = "CasaPanel-Homelab/0.1 (+monitorizacion familiar)"


def check_service(
    service: dict[str, Any],
    timeout: float = 5.0,
    slow_threshold_ms: int = 1500,
    opener: Callable[..., Any] | None = None,
) -> dict[str, Any]:
    """Comprueba un servicio y devuelve su estado (sin persistirlo)."""
    url = str(service.get("url", "")).strip()
    resultado: dict[str, Any] = {
        "nombre": service.get("nombre", "Servicio"),
        "url": url,
        "icono": service.get("icono", "🔗"),
        "descripcion": service.get("descripcion", ""),
        "estado": "offline",
        "latencia_ms": None,
        "codigo_http": None,
        "error": "",
        "ultimo_chequeo": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    if not url.startswith(("http://", "https://")):
        resultado["error"] = "URL no válida (debe empezar por http:// o https://)."
        return resultado

    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT}, method="GET")
    open_fn = opener or urllib.request.urlopen
    inicio = time.monotonic()
    try:
        # Contexto por defecto: verifica certificados. Si un servicio interno
        # usa un certificado autofirmado, aparecerá offline con el error SSL.
        with open_fn(request, timeout=timeout) as response:
            codigo = int(getattr(response, "status", 200) or 200)
            # Leemos solo un poco: basta saber que responde.
            try:
                response.read(512)
            except Exception:
                pass
    except urllib.error.HTTPError as exc:
        codigo = int(exc.code)
        resultado["codigo_http"] = codigo
        resultado["latencia_ms"] = int((time.monotonic() - inicio) * 1000)
        resultado["error"] = f"HTTP {codigo}"
        resultado["estado"] = "offline" if codigo >= 400 else "online"
        return resultado
    except (urllib.error.URLError, TimeoutError, ssl.SSLError, OSError) as exc:
        resultado["latencia_ms"] = int((time.monotonic() - inicio) * 1000)
        resultado["error"] = str(getattr(exc, "reason", exc))[:200]
        return resultado

    latencia = int((time.monotonic() - inicio) * 1000)
    resultado["codigo_http"] = codigo
    resultado["latencia_ms"] = latencia
    if codigo >= 400:
        resultado["estado"] = "offline"
        resultado["error"] = f"HTTP {codigo}"
    elif latencia > slow_threshold_ms:
        resultado["estado"] = "lento"
    else:
        resultado["estado"] = "online"
    return resultado


class ServiceMonitor:
    """Chequea todos los servicios, persiste el estado y repite en segundo plano."""

    def __init__(
        self,
        db: Database,
        services: list[dict[str, Any]],
        interval_seconds: int = 60,
        timeout: float = 5.0,
        slow_threshold_ms: int = 1500,
    ) -> None:
        self.db = db
        self.services = services
        self.interval_seconds = interval_seconds
        self.timeout = timeout
        self.slow_threshold_ms = slow_threshold_ms
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._check_lock = threading.Lock()

    def check_all(self) -> list[dict[str, Any]]:
        """Fuerza un chequeo completo (en paralelo) y guarda los resultados."""
        with self._check_lock:
            if not self.services:
                return []
            workers = min(8, len(self.services))
            with ThreadPoolExecutor(max_workers=workers) as pool:
                resultados = list(
                    pool.map(
                        lambda s: check_service(s, self.timeout, self.slow_threshold_ms),
                        self.services,
                    )
                )
            for r in resultados:
                self.db.execute(
                    "INSERT INTO service_status(nombre, url, estado, latencia_ms, codigo_http, error, ultimo_chequeo) "
                    "VALUES(?,?,?,?,?,?,?) ON CONFLICT(nombre) DO UPDATE SET "
                    "url=excluded.url, estado=excluded.estado, latencia_ms=excluded.latencia_ms, "
                    "codigo_http=excluded.codigo_http, error=excluded.error, ultimo_chequeo=excluded.ultimo_chequeo",
                    (r["nombre"], r["url"], r["estado"], r["latencia_ms"], r["codigo_http"], r["error"], r["ultimo_chequeo"]),
                )
            return resultados

    def status(self) -> list[dict[str, Any]]:
        """Estado guardado de cada servicio configurado (desconocido si nunca se chequeó)."""
        guardados = {row["nombre"]: row for row in self.db.query_all("SELECT * FROM service_status")}
        salida = []
        for service in self.services:
            row = guardados.get(service["nombre"])
            if row is None:
                salida.append({
                    "nombre": service["nombre"], "url": service["url"],
                    "icono": service.get("icono", "🔗"), "descripcion": service.get("descripcion", ""),
                    "estado": "desconocido", "latencia_ms": None, "codigo_http": None,
                    "error": "", "ultimo_chequeo": None,
                })
            else:
                salida.append({**row, "icono": service.get("icono", "🔗"),
                               "descripcion": service.get("descripcion", "")})
        return salida

    def start_background(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="casapanel-monitor", daemon=True)
        self._thread.start()

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.check_all()
            except Exception:
                # El monitor nunca debe tumbar el panel.
                pass
            self._stop.wait(self.interval_seconds)

    def stop(self) -> None:
        self._stop.set()
