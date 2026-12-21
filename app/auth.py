"""Autenticación opcional por PIN con sesiones en cookie HttpOnly.

Si no se define ``CASAPANEL_PIN`` no hay autenticación: en ese caso el panel
solo debería ser accesible desde la red local o tras un proxy inverso con
autenticación (p. ej. Zoraxy). Ver docs/seguridad.md.
"""
from __future__ import annotations

import hmac
import secrets
import threading
import time

COOKIE_NAME = "casapanel_sesion"


class AuthManager:
    def __init__(self, pin: str | None, session_ttl_seconds: int = 7 * 24 * 3600) -> None:
        self.pin = pin
        self.ttl = session_ttl_seconds
        self._sessions: dict[str, float] = {}
        self._lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return bool(self.pin)

    def check_pin(self, candidate: str) -> bool:
        if not self.pin:
            return True
        # Comparación en tiempo constante para no filtrar el PIN por timing.
        return hmac.compare_digest(str(candidate or ""), self.pin)

    def _limpiar_caducadas(self) -> None:
        ahora = time.time()
        for token in [tok for tok, exp in self._sessions.items() if exp < ahora]:
            del self._sessions[token]

    def create_session(self) -> str:
        token = secrets.token_urlsafe(32)
        with self._lock:
            self._limpiar_caducadas()
            self._sessions[token] = time.time() + self.ttl
        return token

    def is_valid_session(self, token: str | None) -> bool:
        if not self.enabled:
            return True
        if not token:
            return False
        with self._lock:
            expiry = self._sessions.get(token)
            if expiry is None:
                return False
            if expiry < time.time():
                del self._sessions[token]
                return False
            return True

    def destroy_session(self, token: str | None) -> None:
        if token:
            with self._lock:
                self._sessions.pop(token, None)

    def cookie_header(self, token: str, seguro: bool = False) -> str:
        # ``seguro`` = la petición llegó por HTTPS (p. ej. tras Zoraxy):
        # la cookie solo viajará por conexiones cifradas.
        return (
            f"{COOKIE_NAME}={token}; Path=/; HttpOnly; SameSite=Lax; "
            f"Max-Age={self.ttl}" + ("; Secure" if seguro else "")
        )

    @staticmethod
    def clear_cookie_header() -> str:
        return f"{COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"

    @staticmethod
    def token_from_cookie_header(header: str | None) -> str | None:
        if not header:
            return None
        for part in header.split(";"):
            name, _, value = part.strip().partition("=")
            if name == COOKIE_NAME:
                return value
        return None
