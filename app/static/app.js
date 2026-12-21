"use strict";
/* CasaPanel Homelab — lógica del panel (JS vanilla, sin dependencias). */

const $ = (selector) => document.querySelector(selector);

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = String(texto ?? "");
  return div.innerHTML;
}

async function api(ruta, opciones = {}) {
  const respuesta = await fetch(ruta, {
    headers: { "Content-Type": "application/json" },
    ...opciones,
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (respuesta.status === 401) {
    mostrarLogin();
    throw new Error(datos.error || "PIN requerido");
  }
  if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
  return datos;
}

const post = (ruta, cuerpo = {}) =>
  api(ruta, { method: "POST", body: JSON.stringify(cuerpo) });
const borrar = (ruta) => api(ruta, { method: "DELETE" });

/* ---------- Modo accesible (letra grande / alto contraste) ---------- */
function aplicarAccesible(activo) {
  document.body.classList.toggle("accesible", activo);
  const boton = $("#btn-accesible");
  boton.setAttribute("aria-pressed", String(activo));
  boton.textContent = activo ? "🔎 Letra normal" : "🔎 Letra grande";
  try { localStorage.setItem("casapanel-accesible", activo ? "1" : "0"); } catch (_) {}
}
$("#btn-accesible").addEventListener("click", () =>
  aplicarAccesible(!document.body.classList.contains("accesible")));
try { aplicarAccesible(localStorage.getItem("casapanel-accesible") === "1"); } catch (_) {}

/* ---------- Login con PIN ---------- */
function mostrarLogin() {
  $("#login").classList.remove("oculto");
  $("#panel").classList.add("oculto");
  $("#pin").focus();
}
function ocultarLogin() {
  $("#login").classList.add("oculto");
  $("#panel").classList.remove("oculto");
}
$("#form-login").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  $("#login-error").textContent = "";
  try {
    await post("/api/login", { pin: $("#pin").value });
    ocultarLogin();
    await cargarTodo();
  } catch (error) {
    $("#login-error").textContent = error.message;
  }
});

/* ---------- Pintado de secciones ---------- */
const ETIQUETAS_ESTADO = {
  online: "🟢 En línea", lento: "🟡 Lento",
  offline: "🔴 Sin respuesta", desconocido: "⚪ Sin comprobar",
};

function pintarServicios(servicios) {
  $("#lista-servicios").innerHTML = servicios.map((s) => `
    <article class="servicio">
      <h3>${escapar(s.icono)} ${escapar(s.nombre)}</h3>
      <p>${escapar(s.descripcion)}</p>
      <p class="estado ${escapar(s.estado)}">${ETIQUETAS_ESTADO[s.estado] || escapar(s.estado)}</p>
      <p>${s.latencia_ms != null ? `${s.latencia_ms} ms` : "—"}
         ${s.codigo_http ? `· HTTP ${s.codigo_http}` : ""}</p>
      ${s.error ? `<p>${escapar(s.error)}</p>` : ""}
      <p><a href="${escapar(s.url)}" target="_blank" rel="noopener">Abrir servicio</a></p>
    </article>`).join("") || "<p>No hay servicios configurados.</p>";
}

function pintarSistema(sistema) {
  const valor = (v, sufijo = "") => (v == null ? "—" : `${v}${sufijo}`);
  $("#sistema").innerHTML = `
    <div class="metrica"><strong>${valor(sistema.cpu_porcentaje, " %")}</strong>CPU</div>
    <div class="metrica"><strong>${valor(sistema.memoria.porcentaje, " %")}</strong>Memoria
      (${valor(sistema.memoria.usada_mb)} / ${valor(sistema.memoria.total_mb)} MB)</div>
    <div class="metrica"><strong>${valor(sistema.disco.porcentaje, " %")}</strong>Disco
      (${valor(sistema.disco.libre_gb)} GB libres)</div>
    <div class="metrica"><strong>${valor(sistema.temperatura_c, " °C")}</strong>Temperatura</div>
    <div class="metrica"><strong>${escapar(sistema.uptime_texto)}</strong>Encendido desde hace</div>`;
}

function pintarProximos(proximos) {
  $("#proximos").innerHTML = proximos.length
    ? proximos.map((r) => `
      <div class="fila"><span><span class="titulo">⏰ ${escapar(r.titulo)}</span>
      <span class="detalle">— ${escapar(r.cuando)} a las ${escapar(r.hora)}</span></span></div>`).join("")
    : "<p>No hay recordatorios para hoy ni mañana. 🎉</p>";
}

function filaAcciones(id, hecho, textoHecho) {
  return `<span class="fila-acciones">
    <button type="button" data-accion="toggle" data-id="${id}">${hecho ? "↩ Deshacer" : textoHecho}</button>
    <button type="button" data-accion="borrar" data-id="${id}">🗑 Borrar</button></span>`;
}

function pintarCompra(items) {
  $("#lista-compra").innerHTML = items.length ? items.map((i) => `
    <div class="fila ${i.comprado ? "hecho" : ""}">
      <span><span class="titulo">${i.comprado ? "✅" : "⬜"} ${escapar(i.nombre)}</span>
      <span class="detalle">${escapar([i.cantidad, i.categoria].filter(Boolean).join(" · "))}</span></span>
      ${filaAcciones(i.id, i.comprado, "✔ Comprado")}
    </div>`).join("") : "<p>La lista está vacía. Añade el primer producto arriba.</p>";
}

function pintarTareas(items) {
  $("#lista-tareas").innerHTML = items.length ? items.map((t) => `
    <div class="fila ${t.completada ? "hecho" : ""}">
      <span><span class="titulo">${t.completada ? "✅" : "⬜"} ${escapar(t.titulo)}</span>
      <span class="detalle">${escapar([t.responsable, t.fecha].filter(Boolean).join(" · "))}</span></span>
      ${filaAcciones(t.id, t.completada, "✔ Hecha")}
    </div>`).join("") : "<p>No hay tareas pendientes. 🎉</p>";
}

const DIAS = ["L", "M", "X", "J", "V", "S", "D"];
function pintarRecordatorios(items) {
  $("#lista-recordatorios").innerHTML = items.length ? items.map((r) => `
    <div class="fila ${r.activo ? "" : "hecho"}">
      <span><span class="titulo">⏰ ${escapar(r.hora)} — ${escapar(r.titulo)}</span>
      <span class="detalle">${r.dias.map((d) => DIAS[d]).join(" ")}${r.activo ? "" : " · pausado"}
      ${r.nota ? `· ${escapar(r.nota)}` : ""}</span></span>
      ${filaAcciones(r.id, !r.activo, "⏸ Pausar")}
    </div>`).join("") : "<p>Todavía no hay recordatorios.</p>";
}

function pintarNotas(items) {
  $("#lista-notas").innerHTML = items.length ? items.map((n) => `
    <div class="fila">
      <span><span class="titulo">${n.fijada ? "📌 " : ""}${escapar(n.titulo)}</span><br>
      <span class="detalle">${escapar(n.contenido)}</span></span>
      <span class="fila-acciones"><button type="button" data-accion="borrar" data-id="${n.id}">🗑 Borrar</button></span>
    </div>`).join("") : "<p>Todavía no hay notas.</p>";
}

function pintarContactos(contactos) {
  $("#lista-contactos").innerHTML = contactos.map((c) => `
    <article class="contacto">
      <h3>${escapar(c.nombre)}</h3>
      <p><a href="tel:${escapar(String(c.telefono).replace(/\s/g, ""))}">${escapar(c.telefono)}</a></p>
      <p>${escapar(c.nota)}</p>
    </article>`).join("");
}

/* ---------- Carga y acciones ---------- */
async function cargarTodo() {
  const [servicios, sistema, compra, tareas, recordatorios, notas, contactos] =
    await Promise.all([
      api("/api/services"), api("/api/system"), api("/api/shopping"),
      api("/api/tasks"), api("/api/reminders"), api("/api/notes"), api("/api/contacts"),
    ]);
  pintarServicios(servicios.servicios);
  pintarSistema(sistema.sistema);
  pintarCompra(compra.items);
  pintarTareas(tareas.items);
  pintarRecordatorios(recordatorios.items);
  pintarProximos(recordatorios.proximos);
  pintarNotas(notas.items);
  pintarContactos(contactos.contactos);
  $("#estado-conexion").textContent = "conectado ✓";
}

function conectarLista(selector, rutaBase, recargar) {
  $(selector).addEventListener("click", async (evento) => {
    const boton = evento.target.closest("button[data-accion]");
    if (!boton) return;
    const { accion, id } = boton.dataset;
    try {
      if (accion === "toggle") await post(`${rutaBase}/${id}/toggle`);
      if (accion === "borrar") await borrar(`${rutaBase}/${id}`);
      await recargar();
    } catch (error) { alert(error.message); }
  });
}
conectarLista("#lista-compra", "/api/shopping", cargarTodo);
conectarLista("#lista-tareas", "/api/tasks", cargarTodo);
conectarLista("#lista-recordatorios", "/api/reminders", cargarTodo);
conectarLista("#lista-notas", "/api/notes", cargarTodo);

function conectarFormulario(selector, enviar) {
  $(selector).addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const formulario = evento.target;
    try {
      await enviar(new FormData(formulario));
      formulario.reset();
      // Restablece los días marcados por defecto tras reset().
      formulario.querySelectorAll('input[name="dia"]').forEach((c) => { c.checked = true; });
      await cargarTodo();
    } catch (error) { alert(error.message); }
  });
}
conectarFormulario("#form-compra", (f) => post("/api/shopping", {
  nombre: f.get("nombre"), cantidad: f.get("cantidad"), categoria: f.get("categoria") || "General",
}));
conectarFormulario("#form-tareas", (f) => post("/api/tasks", {
  titulo: f.get("titulo"), responsable: f.get("responsable"), fecha: f.get("fecha") || null,
}));
conectarFormulario("#form-recordatorios", (f) => post("/api/reminders", {
  titulo: f.get("titulo"), hora: f.get("hora"),
  dias: f.getAll("dia").map(Number),
}));
conectarFormulario("#form-notas", (f) => post("/api/notes", {
  titulo: f.get("titulo"), contenido: f.get("contenido"),
}));

$("#btn-borrar-comprados").addEventListener("click", async () => {
  await borrar("/api/shopping/comprados");
  await cargarTodo();
});
$("#btn-chequear").addEventListener("click", async (evento) => {
  evento.target.disabled = true;
  evento.target.textContent = "Comprobando…";
  try { pintarServicios((await post("/api/services/check")).servicios); }
  finally { evento.target.disabled = false; evento.target.textContent = "Comprobar ahora"; }
});
$("#btn-refrescar").addEventListener("click", () => cargarTodo().catch(() => {}));

(async () => {
  try {
    const estado = await api("/api/auth/status");
    if (estado.auth_activada && !estado.autenticado) { mostrarLogin(); return; }
    ocultarLogin();
    await cargarTodo();
    setInterval(() => cargarTodo().catch(() => {}), 60000);
  } catch (_) {
    $("#estado-conexion").textContent = "sin conexión con el servidor";
  }
})();
