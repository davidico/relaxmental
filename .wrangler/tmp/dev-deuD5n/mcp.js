var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// lib/dates.ts
var pad = /* @__PURE__ */ __name((n) => String(n).padStart(2, "0"), "pad");
var ds = /* @__PURE__ */ __name((d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, "ds");
var pd = /* @__PURE__ */ __name((s) => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}, "pd");
var addD = /* @__PURE__ */ __name((s, n) => {
  const d = pd(s);
  d.setDate(d.getDate() + n);
  return ds(d);
}, "addD");
var today = /* @__PURE__ */ __name(() => ds(/* @__PURE__ */ new Date()), "today");
var mondayOf = /* @__PURE__ */ __name((s) => {
  const d = pd(s);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return ds(d);
}, "mondayOf");
var toMin = /* @__PURE__ */ __name((t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}, "toMin");

// lib/tipos.ts
var llano = /* @__PURE__ */ __name((t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(), "llano");
var REGLAS = [
  [/despert|levant/, "despertar"],
  [/pastilla|medicament|medicina|vitamina|remedio|tableta|suplement/, "pastilla"],
  [/dormir|acostar|a la cama|desconect/, "dormir"],
  [/ejercicio|entren|deporte|gym|gimnasio|correr|workout|caminar|caminata|paseo|pasear|yoga|estir|pesas|nadar|bici/, "ejercicio"],
  [/desayun|almuerz|comida|\bcomer\b|\bcena|merienda|cocin/, "comida"],
  [/ducha|duchar|\bbano\b|\baseo\b|higiene/, "aseo"],
  [/\borar\b|oracion|biblia|devocional|iglesia|\bculto\b|\bmisa\b|rezar|medit|gratitud/, "espiritual"],
  [/\bdiario\b/, "diario"],
  [/escribir/, "escribir"],
  [/leer|lectura|libro/, "leer"],
  [/estudi|clase|curso|aleman|ingles|idioma|aprender|practicar/, "estudio"],
  [/llamar|llamada|telefon/, "llamada"],
  [/familia|\bhij[oa]s?\b|\bbebe\b|\bninos?\b|pareja|espos|amig|reunion|visita|\bcita\b/, "gente"],
  [/limpi|\borden(ar)?\b|lavar|\bropa\b|hogar|\bcasa\b/, "casa"],
  [/compra|supermercado|mercado/, "compras"],
  [/trayecto|viaj|traslad|\bbus\b|\btren\b|\bmetro\b|conduc|camino a/, "traslado"],
  [/descans|pausa|siesta|relaj|ocio|libre|cafe|serie|pelicula|jugar/, "descanso"],
  [/trabaj|oficina|\bturno\b|labor|proyecto|contab|correo|admin|planific/, "trabajo"]
];
var tipoPorNombre = /* @__PURE__ */ __name((t) => {
  const x = llano(t);
  return REGLAS.find(([re]) => re.test(x))?.[1] ?? null;
}, "tipoPorNombre");

// lib/plan.ts
var hm = /^([01]\d|2[0-3]):[0-5]\d$/;
var conHora = /* @__PURE__ */ __name((e) => !!e.s && !!e.e && hm.test(e.s) && hm.test(e.e) && toMin(e.e) > toMin(e.s), "conHora");
var areaDeEvento = /* @__PURE__ */ __name((t) => /culto|iglesia|p[uú]lpito|predic|misa|oraci/i.test(t) ? "iglesia" : /turno|trabajo|oficina|clase|curso/i.test(t) ? "trabajo" : "casa", "areaDeEvento");
function mezclar(base, evs) {
  return encajar(base, evs.filter(conHora).map((e) => ({ s: e.s, e: e.e, t: e.t, a: areaDeEvento(e.t), ...e.nota ? { sub: e.nota } : {}, evento: true })));
}
__name(mezclar, "mezclar");
function encajar(base, fijos) {
  if (!fijos.length) return base;
  const out = [];
  for (const b of base) {
    let partes = [b];
    for (const f of fijos) {
      const fs = toMin(f.s), fe = toMin(f.e);
      partes = partes.flatMap((p) => {
        const ps = toMin(p.s), pe = toMin(p.e);
        if (pe <= fs || ps >= fe) return [p];
        const r = [];
        if (ps < fs && fs - ps >= 15) r.push({ ...p, e: f.s });
        if (pe > fe && pe - fe >= 15) r.push({ ...p, s: f.e });
        return r;
      });
    }
    out.push(...partes);
  }
  return [...out, ...fijos].sort((x, y) => toMin(x.s) - toMin(y.s));
}
__name(encajar, "encajar");
var hhmm = /* @__PURE__ */ __name((m) => `${String(Math.floor(Math.min(m, 1439) / 60)).padStart(2, "0")}:${String(Math.min(m, 1439) % 60).padStart(2, "0")}`, "hhmm");
function bloquesDeTareas(fecha, tareas = []) {
  return tareas.filter((t) => t.due === fecha && t.hora && hm.test(t.hora)).map((t) => {
    const meta = t.meta ?? !!t.lado;
    const e = t.fin && hm.test(t.fin) && toMin(t.fin) > toMin(t.hora) ? t.fin : hhmm(toMin(t.hora) + 30);
    const tipo = meta ? "Meta" : "Tarea";
    return { s: t.hora, e, t: t.title, a: t.lado === "trabajo" ? "trabajo" : "casa", sub: t.step ? `${tipo} \xB7 ${t.step}` : tipo, tarea: t.id, ...t.done ? { hecha: true } : {} };
  });
}
__name(bloquesDeTareas, "bloquesDeTareas");
function planDe(fecha, o) {
  return encajar(baseDe(fecha, o), bloquesDeTareas(fecha, o.tareas));
}
__name(planDe, "planDe");
function baseDe(fecha, o) {
  const d = o.dias?.[fecha];
  return d ? d.filter((b) => !b.tarea) : mezclar(o.plantilla?.[String(pd(fecha).getDay())] ?? [], o.eventos?.[fecha] ?? []);
}
__name(baseDe, "baseDe");

// lib/momentos.ts
var claveDe = /* @__PURE__ */ __name((b) => `${b.s}|${b.t}`, "claveDe");
function bloqueDeSub(momento, blocks) {
  const libres = blocks.filter((b) => !b.tarea);
  const nombre = momento.slice(momento.indexOf("|") + 1);
  return libres.find((b) => claveDe(b) === momento) ?? libres.find((b) => b.t === nombre);
}
__name(bloqueDeSub, "bloqueDeSub");

// lib/habits.ts
var sortHabits = /* @__PURE__ */ __name((list) => [...list].sort((a, b) => a.orden - b.orden || a.name.localeCompare(b.name)), "sortHabits");
var tipoDe = /* @__PURE__ */ __name((h) => h.tipo ?? "marca", "tipoDe");
var cantidad = /* @__PURE__ */ __name((h, d) => h.cantidades?.[d] ?? 0, "cantidad");
function anotar(h, d, n) {
  const cantidades = { ...h.cantidades ?? {} };
  const hechos = { ...h.hechos };
  const v = Math.max(0, Math.round(n * 100) / 100);
  if (v > 0) cantidades[d] = v;
  else delete cantidades[d];
  if (v > 0 && v >= (h.objetivo ?? 0)) hechos[d] = true;
  else delete hechos[d];
  return { ...h, cantidades, hechos };
}
__name(anotar, "anotar");
var VACIAS = new Set("el la los las de del y a al en un una por para con mi mis tu tus su sus que".split(" "));
var llanoH = /* @__PURE__ */ __name((t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), "llanoH");
var raicesH = /* @__PURE__ */ __name((t) => llanoH(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !VACIAS.has(w)).map((w) => w.slice(0, 5)), "raicesH");
function habitoDeNombre(nombre, habitos) {
  const r = new Set(raicesH(nombre));
  if (!r.size) return void 0;
  return habitos.map((h) => ({ h, rs: raicesH(h.name) })).filter(({ rs }) => rs.length > 0 && rs.every((x) => r.has(x))).sort((a, b) => b.rs.length - a.rs.length)[0]?.h;
}
__name(habitoDeNombre, "habitoDeNombre");
function habitoDeTarea(x, habitos) {
  if (x.habito === "") return void 0;
  return (x.habito ? habitos.find((h) => h.id === x.habito) : void 0) ?? habitoDeNombre(x.title, habitos);
}
__name(habitoDeTarea, "habitoDeTarea");
function marcarHabito(h, dia, hecho) {
  if (tipoDe(h) === "medible") {
    if (hecho && h.objetivo && cantidad(h, dia) < h.objetivo) return anotar(h, dia, h.objetivo);
    if (hecho) return { ...h, hechos: { ...h.hechos, [dia]: true } };
    if (cantidad(h, dia)) return h;
  }
  const hechos = { ...h.hechos };
  if (hecho) hechos[dia] = true;
  else delete hechos[dia];
  return { ...h, hechos };
}
__name(marcarHabito, "marcarHabito");
var claveMomento = /* @__PURE__ */ __name((nombre) => llanoH(nombre).replace(/\s+/g, " ").trim(), "claveMomento");
function habitoDeMomento(nombre, habitos, mapa) {
  const k = claveMomento(nombre);
  if (mapa && k in mapa) return mapa[k] ? habitos.find((h) => h.id === mapa[k]) : void 0;
  return habitoDeNombre(nombre, habitos);
}
__name(habitoDeMomento, "habitoDeMomento");
var vecesDe = /* @__PURE__ */ __name((h) => h.tipo !== "dejar" && h.veces && h.veces >= 1 && h.veces < 7 ? h.veces : 7, "vecesDe");
function enLaSemana(h, t = today()) {
  const lunes = mondayOf(t);
  let n = 0;
  for (let d = lunes; d <= t; d = addD(d, 1)) if (h.hechos[d]) n++;
  return n;
}
__name(enLaSemana, "enLaSemana");

// lib/flexible.ts
var FRANJAS = [["m", "Ma\xF1ana"], ["t", "Tarde"], ["n", "Noche"]];
var franjaDe = /* @__PURE__ */ __name((hora) => !hora ? "m" : toMin(hora) < 720 ? "m" : toMin(hora) < 1080 ? "t" : "n", "franjaDe");
var ESENCIAL = /* @__PURE__ */ new Set(["trabajo", "espiritual", "estudio"]);
var esDiccion = /* @__PURE__ */ __name((nombre) => claveMomento(nombre).includes("diccion"), "esDiccion");
function itemsFlexible(o) {
  const hechos = new Set(o.hechos);
  const movidas = o.franjas?.[o.dia] ?? {};
  const items = [];
  const contados = /* @__PURE__ */ new Set();
  for (const b of o.blocks) {
    const t = b.tarea ? o.tareas.find((x) => x.id === b.tarea) : void 0;
    const h = t ? habitoDeTarea(t, o.habitos) : habitoDeMomento(b.t, o.habitos, o.habitosMomento);
    if (h) contados.add(h.id);
    items.push(t ? { k: `t:${t.id}`, t: b.t, franja: franjaDe(b.s), hecho: t.done, esencial: !!h || ESENCIAL.has(tipoPorNombre(b.t) ?? ""), tarea: t } : { k: `b:${claveDe(b)}`, t: b.t, franja: franjaDe(b.s), hecho: hechos.has(claveDe(b)), esencial: !!(b.evento || b.church || h || ESENCIAL.has(tipoPorNombre(b.t) ?? "")), bloque: b });
  }
  for (const t of o.tareas.filter((x) => x.due === o.dia && !x.hora)) {
    const h = habitoDeTarea(t, o.habitos);
    if (h) contados.add(h.id);
    const m = t.momento ? bloqueDeSub(t.momento, o.blocks) : void 0;
    items.push({ k: `t:${t.id}`, t: t.title, franja: franjaDe(m?.s), hecho: t.done, esencial: !!h || ESENCIAL.has(tipoPorNombre(t.title) ?? ""), tarea: t });
  }
  for (const h of sortHabits(o.habitos)) {
    if (h.tipo === "dejar" || contados.has(h.id) || esDiccion(h.name) || !h.hechos[o.dia] && enLaSemana(h, o.dia) >= vecesDe(h)) continue;
    items.push({ k: `h:${h.id}`, t: h.name, franja: franjaDe(h.hora), hecho: !!h.hechos[o.dia], esencial: true, habito: h });
  }
  return items.map((x) => ({ ...x, franja: movidas[x.k] ?? x.franja })).sort((a, b) => Number(b.esencial) - Number(a.esencial));
}
__name(itemsFlexible, "itemsFlexible");

// worker/mcp.ts
var APP = "https://relaxmental.davidcueva-dico.workers.dev";
var TABLAS = ["tareas", "notas", "habitos", "carpetas", "dias", "perfil"];
var CON_RESPALDO = /* @__PURE__ */ new Set(["plantilla", "reglas", "eventos", "memoria", "metasSemana", "habitosMomento"]);
var DIAS = ["domingo", "lunes", "martes", "mi\xE9rcoles", "jueves", "viernes", "s\xE1bado"];
var fechaOk = /* @__PURE__ */ __name((s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s), "fechaOk");
var horaOk = /* @__PURE__ */ __name((s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s), "horaOk");
var newId = /* @__PURE__ */ __name(() => crypto.randomUUID(), "newId");
var ahoraISO = /* @__PURE__ */ __name(() => (/* @__PURE__ */ new Date()).toISOString(), "ahoraISO");
function berlin(d = /* @__PURE__ */ new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}
__name(berlin, "berlin");
var diaSemana = /* @__PURE__ */ __name((f) => DIAS[(/* @__PURE__ */ new Date(`${f}T12:00:00Z`)).getUTCDay()], "diaSemana");
var Datos = class {
  constructor(db, email) {
    this.db = db;
    this.email = email;
  }
  db;
  email;
  static {
    __name(this, "Datos");
  }
  async todas(tabla) {
    const { results } = await this.db.prepare("SELECT data FROM items WHERE user_email = ? AND tabla = ?").bind(this.email, tabla).all();
    return results.flatMap((r) => {
      try {
        return [JSON.parse(r.data)];
      } catch {
        return [];
      }
    });
  }
  async una(tabla, id) {
    const { results } = await this.db.prepare("SELECT data FROM items WHERE user_email = ? AND tabla = ? AND id = ?").bind(this.email, tabla, id).all();
    try {
      return results[0] ? JSON.parse(results[0].data) : null;
    } catch {
      return null;
    }
  }
  async ids(tabla) {
    const { results } = await this.db.prepare("SELECT id FROM items WHERE user_email = ? AND tabla = ? ORDER BY id").bind(this.email, tabla).all();
    return results.map((r) => r.id);
  }
  async poner(tabla, id, data) {
    const txt = JSON.stringify(data);
    if (txt.length > 2e5) throw new Error("Es demasiado grande para guardarlo (m\xE1s de 200 000 letras).");
    await this.db.prepare("INSERT INTO items (user_email, tabla, id, data, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT (user_email, tabla, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").bind(this.email, tabla, id, txt).run();
  }
  async quitar(tabla, id) {
    await this.db.prepare("DELETE FROM items WHERE user_email = ? AND tabla = ? AND id = ?").bind(this.email, tabla, id).run();
  }
  /** Copia de lo importante del perfil antes de cambiarlo */
  async respaldo(tabla, id) {
    if (tabla !== "perfil" || !CON_RESPALDO.has(id)) return;
    const viejo = await this.una("perfil", id);
    if (viejo != null) await this.poner("perfil", `${id}Respaldo`, id === "reglas" ? viejo : { data: viejo, updated: ahoraISO(), de: "claude" });
  }
  /** Lo borrado por Claude queda en perfil/papeleraClaude (las 30 últimas cosas) */
  async papelera(tabla, id, data) {
    const lista = (await this.una("perfil", "papeleraClaude") ?? []).slice(0, 29);
    await this.poner("perfil", "papeleraClaude", [{ tabla, id, data, borrado: ahoraISO() }, ...lista]);
  }
  async perfil() {
    const [plantilla, eventos, hechos, flexible, franjas, habitosMomento] = await Promise.all([
      this.una("perfil", "plantilla"),
      this.una("perfil", "eventos"),
      this.una("perfil", "hechos"),
      this.una("perfil", "flexible"),
      this.una("perfil", "franjas"),
      this.una("perfil", "habitosMomento")
    ]);
    return { plantilla: plantilla ?? {}, eventos: eventos ?? {}, hechos: hechos ?? {}, flexible: !!flexible?.on, franjas: franjas ?? {}, habitosMomento: habitosMomento ?? void 0 };
  }
};
var esc = /* @__PURE__ */ __name((s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), "esc");
function aHtml(texto) {
  const out = [];
  let lista = [];
  const fin = /* @__PURE__ */ __name(() => {
    if (lista.length) out.push(`<ul>${lista.map((l) => `<li><p>${l}</p></li>`).join("")}</ul>`);
    lista = [];
  }, "fin");
  const fmt = /* @__PURE__ */ __name((l) => esc(l).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"), "fmt");
  for (const linea of texto.split("\n")) {
    const m = linea.match(/^\s*[-*•]\s+(.*)$/);
    if (m) {
      lista.push(fmt(m[1]));
      continue;
    }
    fin();
    const h = linea.match(/^#{1,3}\s+(.*)$/);
    if (h) out.push(`<h2>${fmt(h[1])}</h2>`);
    else if (linea.trim()) out.push(`<p>${fmt(linea)}</p>`);
  }
  fin();
  return out.join("") || "<p></p>";
}
__name(aHtml, "aHtml");
var sinHtml = /* @__PURE__ */ __name((h) => h.replace(/<\/(p|li|h\d)>/g, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim(), "sinHtml");
var llano2 = /* @__PURE__ */ __name((s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(), "llano");
function resumenDe(tabla, id, x) {
  if (tabla === "tareas") {
    const t = x;
    return { id, titulo: t.title, fecha: t.due || "(pendiente, sin fecha)", hora: t.hora, fin: t.fin, momento: t.momento, hecha: t.done, meta: !!t.meta, lado: t.lado };
  }
  if (tabla === "notas") {
    const texto = String(x.text ?? "") || sinHtml(String(x.html ?? ""));
    return { id, titulo: x.title || "(sin t\xEDtulo)", etiqueta: x.folder, fecha: x.ref || String(x.created ?? "").slice(0, 10), fijada: x.fijada, inicio: texto.slice(0, 160) };
  }
  if (tabla === "habitos") {
    const h = x;
    return { id, nombre: h.name, tipo: h.tipo ?? "marca", hora: h.hora, dias_por_semana: h.veces, unidad: h.unidad, objetivo: h.objetivo };
  }
  if (tabla === "carpetas") return { id, nombre: x.name, seccion: x.parent ? `dentro de ${x.parent}` : "(secci\xF3n)", privada: x.privada };
  return { id };
}
__name(resumenDe, "resumenDe");
var TABLA_SCHEMA = { type: "string", enum: [...TABLAS], description: "tareas, notas, habitos, carpetas (etiquetas y secciones del Cerebro), dias (d\xEDas ajustados: id = fecha) o perfil" };
var FORMAS = `Formas de los datos (JSON, igual que en la app):
- tareas: {id, title, step:"", due:"AAAA-MM-DD" o "" (sin fecha = Pendientes), hora?:"HH:MM", fin?:"HH:MM", min?:minutos, done:bool, created, meta?:bool (meta del Planner), lado?:"personal"|"trabajo", momento?:"HH:MM|nombre del momento" (subtarea dentro de ese momento, sin hora), habito?:id}
- notas: {id, title, text (texto llano para buscar), html (lo que se ve), folder (id de la etiqueta), kind:"nota", ref (fecha del diario o ""), created, updated, tipo?:"lista", items?:[{id,t,ok}], fijada?}
- habitos: {id, name, area:"salud", orden, hechos:{fecha:true}, created, tipo?:"marca"|"medible"|"dejar", unidad?, cantidades?:{fecha:n}, objetivo?, hora?, veces?:1-7, enlace?:"https://\u2026" (bot\xF3n \xABAbrir\xBB en Hoy)}
- carpetas: {id, name, parent: null (secci\xF3n) o id de la secci\xF3n (etiqueta), area, orden, created, privada?}
- dias (id = fecha): lista de momentos [{s:"HH:MM", e:"HH:MM", t:nombre, a:\xE1rea, sub?:descripci\xF3n}]. Si un d\xEDa no est\xE1, sale de la semana tipo + compromisos.
- perfil: plantilla ({"0".."6" (0 = domingo): momentos}), eventos ({fecha: [{t, s?, e?, nota?}]}), reglas ({text, updated}), memoria ([{id, texto, fecha, origen:"tu"}]), hechos ({fecha: ["HH:MM|nombre"]} momentos marcados), flexible ({on:true} = Hoy en horario flexible; null = fijo), franjas ({fecha: {clave: "m"|"t"|"n"}} lo movido a ma\xF1ana/tarde/noche en el flexible; mejor con mover_bloque), avisos, metasSemana, semanas, hablarCon\u2026`;
var NOMBRE_FRANJA = { manana: "m", tarde: "t", noche: "n" };
function flexibleDe(fecha, bloques, tareas, habitos, perfil) {
  const items = itemsFlexible({ dia: fecha, blocks: bloques, tareas, habitos, hechos: perfil.hechos[fecha] ?? [], habitosMomento: perfil.habitosMomento, franjas: perfil.franjas });
  return Object.fromEntries(
    FRANJAS.map(([f]) => [
      Object.keys(NOMBRE_FRANJA).find((k) => NOMBRE_FRANJA[k] === f),
      items.filter((x) => x.franja === f).map((x) => ({
        t: x.t,
        clave: x.k,
        hecho: x.hecho,
        esencial: x.esencial,
        marcar: x.tarea ? { que: "tarea", id: x.tarea.id } : x.bloque ? { que: "momento", id: claveDe(x.bloque) } : { que: "habito", id: x.habito.id }
      }))
    ])
  );
}
__name(flexibleDe, "flexibleDe");
async function moverA(d, fecha, clave, a) {
  const f = NOMBRE_FRANJA[llano2(String(a ?? ""))];
  if (!f) throw new Error("La parte del d\xEDa es manana, tarde o noche.");
  if (!/^[bth]:/.test(clave)) throw new Error("La clave es la que da ver_dia en flexible (b:\u2026, t:\u2026 o h:\u2026).");
  const todas = await d.una("perfil", "franjas") ?? {};
  const desde = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  await d.poner("perfil", "franjas", Object.fromEntries(Object.entries({ ...todas, [fecha]: { ...todas[fecha] ?? {}, [clave]: f } }).filter(([x]) => x >= desde)));
}
__name(moverA, "moverA");
var HERRAMIENTAS = [
  {
    name: "mover_bloque",
    description: "Horario flexible: pasa algo del d\xEDa a otra parte (ma\xF1ana, tarde o noche), solo ese d\xEDa, como \xABMover\u2026\xBB en la app. La clave es la que da ver_dia en flexible.",
    inputSchema: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "AAAA-MM-DD (sin ella, hoy)" },
        clave: { type: "string", description: "La clave de ver_dia \u203A flexible (b:HH:MM|nombre, t:id o h:id)" },
        a: { type: "string", enum: ["manana", "tarde", "noche"] }
      },
      required: ["clave", "a"]
    },
    async run(d, a) {
      const fecha = fechaOk(a.fecha) ? a.fecha : berlin().fecha;
      await moverA(d, fecha, String(a.clave), a.a);
      return { ok: true };
    }
  },
  {
    name: "ver_dia",
    description: "Lo primero que conviene mirar: la fecha y hora de ahora (Berl\xEDn) y el d\xEDa pedido como lo ve la persona en Hoy: sus momentos con sus subtareas, las tareas y metas del d\xEDa, cu\xE1les est\xE1n hechas y sus h\xE1bitos. Tambi\xE9n el horario flexible (manana, tarde, noche: todo lo del d\xEDa en cada parte, lo esencial primero, con su \xABclave\xBB para mover_bloque y \xABmarcar\xBB); `modo` dice si la persona usa el fijo o el flexible. Sin fecha, hoy.",
    inputSchema: { type: "object", properties: { fecha: { type: "string", description: "AAAA-MM-DD; sin ella, hoy" } } },
    annotations: { readOnlyHint: true },
    async run(d, a) {
      const ahora = berlin();
      const fecha = fechaOk(a.fecha) ? a.fecha : ahora.fecha;
      const [perfil, dias, tareas, habitos] = await Promise.all([d.perfil(), d.una("dias", fecha), d.todas("tareas"), d.todas("habitos")]);
      const diasMap = Array.isArray(dias) ? { [fecha]: dias } : {};
      const bloques = planDe(fecha, { ...perfil, dias: diasMap, tareas });
      const hechos = new Set(perfil.hechos[fecha] ?? []);
      const libres = bloques.filter((b) => !b.tarea);
      const delDia = tareas.filter((t) => t.due === fecha);
      const subDe = /* @__PURE__ */ new Map();
      for (const t of delDia) {
        if (!t.momento) continue;
        const b = bloqueDeSub(t.momento, libres);
        if (b) subDe.set(claveDe(b), [...subDe.get(claveDe(b)) ?? [], t]);
      }
      return {
        ahora: `${diaSemana(ahora.fecha)} ${ahora.fecha}, ${ahora.hora} (Berl\xEDn)`,
        fecha,
        dia: diaSemana(fecha),
        ajustado_a_mano: Array.isArray(dias),
        momentos: bloques.map(
          (b) => b.tarea ? { s: b.s, e: b.e, t: b.t, tarea_id: b.tarea, hecha: !!b.hecha } : { s: b.s, e: b.e, t: b.t, sub: b.sub, a: b.a, clave: claveDe(b), hecho: hechos.has(claveDe(b)), subtareas: (subDe.get(claveDe(b)) ?? []).map((t) => ({ id: t.id, titulo: t.title, hecha: t.done })) }
        ),
        sin_hora: delDia.filter((t) => !t.hora && !t.momento).map((t) => ({ id: t.id, titulo: t.title, meta: !!t.meta, lado: t.lado, hecha: t.done })),
        compromisos: perfil.eventos[fecha] ?? [],
        habitos: habitos.map((h) => ({ id: h.id, nombre: h.name, hecho: !!h.hechos?.[fecha], cantidad: h.cantidades?.[fecha] })),
        pendientes_sin_fecha: tareas.filter((t) => !t.due && !t.done).length,
        modo: perfil.flexible ? "flexible" : "fijo",
        ...perfil.flexible ? { flexible: flexibleDe(fecha, bloques, tareas, habitos, perfil) } : {}
      };
    }
  },
  {
    name: "buscar",
    description: "Lista o busca en una tabla y devuelve un resumen con el id de cada cosa (para leerla o cambiarla despu\xE9s). En notas busca en el t\xEDtulo y el texto.",
    inputSchema: {
      type: "object",
      properties: {
        tabla: TABLA_SCHEMA,
        texto: { type: "string", description: "Palabras a buscar (opcional)" },
        desde: { type: "string", description: "Fecha m\xEDnima AAAA-MM-DD (tareas: su d\xEDa; notas: su fecha)" },
        hasta: { type: "string", description: "Fecha m\xE1xima AAAA-MM-DD" },
        sin_hacer: { type: "boolean", description: "Tareas: solo las que no est\xE1n hechas" },
        etiqueta: { type: "string", description: "Notas: id de la etiqueta (carpeta)" },
        limite: { type: "number", description: "Cu\xE1ntas como mucho (50 por defecto, 300 m\xE1ximo)" }
      },
      required: ["tabla"]
    },
    annotations: { readOnlyHint: true },
    async run(d, a) {
      const tabla = a.tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      if (tabla === "dias" || tabla === "perfil") return { ids: await d.ids(tabla) };
      const limite = Math.min(300, Math.max(1, Number(a.limite) || 50));
      const q = llano2(String(a.texto ?? ""));
      const palabras = q.split(/\s+/).filter(Boolean);
      let todas = (await d.todas(tabla)).filter((x) => x && x.id);
      const fechaDe = /* @__PURE__ */ __name((x) => String(tabla === "tareas" ? x.due ?? "" : x.ref || String(x.created ?? "").slice(0, 10)), "fechaDe");
      if (fechaOk(a.desde)) todas = todas.filter((x) => fechaDe(x) >= a.desde);
      if (fechaOk(a.hasta)) todas = todas.filter((x) => fechaDe(x) && fechaDe(x) <= a.hasta);
      if (tabla === "tareas" && a.sin_hacer) todas = todas.filter((x) => !x.done);
      if (tabla === "notas" && a.etiqueta) todas = todas.filter((x) => x.folder === a.etiqueta);
      if (palabras.length) {
        const txt = /* @__PURE__ */ __name((x) => llano2(`${x.title ?? ""} ${x.name ?? ""} ${x.text ?? ""} ${x.step ?? ""}`), "txt");
        todas = todas.filter((x) => palabras.every((p) => txt(x).includes(p)));
      }
      todas.sort((x, y) => fechaDe(y).localeCompare(fechaDe(x)));
      return { total: todas.length, resultados: todas.slice(0, limite).map((x) => resumenDe(tabla, String(x.id), x)) };
    }
  },
  {
    name: "leer",
    description: "Lee una cosa entera (su JSON completo) por tabla e id. En perfil, el id es el nombre (plantilla, eventos, reglas, memoria\u2026); en dias, la fecha.",
    inputSchema: { type: "object", properties: { tabla: TABLA_SCHEMA, id: { type: "string" } }, required: ["tabla", "id"] },
    annotations: { readOnlyHint: true },
    async run(d, a) {
      const tabla = a.tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      const v = await d.una(tabla, String(a.id));
      if (v == null) return { encontrado: false };
      if (tabla === "notas" && v.html && !v.text) v.text = sinHtml(String(v.html));
      return v;
    }
  },
  {
    name: "nueva_tarea",
    description: "Crea una tarea o meta. Sin fecha queda en Pendientes. Con fecha sale ese d\xEDa (sin hora, en \xABSin hora\xBB); con hora es un bloque propio; con momento va como subtarea dentro de ese momento del d\xEDa (usa la \xABclave\xBB que da ver_dia).",
    inputSchema: {
      type: "object",
      properties: {
        titulo: { type: "string" },
        fecha: { type: "string", description: "AAAA-MM-DD (opcional)" },
        hora: { type: "string", description: "HH:MM (opcional, necesita fecha)" },
        fin: { type: "string", description: "HH:MM de fin (opcional)" },
        minutos: { type: "number", description: "Tiempo aproximado (opcional)" },
        momento: { type: "string", description: "Clave \xABHH:MM|nombre\xBB del momento donde va dentro (opcional, necesita fecha)" },
        meta: { type: "boolean", description: "Es una meta del Planner (no una tarea para tachar)" },
        lado: { type: "string", enum: ["personal", "trabajo"] },
        bloque: { type: "string", enum: ["manana", "tarde", "noche"], description: "Horario flexible: en qu\xE9 parte del d\xEDa va (necesita fecha; sin hora va a la ma\xF1ana)" }
      },
      required: ["titulo"]
    },
    async run(d, a) {
      const titulo = String(a.titulo ?? "").trim();
      if (!titulo) throw new Error("Falta el t\xEDtulo.");
      const t = { id: newId(), title: titulo.slice(0, 300), step: "", due: fechaOk(a.fecha) ? a.fecha : "", done: false, created: ahoraISO() };
      if (t.due && horaOk(a.hora) && !a.momento) {
        t.hora = a.hora;
        if (horaOk(a.fin)) t.fin = a.fin;
      }
      if (t.due && typeof a.momento === "string" && a.momento.includes("|")) t.momento = a.momento;
      if (Number(a.minutos) > 0) t.min = Math.round(Number(a.minutos));
      if (a.meta) t.meta = true;
      if (a.lado === "trabajo") {
        t.lado = "trabajo";
        if (!a.meta) t.meta = false;
      } else if (a.lado === "personal" && a.meta) t.lado = "personal";
      await d.poner("tareas", t.id, t);
      if (t.due && a.bloque) await moverA(d, t.due, `t:${t.id}`, a.bloque);
      return { ok: true, creada: t };
    }
  },
  {
    name: "nueva_nota",
    description: "Crea una nota en el Cerebro. El texto admite l\xEDneas \xAB- \xBB para listas, \xAB# \xBB para t\xEDtulos y **negrita**. Con casillas=true se crea una lista de casillas (una l\xEDnea = una casilla). La etiqueta es el id de una carpeta (buscar tabla carpetas); sin ella va a \xABnotas\xBB.",
    inputSchema: {
      type: "object",
      properties: {
        titulo: { type: "string" },
        texto: { type: "string" },
        etiqueta: { type: "string", description: "id de la carpeta (opcional)" },
        casillas: { type: "boolean" },
        fijada: { type: "boolean" }
      },
      required: ["texto"]
    },
    async run(d, a) {
      const texto = String(a.texto ?? "").trim();
      const now = ahoraISO();
      const base = { id: newId(), folder: String(a.etiqueta || "notas"), kind: "nota", title: String(a.titulo ?? "").slice(0, 200), ref: "", created: now, updated: now, ...a.fijada ? { fijada: true } : {} };
      const nota = a.casillas ? (() => {
        const items = texto.split("\n").map((l) => l.replace(/^\s*([-*•]|\[ ?x?\])\s*/i, "").trim()).filter(Boolean).map((t) => ({ id: newId(), t, ok: false }));
        return { ...base, tipo: "lista", items, text: items.map((i) => i.t).join("\n") };
      })() : { ...base, html: aHtml(texto), text: texto.replace(/\*\*/g, "") };
      await d.poner("notas", nota.id, nota);
      return { ok: true, id: nota.id, enlace: `${APP}/cerebro` };
    }
  },
  {
    name: "marcar",
    description: "Marca como hecho (o no) un momento del d\xEDa, una tarea o un h\xE1bito. Para un h\xE1bito medible se puede anotar la cantidad.",
    inputSchema: {
      type: "object",
      properties: {
        que: { type: "string", enum: ["momento", "tarea", "habito"] },
        id: { type: "string", description: "tarea: su id; h\xE1bito: su id o su nombre; momento: su clave \xABHH:MM|nombre\xBB" },
        fecha: { type: "string", description: "AAAA-MM-DD (momento y h\xE1bito; sin ella, hoy)" },
        hecho: { type: "boolean", description: "true por defecto" },
        cantidad: { type: "number", description: "H\xE1bito medible: cantidad de ese d\xEDa (0 la borra)" }
      },
      required: ["que", "id"]
    },
    async run(d, a) {
      const hecho = a.hecho !== false;
      const fecha = fechaOk(a.fecha) ? a.fecha : berlin().fecha;
      const id = String(a.id);
      if (a.que === "tarea") {
        const t = await d.una("tareas", id);
        if (!t) throw new Error("No encuentro esa tarea.");
        await d.poner("tareas", id, { ...t, done: hecho });
        const h = t.due ? habitoDeTarea(t, await d.todas("habitos")) : void 0;
        if (h) await d.poner("habitos", h.id, marcarHabito(h, t.due, hecho));
        return { ok: true, ...h ? { habito: h.name } : {} };
      }
      if (a.que === "habito") {
        const todos = await d.todas("habitos");
        const h = todos.find((x) => x.id === id) ?? todos.find((x) => llano2(x.name) === llano2(id)) ?? todos.find((x) => llano2(x.name).includes(llano2(id)));
        if (!h) throw new Error(`No encuentro ese h\xE1bito. Hay: ${todos.map((x) => x.name).join(", ")}`);
        const hechos = { ...h.hechos ?? {} };
        const cantidades = { ...h.cantidades ?? {} };
        if (typeof a.cantidad === "number") {
          const n = Math.max(0, Math.round(a.cantidad * 100) / 100);
          if (n > 0) cantidades[fecha] = n;
          else delete cantidades[fecha];
          if (n > 0 && n >= (h.objetivo ?? 0)) hechos[fecha] = true;
          else delete hechos[fecha];
        } else if (hecho) {
          hechos[fecha] = true;
          if (h.tipo === "medible" && h.objetivo && (cantidades[fecha] ?? 0) < h.objetivo) cantidades[fecha] = h.objetivo;
        } else delete hechos[fecha];
        await d.poner("habitos", h.id, { ...h, hechos, ...h.tipo === "medible" ? { cantidades } : {} });
        return { ok: true, habito: h.name };
      }
      if (a.que === "momento") {
        if (!id.includes("|")) throw new Error("La clave del momento es \xABHH:MM|nombre\xBB (la da ver_dia).");
        const todos = await d.una("perfil", "hechos") ?? {};
        const lista = new Set(todos[fecha] ?? []);
        if (hecho) lista.add(id);
        else lista.delete(id);
        await d.poner("perfil", "hechos", { ...todos, [fecha]: [...lista] });
        const h = habitoDeMomento(id.slice(id.indexOf("|") + 1), await d.todas("habitos"), await d.una("perfil", "habitosMomento") ?? void 0);
        if (h) await d.poner("habitos", h.id, marcarHabito(h, fecha, hecho));
        return { ok: true, ...h ? { habito: h.name } : {} };
      }
      throw new Error("\xABque\xBB tiene que ser momento, tarea o habito.");
    }
  },
  {
    name: "cambiar_dia",
    description: "Deja un d\xEDa con los momentos que le pases (lista completa, en orden; solo ese d\xEDa: la semana tipo no cambia). Mira antes ver_dia y p\xE1sale todos los momentos que deben quedar (no las tareas con hora, que van aparte). Las subtareas y marcas de hecho siguen a su momento si conserva el nombre o la hora de inicio.",
    inputSchema: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "AAAA-MM-DD" },
        momentos: {
          type: "array",
          items: { type: "object", properties: { s: { type: "string" }, e: { type: "string" }, t: { type: "string" }, sub: { type: "string" }, a: { type: "string" } }, required: ["s", "e", "t"] }
        }
      },
      required: ["fecha", "momentos"]
    },
    async run(d, a) {
      if (!fechaOk(a.fecha)) throw new Error("La fecha es AAAA-MM-DD.");
      const fecha = a.fecha;
      if (!Array.isArray(a.momentos)) throw new Error("Faltan los momentos.");
      const nuevos = [];
      for (const m of a.momentos) {
        if (!horaOk(m.s) || !horaOk(m.e) || !String(m.t ?? "").trim()) throw new Error(`Momento mal escrito: ${JSON.stringify(m)} (s y e en HH:MM, t el nombre).`);
        const b = { s: m.s, e: m.e, t: String(m.t).trim().slice(0, 120), a: String(m.a || "casa") };
        if (m.sub && String(m.sub).trim()) b.sub = String(m.sub).trim().slice(0, 500);
        nuevos.push(b);
      }
      nuevos.sort((x, y) => x.s.localeCompare(y.s));
      const [perfil, dia, tareas] = await Promise.all([d.perfil(), d.una("dias", fecha), d.todas("tareas")]);
      const antes = baseDe(fecha, { ...perfil, dias: Array.isArray(dia) ? { [fecha]: dia } : {} });
      const destino = /* @__PURE__ */ __name((clave) => {
        if (nuevos.some((b2) => claveDe(b2) === clave)) return clave;
        const [s, ...r] = clave.split("|");
        const nombre = r.join("|");
        const b = nuevos.find((x) => x.t === nombre) ?? nuevos.find((x) => x.s === s);
        return b ? claveDe(b) : null;
      }, "destino");
      let movidas = 0;
      for (const t of tareas.filter((t2) => t2.due === fecha && t2.momento)) {
        const viejo = bloqueDeSub(t.momento, antes);
        const nueva = destino(viejo ? claveDe(viejo) : t.momento);
        if (nueva && nueva !== t.momento) {
          await d.poner("tareas", t.id, { ...t, momento: nueva });
          movidas++;
        }
        if (!nueva) {
          const { momento: _m, ...resto } = t;
          await d.poner("tareas", t.id, resto);
          movidas++;
        }
      }
      const marcas = perfil.hechos[fecha];
      if (marcas?.length) {
        const nuevasMarcas = [...new Set(marcas.map(destino).filter((x) => !!x))];
        await d.poner("perfil", "hechos", { ...perfil.hechos, [fecha]: nuevasMarcas });
      }
      await d.poner("dias", fecha, nuevos);
      return { ok: true, fecha, momentos: nuevos.length, subtareas_ajustadas: movidas };
    }
  },
  {
    name: "guardar",
    description: `Crea o cambia cualquier cosa de la app (acceso total). Con modo "cambiar" (por defecto) mezcla los campos que pases con los que ya tiene; con "reemplazar" lo deja exactamente como lo pases. Sin id en tareas, notas, h\xE1bitos o carpetas, crea una nueva. En dias y en listas del perfil siempre se reemplaza. Lo importante del perfil se copia antes en perfil/<id>Respaldo. Lee antes lo que vayas a cambiar.

${FORMAS}`,
    inputSchema: {
      type: "object",
      properties: {
        tabla: TABLA_SCHEMA,
        id: { type: "string", description: "Sin id: crea una nueva (no en dias ni perfil)" },
        datos: { description: "Los campos (objeto) o, en dias y listas del perfil, la lista entera" },
        modo: { type: "string", enum: ["cambiar", "reemplazar"] }
      },
      required: ["tabla", "datos"]
    },
    async run(d, a) {
      const tabla = a.tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      let datos = a.datos;
      if (typeof datos === "string") {
        try {
          datos = JSON.parse(datos);
        } catch {
        }
      }
      let id = String(a.id ?? "").trim();
      if (!id) {
        if (tabla === "dias" || tabla === "perfil") throw new Error("En dias y perfil hace falta el id (la fecha o el nombre).");
        id = newId();
      }
      if (tabla === "dias" && (!fechaOk(id) || !Array.isArray(datos))) throw new Error("En dias el id es la fecha y los datos, la lista de momentos (mejor usa cambiar_dia).");
      const viejo = await d.una(tabla, id);
      let nuevo = datos;
      const objeto = /* @__PURE__ */ __name((v) => !!v && typeof v === "object" && !Array.isArray(v), "objeto");
      if (a.modo !== "reemplazar" && objeto(viejo) && objeto(datos)) nuevo = { ...viejo, ...datos };
      if (objeto(nuevo) && tabla !== "perfil") {
        nuevo.id = id;
        if (!nuevo.created) nuevo.created = ahoraISO();
        if (tabla === "tareas") {
          nuevo.title ??= "";
          nuevo.step ??= "";
          nuevo.due ??= "";
          nuevo.done ??= false;
        }
        if (tabla === "habitos") {
          nuevo.hechos ??= {};
          nuevo.area ??= "salud";
          nuevo.orden ??= 99;
        }
        if (tabla === "carpetas") {
          nuevo.parent ??= null;
          nuevo.area ??= "casa";
          nuevo.orden ??= 99;
        }
        if (tabla === "notas") {
          nuevo.kind ??= "nota";
          nuevo.ref ??= "";
          nuevo.title ??= "";
          nuevo.folder ??= "notas";
          if (objeto(datos) && typeof datos.text === "string" && datos.html === void 0 && !nuevo.tipo) nuevo.html = aHtml(datos.text);
          if (objeto(datos) && typeof datos.html === "string" && datos.text === void 0) nuevo.text = sinHtml(datos.html);
          nuevo.updated = ahoraISO();
        }
      }
      await d.respaldo(tabla, id);
      await d.poner(tabla, id, nuevo);
      return { ok: true, tabla, id, creado: viejo == null };
    }
  },
  {
    name: "borrar",
    description: "Borra una cosa (tarea, nota, h\xE1bito, carpeta, d\xEDa ajustado o dato del perfil). Queda una copia en perfil/papeleraClaude por si hay que recuperarla. Borrar un d\xEDa ajustado (dias) lo devuelve a la semana tipo.",
    inputSchema: { type: "object", properties: { tabla: TABLA_SCHEMA, id: { type: "string" } }, required: ["tabla", "id"] },
    annotations: { destructiveHint: true },
    async run(d, a) {
      const tabla = a.tabla;
      if (!TABLAS.includes(tabla)) throw new Error("Tabla desconocida.");
      const id = String(a.id);
      if (tabla === "perfil" && id === "papeleraClaude") throw new Error("La papelera no se borra desde aqu\xED.");
      const viejo = await d.una(tabla, id);
      if (viejo == null) return { ok: false, motivo: "No existe." };
      await d.papelera(tabla, id, viejo);
      await d.quitar(tabla, id);
      return { ok: true };
    }
  }
];
var VERSIONES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
var INSTRUCCIONES = `Mi Semana es la app personal de la persona para organizar su vida: su d\xEDa hora por hora (momentos), tareas y metas, h\xE1bitos, notas (el \xABCerebro\xBB) y su perfil (semana tipo, compromisos, reglas, memoria). Con estas herramientas lees y cambias sus datos de verdad y al momento: lo que guardes lo ve al abrir la app. La hora es la de Berl\xEDn. Empieza con ver_dia. Para cambiar algo, l\xE9elo antes; usa nueva_tarea, nueva_nota, marcar y cambiar_dia para lo normal, y guardar/borrar para todo lo dem\xE1s. La semana tipo (perfil/plantilla) es el modelo de cada semana: para cambiar solo un d\xEDa usa cambiar_dia. Si la persona usa el horario flexible (ver_dia \u203A modo), h\xE1blale de su d\xEDa en ma\xF1ana, tarde y noche (ver_dia \u203A flexible): mueve cosas con mover_bloque, m\xE1rcalas con marcar y crea tareas con nueva_tarea y su bloque. Responde en el idioma de la persona y di en una frase qu\xE9 cambiaste.`;
var rpcOk = /* @__PURE__ */ __name((id, result) => ({ jsonrpc: "2.0", id, result }), "rpcOk");
var rpcErr = /* @__PURE__ */ __name((id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }), "rpcErr");
async function manejar(m, d) {
  if (m.id === void 0) return null;
  switch (m.method) {
    case "initialize": {
      const pedida = String(m.params?.protocolVersion ?? "");
      return rpcOk(m.id, {
        protocolVersion: VERSIONES.includes(pedida) ? pedida : VERSIONES[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "mi-semana", title: "Mi Semana", version: "1.0.0" },
        instructions: INSTRUCCIONES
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
        const r = await h.run(d, m.params?.arguments ?? {});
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
      return rpcErr(m.id, -32601, `M\xE9todo no disponible: ${m.method}`);
  }
}
__name(manejar, "manejar");
async function tiempoBerlin() {
  try {
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FBerlin&forecast_days=1", { cf: { cacheTtl: 900, cacheEverything: true } });
    const j = await r.json();
    const c = j.current.weather_code;
    const icono = c === 0 ? "\u2600" : c <= 2 ? "\u26C5" : c === 3 ? "\u2601" : c <= 48 ? "\u{1F32B}" : c >= 95 ? "\u26C8" : c >= 71 && c <= 77 || c === 85 || c === 86 ? "\u2744" : "\u{1F327}";
    return { icono, t: Math.round(j.current.temperature_2m), min: Math.round(j.daily.temperature_2m_min[0]), max: Math.round(j.daily.temperature_2m_max[0]) };
  } catch {
    return null;
  }
}
__name(tiempoBerlin, "tiempoBerlin");
async function widgetDe(d) {
  const ahora = berlin();
  const manana = /* @__PURE__ */ new Date(`${ahora.fecha}T12:00:00Z`);
  manana.setUTCDate(manana.getUTCDate() + 1);
  const fechas = [ahora.fecha, manana.toISOString().slice(0, 10)];
  const [perfil, tareas, habitos, tiempo, ...dias] = await Promise.all([d.perfil(), d.todas("tareas"), d.todas("habitos"), tiempoBerlin(), ...fechas.map((f) => d.una("dias", f))]);
  const urlDe = /* @__PURE__ */ __name((b) => {
    const t = b.tarea ? tareas.find((x) => x.id === b.tarea) : void 0;
    const h = b.tarea ? t ? habitoDeTarea(t, habitos) : void 0 : habitoDeMomento(b.t, habitos, perfil.habitosMomento);
    return h?.enlace ?? b.sub?.match(/https?:\/\/[^\s)]+/)?.[0] ?? "";
  }, "urlDe");
  const out = {};
  fechas.forEach((f, i) => {
    const hechos = new Set(perfil.hechos[f] ?? []);
    out[f] = planDe(f, { ...perfil, dias: Array.isArray(dias[i]) ? { [f]: dias[i] } : {}, tareas }).map((b) => ({
      s: b.s,
      e: b.e,
      t: b.t,
      hecho: b.tarea ? !!b.hecha : hechos.has(claveDe(b)),
      url: urlDe(b)
    }));
  });
  return { ahora: `${ahora.fecha} ${ahora.hora}`, tiempo, dias: out };
}
__name(widgetDe, "widgetDe");
var sha256 = /* @__PURE__ */ __name(async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join(""), "sha256");
var json = /* @__PURE__ */ __name((data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } }), "json");
var mcp_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const w = url.pathname.match(/^\/widget\/([A-Za-z0-9_-]{20,100})\/?$/);
    if (w) {
      const { results: results2 } = await env.DB.prepare("SELECT user_email FROM claves WHERE hash = ?").bind(await sha256(w[1])).all();
      if (!results2[0]) return json({ error: "Este enlace ya no vale: crea uno nuevo en Mi Semana \u203A Perfil \u203A Conectar con Claude." }, 401);
      return json(await widgetDe(new Datos(env.DB, results2[0].user_email)));
    }
    const m = url.pathname.match(/^\/mcp\/([A-Za-z0-9_-]{20,100})\/?$/);
    if (!m) return new Response("Mi Semana: conector para Claude. El enlace se crea en la app, en Perfil \u203A Conectar con Claude.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    const { results } = await env.DB.prepare("SELECT user_email FROM claves WHERE hash = ?").bind(await sha256(m[1])).all();
    const email = results[0]?.user_email;
    if (!email) return json(rpcErr(null, -32001, "Este enlace ya no vale: crea uno nuevo en Mi Semana \u203A Perfil \u203A Conectar con Claude."), 401);
    if (req.method === "GET" || req.method === "DELETE") return new Response(null, { status: 405, headers: { allow: "POST" } });
    if (req.method !== "POST") return new Response(null, { status: 405 });
    let body;
    try {
      body = await req.json();
    } catch {
      return json(rpcErr(null, -32700, "JSON inv\xE1lido"), 400);
    }
    const d = new Datos(env.DB, email);
    try {
      if (Array.isArray(body)) {
        const out = (await Promise.all(body.map((x) => manejar(x, d)))).filter(Boolean);
        return out.length ? json(out) : new Response(null, { status: 202 });
      }
      const r = await manejar(body, d);
      return r ? json(r) : new Response(null, { status: 202 });
    } catch (e) {
      console.error(e);
      return json(rpcErr(body?.id ?? null, -32603, "Error del servidor"), 500);
    }
  }
};

// ../../../root/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../root/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-Ionjr9/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = mcp_default;

// ../../../root/.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-Ionjr9/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=mcp.js.map
