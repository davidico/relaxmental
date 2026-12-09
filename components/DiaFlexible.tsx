"use client";

import { useData } from "@/lib/data";
import { addD, toMin } from "@/lib/dates";
import { claveMomento, enLaSemana, habitoDeMomento, habitoDeTarea, marcarHabito, sortHabits, vecesDe } from "@/lib/habits";
import { bloqueDeSub, claveDe } from "@/lib/momentos";
import { tipoPorNombre } from "@/lib/tipos";
import { useMarcarMomento, useMarcarTarea } from "@/lib/usarMarcar";

type Franja = "m" | "t" | "n";
const FRANJAS: [Franja, string][] = [["m", "Mañana"], ["t", "Tarde"], ["n", "Noche"]];
const franjaDe = (hora?: string): Franja => (!hora ? "m" : toMin(hora) < 720 ? "m" : toMin(hora) < 1080 ? "t" : "n");
/* Lo esencial va primero: compromisos, lo que cuenta como hábito y el trabajo, la vida espiritual y el estudio */
const ESENCIAL = new Set(["trabajo", "espiritual", "estudio"]);
const esDiccion = (nombre: string) => claveMomento(nombre).includes("diccion");

type Item = { k: string; t: string; franja: Franja; hecho: boolean; esencial: boolean; marcar: () => void; enlace?: string };

/**
 * Horario flexible: el día en mañana, tarde y noche, sin horas. En cada parte, todo lo que toca ese día (momentos, tareas y
 * hábitos), lo esencial primero. Cada cosa se marca hecha o se pasa a otra parte del día (`perfil/franjas`: fecha → clave → franja).
 */
export default function DiaFlexible({ dia }: { dia: string }) {
  const { planFor, tareas, habitos, perfil, savePerfil, save, hoy } = useData();
  const marcarTarea = useMarcarTarea();
  const marcarMomento = useMarcarMomento(dia);
  const hechos = new Set(perfil.hechos?.[dia] ?? []);
  const franjas = (perfil.franjas ?? {}) as Record<string, Record<string, Franja>>;
  const movidas = franjas[dia] ?? {};
  const blocks = planFor(dia);
  const items: Item[] = [];
  const contados = new Set<string>();

  for (const b of blocks) {
    const t = b.tarea ? tareas.find((x) => x.id === b.tarea) : undefined;
    const h = t ? habitoDeTarea(t, habitos) : habitoDeMomento(b.t, habitos, perfil.habitosMomento);
    if (h) contados.add(h.id);
    items.push({
      k: t ? `t:${t.id}` : `b:${claveDe(b)}`,
      t: b.t,
      franja: franjaDe(b.s),
      hecho: t ? t.done : hechos.has(claveDe(b)),
      esencial: !!(b.evento || b.church || h || ESENCIAL.has(tipoPorNombre(b.t) ?? "")),
      marcar: () => (t ? marcarTarea(t) : marcarMomento(b)),
    });
  }
  /* Las tareas y metas del día sin hora: las de dentro de un momento, en la parte del día de ese momento */
  for (const t of tareas.filter((x) => x.due === dia && !x.hora)) {
    const h = habitoDeTarea(t, habitos);
    if (h) contados.add(h.id);
    const m = t.momento ? bloqueDeSub(t.momento, blocks) : undefined;
    items.push({ k: `t:${t.id}`, t: t.title, franja: franjaDe(m?.s), hecho: t.done, esencial: !!h || ESENCIAL.has(tipoPorNombre(t.title) ?? ""), marcar: () => marcarTarea(t) });
  }
  /* Los hábitos que no están ya en el día por un momento o una tarea (la dicción tiene su tarjeta) */
  for (const h of sortHabits(habitos)) {
    if (h.tipo === "dejar" || contados.has(h.id) || esDiccion(h.name) || (!h.hechos[dia] && enLaSemana(h, dia) >= vecesDe(h))) continue;
    items.push({ k: `h:${h.id}`, t: h.name, franja: franjaDe(h.hora), hecho: !!h.hechos[dia], esencial: true, marcar: () => save("habitos", marcarHabito(h, dia, !h.hechos[dia])), enlace: h.enlace });
  }

  const mover = (k: string, f: Franja) => {
    const desde = addD(hoy, -45);
    savePerfil("franjas", Object.fromEntries(Object.entries({ ...franjas, [dia]: { ...movidas, [k]: f } }).filter(([d]) => d >= desde)));
  };

  return (
    <>
      {FRANJAS.map(([f, nombre]) => {
        const xs = items.filter((x) => (movidas[x.k] ?? x.franja) === f).sort((a, b) => Number(b.esencial) - Number(a.esencial));
        return (
          <section key={f} aria-labelledby={`fx-${f}`} className="hy-sec">
            <div className="hy-sechead">
              <h2 id={`fx-${f}`} className="hy-h">{nombre}</h2>
              {xs.length > 0 && <span className="hy-count">{xs.filter((x) => x.hecho).length} de {xs.length}</span>}
            </div>
            {xs.length ? (
              <ul className="hy-pros">
                {xs.map((x) => (
                  <li key={x.k} className={`hy-pro${x.hecho ? " hecho" : ""}`}>
                    <input type="checkbox" id={`fx-${x.k}`} className="hy-check" checked={x.hecho} onChange={x.marcar} />
                    <label htmlFor={`fx-${x.k}`} className="hy-task-b">
                      <span className="hy-task-t">{x.t}</span>
                      {!x.esencial && <span className="hy-step">Opcional</span>}
                    </label>
                    {x.enlace && <a className="hy-start" href={x.enlace} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${x.t}`}>Abrir</a>}
                    <select className="fx-mover" value="" onChange={(e) => e.target.value && mover(x.k, e.target.value as Franja)} aria-label={`Pasar «${x.t}» a otra parte del día`}>
                      <option value="" disabled>Mover…</option>
                      {FRANJAS.filter(([v]) => v !== f).map(([v, n]) => <option key={v} value={v}>A la {n.toLowerCase()}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hy-step fx-vacio">Nada por ahora.</p>
            )}
          </section>
        );
      })}
    </>
  );
}
