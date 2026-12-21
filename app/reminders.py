"""Cálculo de próximos recordatorios (hoy y mañana) a partir de hora y días.

Convención de días: 0 = lunes ... 6 = domingo (igual que ``date.weekday()``).
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

NOMBRES_DIA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


def _parse_hora(hora: str) -> tuple[int, int]:
    partes = str(hora).split(":")
    return int(partes[0]), int(partes[1])


def next_occurrence(reminder: dict[str, Any], now: datetime) -> datetime | None:
    """Próxima fecha/hora en la que toca este recordatorio (o None si inactivo)."""
    if not reminder.get("activo", True):
        return None
    dias = reminder.get("dias") or list(range(7))
    hora, minuto = _parse_hora(reminder["hora"])
    for offset in range(0, 8):
        candidato = (now + timedelta(days=offset)).replace(
            hour=hora, minute=minuto, second=0, microsecond=0
        )
        if candidato.weekday() in dias and candidato > now:
            return candidato
    return None


def upcoming(
    reminders: list[dict[str, Any]],
    now: datetime | None = None,
    horizon_days: int = 2,
) -> list[dict[str, Any]]:
    """Recordatorios que tocan entre ahora y ``horizon_days`` días vista.

    Por defecto el horizonte es hoy + mañana (2 días), pensado para la
    pantalla principal del panel familiar.
    """
    now = now or datetime.now()
    limite = now + timedelta(days=horizon_days)
    salida: list[dict[str, Any]] = []
    for reminder in reminders:
        if not reminder.get("activo", True):
            continue
        dias = reminder.get("dias") or list(range(7))
        hora, minuto = _parse_hora(reminder["hora"])
        for offset in range(0, horizon_days + 1):
            if offset == 0 and reminder.get("ultimo_hecho") == now.date().isoformat():
                continue  # ya está hecho hoy: lo siguiente es mañana
            candidato = (now + timedelta(days=offset)).replace(
                hour=hora, minute=minuto, second=0, microsecond=0
            )
            if candidato.weekday() in dias and now < candidato <= limite:
                if offset == 0:
                    cuando = "hoy"
                elif offset == 1:
                    cuando = "mañana"
                else:
                    cuando = NOMBRES_DIA[candidato.weekday()]
                salida.append({
                    "id": reminder.get("id"),
                    "titulo": reminder["titulo"],
                    "hora": reminder["hora"],
                    "nota": reminder.get("nota", ""),
                    "cuando": cuando,
                    "fecha_hora": candidato.isoformat(timespec="minutes"),
                    "en_minutos": int((candidato - now).total_seconds() // 60),
                })
    salida.sort(key=lambda item: item["fecha_hora"])
    return salida
