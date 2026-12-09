"use client";

import { useEffect, useState } from "react";
import { useData, newId } from "@/lib/data";
import { DOW, MES, addD, ds, pd } from "@/lib/dates";
import { textoEventos } from "@/lib/plan";
import DiaFlexible from "@/components/DiaFlexible";
import { useNow, submitOnCtrlEnter } from "@/lib/hooks";
import type { Tarea } from "@/lib/types";
import { useFocus } from "@/components/Shell";
import { folderOptions } from "@/lib/folders";
import DayEditor from "@/components/DayEditor";
import Entreno from "@/components/Entreno";
import Diario from "@/components/Diario";
import { Tira } from "@/components/DiaTira";
import HorarioSemana from "@/components/HorarioSemana";
import PlanificarSemana from "@/components/PlanificarSemana";
import { bloqueDeSub } from "@/lib/momentos";
import { useMarcarTarea } from "@/lib/usarMarcar";
import TaskSheet from "@/components/TaskSheet";
import WhenDialog from "@/components/WhenDialog";
import { borrarTarea } from "@/lib/deshacer";
import PushBanner from "@/components/PushBanner";
import VoiceButton from "@/components/VoiceButton";

export default function Hoy() {
  const { eventos, planFor, perfil } = useData();
  /* Horario flexible (DiaFlexible): escondido, sin botón para encenderlo (a David no le gustó); solo sale si perfil/flexible está puesto */
  const flexible = !!(perfil.flexible as { on?: boolean } | null | undefined)?.on;
  const now = useNow();
  const t = ds(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  /* El día que se está viendo: hoy, u otro de la semana elegido en la tira */
  const [elegido, setElegido] = useState<string | null>(null);
  const dia = elegido ?? t;
  const ir = (d: string) => setElegido(d === t ? null : d);
  const esHoy = dia === t;
  const fecha = pd(dia);
  const blocks = planFor(dia);
  const evs = eventos[dia] ?? [];
  const [editing, setEditing] = useState(false);
  /* Dos pestañas: el día (la línea) y la semana hora por hora */
  const [vista, setVista] = useState<"dia" | "semana">("dia");
  useEffect(() => {
    try {
      if (localStorage.getItem("mi-semana-hoy-vista") === "semana") setVista("semana");
    } catch {}
  }, []);
  /* Desde el resumen del domingo: «Armar la semana que viene» abre la pestaña Semana */
  useEffect(() => {
    const ver = () => {
      setVista("semana");
      scrollTo({ top: 0 });
    };
    addEventListener("mi-semana:ver-semana", ver);
    return () => removeEventListener("mi-semana:ver-semana", ver);
  }, []);
  const cambiarVista = (v: "dia" | "semana") => {
    setVista(v);
    try {
      localStorage.setItem("mi-semana-hoy-vista", v);
    } catch {}
  };
  const [entreno, setEntreno] = useState(false);
  const [verDiario, setVerDiario] = useState(false);
  /* El aviso del bloque de ejercicio abre directamente el entrenamiento (/hoy#entreno), y el recordatorio del diario, el diario (/hoy#diario) */
  useEffect(() => {
    if (location.hash === "#entreno") setEntreno(true);
    else if (location.hash === "#diario") setVerDiario(true);
    else return;
    history.replaceState(null, "", location.pathname);
  }, []);

  const evTxt = evs.length ? `${esHoy ? "Hoy: " : ""}${textoEventos(evs)}` : "";

  return (
    <div className="hy">
      <header className="hy-head">
        <button className="btn hy-newtask" onClick={() => dispatchEvent(new Event("mi-semana:nueva-tarea"))}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          Nueva tarea
        </button>
        <h1>
          {DOW[fecha.getDay()]} {fecha.getDate()}
          <span className="hy-month"> de {MES[fecha.getMonth()]}</span>
        </h1>
        <p className="sub">
          <span className="hy-month-m">{MES[fecha.getMonth()][0].toUpperCase() + MES[fecha.getMonth()].slice(1)}{evTxt ? " · " : ""}</span>
          {evTxt}
        </p>
        {vista === "dia" && (
        <div className="hy-dias" role="group" aria-label="Cambiar de día">
          <button type="button" className="hy-dia-b" aria-label="Día anterior" onClick={() => ir(addD(dia, -1))}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" /></svg>
          </button>
          {!esHoy && <button type="button" className="hy-dia-hoy" onClick={() => setElegido(null)}>Hoy</button>}
          <button type="button" className="hy-dia-b" aria-label="Día siguiente" onClick={() => ir(addD(dia, 1))}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg>
          </button>
        </div>
        )}
      </header>
      <div className="sem-vista hy-vista" role="tablist" aria-label="Cómo ver tu tiempo">
        <button role="tab" aria-selected={vista === "dia"} onClick={() => cambiarVista("dia")}>Día</button>
        <button role="tab" aria-selected={vista === "semana"} onClick={() => cambiarVista("semana")}>Semana</button>
      </div>
      {esHoy && <PushBanner />}

      <div className="hy-dots" aria-hidden="true" />

      {vista === "semana" ? (
        <HorarioSemana />
      ) : (
      <div className="hy-grid">
        <div className="hy-col">
          {esHoy && <Atrasadas day={t} />}
          {flexible ? (
            <DiaFlexible dia={dia} />
          ) : (
            <>
              <SinHora day={dia} hoy={t} />
              <Tira dia={dia} blocks={blocks} minuto={esHoy ? minute : dia < t ? 1440 : -1} onEditar={() => setEditing(true)} onEntreno={() => setEntreno(true)} />
            </>
          )}
        </div>
        {/* El orden del código es el que se ve (y el del teclado): en el móvil todo va en una columna */}
        <div className="hy-col hy-side">
          <Capture />
          {esHoy && (
            <>
              <Diario />
              <PlanificarSemana donde="hoy" />
            </>
          )}
        </div>
      </div>
      )}
      {editing && <DayEditor date={dia} onClose={() => setEditing(false)} />}
      {entreno && <Entreno onClose={() => setEntreno(false)} />}
      {verDiario && <Diario hoja onClose={() => setVerDiario(false)} />}
    </div>
  );
}

/* ---------- Metas y tareas de ese día que no tienen hora (las que tienen hora van en la línea de tiempo) ---------- */
function SinHora({ day, hoy }: { day: string; hoy: string }) {
  const { tareas, save, planFor } = useData();
  const startFocus = useFocus();
  const [cambiar, setCambiar] = useState<Tarea | null>(null);
  const marcarTarea = useMarcarTarea();
  /* Las que se marcan hechas en esta visita */
  const [recien, setRecien] = useState<string[]>([]);
  const delDia = tareas.filter((x) => x.due === day);
  /* Las subtareas de un momento del día se ven en la línea, debajo de ese momento */
  const bloques = planFor(day);
  const xs = delDia.filter((x) => !x.hora && !(x.momento && bloqueDeSub(x.momento, bloques))).sort((a, b) => a.created.localeCompare(b.created));
  /* Si ya no queda nada por hacer, la sección no sale (hoy y los días que vienen). Lo que marcas ahora mismo se queda
     a la vista hasta que salgas, por si quieres desmarcarlo; en los días pasados sí se ve lo que hiciste. */
  const queda = xs.some((x) => !x.done || recien.includes(x.id));
  if (!xs.length || (day >= hoy && !queda)) return null;
  const primera = day === hoy ? xs.find((x) => !x.done) : undefined;
  return (
    <section aria-labelledby="hy-una" className="hy-sec">
      <div className="hy-sechead">
        <h2 id="hy-una" className="hy-h">{day === hoy ? "Para hoy, sin hora" : "Sin hora"}</h2>
        <span className="hy-count">{xs.filter((x) => x.done).length} de {xs.length}</span>
      </div>
      <ul className="hy-pros">
        {xs.map((x) => (
          <li key={x.id} className={`hy-pro${x.done ? " hecho" : ""}`}>
            <input type="checkbox" className="hy-check" checked={x.done} onChange={() => { if (!x.done) setRecien((r) => [...r, x.id]); marcarTarea(x); }} aria-label={`Hecho: ${x.title}`} />
            {/* Tocar el nombre abre la tarea para cambiarla; el círculo la marca */}
            <button type="button" className="hy-task-b hy-task-btn" onClick={() => setCambiar(x)} aria-label={`Cambiar ${x.title}`}>
              <span className="hy-task-t">{x.title}</span>
              {x.step && !x.done && <span className="hy-step">Primer paso: {x.step}</span>}
            </button>
            {x.id === primera?.id && (
              <button className="hy-start" onClick={() => startFocus(x)} aria-label={`Empezar 10 minutos: ${x.title}`}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
                10 min
              </button>
            )}
          </li>
        ))}
      </ul>
      {cambiar && <TaskSheet editar={cambiar} onClose={() => setCambiar(null)} />}
    </section>
  );
}

/* ---------- Lo que quedó sin hacer: tú decides qué pasa con cada cosa ---------- */
function Atrasadas({ day }: { day: string }) {
  const { tareas, save, remove } = useData();
  const [otroDia, setOtroDia] = useState<Tarea | null>(null);
  const [todas, setTodas] = useState(false);
  const xs = tareas.filter((x) => !x.done && x.due && x.due < day).sort((a, b) => b.due.localeCompare(a.due));
  if (!xs.length) return null;
  const ayer = addD(day, -1);
  const soloAyer = xs.every((x) => x.due === ayer);
  const vis = todas ? xs : xs.slice(0, 4);
  return (
    <div className="hy-atr" role="group" aria-labelledby="hy-atr-h">
      <h3 id="hy-atr-h" className={`hy-atr-h${soloAyer ? "" : " mayus"}`}>
        {soloAyer ? "Ayer " : ""}
        {xs.length === 1 ? "quedó 1 cosa" : `quedaron ${xs.length} cosas`} sin hacer{soloAyer ? "" : " de otros días"}
      </h3>
      <p className="hy-atr-p">¿Qué hago con {xs.length === 1 ? "ella" : "cada una"}?</p>
      <ul className="hy-atr-l">
        {vis.map((x) => (
          <li key={x.id}>
            <span className="hy-atr-t">
              {x.title}
              {x.due !== ayer && <span className="hy-step"> · del {pd(x.due).getDate()} de {MES[pd(x.due).getMonth()]}</span>}
            </span>
            <div className="hy-atr-b">
              <button className="btn sm" onClick={() => save("tareas", { ...x, due: day })} aria-label={`Pasar a hoy: ${x.title}`}>Hoy</button>
              <button className="btn ghost sm" onClick={() => setOtroDia(x)} aria-label={`Pasar a otro día: ${x.title}`}>Otro día</button>
              <button className="btn ghost sm" onClick={() => borrarTarea(x, save, remove)} aria-label={`Ya no hacerlo: ${x.title}`}>Ya no</button>
            </div>
          </li>
        ))}
      </ul>
      {xs.length > vis.length && <button className="linkbtn" onClick={() => setTodas(true)}>Ver las {xs.length - vis.length} restantes</button>}
      {otroDia && (
        <WhenDialog
          due={addD(day, 1)}
          hora={otroDia.hora ?? ""}
          hoy={day}
          onCancel={() => setOtroDia(null)}
          onDone={(due, hora) => {
            save("tareas", { ...otroDia, due, hora: due && hora ? hora : undefined });
            setOtroDia(null);
          }}
        />
      )}
    </div>
  );
}

/* ---------- Sácalo de la cabeza (solo escritorio; en el celular está en el botón +) ---------- */
function Capture() {
  const { carpetas, save } = useData();
  const [folder, setFolder] = useState("notas");
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);
  const guardar = () => {
    if (!text.trim()) return;
    save("notas", { id: newId(), folder, kind: "nota", title: "", text: text.trim(), ref: "", created: new Date().toISOString() });
    setText("");
    setSaved(true);
  };
  return (
    <section aria-labelledby="hy-cap" className="hy-sec hy-capture">
      <h2 id="hy-cap">Sácalo de la cabeza</h2>
      <form
        className="hy-capform"
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        <label htmlFor="hy-cap-in" className="hy-caplbl">Una idea, un sueño o algo que no quieres olvidar</label>
        <textarea id="hy-cap-in" rows={3} placeholder="Escribe o dicta…" value={text} onChange={(e) => { setText(e.target.value); setSaved(false); }} onKeyDown={submitOnCtrlEnter} />
        <VoiceButton onText={(p) => { setText((x) => [x.trim(), ...p].filter(Boolean).join("\n\n")); setSaved(false); }} />
        <div className="hy-capfoot">
          <label htmlFor="hy-cap-f" className="sr-only">Carpeta</label>
          <select id="hy-cap-f" value={folder} onChange={(e) => setFolder(e.target.value)}>
            {folderOptions(carpetas).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          <button className="btn" type="submit" disabled={!text.trim()}>Guardar en el cerebro</button>
        </div>
        {saved && <span className="vok" role="status">✓ Guardado en el cerebro</span>}
      </form>
    </section>
  );
}
