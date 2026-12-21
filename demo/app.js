"use strict";
/* CasaPanel Homelab 0.6.0 — SPA familiar sin dependencias.
   Cuentas por persona con foto, saludo según quién entra, «creado por»
   en cada tarjeta y actividad de la familia, como una red social de casa.
   Cada aplicación tiene su propia página con ruta hash compartible:
   #/inicio #/compra #/tareas #/recordatorios #/notas #/familia #/sorteos
   #/calendario #/menu #/casa #/ayuda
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
  sorteos: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.4" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.4" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.4" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.4" fill="currentColor"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8" cy="14" r="1.2" fill="currentColor"/><circle cx="12" cy="14" r="1.2" fill="currentColor"/><circle cx="16" cy="17.5" r="1.2" fill="currentColor"/>',
  menu: '<path d="M6 3v7M3.5 3v4a2.5 2.5 0 0 0 5 0V3M6 10v11"/><path d="M17 3c-1.8 1.6-2.5 4-2.5 6.5 0 2 .8 3 2.5 3V21M17 3v9.5"/>',
  casa: '<path d="M14.5 6.5a4 4 0 0 1 5.6-3.6l-3 3 1.4 2.8 3.2-.8a4 4 0 0 1-5.2 4.4L8 20.8a2.1 2.1 0 0 1-3-3l8.5-8.5a4 4 0 0 1 1-2.8Z"/>',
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
  { ruta: "sorteos", color: "#0ea5e9", nombre: "Sorteos", icono: "sorteos",
    grad: "linear-gradient(135deg,#0ea5e9,#6366f1)",
    descripcion: "A quién le toca cada cosa, sin discusiones y con historial." },
  { ruta: "calendario", color: "#6366f1", nombre: "Calendario", icono: "calendario",
    grad: "linear-gradient(135deg,#6366f1,#0ea5e9)",
    descripcion: "Todo el mes de casa en una sola vista." },
  { ruta: "menu", color: "#f59e0b", nombre: "Menú", icono: "menu",
    grad: "linear-gradient(135deg,#f59e0b,#22c55e)",
    descripcion: "Qué se come esta semana, y a la compra con un toque." },
  { ruta: "casa", color: "#14b8a6", nombre: "Casa al día", icono: "casa",
    grad: "linear-gradient(135deg,#14b8a6,#22c55e)",
    descripcion: "Caldera, ITV, seguros y documentos: que no caduque nada." },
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
  fechas: "Fechas especiales con cuenta atrás (cumpleaños, aniversarios…)",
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
  fraseDia: "",
  insignias: [],
  buscarGlobal: { q: "", items: null, cargando: false },
  personalizandoInicio: false,
  sorteos: [], /* sorteos con resultado actual e historial */
  menu: [], /* menú semanal: comida y cena por día */
  vencimientos: [], /* Casa al día: mantenimiento y documentos */
  tiempoConfig: { ciudad: "", latitud: null, longitud: null },
  tiempoDatos: null, /* pronóstico de hoy (Open-Meteo, con caché) */
  calendarioDesplazamiento: 0, /* meses desde el mes actual */
  calendarioDia: null, /* día elegido en el calendario */
  diasEspeciales: [], /* próximos de las secciones «fechas» */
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

function fechaDemo(dias) {
  const f = new Date(); f.setDate(f.getDate() + dias);
  return f.toLocaleDateString("sv-SE");
}
const demo = {
  siguienteId: 100,
  /* Usuarios de ejemplo: en la demo puedes cambiar de persona y ver cómo
     cambia el saludo y quién ha creado cada cosa. Sin contraseñas reales. */
  usuarios: [
    { id: 1, nombre: "Arturo", usuario: "arturo", rol: "admin", color: "#6366f1", tiene_foto: false, foto_url: null,
      frase: "El servidor de casa, a tu servicio 🖥️", acento: "#6366f1",
      preferencias: { mostrarActividad: true, mostrarResumen: true,
        ordenInicio: ["resumen", "dias", "sorteo", "actividad", "apps"] } },
    { id: 2, nombre: "Mamá", usuario: "mama", rol: "familia", color: "#ec4899", tiene_foto: false, foto_url: null,
      frase: "Hoy se come en familia 🍲", acento: "#ec4899",
      preferencias: { mostrarActividad: false, mostrarResumen: true,
        ordenInicio: ["resumen", "dias", "apps", "sorteo", "actividad"] } },
    { id: 3, nombre: "Papá", usuario: "papa", rol: "familia", color: "#22c55e", tiene_foto: false, foto_url: null,
      frase: "Sin prisa, pero sin pausa 🚶", acento: "#22c55e",
      preferencias: { mostrarActividad: true, mostrarResumen: false,
        ordenInicio: ["dias", "resumen", "actividad", "sorteo", "apps"] } },
  ],
  frases: [
    "En casa, todo sabe mejor. 🏠",
    "Hoy es un buen día para llamar a alguien de la familia. 📞",
    "Un café, una sonrisa y a por el día. ☕",
    "La casa se hace entre todos, un poquito cada día. ❤️",
    "Que no falte pan ni buena compañía. 🥖",
  ],
  usuarioActual: 1,
  secciones: [
    { id: 1, slug: "inicio", nombre: "Inicio", icono: "🏠", color: "#6366f1", plantilla: "sistema", visible: true, orden: 0, es_sistema: true },
    { id: 2, slug: "compra", nombre: "Compra", icono: "🛒", color: "#22c55e", plantilla: "sistema", visible: true, orden: 1, es_sistema: true },
    { id: 3, slug: "tareas", nombre: "Tareas", icono: "✅", color: "#f59e0b", plantilla: "sistema", visible: true, orden: 2, es_sistema: true },
    { id: 4, slug: "recordatorios", nombre: "Recordatorios", icono: "⏰", color: "#ec4899", plantilla: "sistema", visible: true, orden: 3, es_sistema: true },
    { id: 5, slug: "notas", nombre: "Notas", icono: "📝", color: "#a855f7", plantilla: "sistema", visible: true, orden: 4, es_sistema: true },
    { id: 6, slug: "familia", nombre: "Familia", icono: "👨‍👩‍👦", color: "#ef4444", plantilla: "sistema", visible: true, orden: 5, es_sistema: true },
    { id: 7, slug: "sorteos", nombre: "Sorteos", icono: "🎲", color: "#0ea5e9", plantilla: "sistema", visible: true, orden: 6, es_sistema: true },
    { id: 8, slug: "calendario", nombre: "Calendario", icono: "🗓️", color: "#6366f1", plantilla: "sistema", visible: true, orden: 7, es_sistema: true },
    { id: 9, slug: "menu", nombre: "Menú", icono: "🍽️", color: "#f59e0b", plantilla: "sistema", visible: true, orden: 8, es_sistema: true },
    { id: 10, slug: "casa", nombre: "Casa al día", icono: "🔧", color: "#14b8a6", plantilla: "sistema", visible: true, orden: 9, es_sistema: true },
    { id: 11, slug: "ayuda", nombre: "Ayuda", icono: "❓", color: "#14b8a6", plantilla: "sistema", visible: true, orden: 10, es_sistema: true },
    { id: 12, slug: "mascotas", nombre: "Mascotas", icono: "🐶", color: "#22c55e", plantilla: "lista", visible: true, orden: 11, es_sistema: false, creado_por: 1 },
    { id: 13, slug: "cumpleanos", nombre: "Cumpleaños", icono: "🎂", color: "#f59e0b", plantilla: "fechas", visible: true, orden: 12, es_sistema: false, creado_por: 2 },
  ],
  itemsSeccion: {
    mascotas: [
      { id: 1, creado_por: 2, titulo: "Comprar pienso", detalle: "El de siempre", hecho: false, fecha: null },
      { id: 2, creado_por: 3, hecho_por: 1, titulo: "Paseo de la mañana", detalle: "", hecho: true, fecha: null },
    ],
    cumpleanos: [
      { id: 3, creado_por: 2, titulo: "Cumpleaños de la abuela", detalle: "Llevar la tarta de manzana", hecho: false, fecha: fechaDemo(0) },
      { id: 4, creado_por: 1, titulo: "Cumpleaños de Mamá", detalle: "Reservar en su restaurante favorito", hecho: false, fecha: fechaDemo(12) },
      { id: 5, creado_por: 2, titulo: "Cumpleaños de Papá", detalle: "", hecho: false, fecha: fechaDemo(40) },
      { id: 6, creado_por: 3, titulo: "Aniversario de boda", detalle: "Flores, como cada año", hecho: false, fecha: fechaDemo(-5) },
    ],
  },
  actividad: [
    { id: 3, usuario_id: 2, accion: "crear", tipo: "shopping", texto: "añadió «Leche» a la compra", creado_en: new Date(Date.now() - 36e5).toISOString() },
    { id: 2, usuario_id: 1, accion: "crear", tipo: "tasks", texto: "creó la tarea «Comprar pilas para el mando»", creado_en: new Date(Date.now() - 72e5).toISOString() },
    { id: 1, usuario_id: 3, accion: "hecho", tipo: "reminders", texto: "marcó hecho «Paseo de la tarde»", creado_en: new Date(Date.now() - 864e5).toISOString() },
  ],
  compra: [
    { id: 1, creado_por: 2, nombre: "Leche", cantidad: "2", categoria: "Lácteos", comprado: false, favorito: true },
    { id: 2, creado_por: 2, nombre: "Huevos", cantidad: "12", categoria: "Frescos", comprado: false, favorito: true },
    { id: 3, creado_por: 1, nombre: "Pan integral", cantidad: "1 barra", categoria: "Panadería", comprado: false, favorito: false },
    { id: 4, creado_por: 3, nombre: "Manzanas", cantidad: "1 kg", categoria: "Fruta y verdura", comprado: false, favorito: false },
    { id: 5, creado_por: 1, hecho_por: 3, nombre: "Detergente", cantidad: "", categoria: "Limpieza", comprado: true, favorito: true },
  ],
  tareas: [
    { id: 1, creado_por: 2, titulo: "Regar las plantas del balcón", responsable: "Mamá", responsable_id: 2, fecha: fechaDemo(0), completada: false, prioridad: "alta", repetir: "semanal" },
    { id: 2, creado_por: 1, titulo: "Comprar pilas para el mando", responsable: "Arturo", responsable_id: 1, fecha: null, completada: false, prioridad: "normal", repetir: "" },
    { id: 3, creado_por: 3, titulo: "Ordenar el trastero", responsable: "Familia", responsable_id: null, fecha: fechaDemo(6), completada: false, prioridad: "baja", repetir: "" },
    { id: 4, creado_por: 2, hecho_por: 1, titulo: "Sacar la basura", responsable: "", responsable_id: null, fecha: null, completada: true, prioridad: "normal", repetir: "diaria" },
  ],
  recordatorios: [
    { id: 1, creado_por: 1, titulo: "Pastilla de la mañana", hora: "09:00", dias: [0, 1, 2, 3, 4, 5, 6], nota: "Con un vaso de agua", activo: true, ultimo_hecho: null, hecho_hoy: false, pospuesto_hasta: null },
    { id: 2, creado_por: 3, titulo: "Paseo de la tarde", hora: "18:30", dias: [0, 1, 2, 3, 4], nota: "Media hora, sin prisa", activo: true, ultimo_hecho: null, hecho_hoy: false, pospuesto_hasta: null },
    { id: 3, creado_por: 1, titulo: "Pastilla de la noche", hora: "21:30", dias: [0, 1, 2, 3, 4, 5, 6], nota: "", activo: true, ultimo_hecho: null, hecho_hoy: false, pospuesto_hasta: null },
    { id: 4, creado_por: 2, titulo: "Llamada familiar del domingo", hora: "12:00", dias: [6], nota: "", activo: true, ultimo_hecho: null, hecho_hoy: false, pospuesto_hasta: null },
  ],
  notas: [
    { id: 1, creado_por: 1, titulo: "Bienvenidos a CasaPanel", contenido: "Esto es una demo con datos de ejemplo. Toca las tarjetas de colores y prueba a añadir cosas a la compra: no se guarda nada de verdad.", fijada: true, color: "amarilla", tiene_foto: false, foto_url: null },
    { id: 2, creado_por: 2, titulo: "Cumpleaños de la abuela", contenido: "Es hoy. Llevar la tarta de manzana.", fijada: false, color: "rosa", tiene_foto: false, foto_url: null },
    { id: 3, creado_por: 1, titulo: "Wifi de invitados", contenido: "Preguntar a Arturo antes de darla a nadie.", fijada: false, color: "", tiene_foto: false, foto_url: null },
  ],
  contactos: [
    { id: 1, creado_por: null, nombre: "Emergencias", telefono: "112", nota: "Número general de emergencias en España" },
    { id: 2, creado_por: 1, nombre: "Centro de salud (ejemplo)", telefono: "900 000 000", nota: "En la instalación real irá el teléfono de verdad" },
    { id: 3, creado_por: 2, nombre: "Familiar de contacto (ejemplo)", telefono: "600 000 000", nota: "Para cualquier duda con el panel" },
  ],
  sorteos: [
    { id: 1, creado_por: 1, nombre: "¿Quién friega hoy?", icono: "🍽️", color: "#0ea5e9",
      frecuencia: "diaria", modo: "rueda", visible: true, orden: 1, participantes: [1, 2, 3],
      historial: [
        { id: 13, periodo: `dia-${fechaDemo(0)}`, fecha: fechaDemo(0), user_id: 2, estado: "vigente", hecho: false, hecho_por: null, creado_por: 1 },
        { id: 12, periodo: `dia-${fechaDemo(-1)}`, fecha: fechaDemo(-1), user_id: 1, estado: "vigente", hecho: true, hecho_por: 1, creado_por: 1 },
        { id: 11, periodo: `dia-${fechaDemo(-2)}`, fecha: fechaDemo(-2), user_id: 3, estado: "vigente", hecho: true, hecho_por: 3, creado_por: 1 },
        { id: 10, periodo: `dia-${fechaDemo(-3)}`, fecha: fechaDemo(-3), user_id: 2, estado: "vigente", hecho: true, hecho_por: 2, creado_por: 1 },
      ] },
    { id: 2, creado_por: 1, nombre: "Sacar la basura", icono: "🗑️", color: "#22c55e",
      frecuencia: "diaria", modo: "rueda", visible: true, orden: 2, participantes: [1, 3],
      historial: [
        { id: 21, periodo: `dia-${fechaDemo(0)}`, fecha: fechaDemo(0), user_id: 3, estado: "vigente", hecho: false, hecho_por: null, creado_por: 1 },
        { id: 20, periodo: `dia-${fechaDemo(-1)}`, fecha: fechaDemo(-1), user_id: 1, estado: "vigente", hecho: true, hecho_por: 1, creado_por: 1 },
      ] },
    { id: 3, creado_por: 2, nombre: "Cocinar el domingo", icono: "🍳", color: "#f59e0b",
      frecuencia: "semanal", modo: "azar", visible: true, orden: 3, participantes: [1, 2, 3],
      historial: [
        { id: 31, periodo: "semana-actual", fecha: fechaDemo(0), user_id: 2, estado: "vigente", hecho: false, hecho_por: null, creado_por: 2 },
        { id: 30, periodo: "semana-pasada", fecha: fechaDemo(-7), user_id: 1, estado: "vigente", hecho: true, hecho_por: 1, creado_por: 2 },
      ] },
    { id: 4, creado_por: 1, nombre: "Elegir película", icono: "🎬", color: "#a855f7",
      frecuencia: "manual", modo: "azar", visible: true, orden: 4, participantes: [1, 2, 3],
      historial: [
        { id: 41, periodo: "manual-ejemplo", fecha: fechaDemo(-2), user_id: 3, estado: "vigente", hecho: true, hecho_por: 3, creado_por: 1 },
      ] },
  ],
  menu: [
    { id: 1, creado_por: 2, dia: 0, momento: "comida", plato: "Lentejas con verduras", ingredientes: "Lentejas\nZanahorias\nCebolla" },
    { id: 2, creado_por: 2, dia: 0, momento: "cena", plato: "Tortilla de patatas", ingredientes: "Huevos\nPatatas" },
    { id: 3, creado_por: 1, dia: 2, momento: "comida", plato: "Pollo al horno", ingredientes: "Pollo\nLimones\nRomero" },
    { id: 4, creado_por: 3, dia: 4, momento: "cena", plato: "Pizza casera", ingredientes: "Masa de pizza\nMozzarella\nTomate frito" },
    { id: 5, creado_por: 2, dia: 6, momento: "comida", plato: "Paella en familia", ingredientes: "Arroz\nGambas\nPimiento rojo" },
  ],
  vencimientos: [
    { id: 1, creado_por: 1, titulo: "Revisión de la caldera", categoria: "Casa", fecha: fechaDemo(18), nota: "Llamar al técnico de siempre", avisar_dias: 30, renovar_meses: 12, orden: 1 },
    { id: 2, creado_por: 3, titulo: "ITV del coche", categoria: "Coche", fecha: fechaDemo(45), nota: "", avisar_dias: 30, renovar_meses: 12, orden: 2 },
    { id: 3, creado_por: 2, titulo: "Seguro de la casa", categoria: "Seguros", fecha: fechaDemo(90), nota: "Comparar precio antes de renovar", avisar_dias: 45, renovar_meses: 12, orden: 3 },
    { id: 4, creado_por: 1, titulo: "DNI de Mamá (ejemplo)", categoria: "Documentos", fecha: fechaDemo(200), nota: "Pedir cita con tiempo", avisar_dias: 60, renovar_meses: 120, orden: 4 },
  ],
  tiempo: { ciudad: "Madrid", latitud: 40.4168, longitud: -3.7038 },
};

function demoProximos() {
  const ahora = new Date();
  const salida = [];
  for (const r of demo.recordatorios) {
    if (!r.activo) continue;
    if (r.pospuesto_hasta && new Date(r.pospuesto_hasta) > ahora) {
      const hasta = new Date(r.pospuesto_hasta);
      salida.push({
        id: r.id, titulo: r.titulo, nota: r.nota, cuando: "pospuesto",
        hora: hasta.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
        fecha_hora: hasta.toISOString(), pospuesto_hasta: r.pospuesto_hasta,
      });
      continue;
    }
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
        categoria: c.categoria || "General", comprado: Boolean(c.comprado),
        favorito: Boolean(c.favorito) }) },
    tasks: { lista: () => demo.tareas, fijar: (v) => { demo.tareas = v; },
      crear: (c) => ({ titulo: texto(c.titulo, "título"), responsable: c.responsable || "",
        responsable_id: c.responsable_id ?? null,
        fecha: c.fecha || null, completada: Boolean(c.completada),
        prioridad: ["alta", "normal", "baja"].includes(c.prioridad) ? c.prioridad : "normal",
        repetir: ["diaria", "semanal"].includes(c.repetir) ? c.repetir : "" }) },
    reminders: { lista: () => demo.recordatorios, fijar: (v) => { demo.recordatorios = v; },
      crear: (c) => {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.hora || "")) throw new Error("La hora debe tener formato HH:MM.");
        if (!Array.isArray(c.dias) || !c.dias.length) throw new Error("Elige al menos un día de la semana.");
        return { titulo: texto(c.titulo, "título"), hora: c.hora, dias: [...new Set(c.dias)].sort(),
          nota: c.nota || "", activo: c.activo !== false,
          ultimo_hecho: c.ultimo_hecho || null, hecho_hoy: Boolean(c.hecho_hoy),
          pospuesto_hasta: c.pospuesto_hasta || null };
      } },
    notes: { lista: () => demo.notas, fijar: (v) => { demo.notas = v; },
      crear: (c) => ({ titulo: texto(c.titulo, "título"), contenido: c.contenido || "",
        fijada: Boolean(c.fijada),
        color: ["amarilla", "rosa", "verde", "azul", "lila"].includes(c.color) ? c.color : "",
        tiene_foto: Boolean(c.tiene_foto), foto_url: c.foto_url || null }) },
    contacts: { lista: () => demo.contactos, fijar: (v) => { demo.contactos = v; },
      crear: (c) => ({ nombre: texto(c.nombre, "nombre"),
        telefono: texto(c.telefono, "teléfono"), nota: c.nota || "" }) },
  };
  if (ruta === "/api/auth/status") {
    return { ok: true, version: "0.6.0", hay_usuarios: true, autenticado: true, usuario: demoUsuario() };
  }
  if (ruta === "/api/login" || ruta === "/api/logout" || ruta === "/api/auth/registro") {
    return { ok: true, usuario: demoUsuario() };
  }
  if (ruta === "/api/yo" && metodo === "GET") return { ok: true, usuario: demoUsuario() };
  if (ruta === "/api/yo" && metodo === "PATCH") {
    const { preferencias, ...resto } = cuerpo;
    Object.assign(demoUsuario(), resto);
    if (preferencias) {
      demoUsuario().preferencias = { ...(demoUsuario().preferencias || {}), ...preferencias };
    }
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
      tiene_foto: false, foto_url: null, frase: "", acento: cuerpo.color || "#0ea5e9",
      preferencias: {} };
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
        hora: cuerpo.hora || null, telefono: cuerpo.telefono || "", hecho: false,
        fecha: cuerpo.fecha || null };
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
  /* ----- Contrato 0.6.0: sorteos, menú, vencimientos y tiempo ----- */
  const demoSorteo = (sorteo) => {
    const historial = [...sorteo.historial].sort((a, b) => b.id - a.id)
      .map((r) => {
        const elegido = demo.usuarios.find((u) => u.id === r.user_id);
        return demoEnriquecer({ ...r,
          elegido_nombre: elegido ? elegido.nombre : "Casa",
          elegido_color: elegido ? elegido.color : "#64748b",
          elegido_tiene_foto: Boolean(elegido && elegido.tiene_foto) });
      });
    return demoEnriquecer({ ...sorteo, historial,
      actual: historial.find((r) => r.estado === "vigente") || null });
  };
  const demoElegir = (sorteo) => {
    let candidatos = sorteo.participantes;
    if (sorteo.modo === "rueda") {
      const conteos = candidatos.map((uid) => [uid,
        sorteo.historial.filter((r) => r.user_id === uid && r.estado === "vigente").length]);
      const minimo = Math.min(...conteos.map(([, n]) => n));
      candidatos = conteos.filter(([, n]) => n === minimo).map(([uid]) => uid);
    }
    return candidatos[Math.floor(Math.random() * candidatos.length)];
  };
  if (ruta === "/api/sorteos" && metodo === "GET") {
    return { ok: true, items: [...demo.sorteos].sort((a, b) => a.orden - b.orden).map(demoSorteo) };
  }
  if (ruta === "/api/sorteos" && metodo === "POST") {
    if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
    if (!Array.isArray(cuerpo.participantes) || !cuerpo.participantes.length) {
      throw new Error("Elige quién entra en el sorteo (participantes).");
    }
    const sorteo = { id: demo.siguienteId++, creado_por: demo.usuarioActual,
      nombre: texto(cuerpo.nombre, "nombre"), icono: cuerpo.icono || "🎲",
      color: cuerpo.color || "#0ea5e9", frecuencia: cuerpo.frecuencia || "diaria",
      modo: cuerpo.modo || "rueda", visible: cuerpo.visible !== false,
      orden: Math.max(0, ...demo.sorteos.map((x) => x.orden)) + 1,
      participantes: cuerpo.participantes, historial: [] };
    sorteo.historial.push({ id: demo.siguienteId++, periodo: "actual",
      fecha: new Date().toLocaleDateString("sv-SE"), user_id: demoElegir(sorteo),
      estado: "vigente", hecho: false, hecho_por: null, creado_por: demo.usuarioActual });
    demo.sorteos.push(sorteo);
    demoActividad("crear", "sorteos", `creó el sorteo «${sorteo.nombre}»`);
    return { ok: true, item: demoSorteo(sorteo) };
  }
  if (ruta === "/api/sorteos/orden" && metodo === "POST") {
    if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
    (cuerpo.ids || []).forEach((id, i) => {
      const sorteo = demo.sorteos.find((x) => x.id === Number(id));
      if (sorteo) sorteo.orden = i + 1;
    });
    return { ok: true, items: [...demo.sorteos].sort((a, b) => a.orden - b.orden).map(demoSorteo) };
  }
  const mSorteo = ruta.match(/^\/api\/sorteos\/(\d+)(\/sortear|\/hecho)?$/);
  if (mSorteo) {
    const sorteo = demo.sorteos.find((x) => x.id === Number(mSorteo[1]));
    if (!sorteo) throw new Error("Ese sorteo no existe.");
    if (mSorteo[2] === "/sortear" && metodo === "POST") {
      const actual = sorteo.historial.find((r) => r.estado === "vigente");
      const puede = demoUsuario().rol === "admin" || !actual
        || actual.user_id === demo.usuarioActual;
      if (!puede) throw new Error("Solo puede rehacer el sorteo la persona administradora o a quien le había tocado.");
      if (actual && sorteo.frecuencia !== "manual") actual.estado = "sustituido";
      const resultado = { id: demo.siguienteId++, periodo: actual ? actual.periodo : "actual",
        fecha: new Date().toLocaleDateString("sv-SE"), user_id: demoElegir(sorteo),
        estado: "vigente", hecho: false, hecho_por: null, creado_por: demo.usuarioActual };
      sorteo.historial.push(resultado);
      const elegido = demo.usuarios.find((u) => u.id === resultado.user_id);
      demoActividad("sortear", "sorteos",
        `sorteó «${sorteo.nombre}»: le toca a ${elegido ? elegido.nombre : "alguien"}`);
      return { ok: true, item: demoSorteo(sorteo) };
    }
    if (mSorteo[2] === "/hecho" && metodo === "POST") {
      const actual = sorteo.historial.find((r) => r.estado === "vigente");
      if (!actual) throw new Error("Todavía no hay resultado: sortea primero.");
      actual.hecho = cuerpo.hecho !== false;
      actual.hecho_por = actual.hecho ? demo.usuarioActual : null;
      if (actual.hecho) demoActividad("hecho", "sorteos", `hizo «${sorteo.nombre}»`);
      return { ok: true, item: demoSorteo(sorteo) };
    }
    if (metodo === "PATCH") {
      if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
      Object.assign(sorteo, cuerpo);
      return { ok: true, item: demoSorteo(sorteo) };
    }
    if (metodo === "DELETE") {
      if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
      demo.sorteos = demo.sorteos.filter((x) => x.id !== sorteo.id);
      return { ok: true };
    }
    return { ok: true, item: demoSorteo(sorteo) };
  }
  if (ruta === "/api/menu" && metodo === "GET") {
    return { ok: true, items: [...demo.menu].sort((a, b) => a.dia - b.dia).map(demoEnriquecer) };
  }
  if (ruta === "/api/menu" && (metodo === "PUT" || metodo === "POST")) {
    const plato = texto(cuerpo.plato, "plato");
    let item = demo.menu.find((x) => x.dia === cuerpo.dia && x.momento === cuerpo.momento);
    if (item) {
      Object.assign(item, { plato, ingredientes: cuerpo.ingredientes || "",
        creado_por: demo.usuarioActual });
    } else {
      item = { id: demo.siguienteId++, creado_por: demo.usuarioActual,
        dia: cuerpo.dia, momento: cuerpo.momento, plato,
        ingredientes: cuerpo.ingredientes || "" };
      demo.menu.push(item);
    }
    demoActividad("crear", "menu", `puso en el menú «${plato}»`);
    return { ok: true, item: demoEnriquecer(item) };
  }
  if (ruta === "/api/menu/a-compra" && metodo === "POST") {
    const pendientes = new Set(demo.compra.filter((i) => !i.comprado)
      .map((i) => i.nombre.toLocaleLowerCase("es")));
    const anadidos = [];
    for (const item of demo.menu) {
      if (cuerpo.dia !== undefined && cuerpo.dia !== null && item.dia !== cuerpo.dia) continue;
      for (const trozo of String(item.ingredientes || "").split(/[\n,;]/)) {
        const nombre = trozo.trim().replace(/^[-• ]+/, "");
        if (!nombre || pendientes.has(nombre.toLocaleLowerCase("es"))) continue;
        demo.compra.push({ id: demo.siguienteId++, creado_por: demo.usuarioActual,
          nombre, cantidad: "", categoria: "Menú", comprado: false, favorito: false });
        pendientes.add(nombre.toLocaleLowerCase("es"));
        anadidos.push(nombre);
      }
    }
    if (anadidos.length) demoActividad("crear", "shopping",
      `pasó ${anadidos.length} ingredientes del menú a la compra`);
    return { ok: true, anadidos };
  }
  const mMenu = ruta.match(/^\/api\/menu\/(\d+)$/);
  if (mMenu && metodo === "DELETE") {
    demo.menu = demo.menu.filter((x) => x.id !== Number(mMenu[1]));
    return { ok: true };
  }
  if (ruta === "/api/vencimientos" && metodo === "GET") {
    return { ok: true, items: [...demo.vencimientos]
      .sort((a, b) => a.fecha.localeCompare(b.fecha)).map(demoEnriquecer) };
  }
  if (ruta === "/api/vencimientos" && metodo === "POST") {
    const item = { id: demo.siguienteId++, creado_por: demo.usuarioActual,
      titulo: texto(cuerpo.titulo, "título"), categoria: cuerpo.categoria || "Casa",
      fecha: texto(cuerpo.fecha, "fecha"), nota: cuerpo.nota || "",
      avisar_dias: cuerpo.avisar_dias ?? 30, renovar_meses: cuerpo.renovar_meses ?? 12,
      orden: Math.max(0, ...demo.vencimientos.map((x) => x.orden || 0)) + 1 };
    demo.vencimientos.push(item);
    demoActividad("crear", "casa", `añadió a Casa al día «${item.titulo}»`);
    return { ok: true, item: demoEnriquecer(item) };
  }
  if (ruta === "/api/vencimientos/orden" && metodo === "POST") {
    (cuerpo.ids || []).forEach((id, i) => {
      const item = demo.vencimientos.find((x) => x.id === Number(id));
      if (item) item.orden = i + 1;
    });
    return { ok: true };
  }
  const mVenc = ruta.match(/^\/api\/vencimientos\/(\d+)(\/renovar|\/duplicar)?$/);
  if (mVenc) {
    const item = demo.vencimientos.find((x) => x.id === Number(mVenc[1]));
    if (!item) throw new Error("Elemento no encontrado.");
    if (mVenc[2] === "/renovar" && metodo === "POST") {
      const meses = cuerpo.meses || item.renovar_meses || 12;
      const base = new Date(`${item.fecha}T12:00:00`);
      const hoy = new Date(); hoy.setHours(12, 0, 0, 0);
      const desde = base > hoy ? base : hoy;
      desde.setMonth(desde.getMonth() + meses);
      item.fecha = desde.toLocaleDateString("sv-SE");
      item.hecho_por = demo.usuarioActual;
      demoActividad("hecho", "casa", `renovó «${item.titulo}»`);
      return { ok: true, item: demoEnriquecer(item) };
    }
    if (mVenc[2] === "/duplicar" && metodo === "POST") {
      const copia = { ...item, id: demo.siguienteId++, creado_por: demo.usuarioActual };
      demo.vencimientos.push(copia);
      return { ok: true, item: demoEnriquecer(copia) };
    }
    if (metodo === "PATCH") { Object.assign(item, cuerpo); return { ok: true, item: demoEnriquecer(item) }; }
    if (metodo === "DELETE") {
      demo.vencimientos = demo.vencimientos.filter((x) => x.id !== item.id);
      return { ok: true, item: demoEnriquecer(item) };
    }
  }
  if (ruta === "/api/tiempo" && metodo === "GET") {
    return { ok: true, tiempo: demo.tiempo };
  }
  if (ruta === "/api/tiempo" && metodo !== "GET") {
    if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
    demo.tiempo = { ciudad: cuerpo.ciudad || "",
      latitud: cuerpo.latitud ?? null, longitud: cuerpo.longitud ?? null };
    return { ok: true, tiempo: demo.tiempo };
  }
  /* ----- Contrato 0.5.0 ----- */
  const reordenar = (lista, ids) => {
    const porId = new Map(lista.map((i) => [i.id, i]));
    const ordenados = (ids || []).map((id) => porId.get(Number(id))).filter(Boolean);
    const resto = lista.filter((i) => !(ids || []).map(Number).includes(i.id));
    return [...ordenados, ...resto];
  };
  if (ruta === "/api/secciones/orden" && metodo === "POST") {
    if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
    reordenar(demo.secciones, cuerpo.ids).forEach((sec, i) => { sec.orden = i; });
    return { ok: true, items: [...demo.secciones].sort((a, b) => a.orden - b.orden) };
  }
  const mOrden = ruta.match(/^\/api\/(shopping|tasks|notes|contacts)\/orden$/);
  if (mOrden && metodo === "POST") {
    const col = colecciones[mOrden[1]];
    col.fijar(reordenar(col.lista(), cuerpo.ids));
    return { ok: true, items: col.lista().map(demoEnriquecer) };
  }
  const mOrdenGen = ruta.match(/^\/api\/secciones\/([a-z0-9-]+)\/items\/orden$/);
  if (mOrdenGen && metodo === "POST") {
    demo.itemsSeccion[mOrdenGen[1]] = reordenar(demo.itemsSeccion[mOrdenGen[1]] || [], cuerpo.ids);
    return { ok: true, items: demo.itemsSeccion[mOrdenGen[1]].map(demoEnriquecer) };
  }
  if (ruta === "/api/shopping/habituales" && metodo === "POST") {
    const pendientes = new Set(demo.compra.filter((i) => !i.comprado)
      .map((i) => i.nombre.toLocaleLowerCase("es")));
    let anadidos = 0;
    for (const fav of [...demo.compra]) {
      if (!fav.favorito || pendientes.has(fav.nombre.toLocaleLowerCase("es"))) continue;
      demo.compra.push({ ...fav, id: demo.siguienteId++, comprado: false,
        hecho_por: null, creado_por: demo.usuarioActual });
      pendientes.add(fav.nombre.toLocaleLowerCase("es"));
      anadidos++;
    }
    if (anadidos) demoActividad("crear", "shopping", `añadió los habituales (${anadidos}) a la compra`);
    return { ok: true, anadidos };
  }
  const mDup = ruta.match(/^\/api\/(shopping|tasks|notes|contacts)\/(\d+)\/duplicar$/);
  if (mDup && metodo === "POST") {
    const col = colecciones[mDup[1]];
    const original = col.lista().find((i) => i.id === Number(mDup[2]));
    if (!original) throw new Error("Elemento no encontrado.");
    const copia = { ...original, id: demo.siguienteId++, creado_por: demo.usuarioActual,
      hecho_por: null, comprado: false, completada: false };
    col.lista().push(copia);
    demoActividad("crear", mDup[1], `duplicó «${copia.nombre || copia.titulo}»`);
    return { ok: true, item: demoEnriquecer(copia) };
  }
  const mDupGen = ruta.match(/^\/api\/secciones\/([a-z0-9-]+)\/items\/(\d+)\/duplicar$/);
  if (mDupGen && metodo === "POST") {
    const lista = demo.itemsSeccion[mDupGen[1]] || [];
    const original = lista.find((i) => i.id === Number(mDupGen[2]));
    if (!original) throw new Error("Elemento no encontrado.");
    const copia = { ...original, id: demo.siguienteId++, creado_por: demo.usuarioActual,
      hecho: false, hecho_hoy: false, hecho_por: null };
    lista.push(copia);
    return { ok: true, item: demoEnriquecer(copia) };
  }
  const mFotoNota = ruta.match(/^\/api\/notes\/(\d+)\/foto$/);
  if (mFotoNota) {
    const nota = demo.notas.find((n) => n.id === Number(mFotoNota[1]));
    if (!nota) throw new Error("Nota no encontrada.");
    if (metodo === "POST") {
      if (!String(cuerpo.foto || "").startsWith("data:image/")) throw new Error("La foto no es válida.");
      nota.tiene_foto = true; nota.foto_url = cuerpo.foto;
    } else if (metodo === "DELETE") {
      nota.tiene_foto = false; nota.foto_url = null;
    }
    return { ok: true, item: demoEnriquecer(nota) };
  }
  const mPosponer = ruta.match(/^\/api\/reminders\/(\d+)\/posponer$/);
  if (mPosponer && metodo === "POST") {
    const rec = demo.recordatorios.find((r) => r.id === Number(mPosponer[1]));
    if (!rec) throw new Error("Recordatorio no encontrado.");
    const minutos = Number(cuerpo.minutos);
    if (!Number.isFinite(minutos) || minutos <= 0) throw new Error("Minutos no válidos.");
    rec.pospuesto_hasta = new Date(Date.now() + minutos * 60000).toISOString();
    demoActividad("posponer", "reminders", `pospuso «${rec.titulo}» ${minutos} min`);
    return { ok: true, item: demoEnriquecer(rec), proximos: demoProximos() };
  }
  if (ruta === "/api/frase" && metodo === "GET") {
    const dia = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
    return { ok: true, frases: demo.frases, frase: demo.frases.length ? demo.frases[dia % demo.frases.length] : "" };
  }
  if (ruta === "/api/frase" && metodo === "PUT") {
    if (demoUsuario().rol !== "admin") throw new Error("Solo la persona administradora puede hacer eso.");
    demo.frases = (cuerpo.frases || []).map((f) => String(f).trim()).filter(Boolean);
    return { ok: true, frases: demo.frases };
  }
  if (ruta === "/api/insignias" && metodo === "GET") {
    const yo = demo.usuarioActual;
    const creadas = [...demo.compra, ...demo.tareas, ...demo.notas]
      .filter((i) => i.creado_por === yo).length;
    const hechas = [...demo.compra, ...demo.tareas]
      .filter((i) => i.hecho_por === yo).length;
    const favoritos = demo.compra.filter((i) => i.favorito).length;
    const notas = demo.notas.filter((n) => n.creado_por === yo).length;
    const defs = [
      ["primera", "Primera vez en casa", "🏠", "Añade tu primera cosa a CasaPanel", creadas, 1],
      ["manos", "Manos a la obra", "🙌", "Crea 5 cosas entre compra, tareas y notas", creadas, 5],
      ["cumplidor", "Cumplidor/a", "✅", "Marca 3 cosas como hechas", hechas, 3],
      ["habitual", "De costumbres", "⭐", "Marca 3 productos favoritos en la compra", favoritos, 3],
      ["nevera", "Poeta de la nevera", "📝", "Pega 3 notas en la nevera", notas, 3],
      ["familia", "Corazón de la casa", "❤️", "Crea 10 cosas para la familia", creadas, 10],
    ];
    return { ok: true, items: defs.map(([id, nombre, icono, descripcion, progreso, meta]) => ({
      id, nombre, icono, descripcion, progreso: Math.min(progreso, meta), meta,
      conseguida: progreso >= meta })) };
  }
  if (ruta.startsWith("/api/buscar")) {
    const q = new URLSearchParams(ruta.split("?")[1] || "").get("q") || "";
    const normalizar = (t) => String(t || "").toLocaleLowerCase("es")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const consulta = normalizar(q).trim();
    if (!consulta) return { ok: true, items: [] };
    const salida = [];
    const anadir = (tipo, item, titulo, detalle) => {
      if (!normalizar(`${titulo} ${detalle}`).includes(consulta)) return;
      const autor = demo.usuarios.find((u) => u.id === item.creado_por);
      salida.push({ tipo, id: item.id, titulo, detalle: detalle || "",
        creado_por: item.creado_por ?? null,
        creado_por_nombre: autor ? autor.nombre : "Casa",
        creado_por_color: autor ? autor.color : "#64748b",
        creado_por_tiene_foto: Boolean(autor && autor.tiene_foto) });
    };
    demo.compra.forEach((i) => anadir("compra", i, i.nombre, [i.cantidad, i.categoria].filter(Boolean).join(" · ")));
    demo.tareas.forEach((i) => anadir("tareas", i, i.titulo, i.responsable || ""));
    demo.recordatorios.forEach((i) => anadir("recordatorios", i, i.titulo, `${i.hora} ${i.nota || ""}`.trim()));
    demo.notas.forEach((i) => anadir("notas", i, i.titulo, i.contenido || ""));
    demo.contactos.forEach((i) => anadir("familia", i, i.nombre, i.telefono || ""));
    demo.sorteos.forEach((i) => anadir("sorteos", i, i.nombre,
      i.historial.find((r) => r.estado === "vigente")
        ? (demo.usuarios.find((u) => u.id ===
            i.historial.find((r) => r.estado === "vigente").user_id) || {}).nombre || ""
        : ""));
    demo.menu.forEach((i) => anadir("menu", i, i.plato, i.ingredientes || ""));
    demo.vencimientos.forEach((i) => anadir("casa", i, i.titulo,
      `${i.categoria} ${i.fecha}`));
    for (const [slug, lista] of Object.entries(demo.itemsSeccion)) {
      lista.forEach((i) => anadir(slug, i, i.titulo, i.detalle || ""));
    }
    return { ok: true, items: salida };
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
    return { ok: true, datos: { aplicacion: "casapanel-homelab", version: "0.6.0",
      exportado_en: new Date().toISOString(), compra: demo.compra, tareas: demo.tareas,
      recordatorios: demo.recordatorios, notas: demo.notas, contactos: demo.contactos,
      sorteos: demo.sorteos, menu: demo.menu, vencimientos: demo.vencimientos,
      tiempo: demo.tiempo } };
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
    if (m[1] === "tasks") {
      item.completada = !item.completada;
      if (item.completada && item.repetir) {
        const base = item.fecha ? new Date(`${item.fecha}T12:00:00`) : new Date();
        base.setDate(base.getDate() + (item.repetir === "diaria" ? 1 : 7));
        demo.tareas.push({ ...item, id: demo.siguienteId++, completada: false,
          hecho_por: null, fecha: base.toLocaleDateString("sv-SE") });
      }
    }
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
    if (item.ultimo_hecho) item.pospuesto_hasta = null;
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
const poner = (ruta, cuerpo = {}) => api(ruta, { method: "PUT", body: JSON.stringify(cuerpo) });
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
  const [frase, insignias, sorteos, menu, vencimientos, tiempo] = await Promise.all([
    api("/api/frase").catch(() => ({ frase: "" })),
    api("/api/insignias").catch(() => ({ items: [] })),
    api("/api/sorteos").catch(() => ({ items: [] })),
    api("/api/menu").catch(() => ({ items: [] })),
    api("/api/vencimientos").catch(() => ({ items: [] })),
    api("/api/tiempo").catch(() => ({ tiempo: null })),
  ]);
  estado.sorteos = sorteos.items || [];
  estado.menu = menu.items || [];
  estado.vencimientos = vencimientos.items || [];
  estado.tiempoConfig = tiempo.tiempo
    || { ciudad: "", latitud: null, longitud: null };
  cargarTiempo(); /* sin bloquear: si no hay internet, Inicio sigue igual */
  estado.fraseDia = frase.frase || "";
  estado.frasesAdmin = frase.frases || (frase.frase ? [frase.frase] : []);
  estado.insignias = insignias.items || [];
  estado.diasEspeciales = [];
  for (const sec of estado.secciones.filter((x) => x.plantilla === "fechas" && x.visible)) {
    try {
      const r = await api(`/api/secciones/${sec.slug}/items`);
      estado.itemsSeccion[sec.slug] = r.items;
      for (const item of r.items) {
        if (item.fecha) estado.diasEspeciales.push({ ...item, slug: sec.slug, seccion: sec.nombre });
      }
    } catch (_) { /* sin días especiales, no pasa nada */ }
  }
  estado.diasEspeciales.sort((a, b) => a.fecha.localeCompare(b.fecha));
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
  if (ruta === "sorteos") {
    return estado.sorteos.filter((x) => x.visible && x.actual && !x.actual.hecho).length || null;
  }
  if (ruta === "casa") {
    return estado.vencimientos.filter((v) => {
      const cuenta = cuentaAtras(v.fecha);
      return cuenta && cuenta.dias <= (v.avisar_dias ?? 30);
    }).length || null;
  }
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
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { cerrarHoja(); cerrarAnadir(); } });
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-cerrar-anadir]")) cerrarAnadir();
  const tipoBtn = e.target.closest("[data-anadir-tipo]");
  if (tipoBtn) pintarAnadir(tipoBtn.dataset.anadirTipo);
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "form-buscar-cabecera" || e.target.id === "form-buscar-inicio") {
    e.preventDefault();
    const q = e.target.querySelector("input").value.trim();
    location.hash = q ? `#/buscar?q=${encodeURIComponent(q)}` : "#/buscar";
  }
});

/* ---------- Toasts ---------- */
function toast(mensaje, deshacer = null, enlace = null) {
  const el = document.createElement("div");
  el.className = "toast";
  const texto = document.createElement("span");
  texto.textContent = mensaje;
  el.appendChild(texto);
  let temporizador;
  const cerrar = () => {
    el.classList.add("saliendo");
    setTimeout(() => el.remove(), animacionesActivas() ? 180 : 0);
  };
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
  if (enlace) {
    const ver = document.createElement("a");
    ver.className = "toast-deshacer";
    ver.href = `#/${enlace}`;
    ver.textContent = "Ver";
    ver.addEventListener("click", cerrar);
    el.appendChild(ver);
  }
  $("#toasts").appendChild(el);
  temporizador = setTimeout(cerrar, deshacer || enlace ? 7000 : 2600);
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
  if (typeof aplicarAnimaciones === "function") aplicarAnimaciones();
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
  if (/^#[0-9a-f]{6}$/i.test(estado.usuario.acento || "")) {
    document.documentElement.style.setProperty("--primario", estado.usuario.acento);
    document.documentElement.style.setProperty("--foco", estado.usuario.acento);
  }
  enlace.setAttribute("aria-label", `Mi perfil (${estado.usuario.nombre})`);
  aplicarAnimaciones();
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
function vacio(app, texto, tipoAnadir = null) {
  const iconoVacio = app.icono ? icono(app.icono)
    : `<span class="emoji-icono grande" aria-hidden="true">${escapar(app.emoji || "🏠")}</span>`;
  return `<div class="vacio" style="--grad:${app.grad}">
    <span class="vacio-icono">${iconoVacio}</span><p>${texto}</p>
    ${tipoAnadir ? `<button class="btn primario" type="button" data-accion="anadir-rapido"
      data-tipo="${tipoAnadir}" style="--grad:${app.grad};margin-top:.8rem">＋ Añadir</button>` : ""}
  </div>`;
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
const COLORES_NOTA = ["amarilla", "rosa", "verde", "azul", "lila"];
function botonesMover(nombre) {
  return `<button class="asa-arrastre" type="button" aria-label="Arrastrar para mover ${escapar(nombre)}"
      title="Arrastra para mover">≡</button>
    <button class="btn-mini" type="button" data-accion="mover-fila" data-direccion="-1"
      aria-label="Subir ${escapar(nombre)}">↑</button>
    <button class="btn-mini" type="button" data-accion="mover-fila" data-direccion="1"
      aria-label="Bajar ${escapar(nombre)}">↓</button>`;
}
function botonesFila(tipo, id, nombre, { duplicar = false, mover = true } = {}) {
  return `<span class="fila-acciones">
    ${mover ? botonesMover(nombre) : ""}
    ${duplicar ? `<button class="btn-icono-fila" type="button" data-accion="duplicar" data-tipo="${tipo}"
      data-id="${id}" aria-label="Duplicar ${escapar(nombre)}" title="Duplicar">⧉</button>` : ""}
    <button class="btn-icono-fila" type="button" data-accion="editar" data-tipo="${tipo}"
      data-id="${id}" aria-label="Editar ${escapar(nombre)}">${icono("editar")}</button>
    <button class="btn-borrar" type="button" data-accion="borrar-${tipo}" data-id="${id}"
      aria-label="Borrar ${escapar(nombre)}">${icono("borrar")}</button>
  </span>`;
}
function cuentaAtras(fecha) {
  if (!fecha) return null;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const [a, m, d] = fecha.split("-").map(Number);
  const dias = Math.round((new Date(a, m - 1, d) - hoy) / 86400000);
  const texto = dias === 0 ? "¡Hoy! 🎉"
    : dias === 1 ? "¡Mañana!"
    : dias > 1 ? `faltan ${dias} días`
    : dias === -1 ? "fue ayer" : `hace ${-dias} días`;
  return { dias, texto };
}
function prioridadHtml(t) {
  if (!t.prioridad || t.prioridad === "normal") return "";
  return t.prioridad === "alta"
    ? `<span class="etiqueta prioridad-alta">🔴 Prioridad alta</span>`
    : `<span class="etiqueta">🔵 Prioridad baja</span>`;
}
function responsableHtml(t) {
  const persona = estado.usuarios.find((u) => u.id === t.responsable_id);
  if (persona) {
    return `<span class="etiqueta responsable">${avatarHtml(persona, "mini")} ${escapar(persona.nombre)}</span>`;
  }
  return t.responsable ? `<span class="etiqueta">👤 ${escapar(t.responsable)}</span>` : "";
}
function repetirHtml(t) {
  return t.repetir ? `<span class="etiqueta">🔁 Se repite ${t.repetir === "diaria" ? "cada día" : "cada semana"}</span>` : "";
}
function preferenciasInicio() {
  const p = (estado.usuario && estado.usuario.preferencias) || {};
  return {
    mostrarActividad: p.mostrarActividad !== false,
    mostrarResumen: p.mostrarResumen !== false,
    animaciones: p.animaciones !== false,
    ordenInicio: Array.isArray(p.ordenInicio) && p.ordenInicio.length
      ? p.ordenInicio : ["resumen", "tiempo", "dias", "sorteo", "menu", "casa",
        "actividad", "apps"],
  };
}
function animacionesActivas() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (document.documentElement.classList.contains("accesible")) return false;
  return preferenciasInicio().animaciones;
}
function aplicarAnimaciones() {
  document.documentElement.classList.toggle("sin-animaciones", !animacionesActivas());
}
async function guardarPreferencias(parcial) {
  const preferencias = { ...((estado.usuario || {}).preferencias || {}), ...parcial };
  const r = await parche("/api/yo", { preferencias });
  estado.usuario = r.usuario;
}
function confeti() {
  if (!animacionesActivas()) return;
  const lienzo = document.createElement("canvas");
  lienzo.className = "confeti";
  lienzo.width = innerWidth; lienzo.height = innerHeight;
  document.body.appendChild(lienzo);
  const ctx = lienzo.getContext("2d");
  const colores = ["#6366f1", "#ec4899", "#22c55e", "#f59e0b", "#0ea5e9"];
  const piezas = Array.from({ length: 90 }, () => ({
    x: Math.random() * lienzo.width, y: -20 - Math.random() * lienzo.height * 0.4,
    v: 2.5 + Math.random() * 3.5, giro: Math.random() * Math.PI,
    color: colores[Math.floor(Math.random() * colores.length)],
  }));
  const inicio = performance.now();
  const paso = (ahora) => {
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    for (const pieza of piezas) {
      pieza.y += pieza.v; pieza.giro += 0.08;
      ctx.save(); ctx.translate(pieza.x, pieza.y); ctx.rotate(pieza.giro);
      ctx.fillStyle = pieza.color; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
    }
    if (ahora - inicio < 1700) requestAnimationFrame(paso);
    else lienzo.remove();
  };
  requestAnimationFrame(paso);
}

/* ---------- Arrastrar para reordenar (solo desde el asa ≡) ----------
   Pointer events: funciona con ratón y tacto sin romper el scroll,
   porque solo el asa tiene touch-action:none. Al soltar se guarda el
   orden con POST .../orden (o en preferencias, en Inicio). */
async function guardarOrden(contenedor) {
  const tipo = contenedor.dataset.ordenLista;
  const ids = [...document.querySelectorAll(`[data-orden-lista="${tipo}"] [data-orden-id]`)]
    .map((el) => el.dataset.ordenId);
  try {
    if (tipo === "inicio") {
      await guardarPreferencias({ ordenInicio: ids });
    } else if (tipo === "secciones") {
      const r = await post("/api/secciones/orden", { ids: ids.map(Number) });
      if (r.items) estado.secciones = r.items;
    } else if (tipo.startsWith("seccion:")) {
      await post(`/api/secciones/${tipo.slice(8)}/items/orden`, { ids: ids.map(Number) });
    } else {
      await post(`/api/${tipo}/orden`, { ids: ids.map(Number) });
    }
    toast("Orden guardado 👍");
    await cargarDatos();
    pintarVista();
  } catch (error) {
    toast(error.message);
    await cargarDatos().catch(() => {});
    pintarVista();
  }
}
document.addEventListener("pointerdown", (evento) => {
  const asa = evento.target.closest(".asa-arrastre");
  if (!asa) return;
  const fila = asa.closest("[data-orden-id]");
  const contenedor = asa.closest("[data-orden-lista]");
  if (!fila || !contenedor) return;
  evento.preventDefault();
  fila.classList.add("arrastrando");
  const mover = (e) => {
    const bajo = document.elementFromPoint(e.clientX, e.clientY);
    const objetivo = bajo && bajo.closest("[data-orden-id]");
    if (!objetivo || objetivo === fila || objetivo.parentElement !== fila.parentElement) return;
    const caja = objetivo.getBoundingClientRect();
    const despues = e.clientY > caja.top + caja.height / 2
      || (Math.abs(e.clientY - (caja.top + caja.height / 2)) < caja.height / 2
        && e.clientX > caja.left + caja.width / 2);
    objetivo.parentElement.insertBefore(fila, despues ? objetivo.nextSibling : objetivo);
  };
  const soltar = () => {
    document.removeEventListener("pointermove", mover);
    document.removeEventListener("pointerup", soltar);
    document.removeEventListener("pointercancel", soltar);
    fila.classList.remove("arrastrando");
    guardarOrden(contenedor);
  };
  document.addEventListener("pointermove", mover);
  document.addEventListener("pointerup", soltar);
  document.addEventListener("pointercancel", soltar);
});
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

/* ---------- Tiempo de hoy (Open-Meteo, sin clave) ----------
   La ciudad la elige la persona administradora en Administrar. El
   pronóstico lo pide el navegador y se guarda 30 minutos en caché;
   si no hay internet, Inicio simplemente no muestra el tiempo. */
const TIEMPO_CODIGOS = [
  [0, "☀️", "Despejado"], [1, "🌤️", "Casi despejado"], [2, "⛅", "Nubes y claros"],
  [3, "☁️", "Nublado"], [45, "🌫️", "Niebla"], [48, "🌫️", "Niebla"],
  [51, "🌦️", "Llovizna"], [53, "🌦️", "Llovizna"], [55, "🌦️", "Llovizna"],
  [61, "🌧️", "Lluvia"], [63, "🌧️", "Lluvia"], [65, "🌧️", "Lluvia fuerte"],
  [71, "🌨️", "Nieve"], [73, "🌨️", "Nieve"], [75, "❄️", "Nieve fuerte"],
  [80, "🌦️", "Chubascos"], [81, "🌦️", "Chubascos"], [82, "⛈️", "Chubascos fuertes"],
  [95, "⛈️", "Tormenta"], [96, "⛈️", "Tormenta con granizo"], [99, "⛈️", "Tormenta con granizo"],
];
function tiempoDescripcion(codigo) {
  const encontrado = TIEMPO_CODIGOS.find(([c]) => c === codigo);
  return encontrado ? { icono: encontrado[1], texto: encontrado[2] }
    : { icono: "🌡️", texto: "Tiempo de hoy" };
}
async function cargarTiempo() {
  if (DEMO) {
    estado.tiempoDatos = { temperatura: 18, maxima: 22, minima: 11,
      codigo: 1, ciudad: estado.tiempoConfig.ciudad || "Madrid", ejemplo: true };
    return;
  }
  const { ciudad, latitud, longitud } = estado.tiempoConfig || {};
  if (!ciudad || latitud === null || latitud === undefined
      || longitud === null || longitud === undefined) {
    estado.tiempoDatos = null;
    return;
  }
  const clave = `casapanel-tiempo-${latitud}-${longitud}`;
  try {
    const guardado = JSON.parse(localStorage.getItem(clave) || "null");
    if (guardado && Date.now() - guardado.cuando < 30 * 60000) {
      estado.tiempoDatos = guardado.datos;
      return;
    }
  } catch (_) { /* caché ilegible: se pide de nuevo */ }
  try {
    const url = "https://api.open-meteo.com/v1/forecast"
      + `?latitude=${encodeURIComponent(latitud)}&longitude=${encodeURIComponent(longitud)}`
      + "&current=temperature_2m,weather_code"
      + "&daily=temperature_2m_max,temperature_2m_min,weather_code"
      + "&timezone=auto&forecast_days=1";
    const respuesta = await fetch(url);
    if (!respuesta.ok) return;
    const datos = await respuesta.json();
    estado.tiempoDatos = {
      temperatura: Math.round(datos.current.temperature_2m),
      maxima: Math.round(datos.daily.temperature_2m_max[0]),
      minima: Math.round(datos.daily.temperature_2m_min[0]),
      codigo: datos.current.weather_code,
      ciudad,
    };
    try {
      localStorage.setItem(clave,
        JSON.stringify({ cuando: Date.now(), datos: estado.tiempoDatos }));
    } catch (_) { /* sin caché, no pasa nada */ }
    if (estado.ruta === "inicio") pintarVista();
  } catch (_) { /* sin internet: Inicio sigue sin el tiempo */ }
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
function personaDe(id, nombre, color, tieneFoto) {
  const persona = estado.usuarios.find((u) => u.id === id);
  if (persona) return persona;
  return { id, nombre: nombre || "Casa", color: color || "#64748b",
    tiene_foto: tieneFoto,
    foto_url: DEMO ? (demo.usuarios.find((u) => u.id === id) || {}).foto_url : null };
}
function textoFrecuencia(frecuencia) {
  return frecuencia === "semanal" ? "esta semana"
    : frecuencia === "manual" ? "cuando queráis" : "hoy";
}
function bloqueSorteo() {
  const visibles = estado.sorteos.filter((x) => x.visible).slice(0, 3);
  if (!visibles.length) return "";
  return `<section class="tarjeta sorteos-resumen" aria-label="Sorteos de casa">
    <div class="tarjeta-cabecera"><h2>🎲 Sorteos de casa</h2>
      <a class="btn suave" href="#/sorteos">Ver todos e historial</a></div>
    <ul class="sorteos-mini">
      ${visibles.map((sorteo) => {
        const actual = sorteo.actual;
        const elegido = actual ? personaDe(actual.user_id, actual.elegido_nombre,
          actual.elegido_color, actual.elegido_tiene_foto) : null;
        return `<li><span class="sorteo-mini-icono" aria-hidden="true">${escapar(sorteo.icono)}</span>
          <span class="sorteo-mini-texto"><strong>${escapar(sorteo.nombre)}</strong>
          <small>${elegido
            ? `${textoFrecuencia(sorteo.frecuencia)}: ${escapar(elegido.nombre)}${actual.hecho ? " · ✓ hecho" : ""}`
            : "Todavía sin sortear"}</small></span>
          ${elegido ? avatarHtml(elegido, "mini") : ""}</li>`;
      }).join("")}
    </ul>
  </section>`;
}
function bloqueTiempo() {
  const t = estado.tiempoDatos;
  if (!t) return "";
  const desc = tiempoDescripcion(t.codigo);
  return `<section class="tarjeta tiempo-hoy" aria-label="Tiempo de hoy">
    <span class="tiempo-icono" aria-hidden="true">${desc.icono}</span>
    <span class="tiempo-texto"><strong>${t.temperatura}° en ${escapar(t.ciudad)}</strong>
      <small>${desc.texto} · máxima ${t.maxima}° · mínima ${t.minima}°${t.ejemplo ? " · ejemplo de la demo" : ""}</small></span>
  </section>`;
}
function bloqueMenuHoy() {
  const dia = (new Date().getDay() + 6) % 7;
  const hoy = estado.menu.filter((m) => m.dia === dia);
  if (!hoy.length) return "";
  const comida = hoy.find((m) => m.momento === "comida");
  const cena = hoy.find((m) => m.momento === "cena");
  return `<a class="tarjeta menu-hoy" href="#/menu">
    <span class="dia-especial-icono" aria-hidden="true">🍽️</span>
    <span><strong>Hoy se come${comida ? `: ${escapar(comida.plato)}` : ""}</strong>
    <small>${cena ? `Y de cena: ${escapar(cena.plato)}` : "Toca para ver el menú de la semana"}</small></span>
  </a>`;
}
function bloqueCasa() {
  const proximos = estado.vencimientos.filter((v) => {
    const cuenta = cuentaAtras(v.fecha);
    return cuenta && cuenta.dias <= (v.avisar_dias ?? 30);
  }).slice(0, 3);
  if (!proximos.length) return "";
  return `<section class="tarjeta casa-resumen" aria-label="Vencimientos próximos">
    <div class="tarjeta-cabecera"><h2>🔧 Casa al día</h2>
      <a class="btn suave" href="#/casa">Ver todo</a></div>
    <ul class="sorteos-mini">
      ${proximos.map((v) => {
        const cuenta = cuentaAtras(v.fecha);
        return `<li><span class="sorteo-mini-icono" aria-hidden="true">${cuenta.dias < 0 ? "⚠️" : "🗓️"}</span>
          <span class="sorteo-mini-texto"><strong>${escapar(v.titulo)}</strong>
          <small>${escapar(v.categoria)} · ${fechaBonita(v.fecha)} · ${cuenta.dias < 0
            ? `venció hace ${-cuenta.dias} días` : cuenta.texto}</small></span></li>`;
      }).join("")}
    </ul>
  </section>`;
}
function barraProgreso(etiqueta, hechas, total, iconoBarra) {
  const porcentaje = total ? Math.round(hechas / total * 100) : 0;
  return `<div class="progreso-linea">
    <span>${iconoBarra} ${etiqueta}: <strong>${hechas} de ${total}</strong></span>
    <span class="barra-progreso" role="progressbar" aria-valuenow="${porcentaje}"
      aria-valuemin="0" aria-valuemax="100" aria-label="${escapar(etiqueta)}: ${porcentaje}%">
      <span style="width:${porcentaje}%"></span></span>
  </div>`;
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
  const prefs = preferenciasInicio();
  const proximoDia = estado.diasEspeciales.find((i) => cuentaAtras(i.fecha).dias >= 0)
    || estado.diasEspeciales[estado.diasEspeciales.length - 1];
  const bloques = {
    resumen: prefs.mostrarResumen ? `
    <section class="tarjeta progreso-casa" aria-label="Progreso de casa">
      ${barraProgreso("Compra hecha", d.compra.filter((i) => i.comprado).length,
        d.compra.length, "🛒")}
      ${barraProgreso("Tareas hechas", d.tareas.filter((t) => t.completada).length,
        d.tareas.length, "✅")}
    </section>
    <div class="chips">
      <a class="chip" href="#/compra">🛒 Compra: <strong>${compraPendiente} por comprar</strong></a>
      <a class="chip" href="#/tareas">✅ Tareas: <strong>${tareasPendientes} pendientes</strong>${vencidas ? ` · <strong class="texto-mal">${vencidas} vencida${vencidas > 1 ? "s" : ""}</strong>` : ""}</a>
      <a class="chip" href="#/recordatorios">⏰ ${proximo
        ? `Próximo: <strong>${escapar(proximo.titulo)} · ${escapar(proximo.cuando)} ${escapar(proximo.hora)}</strong>`
        : "Sin recordatorios hoy ni mañana"}</a>
    </div>` : "",
    dias: proximoDia ? `
    <a class="tarjeta dia-especial" href="#/${escapar(proximoDia.slug)}">
      <span class="dia-especial-icono" aria-hidden="true">🎂</span>
      <span><strong>${escapar(proximoDia.titulo)}</strong>
      <small>${escapar(proximoDia.seccion)} · ${fechaBonita(proximoDia.fecha)} · ${cuentaAtras(proximoDia.fecha).texto}</small></span>
    </a>` : "",
    tiempo: bloqueTiempo(),
    sorteo: bloqueSorteo(),
    menu: bloqueMenuHoy(),
    casa: bloqueCasa(),
    actividad: prefs.mostrarActividad && estado.actividad.length ? `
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
    </section>` : "",
    apps: `
    <section class="rejilla-apps" aria-label="Aplicaciones de casa">
      ${appsVisibles().filter((a) => a.ruta !== "inicio").map((a) => `
        <a class="tarjeta-app" href="#/${a.ruta}" style="--grad:${a.grad}">
          ${badge(a.ruta, "app-badge")}
          <span class="app-icono">${iconoApp(a)}</span>
          <h2>${escapar(a.nombre)}</h2><p>${escapar(a.descripcion)}</p>
        </a>`).join("")}
    </section>`,
  };
  const nombresBloque = { resumen: "Resumen", tiempo: "Tiempo de hoy",
    dias: "Días especiales", sorteo: "Sorteos", menu: "Menú de hoy",
    casa: "Casa al día", actividad: "Actividad", apps: "Aplicaciones" };
  const orden = [...prefs.ordenInicio.filter((b) => b in bloques),
    ...Object.keys(bloques).filter((b) => !prefs.ordenInicio.includes(b))];
  const cuerpo = orden.filter((b) => bloques[b]).map((b) => `
    <div class="bloque-inicio" data-orden-id="${b}">
      ${estado.personalizandoInicio ? `<div class="bloque-cabecera">
        <span>${nombresBloque[b]}</span>${botonesMover(nombresBloque[b])}</div>` : ""}
      ${bloques[b]}
    </div>`).join("");
  return `
  <section class="saludo perfil-inicio">
    <a class="perfil-foto" href="#/perfil" aria-label="Ir a mi perfil">${avatarHtml(yo, "grande")}</a>
    <div class="perfil-texto">
      <p class="fecha">${escapar(fecha)}</p>
      <h1 tabindex="-1" data-titulo-vista>${saludoSegunHora(ahora.getHours())}, ${escapar(yo.nombre)} 👋</h1>
      ${yo.frase ? `<p class="frase-propia">${escapar(yo.frase)}</p>` : ""}
      ${estado.fraseDia ? `<p class="frase-dia">💬 ${escapar(estado.fraseDia)}</p>` : ""}
      <p class="reloj" data-reloj aria-label="Hora actual">${ahora.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</p>
    </div>
  </section>
  <div class="inicio-acciones">
    <form id="form-buscar-inicio" class="buscador buscar-inicio" role="search">
      <span class="buscador-icono" aria-hidden="true">${icono("buscar")}</span>
      <label class="sr-solo" for="buscar-inicio">Buscar en casa</label>
      <input id="buscar-inicio" type="search" placeholder="🔎 Buscar en casa…" autocomplete="off">
    </form>
    <button class="btn primario enorme" type="button" data-accion="anadir-rapido">＋ Añadir</button>
    <button class="btn suave" type="button" data-accion="personalizar-inicio"
      aria-pressed="${estado.personalizandoInicio}">
      ${estado.personalizandoInicio ? "✓ Terminar de personalizar" : "🎨 Personalizar Inicio"}</button>
  </div>
  ${estado.personalizandoInicio ? `<p class="texto-suave">Arrastra cada bloque desde el asa ≡
    o usa las flechas ↑↓. Se guarda solo para ti. En
    <a href="#/perfil">Mi perfil</a> puedes ocultar el resumen o la actividad.</p>` : ""}
  <div data-orden-lista="inicio">${cuerpo}</div>`;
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
  const cantidadHtml = (i) => {
    if (!/^\d+$/.test(String(i.cantidad || "").trim())) {
      return i.cantidad ? `<span class="etiqueta">${escapar(i.cantidad)}</span>` : "";
    }
    const n = Number(i.cantidad);
    return `<span class="cantidad-control">
      <button class="btn-mini" type="button" data-accion="cantidad-compra" data-id="${i.id}"
        data-delta="-1" ${n <= 1 ? "disabled" : ""} aria-label="Quitar uno de ${escapar(i.nombre)}">−</button>
      <span class="etiqueta" aria-label="Cantidad: ${n}">${n}</span>
      <button class="btn-mini" type="button" data-accion="cantidad-compra" data-id="${i.id}"
        data-delta="1" aria-label="Añadir uno más de ${escapar(i.nombre)}">＋</button></span>`;
  };
  const fila = (i) => editandoEs("compra", i.id) ? `
    <form id="form-editar-compra" class="form-tarjeta editar" data-id="${i.id}" data-orden-id="${i.id}" style="--grad:${app.grad}">
      <div class="form-fila">
        <div class="campo"><label for="ec-nombre">Producto</label>
          <input id="ec-nombre" name="nombre" value="${escapar(i.nombre)}" required maxlength="120"></div>
        <div class="campo pequeno"><label for="ec-cantidad">Cantidad</label>
          <input id="ec-cantidad" name="cantidad" value="${escapar(i.cantidad)}" maxlength="60"></div>
        <div class="campo pequeno"><label for="ec-categoria">Categoría</label>
          <input id="ec-categoria" name="categoria" value="${escapar(i.categoria)}" maxlength="60" list="categorias"></div>
      </div>
      <label class="casilla-linea"><input type="checkbox" name="favorito" ${i.favorito ? "checked" : ""}>
        ⭐ Habitual (favorito)</label>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <div class="fila ${i.comprado ? "hecho" : ""}" data-orden-id="${i.id}" style="--grad:${app.grad}">
      <button class="casilla" type="button" data-accion="toggle-compra" data-id="${i.id}"
        aria-pressed="${i.comprado}" aria-label="${i.comprado ? "Desmarcar" : "Marcar comprado"}: ${escapar(i.nombre)}">${icono("check")}</button>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(i.nombre)}</div>
        <div class="fila-detalle">
          ${cantidadHtml(i)}
          ${creadoPorHtml(i)}
        </div>
      </div>
      <button class="btn-favorito ${i.favorito ? "activo" : ""}" type="button"
        data-accion="favorito-compra" data-id="${i.id}" aria-pressed="${Boolean(i.favorito)}"
        aria-label="${i.favorito ? "Quitar de habituales" : "Marcar como habitual"}: ${escapar(i.nombre)}"
        title="Habitual">★</button>
      ${botonesFila("compra", i.id, i.nombre, { duplicar: true })}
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
    <label class="casilla-linea"><input type="checkbox" name="favorito"> ⭐ Es un habitual</label>
  </form>
  <div class="barra-acciones compra-acciones">
    <button class="btn suave" type="button" data-accion="habituales">⭐ Añadir habituales</button>
    <button class="btn suave" type="button" data-accion="compartir-compra">📤 Compartir lista</button>
  </div>
  ${items.length ? buscador("compra", "Buscar en la lista…") : ""}
  ${items.length === 0 ? vacio(app, "La lista está vacía. Añade lo primero que falte en casa.", "compra") : ""}
  ${Object.entries(grupos).map(([categoria, lista]) => `
    <section class="grupo-categoria"><h2>${escapar(categoria)}</h2>
      <div data-orden-lista="shopping">${lista.map(fila).join("")}</div></section>`).join("")}
  ${items.length && !visibles.length ? vacio(app, `Nada coincide con «${escapar(estado.busqueda.compra)}».`) : ""}
  ${comprados.length ? `
    <section class="grupo-categoria"><h2>Ya en el carro (${comprados.length})</h2>
      <div data-orden-lista="shopping">${comprados.map(fila).join("")}</div>
      <div class="barra-acciones">
        <button class="btn suave" type="button" data-accion="borrar-comprados">Borrar los comprados</button>
      </div>
    </section>` : ""}`;
}

/* ---------- Vista: Tareas ---------- */
function camposTarea(t = {}) {
  const responsableId = t.responsable_id ?? "";
  return `<div class="form-fila">
      <div class="campo"><label for="tarea-titulo-${t.id || "nueva"}">Tarea</label>
        <input id="tarea-titulo-${t.id || "nueva"}" name="titulo" value="${escapar(t.titulo || "")}"
          placeholder="Por ejemplo: regar las plantas" required maxlength="160"></div>
      <div class="campo pequeno"><label for="tarea-fecha-${t.id || "nueva"}">Fecha</label>
        <input id="tarea-fecha-${t.id || "nueva"}" name="fecha" type="date" value="${escapar(t.fecha || "")}"></div>
      <div class="campo pequeno"><label for="tarea-prioridad-${t.id || "nueva"}">Prioridad</label>
        <select id="tarea-prioridad-${t.id || "nueva"}" name="prioridad">
          ${[["alta", "🔴 Alta"], ["normal", "Normal"], ["baja", "🔵 Baja"]]
            .map(([v, texto]) => `<option value="${v}" ${(t.prioridad || "normal") === v ? "selected" : ""}>${texto}</option>`).join("")}
        </select></div>
      <div class="campo pequeno"><label for="tarea-repetir-${t.id || "nueva"}">Repetir</label>
        <select id="tarea-repetir-${t.id || "nueva"}" name="repetir">
          ${[["", "No se repite"], ["diaria", "🔁 Cada día"], ["semanal", "🔁 Cada semana"]]
            .map(([v, texto]) => `<option value="${v}" ${(t.repetir || "") === v ? "selected" : ""}>${texto}</option>`).join("")}
        </select></div>
    </div>
    <fieldset class="dias responsable-opciones">
      <legend>¿Quién la hace?</legend>
      <label class="responsable-opcion"><input type="radio" name="responsable_id" value=""
        ${responsableId === "" || responsableId === null ? "checked" : ""}> Familia</label>
      ${estado.usuarios.map((u) => `<label class="responsable-opcion">
        <input type="radio" name="responsable_id" value="${u.id}"
          ${Number(responsableId) === u.id ? "checked" : ""}>
        ${avatarHtml(u, "mini")} ${escapar(u.nombre)}</label>`).join("")}
    </fieldset>`;
}
function vistaTareas() {
  const app = appPorRuta("tareas");
  const pendientes = estado.datos.tareas.filter((t) => !t.completada);
  const hechas = estado.datos.tareas.filter((t) => t.completada);
  const fila = (t) => editandoEs("tarea", t.id) ? `
    <form id="form-editar-tarea" class="form-tarjeta editar" data-id="${t.id}" data-orden-id="${t.id}" style="--grad:${app.grad}">
      ${camposTarea(t)}
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <div class="fila ${t.completada ? "hecho" : ""}" data-orden-id="${t.id}" style="--grad:${app.grad}">
      <button class="casilla" type="button" data-accion="toggle-tarea" data-id="${t.id}"
        aria-pressed="${t.completada}" aria-label="${t.completada ? "Desmarcar" : "Marcar hecha"}: ${escapar(t.titulo)}">${icono("check")}</button>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(t.titulo)}</div>
        <div class="fila-detalle">
          ${prioridadHtml(t)}
          ${responsableHtml(t)}
          ${etiquetaFecha(t)}
          ${repetirHtml(t)}
          ${t.completada ? `<span class="etiqueta hecha">Hecha 🎉</span>` : ""}
          ${creadoPorHtml(t)}
        </div>
      </div>
      ${botonesFila("tarea", t.id, t.titulo, { duplicar: true })}
    </div>`;
  return `${hero(app)}
  <form id="form-tareas" class="form-tarjeta" style="--grad:${app.grad}">
    ${camposTarea()}
    <button type="submit" class="btn primario enorme" style="margin-top:.8rem">Añadir tarea</button>
  </form>
  ${estado.datos.tareas.length
    ? `<div data-orden-lista="tasks">${pendientes.map(fila).join("")}</div>
       ${hechas.length ? `<h2 class="seccion-titulo">Hechas (${hechas.length})</h2>
       <div data-orden-lista="tasks">${hechas.map(fila).join("")}</div>` : ""}`
    : vacio(app, "No hay tareas. ¡Casa en orden! 🎉 Añade la primera cuando haga falta.", "tarea")}`;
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
          ${r.pospuesto_hasta && new Date(r.pospuesto_hasta) > new Date()
            ? `<span class="etiqueta hoy">⏰ Pospuesto hasta las ${new Date(r.pospuesto_hasta).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>` : ""}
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
    <div><p style="margin:0;font-weight:750;text-transform:uppercase;letter-spacing:.05em">Lo siguiente · ${proximo.cuando === "pospuesto" ? `pospuesto hasta las ${escapar(proximo.hora)}` : escapar(proximo.cuando)}</p>
    <h2>${escapar(proximo.titulo)}</h2>
    ${proximo.nota ? `<p>${escapar(proximo.nota)}</p>` : ""}
    <div class="barra-acciones">
      ${proximo.cuando === "hoy" || proximo.cuando === "pospuesto" ? `<button class="btn btn-hecho-grande" type="button"
        data-accion="hecho-recordatorio" data-id="${proximo.id}" data-hecho="1">✓ Ya está hecho</button>` : ""}
      <button class="btn btn-posponer" type="button" data-accion="posponer-recordatorio"
        data-id="${proximo.id}" data-minutos="10">⏰ Posponer 10 min</button>
      <button class="btn btn-posponer" type="button" data-accion="posponer-recordatorio"
        data-id="${proximo.id}" data-minutos="60">⏰ Posponer 1 h</button>
    </div>
    </div>
  </section>` : ""}
  ${porCuando.hoy.length ? `<h2 class="seccion-titulo">Hoy</h2><div class="linea-tiempo">${porCuando.hoy.map(momento).join("")}</div>` : ""}
  ${porCuando["mañana"].length ? `<h2 class="seccion-titulo">Mañana</h2><div class="linea-tiempo">${porCuando["mañana"].map(momento).join("")}</div>` : ""}
  ${!proximos.length ? vacio(app, "No hay recordatorios para hoy ni mañana. Día tranquilo. 🎉", "recordatorio") : ""}
  <h2 class="seccion-titulo">🗓️ La semana</h2>
  <div class="semana">
    ${DIAS.map((dia, i) => {
      const delDia = recordatorios.filter((r) => r.activo && r.dias.includes(i))
        .sort((a, b) => a.hora.localeCompare(b.hora));
      const esHoy = i === (new Date().getDay() + 6) % 7;
      return `<section class="semana-dia ${esHoy ? "hoy" : ""}" aria-label="${dia}${esHoy ? " (hoy)" : ""}">
        <h3>${dia}${esHoy ? " · hoy" : ""}</h3>
        ${delDia.length ? delDia.map((r) => `<p><strong>${escapar(r.hora)}</strong> ${escapar(r.titulo)}</p>`).join("")
          : `<p class="texto-suave">Nada</p>`}
      </section>`;
    }).join("")}
  </div>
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
function selectorColorNota(actual, prefijo) {
  return `<fieldset class="dias colores-nota">
    <legend>Color de la nota</legend>
    <label class="color-opcion"><input type="radio" name="color" value=""
      ${!actual ? "checked" : ""}> Automático</label>
    ${COLORES_NOTA.map((c) => `<label class="color-opcion">
      <input type="radio" name="color" value="${c}" ${actual === c ? "checked" : ""}>
      <span class="muestra-color nota-${c}" aria-hidden="true"></span> ${c}</label>`).join("")}
  </fieldset>`;
}
function fotoNotaHtml(n) {
  const foto = n.foto_url || (n.tiene_foto ? `/api/notes/${n.id}/foto` : null);
  return foto ? `<img class="nota-foto" src="${escapar(foto)}" alt="Foto de la nota ${escapar(n.titulo)}">` : "";
}
function vistaNotas() {
  const app = appPorRuta("notas");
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
    ${selectorColorNota("", "nueva")}
    <label class="casilla-linea">
      <input type="checkbox" name="fijada"> Fijar arriba 📌</label>
    <label class="btn suave" for="nota-foto-nueva">📷 Añadir una foto</label>
    <input id="nota-foto-nueva" name="foto" type="file" accept="image/*" class="sr-solo">
    <button type="submit" class="btn primario enorme">Pegar nota</button>
  </form>
  ${estado.datos.notas.length ? buscador("notas", "Buscar en las notas…") : ""}
  ${notas.length ? `<div class="rejilla-notas" data-orden-lista="notes">${notas.map((n, i) => editandoEs("nota", n.id) ? `
    <form id="form-editar-nota" class="form-tarjeta editar" data-id="${n.id}" data-orden-id="${n.id}" style="--grad:${app.grad}">
      <div class="campo"><label for="en-titulo">Título</label>
        <input id="en-titulo" name="titulo" value="${escapar(n.titulo)}" required maxlength="160"></div>
      <div style="margin-top:.7rem"><label for="en-contenido">Nota</label>
        <textarea id="en-contenido" name="contenido" rows="4" maxlength="4000">${escapar(n.contenido)}</textarea></div>
      ${selectorColorNota(n.color || "", "editar")}
      ${fotoNotaHtml(n)}
      <div class="barra-acciones">
        <label class="btn suave" for="nota-foto-editar">📷 ${n.tiene_foto ? "Cambiar la foto" : "Añadir una foto"}</label>
        <input id="nota-foto-editar" name="foto" type="file" accept="image/*" class="sr-solo">
        ${n.tiene_foto ? `<button class="btn suave" type="button" data-accion="quitar-foto-nota" data-id="${n.id}">Quitar foto</button>` : ""}
      </div>
      <label class="casilla-linea">
        <input type="checkbox" name="fijada" ${n.fijada ? "checked" : ""}> Fijar arriba 📌</label>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <article class="nota ${COLORES_NOTA.includes(n.color) ? n.color : COLORES_NOTA[i % COLORES_NOTA.length]}" data-orden-id="${n.id}">
      <h2>${n.fijada ? "📌 " : ""}${escapar(n.titulo)}</h2>
      ${fotoNotaHtml(n)}
      <p>${escapar(n.contenido)}</p>
      <div class="nota-autor">${creadoPorHtml(n)}</div>
      <span class="fila-acciones nota-acciones">
        ${botonesMover(n.titulo)}
        <button class="btn-icono-fila" type="button" data-accion="duplicar" data-tipo="nota"
          data-id="${n.id}" aria-label="Duplicar la nota ${escapar(n.titulo)}" title="Duplicar">⧉</button>
        <button class="btn-icono-fila" type="button" data-accion="editar" data-tipo="nota"
          data-id="${n.id}" aria-label="Editar la nota ${escapar(n.titulo)}">${icono("editar")}</button>
        <button class="btn-borrar" type="button" data-accion="borrar-nota" data-id="${n.id}" aria-label="Quitar la nota ${escapar(n.titulo)}">${icono("borrar")}</button>
      </span>
    </article>`).join("")}</div>`
    : vacio(app, estado.datos.notas.length
        ? `Ninguna nota coincide con «${escapar(estado.busqueda.notas)}».`
        : "La nevera está vacía. Pega la primera nota.", estado.datos.notas.length ? null : "nota")}`;
}

/* ---------- Vista: Familia ---------- */
function vistaFamilia() {
  const app = appPorRuta("familia");
  const contactos = estado.datos.contactos;
  const tarjeta = (c) => editandoEs("contacto", c.id) ? `
    <form id="form-editar-contacto" class="form-tarjeta editar" data-id="${c.id}" data-orden-id="${c.id}" style="--grad:${app.grad}">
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
    <article class="tarjeta contacto" data-orden-id="${c.id}" style="--grad:${app.grad}">
      <span class="contacto-avatar">${icono("familia")}</span>
      <h2>${escapar(c.nombre)}</h2>
      <p class="telefono">${escapar(c.telefono)}</p>
      ${c.nota ? `<p class="nota-contacto">${escapar(c.nota)}</p>` : `<p class="nota-contacto"></p>`}
      <p class="contacto-autor">${creadoPorHtml(c)}</p>
      <a class="btn-llamar" href="tel:${escapar(String(c.telefono).replace(/[^+\d]/g, ""))}">
        ${icono("telefono")} Llamar ahora</a>
      <span class="fila-acciones contacto-acciones">
        ${botonesMover(c.nombre)}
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
  ${bloqueSorteo()}
  <h2 class="seccion-titulo">Personas de la casa</h2>
  <div class="rejilla">${miembros}</div>
  <h2 class="seccion-titulo">Contactos para llamar</h2>
  ${contactos.length ? `<div class="rejilla" data-orden-lista="contacts">${contactos.map(tarjeta).join("")}</div>`
    : vacio(app, "Todavía no hay contactos. Añade el primero.", "contacto")}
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
    sorteos: "¿Quién friega hoy? ¿Quién saca la basura? Aquí lo decide la suerte, con historial para que toque a todos por igual.",
    calendario: "Todo el mes de casa en una pantalla: tareas, recordatorios, cumpleaños y vencimientos. Toca un día y lo ves.",
    menu: "Qué se come cada día de la semana. Los ingredientes pasan a la lista de la compra con un botón.",
    casa: "Las cosas que caducan: la caldera, la ITV, los seguros, el DNI. Avisa antes de que venzan.",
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
    <h2 style="margin-top:0">Mi nombre, mi color y mi saludo</h2>
    <div class="form-fila">
      <div class="campo"><label for="perfil-nombre">Nombre</label>
        <input id="perfil-nombre" name="nombre" value="${escapar(yo.nombre)}" required maxlength="60"></div>
      <div class="campo pequeno"><label for="perfil-color">Color de mi avatar</label>
        <select id="perfil-color" name="color">
          ${COLORES_PERFIL.map((c) => `<option value="${c}" ${c === yo.color ? "selected" : ""}>${c}</option>`).join("")}
        </select></div>
      <div class="campo pequeno"><label for="perfil-acento">Mi color de acento</label>
        <select id="perfil-acento" name="acento">
          ${COLORES_PERFIL.map((c) => `<option value="${c}" ${c === (yo.acento || yo.color) ? "selected" : ""}>${c}</option>`).join("")}
        </select></div>
    </div>
    <div class="campo" style="margin-top:.7rem"><label for="perfil-frase">Mi frase de saludo</label>
      <input id="perfil-frase" name="frase" value="${escapar(yo.frase || "")}"
        placeholder="Por ejemplo: Hoy se come en familia 🍲" maxlength="120"></div>
    <fieldset class="dias" style="margin:.9rem 0">
      <legend>Mi pantalla de Inicio</legend>
      <label><input type="checkbox" name="mostrarResumen"
        ${preferenciasInicio().mostrarResumen ? "checked" : ""}> Mostrar el resumen</label>
      <label><input type="checkbox" name="mostrarActividad"
        ${preferenciasInicio().mostrarActividad ? "checked" : ""}> Mostrar la actividad de la familia</label>
      <label><input type="checkbox" name="animaciones"
        ${preferenciasInicio().animaciones ? "checked" : ""}> Animaciones suaves
        (se apagan solas con la letra grande)</label>
    </fieldset>
    <p class="texto-suave">El orden de los bloques se cambia en Inicio con
    «🎨 Personalizar Inicio». Tu acento tiñe botones y enlaces solo para ti.</p>
    <button type="submit" class="btn primario enorme">Guardar</button>
  </form>

  <h2 class="seccion-titulo">🏅 Mis insignias</h2>
  ${estado.insignias.length ? `<div class="rejilla-insignias">
    ${estado.insignias.map((ins) => `
    <article class="tarjeta insignia ${ins.conseguida ? "conseguida" : "pendiente"}">
      <span class="insignia-icono" aria-hidden="true">${escapar(ins.icono)}</span>
      <h3>${escapar(ins.nombre)}</h3>
      <p>${escapar(ins.descripcion)}</p>
      <p class="insignia-progreso">${ins.conseguida ? "¡Conseguida! 🎉" : `${ins.progreso} de ${ins.meta}`}</p>
      <div class="barra-progreso" role="progressbar" aria-valuenow="${ins.progreso}"
        aria-valuemin="0" aria-valuemax="${ins.meta}" aria-label="Progreso de ${escapar(ins.nombre)}">
        <span style="width:${ins.meta ? Math.min(100, Math.round(ins.progreso / ins.meta * 100)) : 0}%"></span>
      </div>
    </article>`).join("")}
  </div>` : `<article class="tarjeta"><p style="margin:0">Todavía no hay insignias. Añade cosas a la casa y aparecerán aquí.</p></article>`}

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
  let items = estado.itemsSeccion[seccion.slug] || [];
  if (seccion.plantilla === "fechas") {
    items = [...items].sort((a, b) => {
      const da = cuentaAtras(a.fecha), db = cuentaAtras(b.fecha);
      if (!da) return 1; if (!db) return -1;
      if ((da.dias >= 0) !== (db.dias >= 0)) return da.dias >= 0 ? -1 : 1;
      return da.dias - db.dias;
    });
  }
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
  const campos = (i = {}) => {
    const sufijo = i.id || "nuevo";
    const extra = {
      lista: `<div class="campo"><label for="gen-detalle-${sufijo}">Detalle (opcional)</label>
        <input id="gen-detalle-${sufijo}" name="detalle" value="${escapar(i.detalle || "")}" maxlength="300"></div>`,
      notas: "",
      fechas: `<div class="campo"><label for="gen-detalle-${sufijo}">Detalle (opcional)</label>
        <input id="gen-detalle-${sufijo}" name="detalle" value="${escapar(i.detalle || "")}" maxlength="300"></div>`,
      recordatorios: `<div class="campo pequeno"><label for="gen-hora-${sufijo}">Hora</label>
        <input id="gen-hora-${sufijo}" name="hora" type="time" value="${escapar(i.hora || "")}" required></div>
        <div class="campo"><label for="gen-detalle-${sufijo}">Nota (opcional)</label>
        <input id="gen-detalle-${sufijo}" name="detalle" value="${escapar(i.detalle || "")}" maxlength="300"></div>`,
      contactos: `<div class="campo pequeno"><label for="gen-telefono-${sufijo}">Teléfono</label>
        <input id="gen-telefono-${sufijo}" name="telefono" type="tel" value="${escapar(i.telefono || "")}" required maxlength="25"></div>
        <div class="campo"><label for="gen-detalle-${sufijo}">Nota (opcional)</label>
        <input id="gen-detalle-${sufijo}" name="detalle" value="${escapar(i.detalle || "")}" maxlength="300"></div>`,
    }[seccion.plantilla] || "";
    return `<div class="form-fila">
      <div class="campo"><label for="gen-titulo-${sufijo}">${seccion.plantilla === "contactos" ? "Nombre" : "¿Qué añadimos?"}</label>
        <input id="gen-titulo-${sufijo}" name="titulo" value="${escapar(i.titulo || "")}" required maxlength="160"></div>
      ${extra}
      <div class="campo pequeno"><label for="gen-fecha-${sufijo}">Fecha${seccion.plantilla === "fechas" ? "" : " (opcional)"}</label>
        <input id="gen-fecha-${sufijo}" name="fecha" type="date" value="${escapar(i.fecha || "")}"
          ${seccion.plantilla === "fechas" ? "required" : ""}></div>
    </div>
    ${seccion.plantilla === "notas" ? `<div style="margin-top:.7rem">
      <label for="gen-detalle-${sufijo}">Nota</label>
      <textarea id="gen-detalle-${sufijo}" name="detalle" rows="3" maxlength="2000">${escapar(i.detalle || "")}</textarea></div>` : ""}`;
  };
  const formulario = `
  <form id="form-generico" class="form-tarjeta" data-slug="${seccion.slug}" style="--grad:${app.grad}">
    ${campos()}
    <button type="submit" class="btn primario enorme" style="margin-top:.8rem">Añadir</button>
  </form>`;
  const accionesGen = (i) => `<span class="fila-acciones">
      ${botonesMover(i.titulo)}
      <button class="btn-icono-fila" type="button" data-accion="duplicar-generico"
        data-slug="${seccion.slug}" data-id="${i.id}" aria-label="Duplicar ${escapar(i.titulo)}" title="Duplicar">⧉</button>
      <button class="btn-icono-fila" type="button" data-accion="editar" data-tipo="generico"
        data-id="${i.id}" aria-label="Editar ${escapar(i.titulo)}">${icono("editar")}</button>
      <button class="btn-borrar" type="button" data-accion="borrar-generico"
        data-slug="${seccion.slug}" data-id="${i.id}" aria-label="Borrar ${escapar(i.titulo)}">${icono("borrar")}</button>
    </span>`;
  const fechaHtml = (i) => {
    if (!i.fecha) return "";
    const cuenta = cuentaAtras(i.fecha);
    if (seccion.plantilla === "fechas") {
      return `<span class="etiqueta ${cuenta.dias === 0 ? "hecha" : cuenta.dias > 0 ? "hoy" : ""}">
        🎂 ${fechaBonita(i.fecha)} · ${cuenta.texto}</span>`;
    }
    return `<span class="etiqueta">📅 ${fechaBonita(i.fecha)}</span>`;
  };
  const fila = (i) => {
    if (editandoEs("generico", i.id)) {
      return `<form id="form-editar-generico" class="form-tarjeta editar" data-slug="${seccion.slug}"
        data-id="${i.id}" data-orden-id="${i.id}" style="--grad:${app.grad}">
        ${campos(i)}
        <div class="barra-acciones">
          <button type="submit" class="btn primario">Guardar</button>
          <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
        </div></form>`;
    }
    if (seccion.plantilla === "contactos") {
      return `<article class="tarjeta contacto" data-orden-id="${i.id}" style="--grad:${app.grad}">
        <span class="contacto-avatar"><span class="emoji-icono" aria-hidden="true">${escapar(seccion.icono)}</span></span>
        <h2>${escapar(i.titulo)}</h2>
        <p class="telefono">${escapar(i.telefono)}</p>
        <p class="nota-contacto">${escapar(i.detalle || "")}</p>
        ${fechaHtml(i) ? `<p>${fechaHtml(i)}</p>` : ""}
        <p class="contacto-autor">${creadoPorHtml(i)}</p>
        <a class="btn-llamar" href="tel:${escapar(String(i.telefono).replace(/[^+\d]/g, ""))}">
          ${icono("telefono")} Llamar ahora</a>
        <span class="fila-acciones contacto-acciones">${accionesGen(i)}</span></article>`;
    }
    if (seccion.plantilla === "notas") {
      return `<article class="nota verde" data-orden-id="${i.id}">
        <h2>${escapar(i.titulo)}</h2><p>${escapar(i.detalle || "")}</p>
        ${fechaHtml(i)}
        <div class="nota-autor">${creadoPorHtml(i)}</div>
        <span class="fila-acciones nota-acciones">${accionesGen(i)}</span></article>`;
    }
    if (seccion.plantilla === "fechas") {
      const cuenta = cuentaAtras(i.fecha);
      return `<div class="fila fecha-fila" data-orden-id="${i.id}" style="--grad:${app.grad}">
        <span class="cuenta-atras" aria-hidden="true">${cuenta && cuenta.dias === 0 ? "🎉" : "🎂"}</span>
        <div class="fila-texto">
          <div class="fila-titulo">${escapar(i.titulo)}</div>
          <div class="fila-detalle">
            ${fechaHtml(i)}
            ${i.detalle ? `<span>${escapar(i.detalle)}</span>` : ""}
            ${creadoPorHtml(i)}
          </div>
        </div>
        ${accionesGen(i)}
      </div>`;
    }
    const hecho = seccion.plantilla === "recordatorios" ? i.hecho_hoy : i.hecho;
    return `<div class="fila ${hecho ? "hecho" : ""}" data-orden-id="${i.id}" style="--grad:${app.grad}">
      ${seccion.plantilla === "recordatorios"
        ? `<span class="hora" style="font-size:1.5rem;font-weight:850">${escapar(i.hora || "")}</span>`
        : `<button class="casilla" type="button" data-accion="toggle-generico"
            data-slug="${seccion.slug}" data-id="${i.id}" aria-pressed="${i.hecho}"
            aria-label="Marcar hecho: ${escapar(i.titulo)}">${icono("check")}</button>`}
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(i.titulo)}</div>
        <div class="fila-detalle">
          ${i.detalle ? `<span>${escapar(i.detalle)}</span>` : ""}
          ${fechaHtml(i)}
          ${hecho ? `<span class="etiqueta hecha">✓ Hecho</span>` : ""}
          ${creadoPorHtml(i)}
        </div>
      </div>
      <span class="fila-acciones">
        ${seccion.plantilla === "recordatorios" ? `<button class="btn ${hecho ? "suave" : "primario"}"
          type="button" data-accion="hecho-generico" data-slug="${seccion.slug}"
          data-id="${i.id}" data-hecho="${hecho ? "0" : "1"}" style="--grad:${app.grad}">
          ${hecho ? "Deshacer" : "✓ Ya está hecho"}</button>` : ""}
        ${accionesGen(i)}
      </span>
    </div>`;
  };
  const enRejilla = ["contactos", "notas"].includes(seccion.plantilla);
  const lista = items.length
    ? `<div class="${seccion.plantilla === "contactos" ? "rejilla" : seccion.plantilla === "notas" ? "rejilla-notas" : ""}"
        data-orden-lista="seccion:${seccion.slug}">${items.map(fila).join("")}</div>`
    : vacio(app, "Todavía no hay nada aquí. Añade lo primero.", `seccion:${seccion.slug}`);
  return `${cabecera}${formulario}${lista}`;
}

/* ---------- Vista: Sorteos (categorías con historial) ---------- */
const EMOJIS_SORTEO = ["🎲", "🍽️", "🗑️", "🍳", "🎬", "🧹", "🚗", "🐶", "🌱", "🛒", "🎮", "⭐"];
function camposSorteo(sorteo = {}) {
  const sufijo = sorteo.id || "nuevo";
  const participantes = sorteo.participantes || estado.usuarios.map((u) => u.id);
  return `<div class="form-fila">
    <div class="campo"><label for="sorteo-nombre-${sufijo}">Nombre del sorteo</label>
      <input id="sorteo-nombre-${sufijo}" name="nombre" required maxlength="60"
        value="${escapar(sorteo.nombre || "")}"
        placeholder="Por ejemplo: ¿Quién friega hoy?"></div>
    <div class="campo pequeno"><label for="sorteo-frecuencia-${sufijo}">¿Cada cuánto?</label>
      <select id="sorteo-frecuencia-${sufijo}" name="frecuencia">
        <option value="diaria" ${sorteo.frecuencia === "diaria" ? "selected" : ""}>Cada día</option>
        <option value="semanal" ${sorteo.frecuencia === "semanal" ? "selected" : ""}>Cada semana</option>
        <option value="manual" ${sorteo.frecuencia === "manual" ? "selected" : ""}>Cuando queramos</option>
      </select></div>
    <div class="campo pequeno"><label for="sorteo-modo-${sufijo}">¿Cómo se elige?</label>
      <select id="sorteo-modo-${sufijo}" name="modo">
        <option value="rueda" ${sorteo.modo !== "azar" ? "selected" : ""}>Rueda justa (reparte)</option>
        <option value="azar" ${sorteo.modo === "azar" ? "selected" : ""}>Azar puro</option>
      </select></div>
    <div class="campo pequeno"><label for="sorteo-color-${sufijo}">Color</label>
      <select id="sorteo-color-${sufijo}" name="color">
        ${COLORES_PERFIL.map((c) => `<option value="${c}"
          ${c === (sorteo.color || "#0ea5e9") ? "selected" : ""}>${c}</option>`).join("")}
      </select></div>
  </div>
  <fieldset class="dias" style="margin:.9rem 0">
    <legend>Icono</legend>
    ${EMOJIS_SORTEO.map((e, i) => `<label class="emoji-opcion">
      <input type="radio" name="icono" value="${e}"
        ${(sorteo.icono ? sorteo.icono === e : i === 0) ? "checked" : ""}> ${e}</label>`).join("")}
  </fieldset>
  <fieldset class="dias" style="margin:.9rem 0">
    <legend>¿Quién entra en el sorteo?</legend>
    ${estado.usuarios.map((u) => `<label class="participante-opcion">
      <input type="checkbox" name="participante" value="${u.id}"
        ${participantes.includes(u.id) ? "checked" : ""}>
      ${avatarHtml(u, "mini")} ${escapar(u.nombre)}</label>`).join("")}
  </fieldset>
  <label class="casilla-linea"><input type="checkbox" name="visible"
    ${sorteo.visible !== false ? "checked" : ""}> Visible para toda la familia</label>
  <p class="texto-suave">La <strong>rueda justa</strong> mira el historial y le toca a
  quien menos veces le ha tocado. El <strong>azar puro</strong> no mira nada.</p>`;
}
function historialSorteoHtml(sorteo) {
  const historial = sorteo.historial || [];
  if (!historial.length) return `<p class="texto-suave">Todavía no hay resultados.</p>`;
  return `<ul class="historial-sorteo">
    ${historial.map((r) => {
      const elegido = personaDe(r.user_id, r.elegido_nombre, r.elegido_color,
        r.elegido_tiene_foto);
      const hechoPor = r.hecho_por && r.hecho_por !== r.user_id
        ? ` · lo hizo ${escapar(r.hecho_por_nombre || "")}` : "";
      return `<li>${avatarHtml(elegido, "mini")}
        <span><strong>${escapar(elegido.nombre)}</strong>
        <small>${fechaBonita(r.fecha)}${r.estado === "sustituido"
          ? " · se rehízo el sorteo" : ""}${r.hecho ? ` · ✓ hecho${hechoPor}` : ""}</small></span>
      </li>`;
    }).join("")}
  </ul>`;
}
function vistaSorteos() {
  const app = appPorRuta("sorteos");
  const esAdmin = estado.usuario && estado.usuario.rol === "admin";
  const sorteos = estado.sorteos.filter((x) => x.visible || esAdmin);
  const tarjeta = (sorteo) => {
    if (editandoEs("sorteo", sorteo.id)) {
      return `<form id="form-editar-sorteo" class="form-tarjeta editar"
        data-id="${sorteo.id}" data-orden-id="${sorteo.id}" style="--grad:${gradDe(sorteo.color)}">
        ${camposSorteo(sorteo)}
        <div class="barra-acciones">
          <button type="submit" class="btn primario">Guardar sorteo</button>
          <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
        </div></form>`;
    }
    const actual = sorteo.actual;
    const elegido = actual ? personaDe(actual.user_id, actual.elegido_nombre,
      actual.elegido_color, actual.elegido_tiene_foto) : null;
    const puedoRehacer = esAdmin || !actual
      || (estado.usuario && actual.user_id === estado.usuario.id);
    return `<article class="tarjeta sorteo-tarjeta" data-orden-id="${sorteo.id}"
      style="--grad:${gradDe(sorteo.color)}">
      <div class="tarjeta-cabecera">
        <h2><span aria-hidden="true">${escapar(sorteo.icono)}</span> ${escapar(sorteo.nombre)}
          ${sorteo.visible ? "" : `<span class="etiqueta">Oculto</span>`}</h2>
        ${esAdmin ? `<span class="fila-acciones">${botonesMover(sorteo.nombre)}
          <button class="btn-icono-fila" type="button" data-accion="editar"
            data-tipo="sorteo" data-id="${sorteo.id}"
            aria-label="Editar ${escapar(sorteo.nombre)}">${icono("editar")}</button>
          <button class="btn suave" type="button" data-accion="ocultar-sorteo"
            data-id="${sorteo.id}" data-visible="${sorteo.visible ? "0" : "1"}">
            ${sorteo.visible ? "Ocultar" : "Mostrar"}</button>
          <button class="btn peligro" type="button" data-accion="borrar-sorteo"
            data-id="${sorteo.id}">Borrar</button></span>` : ""}
      </div>
      <p class="texto-suave">${sorteo.frecuencia === "diaria" ? "Cada día"
        : sorteo.frecuencia === "semanal" ? "Cada semana" : "Cuando queráis"}
        · ${sorteo.modo === "rueda" ? "rueda justa" : "azar puro"}
        · entran ${sorteo.participantes.map((id) => {
            const persona = estado.usuarios.find((u) => u.id === id);
            return persona ? escapar(persona.nombre) : "";
          }).filter(Boolean).join(", ")}</p>
      <div class="sorteo-actual" data-ruleta="${sorteo.id}">
        ${elegido ? `${avatarHtml(elegido, "grande")}
          <span><small>${textoFrecuencia(sorteo.frecuencia)} le toca a</small>
          <strong class="sorteo-nombre">${escapar(elegido.nombre)}</strong>
          ${actual.hecho ? `<span class="etiqueta hecha">✓ Ya está hecho${actual.hecho_por_nombre
            ? ` · ${escapar(actual.hecho_por_nombre)}` : ""}</span>` : ""}</span>`
          : `<span><strong>Todavía sin sortear</strong>
             <small>Toca «Sortear» cuando queráis decidirlo.</small></span>`}
      </div>
      <div class="barra-acciones">
        ${actual ? `<button class="btn ${actual.hecho ? "suave" : "primario enorme"}"
          type="button" data-accion="hecho-sorteo" data-id="${sorteo.id}"
          data-hecho="${actual.hecho ? "0" : "1"}">
          ${actual.hecho ? "Deshacer" : "✓ Ya está hecho"}</button>` : ""}
        ${puedoRehacer ? `<button class="btn suave" type="button"
          data-accion="sortear-sorteo" data-id="${sorteo.id}">
          🎲 ${actual ? "Rehacer sorteo" : "Sortear"}</button>` : ""}
      </div>
      <p class="contacto-autor">${creadoPorHtml(sorteo)}</p>
      <details class="historial">
        <summary>🕘 Resultados antiguos (${(sorteo.historial || []).length})</summary>
        ${historialSorteoHtml(sorteo)}
      </details>
    </article>`;
  };
  return `${hero(app)}
  <p class="texto-suave">Cada sorteo es una categoría de la casa: se crea una vez,
  aparece para toda la familia y guarda su historial para repartir con justicia.</p>
  ${sorteos.length
    ? `<div class="sorteos-lista" ${esAdmin ? `data-orden-lista="sorteos"` : ""}>
        ${sorteos.map(tarjeta).join("")}</div>`
    : vacio(app, "Todavía no hay sorteos. La persona administradora puede crear el primero.")}
  ${esAdmin ? `<form id="form-nuevo-sorteo" class="form-tarjeta" style="margin-top:1.4rem;--grad:${app.grad}">
    <h2 style="margin-top:0">➕ Crear un sorteo nuevo</h2>
    <p class="texto-suave">Por ejemplo: sacar la basura, cocinar el domingo,
    elegir película… Al guardar aparece al instante para toda la familia.</p>
    ${camposSorteo()}
    <button type="submit" class="btn primario enorme" style="margin-top:.8rem">
      Aplicar: crear el sorteo</button>
  </form>` : `<article class="tarjeta"><p style="margin:0">Los sorteos los crea y
    edita la persona administradora desde aquí; tú puedes marcar «Ya está hecho»
    y rehacer el sorteo cuando te toque a ti.</p></article>`}`;
}

/* ---------- Vista: Calendario familiar ---------- */
function eventosCalendario() {
  const eventos = new Map();
  const anadir = (fecha, iconoEvento, titulo, ruta, detalle = "") => {
    if (!fecha) return;
    if (!eventos.has(fecha)) eventos.set(fecha, []);
    eventos.get(fecha).push({ icono: iconoEvento, titulo, ruta, detalle });
  };
  for (const tarea of estado.datos.tareas) {
    if (tarea.fecha && !tarea.completada) {
      anadir(tarea.fecha, "✅", tarea.titulo, "tareas",
        tarea.responsable_nombre || tarea.responsable || "");
    }
  }
  for (const dia of estado.diasEspeciales) {
    anadir(dia.fecha, "🎂", dia.titulo, dia.slug, dia.seccion || "");
  }
  for (const v of estado.vencimientos) {
    anadir(v.fecha, "🔧", v.titulo, "casa", v.categoria);
  }
  for (const sorteo of estado.sorteos.filter((x) => x.visible && x.actual)) {
    anadir(sorteo.actual.fecha, sorteo.icono, sorteo.nombre, "sorteos",
      `Le toca a ${sorteo.actual.elegido_nombre || ""}`);
  }
  return eventos;
}
function vistaCalendario() {
  const app = appPorRuta("calendario");
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const base = new Date(hoy.getFullYear(), hoy.getMonth()
    + estado.calendarioDesplazamiento, 1);
  const ano = base.getFullYear(), mes = base.getMonth();
  const primerDiaSemana = (base.getDay() + 6) % 7;
  const diasMes = new Date(ano, mes + 1, 0).getDate();
  const eventos = eventosCalendario();
  /* Recordatorios: se pintan en cada día que tocan, dentro del mes. */
  for (let d = 1; d <= diasMes; d++) {
    const fecha = new Date(ano, mes, d);
    const iso = fecha.toLocaleDateString("sv-SE");
    const diaSemana = (fecha.getDay() + 6) % 7;
    for (const rec of estado.datos.recordatorios) {
      if (rec.activo && rec.dias.includes(diaSemana)) {
        if (!eventos.has(iso)) eventos.set(iso, []);
        eventos.get(iso).push({ icono: "⏰", titulo: rec.titulo,
          ruta: "recordatorios", detalle: rec.hora });
      }
    }
  }
  const hoyIso = hoy.toLocaleDateString("sv-SE");
  const elegido = estado.calendarioDia
    && estado.calendarioDia.startsWith(`${ano}-${String(mes + 1).padStart(2, "0")}`)
    ? estado.calendarioDia : (estado.calendarioDesplazamiento === 0 ? hoyIso : null);
  const celdas = [];
  for (let i = 0; i < primerDiaSemana; i++) celdas.push(`<span class="cal-dia vacio"></span>`);
  for (let d = 1; d <= diasMes; d++) {
    const iso = new Date(ano, mes, d).toLocaleDateString("sv-SE");
    const delDia = eventos.get(iso) || [];
    celdas.push(`<button type="button" class="cal-dia ${iso === hoyIso ? "hoy" : ""}
      ${iso === elegido ? "elegido" : ""}" data-accion="calendario-dia" data-fecha="${iso}"
      aria-label="${d} de ${base.toLocaleDateString("es-ES", { month: "long" })}${delDia.length
        ? `: ${delDia.length} cosas` : ""}" aria-pressed="${iso === elegido}">
      <span class="cal-numero">${d}</span>
      <span class="cal-puntos">${delDia.slice(0, 4).map((e) =>
        `<span aria-hidden="true">${escapar(e.icono)}</span>`).join("")}
        ${delDia.length > 4 ? `<small>+${delDia.length - 4}</small>` : ""}</span>
    </button>`);
  }
  const delElegido = elegido ? (eventos.get(elegido) || []) : [];
  const tituloMes = base.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return `${hero(app)}
  <div class="cal-cabecera">
    <button class="btn suave" type="button" data-accion="calendario-mes" data-delta="-1"
      aria-label="Mes anterior">‹ Anterior</button>
    <h2 class="cal-titulo">${escapar(tituloMes.charAt(0).toUpperCase() + tituloMes.slice(1))}</h2>
    <button class="btn suave" type="button" data-accion="calendario-mes" data-delta="1"
      aria-label="Mes siguiente">Siguiente ›</button>
  </div>
  ${estado.calendarioDesplazamiento !== 0 ? `<p class="cal-volver">
    <button class="btn suave" type="button" data-accion="calendario-hoy">Volver a hoy</button></p>` : ""}
  <div class="cal-semana" aria-hidden="true">
    ${DIAS_CORTOS.map((d) => `<span>${d}</span>`).join("")}
  </div>
  <div class="cal-rejilla">${celdas.join("")}</div>
  <p class="texto-suave cal-leyenda">✅ tareas con fecha · ⏰ recordatorios ·
  🎂 días especiales · 🔧 vencimientos · 🎲 sorteos. Toca un día para verlo.</p>
  <h2 class="seccion-titulo">${elegido
    ? `🗓️ ${fechaBonita(elegido)}${elegido === hoyIso ? " (hoy)" : ""}`
    : "Toca un día para ver qué hay"}</h2>
  ${elegido ? (delElegido.length ? `<div class="cal-lista">
      ${delElegido.map((e) => `<a class="fila resultado-buscar" href="#/${escapar(e.ruta)}">
        <span class="cal-evento-icono" aria-hidden="true">${escapar(e.icono)}</span>
        <span class="fila-texto"><span class="fila-titulo">${escapar(e.titulo)}</span>
        ${e.detalle ? `<span class="fila-detalle">${escapar(e.detalle)}</span>` : ""}</span>
        <span aria-hidden="true">›</span></a>`).join("")}
    </div>` : `<div class="vacio"><p>🌤️ Nada apuntado este día. ¡Día tranquilo!</p></div>`) : ""}`;
}

/* ---------- Vista: Menú semanal ---------- */
function vistaMenu() {
  const app = appPorRuta("menu");
  const hoy = (new Date().getDay() + 6) % 7;
  const platoHtml = (dia, momento, etiqueta, iconoMomento) => {
    const item = estado.menu.find((m) => m.dia === dia && m.momento === momento);
    const clave = `${dia}-${momento}`;
    if (editandoEs("menu", clave)) {
      return `<form id="form-menu" class="menu-plato editar" data-dia="${dia}"
        data-momento="${momento}">
        <h3>${iconoMomento} ${etiqueta}</h3>
        <div class="campo"><label for="menu-plato-${clave}">Plato</label>
          <input id="menu-plato-${clave}" name="plato" required maxlength="120"
            value="${escapar(item ? item.plato : "")}"
            placeholder="Por ejemplo: lentejas con verduras"></div>
        <div class="campo" style="margin-top:.6rem">
          <label for="menu-ingredientes-${clave}">Ingredientes (uno por línea)</label>
          <textarea id="menu-ingredientes-${clave}" name="ingredientes" rows="3"
            maxlength="1000" placeholder="Lentejas&#10;Zanahorias&#10;Cebolla">${escapar(item ? item.ingredientes : "")}</textarea></div>
        <div class="barra-acciones">
          <button type="submit" class="btn primario">Guardar</button>
          <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
        </div></form>`;
    }
    if (!item) {
      return `<div class="menu-plato vacio-plato">
        <h3>${iconoMomento} ${etiqueta}</h3>
        <p class="texto-suave">Sin decidir todavía.</p>
        <button class="btn suave" type="button" data-accion="editar" data-tipo="menu"
          data-id="${clave}">＋ Poner plato</button></div>`;
    }
    return `<div class="menu-plato">
      <h3>${iconoMomento} ${etiqueta}</h3>
      <p class="menu-nombre">${escapar(item.plato)}</p>
      ${item.ingredientes ? `<p class="menu-ingredientes">🧺 ${escapar(
        item.ingredientes.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean).join(" · "))}</p>` : ""}
      <p class="contacto-autor">${creadoPorHtml(item)}</p>
      <span class="fila-acciones">
        <button class="btn-icono-fila" type="button" data-accion="editar" data-tipo="menu"
          data-id="${clave}" aria-label="Editar ${escapar(item.plato)}">${icono("editar")}</button>
        <button class="btn-borrar" type="button" data-accion="borrar-menu"
          data-id="${item.id}" aria-label="Quitar ${escapar(item.plato)} del menú">${icono("borrar")}</button>
      </span></div>`;
  };
  const ordenDias = [0, 1, 2, 3, 4, 5, 6];
  return `${hero(app)}
  <div class="barra-acciones menu-acciones">
    <button class="btn primario enorme" type="button" data-accion="menu-a-compra" data-dia="">
      🛒 Pasar ingredientes de la semana a la compra</button>
    <button class="btn suave" type="button" data-accion="menu-a-compra" data-dia="${hoy}">
      Solo los de hoy</button>
  </div>
  <p class="texto-suave">Escribe el plato y sus ingredientes; con el botón de arriba
  pasan a la lista de la compra sin duplicar lo que ya esté apuntado.</p>
  <div class="menu-semana">
    ${ordenDias.map((dia) => `<section class="tarjeta menu-dia ${dia === hoy ? "hoy" : ""}"
      aria-label="Menú del ${DIAS[dia].toLowerCase()}">
      <h2>${DIAS[dia]}${dia === hoy ? ` <span class="etiqueta hoy">Hoy</span>` : ""}</h2>
      ${platoHtml(dia, "comida", "Comida", "🍲")}
      ${platoHtml(dia, "cena", "Cena", "🌙")}
    </section>`).join("")}
  </div>`;
}

/* ---------- Vista: Casa al día (vencimientos) ---------- */
const CATEGORIAS_CASA = ["Casa", "Coche", "Seguros", "Documentos", "Salud", "Mascotas", "Otro"];
function camposVencimiento(item = {}) {
  const sufijo = item.id || "nuevo";
  return `<div class="form-fila">
    <div class="campo"><label for="casa-titulo-${sufijo}">¿Qué vence?</label>
      <input id="casa-titulo-${sufijo}" name="titulo" required maxlength="120"
        value="${escapar(item.titulo || "")}"
        placeholder="Por ejemplo: revisión de la caldera"></div>
    <div class="campo pequeno"><label for="casa-categoria-${sufijo}">Tipo</label>
      <select id="casa-categoria-${sufijo}" name="categoria">
        ${CATEGORIAS_CASA.map((c) => `<option value="${c}"
          ${c === (item.categoria || "Casa") ? "selected" : ""}>${c}</option>`).join("")}
      </select></div>
    <div class="campo pequeno"><label for="casa-fecha-${sufijo}">Fecha</label>
      <input id="casa-fecha-${sufijo}" name="fecha" type="date" required
        value="${escapar(item.fecha || "")}"></div>
  </div>
  <div class="form-fila" style="margin-top:.7rem">
    <div class="campo"><label for="casa-nota-${sufijo}">Nota (opcional)</label>
      <input id="casa-nota-${sufijo}" name="nota" maxlength="300"
        value="${escapar(item.nota || "")}"
        placeholder="Por ejemplo: llamar al técnico de siempre"></div>
    <div class="campo pequeno"><label for="casa-avisar-${sufijo}">Avisar antes (días)</label>
      <input id="casa-avisar-${sufijo}" name="avisar_dias" type="number" min="0" max="365"
        value="${item.avisar_dias ?? 30}"></div>
    <div class="campo pequeno"><label for="casa-renovar-${sufijo}">Se renueva cada (meses)</label>
      <input id="casa-renovar-${sufijo}" name="renovar_meses" type="number" min="1" max="120"
        value="${item.renovar_meses ?? 12}"></div>
  </div>`;
}
function vistaCasa() {
  const app = appPorRuta("casa");
  const items = [...estado.vencimientos]
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const fila = (item) => {
    if (editandoEs("vencimiento", item.id)) {
      return `<form id="form-editar-vencimiento" class="form-tarjeta editar"
        data-id="${item.id}" data-orden-id="${item.id}" style="--grad:${app.grad}">
        ${camposVencimiento(item)}
        <div class="barra-acciones">
          <button type="submit" class="btn primario">Guardar</button>
          <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
        </div></form>`;
    }
    const cuenta = cuentaAtras(item.fecha);
    const estadoTexto = cuenta.dias < 0
      ? `<span class="etiqueta vencida">⚠️ Venció hace ${-cuenta.dias} días</span>`
      : cuenta.dias === 0 ? `<span class="etiqueta vencida">⚠️ Vence hoy</span>`
      : cuenta.dias <= (item.avisar_dias ?? 30)
        ? `<span class="etiqueta hoy">⏳ ${cuenta.texto}</span>`
        : `<span class="etiqueta hecha">✓ ${cuenta.texto}</span>`;
    return `<div class="fila vencimiento" data-orden-id="${item.id}" style="--grad:${app.grad}">
      <span class="cuenta-atras" aria-hidden="true">${cuenta.dias < 0 ? "⚠️" : "🔧"}</span>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(item.titulo)}</div>
        <div class="fila-detalle">
          <span class="etiqueta">${escapar(item.categoria)}</span>
          <span>🗓️ ${fechaBonita(item.fecha)}</span>
          ${estadoTexto}
          ${item.nota ? `<span>${escapar(item.nota)}</span>` : ""}
          ${creadoPorHtml(item)}
        </div>
      </div>
      <span class="fila-acciones">
        <button class="btn primario" type="button" data-accion="renovar-vencimiento"
          data-id="${item.id}">✓ Renovar +${item.renovar_meses ?? 12} meses</button>
        ${botonesMover(item.titulo)}
        <button class="btn-icono-fila" type="button" data-accion="duplicar-vencimiento"
          data-id="${item.id}" aria-label="Duplicar ${escapar(item.titulo)}" title="Duplicar">⧉</button>
        <button class="btn-icono-fila" type="button" data-accion="editar"
          data-tipo="vencimiento" data-id="${item.id}"
          aria-label="Editar ${escapar(item.titulo)}">${icono("editar")}</button>
        <button class="btn-borrar" type="button" data-accion="borrar-vencimiento"
          data-id="${item.id}" aria-label="Borrar ${escapar(item.titulo)}">${icono("borrar")}</button>
      </span>
    </div>`;
  };
  return `${hero(app)}
  <p class="texto-suave">Caldera, filtros, ITV, seguros, DNI… Apunta la fecha y
  CasaPanel avisa en Inicio cuando se acerca. Al renovar, un toque suma los meses.</p>
  ${items.length
    ? `<div data-orden-lista="vencimientos">${items.map(fila).join("")}</div>`
    : vacio(app, "Todavía no hay nada apuntado. Añade lo primero: la caldera, la ITV, un seguro…", "vencimiento")}
  <form id="form-vencimiento" class="form-tarjeta" style="margin-top:1.4rem;--grad:${app.grad}">
    <h2 style="margin-top:0">➕ Añadir un vencimiento</h2>
    ${camposVencimiento()}
    <button type="submit" class="btn primario enorme" style="margin-top:.8rem">Guardar</button>
  </form>`;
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
  <div class="secciones-admin" data-orden-lista="secciones">
    ${estado.secciones.map((s) => editandoEs("seccion", s.id) ? `
    <form id="form-editar-seccion" class="form-tarjeta editar" data-id="${s.id}" data-orden-id="${s.id}">
      <div class="form-fila">
        <div class="campo"><label for="es-nombre">Nombre</label>
          <input id="es-nombre" name="nombre" value="${escapar(s.nombre)}" required maxlength="40"></div>
        ${s.es_sistema ? "" : `<div class="campo"><label for="es-plantilla">¿Cómo funciona?</label>
          <select id="es-plantilla" name="plantilla">
            ${Object.entries(PLANTILLAS).map(([valor, texto]) =>
              `<option value="${valor}" ${s.plantilla === valor ? "selected" : ""}>${texto}</option>`).join("")}
          </select></div>`}
        <div class="campo pequeno"><label for="es-color">Color</label>
          <select id="es-color" name="color">
            ${COLORES_PERFIL.map((c) => `<option value="${c}" ${c === s.color ? "selected" : ""}>${c}</option>`).join("")}
          </select></div>
      </div>
      <fieldset class="dias" style="margin:.9rem 0">
        <legend>Icono</legend>
        ${EMOJIS_SECCION.map((e) => `<label class="emoji-opcion">
          <input type="radio" name="icono" value="${e}" ${s.icono === e ? "checked" : ""}> ${e}</label>`).join("")}
      </fieldset>
      <label class="casilla-linea"><input type="checkbox" name="visible" ${s.visible ? "checked" : ""}>
        Visible para toda la familia</label>
      <div class="barra-acciones">
        <button type="submit" class="btn primario">Guardar sección</button>
        <button type="button" class="btn suave" data-accion="cancelar-editar">Cancelar</button>
      </div>
    </form>` : `
    <div class="fila" data-orden-id="${s.id}" style="--grad:${gradDe(s.color)}">
      <span class="nav-icono"><span class="emoji-icono" aria-hidden="true">${escapar(s.icono)}</span></span>
      <div class="fila-texto">
        <div class="fila-titulo">${escapar(s.nombre)} ${s.visible ? "" : `<span class="etiqueta">Oculta</span>`}</div>
        <div class="fila-detalle">${s.es_sistema ? "De serie" : PLANTILLAS[s.plantilla] || ""}</div>
      </div>
      <span class="fila-acciones">
        ${botonesMover(s.nombre)}
        <button class="btn suave" type="button" data-accion="editar" data-tipo="seccion"
          data-id="${s.id}">✏️ Editar</button>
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

  <h2 class="seccion-titulo">🎲 Sorteos de la casa</h2>
  <article class="tarjeta">
    <p style="margin-top:0">Los sorteos son categorías como las secciones:
    se crean y editan en su página y aparecen para toda la familia, con
    participantes, frecuencia, rueda justa o azar e historial.</p>
    <a class="btn primario enorme" href="#/sorteos">🎲 Ir a Sorteos</a>
  </article>

  <h2 class="seccion-titulo">🌤️ Tiempo de hoy en Inicio</h2>
  <form id="form-tiempo" class="form-tarjeta">
    <p class="texto-suave" style="margin-top:0">Escribe vuestra ciudad y elige
    la correcta de la lista. El tiempo sale en Inicio para toda la familia
    (datos de Open-Meteo, sin clave). Déjalo vacío para quitarlo.</p>
    <div class="form-fila">
      <div class="campo"><label for="tiempo-ciudad">Ciudad</label>
        <input id="tiempo-ciudad" name="ciudad" maxlength="80"
          value="${escapar(estado.tiempoConfig.ciudad || "")}"
          placeholder="Por ejemplo: Madrid"></div>
      <button type="submit" class="btn primario enorme">Buscar ciudad</button>
    </div>
    <div id="resultados-ciudad" aria-live="polite"></div>
  </form>

  <h2 class="seccion-titulo">💬 Frase del día</h2>
  <form id="form-frase" class="form-tarjeta">
    <p class="texto-suave" style="margin-top:0">Una frase por línea. Cada día se muestra
    una distinta bajo el saludo de Inicio, para toda la familia.</p>
    <label for="frases-dia">Frases</label>
    <textarea id="frases-dia" name="frases" rows="5" maxlength="2000"
      placeholder="En casa, todo sabe mejor. 🏠">${escapar((estado.frasesAdmin || []).join("\n"))}</textarea>
    <button type="submit" class="btn primario enorme" style="margin-top:.8rem">Guardar frases</button>
  </form>

  <h2 class="seccion-titulo">🔄 Actualizaciones</h2>
  <article class="tarjeta">
    <p style="margin-top:0">Versión instalada en tu servidor:
    <strong>${escapar(estado.version || "0.6.0")}</strong></p>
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

/* ---------- Vista: Buscar en casa ---------- */
const ETIQUETAS_TIPO = { compra: "🛒 Compra", tareas: "✅ Tareas",
  recordatorios: "⏰ Recordatorios", notas: "📝 Notas", familia: "👨‍👩‍👦 Familia",
  sorteos: "🎲 Sorteos", menu: "🍽️ Menú", casa: "🔧 Casa al día" };
function resultadosBuscarHtml() {
  const { q, items, cargando } = estado.buscarGlobal;
  if (!q.trim()) return `<div class="vacio"><p>Escribe algo y lo buscamos en toda la casa:
    compra, tareas, recordatorios, notas, familia y tus secciones.</p></div>`;
  if (cargando && !items) return skeletons(2);
  if (!items || !items.length) {
    return `<div class="vacio"><p>😕 Nada en casa coincide con «${escapar(q)}».</p>
      <button class="btn primario" type="button" data-accion="anadir-rapido" style="margin-top:.8rem">＋ Añadirlo</button></div>`;
  }
  const grupos = {};
  for (const item of items) (grupos[item.tipo] ||= []).push(item);
  return Object.entries(grupos).map(([tipo, lista]) => {
    const seccion = estado.secciones.find((x) => x.slug === tipo);
    const titulo = ETIQUETAS_TIPO[tipo] || `${seccion ? seccion.icono : "🏠"} ${seccion ? seccion.nombre : tipo}`;
    return `<section class="grupo-categoria"><h2>${escapar(titulo)}</h2>
      ${lista.map((item) => {
        const autor = { id: item.creado_por, nombre: item.creado_por_nombre,
          color: item.creado_por_color, tiene_foto: item.creado_por_tiene_foto,
          foto_url: DEMO ? (demo.usuarios.find((u) => u.id === item.creado_por) || {}).foto_url : null };
        return `<a class="fila resultado-buscar" href="#/${escapar(tipo)}">
          <span class="fila-texto">
            <span class="fila-titulo">${escapar(item.titulo)}</span>
            <span class="fila-detalle">${item.detalle ? `<span>${escapar(item.detalle)}</span>` : ""}
            <span class="creado-por">${avatarHtml(autor, "mini")} Creado por <strong>${escapar(autor.nombre)}</strong></span></span>
          </span><span aria-hidden="true">›</span></a>`;
      }).join("")}</section>`;
  }).join("");
}
function vistaBuscar() {
  return `
  <a class="volver" href="#/inicio">${icono("atras")} Volver al inicio</a>
  <section class="saludo">
    <h1 tabindex="-1" data-titulo-vista>🔎 Buscar en casa</h1>
  </section>
  <div class="buscador">
    <span class="buscador-icono" aria-hidden="true">${icono("buscar")}</span>
    <label class="sr-solo" for="buscar-global">Buscar en casa</label>
    <input id="buscar-global" type="search" placeholder="🔎 Buscar en casa…"
      value="${escapar(estado.buscarGlobal.q)}" autocomplete="off">
  </div>
  <div id="resultados-buscar">${resultadosBuscarHtml()}</div>`;
}
let temporizadorBuscar = null;
async function buscarGlobal(q) {
  estado.buscarGlobal.q = q;
  estado.buscarGlobal.cargando = true;
  try {
    const r = await api(`/api/buscar?q=${encodeURIComponent(q)}`);
    if (estado.buscarGlobal.q !== q) return; /* llegó tarde: ya hay otra búsqueda */
    estado.buscarGlobal.items = r.items;
  } catch (error) {
    estado.buscarGlobal.items = [];
    toast(error.message);
  } finally {
    estado.buscarGlobal.cargando = false;
    const caja = $("#resultados-buscar");
    if (caja) caja.innerHTML = resultadosBuscarHtml();
  }
}

/* ---------- Añadir rápido (hoja global) ---------- */
const TIPOS_ANADIR = [
  { tipo: "compra", nombre: "Compra", emoji: "🛒", ruta: "compra" },
  { tipo: "tarea", nombre: "Tarea", emoji: "✅", ruta: "tareas" },
  { tipo: "recordatorio", nombre: "Recordatorio", emoji: "⏰", ruta: "recordatorios" },
  { tipo: "nota", nombre: "Nota", emoji: "📝", ruta: "notas" },
  { tipo: "contacto", nombre: "Contacto", emoji: "📞", ruta: "familia" },
  { tipo: "vencimiento", nombre: "Vencimiento", emoji: "🔧", ruta: "casa" },
];
function tiposAnadir() {
  return [...TIPOS_ANADIR, ...estado.secciones
    .filter((sec) => !sec.es_sistema && sec.visible)
    .map((sec) => ({ tipo: `seccion:${sec.slug}`, nombre: sec.nombre,
      emoji: sec.icono, ruta: sec.slug, plantilla: sec.plantilla }))];
}
function camposAnadir(tipo) {
  const titulo = (etiqueta, placeholder) => `<div class="campo">
    <label for="rapido-titulo">${etiqueta}</label>
    <input id="rapido-titulo" name="titulo" placeholder="${placeholder}" required maxlength="160"></div>`;
  if (tipo === "compra") return titulo("¿Qué falta?", "Por ejemplo: leche") + `
    <div class="campo"><label for="rapido-extra">Cantidad (opcional)</label>
    <input id="rapido-extra" name="extra" placeholder="2 botellas" maxlength="60"></div>`;
  if (tipo === "tarea") return titulo("Nueva tarea", "Por ejemplo: regar las plantas") + `
    <div class="form-fila">
      <div class="campo pequeno"><label for="rapido-fecha">Fecha</label>
      <input id="rapido-fecha" name="fecha" type="date"></div>
      <div class="campo pequeno"><label for="rapido-prioridad">Prioridad</label>
      <select id="rapido-prioridad" name="prioridad">
        <option value="normal">Normal</option><option value="alta">🔴 Alta</option>
        <option value="baja">🔵 Baja</option></select></div>
    </div>`;
  if (tipo === "recordatorio") return titulo("¿Qué hay que recordar?", "Pastilla de la mañana") + `
    <div class="campo"><label for="rapido-hora">Hora (todos los días)</label>
    <input id="rapido-hora" name="hora" type="time" required></div>`;
  if (tipo === "nota") return titulo("Título", "Por ejemplo: cumpleaños de la abuela") + `
    <div class="campo"><label for="rapido-extra">Nota</label>
    <textarea id="rapido-extra" name="extra" rows="3" maxlength="4000"></textarea></div>`;
  if (tipo === "contacto") return titulo("Nombre", "Por ejemplo: Mamá") + `
    <div class="campo"><label for="rapido-extra">Teléfono</label>
    <input id="rapido-extra" name="extra" type="tel" required maxlength="25"></div>`;
  if (tipo === "vencimiento") return titulo("¿Qué vence?", "Por ejemplo: ITV del coche") + `
    <div class="campo"><label for="rapido-fecha">Fecha</label>
    <input id="rapido-fecha" name="fecha" type="date" required></div>`;
  const plantilla = (tiposAnadir().find((t) => t.tipo === tipo) || {}).plantilla;
  let extra = "";
  if (plantilla === "fechas") extra = `<div class="campo"><label for="rapido-fecha">Fecha</label>
    <input id="rapido-fecha" name="fecha" type="date" required></div>`;
  else if (plantilla === "recordatorios") extra = `<div class="campo"><label for="rapido-hora">Hora</label>
    <input id="rapido-hora" name="hora" type="time" required></div>`;
  else if (plantilla === "contactos") extra = `<div class="campo"><label for="rapido-extra">Teléfono</label>
    <input id="rapido-extra" name="extra" type="tel" required maxlength="25"></div>`;
  else extra = `<div class="campo"><label for="rapido-extra">Detalle (opcional)</label>
    <input id="rapido-extra" name="extra" maxlength="300"></div>`;
  return titulo("¿Qué añadimos?", "") + extra;
}
function pintarAnadir(tipoElegido) {
  const tipos = tiposAnadir();
  const tipo = tipos.some((t) => t.tipo === tipoElegido) ? tipoElegido : "compra";
  $("#anadir-contenido").innerHTML = `
    <div class="anadir-tipos" role="group" aria-label="¿Qué quieres añadir?">
      ${tipos.map((t) => `<button type="button" class="anadir-tipo ${t.tipo === tipo ? "activo" : ""}"
        data-anadir-tipo="${escapar(t.tipo)}" aria-pressed="${t.tipo === tipo}">
        <span aria-hidden="true">${escapar(t.emoji)}</span> ${escapar(t.nombre)}</button>`).join("")}
    </div>
    <form id="form-anadir-rapido" data-tipo="${escapar(tipo)}">
      ${camposAnadir(tipo)}
      <button type="submit" class="btn primario enorme ancho" style="margin-top:1rem">Añadir</button>
    </form>`;
  const primero = $("#anadir-contenido input");
  if (primero) primero.focus();
}
function abrirAnadir(tipo) {
  pintarAnadir(tipo);
  $("#hoja-anadir").classList.remove("oculto");
}
function cerrarAnadir() { $("#hoja-anadir").classList.add("oculto"); }

const VISTAS = {
  inicio: vistaInicio, compra: vistaCompra, tareas: vistaTareas,
  recordatorios: vistaRecordatorios, notas: vistaNotas,
  familia: vistaFamilia, sorteos: vistaSorteos, calendario: vistaCalendario,
  menu: vistaMenu, casa: vistaCasa,
  ayuda: vistaAyuda, perfil: vistaPerfil, buscar: vistaBuscar,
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
  vista.classList.remove("vista-entra");
  void vista.offsetWidth; /* reinicia la animación de entrada */
  vista.classList.add("vista-entra");
  const seccion = estado.secciones.find((s) => s.slug === estado.ruta && !s.es_sistema);
  vista.innerHTML = !estado.cargado ? skeletons()
    : VISTAS[estado.ruta] ? VISTAS[estado.ruta]()
    : seccion ? vistaSeccion(seccion)
    : vistaInicio();
  const nombreVista = estado.ruta === "buscar" ? "Buscar en casa"
    : estado.ruta === "perfil" ? "Mi perfil"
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
  if (estado.ruta === "buscar") {
    const q = new URLSearchParams(location.hash.split("?")[1] || "").get("q") || "";
    estado.buscarGlobal.q = q;
    estado.buscarGlobal.items = null;
    if (q) buscarGlobal(q);
  }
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
$("#btn-anadir").addEventListener("click", () => abrirAnadir());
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
    categoria: i.categoria, comprado: i.comprado, favorito: i.favorito }),
  tarea: (i) => post("/api/tasks", { titulo: i.titulo, responsable: i.responsable,
    responsable_id: i.responsable_id, prioridad: i.prioridad, repetir: i.repetir,
    fecha: i.fecha, completada: i.completada }),
  recordatorio: (i) => post("/api/reminders", { titulo: i.titulo, hora: i.hora,
    dias: i.dias, nota: i.nota, activo: i.activo }),
  nota: (i) => post("/api/notes", { titulo: i.titulo, contenido: i.contenido,
    fijada: i.fijada, color: i.color || "" }),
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
  "toggle-compra": async (id) => {
    const pendientes = estado.datos.compra.filter((i) => !i.comprado);
    const eraUltimo = pendientes.length === 1 && pendientes[0].id === Number(id);
    await post(`/api/shopping/${id}/toggle`);
    if (eraUltimo) { toast("¡Compra completa! 🎉"); setTimeout(confeti, 350); }
  },
  "favorito-compra": async (id) => {
    const item = estado.datos.compra.find((i) => i.id === Number(id));
    await parche(`/api/shopping/${id}`, { favorito: !(item && item.favorito) });
    toast(item && item.favorito ? "Quitado de habituales" : "⭐ Añadido a habituales");
  },
  "cantidad-compra": async (id, boton) => {
    const item = estado.datos.compra.find((i) => i.id === Number(id));
    const nueva = Math.max(1, Number(item.cantidad) + Number(boton.dataset.delta));
    await parche(`/api/shopping/${id}`, { cantidad: String(nueva) });
  },
  "habituales": async () => {
    const r = await post("/api/shopping/habituales", {});
    toast(r.anadidos ? `⭐ Añadidos ${r.anadidos} habituales` : "Los habituales ya están en la lista");
  },
  "compartir-compra": async () => {
    const pendientes = estado.datos.compra.filter((i) => !i.comprado);
    const texto = pendientes.length
      ? `🛒 Lista de la compra de casa:\n${pendientes.map((i) =>
          `• ${i.nombre}${i.cantidad ? ` (${i.cantidad})` : ""}`).join("\n")}`
      : "🛒 La lista de la compra está vacía.";
    if (navigator.share) {
      try { await navigator.share({ title: "Lista de la compra", text: texto }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    await navigator.clipboard.writeText(texto);
    toast("Lista copiada 📋 Pégala donde quieras");
  },
  "duplicar": async (id, boton) => {
    await post(`/api/${RUTAS_API[boton.dataset.tipo]}/${id}/duplicar`, {});
    toast("Duplicado ⧉");
  },
  "duplicar-generico": async (id, boton) => {
    await post(`/api/secciones/${boton.dataset.slug}/items/${id}/duplicar`, {});
    const r = await api(`/api/secciones/${boton.dataset.slug}/items`);
    estado.itemsSeccion[boton.dataset.slug] = r.items;
    toast("Duplicado ⧉");
  },
  "mover-fila": async (id, boton) => {
    const fila = boton.closest("[data-orden-id]");
    const contenedor = boton.closest("[data-orden-lista]");
    if (!fila || !contenedor) return;
    const hermano = Number(boton.dataset.direccion) < 0
      ? fila.previousElementSibling : fila.nextElementSibling;
    if (!hermano || !hermano.matches("[data-orden-id]")) {
      toast(Number(boton.dataset.direccion) < 0 ? "Ya está el primero" : "Ya está el último");
      return;
    }
    if (Number(boton.dataset.direccion) < 0) fila.parentElement.insertBefore(fila, hermano);
    else fila.parentElement.insertBefore(hermano, fila);
    await guardarOrden(contenedor);
  },
  "anadir-rapido": async (id, boton) => { abrirAnadir(boton.dataset.tipo); },
  "personalizar-inicio": async () => {
    estado.personalizandoInicio = !estado.personalizandoInicio;
    pintarVista();
  },
  "sortear-sorteo": async (id, boton) => {
    const sorteo = estado.sorteos.find((x) => x.id === Number(id));
    /* Ruleta de avatares: gira entre participantes y aterriza en el elegido.
       Se pide primero al servidor para que el final sea el de verdad. */
    const r = await post(`/api/sorteos/${id}/sortear`, {});
    const elegido = r.item.actual;
    if (animacionesActivas() && sorteo && sorteo.participantes.length > 1) {
      const caja = document.querySelector(`[data-ruleta="${id}"]`);
      if (caja) {
        const personas = sorteo.participantes
          .map((uid) => estado.usuarios.find((u) => u.id === uid)).filter(Boolean);
        let veces = 0;
        await new Promise((resolve) => {
          const intervalo = setInterval(() => {
            const persona = personas[veces % personas.length];
            caja.innerHTML = `${avatarHtml(persona, "grande")}
              <span><small>🎲 Sorteando…</small>
              <strong class="sorteo-nombre ruleta">${escapar(persona.nombre)}</strong></span>`;
            if (++veces >= 8) { clearInterval(intervalo); resolve(); }
          }, 85);
        });
      }
    }
    const persona = elegido ? personaDe(elegido.user_id, elegido.elegido_nombre,
      elegido.elegido_color, elegido.elegido_tiene_foto) : null;
    toast(persona ? `🎲 Le toca a ${persona.nombre}` : "Sorteo hecho 🎲");
  },
  "hecho-sorteo": async (id, boton) => {
    const hecho = boton.dataset.hecho === "1";
    await post(`/api/sorteos/${id}/hecho`, { hecho });
    toast(hecho ? "¡Hecho! 🎉 Queda en el historial." : "Marcado como pendiente otra vez");
  },
  "ocultar-sorteo": async (id, boton) => {
    await parche(`/api/sorteos/${id}`, { visible: boton.dataset.visible === "1" });
    toast(boton.dataset.visible === "1" ? "Sorteo visible para todos" : "Sorteo oculto");
  },
  "borrar-sorteo": async (id, boton) => {
    if (boton.dataset.confirmado !== "1") {
      boton.dataset.confirmado = "1";
      boton.textContent = "¿Seguro? Toca otra vez";
      setTimeout(() => { boton.dataset.confirmado = ""; boton.textContent = "Borrar"; }, 4000);
      return;
    }
    await borrar(`/api/sorteos/${id}`);
    toast("Sorteo borrado");
  },
  "calendario-mes": async (id, boton) => {
    estado.calendarioDesplazamiento += Number(boton.dataset.delta);
    estado.calendarioDia = null;
    pintarVista();
  },
  "calendario-hoy": async () => {
    estado.calendarioDesplazamiento = 0;
    estado.calendarioDia = null;
    pintarVista();
  },
  "calendario-dia": async (id, boton) => {
    estado.calendarioDia = boton.dataset.fecha;
    pintarVista();
  },
  "menu-a-compra": async (id, boton) => {
    const dia = boton.dataset.dia === "" ? null : Number(boton.dataset.dia);
    const r = await post("/api/menu/a-compra", { dia });
    toast(r.anadidos.length
      ? `🛒 Añadidos a la compra: ${r.anadidos.join(", ")}`
      : "Esos ingredientes ya estaban en la compra 👍", null, "compra");
  },
  "borrar-menu": async (id) => {
    const item = estado.menu.find((m) => m.id === Number(id));
    await borrar(`/api/menu/${id}`);
    await cargarDatos(); pintarVista();
    toast("Plato quitado del menú", async () => {
      await poner("/api/menu", { dia: item.dia, momento: item.momento,
        plato: item.plato, ingredientes: item.ingredientes });
      await cargarDatos(); pintarVista();
      toast("Recuperado 👍");
    });
  },
  "renovar-vencimiento": async (id) => {
    const r = await post(`/api/vencimientos/${id}/renovar`, {});
    toast(`✓ Renovado hasta el ${fechaBonita(r.item.fecha)}`);
  },
  "duplicar-vencimiento": async (id) => {
    await post(`/api/vencimientos/${id}/duplicar`, {});
    toast("Duplicado ⧉");
  },
  "borrar-vencimiento": async (id) => {
    const item = estado.vencimientos.find((v) => v.id === Number(id));
    await borrar(`/api/vencimientos/${id}`);
    await cargarDatos(); pintarVista();
    toast("Vencimiento borrado", async () => {
      await post("/api/vencimientos", { titulo: item.titulo,
        categoria: item.categoria, fecha: item.fecha, nota: item.nota,
        avisar_dias: item.avisar_dias, renovar_meses: item.renovar_meses });
      await cargarDatos(); pintarVista();
      toast("Recuperado 👍");
    });
  },
  "tiempo-ciudad": async (id, boton) => {
    await poner("/api/tiempo", { ciudad: boton.dataset.ciudad,
      latitud: Number(boton.dataset.latitud),
      longitud: Number(boton.dataset.longitud) });
    estado.tiempoDatos = null;
    toast(`🌤️ Tiempo de ${boton.dataset.ciudad} guardado para toda la familia`);
  },
  "posponer-recordatorio": async (id, boton) => {
    const minutos = Number(boton.dataset.minutos);
    await post(`/api/reminders/${id}/posponer`, { minutos });
    toast(minutos >= 60 ? "Pospuesto 1 hora ⏰" : `Pospuesto ${minutos} min ⏰`);
  },
  "quitar-foto-nota": async (id) => {
    await borrar(`/api/notes/${id}/foto`);
    toast("Foto quitada");
  },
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
  "toggle-tarea": async (id) => {
    const pendientes = estado.datos.tareas.filter((t) => !t.completada);
    const tarea = pendientes.find((t) => t.id === Number(id));
    const eraUltima = pendientes.length === 1 && Boolean(tarea) && !tarea.repetir;
    await post(`/api/tasks/${id}/toggle`);
    if (eraUltima) { toast("¡Todas las tareas hechas! 🎉"); setTimeout(confeti, 350); }
    else if (tarea && tarea.repetir) toast("Hecha 🎉 Ya tienes la siguiente en la lista");
  },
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
    estado.editando = { tipo: boton.dataset.tipo,
      id: /^\d+$/.test(String(id)) ? Number(id) : id };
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
        hora: r.item.hora, telefono: r.item.telefono, fecha: r.item.fecha,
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
      const actual = estado.version || "0.6.0";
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
          "limpiar-busqueda", "exportar", "cerrar-sesion", "mover-fila",
          "anadir-rapido", "personalizar-inicio", "compartir-compra",
          "calendario-mes", "calendario-hoy", "calendario-dia",
          "borrar-menu", "borrar-vencimiento"].includes(boton.dataset.accion)) {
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
  if (evento.target.id === "buscar-global") {
    const q = evento.target.value;
    estado.buscarGlobal.q = q;
    clearTimeout(temporizadorBuscar);
    temporizadorBuscar = setTimeout(() => {
      history.replaceState(null, "", q ? `#/buscar?q=${encodeURIComponent(q)}` : "#/buscar");
      buscarGlobal(q);
    }, 250);
    return;
  }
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
async function reducirFoto(archivo, { cuadrado = true, maximo = 256 } = {}) {
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Esa imagen no se ha podido leer."));
      img.src = url;
    });
    const lienzo = document.createElement("canvas");
    if (cuadrado) {
      const lado = Math.min(imagen.width, imagen.height);
      lienzo.width = lienzo.height = maximo;
      lienzo.getContext("2d").drawImage(
        imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado,
        0, 0, maximo, maximo);
    } else {
      const escala = Math.min(1, maximo / Math.max(imagen.width, imagen.height));
      lienzo.width = Math.round(imagen.width * escala);
      lienzo.height = Math.round(imagen.height * escala);
      lienzo.getContext("2d").drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    }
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
function datosTarea(f) {
  const responsableId = f.get("responsable_id");
  const persona = estado.usuarios.find((u) => u.id === Number(responsableId));
  return {
    titulo: f.get("titulo"), fecha: f.get("fecha") || null,
    prioridad: f.get("prioridad") || "normal", repetir: f.get("repetir") || "",
    responsable_id: persona ? persona.id : null,
    responsable: persona ? persona.nombre : "Familia",
  };
}
function datosGenerico(f) {
  return {
    titulo: f.get("titulo"), detalle: f.get("detalle") || "",
    hora: f.get("hora") || undefined, telefono: f.get("telefono") || undefined,
    fecha: f.get("fecha") || null,
  };
}
async function subirFotoNota(id, form) {
  const campo = form.querySelector('input[name="foto"]');
  const archivo = campo && campo.files[0];
  if (!archivo) return;
  const foto = await reducirFoto(archivo, { cuadrado: false, maximo: 900 });
  await post(`/api/notes/${id}/foto`, { foto });
}
function datosSorteo(f) {
  const participantes = f.getAll("participante").map(Number);
  if (!participantes.length) {
    throw new Error("Elige al menos una persona para el sorteo.");
  }
  return { nombre: f.get("nombre"), icono: f.get("icono") || "🎲",
    color: f.get("color"), frecuencia: f.get("frecuencia"),
    modo: f.get("modo"), visible: f.get("visible") === "on", participantes };
}
function datosVencimiento(f) {
  return { titulo: f.get("titulo"), categoria: f.get("categoria"),
    fecha: f.get("fecha"), nota: f.get("nota") || "",
    avisar_dias: Number(f.get("avisar_dias") || 30),
    renovar_meses: Number(f.get("renovar_meses") || 12) };
}
const FORMULARIOS = {
  "form-compra": async (f) => {
    await post("/api/shopping", {
      nombre: f.get("nombre"), cantidad: f.get("cantidad"),
      categoria: f.get("categoria") || "General",
      favorito: f.get("favorito") === "on",
    });
    toast("Añadido a la compra 🛒");
  },
  "form-editar-compra": async (f, form) => {
    await parche(`/api/shopping/${form.dataset.id}`, {
      nombre: f.get("nombre"), cantidad: f.get("cantidad"),
      categoria: f.get("categoria") || "General",
      favorito: f.get("favorito") === "on",
    });
    estado.editando = null;
    toast("Producto actualizado");
  },
  "form-tareas": async (f) => {
    await post("/api/tasks", datosTarea(f));
    toast("Tarea añadida ✅");
  },
  "form-editar-tarea": async (f, form) => {
    await parche(`/api/tasks/${form.dataset.id}`, datosTarea(f));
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
  "form-notas": async (f, form) => {
    const r = await post("/api/notes", {
      titulo: f.get("titulo"), contenido: f.get("contenido"),
      fijada: f.get("fijada") === "on", color: f.get("color") || "",
    });
    await subirFotoNota(r.item.id, form);
    toast("Nota pegada 📝");
  },
  "form-editar-nota": async (f, form) => {
    await parche(`/api/notes/${form.dataset.id}`, {
      titulo: f.get("titulo"), contenido: f.get("contenido"),
      fijada: f.get("fijada") === "on", color: f.get("color") || "",
    });
    await subirFotoNota(form.dataset.id, form);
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
    await post(`/api/secciones/${slug}/items`, datosGenerico(f));
    const r = await api(`/api/secciones/${slug}/items`);
    estado.itemsSeccion[slug] = r.items;
    toast("Añadido 👍");
  },
  "form-editar-generico": async (f, form) => {
    const slug = form.dataset.slug;
    await parche(`/api/secciones/${slug}/items/${form.dataset.id}`, datosGenerico(f));
    const r = await api(`/api/secciones/${slug}/items`);
    estado.itemsSeccion[slug] = r.items;
    estado.editando = null;
    toast("Actualizado 👍");
  },
  "form-editar-seccion": async (f, form) => {
    const cuerpo = { nombre: f.get("nombre"), icono: f.get("icono"),
      color: f.get("color"), visible: f.get("visible") === "on" };
    if (f.get("plantilla")) cuerpo.plantilla = f.get("plantilla");
    await parche(`/api/secciones/${form.dataset.id}`, cuerpo);
    estado.editando = null;
    toast("Sección actualizada 🎨 Ya lo ve toda la familia.");
  },
  "form-nuevo-sorteo": async (f) => {
    const r = await post("/api/sorteos", datosSorteo(f));
    toast(`Sorteo «${r.item.nombre}» creado 🎲 Ya lo ve toda la familia.`);
  },
  "form-editar-sorteo": async (f, form) => {
    await parche(`/api/sorteos/${form.dataset.id}`, datosSorteo(f));
    estado.editando = null;
    toast("Sorteo actualizado 🎲 Ya lo ve toda la familia.");
  },
  "form-menu": async (f, form) => {
    await poner("/api/menu", { dia: Number(form.dataset.dia),
      momento: form.dataset.momento, plato: f.get("plato"),
      ingredientes: f.get("ingredientes") || "" });
    estado.editando = null;
    toast("Menú guardado 🍽️");
  },
  "form-vencimiento": async (f) => {
    await post("/api/vencimientos", datosVencimiento(f));
    toast("Apuntado en Casa al día 🔧");
  },
  "form-editar-vencimiento": async (f, form) => {
    await parche(`/api/vencimientos/${form.dataset.id}`, datosVencimiento(f));
    estado.editando = null;
    toast("Vencimiento actualizado");
  },
  "form-tiempo": async (f, form) => {
    const ciudad = String(f.get("ciudad") || "").trim();
    const caja = $("#resultados-ciudad", form);
    if (!ciudad) {
      await poner("/api/tiempo", { ciudad: "", latitud: null, longitud: null });
      estado.tiempoDatos = null;
      toast("Tiempo quitado de Inicio");
      return;
    }
    if (DEMO) {
      await poner("/api/tiempo", { ciudad, latitud: 40.4168, longitud: -3.7038 });
      toast(`🌤️ En la demo, tiempo de ${ciudad} (ejemplo)`);
      return;
    }
    caja.innerHTML = "<p>Buscando la ciudad…</p>";
    const respuesta = await fetch("https://geocoding-api.open-meteo.com/v1/search"
      + `?name=${encodeURIComponent(ciudad)}&count=5&language=es&format=json`);
    if (!respuesta.ok) throw new Error("No se ha podido buscar la ciudad. Revisa internet.");
    const datos = await respuesta.json();
    const resultados = datos.results || [];
    if (!resultados.length) {
      caja.innerHTML = `<p class="error">No encuentro «${escapar(ciudad)}». Prueba con otro nombre.</p>`;
      return;
    }
    caja.innerHTML = `<p>Elige la tuya:</p><div class="barra-acciones">
      ${resultados.map((r) => `<button type="button" class="btn suave"
        data-accion="tiempo-ciudad" data-ciudad="${escapar(r.name)}"
        data-latitud="${r.latitude}" data-longitud="${r.longitude}">
        📍 ${escapar(r.name)}${r.admin1 ? ` (${escapar(r.admin1)})` : ""}</button>`).join("")}
      </div>`;
  },
  "form-frase": async (f) => {
    const frases = String(f.get("frases") || "").split("\n").map((x) => x.trim()).filter(Boolean);
    await poner("/api/frase", { frases });
    estado.frasesAdmin = frases;
    toast("Frases guardadas 💬");
  },
  "form-nueva-seccion": async (f) => {
    const r = await post("/api/secciones", {
      nombre: f.get("nombre"), icono: f.get("icono"),
      color: f.get("color"), plantilla: f.get("plantilla"),
    });
    toast(`Sección «${r.item.nombre}» creada 🎉 Ya la ve toda la familia.`);
  },
  "form-perfil": async (f) => {
    const preferencias = { ...((estado.usuario || {}).preferencias || {}),
      mostrarResumen: f.get("mostrarResumen") === "on",
      mostrarActividad: f.get("mostrarActividad") === "on",
      animaciones: f.get("animaciones") === "on" };
    const r = await parche("/api/yo", { nombre: f.get("nombre"), color: f.get("color"),
      frase: f.get("frase") || "", acento: f.get("acento"), preferencias });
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
    if (evento.target.id === "form-tiempo"
        && $("#resultados-ciudad button")) return;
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

document.addEventListener("submit", async (evento) => {
  if (evento.target.id !== "form-anadir-rapido") return;
  evento.preventDefault();
  const form = evento.target;
  const f = new FormData(form);
  const tipo = form.dataset.tipo;
  const boton = form.querySelector('button[type="submit"]');
  if (boton) boton.disabled = true;
  try {
    let rutaVer = "inicio";
    if (tipo === "compra") {
      await post("/api/shopping", { nombre: f.get("titulo"), cantidad: f.get("extra") || "",
        categoria: "General" });
      rutaVer = "compra";
    } else if (tipo === "tarea") {
      await post("/api/tasks", { titulo: f.get("titulo"), fecha: f.get("fecha") || null,
        prioridad: f.get("prioridad") || "normal", responsable: "Familia" });
      rutaVer = "tareas";
    } else if (tipo === "recordatorio") {
      await post("/api/reminders", { titulo: f.get("titulo"), hora: f.get("hora"),
        dias: [0, 1, 2, 3, 4, 5, 6], nota: "" });
      rutaVer = "recordatorios";
    } else if (tipo === "nota") {
      await post("/api/notes", { titulo: f.get("titulo"), contenido: f.get("extra") || "" });
      rutaVer = "notas";
    } else if (tipo === "contacto") {
      await post("/api/contacts", { nombre: f.get("titulo"), telefono: f.get("extra") });
      rutaVer = "familia";
    } else if (tipo === "vencimiento") {
      await post("/api/vencimientos", { titulo: f.get("titulo"),
        fecha: f.get("fecha"), categoria: "Casa" });
      rutaVer = "casa";
    } else if (tipo.startsWith("seccion:")) {
      const slug = tipo.slice(8);
      await post(`/api/secciones/${slug}/items`, {
        titulo: f.get("titulo"), detalle: f.get("extra") || "",
        hora: f.get("hora") || undefined,
        telefono: (tiposAnadir().find((t) => t.tipo === tipo) || {}).plantilla === "contactos"
          ? f.get("extra") : undefined,
        fecha: f.get("fecha") || null,
      });
      rutaVer = slug;
    }
    cerrarAnadir();
    await cargarDatos();
    pintarVista();
    toast("Añadido 👍", null, rutaVer);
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
  if (estado.ruta === "buscar") {
    estado.buscarGlobal.q = new URLSearchParams(location.hash.split("?")[1] || "").get("q") || "";
    if (estado.buscarGlobal.q) buscarGlobal(estado.buscarGlobal.q);
  }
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
