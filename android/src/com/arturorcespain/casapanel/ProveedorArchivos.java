package com.arturorcespain.casapanel;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Sirve archivos de la caché de la app (el APK descargado para actualizar
 * y la foto hecha con la cámara) a otras apps del sistema, sin necesitar
 * librerías externas. Solo deja leer dentro de cache/actualizaciones y
 * cache/fotos, y solo a quien reciba el permiso temporal del intent.
 */
public class ProveedorArchivos extends ContentProvider {

    public static final String AUTORIDAD = "com.arturorcespain.casapanel.archivos";

    public static Uri uriPara(Context contexto, File archivo) {
        String ruta = archivo.getAbsolutePath();
        String cache = contexto.getCacheDir().getAbsolutePath();
        String relativa = ruta.startsWith(cache) ? ruta.substring(cache.length()) : archivo.getName();
        if (relativa.startsWith("/")) {
            relativa = relativa.substring(1);
        }
        return new Uri.Builder()
                .scheme("content")
                .authority(AUTORIDAD)
                .path(relativa)
                .build();
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    private File archivoDe(Uri uri) throws FileNotFoundException {
        File cache = getContext().getCacheDir();
        File archivo = new File(cache, uri.getPath());
        try {
            String canonica = archivo.getCanonicalPath();
            String baseActualizaciones = new File(cache, "actualizaciones").getCanonicalPath();
            String baseFotos = new File(cache, "fotos").getCanonicalPath();
            if (!canonica.startsWith(baseActualizaciones + File.separator)
                    && !canonica.startsWith(baseFotos + File.separator)) {
                throw new FileNotFoundException("Ruta no permitida");
            }
        } catch (java.io.IOException e) {
            throw new FileNotFoundException("Ruta no permitida");
        }
        return archivo;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        File archivo = archivoDe(uri);
        int banderas = ParcelFileDescriptor.MODE_READ_ONLY;
        if (modo != null && modo.contains("w")) {
            banderas = ParcelFileDescriptor.MODE_READ_WRITE
                    | ParcelFileDescriptor.MODE_CREATE
                    | ParcelFileDescriptor.MODE_TRUNCATE;
        }
        return ParcelFileDescriptor.open(archivo, banderas);
    }

    @Override
    public String getType(Uri uri) {
        String ruta = uri.getPath();
        if (ruta != null && ruta.endsWith(".apk")) {
            return "application/vnd.android.package-archive";
        }
        if (ruta != null && (ruta.endsWith(".jpg") || ruta.endsWith(".jpeg"))) {
            return "image/jpeg";
        }
        return "application/octet-stream";
    }

    @Override
    public Cursor query(Uri uri, String[] proyeccion, String seleccion,
                        String[] argumentos, String orden) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues valores) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri uri, String seleccion, String[] argumentos) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri uri, ContentValues valores, String seleccion, String[] argumentos) {
        throw new UnsupportedOperationException();
    }
}
