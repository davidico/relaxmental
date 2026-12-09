"use client";

import { useData } from "./data";
import { habitoDeMomento, habitoDeTarea, marcarHabito } from "./habits";
import { addD } from "./dates";
import { claveDe } from "./momentos";
import type { Bloque } from "./plan";
import type { Tarea } from "./types";

/**
 * Marcar una tarea (o desmarcarla). Si cuenta para un hábito (elegido o reconocido por su nombre),
 * el hábito se marca también ese día: así los hábitos que pones en tu día se cuentan solos.
 */
export function useMarcarTarea() {
  const { habitos, save } = useData();
  return (x: Tarea, hecho = !x.done) => {
    save("tareas", { ...x, done: hecho });
    const h = x.due ? habitoDeTarea(x, habitos) : undefined;
    if (h) save("habitos", marcarHabito(h, x.due, hecho));
  };
}

/** Marcar un momento del horario hecho (o desmarcarlo) ese día: se guarda en `perfil/hechos` (45 días) y marca su hábito */
export function useMarcarMomento(dia: string) {
  const { habitos, save, perfil, savePerfil, hoy } = useData();
  const hechos = new Set(perfil.hechos?.[dia] ?? []);
  return (b: Pick<Bloque, "s" | "t">) => {
    const k = claveDe(b);
    const h = habitoDeMomento(b.t, habitos, perfil.habitosMomento);
    if (h) save("habitos", marcarHabito(h, dia, !hechos.has(k)));
    const lista = hechos.has(k) ? [...hechos].filter((x) => x !== k) : [...hechos, k];
    const desde = addD(hoy, -45);
    savePerfil("hechos", Object.fromEntries(Object.entries({ ...(perfil.hechos ?? {}), [dia]: lista }).filter(([f, xs]) => f >= desde && xs.length)));
  };
}
