#!/usr/bin/env python3
"""Crea datos de ejemplo genéricos si la base de datos está vacía.

Uso:  python scripts/seed.py [ruta-a-la-bd]
Por defecto usa CASAPANEL_DB o data/casapanel.db.
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db import Database  # noqa: E402


def main() -> None:
    ruta = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CASAPANEL_DB", "data/casapanel.db")
    db = Database(ruta)
    if db.is_empty():
        db.seed_demo()
        print(f"Datos de ejemplo creados en {ruta}.")
    else:
        print(f"La base de datos {ruta} ya tiene datos; no se toca nada.")
    db.close()


if __name__ == "__main__":
    main()
