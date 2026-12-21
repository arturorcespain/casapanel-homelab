"""Regresión de interfaz: sin Sistema y sin solapes conocidos.

No hay navegador headless en el entorno de tests, así que esto comprueba
las reglas CSS/JS que evitan los solapes (barra inferior con safe-area,
toasts por encima de la navegación, formularios que envuelven, botones
táctiles de 48px…) para que un cambio futuro no las pierda sin enterarse.
"""
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CSS = (RAIZ / "app/static/styles.css").read_text(encoding="utf-8")
JS = (RAIZ / "app/static/app.js").read_text(encoding="utf-8")
HTML = (RAIZ / "app/static/index.html").read_text(encoding="utf-8")


class TestSinSistema(unittest.TestCase):
    def test_no_queda_sistema_en_la_interfaz(self):
        for nombre, texto in (("app.js", JS), ("styles.css", CSS), ("index.html", HTML)):
            with self.subTest(archivo=nombre):
                self.assertNotIn("sistema", texto.lower())
                self.assertNotIn("/api/system", texto)
                self.assertNotIn("/api/services", texto)


class TestSinSolapes(unittest.TestCase):
    def test_movil_contenido_no_queda_bajo_la_barra(self):
        self.assertIn("padding-bottom: calc(7.5rem + env(safe-area-inset-bottom))", CSS)
        self.assertIn("env(safe-area-inset-bottom)", CSS)

    def test_toasts_por_encima_de_la_navegacion_movil(self):
        self.assertIn(".toasts { bottom: calc(6.2rem + env(safe-area-inset-bottom)); }", CSS)
        self.assertIn("pointer-events: auto", CSS)  # botón Deshacer tocable

    def test_formularios_no_desbordan(self):
        self.assertIn(".form-fila .campo { flex: 1 1 160px; min-width: 0; }", CSS)
        self.assertIn("min-width: 0; max-width: 100%", CSS)
        self.assertIn(".form-fila > .btn { flex: 1 1 100%; }", CSS)

    def test_botones_tactiles_y_foco_visible(self):
        self.assertIn("min-width: 48px; min-height: 48px", CSS)
        self.assertIn(":focus-visible", CSS)

    def test_textos_largos_envuelven(self):
        self.assertGreaterEqual(CSS.count("overflow-wrap: anywhere"), 5)
        self.assertIn("overflow-x: clip", CSS)

    def test_barra_superior_estrecha(self):
        self.assertIn("@media (max-width: 480px)", CSS)
        self.assertIn(".marca-movil strong { display: none; }", CSS)

    def test_hoja_mas_contenida(self):
        self.assertIn("width: min(100%, 560px)", CSS)
        self.assertIn("max-height: 86dvh", CSS)

    def test_funciones_utiles_en_js(self):
        for marca in ("Deshacer", "data-buscar", "hecho-recordatorio",
                      "form-editar-compra", "form-editar-contacto",
                      "/api/export", "/api/import", "vencida"):
            with self.subTest(marca=marca):
                self.assertIn(marca, JS)


if __name__ == "__main__":
    unittest.main()
