"use client";

import { useData } from "@/lib/data";
import { addD } from "@/lib/dates";
import { marcarHabito } from "@/lib/habits";
import { FRANJAS, itemsFlexible, type Franja, type ItemFlexible } from "@/lib/flexible";
import { useMarcarMomento, useMarcarTarea } from "@/lib/usarMarcar";

/**
 * Horario flexible: el día en mañana, tarde y noche, sin horas. En cada parte, todo lo que toca ese día (momentos, tareas y
 * hábitos), lo esencial primero. Cada cosa se marca hecha o se pasa a otra parte del día (`perfil/franjas`: fecha → clave → franja).
 */
export default function DiaFlexible({ dia }: { dia: string }) {
  const { planFor, tareas, habitos, perfil, savePerfil, save, hoy } = useData();
  const marcarTarea = useMarcarTarea();
  const marcarMomento = useMarcarMomento(dia);
  const franjas = (perfil.franjas ?? {}) as Record<string, Record<string, Franja>>;
  const items = itemsFlexible({ dia, blocks: planFor(dia), tareas, habitos, hechos: perfil.hechos?.[dia] ?? [], habitosMomento: perfil.habitosMomento, franjas });
  const marcar = (x: ItemFlexible) => (x.tarea ? marcarTarea(x.tarea) : x.bloque ? marcarMomento(x.bloque) : x.habito && save("habitos", marcarHabito(x.habito, dia, !x.hecho)));

  const mover = (k: string, f: Franja) => {
    const desde = addD(hoy, -45);
    savePerfil("franjas", Object.fromEntries(Object.entries({ ...franjas, [dia]: { ...(franjas[dia] ?? {}), [k]: f } }).filter(([d]) => d >= desde)));
  };

  return (
    <>
      {FRANJAS.map(([f, nombre]) => {
        const xs = items.filter((x) => x.franja === f);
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
                    <input type="checkbox" id={`fx-${x.k}`} className="hy-check" checked={x.hecho} onChange={() => marcar(x)} />
                    <label htmlFor={`fx-${x.k}`} className="hy-task-b">
                      <span className="hy-task-t">{x.t}</span>
                      {!x.esencial && <span className="hy-step">Opcional</span>}
                    </label>
                    {x.habito?.enlace && <a className="hy-start" href={x.habito.enlace} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${x.t}`}>Abrir</a>}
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
