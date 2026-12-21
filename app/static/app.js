"use strict";
/* CasaPanel Homelab 0.2.0 — SPA familiar sin dependencias.
   Cada aplicación tiene su propia página con ruta hash compartible:
   #/inicio #/compra #/tareas #/recordatorios #/notas #/sistema
   #/familia #/ayuda
   Así se puede guardar en la tablet de los padres un acceso directo
   a una sola app, por ejemplo #/recordatorios o #/ayuda. */

const $ = (selector, raiz = document) => raiz.querySelector(selector);

/* ---------- Iconos SVG propios (sin imágenes externas) ---------- */
const ICONOS = {
  inicio: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  compra: '<circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2.5 3h2l2.6 12.5a2 2 0 0 0 2 1.5h8.7a2 2 0 0 0 2-1.6L21.5 7H6"/>',
  tareas: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/><path d="M8.5 17.5h7"/>',
  recordatorios: '<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
  notas: '<path d="M6 3h9l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v6h6"/><path d="M9 13h6M9 17h4"/>',
  sistema: '<path d="M4 14a8 8 0 1 1 16 0"/><path d="M12 14l4-4"/><circle cx="12" cy="14" r="1.6"/><path d="M2.5 20h19"/>',
  familia: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5"/><circle cx="17.5" cy="9" r="2.8"/><path d="M16 15.2c2.6.2 4.7 1.7 5.4 4.8"/>',
  ayuda: '<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9.3A2.6 2.6 0 1 1 12 12v1.2"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  mas: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  borrar: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  telefono: '<path d="M5 3h4l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z"/>',
  atras: '<path d="M15 5l-7 7 7 7"/>',
  sol: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/>',
  luna: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z"/>',
  reloj: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3.5 2"/>',
};
const icono = (nombre) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[nombre] || ""}</svg>`;

/* ---------- Definición de aplicaciones ---------- */
const APPS = [
  { ruta: "inicio", nombre: "Inicio", icono: "inicio",
    grad: "linear-gradient(135deg,#6366f1,#8b5cf6)",
    descripcion: "Todo lo de casa de un vistazo." },
  { ruta: "compra", nombre: "Compra", icono: "compra",
    grad: "linear-gradient(135deg,#22c55e,#059669)",
    descripcion: "La lista de la compra de toda la familia." },
  { ruta: "tareas", nombre: "Tareas", icono: "tareas",
    grad: "linear-gradient(135deg,#f59e0b,#ea580c)",
    descripcion: "Lo que hay que hacer en casa, sin olvidos." },
  { ruta: "recordatorios", nombre: "Recordatorios", icono: "recordatorios",
    grad: "linear-gradient(135deg,#ec4899,#e11d48)",
    descripcion: "Pastillas, citas y llamadas, con letra grande." },
  { ruta: "notas", nombre: "Notas", icono: "notas",
    grad: "linear-gradient(135deg,#a855f7,#7c3aed)",
    descripcion: "Notas de familia, como en la nevera." },
  { ruta: "familia", nombre: "Familia", icono: "familia",
    grad: "linear-gradient(135deg,#ef4444,#f97316)",
    descripcion: "Contactos importantes, llamar con un toque." },
  { ruta: "sistema", nombre: "Sistema", icono: "sistema",
    grad: "linear-gradient(135deg,#06b6d4,#2563eb)",
    descripcion: "Cómo va el servidor de casa por dentro." },
  { ruta: "ayuda", nombre: "Ayuda", icono: "ayuda",
    grad: "linear-gradient(135deg,#14b8a6,#0ea5e9)",
    descripcion: "Explicado fácil, paso a paso." },
];
const appPorRuta = (ruta) => APPS.find((a) => a.ruta === ruta) || APPS[0];
const NAV_MOVIL = ["inicio", "compra", "recordatorios", "familia", "ayuda"];

/* ---------- Estado ---------- */
const estado = {
  ruta: "inicio",
  cargado: false,
  datos: { compra: [], tareas: [], recordatorios: [], proximos: [], notas: [], contactos: [], sistema: null },
};

/* ---------- Modo demo (?demo=1 o window.CASAPANEL_DEMO) ----------
   Datos de ejemplo en memoria para enseñar la app a la familia sin
   servidor. Nada se guarda: al recargar, vuelve a los datos de ejemplo.
   Sin demo, todo va contra la API real y los errores se muestran tal cual. */
const DEMO = (() => {
  try {
    return new URLSearchParams(location.search).get("demo") === "1"
      || window.CASAPANEL_DEMO === true;
  } catch (_) { return false; }
})();

const demo = {
  siguienteId: 100,
  compra: [
    { id: 1, nombre: "Leche", cantidad: "2 botellas", categoria: "Lácteos", comprado: false },
    { id: 2, nombre: "Huevos", cantidad: "12", categoria: "Frescos", comprado: false },
    { id: 3, nombre: "Pan integral", cantidad: "1 barra", categoria: "Panadería", comprado: false },
    { id: 4, nombre: "Manzanas", cantidad: "1 kg", categoria: "Fruta y verdura", comprado: false },
    { id: 5, nombre: "Detergente", cantidad: "", categoria: "Limpieza", comprado: true },
  ],
  tareas: [
    { id: 1, titulo: "Regar las plantas del balcón", responsable: "Mamá", fecha: null, completada: false },
    { id: 2, titulo: "Revisar copias de seguridad del servidor", responsable: "Arturo", fecha: null, completada: false },
    { id: 3, titulo: "Ordenar el trastero", responsable: "Familia", fecha: null, completada: false },
    { id: 4, titulo: "Sacar la basura", responsable: "", fecha: null, completada: true },
  ],
  recordatorios: [
    { id: 1, titulo: "Pastilla de la mañana", hora: "09:00", dias: [0, 1, 2, 3, 4, 5, 6], nota: "Con un vaso de agua", activo: true },
    { id: 2, titulo: "Paseo de la tarde", hora: "18:30", dias: [0, 1, 2, 3, 4], nota: "Media hora, sin prisa", activo: true },
    { id: 3, titulo: "Pastilla de la noche", hora: "21:30", dias: [0, 1, 2, 3, 4, 5, 6], nota: "", activo: true },
    { id: 4, titulo: "Llamada familiar del domingo", hora: "12:00", dias: [6], nota: "", activo: true },
  ],
  notas: [
    { id: 1, titulo: "Bienvenidos a CasaPanel", contenido: "Esto es una demo con datos de ejemplo. Toca las tarjetas de colores y prueba a añadir cosas a la compra: no se guarda nada de verdad.", fijada: true },
    { id: 2, titulo: "Cumpleaños de la abuela", contenido: "El sábado que viene. Llevar la tarta de manzana.", fijada: false },
    { id: 3, titulo: "Wifi de invitados", contenido: "Preguntar a Arturo antes de darla a nadie.", fijada: false },
  ],
  contactos: [
    { nombre: "Emergencias", telefono: "112", nota: "Número general de emergencias en España" },
    { nombre: "Centro de salud (ejemplo)", telefono: "900 000 000", nota: "En la instalación real irá el teléfono de verdad" },
    { nombre: "Familiar de contacto (ejemplo)", telefono: "600 000 000", nota: "Para cualquier duda con el panel" },
  ],
};

function demoProximos() {
  const ahora = new Date();
  const salida = [];
  for (const r of demo.recordatorios) {
    if (!r.activo) continue;
    const [h, m] = r.hora.split(":").map(Number);
    for (let offset = 0; offset <= 2; offset++) {
      const candidato = new Date(ahora);
      candidato.setDate(ahora.getDate() + offset);
      candidato.setHours(h, m, 0, 0);
      const diaSemana = (candidato.getDay() + 6) % 7; /* 0 = lunes */
      if (r.dias.includes(diaSemana) && candidato > ahora
          && candidato <= new Date(ahora.getTime() + 2 * 86400000)) {
        salida.push({
          id: r.id, titulo: r.titulo, hora: r.hora, nota: r.nota,
          cuando: offset === 0 ? "hoy" : offset === 1 ? "mañana" : DIAS[diaSemana].toLowerCase(),
          fecha_hora: candidato.toISOString(),
        });
      }
    }
  }
  return salida.sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));
}

function demoSistema() {
  const onda = (base, amplitud, fase) =>
    Math.round(base + amplitud * Math.sin(Date.now() / 30000 + fase));
  return {
    cpu_porcentaje: onda(23, 12, 0), carga: [0.42, 0.38, 0.35],
    memoria: { porcentaje: 46, usada_mb: 3768, total_mb: 8192 },
    disco: { porcentaje: 58, libre_gb: 201.4, total_gb: 476.9 },
    temperatura_c: onda(47, 3, 2), uptime_texto: "12 días y 4 horas",
  };
}

async function apiDemo(ruta, opciones = {}) {
  const metodo = opciones.method || "GET";
  const cuerpo = opciones.body ? JSON.parse(opciones.body) : {};
  await new Promise((r) => setTimeout(r, 120)); /* que se note la fluidez */
  const buscar = (lista, id) => {
    const item = lista.find((i) => i.id === Number(id));
    if (!item) throw new Error("Elemento no encontrado.");
    return item;
  };
  let m;
  if (ruta === "/api/auth/status") return { ok: true, auth_activada: false, autenticado: true };
  if (ruta === "/api/login" || ruta === "/api/logout") return { ok: true };
  if (ruta === "/api/system") return { ok: true, sistema: demoSistema() };
  if (ruta === "/api/contacts") return { ok: true, contactos: demo.contactos };
  if (ruta === "/api/shopping" && metodo === "GET") return { ok: true, items: demo.compra };
  if (ruta === "/api/shopping" && metodo === "POST") {
    if (!String(cuerpo.nombre || "").trim()) throw new Error("El producto no puede estar vacío.");
    const item = { id: demo.siguienteId++, nombre: cuerpo.nombre, cantidad: cuerpo.cantidad || "",
      categoria: cuerpo.categoria || "General", comprado: false };
    demo.compra.push(item); return { ok: true, item };
  }
  if (ruta === "/api/shopping/comprados" && metodo === "DELETE") {
    const antes = demo.compra.length;
    demo.compra = demo.compra.filter((i) => !i.comprado);
    return { ok: true, borrados: antes - demo.compra.length };
  }
  if ((m = ruta.match(/^\/api\/shopping\/(\d+)\/toggle$/))) {
    const item = buscar(demo.compra, m[1]); item.comprado = !item.comprado;
    return { ok: true, item };
  }
  if ((m = ruta.match(/^\/api\/shopping\/(\d+)$/)) && metodo === "DELETE") {
    demo.compra = demo.compra.filter((i) => i.id !== Number(m[1])); return { ok: true };
  }
  if (ruta === "/api/tasks" && metodo === "GET") return { ok: true, items: demo.tareas };
  if (ruta === "/api/tasks" && metodo === "POST") {
    if (!String(cuerpo.titulo || "").trim()) throw new Error("La tarea no puede estar vacía.");
    const item = { id: demo.siguienteId++, titulo: cuerpo.titulo,
      responsable: cuerpo.responsable || "", fecha: cuerpo.fecha || null, completada: false };
    demo.tareas.push(item); return { ok: true, item };
  }
  if ((m = ruta.match(/^\/api\/tasks\/(\d+)\/toggle$/))) {
    const item = buscar(demo.tareas, m[1]); item.completada = !item.completada;
    return { ok: true, item };
  }
  if ((m = ruta.match(/^\/api\/tasks\/(\d+)$/)) && metodo === "DELETE") {
    demo.tareas = demo.tareas.filter((i) => i.id !== Number(m[1])); return { ok: true };
  }
  if (ruta === "/api/reminders" && metodo === "GET") {
    return { ok: true, items: demo.recordatorios, proximos: demoProximos() };
  }
  if (ruta === "/api/reminders" && metodo === "POST") {
    if (!String(cuerpo.titulo || "").trim() || !cuerpo.hora) throw new Error("Falta el título o la hora.");
    const item = { id: demo.siguienteId++, titulo: cuerpo.titulo, hora: cuerpo.hora,
      dias: cuerpo.dias && cuerpo.dias.length ? cuerpo.dias : [0, 1, 2, 3, 4, 5, 6],
      nota: cuerpo.nota || "", activo: true };
    demo.recordatorios.push(item);
    demo.recordatorios.sort((a, b) => a.hora.localeCompare(b.hora));
    return { ok: true, item };
  }
  if ((m = ruta.match(/^\/api\/reminders\/(\d+)\/toggle$/))) {
    const item = buscar(demo.recordatorios, m[1]); item.activo = !item.activo;
    return { ok: true, item };
  }
  if ((m = ruta.match(/^\/api\/reminders\/(\d+)$/)) && metodo === "DELETE") {
    demo.recordatorios = demo.recordatorios.filter((i) => i.id !== Number(m[1]));
    return { ok: true };
  }
  if (ruta === "/api/notes" && metodo === "GET") return { ok: true, items: demo.notas };
  if (ruta === "/api/notes" && metodo === "POST") {
    if (!String(cuerpo.titulo || "").trim()) throw new Error("La nota necesita un título.");
    const item = { id: demo.siguienteId++, titulo: cuerpo.titulo,
      contenido: cuerpo.contenido || "", fijada: Boolean(cuerpo.fijada) };
    demo.notas.unshift(item); return { ok: true, item };
  }
  if ((m = ruta.match(/^\/api\/notes\/(\d+)$/)) && metodo === "DELETE") {
    demo.notas = demo.notas.filter((i) => i.id !== Number(m[1])); return { ok: true };
  }
  throw new Error("Ruta de demo no encontrada.");
}

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = String(texto ?? "");
  return div.innerHTML;
}

/* ---------- API ---------- */
async function api(ruta, opciones = {}) {
  if (DEMO) return apiDemo(ruta, opciones);
  const respuesta = await fetch(ruta, {
    headers: { "Content-Type": "application/json" },
    ...opciones,
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (respuesta.status === 401 && ruta !== "/api/login") {
    mostrarLogin();
    throw new Error(datos.error || "PIN requerido");
  }
  if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
  return datos;
}
const post = (ruta, cuerpo = {}) => api(ruta, { method: "POST", body: JSON.stringify(cuerpo) });
const borrar = (ruta) => api(ruta, { method: "DELETE" });

async function cargarDatos() {
  const [compra, tareas, recordatorios, notas, contactos, sistema] = await Promise.all([
    api("/api/shopping"), api("/api/tasks"), api("/api/reminders"),
    api("/api/notes"), api("/api/contacts"), api("/api/system"),
  ]);
  estado.datos = {
    compra: compra.items, tareas: tareas.items,
    recordatorios: recordatorios.items, proximos: recordatorios.proximos,
    notas: notas.items, contactos: contactos.contactos, sistema: sistema.sistema,
  };
  estado.cargado = true;
  marcarConexion(true);
}
function marcarConexion(ok) {
  const punto = $("#punto-conexion");
  const texto = $("#estado-conexion");
  if (punto) punto.className = `punto ${ok ? "ok" : "mal"}`;
  if (texto) texto.textContent = ok ? "Conectado" : "Sin conexión";
}

/* ---------- Contadores (badges) ---------- */
function contador(ruta) {
  const d = estado.datos;
  if (!estado.cargado) return null;
  if (ruta === "compra") return d.compra.filter((i) => !i.comprado).length || null;
  if (ruta === "tareas") return d.tareas.filter((t) => !t.completada).length || null;
  if (ruta === "recordatorios") return d.proximos.length || null;
  if (ruta === "notas") return d.notas.length || null;
  return null;
}
const badge = (ruta, clase = "nav-badge") => {
  const n = contador(ruta);
  return n ? `<span class="${clase}" aria-label="${n} pendientes">${n}</span>` : "";
};

/* ---------- Navegación ---------- */
function pintarNavegacion() {
  $("#nav-lateral").innerHTML = APPS.map((a) => `
    <a class="nav-item ${a.ruta === estado.ruta ? "activo" : ""}" href="#/${a.ruta}"
       style="--grad:${a.grad}" ${a.ruta === estado.ruta ? 'aria-current="page"' : ""}>
      <span class="nav-icono">${icono(a.icono)}</span>
      <span class="nav-nombre">${a.nombre}</span>${badge(a.ruta)}
    </a>`).join("");
  $("#nav-movil").innerHTML = NAV_MOVIL.map((ruta) => {
    const a = appPorRuta(ruta);
    return `
    <a class="nav-movil-item ${ruta === estado.ruta ? "activo" : ""}" href="#/${ruta}"
       style="--grad:${a.grad}" ${ruta === estado.ruta ? 'aria-current="page"' : ""}>
      <span class="nav-icono">${icono(a.icono)}</span>${a.nombre}${badge(ruta)}
    </a>`;
  }).join("") + `
    <button class="nav-movil-item ${!NAV_MOVIL.includes(estado.ruta) ? "activo" : ""}" type="button"
            id="btn-mas" aria-haspopup="dialog" style="--grad:linear-gradient(135deg,#64748b,#334155)">
      <span class="nav-icono">${icono("mas")}</span>Más
    </button>`;
  $("#hoja-apps").innerHTML = APPS.map((a) => `
    <a class="hoja-app" href="#/${a.ruta}" style="--grad:${a.grad}">
      <span class="nav-icono">${icono(a.icono)}</span>${a.nombre}
    </a>`).join("");
  const btnMas = $("#btn-mas");
  if (btnMas) btnMas.addEventListener("click", abrirHoja);
}
function abrirHoja() {
  $("#hoja-mas").classList.remove("oculto");
  const cerrar = $("#hoja-mas [data-cerrar-mas].btn, #hoja-mas .btn");
  if (cerrar) cerrar.focus();
}
function cerrarHoja() { $("#hoja-mas").classList.add("oculto"); }
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-cerrar-mas]") || e.target.closest(".hoja-app")) cerrarHoja();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarHoja(); });

/* ---------- Toasts ---------- */
function toast(mensaje) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = mensaje;
  $("#toasts").appendChild(el);
  setTimeout(() => { el.classList.add("salida"); setTimeout(() => el.remove(), 320); }, 2600);
}

/* ---------- Tema y modo accesible ---------- */
function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  const btn = $("#btn-tema");
  btn.innerHTML = icono(tema === "oscuro" ? "sol" : "luna");
  btn.setAttribute("aria-pressed", String(tema === "oscuro"));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", tema === "oscuro" ? "#0c1220" : "#6366f1");
  try { localStorage.setItem("casapanel-tema", tema); } catch (_) {}
}
function aplicarAccesible(activo) {
  document.documentElement.classList.toggle("accesible", activo);
  $("#btn-accesible").setAttribute("aria-pressed", String(activo));
  try { localStorage.setItem("casapanel-accesible", activo ? "1" : "0"); } catch (_) {}
}
$("#btn-tema").addEventListener("click", () =>
  aplicarTema(document.documentElement.dataset.tema === "oscuro" ? "claro" : "oscuro"));
$("#btn-accesible").addEventListener("click", () => {
  const activo = !document.documentElement.classList.contains("accesible");
  aplicarAccesible(activo);
  toast(activo ? "Letra grande activada" : "Letra normal");
});
aplicarTema(document.documentElement.dataset.tema || "claro");
aplicarAccesible(document.documentElement.classList.contains("accesible"));

/* ---------- Login con PIN ---------- */
function mostrarLogin() {
  $("#login").classList.remove("oculto");
  $("#vista").classList.add("oculto");
  $("#pin").focus();
}
function ocultarLogin() {
  $("#login").classList.add("oculto");
  $("#vista").classList.remove("oculto");
}
$("#form-login").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  $("#login-error").textContent = "";
  try {
    await post("/api/login", { pin: $("#pin").value });
    ocultarLogin();
    await refrescar();
    toast("Bienvenido a CasaPanel");
  } catch (error) { $("#login-error").textContent = error.message; }
});

/* ---------- Piezas comunes de vista ---------- */
function hero(app, extra = "") {
  return `
  <a class="volver" href="#/inicio">${icono("atras")} Volver al inicio</a>
  <section class="hero" style="--grad:${app.grad}">
    <div class="hero-contenido">
      <span class="hero-icono">${icono(app.icono)}</span>
      <div><h1 tabindex="-1" data-titulo-vista>${app.nombre}</h1><p>${app.descripcion}</p></div>
      ${extra}
    </div>
  </section>`;
}
function vacio(app, texto) {
  return `<div class="vacio" style="--grad:${app.grad}">
    <span class="vacio-icono">${icono(app.icono)}</span><p>${texto}</p></div>`;
}
function skeletons(n = 4) {
  return `<div class="rejilla" aria-label="Cargando">${Array.from({ length: n }, () => `
    <div class="skeleton"><div class="linea corta"></div><div class="linea"></div><div class="linea media"></div></div>`).join("")}</div>`;
}
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const DIAS_CORTOS = ["L", "M", "X", "J", "V", "S", "D"];

/* ---------- Vista: Inicio ---------- */
function saludoSegunHora(hora) {
  if (hora < 7) return "Buenas noches";
  if (hora < 13) return "Buenos días";
  if (hora < 21) return "Buenas tardes";
  return "Buenas noches";
}
function vistaInicio() {
  const ahora = new Date();
  const fecha = ahora.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
  const d = estado.datos;
  const compraPendiente = d.compra.filter((i) => !i.comprado).length;
  const tareasPendientes = d.tareas.filter((t) => !t.completada).length;
  const proximo = d.proximos[0];
  return `
  <section class="saludo">
    <p class="fecha">${escapar(fecha)}</p>
    <h1 tabindex="-1" data-titulo-vista>${saludoSegunHora(ahora.getHours())} 👋</h1>
    <p class="reloj" data-reloj aria-label="Hora actual">${ahora.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</p>
    <div class="chips">
      <a class="chip" href="#/compra">🛒 Compra: <strong>${compraPendiente} por comprar</strong></a>
      <a class="chip" href="#/tareas">✅ Tareas: <strong>${tareasPendientes} pendientes</strong></a>
      <a class="chip" href="#/recordatorios">⏰ ${proximo
        ? `Próximo: <strong>${escapar(proximo.titulo)} · ${escapar(proximo.cuando)} ${escapar(proximo.hora)}</strong>`
        : "Sin recordatorios hoy ni mañana"}</a>
    </div>
  </section>
  <section class="rejilla-apps" aria-label="Aplicaciones de casa">
    ${APPS.filter((a) => a.ruta !== "inicio").map((a) => `
      <a class="tarjeta-app" href="#/${a.ruta}" style="--grad:${a.grad}">
        ${badge(a.ruta, "app-badge")}
        <span class="app-icono">${icono(a.icono)}</span>
        <h2>${a.nombre}</h2><p>${a.descripcion}</p>
      </a>`).join("")}
  </section>`;
}

/* ---------- Vista: Compra ---------- */
function vistaCompra() {
  const app = appPorRuta("compra");
  const items = estado.datos.compra;
  const pendientes = items.filter((i) => !i.comprado);
  const comprados = items.filter((i) => i.comprado);
  const grupos = {};
  for (const item of pendientes) (grupos[item.categoria || "General"] ||= []).push(item);
  const fila = (i) => `
    <div class="fila ${i.comprado ? "hecho" : ""}" style="--grad:${app.grad}">
      <button class="casilla" type="button" data-accion="toggle-compra" data-id="${i.id}"
        aria-pressed="${i.comprado}" aria-label="${i.comprado ? "Desmarcar" : "Marcar comprado"}: ${escapar(i.nombre)}">${icono("check")}</button>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(i.nombre)}</div>
        ${i.cantidad ? `<div class="fila-detalle"><span class="etiqueta">${escapar(i.cantidad)}</span></div>` : ""}
      </div>
      <button class="btn-borrar" type="button" data-accion="borrar-compra" data-id="${i.id}" aria-label="Borrar ${escapar(i.nombre)}">${icono("borrar")}</button>
    </div>`;
  return `${hero(app)}
  <form id="form-compra" class="form-tarjeta" style="--grad:${app.grad}">
    <div class="form-fila">
      <div class="campo"><label for="compra-nombre">¿Qué falta?</label>
        <input id="compra-nombre" name="nombre" placeholder="Por ejemplo: leche" required maxlength="120" autocomplete="off"></div>
      <div class="campo pequeno"><label for="compra-cantidad">Cantidad</label>
        <input id="compra-cantidad" name="cantidad" placeholder="2 botellas" maxlength="60"></div>
      <div class="campo pequeno"><label for="compra-categoria">Categoría</label>
        <input id="compra-categoria" name="categoria" placeholder="General" maxlength="60" list="categorias">
        <datalist id="categorias"><option value="Fruta y verdura"><option value="Lácteos"><option value="Panadería"><option value="Carne y pescado"><option value="Despensa"><option value="Limpieza"><option value="General"></datalist></div>
      <button type="submit" class="btn primario enorme">Añadir</button>
    </div>
  </form>
  ${items.length === 0 ? vacio(app, "La lista está vacía. Añade arriba lo primero que falte en casa.") : ""}
  ${Object.entries(grupos).map(([categoria, lista]) => `
    <section class="grupo-categoria"><h2>${escapar(categoria)}</h2>${lista.map(fila).join("")}</section>`).join("")}
  ${comprados.length ? `
    <section class="grupo-categoria"><h2>Ya en el carro (${comprados.length})</h2>${comprados.map(fila).join("")}
      <div class="barra-acciones">
        <button class="btn suave" type="button" data-accion="borrar-comprados">Borrar los comprados</button>
      </div>
    </section>` : ""}`;
}

/* ---------- Vista: Tareas ---------- */
function vistaTareas() {
  const app = appPorRuta("tareas");
  const items = [...estado.datos.tareas].sort((a, b) => a.completada - b.completada);
  const fila = (t) => `
    <div class="fila ${t.completada ? "hecho" : ""}" style="--grad:${app.grad}">
      <button class="casilla" type="button" data-accion="toggle-tarea" data-id="${t.id}"
        aria-pressed="${t.completada}" aria-label="${t.completada ? "Desmarcar" : "Marcar hecha"}: ${escapar(t.titulo)}">${icono("check")}</button>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(t.titulo)}</div>
        <div class="fila-detalle">
          ${t.responsable ? `<span class="etiqueta">👤 ${escapar(t.responsable)}</span>` : ""}
          ${t.fecha ? `<span class="etiqueta">📅 ${escapar(t.fecha)}</span>` : ""}
          ${t.completada ? `<span class="etiqueta">Hecha 🎉</span>` : ""}
        </div>
      </div>
      <button class="btn-borrar" type="button" data-accion="borrar-tarea" data-id="${t.id}" aria-label="Borrar ${escapar(t.titulo)}">${icono("borrar")}</button>
    </div>`;
  return `${hero(app)}
  <form id="form-tareas" class="form-tarjeta" style="--grad:${app.grad}">
    <div class="form-fila">
      <div class="campo"><label for="tarea-titulo">Nueva tarea</label>
        <input id="tarea-titulo" name="titulo" placeholder="Por ejemplo: regar las plantas" required maxlength="160"></div>
      <div class="campo pequeno"><label for="tarea-responsable">¿Quién?</label>
        <input id="tarea-responsable" name="responsable" placeholder="Familia" maxlength="80"></div>
      <div class="campo pequeno"><label for="tarea-fecha">Fecha</label>
        <input id="tarea-fecha" name="fecha" type="date"></div>
      <button type="submit" class="btn primario enorme">Añadir</button>
    </div>
  </form>
  ${items.length ? items.map(fila).join("") : vacio(app, "No hay tareas. ¡Casa en orden! 🎉")}`;
}

/* ---------- Vista: Recordatorios (pensada para padres) ---------- */
function vistaRecordatorios() {
  const app = appPorRuta("recordatorios");
  const { recordatorios, proximos } = estado.datos;
  const proximo = proximos[0];
  const porCuando = { hoy: proximos.filter((r) => r.cuando === "hoy"), mañana: proximos.filter((r) => r.cuando === "mañana") };
  const momento = (r) => `
    <div class="momento"><div class="momento-tarjeta">
      <span class="hora">${escapar(r.hora)}</span>
      <div><h3>${escapar(r.titulo)}</h3>
      ${r.nota ? `<p>${escapar(r.nota)}</p>` : ""}</div>
    </div></div>`;
  const fila = (r) => `
    <div class="fila recordatorio-fila ${r.activo ? "" : "hecho"}" style="--grad:${app.grad}">
      <span class="hora">${escapar(r.hora)}</span>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(r.titulo)}</div>
        <div class="fila-detalle">
          <span class="etiqueta">${r.dias.length === 7 ? "Todos los días" : r.dias.map((d) => DIAS[d]).join(", ")}</span>
          ${r.activo ? "" : `<span class="etiqueta">En pausa</span>`}
          ${r.nota ? `<span>${escapar(r.nota)}</span>` : ""}
        </div>
      </div>
      <button class="btn suave" type="button" data-accion="toggle-recordatorio" data-id="${r.id}">
        ${r.activo ? "⏸ Pausar" : "▶ Activar"}</button>
      <button class="btn-borrar" type="button" data-accion="borrar-recordatorio" data-id="${r.id}" aria-label="Borrar ${escapar(r.titulo)}">${icono("borrar")}</button>
    </div>`;
  return `${hero(app)}
  ${proximo ? `
  <section class="proximo-destacado" aria-label="Próximo recordatorio">
    <span class="hora-grande">${escapar(proximo.hora)}</span>
    <div><p style="margin:0;font-weight:750;text-transform:uppercase;letter-spacing:.05em">Lo siguiente · ${escapar(proximo.cuando)}</p>
    <h2>${escapar(proximo.titulo)}</h2>
    ${proximo.nota ? `<p>${escapar(proximo.nota)}</p>` : ""}</div>
  </section>` : ""}
  ${porCuando.hoy.length ? `<h2 class="seccion-titulo">Hoy</h2><div class="linea-tiempo">${porCuando.hoy.map(momento).join("")}</div>` : ""}
  ${porCuando["mañana"].length ? `<h2 class="seccion-titulo">Mañana</h2><div class="linea-tiempo">${porCuando["mañana"].map(momento).join("")}</div>` : ""}
  ${!proximos.length ? vacio(app, "No hay recordatorios para hoy ni mañana. Día tranquilo. 🎉") : ""}
  <h2 class="seccion-titulo">Todos los recordatorios</h2>
  ${recordatorios.length ? recordatorios.map(fila).join("") : ""}
  <form id="form-recordatorios" class="form-tarjeta" style="--grad:${app.grad};margin-top:1.4rem">
    <h2 style="margin-top:0">Añadir un recordatorio</h2>
    <div class="form-fila">
      <div class="campo"><label for="rec-titulo">¿Qué hay que recordar?</label>
        <input id="rec-titulo" name="titulo" placeholder="Por ejemplo: pastilla de la mañana" required maxlength="160"></div>
      <div class="campo pequeno"><label for="rec-hora">Hora</label>
        <input id="rec-hora" name="hora" type="time" required></div>
      <div class="campo"><label for="rec-nota">Nota (opcional)</label>
        <input id="rec-nota" name="nota" placeholder="Con un vaso de agua" maxlength="200"></div>
    </div>
    <fieldset class="dias" style="margin:.9rem 0">
      <legend>¿Qué días?</legend>
      ${DIAS_CORTOS.map((d, i) => `<label><input type="checkbox" name="dia" value="${i}" checked> ${DIAS[i]}</label>`).join("")}
    </fieldset>
    <button type="submit" class="btn primario enorme">Guardar recordatorio</button>
  </form>`;
}

/* ---------- Vista: Notas ---------- */
function vistaNotas() {
  const app = appPorRuta("notas");
  const colores = ["amarilla", "rosa", "verde", "azul", "lila"];
  const notas = estado.datos.notas;
  return `${hero(app)}
  <form id="form-notas" class="form-tarjeta" style="--grad:${app.grad}">
    <div class="form-fila">
      <div class="campo"><label for="nota-titulo">Título</label>
        <input id="nota-titulo" name="titulo" placeholder="Por ejemplo: cumpleaños de la abuela" required maxlength="160"></div>
    </div>
    <div style="margin-top:.7rem"><label for="nota-contenido">Nota</label>
      <textarea id="nota-contenido" name="contenido" rows="3" maxlength="4000" placeholder="Escribe aquí lo que quieras recordar…"></textarea></div>
    <label style="display:inline-flex;gap:.5rem;align-items:center;margin:.8rem 1rem .8rem 0;min-height:48px;cursor:pointer">
      <input type="checkbox" name="fijada" style="width:24px;height:24px;min-height:24px;accent-color:#a855f7"> Fijar arriba 📌</label>
    <button type="submit" class="btn primario enorme">Pegar nota</button>
  </form>
  ${notas.length ? `<div class="rejilla-notas">${notas.map((n, i) => `
    <article class="nota ${colores[i % colores.length]}">
      <h2>${n.fijada ? "📌 " : ""}${escapar(n.titulo)}</h2>
      <p>${escapar(n.contenido)}</p>
      <button class="btn-borrar" type="button" data-accion="borrar-nota" data-id="${n.id}" aria-label="Quitar la nota ${escapar(n.titulo)}">${icono("borrar")}</button>
    </article>`).join("")}</div>`
    : vacio(app, "La nevera está vacía. Pega la primera nota arriba.")}`;
}

/* ---------- Vista: Sistema (secundaria) ---------- */
function medidor(titulo, porcentaje, detalle, color, grad) {
  const p = porcentaje == null ? null : Math.max(0, Math.min(100, porcentaje));
  return `<article class="tarjeta medidor">
    <div class="anillo" style="--p:${p ?? 0};--color:${color}" role="img"
         aria-label="${titulo}: ${p == null ? "sin datos" : p + " por ciento"}">
      <div class="anillo-centro"><strong>${p == null ? "—" : `${p}%`}</strong><small>${titulo}</small></div>
    </div>
    <h2>${titulo}</h2><p>${detalle}</p>
    <div class="barra" aria-hidden="true"><span style="width:${p ?? 0}%;--grad:${grad}"></span></div>
  </article>`;
}
function vistaSistema() {
  const app = appPorRuta("sistema");
  const s = estado.datos.sistema;
  if (!s) return `${hero(app)}${skeletons(3)}`;
  const gb = (mb) => (mb == null ? "—" : `${(mb / 1024).toFixed(1)} GB`);
  return `${hero(app, `<button class="btn" type="button" data-accion="refrescar">↻ Actualizar</button>`)}
  <div class="rejilla-medidores">
    ${medidor("Procesador", s.cpu_porcentaje,
      s.carga ? `Carga media: ${s.carga.join(" · ")}` : "Uso del procesador",
      "#06b6d4", "linear-gradient(90deg,#06b6d4,#2563eb)")}
    ${medidor("Memoria", s.memoria.porcentaje,
      `${gb(s.memoria.usada_mb)} usados de ${gb(s.memoria.total_mb)}`,
      "#8b5cf6", "linear-gradient(90deg,#8b5cf6,#ec4899)")}
    ${medidor("Disco", s.disco.porcentaje,
      `${s.disco.libre_gb ?? "—"} GB libres de ${s.disco.total_gb ?? "—"} GB`,
      "#f59e0b", "linear-gradient(90deg,#f59e0b,#ea580c)")}
    <article class="tarjeta medidor">
      <div class="anillo" style="--p:100;--color:#22c55e"><div class="anillo-centro">
        <strong>${s.temperatura_c == null ? "—" : `${s.temperatura_c}°`}</strong><small>Temperatura</small></div></div>
      <h2>Temperatura</h2>
      <p>${s.temperatura_c == null ? "Este equipo no la muestra" : "Del procesador del servidor"}</p>
    </article>
    <article class="tarjeta medidor">
      <p class="dato-grande" style="margin:.6rem 0">${escapar(s.uptime_texto)}</p>
      <h2>Encendido sin parar</h2><p>Tiempo que lleva funcionando el servidor</p>
    </article>
  </div>
  <p style="color:var(--texto-suave);margin-top:1.4rem">Esta página es solo informativa. Para ver y abrir los servicios del servidor, usa tu panel de Homarr.</p>`;
}

/* ---------- Vista: Familia ---------- */
function vistaFamilia() {
  const app = appPorRuta("familia");
  const contactos = estado.datos.contactos;
  return `${hero(app)}
  ${contactos.length ? `<div class="rejilla">${contactos.map((c) => `
    <article class="tarjeta contacto" style="--grad:${app.grad}">
      <span class="contacto-avatar">${icono("familia")}</span>
      <h2>${escapar(c.nombre)}</h2>
      <p class="telefono">${escapar(c.telefono)}</p>
      ${c.nota ? `<p class="nota-contacto">${escapar(c.nota)}</p>` : `<p class="nota-contacto"></p>`}
      <a class="btn-llamar" href="tel:${escapar(String(c.telefono).replace(/[^+\d]/g, ""))}">
        ${icono("telefono")} Llamar ahora</a>
    </article>`).join("")}</div>`
    : vacio(app, "Todavía no hay contactos. Añádelos en la configuración del servidor.")}`;
}

/* ---------- Vista: Ayuda para padres ---------- */
function vistaAyuda() {
  const app = appPorRuta("ayuda");
  const explicaciones = {
    compra: "Aquí está la lista de la compra. Cuando compres algo, toca el cuadrado grande y quedará marcado.",
    tareas: "Las cosas que hay que hacer en casa. Cuando termines una, toca su cuadrado grande.",
    recordatorios: "Te dice qué toca hoy y mañana, con la hora en grande: pastillas, citas y llamadas.",
    notas: "Notas de la familia, como las de la nevera, pero en la pantalla.",
    familia: "Los teléfonos importantes. Toca el botón verde «Llamar ahora» y llamará solo.",
    sistema: "Información del servidor de casa. No hace falta tocar nada aquí.",
  };
  return `${hero(app)}
  <div class="ayuda">
    <section class="pasos" aria-label="Cómo se usa CasaPanel">
      <article class="tarjeta paso"><span class="paso-numero">1</span><div>
        <h2>Elige una tarjeta</h2>
        <p>En la pantalla de inicio hay tarjetas de colores. Cada una es una cosa: la compra, los recordatorios… Toca la que quieras abrir.</p></div></article>
      <article class="tarjeta paso"><span class="paso-numero">2</span><div>
        <h2>Toca los botones grandes</h2>
        <p>Todo se hace tocando botones grandes. Si marcas algo sin querer, vuelve a tocarlo y se desmarca. No se rompe nada.</p></div></article>
      <article class="tarjeta paso"><span class="paso-numero">3</span><div>
        <h2>Para volver, «Inicio»</h2>
        <p>Abajo del todo (o a la izquierda) está el botón <strong>Inicio</strong> con una casita. Desde ahí llegas a todo.</p></div></article>
      <article class="tarjeta paso"><span class="paso-numero">4</span><div>
        <h2>Letra más grande</h2>
        <p>Arriba a la derecha hay un botón que pone <strong>Aa</strong>. Tócalo y todo se verá más grande. Se queda guardado.</p></div></article>
    </section>

    <h2 class="seccion-titulo">¿Qué es cada tarjeta?</h2>
    <div class="rejilla">
      ${APPS.filter((a) => explicaciones[a.ruta]).map((a) => `
        <a class="tarjeta ayuda-app" href="#/${a.ruta}" style="--grad:${a.grad}">
          <span class="nav-icono">${icono(a.icono)}</span>
          <span><h2>${a.nombre}</h2><p>${explicaciones[a.ruta]}</p></span>
        </a>`).join("")}
    </div>

    <h2 class="seccion-titulo">Si algo no funciona</h2>
    <article class="tarjeta">
      <p style="margin-top:0"><strong>No pasa nada, no has roto nada.</strong> Prueba esto, en orden:</p>
      <ol>
        <li>Espera un minuto y vuelve a tocar la tarjeta.</li>
        <li>Cierra la aplicación y ábrela otra vez.</li>
        <li>Comprueba que el wifi de casa funciona (por ejemplo, abriendo una página cualquiera).</li>
        <li>Si sigue sin ir, llama a quien lleva el servidor de casa: en <a href="#/familia">Familia</a> están los teléfonos.</li>
      </ol>
      <a class="btn primario enorme ancho" href="#/inicio" style="--grad:${app.grad}">🏠 Ir al inicio</a>
    </article>
  </div>`;
}

const VISTAS = {
  inicio: vistaInicio, compra: vistaCompra, tareas: vistaTareas,
  recordatorios: vistaRecordatorios, notas: vistaNotas,
  sistema: vistaSistema, familia: vistaFamilia, ayuda: vistaAyuda,
};

/* ---------- Enrutado por hash (#/compra, #/recordatorios…) ---------- */
function rutaDesdeHash() {
  const ruta = location.hash.replace(/^#\/?/, "").split(/[/?]/)[0];
  return VISTAS[ruta] ? ruta : "inicio";
}
function pintarVista({ enfocar = false } = {}) {
  const vista = $("#vista");
  vista.innerHTML = estado.cargado ? VISTAS[estado.ruta]() : skeletons();
  vista.classList.remove("vista-entra");
  void vista.offsetWidth; /* reinicia la animación de entrada */
  vista.classList.add("vista-entra");
  document.title = `${appPorRuta(estado.ruta).nombre} · CasaPanel Homelab`;
  pintarNavegacion();
  if (enfocar) {
    const titulo = $("[data-titulo-vista]", vista);
    if (titulo) titulo.focus({ preventScroll: true });
  }
}
window.addEventListener("hashchange", () => {
  estado.ruta = rutaDesdeHash();
  cerrarHoja();
  window.scrollTo({ top: 0 });
  pintarVista({ enfocar: true });
});

async function refrescar() {
  try {
    await cargarDatos();
    pintarVista();
  } catch (error) {
    marcarConexion(false);
    if (!estado.cargado && $("#login").classList.contains("oculto")) {
      $("#vista").innerHTML = `<div class="vacio"><p>😕 No se ha podido conectar con el servidor de casa.</p>
        <p>Comprueba el wifi y pulsa «Actualizar» arriba a la derecha.</p></div>`;
    }
    throw error;
  }
}
$("#btn-refrescar").addEventListener("click", async (evento) => {
  const btn = evento.currentTarget;
  btn.disabled = true;
  try { await refrescar(); toast("Datos actualizados"); }
  catch (_) { toast("Sin conexión con el servidor"); }
  finally { btn.disabled = false; }
});

/* ---------- Acciones (delegación de clics) ---------- */
const ACCIONES = {
  "toggle-compra": async (id) => { await post(`/api/shopping/${id}/toggle`); },
  "borrar-compra": async (id) => { await borrar(`/api/shopping/${id}`); toast("Producto borrado"); },
  "borrar-comprados": async () => {
    const r = await borrar("/api/shopping/comprados");
    toast(r.borrados ? `Borrados ${r.borrados} productos comprados` : "No había nada comprado");
  },
  "toggle-tarea": async (id) => { await post(`/api/tasks/${id}/toggle`); },
  "borrar-tarea": async (id) => { await borrar(`/api/tasks/${id}`); toast("Tarea borrada"); },
  "toggle-recordatorio": async (id) => {
    const r = await post(`/api/reminders/${id}/toggle`);
    toast(r.item.activo ? "Recordatorio activado" : "Recordatorio en pausa");
  },
  "borrar-recordatorio": async (id) => { await borrar(`/api/reminders/${id}`); toast("Recordatorio borrado"); },
  "borrar-nota": async (id) => { await borrar(`/api/notes/${id}`); toast("Nota quitada"); },
  "refrescar": async () => { toast("Datos actualizados"); },
};
$("#vista").addEventListener("click", async (evento) => {
  const boton = evento.target.closest("button[data-accion]");
  if (!boton) return;
  const accion = ACCIONES[boton.dataset.accion];
  if (!accion) return;
  boton.disabled = true;
  try {
    await accion(boton.dataset.id);
    await cargarDatos();
    pintarVista();
  } catch (error) {
    toast(error.message);
    boton.disabled = false;
  }
});

/* ---------- Formularios ---------- */
const FORMULARIOS = {
  "form-compra": async (f) => {
    await post("/api/shopping", {
      nombre: f.get("nombre"), cantidad: f.get("cantidad"),
      categoria: f.get("categoria") || "General",
    });
    toast("Añadido a la compra 🛒");
  },
  "form-tareas": async (f) => {
    await post("/api/tasks", {
      titulo: f.get("titulo"), responsable: f.get("responsable"),
      fecha: f.get("fecha") || null,
    });
    toast("Tarea añadida ✅");
  },
  "form-recordatorios": async (f) => {
    await post("/api/reminders", {
      titulo: f.get("titulo"), hora: f.get("hora"), nota: f.get("nota"),
      dias: f.getAll("dia").map(Number),
    });
    toast("Recordatorio guardado ⏰");
  },
  "form-notas": async (f) => {
    await post("/api/notes", {
      titulo: f.get("titulo"), contenido: f.get("contenido"),
      fijada: f.get("fijada") === "on",
    });
    toast("Nota pegada 📝");
  },
};
$("#vista").addEventListener("submit", async (evento) => {
  const enviar = FORMULARIOS[evento.target.id];
  if (!enviar) return;
  evento.preventDefault();
  const boton = evento.target.querySelector('button[type="submit"]');
  if (boton) boton.disabled = true;
  try {
    await enviar(new FormData(evento.target));
    await cargarDatos();
    pintarVista();
    const primero = $("#vista form input");
    if (primero) primero.focus();
  } catch (error) {
    toast(error.message);
    if (boton) boton.disabled = false;
  }
});

/* ---------- Reloj en vivo y refresco automático ---------- */
setInterval(() => {
  const reloj = $("[data-reloj]");
  if (reloj) {
    reloj.textContent = new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  }
}, 10000);
setInterval(() => {
  /* No interrumpir a quien está escribiendo en un formulario. */
  const activo = document.activeElement;
  if (activo && ["INPUT", "TEXTAREA", "SELECT"].includes(activo.tagName)) return;
  if (!$("#login").classList.contains("oculto")) return;
  refrescar().catch(() => {});
}, 60000);

/* ---------- PWA: service worker (solo cachea el shell, nunca la API) ---------- */
if (!DEMO && "serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

/* ---------- Arranque ---------- */
(async () => {
  estado.ruta = rutaDesdeHash();
  if (DEMO) $("#banner-demo").classList.remove("oculto");
  pintarVista();
  try {
    const auth = await api("/api/auth/status");
    if (auth.auth_activada && !auth.autenticado) { mostrarLogin(); return; }
    ocultarLogin();
    await refrescar();
  } catch (_) {
    marcarConexion(false);
  }
})();
