"use client";

import { useEffect, useState } from "react";
import { useData } from "@/lib/data";

/**
 * «Conectar con Claude» (en tu cuenta): crea el enlace personal del conector de Mi Semana para claude.ai
 * (worker/mcp.ts). Con él, Claude lee y cambia tus datos directamente desde su chat.
 * El enlace solo se ve al crearlo (en la base de datos se guarda su huella, no el enlace).
 */
export default function ConectarClaude() {
  const { mode } = useData();
  const [estado, setEstado] = useState<"cargando" | "no" | "si" | "error">("cargando");
  const [creada, setCreada] = useState<string | null>(null);
  const [enlace, setEnlace] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [confirmar, setConfirmar] = useState<"" | "nuevo" | "quitar">("");
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    if (mode !== "cloud") return;
    fetch("/api/claude/clave", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { activa: boolean; creada: string | null }) => { setEstado(d.activa ? "si" : "no"); setCreada(d.creada); })
      .catch(() => setEstado("error"));
  }, [mode]);

  const crear = async () => {
    setTrabajando(true);
    setConfirmar("");
    try {
      const r = await fetch("/api/claude/clave", { method: "POST", credentials: "same-origin" });
      if (!r.ok) throw new Error();
      const d = (await r.json()) as { enlace: string };
      setEnlace(d.enlace);
      setEstado("si");
      setCreada(null);
      setCopiado(false);
    } catch {
      setEstado("error");
    }
    setTrabajando(false);
  };
  const quitar = async () => {
    setTrabajando(true);
    setConfirmar("");
    try {
      const r = await fetch("/api/claude/clave", { method: "DELETE", credentials: "same-origin" });
      if (!r.ok) throw new Error();
      setEnlace("");
      setEstado("no");
    } catch {
      setEstado("error");
    }
    setTrabajando(false);
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
    } catch {
      /* sin portapapeles: el enlace se puede seleccionar a mano */
    }
  };

  if (mode === "loading") return null;
  if (mode !== "cloud")
    return <p className="card pad">Para conectar con Claude tienes que entrar con tu cuenta (en la web de la app), porque Claude usa los datos guardados en la nube.</p>;

  return (
    <>
      <section className="card pad cc-card" aria-labelledby="cc-que">
        <h2 id="cc-que" className="cc-t">Qué puede hacer</h2>
        <p>
          En el chat de Claude (claude.ai o su app) podrás pedirle cosas como «¿qué tengo hoy?», «apúntame comprar pan para el jueves», «guarda esta idea en mis notas» o «el martes quita la iglesia».
          Claude lee y cambia tus tareas, metas, tu día, tus hábitos, tus notas y tu perfil <strong>directamente</strong>, sin preguntarte antes. Lo que cambia lo ves al abrir la app.
        </p>
        <p className="cc-nota">Antes de borrar algo o cambiar tu semana tipo, tus reglas o tus compromisos, guarda una copia por si hay que volver atrás.</p>
      </section>

      {estado === "error" && <p className="verr" role="alert">⚠ No se pudo conectar con la app. Revisa tu conexión e inténtalo otra vez.</p>}

      {enlace ? (
        <>
          <h2 className="banda">Tu enlace</h2>
          <section className="card pad cc-card" aria-label="Tu enlace">
            <div className="cc-enlace" tabIndex={0} aria-label="Enlace del conector">{enlace}</div>
            <div className="row actions">
              <button className="btn" onClick={() => void copiar()}>{copiado ? "✓ Copiado" : "Copiar enlace"}</button>
            </div>
            <p className="cc-aviso" role="note">⚠ Solo se ve ahora: cópialo antes de salir. Quien tenga este enlace puede ver y cambiar tus datos, así que no lo compartas.</p>
          </section>

          <h2 className="banda">Cómo ponerlo en Claude</h2>
          <ol className="card pad cc-pasos">
            <li>En <strong>claude.ai</strong>, abre <strong>Ajustes › Conectores</strong> y toca <strong>«Añadir conector personalizado»</strong>.</li>
            <li>Nombre: <strong>Mi Semana</strong>. En la dirección (URL), pega el enlace. Toca «Añadir».</li>
            <li>En un chat nuevo, comprueba que «Mi Semana» está encendido (en el botón de herramientas) y pídele lo que quieras.</li>
          </ol>
        </>
      ) : estado === "si" ? (
        <section className="card pad cc-card" aria-label="Conexión">
          <p className="vok">✓ Conectado{creada ? ` desde el ${new Date(creada.replace(" ", "T") + "Z").toLocaleDateString("es-ES", { day: "numeric", month: "long" })}` : ""}.</p>
          <p className="cc-nota">Si perdiste el enlace o quieres cortar el acceso, crea uno nuevo (el anterior deja de funcionar) o desconecta.</p>
          {confirmar ? (
            <div className="confirm" role="alert">
              {confirmar === "nuevo" ? "¿Crear un enlace nuevo? El de ahora deja de funcionar y tendrás que pegar el nuevo en Claude." : "¿Desconectar? Claude dejará de poder ver y cambiar tus datos."}
              <button className="btn sm warn" onClick={() => void (confirmar === "nuevo" ? crear() : quitar())} disabled={trabajando}>{confirmar === "nuevo" ? "Crear otro" : "Desconectar"}</button>
              <button className="btn sm ghost" onClick={() => setConfirmar("")}>No</button>
            </div>
          ) : (
            <div className="row actions">
              <button className="btn ghost" onClick={() => setConfirmar("nuevo")}>Crear un enlace nuevo</button>
              <button className="btn ghost" onClick={() => setConfirmar("quitar")}>Desconectar</button>
            </div>
          )}
        </section>
      ) : estado === "no" ? (
        <div className="row actions">
          <button className="btn" onClick={() => void crear()} disabled={trabajando}>{trabajando ? "Creando…" : "Crear mi enlace"}</button>
        </div>
      ) : null}
    </>
  );
}
