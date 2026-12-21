"""Tests de la 0.3.0: edición, contactos en BD, hecho hoy, copia de
seguridad, validación estricta, 405/413 y migración desde la 0.2.0."""
import http.client
import json
import sqlite3
import threading
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from app.config import Config
from app.db import Database
from app.repositories import ContactRepository, ReminderRepository
from app.server import create_server
from tests.test_api import ClienteApi


class ServidorV030(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        config = Config(host="127.0.0.1", port=0,
                        db_path=Path(self.tmp.name) / "test.db", seed_demo=False)
        self.server, self.app = create_server(config)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.cliente = ClienteApi(self.port)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.app.db.close()
        self.tmp.cleanup()

    def test_editar_y_borrar_devuelve_elemento(self):
        _, datos = self.cliente.peticion("POST", "/api/shopping", {"nombre": "Leche"})
        item_id = datos["item"]["id"]
        estado, datos = self.cliente.peticion(
            "PATCH", f"/api/shopping/{item_id}", {"nombre": "Leche entera", "cantidad": "2"})
        self.assertEqual(estado, 200)
        self.assertEqual(datos["item"]["nombre"], "Leche entera")
        estado, datos = self.cliente.peticion("DELETE", f"/api/shopping/{item_id}")
        self.assertEqual(datos["item"]["nombre"], "Leche entera")  # para deshacer

    def test_contactos_editables_en_bd(self):
        estado, datos = self.cliente.peticion("GET", "/api/contacts")
        self.assertEqual(estado, 200)
        self.assertTrue(any(c["nombre"] == "Emergencias" for c in datos["items"]))
        _, datos = self.cliente.peticion(
            "POST", "/api/contacts", {"nombre": "Mamá", "telefono": "600 123 456"})
        contacto_id = datos["item"]["id"]
        _, datos = self.cliente.peticion(
            "PATCH", f"/api/contacts/{contacto_id}", {"telefono": "600 999 888"})
        self.assertEqual(datos["item"]["telefono"], "600 999 888")
        self.assertEqual(self.cliente.peticion(
            "POST", "/api/contacts", {"nombre": "X", "telefono": "abc"})[0], 400)

    def test_recordatorio_hecho_hoy(self):
        hoy = date.today().weekday()
        _, datos = self.cliente.peticion(
            "POST", "/api/reminders",
            {"titulo": "Pastilla", "hora": "23:59", "dias": [hoy]})
        rid = datos["item"]["id"]
        _, datos = self.cliente.peticion("POST", f"/api/reminders/{rid}/hecho", {"hecho": True})
        self.assertTrue(datos["item"]["hecho_hoy"])
        self.assertNotIn(rid, [p["id"] for p in datos["proximos"] if p["cuando"] == "hoy"])
        _, datos = self.cliente.peticion("POST", f"/api/reminders/{rid}/hecho", {"hecho": False})
        self.assertFalse(datos["item"]["hecho_hoy"])

    def test_exportar_importar_y_rollback(self):
        self.cliente.peticion("POST", "/api/notes", {"titulo": "Original"})
        estado, datos = self.cliente.peticion("GET", "/api/export")
        self.assertEqual(estado, 200)
        copia = datos["datos"]
        self.cliente.peticion("POST", "/api/notes", {"titulo": "Extra"})
        estado, _ = self.cliente.peticion("POST", "/api/import", {"datos": copia})
        self.assertEqual(estado, 200)
        _, datos = self.cliente.peticion("GET", "/api/notes")
        self.assertEqual([n["titulo"] for n in datos["items"]], ["Original"])
        # Copia inválida: 400 y los datos quedan como estaban.
        mala = dict(copia, notas=[{"titulo": ""}])
        self.assertEqual(self.cliente.peticion("POST", "/api/import", {"datos": mala})[0], 400)
        _, datos = self.cliente.peticion("GET", "/api/notes")
        self.assertEqual([n["titulo"] for n in datos["items"]], ["Original"])

    def test_validacion_estricta(self):
        casos = [
            ("POST", "/api/shopping", {"nombre": 123}),
            ("POST", "/api/shopping", {"nombre": "x" * 121}),
            ("POST", "/api/shopping", {"nombre": "Pan", "campo_raro": 1}),
            ("POST", "/api/tasks", {"titulo": "T", "fecha": "2026-02-30"}),
            ("POST", "/api/tasks", {"titulo": "T", "completada": "sí"}),
            ("POST", "/api/reminders", {"titulo": "R", "hora": "9:00"}),
            ("POST", "/api/reminders", {"titulo": "R", "hora": "09:00", "dias": [7]}),
            ("POST", "/api/reminders", {"titulo": "R", "hora": "09:00", "dias": "lunes"}),
            ("POST", "/api/notes", {"titulo": "N", "fijada": 1}),
        ]
        for metodo, ruta, cuerpo in casos:
            with self.subTest(ruta=ruta, cuerpo=cuerpo):
                estado, datos = self.cliente.peticion(metodo, ruta, cuerpo)
                self.assertEqual(estado, 400)
                self.assertIn("error", datos)

    def test_metodo_no_permitido_y_cuerpo_grande(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request("PUT", "/api/shopping", "{}", {"Content-Type": "application/json"})
        respuesta = conn.getresponse(); respuesta.read()
        self.assertEqual(respuesta.status, 405)
        self.assertIn("GET", respuesta.getheader("Allow"))
        conn.close()

        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        grande = json.dumps({"nombre": "x" * 70000})
        conn.request("POST", "/api/shopping", grande, {"Content-Type": "application/json"})
        respuesta = conn.getresponse(); respuesta.read()
        self.assertEqual(respuesta.status, 413)
        conn.close()

        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request("POST", "/api/shopping", "{no es json", {"Content-Type": "application/json"})
        respuesta = conn.getresponse(); cuerpo = json.loads(respuesta.read())
        self.assertEqual(respuesta.status, 400)
        self.assertIn("JSON", cuerpo["error"])
        conn.close()

    def test_cabeceras_seguridad(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request("GET", "/")
        respuesta = conn.getresponse(); respuesta.read()
        self.assertEqual(respuesta.getheader("X-Content-Type-Options"), "nosniff")
        self.assertEqual(respuesta.getheader("X-Frame-Options"), "DENY")
        self.assertIn("default-src 'self'", respuesta.getheader("Content-Security-Policy"))
        conn.close()


class TestMigracionV1(unittest.TestCase):
    def test_bd_antigua_se_migra_sin_perder_datos(self):
        with TemporaryDirectory() as tmp:
            ruta = Path(tmp) / "vieja.db"
            conn = sqlite3.connect(ruta)
            conn.executescript("""
                CREATE TABLE reminders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, titulo TEXT NOT NULL,
                    hora TEXT NOT NULL, dias TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
                    activo INTEGER NOT NULL DEFAULT 1, nota TEXT NOT NULL DEFAULT '',
                    creado_en TEXT NOT NULL DEFAULT (datetime('now')));
                CREATE TABLE service_status (nombre TEXT PRIMARY KEY, url TEXT NOT NULL);
                INSERT INTO reminders(titulo, hora) VALUES('Pastilla', '09:00');
            """)
            conn.commit(); conn.close()

            db = Database(ruta)  # migra al abrir, idempotente
            recordatorios = ReminderRepository(db).list()
            self.assertEqual(recordatorios[0]["titulo"], "Pastilla")
            self.assertFalse(recordatorios[0]["hecho_hoy"])
            tablas = {r["name"] for r in db.query_all(
                "SELECT name FROM sqlite_master WHERE type='table'")}
            self.assertNotIn("service_status", tablas)
            self.assertIn("contacts", tablas)
            db.close()
            Database(ruta).close()  # segunda vez: no rompe nada

    def test_contactos_no_resucitan(self):
        db = Database(":memory:")
        repo = ContactRepository(db)
        repo.seed_if_new([{"nombre": "Emergencias", "telefono": "112", "nota": ""}])
        self.assertEqual(len(repo.list()), 1)
        repo.delete(repo.list()[0]["id"])
        repo.seed_if_new([{"nombre": "Emergencias", "telefono": "112", "nota": ""}])
        self.assertEqual(repo.list(), [])
        db.close()


if __name__ == "__main__":
    unittest.main()
