import { toMin } from "./dates";
import { claveMomento, enLaSemana, habitoDeMomento, habitoDeTarea, sortHabits, vecesDe } from "./habits";
import { bloqueDeSub, claveDe } from "./momentos";
import type { Bloque } from "./plan";
import { tipoPorNombre } from "./tipos";
import type { Habito, Tarea } from "./types";

/** Horario flexible: el día en mañana, tarde y noche. Lo usan la app (DiaFlexible) y el conector de Claude (ver_dia) */
export type Franja = "m" | "t" | "n";
export const FRANJAS: [Franja, string][] = [["m", "Mañana"], ["t", "Tarde"], ["n", "Noche"]];
export const franjaDe = (hora?: string): Franja => (!hora ? "m" : toMin(hora) < 720 ? "m" : toMin(hora) < 1080 ? "t" : "n");
/* Lo esencial va primero: compromisos, lo que cuenta como hábito y el trabajo, la vida espiritual y el estudio */
const ESENCIAL = new Set(["trabajo", "espiritual", "estudio"]);
export const esDiccion = (nombre: string) => claveMomento(nombre).includes("diccion");

/** `k` es la clave para moverlo (perfil/franjas): «b:HH:MM|nombre» (momento), «t:id» (tarea) o «h:id» (hábito) */
export type ItemFlexible = { k: string; t: string; franja: Franja; hecho: boolean; esencial: boolean; bloque?: Bloque; tarea?: Tarea; habito?: Habito };

/**
 * Todo lo de un día en su parte (mañana, tarde o noche), lo esencial primero: momentos y tareas con hora por su inicio; tareas sin hora
 * en la parte de su momento o en la mañana; los hábitos que no cuenta ya un momento o una tarea, por su hora. `franjas` (fecha → clave →
 * franja) manda sobre eso: es lo que la persona movió.
 */
export function itemsFlexible(o: { dia: string; blocks: Bloque[]; tareas: Tarea[]; habitos: Habito[]; hechos: string[]; habitosMomento?: Record<string, string>; franjas?: Record<string, Record<string, Franja>> }): ItemFlexible[] {
  const hechos = new Set(o.hechos);
  const movidas = o.franjas?.[o.dia] ?? {};
  const items: ItemFlexible[] = [];
  const contados = new Set<string>();
  for (const b of o.blocks) {
    const t = b.tarea ? o.tareas.find((x) => x.id === b.tarea) : undefined;
    const h = t ? habitoDeTarea(t, o.habitos) : habitoDeMomento(b.t, o.habitos, o.habitosMomento);
    if (h) contados.add(h.id);
    items.push(t
      ? { k: `t:${t.id}`, t: b.t, franja: franjaDe(b.s), hecho: t.done, esencial: !!h || ESENCIAL.has(tipoPorNombre(b.t) ?? ""), tarea: t }
      : { k: `b:${claveDe(b)}`, t: b.t, franja: franjaDe(b.s), hecho: hechos.has(claveDe(b)), esencial: !!(b.evento || b.church || h || ESENCIAL.has(tipoPorNombre(b.t) ?? "")), bloque: b });
  }
  for (const t of o.tareas.filter((x) => x.due === o.dia && !x.hora)) {
    const h = habitoDeTarea(t, o.habitos);
    if (h) contados.add(h.id);
    const m = t.momento ? bloqueDeSub(t.momento, o.blocks) : undefined;
    items.push({ k: `t:${t.id}`, t: t.title, franja: franjaDe(m?.s), hecho: t.done, esencial: !!h || ESENCIAL.has(tipoPorNombre(t.title) ?? ""), tarea: t });
  }
  /* La dicción tiene su tarjeta en Hoy; los hábitos de unas veces por semana ya cumplidos no salen */
  for (const h of sortHabits(o.habitos)) {
    if (h.tipo === "dejar" || contados.has(h.id) || esDiccion(h.name) || (!h.hechos[o.dia] && enLaSemana(h, o.dia) >= vecesDe(h))) continue;
    items.push({ k: `h:${h.id}`, t: h.name, franja: franjaDe(h.hora), hecho: !!h.hechos[o.dia], esencial: true, habito: h });
  }
  return items
    .map((x) => ({ ...x, franja: movidas[x.k] ?? x.franja }))
    .sort((a, b) => Number(b.esencial) - Number(a.esencial));
}
