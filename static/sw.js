/* CasaPanel Homelab — service worker.
   Estrategia de actualización: RED PRIMERO para todo el shell (HTML, JS,
   CSS), con la caché solo como respaldo sin conexión. Así, en cuanto el
   servidor sirve una versión nueva, el iPhone/web la ve al recargar y
   nunca se queda con la web vieja cacheada. La API (/api/…) y las fotos
   de perfil nunca se cachean: los datos siempre vienen frescos. */
"use strict";

const CACHE = "casapanel-shell-v0.6.0";
const SHELL = [
  "/",
  "/static/styles.css",
  "/static/app.js",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/static/arc-perfil.svg",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()) /* la versión nueva manda enseguida */
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(
        claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const url = new URL(evento.request.url);
  if (evento.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; /* datos: siempre red */

  /* Red primero: si el servidor responde, eso es lo que se ve (y se
     guarda una copia); la caché solo entra si no hay conexión. */
  evento.respondWith(
    fetch(evento.request).then((respuesta) => {
      if (respuesta.ok) {
        const copia = respuesta.clone();
        caches.open(CACHE).then((cache) => cache.put(evento.request, copia));
      }
      return respuesta;
    }).catch(async () => {
      const cacheada = await caches.match(evento.request);
      if (cacheada) return cacheada;
      if (evento.request.mode === "navigate") return caches.match("/");
      throw new Error("Sin conexión");
    })
  );
});
