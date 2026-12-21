//! CasaPanel Homelab 0.6.0 — servidor escrito en Rust.
//!
//! Un solo binario nativo, rápido y con poca memoria, que sirve la interfaz
//! web (iPhone/PWA y app Android comparten la misma) y la API JSON sobre
//! SQLite. Cuentas por persona con foto, sesiones persistentes de 180 días
//! con renovación deslizante, atribución «creado por», actividad de la
//! familia, copia de seguridad y endpoint de actualización de la app.
//! La 0.5.0 añadió orden manual persistido, duplicar, buscador global,
//! tareas con prioridad/responsable/repetición, compra habitual, notas con
//! color y foto, recordatorios posponibles, secciones de fechas, perfil
//! ampliado, insignias y frase del día. La 0.6.0 añade sorteos editables
//! con historial, calendario familiar, menú semanal que pasa a la compra,
//! tiempo de hoy y vencimientos de la casa y documentos.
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
                CHECK(plantilla IN ('lista','notas','recordatorios','contactos','fechas','sistema')),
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
        CREATE TABLE IF NOT EXISTS settings (
            clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS sorteos (
            id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
            icono TEXT NOT NULL DEFAULT '🎲', color TEXT NOT NULL DEFAULT '#6366f1',
            frecuencia TEXT NOT NULL DEFAULT 'diaria'
                CHECK(frecuencia IN ('diaria','semanal','manual')),
            modo TEXT NOT NULL DEFAULT 'rueda'
                CHECK(modo IN ('rueda','azar')),
            visible INTEGER NOT NULL DEFAULT 1, orden INTEGER NOT NULL DEFAULT 0,
            creado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS sorteo_participantes (
            sorteo_id INTEGER NOT NULL REFERENCES sorteos(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            orden INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(sorteo_id, user_id));
        CREATE TABLE IF NOT EXISTS sorteo_resultados (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sorteo_id INTEGER NOT NULL REFERENCES sorteos(id) ON DELETE CASCADE,
            periodo TEXT NOT NULL, fecha TEXT NOT NULL,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            estado TEXT NOT NULL DEFAULT 'vigente'
                CHECK(estado IN ('vigente','sustituido')),
            hecho INTEGER NOT NULL DEFAULT 0,
            hecho_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
            hecho_en TEXT,
            creado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE INDEX IF NOT EXISTS idx_sorteo_resultados
            ON sorteo_resultados(sorteo_id, periodo, id);
        CREATE TABLE IF NOT EXISTS menu_semanal (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dia INTEGER NOT NULL CHECK(dia BETWEEN 0 AND 6),
            momento TEXT NOT NULL CHECK(momento IN ('comida','cena')),
            plato TEXT NOT NULL, ingredientes TEXT NOT NULL DEFAULT '',
            creado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
            creado_en TEXT NOT NULL DEFAULT (datetime('now')),
            actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(dia, momento));
        CREATE TABLE IF NOT EXISTS vencimientos (
            id INTEGER PRIMARY KEY AUTOINCREMENT, titulo TEXT NOT NULL,
            categoria TEXT NOT NULL DEFAULT 'Casa', fecha TEXT NOT NULL,
            nota TEXT NOT NULL DEFAULT '', avisar_dias INTEGER NOT NULL DEFAULT 30,
            renovar_meses INTEGER NOT NULL DEFAULT 12,
            orden INTEGER NOT NULL DEFAULT 0,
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
    // Columnas de la 0.5.0 (idempotente; el orden antiguo se rellena con
    // orden=id para conservar el orden que ya se veía).
    let anadir = |tabla: &str, columna: &str, definicion: &str| -> bool {
        if columnas(tabla).contains(&columna.to_string()) {
            return false;
        }
        conn.execute(
            &format!("ALTER TABLE {tabla} ADD COLUMN {columna} {definicion}"),
            [],
        )
        .is_ok()
    };
    for tabla in ["shopping_items", "tasks", "notes", "contacts", "generic_items"] {
        if anadir(tabla, "orden", "INTEGER NOT NULL DEFAULT 0") {
            conn.execute(&format!("UPDATE {tabla} SET orden=id"), []).ok();
        }
    }
    anadir("shopping_items", "favorito", "INTEGER NOT NULL DEFAULT 0");
    anadir("tasks", "prioridad", "TEXT NOT NULL DEFAULT 'normal'");
    anadir("tasks", "responsable_id",
           "INTEGER REFERENCES users(id) ON DELETE SET NULL");
    anadir("tasks", "repetir", "TEXT NOT NULL DEFAULT ''");
    anadir("notes", "color", "TEXT NOT NULL DEFAULT ''");
    anadir("notes", "foto", "BLOB");
    anadir("notes", "foto_tipo", "TEXT");
    anadir("reminders", "pospuesto_hasta", "TEXT");
    anadir("generic_items", "fecha", "TEXT");
    anadir("users", "frase", "TEXT NOT NULL DEFAULT ''");
    anadir("users", "acento", "TEXT NOT NULL DEFAULT ''");
    anadir("users", "preferencias", "TEXT NOT NULL DEFAULT '{}'");
    // La plantilla «fechas» exige recrear sections si el CHECK antiguo no
    // la incluye, preservando datos y la FK de generic_items.
    let sql_sections: String = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='sections'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_default();
    if !sql_sections.contains("'fechas'") {
        conn.execute_batch(
            "PRAGMA foreign_keys=OFF;
             CREATE TABLE sections_nueva (
                id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE,
                nombre TEXT NOT NULL, icono TEXT NOT NULL DEFAULT '🏠',
                color TEXT NOT NULL DEFAULT '#6366f1',
                plantilla TEXT NOT NULL DEFAULT 'lista'
                    CHECK(plantilla IN ('lista','notas','recordatorios','contactos','fechas','sistema')),
                visible INTEGER NOT NULL DEFAULT 1, orden INTEGER NOT NULL DEFAULT 0,
                es_sistema INTEGER NOT NULL DEFAULT 0,
                creado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
                creado_en TEXT NOT NULL DEFAULT (datetime('now')));
             INSERT INTO sections_nueva(id, slug, nombre, icono, color, plantilla,
                                        visible, orden, es_sistema, creado_por, creado_en)
                SELECT id, slug, nombre, icono, color, plantilla,
                       visible, orden, es_sistema, creado_por, creado_en FROM sections;
             DROP TABLE sections;
             ALTER TABLE sections_nueva RENAME TO sections;
             PRAGMA foreign_keys=ON;",
        )
        .expect("migración de sections a plantilla fechas");
    }
    // Secciones de serie (se pueden ocultar/personalizar, no borrar).
    for (orden, slug, nombre, icono, color) in [
        (0, "inicio", "Inicio", "🏠", "#6366f1"),
        (1, "compra", "Compra", "🛒", "#22c55e"),
        (2, "tareas", "Tareas", "✅", "#f59e0b"),
        (3, "recordatorios", "Recordatorios", "⏰", "#ec4899"),
        (4, "notas", "Notas", "📝", "#a855f7"),
        (5, "familia", "Familia", "👨‍👩‍👦", "#ef4444"),
        (6, "sorteos", "Sorteos", "🎲", "#0ea5e9"),
        (7, "calendario", "Calendario", "🗓️", "#6366f1"),
        (8, "menu", "Menú", "🍽️", "#f59e0b"),
        (9, "casa", "Casa al día", "🔧", "#14b8a6"),
        (10, "ayuda", "Ayuda", "❓", "#14b8a6"),
    ] {
        conn.execute(
            "INSERT INTO sections(slug, nombre, icono, color, plantilla, orden, es_sistema)
             VALUES(?,?,?,?,'sistema',?,1) ON CONFLICT(slug) DO NOTHING",
            params![slug, nombre, icono, color, orden],
        )
        .ok();
    }
    conn.execute(
        "INSERT INTO schema_info(clave, valor) VALUES('version', '5')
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

fn sumar_meses(fecha: NaiveDate, meses: i64) -> NaiveDate {
    let total = fecha.year() as i64 * 12 + fecha.month0() as i64 + meses;
    let ano = total.div_euclid(12) as i32;
    let mes = total.rem_euclid(12) as u32 + 1;
    // Último día del mes destino (29 feb -> 28 feb, 31 ene + 1 mes -> 28/29 feb).
    let ultimo = NaiveDate::from_ymd_opt(ano + (mes == 12) as i32,
                                         if mes == 12 { 1 } else { mes + 1 }, 1)
        .map(|primero| (primero - chrono::Duration::days(1)).day())
        .unwrap_or(28);
    NaiveDate::from_ymd_opt(ano, mes, fecha.day().min(ultimo))
        .unwrap_or(fecha)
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
                    "INSERT INTO contacts(nombre, telefono, nota, orden)
                     VALUES(?,?,?, (SELECT COALESCE(MAX(orden),0)+1 FROM contacts))",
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
                "INSERT INTO shopping_items(nombre, cantidad, categoria, orden)
                 VALUES(?,?,?, (SELECT COALESCE(MAX(orden),0)+1 FROM shopping_items))",
                params![n, c, cat],
            );
        }
        for (t, r) in [
            ("Revisar copias de seguridad del servidor", "Arturo"),
            ("Regar las plantas del balcón", ""),
            ("Ordenar el trastero", "Familia"),
        ] {
            let _ = db.execute(
                "INSERT INTO tasks(titulo, responsable, orden)
                 VALUES(?,?, (SELECT COALESCE(MAX(orden),0)+1 FROM tasks))",
                params![t, r]);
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
            "INSERT INTO notes(titulo, contenido, fijada, orden)
             VALUES(?,?,1, (SELECT COALESCE(MAX(orden),0)+1 FROM notes))",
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
        for campo in ["comprado", "completada", "activo", "fijada", "hecho", "visible", "es_sistema", "favorito"] {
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
        if tabla == "notes" {
            // Nunca volcar el BLOB en JSON: solo si hay foto y su URL.
            let id = mapa.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
            let tiene_foto: bool = db
                .query_row("SELECT (foto IS NOT NULL) FROM notes WHERE id=?",
                           params![id], |r| r.get::<_, i64>(0))
                .map(|n| n != 0)
                .unwrap_or(false);
            mapa.remove("foto");
            mapa.remove("foto_tipo");
            mapa.insert("tiene_foto".into(), json!(tiene_foto));
            mapa.insert(
                "foto_url".into(),
                if tiene_foto { json!(format!("/api/notes/{id}/foto")) } else { Value::Null },
            );
        }
        if tabla == "tasks" {
            let nombre = mapa
                .get("responsable_id")
                .and_then(|v| v.as_i64())
                .and_then(|uid| {
                    db.query_row("SELECT nombre FROM users WHERE id=?", params![uid],
                                 |r| r.get::<_, String>(0))
                        .optional().ok().flatten()
                });
            mapa.insert("responsable_nombre".into(), json!(nombre));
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

impl App {
    /// Siguiente orden libre al final de una tabla (o de una sección).
    fn siguiente_orden(&self, db: &Connection, tabla: &str, seccion_id: Option<i64>) -> i64 {
        match seccion_id {
            Some(sid) => db.query_row(
                &format!("SELECT COALESCE(MAX(orden),0)+1 FROM {tabla} WHERE section_id=?"),
                params![sid], |r| r.get(0)).unwrap_or(1),
            None => db.query_row(
                &format!("SELECT COALESCE(MAX(orden),0)+1 FROM {tabla}"),
                [], |r| r.get(0)).unwrap_or(1),
        }
    }

    /// Valida {ids:[...]}: array de enteros sin repetir.
    fn ids_de_orden(&self, body: &Map<String, Value>) -> Resultado<Vec<i64>> {
        solo_campos(body, &["ids"])?;
        let lista = body.get("ids").and_then(|v| v.as_array())
            .ok_or_else(|| ErrorApi::mal("Envía la lista «ids» con el nuevo orden."))?;
        let mut ids: Vec<i64> = Vec::new();
        for v in lista {
            match v.as_i64() {
                Some(id) => {
                    if !ids.contains(&id) {
                        ids.push(id);
                    }
                }
                None => return Err(ErrorApi::mal("Los ids del orden deben ser números enteros.")),
            }
        }
        Ok(ids)
    }

    /// Aplica orden 1..n; todos los ids deben existir (en su sección si viene).
    fn aplicar_orden(
        &self,
        db: &Connection,
        tabla: &str,
        ids: &[i64],
        seccion_id: Option<i64>,
    ) -> Resultado<()> {
        for id in ids {
            let existe: bool = match seccion_id {
                Some(sid) => db.query_row(
                    &format!("SELECT COUNT(*) FROM {tabla} WHERE id=? AND section_id=?"),
                    params![id, sid], |r| r.get::<_, i64>(0)).unwrap_or(0) > 0,
                None => db.query_row(
                    &format!("SELECT COUNT(*) FROM {tabla} WHERE id=?"),
                    params![id], |r| r.get::<_, i64>(0)).unwrap_or(0) > 0,
            };
            if !existe {
                return Err(ErrorApi::no_encontrado());
            }
        }
        for (i, id) in ids.iter().enumerate() {
            let _ = db.execute(
                &format!("UPDATE {tabla} SET orden=? WHERE id=?"),
                params![(i + 1) as i64, id],
            );
        }
        Ok(())
    }

    fn listar_genericos(&self, db: &Connection, seccion_id: i64) -> Vec<Value> {
        let mut stmt = db.prepare(
            "SELECT id FROM generic_items WHERE section_id=? ORDER BY orden ASC, id ASC")
            .unwrap();
        let ids: Vec<i64> = stmt.query_map(params![seccion_id], |r| r.get(0))
            .map(|f| f.filter_map(|x| x.ok()).collect()).unwrap_or_default();
        ids.iter().filter_map(|id| self.item_generico(db, *id).ok()).collect()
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
            "SELECT id, nombre, usuario, rol, color, (foto IS NOT NULL), creado_en,
                    frase, acento, preferencias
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
                    "frase": r.get::<_, String>(7).unwrap_or_default(),
                    "acento": r.get::<_, String>(8).unwrap_or_default(),
                    "preferencias": serde_json::from_str::<Value>(
                            &r.get::<_, String>(9).unwrap_or_else(|_| "{}".into()))
                        .ok()
                        .filter(|v| v.is_object())
                        .unwrap_or_else(|| json!({})),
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
    Recurso { ruta: "shopping", tabla: "shopping_items",
              orden: "comprado ASC, orden ASC, id ASC",
              campos: &["nombre", "cantidad", "categoria", "comprado", "favorito"] },
    Recurso { ruta: "tasks", tabla: "tasks",
              orden: "completada ASC, orden ASC, id ASC",
              campos: &["titulo", "responsable", "fecha", "completada",
                        "prioridad", "responsable_id", "repetir"] },
    Recurso { ruta: "reminders", tabla: "reminders", orden: "hora ASC, id ASC",
              campos: &["titulo", "hora", "dias", "nota", "activo"] },
    Recurso { ruta: "notes", tabla: "notes",
              orden: "fijada DESC, orden ASC, id ASC",
              campos: &["titulo", "contenido", "fijada", "color"] },
    Recurso { ruta: "contacts", tabla: "contacts", orden: "orden ASC, id ASC",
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
                salida.insert("favorito".into(), json!(booleano(b, "favorito", false)?));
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
                let prioridad = match b.get("prioridad") {
                    None | Some(Value::Null) => "normal".to_string(),
                    Some(Value::String(p)) if ["alta", "normal", "baja"].contains(&p.as_str()) => {
                        p.clone()
                    }
                    _ => return Err(ErrorApi::mal(
                        "La prioridad debe ser «alta», «normal» o «baja».")),
                };
                salida.insert("prioridad".into(), json!(prioridad));
                let responsable_id = match b.get("responsable_id") {
                    None | Some(Value::Null) => Value::Null,
                    Some(v) => match v.as_i64() {
                        Some(id) if id > 0 => json!(id),
                        _ => return Err(ErrorApi::mal(
                            "El responsable debe ser una persona de la familia.")),
                    },
                };
                salida.insert("responsable_id".into(), responsable_id);
                let repetir = match b.get("repetir") {
                    None | Some(Value::Null) => String::new(),
                    Some(Value::String(r)) if ["", "diaria", "semanal"].contains(&r.as_str()) => {
                        r.clone()
                    }
                    _ => return Err(ErrorApi::mal(
                        "La repetición debe ser «diaria», «semanal» o ninguna.")),
                };
                salida.insert("repetir".into(), json!(repetir));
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
                let color = texto(b, "color", 7, false)?.to_lowercase();
                if !color.is_empty() && !COLORES.contains(&color.as_str()) {
                    return Err(ErrorApi::mal(
                        "El color de la nota debe ser uno de la paleta o ninguno."));
                }
                salida.insert("color".into(), json!(color));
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
        let orden = self.siguiente_orden(db, rec.tabla, None);
        let id = match rec.ruta {
            "shopping" => {
                let comprado = datos["comprado"].as_bool().unwrap_or(false);
                db.execute(
                    "INSERT INTO shopping_items(nombre, cantidad, categoria, comprado, comprado_en, creado_por, hecho_por, favorito, orden)
                     VALUES(?,?,?,?, CASE WHEN ?=1 THEN datetime('now') END, ?, CASE WHEN ?=1 THEN ? END, ?, ?)",
                    params![datos["nombre"].as_str(), datos["cantidad"].as_str(),
                            datos["categoria"].as_str(), comprado as i64, comprado as i64,
                            actor, comprado as i64, actor,
                            datos.get("favorito").and_then(|v| v.as_bool()).unwrap_or(false) as i64,
                            orden],
                )
            }
            "tasks" => {
                let hecha = datos["completada"].as_bool().unwrap_or(false);
                db.execute(
                    "INSERT INTO tasks(titulo, responsable, fecha, completada, completada_en, creado_por, hecho_por, prioridad, responsable_id, repetir, orden)
                     VALUES(?,?,?,?, CASE WHEN ?=1 THEN datetime('now') END, ?, CASE WHEN ?=1 THEN ? END, ?, ?, ?, ?)",
                    params![datos["titulo"].as_str(), datos["responsable"].as_str(),
                            datos["fecha"].as_str(), hecha as i64, hecha as i64,
                            actor, hecha as i64, actor,
                            datos.get("prioridad").and_then(|v| v.as_str()).unwrap_or("normal"),
                            datos.get("responsable_id").and_then(|v| v.as_i64()),
                            datos.get("repetir").and_then(|v| v.as_str()).unwrap_or(""),
                            orden],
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
                "INSERT INTO notes(titulo, contenido, fijada, creado_por, color, orden)
                 VALUES(?,?,?,?,?,?)",
                params![datos["titulo"].as_str(), datos["contenido"].as_str(),
                        datos["fijada"].as_bool().unwrap_or(false) as i64, actor,
                        datos.get("color").and_then(|v| v.as_str()).unwrap_or(""), orden],
            ),
            "contacts" => db.execute(
                "INSERT INTO contacts(nombre, telefono, nota, creado_por, orden) VALUES(?,?,?,?,?)",
                params![datos["nombre"].as_str(), datos["telefono"].as_str(),
                        datos["nota"].as_str(), actor, orden],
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
                    "UPDATE shopping_items SET nombre=?, cantidad=?, categoria=?, comprado=?, favorito=?,
                     comprado_en=CASE WHEN ?=1 THEN COALESCE(comprado_en, datetime('now')) ELSE NULL END,
                     hecho_por=CASE WHEN ?=1 THEN COALESCE(hecho_por, ?) ELSE NULL END WHERE id=?",
                    params![datos["nombre"].as_str(), datos["cantidad"].as_str(),
                            datos["categoria"].as_str(), comprado as i64,
                            datos.get("favorito").and_then(|v| v.as_bool()).unwrap_or(false) as i64,
                            comprado as i64, comprado as i64, actor, id],
                )
            }
            "tasks" => {
                let hecha = datos["completada"].as_bool().unwrap_or(false);
                db.execute(
                    "UPDATE tasks SET titulo=?, responsable=?, fecha=?, completada=?,
                     prioridad=?, responsable_id=?, repetir=?,
                     completada_en=CASE WHEN ?=1 THEN COALESCE(completada_en, datetime('now')) ELSE NULL END,
                     hecho_por=CASE WHEN ?=1 THEN COALESCE(hecho_por, ?) ELSE NULL END WHERE id=?",
                    params![datos["titulo"].as_str(), datos["responsable"].as_str(),
                            datos["fecha"].as_str(), hecha as i64,
                            datos.get("prioridad").and_then(|v| v.as_str()).unwrap_or("normal"),
                            datos.get("responsable_id").and_then(|v| v.as_i64()),
                            datos.get("repetir").and_then(|v| v.as_str()).unwrap_or(""),
                            hecha as i64, hecha as i64, actor, id],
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
                "UPDATE notes SET titulo=?, contenido=?, fijada=?, color=?,
                 actualizado_en=datetime('now') WHERE id=?",
                params![datos["titulo"].as_str(), datos["contenido"].as_str(),
                        datos["fijada"].as_bool().unwrap_or(false) as i64,
                        datos.get("color").and_then(|v| v.as_str()).unwrap_or(""), id],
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


impl App {
    fn comprobar_responsable(&self, db: &Connection, datos: &Map<String, Value>) -> Resultado<()> {
        if let Some(uid) = datos.get("responsable_id").and_then(|v| v.as_i64()) {
            let existe: bool = db.query_row(
                "SELECT COUNT(*) FROM users WHERE id=?", params![uid],
                |r| r.get::<_, i64>(0)).unwrap_or(0) > 0;
            if !existe {
                return Err(ErrorApi::mal("Esa persona responsable no existe en la familia."));
            }
        }
        Ok(())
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
) -> Resultado<(String, String, Option<String>, String, Option<String>)> {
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
    let fecha = match fusionado.get("fecha") {
        Some(v) => fecha_valida(v)?,
        None => None,
    };
    if plantilla == "fechas" && fecha.is_none() {
        return Err(ErrorApi::mal("Elige la fecha de ese día especial."));
    }
    Ok((titulo, detalle, hora, telefono, fecha))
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
        ("duplicar", "shopping") => format!("duplicó «{nombre}» en la compra"),
        ("duplicar", "tasks") => format!("duplicó la tarea «{nombre}»"),
        ("duplicar", "reminders") => format!("duplicó el recordatorio «{nombre}»"),
        ("duplicar", "notes") => format!("duplicó la nota «{nombre}»"),
        ("duplicar", "contacts") => format!("duplicó el contacto «{nombre}»"),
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
        // Pospuesto: aparece a la hora pospuesta y suprime la ocurrencia
        // normal anterior a ese momento.
        let pospuesto = r
            .get("pospuesto_hasta")
            .and_then(|v| v.as_str())
            .and_then(|texto| {
                chrono::NaiveDateTime::parse_from_str(texto, "%Y-%m-%d %H:%M").ok()
            })
            .and_then(|ingenuo| Local.from_local_datetime(&ingenuo).single())
            .filter(|momento| *momento > ahora);
        if let Some(momento) = pospuesto {
            if momento <= limite {
                salida.push(json!({
                    "id": r.get("id"),
                    "titulo": r.get("titulo"),
                    "hora": momento.format("%H:%M").to_string(),
                    "nota": r.get("nota").cloned().unwrap_or(json!("")),
                    "cuando": "pospuesto",
                    "fecha_hora": momento.format("%Y-%m-%dT%H:%M").to_string(),
                    "en_minutos": (momento - ahora).num_minutes(),
                }));
            }
        }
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
            if dias.contains(&dia_semana) && candidato > ahora && candidato <= limite
                && pospuesto.map(|m| candidato > m).unwrap_or(true)
            {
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
            "sorteos": self.listar_sorteos(db, 0, true),
            "menu": self.listar(db, "menu_semanal", "dia ASC, momento ASC"),
            "vencimientos": self.listar(db, "vencimientos", "fecha ASC, orden ASC, id ASC"),
            "tiempo": self.config_tiempo(db),
            "secciones": self.listar_secciones(db).into_iter()
                .filter(|sec| sec["es_sistema"].as_bool() != Some(true))
                .map(|sec| {
                    let sid = sec["id"].as_i64().unwrap_or(0);
                    json!({
                        "slug": sec["slug"], "nombre": sec["nombre"],
                        "icono": sec["icono"], "color": sec["color"],
                        "plantilla": sec["plantilla"], "visible": sec["visible"],
                        "orden": sec["orden"],
                        "items": self.listar_genericos(db, sid),
                    })
                })
                .collect::<Vec<Value>>(),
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
        // Usuario de relleno para que las FK de la temporal acepten al actor.
        let _ = temporal.execute(
            "INSERT INTO users(id, nombre, usuario, contrasena_hash, rol)
             VALUES(?, 'Importación', 'importacion', 'x', 'admin')
             ON CONFLICT(id) DO NOTHING",
            params![actor],
        );
        let (listas, secciones) = self.validar_copia(db, obj)?;
        self.volcar(&temporal, &listas, actor)?;
        if let Some(secciones) = &secciones {
            self.volcar_secciones(&temporal, secciones, actor)?;
        }
        self.volcar_casa(&temporal, obj, actor)?;
        db.execute_batch("BEGIN").ok();
        let resultado = (|| -> Resultado<Value> {
            for tabla in ["shopping_items", "tasks", "reminders", "notes", "contacts"] {
                db.execute(&format!("DELETE FROM {tabla}"), [])
                    .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            }
            self.volcar(db, &listas, actor)?;
            let n_secciones = match &secciones {
                // Copia vieja sin secciones: las actuales se quedan como están.
                None => 0,
                Some(secciones) => {
                    db.execute(
                        "DELETE FROM generic_items WHERE section_id IN
                         (SELECT id FROM sections WHERE es_sistema=0)", [])
                        .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
                    db.execute("DELETE FROM sections WHERE es_sistema=0", [])
                        .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
                    self.volcar_secciones(db, secciones, actor)?;
                    secciones.len()
                }
            };
            self.volcar_casa(db, obj, actor)?;
            Ok(json!({
                "compra": listas[0].1.len(), "tareas": listas[1].1.len(),
                "recordatorios": listas[2].1.len(), "notas": listas[3].1.len(),
                "contactos": listas[4].1.len(), "secciones": n_secciones,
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

    /// Sorteos/menú/vencimientos/tiempo de una copia 0.6.0. Si la copia es
    /// antigua y no trae esas claves, lo actual se queda como está.
    fn volcar_casa(&self, db: &Connection, obj: &Map<String, Value>, actor: i64)
        -> Resultado<()>
    {
        let lista = |clave: &str| -> Resultado<Option<Vec<Value>>> {
            match obj.get(clave) {
                None => Ok(None),
                Some(Value::Array(a)) if a.len() <= 5000 => Ok(Some(a.clone())),
                _ => Err(ErrorApi::mal(format!(
                    "La copia tiene una lista «{clave}» no válida."))),
            }
        };
        if let Some(sorteos) = lista("sorteos")? {
            db.execute("DELETE FROM sorteos", [])
                .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            for sorteo in &sorteos {
                let so = sorteo.as_object().ok_or_else(|| ErrorApi::mal(
                    "La copia tiene sorteos no válidos."))?;
                let mut cuerpo = Map::new();
                for campo in ["nombre", "icono", "color", "frecuencia", "modo",
                              "visible", "participantes"] {
                    if let Some(v) = so.get(campo) {
                        cuerpo.insert(campo.into(), v.clone());
                    }
                }
                // Participantes que ya no existen se quedan fuera; si no
                // queda nadie, entra quien importa para no perder el sorteo.
                if let Some(participantes) = cuerpo.get_mut("participantes")
                    .and_then(|v| v.as_array_mut()) {
                    participantes.retain(|uid| uid.as_i64().map(|uid| {
                        db.query_row("SELECT COUNT(*) FROM users WHERE id=?",
                                     params![uid], |r| r.get::<_, i64>(0))
                            .unwrap_or(0) > 0
                    }).unwrap_or(false));
                    if participantes.is_empty() {
                        participantes.push(json!(actor));
                    }
                }
                let datos = self.validar_sorteo(db, &cuerpo, None)?;
                let orden = so.get("orden").and_then(|v| v.as_i64())
                    .unwrap_or_else(|| self.siguiente_orden(db, "sorteos", None));
                db.execute(
                    "INSERT INTO sorteos(nombre, icono, color, frecuencia, modo,
                                         visible, orden, creado_por)
                     VALUES(?,?,?,?,?,?,?,?)",
                    params![
                        datos["nombre"].as_str().unwrap_or("Sorteo"),
                        datos.get("icono").and_then(|v| v.as_str()).unwrap_or("🎲"),
                        datos.get("color").and_then(|v| v.as_str()).unwrap_or("#0ea5e9"),
                        datos.get("frecuencia").and_then(|v| v.as_str()).unwrap_or("diaria"),
                        datos.get("modo").and_then(|v| v.as_str()).unwrap_or("rueda"),
                        datos.get("visible").and_then(|v| v.as_bool()).unwrap_or(true) as i64,
                        orden, actor],
                ).map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
                let sid = db.last_insert_rowid();
                self.guardar_participantes(db, sid, &datos);
                if let Some(historial) = so.get("historial").and_then(|v| v.as_array()) {
                    // Del más antiguo al más nuevo para conservar el orden.
                    for resultado in historial.iter().rev().take(500) {
                        let periodo = resultado["periodo"].as_str().unwrap_or("");
                        let fecha = resultado["fecha"].as_str().unwrap_or("");
                        if periodo.is_empty() || fecha_valida(&json!(fecha))?.is_none() {
                            continue;
                        }
                        let uid = resultado["user_id"].as_i64().filter(|uid| {
                            db.query_row("SELECT COUNT(*) FROM users WHERE id=?",
                                         params![uid], |r| r.get::<_, i64>(0))
                                .unwrap_or(0) > 0
                        });
                        let estado = if resultado["estado"].as_str() == Some("sustituido") {
                            "sustituido"
                        } else {
                            "vigente"
                        };
                        let hecho = resultado["hecho"].as_bool().unwrap_or(false);
                        let _ = db.execute(
                            "INSERT INTO sorteo_resultados(sorteo_id, periodo, fecha,
                                user_id, estado, hecho, hecho_por, creado_por)
                             VALUES(?,?,?,?,?,?,?,?)",
                            params![sid, periodo, fecha, uid, estado, hecho as i64,
                                    if hecho { Some(actor) } else { None }, actor]);
                    }
                }
            }
        }
        if let Some(menu) = lista("menu")? {
            db.execute("DELETE FROM menu_semanal", [])
                .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            for item in &menu {
                let io = item.as_object().ok_or_else(|| ErrorApi::mal(
                    "La copia tiene un menú no válido."))?;
                let dia = io.get("dia").and_then(|v| v.as_i64())
                    .filter(|d| (0..=6).contains(d))
                    .ok_or_else(|| ErrorApi::mal("La copia tiene un menú no válido."))?;
                let momento = texto(io, "momento", 20, true)?;
                if !["comida", "cena"].contains(&momento.as_str()) {
                    return Err(ErrorApi::mal("La copia tiene un menú no válido."));
                }
                let plato = texto(io, "plato", 120, true)?;
                let ingredientes = texto(io, "ingredientes", 1000, false)?;
                let _ = db.execute(
                    "INSERT INTO menu_semanal(dia, momento, plato, ingredientes, creado_por)
                     VALUES(?,?,?,?,?) ON CONFLICT(dia, momento) DO NOTHING",
                    params![dia, momento, plato, ingredientes, actor]);
            }
        }
        if let Some(vencimientos) = lista("vencimientos")? {
            db.execute("DELETE FROM vencimientos", [])
                .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            for item in &vencimientos {
                let io = item.as_object().ok_or_else(|| ErrorApi::mal(
                    "La copia tiene vencimientos no válidos."))?;
                let mut cuerpo = Map::new();
                for campo in ["titulo", "categoria", "fecha", "nota",
                              "avisar_dias", "renovar_meses"] {
                    if let Some(v) = io.get(campo) {
                        cuerpo.insert(campo.into(), v.clone());
                    }
                }
                let datos = self.validar_vencimiento(&cuerpo, None)?;
                let orden = io.get("orden").and_then(|v| v.as_i64())
                    .unwrap_or_else(|| self.siguiente_orden(db, "vencimientos", None));
                db.execute(
                    "INSERT INTO vencimientos(titulo, categoria, fecha, nota,
                                              avisar_dias, renovar_meses, orden, creado_por)
                     VALUES(?,?,?,?,?,?,?,?)",
                    params![
                        datos["titulo"].as_str().unwrap_or(""),
                        datos.get("categoria").and_then(|v| v.as_str()).unwrap_or("Casa"),
                        datos["fecha"].as_str().unwrap_or(""),
                        datos.get("nota").and_then(|v| v.as_str()).unwrap_or(""),
                        datos.get("avisar_dias").and_then(|v| v.as_i64()).unwrap_or(30),
                        datos.get("renovar_meses").and_then(|v| v.as_i64()).unwrap_or(12),
                        orden, actor],
                ).map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            }
        }
        if let Some(tiempo) = obj.get("tiempo") {
            let to = tiempo.as_object().ok_or_else(|| ErrorApi::mal(
                "La copia tiene una ciudad no válida."))?;
            let ciudad = texto(to, "ciudad", 80, false)?;
            let latitud = to.get("latitud").and_then(|v| v.as_f64())
                .filter(|n| (-90.0..=90.0).contains(n));
            let longitud = to.get("longitud").and_then(|v| v.as_f64())
                .filter(|n| (-180.0..=180.0).contains(n));
            let config = if ciudad.is_empty() || latitud.is_none() || longitud.is_none() {
                json!({"ciudad": "", "latitud": Value::Null, "longitud": Value::Null})
            } else {
                json!({"ciudad": ciudad, "latitud": latitud, "longitud": longitud})
            };
            let _ = db.execute(
                "INSERT INTO settings(clave, valor) VALUES('tiempo', ?)
                 ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor",
                params![config.to_string()]);
        }
        Ok(())
    }

    fn validar_copia(
        &self,
        db: &Connection,
        obj: &Map<String, Value>,
    ) -> Resultado<(
        Vec<(&'static Recurso, Vec<Map<String, Value>>)>,
        Option<Vec<(Map<String, Value>, Vec<Map<String, Value>>)>>,
    )> {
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
                // ultimo_hecho y pospuesto_hasta viajan en recordatorios;
                // tiene_foto de notas es solo informativo y se ignora.
                let mut datos = self.validar_recurso(ruta, item_obj, None)?;
                if ruta == "reminders" {
                    if let Some(v) = item_obj.get("ultimo_hecho") {
                        datos.insert("ultimo_hecho".into(), json!(fecha_valida(v)?));
                    }
                    if let Some(v) = item_obj.get("pospuesto_hasta") {
                        let pospuesto = match v {
                            Value::Null => None,
                            Value::String(t)
                                if chrono::NaiveDateTime::parse_from_str(
                                    t, "%Y-%m-%d %H:%M").is_ok() =>
                            {
                                Some(t.clone())
                            }
                            _ => return Err(ErrorApi::mal(
                                "La copia tiene un recordatorio pospuesto no válido.")),
                        };
                        datos.insert("pospuesto_hasta".into(), json!(pospuesto));
                    }
                }
                if ruta == "tasks" {
                    // Un responsable que ya no existe se importa sin asignar.
                    if let Some(uid) = datos.get("responsable_id").and_then(|v| v.as_i64()) {
                        let existe: bool = db.query_row(
                            "SELECT COUNT(*) FROM users WHERE id=?", params![uid],
                            |r| r.get::<_, i64>(0)).unwrap_or(0) > 0;
                        if !existe {
                            datos.insert("responsable_id".into(), Value::Null);
                        }
                    }
                }
                validados.push(datos);
            }
            listas.push((recurso(ruta).unwrap(), validados));
        }
        // Secciones personalizadas (ausentes en copias viejas: None).
        let secciones = match obj.get("secciones") {
            None => None,
            Some(Value::Array(lista)) if lista.len() <= 100 => {
                let mut salida = Vec::new();
                for sec in lista {
                    let sec_obj = sec.as_object().ok_or_else(|| {
                        ErrorApi::mal("La copia tiene secciones no válidas.")
                    })?;
                    let plantilla = sec_obj.get("plantilla")
                        .and_then(|v| v.as_str()).unwrap_or("lista").to_string();
                    if !["lista", "notas", "recordatorios", "contactos", "fechas"]
                        .contains(&plantilla.as_str())
                    {
                        return Err(ErrorApi::mal(
                            "La copia tiene una sección con plantilla no válida."));
                    }
                    let color = match sec_obj.get("color").and_then(|v| v.as_str()) {
                        Some(c) if !c.is_empty() => validar_color(c)?,
                        _ => "#6366f1".to_string(),
                    };
                    let icono = texto(sec_obj, "icono", 8, false)?;
                    let mut datos_sec = Map::new();
                    datos_sec.insert("nombre".into(),
                                     json!(texto(sec_obj, "nombre", 40, true)?));
                    datos_sec.insert("icono".into(),
                                     json!(if icono.is_empty() { "🏠".into() } else { icono }));
                    datos_sec.insert("color".into(), json!(color));
                    datos_sec.insert("plantilla".into(), json!(plantilla));
                    datos_sec.insert("visible".into(),
                                     json!(booleano(sec_obj, "visible", true)?));
                    if let Some(slug) = sec_obj.get("slug").and_then(|v| v.as_str()) {
                        datos_sec.insert("slug".into(), json!(slug));
                    }
                    let items_crudos = match sec_obj.get("items") {
                        None => Vec::new(),
                        Some(Value::Array(a)) if a.len() <= 5000 => a.clone(),
                        _ => return Err(ErrorApi::mal(
                            "La copia tiene elementos de sección no válidos.")),
                    };
                    let seccion_stub = json!({"plantilla": plantilla});
                    let mut items = Vec::new();
                    for item in &items_crudos {
                        let item_obj = item.as_object().ok_or_else(|| {
                            ErrorApi::mal("La copia tiene elementos de sección no válidos.")
                        })?;
                        let datos = validar_item_generico(&seccion_stub, item_obj, None)?;
                        let mut mapa = Map::new();
                        mapa.insert("titulo".into(), json!(datos.0));
                        mapa.insert("detalle".into(), json!(datos.1));
                        mapa.insert("hora".into(), json!(datos.2));
                        mapa.insert("telefono".into(), json!(datos.3));
                        mapa.insert("fecha".into(), json!(datos.4));
                        mapa.insert("hecho".into(),
                                    json!(booleano(item_obj, "hecho", false)?));
                        items.push(mapa);
                    }
                    salida.push((datos_sec, items));
                }
                Some(salida)
            }
            _ => return Err(ErrorApi::mal("La copia tiene una lista «secciones» no válida.")),
        };
        Ok((listas, secciones))
    }

    fn volcar_secciones(
        &self,
        db: &Connection,
        secciones: &[(Map<String, Value>, Vec<Map<String, Value>>)],
        actor: i64,
    ) -> Resultado<()> {
        for (sec, items) in secciones {
            // Conservar el slug exportado si está libre y es válido.
            let slug_exportado = sec.get("slug").and_then(|v| v.as_str()).unwrap_or("");
            let slug_valido = !slug_exportado.is_empty()
                && slug_exportado.len() <= 60
                && slug_exportado.chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
            let slug = if slug_valido
                && db.query_row("SELECT COUNT(*) FROM sections WHERE slug=?",
                                params![slug_exportado], |r| r.get::<_, i64>(0))
                    .unwrap_or(1) == 0
            {
                slug_exportado.to_string()
            } else {
                slug_unico(db, sec["nombre"].as_str().unwrap_or("Sección"))
            };
            let orden = self.siguiente_orden(db, "sections", None);
            db.execute(
                "INSERT INTO sections(slug, nombre, icono, color, plantilla, visible, orden, creado_por)
                 VALUES(?,?,?,?,?,?,?,?)",
                params![slug, sec["nombre"].as_str(), sec["icono"].as_str(),
                        sec["color"].as_str(), sec["plantilla"].as_str(),
                        sec["visible"].as_bool().unwrap_or(true) as i64, orden, actor],
            )
            .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            let seccion_id = db.last_insert_rowid();
            let hoy = Local::now().format("%Y-%m-%d").to_string();
            for item in items {
                let hecho = item["hecho"].as_bool().unwrap_or(false);
                let orden_item = self.siguiente_orden(db, "generic_items", Some(seccion_id));
                db.execute(
                    "INSERT INTO generic_items(section_id, titulo, detalle, hora, telefono,
                                               fecha, hecho, ultimo_hecho, creado_por,
                                               hecho_por, orden)
                     VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    params![seccion_id, item["titulo"].as_str(), item["detalle"].as_str(),
                            item["hora"].as_str(), item["telefono"].as_str(),
                            item["fecha"].as_str(), hecho as i64,
                            if hecho { Some(hoy.clone()) } else { None },
                            actor, if hecho { Some(actor) } else { None }, orden_item],
                )
                .map_err(|_| ErrorApi::mal("No se ha podido importar."))?;
            }
        }
        Ok(())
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
                    if let Some(pospuesto) =
                        datos.get("pospuesto_hasta").and_then(|v| v.as_str())
                    {
                        let _ = db.execute(
                            "UPDATE reminders SET pospuesto_hasta=? WHERE id=?",
                            params![pospuesto, creado["id"].as_i64()],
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

const FRASES_DEFECTO: [&str; 14] = [
    "Hoy es un buen día para estar en familia.",
    "Un café, una sonrisa y a por el día.",
    "La casa se hace grande con pequeños gestos.",
    "Respira: todo se hace paso a paso.",
    "Que hoy no falte una buena conversación.",
    "Cuidarse también es cuidar a los demás.",
    "Un paseo corto aclara más que mil vueltas.",
    "La lista de hoy se hace entre todos.",
    "Hoy toca celebrar lo cotidiano.",
    "Paciencia y buen humor: la mejor receta de casa.",
    "Cada día en casa es un regalo compartido.",
    "Haz una cosa bien y luego descansa.",
    "La familia es el mejor equipo.",
    "Que el día te trate tan bien como tú a los tuyos.",
];

fn frase_de_hoy(frases: &[String]) -> String {
    if frases.is_empty() {
        return String::new();
    }
    let dia = Local::now().ordinal() as usize;
    frases[dia % frases.len()].clone()
}

/// Minúsculas sin acentos, para buscar «telefono» y encontrar «Teléfono».
fn normalizar_busqueda(texto: &str) -> String {
    texto.to_lowercase().chars().map(|c| match c {
        'á' | 'à' | 'ä' | 'â' => 'a',
        'é' | 'è' | 'ë' | 'ê' => 'e',
        'í' | 'ì' | 'ï' | 'î' => 'i',
        'ó' | 'ò' | 'ö' | 'ô' => 'o',
        'ú' | 'ù' | 'ü' | 'û' => 'u',
        'ñ' => 'n',
        otro => otro,
    }).collect()
}

fn resultado_busqueda(
    tipo: &str,
    item: &Value,
    campo_titulo: &str,
    campos_detalle: &[&str],
) -> Value {
    let detalle: Vec<String> = campos_detalle.iter()
        .filter_map(|c| item.get(c).and_then(|v| v.as_str()))
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .collect();
    let detalle = detalle.join(" · ");
    json!({
        "id": item.get("id"),
        "tipo": tipo,
        "titulo": item.get(campo_titulo).cloned().unwrap_or(json!("")),
        "detalle": detalle.chars().take(160).collect::<String>(),
        "creado_por": item.get("creado_por").cloned().unwrap_or(Value::Null),
        "creado_por_nombre": item.get("creado_por_nombre").cloned().unwrap_or(json!("Casa")),
        "creado_por_color": item.get("creado_por_color").cloned().unwrap_or(json!("#64748b")),
        "creado_por_tiene_foto": item.get("creado_por_tiene_foto").cloned().unwrap_or(json!(false)),
    })
}

fn parametro_consulta(consulta: Option<&str>, nombre: &str) -> Option<String> {
    let consulta = consulta?;
    for par in consulta.split('&') {
        let (clave, valor) = par.split_once('=').unwrap_or((par, ""));
        if clave == nombre {
            return Some(decodificar_url(valor));
        }
    }
    None
}

fn decodificar_url(texto: &str) -> String {
    let bytes = texto.as_bytes();
    let mut salida: Vec<u8> = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                salida.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
                match u8::from_str_radix(hex, 16) {
                    Ok(b) => {
                        salida.push(b);
                        i += 3;
                    }
                    Err(_) => {
                        salida.push(bytes[i]);
                        i += 1;
                    }
                }
            }
            b => {
                salida.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&salida).to_string()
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
        let (ruta_base, consulta) = match pet.ruta.split_once('?') {
            Some((r, q)) => (r, Some(q)),
            None => (pet.ruta.as_str(), None),
        };
        let ruta = if ruta_base.len() > 1 { ruta_base.trim_end_matches('/') } else { ruta_base };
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

        if let Some(r) = self.rutas_extra(pet, ruta, consulta, &db, yo, es_admin)? {
            return Ok(r);
        }
        if let Some(r) = self.rutas_casa(pet, ruta, &db, yo, es_admin)? {
            return Ok(r);
        }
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



    // -- 0.5.0: buscador global, insignias y frase del día ------------------
    fn rutas_extra(
        &self,
        pet: &Peticion,
        ruta: &str,
        consulta: Option<&str>,
        db: &Connection,
        yo: i64,
        es_admin: bool,
    ) -> Resultado<Option<Respuesta>> {
        let metodo = pet.metodo.as_str();
        if ruta == "/api/buscar" {
            if metodo != "GET" {
                return Ok(Some(self.metodo_no_permitido(&["GET"])));
            }
            let q = parametro_consulta(consulta, "q").unwrap_or_default();
            return Ok(Some(Respuesta::json(
                200, json!({"ok": true, "items": self.buscar(db, &q)}))));
        }
        if ruta == "/api/insignias" {
            if metodo != "GET" {
                return Ok(Some(self.metodo_no_permitido(&["GET"])));
            }
            let insignias = self.insignias(db, yo);
            return Ok(Some(Respuesta::json(200, json!({
                "ok": true, "items": insignias.clone(), "insignias": insignias
            }))));
        }
        if ruta == "/api/frase" {
            return Ok(Some(match metodo {
                "GET" => {
                    let frases = self.frases(db);
                    Respuesta::json(200, json!({
                        "ok": true, "frase": frase_de_hoy(&frases), "frases": frases
                    }))
                }
                "PUT" | "POST" | "PATCH" => {
                    if !es_admin {
                        Respuesta::error(403, "Solo la persona administradora puede hacer eso.")
                    } else {
                        let body = self.cuerpo_json(pet, MAX_BODY)?;
                        solo_campos(&body, &["frases"])?;
                        let lista = body.get("frases").and_then(|v| v.as_array())
                            .ok_or_else(|| ErrorApi::mal(
                                "Envía la lista «frases» con las frases del día."))?;
                        if lista.is_empty() || lista.len() > 30 {
                            return Err(ErrorApi::mal(
                                "Guarda entre 1 y 30 frases."));
                        }
                        let mut frases: Vec<String> = Vec::new();
                        for f in lista {
                            let texto_frase = f.as_str().map(|t| t.trim().to_string())
                                .filter(|t| !t.is_empty())
                                .ok_or_else(|| ErrorApi::mal(
                                    "Cada frase debe ser un texto no vacío."))?;
                            if texto_frase.chars().count() > 140 {
                                return Err(ErrorApi::mal(
                                    "Cada frase puede tener como máximo 140 caracteres."));
                            }
                            frases.push(texto_frase);
                        }
                        db.execute(
                            "INSERT INTO settings(clave, valor) VALUES('frases', ?)
                             ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor",
                            params![json!(frases).to_string()],
                        )
                        .map_err(|_| ErrorApi::mal("No se han podido guardar las frases."))?;
                        Respuesta::json(200, json!({
                            "ok": true, "frase": frase_de_hoy(&frases), "frases": frases
                        }))
                    }
                }
                _ => self.metodo_no_permitido(&["GET", "PUT"]),
            }));
        }
        Ok(None)
    }

    fn frases(&self, db: &Connection) -> Vec<String> {
        let guardadas: Option<String> = db
            .query_row("SELECT valor FROM settings WHERE clave='frases'", [], |r| r.get(0))
            .optional().ok().flatten();
        if let Some(texto) = guardadas {
            if let Ok(Value::Array(lista)) = serde_json::from_str::<Value>(&texto) {
                let frases: Vec<String> = lista.iter()
                    .filter_map(|v| v.as_str().map(|t| t.trim().to_string()))
                    .filter(|t| !t.is_empty())
                    .collect();
                if !frases.is_empty() {
                    return frases;
                }
            }
        }
        FRASES_DEFECTO.iter().map(|f| f.to_string()).collect()
    }

    fn buscar(&self, db: &Connection, q: &str) -> Vec<Value> {
        let aguja = normalizar_busqueda(q.trim());
        if aguja.is_empty() {
            return Vec::new();
        }
        let mut salida: Vec<Value> = Vec::new();
        // (tipo, tabla, campos donde buscar, campo título, campos detalle)
        let fuentes: [(&str, &str, &[&str], &str, &[&str]); 5] = [
            ("compra", "shopping_items", &["nombre", "categoria"], "nombre",
             &["cantidad", "categoria"]),
            ("tareas", "tasks", &["titulo", "responsable"], "titulo",
             &["responsable", "fecha"]),
            ("recordatorios", "reminders", &["titulo", "nota"], "titulo",
             &["hora", "nota"]),
            ("notas", "notes", &["titulo", "contenido"], "titulo", &["contenido"]),
            ("familia", "contacts", &["nombre", "telefono", "nota"], "nombre",
             &["telefono", "nota"]),
        ];
        for (tipo, tabla, campos, campo_titulo, campos_detalle) in fuentes {
            let orden = RECURSOS.iter().find(|r| r.tabla == tabla)
                .map(|r| r.orden).unwrap_or("id ASC");
            for item in self.listar(db, tabla, orden) {
                if salida.len() >= 50 {
                    return salida;
                }
                let coincide = campos.iter().any(|c| {
                    item.get(c).and_then(|v| v.as_str())
                        .map(|t| normalizar_busqueda(t).contains(&aguja))
                        .unwrap_or(false)
                });
                if coincide {
                    salida.push(resultado_busqueda(tipo, &item, campo_titulo, campos_detalle));
                }
            }
        }
        // Sorteos, menú y vencimientos (0.6.0).
        for sorteo in self.listar_sorteos(db, 0, false) {
            if salida.len() >= 50 { return salida; }
            let texto = format!("{} {}",
                sorteo["nombre"].as_str().unwrap_or(""),
                sorteo["actual"]["elegido_nombre"].as_str().unwrap_or(""));
            if normalizar_busqueda(&texto).contains(&aguja) {
                salida.push(resultado_busqueda(
                    "sorteos", &sorteo, "nombre", &["frecuencia", "modo"]));
            }
        }
        for (tipo, tabla, campos, titulo, detalle) in [
            ("menu", "menu_semanal", &["plato", "ingredientes"][..], "plato",
             &["ingredientes"][..]),
            ("casa", "vencimientos", &["titulo", "categoria", "nota"][..], "titulo",
             &["categoria", "fecha"][..]),
        ] {
            for item in self.listar(db, tabla, "id ASC") {
                if salida.len() >= 50 { return salida; }
                let coincide = campos.iter().any(|c| {
                    item.get(c).and_then(|v| v.as_str())
                        .map(|t| normalizar_busqueda(t).contains(&aguja))
                        .unwrap_or(false)
                });
                if coincide {
                    salida.push(resultado_busqueda(tipo, &item, titulo, detalle));
                }
            }
        }
        // Genéricos de las secciones personalizadas.
        for seccion in self.listar_secciones(db) {
            if seccion["es_sistema"].as_bool() == Some(true) {
                continue;
            }
            let slug = seccion["slug"].as_str().unwrap_or("").to_string();
            let sid = seccion["id"].as_i64().unwrap_or(0);
            for item in self.listar_genericos(db, sid) {
                if salida.len() >= 50 {
                    return salida;
                }
                let coincide = ["titulo", "detalle", "telefono"].iter().any(|c| {
                    item.get(c).and_then(|v| v.as_str())
                        .map(|t| normalizar_busqueda(t).contains(&aguja))
                        .unwrap_or(false)
                });
                if coincide {
                    let mut resultado = resultado_busqueda(
                        &slug, &item, "titulo", &["detalle", "telefono", "fecha", "hora"]);
                    resultado["seccion_nombre"] = seccion["nombre"].clone();
                    salida.push(resultado);
                }
            }
        }
        salida
    }

    fn insignias(&self, db: &Connection, yo: i64) -> Vec<Value> {
        // De la actividad del usuario; si la actividad antigua ya se podó,
        // los elementos actuales creados/hechos por él también cuentan.
        let de_actividad = |accion: &str, tipo: &str| -> i64 {
            db.query_row(
                "SELECT COUNT(*) FROM activity WHERE usuario_id=? AND accion=? AND tipo=?",
                params![yo, accion, tipo], |r| r.get(0)).unwrap_or(0)
        };
        let de_tabla = |sql: &str| -> i64 {
            db.query_row(sql, params![yo], |r| r.get(0)).unwrap_or(0)
        };
        let tareas = de_actividad("hecho", "tasks").max(de_tabla(
            "SELECT COUNT(*) FROM tasks WHERE completada=1 AND hecho_por=?"));
        let compra = de_actividad("hecho", "shopping").max(de_tabla(
            "SELECT COUNT(*) FROM shopping_items WHERE comprado=1 AND hecho_por=?"));
        let notas = de_actividad("crear", "notes").max(de_tabla(
            "SELECT COUNT(*) FROM notes WHERE creado_por=?"));
        let recordatorios = de_actividad("hecho", "reminders").max(de_tabla(
            "SELECT COUNT(*) FROM reminders WHERE hecho_por=?"));
        let secciones = de_actividad("seccion", "familia").max(de_tabla(
            "SELECT COUNT(*) FROM sections WHERE creado_por=? AND es_sistema=0"));
        let definiciones: [(&str, &str, &str, &str, i64, i64); 8] = [
            ("primera-tarea", "Primera tarea", "✅",
             "Completa tu primera tarea.", tareas, 1),
            ("tareas-10", "Manos a la obra", "🧹",
             "Completa 10 tareas.", tareas, 10),
            ("tareas-50", "Imparable", "🏆",
             "Completa 50 tareas.", tareas, 50),
            ("compra-10", "A la compra", "🛒",
             "Marca 10 cosas como compradas.", compra, 10),
            ("compra-50", "Despensa llena", "🧺",
             "Marca 50 cosas como compradas.", compra, 50),
            ("notas-5", "Notas en la nevera", "📝",
             "Pega 5 notas para la familia.", notas, 5),
            ("recordatorios-10", "Sin olvidar nada", "⏰",
             "Marca 10 recordatorios como hechos.", recordatorios, 10),
            ("seccion-1", "A tu manera", "🧩",
             "Crea una sección personalizada.", secciones, 1),
        ];
        definiciones.iter().map(|(id, nombre, icono, descripcion, progreso, meta)| {
            json!({
                "id": id, "nombre": nombre, "icono": icono,
                "descripcion": descripcion,
                "conseguida": progreso >= meta,
                "progreso": (*progreso).min(*meta),
                "meta": meta,
            })
        }).collect()
    }

    /// Duplica un recurso: copia al final, sin marcar hecho, creada por
    /// quien duplica. La nota copia el color pero no la foto adjunta.
    fn duplicar_recurso(
        &self,
        db: &Connection,
        rec: &Recurso,
        id: i64,
        actor: i64,
    ) -> Resultado<Value> {
        let actual = self.fila_json(db, rec.tabla, id)?;
        let mut cuerpo = Map::new();
        for campo in rec.campos {
            if let Some(v) = actual.get(*campo) {
                cuerpo.insert(campo.to_string(), v.clone());
            }
        }
        let mut datos = self.validar_recurso(rec.ruta, &cuerpo, None)?;
        for campo in ["comprado", "completada"] {
            if datos.contains_key(campo) {
                datos.insert(campo.into(), json!(false));
            }
        }
        let item = self.crear_recurso(db, rec, &datos, actor)?;
        self.registrar_actividad(
            db, actor, "duplicar", rec.ruta, &texto_actividad("duplicar", rec.ruta, &item));
        Ok(item)
    }

    // -- 0.6.0: sorteos, menú semanal, vencimientos y tiempo -----------------
    fn periodo_sorteo(frecuencia: &str) -> String {
        let hoy = Local::now().date_naive();
        match frecuencia {
            "semanal" => {
                let lunes = hoy - chrono::Duration::days(hoy.weekday().num_days_from_monday() as i64);
                format!("semana-{}", lunes.format("%Y-%m-%d"))
            }
            "manual" => format!("manual-{}", Local::now().format("%Y-%m-%dT%H:%M:%S")),
            _ => format!("dia-{}", hoy.format("%Y-%m-%d")),
        }
    }

    fn participantes_sorteo(&self, db: &Connection, sorteo_id: i64) -> Vec<i64> {
        let mut stmt = match db.prepare(
            "SELECT user_id FROM sorteo_participantes WHERE sorteo_id=? ORDER BY orden ASC, user_id ASC") {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let filas = stmt.query_map(params![sorteo_id], |r| r.get::<_, i64>(0));
        filas.map(|f| f.filter_map(|x| x.ok()).collect()).unwrap_or_default()
    }

    fn elegir_sorteo(&self, db: &Connection, sorteo: &Value, excluir: Option<i64>) -> Option<i64> {
        let sid = sorteo["id"].as_i64()?;
        let participantes = self.participantes_sorteo(db, sid);
        if participantes.is_empty() {
            return None;
        }
        // Al rehacer, si hay más gente, no vuelve a tocar a la misma persona.
        let participantes: Vec<i64> = if participantes.len() > 1 {
            participantes.into_iter().filter(|uid| Some(*uid) != excluir).collect()
        } else {
            participantes
        };
        let candidatos: Vec<i64> = if sorteo["modo"].as_str() == Some("rueda") {
            // Rueda justa: toca a quien menos veces le ha tocado (solo
            // cuentan resultados vigentes); el empate lo rompe el azar.
            let conteos: Vec<(i64, i64)> = participantes.iter().map(|uid| {
                let n: i64 = db.query_row(
                    "SELECT COUNT(*) FROM sorteo_resultados
                     WHERE sorteo_id=? AND user_id=? AND estado='vigente'",
                    params![sid, uid], |r| r.get(0)).unwrap_or(0);
                (*uid, n)
            }).collect();
            let minimo = conteos.iter().map(|(_, n)| *n).min().unwrap_or(0);
            conteos.into_iter().filter(|(_, n)| *n == minimo).map(|(uid, _)| uid).collect()
        } else {
            participantes
        };
        let azar = aleatorio(8);
        let mut numero = 0u64;
        for b in azar {
            numero = (numero << 8) | b as u64;
        }
        Some(candidatos[(numero % candidatos.len() as u64) as usize])
    }

    fn crear_resultado_sorteo(
        &self, db: &Connection, sorteo: &Value, actor: i64,
    ) -> Resultado<Value> {
        let sid = sorteo["id"].as_i64().unwrap_or(0);
        let frecuencia = sorteo["frecuencia"].as_str().unwrap_or("diaria");
        let periodo = Self::periodo_sorteo(frecuencia);
        let anterior: Option<i64> = db.query_row(
            "SELECT user_id FROM sorteo_resultados
             WHERE sorteo_id=? AND estado='vigente' ORDER BY id DESC LIMIT 1",
            params![sid], |r| r.get::<_, Option<i64>>(0))
            .optional().ok().flatten().flatten();
        if frecuencia != "manual" {
            let _ = db.execute(
                "UPDATE sorteo_resultados SET estado='sustituido'
                 WHERE sorteo_id=? AND periodo=? AND estado='vigente'",
                params![sid, periodo]);
        }
        let elegido = self.elegir_sorteo(db, sorteo, anterior)
            .ok_or_else(|| ErrorApi::mal("Este sorteo no tiene participantes. Edítalo y elige quién entra."))?;
        db.execute(
            "INSERT INTO sorteo_resultados(sorteo_id, periodo, fecha, user_id, creado_por)
             VALUES(?,?,?,?,?)",
            params![sid, periodo, Local::now().format("%Y-%m-%d").to_string(), elegido,
                    if actor > 0 { Some(actor) } else { None }],
        ).map_err(|_| ErrorApi::mal("No se ha podido guardar el sorteo."))?;
        let id = db.last_insert_rowid();
        self.resultado_sorteo_json(db, id)
    }

    fn resultado_sorteo_json(&self, db: &Connection, id: i64) -> Resultado<Value> {
        let mut resultado = self.fila_json(db, "sorteo_resultados", id)?;
        let uid = resultado["user_id"].as_i64();
        let persona = uid.and_then(|u| {
            db.query_row(
                "SELECT nombre, color, (foto IS NOT NULL) FROM users WHERE id=?",
                params![u],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?,
                        r.get::<_, i64>(2)? != 0)),
            ).optional().ok().flatten()
        });
        let (nombre, color, foto) = persona
            .unwrap_or_else(|| ("Casa".into(), "#64748b".into(), false));
        resultado["elegido_nombre"] = json!(nombre);
        resultado["elegido_color"] = json!(color);
        resultado["elegido_tiene_foto"] = json!(foto);
        Ok(resultado)
    }

    fn asegurar_sorteo_defecto(&self, db: &Connection, actor: i64) {
        // Migra el antiguo «¿Quién friega hoy?» (solo vivía en pantalla, sin
        // historial guardado) a un sorteo de verdad la primera vez que hay
        // personas en la casa. Si ya hay sorteos, no se toca nada.
        let n: i64 = db.query_row("SELECT COUNT(*) FROM sorteos", [], |r| r.get(0)).unwrap_or(0);
        let usuarios: Vec<i64> = {
            let mut stmt = match db.prepare("SELECT id FROM users ORDER BY id ASC") {
                Ok(s) => s,
                Err(_) => return,
            };
            let filas = stmt.query_map([], |r| r.get::<_, i64>(0));
            filas.map(|f| f.filter_map(|x| x.ok()).collect()).unwrap_or_default()
        };
        if n > 0 || usuarios.is_empty() {
            return;
        }
        if db.execute(
            "INSERT INTO sorteos(nombre, icono, color, frecuencia, modo, orden, creado_por)
             VALUES('¿Quién friega hoy?', '🍽️', '#0ea5e9', 'diaria', 'rueda', 1, ?)",
            params![if actor > 0 { Some(actor) } else { None }],
        ).is_ok() {
            let sid = db.last_insert_rowid();
            for (i, uid) in usuarios.iter().enumerate() {
                let _ = db.execute(
                    "INSERT INTO sorteo_participantes(sorteo_id, user_id, orden) VALUES(?,?,?)",
                    params![sid, uid, i as i64]);
            }
        }
    }

    fn sorteo_json(&self, db: &Connection, id: i64, actor: i64, historial: bool) -> Resultado<Value> {
        let mut sorteo = self.fila_json(db, "sorteos", id)?;
        let frecuencia = sorteo["frecuencia"].as_str().unwrap_or("diaria").to_string();
        let periodo = Self::periodo_sorteo(&frecuencia);
        // Diario/semanal: si aún no hay resultado de este periodo, se sortea
        // solo al abrir (rueda justa o azar según su modo).
        let actual_id: Option<i64> = if frecuencia == "manual" {
            db.query_row(
                "SELECT id FROM sorteo_resultados WHERE sorteo_id=? AND estado='vigente'
                 ORDER BY id DESC LIMIT 1", params![id], |r| r.get(0))
                .optional().ok().flatten()
        } else {
            let existente: Option<i64> = db.query_row(
                "SELECT id FROM sorteo_resultados
                 WHERE sorteo_id=? AND periodo=? AND estado='vigente'
                 ORDER BY id DESC LIMIT 1", params![id, periodo], |r| r.get(0))
                .optional().ok().flatten();
            match existente {
                Some(rid) => Some(rid),
                None => {
                    if self.participantes_sorteo(db, id).is_empty() {
                        None
                    } else {
                        self.crear_resultado_sorteo(db, &sorteo.clone(), actor)
                            .ok().and_then(|r| r["id"].as_i64())
                    }
                }
            }
        };
        sorteo["participantes"] = json!(self.participantes_sorteo(db, id));
        sorteo["actual"] = match actual_id {
            Some(rid) => self.resultado_sorteo_json(db, rid).unwrap_or(Value::Null),
            None => Value::Null,
        };
        if historial {
            let mut stmt = db.prepare(
                "SELECT id FROM sorteo_resultados WHERE sorteo_id=?
                 ORDER BY id DESC LIMIT 30").expect("historial sorteos");
            let ids: Vec<i64> = stmt.query_map(params![id], |r| r.get(0))
                .map(|f| f.filter_map(|x| x.ok()).collect()).unwrap_or_default();
            sorteo["historial"] = json!(ids.iter()
                .filter_map(|rid| self.resultado_sorteo_json(db, *rid).ok())
                .collect::<Vec<Value>>());
        }
        Ok(sorteo)
    }

    fn listar_sorteos(&self, db: &Connection, actor: i64, historial: bool) -> Vec<Value> {
        self.asegurar_sorteo_defecto(db, actor);
        self.listar(db, "sorteos", "orden ASC, id ASC").iter()
            .filter_map(|s| s["id"].as_i64())
            .filter_map(|id| self.sorteo_json(db, id, actor, historial).ok())
            .collect()
    }

    fn validar_sorteo(
        &self, db: &Connection, body: &Map<String, Value>, actual: Option<&Value>,
    ) -> Resultado<Map<String, Value>> {
        solo_campos(body, &["nombre", "icono", "color", "frecuencia", "modo",
                            "visible", "participantes"])?;
        let mut datos = Map::new();
        let texto_campo = |campo: &str, maximo: usize, obligatorio: bool| -> Resultado<Option<String>> {
            if body.contains_key(campo) {
                Ok(Some(texto(body, campo, maximo, obligatorio)?))
            } else if actual.is_none() && obligatorio {
                Err(ErrorApi::mal(format!("El campo «{campo}» es obligatorio.")))
            } else {
                Ok(None)
            }
        };
        if let Some(nombre) = texto_campo("nombre", 60, true)? {
            datos.insert("nombre".into(), json!(nombre));
        }
        if let Some(icono) = texto_campo("icono", 8, false)? {
            datos.insert("icono".into(),
                         json!(if icono.is_empty() { "🎲".into() } else { icono }));
        }
        if body.contains_key("color") {
            let color = texto(body, "color", 20, true)?;
            datos.insert("color".into(), json!(validar_color(&color)?));
        }
        for (campo, opciones) in [
            ("frecuencia", &["diaria", "semanal", "manual"][..]),
            ("modo", &["rueda", "azar"][..]),
        ] {
            if body.contains_key(campo) {
                let valor = texto(body, campo, 20, true)?;
                if !opciones.contains(&valor.as_str()) {
                    return Err(ErrorApi::mal(format!(
                        "El campo «{campo}» debe ser uno de: {}.", opciones.join(", "))));
                }
                datos.insert(campo.into(), json!(valor));
            }
        }
        if body.contains_key("visible") {
            datos.insert("visible".into(), json!(booleano(body, "visible", true)?));
        }
        if body.contains_key("participantes") || actual.is_none() {
            let lista = body.get("participantes").and_then(|v| v.as_array())
                .ok_or_else(|| ErrorApi::mal(
                    "Elige quién entra en el sorteo (participantes)."))?;
            let mut participantes: Vec<i64> = Vec::new();
            for v in lista {
                let uid = v.as_i64().ok_or_else(|| ErrorApi::mal(
                    "Los participantes deben ser personas de la casa."))?;
                let existe: bool = db.query_row(
                    "SELECT COUNT(*) FROM users WHERE id=?", params![uid],
                    |r| r.get::<_, i64>(0)).unwrap_or(0) > 0;
                if !existe {
                    return Err(ErrorApi::mal(
                        "Un participante no es una persona de la casa."));
                }
                if !participantes.contains(&uid) {
                    participantes.push(uid);
                }
            }
            if participantes.is_empty() || participantes.len() > 20 {
                return Err(ErrorApi::mal(
                    "El sorteo necesita entre 1 y 20 participantes."));
            }
            datos.insert("participantes".into(), json!(participantes));
        }
        Ok(datos)
    }

    fn guardar_participantes(&self, db: &Connection, sorteo_id: i64, datos: &Map<String, Value>) {
        if let Some(lista) = datos.get("participantes").and_then(|v| v.as_array()) {
            let _ = db.execute("DELETE FROM sorteo_participantes WHERE sorteo_id=?",
                               params![sorteo_id]);
            for (i, uid) in lista.iter().enumerate() {
                if let Some(uid) = uid.as_i64() {
                    let _ = db.execute(
                        "INSERT INTO sorteo_participantes(sorteo_id, user_id, orden)
                         VALUES(?,?,?)", params![sorteo_id, uid, i as i64]);
                }
            }
        }
    }

    fn config_tiempo(&self, db: &Connection) -> Value {
        let guardada: Option<String> = db.query_row(
            "SELECT valor FROM settings WHERE clave='tiempo'", [], |r| r.get(0))
            .optional().ok().flatten();
        if let Some(texto_cfg) = guardada {
            if let Ok(valor) = serde_json::from_str::<Value>(&texto_cfg) {
                if valor.is_object() {
                    return valor;
                }
            }
        }
        json!({"ciudad": "", "latitud": Value::Null, "longitud": Value::Null})
    }

    fn rutas_casa(
        &self, pet: &Peticion, ruta: &str, db: &Connection, yo: i64, es_admin: bool,
    ) -> Resultado<Option<Respuesta>> {
        let metodo = pet.metodo.as_str();
        let prohibido = || Respuesta::error(
            403, "Solo la persona administradora puede hacer eso.");

        // ---- Sorteos -----------------------------------------------------
        if ruta == "/api/sorteos" {
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(200, json!({
                    "ok": true, "items": self.listar_sorteos(db, yo, true)})),
                "POST" => {
                    if !es_admin { prohibido() } else {
                        let body = self.cuerpo_json(pet, MAX_BODY)?;
                        let datos = self.validar_sorteo(db, &body, None)?;
                        let orden = self.siguiente_orden(db, "sorteos", None);
                        db.execute(
                            "INSERT INTO sorteos(nombre, icono, color, frecuencia, modo,
                                                 visible, orden, creado_por)
                             VALUES(?,?,?,?,?,?,?,?)",
                            params![
                                datos["nombre"].as_str().unwrap_or("Sorteo"),
                                datos.get("icono").and_then(|v| v.as_str()).unwrap_or("🎲"),
                                datos.get("color").and_then(|v| v.as_str()).unwrap_or("#0ea5e9"),
                                datos.get("frecuencia").and_then(|v| v.as_str()).unwrap_or("diaria"),
                                datos.get("modo").and_then(|v| v.as_str()).unwrap_or("rueda"),
                                datos.get("visible").and_then(|v| v.as_bool()).unwrap_or(true) as i64,
                                orden, yo],
                        ).map_err(|_| ErrorApi::mal("No se ha podido crear el sorteo."))?;
                        let id = db.last_insert_rowid();
                        self.guardar_participantes(db, id, &datos);
                        let item = self.sorteo_json(db, id, yo, true)?;
                        self.registrar_actividad(db, yo, "crear", "sorteos",
                            &format!("ha creado el sorteo «{}»",
                                     item["nombre"].as_str().unwrap_or("")));
                        Respuesta::json(201, json!({"ok": true, "item": item}))
                    }
                }
                _ => self.metodo_no_permitido(&["GET", "POST"]),
            }));
        }
        if ruta == "/api/sorteos/orden" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            if !es_admin {
                return Ok(Some(prohibido()));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            let ids = self.ids_de_orden(&body)?;
            for (i, id) in ids.iter().enumerate() {
                let _ = db.execute("UPDATE sorteos SET orden=? WHERE id=?",
                                   params![i as i64 + 1, id]);
            }
            return Ok(Some(Respuesta::json(200, json!({
                "ok": true, "items": self.listar_sorteos(db, yo, true)}))));
        }
        if let Some(resto) = ruta.strip_prefix("/api/sorteos/") {
            let partes: Vec<&str> = resto.split('/').collect();
            if let Ok(id) = partes[0].parse::<i64>() {
                if partes.len() == 1 {
                    return Ok(Some(match metodo {
                        "GET" => Respuesta::json(200, json!({
                            "ok": true, "item": self.sorteo_json(db, id, yo, true)?})),
                        "PATCH" => {
                            if !es_admin { prohibido() } else {
                                let actual = self.fila_json(db, "sorteos", id)?;
                                let body = self.cuerpo_json(pet, MAX_BODY)?;
                                let datos = self.validar_sorteo(db, &body, Some(&actual))?;
                                for campo in ["nombre", "icono", "color", "frecuencia", "modo"] {
                                    if let Some(v) = datos.get(campo).and_then(|v| v.as_str()) {
                                        let _ = db.execute(
                                            &format!("UPDATE sorteos SET {campo}=? WHERE id=?"),
                                            params![v, id]);
                                    }
                                }
                                if let Some(visible) = datos.get("visible").and_then(|v| v.as_bool()) {
                                    let _ = db.execute(
                                        "UPDATE sorteos SET visible=? WHERE id=?",
                                        params![visible as i64, id]);
                                }
                                self.guardar_participantes(db, id, &datos);
                                Respuesta::json(200, json!({
                                    "ok": true, "item": self.sorteo_json(db, id, yo, true)?}))
                            }
                        }
                        "DELETE" => {
                            if !es_admin { prohibido() } else {
                                let actual = self.fila_json(db, "sorteos", id)?;
                                db.execute("DELETE FROM sorteos WHERE id=?", params![id])
                                    .map_err(|_| ErrorApi::mal("No se ha podido borrar."))?;
                                self.registrar_actividad(db, yo, "borrar", "sorteos",
                                    &format!("ha borrado el sorteo «{}»",
                                             actual["nombre"].as_str().unwrap_or("")));
                                Respuesta::json(200, json!({"ok": true}))
                            }
                        }
                        _ => self.metodo_no_permitido(&["GET", "PATCH", "DELETE"]),
                    }));
                }
                if partes.len() == 2 && (partes[1] == "sortear" || partes[1] == "hecho") {
                    if metodo != "POST" {
                        return Ok(Some(self.metodo_no_permitido(&["POST"])));
                    }
                    let sorteo = self.sorteo_json(db, id, yo, true)?;
                    let actual = &sorteo["actual"];
                    let elegido = actual["user_id"].as_i64();
                    if partes[1] == "sortear" {
                        // Rehacer: admin o la persona a la que le había tocado.
                        // En manual sin resultado, cualquier participante.
                        let participantes = self.participantes_sorteo(db, id);
                        let puede = es_admin || elegido == Some(yo)
                            || (actual.is_null() && participantes.contains(&yo));
                        if !puede {
                            return Ok(Some(Respuesta::error(403,
                                "Solo puede rehacer el sorteo la persona administradora o a quien le había tocado.")));
                        }
                        let base = self.fila_json(db, "sorteos", id)?;
                        let resultado = self.crear_resultado_sorteo(db, &base, yo)?;
                        self.registrar_actividad(db, yo, "sortear", "sorteos",
                            &format!("ha sorteado «{}»: le toca a {}",
                                     sorteo["nombre"].as_str().unwrap_or(""),
                                     resultado["elegido_nombre"].as_str().unwrap_or("")));
                        return Ok(Some(Respuesta::json(200, json!({
                            "ok": true, "item": self.sorteo_json(db, id, yo, true)?,
                            "resultado": resultado}))));
                    }
                    // hecho: quien lo marca queda registrado en el historial.
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, &["hecho"])?;
                    let hecho = booleano(&body, "hecho", true)?;
                    let resultado_id = actual["id"].as_i64()
                        .ok_or_else(|| ErrorApi::mal(
                            "Todavía no hay resultado: sortea primero."))?;
                    if hecho {
                        let _ = db.execute(
                            "UPDATE sorteo_resultados
                             SET hecho=1, hecho_por=?, hecho_en=datetime('now') WHERE id=?",
                            params![yo, resultado_id]);
                        self.registrar_actividad(db, yo, "hecho", "sorteos",
                            &format!("ha hecho «{}»",
                                     sorteo["nombre"].as_str().unwrap_or("")));
                    } else {
                        let _ = db.execute(
                            "UPDATE sorteo_resultados
                             SET hecho=0, hecho_por=NULL, hecho_en=NULL WHERE id=?",
                            params![resultado_id]);
                    }
                    return Ok(Some(Respuesta::json(200, json!({
                        "ok": true, "item": self.sorteo_json(db, id, yo, true)?}))));
                }
            }
        }

        // ---- Menú semanal -------------------------------------------------
        if ruta == "/api/menu" {
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(200, json!({
                    "ok": true,
                    "items": self.listar(db, "menu_semanal", "dia ASC, momento ASC")})),
                "PUT" | "POST" => {
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, &["dia", "momento", "plato", "ingredientes"])?;
                    let dia = body.get("dia").and_then(|v| v.as_i64())
                        .filter(|d| (0..=6).contains(d))
                        .ok_or_else(|| ErrorApi::mal("Elige un día de la semana."))?;
                    let momento = texto(&body, "momento", 20, true)?;
                    if !["comida", "cena"].contains(&momento.as_str()) {
                        return Err(ErrorApi::mal("El momento debe ser comida o cena."));
                    }
                    let plato = texto(&body, "plato", 120, true)?;
                    let ingredientes = texto(&body, "ingredientes", 1000, false)?;
                    db.execute(
                        "INSERT INTO menu_semanal(dia, momento, plato, ingredientes, creado_por)
                         VALUES(?,?,?,?,?)
                         ON CONFLICT(dia, momento) DO UPDATE SET
                            plato=excluded.plato, ingredientes=excluded.ingredientes,
                            creado_por=excluded.creado_por,
                            actualizado_en=datetime('now')",
                        params![dia, momento, plato, ingredientes, yo],
                    ).map_err(|_| ErrorApi::mal("No se ha podido guardar el menú."))?;
                    let id: i64 = db.query_row(
                        "SELECT id FROM menu_semanal WHERE dia=? AND momento=?",
                        params![dia, momento], |r| r.get(0)).unwrap_or(0);
                    let item = self.fila_json(db, "menu_semanal", id)?;
                    self.registrar_actividad(db, yo, "crear", "menu",
                        &format!("ha puesto en el menú «{plato}»"));
                    Respuesta::json(200, json!({"ok": true, "item": item}))
                }
                _ => self.metodo_no_permitido(&["GET", "PUT"]),
            }));
        }
        if ruta == "/api/menu/a-compra" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &["dia"])?;
            let dia = match body.get("dia") {
                None | Some(Value::Null) => None,
                Some(v) => Some(v.as_i64().filter(|d| (0..=6).contains(d))
                    .ok_or_else(|| ErrorApi::mal("Elige un día de la semana."))?),
            };
            let mut anadidos: Vec<String> = Vec::new();
            for item in self.listar(db, "menu_semanal", "dia ASC, momento ASC") {
                if let Some(d) = dia {
                    if item["dia"].as_i64() != Some(d) {
                        continue;
                    }
                }
                let ingredientes = item["ingredientes"].as_str().unwrap_or("");
                for trozo in ingredientes.split(|c| c == '\n' || c == ',' || c == ';') {
                    let nombre = trozo.trim().trim_start_matches(['-', '•', ' ']).trim();
                    if nombre.is_empty() || nombre.chars().count() > 120 {
                        continue;
                    }
                    let ya: bool = db.query_row(
                        "SELECT COUNT(*) FROM shopping_items
                         WHERE comprado=0 AND lower(nombre)=lower(?)",
                        params![nombre], |r| r.get::<_, i64>(0)).unwrap_or(0) > 0;
                    if ya {
                        continue;
                    }
                    let orden = self.siguiente_orden(db, "shopping_items", None);
                    if db.execute(
                        "INSERT INTO shopping_items(nombre, categoria, orden, creado_por)
                         VALUES(?, 'Menú', ?, ?)", params![nombre, orden, yo]).is_ok() {
                        anadidos.push(nombre.to_string());
                    }
                }
            }
            if !anadidos.is_empty() {
                self.registrar_actividad(db, yo, "crear", "shopping",
                    &format!("ha pasado {} ingredientes del menú a la compra",
                             anadidos.len()));
            }
            return Ok(Some(Respuesta::json(200, json!({
                "ok": true, "anadidos": anadidos}))));
        }
        if let Some(resto) = ruta.strip_prefix("/api/menu/") {
            if let Ok(id) = resto.parse::<i64>() {
                if metodo != "DELETE" {
                    return Ok(Some(self.metodo_no_permitido(&["DELETE"])));
                }
                let _ = self.fila_json(db, "menu_semanal", id)?;
                db.execute("DELETE FROM menu_semanal WHERE id=?", params![id])
                    .map_err(|_| ErrorApi::mal("No se ha podido borrar."))?;
                return Ok(Some(Respuesta::json(200, json!({"ok": true}))));
            }
        }

        // ---- Casa al día: vencimientos ------------------------------------
        if ruta == "/api/vencimientos" {
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(200, json!({
                    "ok": true,
                    "items": self.listar(db, "vencimientos",
                                         "fecha ASC, orden ASC, id ASC")})),
                "POST" => {
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    let datos = self.validar_vencimiento(&body, None)?;
                    let orden = self.siguiente_orden(db, "vencimientos", None);
                    db.execute(
                        "INSERT INTO vencimientos(titulo, categoria, fecha, nota,
                                                  avisar_dias, renovar_meses, orden, creado_por)
                         VALUES(?,?,?,?,?,?,?,?)",
                        params![
                            datos["titulo"].as_str().unwrap_or(""),
                            datos.get("categoria").and_then(|v| v.as_str()).unwrap_or("Casa"),
                            datos["fecha"].as_str().unwrap_or(""),
                            datos.get("nota").and_then(|v| v.as_str()).unwrap_or(""),
                            datos.get("avisar_dias").and_then(|v| v.as_i64()).unwrap_or(30),
                            datos.get("renovar_meses").and_then(|v| v.as_i64()).unwrap_or(12),
                            orden, yo],
                    ).map_err(|_| ErrorApi::mal("No se ha podido guardar."))?;
                    let item = self.fila_json(db, "vencimientos", db.last_insert_rowid())?;
                    self.registrar_actividad(db, yo, "crear", "casa",
                        &format!("ha añadido a Casa al día «{}»",
                                 item["titulo"].as_str().unwrap_or("")));
                    Respuesta::json(201, json!({"ok": true, "item": item}))
                }
                _ => self.metodo_no_permitido(&["GET", "POST"]),
            }));
        }
        if ruta == "/api/vencimientos/orden" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            let ids = self.ids_de_orden(&body)?;
            for (i, id) in ids.iter().enumerate() {
                let _ = db.execute("UPDATE vencimientos SET orden=? WHERE id=?",
                                   params![i as i64 + 1, id]);
            }
            return Ok(Some(Respuesta::json(200, json!({"ok": true}))));
        }
        if let Some(resto) = ruta.strip_prefix("/api/vencimientos/") {
            let partes: Vec<&str> = resto.split('/').collect();
            if let Ok(id) = partes[0].parse::<i64>() {
                if partes.len() == 1 {
                    return Ok(Some(match metodo {
                        "PATCH" => {
                            let actual = self.fila_json(db, "vencimientos", id)?;
                            let body = self.cuerpo_json(pet, MAX_BODY)?;
                            let datos = self.validar_vencimiento(&body, Some(&actual))?;
                            for campo in ["titulo", "categoria", "fecha", "nota"] {
                                if let Some(v) = datos.get(campo).and_then(|v| v.as_str()) {
                                    let _ = db.execute(
                                        &format!("UPDATE vencimientos SET {campo}=? WHERE id=?"),
                                        params![v, id]);
                                }
                            }
                            for campo in ["avisar_dias", "renovar_meses"] {
                                if let Some(v) = datos.get(campo).and_then(|v| v.as_i64()) {
                                    let _ = db.execute(
                                        &format!("UPDATE vencimientos SET {campo}=? WHERE id=?"),
                                        params![v, id]);
                                }
                            }
                            Respuesta::json(200, json!({
                                "ok": true, "item": self.fila_json(db, "vencimientos", id)?}))
                        }
                        "DELETE" => {
                            let _ = self.fila_json(db, "vencimientos", id)?;
                            db.execute("DELETE FROM vencimientos WHERE id=?", params![id])
                                .map_err(|_| ErrorApi::mal("No se ha podido borrar."))?;
                            Respuesta::json(200, json!({"ok": true}))
                        }
                        _ => self.metodo_no_permitido(&["PATCH", "DELETE"]),
                    }));
                }
                if partes.len() == 2 && metodo == "POST"
                    && (partes[1] == "renovar" || partes[1] == "duplicar") {
                    let actual = self.fila_json(db, "vencimientos", id)?;
                    if partes[1] == "duplicar" {
                        let orden = self.siguiente_orden(db, "vencimientos", None);
                        db.execute(
                            "INSERT INTO vencimientos(titulo, categoria, fecha, nota,
                                                      avisar_dias, renovar_meses, orden, creado_por)
                             VALUES(?,?,?,?,?,?,?,?)",
                            params![
                                actual["titulo"].as_str().unwrap_or(""),
                                actual["categoria"].as_str().unwrap_or("Casa"),
                                actual["fecha"].as_str().unwrap_or(""),
                                actual["nota"].as_str().unwrap_or(""),
                                actual["avisar_dias"].as_i64().unwrap_or(30),
                                actual["renovar_meses"].as_i64().unwrap_or(12),
                                orden, yo],
                        ).map_err(|_| ErrorApi::mal("No se ha podido duplicar."))?;
                        return Ok(Some(Respuesta::json(201, json!({
                            "ok": true,
                            "item": self.fila_json(db, "vencimientos", db.last_insert_rowid())?}))));
                    }
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, &["meses"])?;
                    let meses = match body.get("meses") {
                        None | Some(Value::Null) =>
                            actual["renovar_meses"].as_i64().unwrap_or(12),
                        Some(v) => v.as_i64().filter(|m| (1..=120).contains(m))
                            .ok_or_else(|| ErrorApi::mal(
                                "Los meses de renovación deben estar entre 1 y 120."))?,
                    };
                    let fecha = NaiveDate::parse_from_str(
                        actual["fecha"].as_str().unwrap_or(""), "%Y-%m-%d")
                        .map_err(|_| ErrorApi::mal("La fecha guardada no es válida."))?;
                    // Renovar desde hoy si ya venció; si no, desde su fecha.
                    let base = fecha.max(Local::now().date_naive());
                    let nueva = sumar_meses(base, meses);
                    let _ = db.execute(
                        "UPDATE vencimientos SET fecha=?, hecho_por=? WHERE id=?",
                        params![nueva.format("%Y-%m-%d").to_string(), yo, id]);
                    self.registrar_actividad(db, yo, "hecho", "casa",
                        &format!("ha renovado «{}» hasta el {}",
                                 actual["titulo"].as_str().unwrap_or(""),
                                 nueva.format("%d/%m/%Y")));
                    return Ok(Some(Respuesta::json(200, json!({
                        "ok": true, "item": self.fila_json(db, "vencimientos", id)?}))));
                }
            }
        }

        // ---- Tiempo de hoy (ciudad; el pronóstico lo pide el navegador) ---
        if ruta == "/api/tiempo" {
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(200, json!({
                    "ok": true, "tiempo": self.config_tiempo(db)})),
                "PUT" | "POST" | "PATCH" => {
                    if !es_admin { prohibido() } else {
                        let body = self.cuerpo_json(pet, MAX_BODY)?;
                        solo_campos(&body, &["ciudad", "latitud", "longitud"])?;
                        let ciudad = texto(&body, "ciudad", 80, false)?;
                        let numero = |campo: &str, min: f64, max: f64| -> Resultado<Option<f64>> {
                            match body.get(campo) {
                                None | Some(Value::Null) => Ok(None),
                                Some(v) => match v.as_f64() {
                                    Some(n) if n.is_finite() && n >= min && n <= max => Ok(Some(n)),
                                    _ => Err(ErrorApi::mal(format!(
                                        "El campo «{campo}» no es válido."))),
                                },
                            }
                        };
                        let latitud = numero("latitud", -90.0, 90.0)?;
                        let longitud = numero("longitud", -180.0, 180.0)?;
                        if ciudad.is_empty() && (latitud.is_some() || longitud.is_some()) {
                            return Err(ErrorApi::mal("Escribe primero la ciudad."));
                        }
                        if !ciudad.is_empty() && (latitud.is_none() || longitud.is_none()) {
                            return Err(ErrorApi::mal(
                                "Elige la ciudad de la lista para guardar su ubicación."));
                        }
                        let config = json!({"ciudad": ciudad, "latitud": latitud,
                                            "longitud": longitud});
                        db.execute(
                            "INSERT INTO settings(clave, valor) VALUES('tiempo', ?)
                             ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor",
                            params![config.to_string()],
                        ).map_err(|_| ErrorApi::mal("No se ha podido guardar la ciudad."))?;
                        Respuesta::json(200, json!({"ok": true, "tiempo": config}))
                    }
                }
                _ => self.metodo_no_permitido(&["GET", "PUT"]),
            }));
        }
        Ok(None)
    }

    fn validar_vencimiento(
        &self, body: &Map<String, Value>, actual: Option<&Value>,
    ) -> Resultado<Map<String, Value>> {
        solo_campos(body, &["titulo", "categoria", "fecha", "nota",
                            "avisar_dias", "renovar_meses"])?;
        let mut datos = Map::new();
        if body.contains_key("titulo") || actual.is_none() {
            datos.insert("titulo".into(), json!(texto(body, "titulo", 120, true)?));
        }
        if body.contains_key("categoria") {
            let categoria = texto(body, "categoria", 40, false)?;
            datos.insert("categoria".into(),
                         json!(if categoria.is_empty() { "Casa".into() } else { categoria }));
        }
        if body.contains_key("fecha") || actual.is_none() {
            let fecha = body.get("fecha").cloned().unwrap_or(Value::Null);
            let fecha = fecha_valida(&fecha)?
                .ok_or_else(|| ErrorApi::mal("Elige la fecha de vencimiento."))?;
            datos.insert("fecha".into(), json!(fecha));
        }
        if body.contains_key("nota") {
            datos.insert("nota".into(), json!(texto(body, "nota", 300, false)?));
        }
        for (campo, min, max) in [("avisar_dias", 0, 365), ("renovar_meses", 1, 120)] {
            if body.contains_key(campo) {
                let valor = body[campo].as_i64().filter(|n| *n >= min && *n <= max)
                    .ok_or_else(|| ErrorApi::mal(format!(
                        "El campo «{campo}» debe estar entre {min} y {max}.")))?;
                datos.insert(campo.into(), json!(valor));
            }
        }
        Ok(datos)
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
                        if !["lista", "notas", "recordatorios", "contactos", "fechas"]
                            .contains(&plantilla.as_str())
                        {
                            return Err(ErrorApi::mal(
                                "Elige cómo funciona: lista, notas, recordatorios, contactos o fechas."));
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
        if ruta == "/api/secciones/orden" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            if !es_admin {
                return Ok(Some(Respuesta::error(
                    403, "Solo la persona administradora puede hacer eso.")));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            let ids = self.ids_de_orden(&body)?;
            self.aplicar_orden(db, "sections", &ids, None)?;
            return Ok(Some(Respuesta::json(
                200, json!({"ok": true, "items": self.listar_secciones(db)}))));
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
                        let items = self.listar_genericos(db, seccion_id);
                        Respuesta::json(200, json!({"ok": true, "seccion": seccion, "items": items}))
                    }
                    "POST" => {
                        let body = self.cuerpo_json(pet, MAX_BODY)?;
                        solo_campos(&body, &["titulo", "detalle", "hora", "telefono", "fecha"])?;
                        let datos = validar_item_generico(&seccion, &body, None)?;
                        let orden = self.siguiente_orden(db, "generic_items", Some(seccion_id));
                        db.execute(
                            "INSERT INTO generic_items(section_id, titulo, detalle, hora, telefono, fecha, creado_por, orden)
                             VALUES(?,?,?,?,?,?,?,?)",
                            params![seccion_id, datos.0, datos.1, datos.2, datos.3, datos.4, yo, orden],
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
            if partes.len() == 3 && partes[2] == "orden" {
                if metodo != "POST" {
                    return Ok(Some(self.metodo_no_permitido(&["POST"])));
                }
                let body = self.cuerpo_json(pet, MAX_BODY)?;
                let ids = self.ids_de_orden(&body)?;
                self.aplicar_orden(db, "generic_items", &ids, Some(seccion_id))?;
                return Ok(Some(Respuesta::json(200, json!({
                    "ok": true, "items": self.listar_genericos(db, seccion_id)
                }))));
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
            if partes.len() == 4 && partes[3] == "duplicar" {
                if metodo != "POST" {
                    return Ok(Some(self.metodo_no_permitido(&["POST"])));
                }
                let body = self.cuerpo_json(pet, MAX_BODY)?;
                solo_campos(&body, &[])?;
                let actual = self.item_generico(db, item_id)?;
                let orden = self.siguiente_orden(db, "generic_items", Some(seccion_id));
                db.execute(
                    "INSERT INTO generic_items(section_id, titulo, detalle, hora, telefono,
                                               fecha, creado_por, orden)
                     VALUES(?,?,?,?,?,?,?,?)",
                    params![seccion_id, actual["titulo"].as_str(),
                            actual["detalle"].as_str(), actual["hora"].as_str(),
                            actual["telefono"].as_str(), actual["fecha"].as_str(),
                            yo, orden],
                ).map_err(|_| ErrorApi::mal("No se ha podido guardar."))?;
                let item = self.item_generico(db, db.last_insert_rowid())?;
                self.registrar_actividad(db, yo, "duplicar", partes[0],
                    &format!("duplicó «{}» en {}",
                        item["titulo"].as_str().unwrap_or(""),
                        seccion["nombre"].as_str().unwrap_or("")));
                return Ok(Some(Respuesta::json(200, json!({"ok": true, "item": item}))));
            }
            if partes.len() != 3 {
                return Ok(None);
            }
            return Ok(Some(match metodo {
                "GET" => Respuesta::json(200, json!({"ok": true, "item": self.item_generico(db, item_id)?})),
                "PATCH" | "PUT" => {
                    let body = self.cuerpo_json(pet, MAX_BODY)?;
                    solo_campos(&body, &["titulo", "detalle", "hora", "telefono", "fecha", "hecho"])?;
                    let actual = self.item_generico(db, item_id)?;
                    let datos = validar_item_generico(&seccion, &body, Some(&actual))?;
                    let hecho = booleano(&body, "hecho", actual["hecho"].as_bool().unwrap_or(false))?;
                    db.execute(
                        "UPDATE generic_items SET titulo=?, detalle=?, hora=?, telefono=?, fecha=?, hecho=?,
                         hecho_por=CASE WHEN ?=1 THEN COALESCE(hecho_por, ?) ELSE NULL END WHERE id=?",
                        params![datos.0, datos.1, datos.2, datos.3, datos.4, hecho as i64,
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
                solo_campos(&body, &["nombre", "icono", "color", "visible", "plantilla"])?;
                let nombre = match body.get("nombre") {
                    Some(_) => texto(&body, "nombre", 40, true)?,
                    None => seccion["nombre"].as_str().unwrap_or("").to_string(),
                };
                let icono = match body.get("icono") {
                    Some(_) => texto(&body, "icono", 8, true)?,
                    None => seccion["icono"].as_str().unwrap_or("🏠").to_string(),
                };
                let color = match body.get("color").and_then(|v| v.as_str()) {
                    Some(c) if !c.is_empty() => validar_color(c)?,
                    _ => seccion["color"].as_str().unwrap_or("#6366f1").to_string(),
                };
                let visible = booleano(&body, "visible",
                    seccion["visible"].as_bool().unwrap_or(true))?;
                let plantilla = match body.get("plantilla") {
                    None => seccion["plantilla"].as_str().unwrap_or("lista").to_string(),
                    Some(v) => {
                        if es_sistema {
                            return Err(ErrorApi::mal(
                                "La plantilla de una sección de serie no se puede cambiar."));
                        }
                        let nueva = v.as_str().unwrap_or("").to_string();
                        if !["lista", "notas", "recordatorios", "contactos", "fechas"]
                            .contains(&nueva.as_str())
                        {
                            return Err(ErrorApi::mal(
                                "Elige cómo funciona: lista, notas, recordatorios, contactos o fechas."));
                        }
                        nueva
                    }
                };
                if !visible && ["inicio", "ayuda"].contains(&slug.as_str()) {
                    Respuesta::error(400, "Inicio y Ayuda no se pueden ocultar.")
                } else {
                    db.execute(
                        "UPDATE sections SET nombre=?, icono=?, color=?, visible=?, plantilla=?
                         WHERE id=?",
                        params![nombre, icono, color, visible as i64, plantilla, seccion_id],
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
                    solo_campos(&body, &["nombre", "color", "frase", "acento", "preferencias"])?;
                    let nombre = match body.get("nombre") {
                        Some(_) => validar_nombre(&texto(&body, "nombre", 60, true)?)?,
                        None => usuario["nombre"].as_str().unwrap_or("").to_string(),
                    };
                    let color = match body.get("color").and_then(|v| v.as_str()) {
                        Some(c) => validar_color(c)?,
                        None => usuario["color"].as_str().unwrap_or(COLORES[0]).to_string(),
                    };
                    let frase = match body.get("frase") {
                        Some(_) => texto(&body, "frase", 120, false)?,
                        None => usuario["frase"].as_str().unwrap_or("").to_string(),
                    };
                    let acento = match body.get("acento") {
                        None => usuario["acento"].as_str().unwrap_or("").to_string(),
                        Some(Value::String(a)) => {
                            let a = a.trim().to_lowercase();
                            if !a.is_empty() && !COLORES.contains(&a.as_str()) {
                                return Err(ErrorApi::mal(
                                    "El acento debe ser uno de los colores de la paleta o ninguno."));
                            }
                            a
                        }
                        Some(_) => return Err(ErrorApi::mal(
                            "El acento debe ser uno de los colores de la paleta o ninguno.")),
                    };
                    let preferencias = match body.get("preferencias") {
                        None => usuario["preferencias"].clone(),
                        Some(Value::Null) => json!({}),
                        Some(v @ Value::Object(_)) => {
                            if v.to_string().len() > 4096 {
                                return Err(ErrorApi::mal(
                                    "Las preferencias son demasiado grandes."));
                            }
                            v.clone()
                        }
                        Some(_) => return Err(ErrorApi::mal(
                            "Las preferencias deben ser un objeto.")),
                    };
                    db.execute(
                        "UPDATE users SET nombre=?, color=?, frase=?, acento=?, preferencias=?
                         WHERE id=?",
                        params![nombre, color, frase, acento,
                                preferencias.to_string(), yo]).ok();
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
                    self.comprobar_responsable(db, &datos)?;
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
        if partes.len() == 2 && partes[1] == "orden" && rec.ruta != "reminders" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            let ids = self.ids_de_orden(&body)?;
            self.aplicar_orden(db, rec.tabla, &ids, None)?;
            return Ok(Some(Respuesta::json(200, json!({
                "ok": true, "items": self.listar(db, rec.tabla, rec.orden)
            }))));
        }
        if partes.len() == 2 && partes[1] == "habituales" && rec.ruta == "shopping" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &[])?;
            let actuales = self.listar(db, "shopping_items", rec.orden);
            let mut pendientes: Vec<String> = actuales.iter()
                .filter(|i| i["comprado"].as_bool() != Some(true))
                .filter_map(|i| i["nombre"].as_str().map(|n| n.trim().to_lowercase()))
                .collect();
            let mut anadidos = 0i64;
            for favorito in actuales.iter()
                .filter(|i| i["favorito"].as_bool() == Some(true))
            {
                let nombre = favorito["nombre"].as_str().unwrap_or("").to_string();
                let clave = nombre.trim().to_lowercase();
                if pendientes.contains(&clave) {
                    continue;
                }
                let mut datos = Map::new();
                datos.insert("nombre".into(), json!(nombre));
                datos.insert("cantidad".into(),
                             favorito.get("cantidad").cloned().unwrap_or(json!("")));
                datos.insert("categoria".into(),
                             favorito.get("categoria").cloned().unwrap_or(json!("General")));
                datos.insert("comprado".into(), json!(false));
                datos.insert("favorito".into(), json!(true));
                let datos = self.validar_recurso("shopping", &datos, None)?;
                self.crear_recurso(db, rec, &datos, yo)?;
                pendientes.push(clave);
                anadidos += 1;
            }
            if anadidos > 0 {
                self.registrar_actividad(db, yo, "crear", "shopping",
                    &format!("añadió los habituales a la compra ({anadidos})"));
            }
            return Ok(Some(Respuesta::json(200, json!({
                "ok": true, "anadidos": anadidos,
                "items": self.listar(db, "shopping_items", rec.orden)
            }))));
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
        if partes.len() == 3 && partes[2] == "duplicar" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &[])?;
            let item = self.duplicar_recurso(db, rec, id, yo)?;
            return Ok(Some(Respuesta::json(200, json!({"ok": true, "item": item}))));
        }
        if partes.len() == 3 && partes[2] == "foto" && rec.ruta == "notes" {
            return Ok(Some(match metodo {
                "GET" | "HEAD" => {
                    let foto: Option<(Option<Vec<u8>>, Option<String>)> = db
                        .query_row("SELECT foto, foto_tipo FROM notes WHERE id=?",
                                   params![id], |r| Ok((r.get(0)?, r.get(1)?)))
                        .optional().ok().flatten();
                    match foto {
                        None => Respuesta::error(404, "Elemento no encontrado."),
                        Some((None, _)) => Respuesta::error(404, "Esa nota no tiene foto."),
                        Some((Some(datos), tipo)) => Respuesta {
                            status: 200,
                            tipo: tipo.unwrap_or_else(|| "image/jpeg".into()),
                            cuerpo: datos,
                            cabeceras: vec![
                                ("Cache-Control".into(), "private, max-age=3600".into())],
                        },
                    }
                }
                "POST" => {
                    self.fila_json(db, rec.tabla, id)?;
                    let body = self.cuerpo_json(pet, MAX_FOTO_BODY)?;
                    solo_campos(&body, &["foto"])?;
                    let (datos, tipo) =
                        decodificar_foto(body.get("foto").unwrap_or(&Value::Null))?;
                    db.execute("UPDATE notes SET foto=?, foto_tipo=? WHERE id=?",
                               params![datos, tipo, id]).ok();
                    Respuesta::json(200, json!({
                        "ok": true, "item": self.fila_json(db, rec.tabla, id)?}))
                }
                "DELETE" => {
                    self.fila_json(db, rec.tabla, id)?;
                    db.execute("UPDATE notes SET foto=NULL, foto_tipo=NULL WHERE id=?",
                               params![id]).ok();
                    Respuesta::json(200, json!({
                        "ok": true, "item": self.fila_json(db, rec.tabla, id)?}))
                }
                _ => self.metodo_no_permitido(&["GET", "POST", "DELETE"]),
            }));
        }
        if partes.len() == 3 && partes[2] == "posponer" && rec.ruta == "reminders" {
            if metodo != "POST" {
                return Ok(Some(self.metodo_no_permitido(&["POST"])));
            }
            let body = self.cuerpo_json(pet, MAX_BODY)?;
            solo_campos(&body, &["minutos"])?;
            let minutos = body.get("minutos").and_then(|v| v.as_i64())
                .filter(|m| (5..=1440).contains(m))
                .ok_or_else(|| ErrorApi::mal(
                    "Pospón entre 5 minutos y un día (por ejemplo 10 o 60)."))?;
            self.fila_json(db, rec.tabla, id)?;
            let hasta = (Local::now() + chrono::Duration::minutes(minutos))
                .format("%Y-%m-%d %H:%M").to_string();
            db.execute("UPDATE reminders SET pospuesto_hasta=? WHERE id=?",
                       params![hasta, id]).ok();
            let item = self.fila_json(db, rec.tabla, id)?;
            let lista = self.listar(db, "reminders", recurso("reminders").unwrap().orden);
            return Ok(Some(Respuesta::json(200, json!({
                "ok": true, "item": item, "proximos": proximos(&lista)
            }))));
        }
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
            // Tarea que se repite: al completarla nace la siguiente.
            let mut respuesta = json!({"ok": true, "item": item});
            if rec.ruta == "tasks" && hecho {
                let repetir = actual["repetir"].as_str().unwrap_or("");
                if repetir == "diaria" || repetir == "semanal" {
                    let dias = if repetir == "diaria" { 1 } else { 7 };
                    let base = actual["fecha"].as_str()
                        .and_then(|f| NaiveDate::parse_from_str(f, "%Y-%m-%d").ok())
                        .unwrap_or_else(|| Local::now().date_naive());
                    let mut cuerpo = Map::new();
                    for campo in rec.campos {
                        if let Some(v) = actual.get(*campo) {
                            cuerpo.insert(campo.to_string(), v.clone());
                        }
                    }
                    cuerpo.insert("completada".into(), json!(false));
                    cuerpo.insert("fecha".into(), json!(
                        (base + chrono::Duration::days(dias))
                            .format("%Y-%m-%d").to_string()));
                    let datos_siguiente = self.validar_recurso("tasks", &cuerpo, None)?;
                    let siguiente = self.crear_recurso(db, rec, &datos_siguiente, yo)?;
                    self.registrar_actividad(db, yo, "crear", "tasks",
                        &texto_actividad("crear", "tasks", &siguiente));
                    respuesta["siguiente"] = siguiente;
                }
            }
            return Ok(Some(Respuesta::json(200, respuesta)));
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
                self.comprobar_responsable(db, &datos)?;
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
            "jpg" | "jpeg" => "image/jpeg",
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
        } else if seguro.ends_with(".png") || seguro.ends_with(".jpg") || seguro.ends_with(".svg") || seguro.ends_with(".webmanifest") {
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
        println!("AVISO: CASAPANEL_PIN ya no se usa: el acceso es con usuario y contraseña por persona.");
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
            let ruta = peticion.url().to_string();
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
            println!("[casapanel] {} {} -> {}", pet.metodo,
                     ruta.split('?').next().unwrap_or("/"), respuesta.status);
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


    fn crear_mama(app: &App, cookie_admin: &str) -> String {
        let r = app.manejar(&pet("POST", "/api/usuarios",
            json!({"nombre": "Mamá", "usuario": "mama", "contrasena": "mama1234"}),
            Some(cookie_admin.to_string())));
        assert_eq!(r.status, 201, "{}", String::from_utf8_lossy(&r.cuerpo));
        let r = app.manejar(&pet("POST", "/api/login",
            json!({"usuario": "mama", "contrasena": "mama1234"}), None));
        cookie_de(&r)
    }

    #[test]
    fn orden_duplicar_buscar_y_habituales() {
        let (app, _dir) = app_temporal("orden");
        let cookie = crear_admin(&app);
        let crear = |ruta: &str, cuerpo: Value| {
            let r = app.manejar(&pet("POST", ruta, cuerpo, Some(cookie.clone())));
            assert_eq!(r.status, 201, "{}", String::from_utf8_lossy(&r.cuerpo));
            json_de(&r)["item"].clone()
        };
        let leche = crear("/api/shopping", json!({"nombre": "Leche", "favorito": true}));
        let pan = crear("/api/shopping", json!({"nombre": "Pan"}));
        let huevos = crear("/api/shopping", json!({"nombre": "Huevos"}));
        assert_eq!(leche["favorito"], true);
        // Orden manual persistido.
        let ids = json!({"ids": [huevos["id"], pan["id"], leche["id"]]});
        let r = app.manejar(&pet("POST", "/api/shopping/orden", ids, Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let respuesta = json_de(&r);
        let nombres: Vec<&str> = respuesta["items"].as_array().unwrap()
            .iter().map(|i| i["nombre"].as_str().unwrap()).collect();
        assert_eq!(nombres, ["Huevos", "Pan", "Leche"]);
        assert_eq!(app.manejar(&pet("POST", "/api/shopping/orden",
            json!({"ids": [9999]}), Some(cookie.clone()))).status, 404);
        assert_eq!(app.manejar(&pet("POST", "/api/shopping/orden",
            json!({"ids": ["x"]}), Some(cookie.clone()))).status, 400);
        // Duplicar: copia al final, sin comprar, creada por quien duplica.
        let r = app.manejar(&pet("POST",
            &format!("/api/shopping/{}/duplicar", pan["id"]),
            json!({}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let copia = json_de(&r)["item"].clone();
        assert_eq!(copia["nombre"], "Pan");
        assert_eq!(copia["comprado"], false);
        assert_eq!(copia["creado_por_nombre"], "Arturo");
        assert!(copia["orden"].as_i64().unwrap() > huevos["orden"].as_i64().unwrap());
        let r = app.manejar(&pet("GET", "/api/actividad", Value::Null, Some(cookie.clone())));
        assert!(json_de(&r)["items"][0]["texto"].as_str().unwrap().contains("duplicó"));
        // Habituales: la leche favorita ya está pendiente, no se duplica;
        // al comprarla, habituales la vuelve a añadir una sola vez.
        let r = app.manejar(&pet("POST", "/api/shopping/habituales",
            json!({}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["anadidos"], 0);
        app.manejar(&pet("POST", &format!("/api/shopping/{}/toggle", leche["id"]),
            json!({}), Some(cookie.clone())));
        let r = app.manejar(&pet("POST", "/api/shopping/habituales",
            json!({}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["anadidos"], 1);
        let r = app.manejar(&pet("POST", "/api/shopping/habituales",
            json!({}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["anadidos"], 0);
        // Buscador global en varias fuentes, sin distinguir mayúsculas.
        crear("/api/tasks", json!({"titulo": "Comprar LECHE de avena"}));
        crear("/api/notes", json!({"titulo": "Receta", "contenido": "con leche y canela"}));
        let seccion = crear("/api/secciones",
            json!({"nombre": "Mascotas", "plantilla": "lista"}));
        assert_eq!(seccion["slug"], "mascotas");
        crear("/api/secciones/mascotas/items", json!({"titulo": "Leche para el gato"}));
        let r = app.manejar(&pet("GET", "/api/buscar?q=leche", Value::Null,
            Some(cookie.clone())));
        let resultados = json_de(&r)["items"].clone();
        let tipos: Vec<&str> = resultados.as_array().unwrap()
            .iter().map(|i| i["tipo"].as_str().unwrap()).collect();
        for tipo in ["compra", "tareas", "notas", "mascotas"] {
            assert!(tipos.contains(&tipo), "falta {tipo} en {tipos:?}");
        }
        let generico = resultados.as_array().unwrap()
            .iter().find(|i| i["tipo"] == "mascotas").unwrap();
        assert_eq!(generico["seccion_nombre"], "Mascotas");
        assert_eq!(generico["creado_por_nombre"], "Arturo");
        let r = app.manejar(&pet("GET", "/api/buscar?q=", Value::Null, Some(cookie.clone())));
        assert_eq!(json_de(&r)["items"].as_array().unwrap().len(), 0);
        // Orden y duplicar también en genéricos.
        let pienso = crear("/api/secciones/mascotas/items", json!({"titulo": "Pienso"}));
        let r = app.manejar(&pet("GET", "/api/secciones/mascotas/items",
            Value::Null, Some(cookie.clone())));
        let items = json_de(&r)["items"].clone();
        let ids: Vec<Value> = items.as_array().unwrap().iter().rev()
            .map(|i| i["id"].clone()).collect();
        let r = app.manejar(&pet("POST", "/api/secciones/mascotas/items/orden",
            json!({"ids": ids}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["items"][0]["titulo"], "Pienso");
        let r = app.manejar(&pet("POST",
            &format!("/api/secciones/mascotas/items/{}/duplicar", pienso["id"]),
            json!({}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["item"]["titulo"], "Pienso");
        assert_eq!(json_de(&r)["item"]["hecho"], false);
    }

    #[test]
    fn tarea_repetida_crea_la_siguiente() {
        let (app, _dir) = app_temporal("repetida");
        let cookie = crear_admin(&app);
        crear_mama(&app, &cookie);
        let r = app.manejar(&pet("POST", "/api/tasks", json!({
            "titulo": "Revisar la caldera", "fecha": "2026-12-21",
            "prioridad": "alta", "responsable_id": 2, "repetir": "semanal"
        }), Some(cookie.clone())));
        assert_eq!(r.status, 201, "{}", String::from_utf8_lossy(&r.cuerpo));
        let tarea = json_de(&r)["item"].clone();
        assert_eq!(tarea["prioridad"], "alta");
        assert_eq!(tarea["responsable_id"], 2);
        assert_eq!(tarea["responsable_nombre"], "Mamá");
        assert_eq!(tarea["repetir"], "semanal");
        for cuerpo in [
            json!({"titulo": "X", "prioridad": "urgente"}),
            json!({"titulo": "X", "responsable_id": 999}),
            json!({"titulo": "X", "repetir": "mensual"}),
        ] {
            assert_eq!(app.manejar(&pet("POST", "/api/tasks", cuerpo,
                Some(cookie.clone()))).status, 400);
        }
        // Al completarla nace la siguiente una semana después.
        let r = app.manejar(&pet("POST",
            &format!("/api/tasks/{}/toggle", tarea["id"]),
            json!({}), Some(cookie.clone())));
        let respuesta = json_de(&r);
        assert_eq!(respuesta["item"]["completada"], true);
        let siguiente = &respuesta["siguiente"];
        assert_eq!(siguiente["fecha"], "2026-12-28");
        assert_eq!(siguiente["completada"], false);
        assert_eq!(siguiente["prioridad"], "alta");
        assert_eq!(siguiente["responsable_id"], 2);
        assert_eq!(siguiente["repetir"], "semanal");
        assert_eq!(siguiente["creado_por_nombre"], "Arturo");
        // Descompletar no crea otra.
        let r = app.manejar(&pet("POST",
            &format!("/api/tasks/{}/toggle", tarea["id"]),
            json!({}), Some(cookie.clone())));
        assert!(json_de(&r).get("siguiente").is_none());
        // Diaria sin fecha: la siguiente es mañana.
        let r = app.manejar(&pet("POST", "/api/tasks",
            json!({"titulo": "Regar", "repetir": "diaria"}), Some(cookie.clone())));
        let diaria = json_de(&r)["item"].clone();
        assert_eq!(diaria["prioridad"], "normal");
        let r = app.manejar(&pet("POST",
            &format!("/api/tasks/{}/toggle", diaria["id"]),
            json!({}), Some(cookie.clone())));
        let manana = (Local::now().date_naive() + chrono::Duration::days(1))
            .format("%Y-%m-%d").to_string();
        assert_eq!(json_de(&r)["siguiente"]["fecha"], manana);
    }

    #[test]
    fn nota_color_foto_y_recordatorio_pospuesto() {
        let (app, _dir) = app_temporal("nota-foto");
        let cookie = crear_admin(&app);
        let r = app.manejar(&pet("POST", "/api/notes",
            json!({"titulo": "Cumpleaños", "contenido": "Tarta", "color": "#ec4899"}),
            Some(cookie.clone())));
        assert_eq!(r.status, 201);
        let nota = json_de(&r)["item"].clone();
        assert_eq!(nota["color"], "#ec4899");
        assert_eq!(nota["tiene_foto"], false);
        assert_eq!(nota["foto_url"], Value::Null);
        assert!(nota.get("foto").is_none());
        assert_eq!(app.manejar(&pet("POST", "/api/notes",
            json!({"titulo": "X", "color": "#123456"}), Some(cookie.clone()))).status, 400);
        let jpeg = b64_codificar(&[0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3]);
        let r = app.manejar(&pet("POST", &format!("/api/notes/{}/foto", nota["id"]),
            json!({"foto": format!("data:image/jpeg;base64,{jpeg}")}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let con_foto = json_de(&r)["item"].clone();
        assert_eq!(con_foto["tiene_foto"], true);
        assert_eq!(con_foto["foto_url"], format!("/api/notes/{}/foto", nota["id"]));
        assert!(con_foto.get("foto").is_none());
        let r = app.manejar(&pet("GET", &format!("/api/notes/{}/foto", nota["id"]),
            Value::Null, Some(cookie.clone())));
        assert_eq!(r.status, 200);
        assert_eq!(r.tipo, "image/jpeg");
        // Duplicar copia el color pero NO la foto (decisión documentada).
        let r = app.manejar(&pet("POST", &format!("/api/notes/{}/duplicar", nota["id"]),
            json!({}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["item"]["color"], "#ec4899");
        assert_eq!(json_de(&r)["item"]["tiene_foto"], false);
        let r = app.manejar(&pet("DELETE", &format!("/api/notes/{}/foto", nota["id"]),
            Value::Null, Some(cookie.clone())));
        assert_eq!(json_de(&r)["item"]["tiene_foto"], false);
        assert_eq!(app.manejar(&pet("GET", &format!("/api/notes/{}/foto", nota["id"]),
            Value::Null, Some(cookie.clone()))).status, 404);
        // Posponer un recordatorio.
        let r = app.manejar(&pet("POST", "/api/reminders",
            json!({"titulo": "Pastilla", "hora": "23:59"}), Some(cookie.clone())));
        let recordatorio = json_de(&r)["item"].clone();
        assert_eq!(recordatorio["pospuesto_hasta"], Value::Null);
        for minutos in [2, 2000] {
            assert_eq!(app.manejar(&pet("POST",
                &format!("/api/reminders/{}/posponer", recordatorio["id"]),
                json!({"minutos": minutos}), Some(cookie.clone()))).status, 400);
        }
        let r = app.manejar(&pet("POST",
            &format!("/api/reminders/{}/posponer", recordatorio["id"]),
            json!({"minutos": 10}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let respuesta = json_de(&r);
        assert!(respuesta["item"]["pospuesto_hasta"].as_str().is_some());
        assert!(respuesta["proximos"].as_array().unwrap().iter().any(|p| {
            p["id"] == recordatorio["id"] && p["cuando"] == "pospuesto"
        }));
        // La copia de un recordatorio no hereda el pospuesto.
        let r = app.manejar(&pet("POST",
            &format!("/api/reminders/{}/duplicar", recordatorio["id"]),
            json!({}), Some(cookie)));
        assert_eq!(json_de(&r)["item"]["pospuesto_hasta"], Value::Null);
        // proximos(): lo pospuesto va primero y suprime la hora normal.
        let ahora = Local::now();
        let lista = vec![json!({
            "id": 9, "titulo": "Pastilla",
            "hora": (ahora + chrono::Duration::minutes(5)).format("%H:%M").to_string(),
            "dias": [0,1,2,3,4,5,6], "nota": "", "activo": true, "ultimo_hecho": null,
            "pospuesto_hasta": (ahora + chrono::Duration::minutes(30))
                .format("%Y-%m-%d %H:%M").to_string()
        })];
        let salida = proximos(&lista);
        assert_eq!(salida[0]["cuando"], "pospuesto");
        assert_eq!(salida[0]["hora"],
            (ahora + chrono::Duration::minutes(30)).format("%H:%M").to_string());
    }

    #[test]
    fn perfil_insignias_y_frase() {
        let (app, _dir) = app_temporal("perfil");
        let cookie = crear_admin(&app);
        let r = app.manejar(&pet("PATCH", "/api/yo", json!({
            "frase": "El de las copias de seguridad",
            "acento": "#22c55e",
            "preferencias": {"letra_grande": true, "tema": "oscuro"}
        }), Some(cookie.clone())));
        assert_eq!(r.status, 200, "{}", String::from_utf8_lossy(&r.cuerpo));
        let usuario = json_de(&r)["usuario"].clone();
        assert_eq!(usuario["frase"], "El de las copias de seguridad");
        assert_eq!(usuario["acento"], "#22c55e");
        assert_eq!(usuario["preferencias"]["tema"], "oscuro");
        for cuerpo in [
            json!({"acento": "#123456"}),
            json!({"frase": "x".repeat(121)}),
            json!({"preferencias": [1, 2]}),
            json!({"preferencias": {"relleno": "x".repeat(5000)}}),
        ] {
            assert_eq!(app.manejar(&pet("PATCH", "/api/yo", cuerpo,
                Some(cookie.clone()))).status, 400);
        }
        // Insignias: completar una tarea consigue la primera.
        let insignia = |app: &App, cookie: &str, id: &str| {
            let r = app.manejar(&pet("GET", "/api/insignias", Value::Null,
                Some(cookie.to_string())));
            json_de(&r)["items"].as_array().unwrap().iter()
                .find(|i| i["id"] == id).unwrap().clone()
        };
        assert_eq!(insignia(&app, &cookie, "primera-tarea")["conseguida"], false);
        let r = app.manejar(&pet("POST", "/api/tasks",
            json!({"titulo": "Una tarea"}), Some(cookie.clone())));
        let tarea_id = json_de(&r)["item"]["id"].clone();
        app.manejar(&pet("POST", &format!("/api/tasks/{tarea_id}/toggle"),
            json!({}), Some(cookie.clone())));
        let primera = insignia(&app, &cookie, "primera-tarea");
        assert_eq!(primera["conseguida"], true);
        assert_eq!(primera["progreso"], 1);
        assert_eq!(insignia(&app, &cookie, "seccion-1")["conseguida"], false);
        // Frase del día: por defecto hay una; solo el admin la cambia.
        let r = app.manejar(&pet("GET", "/api/frase", Value::Null, Some(cookie.clone())));
        assert!(!json_de(&r)["frase"].as_str().unwrap().is_empty());
        let cookie_mama = crear_mama(&app, &cookie);
        assert_eq!(app.manejar(&pet("PUT", "/api/frase",
            json!({"frases": ["Hola"]}), Some(cookie_mama.clone()))).status, 403);
        assert_eq!(app.manejar(&pet("POST", "/api/secciones/orden",
            json!({"ids": []}), Some(cookie_mama))).status, 403);
        let r = app.manejar(&pet("PUT", "/api/frase",
            json!({"frases": ["Frase única de prueba"]}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let r = app.manejar(&pet("GET", "/api/frase", Value::Null, Some(cookie.clone())));
        assert_eq!(json_de(&r)["frase"], "Frase única de prueba");
        for cuerpo in [
            json!({"frases": []}),
            json!({"frases": vec!["x"; 31]}),
            json!({"frases": ["x".repeat(141)]}),
        ] {
            assert_eq!(app.manejar(&pet("PUT", "/api/frase", cuerpo,
                Some(cookie.clone()))).status, 400);
        }
    }

    #[test]
    fn seccion_fechas_editar_y_export_import() {
        let (app, _dir) = app_temporal("fechas");
        let cookie = crear_admin(&app);
        let r = app.manejar(&pet("POST", "/api/secciones", json!({
            "nombre": "Cumpleaños", "icono": "🎂", "color": "#ec4899",
            "plantilla": "fechas"
        }), Some(cookie.clone())));
        assert_eq!(r.status, 201, "{}", String::from_utf8_lossy(&r.cuerpo));
        let seccion = json_de(&r)["item"].clone();
        assert_eq!(seccion["slug"], "cumpleanos");
        let r = app.manejar(&pet("POST", "/api/secciones/cumpleanos/items",
            json!({"titulo": "Mamá", "fecha": "2027-05-01"}), Some(cookie.clone())));
        assert_eq!(r.status, 201);
        assert_eq!(json_de(&r)["item"]["fecha"], "2027-05-01");
        assert_eq!(app.manejar(&pet("POST", "/api/secciones/cumpleanos/items",
            json!({"titulo": "Sin fecha"}), Some(cookie.clone()))).status, 400);
        assert_eq!(app.manejar(&pet("POST", "/api/secciones/cumpleanos/items",
            json!({"titulo": "Imposible", "fecha": "2027-02-30"}),
            Some(cookie.clone()))).status, 400);
        // Editar la sección: nombre/icono/color/plantilla; el slug no cambia.
        let r = app.manejar(&pet("PATCH",
            &format!("/api/secciones/{}", seccion["id"]),
            json!({"nombre": "Días especiales", "icono": "🎉", "color": "#f59e0b",
                   "plantilla": "fechas"}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        assert_eq!(json_de(&r)["item"]["nombre"], "Días especiales");
        assert_eq!(json_de(&r)["item"]["slug"], "cumpleanos");
        let r = app.manejar(&pet("GET", "/api/secciones", Value::Null, Some(cookie.clone())));
        let inicio = json_de(&r)["items"].as_array().unwrap().iter()
            .find(|s| s["slug"] == "inicio").unwrap()["id"].clone();
        assert_eq!(app.manejar(&pet("PATCH", &format!("/api/secciones/{inicio}"),
            json!({"plantilla": "lista"}), Some(cookie.clone()))).status, 400);
        // Orden de secciones (admin).
        let r = app.manejar(&pet("GET", "/api/secciones", Value::Null, Some(cookie.clone())));
        let ids: Vec<Value> = json_de(&r)["items"].as_array().unwrap().iter().rev()
            .map(|s| s["id"].clone()).collect();
        let r = app.manejar(&pet("POST", "/api/secciones/orden",
            json!({"ids": ids}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        assert_eq!(json_de(&r)["items"][0]["slug"], "cumpleanos");
        // Export con secciones y campos nuevos, sin fotos binarias.
        app.manejar(&pet("POST", "/api/shopping",
            json!({"nombre": "Café", "favorito": true}), Some(cookie.clone())));
        app.manejar(&pet("POST", "/api/tasks",
            json!({"titulo": "Pagar", "prioridad": "baja", "repetir": "semanal"}),
            Some(cookie.clone())));
        app.manejar(&pet("POST", "/api/notes",
            json!({"titulo": "Nota", "color": "#22c55e"}), Some(cookie.clone())));
        let r = app.manejar(&pet("GET", "/api/export", Value::Null, Some(cookie.clone())));
        let datos = json_de(&r)["datos"].clone();
        assert_eq!(datos["secciones"][0]["slug"], "cumpleanos");
        assert_eq!(datos["secciones"][0]["items"][0]["fecha"], "2027-05-01");
        assert_eq!(datos["compra"][0]["favorito"], true);
        assert_eq!(datos["tareas"][0]["prioridad"], "baja");
        assert_eq!(datos["notas"][0]["color"], "#22c55e");
        assert!(datos["notas"][0].get("foto").is_none());
        // Import de la propia copia: todo vuelve.
        let r = app.manejar(&pet("POST", "/api/import",
            json!({"datos": datos}), Some(cookie.clone())));
        assert_eq!(r.status, 200, "{}", String::from_utf8_lossy(&r.cuerpo));
        assert_eq!(json_de(&r)["importado"]["secciones"], 1);
        let r = app.manejar(&pet("GET", "/api/secciones/cumpleanos/items",
            Value::Null, Some(cookie.clone())));
        assert_eq!(json_de(&r)["items"][0]["fecha"], "2027-05-01");
        let r = app.manejar(&pet("GET", "/api/shopping", Value::Null, Some(cookie.clone())));
        assert_eq!(json_de(&r)["items"][0]["favorito"], true);
        // Copia vieja sin secciones: las secciones actuales se conservan.
        let vieja = json!({"aplicacion": "casapanel-homelab",
            "compra": [{"nombre": "Arroz"}], "tareas": [], "recordatorios": [],
            "notas": [], "contactos": []});
        let r = app.manejar(&pet("POST", "/api/import",
            json!({"datos": vieja}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let r = app.manejar(&pet("GET", "/api/secciones", Value::Null, Some(cookie)));
        assert!(json_de(&r)["items"].as_array().unwrap()
            .iter().any(|s| s["slug"] == "cumpleanos"));
    }

    #[test]
    fn migracion_desde_esquema_antiguo() {
        // BD estilo 0.4.0: sections sin «fechas», sin columnas nuevas.
        let dir = std::env::temp_dir().join(format!(
            "casapanel-test-migracion-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let ruta = dir.join("vieja.db");
        {
            let conn = Connection::open(&ruta).unwrap();
            conn.execute_batch(
                "CREATE TABLE sections (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE,
                    nombre TEXT NOT NULL, icono TEXT NOT NULL DEFAULT '🏠',
                    color TEXT NOT NULL DEFAULT '#6366f1',
                    plantilla TEXT NOT NULL DEFAULT 'lista'
                        CHECK(plantilla IN ('lista','notas','recordatorios','contactos','sistema')),
                    visible INTEGER NOT NULL DEFAULT 1, orden INTEGER NOT NULL DEFAULT 0,
                    es_sistema INTEGER NOT NULL DEFAULT 0,
                    creado_por INTEGER, creado_en TEXT NOT NULL DEFAULT (datetime('now')));
                 CREATE TABLE generic_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
                    titulo TEXT NOT NULL, detalle TEXT NOT NULL DEFAULT '',
                    hora TEXT, telefono TEXT NOT NULL DEFAULT '',
                    hecho INTEGER NOT NULL DEFAULT 0, ultimo_hecho TEXT,
                    creado_por INTEGER, hecho_por INTEGER,
                    creado_en TEXT NOT NULL DEFAULT (datetime('now')));
                 CREATE TABLE shopping_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
                    cantidad TEXT NOT NULL DEFAULT '',
                    categoria TEXT NOT NULL DEFAULT 'General',
                    comprado INTEGER NOT NULL DEFAULT 0,
                    creado_en TEXT NOT NULL DEFAULT (datetime('now')), comprado_en TEXT);
                 INSERT INTO sections(slug, nombre, plantilla, orden)
                    VALUES('mascotas', 'Mascotas', 'lista', 7);
                 INSERT INTO generic_items(section_id, titulo) VALUES(1, 'Pienso');
                 INSERT INTO shopping_items(nombre) VALUES('Leche');",
            ).unwrap();
        }
        let conn = abrir_db(&ruta);
        // Datos preservados y orden rellenado con orden=id.
        let orden: i64 = conn.query_row(
            "SELECT orden FROM generic_items WHERE titulo='Pienso'", [], |r| r.get(0)).unwrap();
        assert_eq!(orden, 1);
        let orden: i64 = conn.query_row(
            "SELECT orden FROM shopping_items WHERE nombre='Leche'", [], |r| r.get(0)).unwrap();
        assert_eq!(orden, 1);
        // La plantilla fechas ya cabe y la FK de genéricos sigue viva.
        conn.execute(
            "INSERT INTO sections(slug, nombre, plantilla) VALUES('cumples','Cumples','fechas')",
            []).unwrap();
        let sid = conn.last_insert_rowid();
        conn.execute(
            "INSERT INTO generic_items(section_id, titulo, fecha) VALUES(?,'Mamá','2027-05-01')",
            params![sid]).unwrap();
        drop(conn);
        // Segunda apertura: migración idempotente.
        let conn = abrir_db(&ruta);
        let n: i64 = conn.query_row("SELECT COUNT(*) FROM sections", [], |r| r.get(0)).unwrap();
        assert!(n >= 9);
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
    #[test]
    fn sorteos_rueda_historial_y_permisos() {
        let (app, _dir) = app_temporal("sorteos");
        let cookie = crear_admin(&app);
        let cookie_mama = crear_mama(&app, &cookie);
        // Al abrir, el antiguo «¿Quién friega hoy?» ya es un sorteo con
        // resultado de hoy e historial.
        let r = app.manejar(&pet("GET", "/api/sorteos", Value::Null, Some(cookie.clone())));
        assert_eq!(r.status, 200, "{}", String::from_utf8_lossy(&r.cuerpo));
        let items = json_de(&r)["items"].clone();
        assert_eq!(items.as_array().unwrap().len(), 1);
        assert_eq!(items[0]["nombre"], "¿Quién friega hoy?");
        assert!(items[0]["actual"]["elegido_nombre"].is_string());
        assert_eq!(items[0]["historial"].as_array().unwrap().len(), 1);
        // Mamá no puede crear sorteos; Arturo sí, con participantes.
        assert_eq!(app.manejar(&pet("POST", "/api/sorteos",
            json!({"nombre": "Basura", "participantes": [1, 2]}),
            Some(cookie_mama.clone()))).status, 403);
        let r = app.manejar(&pet("POST", "/api/sorteos",
            json!({"nombre": "Sacar la basura", "icono": "🗑️", "color": "#22c55e",
                   "frecuencia": "semanal", "modo": "rueda",
                   "participantes": [1, 2]}), Some(cookie.clone())));
        assert_eq!(r.status, 201, "{}", String::from_utf8_lossy(&r.cuerpo));
        let basura = json_de(&r)["item"].clone();
        let id = basura["id"].as_i64().unwrap();
        let elegido1 = basura["actual"]["user_id"].as_i64().unwrap();
        // Rehacer: el anterior queda en el historial como sustituido y la
        // rueda justa elige a la otra persona (le ha tocado menos veces).
        let r = app.manejar(&pet("POST", &format!("/api/sorteos/{id}/sortear"),
            json!({}), Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let item = json_de(&r)["item"].clone();
        assert_ne!(item["actual"]["user_id"].as_i64().unwrap(), elegido1);
        let historial = item["historial"].as_array().unwrap();
        assert_eq!(historial.len(), 2);
        assert!(historial.iter().any(|h| h["estado"] == "sustituido"));
        // Marcar hecho registra quién lo hizo.
        let r = app.manejar(&pet("POST", &format!("/api/sorteos/{id}/hecho"),
            json!({"hecho": true}), Some(cookie_mama.clone())));
        assert_eq!(r.status, 200);
        assert_eq!(json_de(&r)["item"]["actual"]["hecho"], true);
        assert_eq!(json_de(&r)["item"]["actual"]["hecho_por_nombre"], "Mamá");
        // Editar nombre/participantes, ocultar y reordenar.
        let r = app.manejar(&pet("PATCH", &format!("/api/sorteos/{id}"),
            json!({"nombre": "Basura y reciclaje", "visible": false,
                   "participantes": [2]}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["item"]["nombre"], "Basura y reciclaje");
        assert_eq!(json_de(&r)["item"]["visible"], false);
        assert_eq!(json_de(&r)["item"]["participantes"], json!([2]));
        let r = app.manejar(&pet("POST", "/api/sorteos/orden",
            json!({"ids": [id, 1]}), Some(cookie.clone())));
        assert_eq!(json_de(&r)["items"][0]["id"], id);
        // Participante inexistente y modo raro se rechazan.
        assert_eq!(app.manejar(&pet("POST", "/api/sorteos",
            json!({"nombre": "X", "participantes": [99]}), Some(cookie.clone()))).status, 400);
        assert_eq!(app.manejar(&pet("POST", "/api/sorteos",
            json!({"nombre": "X", "modo": "trampa", "participantes": [1]}),
            Some(cookie.clone()))).status, 400);
        // Borrar (la UI pide doble toque; la API exige admin).
        assert_eq!(app.manejar(&pet("DELETE", &format!("/api/sorteos/{id}"),
            Value::Null, Some(cookie_mama))).status, 403);
        assert_eq!(app.manejar(&pet("DELETE", &format!("/api/sorteos/{id}"),
            Value::Null, Some(cookie))).status, 200);
    }

    #[test]
    fn menu_a_compra_vencimientos_y_tiempo() {
        let (app, _dir) = app_temporal("casa06");
        let cookie = crear_admin(&app);
        let cookie_mama = crear_mama(&app, &cookie);
        // Menú del lunes y paso de ingredientes a la compra sin duplicar.
        let r = app.manejar(&pet("PUT", "/api/menu",
            json!({"dia": 0, "momento": "comida", "plato": "Lentejas",
                   "ingredientes": "Lentejas\nZanahorias, Cebolla"}),
            Some(cookie_mama.clone())));
        assert_eq!(r.status, 200, "{}", String::from_utf8_lossy(&r.cuerpo));
        assert_eq!(json_de(&r)["item"]["creado_por_nombre"], "Mamá");
        app.manejar(&pet("POST", "/api/shopping",
            json!({"nombre": "Cebolla"}), Some(cookie.clone())));
        let r = app.manejar(&pet("POST", "/api/menu/a-compra",
            json!({"dia": 0}), Some(cookie.clone())));
        let anadidos = json_de(&r)["anadidos"].clone();
        assert_eq!(anadidos, json!(["Lentejas", "Zanahorias"]));
        let r = app.manejar(&pet("GET", "/api/shopping", Value::Null, Some(cookie.clone())));
        assert!(json_de(&r)["items"].as_array().unwrap().iter()
            .any(|i| i["nombre"] == "Lentejas" && i["categoria"] == "Menú"));
        // Vencimiento: crear, renovar sumando meses y duplicar.
        let r = app.manejar(&pet("POST", "/api/vencimientos",
            json!({"titulo": "Revisión de la caldera", "categoria": "Casa",
                   "fecha": "2020-01-31", "avisar_dias": 30, "renovar_meses": 12}),
            Some(cookie.clone())));
        assert_eq!(r.status, 201, "{}", String::from_utf8_lossy(&r.cuerpo));
        let id = json_de(&r)["item"]["id"].as_i64().unwrap();
        let r = app.manejar(&pet("POST", &format!("/api/vencimientos/{id}/renovar"),
            json!({}), Some(cookie_mama.clone())));
        assert_eq!(r.status, 200);
        let fecha = json_de(&r)["item"]["fecha"].as_str().unwrap().to_string();
        assert!(fecha.as_str() > Local::now().format("%Y-%m-%d").to_string().as_str());
        assert_eq!(json_de(&r)["item"]["hecho_por_nombre"], "Mamá");
        assert_eq!(app.manejar(&pet("POST", &format!("/api/vencimientos/{id}/duplicar"),
            json!({}), Some(cookie.clone()))).status, 201);
        assert_eq!(app.manejar(&pet("POST", "/api/vencimientos",
            json!({"titulo": "X", "fecha": "31/12/2026"}), Some(cookie.clone()))).status, 400);
        // Tiempo: solo admin guarda la ciudad; todos la leen.
        assert_eq!(app.manejar(&pet("PUT", "/api/tiempo",
            json!({"ciudad": "Madrid", "latitud": 40.4168, "longitud": -3.7038}),
            Some(cookie_mama.clone()))).status, 403);
        let r = app.manejar(&pet("PUT", "/api/tiempo",
            json!({"ciudad": "Madrid", "latitud": 40.4168, "longitud": -3.7038}),
            Some(cookie.clone())));
        assert_eq!(r.status, 200);
        let r = app.manejar(&pet("GET", "/api/tiempo", Value::Null, Some(cookie_mama)));
        assert_eq!(json_de(&r)["tiempo"]["ciudad"], "Madrid");
        // El buscador encuentra menú y vencimientos.
        let r = app.manejar(&pet("GET", "/api/buscar?q=lentejas", Value::Null,
            Some(cookie.clone())));
        assert!(json_de(&r)["items"].as_array().unwrap().iter()
            .any(|i| i["tipo"] == "menu"));
        let r = app.manejar(&pet("GET", "/api/buscar?q=caldera", Value::Null, Some(cookie)));
        assert!(json_de(&r)["items"].as_array().unwrap().iter()
            .any(|i| i["tipo"] == "casa"));
    }

    #[test]
    fn copia_seguridad_incluye_sorteos_menu_y_vencimientos() {
        let (app, _dir) = app_temporal("copia06");
        let cookie = crear_admin(&app);
        app.manejar(&pet("POST", "/api/sorteos",
            json!({"nombre": "Elegir película", "frecuencia": "manual",
                   "modo": "azar", "participantes": [1]}), Some(cookie.clone())));
        app.manejar(&pet("PUT", "/api/menu",
            json!({"dia": 6, "momento": "comida", "plato": "Paella",
                   "ingredientes": "Arroz"}), Some(cookie.clone())));
        app.manejar(&pet("POST", "/api/vencimientos",
            json!({"titulo": "ITV del coche", "categoria": "Coche",
                   "fecha": "2027-03-15"}), Some(cookie.clone())));
        let r = app.manejar(&pet("GET", "/api/export", Value::Null, Some(cookie.clone())));
        let copia = json_de(&r)["datos"].clone();
        assert!(copia["sorteos"].as_array().unwrap().iter()
            .any(|s| s["nombre"] == "Elegir película"));
        assert_eq!(copia["menu"][0]["plato"], "Paella");
        assert_eq!(copia["vencimientos"][0]["titulo"], "ITV del coche");
        // Importar la misma copia no duplica ni pierde nada.
        let r = app.manejar(&pet("POST", "/api/import",
            json!({"datos": copia}), Some(cookie.clone())));
        assert_eq!(r.status, 200, "{}", String::from_utf8_lossy(&r.cuerpo));
        let r = app.manejar(&pet("GET", "/api/sorteos", Value::Null, Some(cookie.clone())));
        let lista = json_de(&r);
        let nombres: Vec<&str> = lista["items"].as_array().unwrap().iter()
            .map(|s| s["nombre"].as_str().unwrap()).collect();
        assert!(nombres.contains(&"Elegir película"));
        let r = app.manejar(&pet("GET", "/api/menu", Value::Null, Some(cookie)));
        assert_eq!(json_de(&r)["items"].as_array().unwrap().len(), 1);
    }


}
