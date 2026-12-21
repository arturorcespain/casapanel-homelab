"""Tests de la API HTTP con servidor en puerto efímero, incluido el PIN."""
import http.client
import json
import threading
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from app.config import Config
from app.server import create_server


class ClienteApi:
    def __init__(self, port):
        self.port = port
        self.cookie = None

    def peticion(self, metodo, ruta, cuerpo=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        headers = {"Content-Type": "application/json"}
        if self.cookie:
            headers["Cookie"] = self.cookie
        conn.request(metodo, ruta, json.dumps(cuerpo) if cuerpo is not None else None, headers)
        respuesta = conn.getresponse()
        raw = respuesta.read()
        set_cookie = respuesta.getheader("Set-Cookie")
        if set_cookie:
            self.cookie = set_cookie.split(";")[0]
        conn.close()
        try:
            datos = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            datos = {"raw": raw.decode("utf-8", errors="ignore")}
        return respuesta.status, datos


class ServidorDePrueba(unittest.TestCase):
    pin = None

    def setUp(self):
        self.tmp = TemporaryDirectory()
        config = Config(
            host="127.0.0.1", port=0,
            db_path=Path(self.tmp.name) / "test.db",
            pin=self.pin, seed_demo=False,
            services=[{"nombre": "Local", "url": "http://127.0.0.1:9/", "icono": "🧪", "descripcion": ""}],
        )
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


class TestApiSinPin(ServidorDePrueba):
    def test_health_y_portada(self):
        estado, datos = self.cliente.peticion("GET", "/api/health")
        self.assertEqual(estado, 200)
        self.assertTrue(datos["ok"])
        estado, datos = self.cliente.peticion("GET", "/")
        self.assertEqual(estado, 200)
        self.assertIn("CasaPanel", datos["raw"])

    def test_flujo_compra_completo(self):
        estado, datos = self.cliente.peticion(
            "POST", "/api/shopping", {"nombre": "Huevos", "cantidad": "12", "categoria": "Frescos"}
        )
        self.assertEqual(estado, 201)
        item_id = datos["item"]["id"]
        estado, datos = self.cliente.peticion("GET", "/api/shopping")
        self.assertEqual([i["nombre"] for i in datos["items"]], ["Huevos"])
        estado, datos = self.cliente.peticion("POST", f"/api/shopping/{item_id}/toggle", {})
        self.assertTrue(datos["item"]["comprado"])
        estado, datos = self.cliente.peticion("DELETE", "/api/shopping/comprados")
        self.assertEqual(datos["borrados"], 1)

    def test_tareas_recordatorios_notas_y_sistema(self):
        self.assertEqual(self.cliente.peticion("POST", "/api/tasks", {"titulo": "Barrer"})[0], 201)
        self.assertEqual(
            self.cliente.peticion("POST", "/api/reminders",
                                  {"titulo": "Ejemplo", "hora": "09:00", "dias": [0, 1]})[0], 201)
        self.assertEqual(self.cliente.peticion("POST", "/api/notes", {"titulo": "Nota"})[0], 201)
        estado, datos = self.cliente.peticion("GET", "/api/reminders/upcoming")
        self.assertEqual(estado, 200)
        self.assertIn("proximos", datos)
        estado, datos = self.cliente.peticion("GET", "/api/system")
        self.assertEqual(estado, 200)
        self.assertIn("memoria", datos["sistema"])
        estado, datos = self.cliente.peticion("GET", "/api/services")
        self.assertEqual(datos["servicios"][0]["nombre"], "Local")

    def test_errores(self):
        self.assertEqual(self.cliente.peticion("POST", "/api/shopping", {"nombre": ""})[0], 400)
        self.assertEqual(self.cliente.peticion("DELETE", "/api/tasks/9999")[0], 404)
        self.assertEqual(self.cliente.peticion("GET", "/api/no-existe")[0], 404)


class TestApiConPin(ServidorDePrueba):
    pin = "1234"

    def test_pin_protege_la_api(self):
        # Health sigue público; el resto exige sesión.
        self.assertEqual(self.cliente.peticion("GET", "/api/health")[0], 200)
        self.assertEqual(self.cliente.peticion("GET", "/api/shopping")[0], 401)
        self.assertEqual(self.cliente.peticion("POST", "/api/login", {"pin": "0000"})[0], 401)
        estado, _ = self.cliente.peticion("POST", "/api/login", {"pin": "1234"})
        self.assertEqual(estado, 200)
        self.assertIsNotNone(self.cliente.cookie)
        self.assertEqual(self.cliente.peticion("GET", "/api/shopping")[0], 200)
        self.cliente.peticion("POST", "/api/logout", {})
        self.cliente.cookie = None
        self.assertEqual(self.cliente.peticion("GET", "/api/shopping")[0], 401)


if __name__ == "__main__":
    unittest.main()
