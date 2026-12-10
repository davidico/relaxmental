package dev.davidcueva.misemana;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * El widget: lo que toca ahora (en el cuadro dorado) y lo siguiente.
 * Baja el día de hoy y el de mañana y cambia solo a la hora exacta de cada momento, sin internet.
 * Vuelve a bajarlo cada ~30 min, en cada cambio de momento si hace más de 10 min, y con ↻.
 */
public class Widget extends AppWidgetProvider {
    static final String RECARGAR = "dev.davidcueva.misemana.RECARGAR";
    static final String TICK = "dev.davidcueva.misemana.TICK";
    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        pintar(c, "");
        bajarYPintar(c, 25 * 60 * 1000L);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (RECARGAR.equals(a)) {
            pintar(c, "Actualizando…");
            bajarYPintar(c, 0);
        } else if (TICK.equals(a)) {
            pintar(c, "");
            bajarYPintar(c, 10 * 60 * 1000L);
        }
    }

    /** Baja el día en segundo plano si lo guardado tiene más de `viejo` ms */
    private void bajarYPintar(Context c, long viejo) {
        if (Datos.clave(c).isEmpty() || System.currentTimeMillis() - Datos.bajado(c) < viejo) return;
        final PendingResult r = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                String error = Datos.descargar(app);
                pintar(app, error);
            } finally {
                r.finish();
            }
        }).start();
    }

    private static int min(String hhmm) {
        try {
            return Integer.parseInt(hhmm.substring(0, 2)) * 60 + Integer.parseInt(hhmm.substring(3, 5));
        } catch (Exception e) {
            return -1;
        }
    }

    /** Pinta todos los widgets con lo guardado y programa el próximo cambio */
    static void pintar(Context c, String aviso) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, Widget.class));
        if (ids.length == 0) return;
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);

        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        Intent abrir = Datos.clave(c).isEmpty()
            ? new Intent(c, Ajustes.class)
            : new Intent(Intent.ACTION_VIEW, Uri.parse(Datos.APP));
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.raiz, PendingIntent.getActivity(c, 0, abrir, flags));
        v.setOnClickPendingIntent(R.id.recargar, PendingIntent.getBroadcast(c, 1, new Intent(c, Widget.class).setAction(RECARGAR), flags));

        ZonedDateTime ahora = ZonedDateTime.now(BERLIN);
        String hoy = ahora.toLocalDate().toString();
        String manana = ahora.toLocalDate().plusDays(1).toString();
        int m0 = ahora.getHour() * 60 + ahora.getMinute();
        int proximo = -1; // minuto del próximo cambio de hoy

        String titulo = "Hoy";
        String ahH, ahT, sgH = "", sgT = "";
        boolean caja = true;
        if (Datos.clave(c).isEmpty()) {
            titulo = "Mi Semana";
            ahH = "Falta conectar";
            ahT = "Toca aquí y pega tu enlace";
        } else if (Datos.json(c).isEmpty()) {
            ahH = aviso.isEmpty() ? "Cargando…" : aviso;
            ahT = "Toca ↻ para intentarlo otra vez";
        } else {
            try {
                JSONObject dias = new JSONObject(Datos.json(c)).getJSONObject("dias");
                JSONArray b = dias.optJSONArray(hoy);
                if (b == null) b = new JSONArray();
                JSONObject actual = null, siguiente = null;
                for (int k = 0; k < b.length(); k++) {
                    JSONObject x = b.getJSONObject(k);
                    int s = min(x.optString("s")), e = min(x.optString("e"));
                    if (s <= m0 && m0 < e && actual == null) actual = x;
                    if (s > m0 && siguiente == null) siguiente = x;
                    if (s > m0 && (proximo < 0 || s < proximo)) proximo = s;
                    if (e > m0 && (proximo < 0 || e < proximo)) proximo = e;
                }
                if (actual != null) {
                    ahH = "Ahora · hasta las " + actual.optString("e");
                    ahT = actual.optString("t") + (actual.optBoolean("hecho") ? "  ✓" : "");
                } else if (siguiente != null) {
                    ahH = "Ahora · libre hasta las " + siguiente.optString("s");
                    ahT = "Rato libre";
                } else {
                    ahH = "Ahora";
                    ahT = b.length() == 0 ? "Hoy no hay nada en tu horario" : "Tu día terminó. A descansar";
                }
                if (siguiente != null && siguiente != actual) {
                    sgH = "Después · " + siguiente.optString("s");
                    sgT = siguiente.optString("t");
                } else {
                    JSONArray bm = dias.optJSONArray(manana);
                    if (bm != null && bm.length() > 0) {
                        sgH = "Mañana · " + bm.getJSONObject(0).optString("s");
                        sgT = bm.getJSONObject(0).optString("t");
                    }
                }
                if (!dias.has(hoy)) {
                    // Lo guardado es de otro día (el teléfono estuvo sin internet)
                    ahH = "Sin datos de hoy";
                    ahT = "Toca ↻ para actualizar";
                    sgH = "";
                    sgT = "";
                }
            } catch (Exception e) {
                ahH = "No se pudo leer tu día";
                ahT = "Toca ↻ para actualizar";
            }
            if (!aviso.isEmpty()) titulo = "Hoy · " + aviso;
        }

        v.setTextViewText(R.id.titulo, titulo);
        v.setTextViewText(R.id.ahora_hora, ahH);
        v.setTextViewText(R.id.ahora_t, ahT);
        v.setTextViewText(R.id.sig_hora, sgH);
        v.setTextViewText(R.id.sig_t, sgT);
        v.setViewVisibility(R.id.caja, caja ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.sig_hora, sgH.isEmpty() ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.sig_t, sgT.isEmpty() ? View.GONE : View.VISIBLE);
        m.updateAppWidget(ids, v);

        // Próximo cambio: el siguiente inicio o fin de un momento, o justo después de medianoche
        ZonedDateTime cuando = proximo > m0
            ? ahora.withHour(proximo / 60 % 24).withMinute(proximo % 60).withSecond(2).withNano(0)
            : ahora.toLocalDate().plusDays(1).atStartOfDay(BERLIN).plusMinutes(1);
        if (proximo >= 24 * 60) cuando = ahora.toLocalDate().plusDays(1).atStartOfDay(BERLIN).plusMinutes(1);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent tick = PendingIntent.getBroadcast(c, 2, new Intent(c, Widget.class).setAction(TICK), flags);
        am.setWindow(AlarmManager.RTC, cuando.toInstant().toEpochMilli(), 60 * 1000L, tick);
    }
}
