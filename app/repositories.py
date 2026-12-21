"""Repositorios: CRUD de cada tabla con validación estricta.

Reglas de validación (errores ``ValueError`` con mensaje en español, que la
API convierte en 400):
- Los textos deben ser cadenas; nada de convertir números/objetos a texto.
- Longitudes máximas sin truncar en silencio: si se pasa, error claro.
- Booleanos de verdad (``True``/``False``), no 0/1 ni "sí".
- Fechas ISO reales (YYYY-MM-DD), horas HH:MM de 24 horas, días 0-6 sin
  repetir y al menos uno.
"""
from __future__ import annotations

import re
from datetime import date

from .db import Database

_HORA_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_FECHA_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_TELEFONO_RE = re.compile(r"^\+?[\d\s().-]{3,25}$")


def _texto(valor: object, campo: str, maximo: int, obligatorio: bool = False) -> str:
    if valor is None:
        valor = ""
    if not isinstance(valor, str):
        raise ValueError(f"El campo «{campo}» debe ser texto.")
    limpio = valor.strip()
    if obligatorio and not limpio:
        raise ValueError(f"El campo «{campo}» es obligatorio.")
    if len(limpio) > maximo:
        raise ValueError(f"El campo «{campo}» es demasiado largo (máximo {maximo} caracteres).")
    return limpio


def _booleano(valor: object, campo: str) -> bool:
    if not isinstance(valor, bool):
        raise ValueError(f"El campo «{campo}» debe ser verdadero o falso.")
    return valor


def _fecha(valor: object) -> str | None:
    if valor is None or valor == "":
        return None
    if not isinstance(valor, str) or not _FECHA_RE.match(valor):
        raise ValueError("La fecha debe tener formato AAAA-MM-DD.")
    try:
        return date.fromisoformat(valor).isoformat()
    except ValueError:
        raise ValueError("Esa fecha no existe en el calendario.") from None


def _hora(valor: object) -> str:
    hora = _texto(valor, "hora", 5, obligatorio=True)
    if not _HORA_RE.match(hora):
        raise ValueError("La hora debe tener formato HH:MM (24 horas), por ejemplo 09:30.")
    return hora


def _dias(valor: object) -> list[int]:
    if valor is None:
        return list(range(7))
    if not isinstance(valor, list) or not valor:
        raise ValueError("Elige al menos un día de la semana.")
    for dia in valor:
        if isinstance(dia, bool) or not isinstance(dia, int) or not 0 <= dia <= 6:
            raise ValueError("Los días deben ser números del 0 (lunes) al 6 (domingo).")
    return sorted(set(valor))


def _telefono(valor: object) -> str:
    telefono = _texto(valor, "teléfono", 25, obligatorio=True)
    if not _TELEFONO_RE.match(telefono) or sum(c.isdigit() for c in telefono) < 3:
        raise ValueError("El teléfono no parece válido. Ejemplo: 600 123 456.")
    return telefono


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

    def add(self, nombre, cantidad="", categoria="General", comprado=False) -> dict:
        comprado = _booleano(comprado, "comprado")
        cursor = self.db.execute(
            "INSERT INTO shopping_items(nombre, cantidad, categoria, comprado, comprado_en) "
            "VALUES(?,?,?,?, CASE WHEN ?=1 THEN datetime('now') END)",
            (
                _texto(nombre, "nombre", 120, obligatorio=True),
                _texto(cantidad, "cantidad", 60),
                _texto(categoria, "categoría", 60) or "General",
                1 if comprado else 0,
                1 if comprado else 0,
            ),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, item_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM shopping_items WHERE id=?", (item_id,))
        if row is None:
            raise KeyError(item_id)
        row["comprado"] = bool(row["comprado"])
        return row

    def update(self, item_id: int, cambios: dict) -> dict:
        actual = self.get(item_id)
        nombre = _texto(cambios.get("nombre", actual["nombre"]), "nombre", 120, obligatorio=True)
        cantidad = _texto(cambios.get("cantidad", actual["cantidad"]), "cantidad", 60)
        categoria = _texto(cambios.get("categoria", actual["categoria"]), "categoría", 60) or "General"
        comprado = _booleano(cambios.get("comprado", actual["comprado"]), "comprado")
        self.db.execute(
            "UPDATE shopping_items SET nombre=?, cantidad=?, categoria=?, comprado=?, "
            "comprado_en=CASE WHEN ?=1 THEN COALESCE(comprado_en, datetime('now')) ELSE NULL END "
            "WHERE id=?",
            (nombre, cantidad, categoria, 1 if comprado else 0, 1 if comprado else 0, item_id),
        )
        return self.get(item_id)

    def toggle(self, item_id: int) -> dict:
        item = self.get(item_id)
        return self.update(item_id, {"comprado": not item["comprado"]})

    def delete(self, item_id: int) -> dict:
        item = self.get(item_id)
        self.db.execute("DELETE FROM shopping_items WHERE id=?", (item_id,))
        return item

    def delete_bought(self) -> list[dict]:
        comprados = [i for i in self.list() if i["comprado"]]
        self.db.execute("DELETE FROM shopping_items WHERE comprado=1")
        return comprados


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

    def add(self, titulo, responsable="", fecha=None, completada=False) -> dict:
        hecha = _booleano(completada, "completada")
        cursor = self.db.execute(
            "INSERT INTO tasks(titulo, responsable, fecha, completada, completada_en) "
            "VALUES(?,?,?,?, CASE WHEN ?=1 THEN datetime('now') END)",
            (
                _texto(titulo, "título", 160, obligatorio=True),
                _texto(responsable, "responsable", 80),
                _fecha(fecha),
                1 if hecha else 0,
                1 if hecha else 0,
            ),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, task_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM tasks WHERE id=?", (task_id,))
        if row is None:
            raise KeyError(task_id)
        row["completada"] = bool(row["completada"])
        return row

    def update(self, task_id: int, cambios: dict) -> dict:
        actual = self.get(task_id)
        titulo = _texto(cambios.get("titulo", actual["titulo"]), "título", 160, obligatorio=True)
        responsable = _texto(cambios.get("responsable", actual["responsable"]), "responsable", 80)
        fecha = _fecha(cambios["fecha"]) if "fecha" in cambios else actual["fecha"]
        completada = _booleano(cambios.get("completada", actual["completada"]), "completada")
        self.db.execute(
            "UPDATE tasks SET titulo=?, responsable=?, fecha=?, completada=?, "
            "completada_en=CASE WHEN ?=1 THEN COALESCE(completada_en, datetime('now')) ELSE NULL END "
            "WHERE id=?",
            (titulo, responsable, fecha, 1 if completada else 0, 1 if completada else 0, task_id),
        )
        return self.get(task_id)

    def toggle(self, task_id: int) -> dict:
        task = self.get(task_id)
        return self.update(task_id, {"completada": not task["completada"]})

    def delete(self, task_id: int) -> dict:
        task = self.get(task_id)
        self.db.execute("DELETE FROM tasks WHERE id=?", (task_id,))
        return task


class ReminderRepository:
    def __init__(self, db: Database) -> None:
        self.db = db

    @staticmethod
    def _present(row: dict) -> dict:
        row = dict(row)
        row["activo"] = bool(row["activo"])
        row["dias"] = [int(d) for d in str(row["dias"]).split(",") if d.strip() != ""]
        row["hecho_hoy"] = row.get("ultimo_hecho") == date.today().isoformat()
        return row

    def list(self) -> list[dict]:
        rows = self.db.query_all("SELECT * FROM reminders ORDER BY hora ASC, id ASC")
        return [self._present(row) for row in rows]

    def add(self, titulo, hora, dias=None, nota="", activo=True, ultimo_hecho=None) -> dict:
        cursor = self.db.execute(
            "INSERT INTO reminders(titulo, hora, dias, nota, activo, ultimo_hecho) VALUES(?,?,?,?,?,?)",
            (
                _texto(titulo, "título", 160, obligatorio=True),
                _hora(hora),
                ",".join(str(d) for d in _dias(dias)),
                _texto(nota, "nota", 300),
                1 if _booleano(activo, "activo") else 0,
                _fecha(ultimo_hecho),
            ),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, reminder_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM reminders WHERE id=?", (reminder_id,))
        if row is None:
            raise KeyError(reminder_id)
        return self._present(row)

    def update(self, reminder_id: int, cambios: dict) -> dict:
        actual = self.get(reminder_id)
        titulo = _texto(cambios.get("titulo", actual["titulo"]), "título", 160, obligatorio=True)
        hora = _hora(cambios.get("hora", actual["hora"]))
        dias = _dias(cambios["dias"]) if "dias" in cambios else actual["dias"]
        nota = _texto(cambios.get("nota", actual["nota"]), "nota", 300)
        activo = _booleano(cambios.get("activo", actual["activo"]), "activo")
        self.db.execute(
            "UPDATE reminders SET titulo=?, hora=?, dias=?, nota=?, activo=? WHERE id=?",
            (titulo, hora, ",".join(str(d) for d in dias), nota, 1 if activo else 0, reminder_id),
        )
        return self.get(reminder_id)

    def toggle(self, reminder_id: int) -> dict:
        reminder = self.get(reminder_id)
        return self.update(reminder_id, {"activo": not reminder["activo"]})

    def marcar_hecho(self, reminder_id: int, hecho: bool) -> dict:
        """Marca (o desmarca) que el recordatorio de hoy ya está hecho."""
        self.get(reminder_id)
        hecho = _booleano(hecho, "hecho")
        self.db.execute(
            "UPDATE reminders SET ultimo_hecho=? WHERE id=?",
            (date.today().isoformat() if hecho else None, reminder_id),
        )
        return self.get(reminder_id)

    def delete(self, reminder_id: int) -> dict:
        reminder = self.get(reminder_id)
        self.db.execute("DELETE FROM reminders WHERE id=?", (reminder_id,))
        return reminder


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

    def add(self, titulo, contenido="", fijada=False) -> dict:
        cursor = self.db.execute(
            "INSERT INTO notes(titulo, contenido, fijada) VALUES(?,?,?)",
            (
                _texto(titulo, "título", 160, obligatorio=True),
                _texto(contenido, "contenido", 4000),
                1 if _booleano(fijada, "fijada") else 0,
            ),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, note_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM notes WHERE id=?", (note_id,))
        if row is None:
            raise KeyError(note_id)
        row["fijada"] = bool(row["fijada"])
        return row

    def update(self, note_id: int, cambios: dict) -> dict:
        actual = self.get(note_id)
        titulo = _texto(cambios.get("titulo", actual["titulo"]), "título", 160, obligatorio=True)
        contenido = _texto(cambios.get("contenido", actual["contenido"]), "contenido", 4000)
        fijada = _booleano(cambios.get("fijada", actual["fijada"]), "fijada")
        self.db.execute(
            "UPDATE notes SET titulo=?, contenido=?, fijada=?, actualizado_en=datetime('now') WHERE id=?",
            (titulo, contenido, 1 if fijada else 0, note_id),
        )
        return self.get(note_id)

    def delete(self, note_id: int) -> dict:
        note = self.get(note_id)
        self.db.execute("DELETE FROM notes WHERE id=?", (note_id,))
        return note


class ContactRepository:
    """Contactos de Familia, editables desde la propia interfaz."""

    def __init__(self, db: Database) -> None:
        self.db = db

    def list(self) -> list[dict]:
        return self.db.query_all("SELECT * FROM contacts ORDER BY id ASC")

    def add(self, nombre, telefono, nota="") -> dict:
        cursor = self.db.execute(
            "INSERT INTO contacts(nombre, telefono, nota) VALUES(?,?,?)",
            (
                _texto(nombre, "nombre", 80, obligatorio=True),
                _telefono(telefono),
                _texto(nota, "nota", 200),
            ),
        )
        return self.get(int(cursor.lastrowid))

    def get(self, contact_id: int) -> dict:
        row = self.db.query_one("SELECT * FROM contacts WHERE id=?", (contact_id,))
        if row is None:
            raise KeyError(contact_id)
        return row

    def update(self, contact_id: int, cambios: dict) -> dict:
        actual = self.get(contact_id)
        nombre = _texto(cambios.get("nombre", actual["nombre"]), "nombre", 80, obligatorio=True)
        telefono = _telefono(cambios.get("telefono", actual["telefono"]))
        nota = _texto(cambios.get("nota", actual["nota"]), "nota", 200)
        self.db.execute(
            "UPDATE contacts SET nombre=?, telefono=?, nota=? WHERE id=?",
            (nombre, telefono, nota, contact_id),
        )
        return self.get(contact_id)

    def delete(self, contact_id: int) -> dict:
        contact = self.get(contact_id)
        self.db.execute("DELETE FROM contacts WHERE id=?", (contact_id,))
        return contact

    def seed_if_new(self, contactos: list[dict]) -> None:
        """Siembra los contactos iniciales una sola vez en la vida de la BD.

        Así, si la familia borra todos los contactos, no resucitan al
        reiniciar; y los de ``config.json`` solo sirven como punto de partida.
        """
        fila = self.db.query_one("SELECT valor FROM schema_info WHERE clave='contactos_sembrados'")
        if fila is not None:
            return
        with self.db.transaction():
            if not self.list():
                for contacto in contactos:
                    try:
                        self.add(contacto.get("nombre", ""), contacto.get("telefono", ""),
                                 contacto.get("nota", ""))
                    except ValueError:
                        continue  # un contacto mal puesto en config no impide arrancar
            self.db.execute(
                "INSERT INTO schema_info(clave, valor) VALUES('contactos_sembrados', '1') "
                "ON CONFLICT(clave) DO NOTHING"
            )
