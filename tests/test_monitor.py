"""Tests del monitor contra un servidor HTTP local de prueba."""
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from app.db import Database
from app.monitor import ServiceMonitor, check_service


class _Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/ok":
            self.send_response(200)
        elif self.path == "/error":
            self.send_response(500)
        else:
            self.send_response(404)
        self.end_headers()
        self.wfile.write(b"ok")

    def log_message(self, *args):
        pass


class TestMonitor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def servicio(self, ruta, nombre="Prueba"):
        return {"nombre": nombre, "url": f"http://127.0.0.1:{self.port}{ruta}", "icono": "🧪"}

    def test_online(self):
        resultado = check_service(self.servicio("/ok"), timeout=2)
        self.assertEqual(resultado["estado"], "online")
        self.assertEqual(resultado["codigo_http"], 200)
        self.assertIsNotNone(resultado["latencia_ms"])

    def test_http_error_es_offline(self):
        resultado = check_service(self.servicio("/error"), timeout=2)
        self.assertEqual(resultado["estado"], "offline")
        self.assertEqual(resultado["codigo_http"], 500)

    def test_puerto_cerrado_es_offline(self):
        resultado = check_service(
            {"nombre": "Caído", "url": "http://127.0.0.1:9/", "icono": "🧪"}, timeout=1
        )
        self.assertEqual(resultado["estado"], "offline")
        self.assertTrue(resultado["error"])

    def test_url_invalida(self):
        resultado = check_service({"nombre": "X", "url": "ftp://ejemplo", "icono": "🧪"})
        self.assertEqual(resultado["estado"], "offline")

    def test_monitor_persiste_estado(self):
        db = Database(":memory:")
        monitor = ServiceMonitor(db, [self.servicio("/ok", "Local")], timeout=2)
        self.assertEqual(monitor.status()[0]["estado"], "desconocido")
        monitor.check_all()
        estado = monitor.status()[0]
        self.assertEqual(estado["estado"], "online")
        self.assertIsNotNone(estado["ultimo_chequeo"])
        db.close()


if __name__ == "__main__":
    unittest.main()
