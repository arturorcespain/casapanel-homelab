"""Métricas del sistema leídas de /proc y /sys (Linux), con degradación elegante.

En sistemas sin /proc (p. ej. macOS/Windows en desarrollo) los campos no
disponibles devuelven ``None`` en lugar de romper el panel.
"""
from __future__ import annotations

import os
import shutil
import time
from pathlib import Path
from typing import Any


def _read_text(path: str) -> str | None:
    try:
        return Path(path).read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return None


def cpu_percent(sample_seconds: float = 0.15) -> float | None:
    """Uso de CPU (%) muestreando /proc/stat dos veces."""
    def snapshot() -> tuple[int, int] | None:
        text = _read_text("/proc/stat")
        if not text:
            return None
        for line in text.splitlines():
            if line.startswith("cpu "):
                parts = [int(p) for p in line.split()[1:]]
                idle = parts[3] + (parts[4] if len(parts) > 4 else 0)
                return idle, sum(parts)
        return None

    first = snapshot()
    if first is None:
        return None
    time.sleep(max(0.0, sample_seconds))
    second = snapshot()
    if second is None:
        return None
    idle_delta = second[0] - first[0]
    total_delta = second[1] - first[1]
    if total_delta <= 0:
        return 0.0
    return round(100.0 * (1.0 - idle_delta / total_delta), 1)


def memory_info() -> dict[str, Any]:
    text = _read_text("/proc/meminfo")
    if not text:
        return {"total_mb": None, "usada_mb": None, "porcentaje": None}
    values: dict[str, int] = {}
    for line in text.splitlines():
        if ":" in line:
            key, rest = line.split(":", 1)
            parts = rest.split()
            if parts and parts[0].isdigit():
                values[key.strip()] = int(parts[0])  # kB
    total_kb = values.get("MemTotal")
    available_kb = values.get("MemAvailable", values.get("MemFree"))
    if not total_kb or available_kb is None:
        return {"total_mb": None, "usada_mb": None, "porcentaje": None}
    used_kb = total_kb - available_kb
    return {
        "total_mb": round(total_kb / 1024),
        "usada_mb": round(used_kb / 1024),
        "porcentaje": round(100.0 * used_kb / total_kb, 1),
    }


def disk_info(path: str = "/") -> dict[str, Any]:
    try:
        usage = shutil.disk_usage(path)
    except OSError:
        return {"total_gb": None, "usado_gb": None, "libre_gb": None, "porcentaje": None}
    gb = 1024 ** 3
    return {
        "total_gb": round(usage.total / gb, 1),
        "usado_gb": round(usage.used / gb, 1),
        "libre_gb": round(usage.free / gb, 1),
        "porcentaje": round(100.0 * usage.used / usage.total, 1) if usage.total else None,
    }


def uptime_seconds() -> int | None:
    text = _read_text("/proc/uptime")
    if not text:
        return None
    try:
        return int(float(text.split()[0]))
    except (ValueError, IndexError):
        return None


def temperature_celsius() -> float | None:
    """Primera zona térmica disponible en /sys (típico en Raspberry Pi / mini-PC)."""
    base = Path("/sys/class/thermal")
    try:
        zones = sorted(base.glob("thermal_zone*/temp"))
    except OSError:
        return None
    for zone in zones:
        raw = _read_text(str(zone))
        if raw:
            try:
                value = int(raw.strip())
            except ValueError:
                continue
            # El kernel suele dar miligrados Celsius.
            return round(value / 1000.0, 1) if value > 1000 else float(value)
    return None


def load_average() -> list[float] | None:
    try:
        return [round(v, 2) for v in os.getloadavg()]
    except (OSError, AttributeError):
        return None


def format_uptime(seconds: int | None) -> str:
    if seconds is None:
        return "desconocido"
    days, rest = divmod(seconds, 86400)
    hours, rest = divmod(rest, 3600)
    minutes = rest // 60
    partes = []
    if days:
        partes.append(f"{days} d")
    if hours or days:
        partes.append(f"{hours} h")
    partes.append(f"{minutes} min")
    return " ".join(partes)


def collect_metrics(disk_path: str = "/") -> dict[str, Any]:
    uptime = uptime_seconds()
    return {
        "cpu_porcentaje": cpu_percent(),
        "carga_media": load_average(),
        "memoria": memory_info(),
        "disco": disk_info(disk_path),
        "uptime_segundos": uptime,
        "uptime_texto": format_uptime(uptime),
        "temperatura_c": temperature_celsius(),
        "nucleos": os.cpu_count(),
    }
