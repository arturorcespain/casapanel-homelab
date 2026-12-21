"use strict";
/* CasaPanel Homelab 0.4.0 — SPA familiar sin dependencias.
   Cuentas por persona con foto, saludo según quién entra, «creado por»
   en cada tarjeta y actividad de la familia, como una red social de casa.
   Cada aplicación tiene su propia página con ruta hash compartible:
   #/inicio #/compra #/tareas #/recordatorios #/notas #/familia #/ayuda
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
  editar: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/><path d="m14.5 5.5 3 3"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>',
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
  { ruta: "inicio", color: "#6366f1", nombre: "Inicio", icono: "inicio",
    grad: "linear-gradient(135deg,#6366f1,#8b5cf6)",
    descripcion: "Todo lo de casa de un vistazo." },
  { ruta: "compra", color: "#22c55e", nombre: "Compra", icono: "compra",
    grad: "linear-gradient(135deg,#22c55e,#059669)",
    descripcion: "La lista de la compra de toda la familia." },
  { ruta: "tareas", color: "#f59e0b", nombre: "Tareas", icono: "tareas",
    grad: "linear-gradient(135deg,#f59e0b,#ea580c)",
    descripcion: "Lo que hay que hacer en casa, sin olvidos." },
  { ruta: "recordatorios", color: "#ec4899", nombre: "Recordatorios", icono: "recordatorios",
    grad: "linear-gradient(135deg,#ec4899,#e11d48)",
    descripcion: "Pastillas, citas y llamadas, con letra grande." },
  { ruta: "notas", color: "#a855f7", nombre: "Notas", icono: "notas",
    grad: "linear-gradient(135deg,#a855f7,#7c3aed)",
    descripcion: "Notas de familia, como en la nevera." },
  { ruta: "familia", color: "#ef4444", nombre: "Familia", icono: "familia",
    grad: "linear-gradient(135deg,#ef4444,#f97316)",
    descripcion: "Contactos importantes, llamar con un toque." },
  { ruta: "ayuda", color: "#14b8a6", nombre: "Ayuda", icono: "ayuda",
    grad: "linear-gradient(135deg,#14b8a6,#0ea5e9)",
    descripcion: "Explicado fácil, paso a paso." },
];
const appPorRuta = (ruta) => APPS.find((a) => a.ruta === ruta) || APPS[0];
const NAV_MOVIL = ["inicio", "compra", "recordatorios", "familia", "ayuda"];
/* Secciones que crea la persona administradora desde «Administrar»:
   aparecen para toda la familia sin tocar código. */
const PLANTILLAS = {
  lista: "Lista con casillas (como la compra o las tareas)",
  notas: "Notas y tarjetas (como las notas de la nevera)",
  recordatorios: "Recordatorios con hora",
  contactos: "Contactos con botón de llamar",
};
function gradDe(color) {
  return `linear-gradient(135deg, ${color || "#6366f1"}, ${color || "#6366f1"})`;
}
function appsVisibles() {
  const base = estado.secciones.length
    ? estado.secciones.filter((s) => s.visible).map((s) => {
        const sistema = APPS.find((a) => a.ruta === s.slug);
        return {
          ruta: s.slug,
          nombre: s.nombre,
          icono: sistema ? sistema.icono : null,
          emoji: s.icono,
          grad: sistema && s.color === sistema.color ? sistema.grad : gradDe(s.color),
          descripcion: sistema ? sistema.descripcion : PLANTILLAS[s.plantilla] || "",
          plantilla: s.plantilla,
          esSistema: s.es_sistema,
        };
      })
    : APPS;
  if (estado.usuario && estado.usuario.rol === "admin") {
    base.push({
      ruta: "administrar", nombre: "Administrar", icono: null, emoji: "🛠️",
      grad: gradDe("#334155"),
      descripcion: "Personas, secciones nuevas y actualizaciones. Solo para ti.",
      plantilla: "sistema", esSistema: true,
    });
  }
  return base;
}
const iconoApp = (a) => a.icono ? icono(a.icono) : `<span class="emoji-icono" aria-hidden="true">${escapar(a.emoji || "🏠")}</span>`;

/* ---------- Estado ---------- */
const estado = {
  ruta: "inicio",
  cargado: false,
  usuario: null,      /* quién ha entrado: saludo, foto y atribuciones */
  secciones: [],      /* secciones de serie + personalizadas */
  itemsSeccion: {},   /* elementos de cada sección personalizada */
  version: "",
  usuarios: [],       /* personas de la casa (Familia / Mi perfil) */
  actividad: [],      /* últimos movimientos de la familia */
  datos: { compra: [], tareas: [], recordatorios: [], proximos: [], notas: [], contactos: [] },
  editando: null, /* { tipo, id } del elemento en edición, o null */
  busqueda: { compra: "", notas: "" },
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
  /* Usuarios de ejemplo: en la demo puedes cambiar de persona y ver cómo
     cambia el saludo y quién ha creado cada cosa. Sin contraseñas reales. */
  usuarios: [
    { id: 1, nombre: "Arturo", usuario: "arturo", rol: "admin", color: "#6366f1", tiene_foto: false, foto_url: null },
    { id: 2, nombre: "Mamá", usuario: "mama", rol: "familia", color: "#ec4899", tiene_foto: false, foto_url: null },
    { id: 3, nombre: "Papá", usuario: "papa", rol: "familia", color: "#22c55e", tiene_foto: false, foto_url: null },
  ],
  usuarioActual: 1,
  secciones: [
    { id: 1, slug: "inicio", nombre: "Inicio", icono: "🏠", color: "#6366f1", plantilla: "sistema", visible: true, orden: 0, es_sistema: true },
    { id: 2, slug: "compra", nombre: "Compra", icono: "🛒", color: "#22c55e", plantilla: "sistema", visible: true, orden: 1, es_sistema: true },
    { id: 3, slug: "tareas", nombre: "Tareas", icono: "✅", color: "#f59e0b", plantilla: "sistema", visible: true, orden: 2, es_sistema: true },
    { id: 4, slug: "recordatorios", nombre: "Recordatorios", icono: "⏰", color: "#ec4899", plantilla: "sistema", visible: true, orden: 3, es_sistema: true },
    { id: 5, slug: "notas", nombre: "Notas", icono: "📝", color: "#a855f7", plantilla: "sistema", visible: true, orden: 4, es_sistema: true },
    { id: 6, slug: "familia", nombre: "Familia", icono: "👨‍👩‍👦", color: "#ef4444", plantilla: "sistema", visible: true, orden: 5, es_sistema: true },
    { id: 7, slug: "ayuda", nombre: "Ayuda", icono: "❓", color: "#14b8a6", plantilla: "sistema", visible: true, orden: 6, es_sistema: true },
    { id: 8, slug: "mascotas", nombre: "Mascotas", icono: "🐶", color: "#22c55e", plantilla: "lista", visible: true, orden: 7, es_sistema: false, creado_por: 1 },
  ],
  itemsSeccion: {
    mascotas: [
      { id: 1, creado_por: 2, titulo: "Comprar pienso", detalle: "El de siempre", hecho: false },
      { id: 2, creado_por: 3, hecho_por: 1, titulo: "Paseo de la mañana", detalle: "", hecho: true },
    ],
  },
  actividad: [
    { id: 3, usuario_id: 2, accion: "crear", tipo: "shopping", texto: "añadió «Leche» a la compra", creado_en: new Date(Date.now() - 36e5).toISOString() },
    { id: 2, usuario_id: 1, accion: "crear", tipo: "tasks", texto: "creó la tarea «Comprar pilas para el mando»", creado_en: new Date(Date.now() - 72e5).toISOString() },
    { id: 1, usuario_id: 3, accion: "hecho", tipo: "reminders", texto: "marcó hecho «Paseo de la tarde»", creado_en: new Date(Date.now() - 864e5).toISOString() },
  ],
  compra: [
    { id: 1, creado_por: 2, nombre: "Leche", cantidad: "2 botellas", categoria: "Lácteos", comprado: false },
    { id: 2, creado_por: 2, nombre: "Huevos", cantidad: "12", categoria: "Frescos", comprado: false },
    { id: 3, creado_por: 1, nombre: "Pan integral", cantidad: "1 barra", categoria: "Panadería", comprado: false },
    { id: 4, creado_por: 3, nombre: "Manzanas", cantidad: "1 kg", categoria: "Fruta y verdura", comprado: false },
    { id: 5, creado_por: 1, hecho_por: 3, nombre: "Detergente", cantidad: "", categoria: "Limpieza", comprado: true },
  ],
  tareas: [
    { id: 1, creado_por: 2, titulo: "Regar las plantas del balcón", responsable: "Mamá", fecha: null, completada: false },
    { id: 2, creado_por: 1, titulo: "Comprar pilas para el mando", responsable: "Arturo", fecha: null, completada: false },
    { id: 3, creado_por: 3, titulo: "Ordenar el trastero", responsable: "Familia", fecha: null, completada: false },
    { id: 4, creado_por: 2, hecho_por: 1, titulo: "Sacar la basura", responsable: "", fecha: null, completada: true },
  ],
  recordatorios: [
    { id: 1, creado_por: 1, titulo: "Pastilla de la mañana", hora: "09:00", dias: [0, 1, 2, 3, 4, 5, 6], nota: "Con un vaso de agua", activo: true, ultimo_hecho: null, hecho_hoy: false },
    { id: 2, creado_por: 3, titulo: "Paseo de la tarde", hora: "18:30", dias: [0, 1, 2, 3, 4], nota: "Media hora, sin prisa", activo: true, ultimo_hecho: null, hecho_hoy: false },
    { id: 3, creado_por: 1, titulo: "Pastilla de la noche", hora: "21:30", dias: [0, 1, 2, 3, 4, 5, 6], nota: "", activo: true, ultimo_hecho: null, hecho_hoy: false },
    { id: 4, creado_por: 2, titulo: "Llamada familiar del domingo", hora: "12:00", dias: [6], nota: "", activo: true, ultimo_hecho: null, hecho_hoy: false },
  ],
  notas: [
    { id: 1, creado_por: 1, titulo: "Bienvenidos a CasaPanel", contenido: "Esto es una demo con datos de ejemplo. Toca las tarjetas de colores y prueba a añadir cosas a la compra: no se guarda nada de verdad.", fijada: true },
    { id: 2, creado_por: 2, titulo: "Cumpleaños de la abuela", contenido: "El sábado que viene. Llevar la tarta de manzana.", fijada: false },
    { id: 3, creado_por: 1, titulo: "Wifi de invitados", contenido: "Preguntar a Arturo antes de darla a nadie.", fijada: false },
  ],
  contactos: [
    { id: 1, creado_por: null, nombre: "Emergencias", telefono: "112", nota: "Número general de emergencias en España" },
    { id: 2, creado_por: 1, nombre: "Centro de salud (ejemplo)", telefono: "900 000 000", nota: "En la instalación real irá el teléfono de verdad" },
    { id: 3, creado_por: 2, nombre: "Familiar de contacto (ejemplo)", telefono: "600 000 000", nota: "Para cualquier duda con el panel" },
  ],
};

function demoProximos() {
  const ahora = new Date();
  const salida = [];
  for (const r of demo.recordatorios) {
    if (!r.activo) continue;
    const hoyIso = ahora.toISOString().slice(0, 10);
    const [h, m] = r.hora.split(":").map(Number);
    for (let offset = 0; offset <= 2; offset++) {
      if (offset === 0 && r.ultimo_hecho === hoyIso) continue;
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

function demoUsuario() {
  return demo.usuarios.find((u) => u.id === demo.usuarioActual) || demo.usuarios[0];
}
function demoEnriquecer(item) {
  for (const prefijo of ["creado_por", "hecho_por"]) {
    const autor = demo.usuarios.find((u) => u.id === item[prefijo]);
    item[`${prefijo}_nombre`] = autor ? autor.nombre : "Casa";
    item[`${prefijo}_color`] = autor ? autor.color : "#64748b";
    item[`${prefijo}_tiene_foto`] = Boolean(autor && autor.tiene_foto);
  }
  return item;
}
function demoActividad(accion, tipo, texto) {
  demo.actividad.unshift({
    id: demo.siguienteId++, usuario_id: demo.usuarioActual, accion, tipo, texto,
    creado_en: new Date().toISOString(),
  });
}

async function apiDemo(ruta, opciones = {}) {
  const metodo = opciones.method || "GET";
  const cuerpo = opciones.body ? JSON.parse(opciones.body) : {};
  await new Promise((r) => setTimeout(r, 30));
  const texto = (v, campo) => {
    if (typeof v !== "string" || !v.trim()) throw new Error(`El campo «${campo}» es obligatorio.`);
    return v.trim();
  };
  const colecciones = {
    shopping: { lista: () => demo.compra, fijar: (v) => { demo.compra = v; },
      crear: (c) => ({ nombre: texto(c.nombre, "nombre"), cantidad: c.cantidad || "",
        categoria: c.categoria || "General", comprado: Boolean(c.comprado) }) },
    tasks: { lista: () => demo.tareas, fijar: (v) => { demo.tareas = v; },
      crear: (c) => ({ titulo: texto(c.titulo, "título"), responsable: c.responsable || "",
        fecha: c.fecha || null, completada: Boolean(c.completada) }) },
    reminders: { lista: () => demo.recordatorios, fijar: (v) => { demo.recordatorios = v; },
      crear: (c) => {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.hora || "")) throw new Error("La hora debe tener formato HH:MM.");
        if (!Array.isArray(c.dias) || !c.dias.length) throw new Error("Elige al menos un día de la semana.");
        return { titulo: texto(c.titulo, "título"), hora: c.hora, dias: [...new Set(c.dias)].sort(),
          nota: c.nota || "", activo: c.activo !== false,
          ultimo_hecho: c.ultimo_hecho || null, hecho_hoy: Boolean(c.hecho_hoy) };
      } },
    notes: { lista: () => demo.notas, fijar: (v) => { demo.notas = v; },
      crear: (c) => ({ titulo: texto(c.titulo, "título"), contenido: c.contenido || "",
        fijada: Boolean(c.fijada) }) },
    contacts: { lista: () => demo.contactos, fijar: (v) => { demo.contactos = v; },
      crear: (c) => ({ nombre: texto(c.nombre, "nombre"),
        telefono: texto(c.telefono, "teléfono"), nota: c.nota || "" }) },
  };
  if (ruta === "/api/auth/status") {
    return { ok: true, version: "0.4.0", hay_usuarios: true, autenticado: true, usuario: demoUsuario() };
  }
  if (ruta === "/api/login" || ruta === "/api/logout" || ruta === "/api/auth/registro") {
    return { ok: true, usuario: demoUsuario() };
  }
  if (ruta === "/api/yo" && metodo === "GET") return { ok: true, usuario: demoUsuario() };
  if (ruta === "/api/yo" && metodo === "PATCH") {
    Object.assign(demoUsuario(), cuerpo);
    return { ok: true, usuario: demoUsuario() };
  }
  if (ruta === "/api/yo/contrasena") return { ok: true };
  if (ruta === "/api/yo/foto" && metodo === "POST") {
    demoUsuario().tiene_foto = true;
    demoUsuario().foto_url = cuerpo.foto;
    return { ok: true, usuario: demoUsuario() };
  }
  if (ruta === "/api/yo/foto" && metodo === "DELETE") {
    demoUsuario().tiene_foto = false;
    demoUsuario().foto_url = null;
    return { ok: true, usuario: demoUsuario() };
  }
  if (ruta === "/api/usuarios" && metodo === "GET") return { ok: true, items: demo.usuarios };
  if (ruta === "/api/usuarios" && metodo === "POST") {
    if (!cuerpo.nombre || !cuerpo.usuario) throw new Error("Faltan datos de la cuenta.");
    const nuevo = { id: demo.siguienteId++, nombre: cuerpo.nombre, usuario: cuerpo.usuario,
      rol: cuerpo.rol || "familia", color: cuerpo.color || "#0ea5e9",
      tiene_foto: false, foto_url: null };
    demo.usuarios.push(nuevo);
    demoActividad("cuenta", "familia", `creó la cuenta de ${nuevo.nombre}`);
    return { ok: true, usuario: nuevo };
  }
  const mu = ruta.match(/^\/api\/usuarios\/(\d+)(\/contrasena)?$/);
  if (mu) {
    const objetivo = demo.usuarios.find((u) => u.id === Number(mu[1]));
    if (!objetivo) throw new Error("Usuario no encontrado.");
    if (mu[2]) return { ok: true };
    if (metodo === "PATCH") { Object.assign(objetivo, cuerpo); return { ok: true, usuario: objetivo }; }
    if (metodo === "DELETE") {
      if (objetivo.id === demo.usuarioActual) throw new Error("No puedes borrar tu propia cuenta.");
      demo.usuarios = demo.usuarios.filter((u) => u.id !== objetivo.id);
      return { ok: true, usuario: objetivo };
    }
    return { ok: true, usuario: objetivo };
  }
  if (ruta === "/api/secciones" && metodo === "GET") {
    return { ok: true, items: [...demo.secciones].sort((a, b) => a.orden - b.orden) };
  }
  if (ruta === "/api/secciones" && metodo === "POST") {
    if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
    const slug = String(cuerpo.nombre || "seccion").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "seccion";
    const seccion = { id: demo.siguienteId++, slug, nombre: cuerpo.nombre,
      icono: cuerpo.icono || "🏠", color: cuerpo.color || "#6366f1",
      plantilla: cuerpo.plantilla || "lista", visible: true,
      orden: Math.max(...demo.secciones.map((s) => s.orden)) + 1,
      es_sistema: false, creado_por: demo.usuarioActual };
    demo.secciones.push(seccion);
    demo.itemsSeccion[slug] = [];
    demoActividad("seccion", "familia", `creó la sección «${seccion.nombre}»`);
    return { ok: true, item: seccion };
  }
  const ms = ruta.match(/^\/api\/secciones\/(\d+)(\/mover)?$/);
  if (ms) {
    const seccion = demo.secciones.find((s) => s.id === Number(ms[1]));
    if (!seccion) throw new Error("Esa sección no existe.");
    if (ms[2]) {
      const ordenadas = [...demo.secciones].sort((a, b) => a.orden - b.orden);
      const i = ordenadas.indexOf(seccion);
      const j = i + Number(cuerpo.direccion || 0);
      if (ordenadas[j]) {
        [ordenadas[i].orden, ordenadas[j].orden] = [ordenadas[j].orden, ordenadas[i].orden];
      }
      return { ok: true, items: [...demo.secciones].sort((a, b) => a.orden - b.orden) };
    }
    if (metodo === "PATCH") { Object.assign(seccion, cuerpo); return { ok: true, item: seccion }; }
    if (metodo === "DELETE") {
      if (seccion.es_sistema) throw new Error("Las secciones de serie no se borran; puedes ocultarlas.");
      demo.secciones = demo.secciones.filter((s) => s.id !== seccion.id);
      return { ok: true, item: seccion };
    }
  }
  const mi = ruta.match(/^\/api\/secciones\/([a-z0-9-]+)\/items(?:\/(\d+)(\/toggle|\/hecho)?)?$/);
  if (mi) {
    const slug = mi[1];
    demo.itemsSeccion[slug] ||= [];
    const lista = demo.itemsSeccion[slug];
    if (!mi[2] && metodo === "GET") return { ok: true, items: lista.map(demoEnriquecer) };
    if (!mi[2] && metodo === "POST") {
      const item = { id: demo.siguienteId++, creado_por: demo.usuarioActual,
        titulo: texto(cuerpo.titulo, "título"), detalle: cuerpo.detalle || "",
        hora: cuerpo.hora || null, telefono: cuerpo.telefono || "", hecho: false };
      lista.push(item);
      demoActividad("crear", slug, `añadió «${item.titulo}»`);
      return { ok: true, item: demoEnriquecer(item) };
    }
    const item = lista.find((i) => i.id === Number(mi[2]));
    if (!item) throw new Error("Elemento no encontrado.");
    if (mi[3]) {
      item.hecho = mi[3] === "/hecho" ? cuerpo.hecho !== false : !item.hecho;
      item.hecho_hoy = item.hecho;
      item.hecho_por = item.hecho ? demo.usuarioActual : null;
      return { ok: true, item: demoEnriquecer(item) };
    }
    if (metodo === "DELETE") {
      demo.itemsSeccion[slug] = lista.filter((i) => i.id !== item.id);
      return { ok: true, item: demoEnriquecer(item) };
    }
    if (metodo === "PATCH") { Object.assign(item, cuerpo); return { ok: true, item: demoEnriquecer(item) }; }
  }
  if (ruta === "/api/actividad") {
    return { ok: true, items: demo.actividad.map((a) => {
      const autor = demo.usuarios.find((u) => u.id === a.usuario_id);
      return { ...a, usuario_nombre: autor ? autor.nombre : "Casa",
        usuario_color: autor ? autor.color : "#64748b",
        usuario_tiene_foto: Boolean(autor && autor.tiene_foto) };
    }) };
  }
  if (ruta === "/api/export") {
    return { ok: true, datos: { aplicacion: "casapanel-homelab", version: "0.4.0",
      exportado_en: new Date().toISOString(), compra: demo.compra, tareas: demo.tareas,
      recordatorios: demo.recordatorios, notas: demo.notas, contactos: demo.contactos } };
  }
  if (ruta === "/api/import" && metodo === "POST") {
    const d = cuerpo.datos || {};
    for (const clave of ["compra", "tareas", "recordatorios", "notas", "contactos"]) {
      if (!Array.isArray(d[clave] || [])) throw new Error("La copia no tiene el formato esperado.");
    }
    demo.compra = d.compra || []; demo.tareas = d.tareas || [];
    demo.recordatorios = d.recordatorios || []; demo.notas = d.notas || [];
    demo.contactos = d.contactos || [];
    return { ok: true, importado: {} };
  }
  if (ruta === "/api/shopping/comprados" && metodo === "DELETE") {
    const borrados = demo.compra.filter((i) => i.comprado);
    demo.compra = demo.compra.filter((i) => !i.comprado);
    return { ok: true, borrados: borrados.length, items: borrados };
  }
  const m = ruta.match(/^\/api\/(shopping|tasks|reminders|notes|contacts)(?:\/(\d+)(\/toggle|\/hecho)?)?$/);
  if (!m) throw new Error("Ruta de demo no encontrada.");
  const col = colecciones[m[1]];
  const id = m[2] ? Number(m[2]) : null;
  const buscar = () => {
    const item = col.lista().find((i) => i.id === id);
    if (!item) throw new Error("Elemento no encontrado.");
    return item;
  };
  if (id === null && metodo === "GET") {
    const respuesta = { ok: true, items: col.lista().map(demoEnriquecer) };
    if (m[1] === "reminders") respuesta.proximos = demoProximos();
    return respuesta;
  }
  if (id === null && metodo === "POST") {
    const item = { id: demo.siguienteId++, creado_por: demo.usuarioActual, ...col.crear(cuerpo) };
    col.lista().push(item);
    demoActividad("crear", m[1], `añadió «${item.nombre || item.titulo}»`);
    if (m[1] === "reminders") demo.recordatorios.sort((a, b) => a.hora.localeCompare(b.hora));
    return { ok: true, item };
  }
  if (m[3] === "/toggle" && metodo === "POST") {
    const item = buscar();
    if (m[1] === "shopping") item.comprado = !item.comprado;
    if (m[1] === "tasks") item.completada = !item.completada;
    if (m[1] === "reminders") item.activo = !item.activo;
    if (item.comprado || item.completada) {
      item.hecho_por = demo.usuarioActual;
      demoActividad("hecho", m[1], `marcó hecho «${item.nombre || item.titulo}»`);
    } else if (m[1] !== "reminders") item.hecho_por = null;
    return { ok: true, item: demoEnriquecer(item) };
  }
  if (m[3] === "/hecho" && metodo === "POST") {
    const item = buscar();
    item.ultimo_hecho = cuerpo.hecho === false ? null : new Date().toISOString().slice(0, 10);
    item.hecho_hoy = Boolean(item.ultimo_hecho);
    item.hecho_por = item.hecho_hoy ? demo.usuarioActual : null;
    if (item.hecho_hoy) demoActividad("hecho", "reminders", `marcó hecho «${item.titulo}»`);
    return { ok: true, item: demoEnriquecer(item), proximos: demoProximos() };
  }
  if (id !== null && metodo === "PATCH") {
    const item = buscar();
    Object.assign(item, col.crear({ ...item, ...cuerpo }));
    if (m[1] === "reminders") demo.recordatorios.sort((a, b) => a.hora.localeCompare(b.hora));
    return { ok: true, item };
  }
  if (id !== null && metodo === "DELETE") {
    const item = buscar();
    col.fijar(col.lista().filter((i) => i.id !== id));
    return { ok: true, item };
  }
  throw new Error("Ruta de demo no encontrada.");
}

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = String(texto ?? "");
  return div.innerHTML;
}

/* ---------- Avatares y «creado por» ---------- */
function avatarHtml(persona, clase = "") {
  /* persona: {id, nombre, color, tiene_foto, foto_url} o campos *_por_* */
  const nombre = persona.nombre || "Casa";
  const foto = persona.foto_url
    || (persona.tiene_foto && persona.id ? `/api/usuarios/${persona.id}/foto` : null);
  if (foto) {
    return `<img class="avatar ${clase}" src="${escapar(foto)}" alt="Foto de ${escapar(nombre)}">`;
  }
  const inicial = nombre.trim().charAt(0).toUpperCase() || "C";
  return `<span class="avatar ${clase}" style="background:${escapar(persona.color || "#64748b")}"
    aria-hidden="true">${escapar(inicial)}</span>`;
}
function autorDe(item, prefijo = "creado_por") {
  return {
    id: item[prefijo],
    nombre: item[`${prefijo}_nombre`] || "Casa",
    color: item[`${prefijo}_color`] || "#64748b",
    tiene_foto: item[`${prefijo}_tiene_foto`],
    foto_url: DEMO
      ? (demo.usuarios.find((u) => u.id === item[prefijo]) || {}).foto_url
      : null,
  };
}
function creadoPorHtml(item) {
  const autor = autorDe(item);
  let html = `<span class="creado-por">${avatarHtml(autor, "mini")} Creado por <strong>${escapar(autor.nombre)}</strong></span>`;
  if (item.hecho_por && item.hecho_por !== item.creado_por) {
    const quien = autorDe(item, "hecho_por");
    html += ` <span class="creado-por">${avatarHtml(quien, "mini")} Hecho por <strong>${escapar(quien.nombre)}</strong></span>`;
  }
  return html;
}

/* ---------- API ---------- */
async function api(ruta, opciones = {}) {
  if (DEMO) return apiDemo(ruta, opciones);
  const respuesta = await fetch(ruta, {
    headers: { "Content-Type": "application/json" },
    ...opciones,
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (respuesta.status === 401 && !["/api/login", "/api/auth/registro", "/api/yo/contrasena"].includes(ruta)) {
    mostrarLogin(true);
    throw new Error(datos.error || "Inicia sesión para entrar en CasaPanel.");
  }
  if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
  return datos;
}
const post = (ruta, cuerpo = {}) => api(ruta, { method: "POST", body: JSON.stringify(cuerpo) });
const parche = (ruta, cuerpo = {}) => api(ruta, { method: "PATCH", body: JSON.stringify(cuerpo) });
const borrar = (ruta) => api(ruta, { method: "DELETE" });

async function cargarDatos() {
  const [compra, tareas, recordatorios, notas, contactos, usuarios, actividad, secciones] =
    await Promise.all([
      api("/api/shopping"), api("/api/tasks"), api("/api/reminders"),
      api("/api/notes"), api("/api/contacts"),
      api("/api/usuarios"), api("/api/actividad"), api("/api/secciones"),
    ]);
  estado.usuarios = usuarios.items;
  estado.actividad = actividad.items;
  estado.secciones = secciones.items;
  const actual = estado.secciones.find((s) => s.slug === estado.ruta && !s.es_sistema);
  if (actual) {
    const r = await api(`/api/secciones/${actual.slug}/items`);
    estado.itemsSeccion[actual.slug] = r.items;
  }
  estado.datos = {
    compra: compra.items, tareas: tareas.items,
    recordatorios: recordatorios.items, proximos: recordatorios.proximos,
    notas: notas.items, contactos: contactos.items,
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
  const apps = appsVisibles();
  $("#nav-lateral").innerHTML = apps.map((a) => `
    <a class="nav-item ${a.ruta === estado.ruta ? "activo" : ""}" href="#/${a.ruta}"
       style="--grad:${a.grad}" ${a.ruta === estado.ruta ? 'aria-current="page"' : ""}>
      <span class="nav-icono">${iconoApp(a)}</span>
      <span class="nav-nombre">${escapar(a.nombre)}</span>${badge(a.ruta)}
    </a>`).join("");
  const moviles = NAV_MOVIL.filter((r) => apps.some((a) => a.ruta === r));
  for (const a of apps) {
    if (moviles.length >= 5) break;
    if (!moviles.includes(a.ruta)) moviles.push(a.ruta);
  }
  $("#nav-movil").innerHTML = moviles.slice(0, 5).map((ruta) => {
    const a = apps.find((x) => x.ruta === ruta);
    return `
    <a class="nav-movil-item ${ruta === estado.ruta ? "activo" : ""}" href="#/${ruta}"
       style="--grad:${a.grad}" ${ruta === estado.ruta ? 'aria-current="page"' : ""}>
      <span class="nav-icono">${iconoApp(a)}</span>${escapar(a.nombre)}${badge(ruta)}
    </a>`;
  }).join("") + `
    <button class="nav-movil-item ${!moviles.includes(estado.ruta) ? "activo" : ""}" type="button"
            id="btn-mas" aria-haspopup="dialog" style="--grad:linear-gradient(135deg,#64748b,#334155)">
      <span class="nav-icono">${icono("mas")}</span>Más
    </button>`;
  $("#hoja-apps").innerHTML = apps.map((a) => `
    <a class="hoja-app" href="#/${a.ruta}" style="--grad:${a.grad}">
      <span class="nav-icono">${iconoApp(a)}</span>${escapar(a.nombre)}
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
function toast(mensaje, deshacer = null) {
  const el = document.createElement("div");
  el.className = "toast";
  const texto = document.createElement("span");
  texto.textContent = mensaje;
  el.appendChild(texto);
  let temporizador;
  const cerrar = () => el.remove();
  if (deshacer) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "toast-deshacer";
    boton.textContent = "Deshacer";
    boton.addEventListener("click", async () => {
      clearTimeout(temporizador);
      boton.disabled = true;
      try { await deshacer(); cerrar(); } catch (error) { texto.textContent = error.message; }
    });
    el.appendChild(boton);
  }
  $("#toasts").appendChild(el);
  temporizador = setTimeout(cerrar, deshacer ? 7000 : 2600);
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

/* ---------- Entrar: usuario y contraseña (o crear la primera cuenta) ---------- */
function mostrarLogin(hayUsuarios = true) {
  const caja = $("#login .login-tarjeta");
  caja.innerHTML = hayUsuarios ? `
    <span class="login-icono" aria-hidden="true">${icono("familia")}</span>
    <h1 id="login-titulo">Hola de nuevo 👋</h1>
    <p>Entra con tu usuario para ver lo de casa.</p>
    <form id="form-login">
      <label for="login-usuario">Usuario</label>
      <input id="login-usuario" name="usuario" autocomplete="username"
        autocapitalize="none" required>
      <label for="login-contrasena">Contraseña</label>
      <input id="login-contrasena" name="contrasena" type="password"
        autocomplete="current-password" required>
      <button type="submit" class="btn primario enorme">Entrar</button>
      <p id="login-error" class="error" role="alert"></p>
    </form>
    <p class="texto-suave">¿No tienes cuenta? Pídesela a quien lleva el servidor:
    las cuentas las crea la persona administradora desde «Mi perfil».</p>` : `
    <span class="login-icono" aria-hidden="true">${icono("inicio")}</span>
    <h1 id="login-titulo">Bienvenido a CasaPanel 🏠</h1>
    <p>Es la primera vez: crea tu cuenta. Serás la persona administradora y
    luego podrás crear las cuentas de tu familia desde «Mi perfil».</p>
    <form id="form-registro">
      <label for="registro-nombre">Tu nombre</label>
      <input id="registro-nombre" name="nombre" placeholder="Por ejemplo: Arturo"
        autocomplete="name" required maxlength="60">
      <label for="registro-usuario">Usuario para entrar</label>
      <input id="registro-usuario" name="usuario" placeholder="arturo"
        autocomplete="username" autocapitalize="none" required>
      <label for="registro-contrasena">Contraseña</label>
      <input id="registro-contrasena" name="contrasena" type="password"
        autocomplete="new-password" required minlength="6">
      <button type="submit" class="btn primario enorme">Crear mi cuenta</button>
      <p id="login-error" class="error" role="alert"></p>
    </form>`;
  $("#login").classList.remove("oculto");
  $("#vista").classList.add("oculto");
  const primero = $("#login input");
  if (primero) primero.focus();
}
function ocultarLogin() {
  $("#login").classList.add("oculto");
  $("#vista").classList.remove("oculto");
}
async function entrar(ruta, cuerpo) {
  const r = await post(ruta, cuerpo);
  estado.usuario = r.usuario;
  pintarUsuarioCabecera();
  ocultarLogin();
  await refrescar();
  toast(`Hola, ${estado.usuario.nombre} 👋`);
}
document.addEventListener("submit", async (evento) => {
  if (evento.target.id !== "form-login" && evento.target.id !== "form-registro") return;
  evento.preventDefault();
  const f = new FormData(evento.target);
  $("#login-error").textContent = "";
  try {
    if (evento.target.id === "form-login") {
      await entrar("/api/login", { usuario: f.get("usuario"), contrasena: f.get("contrasena") });
    } else {
      await entrar("/api/auth/registro", {
        nombre: f.get("nombre"), usuario: f.get("usuario"), contrasena: f.get("contrasena"),
      });
    }
  } catch (error) { $("#login-error").textContent = error.message; }
});
function pintarUsuarioCabecera() {
  const enlace = $("#btn-perfil");
  if (!enlace) return;
  if (!estado.usuario) { enlace.classList.add("oculto"); return; }
  enlace.classList.remove("oculto");
  enlace.innerHTML = `${avatarHtml(estado.usuario, "cabecera")}<span class="btn-etiqueta">${escapar(estado.usuario.nombre)}</span>`;
  enlace.setAttribute("aria-label", `Mi perfil (${estado.usuario.nombre})`);
}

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

/* ---------- Edición, búsqueda y fechas ---------- */
const editandoEs = (tipo, id) =>
  estado.editando && estado.editando.tipo === tipo && estado.editando.id === id;
function botonesFila(tipo, id, nombre) {
  return `<span class="fila-acciones">
    <button class="btn-icono-fila" type="button" data-accion="editar" data-tipo="${tipo}"
      data-id="${id}" aria-label="Editar ${escapar(nombre)}">${icono("editar")}</button>
    <button class="btn-borrar" type="button" data-accion="borrar-${tipo}" data-id="${id}"
      aria-label="Borrar ${escapar(nombre)}">${icono("borrar")}</button>
  </span>`;
}
function buscador(tipo, placeholder) {
  return `<div class="buscador">
    <span class="buscador-icono" aria-hidden="true">${icono("buscar")}</span>
    <label class="sr-solo" for="buscar-${tipo}">Buscar</label>
    <input id="buscar-${tipo}" type="search" data-buscar="${tipo}" placeholder="${placeholder}"
      value="${escapar(estado.busqueda[tipo])}" autocomplete="off">
    ${estado.busqueda[tipo] ? `<button class="btn suave" type="button" data-accion="limpiar-busqueda" data-tipo="${tipo}">Limpiar</button>` : ""}
  </div>`;
}
const coincide = (texto, consulta) =>
  !consulta || String(texto).toLocaleLowerCase("es").includes(consulta.toLocaleLowerCase("es"));
function fechaBonita(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-ES",
    { weekday: "short", day: "numeric", month: "short" });
}
function etiquetaFecha(tarea) {
  if (!tarea.fecha) return "";
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const [a, m, d] = tarea.fecha.split("-").map(Number);
  const fecha = new Date(a, m - 1, d);
  if (!tarea.completada && fecha < hoy) return `<span class="etiqueta vencida">⚠ Vencida · ${fechaBonita(tarea.fecha)}</span>`;
  if (!tarea.completada && fecha.getTime() === hoy.getTime()) return `<span class="etiqueta hoy">📅 Para hoy</span>`;
  return `<span class="etiqueta">📅 ${fechaBonita(tarea.fecha)}</span>`;
}

/* ---------- Vista: Inicio ---------- */
function cuandoBonito(iso) {
  const fecha = new Date(String(iso).replace(" ", "T") + (String(iso).endsWith("Z") || String(iso).includes("+") ? "" : "Z"));
  if (Number.isNaN(fecha)) return "";
  const minutos = Math.max(0, Math.round((Date.now() - fecha) / 60000));
  if (minutos < 2) return "ahora mismo";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.round(horas / 24);
  return dias === 1 ? "ayer" : `hace ${dias} días`;
}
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
  const hoyIso = new Date().toLocaleDateString("sv-SE");
  const vencidas = d.tareas.filter((t) => !t.completada && t.fecha && t.fecha < hoyIso).length;
  const proximo = d.proximos[0];
  const yo = estado.usuario || { nombre: "", color: "#6366f1" };
  return `
  <section class="saludo perfil-inicio">
    <a class="perfil-foto" href="#/perfil" aria-label="Ir a mi perfil">${avatarHtml(yo, "grande")}</a>
    <div class="perfil-texto">
      <p class="fecha">${escapar(fecha)}</p>
      <h1 tabindex="-1" data-titulo-vista>${saludoSegunHora(ahora.getHours())}, ${escapar(yo.nombre)} 👋</h1>
      <p class="reloj" data-reloj aria-label="Hora actual">${ahora.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</p>
    </div>
    <div class="chips">
      <a class="chip" href="#/compra">🛒 Compra: <strong>${compraPendiente} por comprar</strong></a>
      <a class="chip" href="#/tareas">✅ Tareas: <strong>${tareasPendientes} pendientes</strong>${vencidas ? ` · <strong class="texto-mal">${vencidas} vencida${vencidas > 1 ? "s" : ""}</strong>` : ""}</a>
      <a class="chip" href="#/recordatorios">⏰ ${proximo
        ? `Próximo: <strong>${escapar(proximo.titulo)} · ${escapar(proximo.cuando)} ${escapar(proximo.hora)}</strong>`
        : "Sin recordatorios hoy ni mañana"}</a>
    </div>
  </section>
  ${estado.actividad.length ? `
  <section class="actividad" aria-label="Actividad de la familia">
    <h2 class="seccion-titulo">Actividad de la familia</h2>
    <ul class="actividad-lista">
      ${estado.actividad.slice(0, 8).map((a) => {
        const autor = { id: a.usuario_id, nombre: a.usuario_nombre,
          color: a.usuario_color, tiene_foto: a.usuario_tiene_foto,
          foto_url: DEMO ? (demo.usuarios.find((u) => u.id === a.usuario_id) || {}).foto_url : null };
        return `<li>${avatarHtml(autor, "mini")}
          <span><strong>${escapar(a.usuario_nombre)}</strong> ${escapar(a.texto)}
          <small>${cuandoBonito(a.creado_en)}</small></span></li>`;
      }).join("")}
    </ul>
  </section>` : ""}
  <section class="rejilla-apps" aria-label="Aplicaciones de casa">
    ${appsVisibles().filter((a) => a.ruta !== "inicio").map((a) => `
      <a class="tarjeta-app" href="#/${a.ruta}" style="--grad:${a.grad}">
        ${badge(a.ruta, "app-badge")}
        <span class="app-icono">${iconoApp(a)}</span>
        <h2>${escapar(a.nombre)}</h2><p>${escapar(a.descripcion)}</p>
      </a>`).join("")}
  </section>`;
}

/* ---------- Vista: Compra ---------- */
function vistaCompra() {
  const app = appPorRuta("compra");
  const items = estado.datos.compra;
  const visibles = items.filter((i) =>
    coincide(`${i.nombre} ${i.cantidad} ${i.categoria}`, estado.busqueda.compra));
  const pendientes = visibles.filter((i) => !i.comprado);
  const comprados = visibles.filter((i) => i.comprado);
  const grupos = {};
  for (const item of pendientes) (grupos[item.categoria || "General"] ||= []).push(item);
  const fila = (i) => editandoEs("compra", i.id) ? `
    <form id="form-editar-compra" class="form-tarjeta editar" data-id="${i.id}" style="--grad:${app.grad}">
      <div class="form-fila">
        <div class="campo"><label for="ec-nombre">Producto</label>
          <input id="ec-nombre" name="nombre" value="${escapar(i.nombre)}" required maxlength="120"></div>
        <div class="campo pequeno"><label for="ec-cantidad">Cantidad</label>
          <input id="ec-cantidad" name="cantidad" value="${escapar(i.cantidad)}" maxlength="60"></div>
        <div class="campo pequeno"><label for="ec-categoria">Categoría</label>
          <input id="ec-categoria" name="categoria" value="${escapar(i.categoria)}" maxlength="60" list="categorias"></div>
      </div>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <div class="fila ${i.comprado ? "hecho" : ""}" style="--grad:${app.grad}">
      <button class="casilla" type="button" data-accion="toggle-compra" data-id="${i.id}"
        aria-pressed="${i.comprado}" aria-label="${i.comprado ? "Desmarcar" : "Marcar comprado"}: ${escapar(i.nombre)}">${icono("check")}</button>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(i.nombre)}</div>
        <div class="fila-detalle">
          ${i.cantidad ? `<span class="etiqueta">${escapar(i.cantidad)}</span>` : ""}
          ${creadoPorHtml(i)}
        </div>
      </div>
      ${botonesFila("compra", i.id, i.nombre)}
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
  ${items.length ? buscador("compra", "Buscar en la lista…") : ""}
  ${items.length === 0 ? vacio(app, "La lista está vacía. Añade arriba lo primero que falte en casa.") : ""}
  ${Object.entries(grupos).map(([categoria, lista]) => `
    <section class="grupo-categoria"><h2>${escapar(categoria)}</h2>${lista.map(fila).join("")}</section>`).join("")}
  ${items.length && !visibles.length ? vacio(app, `Nada coincide con «${escapar(estado.busqueda.compra)}».`) : ""}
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
  const fila = (t) => editandoEs("tarea", t.id) ? `
    <form id="form-editar-tarea" class="form-tarjeta editar" data-id="${t.id}" style="--grad:${app.grad}">
      <div class="form-fila">
        <div class="campo"><label for="et-titulo">Tarea</label>
          <input id="et-titulo" name="titulo" value="${escapar(t.titulo)}" required maxlength="160"></div>
        <div class="campo pequeno"><label for="et-responsable">¿Quién?</label>
          <input id="et-responsable" name="responsable" value="${escapar(t.responsable)}" maxlength="80"></div>
        <div class="campo pequeno"><label for="et-fecha">Fecha</label>
          <input id="et-fecha" name="fecha" type="date" value="${escapar(t.fecha || "")}"></div>
      </div>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <div class="fila ${t.completada ? "hecho" : ""}" style="--grad:${app.grad}">
      <button class="casilla" type="button" data-accion="toggle-tarea" data-id="${t.id}"
        aria-pressed="${t.completada}" aria-label="${t.completada ? "Desmarcar" : "Marcar hecha"}: ${escapar(t.titulo)}">${icono("check")}</button>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(t.titulo)}</div>
        <div class="fila-detalle">
          ${t.responsable ? `<span class="etiqueta">👤 ${escapar(t.responsable)}</span>` : ""}
          ${etiquetaFecha(t)}
          ${t.completada ? `<span class="etiqueta">Hecha 🎉</span>` : ""}
          ${creadoPorHtml(t)}
        </div>
      </div>
      ${botonesFila("tarea", t.id, t.titulo)}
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
  const fila = (r) => editandoEs("recordatorio", r.id) ? `
    <form id="form-editar-recordatorio" class="form-tarjeta editar" data-id="${r.id}" style="--grad:${app.grad}">
      <div class="form-fila">
        <div class="campo"><label for="er-titulo">¿Qué hay que recordar?</label>
          <input id="er-titulo" name="titulo" value="${escapar(r.titulo)}" required maxlength="160"></div>
        <div class="campo pequeno"><label for="er-hora">Hora</label>
          <input id="er-hora" name="hora" type="time" value="${escapar(r.hora)}" required></div>
        <div class="campo"><label for="er-nota">Nota (opcional)</label>
          <input id="er-nota" name="nota" value="${escapar(r.nota)}" maxlength="300"></div>
      </div>
      <fieldset class="dias" style="margin:.9rem 0">
        <legend>¿Qué días?</legend>
        ${DIAS_CORTOS.map((d, i) => `<label><input type="checkbox" name="dia" value="${i}" ${r.dias.includes(i) ? "checked" : ""}> ${DIAS[i]}</label>`).join("")}
      </fieldset>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <div class="fila recordatorio-fila ${r.activo ? "" : "hecho"}" style="--grad:${app.grad}">
      <span class="hora">${escapar(r.hora)}</span>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(r.titulo)}</div>
        <div class="fila-detalle">
          <span class="etiqueta">${r.dias.length === 7 ? "Todos los días" : r.dias.map((d) => DIAS[d]).join(", ")}</span>
          ${r.activo ? "" : `<span class="etiqueta">En pausa</span>`}
          ${r.hecho_hoy ? `<span class="etiqueta hecha">✓ Hecho hoy</span>` : ""}
          ${r.nota ? `<span>${escapar(r.nota)}</span>` : ""}
          ${creadoPorHtml(r)}
        </div>
      </div>
      <span class="fila-acciones">
        ${r.activo ? `<button class="btn ${r.hecho_hoy ? "suave" : "primario"}" type="button"
          data-accion="hecho-recordatorio" data-id="${r.id}" data-hecho="${r.hecho_hoy ? "0" : "1"}"
          style="--grad:${app.grad}">${r.hecho_hoy ? "Deshacer" : "✓ Ya está hecho"}</button>` : ""}
        <button class="btn suave" type="button" data-accion="toggle-recordatorio" data-id="${r.id}">
          ${r.activo ? "⏸ Pausar" : "▶ Activar"}</button>
        ${botonesFila("recordatorio", r.id, r.titulo)}
      </span>
    </div>`;
  return `${hero(app)}
  ${proximo ? `
  <section class="proximo-destacado" aria-label="Próximo recordatorio">
    <span class="hora-grande">${escapar(proximo.hora)}</span>
    <div><p style="margin:0;font-weight:750;text-transform:uppercase;letter-spacing:.05em">Lo siguiente · ${escapar(proximo.cuando)}</p>
    <h2>${escapar(proximo.titulo)}</h2>
    ${proximo.nota ? `<p>${escapar(proximo.nota)}</p>` : ""}
    ${proximo.cuando === "hoy" ? `<button class="btn btn-hecho-grande" type="button"
      data-accion="hecho-recordatorio" data-id="${proximo.id}" data-hecho="1">✓ Ya está hecho</button>` : ""}
    </div>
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
  const notas = estado.datos.notas.filter((n) =>
    coincide(`${n.titulo} ${n.contenido}`, estado.busqueda.notas));
  return `${hero(app)}
  <form id="form-notas" class="form-tarjeta" style="--grad:${app.grad}">
    <div class="form-fila">
      <div class="campo"><label for="nota-titulo">Título</label>
        <input id="nota-titulo" name="titulo" placeholder="Por ejemplo: cumpleaños de la abuela" required maxlength="160"></div>
    </div>
    <div style="margin-top:.7rem"><label for="nota-contenido">Nota</label>
      <textarea id="nota-contenido" name="contenido" rows="3" maxlength="4000" placeholder="Escribe aquí lo que quieras recordar…"></textarea></div>
    <label class="casilla-linea">
      <input type="checkbox" name="fijada"> Fijar arriba 📌</label>
    <button type="submit" class="btn primario enorme">Pegar nota</button>
  </form>
  ${estado.datos.notas.length ? buscador("notas", "Buscar en las notas…") : ""}
  ${notas.length ? `<div class="rejilla-notas">${notas.map((n, i) => editandoEs("nota", n.id) ? `
    <form id="form-editar-nota" class="form-tarjeta editar" data-id="${n.id}" style="--grad:${app.grad}">
      <div class="campo"><label for="en-titulo">Título</label>
        <input id="en-titulo" name="titulo" value="${escapar(n.titulo)}" required maxlength="160"></div>
      <div style="margin-top:.7rem"><label for="en-contenido">Nota</label>
        <textarea id="en-contenido" name="contenido" rows="4" maxlength="4000">${escapar(n.contenido)}</textarea></div>
      <label class="casilla-linea">
        <input type="checkbox" name="fijada" ${n.fijada ? "checked" : ""}> Fijar arriba 📌</label>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <article class="nota ${colores[i % colores.length]}">
      <h2>${n.fijada ? "📌 " : ""}${escapar(n.titulo)}</h2>
      <p>${escapar(n.contenido)}</p>
      <div class="nota-autor">${creadoPorHtml(n)}</div>
      <span class="fila-acciones nota-acciones">
        <button class="btn-icono-fila" type="button" data-accion="editar" data-tipo="nota"
          data-id="${n.id}" aria-label="Editar la nota ${escapar(n.titulo)}">${icono("editar")}</button>
        <button class="btn-borrar" type="button" data-accion="borrar-nota" data-id="${n.id}" aria-label="Quitar la nota ${escapar(n.titulo)}">${icono("borrar")}</button>
      </span>
    </article>`).join("")}</div>`
    : vacio(app, estado.datos.notas.length
        ? `Ninguna nota coincide con «${escapar(estado.busqueda.notas)}».`
        : "La nevera está vacía. Pega la primera nota arriba.")}`;
}

/* ---------- Vista: Familia ---------- */
function vistaFamilia() {
  const app = appPorRuta("familia");
  const contactos = estado.datos.contactos;
  const tarjeta = (c) => editandoEs("contacto", c.id) ? `
    <form id="form-editar-contacto" class="form-tarjeta editar" data-id="${c.id}" style="--grad:${app.grad}">
      <div class="campo"><label for="ef-nombre">Nombre</label>
        <input id="ef-nombre" name="nombre" value="${escapar(c.nombre)}" required maxlength="80"></div>
      <div class="campo" style="margin-top:.7rem"><label for="ef-telefono">Teléfono</label>
        <input id="ef-telefono" name="telefono" type="tel" value="${escapar(c.telefono)}" required maxlength="25"></div>
      <div class="campo" style="margin-top:.7rem"><label for="ef-nota">Nota (opcional)</label>
        <input id="ef-nota" name="nota" value="${escapar(c.nota)}" maxlength="200"></div>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <article class="tarjeta contacto" style="--grad:${app.grad}">
      <span class="contacto-avatar">${icono("familia")}</span>
      <h2>${escapar(c.nombre)}</h2>
      <p class="telefono">${escapar(c.telefono)}</p>
      ${c.nota ? `<p class="nota-contacto">${escapar(c.nota)}</p>` : `<p class="nota-contacto"></p>`}
      <p class="contacto-autor">${creadoPorHtml(c)}</p>
      <a class="btn-llamar" href="tel:${escapar(String(c.telefono).replace(/[^+\d]/g, ""))}">
        ${icono("telefono")} Llamar ahora</a>
      <span class="fila-acciones contacto-acciones">
        <button class="btn-icono-fila" type="button" data-accion="editar" data-tipo="contacto"
          data-id="${c.id}" aria-label="Editar a ${escapar(c.nombre)}">${icono("editar")}</button>
        <button class="btn-borrar" type="button" data-accion="borrar-contacto" data-id="${c.id}"
          aria-label="Borrar a ${escapar(c.nombre)}">${icono("borrar")}</button>
      </span>
    </article>`;
  const miembros = estado.usuarios.map((u) => `
    <article class="tarjeta miembro">
      ${avatarHtml(u, "grande")}
      <h2>${escapar(u.nombre)}${estado.usuario && u.id === estado.usuario.id ? " (tú)" : ""}</h2>
      <p class="texto-suave">@${escapar(u.usuario)}${u.rol === "admin" ? " · Administra la casa" : ""}</p>
    </article>`).join("");
  return `${hero(app)}
  <h2 class="seccion-titulo">Personas de la casa</h2>
  <div class="rejilla">${miembros}</div>
  <h2 class="seccion-titulo">Contactos para llamar</h2>
  ${contactos.length ? `<div class="rejilla">${contactos.map(tarjeta).join("")}</div>`
    : vacio(app, "Todavía no hay contactos. Añade el primero justo debajo.")}
  <form id="form-contactos" class="form-tarjeta" style="--grad:${app.grad};margin-top:1.4rem">
    <h2 style="margin-top:0">Añadir un contacto</h2>
    <div class="form-fila">
      <div class="campo"><label for="contacto-nombre">Nombre</label>
        <input id="contacto-nombre" name="nombre" placeholder="Por ejemplo: Mamá" required maxlength="80"></div>
      <div class="campo pequeno"><label for="contacto-telefono">Teléfono</label>
        <input id="contacto-telefono" name="telefono" type="tel" placeholder="600 123 456" required maxlength="25"></div>
      <div class="campo"><label for="contacto-nota">Nota (opcional)</label>
        <input id="contacto-nota" name="nota" placeholder="Para cualquier duda" maxlength="200"></div>
      <button type="submit" class="btn primario enorme">Guardar contacto</button>
    </div>
  </form>`;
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
  };
  return `${hero(app)}
  <div class="ayuda">
    <section class="pasos" aria-label="Cómo se usa CasaPanel">
      <article class="tarjeta paso"><span class="paso-numero">1</span><div>
        <h2>Elige una tarjeta</h2>
        <p>En la pantalla de inicio hay tarjetas de colores. Cada una es una cosa: la compra, los recordatorios… Toca la que quieras abrir.</p></div></article>
      <article class="tarjeta paso"><span class="paso-numero">2</span><div>
        <h2>Toca los botones grandes</h2>
        <p>Todo se hace tocando botones grandes. Si marcas algo sin querer, vuelve a tocarlo y se desmarca. Y si borras algo, abajo aparece un botón «Deshacer» durante unos segundos. No se rompe nada.</p></div></article>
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

    <h2 class="seccion-titulo">Tu cuenta</h2>
    <article class="tarjeta">
      <p style="margin-top:0">Cada persona entra con su usuario y su contraseña,
      y CasaPanel recuerda la sesión en tu móvil: no hay que escribirla cada vez,
      ni siquiera cuando la aplicación se actualiza. En
      <a href="#/perfil">Mi perfil</a> puedes poner tu foto, cambiar tu nombre
      y tu contraseña, y cerrar sesión.</p>
    </article>

    <h2 class="seccion-titulo">Copia de seguridad</h2>
    <article class="tarjeta">
      <p style="margin-top:0">Guarda una copia de todo (compra, tareas, recordatorios, notas
      y contactos) en un archivo, por si algún día cambias de servidor o quieres volver atrás.</p>
      <div class="barra-acciones">
        <button class="btn primario" type="button" data-accion="exportar" style="--grad:${app.grad}">⬇ Descargar copia</button>
        <label class="btn suave" for="archivo-copia">⬆ Restaurar una copia</label>
        <input id="archivo-copia" type="file" accept="application/json,.json" class="sr-solo">
      </div>
      <p class="texto-suave">Al restaurar, los datos actuales se sustituyen por los de la copia.
      Te pedirá confirmación antes de tocar nada.</p>
    </article>
  </div>`;
}


/* ---------- Vista: Mi perfil (foto, contraseña y cuentas de la familia) ---------- */
const COLORES_PERFIL = ["#6366f1", "#ec4899", "#22c55e", "#f59e0b",
  "#0ea5e9", "#a855f7", "#ef4444", "#14b8a6"];
function vistaPerfil() {
  const yo = estado.usuario || { nombre: "", usuario: "", rol: "familia", color: "#6366f1" };
  const esAdmin = yo.rol === "admin";
  return `
  <a class="volver" href="#/inicio">${icono("atras")} Volver al inicio</a>
  <section class="tarjeta perfil-cabecera">
    ${avatarHtml(yo, "enorme")}
    <div>
      <h1 tabindex="-1" data-titulo-vista>${escapar(yo.nombre)}</h1>
      <p class="texto-suave">@${escapar(yo.usuario)}${esAdmin ? " · Administra la casa" : ""}</p>
      <div class="barra-acciones">
        <label class="btn primario" for="foto-perfil">📷 Cambiar mi foto</label>
        <input id="foto-perfil" type="file" accept="image/*" class="sr-solo">
        ${yo.tiene_foto ? `<button class="btn suave" type="button" data-accion="quitar-foto">Quitar foto</button>` : ""}
        <button class="btn suave" type="button" data-accion="cerrar-sesion">Cerrar sesión</button>
      </div>
      <p class="texto-suave">Tu sesión se recuerda en este dispositivo: no tendrás
      que escribir la contraseña cada vez, ni siquiera cuando CasaPanel se actualice.</p>
    </div>
  </section>

  <form id="form-perfil" class="form-tarjeta">
    <h2 style="margin-top:0">Mi nombre y mi color</h2>
    <div class="form-fila">
      <div class="campo"><label for="perfil-nombre">Nombre</label>
        <input id="perfil-nombre" name="nombre" value="${escapar(yo.nombre)}" required maxlength="60"></div>
      <div class="campo pequeno"><label for="perfil-color">Color de mi avatar</label>
        <select id="perfil-color" name="color">
          ${COLORES_PERFIL.map((c) => `<option value="${c}" ${c === yo.color ? "selected" : ""}>${c}</option>`).join("")}
        </select></div>
      <button type="submit" class="btn primario enorme">Guardar</button>
    </div>
  </form>

  <form id="form-contrasena" class="form-tarjeta">
    <h2 style="margin-top:0">Cambiar mi contraseña</h2>
    <div class="form-fila">
      <div class="campo"><label for="pass-actual">Contraseña actual</label>
        <input id="pass-actual" name="actual" type="password" autocomplete="current-password" required></div>
      <div class="campo"><label for="pass-nueva">Contraseña nueva</label>
        <input id="pass-nueva" name="nueva" type="password" autocomplete="new-password" required minlength="6"></div>
      <button type="submit" class="btn primario enorme">Cambiar</button>
    </div>
  </form>

  ${esAdmin ? `<article class="tarjeta">
    <h2 style="margin-top:0">🛠️ Administrar la casa</h2>
    <p>Cuentas de la familia, secciones nuevas y actualizaciones están en
    <a href="#/administrar"><strong>Administrar</strong></a> (solo lo ves tú).</p>
  </article>` : ""}`;
}


/* ---------- Vista: sección personalizada ---------- */
function vistaSeccion(seccion) {
  const items = estado.itemsSeccion[seccion.slug] || [];
  const app = { ruta: seccion.slug, nombre: seccion.nombre, icono: null,
    emoji: seccion.icono, grad: gradDe(seccion.color),
    descripcion: PLANTILLAS[seccion.plantilla] || "" };
  const cabecera = `
  <a class="volver" href="#/inicio">${icono("atras")} Volver al inicio</a>
  <section class="hero" style="--grad:${app.grad}">
    <div class="hero-contenido">
      <span class="hero-icono"><span class="emoji-icono grande" aria-hidden="true">${escapar(seccion.icono)}</span></span>
      <div><h1 tabindex="-1" data-titulo-vista>${escapar(seccion.nombre)}</h1>
      <p>${escapar(app.descripcion)}</p></div>
    </div>
  </section>`;
  const camposExtra = {
    lista: `<div class="campo"><label for="gen-detalle">Detalle (opcional)</label>
      <input id="gen-detalle" name="detalle" maxlength="300"></div>`,
    notas: "",
    recordatorios: `<div class="campo pequeno"><label for="gen-hora">Hora</label>
      <input id="gen-hora" name="hora" type="time" required></div>
      <div class="campo"><label for="gen-detalle">Nota (opcional)</label>
      <input id="gen-detalle" name="detalle" maxlength="300"></div>`,
    contactos: `<div class="campo pequeno"><label for="gen-telefono">Teléfono</label>
      <input id="gen-telefono" name="telefono" type="tel" required maxlength="25"></div>
      <div class="campo"><label for="gen-detalle">Nota (opcional)</label>
      <input id="gen-detalle" name="detalle" maxlength="300"></div>`,
  }[seccion.plantilla] || "";
  const formulario = `
  <form id="form-generico" class="form-tarjeta" data-slug="${seccion.slug}" style="--grad:${app.grad}">
    <div class="form-fila">
      <div class="campo"><label for="gen-titulo">${seccion.plantilla === "contactos" ? "Nombre" : "¿Qué añadimos?"}</label>
        <input id="gen-titulo" name="titulo" required maxlength="160"></div>
      ${camposExtra}
      <button type="submit" class="btn primario enorme">Añadir</button>
    </div>
    ${seccion.plantilla === "notas" ? `<div style="margin-top:.7rem">
      <label for="gen-detalle">Nota</label>
      <textarea id="gen-detalle" name="detalle" rows="3" maxlength="2000"></textarea></div>` : ""}
  </form>`;
  const fila = (i) => {
    if (seccion.plantilla === "contactos") {
      return `<article class="tarjeta contacto" style="--grad:${app.grad}">
        <span class="contacto-avatar"><span class="emoji-icono" aria-hidden="true">${escapar(seccion.icono)}</span></span>
        <h2>${escapar(i.titulo)}</h2>
        <p class="telefono">${escapar(i.telefono)}</p>
        <p class="nota-contacto">${escapar(i.detalle || "")}</p>
        <p class="contacto-autor">${creadoPorHtml(i)}</p>
        <a class="btn-llamar" href="tel:${escapar(String(i.telefono).replace(/[^+\d]/g, ""))}">
          ${icono("telefono")} Llamar ahora</a>
        <span class="fila-acciones contacto-acciones">
          <button class="btn-borrar" type="button" data-accion="borrar-generico"
            data-slug="${seccion.slug}" data-id="${i.id}" aria-label="Borrar ${escapar(i.titulo)}">${icono("borrar")}</button>
        </span></article>`;
    }
    if (seccion.plantilla === "notas") {
      return `<article class="nota verde">
        <h2>${escapar(i.titulo)}</h2><p>${escapar(i.detalle || "")}</p>
        <div class="nota-autor">${creadoPorHtml(i)}</div>
        <span class="fila-acciones nota-acciones">
          <button class="btn-borrar" type="button" data-accion="borrar-generico"
            data-slug="${seccion.slug}" data-id="${i.id}" aria-label="Quitar ${escapar(i.titulo)}">${icono("borrar")}</button>
        </span></article>`;
    }
    const hecho = seccion.plantilla === "recordatorios" ? i.hecho_hoy : i.hecho;
    return `<div class="fila ${hecho ? "hecho" : ""}" style="--grad:${app.grad}">
      ${seccion.plantilla === "recordatorios"
        ? `<span class="hora" style="font-size:1.5rem;font-weight:850">${escapar(i.hora || "")}</span>`
        : `<button class="casilla" type="button" data-accion="toggle-generico"
            data-slug="${seccion.slug}" data-id="${i.id}" aria-pressed="${i.hecho}"
            aria-label="Marcar hecho: ${escapar(i.titulo)}">${icono("check")}</button>`}
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(i.titulo)}</div>
        <div class="fila-detalle">
          ${i.detalle ? `<span>${escapar(i.detalle)}</span>` : ""}
          ${hecho ? `<span class="etiqueta hecha">✓ Hecho</span>` : ""}
          ${creadoPorHtml(i)}
        </div>
      </div>
      <span class="fila-acciones">
        ${seccion.plantilla === "recordatorios" ? `<button class="btn ${hecho ? "suave" : "primario"}"
          type="button" data-accion="hecho-generico" data-slug="${seccion.slug}"
          data-id="${i.id}" data-hecho="${hecho ? "0" : "1"}" style="--grad:${app.grad}">
          ${hecho ? "Deshacer" : "✓ Ya está hecho"}</button>` : ""}
        <button class="btn-borrar" type="button" data-accion="borrar-generico"
          data-slug="${seccion.slug}" data-id="${i.id}" aria-label="Borrar ${escapar(i.titulo)}">${icono("borrar")}</button>
      </span>
    </div>`;
  };
  const lista = items.length
    ? (seccion.plantilla === "contactos" ? `<div class="rejilla">${items.map(fila).join("")}</div>`
      : seccion.plantilla === "notas" ? `<div class="rejilla-notas">${items.map(fila).join("")}</div>`
      : items.map(fila).join(""))
    : vacio(app, "Todavía no hay nada aquí. Añade lo primero arriba.");
  return `${cabecera}${formulario}${lista}`;
}

/* ---------- Vista: Administrar (solo la persona administradora) ---------- */
const EMOJIS_SECCION = ["🏠", "🐶", "🐱", "🌱", "🚗", "🎂", "💊", "🧹", "🛠️", "📚", "🎁", "🏥", "✈️", "🍳", "👶", "⭐"];
function vistaAdministrar() {
  if (!estado.usuario || estado.usuario.rol !== "admin") {
    return `<section class="saludo"><h1 tabindex="-1" data-titulo-vista>Administrar</h1>
      <p>Solo la persona administradora de la casa puede entrar aquí.</p></section>`;
  }
  const yo = estado.usuario;
  return `
  <a class="volver" href="#/inicio">${icono("atras")} Volver al inicio</a>
  <section class="hero" style="--grad:${gradDe("#334155")}">
    <div class="hero-contenido">
      <span class="hero-icono"><span class="emoji-icono grande" aria-hidden="true">🛠️</span></span>
      <div><h1 tabindex="-1" data-titulo-vista>Administrar</h1>
      <p>Personas, secciones nuevas y actualizaciones. Solo lo ves tú.</p></div>
    </div>
  </section>

  <h2 class="seccion-titulo">👨‍👩‍👦 Personas de la casa</h2>
  <p class="texto-suave">Crea las cuentas de tu familia y diles su usuario y
  contraseña una vez: en su móvil la sesión se recordará sola.</p>
  <div class="rejilla">
    ${estado.usuarios.map((u) => `
    <article class="tarjeta miembro">
      ${avatarHtml(u, "grande")}
      <h2>${escapar(u.nombre)}${u.id === yo.id ? " (tú)" : ""}</h2>
      <p class="texto-suave">@${escapar(u.usuario)}${u.rol === "admin" ? " · Admin" : ""}</p>
      ${u.id !== yo.id ? `
      <form class="form-reset" data-id="${u.id}">
        <label for="reset-${u.id}">Contraseña nueva para ${escapar(u.nombre)}</label>
        <input id="reset-${u.id}" name="nueva" type="password" minlength="6"
          placeholder="Solo si la ha olvidado" autocomplete="new-password">
        <div class="barra-acciones">
          <button type="submit" class="btn suave">Restablecer</button>
          <button type="button" class="btn peligro" data-accion="borrar-usuario"
            data-id="${u.id}" data-nombre="${escapar(u.nombre)}">Borrar cuenta</button>
        </div>
      </form>` : ""}
    </article>`).join("")}
  </div>
  <form id="form-nueva-cuenta" class="form-tarjeta" style="margin-top:1.4rem">
    <h2 style="margin-top:0">Crear una cuenta nueva</h2>
    <div class="form-fila">
      <div class="campo"><label for="cuenta-nombre">Nombre</label>
        <input id="cuenta-nombre" name="nombre" placeholder="Por ejemplo: Mamá" required maxlength="60"></div>
      <div class="campo pequeno"><label for="cuenta-usuario">Usuario</label>
        <input id="cuenta-usuario" name="usuario" placeholder="mama" autocapitalize="none" required></div>
      <div class="campo"><label for="cuenta-contrasena">Contraseña</label>
        <input id="cuenta-contrasena" name="contrasena" type="text" placeholder="Una fácil de recordar" required minlength="6"></div>
      <button type="submit" class="btn primario enorme">Crear cuenta</button>
    </div>
  </form>

  <h2 class="seccion-titulo">🎨 Personalizar la casa: secciones</h2>
  <p class="texto-suave">Crea secciones nuevas sin tocar código: al guardar
  aparecen al instante para toda la familia. También puedes ocultar las que
  no uséis y cambiar el orden con las flechas.</p>
  <div class="secciones-admin">
    ${estado.secciones.map((s) => `
    <div class="fila" style="--grad:${gradDe(s.color)}">
      <span class="nav-icono"><span class="emoji-icono" aria-hidden="true">${escapar(s.icono)}</span></span>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(s.nombre)} ${s.visible ? "" : `<span class="etiqueta">Oculta</span>`}</div>
        <div class="fila-detalle">${s.es_sistema ? "De serie" : PLANTILLAS[s.plantilla] || ""}</div>
      </div>
      <span class="fila-acciones">
        <button class="btn suave" type="button" data-accion="mover-seccion" data-id="${s.id}" data-direccion="-1" aria-label="Subir ${escapar(s.nombre)}">↑</button>
        <button class="btn suave" type="button" data-accion="mover-seccion" data-id="${s.id}" data-direccion="1" aria-label="Bajar ${escapar(s.nombre)}">↓</button>
        ${["inicio", "ayuda"].includes(s.slug) ? "" : `<button class="btn suave" type="button"
          data-accion="ocultar-seccion" data-id="${s.id}" data-visible="${s.visible ? "0" : "1"}">
          ${s.visible ? "Ocultar" : "Mostrar"}</button>`}
        ${s.es_sistema ? "" : `<button class="btn peligro" type="button"
          data-accion="borrar-seccion" data-id="${s.id}" data-nombre="${escapar(s.nombre)}">Borrar</button>`}
      </span>
    </div>`).join("")}
  </div>
  <form id="form-nueva-seccion" class="form-tarjeta" style="margin-top:1.4rem">
    <h2 style="margin-top:0">➕ Añadir una sección nueva</h2>
    <div class="form-fila">
      <div class="campo"><label for="seccion-nombre">Nombre</label>
        <input id="seccion-nombre" name="nombre" placeholder="Por ejemplo: Mascotas" required maxlength="40"></div>
      <div class="campo"><label for="seccion-plantilla">¿Cómo funciona?</label>
        <select id="seccion-plantilla" name="plantilla">
          ${Object.entries(PLANTILLAS).map(([valor, texto]) =>
            `<option value="${valor}">${texto}</option>`).join("")}
        </select></div>
      <div class="campo pequeno"><label for="seccion-color">Color</label>
        <select id="seccion-color" name="color">
          ${COLORES_PERFIL.map((c) => `<option value="${c}">${c}</option>`).join("")}
        </select></div>
    </div>
    <fieldset class="dias" style="margin:.9rem 0">
      <legend>Icono</legend>
      ${EMOJIS_SECCION.map((e, i) => `<label class="emoji-opcion">
        <input type="radio" name="icono" value="${e}" ${i === 1 ? "checked" : ""}> ${e}</label>`).join("")}
    </fieldset>
    <button type="submit" class="btn primario enorme">Aplicar: crear la sección</button>
  </form>

  <h2 class="seccion-titulo">🔄 Actualizaciones</h2>
  <article class="tarjeta">
    <p style="margin-top:0">Versión instalada en tu servidor:
    <strong>${escapar(estado.version || "0.4.0")}</strong></p>
    <div class="barra-acciones">
      <button class="btn primario" type="button" data-accion="comprobar-actualizacion">
        Comprobar si hay versión nueva</button>
    </div>
    <div id="resultado-actualizacion" aria-live="polite"></div>
    <p class="texto-suave">Actualizar el servidor es pegar un comando en tu
    Proxmox (<code>./actualizar.sh</code>); nadie pierde su sesión ni sus
    datos. La web del iPhone se actualiza sola y la app Android de tus
    padres avisa en pantalla. Guía completa en <em>docs/actualizar.md</em>
    del proyecto.</p>
  </article>

  <h2 class="seccion-titulo">💾 Copia de seguridad</h2>
  <article class="tarjeta">
    <p style="margin-top:0">Descarga una copia de todo o restaura una anterior.</p>
    <div class="barra-acciones">
      <button class="btn primario" type="button" data-accion="exportar">⬇ Descargar copia</button>
      <label class="btn suave" for="archivo-copia">⬆ Restaurar una copia</label>
      <input id="archivo-copia" type="file" accept="application/json,.json" class="sr-solo">
    </div>
  </article>`;
}

const VISTAS = {
  inicio: vistaInicio, compra: vistaCompra, tareas: vistaTareas,
  recordatorios: vistaRecordatorios, notas: vistaNotas,
  familia: vistaFamilia, ayuda: vistaAyuda, perfil: vistaPerfil,
  administrar: vistaAdministrar,
};

/* ---------- Enrutado por hash (#/compra, #/recordatorios…) ---------- */
function rutaDesdeHash() {
  const ruta = location.hash.replace(/^#\/?/, "").split(/[/?]/)[0];
  /* Rutas que ya no existen (p. ej. la antigua de estado del servidor)
     llevan al inicio en vez de dejar la pantalla en blanco. Las secciones
     personalizadas tienen su propia ruta con su nombre. */
  if (VISTAS[ruta]) return ruta;
  if (estado.secciones.some((s) => s.slug === ruta && !s.es_sistema)) return ruta;
  return ruta || "inicio";
}
function pintarVista({ enfocar = false } = {}) {
  const vista = $("#vista");
  const seccion = estado.secciones.find((s) => s.slug === estado.ruta && !s.es_sistema);
  vista.innerHTML = !estado.cargado ? skeletons()
    : VISTAS[estado.ruta] ? VISTAS[estado.ruta]()
    : seccion ? vistaSeccion(seccion)
    : vistaInicio();
  const nombreVista = estado.ruta === "perfil" ? "Mi perfil"
    : estado.ruta === "administrar" ? "Administrar"
    : seccion ? seccion.nombre : appPorRuta(estado.ruta).nombre;
  document.title = `${nombreVista} · CasaPanel Homelab`;
  pintarNavegacion();
  if (enfocar) {
    const titulo = $("[data-titulo-vista]", vista);
    if (titulo) titulo.focus({ preventScroll: true });
  }
}
window.addEventListener("hashchange", async () => {
  estado.ruta = rutaDesdeHash();
  estado.editando = null;
  cerrarHoja();
  window.scrollTo({ top: 0 });
  pintarVista({ enfocar: true });
  const seccion = estado.secciones.find((s) => s.slug === estado.ruta && !s.es_sistema);
  if (seccion && estado.cargado) {
    try {
      const r = await api(`/api/secciones/${seccion.slug}/items`);
      estado.itemsSeccion[seccion.slug] = r.items;
      pintarVista();
    } catch (error) { toast(error.message); }
  }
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
/* Borrar devuelve el elemento borrado: «Deshacer» lo vuelve a crear tal cual. */
const RECREAR = {
  compra: (i) => post("/api/shopping", { nombre: i.nombre, cantidad: i.cantidad,
    categoria: i.categoria, comprado: i.comprado }),
  tarea: (i) => post("/api/tasks", { titulo: i.titulo, responsable: i.responsable,
    fecha: i.fecha, completada: i.completada }),
  recordatorio: (i) => post("/api/reminders", { titulo: i.titulo, hora: i.hora,
    dias: i.dias, nota: i.nota, activo: i.activo }),
  nota: (i) => post("/api/notes", { titulo: i.titulo, contenido: i.contenido, fijada: i.fijada }),
  contacto: (i) => post("/api/contacts", { nombre: i.nombre, telefono: i.telefono, nota: i.nota }),
};
const RUTAS_API = { compra: "shopping", tarea: "tasks", recordatorio: "reminders",
  nota: "notes", contacto: "contacts" };
async function borrarConDeshacer(tipo, id, mensaje) {
  const r = await borrar(`/api/${RUTAS_API[tipo]}/${id}`);
  await cargarDatos(); pintarVista();
  toast(mensaje, async () => {
    await RECREAR[tipo](r.item);
    await cargarDatos(); pintarVista();
    toast("Recuperado 👍");
  });
}
const ACCIONES = {
  "toggle-compra": async (id) => { await post(`/api/shopping/${id}/toggle`); },
  "borrar-compra": (id) => borrarConDeshacer("compra", id, "Producto borrado"),
  "borrar-comprados": async () => {
    const r = await borrar("/api/shopping/comprados");
    await cargarDatos(); pintarVista();
    if (!r.borrados) { toast("No había nada comprado"); return; }
    toast(`Borrados ${r.borrados} productos comprados`, async () => {
      for (const item of r.items) await RECREAR.compra(item);
      await cargarDatos(); pintarVista();
      toast("Recuperados 👍");
    });
  },
  "toggle-tarea": async (id) => { await post(`/api/tasks/${id}/toggle`); },
  "borrar-tarea": (id) => borrarConDeshacer("tarea", id, "Tarea borrada"),
  "toggle-recordatorio": async (id) => {
    const r = await post(`/api/reminders/${id}/toggle`);
    toast(r.item.activo ? "Recordatorio activado" : "Recordatorio en pausa");
  },
  "hecho-recordatorio": async (id, boton) => {
    const hecho = boton.dataset.hecho === "1";
    await post(`/api/reminders/${id}/hecho`, { hecho });
    toast(hecho ? "¡Hecho! 🎉 Hasta mañana." : "Marcado como pendiente otra vez");
  },
  "borrar-recordatorio": (id) => borrarConDeshacer("recordatorio", id, "Recordatorio borrado"),
  "borrar-nota": (id) => borrarConDeshacer("nota", id, "Nota quitada"),
  "borrar-contacto": (id) => borrarConDeshacer("contacto", id, "Contacto borrado"),
  "editar": async (id, boton) => {
    estado.editando = { tipo: boton.dataset.tipo, id: Number(id) };
    pintarVista();
    const primero = $("#vista form.editar input");
    if (primero) { primero.focus(); primero.select?.(); }
  },
  "cancelar-editar": async () => { estado.editando = null; pintarVista(); },
  "limpiar-busqueda": async (id, boton) => {
    estado.busqueda[boton.dataset.tipo] = "";
    pintarVista();
  },
  "quitar-foto": async () => {
    const r = await borrar("/api/yo/foto");
    estado.usuario = r.usuario;
    pintarUsuarioCabecera();
    toast("Foto quitada");
  },
  "cerrar-sesion": async () => {
    await post("/api/logout", {});
    estado.usuario = null;
    estado.cargado = false;
    pintarUsuarioCabecera();
    mostrarLogin(true);
    toast("Sesión cerrada. ¡Hasta luego!");
  },
  "borrar-usuario": async (id, boton) => {
    if (boton.dataset.confirmado !== "1") {
      boton.dataset.confirmado = "1";
      const antes = boton.textContent;
      boton.textContent = "¿Seguro? Toca otra vez";
      setTimeout(() => { boton.dataset.confirmado = ""; boton.textContent = antes; }, 4000);
      return;
    }
    await borrar(`/api/usuarios/${id}`);
    toast("Cuenta borrada");
  },
  "toggle-generico": async (id, boton) => {
    await post(`/api/secciones/${boton.dataset.slug}/items/${id}/toggle`, {});
    const r = await api(`/api/secciones/${boton.dataset.slug}/items`);
    estado.itemsSeccion[boton.dataset.slug] = r.items;
  },
  "hecho-generico": async (id, boton) => {
    await post(`/api/secciones/${boton.dataset.slug}/items/${id}/hecho`,
      { hecho: boton.dataset.hecho === "1" });
    const r = await api(`/api/secciones/${boton.dataset.slug}/items`);
    estado.itemsSeccion[boton.dataset.slug] = r.items;
    toast(boton.dataset.hecho === "1" ? "¡Hecho! 🎉" : "Marcado como pendiente");
  },
  "borrar-generico": async (id, boton) => {
    const slug = boton.dataset.slug;
    const r = await borrar(`/api/secciones/${slug}/items/${id}`);
    const lista = await api(`/api/secciones/${slug}/items`);
    estado.itemsSeccion[slug] = lista.items;
    await cargarDatos(); pintarVista();
    toast("Borrado", async () => {
      await post(`/api/secciones/${slug}/items`, {
        titulo: r.item.titulo, detalle: r.item.detalle,
        hora: r.item.hora, telefono: r.item.telefono,
      });
      const otra = await api(`/api/secciones/${slug}/items`);
      estado.itemsSeccion[slug] = otra.items;
      await cargarDatos(); pintarVista();
    });
  },
  "mover-seccion": async (id, boton) => {
    const r = await post(`/api/secciones/${id}/mover`,
      { direccion: Number(boton.dataset.direccion) });
    estado.secciones = r.items;
  },
  "ocultar-seccion": async (id, boton) => {
    await parche(`/api/secciones/${id}`, { visible: boton.dataset.visible === "1" });
    toast(boton.dataset.visible === "1" ? "Sección visible para todos" : "Sección oculta");
  },
  "borrar-seccion": async (id, boton) => {
    if (boton.dataset.confirmado !== "1") {
      boton.dataset.confirmado = "1";
      boton.textContent = "¿Seguro? Toca otra vez";
      setTimeout(() => { boton.dataset.confirmado = ""; boton.textContent = "Borrar"; }, 4000);
      return;
    }
    await borrar(`/api/secciones/${id}`);
    toast("Sección borrada");
  },
  "comprobar-actualizacion": async () => {
    const caja = $("#resultado-actualizacion");
    caja.innerHTML = "<p>Comprobando en GitHub…</p>";
    try {
      if (DEMO) {
        caja.innerHTML = "<p>🧪 En la demo no se comprueba de verdad. En tu servidor, aquí verás si hay versión nueva.</p>";
        return;
      }
      const respuesta = await fetch(
        "https://api.github.com/repos/arturorcespain/casapanel-homelab/releases/latest",
        { headers: { Accept: "application/vnd.github+json" } });
      if (respuesta.status === 404) {
        caja.innerHTML = "<p>✅ Todavía no hay ninguna versión publicada en GitHub Releases: tienes la última.</p>";
        return;
      }
      if (!respuesta.ok) throw new Error("GitHub no ha respondido.");
      const release = await respuesta.json();
      const nueva = String(release.tag_name || "").replace(/^v/, "");
      const actual = estado.version || "0.4.0";
      caja.innerHTML = nueva && nueva !== actual
        ? `<p>🎉 <strong>Hay una versión nueva: ${escapar(nueva)}</strong>
           (tienes la ${escapar(actual)}).</p>
           <p>${escapar(release.name || "")}</p>
           <p>Para actualizar, en tu Proxmox pega un comando:
           <code>./actualizar.sh</code> y listo: nadie pierde sesión ni datos.
           <a href="${escapar(release.html_url)}" target="_blank" rel="noopener">Ver novedades</a></p>`
        : `<p>✅ Ya tienes la última versión (${escapar(actual)}).</p>`;
    } catch (error) {
      caja.innerHTML = `<p class="error">No se ha podido comprobar (${escapar(error.message)}).
        Revisa la conexión de tu servidor.</p>`;
    }
  },
  "exportar": async () => {
    const r = await api("/api/export");
    const blob = new Blob([JSON.stringify(r.datos, null, 2)], { type: "application/json" });
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blob);
    enlace.download = `casapanel-copia-${new Date().toISOString().slice(0, 10)}.json`;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 4000);
    toast("Copia descargada ⬇");
  },
};
$("#vista").addEventListener("click", async (evento) => {
  const boton = evento.target.closest("button[data-accion]");
  if (!boton) return;
  const accion = ACCIONES[boton.dataset.accion];
  if (!accion) return;
  boton.disabled = true;
  try {
    await accion(boton.dataset.id, boton);
    /* Las acciones de borrar/editar/buscar ya repintan; el resto refresca. */
    if (!["borrar-compra", "borrar-comprados", "borrar-tarea", "borrar-recordatorio",
          "borrar-nota", "borrar-contacto", "editar", "cancelar-editar",
          "limpiar-busqueda", "exportar", "cerrar-sesion"].includes(boton.dataset.accion)) {
      await cargarDatos();
      pintarVista();
    }
  } catch (error) {
    toast(error.message);
    boton.disabled = false;
  }
});
/* Buscadores: filtran al escribir sin perder el foco ni el cursor. */
$("#vista").addEventListener("input", (evento) => {
  const campo = evento.target.closest("[data-buscar]");
  if (!campo) return;
  estado.busqueda[campo.dataset.buscar] = campo.value;
  const posicion = campo.selectionStart;
  pintarVista();
  const nuevo = $(`#buscar-${campo.dataset.buscar}`);
  if (nuevo) { nuevo.focus(); nuevo.setSelectionRange(posicion, posicion); }
});
/* Foto de perfil: se reduce en el propio navegador/app a 256 px JPEG
   antes de subirla, para no guardar fotos enormes en el servidor. */
$("#vista").addEventListener("change", async (evento) => {
  if (evento.target.id !== "foto-perfil") return;
  const archivo = evento.target.files[0];
  evento.target.value = "";
  if (!archivo) return;
  try {
    const foto = await reducirFoto(archivo);
    const r = await post("/api/yo/foto", { foto });
    estado.usuario = r.usuario;
    pintarUsuarioCabecera();
    await cargarDatos(); pintarVista();
    toast("Foto actualizada 📷");
  } catch (error) { toast(error.message); }
});
async function reducirFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Esa imagen no se ha podido leer."));
      img.src = url;
    });
    const lado = Math.min(imagen.width, imagen.height);
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = 256;
    lienzo.getContext("2d").drawImage(
      imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado,
      0, 0, 256, 256);
    return lienzo.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}
/* Restaurar copia: archivo elegido en Ayuda, con confirmación. */
$("#vista").addEventListener("change", async (evento) => {
  if (evento.target.id !== "archivo-copia") return;
  const archivo = evento.target.files[0];
  evento.target.value = "";
  if (!archivo) return;
  try {
    const datos = JSON.parse(await archivo.text());
    const resumen = ["compra", "tareas", "recordatorios", "notas", "contactos"]
      .map((clave) => `${(datos[clave] || []).length} ${clave}`).join(", ");
    if (!confirm(`Se van a sustituir los datos actuales por los de la copia (${resumen}). ¿Seguro?`)) return;
    await post("/api/import", { datos });
    estado.editando = null;
    await cargarDatos(); pintarVista();
    toast("Copia restaurada 🎉");
  } catch (error) {
    toast(error instanceof SyntaxError ? "Ese archivo no es una copia válida." : error.message);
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
  "form-editar-compra": async (f, form) => {
    await parche(`/api/shopping/${form.dataset.id}`, {
      nombre: f.get("nombre"), cantidad: f.get("cantidad"),
      categoria: f.get("categoria") || "General",
    });
    estado.editando = null;
    toast("Producto actualizado");
  },
  "form-tareas": async (f) => {
    await post("/api/tasks", {
      titulo: f.get("titulo"), responsable: f.get("responsable"),
      fecha: f.get("fecha") || null,
    });
    toast("Tarea añadida ✅");
  },
  "form-editar-tarea": async (f, form) => {
    await parche(`/api/tasks/${form.dataset.id}`, {
      titulo: f.get("titulo"), responsable: f.get("responsable"),
      fecha: f.get("fecha") || null,
    });
    estado.editando = null;
    toast("Tarea actualizada");
  },
  "form-recordatorios": async (f) => {
    await post("/api/reminders", {
      titulo: f.get("titulo"), hora: f.get("hora"), nota: f.get("nota"),
      dias: f.getAll("dia").map(Number),
    });
    toast("Recordatorio guardado ⏰");
  },
  "form-editar-recordatorio": async (f, form) => {
    await parche(`/api/reminders/${form.dataset.id}`, {
      titulo: f.get("titulo"), hora: f.get("hora"), nota: f.get("nota"),
      dias: f.getAll("dia").map(Number),
    });
    estado.editando = null;
    toast("Recordatorio actualizado");
  },
  "form-notas": async (f) => {
    await post("/api/notes", {
      titulo: f.get("titulo"), contenido: f.get("contenido"),
      fijada: f.get("fijada") === "on",
    });
    toast("Nota pegada 📝");
  },
  "form-editar-nota": async (f, form) => {
    await parche(`/api/notes/${form.dataset.id}`, {
      titulo: f.get("titulo"), contenido: f.get("contenido"),
      fijada: f.get("fijada") === "on",
    });
    estado.editando = null;
    toast("Nota actualizada");
  },
  "form-contactos": async (f) => {
    await post("/api/contacts", {
      nombre: f.get("nombre"), telefono: f.get("telefono"), nota: f.get("nota"),
    });
    toast("Contacto guardado 📞");
  },
  "form-generico": async (f, form) => {
    const slug = form.dataset.slug;
    await post(`/api/secciones/${slug}/items`, {
      titulo: f.get("titulo"), detalle: f.get("detalle") || "",
      hora: f.get("hora") || undefined, telefono: f.get("telefono") || undefined,
    });
    const r = await api(`/api/secciones/${slug}/items`);
    estado.itemsSeccion[slug] = r.items;
    toast("Añadido 👍");
  },
  "form-nueva-seccion": async (f) => {
    const r = await post("/api/secciones", {
      nombre: f.get("nombre"), icono: f.get("icono"),
      color: f.get("color"), plantilla: f.get("plantilla"),
    });
    toast(`Sección «${r.item.nombre}» creada 🎉 Ya la ve toda la familia.`);
  },
  "form-perfil": async (f) => {
    const r = await parche("/api/yo", { nombre: f.get("nombre"), color: f.get("color") });
    estado.usuario = r.usuario;
    pintarUsuarioCabecera();
    toast("Perfil guardado");
  },
  "form-contrasena": async (f) => {
    await post("/api/yo/contrasena", { actual: f.get("actual"), nueva: f.get("nueva") });
    toast("Contraseña cambiada 🔑");
  },
  "form-nueva-cuenta": async (f) => {
    const r = await post("/api/usuarios", {
      nombre: f.get("nombre"), usuario: f.get("usuario"), contrasena: f.get("contrasena"),
    });
    toast(`Cuenta de ${r.usuario.nombre} creada 🎉`);
  },
  "form-editar-contacto": async (f, form) => {
    await parche(`/api/contacts/${form.dataset.id}`, {
      nombre: f.get("nombre"), telefono: f.get("telefono"), nota: f.get("nota"),
    });
    estado.editando = null;
    toast("Contacto actualizado");
  },
};
$("#vista").addEventListener("submit", async (evento) => {
  if (evento.target.classList.contains("form-reset")) {
    evento.preventDefault();
    const f = new FormData(evento.target);
    try {
      await post(`/api/usuarios/${evento.target.dataset.id}/contrasena`,
        { nueva: f.get("nueva") });
      toast("Contraseña restablecida. Dísela y que la cambie en su perfil.");
      evento.target.reset();
    } catch (error) { toast(error.message); }
    return;
  }
  const enviar = FORMULARIOS[evento.target.id];
  if (!enviar) return;
  evento.preventDefault();
  const boton = evento.target.querySelector('button[type="submit"]');
  if (boton) boton.disabled = true;
  try {
    await enviar(new FormData(evento.target), evento.target);
    await cargarDatos();
    pintarVista();
    if (!evento.target.id.startsWith("form-editar")) {
      const primero = $("#vista form input:not([type=search])");
      if (primero) primero.focus();
    }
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
  if (estado.editando) return;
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
  if (DEMO) {
    $("#banner-demo").classList.remove("oculto");
    pintarSelectorDemo();
  }
  pintarVista();
  try {
    const auth = await api("/api/auth/status");
    estado.usuario = auth.usuario;
    estado.version = auth.version || "";
    pintarUsuarioCabecera();
    if (!auth.hay_usuarios) { mostrarLogin(false); return; }
    if (!auth.autenticado) { mostrarLogin(true); return; }
    ocultarLogin();
    await refrescar();
  } catch (_) {
    marcarConexion(false);
  }
})();

/* En la demo se puede cambiar de persona para ver el saludo y las
   atribuciones como los vería cada uno. */
function pintarSelectorDemo() {
  const banner = $("#banner-demo");
  banner.innerHTML = `🧪 <strong>Modo demo</strong> · datos de ejemplo, nada se guarda
    <span class="demo-usuarios">Ver como:
    ${demo.usuarios.map((u) => `<button type="button" class="demo-usuario ${u.id === demo.usuarioActual ? "activo" : ""}"
      data-demo-usuario="${u.id}">${avatarHtml(u, "mini")} ${escapar(u.nombre)}</button>`).join("")}
    </span>`;
  banner.querySelectorAll("[data-demo-usuario]").forEach((boton) => {
    boton.addEventListener("click", async () => {
      demo.usuarioActual = Number(boton.dataset.demoUsuario);
      estado.usuario = demoUsuario();
      pintarSelectorDemo();
      pintarUsuarioCabecera();
      await refrescar();
      toast(`Ahora ves CasaPanel como ${estado.usuario.nombre}`);
    });
  });
}
