"""Tests de la base de datos y los repositorios."""
import unittest

from app.db import Database
from app.repositories import (
    NoteRepository,
    ReminderRepository,
    ShoppingRepository,
    TaskRepository,
)


class TestRepositories(unittest.TestCase):
    def setUp(self):
        self.db = Database(":memory:")

    def tearDown(self):
        self.db.close()

    def test_compra_crud_y_borrar_comprados(self):
        repo = ShoppingRepository(self.db)
        leche = repo.add("Leche", "2 botellas", "Lácteos")
        repo.add("Pan")
        self.assertEqual(len(repo.list()), 2)
        self.assertFalse(leche["comprado"])
        marcado = repo.toggle(leche["id"])
        self.assertTrue(marcado["comprado"])
        self.assertEqual(len(repo.delete_bought()), 1)
        self.assertEqual([i["nombre"] for i in repo.list()], ["Pan"])

    def test_compra_nombre_obligatorio(self):
        with self.assertRaises(ValueError):
            ShoppingRepository(self.db).add("   ")

    def test_tareas(self):
        repo = TaskRepository(self.db)
        tarea = repo.add("Regar plantas", "Familia", "2026-12-24")
        self.assertEqual(tarea["fecha"], "2026-12-24")
        self.assertTrue(repo.toggle(tarea["id"])["completada"])
        repo.delete(tarea["id"])
        self.assertEqual(repo.list(), [])
        with self.assertRaises(ValueError):
            repo.add("Fecha mala", fecha="24/12/2026")

    def test_recordatorios_validacion(self):
        repo = ReminderRepository(self.db)
        r = repo.add("Ejemplo mañana", "09:00", [0, 2, 4])
        self.assertEqual(r["dias"], [0, 2, 4])
        self.assertTrue(r["activo"])
        self.assertFalse(repo.toggle(r["id"])["activo"])
        with self.assertRaises(ValueError):
            repo.add("Hora mala", "25:99")
        with self.assertRaises(ValueError):
            repo.add("Sin días", "10:00", [])

    def test_notas(self):
        repo = NoteRepository(self.db)
        nota = repo.add("Wi-Fi de invitados", "Preguntar en casa", fijada=True)
        self.assertTrue(repo.list()[0]["fijada"])
        repo.delete(nota["id"])
        with self.assertRaises(KeyError):
            repo.get(nota["id"])

    def test_seed_solo_si_vacia(self):
        self.db.seed_demo()
        self.assertFalse(self.db.is_empty())
        n = len(ShoppingRepository(self.db).list())
        self.db.seed_demo()  # segunda vez: no duplica
        self.assertEqual(len(ShoppingRepository(self.db).list()), n)


if __name__ == "__main__":
    unittest.main()
