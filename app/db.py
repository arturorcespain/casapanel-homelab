"""Persistencia SQLite: conexión, migraciones simples y datos de ejemplo."""
from __future__ import annotations

import sqlite3
import threading
from pathlib import Path

SCHEMA_VERSION = 2

_MIGRATIONS: list[str] = [
    """
    CREATE TABLE IF NOT EXISTS shopping_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        cantidad TEXT NOT NULL DEFAULT '',
        categoria TEXT NOT NULL DEFAULT 'General',
        comprado INTEGER NOT NULL DEFAULT 0,
        creado_en TEXT NOT NULL DEFAULT (datetime('now')),
        comprado_en TEXT
    );
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        responsable TEXT NOT NULL DEFAULT '',
        fecha TEXT,
        completada INTEGER NOT NULL DEFAULT 0,
        creado_en TEXT NOT NULL DEFAULT (datetime('now')),
        completada_en TEXT
    );
    CREATE TABLE IF NOT EXISTS reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        hora TEXT NOT NULL,
        dias TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
        activo INTEGER NOT NULL DEFAULT 1,
        nota TEXT NOT NULL DEFAULT '',
        ultimo_hecho TEXT,
        creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        contenido TEXT NOT NULL DEFAULT '',
        fijada INTEGER NOT NULL DEFAULT 0,
        creado_en TEXT NOT NULL DEFAULT (datetime('now')),
        actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS contacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        telefono TEXT NOT NULL,
        nota TEXT NOT NULL DEFAULT '',
        creado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS schema_info (
        clave TEXT PRIMARY KEY,
        valor TEXT NOT NULL
    );
    """,
]


class Database:
    """Envoltorio mínimo y seguro para hilos sobre sqlite3."""

    def __init__(self, path: Path | str) -> None:
        self.path = Path(path)
        if str(self.path) != ":memory:":
            self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(self.path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA synchronous=NORMAL")
        self._conn.execute("PRAGMA busy_timeout=5000")
        self._conn.execute("PRAGMA foreign_keys=ON")
        self.migrate()

    def migrate(self) -> None:
        """Migraciones idempotentes: se pueden ejecutar en cada arranque.

        v2 (0.3.0): contactos en BD, ``reminders.ultimo_hecho`` para marcar
        «hecho hoy» y retirada de la tabla de estado de servicios.
        """
        with self._lock:
            for script in _MIGRATIONS:
                self._conn.executescript(script)
            columnas = {r[1] for r in self._conn.execute("PRAGMA table_info(reminders)")}
            if "ultimo_hecho" not in columnas:
                self._conn.execute("ALTER TABLE reminders ADD COLUMN ultimo_hecho TEXT")
            self._conn.execute("DROP TABLE IF EXISTS service_status")
            self._conn.execute(
                "INSERT INTO schema_info(clave, valor) VALUES('version', ?) "
                "ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor",
                (str(SCHEMA_VERSION),),
            )
            self._conn.commit()

    def execute(self, sql: str, params: tuple = ()) -> sqlite3.Cursor:
        with self._lock:
            try:
                cursor = self._conn.execute(sql, params)
            except Exception:
                self._conn.rollback()
                raise
            if not getattr(self, "_en_transaccion", False):
                self._conn.commit()
            return cursor

    def transaction(self):
        """Contexto de transacción: todo o nada (p. ej. importar una copia)."""
        db = self

        class _Transaccion:
            def __enter__(self):
                db._lock.acquire()
                db._en_transaccion = True
                return db

            def __exit__(self, exc_type, exc, tb):
                try:
                    if exc_type is None:
                        db._conn.commit()
                    else:
                        db._conn.rollback()
                finally:
                    db._en_transaccion = False
                    db._lock.release()
                return False

        return _Transaccion()

    def query_all(self, sql: str, params: tuple = ()) -> list[dict]:
        with self._lock:
            rows = self._conn.execute(sql, params).fetchall()
        return [dict(row) for row in rows]

    def query_one(self, sql: str, params: tuple = ()) -> dict | None:
        with self._lock:
            row = self._conn.execute(sql, params).fetchone()
        return dict(row) if row is not None else None

    def is_empty(self) -> bool:
        for table in ("shopping_items", "tasks", "reminders", "notes"):
            row = self.query_one(f"SELECT COUNT(*) AS n FROM {table}")  # noqa: S608 - nombre fijo
            if row and row["n"]:
                return False
        return True

    def seed_demo(self) -> None:
        """Datos de ejemplo genéricos. Solo si la BD está vacía."""
        if not self.is_empty():
            return
        shopping = [
            ("Leche", "2 botellas", "Lácteos"),
            ("Pan integral", "1 barra", "Panadería"),
            ("Fruta de temporada", "", "Fruta y verdura"),
        ]
        for nombre, cantidad, categoria in shopping:
            self.execute(
                "INSERT INTO shopping_items(nombre, cantidad, categoria) VALUES(?,?,?)",
                (nombre, cantidad, categoria),
            )
        tasks = [
            ("Revisar copias de seguridad del servidor", "Arturo", None),
            ("Regar las plantas del balcón", "", None),
            ("Ordenar el trastero", "Familia", None),
        ]
        for titulo, responsable, fecha in tasks:
            self.execute(
                "INSERT INTO tasks(titulo, responsable, fecha) VALUES(?,?,?)",
                (titulo, responsable, fecha),
            )
        reminders = [
            ("Ejemplo: pastilla de la mañana", "09:00", "0,1,2,3,4,5,6", "Ejemplo genérico: edítalo o bórralo."),
            ("Ejemplo: paseo de la tarde", "18:30", "0,1,2,3,4", ""),
            ("Ejemplo: llamada familiar del domingo", "12:00", "6", ""),
        ]
        for titulo, hora, dias, nota in reminders:
            self.execute(
                "INSERT INTO reminders(titulo, hora, dias, nota) VALUES(?,?,?,?)",
                (titulo, hora, dias, nota),
            )
        self.execute(
            "INSERT INTO notes(titulo, contenido, fijada) VALUES(?,?,1)",
            (
                "Bienvenidos a CasaPanel",
                "Este panel reúne la compra, las tareas, los recordatorios y las "
                "notas de casa. Activa el modo de letra grande con el botón "
                "«Letra grande» si te resulta más cómodo leerlo.",
            ),
        )

    def close(self) -> None:
        with self._lock:
            self._conn.close()
