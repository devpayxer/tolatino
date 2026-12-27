"use client";
/* Lo que vendes › Tu herramienta de Doctores («Seguros e idiomas») y de Profesionales («Licencias y el total por escrito»).
   Diseño: Panel v2 · dash2-cat.js (TOOLS NEG-SALUD / NEG-PRO, blocks NEG-SALUD y NEG-PRO); plan fase4-salud-pro.md §6.
   Cada toque se guarda en el servidor (acciones-salud-pro.ts) y la página y Buscar lo dicen al momento. Las licencias de un
   profesional son las de Tu página › Licencias (el mismo bloque, las mismas acciones). */
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { aceptaTexto, dichoPro, LANGS_SALUD, resumenSP, type HerrPro, type HerrSalud } from "@/lib/salud-pro-comun";
import { govGuardar, proGuardar, saludGuardar, type ProIn, type SaludIn } from "./acciones-salud-pro";
import type { Ctx, Sec } from "./Panel";
import { siVendePro } from "./pro-cta";

import { usd } from "@/lib/dinero-comun";
const lic = (c: Ctx) => { const L = c.d.lic?.filas ?? []; return { ok: L.filter((x) => x.status === "valid").length, rev: L.filter((x) => x.status === "review").length }; };

/* La fila de Lo que vendes (entre Servicios y Citas). */
export function filaHerramientaSP(c: Ctx): Fila | null {
  const h = c.svc?.sp, { E2 } = c;
  if (!h) return null;
  return { icon: h.rubro === "salud" ? "insurance" : "law", t: h.rubro === "salud" ? E2("Seguros e idiomas", "Insurance and languages") : E2("Licencias y el total por escrito", "Licenses and the total in writing"),
    s: resumenSP(h, c.es, lic(c)), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.go("mod", "herramienta") };
}

export function herramientaSPBloques(c: Ctx, licencias: (c: Ctx) => Sec): Sec {
  const h = c.svc!.sp!, { E2 } = c;
  const head: Bloque = { type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), onBack: () => c.go("mod"),
    t: h.rubro === "salud" ? E2("Seguros e idiomas", "Insurance and languages") : E2("Licencias y el total por escrito", "Licenses and the total in writing"),
    s: h.rubro === "salud" ? E2("Lo que más preguntan: ¿aceptan mi seguro y me entienden? Lo que marques aquí sale en tu página y en Buscar.", "What people ask most: do you take my insurance and do you speak my language? What you mark shows on your page and in Search.")
      : h.legal ? E2("Lo que puedes hacer por ley, lo que no haces y el total de cada trámite: honorario más lo que cobra el gobierno.", "What you may do by law, what you do not do and the total of each service: your fee plus the government fee.")
        : E2("Cuándo entregas, la garantía y si das el precio antes de empezar. Lo que marques aquí sale en tu página.", "When you deliver, the warranty and whether you price it before starting. What you mark shows on your page.") };
  return h.rubro === "salud" ? salud(c, h, head) : pro(c, h, head, licencias);
}

function salud(c: Ctx, S: HerrSalud, head: Bloque): Sec {
  const { E2, es } = c, cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined;
  const save = (p: SaludIn) => c.run(() => saludGuardar(c.d.id, p), E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."));
  const tg = (k: string) => { const L = S.ins.includes(k) ? S.ins.filter((x) => x !== k) : [...S.ins, k]; if (!L.length && !S.sin) { c.toast(E2("Deja al menos un seguro o marca «Sin seguro».", "Keep at least one insurer or mark “No insurance”.")); return; } save({ ins: L }); };
  const grp = (k: string, kind: "pub" | "priv"): Bloque => ({ type: "rows", k, cols: cols2, items: S.cat.filter((x) => x.kind === kind).map((x): Fila => ({ key: x.key, icon: "insurance", ibg: "var(--tl-paper)", ifg: "rgba(11,14,18,.6)", t: es ? x.name.es : x.name.en, tgOn: S.ins.includes(x.key), onTg: () => tg(x.key), compact: true })) });
  const out: (Bloque | null)[] = [head,
    { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("SEGUROS", "INSURERS"), v: String(S.ins.length) }, { k: E2("SIN SEGURO", "UNINSURED"), v: S.sin ? S.cash ? usd(S.cash) : E2("Falta", "Missing") : "—" }, { k: E2("IDIOMAS", "LANGUAGES"), v: S.langs.map((l) => l.toUpperCase()).join(" · ") || E2("Falta", "Missing") }] },
    grp(E2("PÚBLICOS", "PUBLIC"), "pub"), grp(E2("PRIVADOS", "PRIVATE"), "priv"),
    { type: "rows", k: E2("SIN SEGURO", "NO INSURANCE"), items: [{ icon: "dollar", t: E2("Atiendes sin seguro", "You see uninsured patients"), s: S.cash ? E2("Tu página dice el precio de la consulta.", "Your page shows the visit price.") : E2("Pon tu precio: tu página dice «Pregunta el precio».", "Set your price: your page says “Ask the price”."), tgOn: S.sin,
      onTg: () => { if (S.sin && !S.ins.length) { c.toast(E2("Deja al menos un seguro o marca «Sin seguro».", "Keep at least one insurer or mark “No insurance”.")); return; } save({ sin: !S.sin }); } }] },
    S.sin ? pasoSrv({ t: E2("Consulta sin seguro", "Uninsured visit"), s: E2("El precio completo, sin cargos escondidos.", "The full price, no hidden fees."), n: S.cash ?? 0, fmt: (n) => (n ? usd(n) : E2("Sin precio", "No price")), sig: (n, d) => !n ? (d < 0 ? 0 : 8000) : d < 0 ? (n <= 2000 ? 0 : n - 500) : Math.min(40000, n + 500), save: (n) => save({ cash: n || null }) }) : null,
    { type: "chips", k: E2("IDIOMAS EN LA CONSULTA", "LANGUAGES IN THE VISIT"), items: LANGS_SALUD.map(([v, l]) => ({ l, v: S.langs.includes(v) ? "selected" : "filter", onClick: () => { const L = S.langs.includes(v) ? S.langs.filter((x) => x !== v) : [...S.langs, v]; if (L.length) save({ langs: L }); else c.toast(E2("Deja al menos un idioma.", "Keep at least one language.")); } })) },
    { type: "rows", items: [
      { icon: "phone", t: E2("Consulta por video", "Video visits"), s: E2("Sale el filtro «Telemedicina» en Buscar.", "Shows under “Telehealth” in Search."), tgOn: S.tele, onTg: () => save({ tele: !S.tele }) },
      { icon: "language", t: E2("Intérprete en la consulta", "Interpreter in the visit"), s: E2("Para el idioma que no hablen ustedes. Sale el filtro «Intérprete» en Buscar.", "For a language your team does not speak. Shows under “Interpreter” in Search."), tgOn: S.interp, onTg: () => save({ interp: !S.interp }) },
      { icon: "users", t: E2("Aceptas pacientes nuevos", "You take new patients"), s: S.nuevos ? E2("Cualquiera puede pedir cita.", "Anyone can request a visit.") : E2("Solo tus pacientes piden cita.", "Only your patients can book."), tgOn: S.nuevos, onTg: () => save({ nuevos: !S.nuevos }) },
      { icon: "phone", t: E2(`Que llame si faltó ${S.faltas.veces} veces`, `Ask for a call after ${S.faltas.veces} no-shows`), s: E2(`Quien no llegó a ${S.faltas.veces} citas contigo en ${S.faltas.meses} meses te llama para pedir otra. No afecta a sus otros consultorios.`, `Anyone who missed ${S.faltas.veces} visits with you in ${S.faltas.meses} months calls you to book again. Their other clinics are not affected.`), tgOn: S.llamar, onTg: () => save({ llamar: !S.llamar }) }] },
    S.walk ? pasoSrv({ t: E2("Espera ahora sin cita", "Walk-in wait right now"), s: E2("Cámbiala cuando se llene; sale en tu página y en Buscar.", "Change it when it fills up; it shows on your page and in Search."), n: S.wait, fmt: (n) => `~${n} min`, sig: (n, d) => d < 0 ? Math.max(0, n - 5) : Math.min(180, n + 5), save: (n) => save({ wait: n }) }) : null,
    S.walk ? { type: "rows", items: [{ icon: "clock", t: E2("Que aparten su lugar", "Let people save a spot"), s: c.d.pro || S.fila ? E2("Quien viene saca su número desde tu página. En Hoy ves quién viene y llamas al siguiente. No es una cita.", "People get a number from your page. In Today you see who is coming and call the next one. It is not an appointment.") : siVendePro(c, E2("Con Pro, quien viene saca su número desde tu página y tú llamas al siguiente.", "With Pro, people get a number from your page and you call the next one.")),
      tgOn: S.fila, onTg: () => { if (!S.fila && !c.d.pro) { c.toast(siVendePro(c, E2("La fila de hoy es de Pro.", "Today’s line is a Pro feature."), E2("La fila de hoy no está en tu plan.", "Today’s line is not in your plan."))); return; } save({ fila: !S.fila }); } }] } : null,
    { type: "rows", k: E2("QUIÉN PUEDE VENIR", "WHO CAN COME"), items: [
      { icon: "dollar", t: E2("Precio según tus ingresos", "Income-based price"), s: E2("Sale «Según tus ingresos» en tu página y en Buscar.", "Shows “Income-based” on your page and in Search."), tgOn: S.escala, onTg: () => save({ escala: !S.escala }) },
      { icon: "shield", t: E2("Sin papeles ni seguro social", "No papers or SSN"), s: E2("Solo nombre y una forma de contactar.", "Just a name and a way to reach them."), tgOn: S.sinid, onTg: () => save({ sinid: !S.sinid }) }] },
    S.ins.length ? { type: "note", tone: "ok", icon: "check", t: E2(`En Buscar y en tu página: «${aceptaTexto(S, true)}».`, `In Search and on your page: “${aceptaTexto(S, false)}”.`) } : null,
    { type: "note", tone: "info", icon: "lock", t: E2("To’Latino no ve el historial médico de nadie. El seguro del paciente solo se usa para decirle si lo aceptas. Si su seguro está en tu lista, la cita te espera para que lo revises, aunque confirmes al instante.", "To’Latino never sees anyone’s medical history. The patient’s insurance is only used to tell them whether you take it. If it is on your list, the visit waits for you to check it, even if you confirm instantly.") },
  ];
  return { blocks: out, ed: null };
}

function pro(c: Ctx, S: HerrPro, head: Bloque, licencias: (c: Ctx) => Sec): Sec {
  const { E2 } = c;
  const save = (p: ProIn) => c.run(() => proGuardar(c.d.id, p), E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."));
  const dl = (n: number) => (n <= 1 ? E2("El mismo día", "Same day") : E2(`${n} días`, `${n} days`));
  // PR-2a · Lo que no dijo no sale en su página: −1 = «Sin decir». El primer toque dice el valor de partida; por debajo del mínimo vuelve a no decir nada.
  const x = dichoPro(S), NADA = -1, v0 = (n: number | null) => n ?? NADA, dice = (f: (n: number) => string) => (n: number) => (n === NADA ? E2("Sin decir", "Not stated") : f(n)), nul = (n: number) => (n === NADA ? null : n);
  const callado = E2("Sin decir: no sale en tu página.", "Not stated: it does not show on your page.");
  const out: (Bloque | null)[] = [head];
  if (!S.legal) {
    if (S.kind === "seg") out.push(pasoSrv({ t: E2("Compañías con las que trabajas", "Insurers you work with"), s: x.cos == null ? callado : E2("Sale en tu página.", "Shows on your page."), n: v0(x.cos), fmt: dice(String), sig: (n, d) => n === NADA ? (d < 0 ? NADA : S.cos) : d < 0 ? (n <= 1 ? NADA : n - 1) : Math.min(30, n + 1), save: (n) => save({ cos: nul(n) }) }),
      { type: "rows", items: [{ icon: "check", t: E2("Comparas precios por el cliente", "You compare prices for the client"), s: E2("Tu página dice que das el precio de cada compañía.", "Your page says you give each insurer’s price."), tgOn: x.cmp, onTg: () => save({ cmp: !x.cmp }) }] });
    else {
      out.push(pasoSrv({ t: S.kind === "repair" || S.kind === "print" ? E2("Listo en", "Ready in") : E2("Entregas en", "You deliver in"), s: x.days == null ? callado : E2("Lo ve el cliente en tu página.", "Clients see it on your page."), n: v0(x.days), fmt: dice(dl), sig: (n, d) => n === NADA ? (d < 0 ? NADA : S.days) : d < 0 ? (n <= 1 ? NADA : n - 1) : Math.min(90, n + 1), save: (n) => save({ days: nul(n) }) }));
      if (S.kind === "repair" || S.kind === "digital") out.push(pasoSrv({ t: E2("Garantía", "Warranty"), s: x.warr == null ? callado : E2("En la pieza y el trabajo. 0 = sin garantía.", "On parts and labor. 0 = no warranty."), n: v0(x.warr), fmt: dice((n) => E2(`${n} días`, `${n} days`)), sig: (n, d) => n === NADA ? (d < 0 ? NADA : S.warr) : d < 0 ? (n <= 0 ? NADA : n - 15) : Math.min(360, n + 15), save: (n) => save({ warr: nul(n) }) }));
      out.push({ type: "rows", items: [{ icon: "dollar", t: E2("Presupuesto antes de empezar", "Estimate before starting"), s: E2("Nada se cobra sin el OK del cliente.", "Nothing is charged without the client’s OK."), tgOn: x.est, onTg: () => save({ est: !x.est }) }] });
    }
  }
  // Las licencias (las de Tu página › Licencias): un profesional sin licencias y sin oficio legal no las ve aquí.
  // PERM · Son de «Tu página»: quien solo tiene «Lo que vendes» no las recibe (d.lic llega null) ni las cambia (licenciaAgregar/Numero/Quitar piden «page»).
  const L: Sec = c.d.lic ? licencias(c) : { blocks: [], ed: null }, conLic = (c.d.lic?.filas.length ?? 0) > 0;
  if (S.legal || conLic) out.push(...L.blocks.filter((b) => !(b && b.type === "note")));
  out.push({ type: "rows", k: E2("CÓMO ATIENDES", "HOW YOU WORK"), items: [
    { icon: "calendar", t: E2("Plan de pagos", "Payment plan"), s: E2("Sale el filtro «Plan de pagos» en Buscar. Lo acuerdas por escrito con cada cliente.", "Shows under “Payment plan” in Search. You agree on it in writing with each client."), tgOn: x.plan, onTg: () => save({ plan: !x.plan }) },
    { icon: "clock", t: E2("Casos urgentes", "Urgent cases"), s: E2("Sale el filtro «Urgente» en Buscar: alguien te contesta el mismo día.", "Shows under “Urgent” in Search: someone answers the same day."), tgOn: x.urgente, onTg: () => save({ urgente: !x.urgente }) }] });
  if (!S.legal) {
    if (!conLic) out.push({ type: "note", tone: "ink", icon: "check", t: E2("Tu página dice el precio total y lo que no haces. Nada se cobra sin el OK del cliente.", "Your page shows the total price and what you do not do. Nothing is charged without the client’s OK.") });
    return { blocks: out, ed: conLic ? L.ed : null };
  }
  out.push({ type: "group", k: E2("EL TOTAL, POR ESCRITO", "THE TOTAL, IN WRITING") });
  if (!S.gov.length) out.push({ type: "note", tone: "info", icon: "info", t: E2("Cuando tengas un servicio de honorario fijo, aquí le pones lo que cobra el gobierno y tu página dice el total.", "When you have a flat-fee service, set the government fee here and your page shows the total.") });
  for (const i of S.gov) {
    out.push(pasoSrv({ t: c.es ? i.name.es : i.name.en || i.name.es, s: (i.gx ? E2(`Honorario ${usd(i.cents)}. El gobierno va aparte: pon cuánto es y tu página dice el total`, `Fee ${usd(i.cents)}. The government fee is separate: add the amount and your page shows the total`) : E2(`Honorario ${usd(i.cents)} + gobierno ${usd(i.gov)} = total ${usd(i.cents + i.gov)}`, `Fee ${usd(i.cents)} + government ${usd(i.gov)} = total ${usd(i.cents + i.gov)}`)) + (i.opc ? E2(". Tiene opciones que cambian el precio: tu página dice «Desde», y con esas el gobierno va aparte", ". It has options that change the price: your page says “From”, and with those the government fee is separate") : ""),
      n: i.gov, fmt: (n) => E2(`gob. ${usd(n)}`, `gov. ${usd(n)}`), sig: (n, d) => Math.max(0, n + d * 500), save: (n) => c.run(() => govGuardar(c.d.id, i.id, n), E2("Guardado · tu página ya dice el total.", "Saved · your page shows the total now.")) }));
  }
  out.push({ type: "note", tone: "ink", icon: "law", t: E2("Nadie te garantiza un resultado. En EE. UU. un notario no es abogado: tu página lo dice.", "No one can guarantee a result. In the U.S. a notary is not a lawyer: your page says so.") });
  return { blocks: out, ed: L.ed };
}
