"""Tests de la PWA: manifest, service worker e iconos desde la raíz."""
import http.client
import json
import threading
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from app.config import Config
from app.server import create_server


class TestPwa(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        config = Config(
            host="127.0.0.1", port=0,
            db_path=Path(self.tmp.name) / "test.db",
            pin="1234", seed_demo=False, services=[],
        )
        self.server, self.app = create_server(config)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.app.db.close()
        self.tmp.cleanup()

    def get(self, ruta):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request("GET", ruta)
        respuesta = conn.getresponse()
        cuerpo = respuesta.read()
        cabeceras = {k.lower(): v for k, v in respuesta.getheaders()}
        conn.close()
        return respuesta.status, cabeceras, cuerpo

    def test_manifest_valido_y_publico(self):
        # Público incluso con PIN: el navegador lo pide sin sesión.
        estado, cabeceras, cuerpo = self.get("/manifest.webmanifest")
        self.assertEqual(estado, 200)
        self.assertIn("application/manifest+json", cabeceras["content-type"])
        manifest = json.loads(cuerpo.decode("utf-8"))
        self.assertEqual(manifest["name"], "CasaPanel Homelab")
        self.assertEqual(manifest["display"], "standalone")
        self.assertEqual(manifest["start_url"], "/#/inicio")
        tamanos = {icono["sizes"] for icono in manifest["icons"]}
        self.assertIn("192x192", tamanos)
        self.assertIn("512x512", tamanos)
        urls = {atajo["url"] for atajo in manifest["shortcuts"]}
        self.assertIn("/#/recordatorios", urls)

    def test_service_worker_desde_raiz_sin_cache(self):
        estado, cabeceras, cuerpo = self.get("/sw.js")
        self.assertEqual(estado, 200)
        self.assertIn("javascript", cabeceras["content-type"])
        self.assertEqual(cabeceras.get("service-worker-allowed"), "/")
        self.assertIn("no-cache", cabeceras.get("cache-control", ""))
        texto = cuerpo.decode("utf-8")
        self.assertIn("/static/app.js", texto)
        # La API nunca se cachea.
        self.assertIn('startsWith("/api/")', texto)

    def test_iconos_svg_y_png(self):
        estado, cabeceras, cuerpo = self.get("/icon.svg")
        self.assertEqual(estado, 200)
        self.assertIn("image/svg+xml", cabeceras["content-type"])
        self.assertIn(b"<svg", cuerpo)
        for ruta in ("/icon-192.png", "/icon-512.png"):
            estado, cabeceras, cuerpo = self.get(ruta)
            self.assertEqual(estado, 200)
            self.assertIn("image/png", cabeceras["content-type"])
            self.assertTrue(cuerpo.startswith(b"\x89PNG"))

    def test_portada_enlaza_la_pwa(self):
        estado, _, cuerpo = self.get("/")
        self.assertEqual(estado, 200)
        html = cuerpo.decode("utf-8")
        self.assertIn('rel="manifest"', html)
        self.assertIn("apple-mobile-web-app-capable", html)
        self.assertIn('name="theme-color"', html)


if __name__ == "__main__":
    unittest.main()
