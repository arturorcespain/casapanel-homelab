"""Tests del cálculo de próximos recordatorios."""
import unittest
from datetime import datetime

from app.reminders import next_occurrence, upcoming

# 2026-12-21 es lunes.
LUNES_08 = datetime(2026, 12, 21, 8, 0)


def recordatorio(titulo, hora, dias, activo=True):
    return {"id": 1, "titulo": titulo, "hora": hora, "dias": dias, "activo": activo, "nota": ""}


class TestReminders(unittest.TestCase):
    def test_hoy_y_manana(self):
        items = [
            recordatorio("De hoy", "09:00", list(range(7))),
            recordatorio("Ya pasó hoy", "07:00", list(range(7))),
            recordatorio("Solo martes", "10:00", [1]),
            recordatorio("Solo domingo", "10:00", [6]),
            recordatorio("Pausado", "09:30", list(range(7)), activo=False),
        ]
        proximos = upcoming(items, now=LUNES_08)
        titulos = [(p["titulo"], p["cuando"]) for p in proximos]
        self.assertIn(("De hoy", "hoy"), titulos)
        self.assertIn(("Ya pasó hoy", "mañana"), titulos)
        self.assertIn(("Solo martes", "mañana"), titulos)
        self.assertNotIn("Solo domingo", [t for t, _ in titulos])
        self.assertNotIn("Pausado", [t for t, _ in titulos])
        # Ordenados cronológicamente.
        self.assertEqual(proximos, sorted(proximos, key=lambda p: p["fecha_hora"]))

    def test_next_occurrence_semana_siguiente(self):
        domingo = recordatorio("Domingo", "12:00", [6])
        siguiente = next_occurrence(domingo, LUNES_08)
        self.assertEqual(siguiente.weekday(), 6)
        self.assertGreater(siguiente, LUNES_08)

    def test_next_occurrence_inactivo(self):
        self.assertIsNone(next_occurrence(recordatorio("X", "09:00", [0], activo=False), LUNES_08))


if __name__ == "__main__":
    unittest.main()
