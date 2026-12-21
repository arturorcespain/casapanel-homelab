/* CasaPanel Homelab — service worker.
   Cachea SOLO el shell estático (HTML/CSS/JS/manifest/iconos) para que la
   app abra al instante e instalada. La API (/api/…) nunca se cachea:
   los datos de casa siempre vienen frescos del servidor. */
"use strict";

const CACHE = "casapanel-shell-v0.3.0";
const SHELL = [
  "/",
  "/static/styles.css",
  "/static/app.js",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const url = new URL(evento.request.url);
  if (evento.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; /* datos: siempre red */

  if (evento.request.mode === "navigate") {
    /* Navegación: red primero; si no hay, el shell cacheado. */
    evento.respondWith(
      fetch(evento.request).catch(() => caches.match("/"))
    );
    return;
  }
  /* Estáticos: caché primero y actualización en segundo plano. */
  evento.respondWith(
    caches.match(evento.request).then((cacheada) => {
      const red = fetch(evento.request).then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE).then((cache) => cache.put(evento.request, copia));
        }
        return respuesta;
      }).catch(() => cacheada);
      return cacheada || red;
    })
  );
});
