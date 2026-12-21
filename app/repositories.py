"""Repositorios: operaciones CRUD sobre cada tabla, con validación básica."""
from __future__ import annotations

import re
from datetime import date

from .db import Database

_HORA_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def _texto(valor: object, maximo: int = 200) -> str:
    return str(valor or "").strip()[:maximo]


class ShoppingRepository:
    def __init__(self, db: Database) -> None:
        self.db = db

    def list(self) -> list[dict]:
        rows = self.db.query_all(
            "SELECT * FROM shopping_items ORDER BY comprado ASC, categoria ASC, id ASC"
        )
        for row in rows:
            row["comprado"] = bool(row["comprado"])
        return rows

    def add(self, nombre: str, cantidad: str = "", categoria: str = "General") -> dict:
        nombre = _texto(nombre, 120)
        if not nombre:
            raise ValueError("El nombre del producto es obligatorio.")
        cursor = self.db.execute(
            "INSERT INTO shopping_items(nombre, cantidad, categoria) VALUES(?,?,?)",
            (nombre, _texto(cantidad, 60), _texto(categoria, 60) or "General"),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, item_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM shopping_items WHERE id=?", (item_id,))
        if row is None:
            raise KeyError(item_id)
        row["comprado"] = bool(row["comprado"])
        return row

    def toggle(self, item_id: int) -> dict:
        item = self.get(item_id)
        nuevo = 0 if item["comprado"] else 1
        self.db.execute(
            "UPDATE shopping_items SET comprado=?, "
            "comprado_en=CASE WHEN ?=1 THEN datetime('now') ELSE NULL END WHERE id=?",
            (nuevo, nuevo, item_id),
        )
        return self.get(item_id)

    def delete(self, item_id: int) -> None:
        self.get(item_id)
        self.db.execute("DELETE FROM shopping_items WHERE id=?", (item_id,))

    def delete_bought(self) -> int:
        cursor = self.db.execute("DELETE FROM shopping_items WHERE comprado=1")
        return cursor.rowcount


class TaskRepository:
    def __init__(self, db: Database) -> None:
        self.db = db

    def list(self) -> list[dict]:
        rows = self.db.query_all(
            "SELECT * FROM tasks ORDER BY completada ASC, "
            "CASE WHEN fecha IS NULL THEN 1 ELSE 0 END, fecha ASC, id ASC"
        )
        for row in rows:
            row["completada"] = bool(row["completada"])
        return rows

    def add(self, titulo: str, responsable: str = "", fecha: str | None = None) -> dict:
        titulo = _texto(titulo, 160)
        if not titulo:
            raise ValueError("El título de la tarea es obligatorio.")
        if fecha:
            # Valida el formato ISO (YYYY-MM-DD); lanza ValueError si no vale.
            fecha = date.fromisoformat(str(fecha)).isoformat()
        cursor = self.db.execute(
            "INSERT INTO tasks(titulo, responsable, fecha) VALUES(?,?,?)",
            (titulo, _texto(responsable, 80), fecha or None),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, task_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM tasks WHERE id=?", (task_id,))
        if row is None:
            raise KeyError(task_id)
        row["completada"] = bool(row["completada"])
        return row

    def toggle(self, task_id: int) -> dict:
        task = self.get(task_id)
        nuevo = 0 if task["completada"] else 1
        self.db.execute(
            "UPDATE tasks SET completada=?, "
            "completada_en=CASE WHEN ?=1 THEN datetime('now') ELSE NULL END WHERE id=?",
            (nuevo, nuevo, task_id),
        )
        return self.get(task_id)

    def delete(self, task_id: int) -> None:
        self.get(task_id)
        self.db.execute("DELETE FROM tasks WHERE id=?", (task_id,))


class ReminderRepository:
    def __init__(self, db: Database) -> None:
        self.db = db

    @staticmethod
    def _present(row: dict) -> dict:
        row = dict(row)
        row["activo"] = bool(row["activo"])
        row["dias"] = [int(d) for d in str(row["dias"]).split(",") if d.strip() != ""]
        return row

    def list(self) -> list[dict]:
        rows = self.db.query_all("SELECT * FROM reminders ORDER BY hora ASC, id ASC")
        return [self._present(row) for row in rows]

    def add(self, titulo: str, hora: str, dias: list[int] | None = None, nota: str = "") -> dict:
        titulo = _texto(titulo, 160)
        if not titulo:
            raise ValueError("El título del recordatorio es obligatorio.")
        hora = _texto(hora, 5)
        if not _HORA_RE.match(hora):
            raise ValueError("La hora debe tener formato HH:MM (24 horas).")
        dias_limpios = sorted({int(d) for d in (dias if dias is not None else range(7)) if 0 <= int(d) <= 6})
        if not dias_limpios:
            raise ValueError("Elige al menos un día de la semana.")
        cursor = self.db.execute(
            "INSERT INTO reminders(titulo, hora, dias, nota) VALUES(?,?,?,?)",
            (titulo, hora, ",".join(str(d) for d in dias_limpios), _texto(nota, 300)),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, reminder_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM reminders WHERE id=?", (reminder_id,))
        if row is None:
            raise KeyError(reminder_id)
        return self._present(row)

    def toggle(self, reminder_id: int) -> dict:
        reminder = self.get(reminder_id)
        self.db.execute(
            "UPDATE reminders SET activo=? WHERE id=?",
            (0 if reminder["activo"] else 1, reminder_id),
        )
        return self.get(reminder_id)

    def delete(self, reminder_id: int) -> None:
        self.get(reminder_id)
        self.db.execute("DELETE FROM reminders WHERE id=?", (reminder_id,))


class NoteRepository:
    def __init__(self, db: Database) -> None:
        self.db = db

    def list(self) -> list[dict]:
        rows = self.db.query_all(
            "SELECT * FROM notes ORDER BY fijada DESC, actualizado_en DESC, id DESC"
        )
        for row in rows:
            row["fijada"] = bool(row["fijada"])
        return rows

    def add(self, titulo: str, contenido: str = "", fijada: bool = False) -> dict:
        titulo = _texto(titulo, 160)
        if not titulo:
            raise ValueError("El título de la nota es obligatorio.")
        cursor = self.db.execute(
            "INSERT INTO notes(titulo, contenido, fijada) VALUES(?,?,?)",
            (titulo, _texto(contenido, 4000), 1 if fijada else 0),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, note_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM notes WHERE id=?", (note_id,))
        if row is None:
            raise KeyError(note_id)
        row["fijada"] = bool(row["fijada"])
        return row

    def delete(self, note_id: int) -> None:
        self.get(note_id)
        self.db.execute("DELETE FROM notes WHERE id=?", (note_id,))
