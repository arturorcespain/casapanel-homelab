"""Configuración de CasaPanel a partir de variables de entorno y un JSON opcional.

Nunca pongas secretos reales en el repositorio. El PIN, si lo usas, debe ir
en una variable de entorno o en un archivo ``.env`` no versionado.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

DEFAULT_CONTACTS: list[dict[str, Any]] = [
    {"nombre": "Emergencias", "telefono": "112", "nota": "Número general de emergencias en España"},
    {"nombre": "Centro de salud (ejemplo)", "telefono": "900 000 000", "nota": "Sustituye por el teléfono real en tu config privada"},
    {"nombre": "Familiar de contacto (ejemplo)", "telefono": "600 000 000", "nota": "Sustituye por un contacto real en tu config privada"},
]


def _env_bool(name: str, default: bool = False) -> bool:
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "sí", "si", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, "") or default)
    except ValueError:
        return default


@dataclass
class Config:
    """Configuración efectiva de la aplicación."""

    host: str = "0.0.0.0"
    port: int = 8080
    db_path: Path = Path("data/casapanel.db")
    pin: str | None = None
    seed_demo: bool = False
    config_path: Path | None = None
    # Contactos iniciales: solo siembran la BD la primera vez; después se
    # editan desde la página Familia y viven en la base de datos.
    contacts: list[dict[str, Any]] = field(default_factory=lambda: list(DEFAULT_CONTACTS))
    session_ttl_seconds: int = 7 * 24 * 3600

    @classmethod
    def from_env(cls) -> "Config":
        config_path_raw = os.environ.get("CASAPANEL_CONFIG", "").strip()
        config = cls(
            host=os.environ.get("CASAPANEL_HOST", "0.0.0.0"),
            port=_env_int("CASAPANEL_PORT", 8080),
            db_path=Path(os.environ.get("CASAPANEL_DB", "data/casapanel.db")),
            pin=(os.environ.get("CASAPANEL_PIN") or "").strip() or None,
            seed_demo=_env_bool("CASAPANEL_SEED_DEMO", False),
            config_path=Path(config_path_raw) if config_path_raw else None,
        )
        if config.config_path:
            config.load_json_file(config.config_path)
        return config

    def load_json_file(self, path: Path) -> None:
        """Carga los contactos iniciales desde un JSON privado (fuera de Git)."""
        if not path.exists():
            return
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data.get("contactos"), list) and data["contactos"]:
            self.contacts = [self._clean_contact(c) for c in data["contactos"]]

    @staticmethod
    def _clean_contact(raw: dict[str, Any]) -> dict[str, Any]:
        return {
            "nombre": str(raw.get("nombre", "Contacto")).strip()[:80],
            "telefono": str(raw.get("telefono", "")).strip()[:40],
            "nota": str(raw.get("nota", "")).strip()[:200],
        }

    @property
    def auth_enabled(self) -> bool:
        return bool(self.pin)
