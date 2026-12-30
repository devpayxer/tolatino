"use client";
/* C-10 (plan docs/diseno/plan/comida-parte-2.md, W1 a W15; dibujos aprobados) · Comida por semana en el panel del negocio: la entrada, cómo va cada semana, el menú, qué cocinar, «no cocino» y los
   ajustes. Todo con los bloques del panel; lo que se puede hacer lo decide el servidor (lib/semana-panel.ts y acciones-semana.ts).
   Comparado (BU): Shef (la cocina publica su menú de la semana con fecha y tope) y Square (los planes con su estado de cobro y quién está en pausa). */
import { fotoFondo, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { CLASE_IMPUESTO_NOMBRE } from "@/lib/clases-impuesto";
import type { PeticionLeida } from "@/lib/alergia-comun";
import { NOMBRES, NUEVE, type Clave } from "@/lib/dieta";
import { cajaDinero, leerDinero, textoDeCentavos, usd } from "@/lib/dinero-comun";
import { horaPared } from "@/lib/encargos-comun";
import type { GentePanel, PlatoIn, PlatoPanel, SemanaFila, SemanaPanel, UnaSemana } from "@/lib/semana-panel";
import { TAMANOS } from "@/lib/semana-comun";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { notaCobros, tieneCobros } from "./cobros-permiso";
import { alergiaSemana } from "./AlergiaPanel";
import { semanaAlergia, semanaCopiar, semanaDejar, semanaGuardarPlan, semanaMenu, semanaNoCocina, semanaPublicar } from "./acciones-semana";
import { diaChip, dos, grupo, mayus, type Lista } from "./Fogon";
import type { Ctx, Sec } from "./Panel";

const puede = (c: Ctx, p: string) => c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes(p);

export type SemData = { vista: "entrada" | "lista" | "ajustes" | "semana" | "no"; panel: SemanaPanel; s?: UnaSemana | null };
const ruta = (c: Ctx, x = "") => `/panel/${c.d.id}/semana${x}`;
/* Atrás desde una semana: quien lleva solo el menú vuelve a los ajustes, que es lo que puede abrir. */
const volverA = (c: Ctx) => ruta(c, puede(c, "ord") ? "" : "/ajustes");
const nm = (c: Ctx, b: { es: string; en: string } | null) => (b ? (c.es ? b.es : b.en || b.es) : "");
const MITAD = "minmax(0,1fr) minmax(0,1fr)";
const enDia = (c: Ctx, ymd: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "UTC", ...o }).format(new Date(`${ymd}T12:00:00Z`));
/* «24 de enero» · «el domingo» · «Jue 28, 8:00 PM» (todo en la hora de la ciudad: el servidor ya lo manda así). */
const fecha = (c: Ctx, ymd: string) => enDia(c, ymd, { day: "numeric", month: "long" });
const diaSemana = (c: Ctx, ymd: string) => enDia(c, ymd, { weekday: "long" });
const cuando = (c: Ctx, pared: string) => `${diaChip(c, pared.slice(0, 10))}, ${horaPared(pared.slice(11))}`;
/* 0 = domingo. El 3 de enero de 2027 fue domingo. */
const dow = (c: Ctx, d: number) => mayus(enDia(c, `2027-01-${String(3 + (((d % 7) + 7) % 7)).padStart(2, "0")}`, { weekday: "short" }).replace(/\./g, ""));
const hhmm = (m: number) => horaPared(`${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
const esProxima = (s: SemanaFila) => !s.cerrada && s.estado !== "saltada" && s.estado !== "cancelada";

/* La entrada en «Lo que vendes» y en Hoy. null: la ciudad no lo tiene (o no hay nada que enseñar en Hoy). */
export function filaSemana(c: Ctx, donde: "hoy" | "vendes"): Bloque | null {
  const { E2 } = c, p = c.sem?.panel;
  if (!p || !p.ciudad || (donde === "hoy" && !p.plan)) return null;
  const prox = p.semanas.find(esProxima), sinMenu = prox?.estado === "borrador";
  return { type: "rows", items: [{ icon: "calendar", t: E2("Comida por semana", "Weekly meals"),
    s: p.plan ? `${E2(`${p.apuntados} ${p.apuntados === 1 ? "apuntado" : "apuntados"}`, `${p.apuntados} signed up`)}${prox ? E2(` · se cobra ${cuando(c, prox.corte)}`, ` · charged ${cuando(c, prox.corte)}`) : ""}` : E2("Se apuntan por semana y pagan antes de que cocines.", "Customers sign up by the week and pay before you cook."),
    tag: sinMenu ? E2("SIN MENÚ", "NO MENU") : null, tone: "pro", chev: true, onClick: () => c.nav(ruta(c, puede(c, "ord") && (p.plan || !puede(c, "cat")) ? "" : "/ajustes")) }] };
}
/* Hoy · las alergias de quien está apuntado que esperan respuesta. null: ninguna. */
export function filaSemanaHoy(c: Ctx): Bloque | null {
  const { E2 } = c, n = c.sem?.panel.alergias.length ?? 0;
  return n ? { type: "rows", k: E2("COMIDA POR SEMANA", "WEEKLY MEALS"), items: [{ icon: "calendar", t: E2("Alergias por contestar", "Allergies to answer"), s: E2(`${n} ${n === 1 ? "espera" : "esperan"} tu respuesta`, `${n} waiting for your reply`), tag: E2("POR RESPONDER", "TO ANSWER"), tone: "action", chev: true, bd: "1.5px solid var(--tl-ink)", onClick: () => c.nav(ruta(c)) }] } : null;
}
const avisoDe = (c: Ctx, P: SemanaPanel): Bloque | null => {
  const { E2 } = c, t = P.pausado ? E2(`To’Latino lo pausó en tu negocio. Motivo: ${P.pausado}`, `To’Latino paused this for your business. Reason: ${P.pausado}`) : !P.ciudad ? E2("No está disponible en tu ciudad ahora.", "It is not available in your city right now.") : null;
  return t ? { type: "note", tone: "warn", icon: "warning", t } : null;
};
const titulo = (c: Ctx) => c.E2("Comida por semana", "Weekly meals");

/* ── Cómo va ── */
function filaDe(c: Ctx, s: SemanaFila): Fila {
  const { E2 } = c;
  const [sub, tag, tone] = s.estado === "cancelada" ? [E2("Se devolvió lo cobrado", "Charges were refunded"), E2("DEVUELTA", "REFUNDED"), "neutral"]
    : s.estado === "saltada" ? [s.porque === "sin_menu" ? E2("No se publicó el menú · no se cobra a nadie", "No menu was published · no one is charged") : s.porque === "equipo" ? E2("La saltó To’Latino · no se cobra a nadie", "Skipped by To’Latino · no one is charged") : E2("No cocinas · no se cobra a nadie", "You’re off · no one is charged"), E2("SALTADA", "SKIPPED"), "neutral"]
    : s.estado === "borrador" ? [s.cerrada ? E2("No se publicó el menú", "No menu was published") : E2(`Publica el menú antes del ${cuando(c, s.publica)}`, `Publish the menu before ${cuando(c, s.publica)}`), E2("SIN MENÚ", "NO MENU"), "pro"]
    : s.cerrada ? [E2(`${s.cobradas} ${s.cobradas === 1 ? "cobrado" : "cobrados"} · qué cocinar`, `${s.cobradas} charged · what to cook`), E2("COBRADA", "CHARGED"), "signal"]
    : [E2(`Menú publicado · ${s.escogieron} ya escogieron`, `Menu published · ${s.escogieron} have chosen`), E2("PUBLICADA", "PUBLISHED"), "signal"];
  return { key: s.id, t: E2(`Semana del ${fecha(c, s.dia)}`, `Week of ${fecha(c, s.dia)}`), s: sub, tag, tone, chev: true, onClick: () => c.nav(ruta(c, `/${s.id}`)) };
}
function filaGente(c: Ctx, g: GentePanel, prox: SemanaFila | undefined): Fila {
  const { E2 } = c, espera = g.peticion === "pendiente", falta = g.falta != null && !espera && g.peticion !== "rechazada";
  const sub = espera ? E2("Su alergia espera tu respuesta", "Their allergy needs your answer") : g.peticion === "rechazada" ? E2("No puedes con su alergia: no se le cobra", "You can’t make it with their allergy: no charge")
    : falta ? (g.falta === "alergia" ? E2("Falta que escoja: el menú choca con su alergia", "Still to choose: the menu clashes with an allergy") : E2("Falta que escoja sus platos", "Still to choose their meals"))
    : g.estado === "detenido" ? E2("En pausa por la tarjeta", "On hold because of the card") : g.estado === "pausa" ? (g.pausa ? E2(`En pausa hasta el ${fecha(c, g.pausa)}`, `On pause until ${fecha(c, g.pausa)}`) : E2("En pausa", "On pause"))
    : g.caja === "saltada" && prox ? E2(`Saltó la semana del ${fecha(c, prox.dia)}`, `Skipped the week of ${fecha(c, prox.dia)}`) : E2("Activo", "Active");
  return { key: g.id, t: `${g.quien} · ${g.dias}`, s: sub, tag: espera ? E2("POR RESPONDER", "TO ANSWER") : falta ? E2("SIN PLATOS", "NO MEALS") : null, tone: espera ? "action" : "pro", compact: true, chev: false };
}
function lista(c: Ctx, P: SemanaPanel): Bloque[] {
  const { E2 } = c;
  const arriba: Lista = [{ type: "head", eye: E2("PEDIDOS", "ORDERS"), t: titulo(c), ...(puede(c, "cat") ? { act: { l: E2("Ajustes", "Settings"), v: "secondary" as const, onClick: () => c.nav(ruta(c, "/ajustes")) } } : {}) }, avisoDe(c, P)];
  if (!P.plan) return dos(c, [...arriba, { type: "empty", icon: "calendar", t: E2("Todavía no la ofreces", "You don’t offer it yet"), s: E2("Pon tus precios, el día en que recogen y cuántas personas tomas.", "Set your prices, the pickup day and how many people you take."), ...(c.d.soloVer || !P.ciudad || !puede(c, "cat") ? {} : { cta: E2("Configurar", "Set up"), onCta: () => c.nav(ruta(c, "/ajustes")) }) }], [], []);
  const prox = P.semanas.find(esProxima), otras = P.semanas.filter((s) => s.id !== prox?.id);
  const siguen: Lista = otras.length ? [grupo(E2("LAS QUE SIGUEN", "COMING UP")), { type: "rows", items: otras.map((s) => filaDe(c, s)) }] : [];
  if (!P.apuntados) return dos(c, [...arriba, { type: "empty", icon: "calendar", t: E2("Nadie se ha apuntado todavía", "No one has signed up yet"), s: prox?.estado === "publicada" ? E2("Tu menú ya sale en tu página. Cocinas solo lo que ya te pagaron.", "Your menu is on your page. You only cook what’s already paid.") : E2("Publica el menú de la semana y sale en tu página. Cocinas solo lo que ya te pagaron.", "Publish the week’s menu and it shows on your page. You only cook what’s already paid."), ...(prox?.estado === "borrador" && !c.d.soloVer && puede(c, "cat") ? { cta: E2("Publicar un menú", "Publish a menu"), onCta: () => c.nav(ruta(c, `/${prox.id}`)) } : {}) },
    ...(prox ? [{ type: "rows" as const, items: [filaDe(c, prox)] }] : []), ...siguen], [], []);
  const todos = !!c.ui.smTodos, gente = todos ? P.gente : P.gente.slice(0, 3);
  const faltan = prox?.faltan ?? 0, soloAlergia = faltan > 0 && P.gente.some((g) => g.falta === "alergia") && P.gente.every((g) => g.falta == null || g.falta === "alergia");
  const pct = P.tasa / 100, pctT = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
  const izq: Lista = prox ? [
    grupo(E2(`SEMANA DEL ${fecha(c, prox.dia)} · SE COBRA ${cuando(c, prox.corte)}`, `WEEK OF ${fecha(c, prox.dia)} · CHARGED ${cuando(c, prox.corte)}`).toUpperCase()),
    { type: "kpis", items: [{ k: E2("SE COBRAN", "TO CHARGE"), v: String(prox.van), s: E2(`de ${P.apuntados} apuntados`, `of ${P.apuntados} signed up`) }, { k: E2("PLATOS", "MEALS"), v: String(prox.platos), s: E2(`para el ${diaSemana(c, prox.dia)}`, `for ${diaSemana(c, prox.dia)}`) },
      { k: E2("SIN ESCOGER", "NOT CHOSEN"), v: String(faltan), s: !faltan ? E2("nadie", "no one") : soloAlergia ? E2("por su alergia", "due to an allergy") : E2("les falta escoger", "still to choose") }, { k: E2("RECIBES", "YOU GET"), v: usd(prox.recibe), s: E2(`después del ${pctT} %`, `after ${pctT}%`) }] },
    { type: "acts", items: [{ l: E2("Ver el menú", "View the menu"), v: "primary", onClick: () => c.nav(ruta(c, `/${prox.id}`)) }, ...(c.d.soloVer ? [] : [{ l: E2("Saltar esta semana", "Skip this week"), v: "secondary" as const, onClick: () => c.nav(ruta(c, `/${prox.id}/no`)) }])] },
    ...siguen] : siguen;
  // Lo que espera respuesta va primero, de ancho completo: sin ella, a esa persona no se le cobra.
  if (P.alergias.length) arriba.push(grupo(E2(`ALERGIAS POR CONTESTAR · ${P.alergias.length}`, `ALLERGIES TO ANSWER · ${P.alergias.length}`)), ...P.alergias.flatMap((a) => alergiaSemana(c, { quien: a.quien, platos: E2(`${a.dias} platos`, `${a.dias} meals`), alergenos: a.alergenos as PeticionLeida["alergenos"], nota: a.nota },
    c.d.soloVer ? null : (si) => void c.run(() => semanaAlergia(c.d.id, a.id, a.v, si), si ? E2(`Listo: ${a.quien} ya lo sabe.`, `Done: ${a.quien} knows.`) : E2(`Listo: a ${a.quien} no se le cobra.`, `Done: ${a.quien} won’t be charged.`)))),
    { type: "note", tone: "info", icon: "clock", t: E2("Di que sí solo si tu cocina puede prepararlo sin eso. Vale mientras la persona no la cambie. Sin tu respuesta antes del corte, esa semana no se le cobra.", "Say yes only if your kitchen can make it without that. It stands until the person changes it. Without your answer before the cutoff, they aren’t charged that week.") });
  return dos(c, arriba, izq, [
    { type: "group", k: E2(`QUIÉN ESTÁ APUNTADO · ${P.apuntados}`, `SIGNED UP · ${P.apuntados}`), first: true, ...(P.gente.length > 3 ? { link: todos ? E2("Ver menos", "See less") : E2("Ver todos", "See all"), onLink: () => c.setUi({ smTodos: !todos }) } : {}) },
    { type: "rows", items: gente.map((g) => filaGente(c, g, prox)) }]);
}

/* ── El menú de la semana ── Cada cambio guarda la lista entera: lo que no va, se quita. */
const comoIn = (p: PlatoPanel): PlatoIn => ({ id: p.id, nombre: p.nombre, descr: p.descr, foto: p.foto, alergenos: p.alergenos, coc: p.coc });
const lleva = (c: Ctx, a: string[]) => a.map((k) => nm(c, NOMBRES[k as Clave]?.si ?? null)).filter(Boolean).join(" · ");
function plato(c: Ctx, s: UnaSemana, p: PlatoPanel | null): Bloque[] {
  const { E2, es, d } = c, cerrar = () => c.setUi({ smPlato: null, smQuitar: false }), fijo = !!p?.fijo, pub = s.estado === "publicada";
  type F = { nombre: string; nombreEn: string; descr: string; descrEn: string; foto: string | null; alergenos: string[]; coc: number };
  const F = c.form<F>(`plato:${s.id}:${p?.id ?? `nuevo${s.lista.length}`}`, p ? { nombre: p.nombre.es, nombreEn: p.nombre.en === p.nombre.es ? "" : p.nombre.en, descr: p.descr.es, descrEn: p.descr.en === p.descr.es ? "" : p.descr.en, foto: p.foto, alergenos: p.alergenos, coc: p.coc } : { nombre: "", nombreEn: "", descr: "", descrEn: "", foto: null, alergenos: [], coc: 0 }), v = F.d;
  const subir = () => c.pickFiles(false, async (fs) => {
    const r = await subirFoto(fotoDe("item", fs[0]!));
    if (r.ok && r.url) F.set({ foto: r.url }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo."));
  });
  const guardar = () => {
    if (v.nombre.trim().length < 2) return c.toast(E2("Ponle un nombre.", "Give it a name."));
    const yo: PlatoIn = { id: p?.id ?? null, nombre: { es: v.nombre, en: v.nombreEn }, descr: { es: v.descr, en: v.descrEn }, foto: v.foto, alergenos: v.alergenos, coc: v.coc };
    void c.run(() => semanaMenu(d.id, s.id, p ? s.lista.map((x) => (x.id === p.id ? yo : comoIn(x))) : [...s.lista.map(comoIn), yo]), E2("Guardado.", "Saved."), cerrar);
  };
  const otros = s.lista.reduce((n, x) => n + (x.id === p?.id ? 0 : x.coc), 0);
  return dos(c, [{ type: "head", onBack: cerrar, eye: E2("EL MENÚ DE LA SEMANA", "THE WEEK’S MENU"), t: p ? nm(c, p.nombre) : E2("Nuevo plato", "New meal") }],
    [{ type: "photos", k: E2("FOTO", "PHOTO"), cols: 3, items: v.foto ? [{ key: v.foto, bg: fotoFondo(v.foto, 360), on: false }] : [], addL: v.foto ? E2("Cambiar la foto", "Change photo") : E2("Agregar foto", "Add photo"), onAdd: subir },
      { type: "field", k: E2("NOMBRE", "NAME"), val: v.nombre, max: 60, lock: fijo, onChange: (nombre) => F.set({ nombre }) },
      { type: "field", k: E2("NOMBRE EN INGLÉS (OPCIONAL)", "NAME IN ENGLISH (OPTIONAL)"), val: v.nombreEn, max: 60, lock: fijo, onChange: (nombreEn) => F.set({ nombreEn }) },
      { type: "field", k: E2("QUÉ TRAE (OPCIONAL)", "WHAT’S IN IT (OPTIONAL)"), val: v.descr, max: 120, onChange: (descr) => F.set({ descr }) },
      { type: "field", k: E2("QUÉ TRAE, EN INGLÉS (OPCIONAL)", "WHAT’S IN IT, IN ENGLISH (OPTIONAL)"), val: v.descrEn, max: 120, onChange: (descrEn) => F.set({ descrEn }) }],
    [{ type: "chips", k: E2("LLEVA", "CONTAINS"), help: fijo ? E2("YA CUENTA PARA ALGUIEN: NO CAMBIA", "SOMEONE IS COUNTING ON IT: IT CAN’T CHANGE") : undefined, items: NUEVE.map((k) => ({ l: nm(c, NOMBRES[k].n), v: v.alergenos.includes(k) ? "selected" : "filter", onClick: fijo ? undefined : () => F.set({ alergenos: v.alergenos.includes(k) ? v.alergenos.filter((x) => x !== k) : [...v.alergenos, k] }) })) },
      pub ? { type: "kv", cols: 2, items: [{ k: E2("A QUIEN NO ESCOGE", "IF THEY DON’T CHOOSE"), v: String(v.coc) }] }
        : { type: "step", t: E2("A quien no escoge", "If they don’t choose"), s: E2(`Con los demás van ${otros + v.coc}; hacen falta ${s.necesita}.`, `With the rest that makes ${otros + v.coc}; ${s.necesita} are needed.`), v: String(v.coc), onM: () => F.set({ coc: Math.max(0, v.coc - 1) }), onP: () => F.set({ coc: Math.min(7, v.coc + 1) }) },
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: c.pending, onClick: guardar }] },
      p && !fijo ? { type: "acts", items: c.ui.smQuitar ? [{ l: E2("Sí, quitarlo", "Yes, remove it"), v: "danger", icon: "trash", off: c.pending, onClick: () => void c.run(() => semanaMenu(d.id, s.id, s.lista.filter((x) => x.id !== p.id).map(comoIn)), E2("Quitado.", "Removed."), cerrar) }, { l: E2("Dejarlo", "Keep it"), v: "secondary", onClick: () => c.setUi({ smQuitar: false }) }]
        : [{ l: E2("Quitar este plato", "Remove this meal"), v: "secondary", icon: "trash", onClick: () => c.setUi({ smQuitar: true }) }] } : null], MITAD);
}
function menu(c: Ctx, s: UnaSemana): Bloque[] {
  const { E2, d } = c, edita = !d.soloVer && puede(c, "cat"), pub = s.estado === "publicada";
  const abierto = c.ui.smPlato as string | null | undefined;
  if (edita && abierto) { const p = s.lista.find((x) => x.id === abierto) ?? null; if (p || abierto === "nuevo") return plato(c, s, p); }
  const botones = edita ? [...(s.lista.length < 20 ? [{ l: E2("Agregar un plato", "Add a meal"), v: "secondary" as const, icon: "plus", onClick: () => c.setUi({ smPlato: "nuevo", smQuitar: false }) }] : []), ...(s.anterior ? [{ l: E2("Copiar la semana pasada", "Copy last week"), v: "secondary" as const, off: c.pending, onClick: () => void c.run(() => semanaCopiar(d.id, s.id), E2("Copiado.", "Copied.")) }] : [])] : [];
  return dos(c, [{ type: "head", onBack: () => c.nav(volverA(c)), eye: E2(`RECOGEN EL ${diaSemana(c, s.dia)} ${fecha(c, s.dia)}`, `PICKUP ${diaSemana(c, s.dia)}, ${fecha(c, s.dia)}`).toUpperCase(), t: E2("El menú de la semana", "The week’s menu") }],
    [grupo(E2(`PLATOS · ${s.lista.length}`, `MEALS · ${s.lista.length}`)),
      s.lista.length ? { type: "rows", items: s.lista.map((p) => ({ key: p.id, ...(p.foto ? { img: fotoFondo(p.foto, 360), imgW: "56px" } : { icon: "restaurant" }), t: nm(c, p.nombre), s: lleva(c, p.alergenos) || nm(c, p.descr), m: E2(`SI NO ESCOGEN: ${p.coc}`, `IF THEY DON’T CHOOSE: ${p.coc}`), chev: edita, ...(edita ? { onClick: () => c.setUi({ smPlato: p.id, smQuitar: false }) } : {}) })) }
        : { type: "note", tone: "info", icon: "restaurant", t: E2("Todavía no hay platos.", "No meals yet.") },
      botones.length ? { type: "acts", items: botones } : null],
    [grupo(E2("SI ALGUIEN NO ESCOGE", "IF SOMEONE DOESN’T CHOOSE")),
      { type: "note", tone: "info", icon: "info", t: E2("Va el menú de la cocina: esas cantidades, en este orden, hasta completar su plan. A quien tenga una alergia que choque no se le pone: tiene que escoger.", "They get the kitchen’s menu: those amounts, in this order, up to their plan. Anyone with a clashing allergy doesn’t get it: they have to choose.") },
      { type: "kv", cols: 2, items: [{ k: E2("SE COBRA", "CHARGED"), v: cuando(c, s.corte) }, { k: E2("LES AVISAMOS", "WE REMIND THEM"), v: cuando(c, s.publica) }] },
      pub ? { type: "note", tone: "ok", icon: "check", t: E2("El menú ya está publicado.", "The menu is published.") } : edita ? { type: "acts", items: [{ l: E2("Publicar el menú", "Publish the menu"), v: "primary", icon: "check", off: c.pending, onClick: () => void c.run(() => semanaPublicar(d.id, s.id), E2("Menú publicado.", "Menu published.")) }] } : null,
      !d.soloVer && puede(c, "ord") ? { type: "acts", items: [{ l: E2("Saltar esta semana", "Skip this week"), v: "secondary", onClick: () => c.nav(ruta(c, `/${s.id}/no`)) }] } : null]);
}

/* ── Qué cocinar ── Ya pasó el corte. */
function cocinar(c: Ctx, s: UnaSemana): Bloque[] {
  const { E2, d } = c, total = s.lista.reduce((n, p) => n + p.van, 0), van = s.quien.filter((q) => q.estado !== "devuelto");
  const todos = !!c.ui.smTodos, quien = todos ? s.quien : s.quien.slice(0, 6);
  const EST = { por_recoger: "", recogido: E2("Recogido", "Picked up"), no_recogido: E2("No recogió", "Didn’t pick up"), devuelto: E2("Devuelto", "Refunded") };
  return dos(c, [{ type: "head", onBack: () => c.nav(ruta(c)), eye: E2(`SEMANA DEL ${fecha(c, s.dia)} · YA SE COBRÓ`, `WEEK OF ${fecha(c, s.dia)} · ALREADY CHARGED`).toUpperCase(), t: E2("Qué cocinar", "What to cook") },
    { type: "note", tone: "info", icon: "clock", t: E2(`Recogen el ${diaSemana(c, s.dia)}, de ${horaPared(s.desde)} a ${horaPared(s.hasta)}.`, `Pickup ${diaSemana(c, s.dia)}, ${horaPared(s.desde)} to ${horaPared(s.hasta)}.`) },
    s.porCobrar ? { type: "note", tone: "warn", icon: "card", t: E2(`${s.porCobrar === 1 ? "Falta 1 pago" : `Faltan ${s.porCobrar} pagos`}. Sus platos se suman aquí si pasa la tarjeta.`, `${s.porCobrar === 1 ? "1 payment is" : `${s.porCobrar} payments are`} still pending. Those meals are added here if the card goes through.`) } : null],
    [grupo(E2(`${total} PLATOS`, `${total} MEALS`)), { type: "rows", items: s.lista.filter((p) => p.van > 0).map((p) => ({ key: p.id, ...(p.foto ? { img: fotoFondo(p.foto, 360), imgW: "56px" } : { icon: "restaurant" }), t: nm(c, p.nombre), r: String(p.van), chev: false })) }],
    [{ type: "group", k: E2(`QUIÉN RECOGE · ${van.length}`, `WHO’S PICKING UP · ${van.length}`), first: true, ...(s.quien.length > 6 ? { link: todos ? E2("Ver menos", "See less") : E2("Ver todos", "See all"), onLink: () => c.setUi({ smTodos: !todos }) } : {}) },
      s.quien.length ? { type: "rows", items: quien.map((q) => { const al = [...q.alergenos.map((a) => nm(c, NOMBRES[a as Clave]?.n ?? null)), q.nota ?? ""].filter(Boolean).join(", "); return { key: q.caja, t: q.quien, s: [E2(`${q.dias} platos`, `${q.dias} meals`), ...q.platos.map((x) => `${x.n} × ${nm(c, x.nombre)}`), EST[q.estado]].filter(Boolean).join(" · "), m: al ? `${E2("ALERGIA: ", "ALLERGY: ")}${al.toUpperCase()}` : undefined, mFg: al ? "var(--tl-danger)" : undefined, compact: true, chev: true, onClick: () => c.nav(`/panel/${d.id}/hoy?det=ped:${q.numero}`) }; }) }
        : { type: "note", tone: "info", icon: "clock", t: E2("Todavía no hay cobros de esta semana.", "No charges for this week yet.") },
      !d.soloVer ? { type: "acts", items: [{ l: E2("No puedo cocinar esta semana", "I can’t cook this week"), v: "secondary", onClick: () => c.nav(ruta(c, `/${s.id}/no`)) }] } : null]);
}

/* ── No cocino ── */
function saltar(c: Ctx, s: UnaSemana): Bloque[] {
  const { E2, d } = c, F = c.form<{ msg: string }>(`semno:${s.id}`, { msg: "" }), v = F.d, cobrada = s.cerrada && s.estado === "publicada", n = cobrada ? s.cobradas : s.van, sinPago = cobrada && !tieneCobros(c);
  const volver = () => c.nav(ruta(c, `/${s.id}`));
  return dos(c, [{ type: "head", onBack: volver, eye: titulo(c).toUpperCase(), t: E2(`Saltar la semana del ${fecha(c, s.dia)}`, `Skip the week of ${fecha(c, s.dia)}`) }],
    [!n ? { type: "note", tone: "ok", icon: "check", t: E2("Nadie está apuntado a esa semana.", "No one is signed up for that week.") } : cobrada ? { type: "note", tone: "warn", icon: "warning", t: n === 1 ? E2("Ya se cobró: a esa persona se le devuelve todo.", "Already charged: that person is fully refunded.") : E2(`Ya se cobró: se les devuelve todo a los ${n}.`, `Already charged: all ${n} are fully refunded.`) }
      : { type: "note", tone: "ok", icon: "check", t: n === 1 ? E2("Todavía no se cobra: esa persona no paga. Le avisamos.", "Not charged yet: that person doesn’t pay. We’ll let them know.") : E2(`Todavía no se cobra: nadie paga. Les avisamos a los ${n}.`, `Not charged yet: no one pays. We’ll let all ${n} know.`) },
      { type: "field", k: E2("MENSAJE (OPCIONAL)", "MESSAGE (OPTIONAL)"), area: true, rows: 3, val: v.msg, count: `${v.msg.length}/300`, max: 300, ph: E2("Esta semana descansamos.", "We’re off this week."), onChange: (msg) => F.set({ msg }) },
      ...(sinPago ? [notaCobros(c, true)!] : []),
      { type: "acts", items: [{ l: cobrada ? E2("Devolver y avisar", "Refund and notify") : E2("Saltar y avisar", "Skip and notify"), v: "primary", off: c.pending || sinPago, onClick: () => void c.run(() => semanaNoCocina(d.id, s.id, v.msg), (r: { cobrada?: boolean }) => (r.cobrada ? E2("Devolvemos lo cobrado y les avisamos.", "We’re refunding the charges and letting them know.") : E2("Semana saltada. Les avisamos.", "Week skipped. We’ll let them know.")), () => c.nav(ruta(c))) }, { l: E2("Volver", "Back"), v: "secondary", onClick: volver }] }],
    cobrada || !n ? [] : [{ type: "note", tone: "warn", icon: "warning", t: E2(`Si la saltas después del ${cuando(c, s.corte)}, ya se cobró: se devuelve todo.`, `If you skip after ${cuando(c, s.corte)}, it’s already charged: everything is refunded.`) }], MITAD);
}

/* Una semana que ya no se cocina. */
function fuera(c: Ctx, s: UnaSemana): Bloque[] {
  const { E2 } = c;
  return [{ type: "head", onBack: () => c.nav(ruta(c)), eye: titulo(c).toUpperCase(), t: E2(`Semana del ${fecha(c, s.dia)}`, `Week of ${fecha(c, s.dia)}`) },
    { type: "note", tone: "info", icon: "info", t: s.estado === "cancelada" ? E2("No la cocines: se devolvió lo cobrado.", "Don’t cook it: charges were refunded.") : s.estado === "saltada" ? E2("Se saltó: no se cobra a nadie.", "Skipped: no one is charged.") : E2("No se publicó el menú: no se cobra a nadie.", "No menu was published: no one is charged.") },
    ...(s.mensaje ? [{ type: "kv" as const, cols: 1, items: [{ k: E2("TU MENSAJE", "YOUR MESSAGE"), v: s.mensaje }] }] : [])];
}

/* ── Los ajustes ── */
type Forma = { p3: string; p5: string; p7: string; clase: string; dow: number; desde: number; hasta: number; corte: number; antes: number; cupo: number; noAcepta: string; activo: boolean };
function ajustes(c: Ctx, P: SemanaPanel): Bloque[] {
  const { E2, d } = c, p = P.plan, ver = !!d.soloVer || !P.ciudad, fijo = !!p && P.apuntados > 0;
  const base: Forma = p ? { p3: p.dias3 != null ? textoDeCentavos(p.dias3) : "", p5: p.dias5 != null ? textoDeCentavos(p.dias5) : "", p7: p.dias7 != null ? textoDeCentavos(p.dias7) : "", clase: p.clase, dow: p.dow, desde: p.desde, hasta: p.hasta, corte: p.corte, antes: p.antes, cupo: p.cupo, noAcepta: p.noAcepta, activo: p.activo }
    : { p3: "", p5: "", p7: "", clase: "comida_preparada", dow: 0, desde: 720, hasta: 960, corte: 1200, antes: 3, cupo: 25, noAcepta: "sigue", activo: true };
  const F = c.form<Forma>(`semplan:${p?.id ?? "nuevo"}`, base), v = F.d;
  const K = { 3: "p3", 5: "p5", 7: "p7" } as const;
  const paso = (t: string, k: "desde" | "hasta" | "corte" | "antes" | "cupo", a: number, z: number, salto: number, s?: string, ve: string = String(v[k])): Bloque => ({ type: "step", t, s, v: ve, onM: () => F.set({ [k]: Math.max(a, v[k] - salto) }), onP: () => F.set({ [k]: Math.min(z, v[k] + salto) }) });
  const guardar = () => {
    const P3 = TAMANOS.map((n) => { const t = v[K[n]].trim(); return t ? leerDinero(t, { min: 1, max: 1000 }) : null; });
    if (P3.some((x) => x && !x.ok)) return c.toast(E2("Cada precio va de $1 a $1,000.", "Each price goes from $1 to $1,000."));
    const [dias3, dias5, dias7] = P3.map((x) => (x && x.ok ? x.v : null));
    void c.run(() => semanaGuardarPlan(d.id, { clase: v.clase, dias3: dias3!, dias5: dias5!, dias7: dias7!, dow: v.dow, desde: v.desde, hasta: v.hasta, corte: v.corte, antes: v.antes, cupo: v.cupo, noAcepta: v.noAcepta, activo: v.activo }), E2("Guardado.", "Saved."));
  };
  const dias = [1, 2, 3, 4, 5, 6, 0];
  return dos(c, [{ type: "head", onBack: () => c.nav(puede(c, "ord") ? ruta(c) : `/panel/${d.id}/vendes`), eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: titulo(c) }, avisoDe(c, P),
    p?.precioDesde ? { type: "note", tone: "info", icon: "calendar", t: E2(`El precio nuevo empieza el ${fecha(c, p.precioDesde)}.`, `The new price starts on ${fecha(c, p.precioDesde)}.`) } : null],
    [...(p && !puede(c, "ord") && P.semanas.some((s) => esProxima(s)) ? [grupo(E2("EL MENÚ DE CADA SEMANA", "EACH WEEK’S MENU")), { type: "rows" as const, items: P.semanas.filter(esProxima).map((s) => ({ ...filaDe(c, s), onClick: () => c.nav(ruta(c, `/ajustes/${s.id}`)) })) }] : []),
      ...TAMANOS.map((n) => { const k = K[n], le = leerDinero(v[k], { min: 1, max: 1000 }); return cajaDinero(E2, { k: E2(`${n} PLATOS A LA SEMANA`, `${n} MEALS A WEEK`), val: v[k], onChange: (x) => F.set({ [k]: x }), min: 1, max: 1000, cero: false, help: le.ok ? E2(`Recibes ${usd(le.v - Math.round((le.v * P.tasa) / 10000))}.`, `You get ${usd(le.v - Math.round((le.v * P.tasa) / 10000))}.`) : v[k].trim() ? undefined : E2("Déjalo vacío si no lo ofreces.", "Leave it empty if you don’t offer it.") }); }),
      { type: "chips", k: E2("QUIEN YA ESTÁ APUNTADO Y NO ACEPTA UN PRECIO NUEVO", "WHO’S ALREADY SIGNED UP AND DOESN’T ACCEPT A NEW PRICE"), items: ([["sigue", E2("Sigue con el de antes", "Keeps the old one")], ["termina", E2("Su plan termina", "Their plan ends")]] as const).map(([k, l]) => ({ l, v: v.noAcepta === k ? "selected" : "filter", onClick: () => F.set({ noAcepta: k }) })) },
      { type: "chips", k: E2("QUÉ ES, PARA EL IMPUESTO", "WHAT IT IS, FOR TAX"), items: (["comida_preparada", "comida_casa", "exento"] as const).map((k) => ({ l: nm(c, CLASE_IMPUESTO_NOMBRE[k]), v: v.clase === k ? "selected" : "filter", onClick: () => F.set({ clase: k }) })) }],
    [{ type: "chips", k: E2("RECOGEN EL", "PICKUP DAY"), help: fijo ? E2("CON GENTE APUNTADA, EL DÍA Y LAS HORAS NO CAMBIAN", "WITH PEOPLE SIGNED UP, DAY AND TIMES CAN’T CHANGE") : undefined, items: dias.map((n) => ({ l: dow(c, n), v: v.dow === n ? "selected" : "filter", onClick: fijo ? undefined : () => F.set({ dow: n }) })) },
      { type: "kv", cols: 2, items: [{ k: E2("HORA", "TIME"), v: `${hhmm(v.desde)} – ${hhmm(v.hasta)}` }, { k: E2("SE COBRA", "CHARGED"), v: `${dow(c, v.dow - v.antes)}, ${hhmm(v.corte)}` }] },
      ...(fijo ? [] : [paso(E2("Recogen desde", "Pickup from"), "desde", 0, 1410, 30, undefined, hhmm(v.desde)), paso(E2("Recogen hasta", "Pickup until"), "hasta", 30, 1440, 30, undefined, hhmm(v.hasta)), paso(E2("Hora del cobro", "Charge time"), "corte", 0, 1380, 60, undefined, hhmm(v.corte)),
      paso(E2("Días entre el cobro y la comida", "Days from charge to pickup"), "antes", 1, 6, 1, E2("Después de cobrar nadie cambia ni salta.", "Once charged, no one can change or skip."))]),
      paso(E2("Personas por semana", "People per week"), "cupo", 1, 500, 1, E2(`Hoy hay ${P.apuntados}. Llena, se apuntan para la siguiente.`, `${P.apuntados} today. When full, they sign up for the next one.`)),
      p ? { type: "rows", items: [{ key: "on", icon: "store", t: E2("Se pueden apuntar", "People can sign up"), s: v.activo ? E2("Sale en tu página.", "It shows on your page.") : E2("Apagado: nadie nuevo se apunta.", "Off: no one new can sign up."), tgOn: v.activo, onTg: () => F.set({ activo: !v.activo }) }] } : null,
      ver ? null : { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: c.pending, onClick: guardar }] },
      p && !d.soloVer ? { type: "acts", items: c.ui.smDejar ? [{ l: E2("Sí, dejar de ofrecer", "Yes, stop offering"), v: "danger", icon: "trash", off: c.pending, onClick: () => void c.run(() => semanaDejar(d.id), E2("Ya no la ofreces. Les avisamos.", "You no longer offer it. We’ll let them know."), () => { c.setUi({ smDejar: false }); c.nav(`/panel/${d.id}/vendes`); }) }, { l: E2("Seguir ofreciendo", "Keep offering"), v: "secondary", onClick: () => c.setUi({ smDejar: false }) }]
        : [{ l: E2("Dejar de ofrecer", "Stop offering"), v: "secondary", icon: "trash", onClick: () => c.setUi({ smDejar: true }) }] } : null,
      c.ui.smDejar ? { type: "note", tone: "warn", icon: "warning", t: E2("Terminan todos los planes y les avisamos. Lo ya cobrado se cocina igual.", "Every plan ends and we let people know. What’s already charged still gets cooked.") } : null], MITAD);
}

export function semanaBloques(c: Ctx): Sec {
  const { E2 } = c, x = c.sem!, P = x.panel, s = x.s;
  const noEsta = (t: string, sub: string): Bloque[] => [{ type: "head", onBack: () => c.nav(volverA(c)), t: titulo(c) }, { type: "empty", icon: "calendar", t, s: sub }];
  const blocks = x.vista === "ajustes" ? (puede(c, "cat") ? ajustes(c, P) : noEsta(E2("Los ajustes los cambia quien lleva el menú", "Whoever manages the menu changes the settings"), E2("Pídele acceso al dueño.", "Ask the owner for access.")))
    : x.vista === "semana" || x.vista === "no" ? (!s ? noEsta(E2("Esa semana no existe", "That week does not exist"), E2("Puede ser de otro negocio o ya no está.", "It may belong to another business or be gone."))
      : s.estado === "saltada" || s.estado === "cancelada" || (s.estado === "borrador" && s.cerrada) ? fuera(c, s) : x.vista === "no" && !c.d.soloVer ? saltar(c, s) : s.cerrada ? cocinar(c, s) : menu(c, s)) : lista(c, P);
  return { blocks, ed: null };
}
