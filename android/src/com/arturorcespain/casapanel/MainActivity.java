package com.arturorcespain.casapanel;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.InputType;
import android.util.Base64;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * CasaPanel para Android: una carcasa nativa sencilla que abre tu CasaPanel
 * a pantalla completa, sin barra de navegador.
 *
 * - La primera vez pide la dirección de tu servidor y la guarda.
 * - La sesión se guarda en cookies persistentes: actualizar la app encima
 *   NO cierra la sesión ni borra la dirección (como en una red social).
 * - Al abrir comprueba en tu servidor si hay una versión nueva
 *   (GET /api/actualizacion) y, si la hay, avisa y se actualiza sola
 *   descargando el APK de tu servidor e instalándolo encima.
 * - Mantén pulsada la esquina superior izquierda para cambiar la
 *   dirección, recargar o buscar actualización a mano.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "casapanel";
    private static final String CLAVE_SERVIDOR = "servidor";
    private static final int PETICION_ARCHIVO = 1001;
    private static final int PETICION_PERMISO_INSTALAR = 1002;

    private static final int COLOR_FONDO = Color.rgb(243, 245, 251);
    private static final int COLOR_TEXTO = Color.rgb(30, 32, 48);
    private static final int COLOR_SUAVE = Color.rgb(90, 95, 120);
    private static final int COLOR_ACENTO = Color.rgb(99, 102, 241);

    private WebView webView;
    private View vistaConfiguracion;
    private View vistaError;
    private TextView textoError;
    private EditText campoDireccion;
    private String servidor; // p. ej. https://casa.tudominio.example (sin / final)
    private ValueCallback<Uri[]> respuestaArchivo;
    private Uri uriFotoCamara;
    private File archivoFotoCamara;
    private JSONObject actualizacionPendiente;
    private boolean comprobandoActualizacion;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.TemaCasaPanel);
        super.onCreate(savedInstanceState);

        servidor = getSharedPreferences(PREFS, MODE_PRIVATE).getString(CLAVE_SERVIDOR, null);

        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(COLOR_FONDO);

        webView = new WebView(this);
        configurarWebView();
        raiz.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        vistaConfiguracion = crearVistaConfiguracion();
        raiz.addView(vistaConfiguracion, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        vistaError = crearVistaError();
        vistaError.setVisibility(View.GONE);
        raiz.addView(vistaError, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Esquina superior izquierda: pulsación larga = menú de la app.
        // Invisible y pequeña para no tapar nada de la interfaz.
        View esquina = new View(this);
        esquina.setOnLongClickListener(v -> {
            mostrarMenuApp();
            return true;
        });
        FrameLayout.LayoutParams lpEsquina = new FrameLayout.LayoutParams(dp(56), dp(56));
        lpEsquina.gravity = Gravity.TOP | Gravity.START;
        raiz.addView(esquina, lpEsquina);

        setContentView(raiz);

        if (servidor == null || servidor.isEmpty()) {
            mostrarConfiguracion();
        } else {
            abrirCasaPanel();
        }
    }

    // ------------------------------------------------------------------ UI

    private int dp(int valor) {
        return Math.round(valor * getResources().getDisplayMetrics().density);
    }

    private LinearLayout columnaBase() {
        LinearLayout columna = new LinearLayout(this);
        columna.setOrientation(LinearLayout.VERTICAL);
        columna.setGravity(Gravity.CENTER_HORIZONTAL);
        columna.setPadding(dp(28), dp(48), dp(28), dp(32));
        return columna;
    }

    private TextView texto(String contenido, float tamano, int color, boolean negrita) {
        TextView t = new TextView(this);
        t.setText(contenido);
        t.setTextSize(tamano);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (negrita) {
            t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(14);
        t.setLayoutParams(lp);
        return t;
    }

    private Button botonPrincipal(String etiqueta) {
        Button b = new Button(this);
        b.setText(etiqueta);
        b.setTextSize(18);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setBackgroundColor(COLOR_ACENTO);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(56));
        lp.topMargin = dp(8);
        lp.bottomMargin = dp(8);
        b.setLayoutParams(lp);
        return b;
    }

    private View crearVistaConfiguracion() {
        LinearLayout columna = columnaBase();

        ImageView icono = new ImageView(this);
        icono.setImageResource(R.mipmap.ic_launcher);
        LinearLayout.LayoutParams lpIcono = new LinearLayout.LayoutParams(dp(96), dp(96));
        lpIcono.bottomMargin = dp(18);
        icono.setLayoutParams(lpIcono);
        columna.addView(icono);

        columna.addView(texto("CasaPanel", 30, COLOR_TEXTO, true));
        columna.addView(texto(
                "Escribe la dirección de CasaPanel en tu servidor. "
                        + "Solo hay que hacerlo esta primera vez: después la app "
                        + "se abrirá directamente y recordará tu usuario.",
                17, COLOR_SUAVE, false));

        campoDireccion = new EditText(this);
        campoDireccion.setHint("https://casa.tudominio.example");
        campoDireccion.setTextSize(18);
        campoDireccion.setSingleLine(true);
        campoDireccion.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        campoDireccion.setPadding(dp(14), dp(14), dp(14), dp(14));
        LinearLayout.LayoutParams lpCampo = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lpCampo.bottomMargin = dp(10);
        campoDireccion.setLayoutParams(lpCampo);
        columna.addView(campoDireccion);

        Button empezar = botonPrincipal("Empezar");
        empezar.setOnClickListener(v -> guardarDireccionYEntrar());
        columna.addView(empezar);

        columna.addView(texto(
                "Consejo: mantén pulsada la esquina superior izquierda de la "
                        + "pantalla para cambiar la dirección o buscar una actualización.",
                14, COLOR_SUAVE, false));

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(COLOR_FONDO);
        scroll.addView(columna);
        return scroll;
    }

    private View crearVistaError() {
        LinearLayout columna = columnaBase();
        columna.addView(texto("No se ha podido abrir CasaPanel", 24, COLOR_TEXTO, true));
        textoError = texto("", 17, COLOR_SUAVE, false);
        columna.addView(textoError);

        Button reintentar = botonPrincipal("Reintentar");
        reintentar.setOnClickListener(v -> abrirCasaPanel());
        columna.addView(reintentar);

        Button cambiar = botonPrincipal("Cambiar la dirección");
        cambiar.setOnClickListener(v -> mostrarConfiguracion());
        columna.addView(cambiar);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(COLOR_FONDO);
        scroll.addView(columna);
        return scroll;
    }

    private void mostrarConfiguracion() {
        if (servidor != null) {
            campoDireccion.setText(servidor);
        }
        vistaError.setVisibility(View.GONE);
        webView.setVisibility(View.GONE);
        vistaConfiguracion.setVisibility(View.VISIBLE);
    }

    private void mostrarError(String mensaje) {
        textoError.setText(mensaje);
        vistaConfiguracion.setVisibility(View.GONE);
        webView.setVisibility(View.GONE);
        vistaError.setVisibility(View.VISIBLE);
    }

    private void guardarDireccionYEntrar() {
        String normalizada = normalizarDireccion(campoDireccion.getText().toString());
        if (normalizada == null) {
            Toast.makeText(this,
                    "Esa dirección no parece válida. Ejemplo: https://casa.tudominio.example",
                    Toast.LENGTH_LONG).show();
            return;
        }
        servidor = normalizada;
        getSharedPreferences(PREFS, MODE_PRIVATE)
                .edit().putString(CLAVE_SERVIDOR, servidor).apply();
        abrirCasaPanel();
    }

    /** Devuelve la dirección sin barra final, o null si no es válida. */
    static String normalizarDireccion(String entrada) {
        if (entrada == null) {
            return null;
        }
        String texto = entrada.trim();
        if (texto.isEmpty()) {
            return null;
        }
        if (!texto.contains("://")) {
            texto = "https://" + texto;
        }
        try {
            URI uri = new URI(texto);
            String esquema = uri.getScheme();
            if (!"https".equalsIgnoreCase(esquema) && !"http".equalsIgnoreCase(esquema)) {
                return null;
            }
            if (uri.getHost() == null || uri.getHost().isEmpty()) {
                return null;
            }
            StringBuilder sb = new StringBuilder();
            sb.append(esquema.toLowerCase()).append("://").append(uri.getHost());
            if (uri.getPort() > 0) {
                sb.append(':').append(uri.getPort());
            }
            String ruta = uri.getPath();
            if (ruta != null && !ruta.equals("/")) {
                sb.append(ruta.replaceAll("/+$", ""));
            }
            return sb.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private void mostrarMenuApp() {
        String[] opciones = {
                "Buscar actualización",
                "Recargar",
                "Cambiar la dirección del servidor",
        };
        new AlertDialog.Builder(this)
                .setTitle("CasaPanel")
                .setItems(opciones, (dialogo, cual) -> {
                    if (cual == 0) {
                        comprobarActualizacion(true);
                    } else if (cual == 1) {
                        abrirCasaPanel();
                    } else {
                        mostrarConfiguracion();
                    }
                })
                .show();
    }

    // -------------------------------------------------------------- WebView

    private void configurarWebView() {
        WebSettings ajustes = webView.getSettings();
        ajustes.setJavaScriptEnabled(true);
        ajustes.setDomStorageEnabled(true);
        ajustes.setDatabaseEnabled(true);
        ajustes.setLoadWithOverviewMode(true);
        ajustes.setUseWideViewPort(true);
        ajustes.setSupportZoom(false);
        ajustes.setBuiltInZoomControls(false);
        ajustes.setDisplayZoomControls(false);
        ajustes.setMediaPlaybackRequiresUserGesture(false);
        ajustes.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ajustes.setSafeBrowsingEnabled(true);
        }
        ajustes.setUserAgentString(ajustes.getUserAgentString() + " CasaPanelAndroid/0.6.0");

        // Cookies persistentes: la sesión sobrevive a cerrar y a actualizar
        // la app encima, igual que en una red social.
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest peticion) {
                return gestionarEnlace(peticion.getUrl());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView vista, String url) {
                return gestionarEnlace(Uri.parse(url));
            }

            @Override
            public void onPageFinished(WebView vista, String url) {
                super.onPageFinished(vista, url);
                CookieManager.getInstance().flush();
                inyectarPuenteDescargas(vista);
            }

            @Override
            public void onReceivedError(WebView vista, WebResourceRequest peticion,
                                        WebResourceError error) {
                if (peticion.isForMainFrame()) {
                    mostrarError("No hay conexión con tu servidor (" + servidor + "). "
                            + "Comprueba que el móvil tiene internet y que el servidor "
                            + "está encendido, y toca Reintentar.");
                }
            }

            @Override
            public void onReceivedSslError(WebView vista, SslErrorHandler manejador,
                                           SslError error) {
                manejador.cancel();
                mostrarError("El certificado de seguridad de tu servidor no es válido. "
                        + "Revisa el certificado en Zoraxy y toca Reintentar.");
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView vista,
                                             ValueCallback<Uri[]> respuesta,
                                             FileChooserParams parametros) {
                if (respuestaArchivo != null) {
                    respuestaArchivo.onReceiveValue(null);
                }
                respuestaArchivo = respuesta;
                return abrirSelectorArchivos(parametros);
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String agente, String disposicion,
                                        String tipo, long tamano) {
                descargarConSistema(url, disposicion, tipo);
            }
        });

        webView.addJavascriptInterface(new PuenteDescargas(), "CasaPanelAndroid");
    }

    private boolean gestionarEnlace(Uri uri) {
        String esquema = uri.getScheme();
        if (esquema == null) {
            return false;
        }
        if (esquema.equals("tel") || esquema.equals("mailto") || esquema.equals("sms")
                || esquema.equals("geo")) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (ActivityNotFoundException e) {
                Toast.makeText(this, "No hay ninguna app para abrir eso.",
                        Toast.LENGTH_SHORT).show();
            }
            return true;
        }
        if (esquema.equals("http") || esquema.equals("https")) {
            String anfitrionServidor = null;
            try {
                anfitrionServidor = new URI(servidor).getHost();
            } catch (Exception ignorado) {
            }
            if (anfitrionServidor != null && anfitrionServidor.equalsIgnoreCase(uri.getHost())) {
                return false; // dentro de CasaPanel
            }
            // Enlace externo: se abre en el navegador, la app no se pierde.
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (ActivityNotFoundException ignorado) {
            }
            return true;
        }
        return true;
    }

    private void abrirCasaPanel() {
        vistaConfiguracion.setVisibility(View.GONE);
        vistaError.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
        webView.loadUrl(servidor + "/");
        comprobarActualizacion(false);
    }

    @Override
    public boolean onKeyDown(int codigo, KeyEvent evento) {
        if (codigo == KeyEvent.KEYCODE_BACK && webView.getVisibility() == View.VISIBLE
                && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(codigo, evento);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    // ------------------------------------------------- Selector de archivos

    private boolean abrirSelectorArchivos(WebChromeClient.FileChooserParams parametros) {
        String[] aceptados = parametros.getAcceptTypes();
        boolean quiereImagen = false;
        String tipo = "*/*";
        if (aceptados != null) {
            for (String a : aceptados) {
                if (a != null && a.contains("image")) {
                    quiereImagen = true;
                    tipo = "image/*";
                } else if (a != null && a.contains("json")) {
                    tipo = "application/json";
                }
            }
        }
        Intent elegir = new Intent(Intent.ACTION_GET_CONTENT);
        elegir.addCategory(Intent.CATEGORY_OPENABLE);
        elegir.setType(tipo);

        Intent[] extras = new Intent[0];
        if (quiereImagen) {
            Intent camara = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            try {
                File carpeta = new File(getCacheDir(), "fotos");
                //noinspection ResultOfMethodCallIgnored
                carpeta.mkdirs();
                archivoFotoCamara = new File(carpeta, "foto-" + System.currentTimeMillis() + ".jpg");
                uriFotoCamara = ProveedorArchivos.uriPara(this, archivoFotoCamara);
                camara.putExtra(MediaStore.EXTRA_OUTPUT, uriFotoCamara);
                camara.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                extras = new Intent[]{camara};
            } catch (Exception ignorado) {
                extras = new Intent[0];
            }
        }
        Intent selector = Intent.createChooser(elegir,
                quiereImagen ? "Elige una foto" : "Elige el archivo");
        if (extras.length > 0) {
            selector.putExtra(Intent.EXTRA_INITIAL_INTENTS, extras);
        }
        try {
            startActivityForResult(selector, PETICION_ARCHIVO);
            return true;
        } catch (ActivityNotFoundException e) {
            respuestaArchivo = null;
            return false;
        }
    }

    @Override
    protected void onActivityResult(int peticion, int resultado, Intent datos) {
        super.onActivityResult(peticion, resultado, datos);
        if (peticion == PETICION_PERMISO_INSTALAR) {
            if (actualizacionPendiente != null && puedeInstalar()) {
                descargarEInstalar(actualizacionPendiente);
            }
            return;
        }
        if (peticion != PETICION_ARCHIVO || respuestaArchivo == null) {
            return;
        }
        Uri[] elegidos = null;
        if (resultado == RESULT_OK) {
            if (datos != null && datos.getClipData() != null) {
                ClipData clip = datos.getClipData();
                elegidos = new Uri[clip.getItemCount()];
                for (int i = 0; i < clip.getItemCount(); i++) {
                    elegidos[i] = clip.getItemAt(i).getUri();
                }
            } else if (datos != null && datos.getData() != null) {
                elegidos = new Uri[]{datos.getData()};
            } else if (archivoFotoCamara != null && archivoFotoCamara.length() > 0) {
                elegidos = new Uri[]{uriFotoCamara};
            }
        }
        respuestaArchivo.onReceiveValue(elegidos);
        respuestaArchivo = null;
    }

    // ------------------------------------------------------------ Descargas

    private void descargarConSistema(String url, String disposicion, String tipo) {
        try {
            DownloadManager.Request peticion = new DownloadManager.Request(Uri.parse(url));
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) {
                peticion.addRequestHeader("Cookie", cookie);
            }
            String nombre = URLUtil.guessFileName(url, disposicion, tipo);
            peticion.setTitle(nombre);
            peticion.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            peticion.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nombre);
            DownloadManager gestor = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            gestor.enqueue(peticion);
            Toast.makeText(this, "Descargando " + nombre + "…", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "No se ha podido descargar.", Toast.LENGTH_LONG).show();
        }
    }

    /** La copia de seguridad se genera en la página (blob): este puente la
     *  guarda en Descargas para que también funcione dentro de la app. */
    private void inyectarPuenteDescargas(WebView vista) {
        String js = "(function(){if(window.__casapanelPuente)return;window.__casapanelPuente=1;"
                + "document.addEventListener('click',function(e){"
                + "var a=e.target.closest?e.target.closest('a[download]'):null;"
                + "if(!a||!a.href||a.href.indexOf('blob:')!==0)return;"
                + "e.preventDefault();"
                + "fetch(a.href).then(function(r){return r.blob();}).then(function(b){"
                + "var lector=new FileReader();"
                + "lector.onload=function(){CasaPanelAndroid.guardarArchivo("
                + "a.download||'casapanel-copia.json',String(lector.result).split(',')[1]||'');};"
                + "lector.readAsDataURL(b);});"
                + "},true);})();";
        vista.evaluateJavascript(js, null);
    }

    private class PuenteDescargas {
        @JavascriptInterface
        public void guardarArchivo(String nombre, String base64) {
            try {
                byte[] datos = Base64.decode(base64, Base64.DEFAULT);
                String seguro = nombre.replaceAll("[^A-Za-z0-9._-]", "_");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues valores = new ContentValues();
                    valores.put(MediaStore.Downloads.DISPLAY_NAME, seguro);
                    valores.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, valores);
                    try (OutputStream salida = getContentResolver().openOutputStream(uri)) {
                        salida.write(datos);
                    }
                } else {
                    File destino = new File(
                            Environment.getExternalStoragePublicDirectory(
                                    Environment.DIRECTORY_DOWNLOADS), seguro);
                    try (OutputStream salida = new FileOutputStream(destino)) {
                        salida.write(datos);
                    }
                }
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Guardado en Descargas: " + seguro, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "No se ha podido guardar el archivo.", Toast.LENGTH_LONG).show());
            }
        }
    }

    // ------------------------------------------------------- Actualización

    private int codigoVersionActual() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return (int) info.getLongVersionCode();
            }
            //noinspection deprecation
            return info.versionCode;
        } catch (PackageManager.NameNotFoundException e) {
            return 0;
        }
    }

    private boolean puedeInstalar() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || getPackageManager().canRequestPackageInstalls();
    }

    private void comprobarActualizacion(boolean avisarSiNoHay) {
        if (servidor == null || comprobandoActualizacion) {
            return;
        }
        comprobandoActualizacion = true;
        new Thread(() -> {
            JSONObject info = null;
            try {
                HttpURLConnection conexion = (HttpURLConnection)
                        new URL(servidor + "/api/actualizacion").openConnection();
                conexion.setConnectTimeout(8000);
                conexion.setReadTimeout(8000);
                conexion.setRequestProperty("Accept", "application/json");
                if (conexion.getResponseCode() == 200) {
                    StringBuilder sb = new StringBuilder();
                    try (BufferedReader lector = new BufferedReader(new InputStreamReader(
                            conexion.getInputStream(), StandardCharsets.UTF_8))) {
                        String linea;
                        while ((linea = lector.readLine()) != null) {
                            sb.append(linea);
                        }
                    }
                    info = new JSONObject(sb.toString());
                }
                conexion.disconnect();
            } catch (Exception ignorado) {
                // Sin conexión o servidor viejo: la app sigue como si nada.
            }
            final JSONObject resultado = info;
            runOnUiThread(() -> {
                comprobandoActualizacion = false;
                if (isFinishing()) {
                    return;
                }
                boolean hayNueva = resultado != null
                        && resultado.optBoolean("disponible", false)
                        && resultado.optInt("version_code", 0) > codigoVersionActual();
                if (hayNueva) {
                    ofrecerActualizacion(resultado);
                } else if (avisarSiNoHay) {
                    Toast.makeText(this, "CasaPanel ya está actualizado.",
                            Toast.LENGTH_LONG).show();
                }
            });
        }).start();
    }

    private void ofrecerActualizacion(JSONObject info) {
        actualizacionPendiente = info;
        String version = info.optString("version_name", "");
        String notas = info.optString("notas", "");
        String mensaje = "Hay una versión nueva de CasaPanel"
                + (version.isEmpty() ? "" : " (" + version + ")") + "."
                + (notas.isEmpty() ? "" : "\n\n" + notas)
                + "\n\nAl actualizar no perderás tu usuario ni tus datos: "
                + "seguirás dentro como hasta ahora.";
        new AlertDialog.Builder(this)
                .setTitle("Actualización disponible")
                .setMessage(mensaje)
                .setPositiveButton("Actualizar", (d, cual) -> empezarActualizacion(info))
                .setNegativeButton("Ahora no", null)
                .show();
    }

    private void empezarActualizacion(JSONObject info) {
        if (!puedeInstalar()) {
            // Primera vez: Android pide permiso para instalar desde la app.
            new AlertDialog.Builder(this)
                    .setTitle("Un permiso, solo esta vez")
                    .setMessage("Para poder actualizarse sola, CasaPanel necesita "
                            + "que Android le permita instalar aplicaciones. "
                            + "Toca «Permitir» en la siguiente pantalla y vuelve aquí: "
                            + "la actualización seguirá sola.")
                    .setPositiveButton("Entendido", (d, cual) -> {
                        try {
                            Intent ajustes = new Intent(
                                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getPackageName()));
                            startActivityForResult(ajustes, PETICION_PERMISO_INSTALAR);
                        } catch (ActivityNotFoundException e) {
                            Toast.makeText(this,
                                    "No se han podido abrir los ajustes de Android.",
                                    Toast.LENGTH_LONG).show();
                        }
                    })
                    .setNegativeButton("Ahora no", null)
                    .show();
            return;
        }
        descargarEInstalar(info);
    }

    private void descargarEInstalar(JSONObject info) {
        String ruta = info.optString("url_descarga", "/api/actualizacion/descargar");
        String urlDescarga = ruta.startsWith("http") ? ruta : servidor + ruta;

        ProgressBar barra = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        barra.setMax(100);
        barra.setPadding(dp(24), dp(20), dp(24), dp(8));
        AlertDialog progreso = new AlertDialog.Builder(this)
                .setTitle("Descargando la versión nueva…")
                .setView(barra)
                .setCancelable(false)
                .create();
        progreso.show();

        new Thread(() -> {
            File destino = null;
            String error = null;
            try {
                File carpeta = new File(getCacheDir(), "actualizaciones");
                //noinspection ResultOfMethodCallIgnored
                carpeta.mkdirs();
                destino = new File(carpeta, "CasaPanel.apk");
                HttpURLConnection conexion = (HttpURLConnection)
                        new URL(urlDescarga).openConnection();
                conexion.setConnectTimeout(15000);
                conexion.setReadTimeout(60000);
                int total = conexion.getContentLength();
                try (InputStream entrada = conexion.getInputStream();
                     OutputStream salida = new FileOutputStream(destino)) {
                    byte[] bufer = new byte[64 * 1024];
                    long leidos = 0;
                    int n;
                    while ((n = entrada.read(bufer)) != -1) {
                        salida.write(bufer, 0, n);
                        leidos += n;
                        if (total > 0) {
                            final int porcentaje = (int) (leidos * 100 / total);
                            runOnUiThread(() -> barra.setProgress(porcentaje));
                        }
                    }
                }
                conexion.disconnect();
                if (destino.length() == 0) {
                    error = "La descarga ha llegado vacía.";
                } else {
                    // Comprobación de seguridad: debe ser CasaPanel y más nuevo.
                    PackageInfo nuevo = getPackageManager()
                            .getPackageArchiveInfo(destino.getAbsolutePath(), 0);
                    int codigoNuevo = 0;
                    if (nuevo != null) {
                        codigoNuevo = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                                ? (int) nuevo.getLongVersionCode()
                                : nuevo.versionCode; //noinspection deprecation
                    }
                    if (nuevo == null || !getPackageName().equals(nuevo.packageName)) {
                        error = "El archivo descargado no es CasaPanel.";
                    } else if (codigoNuevo <= codigoVersionActual()) {
                        error = "La versión del servidor no es más nueva que la instalada.";
                    }
                }
            } catch (Exception e) {
                error = "No se ha podido descargar la actualización. "
                        + "Comprueba la conexión y prueba otra vez.";
            }
            final File apk = destino;
            final String fallo = error;
            runOnUiThread(() -> {
                progreso.dismiss();
                if (fallo != null) {
                    new AlertDialog.Builder(this)
                            .setTitle("Actualización")
                            .setMessage(fallo)
                            .setPositiveButton("Vale", null)
                            .show();
                } else {
                    instalarApk(apk);
                }
            });
        }).start();
    }

    private void instalarApk(File apk) {
        Uri uri = ProveedorArchivos.uriPara(this, apk);
        Intent instalar = new Intent(Intent.ACTION_VIEW);
        instalar.setDataAndType(uri, "application/vnd.android.package-archive");
        instalar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(instalar);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Android no ha podido abrir el instalador.",
                    Toast.LENGTH_LONG).show();
        }
    }
}
