"use client";

import { useEffect, useRef, useState } from "react";
import { useData } from "@/lib/data";
import { addD, toMin } from "@/lib/dates";
import type { Bloque } from "@/lib/plan";
import { tipoDe } from "@/lib/tipos";
import { useTipos } from "@/lib/usarTipos";
import IconoBloque from "./IconoBloque";
import AnadirAqui from "./AnadirAqui";
import MomentoSheet from "./MomentoSheet";
import TaskSheet from "./TaskSheet";
import { useFocus } from "./Shell";
import { bloqueDeSub } from "@/lib/momentos";
import { useMarcarTarea, useMarcarMomento } from "@/lib/usarMarcar";
import { habitoDeMomento, habitoDeTarea } from "@/lib/habits";
import type { Tarea } from "@/lib/types";
import AvisoDespertar from "./AvisoDespertar";
import Diario from "./Diario";
import FichaDiccion from "./FichaDiccion";
import { esDiccion } from "@/lib/flexible";
import type { Habito } from "@/lib/types";

const dur = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);
const libre = (min: number) => `${dur(min)} ${min === 1 || min === 60 ? "libre" : "libres"}`;
const aHora = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Cómo se guarda que un bloque del horario está hecho: por su hora de inicio y su nombre */
const clave = (b: Bloque) => `${b.s}|${b.t}`;
/** Un enlace escrito en la descripción de un momento (solo http/https) */
const enlaceEn = (t?: string) => t?.match(/https?:\/\/[^\s)]+/)?.[0];
const sinEnlace = (t?: string) => (t ?? "").replace(/https?:\/\/[^\s)]+/g, "").replace(/\s+/g, " ").trim();
/** Alto de la cápsula según lo que dura la actividad (44 px lo más corto, 132 px lo más largo) */
const alto = (min: number) => Math.round(Math.min(132, 44 + Math.max(0, min - 15) * 0.5));

/**
 * El día en una línea: cada actividad es una cápsula con su ícono (más alta cuanto más dura),
 * con su hora a la izquierda y un círculo a la derecha para decir «lo hice». Tocar el nombre lo abre para cambiarlo
 * ahí mismo (`MomentoSheet` si es del horario, `TaskSheet` si es una tarea); «Editar todo» abre el día entero.
 * La línea que las une se va llenando con la hora: continua lo que ya pasó, punteada lo que falta.
 * Entre dos actividades que aún no pasaron hay un «+» en la línea (en los ratos libres, «Planificar») que abre `AnadirAqui`:
 * lo nuevo va como subtarea de un momento vecino (se ve debajo de él, con su círculo y su temporizador) o como momento nuevo a esa hora.
 * Si el ícono tiene algo que abrir (el contador de ejercicio, el aviso para levantarse), es un botón.
 * `minuto` es el minuto actual si el día es hoy; -1 si es un día futuro; 1440 si ya pasó.
 */
export function Tira({ dia, blocks, minuto, onEditar, onEntreno }: { dia: string; blocks: Bloque[]; minuto: number; onEditar: () => void; onEntreno: () => void }) {
  const { perfil, savePerfil, tareas, save, hoy, planFor, habitos } = useData();
  const [aviso, setAviso] = useState<{ fecha: string; hora: string; cuando: string; pasado?: boolean } | null>(null);
  const [diario, setDiario] = useState(false);
  const [ficha, setFicha] = useState<Habito | null>(null);
  const [anadir, setAnadir] = useState<{ hora: string; dentro: { clave: string; nombre: string }[]; inicial: number } | null>(null);
  /* Tocar el nombre de algo lo abre para cambiarlo ahí mismo: un momento del horario o una tarea */
  const [cambiar, setCambiar] = useState<{ bloque?: Bloque; tarea?: Tarea } | null>(null);
  const abrir = (b: Bloque) => {
    const t = b.tarea ? tareas.find((x) => x.id === b.tarea) : undefined;
    setCambiar(t ? { tarea: t } : b.tarea ? null : { bloque: b });
  };
  const empezar = useFocus();
  const hechos = new Set(perfil.hechos?.[dia] ?? []);
  const estaHecho = (b: Bloque) => (b.tarea ? !!b.hecha : hechos.has(clave(b)));
  const marcarTarea = useMarcarTarea();
  const marcarMomento = useMarcarMomento(dia);
  /* Un momento o una tarea que cuenta como hábito: el hábito se marca a la vez */
  const habitoDe = (b: Bloque) => {
    if (b.tarea) {
      const t = tareas.find((x) => x.id === b.tarea);
      return t ? habitoDeTarea(t, habitos) : undefined;
    }
    return habitoDeMomento(b.t, habitos, perfil.habitosMomento);
  };
  const marcar = (b: Bloque) => {
    if (b.tarea) {
      const t = tareas.find((x) => x.id === b.tarea);
      if (t) marcarTarea(t);
      return;
    }
    marcarMomento(b);
  };
  /* Añadir algo en un punto del día: como momento nuevo a esa hora o, con el «+» que hay debajo de un momento, como subtarea de ese
     momento (el de arriba; nunca el de abajo: lo que se pone antes del desayuno no es parte del desayuno) */
  const anadirEn = (hora: string, vecinos: (Bloque | undefined)[], preferido?: Bloque) => {
    const dentro = vecinos.filter((x): x is Bloque => !!x && !x.tarea && toMin(x.e) > minuto);
    setAnadir({ hora, dentro: dentro.map((x) => ({ clave: clave(x), nombre: x.t })), inicial: preferido ? dentro.indexOf(preferido) : -1 });
  };
  /* Las subtareas de cada momento: tareas de ese día sin hora que apuntan a él */
  const subs = new Map<Bloque, Tarea[]>();
  for (const x of tareas) {
    if (x.due !== dia || x.hora || !x.momento) continue;
    const b = bloqueDeSub(x.momento, blocks);
    if (b) subs.set(b, [...(subs.get(b) ?? []), x]);
  }
  /* Solo llevan círculo de hecho las tareas y lo que cuenta como hábito (lo pidió David) */
  const conCheck = blocks.filter((b) => b.tarea || habitoDe(b));
  const nHechos = conCheck.filter(estaHecho).length;
  const esHoy = minuto >= 0 && minuto < 1440;
  const cuando = esHoy ? "hoy" : dia === addD(hoy, 1) ? "mañana" : "ese día";
  /* Qué es cada actividad: por las palabras de su nombre y, si no se reconoce, lo que dijo la IA */
  const memo = useTipos(blocks);
  const tipo = (b: Bloque) => tipoDe(b, memo);
  /* El despertador es la primera actividad de «despertar» del día */
  const despertar = blocks.find((b) => tipo(b) === "despertar");
  /* Para el ícono de «Dormir»: a qué hora toca levantarse al día siguiente */
  const despertarSig = dia >= hoy && blocks.some((b) => tipo(b) === "dormir") ? planFor(addD(dia, 1)).find((b) => tipo(b) === "despertar")?.s : undefined;

  /** Lo que abre el ícono de un bloque, si abre algo */
  const accionDe = (b: Bloque, paso: boolean): { label: string; pista: string; run: () => void } | null => {
    const k = tipo(b);
    /* Un hábito abre lo suyo: la ficha de dicción, o su enlace (video, PDF, la Biblia…); un momento con un enlace en su
       descripción (como la iglesia) lo abre también. Siempre, no solo cuando llega su hora */
    const h = b.tarea ? undefined : habitoDe(b);
    if (h && esDiccion(h.name)) return { label: `Ver tu ficha de ${h.name}`, pista: "Toca el ícono para ver tu ficha", run: () => setFicha(h) };
    const url = h?.enlace ?? enlaceEn(b.sub);
    if (url) return { label: `Abrir: ${b.t}`, pista: "Toca el ícono para abrir", run: () => open(url, "_blank", "noopener") };
    /* El contador, el diario y el temporizador se ofrecen cuando llega su momento (hoy, desde su hora), no antes */
    const llego = esHoy && toMin(b.s) <= minuto;
    if (llego && k === "ejercicio")
      return { label: `Abrir el contador de series: ${b.t}`, pista: "Toca el ícono para elegir tus series", run: onEntreno };
    if (dia >= hoy && b === despertar) {
      const pasado = esHoy && toMin(b.s) <= minuto;
      return {
        label: `Despertador: te levantas a las ${b.s}`,
        pista: pasado ? "¿Te levantaste a otra hora? Toca el ícono" : "Toca el ícono para poner tu despertador",
        run: () => setAviso({ fecha: dia, hora: b.s, cuando, pasado }),
      };
    }
    if (despertarSig && !paso && k === "dormir" && toMin(b.s) >= 18 * 60)
      return {
        label: `Despertador de mañana: te levantas a las ${despertarSig}`,
        pista: `Toca el ícono: despertador de las ${despertarSig}`,
        run: () => setAviso({ fecha: addD(dia, 1), hora: despertarSig, cuando: dia === hoy ? "mañana" : "al día siguiente" }),
      };
    if (llego && k === "diario") return { label: "Escribir tu diario de hoy", pista: "Toca el ícono para escribir tu diario", run: () => setDiario(true) };
    /* Una tarea con tiempo aproximado: su ícono empieza el temporizador */
    const t = b.tarea ? tareas.find((x) => x.id === b.tarea) : undefined;
    if (llego && t?.min && !t.done) return { label: `Empezar el temporizador de ${t.min} minutos: ${b.t}`, pista: `Toca el ícono para empezar ${t.min} min`, run: () => empezar(t) };
    return null;
  };

  /** Fila del momento actual cuando no hay ninguna actividad en curso */
  const filaAhora = (key: string, texto: string, plan?: string) => (
    <li key={key} className="lt-f lt-hueco ahora" aria-current="time">
      <span className="lt-h">{aHora(minuto)}</span>
      <span className="lt-c"><span className="lt-dot" aria-hidden="true" /></span>
      <span className="lt-b lt-hb">
        <span className="lt-ht">
          <span className="lt-t">Ahora</span>
          <span className="lt-s">{texto}</span>
        </span>
        {plan && <button className="lt-plan" onClick={() => anadirEn(plan, [])} aria-label={`Planificar a las ${plan}`}>Planificar</button>}
      </span>
    </li>
  );
  const primero = blocks[0];
  const ultimo = blocks[blocks.length - 1];

  /* Hoy, el día es una rueda: la línea va en su propia caja que se desliza y el cuadro dorado es una ventana fija
     en su mitad. Lo que queda dentro se acomoda solo (scroll-snap) y la ventana toma el alto de esa fila.
     Al abrir Hoy, cuando empieza otro momento y al volver a la app, la rueda vuelve sola a lo de ahora;
     si te alejas, sale «Volver a ahora». */
  const lista = useRef<HTMLOListElement>(null);
  const rueda = useRef<HTMLDivElement>(null);
  const ventana = useRef<HTMLDivElement>(null);
  const [lejos, setLejos] = useState(false);
  const hayDia = esHoy && blocks.length > 0;
  const actual = blocks.findIndex((b) => minuto >= toMin(b.s) && minuto < toMin(b.e));
  const claveAhora = hayDia ? `${dia}|${actual}` : "";
  const centrado = useRef("");
  const irAhora = (suave: boolean) => {
    const r = rueda.current, fila = lista.current?.querySelector<HTMLElement>(".lt-f.ahora");
    if (!r || !fila) return;
    const a = r.getBoundingClientRect(), f = fila.getBoundingClientRect();
    r.scrollBy({ top: f.top + f.height / 2 - (a.top + r.clientHeight / 2), behavior: suave ? "smooth" : "auto" });
  };
  useEffect(() => {
    if (!claveAhora) return;
    const primera = centrado.current.split("|")[0] !== dia;
    centrado.current = claveAhora;
    const id = requestAnimationFrame(() => {
      /* La primera vez, la página baja hasta «Tu día» para que la rueda llene la pantalla */
      if (primera) rueda.current?.closest("section")?.scrollIntoView({ block: "start" });
      irAhora(!primera);
    });
    const alVolver = () => { if (document.visibilityState === "visible") irAhora(false); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { cancelAnimationFrame(id); document.removeEventListener("visibilitychange", alVolver); };
  }, [claveAhora, dia]);
  /* Al deslizar: la ventana toma el alto de la fila que tiene dentro y se ve si estás lejos de lo de ahora */
  useEffect(() => {
    const r = rueda.current;
    if (!hayDia || !r) return;
    let pend = 0;
    const mirar = () => {
      pend = 0;
      const a = r.getBoundingClientRect(), mitad = a.top + r.clientHeight / 2;
      let mejor: HTMLElement | null = null, dist = Infinity;
      r.querySelectorAll<HTMLElement>(".lt-f").forEach((f) => {
        const x = f.getBoundingClientRect(), d = Math.abs(x.top + x.height / 2 - mitad);
        if (d < dist) { dist = d; mejor = f; }
      });
      const m = mejor as HTMLElement | null;
      if (m && ventana.current) ventana.current.style.height = `${Math.max(72, m.offsetHeight + 12)}px`;
      setLejos(!!m && !m.classList.contains("ahora"));
    };
    const alMover = () => { if (!pend) pend = requestAnimationFrame(mirar); };
    mirar();
    r.addEventListener("scroll", alMover, { passive: true });
    addEventListener("resize", alMover);
    return () => { r.removeEventListener("scroll", alMover); removeEventListener("resize", alMover); cancelAnimationFrame(pend); };
  }, [hayDia, blocks]);

  return (
    <section className="hy-sec lt-sec" aria-labelledby="lt-h">
      <div className="hy-sechead">
        <h2 id="lt-h" className="hy-h">{esHoy ? "Tu día" : "Ese día"}</h2>
        {conCheck.length > 0 && <span className="hy-count">{nHechos} de {conCheck.length}</span>}
        <button type="button" className="lt-editar" onClick={onEditar} aria-label={esHoy ? "Editar todo el día de hoy" : "Editar todo ese día"}>Editar todo</button>
      </div>
      {blocks.length ? (
        <div className={hayDia ? "lt-marco" : undefined}>
        {hayDia && <div className="lt-ventana" ref={ventana} aria-hidden="true" />}
        <div className={hayDia ? "lt-rueda" : undefined} ref={rueda} tabIndex={hayDia ? 0 : undefined} aria-label={hayDia ? "Tu día: desliza para verlo" : undefined}>
        <ol className={hayDia ? "lt lt-hoy" : "lt"} ref={lista}>
          {esHoy && minuto < toMin(primero.s) && filaAhora("antes", `Empiezas en ${dur(toMin(primero.s) - minuto)}`)}
          {blocks.map((b, i) => {
            const sig = blocks[i + 1];
            const hueco = sig ? toMin(sig.s) - toMin(b.e) : 0;
            const ahora = minuto >= toMin(b.s) && minuto < toMin(b.e);
            const paso = toMin(b.e) <= minuto;
            const hecho = estaHecho(b);
            const id = `lt-${dia}-${i}`;
            const largo = toMin(b.e) - toMin(b.s);
            const accion = accionDe(b, paso);
            const icono = <IconoBloque nombre={tipo(b)} />;
            const enHueco = !!sig && minuto >= toMin(b.e) && minuto < toMin(sig.s);
            const huecoPaso = !!sig && toMin(sig.s) <= minuto;
            return [
              <li key={id} className={`lt-f${ahora ? " ahora" : ""}${paso ? " paso" : ""}${hecho ? " hecho" : ""}`} aria-current={ahora ? "step" : undefined}>
                <span className="lt-h">{b.s}</span>
                <span className="lt-c">
                  {accion ? (
                    <button type="button" className="lt-cap lt-btn" style={{ height: alto(largo) }} aria-label={accion.label} onClick={accion.run}>{icono}</button>
                  ) : (
                    <span className="lt-cap" style={{ height: alto(largo) }}>{icono}</span>
                  )}
                </span>
                <span className="lt-b">
                  <button type="button" className="lt-txt" onClick={() => abrir(b)} aria-label={`Cambiar ${b.t}`}>
                    <span className="lt-t">{b.t}</span>
                    <span className="lt-s">
                      {ahora ? `Ahora, hasta las ${b.e}` : largo > 45 ? `${b.s} a ${b.e}, ${dur(largo)}` : dur(largo)}
                      {sinEnlace(b.sub) ? ` · ${sinEnlace(b.sub)}` : ""}
                      {habitoDe(b) ? ` · Hábito` : ""}
                    </span>
                  </button>
                  {accion && <span className="lt-s lt-pista">{accion.pista}</span>}
                </span>
                {(b.tarea || habitoDe(b)) && <input type="checkbox" className="hy-check" id={id} checked={hecho} onChange={() => marcar(b)} aria-label={`Hecho: ${b.t}`} />}
                {subs.has(b) && (
                  <ul className="lt-subs" aria-label={`Subtareas de ${b.t}`}>
                    {subs.get(b)!.map((x) => (
                      <li key={x.id} className={x.done ? "hecho" : undefined}>
                        <input type="checkbox" className="hy-check" checked={x.done} onChange={() => marcarTarea(x)} aria-label={`Hecho: ${x.title}`} />
                        <button type="button" className="lt-subt" onClick={() => setCambiar({ tarea: x })} aria-label={`Cambiar ${x.title}`}>{x.title}</button>
                        {!!x.min && !x.done && (
                          <button type="button" className="lt-tiempo" onClick={() => empezar(x)} aria-label={`Empezar el temporizador de ${x.min} minutos: ${x.title}`}>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
                            {x.min} min
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>,
              /* Entre dos actividades seguidas: un «+» en la línea para meter ahí una tarea */
              !!sig && !enHueco && hueco < 15 && dia >= hoy && toMin(b.e) > minuto && (
                <li key={id + "m"} className="lt-f lt-entre">
                  <span className="lt-h" />
                  <span className="lt-c">
                    <button type="button" className="lt-mas" onClick={() => anadirEn(b.e, [b], ahora ? b : undefined)} aria-label={`Añadir algo a las ${b.e}, entre ${b.t} y ${sig.t}`}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                    </button>
                  </span>
                </li>
              ),
              enHueco
                ? filaAhora(id + "h", libre(toMin(sig.s) - minuto), aHora(Math.max(minuto, Math.min(toMin(sig.s) - 5, Math.ceil(minuto / 5) * 5))))
                : hueco >= 15 && (
                    <li key={id + "h"} className={`lt-f lt-hueco${huecoPaso ? " paso" : ""}`}>
                      <span className="lt-h" />
                      <span className="lt-c" />
                      <span className="lt-b lt-hb">
                        <span className="lt-s">{libre(hueco)}</span>
                        {dia >= hoy && !huecoPaso && <button className="lt-plan" onClick={() => anadirEn(b.e, [])} aria-label={`Planificar a las ${b.e}`}>Planificar</button>}
                      </span>
                    </li>
                  ),
            ];
          })}
          {esHoy && minuto >= toMin(ultimo.e) && filaAhora("despues", "Tu día terminó. A descansar.")}
        </ol>
        </div>
        {hayDia && lejos && <button type="button" className="lt-volver" onClick={() => irAhora(true)}>Volver a ahora</button>}
        </div>
      ) : (
        <p className="hy-empty">Todavía no hay horario para este día.</p>
      )}
      {aviso && <AvisoDespertar fecha={aviso.fecha} hora={aviso.hora} cuando={aviso.cuando} pasado={aviso.pasado} onClose={() => setAviso(null)} />}
      {diario && <Diario hoja onClose={() => setDiario(false)} />}
      {ficha && <FichaDiccion dia={dia} habito={ficha} onClose={() => setFicha(null)} />}
      {cambiar?.bloque && <MomentoSheet dia={dia} bloque={cambiar.bloque} onClose={() => setCambiar(null)} />}
      {cambiar?.tarea && <TaskSheet editar={cambiar.tarea} onClose={() => setCambiar(null)} />}
      {anadir && <AnadirAqui dia={dia} hora={anadir.hora} dentro={anadir.dentro} inicial={anadir.inicial} onClose={() => setAnadir(null)} />}
    </section>
  );
}
