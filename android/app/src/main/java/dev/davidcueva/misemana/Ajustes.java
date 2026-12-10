package dev.davidcueva.misemana;

import android.app.Activity;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Única pantalla de la app: pegar el enlace personal y probarlo */
public class Ajustes extends Activity {
    private TextView estado;

    private TextView texto(String s, float sp) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setPadding(0, dp(8), 0, dp(8));
        return t;
    }

    private int dp(int x) {
        return Math.round(x * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(20), dp(32), dp(20), dp(32));

        col.addView(texto("Mi Semana widget", 26));
        col.addView(texto("1. En Mi Semana, ve a Perfil › Conectar con Claude, crea tu enlace y cópialo.\n2. Pégalo aquí abajo y toca «Guardar».", 17));

        EditText enlace = new EditText(this);
        enlace.setHint("Pega aquí tu enlace");
        enlace.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        enlace.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        enlace.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        String guardada = Datos.clave(this);
        if (!guardada.isEmpty()) enlace.setText("…" + guardada.substring(Math.max(0, guardada.length() - 6)) + " (ya guardado)");
        col.addView(enlace);

        Button guardar = new Button(this);
        guardar.setText("Guardar");
        guardar.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        col.addView(guardar);

        estado = texto("", 16);
        col.addView(estado);

        col.addView(texto("3. Mantén pulsado un sitio vacío de tu pantalla de inicio › Widgets › «Mi Semana widget» y arrástralo.\n\nTocar el widget abre Mi Semana. La flecha ↻ lo actualiza al momento.", 17));

        guardar.setOnClickListener(v -> {
            String clave = Datos.claveDe(enlace.getText().toString());
            if (clave.isEmpty()) {
                if (!guardada.isEmpty() && enlace.getText().toString().contains("(ya guardado)")) clave = guardada;
                else {
                    estado.setText("⚠ Ese no parece tu enlace. Cópialo de Perfil › Conectar con Claude.");
                    return;
                }
            }
            Datos.prefs(this).edit().putString("clave", clave).apply();
            estado.setText("Probando…");
            new Thread(() -> {
                String error = Datos.descargar(getApplicationContext());
                Widget.pintar(getApplicationContext(), error);
                runOnUiThread(() -> estado.setText(error.isEmpty() ? "✓ Listo: ya se ve tu día. Ahora añade el widget (paso 3)." : "⚠ " + error));
            }).start();
        });

        ScrollView sv = new ScrollView(this);
        sv.addView(col);
        sv.setFillViewport(true);
        col.setGravity(Gravity.TOP);
        setContentView(sv);
    }
}
