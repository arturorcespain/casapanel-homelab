"""Genera los iconos PNG de la PWA (192 y 512) solo con la stdlib.

Los PNG no se guardan en el repositorio: se generan al construir la
imagen Docker o ejecutando este script tras clonar el proyecto:

    python3 scripts/generar_iconos.py
"""
from __future__ import annotations

import struct
import zlib
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "app" / "static"


def _chunk(tipo: bytes, datos: bytes) -> bytes:
    return (
        struct.pack(">I", len(datos))
        + tipo
        + datos
        + struct.pack(">I", zlib.crc32(tipo + datos) & 0xFFFFFFFF)
    )


def _png(tamano: int) -> bytes:
    filas = bytearray()
    for y in range(tamano):
        filas.append(0)  # filtro: ninguno
        v = y / tamano
        for x in range(tamano):
            u = x / tamano
            # Fondo: degradado índigo -> violeta en diagonal.
            r = int(99 + 40 * (u + v) / 2)
            g = int(102 - 30 * (u + v) / 2)
            b = 241
            # Casa blanca: tejado triangular + cuerpo, puerta recortada.
            en_tejado = 0.30 < v < 0.52 and abs(u - 0.5) < (v - 0.28) * 1.15
            en_cuerpo = 0.32 < u < 0.68 and 0.50 < v < 0.76
            en_puerta = 0.455 < u < 0.545 and 0.60 < v < 0.76
            if (en_tejado or en_cuerpo) and not en_puerta:
                r, g, b = 255, 255, 255
            filas += bytes((r, g, b))
    ihdr = struct.pack(">IIBBBBB", tamano, tamano, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", zlib.compress(bytes(filas), 9))
        + _chunk(b"IEND", b"")
    )


if __name__ == "__main__":
    for tamano in (192, 512):
        ruta = DESTINO / f"icon-{tamano}.png"
        ruta.write_bytes(_png(tamano))
        print(f"Generado {ruta}")
