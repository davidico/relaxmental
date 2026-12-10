/**
 * Conector de Mi Semana para Claude (claude.ai › Conectores): un servidor MCP.
 *
 * Es un Worker aparte (relaxmental-mcp), fuera de Cloudflare Access, porque Claude no puede
 * iniciar sesión con el código por correo. En su lugar, cada persona crea en Perfil ›
 * «Conectar con Claude» un enlace con una clave personal: /mcp/<clave>. Aquí solo se guarda
 * el SHA-256 de la clave (tabla `claves`), y la clave dice de quién son los datos.
 *
 * Con el enlace, Claude lee y cambia directamente las mismas filas que la app (tabla `items`):
 * la app las vuelve a leer al abrirla o al volver a ella. Antes de cambiar o borrar algo
 * importante se guarda una copia (perfil/<id>Respaldo y perfil/papeleraClaude).
 *
 * MCP «Streamable HTTP» sin estado: cada POST trae un mensaje JSON-RPC y se responde en JSON.
 */

import { baseDe, planDe, type Bloque, type Eventos, type Plantilla } from "../lib/plan";
import { claveDe, bloqueDeSub } from "../lib/momentos";
import type { Habito, Tarea } from "../lib/types";
import { FRANJAS, itemsFlexible, type Franja } from "../lib/flexible";
import { habitoDeMomento, habitoDeTarea, marcarHabito } from "../lib/habits";

interface D1Result<T> { results: T[] }
interface D1Prepared {
  bind(...v: unknown[]): D1Prepared;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<{ meta?: { changes?: number } }>;
}
interface D1Database { prepare(sql: string): D1Prepared }
interface Env { DB: D1Database }

const APP = "https://relaxmental.davidcueva-dico.workers.dev";
const TABLAS = ["tareas", "notas", "habitos", "carpetas", "dias", "perfil"] as const;
type Tabla = (typeof TABLAS)[number];
/** Lo del perfil que, antes de cambiarlo, se copia en perfil/<id>Respaldo */
const CON_RESPALDO = new Set(["plantilla", "reglas", "eventos", "memoria", "metasSemana", "habitosMomento"]);
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const fechaOk = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const horaOk = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const newId = () => crypto.randomUUID();
const ahoraISO = () => new Date().toISOString();

/* ---------- Hora de Berlín ---------- */

function berlin(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}
const diaSemana = (f: string) => DIAS[new Date(`${f}T12:00:00Z`).getUTCDay()];

/* ---------- Datos (las mismas filas que usa la app) ---------- */

class Datos {
  constructor(private db: D1Database, private email: string) {}

  async todas<T>(tabla: Tabla): Promise<T[]> {
    const { results } = await this.db.prepare("SELECT data FROM items WHERE user_email = ? AND tabla = ?").bind(this.email, tabla).all<{ data: string }>();
    return results.flatMap((r) => { try { return [JSON.parse(r.data) as T]; } catch { return []; } });
  }
  async una<T>(tabla: Tabla, id: string): Promise<T | null> {
    const { results } = await this.db.prepare("SELECT data FROM items WHERE user_email = ? AND tabla = ? AND id = ?").bind(this.email, tabla, id).all<{ data: string }>();
    try { return results[0] ? (JSON.parse(results[0].data) as T) : null; } catch { return null; }
  }
  async ids(tabla: Tabla): Promise<string[]> {
    const { results } = await this.db.prepare("SELECT id FROM items WHERE user_email = ? AND tabla = ? ORDER BY id").bind(this.email, tabla).all<{ id: string }>();
    return results.map((r) => r.id);
  }
  async poner(tabla: Tabla, id: string, data: unknown) {
    const txt = JSON.stringify(data);
    if (txt.length > 200_000) throw new Error("Es demasiado grande para guardarlo (más de 200 000 letras).");
    await this.db
      .prepare("INSERT INTO items (user_email, tabla, id, data, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT (user_email, tabla, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
      .bind(this.email, tabla, id, txt)
      .run();
  }
  async quitar(tabla: Tabla, id: string) {
    await this.db.prepare("DELETE FROM items WHERE user_email = ? AND tabla = ? AND id = ?").bind(this.email, tabla, id).run();
  }
  /** Copia de lo importante del perfil antes de cambiarlo */
  async respaldo(tabla: Tabla, id: string) {
    if (tabla !== "perfil" || !CON_RESPALDO.has(id)) return;
    const viejo = await this.una<unknown>("perfil", id);
    if (viejo != null) await this.poner("perfil", `${id}Respaldo`, id === "reglas" ? viejo : { data: viejo, updated: ahoraISO(), de: "claude" });
  }
  /** Lo borrado por Claude queda en perfil/papeleraClaude (las 30 últimas cosas) */
  async papelera(tabla: Tabla, id: string, data: unknown) {
    const lista = ((await this.una<unknown[]>("perfil", "papeleraClaude")) ?? []).slice(0, 29);
    await this.poner("perfil", "papeleraClaude", [{ tabla, id, data, borrado: ahoraISO() }, ...lista]);
  }
  async perfil() {
    const [plantilla, eventos, hechos, flexible, franjas, habitosMomento] = await Promise.all([
      this.una<Plantilla>("perfil", "plantilla"),
      this.una<Eventos>("perfil", "eventos"),
      this.una<Record<string, string[]>>("perfil", "hechos"),
      this.una<{ on?: boolean }>("perfil", "flexible"),
      this.una<Record<string, Record<string, Franja>>>("perfil", "franjas"),
      this.una<Record<string, string>>("perfil", "habitosMomento"),
    ]);
    return { plantilla: plantilla ?? {}, eventos: eventos ?? {}, hechos: hechos ?? {}, flexible: !!flexible?.on, franjas: franjas ?? {}, habitosMomento: habitosMomento ?? undefined };
  }
}

/* ---------- Ayudas ---------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Texto (con «- » para listas y **negrita**) al HTML del editor de notas */
function aHtml(texto: string) {
  const out: string[] = [];
  let lista: string[] = [];
  const fin = () => { if (lista.length) out.push(`<ul>${lista.map((l) => `<li><p>${l}</p></li>`).join("")}</ul>`); lista = []; };
  const fmt = (l: string) => esc(l).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  for (const linea of texto.split("\n")) {
    const m = linea.match(/^\s*[-*•]\s+(.*)$/);
    if (m) { lista.push(fmt(m[1])); continue; }
    fin();
    const h = linea.match(/^#{1,3}\s+(.*)$/);
    if (h) out.push(`<h2>${fmt(h[1])}</h2>`);
    else if (linea.trim()) out.push(`<p>${fmt(linea)}</p>`);
  }
  fin();
  return out.join("") || "<p></p>";
}
const sinHtml = (h: string) => h.replace(/<\/(p|li|h\d)>/g, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();
const llano = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

function resumenDe(tabla: Tabla, id: string, x: Record<string, unknown>): Record<string, unknown> {
  if (tabla === "tareas") {
    const t = x as unknown as Tarea;
    return { id, titulo: t.title, fecha: t.due || "(pendiente, sin fecha)", hora: t.hora, fin: t.fin, momento: t.momento, hecha: t.done, meta: !!t.meta, lado: t.lado };
  }
  if (tabla === "notas") {
    const texto = String(x.text ?? "") || sinHtml(String(x.html ?? ""));
    return { id, titulo: x.title || "(sin título)", etiqueta: x.folder, fecha: x.ref || String(x.created ?? "").slice(0, 10), fijada: x.fijada, inicio: texto.slice(0, 160) };
  }
  if (tabla === "habitos") {
    const h = x as unknown as Habito;
    return { id, nombre: h.name, tipo: h.tipo ?? "marca", hora: h.hora, dias_por_semana: h.veces, unidad: h.unidad, objetivo: h.objetivo };
  }
  if (tabla === "carpetas") return { id, nombre: x.name, seccion: x.parent ? `dentro de ${x.parent}` : "(sección)", privada: x.privada };
  return { id };
}

/* ---------- Herramientas ---------- */

type Args = Record<string, unknown>;
interface Herramienta {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  run: (d: Datos, a: Args) => Promise<unknown>;
}

const TABLA_SCHEMA = { type: "string", enum: [...TABLAS], description: "tareas, notas, habitos, carpetas (etiquetas y secciones del Cerebro), dias (días ajustados: id = fecha) o perfil" };

const FORMAS = `Formas de los datos (JSON, igual que en la app):
- tareas: {id, title, step:"", due:"AAAA-MM-DD" o "" (sin fecha = Pendientes), hora?:"HH:MM", fin?:"HH:MM", min?:minutos, done:bool, created, meta?:bool (meta del Planner), lado?:"personal"|"trabajo", momento?:"HH:MM|nombre del momento" (subtarea dentro de ese momento, sin hora), habito?:id}
- notas: {id, title, text (texto llano para buscar), html (lo que se ve), folder (id de la etiqueta), kind:"nota", ref (fecha del diario o ""), created, updated, tipo?:"lista", items?:[{id,t,ok}], fijada?}
- habitos: {id, name, area:"salud", orden, hechos:{fecha:true}, created, tipo?:"marca"|"medible"|"dejar", unidad?, cantidades?:{fecha:n}, objetivo?, hora?, veces?:1-7, enlace?:"https://…" (botón «Abrir» en Hoy)}
- carpetas: {id, name, parent: null (sección) o id de la sección (etiqueta), area, orden, created, privada?}
- dias (id = fecha): lista de momentos [{s:"HH:MM", e:"HH:MM", t:nombre, a:área, sub?:descripción}]. Si un día no está, sale de la semana tipo + compromisos.
- perfil: plantilla ({"0".."6" (0 = domingo): momentos}), eventos ({fecha: [{t, s?, e?, nota?}]}), reglas ({text, updated}), memoria ([{id, texto, fecha, origen:"tu"}]), hechos ({fecha: ["HH:MM|nombre"]} momentos marcados), flexible ({on:true} = Hoy en horario flexible; null = fijo), franjas ({fecha: {clave: "m"|"t"|"n"}} lo movido a mañana/tarde/noche en el flexible; mejor con mover_bloque), avisos, metasSemana, semanas, hablarCon…`;

const NOMBRE_FRANJA: Record<string, Franja> = { manana: "m", tarde: "t", noche: "n" };
/** El horario flexible del día, como la persona lo ve en Hoy: cada parte con lo que tiene y cómo marcarlo */
function flexibleDe(fecha: string, bloques: Bloque[], tareas: Tarea[], habitos: Habito[], perfil: Awaited<ReturnType<Datos["perfil"]>>) {
  const items = itemsFlexible({ dia: fecha, blocks: bloques, tareas, habitos, hechos: perfil.hechos[fecha] ?? [], habitosMomento: perfil.habitosMomento, franjas: perfil.franjas });
  return Object.fromEntries(
    FRANJAS.map(([f]) => [
      Object.keys(NOMBRE_FRANJA).find((k) => NOMBRE_FRANJA[k] === f),
      items.filter((x) => x.franja === f).map((x) => ({
        t: x.t,
        clave: x.k,
        hecho: x.hecho,
        esencial: x.esencial,
        marcar: x.tarea ? { que: "tarea", id: x.tarea.id } : x.bloque ? { que: "momento", id: claveDe(x.bloque) } : { que: "habito", id: x.habito!.id },
      })),
    ]),
  );
}
async function moverA(d: Datos, fecha: string, clave: string, a: unknown) {
  const f = NOMBRE_FRANJA[llano(String(a ?? ""))];
  if (!f) throw new Error("La parte del día es manana, tarde o noche.");
  if (!/^[bth]:/.test(clave)) throw new Error("La clave es la que da ver_dia en flexible (b:…, t:… o h:…).");
  const todas = (await d.una<Record<string, Record<string, Franja>>>("perfil", "franjas")) ?? {};
  const desde = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  await d.poner("perfil", "franjas", Object.fromEntries(Object.entries({ ...todas, [fecha]: { ...(todas[fecha] ?? {}), [clave]: f } }).filter(([x]) => x >= desde)));
}

const HERRAMIENTAS: Herramienta[] = [
  {
    name: "mover_bloque",
    description: "Horario flexible: pasa algo del día a otra parte (mañana, tarde o noche), solo ese día, como «Mover…» en la app. La clave es la que da ver_dia en flexible.",
    inputSchema: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "AAAA-MM-DD (sin ella, hoy)" },
        clave: { type: "string", description: "La clave de ver_dia › flexible (b:HH:MM|nombre, t:id o h:id)" },
        a: { type: "string", enum: ["manana", "tarde", "noche"] },
      },
      required: ["clave", "a"],
    },
    async run(d, a) {
      const fecha = fechaOk(a.fecha) ? a.fecha : berlin().fecha;
      await moverA(d, fecha, String(a.clave), a.a);
      return { ok: true };
    },
  },
  {
    name: "ver_dia",
    description: "Lo primero que conviene mirar: la fecha y hora de ahora (Berlín) y el día pedido como lo ve la persona en Hoy: sus momentos con sus subtareas, las tareas y metas del día, cuáles están hechas y sus hábitos. También el horario flexible (manana, tarde, noche: todo lo del día en cada parte, lo esencial primero, con su «clave» para mover_bloque y «marcar»); `modo` dice si la persona usa el fijo o el flexible. Sin fecha, hoy.",
    inputSchema: { type: "object", properties: { fecha: { type: "string", description: "AAAA-MM-DD; sin ella, hoy" } } },
    annotations: { readOnlyHint: true },
    async run(d, a) {
      const ahora = berlin();
      const fecha = fechaOk(a.fecha) ? a.fecha : ahora.fecha;
      const [perfil, dias, tareas, habitos] = await Promise.all([d.perfil(), d.una<Bloque[]>("dias", fecha), d.todas<Tarea>("tareas"), d.todas<Habito>("habitos")]);
      const diasMap = Array.isArray(dias) ? { [fecha]: dias } : {};
      const bloques = planDe(fecha, { ...perfil, dias: diasMap, tareas });
      const hechos = new Set(perfil.hechos[fecha] ?? []);
      const libres = bloques.filter((b) => !b.tarea);
      const delDia = tareas.filter((t) => t.due === fecha);
      const subDe = new Map<string, Tarea[]>();
      for (const t of delDia) {
        if (!t.momento) continue;
        const b = bloqueDeSub(t.momento, libres);
        if (b) subDe.set(claveDe(b), [...(subDe.get(claveDe(b)) ?? []), t]);
      }
      return {
        ahora: `${diaSemana(ahora.fecha)} ${ahora.fecha}, ${ahora.hora} (Berlín)`,
        fecha,
        dia: diaSemana(fecha),
        ajustado_a_mano: Array.isArray(dias),
        momentos: bloques.map((b) =>
          b.tarea
            ? { s: b.s, e: b.e, t: b.t, tarea_id: b.tarea, hecha: !!b.hecha }
            : { s: b.s, e: b.e, t: b.t, sub: b.sub, a: b.a, clave: claveDe(b), hecho: hechos.has(claveDe(b)), subtareas: (subDe.get(claveDe(b)) ?? []).map((t) => ({ id: t.id, titulo: t.title, hecha: t.done })) },
        ),
        sin_hora: delDia.filter((t) => !t.hora && !t.momento).map((t) => ({ id: t.id, titulo: t.title, meta: !!t.meta, lado: t.lado, hecha: t.done })),
        compromisos: perfil.eventos[fecha] ?? [],
        habitos: habitos.map((h) => ({ id: h.id, nombre: h.name, hecho: !!h.hechos?.[fecha], cantidad: h.cantidades?.[fecha] })),
        pendientes_sin_fecha: tareas.filter((t) => !t.due && !t.done).length,
        modo: perfil.flexible ? "flexible" : "fijo",
        ...(perfil.flexible ? { flexible: flexibleDe(fecha, bloques, tareas, habitos, perfil) } : {}),
      };
    },
  },
  {
    name: "buscar",
    description: "Lista o busca en una tabla y devuelve un resumen con el id de cada cosa (para leerla o cambiarla después). En notas busca en el título y el texto.",
    inputSchema: {
      type: "object",
      properties: {
        tabla: TABLA_SCHEMA,
        texto: { type: "string", description: "Palabras a buscar (opcional)" },
        desde: { type: "string", description: "Fecha mínima AAAA-MM-DD (tareas: su día; notas: su fecha)" },
        hasta: { type: "string", description: "Fecha máxima AAAA-MM-DD" },
        sin_hacer: { type: "boolean", description: "Tareas: solo las que no están hechas" },
        etiqueta: { type: "string", description: "Notas: id de la etiqueta (carpeta)" },
        limite: { type: "number", description: "Cuántas como mucho (50 por defecto, 300 máximo)" },
      },
      required: ["tabla"],
    },
    annotations: { readOnlyHint: true },
    async run(d, a) {
      const tabla = a.tabla as Tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      if (tabla === "dias" || tabla === "perfil") return { ids: await d.ids(tabla) };
      const limite = Math.min(300, Math.max(1, Number(a.limite) || 50));
      const q = llano(String(a.texto ?? ""));
      const palabras = q.split(/\s+/).filter(Boolean);
      let todas = (await d.todas<Record<string, unknown>>(tabla)).filter((x) => x && x.id);
      const fechaDe = (x: Record<string, unknown>) => String(tabla === "tareas" ? x.due ?? "" : x.ref || String(x.created ?? "").slice(0, 10));
      if (fechaOk(a.desde)) todas = todas.filter((x) => fechaDe(x) >= (a.desde as string));
      if (fechaOk(a.hasta)) todas = todas.filter((x) => fechaDe(x) && fechaDe(x) <= (a.hasta as string));
      if (tabla === "tareas" && a.sin_hacer) todas = todas.filter((x) => !x.done);
      if (tabla === "notas" && a.etiqueta) todas = todas.filter((x) => x.folder === a.etiqueta);
      if (palabras.length) {
        const txt = (x: Record<string, unknown>) => llano(`${x.title ?? ""} ${x.name ?? ""} ${x.text ?? ""} ${x.step ?? ""}`);
        todas = todas.filter((x) => palabras.every((p) => txt(x).includes(p)));
      }
      todas.sort((x, y) => fechaDe(y).localeCompare(fechaDe(x)));
      return { total: todas.length, resultados: todas.slice(0, limite).map((x) => resumenDe(tabla, String(x.id), x)) };
    },
  },
  {
    name: "leer",
    description: "Lee una cosa entera (su JSON completo) por tabla e id. En perfil, el id es el nombre (plantilla, eventos, reglas, memoria…); en dias, la fecha.",
    inputSchema: { type: "object", properties: { tabla: TABLA_SCHEMA, id: { type: "string" } }, required: ["tabla", "id"] },
    annotations: { readOnlyHint: true },
    async run(d, a) {
      const tabla = a.tabla as Tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      const v = await d.una<Record<string, unknown>>(tabla, String(a.id));
      if (v == null) return { encontrado: false };
      if (tabla === "notas" && v.html && !v.text) v.text = sinHtml(String(v.html));
      return v;
    },
  },
  {
    name: "nueva_tarea",
    description: "Crea una tarea o meta. Sin fecha queda en Pendientes. Con fecha sale ese día (sin hora, en «Sin hora»); con hora es un bloque propio; con momento va como subtarea dentro de ese momento del día (usa la «clave» que da ver_dia).",
    inputSchema: {
      type: "object",
      properties: {
        titulo: { type: "string" },
        fecha: { type: "string", description: "AAAA-MM-DD (opcional)" },
        hora: { type: "string", description: "HH:MM (opcional, necesita fecha)" },
        fin: { type: "string", description: "HH:MM de fin (opcional)" },
        minutos: { type: "number", description: "Tiempo aproximado (opcional)" },
        momento: { type: "string", description: "Clave «HH:MM|nombre» del momento donde va dentro (opcional, necesita fecha)" },
        meta: { type: "boolean", description: "Es una meta del Planner (no una tarea para tachar)" },
        lado: { type: "string", enum: ["personal", "trabajo"] },
        bloque: { type: "string", enum: ["manana", "tarde", "noche"], description: "Horario flexible: en qué parte del día va (necesita fecha; sin hora va a la mañana)" },
      },
      required: ["titulo"],
    },
    async run(d, a) {
      const titulo = String(a.titulo ?? "").trim();
      if (!titulo) throw new Error("Falta el título.");
      const t: Tarea = { id: newId(), title: titulo.slice(0, 300), step: "", due: fechaOk(a.fecha) ? a.fecha : "", done: false, created: ahoraISO() };
      if (t.due && horaOk(a.hora) && !a.momento) { t.hora = a.hora; if (horaOk(a.fin)) t.fin = a.fin; }
      if (t.due && typeof a.momento === "string" && a.momento.includes("|")) t.momento = a.momento;
      if (Number(a.minutos) > 0) t.min = Math.round(Number(a.minutos));
      if (a.meta) t.meta = true;
      if (a.lado === "trabajo") { t.lado = "trabajo"; if (!a.meta) t.meta = false; }
      else if (a.lado === "personal" && a.meta) t.lado = "personal";
      await d.poner("tareas", t.id, t);
      if (t.due && a.bloque) await moverA(d, t.due, `t:${t.id}`, a.bloque);
      return { ok: true, creada: t };
    },
  },
  {
    name: "nueva_nota",
    description: "Crea una nota en el Cerebro. El texto admite líneas «- » para listas, «# » para títulos y **negrita**. Con casillas=true se crea una lista de casillas (una línea = una casilla). La etiqueta es el id de una carpeta (buscar tabla carpetas); sin ella va a «notas».",
    inputSchema: {
      type: "object",
      properties: {
        titulo: { type: "string" },
        texto: { type: "string" },
        etiqueta: { type: "string", description: "id de la carpeta (opcional)" },
        casillas: { type: "boolean" },
        fijada: { type: "boolean" },
      },
      required: ["texto"],
    },
    async run(d, a) {
      const texto = String(a.texto ?? "").trim();
      const now = ahoraISO();
      const base = { id: newId(), folder: String(a.etiqueta || "notas"), kind: "nota", title: String(a.titulo ?? "").slice(0, 200), ref: "", created: now, updated: now, ...(a.fijada ? { fijada: true } : {}) };
      const nota = a.casillas
        ? (() => {
            const items = texto.split("\n").map((l) => l.replace(/^\s*([-*•]|\[ ?x?\])\s*/i, "").trim()).filter(Boolean).map((t) => ({ id: newId(), t, ok: false }));
            return { ...base, tipo: "lista", items, text: items.map((i) => i.t).join("\n") };
          })()
        : { ...base, html: aHtml(texto), text: texto.replace(/\*\*/g, "") };
      await d.poner("notas", nota.id, nota);
      return { ok: true, id: nota.id, enlace: `${APP}/cerebro` };
    },
  },
  {
    name: "marcar",
    description: "Marca como hecho (o no) un momento del día, una tarea o un hábito. Para un hábito medible se puede anotar la cantidad.",
    inputSchema: {
      type: "object",
      properties: {
        que: { type: "string", enum: ["momento", "tarea", "habito"] },
        id: { type: "string", description: "tarea: su id; hábito: su id o su nombre; momento: su clave «HH:MM|nombre»" },
        fecha: { type: "string", description: "AAAA-MM-DD (momento y hábito; sin ella, hoy)" },
        hecho: { type: "boolean", description: "true por defecto" },
        cantidad: { type: "number", description: "Hábito medible: cantidad de ese día (0 la borra)" },
      },
      required: ["que", "id"],
    },
    async run(d, a) {
      const hecho = a.hecho !== false;
      const fecha = fechaOk(a.fecha) ? a.fecha : berlin().fecha;
      const id = String(a.id);
      if (a.que === "tarea") {
        const t = await d.una<Tarea>("tareas", id);
        if (!t) throw new Error("No encuentro esa tarea.");
        await d.poner("tareas", id, { ...t, done: hecho });
        const h = t.due ? habitoDeTarea(t, await d.todas<Habito>("habitos")) : undefined;
        if (h) await d.poner("habitos", h.id, marcarHabito(h, t.due, hecho));
        return { ok: true, ...(h ? { habito: h.name } : {}) };
      }
      if (a.que === "habito") {
        const todos = await d.todas<Habito>("habitos");
        const h = todos.find((x) => x.id === id) ?? todos.find((x) => llano(x.name) === llano(id)) ?? todos.find((x) => llano(x.name).includes(llano(id)));
        if (!h) throw new Error(`No encuentro ese hábito. Hay: ${todos.map((x) => x.name).join(", ")}`);
        const hechos = { ...(h.hechos ?? {}) };
        const cantidades = { ...(h.cantidades ?? {}) };
        if (typeof a.cantidad === "number") {
          const n = Math.max(0, Math.round(a.cantidad * 100) / 100);
          if (n > 0) cantidades[fecha] = n; else delete cantidades[fecha];
          if (n > 0 && n >= (h.objetivo ?? 0)) hechos[fecha] = true; else delete hechos[fecha];
        } else if (hecho) {
          hechos[fecha] = true;
          if (h.tipo === "medible" && h.objetivo && (cantidades[fecha] ?? 0) < h.objetivo) cantidades[fecha] = h.objetivo;
        } else delete hechos[fecha];
        await d.poner("habitos", h.id, { ...h, hechos, ...(h.tipo === "medible" ? { cantidades } : {}) });
        return { ok: true, habito: h.name };
      }
      if (a.que === "momento") {
        if (!id.includes("|")) throw new Error("La clave del momento es «HH:MM|nombre» (la da ver_dia).");
        const todos = ((await d.una<Record<string, string[]>>("perfil", "hechos")) ?? {});
        const lista = new Set(todos[fecha] ?? []);
        if (hecho) lista.add(id); else lista.delete(id);
        await d.poner("perfil", "hechos", { ...todos, [fecha]: [...lista] });
        /* Como en la app: si el momento cuenta como hábito, el hábito se marca a la vez */
        const h = habitoDeMomento(id.slice(id.indexOf("|") + 1), await d.todas<Habito>("habitos"), (await d.una<Record<string, string>>("perfil", "habitosMomento")) ?? undefined);
        if (h) await d.poner("habitos", h.id, marcarHabito(h, fecha, hecho));
        return { ok: true, ...(h ? { habito: h.name } : {}) };
      }
      throw new Error("«que» tiene que ser momento, tarea o habito.");
    },
  },
  {
    name: "cambiar_dia",
    description: "Deja un día con los momentos que le pases (lista completa, en orden; solo ese día: la semana tipo no cambia). Mira antes ver_dia y pásale todos los momentos que deben quedar (no las tareas con hora, que van aparte). Las subtareas y marcas de hecho siguen a su momento si conserva el nombre o la hora de inicio.",
    inputSchema: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "AAAA-MM-DD" },
        momentos: {
          type: "array",
          items: { type: "object", properties: { s: { type: "string" }, e: { type: "string" }, t: { type: "string" }, sub: { type: "string" }, a: { type: "string" } }, required: ["s", "e", "t"] },
        },
      },
      required: ["fecha", "momentos"],
    },
    async run(d, a) {
      if (!fechaOk(a.fecha)) throw new Error("La fecha es AAAA-MM-DD.");
      const fecha = a.fecha;
      if (!Array.isArray(a.momentos)) throw new Error("Faltan los momentos.");
      const nuevos: Bloque[] = [];
      for (const m of a.momentos as Record<string, unknown>[]) {
        if (!horaOk(m.s) || !horaOk(m.e) || !String(m.t ?? "").trim()) throw new Error(`Momento mal escrito: ${JSON.stringify(m)} (s y e en HH:MM, t el nombre).`);
        const b: Bloque = { s: m.s, e: m.e, t: String(m.t).trim().slice(0, 120), a: (String(m.a || "casa") as Bloque["a"]) };
        if (m.sub && String(m.sub).trim()) b.sub = String(m.sub).trim().slice(0, 500);
        nuevos.push(b);
      }
      nuevos.sort((x, y) => x.s.localeCompare(y.s));
      const [perfil, dia, tareas] = await Promise.all([d.perfil(), d.una<Bloque[]>("dias", fecha), d.todas<Tarea>("tareas")]);
      const antes = baseDe(fecha, { ...perfil, dias: Array.isArray(dia) ? { [fecha]: dia } : {} });
      /* Lo que estaba unido a un momento (subtareas, marcas) pasa al nuevo con su nombre o, si no, con su hora */
      const destino = (clave: string) => {
        if (nuevos.some((b) => claveDe(b) === clave)) return clave;
        const [s, ...r] = clave.split("|");
        const nombre = r.join("|");
        const b = nuevos.find((x) => x.t === nombre) ?? nuevos.find((x) => x.s === s);
        return b ? claveDe(b) : null;
      };
      let movidas = 0;
      for (const t of tareas.filter((t) => t.due === fecha && t.momento)) {
        const viejo = bloqueDeSub(t.momento!, antes);
        const nueva = destino(viejo ? claveDe(viejo) : t.momento!);
        if (nueva && nueva !== t.momento) { await d.poner("tareas", t.id, { ...t, momento: nueva }); movidas++; }
        if (!nueva) { const { momento: _m, ...resto } = t; await d.poner("tareas", t.id, resto); movidas++; }
      }
      const marcas = perfil.hechos[fecha];
      if (marcas?.length) {
        const nuevasMarcas = [...new Set(marcas.map(destino).filter((x): x is string => !!x))];
        await d.poner("perfil", "hechos", { ...perfil.hechos, [fecha]: nuevasMarcas });
      }
      await d.poner("dias", fecha, nuevos);
      return { ok: true, fecha, momentos: nuevos.length, subtareas_ajustadas: movidas };
    },
  },
  {
    name: "guardar",
    description: `Crea o cambia cualquier cosa de la app (acceso total). Con modo "cambiar" (por defecto) mezcla los campos que pases con los que ya tiene; con "reemplazar" lo deja exactamente como lo pases. Sin id en tareas, notas, hábitos o carpetas, crea una nueva. En dias y en listas del perfil siempre se reemplaza. Lo importante del perfil se copia antes en perfil/<id>Respaldo. Lee antes lo que vayas a cambiar.\n\n${FORMAS}`,
    inputSchema: {
      type: "object",
      properties: {
        tabla: TABLA_SCHEMA,
        id: { type: "string", description: "Sin id: crea una nueva (no en dias ni perfil)" },
        datos: { description: "Los campos (objeto) o, en dias y listas del perfil, la lista entera" },
        modo: { type: "string", enum: ["cambiar", "reemplazar"] },
      },
      required: ["tabla", "datos"],
    },
    async run(d, a) {
      const tabla = a.tabla as Tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      let datos = a.datos;
      if (typeof datos === "string") { try { datos = JSON.parse(datos); } catch { /* texto suelto */ } }
      let id = String(a.id ?? "").trim();
      if (!id) {
        if (tabla === "dias" || tabla === "perfil") throw new Error("En dias y perfil hace falta el id (la fecha o el nombre).");
        id = newId();
      }
      if (tabla === "dias" && (!fechaOk(id) || !Array.isArray(datos))) throw new Error("En dias el id es la fecha y los datos, la lista de momentos (mejor usa cambiar_dia).");
      const viejo = await d.una<unknown>(tabla, id);
      let nuevo: unknown = datos;
      const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
      if (a.modo !== "reemplazar" && objeto(viejo) && objeto(datos)) nuevo = { ...viejo, ...datos };
      if (objeto(nuevo) && tabla !== "perfil") {
        nuevo.id = id;
        if (!nuevo.created) nuevo.created = ahoraISO();
        if (tabla === "tareas") { nuevo.title ??= ""; nuevo.step ??= ""; nuevo.due ??= ""; nuevo.done ??= false; }
        if (tabla === "habitos") { nuevo.hechos ??= {}; nuevo.area ??= "salud"; nuevo.orden ??= 99; }
        if (tabla === "carpetas") { nuevo.parent ??= null; nuevo.area ??= "casa"; nuevo.orden ??= 99; }
        if (tabla === "notas") {
          nuevo.kind ??= "nota"; nuevo.ref ??= ""; nuevo.title ??= ""; nuevo.folder ??= "notas";
          /* Si se cambia el texto llano y no el HTML, el HTML sigue al texto */
          if (objeto(datos) && typeof datos.text === "string" && datos.html === undefined && !nuevo.tipo) nuevo.html = aHtml(datos.text);
          if (objeto(datos) && typeof datos.html === "string" && datos.text === undefined) nuevo.text = sinHtml(datos.html);
          nuevo.updated = ahoraISO();
        }
      }
      await d.respaldo(tabla, id);
      await d.poner(tabla, id, nuevo);
      return { ok: true, tabla, id, creado: viejo == null };
    },
  },
  {
    name: "borrar",
    description: "Borra una cosa (tarea, nota, hábito, carpeta, día ajustado o dato del perfil). Queda una copia en perfil/papeleraClaude por si hay que recuperarla. Borrar un día ajustado (dias) lo devuelve a la semana tipo.",
    inputSchema: { type: "object", properties: { tabla: TABLA_SCHEMA, id: { type: "string" } }, required: ["tabla", "id"] },
    annotations: { destructiveHint: true },
    async run(d, a) {
      const tabla = a.tabla as Tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      const id = String(a.id);
      if (tabla === "perfil" && id === "papeleraClaude") throw new Error("La papelera no se borra desde aquí.");
      const viejo = await d.una<unknown>(tabla, id);
      if (viejo == null) return { ok: false, motivo: "No existe." };
      await d.papelera(tabla, id, viejo);
      await d.quitar(tabla, id);
      return { ok: true };
    },
  },
];

/* ---------- MCP (JSON-RPC por HTTP) ---------- */

const VERSIONES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCCIONES = `Mi Semana es la app personal de la persona para organizar su vida: su día hora por hora (momentos), tareas y metas, hábitos, notas (el «Cerebro») y su perfil (semana tipo, compromisos, reglas, memoria). Con estas herramientas lees y cambias sus datos de verdad y al momento: lo que guardes lo ve al abrir la app. La hora es la de Berlín. Empieza con ver_dia. Para cambiar algo, léelo antes; usa nueva_tarea, nueva_nota, marcar y cambiar_dia para lo normal, y guardar/borrar para todo lo demás. La semana tipo (perfil/plantilla) es el modelo de cada semana: para cambiar solo un día usa cambiar_dia. Si la persona usa el horario flexible (ver_dia › modo), háblale de su día en mañana, tarde y noche (ver_dia › flexible): mueve cosas con mover_bloque, márcalas con marcar y crea tareas con nueva_tarea y su bloque. Responde en el idioma de la persona y di en una frase qué cambiaste.`;

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
const rpcOk = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const rpcErr = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function manejar(m: Rpc, d: Datos): Promise<unknown | null> {
  if (m.id === undefined) return null; // notificación: no lleva respuesta
  switch (m.method) {
    case "initialize": {
      const pedida = String(m.params?.protocolVersion ?? "");
      return rpcOk(m.id, {
        protocolVersion: VERSIONES.includes(pedida) ? pedida : VERSIONES[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "mi-semana", title: "Mi Semana", version: "1.0.0" },
        instructions: INSTRUCCIONES,
      });
    }
    case "ping":
      return rpcOk(m.id, {});
    case "tools/list":
      return rpcOk(m.id, { tools: HERRAMIENTAS.map(({ run: _r, ...h }) => h) });
    case "tools/call": {
      const h = HERRAMIENTAS.find((x) => x.name === m.params?.name);
      if (!h) return rpcErr(m.id, -32602, `Herramienta desconocida: ${String(m.params?.name)}`);
      try {
        const r = await h.run(d, (m.params?.arguments ?? {}) as Args);
        return rpcOk(m.id, { content: [{ type: "text", text: JSON.stringify(r, null, 1) }] });
      } catch (e) {
        return rpcOk(m.id, { content: [{ type: "text", text: `No se pudo: ${e instanceof Error ? e.message : String(e)}` }], isError: true });
      }
    }
    case "resources/list":
      return rpcOk(m.id, { resources: [] });
    case "prompts/list":
      return rpcOk(m.id, { prompts: [] });
    default:
      return rpcErr(m.id, -32601, `Método no disponible: ${m.method}`);
  }
}

/** Lo que enseña el widget: los momentos de hoy y de mañana (hora, nombre y si está hecho) */
/** El tiempo de hoy en Berlín (Open-Meteo, sin clave); Cloudflare lo guarda 15 min */
async function tiempoBerlin() {
  try {
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FBerlin&forecast_days=1", { cf: { cacheTtl: 900, cacheEverything: true } } as RequestInit);
    const j = (await r.json()) as { current: { temperature_2m: number; weather_code: number }; daily: { temperature_2m_max: number[]; temperature_2m_min: number[] } };
    const c = j.current.weather_code;
    const icono = c === 0 ? "☀" : c <= 2 ? "⛅" : c === 3 ? "☁" : c <= 48 ? "🌫" : c >= 95 ? "⛈" : (c >= 71 && c <= 77) || c === 85 || c === 86 ? "❄" : "🌧";
    return { icono, t: Math.round(j.current.temperature_2m), min: Math.round(j.daily.temperature_2m_min[0]), max: Math.round(j.daily.temperature_2m_max[0]) };
  } catch {
    return null;
  }
}

async function widgetDe(d: Datos) {
  const ahora = berlin();
  const manana = new Date(`${ahora.fecha}T12:00:00Z`);
  manana.setUTCDate(manana.getUTCDate() + 1);
  const fechas = [ahora.fecha, manana.toISOString().slice(0, 10)];
  const [perfil, tareas, habitos, tiempo, ...dias] = await Promise.all([d.perfil(), d.todas<Tarea>("tareas"), d.todas<Habito>("habitos"), tiempoBerlin(), ...fechas.map((f) => d.una<Bloque[]>("dias", f))]);
  /* Lo que abre tocar el cuadro: el enlace de su hábito (video, la Biblia…) o uno escrito en su descripción, como en Hoy */
  const urlDe = (b: Bloque) => {
    const t = b.tarea ? tareas.find((x) => x.id === b.tarea) : undefined;
    const h = b.tarea ? (t ? habitoDeTarea(t, habitos) : undefined) : habitoDeMomento(b.t, habitos, perfil.habitosMomento);
    return h?.enlace ?? b.sub?.match(/https?:\/\/[^\s)]+/)?.[0] ?? "";
  };
  const out: Record<string, { s: string; e: string; t: string; hecho: boolean; url: string }[]> = {};
  fechas.forEach((f, i) => {
    const hechos = new Set(perfil.hechos[f] ?? []);
    out[f] = planDe(f, { ...perfil, dias: Array.isArray(dias[i]) ? { [f]: dias[i] as Bloque[] } : {}, tareas }).map((b) => ({
      s: b.s, e: b.e, t: b.t, hecho: b.tarea ? !!b.hecha : hechos.has(claveDe(b)), url: urlDe(b),
    }));
  });
  return { ahora: `${ahora.fecha} ${ahora.hora}`, tiempo, dias: out };
}

const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    /* El widget de Android (carpeta android/) lee aquí, con la misma clave, el día de hoy y el de mañana: solo lectura */
    const w = url.pathname.match(/^\/widget\/([A-Za-z0-9_-]{20,100})\/?$/);
    if (w) {
      const { results } = await env.DB.prepare("SELECT user_email FROM claves WHERE hash = ?").bind(await sha256(w[1])).all<{ user_email: string }>();
      if (!results[0]) return json({ error: "Este enlace ya no vale: crea uno nuevo en Mi Semana › Perfil › Conectar con Claude." }, 401);
      return json(await widgetDe(new Datos(env.DB, results[0].user_email)));
    }
    const m = url.pathname.match(/^\/mcp\/([A-Za-z0-9_-]{20,100})\/?$/);
    if (!m) return new Response("Mi Semana: conector para Claude. El enlace se crea en la app, en Perfil › Conectar con Claude.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    const { results } = await env.DB.prepare("SELECT user_email FROM claves WHERE hash = ?").bind(await sha256(m[1])).all<{ user_email: string }>();
    const email = results[0]?.user_email;
    if (!email) return json(rpcErr(null, -32001, "Este enlace ya no vale: crea uno nuevo en Mi Semana › Perfil › Conectar con Claude."), 401);
    if (req.method === "GET" || req.method === "DELETE") return new Response(null, { status: 405, headers: { allow: "POST" } });
    if (req.method !== "POST") return new Response(null, { status: 405 });

    let body: unknown;
    try { body = await req.json(); } catch { return json(rpcErr(null, -32700, "JSON inválido"), 400); }
    const d = new Datos(env.DB, email);
    try {
      if (Array.isArray(body)) {
        const out = (await Promise.all(body.map((x) => manejar(x as Rpc, d)))).filter(Boolean);
        return out.length ? json(out) : new Response(null, { status: 202 });
      }
      const r = await manejar(body as Rpc, d);
      return r ? json(r) : new Response(null, { status: 202 });
    } catch (e) {
      console.error(e);
      return json(rpcErr((body as Rpc)?.id ?? null, -32603, "Error del servidor"), 500);
    }
  },
};
