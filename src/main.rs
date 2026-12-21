//! CasaPanel Homelab 0.4.0 — servidor escrito en Rust.
//!
//! Un solo binario nativo, rápido y con poca memoria, que sirve la interfaz
//! web (iPhone/PWA y app Android comparten la misma) y la API JSON sobre
//! SQLite. Cuentas por persona con foto, sesiones persistentes de 180 días
//! con renovación deslizante, atribución «creado por», actividad de la
//! familia, copia de seguridad y endpoint de actualización de la app.
//!
//! Dependencias mínimas: tiny_http, rusqlite (SQLite incluido), serde_json,
//! sha2/hmac (PBKDF2 implementado y probado con vectores) y chrono.

use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{Datelike, Local, NaiveDate, TimeZone};
use hmac::{Hmac, Mac};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

const VERSION: &str = env!("CARGO_PKG_VERSION");
const COOKIE: &str = "casapanel_sesion";
const SESION_TTL: i64 = 180 * 24 * 3600; // «recordarme»: medio año, renovable
const ITERACIONES_PBKDF2: u32 = 210_000;
const MAX_BODY: usize = 64 * 1024;
const MAX_IMPORT: usize = 1024 * 1024;
const MAX_FOTO_BODY: usize = 600 * 1024;
const MAX_FOTO_REAL: usize = 350 * 1024;
const COLORES: [&str; 8] = [
    "#6366f1", "#ec4899", "#22c55e", "#f59e0b",
    "#0ea5e9", "#a855f7", "#ef4444", "#14b8a6",
];

// ---------------------------------------------------------------------------
// Utilidades: aleatorio, base64, PBKDF2-HMAC-SHA256
// ---------------------------------------------------------------------------
fn aleatorio(n: usize) -> Vec<u8> {
    let mut buf = vec![0u8; n];
    if let Ok(mut f) = std::fs::File::open("/dev/urandom") {
        let _ = f.read_exact(&mut buf);
    }
    buf
}

const B64: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
fn b64_codificar(datos: &[u8]) -> String {
    let mut salida = String::new();
    for trozo in datos.chunks(3) {
        let b = [trozo[0], *trozo.get(1).unwrap_or(&0), *trozo.get(2).unwrap_or(&0)];
        let n = ((b[0] as u32) << 16) | ((b[1] as u32) << 8) | b[2] as u32;
        salida.push(B64[(n >> 18) as usize & 63] as char);
        salida.push(B64[(n >> 12) as usize & 63] as char);
        salida.push(if trozo.len() > 1 { B64[(n >> 6) as usize & 63] as char } else { '=' });
        salida.push(if trozo.len() > 2 { B64[n as usize & 63] as char } else { '=' });
    }
    salida
}
fn b64_decodificar(texto: &str) -> Option<Vec<u8>> {
    let limpio: Vec<u8> = texto.bytes().filter(|c| !c.is_ascii_whitespace()).collect();
    if limpio.len() % 4 != 0 {
        return None;
    }
    let valor = |c: u8| -> Option<u32> {
        match c {
            b'A'..=b'Z' => Some((c - b'A') as u32),
            b'a'..=b'z' => Some((c - b'a' + 26) as u32),
            b'0'..=b'9' => Some((c - b'0' + 52) as u32),
            b'+' => Some(62),
            b'/' => Some(63),
            b'=' => Some(0),
            _ => None,
        }
    };
    let mut salida = Vec::new();
    for trozo in limpio.chunks(4) {
        let mut n: u32 = 0;
        for &c in trozo {
            n = (n << 6) | valor(c)?;
        }
        let relleno = trozo.iter().filter(|&&c| c == b'=').count();
        salida.push((n >> 16) as u8);
        if relleno < 2 {
            salida.push((n >> 8) as u8);
        }
        if relleno < 1 {
            salida.push(n as u8);
        }
    }
    Some(salida)
}
fn b64url(datos: &[u8]) -> String {
    b64_codificar(datos).replace('+', "-").replace('/', "_").trim_end_matches('=').to_string()
}

/// PBKDF2-HMAC-SHA256 (RFC 2898), probado con vectores conocidos en tests.
fn pbkdf2(contrasena: &[u8], sal: &[u8], iteraciones: u32, longitud: usize) -> Vec<u8> {
    let mut salida = Vec::new();
    let mut bloque: u32 = 1;
    while salida.len() < longitud {
        let mut mac = Hmac::<Sha256>::new_from_slice(contrasena).expect("HMAC acepta cualquier clave");
        mac.update(sal);
        mac.update(&bloque.to_be_bytes());
        let mut u = mac.finalize().into_bytes().to_vec();
        let mut t = u.clone();
        for _ in 1..iteraciones {
            let mut mac = Hmac::<Sha256>::new_from_slice(contrasena).expect("HMAC");
            mac.update(&u);
            u = mac.finalize().into_bytes().to_vec();
            for i in 0..t.len() {
                t[i] ^= u[i];
            }
        }
        salida.extend_from_slice(&t);
        bloque += 1;
    }
    salida.truncate(longitud);
    salida
}

fn hash_contrasena(contrasena: &str) -> String {
    let sal = aleatorio(16);
    let derivado = pbkdf2(contrasena.as_bytes(), &sal, ITERACIONES_PBKDF2, 32);
    format!(
        "pbkdf2_sha256${}${}${}",
        ITERACIONES_PBKDF2,
        b64_codificar(&sal),
        b64_codificar(&derivado)
    )
}

fn verificar_contrasena(contrasena: &str, guardado: &str) -> bool {
    let partes: Vec<&str> = guardado.split('$').collect();
    if partes.len() != 4 || partes[0] != "pbkdf2_sha256" {
        return false;
    }
    let (Ok(iteraciones), Some(sal), Some(esperado)) = (
        partes[1].parse::<u32>(),
        b64_decodificar(partes[2]),
        b64_decodificar(partes[3]),
    ) else {
        return false;
    };
    let derivado = pbkdf2(contrasena.as_bytes(), &sal, iteraciones, esperado.len());
    // Comparación en tiempo constante.
    derivado.len() == esperado.len()
        && derivado.iter().zip(&esperado).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}

fn hash_token(token: &str) -> String {
    let mut h = Sha256::new();
    h.update(token.as_bytes());
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

fn ahora_unix() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

// ---------------------------------------------------------------------------
// Configuración (variables de entorno)
// ---------------------------------------------------------------------------
#[derive(Clone)]
struct Config {
    host: String,
    port: u16,
    db_path: PathBuf,
    static_dir: PathBuf,
    actualizaciones_dir: PathBuf,
    seed_demo: bool,
    pin_obsoleto: bool,
}

impl Config {
    fn desde_env() -> Config {
        let env = |k: &str, d: &str| std::env::var(k).unwrap_or_else(|_| d.to_string());
        Config {
            host: env("CASAPANEL_HOST", "0.0.0.0"),
            port: env("CASAPANEL_PORT", "8080").parse().unwrap_or(8080),
            db_path: PathBuf::from(env("CASAPANEL_DB", "data/casapanel.db")),
            static_dir: PathBuf::from(env("CASAPANEL_STATIC", "static")),
            actualizaciones_dir: PathBuf::from(env(
                "CASAPANEL_ACTUALIZACIONES",
                "data/actualizaciones",
            )),
            seed_demo: matches!(
                env("CASAPANEL_SEED_DEMO", "0").trim().to_lowercase().as_str(),
                "1" | "true" | "sí" | "si" | "yes" | "on"
            ),
            pin_obsoleto: std::env::var("CASAPANEL_PIN").map(|v| !v.trim().is_empty()).unwrap_or(false),
        }
    }
}

// ---------------------------------------------------------------------------
// Base de datos: mismo esquema SQLite que la versión Python (migraciones
// compatibles; una BD de la 0.3.0/0.4.0 se abre tal cual).
// ---------------------------------------------------------------------------
fn abrir_db(path: &Path) -> Connection {
    if path != Path::new(":memory:") {
        if let Some(padre) = path.parent() {
            if !padre.as_os_str().is_empty() {
                let _ = std::fs::create_dir_all(padre);
            }
        }
    }
    let conn = Connection::open(path).expect("no se pudo abrir la base de datos");
    conn.execute_batch(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
         PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;",
    )
    .ok();
    migrar(&conn);
    conn
}

fn migrar(conn: &Connection) {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS shopping_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
            cantidad TEXT NOT NULL DEFAULT '', categoria TEXT NOT NULL DEFAULT 'General',
            comprado INTEGER NOT NULL DEFAULT 0,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')), comprado_en TEXT);
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT, titulo TEXT NOT NULL,
            responsable TEXT NOT NULL DEFAULT '', fecha TEXT,
            completada INTEGER NOT NULL DEFAULT 0,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')), completada_en TEXT);
        CREATE TABLE IF NOT EXISTS reminders (
            id INTEGER PRIMARY KEY AUTOINCREMENT, titulo TEXT NOT NULL, hora TEXT NOT NULL,
            dias TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6', activo INTEGER NOT NULL DEFAULT 1,
            nota TEXT NOT NULL DEFAULT '', ultimo_hecho TEXT,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT, titulo TEXT NOT NULL,
            contenido TEXT NOT NULL DEFAULT '', fijada INTEGER NOT NULL DEFAULT 0,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')),
            actualizado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS contacts (
            id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
            telefono TEXT NOT NULL, nota TEXT NOT NULL DEFAULT '',
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS schema_info (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
            usuario TEXT NOT NULL UNIQUE COLLATE NOCASE, contrasena_hash TEXT NOT NULL,
            rol TEXT NOT NULL DEFAULT 'familia' CHECK(rol IN ('admin','familia')),
            color TEXT NOT NULL DEFAULT '#6366f1', foto BLOB, foto_tipo TEXT,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            creado_en INTEGER NOT NULL, caduca_en INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS activity (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            accion TEXT NOT NULL, tipo TEXT NOT NULL, texto TEXT NOT NULL,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS sections (
            id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE,
            nombre TEXT NOT NULL, icono TEXT NOT NULL DEFAULT '🏠',
            color TEXT NOT NULL DEFAULT '#6366f1',
            plantilla TEXT NOT NULL DEFAULT 'lista'
                CHECK(plantilla IN ('lista','notas','recordatorios','contactos','sistema')),
            visible INTEGER NOT NULL DEFAULT 1, orden INTEGER NOT NULL DEFAULT 0,
            es_sistema INTEGER NOT NULL DEFAULT 0,
            creado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS generic_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
            titulo TEXT NOT NULL, detalle TEXT NOT NULL DEFAULT '',
            hora TEXT, telefono TEXT NOT NULL DEFAULT '',
            hecho INTEGER NOT NULL DEFAULT 0, ultimo_hecho TEXT,
            creado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
            hecho_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        DROP TABLE IF EXISTS service_status;
        ",
    )
    .expect("migraciones");
    // Columnas añadidas en versiones posteriores (idempotente).
    let columnas = |tabla: &str| -> Vec<String> {
        let mut stmt = conn.prepare(&format!("PRAGMA table_info({tabla})")).unwrap();
        let filas = stmt.query_map([], |r| r.get::<_, String>(1)).unwrap();
        filas.filter_map(|r| r.ok()).collect()
    };
    if !columnas("reminders").contains(&"ultimo_hecho".to_string()) {
        conn.execute("ALTER TABLE reminders ADD COLUMN ultimo_hecho TEXT", []).ok();
    }
    for tabla in ["shopping_items", "tasks", "reminders", "notes", "contacts"] {
        let cols = columnas(tabla);
        for columna in ["creado_por", "hecho_por"] {
            if !cols.contains(&columna.to_string()) {
                conn.execute(
                    &format!(
                        "ALTER TABLE {tabla} ADD COLUMN {columna} INTEGER REFERENCES users(id) ON DELETE SET NULL"
                    ),
                    [],
                )
                .ok();
            }
        }
    }
    // Secciones de serie (se pueden ocultar/personalizar, no borrar).
    for (orden, slug, nombre, icono, color) in [
        (0, "inicio", "Inicio", "🏠", "#6366f1"),
        (1, "compra", "Compra", "🛒", "#22c55e"),
        (2, "tareas", "Tareas", "✅", "#f59e0b"),
        (3, "recordatorios", "Recordatorios", "⏰", "#ec4899"),
        (4, "notas", "Notas", "📝", "#a855f7"),
        (5, "familia", "Familia", "👨‍👩‍👦", "#ef4444"),
        (6, "ayuda", "Ayuda", "❓", "#14b8a6"),
    ] {
        conn.execute(
            "INSERT INTO sections(slug, nombre, icono, color, plantilla, orden, es_sistema)
             VALUES(?,?,?,?,'sistema',?,1) ON CONFLICT(slug) DO NOTHING",
            params![slug, nombre, icono, color, orden],
        )
        .ok();
    }
    conn.execute(
        "INSERT INTO schema_info(clave, valor) VALUES('version', '3')
         ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor",
        [],
    )
    .ok();
}

// ---------------------------------------------------------------------------
// Validación (mensajes en español, como la versión anterior)
// ---------------------------------------------------------------------------
type Resultado<T> = Result<T, ErrorApi>;

#[derive(Debug)]
struct ErrorApi {
    status: u16,
    mensaje: String,
}
impl ErrorApi {
    fn mal(mensaje: impl Into<String>) -> ErrorApi {
        ErrorApi { status: 400, mensaje: mensaje.into() }
    }
    fn no_encontrado() -> ErrorApi {
        ErrorApi { status: 404, mensaje: "Elemento no encontrado.".into() }
    }
}

fn texto(body: &Map<String, Value>, campo: &str, maximo: usize, obligatorio: bool) -> Resultado<String> {
    match body.get(campo) {
        None | Some(Value::Null) => {
            if obligatorio {
                Err(ErrorApi::mal(format!("El campo «{campo}» es obligatorio.")))
            } else {
                Ok(String::new())
            }
        }
        Some(Value::String(s)) => {
            let limpio = s.trim().to_string();
            if obligatorio && limpio.is_empty() {
                Err(ErrorApi::mal(format!("El campo «{campo}» es obligatorio.")))
            } else if limpio.chars().count() > maximo {
                Err(ErrorApi::mal(format!(
                    "El campo «{campo}» es demasiado largo (máximo {maximo} caracteres)."
                )))
            } else {
                Ok(limpio)
            }
        }
        Some(_) => Err(ErrorApi::mal(format!("El campo «{campo}» debe ser texto."))),
    }
}
fn booleano(body: &Map<String, Value>, campo: &str, defecto: bool) -> Resultado<bool> {
    match body.get(campo) {
        None => Ok(defecto),
        Some(Value::Bool(b)) => Ok(*b),
        Some(_) => Err(ErrorApi::mal(format!("El campo «{campo}» debe ser verdadero o falso."))),
    }
}
fn fecha_valida(valor: &Value) -> Resultado<Option<String>> {
    match valor {
        Value::Null => Ok(None),
        Value::String(s) if s.is_empty() => Ok(None),
        Value::String(s) => {
            let ok = s.len() == 10
                && NaiveDate::parse_from_str(s, "%Y-%m-%d")
                    .map(|f| f.format("%Y-%m-%d").to_string() == *s)
                    .unwrap_or(false);
            if ok {
                Ok(Some(s.clone()))
            } else {
                Err(ErrorApi::mal("Esa fecha no existe en el calendario."))
            }
        }
        _ => Err(ErrorApi::mal("La fecha debe tener formato AAAA-MM-DD.")),
    }
}
fn hora_valida(s: &str) -> Resultado<String> {
    let partes: Vec<&str> = s.split(':').collect();
    let ok = partes.len() == 2
        && partes[0].len() == 2
        && partes[1].len() == 2
        && partes[0].parse::<u32>().map(|h| h < 24).unwrap_or(false)
        && partes[1].parse::<u32>().map(|m| m < 60).unwrap_or(false);
    if ok {
        Ok(s.to_string())
    } else {
        Err(ErrorApi::mal("La hora debe tener formato HH:MM (24 horas), por ejemplo 09:30."))
    }
}
fn dias_validos(body: &Map<String, Value>) -> Resultado<Vec<i64>> {
    match body.get("dias") {
        None => Ok((0..7).collect()),
        Some(Value::Array(lista)) if !lista.is_empty() => {
            let mut dias: Vec<i64> = Vec::new();
            for d in lista {
                match d.as_i64() {
                    Some(n) if (0..=6).contains(&n) => {
                        if !dias.contains(&n) {
                            dias.push(n);
                        }
                    }
                    _ => {
                        return Err(ErrorApi::mal(
                            "Los días deben ser números del 0 (lunes) al 6 (domingo).",
                        ))
                    }
                }
            }
            dias.sort();
            Ok(dias)
        }
        _ => Err(ErrorApi::mal("Elige al menos un día de la semana.")),
    }
}
fn telefono_valido(s: &str) -> Resultado<String> {
    let digitos = s.chars().filter(|c| c.is_ascii_digit()).count();
    let caracteres_ok = s
        .chars()
        .all(|c| c.is_ascii_digit() || "+ ()-.".contains(c));
    if caracteres_ok && digitos >= 3 && s.len() <= 25 {
        Ok(s.to_string())
    } else {
        Err(ErrorApi::mal("El teléfono no parece válido. Ejemplo: 600 123 456."))
    }
}
fn solo_campos(body: &Map<String, Value>, permitidos: &[&str]) -> Resultado<()> {
    for clave in body.keys() {
        if !permitidos.contains(&clave.as_str()) {
            return Err(ErrorApi::mal(format!("Campo no reconocido: {clave}.")));
        }
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Aplicación
// ---------------------------------------------------------------------------
struct App {
    config: Config,
    db: Mutex<Connection>,
    intentos_login: Mutex<HashMap<String, Vec<i64>>>,
    hash_relleno: String,
}

struct Respuesta {
    status: u16,
    tipo: String,
    cuerpo: Vec<u8>,
    cabeceras: Vec<(String, String)>,
}
impl Respuesta {
    fn json(status: u16, valor: Value) -> Respuesta {
        Respuesta {
            status,
            tipo: "application/json; charset=utf-8".into(),
            cuerpo: valor.to_string().into_bytes(),
            cabeceras: vec![("Cache-Control".into(), "no-store".into())],
        }
    }
    fn error(status: u16, mensaje: &str) -> Respuesta {
        Respuesta::json(status, json!({"ok": false, "error": mensaje}))
    }
    fn con_cabecera(mut self, clave: &str, valor: String) -> Respuesta {
        self.cabeceras.push((clave.into(), valor));
        self
    }
}

impl App {
    fn nueva(config: Config) -> App {
        let conn = abrir_db(&config.db_path);
        let app = App {
            config,
            db: Mutex::new(conn),
            intentos_login: Mutex::new(HashMap::new()),
            hash_relleno: hash_contrasena(&b64url(&aleatorio(24))),
        };
        app.sembrar_contactos();
        if app.config.seed_demo {
            app.sembrar_demo();
        }
        app
    }

    fn sembrar_contactos(&self) {
        let db = self.db.lock().unwrap();
        let ya: Option<String> = db
            .query_row("SELECT valor FROM schema_info WHERE clave='contactos_sembrados'", [], |r| r.get(0))
            .optional()
            .unwrap_or(None);
        if ya.is_some() {
            return;
        }
        // Contactos iniciales opcionales desde config.json (CASAPANEL_CONFIG).
        let mut contactos: Vec<(String, String, String)> = vec![
            ("Emergencias".into(), "112".into(), "Número general de emergencias en España".into()),
            ("Centro de salud (ejemplo)".into(), "900 000 000".into(),
             "Sustituye por el teléfono real en tu config privada".into()),
            ("Familiar de contacto (ejemplo)".into(), "600 000 000".into(),
             "Sustituye por un contacto real en tu config privada".into()),
        ];
        if let Ok(ruta) = std::env::var("CASAPANEL_CONFIG") {
            if let Ok(texto) = std::fs::read_to_string(ruta) {
                if let Ok(datos) = serde_json::from_str::<Value>(&texto) {
                    if let Some(lista) = datos.get("contactos").and_then(|c| c.as_array()) {
                        if !lista.is_empty() {
                            contactos = lista
                                .iter()
                                .map(|c| (
                                    c.get("nombre").and_then(|v| v.as_str()).unwrap_or("Contacto").to_string(),
                                    c.get("telefono").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                                    c.get("nota").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                                ))
                                .collect();
                        }
                    }
                }
            }
        }
        let n: i64 = db.query_row("SELECT COUNT(*) FROM contacts", [], |r| r.get(0)).unwrap_or(0);
        if n == 0 {
            for (nombre, telefono, nota) in contactos {
                let _ = db.execute(
                    "INSERT INTO contacts(nombre, telefono, nota) VALUES(?,?,?)",
                    params![nombre, telefono, nota],
                );
            }
        }
        let _ = db.execute(
            "INSERT INTO schema_info(clave, valor) VALUES('contactos_sembrados','1') ON CONFLICT DO NOTHING",
            [],
        );
    }

    fn sembrar_demo(&self) {
        let db = self.db.lock().unwrap();
        let vacia = ["shopping_items", "tasks", "reminders", "notes"].iter().all(|t| {
            db.query_row(&format!("SELECT COUNT(*) FROM {t}"), [], |r| r.get::<_, i64>(0))
                .unwrap_or(1)
                == 0
        });
        if !vacia {
            return;
        }
        for (n, c, cat) in [
            ("Leche", "2 botellas", "Lácteos"),
            ("Pan integral", "1 barra", "Panadería"),
            ("Fruta de temporada", "", "Fruta y verdura"),
        ] {
            let _ = db.execute(
                "INSERT INTO shopping_items(nombre, cantidad, categoria) VALUES(?,?,?)",
                params![n, c, cat],
            );
        }
        for (t, r) in [
            ("Revisar copias de seguridad del servidor", "Arturo"),
            ("Regar las plantas del balcón", ""),
            ("Ordenar el trastero", "Familia"),
        ] {
            let _ = db.execute("INSERT INTO tasks(titulo, responsable) VALUES(?,?)", params![t, r]);
        }
        for (t, h, d, nota) in [
            ("Ejemplo: pastilla de la mañana", "09:00", "0,1,2,3,4,5,6", "Ejemplo genérico: edítalo o bórralo."),
            ("Ejemplo: paseo de la tarde", "18:30", "0,1,2,3,4", ""),
            ("Ejemplo: llamada familiar del domingo", "12:00", "6", ""),
        ] {
            let _ = db.execute(
                "INSERT INTO reminders(titulo, hora, dias, nota) VALUES(?,?,?,?)",
                params![t, h, d, nota],
            );
        }
        let _ = db.execute(
            "INSERT INTO notes(titulo, contenido, fijada) VALUES(?,?,1)",
            params![
                "Bienvenidos a CasaPanel",
                "Este panel reúne la compra, las tareas, los recordatorios y las notas de casa. Activa el modo de letra grande con el botón «Letra grande» si te resulta más cómodo leerlo."
            ],
        );
    }

    // -- filas -> JSON con atribución ---------------------------------------
    fn fila_json(&self, db: &Connection, tabla: &str, id: i64) -> Resultado<Value> {
        let mut stmt = db
            .prepare(&format!("SELECT * FROM {tabla} WHERE id=?"))
            .map_err(|_| ErrorApi::no_encontrado())?;
        let columnas: Vec<String> = stmt.column_names().iter().map(|c| c.to_string()).collect();
        let fila = stmt
            .query_row(params![id], |row| {
                let mut mapa = Map::new();
                for (i, col) in columnas.iter().enumerate() {
                    let valor: rusqlite::types::Value = row.get(i)?;
                    mapa.insert(col.clone(), valor_sql_json(valor));
                }
                Ok(mapa)
            })
            .optional()
            .map_err(|_| ErrorApi::no_encontrado())?;
        match fila {
            Some(mapa) => Ok(self.presentar(db, tabla, mapa)),
            None => Err(ErrorApi::no_encontrado()),
        }
    }

    fn listar(&self, db: &Connection, tabla: &str, orden: &str) -> Vec<Value> {
        let mut stmt = db
            .prepare(&format!("SELECT id FROM {tabla} ORDER BY {orden}"))
            .expect("listar");
        let ids: Vec<i64> = stmt
            .query_map([], |r| r.get(0))
            .map(|filas| filas.filter_map(|f| f.ok()).collect())
            .unwrap_or_default();
        ids.iter()
            .filter_map(|id| self.fila_json(db, tabla, *id).ok())
            .collect()
    }

    fn presentar(&self, db: &Connection, tabla: &str, mut mapa: Map<String, Value>) -> Value {
        for campo in ["comprado", "completada", "activo", "fijada", "hecho", "visible", "es_sistema"] {
            if let Some(v) = mapa.get(campo) {
                if let Some(n) = v.as_i64() {
                    mapa.insert(campo.into(), json!(n != 0));
                }
            }
        }
        if tabla == "reminders" {
            if let Some(dias) = mapa.get("dias").and_then(|v| v.as_str()) {
                let lista: Vec<i64> = dias
                    .split(',')
                    .filter_map(|d| d.trim().parse().ok())
                    .collect();
                mapa.insert("dias".into(), json!(lista));
            }
            let hoy = Local::now().format("%Y-%m-%d").to_string();
            let hecho = mapa.get("ultimo_hecho").and_then(|v| v.as_str()) == Some(hoy.as_str());
            mapa.insert("hecho_hoy".into(), json!(hecho));
        }
        // Atribución: quién lo creó y quién lo marcó hecho («Casa» si es de
        // antes de que hubiera cuentas).
        for prefijo in ["creado_por", "hecho_por"] {
            let uid = mapa.get(prefijo).and_then(|v| v.as_i64());
            let autor = uid.and_then(|id| {
                db.query_row(
                    "SELECT nombre, color, (foto IS NOT NULL) FROM users WHERE id=?",
                    params![id],
                    |r| {
                        Ok((
                            r.get::<_, String>(0)?,
                            r.get::<_, String>(1)?,
                            r.get::<_, i64>(2)? != 0,
                        ))
                    },
                )
                .optional()
                .ok()
                .flatten()
            });
            let (nombre, color, foto) = match autor {
                Some((n, c, f)) => (n, c, f),
                None => ("Casa".to_string(), "#64748b".to_string(), false),
            };
            mapa.insert(format!("{prefijo}_nombre"), json!(nombre));
            mapa.insert(format!("{prefijo}_color"), json!(color));
            mapa.insert(format!("{prefijo}_tiene_foto"), json!(foto));
        }
        Value::Object(mapa)
    }

    fn registrar_actividad(&self, db: &Connection, usuario_id: i64, accion: &str, tipo: &str, texto: &str) {
        let _ = db.execute(
            "INSERT INTO activity(usuario_id, accion, tipo, texto) VALUES(?,?,?,?)",
            params![usuario_id, accion, tipo, &texto.chars().take(300).collect::<String>()],
        );
        let _ = db.execute(
            "DELETE FROM activity WHERE id NOT IN (SELECT id FROM activity ORDER BY id DESC LIMIT 200)",
            [],
        );
    }

    fn actividad(&self, db: &Connection) -> Vec<Value> {
        let mut stmt = db
            .prepare(
                "SELECT a.id, a.accion, a.tipo, a.texto, a.creado_en, a.usuario_id,
                        u.nombre, u.color, (u.foto IS NOT NULL)
                 FROM activity a LEFT JOIN users u ON u.id = a.usuario_id
                 ORDER BY a.id DESC LIMIT 30",
            )
            .expect("actividad");
        let filas = stmt.query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "accion": r.get::<_, String>(1)?,
                "tipo": r.get::<_, String>(2)?,
                "texto": r.get::<_, String>(3)?,
                "creado_en": r.get::<_, String>(4)?,
                "usuario_id": r.get::<_, Option<i64>>(5)?,
                "usuario_nombre": r.get::<_, Option<String>>(6)?.unwrap_or_else(|| "Casa".into()),
                "usuario_color": r.get::<_, Option<String>>(7)?.unwrap_or_else(|| "#64748b".into()),
                "usuario_tiene_foto": r.get::<_, Option<i64>>(8)?.unwrap_or(0) != 0,
            }))
        });
        filas.map(|f| f.filter_map(|x| x.ok()).collect()).unwrap_or_default()
    }
}

fn valor_sql_json(valor: rusqlite::types::Value) -> Value {
    use rusqlite::types::Value as V;
    match valor {
        V::Null => Value::Null,
        V::Integer(n) => json!(n),
        V::Real(f) => json!(f),
        V::Text(s) => json!(s),
        V::Blob(_) => Value::Null,
    }
}

// ---------------------------------------------------------------------------
// Usuarios y sesiones
// ---------------------------------------------------------------------------
fn validar_nombre(nombre: &str) -> Resultado<String> {
    let n = nombre.trim();
    if n.is_empty() {
        Err(ErrorApi::mal("El nombre es obligatorio."))
    } else if n.chars().count() > 60 {
        Err(ErrorApi::mal("El nombre es demasiado largo (máximo 60 caracteres)."))
    } else {
        Ok(n.to_string())
    }
}
fn validar_usuario(usuario: &str) -> Resultado<String> {
    let u = usuario.trim();
    let ok = (3..=30).contains(&u.len())
        && u.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    if ok {
        Ok(u.to_string())
    } else {
        Err(ErrorApi::mal(
            "El usuario debe tener 3-30 caracteres: letras, números, punto, guion o guion bajo.",
        ))
    }
}
fn validar_contrasena(contrasena: &str) -> Resultado<()> {
    if contrasena.chars().count() < 6 {
        Err(ErrorApi::mal("La contraseña debe tener al menos 6 caracteres."))
    } else if contrasena.chars().count() > 128 {
        Err(ErrorApi::mal("La contraseña es demasiado larga (máximo 128 caracteres)."))
    } else {
        Ok(())
    }
}
fn validar_color(color: &str) -> Resultado<String> {
    let ok = color.len() == 7
        && color.starts_with('#')
        && color[1..].chars().all(|c| c.is_ascii_hexdigit());
    if ok {
        Ok(color.to_lowercase())
    } else {
        Err(ErrorApi::mal("El color debe ser un código como #6366f1."))
    }
}

impl App {
    fn usuario_publico(&self, db: &Connection, id: i64) -> Resultado<Value> {
        db.query_row(
            "SELECT id, nombre, usuario, rol, color, (foto IS NOT NULL), creado_en
             FROM users WHERE id=?",
            params![id],
            |r| {
                let tiene_foto = r.get::<_, i64>(5)? != 0;
                let uid = r.get::<_, i64>(0)?;
                Ok(json!({
                    "id": uid,
                    "nombre": r.get::<_, String>(1)?,
                    "usuario": r.get::<_, String>(2)?,
                    "rol": r.get::<_, String>(3)?,
                    "color": r.get::<_, String>(4)?,
                    "tiene_foto": tiene_foto,
                    "foto_url": if tiene_foto { json!(format!("/api/usuarios/{uid}/foto")) } else { Value::Null },
                    "creado_en": r.get::<_, String>(6)?,
                }))
            },
        )
        .optional()
        .ok()
        .flatten()
        .ok_or_else(ErrorApi::no_encontrado)
    }

    fn hay_usuarios(&self, db: &Connection) -> bool {
        db.query_row("SELECT COUNT(*) FROM users", [], |r| r.get::<_, i64>(0)).unwrap_or(0) > 0
    }
    fn contar_admins(&self, db: &Connection) -> i64 {
        db.query_row("SELECT COUNT(*) FROM users WHERE rol='admin'", [], |r| r.get(0)).unwrap_or(0)
    }

    fn crear_usuario(
        &self,
        db: &Connection,
        nombre: &str,
        usuario: &str,
        contrasena: &str,
        rol: &str,
        color: Option<&str>,
    ) -> Resultado<Value> {
        let nombre = validar_nombre(nombre)?;
        let usuario = validar_usuario(usuario)?;
        validar_contrasena(contrasena)?;
        if rol != "admin" && rol != "familia" {
            return Err(ErrorApi::mal("El rol debe ser «admin» o «familia»."));
        }
        let total: i64 = db.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0)).unwrap_or(0);
        let color = match color {
            Some(c) if !c.is_empty() => validar_color(c)?,
            _ => COLORES[(total as usize) % COLORES.len()].to_string(),
        };
        match db.execute(
            "INSERT INTO users(nombre, usuario, contrasena_hash, rol, color) VALUES(?,?,?,?,?)",
            params![nombre, usuario, hash_contrasena(contrasena), rol, color],
        ) {
            Ok(_) => self.usuario_publico(db, db.last_insert_rowid()),
            Err(_) => Err(ErrorApi::mal(format!("El usuario «{usuario}» ya existe. Elige otro."))),
        }
    }

    fn autenticar(&self, db: &Connection, usuario: &str, contrasena: &str) -> Option<Value> {
        let fila: Option<(i64, String)> = db
            .query_row(
                "SELECT id, contrasena_hash FROM users WHERE usuario=? COLLATE NOCASE",
                params![usuario.trim()],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .ok()
            .flatten();
        // Verificar contra un hash de relleno si no existe: mismo tiempo y
        // el login no revela qué usuarios hay.
        let guardado = fila.as_ref().map(|(_, h)| h.clone()).unwrap_or_else(|| self.hash_relleno.clone());
        if !verificar_contrasena(contrasena, &guardado) {
            return None;
        }
        fila.and_then(|(id, _)| self.usuario_publico(db, id).ok())
    }

    fn crear_sesion(&self, db: &Connection, user_id: i64) -> String {
        let token = b64url(&aleatorio(32));
        let ahora = ahora_unix();
        let _ = db.execute("DELETE FROM sessions WHERE caduca_en < ?", params![ahora]);
        let _ = db.execute(
            "INSERT INTO sessions(token_hash, user_id, creado_en, caduca_en) VALUES(?,?,?,?)",
            params![hash_token(&token), user_id, ahora, ahora + SESION_TTL],
        );
        token
    }

    fn usuario_de_sesion(&self, db: &Connection, token: Option<&str>) -> Option<Value> {
        let token = token?;
        let ahora = ahora_unix();
        let fila: Option<(i64, i64)> = db
            .query_row(
                "SELECT user_id, caduca_en FROM sessions WHERE token_hash=? AND caduca_en > ?",
                params![hash_token(token), ahora],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .ok()
            .flatten();
        let (user_id, caduca) = fila?;
        // Renovación deslizante: usar CasaPanel alarga la sesión otros 180
        // días. Vive en la BD: sobrevive a reinicios y actualizaciones.
        if caduca - ahora < SESION_TTL / 2 {
            let _ = db.execute(
                "UPDATE sessions SET caduca_en=? WHERE token_hash=?",
                params![ahora + SESION_TTL, hash_token(token)],
            );
        }
        self.usuario_publico(db, user_id).ok()
    }

    fn cookie_sesion(&self, token: &str, seguro: bool) -> String {
        format!(
            "{COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={SESION_TTL}{}",
            if seguro { "; Secure" } else { "" }
        )
    }
}

// ---------------------------------------------------------------------------
// Recursos compartidos (compra, tareas, recordatorios, notas, contactos)
// ---------------------------------------------------------------------------
struct Recurso {
    ruta: &'static str,
    tabla: &'static str,
    orden: &'static str,
    campos: &'static [&'static str],
}
const RECURSOS: &[Recurso] = &[
    Recurso { ruta: "shopping", tabla: "shopping_items", orden: "comprado ASC, categoria ASC, id ASC",
              campos: &["nombre", "cantidad", "categoria", "comprado"] },
    Recurso { ruta: "tasks", tabla: "tasks",
              orden: "completada ASC, CASE WHEN fecha IS NULL THEN 1 ELSE 0 END, fecha ASC, id ASC",
              campos: &["titulo", "responsable", "fecha", "completada"] },
    Recurso { ruta: "reminders", tabla: "reminders", orden: "hora ASC, id ASC",
              campos: &["titulo", "hora", "dias", "nota", "activo"] },
    Recurso { ruta: "notes", tabla: "notes", orden: "fijada DESC, actualizado_en DESC, id DESC",
              campos: &["titulo", "contenido", "fijada"] },
    Recurso { ruta: "contacts", tabla: "contacts", orden: "id ASC",
              campos: &["nombre", "telefono", "nota"] },
];
fn recurso(ruta: &str) -> Option<&'static Recurso> {
    RECURSOS.iter().find(|r| r.ruta == ruta)
}

impl App {
    /// Valida y normaliza el cuerpo según el recurso; si `actual` viene, es
    /// una edición y los campos ausentes conservan su valor.
    fn validar_recurso(
        &self,
        ruta: &str,
        body: &Map<String, Value>,
        actual: Option<&Value>,
    ) -> Resultado<Map<String, Value>> {
        let mut fusionado = Map::new();
        if let Some(actual) = actual {
            if let Some(obj) = actual.as_object() {
                for (k, v) in obj {
                    fusionado.insert(k.clone(), v.clone());
                }
            }
        }
        for (k, v) in body {
            fusionado.insert(k.clone(), v.clone());
        }
        let b = &fusionado;
        let mut salida = Map::new();
        match ruta {
            "shopping" => {
                salida.insert("nombre".into(), json!(texto(b, "nombre", 120, true)?));
                salida.insert("cantidad".into(), json!(texto(b, "cantidad", 60, false)?));
                let categoria = texto(b, "categoria", 60, false)?;
                salida.insert("categoria".into(), json!(if categoria.is_empty() { "General".into() } else { categoria }));
                salida.insert("comprado".into(), json!(booleano(b, "comprado", false)?));
            }
            "tasks" => {
                salida.insert("titulo".into(), json!(texto(b, "titulo", 160, true)?));
                salida.insert("responsable".into(), json!(texto(b, "responsable", 80, false)?));
                let fecha = match b.get("fecha") {
                    Some(v) => fecha_valida(v)?,
                    None => None,
                };
                salida.insert("fecha".into(), json!(fecha));
                salida.insert("completada".into(), json!(booleano(b, "completada", false)?));
            }
            "reminders" => {
                salida.insert("titulo".into(), json!(texto(b, "titulo", 160, true)?));
                salida.insert("hora".into(), json!(hora_valida(&texto(b, "hora", 5, true)?)?));
                salida.insert("dias".into(), json!(dias_validos(b)?));
                salida.insert("nota".into(), json!(texto(b, "nota", 300, false)?));
                salida.insert("activo".into(), json!(booleano(b, "activo", true)?));
            }
            "notes" => {
                salida.insert("titulo".into(), json!(texto(b, "titulo", 160, true)?));
                salida.insert("contenido".into(), json!(texto(b, "contenido", 4000, false)?));
                salida.insert("fijada".into(), json!(booleano(b, "fijada", false)?));
            }
            "contacts" => {
                salida.insert("nombre".into(), json!(texto(b, "nombre", 80, true)?));
                salida.insert("telefono".into(), json!(telefono_valido(&texto(b, "telefono", 25, true)?)?));
                salida.insert("nota".into(), json!(texto(b, "nota", 200, false)?));
            }
            _ => return Err(ErrorApi::no_encontrado()),
        }
        Ok(salida)
    }

    fn crear_recurso(&self, db: &Connection, rec: &Recurso, datos: &Map<String, Value>, actor: i64) -> Resultado<Value> {
        let id = match rec.ruta {
            "shopping" => {
                let comprado = datos["comprado"].as_bool().unwrap_or(false);
                db.execute(
                    "INSERT INTO shopping_items(nombre, cantidad, categoria, comprado, comprado_en, creado_por, hecho_por)
                     VALUES(?,?,?,?, CASE WHEN ?=1 THEN datetime('now') END, ?, CASE WHEN ?=1 THEN ? END)",
                    params![datos["nombre"].as_str(), datos["cantidad"].as_str(),
                            datos["categoria"].as_str(), comprado as i64, comprado as i64,
                            actor, comprado as i64, actor],
                )
            }
            "tasks" => {
                let hecha = datos["completada"].as_bool().unwrap_or(false);
                db.execute(
                    "INSERT INTO tasks(titulo, responsable, fecha, completada, completada_en, creado_por, hecho_por)
                     VALUES(?,?,?,?, CASE WHEN ?=1 THEN datetime('now') END, ?, CASE WHEN ?=1 THEN ? END)",
                    params![datos["titulo"].as_str(), datos["responsable"].as_str(),
                            datos["fecha"].as_str(), hecha as i64, hecha as i64,
                            actor, hecha as i64, actor],
                )
            }
            "reminders" => {
                let dias: Vec<String> = datos["dias"].as_array().unwrap_or(&vec![])
                    .iter().filter_map(|d| d.as_i64().map(|n| n.to_string())).collect();
                db.execute(
                    "INSERT INTO reminders(titulo, hora, dias, nota, activo, creado_por) VALUES(?,?,?,?,?,?)",
                    params![datos["titulo"].as_str(), datos["hora"].as_str(), dias.join(","),
                            datos["nota"].as_str(), datos["activo"].as_bool().unwrap_or(true) as i64, actor],
                )
            }
            "notes" => db.execute(
                "INSERT INTO notes(titulo, contenido, fijada, creado_por) VALUES(?,?,?,?)",
                params![datos["titulo"].as_str(), datos["contenido"].as_str(),
                        datos["fijada"].as_bool().unwrap_or(false) as i64, actor],
            ),
            "contacts" => db.execute(
                "INSERT INTO contacts(nombre, telefono, nota, creado_por) VALUES(?,?,?,?)",
                params![datos["nombre"].as_str(), datos["telefono"].as_str(),
                        datos["nota"].as_str(), actor],
            ),
            _ => return Err(ErrorApi::no_encontrado()),
        }
        .map_err(|_| ErrorApi::mal("No se ha podido guardar."))?;
        let _ = id;
        self.fila_json(db, rec.tabla, db.last_insert_rowid())
    }

    fn actualizar_recurso(
        &self,
        db: &Connection,
        rec: &Recurso,
        id: i64,
        datos: &Map<String, Value>,
        actor: i64,
    ) -> Resultado<Value> {
        match rec.ruta {
            "shopping" => {
                let comprado = datos["comprado"].as_bool().unwrap_or(false);
                db.execute(
                    "UPDATE shopping_items SET nombre=?, cantidad=?, categoria=?, comprado=?,
                     comprado_en=CASE WHEN ?=1 THEN COALESCE(comprado_en, datetime('now')) ELSE NULL END,
                     hecho_por=CASE WHEN ?=1 THEN COALESCE(hecho_por, ?) ELSE NULL END WHERE id=?",
                    params![datos["nombre"].as_str(), datos["cantidad"].as_str(),
                            datos["categoria"].as_str(), comprado as i64, comprado as i64,
                            comprado as i64, actor, id],
                )
            }
            "tasks" => {
                let hecha = datos["completada"].as_bool().unwrap_or(false);
                db.execute(
                    "UPDATE tasks SET titulo=?, responsable=?, fecha=?, completada=?,
                     completada_en=CASE WHEN ?=1 THEN COALESCE(completada_en, datetime('now')) ELSE NULL END,
                     hecho_por=CASE WHEN ?=1 THEN COALESCE(hecho_por, ?) ELSE NULL END WHERE id=?",
                    params![datos["titulo"].as_str(), datos["responsable"].as_str(),
                            datos["fecha"].as_str(), hecha as i64, hecha as i64,
                            hecha as i64, actor, id],
                )
            }
            "reminders" => {
                let dias: Vec<String> = datos["dias"].as_array().unwrap_or(&vec![])
                    .iter().filter_map(|d| d.as_i64().map(|n| n.to_string())).collect();
                db.execute(
                    "UPDATE reminders SET titulo=?, hora=?, dias=?, nota=?, activo=? WHERE id=?",
                    params![datos["titulo"].as_str(), datos["hora"].as_str(), dias.join(","),
                            datos["nota"].as_str(), datos["activo"].as_bool().unwrap_or(true) as i64, id],
                )
            }
            "notes" => db.execute(
                "UPDATE notes SET titulo=?, contenido=?, fijada=?, actualizado_en=datetime('now') WHERE id=?",
                params![datos["titulo"].as_str(), datos["contenido"].as_str(),
                        datos["fijada"].as_bool().unwrap_or(false) as i64, id],
            ),
            "contacts" => db.execute(
                "UPDATE contacts SET nombre=?, telefono=?, nota=? WHERE id=?",
                params![datos["nombre"].as_str(), datos["telefono"].as_str(),
                        datos["nota"].as_str(), id],
            ),
            _ => return Err(ErrorApi::no_encontrado()),
        }
        .map_err(|_| ErrorApi::mal("No se ha podido guardar."))?;
        self.fila_json(db, rec.tabla, id)
    }
}


fn slug_unico(db: &Connection, nombre: &str) -> String {
    let mut base = String::new();
    for c in nombre.to_lowercase().chars() {
        let c = match c {
            'á' | 'à' | 'ä' => 'a', 'é' | 'è' | 'ë' => 'e',
            'í' | 'ì' | 'ï' => 'i', 'ó' | 'ò' | 'ö' => 'o',
            'ú' | 'ù' | 'ü' => 'u', 'ñ' => 'n',
            otro => otro,
        };
        if c.is_ascii_alphanumeric() {
            base.push(c);
        } else if !base.ends_with('-') && !base.is_empty() {
            base.push('-');
        }
    }
    let base = base.trim_matches('-').to_string();
    let base = if base.is_empty() { "seccion".to_string() } else { base };
    let mut slug = base.clone();
    let mut n = 2;
    loop {
        let existe: bool = db.query_row(
            "SELECT COUNT(*) FROM sections WHERE slug=?", params![slug],
            |r| r.get::<_, i64>(0)).unwrap_or(0) > 0;
        if !existe {
            return slug;
        }
        slug = format!("{base}-{n}");
        n += 1;
    }
}

fn validar_item_generico(
    seccion: &Value,
    body: &Map<String, Value>,
    actual: Option<&Value>,
) -> Resultado<(String, String, Option<String>, String)> {
    let mut fusionado = Map::new();
    if let Some(obj) = actual.and_then(|a| a.as_object()) {
        for (k, v) in obj {
            fusionado.insert(k.clone(), v.clone());
        }
    }
    for (k, v) in body {
        fusionado.insert(k.clone(), v.clone());
    }
    let plantilla = seccion["plantilla"].as_str().unwrap_or("lista");
    let titulo = texto(&fusionado, "titulo", 160, true)?;
    let detalle = texto(&fusionado, "detalle", 2000, false)?;
    let hora = if plantilla == "recordatorios" {
        Some(hora_valida(&texto(&fusionado, "hora", 5, true)?)?)
    } else {
        None
    };
    let telefono = if plantilla == "contactos" {
        telefono_valido(&texto(&fusionado, "telefono", 25, true)?)?
    } else {
        String::new()
    };
    Ok((titulo, detalle, hora, telefono))
}

fn texto_actividad(accion: &str, recurso: &str, item: &Value) -> String {
    let nombre = item
        .get("nombre")
        .or_else(|| item.get("titulo"))
        .and_then(|v| v.as_str())
        .unwrap_or("algo");
    match (accion, recurso) {
        ("crear", "shopping") => format!("añadió «{nombre}» a la compra"),
        ("crear", "tasks") => format!("creó la tarea «{nombre}»"),
        ("crear", "reminders") => format!("creó el recordatorio «{nombre}»"),
        ("crear", "notes") => format!("pegó la nota «{nombre}»"),
        ("crear", "contacts") => format!("añadió el contacto «{nombre}»"),
        ("hecho", "shopping") => format!("compró «{nombre}»"),
        ("hecho", "tasks") => format!("terminó la tarea «{nombre}»"),
        ("hecho", "reminders") => format!("marcó hecho «{nombre}»"),
        ("borrar", "shopping") => format!("quitó «{nombre}» de la compra"),
        ("borrar", "tasks") => format!("borró la tarea «{nombre}»"),
        ("borrar", "reminders") => format!("borró el recordatorio «{nombre}»"),
        ("borrar", "notes") => format!("quitó la nota «{nombre}»"),
        ("borrar", "contacts") => format!("borró el contacto «{nombre}»"),
        _ => format!("{accion}: {nombre}"),
    }
}

/// Próximos recordatorios hoy y mañana (misma lógica que la versión Python).
fn proximos(recordatorios: &[Value]) -> Vec<Value> {
    const DIAS: [&str; 7] = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
    let ahora = Local::now();
    let limite = ahora + chrono::Duration::days(2);
    let mut salida = Vec::new();
    for r in recordatorios {
        if r.get("activo").and_then(|v| v.as_bool()) != Some(true) {
            continue;
        }
        let dias: Vec<i64> = r
            .get("dias")
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|d| d.as_i64()).collect())
            .unwrap_or_else(|| (0..7).collect());
        let hora = r.get("hora").and_then(|v| v.as_str()).unwrap_or("00:00");
        let (h, m) = hora
            .split_once(':')
            .map(|(h, m)| (h.parse().unwrap_or(0), m.parse().unwrap_or(0)))
            .unwrap_or((0, 0));
        for offset in 0..=2i64 {
            if offset == 0
                && r.get("ultimo_hecho").and_then(|v| v.as_str())
                    == Some(ahora.format("%Y-%m-%d").to_string().as_str())
            {
                continue;
            }
            let dia = ahora.date_naive() + chrono::Duration::days(offset);
            let Some(candidato) = Local
                .from_local_datetime(&dia.and_hms_opt(h, m, 0).unwrap())
                .single()
            else {
                continue;
            };
            let dia_semana = candidato.weekday().num_days_from_monday() as i64;
            if dias.contains(&dia_semana) && candidato > ahora && candidato <= limite {
                let cuando = match offset {
                    0 => "hoy".to_string(),
                    1 => "mañana".to_string(),
                    _ => DIAS[dia_semana as usize].to_string(),
                };
                salida.push(json!({
                    "id": r.get("id"),
                    "titulo": r.get("titulo"),
                    "hora": hora,
                    "nota": r.get("nota").cloned().unwrap_or(json!("")),
                    "cuando": cuando,
                    "fecha_hora": candidato.format("%Y-%m-%dT%H:%M").to_string(),
                    "en_minutos": (candidato - ahora).num_minutes(),
                }));
            }
        }
    }
    salida.sort_by(|a, b| {
        a["fecha_hora"].as_str().cmp(&b["fecha_hora"].as_str())
    });
    salida
}

// ---------------------------------------------------------------------------
// Copia de seguridad y actualización de la app
// ---------------------------------------------------------------------------
impl App {
    fn exportar(&self, db: &Connection) -> Value {
        json!({
            "aplicacion": "casapanel-homelab",
            "version": VERSION,
            "exportado_en": Local::now().format("%Y-%m-%dT%H:%M:%S").to_string(),
            "compra": self.listar(db, "shopping_items", recurso("shopping").unwrap().orden),
            "tareas": self.listar(db, "tasks", recurso("tasks").unwrap().orden),
            "recordatorios": self.listar(db, "reminders", recurso("reminders").unwrap().orden),
            "notas": self.listar(db, "notes", recurso("notes").unwrap().orden),
            "contactos": self.listar(db, "contacts", recurso("contacts").unwrap().orden),
        })
    }

    fn importar(&self, db: &Connection, datos: &Value, actor: i64) -> Resultado<Value> {
        let obj = datos
            .as_object()
            .ok_or_else(|| ErrorApi::mal("La copia no tiene el formato esperado."))?;
        if let Some(app) = obj.get("aplicacion").and_then(|v| v.as_str()) {
            if app != "casapanel-homelab" {
                return Err(ErrorApi::mal("Ese archivo no es una copia de CasaPanel."));
            }
        }
        // Validar todo antes de tocar la BD real (en una temporal).
        let temporal = abrir_db(Path::new(":memory:"));
        let listas = self.validar_copia(obj)?;
        self.volcar(&temporal, &listas, actor)?;
        db.execute_batch("BEGIN").ok();
        let resultado = (|| -> Resultado<Value> {
            for tabla in ["shopping_items", "tasks", "reminders", "notes", "contacts"] {
                db.execute(&format!("DELETE FROM {tabla}"), [])
                    .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            }
            self.volcar(db, &listas, actor)?;
            Ok(json!({
                "compra": listas[0].1.len(), "tareas": listas[1].1.len(),
                "recordatorios": listas[2].1.len(), "notas": listas[3].1.len(),
                "contactos": listas[4].1.len(),
            }))
        })();
        match resultado {
            Ok(v) => {
                db.execute_batch("COMMIT").ok();
                Ok(v)
            }
            Err(e) => {
                db.execute_batch("ROLLBACK").ok();
                Err(e)
            }
        }
    }

    fn validar_copia(
        &self,
        obj: &Map<String, Value>,
    ) -> Resultado<Vec<(&'static Recurso, Vec<Map<String, Value>>)>> {
        let claves = [
            ("compra", "shopping"),
            ("tareas", "tasks"),
            ("recordatorios", "reminders"),
            ("notas", "notes"),
            ("contactos", "contacts"),
        ];
        let mut listas = Vec::new();
        for (clave, ruta) in claves {
            let lista = match obj.get(clave) {
                None => Vec::new(),
                Some(Value::Array(a)) if a.len() <= 5000 => a.clone(),
                _ => {
                    return Err(ErrorApi::mal(format!(
                        "La copia tiene una lista «{clave}» no válida."
                    )))
                }
            };
            let mut validados = Vec::new();
            for item in &lista {
                let item_obj = item.as_object().ok_or_else(|| {
                    ErrorApi::mal(format!("La copia tiene elementos no válidos en «{clave}»."))
                })?;
                // ultimo_hecho viaja en la copia de recordatorios.
                let mut datos = self.validar_recurso(ruta, item_obj, None)?;
                if ruta == "reminders" {
                    if let Some(v) = item_obj.get("ultimo_hecho") {
                        datos.insert("ultimo_hecho".into(), json!(fecha_valida(v)?));
                    }
                }
                validados.push(datos);
            }
            listas.push((recurso(ruta).unwrap(), validados));
        }
        Ok(listas)
    }

    fn volcar(
        &self,
        db: &Connection,
        listas: &[(&Recurso, Vec<Map<String, Value>>)],
        actor: i64,
    ) -> Resultado<()> {
        for (rec, items) in listas {
            for datos in items {
                let creado = self.crear_recurso(db, rec, datos, actor)?;
                if rec.ruta == "reminders" {
                    if let Some(fecha) = datos.get("ultimo_hecho").and_then(|v| v.as_str()) {
                        let _ = db.execute(
                            "UPDATE reminders SET ultimo_hecho=? WHERE id=?",
                            params![fecha, creado["id"].as_i64()],
                        );
                    }
                }
            }
        }
        Ok(())
    }

    fn ruta_apk(&self) -> Option<PathBuf> {
        let apk = self.config.actualizaciones_dir.join("CasaPanel.apk");
        if apk.is_file() && apk.metadata().map(|m| m.len() > 0).unwrap_or(false) {
            Some(apk)
        } else {
            None
        }
    }

    fn info_actualizacion(&self) -> Value {
        let mut info = json!({
            "disponible": false, "version_code": Value::Null,
            "version_name": Value::Null, "notas": "",
            "url_descarga": "/api/actualizacion/descargar",
        });
        let version_json = self.config.actualizaciones_dir.join("version.json");
        if self.ruta_apk().is_none() || !version_json.is_file() {
            return info;
        }
        if let Ok(texto) = std::fs::read_to_string(&version_json) {
            if let Ok(datos) = serde_json::from_str::<Value>(&texto) {
                if let Some(codigo) = datos.get("versionCode").and_then(|v| v.as_i64()) {
                    info = json!({
                        "disponible": true,
                        "version_code": codigo,
                        "version_name": datos.get("versionName").and_then(|v| v.as_str()).unwrap_or(""),
                        "notas": datos.get("notas").and_then(|v| v.as_str()).unwrap_or(""),
                        "url_descarga": "/api/actualizacion/descargar",
                    });
                }
            }
        }
        info
    }
}

fn decodificar_foto(valor: &Value) -> Resultado<(Vec<u8>, String)> {
    let texto = valor
        .as_str()
        .ok_or_else(|| ErrorApi::mal("La foto debe enviarse como imagen (JPEG o PNG)."))?;
    let (cabecera, datos_b64) = texto
        .split_once(',')
        .ok_or_else(|| ErrorApi::mal("La foto debe enviarse como imagen (JPEG o PNG)."))?;
    let tipo = cabecera
        .strip_prefix("data:")
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .to_lowercase();
    if (tipo != "image/jpeg" && tipo != "image/png") || !cabecera.contains(";base64") {
        return Err(ErrorApi::mal("La foto debe ser JPEG o PNG."));
    }
    let datos = b64_decodificar(datos_b64)
        .ok_or_else(|| ErrorApi::mal("La foto no se ha podido leer. Prueba con otra."))?;
    if datos.is_empty() || datos.len() > MAX_FOTO_REAL {
        return Err(ErrorApi::mal("La foto es demasiado grande (máximo 350 KB ya reducida)."));
    }
    if tipo == "image/jpeg" && !datos.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Err(ErrorApi::mal("Ese archivo no es un JPEG de verdad."));
    }
    if tipo == "image/png" && !datos.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Err(ErrorApi::mal("Ese archivo no es un PNG de verdad."));
    }
    Ok((datos, tipo))
}

// ---------------------------------------------------------------------------
// Enrutado HTTP (separado del socket para poder probarlo en tests)
// ---------------------------------------------------------------------------
struct Peticion {
    metodo: String,
    ruta: String,
    cuerpo: Vec<u8>,
    cookie: Option<String>,
    tipo_contenido: Option<String>,
    es_https: bool,
    ip: String,
}

impl App {
    fn manejar(&self, pet: &Peticion) -> Respuesta {
        match self.enrutar(pet) {
            Ok(r) => r,
            Err(e) => Respuesta::error(e.status, &e.mensaje),
        }
    }

    fn cuerpo_json(&self, pet: &Peticion, maximo: usize) -> Resultado<Map<String, Value>> {
        if pet.cuerpo.len() > maximo {
            return Err(ErrorApi {
                status: 413,
                mensaje: "El cuerpo de la petición es demasiado grande.".into(),
            });
        }
        if pet.cuerpo.is_empty() {
            return Ok(Map::new());
        }
        if let Some(tipo) = &pet.tipo_contenido {
            let tipo = tipo.split(';').next().unwrap_or("").trim().to_lowercase();
            if !tipo.is_empty() && tipo != "application/json" {
                return Err(ErrorApi::mal("El cuerpo debe enviarse como JSON (application/json)."));
            }
        }
        let valor: Value = serde_json::from_slice(&pet.cuerpo)
            .map_err(|_| ErrorApi::mal("El cuerpo no es JSON válido."))?;
        valor
            .as_object()
            .cloned()
            .ok_or_else(|| ErrorApi::mal("Se esperaba un objeto JSON."))
    }

    fn token_cookie(&self, pet: &Peticion) -> Option<String> {
        pet.cookie.as_ref().and_then(|cabecera| {
            cabecera.split(';').find_map(|parte| {
                let (nombre, valor) = parte.trim().split_once('=')?;
                (nombre == COOKIE).then(|| valor.to_string())
            })
        })
    }

    fn metodo_no_permitido(&self, permitidos: &[&str]) -> Respuesta {
        Respuesta::error(405, "Método no permitido en esta ruta.")
            .con_cabecera("Allow", permitidos.join(", "))
    }

    fn sesion_nueva(&self, db: &Connection, usuario: Value, pet: &Peticion, mensaje: &str) -> Respuesta {
        let token = self.crear_sesion(db, usuario["id"].as_i64().unwrap_or(0));
        Respuesta::json(200, json!({"ok": true, "mensaje": mensaje, "usuario": usuario}))
            .con_cabecera("Set-Cookie", self.cookie_sesion(&token, pet.es_https))
    }

    fn enrutar(&self, pet: &Peticion) -> Resultado<Respuesta> {
        let metodo = pet.metodo.as_str();
        let ruta = if pet.ruta.len() > 1 { pet.ruta.trim_end_matches('/') } else { &pet.ruta };
        let lectura = metodo == "GET" || metodo == "HEAD";
        let db = self.db.lock().unwrap();

        // Estáticos y PWA (la API es la que exige sesión).
        if ruta == "/" || ruta == "/index.html" {
            if !lectura {
                return Ok(self.metodo_no_permitido(&["GET", "HEAD"]));
            }
            return Ok(self.servir_estatico("index.html"));
        }
        if let Some(nombre) = ruta.strip_prefix("/static/") {
            if !lectura {
                return Ok(self.metodo_no_permitido(&["GET", "HEAD"]));
            }
            return Ok(self.servir_estatico(nombre));
        }
        for (url, archivo) in [
            ("/manifest.webmanifest", "manifest.webmanifest"),
            ("/sw.js", "sw.js"),
            ("/icon.svg", "icon.svg"),
            ("/icon-192.png", "icon-192.png"),
            ("/icon-512.png", "icon-512.png"),
        ] {
            if ruta == url {
                if !lectura {
                    return Ok(self.metodo_no_permitido(&["GET", "HEAD"]));
                }
                return Ok(self.servir_estatico(archivo));
            }
        }

        if ruta == "/api/health" {
            if !lectura {
                return Ok(self.metodo_no_permitido(&["GET", "HEAD"]));
            }
            return Ok(Respuesta::json(200, json!({
                "ok": true, "servicio": "casapanel-homelab", "version": VERSION,
                "hora": Local::now().format("%Y-%m-%dT%H:%M:%S").to_string(),
                "auth_activada": true, "hay_usuarios": self.hay_usuarios(&db),
            })));
        }

        // Actualización de la app Android (público: el APK no es secreto y
        // la app lo comprueba antes de iniciar sesión; tras Zoraxy sigue
        // protegido por el geo-bloqueo).
        if ruta == "/api/actualizacion" {
            if metodo != "GET" {
                return Ok(self.metodo_no_permitido(&["GET"]));
            }
            let mut info = self.info_actualizacion();
            info["ok"] = json!(true);
            return Ok(Respuesta::json(200, info));
        }
        if ruta == "/api/actualizacion/descargar" {
            if !lectura {
                return Ok(self.metodo_no_permitido(&["GET"]));
            }
            return Ok(match self.ruta_apk().and_then(|p| std::fs::read(p).ok()) {
                Some(datos) => Respuesta {
                    status: 200,
                    tipo: "application/vnd.android.package-archive".into(),
                    cuerpo: datos,
                    cabeceras: vec![
                        ("Content-Disposition".into(), "attachment; filename=\"CasaPanel.apk\"".into()),
                        ("Cache-Control".into(), "no-store".into()),
                    ],
                },
                None => Respuesta::error(404, "Todavía no hay ninguna actualización publicada."),
            });
        }

        // Cuentas: estado, primera cuenta, entrar y salir.
        if ruta == "/api/auth/status" {
            if metodo != "GET" {
                return Ok(self.metodo_no_permitido(&["GET"]));
            }
            let usuario = self.usuario_de_sesion(&db, self.token_cookie(pet).as_deref());
            let mut respuesta = Respuesta::json(200, json!({
                "ok": true, "version": VERSION, "hay_usuarios": self.hay_usuarios(&db),
                "autenticado": usuario.is_some(), "usuario": usuario,
            }));
            if usuario.is_some() {
                // Renueva también la cookie: con el uso normal la sesión no
                // caduca y actualizar nunca pide la contraseña.
                if let Some(token) = self.token_cookie(pet) {
                    respuesta = respuesta
                        .con_cabecera("Set-Cookie", self.cookie_sesion(&token, pet.es_https));
                }
            }
            return Ok(respuesta);
        }
        if ruta == "/api/auth/registro" {
            if metodo != "POST" {
                return Ok(self.metodo_no_permitido(&["POST"]));
            }
            if self.hay_usuarios(&db) {
                return Ok(Respuesta::error(
                    403,
                    "Ya hay cuentas creadas. Pide a la persona administradora que te cree la tuya.",
                ));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &["nombre", "usuario", "contrasena"])?;
            let usuario = self.crear_usuario(
                &db,
                &texto(&body, "nombre", 60, true)?,
                &texto(&body, "usuario", 30, true)?,
                body.get("contrasena").and_then(|v| v.as_str()).unwrap_or(""),
                "admin",
                None,
            )?;
            self.registrar_actividad(
                &db, usuario["id"].as_i64().unwrap_or(0), "cuenta", "familia",
                "creó su cuenta y entró en CasaPanel",
            );
            return Ok(self.sesion_nueva(&db, usuario, pet, "Cuenta creada. ¡Bienvenido a CasaPanel!"));
        }
        if ruta == "/api/login" {
            if metodo != "POST" {
                return Ok(self.metodo_no_permitido(&["POST"]));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &["usuario", "contrasena"])?;
            let nombre_usuario = body.get("usuario").and_then(|v| v.as_str()).unwrap_or("");
            let clave = format!("{}|{}", pet.ip, nombre_usuario.to_lowercase());
            let ahora = ahora_unix();
            {
                let mut intentos = self.intentos_login.lock().unwrap();
                let fallos = intentos.entry(clave.clone()).or_default();
                fallos.retain(|f| ahora - f < 600);
                if fallos.len() >= 5 {
                    return Ok(Respuesta::error(
                        429, "Demasiados intentos. Espera unos minutos y vuelve a probar."));
                }
            }
            let contrasena = body.get("contrasena").and_then(|v| v.as_str()).unwrap_or("");
            match self.autenticar(&db, nombre_usuario, contrasena) {
                Some(usuario) => {
                    self.intentos_login.lock().unwrap().remove(&clave);
                    return Ok(self.sesion_nueva(&db, usuario, pet, "Sesión iniciada."));
                }
                None => {
                    self.intentos_login.lock().unwrap().entry(clave).or_default().push(ahora);
                    return Ok(Respuesta::error(401, "Usuario o contraseña incorrectos."));
                }
            }
        }
        if ruta == "/api/logout" {
            if metodo != "POST" {
                return Ok(self.metodo_no_permitido(&["POST"]));
            }
            let _ = self.cuerpo_json(pet, MAX_BODY)?;
            if let Some(token) = self.token_cookie(pet) {
                let _ = db.execute(
                    "DELETE FROM sessions WHERE token_hash=?",
                    params![hash_token(&token)],
                );
            }
            return Ok(Respuesta::json(200, json!({"ok": true})).con_cabecera(
                "Set-Cookie",
                format!("{COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"),
            ));
        }

        if !ruta.starts_with("/api/") {
            return Ok(Respuesta::error(404, "No encontrado."));
        }
        let Some(usuario) = self.usuario_de_sesion(&db, self.token_cookie(pet).as_deref()) else {
            return Ok(Respuesta::error(401, "Inicia sesión para entrar en CasaPanel."));
        };
        let yo = usuario["id"].as_i64().unwrap_or(0);
        let es_admin = usuario["rol"].as_str() == Some("admin");

        if let Some(r) = self.rutas_secciones(pet, ruta, &db, yo, es_admin)? {
            return Ok(r);
        }
        if let Some(r) = self.rutas_cuentas(pet, ruta, &db, &usuario, yo, es_admin)? {
            return Ok(r);
        }
        if let Some(r) = self.rutas_recursos(pet, ruta, &db, yo, es_admin)? {
            return Ok(r);
        }
        Ok(Respuesta::error(404, "Ruta de API no encontrada."))
    }


    // -- secciones personalizables (panel de administrador) ------------------
    fn seccion_json(&self, db: &Connection, id: i64) -> Resultado<Value> {
        self.fila_json(db, "sections", id)
    }
    fn listar_secciones(&self, db: &Connection) -> Vec<Value> {
        self.listar(db, "sections", "orden ASC, id ASC")
    }

    fn rutas_secciones(
        &self,
        pet: &Peticion,
        ruta: &str,
        db: &Connection,
        yo: i64,
        es_admin: bool,
    ) -> Resultado<Option<Respuesta>> {
        let metodo = pet.metodo.as_str();
        if ruta == "/api/secciones" {
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(
                    200, json!({"ok": true, "items": self.listar_secciones(db)})),
                "POST" => {
                    if !es_admin {
                        Respuesta::error(403, "Solo la persona administradora puede hacer eso.")
                    } else {
                        let body = self.cuerpo_json(pet, MAX_BODY)?;
                        solo_campos(&body, &["nombre", "icono", "color", "plantilla"])?;
                        let nombre = texto(&body, "nombre", 40, true)?;
                        let icono = texto(&body, "icono", 8, false)?;
                        let icono = if icono.is_empty() { "🏠".to_string() } else { icono };
                        let color = match body.get("color").and_then(|v| v.as_str()) {
                            Some(c) if !c.is_empty() => validar_color(c)?,
                            _ => "#6366f1".to_string(),
                        };
                        let plantilla = body.get("plantilla").and_then(|v| v.as_str())
                            .unwrap_or("lista").to_string();
                        if !["lista", "notas", "recordatorios", "contactos"]
                            .contains(&plantilla.as_str())
                        {
                            return Err(ErrorApi::mal(
                                "Elige cómo funciona: lista, notas, recordatorios o contactos."));
                        }
                        let slug = slug_unico(db, &nombre);
                        let orden: i64 = db
                            .query_row("SELECT COALESCE(MAX(orden),0)+1 FROM sections", [], |r| r.get(0))
                            .unwrap_or(99);
                        db.execute(
                            "INSERT INTO sections(slug, nombre, icono, color, plantilla, orden, creado_por)
                             VALUES(?,?,?,?,?,?,?)",
                            params![slug, nombre, icono, color, plantilla, orden, yo],
                        )
                        .map_err(|_| ErrorApi::mal("No se ha podido crear la sección."))?;
                        let seccion = self.seccion_json(db, db.last_insert_rowid())?;
                        self.registrar_actividad(db, yo, "seccion", "familia",
                            &format!("creó la sección «{}»", seccion["nombre"].as_str().unwrap_or("")));
                        Respuesta::json(201, json!({"ok": true, "item": seccion}))
                    }
                }
                _ => self.metodo_no_permitido(&["GET", "POST"]),
            }));
        }
        let resto = ruta.trim_start_matches("/api/secciones/");
        if !ruta.starts_with("/api/secciones/") || resto.is_empty() {
            return Ok(None);
        }
        let partes: Vec<&str> = resto.split('/').collect();
        // /api/secciones/{slug}/items[/{id}[/toggle|/hecho]]
        if partes.len() >= 2 && partes[1] == "items" {
            let seccion_id: Option<i64> = db
                .query_row("SELECT id FROM sections WHERE slug=?", params![partes[0]], |r| r.get(0))
                .optional().ok().flatten();
            let Some(seccion_id) = seccion_id else {
                return Ok(Some(Respuesta::error(404, "Esa sección no existe.")));
            };
            let seccion = self.seccion_json(db, seccion_id)?;
            if partes.len() == 2 {
                return Ok(Some(match metodo {
                    "GET" => {
                        let mut stmt = db.prepare(
                            "SELECT id FROM generic_items WHERE section_id=? ORDER BY hecho ASC, id ASC")
                            .unwrap();
                        let ids: Vec<i64> = stmt.query_map(params![seccion_id], |r| r.get(0))
                            .map(|f| f.filter_map(|x| x.ok()).collect()).unwrap_or_default();
                        let items: Vec<Value> = ids.iter()
                            .filter_map(|id| self.item_generico(db, *id).ok()).collect();
                        Respuesta::json(200, json!({"ok": true, "seccion": seccion, "items": items}))
                    }
                    "POST" => {
                        let body = self.cuerpo_json(pet, MAX_BODY)?;
                        solo_campos(&body, &["titulo", "detalle", "hora", "telefono"])?;
                        let datos = validar_item_generico(&seccion, &body, None)?;
                        db.execute(
                            "INSERT INTO generic_items(section_id, titulo, detalle, hora, telefono, creado_por)
                             VALUES(?,?,?,?,?,?)",
                            params![seccion_id, datos.0, datos.1, datos.2, datos.3, yo],
                        ).map_err(|_| ErrorApi::mal("No se ha podido guardar."))?;
                        let item = self.item_generico(db, db.last_insert_rowid())?;
                        self.registrar_actividad(db, yo, "crear", partes[0],
                            &format!("añadió «{}» a {}",
                                item["titulo"].as_str().unwrap_or(""),
                                seccion["nombre"].as_str().unwrap_or("")));
                        Respuesta::json(201, json!({"ok": true, "item": item}))
                    }
                    _ => self.metodo_no_permitido(&["GET", "POST"]),
                }));
            }
            let Ok(item_id) = partes[2].parse::<i64>() else { return Ok(None) };
            // El elemento debe ser de esta sección.
            let pertenece: bool = db.query_row(
                "SELECT COUNT(*) FROM generic_items WHERE id=? AND section_id=?",
                params![item_id, seccion_id], |r| r.get::<_, i64>(0)).unwrap_or(0) > 0;
            if !pertenece {
                return Ok(Some(Respuesta::error(404, "Elemento no encontrado.")));
            }
            if partes.len() == 4 && (partes[3] == "toggle" || partes[3] == "hecho") {
                if metodo != "POST" {
                    return Ok(Some(self.metodo_no_permitido(&["POST"])));
                }
                let body = self.cuerpo_json(pet, MAX_BODY)?;
                solo_campos(&body, &["hecho"])?;
                let actual = self.item_generico(db, item_id)?;
                let hecho = if partes[3] == "hecho" {
                    booleano(&body, "hecho", true)?
                } else {
                    !actual["hecho"].as_bool().unwrap_or(false)
                };
                let hoy = Local::now().format("%Y-%m-%d").to_string();
                db.execute(
                    "UPDATE generic_items SET hecho=?, ultimo_hecho=?, hecho_por=? WHERE id=?",
                    params![hecho as i64,
                            if hecho { Some(hoy) } else { None },
                            if hecho { Some(yo) } else { None }, item_id],
                ).ok();
                let item = self.item_generico(db, item_id)?;
                if hecho {
                    self.registrar_actividad(db, yo, "hecho", partes[0],
                        &format!("marcó hecho «{}»", item["titulo"].as_str().unwrap_or("")));
                }
                return Ok(Some(Respuesta::json(200, json!({"ok": true, "item": item}))));
            }
            if partes.len() != 3 {
                return Ok(None);
            }
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(200, json!({"ok": true, "item": self.item_generico(db, item_id)?})),
                "PATCH" | "PUT" => {
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, &["titulo", "detalle", "hora", "telefono", "hecho"])?;
                    let actual = self.item_generico(db, item_id)?;
                    let datos = validar_item_generico(&seccion, &body, Some(&actual))?;
                    let hecho = booleano(&body, "hecho", actual["hecho"].as_bool().unwrap_or(false))?;
                    db.execute(
                        "UPDATE generic_items SET titulo=?, detalle=?, hora=?, telefono=?, hecho=?,
                         hecho_por=CASE WHEN ?=1 THEN COALESCE(hecho_por, ?) ELSE NULL END WHERE id=?",
                        params![datos.0, datos.1, datos.2, datos.3, hecho as i64,
                                hecho as i64, yo, item_id],
                    ).ok();
                    Respuesta::json(200, json!({"ok": true, "item": self.item_generico(db, item_id)?}))
                }
                "DELETE" => {
                    let item = self.item_generico(db, item_id)?;
                    db.execute("DELETE FROM generic_items WHERE id=?", params![item_id]).ok();
                    Respuesta::json(200, json!({"ok": true, "item": item}))
                }
                _ => self.metodo_no_permitido(&["GET", "PATCH", "PUT", "DELETE"]),
            }));
        }
        // /api/secciones/{id} y /api/secciones/{id}/mover (solo admin)
        let Ok(seccion_id) = partes[0].parse::<i64>() else { return Ok(None) };
        if !es_admin {
            return Ok(Some(Respuesta::error(
                403, "Solo la persona administradora puede hacer eso.")));
        }
        let seccion = self.seccion_json(db, seccion_id)?;
        let es_sistema = seccion["es_sistema"].as_bool().unwrap_or(false);
        let slug = seccion["slug"].as_str().unwrap_or("").to_string();
        if partes.len() == 2 && partes[1] == "mover" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &["direccion"])?;
            let direccion = body.get("direccion").and_then(|v| v.as_i64()).unwrap_or(0);
            if direccion != -1 && direccion != 1 {
                return Err(ErrorApi::mal("La dirección debe ser -1 (subir) o 1 (bajar)."));
            }
            let orden = seccion["orden"].as_i64().unwrap_or(0);
            let vecino: Option<(i64, i64)> = db.query_row(
                if direccion < 0 {
                    "SELECT id, orden FROM sections WHERE orden < ? ORDER BY orden DESC LIMIT 1"
                } else {
                    "SELECT id, orden FROM sections WHERE orden > ? ORDER BY orden ASC LIMIT 1"
                },
                params![orden], |r| Ok((r.get(0)?, r.get(1)?)),
            ).optional().ok().flatten();
            if let Some((vecino_id, vecino_orden)) = vecino {
                db.execute("UPDATE sections SET orden=? WHERE id=?",
                           params![vecino_orden, seccion_id]).ok();
                db.execute("UPDATE sections SET orden=? WHERE id=?",
                           params![orden, vecino_id]).ok();
            }
            return Ok(Some(Respuesta::json(
                200, json!({"ok": true, "items": self.listar_secciones(db)}))));
        }
        if partes.len() != 1 {
            return Ok(None);
        }
        Ok(Some(match metodo {
            "PATCH" | "PUT" => {
                let body = self.cuerpo_json(pet, MAX_BODY)?;
                solo_campos(&body, &["nombre", "icono", "color", "visible"])?;
                let nombre = match body.get("nombre") {
                    Some(_) => texto(&body, "nombre", 40, true)?,
                    None => seccion["nombre"].as_str().unwrap_or("").to_string(),
                };
                let icono = match body.get("icono") {
                    Some(_) => texto(&body, "icono", 8, true)?,
                    None => seccion["icono"].as_str().unwrap_or("🏠").to_string(),
                };
                let color = match body.get("color").and_then(|v| v.as_str()) {
                    Some(c) => validar_color(c)?,
                    None => seccion["color"].as_str().unwrap_or("#6366f1").to_string(),
                };
                let visible = booleano(&body, "visible",
                    seccion["visible"].as_bool().unwrap_or(true))?;
                if !visible && ["inicio", "ayuda"].contains(&slug.as_str()) {
                    Respuesta::error(400, "Inicio y Ayuda no se pueden ocultar.")
                } else {
                    db.execute(
                        "UPDATE sections SET nombre=?, icono=?, color=?, visible=? WHERE id=?",
                        params![nombre, icono, color, visible as i64, seccion_id],
                    ).ok();
                    Respuesta::json(200, json!({"ok": true, "item": self.seccion_json(db, seccion_id)?}))
                }
            }
            "DELETE" => {
                if es_sistema {
                    Respuesta::error(400, "Las secciones de serie no se borran; puedes ocultarlas.")
                } else {
                    db.execute("DELETE FROM sections WHERE id=?", params![seccion_id]).ok();
                    Respuesta::json(200, json!({"ok": true, "item": seccion}))
                }
            }
            _ => self.metodo_no_permitido(&["PATCH", "DELETE"]),
        }))
    }

    fn item_generico(&self, db: &Connection, id: i64) -> Resultado<Value> {
        let mut item = self.fila_json(db, "generic_items", id)?;
        let hoy = Local::now().format("%Y-%m-%d").to_string();
        let hecho_hoy = item.get("ultimo_hecho").and_then(|v| v.as_str()) == Some(hoy.as_str());
        item["hecho_hoy"] = json!(hecho_hoy);
        Ok(item)
    }

    fn rutas_cuentas(
        &self,
        pet: &Peticion,
        ruta: &str,
        db: &Connection,
        usuario: &Value,
        yo: i64,
        es_admin: bool,
    ) -> Resultado<Option<Respuesta>> {
        let metodo = pet.metodo.as_str();
        let prohibido = || {
            Respuesta::error(403, "Solo la persona administradora puede hacer eso.")
        };
        if ruta == "/api/yo" {
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(200, json!({"ok": true, "usuario": usuario})),
                "PATCH" | "PUT" => {
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, &["nombre", "color"])?;
                    let nombre = match body.get("nombre") {
                        Some(_) => validar_nombre(&texto(&body, "nombre", 60, true)?)?,
                        None => usuario["nombre"].as_str().unwrap_or("").to_string(),
                    };
                    let color = match body.get("color").and_then(|v| v.as_str()) {
                        Some(c) => validar_color(c)?,
                        None => usuario["color"].as_str().unwrap_or(COLORES[0]).to_string(),
                    };
                    db.execute("UPDATE users SET nombre=?, color=? WHERE id=?",
                               params![nombre, color, yo]).ok();
                    Respuesta::json(200, json!({"ok": true, "usuario": self.usuario_publico(db, yo)?}))
                }
                _ => self.metodo_no_permitido(&["GET", "PATCH"]),
            }));
        }
        if ruta == "/api/yo/contrasena" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &["actual", "nueva"])?;
            let actual = body.get("actual").and_then(|v| v.as_str()).unwrap_or("");
            if self.autenticar(db, usuario["usuario"].as_str().unwrap_or(""), actual).is_none() {
                return Ok(Some(Respuesta::error(401, "La contraseña actual no es correcta.")));
            }
            let nueva = body.get("nueva").and_then(|v| v.as_str()).unwrap_or("");
            validar_contrasena(nueva)?;
            db.execute("UPDATE users SET contrasena_hash=? WHERE id=?",
                       params![hash_contrasena(nueva), yo]).ok();
            // Se cierran las demás sesiones; esta sigue con una nueva.
            db.execute("DELETE FROM sessions WHERE user_id=?", params![yo]).ok();
            let token = self.crear_sesion(db, yo);
            return Ok(Some(
                Respuesta::json(200, json!({"ok": true, "mensaje": "Contraseña cambiada."}))
                    .con_cabecera("Set-Cookie", self.cookie_sesion(&token, pet.es_https)),
            ));
        }
        if ruta == "/api/yo/foto" {
            return Ok(Some(match metodo {
                "POST" => {
                    let body = self.cuerpo_json(pet, MAX_FOTO_BODY)?;
                    solo_campos(&body, &["foto"])?;
                    let (datos, tipo) = decodificar_foto(body.get("foto").unwrap_or(&Value::Null))?;
                    db.execute("UPDATE users SET foto=?, foto_tipo=? WHERE id=?",
                               params![datos, tipo, yo]).ok();
                    Respuesta::json(200, json!({"ok": true, "usuario": self.usuario_publico(db, yo)?}))
                }
                "DELETE" => {
                    db.execute("UPDATE users SET foto=NULL, foto_tipo=NULL WHERE id=?",
                               params![yo]).ok();
                    Respuesta::json(200, json!({"ok": true, "usuario": self.usuario_publico(db, yo)?}))
                }
                _ => self.metodo_no_permitido(&["POST", "DELETE"]),
            }));
        }
        if ruta == "/api/actividad" {
            if metodo != "GET" {
                return Ok(Some(self.metodo_no_permitido(&["GET"])));
            }
            return Ok(Some(Respuesta::json(
                200, json!({"ok": true, "items": self.actividad(db)}))));
        }
        if ruta == "/api/usuarios" {
            return Ok(Some(match metodo {
                "GET" => {
                    let mut stmt = db.prepare("SELECT id FROM users ORDER BY id ASC").unwrap();
                    let ids: Vec<i64> = stmt
                        .query_map([], |r| r.get(0))
                        .map(|f| f.filter_map(|x| x.ok()).collect())
                        .unwrap_or_default();
                    let items: Vec<Value> = ids
                        .iter()
                        .filter_map(|id| self.usuario_publico(db, *id).ok())
                        .collect();
                    Respuesta::json(200, json!({"ok": true, "items": items}))
                }
                "POST" => {
                    if !es_admin {
                        prohibido()
                    } else {
                        let body = self.cuerpo_json(pet, MAX_BODY)?;
                        solo_campos(&body, &["nombre", "usuario", "contrasena", "rol", "color"])?;
                        let nuevo = self.crear_usuario(
                            db,
                            &texto(&body, "nombre", 60, true)?,
                            &texto(&body, "usuario", 30, true)?,
                            body.get("contrasena").and_then(|v| v.as_str()).unwrap_or(""),
                            body.get("rol").and_then(|v| v.as_str()).unwrap_or("familia"),
                            body.get("color").and_then(|v| v.as_str()),
                        )?;
                        self.registrar_actividad(
                            db, yo, "cuenta", "familia",
                            &format!("creó la cuenta de {}", nuevo["nombre"].as_str().unwrap_or("")),
                        );
                        Respuesta::json(201, json!({"ok": true, "usuario": nuevo}))
                    }
                }
                _ => self.metodo_no_permitido(&["GET", "POST"]),
            }));
        }
        // /api/usuarios/{id}[/foto|/contrasena]
        let partes: Vec<&str> = ruta.trim_start_matches("/api/usuarios/").split('/').collect();
        if ruta.starts_with("/api/usuarios/") && !partes.is_empty() {
            if let Ok(user_id) = partes[0].parse::<i64>() {
                let accion = partes.get(1).copied();
                if accion == Some("foto") && partes.len() == 2 {
                    if metodo != "GET" && metodo != "HEAD" {
                        return Ok(Some(self.metodo_no_permitido(&["GET"])));
                    }
                    let foto: Option<(Option<Vec<u8>>, Option<String>)> = db
                        .query_row("SELECT foto, foto_tipo FROM users WHERE id=?",
                                   params![user_id], |r| Ok((r.get(0)?, r.get(1)?)))
                        .optional()
                        .ok()
                        .flatten();
                    return Ok(Some(match foto {
                        None => Respuesta::error(404, "Elemento no encontrado."),
                        Some((None, _)) => Respuesta::error(404, "Esa persona no tiene foto."),
                        Some((Some(datos), tipo)) => Respuesta {
                            status: 200,
                            tipo: tipo.unwrap_or_else(|| "image/jpeg".into()),
                            cuerpo: datos,
                            cabeceras: vec![("Cache-Control".into(), "private, max-age=3600".into())],
                        },
                    }));
                }
                if accion == Some("contrasena") && partes.len() == 2 {
                    if metodo != "POST" {
                        return Ok(Some(self.metodo_no_permitido(&["POST"])));
                    }
                    if !es_admin {
                        return Ok(Some(prohibido()));
                    }
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, &["nueva"])?;
                    self.usuario_publico(db, user_id)?;
                    let nueva = body.get("nueva").and_then(|v| v.as_str()).unwrap_or("");
                    validar_contrasena(nueva)?;
                    db.execute("UPDATE users SET contrasena_hash=? WHERE id=?",
                               params![hash_contrasena(nueva), user_id]).ok();
                    db.execute("DELETE FROM sessions WHERE user_id=?", params![user_id]).ok();
                    return Ok(Some(Respuesta::json(
                        200, json!({"ok": true, "mensaje": "Contraseña restablecida."}))));
                }
                if partes.len() == 1 {
                    return Ok(Some(match metodo {
                        "GET" => Respuesta::json(
                            200, json!({"ok": true, "usuario": self.usuario_publico(db, user_id)?})),
                        "PATCH" | "PUT" => {
                            if user_id != yo && !es_admin {
                                prohibido()
                            } else {
                                let body = self.cuerpo_json(pet, MAX_BODY)?;
                                solo_campos(&body, &["nombre", "color", "rol"])?;
                                let actual = self.usuario_publico(db, user_id)?;
                                let nombre = match body.get("nombre") {
                                    Some(_) => validar_nombre(&texto(&body, "nombre", 60, true)?)?,
                                    None => actual["nombre"].as_str().unwrap_or("").to_string(),
                                };
                                let color = match body.get("color").and_then(|v| v.as_str()) {
                                    Some(c) => validar_color(c)?,
                                    None => actual["color"].as_str().unwrap_or(COLORES[0]).to_string(),
                                };
                                let rol = body.get("rol").and_then(|v| v.as_str())
                                    .unwrap_or_else(|| actual["rol"].as_str().unwrap_or("familia"))
                                    .to_string();
                                if rol != "admin" && rol != "familia" {
                                    return Err(ErrorApi::mal("El rol debe ser «admin» o «familia»."));
                                }
                                if rol != actual["rol"].as_str().unwrap_or("") {
                                    if !es_admin {
                                        return Err(ErrorApi::mal(
                                            "Solo la persona administradora puede cambiar roles."));
                                    }
                                    if actual["rol"].as_str() == Some("admin")
                                        && self.contar_admins(db) <= 1
                                    {
                                        return Err(ErrorApi::mal(
                                            "Tiene que quedar al menos una persona administradora."));
                                    }
                                }
                                db.execute("UPDATE users SET nombre=?, color=?, rol=? WHERE id=?",
                                           params![nombre, color, rol, user_id]).ok();
                                Respuesta::json(200, json!({
                                    "ok": true, "usuario": self.usuario_publico(db, user_id)?}))
                            }
                        }
                        "DELETE" => {
                            if !es_admin {
                                prohibido()
                            } else if user_id == yo {
                                Respuesta::error(400, "No puedes borrar tu propia cuenta.")
                            } else {
                                let victima = self.usuario_publico(db, user_id)?;
                                if victima["rol"].as_str() == Some("admin")
                                    && self.contar_admins(db) <= 1
                                {
                                    Respuesta::error(
                                        400, "Tiene que quedar al menos una persona administradora.")
                                } else {
                                    for tabla in ["shopping_items", "tasks", "reminders", "notes", "contacts"] {
                                        let _ = db.execute(
                                            &format!("UPDATE {tabla} SET creado_por=NULL WHERE creado_por=?"),
                                            params![user_id]);
                                        let _ = db.execute(
                                            &format!("UPDATE {tabla} SET hecho_por=NULL WHERE hecho_por=?"),
                                            params![user_id]);
                                    }
                                    let _ = db.execute(
                                        "UPDATE activity SET usuario_id=NULL WHERE usuario_id=?",
                                        params![user_id]);
                                    let _ = db.execute("DELETE FROM users WHERE id=?", params![user_id]);
                                    self.registrar_actividad(
                                        db, yo, "cuenta", "familia",
                                        &format!("borró la cuenta de {}",
                                                 victima["nombre"].as_str().unwrap_or("")));
                                    Respuesta::json(200, json!({"ok": true, "usuario": victima}))
                                }
                            }
                        }
                        _ => self.metodo_no_permitido(&["GET", "PATCH", "DELETE"]),
                    }));
                }
            }
        }
        Ok(None)
    }

    fn rutas_recursos(
        &self,
        pet: &Peticion,
        ruta: &str,
        db: &Connection,
        yo: i64,
        es_admin: bool,
    ) -> Resultado<Option<Respuesta>> {
        let metodo = pet.metodo.as_str();
        if ruta == "/api/export" {
            if metodo != "GET" {
                return Ok(Some(self.metodo_no_permitido(&["GET"])));
            }
            if !es_admin {
                return Ok(Some(Respuesta::error(
                    403, "Solo la persona administradora puede hacer eso.")));
            }
            return Ok(Some(
                Respuesta::json(200, json!({"ok": true, "datos": self.exportar(db)}))
                    .con_cabecera(
                        "Content-Disposition",
                        "attachment; filename=\"casapanel-copia.json\"".into(),
                    ),
            ));
        }
        if ruta == "/api/import" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            if !es_admin {
                return Ok(Some(Respuesta::error(
                    403, "Solo la persona administradora puede hacer eso.")));
            }
            let body = self.cuerpo_json(pet, MAX_IMPORT)?;
            solo_campos(&body, &["datos"])?;
            let conteo = self.importar(db, body.get("datos").unwrap_or(&Value::Null), yo)?;
            return Ok(Some(Respuesta::json(200, json!({"ok": true, "importado": conteo}))));
        }
        if ruta == "/api/reminders/upcoming" {
            if metodo != "GET" {
                return Ok(Some(self.metodo_no_permitido(&["GET"])));
            }
            let lista = self.listar(db, "reminders", recurso("reminders").unwrap().orden);
            return Ok(Some(Respuesta::json(200, json!({"ok": true, "proximos": proximos(&lista)}))));
        }

        // /api/{recurso}[/{id}[/toggle|/hecho]] y /api/shopping/comprados
        let resto = ruta.trim_start_matches("/api/");
        let partes: Vec<&str> = resto.split('/').collect();
        let Some(rec) = recurso(partes[0]) else {
            return Ok(None);
        };
        if partes.len() == 1 {
            return Ok(Some(match metodo {
                "GET" => {
                    let items = self.listar(db, rec.tabla, rec.orden);
                    let mut respuesta = json!({"ok": true, "items": items});
                    if rec.ruta == "reminders" {
                        respuesta["proximos"] = json!(proximos(&items));
                    }
                    Respuesta::json(200, respuesta)
                }
                "POST" => {
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, rec.campos)?;
                    let datos = self.validar_recurso(rec.ruta, &body, None)?;
                    let item = self.crear_recurso(db, rec, &datos, yo)?;
                    self.registrar_actividad(
                        db, yo, "crear", rec.ruta, &texto_actividad("crear", rec.ruta, &item));
                    Respuesta::json(201, json!({"ok": true, "item": item}))
                }
                "DELETE" if rec.ruta == "shopping" => {
                    Ok::<Respuesta, ErrorApi>(self.borrar_comprados(db, yo))?
                }
                _ => self.metodo_no_permitido(
                    if rec.ruta == "shopping" { &["GET", "POST", "DELETE"] } else { &["GET", "POST"] }),
            }));
        }
        if partes.len() == 2 && partes[1] == "comprados" && rec.ruta == "shopping" {
            if metodo != "DELETE" {
                return Ok(Some(self.metodo_no_permitido(&["DELETE"])));
            }
            return Ok(Some(self.borrar_comprados(db, yo)));
        }
        let Ok(id) = partes[1].parse::<i64>() else {
            return Ok(None);
        };
        if partes.len() == 3 && partes[2] == "toggle" {
            if rec.ruta == "notes" || rec.ruta == "contacts" {
                return Ok(None);
            }
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &[])?;
            let actual = self.fila_json(db, rec.tabla, id)?;
            let mut cambios = Map::new();
            match rec.ruta {
                "shopping" => {
                    let nuevo = !actual["comprado"].as_bool().unwrap_or(false);
                    if nuevo {
                        db.execute("UPDATE shopping_items SET hecho_por=NULL WHERE id=?",
                                   params![id]).ok();
                    }
                    cambios.insert("comprado".into(), json!(nuevo));
                }
                "tasks" => {
                    let nuevo = !actual["completada"].as_bool().unwrap_or(false);
                    if nuevo {
                        db.execute("UPDATE tasks SET hecho_por=NULL WHERE id=?", params![id]).ok();
                    }
                    cambios.insert("completada".into(), json!(nuevo));
                }
                "reminders" => {
                    cambios.insert("activo".into(),
                                   json!(!actual["activo"].as_bool().unwrap_or(true)));
                }
                _ => {}
            }
            let datos = self.validar_recurso(rec.ruta, &cambios, Some(&actual))?;
            let item = self.actualizar_recurso(db, rec, id, &datos, yo)?;
            let hecho = item.get("comprado").and_then(|v| v.as_bool()).unwrap_or(false)
                || item.get("completada").and_then(|v| v.as_bool()).unwrap_or(false);
            if hecho && (rec.ruta == "shopping" || rec.ruta == "tasks") {
                self.registrar_actividad(
                    db, yo, "hecho", rec.ruta, &texto_actividad("hecho", rec.ruta, &item));
            }
            return Ok(Some(Respuesta::json(200, json!({"ok": true, "item": item}))));
        }
        if partes.len() == 3 && partes[2] == "hecho" {
            if rec.ruta != "reminders" {
                return Ok(None);
            }
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &["hecho"])?;
            let hecho = booleano(&body, "hecho", true)?;
            self.fila_json(db, rec.tabla, id)?;
            let hoy = Local::now().format("%Y-%m-%d").to_string();
            db.execute(
                "UPDATE reminders SET ultimo_hecho=?, hecho_por=? WHERE id=?",
                params![if hecho { Some(hoy) } else { None },
                        if hecho { Some(yo) } else { None }, id],
            )
            .ok();
            let item = self.fila_json(db, rec.tabla, id)?;
            if hecho {
                self.registrar_actividad(
                    db, yo, "hecho", "reminders", &texto_actividad("hecho", "reminders", &item));
            }
            let lista = self.listar(db, "reminders", recurso("reminders").unwrap().orden);
            return Ok(Some(Respuesta::json(
                200, json!({"ok": true, "item": item, "proximos": proximos(&lista)}))));
        }
        if partes.len() != 2 {
            return Ok(None);
        }
        Ok(Some(match metodo {
            "GET" => Respuesta::json(200, json!({"ok": true, "item": self.fila_json(db, rec.tabla, id)?})),
            "PATCH" | "PUT" => {
                let body = self.cuerpo_json(pet, MAX_BODY)?;
                solo_campos(&body, rec.campos)?;
                if body.is_empty() {
                    return Err(ErrorApi::mal("No has enviado ningún cambio."));
                }
                let actual = self.fila_json(db, rec.tabla, id)?;
                let datos = self.validar_recurso(rec.ruta, &body, Some(&actual))?;
                let item = self.actualizar_recurso(db, rec, id, &datos, yo)?;
                Respuesta::json(200, json!({"ok": true, "item": item}))
            }
            "DELETE" => {
                let item = self.fila_json(db, rec.tabla, id)?;
                db.execute(&format!("DELETE FROM {} WHERE id=?", rec.tabla), params![id]).ok();
                self.registrar_actividad(
                    db, yo, "borrar", rec.ruta, &texto_actividad("borrar", rec.ruta, &item));
                Respuesta::json(200, json!({"ok": true, "item": item}))
            }
            _ => self.metodo_no_permitido(&["GET", "PATCH", "PUT", "DELETE"]),
        }))
    }

    fn borrar_comprados(&self, db: &Connection, _yo: i64) -> Respuesta {
        let comprados: Vec<Value> = self
            .listar(db, "shopping_items", recurso("shopping").unwrap().orden)
            .into_iter()
            .filter(|i| i["comprado"].as_bool().unwrap_or(false))
            .collect();
        db.execute("DELETE FROM shopping_items WHERE comprado=1", []).ok();
        Respuesta::json(200, json!({
            "ok": true, "borrados": comprados.len(), "items": comprados
        }))
    }

    fn servir_estatico(&self, nombre: &str) -> Respuesta {
        // Solo archivos conocidos dentro de static/, sin traversal.
        let seguro = Path::new(nombre)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        let ruta = self.config.static_dir.join(&seguro);
        let Ok(datos) = std::fs::read(&ruta) else {
            return Respuesta::error(404, "No encontrado.");
        };
        let tipo = match ruta.extension().and_then(|e| e.to_str()).unwrap_or("") {
            "html" => "text/html; charset=utf-8",
            "css" => "text/css; charset=utf-8",
            "js" => "text/javascript; charset=utf-8",
            "svg" => "image/svg+xml",
            "png" => "image/png",
            "webmanifest" => "application/manifest+json; charset=utf-8",
            _ => "application/octet-stream",
        };
        let mut respuesta = Respuesta {
            status: 200,
            tipo: tipo.into(),
            cuerpo: datos,
            cabeceras: vec![],
        };
        if seguro == "sw.js" {
            respuesta = respuesta
                .con_cabecera("Cache-Control", "no-cache".into())
                .con_cabecera("Service-Worker-Allowed", "/".into());
        } else if seguro.ends_with(".png") || seguro.ends_with(".svg") || seguro.ends_with(".webmanifest") {
            respuesta = respuesta.con_cabecera("Cache-Control", "public, max-age=86400".into());
        } else {
            respuesta = respuesta.con_cabecera("Cache-Control", "no-cache".into());
        }
        respuesta
    }
}

// ---------------------------------------------------------------------------
// Servidor HTTP (tiny_http, un hilo por petición)
// ---------------------------------------------------------------------------
const CABECERAS_SEGURIDAD: [(&str, &str); 5] = [
    ("X-Content-Type-Options", "nosniff"),
    ("X-Frame-Options", "DENY"),
    ("Referrer-Policy", "no-referrer"),
    ("Permissions-Policy", "camera=(), microphone=(), geolocation=()"),
    (
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' 'unsafe-inline'; \
         style-src 'self' 'unsafe-inline'; img-src 'self' data:; \
         connect-src 'self'; manifest-src 'self'; worker-src 'self'; \
         base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    ),
];

fn main() {
    // Healthcheck de Docker sin necesidad de curl en la imagen final.
    if std::env::args().any(|a| a == "--salud") {
        let puerto = std::env::var("CASAPANEL_PORT").unwrap_or_else(|_| "8080".into());
        use std::io::{Read as _, Write as _};
        let ok = std::net::TcpStream::connect(("127.0.0.1", puerto.parse().unwrap_or(8080)))
            .and_then(|mut s| {
                s.write_all(b"GET /api/health HTTP/1.0\r\n\r\n")?;
                let mut respuesta = String::new();
                s.read_to_string(&mut respuesta)?;
                Ok(respuesta.contains("200"))
            })
            .unwrap_or(false);
        std::process::exit(if ok { 0 } else { 1 });
    }
    let config = Config::desde_env();
    let direccion = format!("{}:{}", config.host, config.port);
    let app = Arc::new(App::nueva(config));
    if app.config.pin_obsoleto {
        println!("AVISO: CASAPANEL_PIN ya no se usa (0.4.0): el acceso es con usuario y contraseña por persona.");
    }
    {
        let db = app.db.lock().unwrap();
        if !app.hay_usuarios(&db) {
            println!("Primera vez: abre CasaPanel y crea la cuenta administradora.");
        }
    }
    let servidor = tiny_http::Server::http(&direccion)
        .unwrap_or_else(|_| panic!("no se pudo escuchar en {direccion}"));
    let servidor = Arc::new(servidor);
    println!("CasaPanel Homelab v{VERSION} (Rust) en http://{direccion}");
    for mut peticion in servidor.incoming_requests() {
        let app = Arc::clone(&app);
        std::thread::spawn(move || {
            let cabeceras: Vec<(String, String)> = peticion
                .headers()
                .iter()
                .map(|h| (h.field.as_str().to_ascii_lowercase().to_string(), h.value.as_str().to_string()))
                .collect();
            let cabecera = |nombre: &str| {
                cabeceras.iter().find(|(k, _)| k == nombre).map(|(_, v)| v.clone())
            };
            let mut cuerpo = Vec::new();
            // Tope duro de lectura: lo más grande legítimo es importar (1 MB).
            let _ = peticion
                .as_reader()
                .take((MAX_IMPORT + 1) as u64)
                .read_to_end(&mut cuerpo);
            let ruta = peticion
                .url()
                .split('?')
                .next()
                .unwrap_or("/")
                .to_string();
            let pet = Peticion {
                metodo: peticion.method().as_str().to_string(),
                ruta: ruta.clone(),
                cuerpo,
                cookie: cabecera("cookie"),
                tipo_contenido: cabecera("content-type"),
                es_https: cabecera("x-forwarded-proto")
                    .map(|v| v.split(',').next().unwrap_or("").trim() == "https")
                    .unwrap_or(false),
                ip: peticion
                    .remote_addr()
                    .map(|a| a.ip().to_string())
                    .unwrap_or_default(),
            };
            let respuesta = app.manejar(&pet);
            println!("[casapanel] {} {} -> {}", pet.metodo, ruta, respuesta.status);
            let es_head = pet.metodo == "HEAD";
            let mut salida = tiny_http::Response::from_data(if es_head {
                Vec::new()
            } else {
                respuesta.cuerpo
            })
            .with_status_code(respuesta.status)
            .with_header(
                tiny_http::Header::from_bytes(&b"Content-Type"[..], respuesta.tipo.as_bytes())
                    .unwrap(),
            );
            for (clave, valor) in CABECERAS_SEGURIDAD {
                salida.add_header(
                    tiny_http::Header::from_bytes(clave.as_bytes(), valor.as_bytes()).unwrap(),
                );
            }
            for (clave, valor) in &respuesta.cabeceras {
                if let Ok(h) = tiny_http::Header::from_bytes(clave.as_bytes(), valor.as_bytes()) {
                    salida.add_header(h);
                }
            }
            let _ = peticion.respond(salida);
        });
    }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
#[cfg(test)]
mod tests {
    use super::*;

    fn app_temporal(nombre: &str) -> (App, PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "casapanel-test-{nombre}-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let config = Config {
            host: "127.0.0.1".into(),
            port: 0,
            db_path: dir.join("test.db"),
            static_dir: PathBuf::from("static"),
            actualizaciones_dir: dir.join("actualizaciones"),
            seed_demo: false,
            pin_obsoleto: false,
        };
        (App::nueva(config), dir)
    }

    fn pet(metodo: &str, ruta: &str, cuerpo: Value, cookie: Option<String>) -> Peticion {
        Peticion {
            metodo: metodo.into(),
            ruta: ruta.into(),
            cuerpo: if cuerpo.is_null() {
                Vec::new()
            } else {
                cuerpo.to_string().into_bytes()
            },
            cookie,
            tipo_contenido: Some("application/json".into()),
            es_https: false,
            ip: "127.0.0.1".into(),
        }
    }
    fn json_de(r: &Respuesta) -> Value {
        serde_json::from_slice(&r.cuerpo).unwrap()
    }
    fn cookie_de(r: &Respuesta) -> String {
        r.cabeceras
            .iter()
            .find(|(k, _)| k == "Set-Cookie")
            .map(|(_, v)| v.split(';').next().unwrap().to_string())
            .expect("cookie de sesión")
    }
    fn crear_admin(app: &App) -> String {
        let r = app.manejar(&pet(
            "POST",
            "/api/auth/registro",
            json!({"nombre": "Arturo", "usuario": "arturo", "contrasena": "secreta1"}),
            None,
        ));
        assert_eq!(r.status, 200, "{}", String::from_utf8_lossy(&r.cuerpo));
        cookie_de(&r)
    }

    #[test]
    fn pbkdf2_vectores_conocidos() {
        // Vectores PBKDF2-HMAC-SHA256 publicados (password/salt).
        let uno = pbkdf2(b"password", b"salt", 1, 32);
        assert_eq!(
            uno.iter().map(|b| format!("{b:02x}")).collect::<String>(),
            "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b"
        );
        let dos = pbkdf2(b"password", b"salt", 2, 32);
        assert_eq!(
            dos.iter().map(|b| format!("{b:02x}")).collect::<String>(),
            "ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43"
        );
        let hash = hash_contrasena("mi-contraseña");
        assert!(verificar_contrasena("mi-contraseña", &hash));
        assert!(!verificar_contrasena("otra", &hash));
    }

    #[test]
    fn flujo_cuentas_atribucion_y_actividad() {
        let (app, _dir) = app_temporal("flujo");
        // Sin sesión no se ve nada.
        assert_eq!(app.manejar(&pet("GET", "/api/shopping", Value::Null, None)).status, 401);
        let cookie = crear_admin(&app);
        // El registro se cierra tras la primera cuenta.
        assert_eq!(
            app.manejar(&pet("POST", "/api/auth/registro",
                json!({"nombre": "X", "usuario": "xxx", "contrasena": "secreta1"}), None))
                .status,
            403
        );
        // Login mal no revela si el usuario existe.
        for usuario in ["arturo", "noexiste"] {
            let r = app.manejar(&pet("POST", "/api/login",
                json!({"usuario": usuario, "contrasena": "malmal"}), None));
            assert_eq!(r.status, 401);
            assert_eq!(json_de(&r)["error"], "Usuario o contraseña incorrectos.");
        }
        // Crear tarea: queda atribuida a Arturo y sale en actividad.
        let r = app.manejar(&pet("POST", "/api/tasks",
            json!({"titulo": "Regar las plantas"}), Some(cookie.clone())));
        assert_eq!(r.status, 201);
        let item = json_de(&r)["item"].clone();
        assert_eq!(item["creado_por_nombre"], "Arturo");
        let r = app.manejar(&pet("GET", "/api/actividad", Value::Null, Some(cookie.clone())));
        assert!(json_de(&r)["items"][0]["texto"].as_str().unwrap().contains("Regar"));
        // Admin crea la cuenta de Mamá; Mamá entra y compra algo.
        let r = app.manejar(&pet("POST", "/api/usuarios",
            json!({"nombre": "Mamá", "usuario": "mama", "contrasena": "mama1234"}),
            Some(cookie.clone())));
        assert_eq!(r.status, 201);
        let r = app.manejar(&pet("POST", "/api/login",
            json!({"usuario": "mama", "contrasena": "mama1234"}), None));
        let cookie_mama = cookie_de(&r);
        let r = app.manejar(&pet("POST", "/api/shopping",
            json!({"nombre": "Leche"}), Some(cookie_mama.clone())));
        assert_eq!(json_de(&r)["item"]["creado_por_nombre"], "Mamá");
        // Mamá no puede crear cuentas ni exportar (solo admin).
        assert_eq!(app.manejar(&pet("POST", "/api/usuarios",
            json!({"nombre": "X", "usuario": "xxx", "contrasena": "secreta1"}),
            Some(cookie_mama.clone()))).status, 403);
        assert_eq!(app.manejar(&pet("GET", "/api/export", Value::Null,
            Some(cookie_mama))).status, 403);
        // Validación estricta.
        assert_eq!(app.manejar(&pet("POST", "/api/shopping",
            json!({"nombre": 123}), Some(cookie.clone()))).status, 400);
        assert_eq!(app.manejar(&pet("POST", "/api/shopping",
            json!({"nombre": "Pan", "campo_raro": 1}), Some(cookie))).status, 400);
    }

    #[test]
    fn sesion_sobrevive_a_reinicio() {
        let (app, dir) = app_temporal("reinicio");
        let cookie = crear_admin(&app);
        drop(app);
        // «Reiniciar» el servidor: instancia nueva con la misma BD.
        let config = Config {
            host: "127.0.0.1".into(), port: 0,
            db_path: dir.join("test.db"),
            static_dir: PathBuf::from("static"),
            actualizaciones_dir: dir.join("actualizaciones"),
            seed_demo: false, pin_obsoleto: false,
        };
        let app2 = App::nueva(config);
        let r = app2.manejar(&pet("GET", "/api/auth/status", Value::Null, Some(cookie.clone())));
        assert_eq!(json_de(&r)["autenticado"], true);
        assert_eq!(json_de(&r)["usuario"]["nombre"], "Arturo");
        assert_eq!(
            app2.manejar(&pet("GET", "/api/shopping", Value::Null, Some(cookie))).status,
            200
        );
    }

    #[test]
    fn foto_y_actualizacion() {
        let (app, dir) = app_temporal("foto");
        let cookie = crear_admin(&app);
        // JPEG mínimo válido (cabecera real) en base64.
        let jpeg = b64_codificar(&[0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3]);
        let r = app.manejar(&pet("POST", "/api/yo/foto",
            json!({"foto": format!("data:image/jpeg;base64,{jpeg}")}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        assert_eq!(json_de(&r)["usuario"]["tiene_foto"], true);
        let r = app.manejar(&pet("GET", "/api/usuarios/1/foto", Value::Null, Some(cookie.clone())));
        assert_eq!(r.status, 200);
        assert_eq!(r.tipo, "image/jpeg");
        // Un falso JPEG se rechaza.
        let falso = b64_codificar(b"esto no es una foto");
        assert_eq!(app.manejar(&pet("POST", "/api/yo/foto",
            json!({"foto": format!("data:image/jpeg;base64,{falso}")}), Some(cookie))).status, 400);
        // Actualización: sin APK no hay; con APK + version.json, sí.
        let r = app.manejar(&pet("GET", "/api/actualizacion", Value::Null, None));
        assert_eq!(json_de(&r)["disponible"], false);
        let carpeta = dir.join("actualizaciones");
        std::fs::create_dir_all(&carpeta).unwrap();
        std::fs::write(carpeta.join("CasaPanel.apk"), b"PK\x03\x04falso").unwrap();
        std::fs::write(carpeta.join("version.json"),
            r#"{"versionCode": 7, "versionName": "0.4.1", "notas": "Mejoras"}"#).unwrap();
        let r = app.manejar(&pet("GET", "/api/actualizacion", Value::Null, None));
        assert_eq!(json_de(&r)["disponible"], true);
        assert_eq!(json_de(&r)["version_code"], 7);
        let r = app.manejar(&pet("GET", "/api/actualizacion/descargar", Value::Null, None));
        assert_eq!(r.status, 200);
        assert_eq!(r.tipo, "application/vnd.android.package-archive");
    }

    #[test]
    fn secciones_personalizadas() {
        let (app, _dir) = app_temporal("secciones");
        let cookie = crear_admin(&app);
        // Admin crea una sección nueva tipo lista.
        let r = app.manejar(&pet("POST", "/api/secciones",
            json!({"nombre": "Mascotas", "icono": "🐶", "color": "#22c55e",
                   "plantilla": "lista"}), Some(cookie.clone())));
        assert_eq!(r.status, 201, "{}", String::from_utf8_lossy(&r.cuerpo));
        assert_eq!(json_de(&r)["item"]["slug"], "mascotas");
        // Mamá la ve y añade un elemento con su atribución.
        app.manejar(&pet("POST", "/api/usuarios",
            json!({"nombre": "Mamá", "usuario": "mama", "contrasena": "mama1234"}),
            Some(cookie.clone())));
        let r = app.manejar(&pet("POST", "/api/login",
            json!({"usuario": "mama", "contrasena": "mama1234"}), None));
        let cookie_mama = cookie_de(&r);
        let r = app.manejar(&pet("GET", "/api/secciones", Value::Null, Some(cookie_mama.clone())));
        assert!(json_de(&r)["items"].as_array().unwrap()
            .iter().any(|s| s["slug"] == "mascotas"));
        let r = app.manejar(&pet("POST", "/api/secciones/mascotas/items",
            json!({"titulo": "Comprar pienso"}), Some(cookie_mama.clone())));
        assert_eq!(r.status, 201);
        assert_eq!(json_de(&r)["item"]["creado_por_nombre"], "Mamá");
        // Mamá no puede administrar secciones.
        assert_eq!(app.manejar(&pet("POST", "/api/secciones",
            json!({"nombre": "X", "plantilla": "lista"}), Some(cookie_mama))).status, 403);
        // Ocultar una de serie sí; Inicio no; borrar de serie no.
        let r = app.manejar(&pet("GET", "/api/secciones", Value::Null, Some(cookie.clone())));
        let secciones = json_de(&r)["items"].clone();
        let id_de = |slug: &str| secciones.as_array().unwrap().iter()
            .find(|s| s["slug"] == slug).unwrap()["id"].as_i64().unwrap();
        assert_eq!(app.manejar(&pet("PATCH",
            &format!("/api/secciones/{}", id_de("notas")),
            json!({"visible": false}), Some(cookie.clone()))).status, 200);
        assert_eq!(app.manejar(&pet("PATCH",
            &format!("/api/secciones/{}", id_de("inicio")),
            json!({"visible": false}), Some(cookie.clone()))).status, 400);
        assert_eq!(app.manejar(&pet("DELETE",
            &format!("/api/secciones/{}", id_de("notas")),
            Value::Null, Some(cookie.clone()))).status, 400);
        assert_eq!(app.manejar(&pet("DELETE",
            &format!("/api/secciones/{}", id_de("mascotas")),
            Value::Null, Some(cookie))).status, 200);
    }

    #[test]
    fn proximos_recordatorios() {
        let lista = vec![json!({
            "id": 1, "titulo": "Pastilla", "hora": "23:59",
            "dias": [0,1,2,3,4,5,6], "nota": "", "activo": true, "ultimo_hecho": null
        })];
        let salida = proximos(&lista);
        assert!(!salida.is_empty());
        assert!(salida[0]["cuando"].as_str().is_some());
    }
}
