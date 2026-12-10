package dev.davidcueva.misemana;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** La clave personal y el último día descargado, guardados en el teléfono */
final class Datos {
    static final String SERVIDOR = "https://relaxmental-mcp.davidcueva-dico.workers.dev/widget/";
    static final String APP = "https://relaxmental.davidcueva-dico.workers.dev/hoy";
    private static final Pattern CLAVE = Pattern.compile("(?:/(?:mcp|widget)/)?([A-Za-z0-9_-]{20,100})/?\\s*$");

    private Datos() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("misemana", Context.MODE_PRIVATE);
    }

    static String clave(Context c) {
        return prefs(c).getString("clave", "");
    }

    /** Del enlace pegado (el de «Conectar con Claude») saca solo la clave */
    static String claveDe(String texto) {
        Matcher m = CLAVE.matcher(texto == null ? "" : texto.trim());
        return m.find() ? m.group(1) : "";
    }

    static String json(Context c) {
        return prefs(c).getString("json", "");
    }

    static long bajado(Context c) {
        return prefs(c).getLong("bajado", 0);
    }

    /** Descarga hoy y mañana. Devuelve "" si fue bien o el motivo del error */
    static String descargar(Context c) {
        String clave = clave(c);
        if (clave.isEmpty()) return "Falta tu enlace";
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(SERVIDOR + clave).openConnection();
            con.setConnectTimeout(10000);
            con.setReadTimeout(15000);
            int code = con.getResponseCode();
            if (code == 401) return "Ese enlace ya no vale: crea uno nuevo en Mi Semana";
            if (code != 200) return "El servidor respondió " + code;
            InputStream in = con.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            prefs(c).edit()
                .putString("json", out.toString(StandardCharsets.UTF_8.name()))
                .putLong("bajado", System.currentTimeMillis())
                .apply();
            return "";
        } catch (Exception e) {
            return "Sin conexión";
        } finally {
            if (con != null) con.disconnect();
        }
    }
}
