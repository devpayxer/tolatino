"use client";
/* USR-CASA · Una casa (Hogar H-7). Comparado (regla 4): Centriq (cada equipo con su garantía y lo que hay que hacerle) y Thumbtack (lo que toca lleva a quien lo hace; el historial se llena solo).
   Compuesto con los bloques de Mi cuenta (Marco), como el historial de un vehículo. */
import { precioCitaL } from "@/lib/oficios-texto";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { metaCasa } from "@/lib/casa-comun";
import { garantiaDetalle, mesesTexto, type Bi } from "@/lib/confianza-comun";
import { LIM_NUM, leerDinero, malEscrito, tecleo, usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useAhora } from "@/lib/ahora";
import { HojaForma } from "../../limpio/HojaForma";
import type { Apunte, CitaCasa, Equipo, MiCasa, Pagina, TipoEquipo } from "@/lib/mi-casa";
import { refrescar } from "@/lib/nativo/senal";
import type { RecCasa } from "@/lib/recordatorios-casa";
import { cajaFecha, diaL } from "../../fechas";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../../Marco";
import { apunteGuardar, apunteQuitar, apuntesMas, equipoGuardar, equipoQuitar, histMas, recCasaApagar, recCasaAplazar, recCasaBuscar, recCasaCrear, recCasaHecho } from "../acciones";
import { useLimpio, useRotulo } from "../../limpio/Interruptor";

const caja = (ymd: string, es: boolean) => cajaFecha(`${ymd}T12:00:00Z`, "UTC", es);
const fechaL = (ymd: string, es: boolean) => { const c = caja(ymd, es); return es ? `${c.dd} ${c.mo} ${ymd.slice(0, 4)}` : `${c.mo} ${c.dd}, ${ymd.slice(0, 4)}`; };
/* Dentro de n meses, el mismo día (o el último del mes): solo la fecha que se propone en el campo; la persona la cambia. */
const enMeses = (hoy: string, n: number) => { const [y, m, d] = hoy.split("-").map(Number) as [number, number, number], k = m - 1 + n, Y = y + Math.floor(k / 12), M = k % 12;
  return `${Y}-${String(M + 1).padStart(2, "0")}-${String(Math.min(d, new Date(Date.UTC(Y, M + 1, 0)).getUTCDate())).padStart(2, "0")}`; };
type Modo = null | { k: "equipo"; id: string | null } | { k: "anotar" } | { k: "rec"; equipo: Equipo | null };
const EQ0 = { kind: "", nombre: "", marca: "", modelo: "", anio: "", garantia: "", nota: "" };

export function Casa({ es, hoy, yo, c, tipos, equipos, recs, gars, hist, serv, arriba, act, uiDe }: { arriba?: Bloque[] /* dibujo nuevo: tus casas */; act?: { l: string; ic: string; on: () => void; aria?: string }; uiDe?: ReturnType<typeof useCuentaUi>; es: boolean; /* el día de la persona (hoy_de_persona), no el del navegador */ hoy: string; yo: Yo; c: MiCasa; tipos: TipoEquipo[]; equipos: Equipo[]; recs: RecCasa[]; gars: CitaCasa[]; hist: Pagina<CitaCasa>; serv: Pagina<Apunte> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es), OPC = E2("OPCIONAL", "OPTIONAL");
  const u = useRotulo(), limpio = useLimpio(), ahora = useAhora(), uiMia = useCuentaUi(), ui = uiDe ?? uiMia;
  const router = useRouter(), [ocupado, start] = useTransition();
  const [modo, setModo] = useState<Modo>(null), [err, setErr] = useState(""), [eq, setEq] = useState(EQ0), [an, setAn] = useState({ que: "", fecha: "", costo: "", nota: "", equipo: "" }), [rc, setRc] = useState({ que: "", fecha: "", cada: "" });
  const [masH, setMasH] = useState<CitaCasa[]>([]), [sigH, setSigH] = useState<string | null | undefined>(undefined), [masS, setMasS] = useState<Apunte[]>([]), [sigS, setSigS] = useState<string | null | undefined>(undefined);
  const citas = [...hist.filas, ...masH.filter((z) => !hist.filas.some((q) => q.numero === z.numero))], sH = sigH === undefined ? hist.sigue : sigH;
  const props = [...serv.filas, ...masS.filter((z) => !serv.filas.some((q) => q.id === z.id))], sS = sigS === undefined ? serv.sigue : sigS;
  const abrir = (m: Modo) => { setErr(""); setModo(m); if (!limpio) window.scrollTo(0, 0); };
  const nomEq = (e: Equipo) => e.nombre ?? nm(e.t);
  const CASI = E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.");
  /* Guardar con la misma forma: error arriba del formulario, o aviso y de vuelta a la casa. */
  const guardar = (f: () => Promise<{ ok: true } | { ok: false; msg: Bi }>, listo: string, fin?: () => void) => { if (ocupado) return; start(async () => { const r = await f().catch(() => null);
    if (!r?.ok) { setErr(r ? nm(r.msg) : E2("No se pudo guardar. Revisa tu conexión.", "Could not save. Check your connection.")); if (!limpio) window.scrollTo(0, 0); return; }
    fin?.(); setModo(null); ui.toast(listo); refrescar(router); }); };
  const toca = (f: () => Promise<{ ok: boolean }>, listo: string) => { if (ocupado) return; start(async () => { const r = await f().catch(() => null); ui.toast(r?.ok ? listo : CASI); refrescar(router); }); };

  const nuevoEq = () => { setEq(EQ0); abrir({ k: "equipo", id: null }); };
  const editaEq = (e: Equipo) => { setEq({ kind: e.kind, nombre: e.nombre ?? "", marca: e.marca ?? "", modelo: e.modelo ?? "", anio: e.anio ? String(e.anio) : "", garantia: e.garantia ?? "", nota: e.nota ?? "" }); abrir({ k: "equipo", id: e.id }); };
  const nuevoRec = (e: Equipo | null) => { setRc({ que: e?.tarea ? nm(e.tarea) : "", fecha: e?.cada ? enMeses(hoy, e.cada) : "", cada: e?.cada ? String(e.cada) : "" }); abrir({ k: "rec", equipo: e }); };
  const nuevoAn = () => { setAn({ que: "", fecha: hoy, costo: "", nota: "", equipo: "" }); abrir({ k: "anotar" }); };

  const filaRec = (r: RecCasa): Fila => ({ key: r.id, ic: r.tipo === "equipo" ? "wrench" : "bell", al: "flex-start", t: nm(r.titulo), tag: r.toca ? [E2("YA TOCA", "DUE NOW"), "action"] : r.aplazado ? [E2("APLAZADO", "SNOOZED"), "neutral"] : null,
    s: u((r.aplazado ? E2(`aplazado al ${fechaL(r.aplazado, true)}`, `snoozed to ${fechaL(r.aplazado, false)}`) : fechaL(r.fecha, es))), x: r.cada ? E2(`Cada ${r.cada} ${r.cada === 1 ? "mes" : "meses"}.`, `Every ${r.cada} ${r.cada === 1 ? "month" : "months"}.`) : undefined,
    acts: [[E2("Buscar quien lo haga", "Find someone"), r.toca ? "primary" : "secondary", () => start(async () => { const x = await recCasaBuscar(r.id).catch(() => null); if (x?.ok && x.href) router.push(x.href); else ui.toast(CASI); })],
      [E2("Ya lo hice", "Done"), "secondary", () => toca(() => recCasaHecho(r.id, r.ciclo), r.cada ? E2("Listo: empieza de nuevo desde hoy.", "Done: it starts again from today.") : E2("Listo.", "Done."))],
      ...(r.toca ? [[E2("En 2 semanas", "In 2 weeks"), "secondary", () => toca(() => recCasaAplazar(r.id, r.ciclo), E2("Te lo recordamos en 2 semanas.", "We will remind you in 2 weeks."))] as [string, string, () => void]] : []),
      [E2("No me avises", "Stop"), "secondary", () => ui.setHoja({ title: E2("¿No te avisamos de esto?", "Stop this reminder?"), sub: nm(r.titulo), yes: E2("No me avises", "Stop reminding me"), peligro: true, onYes: () => toca(() => recCasaApagar(r.id), E2("No te avisamos más de esto.", "We will not remind you about this anymore.")) })]] });
  const filaEq = (e: Equipo): Fila => ({ key: e.id, ic: "bolt", al: "flex-start", t: nomEq(e), s: u([e.nombre ? nm(e.t) : "", e.marca, e.modelo, e.anio].filter(Boolean).join(" · ")) || undefined,
    x: [e.garantia ? (e.garantiaViva ? E2(`Garantía de fábrica hasta el ${fechaL(e.garantia, true)}.`, `Manufacturer warranty until ${fechaL(e.garantia, false)}.`) : E2(`La garantía de fábrica venció el ${fechaL(e.garantia, true)}.`, `Manufacturer warranty ended ${fechaL(e.garantia, false)}.`)) : "", e.nota ?? ""].filter(Boolean).join(" ") || undefined,
    acts: [...(e.tarea && !e.recordatorio ? [[E2("Recordármelo", "Remind me"), "secondary", () => nuevoRec(e)] as [string, string, () => void]] : []), [E2("Editar", "Edit"), "secondary", () => editaEq(e)],
      [E2("Quitar", "Remove"), "secondary", () => ui.setHoja({ title: E2("¿Quitar este equipo?", "Remove this item?"), sub: E2(`${nomEq(e)}. También se apaga su recordatorio.`, `${nomEq(e)}. Its reminder turns off too.`), yes: E2("Quitar", "Remove"), peligro: true, onYes: () => toca(() => equipoQuitar(e.id), E2("Equipo quitado.", "Item removed.")) })]] });
  const filaCita = (x: CitaCasa): Fila => { const g = x.garantia; return { key: x.numero, date: caja(x.ymd, es), al: "flex-start", t: nm(x.svc) || E2("Servicio", "Service"), chev: true, on: () => router.push(`/cita/${x.numero}`),
    tag: x.st === "done" ? [E2("TERMINADO", "DONE"), "signal"] : [E2("CONFIRMADA", "CONFIRMED"), "neutral"], s: u(x.negocio), v: x.total > 0 ? precioCitaL(x.total, x, es) : undefined, vs: x.total > 0 ? x.numero : undefined,
    x: g ? (g.vigente ? E2(`Garantía hasta el ${fechaL(g.hasta, true)}.`, `Warranty until ${fechaL(g.hasta, false)}.`) : E2(`La garantía venció el ${fechaL(g.hasta, true)}.`, `Warranty ended ${fechaL(g.hasta, false)}.`)) : undefined }; };
  const mas = <T,>(sig: string | null, f: (s: string) => Promise<{ ok: true; filas: T[]; sigue: string | null } | { ok: false }>, pon: (filas: T[], sigue: string | null) => void): Bloque | false => !!sig && { type: "more", l: ocupado ? E2("Cargando…", "Loading…") : E2("Ver más", "Show more"),
    on: () => { if (!ocupado) start(async () => { const r = await f(sig).catch(() => null); if (r?.ok) pon(r.filas, r.sigue); else ui.toast(E2("No se pudo cargar. Recarga la página.", "Could not load. Reload the page.")); }); } };
  const pie = (l: string, on: () => void): Bloque => ({ type: "acts", btns: [[l, "primary", "check", on, ocupado], [E2("Volver", "Back"), "secondary", "chevronLeft", () => abrir(null)]], cols: "repeat(2,minmax(0,220px))" });
  const malo: Bloque | false = !!err && { type: "note", tone: "danger", ic: "warning", s: err, fallo: limpio };

  const fEquipo = (id: string | null): (Bloque | false)[] => [malo, { type: "form", fields: [
    { k: E2("¿QUÉ ES?", "WHAT IS IT?"), v: "", onV: () => undefined, chips: tipos.map((t) => ({ l: nm(t.t), on: eq.kind === t.key, onClick: () => { setEq({ ...eq, kind: t.key }); setErr(""); } })) },
    { k: E2("CÓMO LE DICES", "WHAT YOU CALL IT"), opt: eq.kind === "otro" ? undefined : OPC, v: eq.nombre, onV: (x) => setEq({ ...eq, nombre: x }), max: 60, ph: E2("Ej.: Aire del segundo piso", "E.g. Upstairs AC") },
    { k: E2("MARCA", "BRAND"), opt: OPC, v: eq.marca, onV: (x) => setEq({ ...eq, marca: x }), max: 40, ph: E2("Ej.: Rheem", "E.g. Rheem") },
    { k: E2("MODELO", "MODEL"), opt: OPC, v: eq.modelo, onV: (x) => setEq({ ...eq, modelo: x }), max: 40, ph: E2("Está en la etiqueta del equipo", "It is on the label") },
    { k: E2("AÑO", "YEAR"), opt: OPC, v: eq.anio, onV: (x) => setEq({ ...eq, anio: x.replace(/\D/g, "").slice(0, 4) }), im: "numeric", max: 4, ph: "2021" },
    { k: E2("GARANTÍA DE FÁBRICA HASTA", "MANUFACTURER WARRANTY UNTIL"), opt: OPC, v: eq.garantia, onV: (x) => setEq({ ...eq, garantia: x }), type: "date", max: 10 },
    { k: E2("NOTA", "NOTE"), opt: OPC, v: eq.nota, onV: (x) => setEq({ ...eq, nota: x }), ta: true, max: 300, ph: E2("Medida del filtro, dónde está la llave de paso…", "Filter size, where the shutoff valve is…") },
  ] }, pie(E2("Guardar equipo", "Save item"), () => guardar(() => equipoGuardar(c.id, id, { ...eq, anio: eq.anio ? Number(eq.anio) : null, garantia: eq.garantia || null }), E2("Equipo guardado.", "Item saved.")))];
  const fAnotar: (Bloque | false)[] = [malo, { type: "form", fields: [
    { k: E2("¿QUÉ SE HIZO?", "WHAT WAS DONE?"), v: an.que, onV: (x) => { setAn({ ...an, que: x }); setErr(""); }, max: 80, ph: E2("Ej.: Cambié el filtro del aire", "E.g. Changed the air filter") },
    { k: E2("FECHA", "DATE"), v: an.fecha, onV: (x) => setAn({ ...an, fecha: x }), type: "date", max: 10 },
    ...(equipos.length ? [{ k: E2("¿A CUÁL EQUIPO?", "WHICH ITEM?"), opt: OPC, v: "", onV: () => undefined, chips: equipos.map((e) => ({ l: nomEq(e), on: an.equipo === e.id, onClick: () => setAn({ ...an, equipo: an.equipo === e.id ? "" : e.id }) })) }] : []),
    { k: E2("CUÁNTO COSTÓ", "COST"), opt: OPC, v: an.costo, onV: (x) => setAn({ ...an, costo: tecleo(x) }), ph: E2("Ej.: 24.99", "E.g. 24.99"), max: 20, h: malEscrito(E2, an.costo, (t) => leerDinero(t, LIM_NUM.costoCasa)) },
    { k: E2("NOTA", "NOTE"), opt: OPC, v: an.nota, onV: (x) => setAn({ ...an, nota: x }), ta: true, max: 300, ph: E2("Quién lo hizo, dónde compraste la pieza…", "Who did it, where you bought the part…") },
  ] }, pie(E2("Guardar en el historial", "Save to history"), () => guardar(() => apunteGuardar(c.id, { que: an.que, fecha: an.fecha, costo: an.costo || null, nota: an.nota || null, equipo: an.equipo || null }),
    E2("Anotado en el historial.", "Added to the history."), () => { setMasS([]); setSigS(undefined); }))];
  const fRec = (e: Equipo | null): (Bloque | false)[] => [malo, ...(e ? [{ type: "note", tone: "info", ic: "wrench", t: rc.que, s: nomEq(e) } as Bloque] : []), { type: "form", fields: [
    ...(e ? [] : [{ k: E2("¿QUÉ TE RECORDAMOS?", "WHAT SHOULD WE REMIND YOU?"), v: rc.que, onV: (x: string) => { setRc({ ...rc, que: x }); setErr(""); }, max: 80, ph: E2("Ej.: Sellar la entrada antes del invierno", "E.g. Seal the driveway before winter") }]),
    { k: E2("FECHA", "DATE"), v: rc.fecha, onV: (x) => { setRc({ ...rc, fecha: x }); setErr(""); }, type: "date", max: 10 },
    { k: E2("REPETIR CADA (MESES)", "REPEAT EVERY (MONTHS)"), opt: OPC, v: rc.cada, onV: (x) => setRc({ ...rc, cada: x.replace(/\D/g, "").slice(0, 3) }), im: "numeric", ph: "12", max: 3,
      h: e ? E2("Es lo que se suele hacer. Si tu manual dice otra cosa, cámbialo; vacío, te avisamos una sola vez.", "This is the usual interval. If your manual says otherwise, change it; left empty, we remind you once.") : undefined },
  ] }, { type: "note", tone: "info", ic: "bell", s: E2("Te avisamos por la app a la hora de tu ciudad. Puedes apagarlos en Mi cuenta › Avisos.", "We notify you in the app at your city's time. You can turn them off in My account › Notifications.") },
  pie(E2("Crear recordatorio", "Create reminder"), () => guardar(() => recCasaCrear(c.id, { que: rc.que, fecha: rc.fecha, cada: rc.cada ? Number(rc.cada) : null, equipo: e?.id ?? null }), E2("Recordatorio creado.", "Reminder created.")))];

  const ver: (Bloque | false)[] = [
    { type: "sec", t: E2("Lo que toca", "What is due"), s: E2("Tú decides qué te recordamos", "You choose what we remind you about"), a: E2("Nuevo", "New"), onA: () => nuevoRec(null) },
    recs.length ? { type: "rows", rows: recs.map(filaRec) } : { type: "note", tone: "info", ic: "bell", s: E2("Agrega un equipo y te decimos qué se le suele hacer y cada cuánto. O crea tu propio recordatorio.", "Add an item and we tell you what it usually needs and how often. Or create your own reminder.") },
    { type: "sec", t: E2("Equipos", "Equipment"), s: E2("Calefacción, calentador, electrodomésticos", "Heating, water heater, appliances"), a: E2("Agregar", "Add"), onA: nuevoEq },
    equipos.length ? { type: "rows", rows: equipos.map(filaEq) } : { type: "empty", ic: "bolt", t: E2("Sin equipos", "No equipment"), s: E2("Guarda la marca y el modelo una vez: los tienes a mano cuando algo falle.", "Save the brand and model once: you have them at hand when something breaks."), cta: E2("Agregar equipo", "Add item"), onCta: nuevoEq },
    gars.length > 0 && { type: "sec", t: E2("Garantías vigentes", "Active warranties"), s: E2("La garantía que daba el negocio cuando lo pediste", "The warranty the business gave when you booked") },
    gars.length > 0 && { type: "rows", rows: gars.map((x): Fila => ({ key: x.numero, ic: "shield", ibg: "rgba(0,229,196,.12)", ifg: "var(--tl-open-text)", al: "flex-start", t: nm(x.svc) || E2("Servicio", "Service"), chev: true, on: () => router.push(`/cita/${x.numero}/ayuda`), // HGR-4 · cada garantía viva lleva a su reclamo
      s: u(`${x.negocio} · ${E2(`hasta el ${fechaL(x.garantia!.hasta, true)}`, `until ${fechaL(x.garantia!.hasta, false)}`)}`), x: [nm(mesesTexto(x.garantia!.meses)) + ".", nm(garantiaDetalle(x.garantia!))].filter(Boolean).join(" ") })) },
    { type: "sec", t: E2("Historial", "History"), s: E2("Los trabajos de esta casa en To’Latino", "This home’s jobs on To’Latino") },
    citas.length ? { type: "rows", rows: citas.map(filaCita) } : { type: "empty", ic: "calendar", t: E2("Sin trabajos todavía", "No jobs yet"), s: E2("Cada servicio que pidas para esta casa queda aquí, con su recibo y su garantía.", "Every service you book for this home shows up here, with its receipt and warranty.") },
    mas<CitaCasa>(sH, (s) => histMas(c.id, s), (l, s) => { setMasH([...masH, ...l]); setSigH(s); }),
    { type: "sec", t: E2("Lo hice yo", "I did it myself"), s: E2("Lo que le haces tú o alguien de fuera", "What you or someone else does"), a: E2("Anotar", "Add"), onA: nuevoAn },
    props.length ? { type: "rows", rows: props.map((s): Fila => ({ key: s.id, ic: "check", ibg: "rgba(0,229,196,.12)", ifg: "var(--tl-open-text)", al: "flex-start", t: s.que, v: s.costo ? usd(s.costo) : undefined,
      s: u([fechaL(s.ymd, es), equipos.find((e) => e.id === s.equipo) ? nomEq(equipos.find((e) => e.id === s.equipo)!) : ""].filter(Boolean).join(" · ")), x: s.nota ?? undefined,
      acts: [[E2("Quitar", "Remove"), "secondary", () => ui.setHoja({ title: E2("¿Quitar lo que anotaste?", "Remove this entry?"), sub: s.que, yes: E2("Quitar", "Remove"), peligro: true, onYes: () => { setMasS((x) => x.filter((z) => z.id !== s.id)); toca(() => apunteQuitar(s.id), E2("Quitado del historial.", "Removed from the history.")); } })]] })) }
      : { type: "note", tone: "info", ic: "edit", s: E2("Anota lo que arreglaste tú o lo que te hicieron fuera de To’Latino: queda en el historial de esta casa.", "Log what you fixed yourself or work done outside To’Latino: it stays in this home’s history.") },
    mas<Apunte>(sS, (s) => apuntesMas(c.id, s), (l, s) => { setMasS([...masS, ...l]); setSigS(s); }),
  ];
  const blocks = modo?.k === "equipo" ? fEquipo(modo.id) : modo?.k === "anotar" ? fAnotar : modo?.k === "rec" ? fRec(modo.equipo) : ver;
  if (limpio) {
    /* 31 dic (MJ) · El dibujo: tu casa, lo que toca, sus equipos y el historial juntos; lo de llenar, en hojas. */
    const opc = (l: [string, string, () => void][], t = E2("Opciones", "Options")) => ui.setHoja({ title: t, yes: "", onYes: () => undefined, opciones: l }), dl = (ymd: string) => diaL(ymd, yo.tz, es, ahora), dia = (ymd: string) => diaL(ymd, yo.tz, es, ahora, true), por = <T extends { key?: string }>(L: T[], k: string) => L.find((x) => x.key === k)!;
    const FR = recs.map(filaRec), FE = equipos.map(filaEq), IC: Record<string, string> = { [E2("Buscar quien lo haga", "Find someone")]: "search", [E2("Ya lo hice", "Done")]: "check", [E2("En 2 semanas", "In 2 weeks")]: "clock", [E2("No me avises", "Stop")]: "close", [E2("Recordármelo", "Remind me")]: "bell", [E2("Editar", "Edit")]: "edit", [E2("Quitar", "Remove")]: "close" };
    const aOpc = (a: Fila["acts"]) => (a ?? []).map(([l, , on]): [string, string, () => void] => [IC[l] ?? "check", l === E2("En 2 semanas", "In 2 weeks") ? E2("Recordármelo en 2 semanas", "Remind me in 2 weeks") : l === E2("No me avises", "Stop") ? E2("No me avises más de esto", "Stop reminding me about this") : l, on]);
    const L: (Bloque | false)[] = [...(arriba ?? []),
      { type: "sec", t: E2("Lo que toca", "What is due"), a: E2("Nuevo", "New"), onA: () => nuevoRec(null) },
      recs.length ? { type: "rows", rows: recs.map((r): Fila => { const a = por(FR, r.id).acts!; return { key: r.id, ic: "clock", t: nm(r.titulo), tag: r.toca ? [E2("Ya toca", "Due now"), "pro"] : null, lin: [r.toca && r.cada ? E2(`Cada ${r.cada} ${r.cada === 1 ? "mes" : "meses"}`, `Every ${r.cada} ${r.cada === 1 ? "month" : "months"}`) : dl(r.aplazado ?? r.fecha)],
        ...(r.toca ? { acts: [[a[0]![0], "negro", a[0]![2]], a[1]!, [E2("Más", "More"), "secondary", () => opc(aOpc(a.slice(2)))]] as [string, string, () => void][] } : { chev: true, on: () => opc(aOpc(a)) }) }; }) } : { type: "note", s: E2("Todo al día.", "All up to date.") },
      { type: "sec", t: E2("Equipos", "Equipment"), a: E2("Agregar", "Add"), onA: nuevoEq },
      equipos.length ? { type: "rows", rows: equipos.map((e): Fila => ({ key: e.id, ic: "bolt", forma: "cir", t: nomEq(e), lin: [`${[e.nombre ? nm(e.t) : "", e.marca, e.modelo, e.anio].filter(Boolean).join(" ")}${e.marca || e.modelo || e.nombre || e.anio ? ". " : ""}${e.garantia ? (e.garantiaViva ? E2(`Garantía hasta el ${dia(e.garantia)}`, `Warranty until ${dia(e.garantia)}`) : E2(`La garantía venció el ${dia(e.garantia)}`, `Warranty ended ${dia(e.garantia)}`)) : E2("Sin garantía anotada", "No warranty logged")}`, e.nota], chev: true, on: () => opc(aOpc(por(FE, e.id).acts), nomEq(e)) })) } : { type: "note", s: E2("Todavía no hay equipos.", "No equipment yet.") },
      { type: "sec", t: E2("Historial", "History"), a: E2("Lo hice yo", "I did it myself"), onA: nuevoAn },
      citas.length || props.length ? { type: "rows", rows: [...props.map((x): Fila => ({ key: x.id, ic: "check", forma: "cir", t: x.que, lin: [`${dl(x.ymd)}, ${E2("lo hiciste tú", "you did it")}${x.costo ? `. ${usd(x.costo)}` : ""}`, x.nota], chev: true,
          on: () => opc([["close", E2("Quitar del historial", "Remove from history"), () => { setMasS((z) => z.filter((q) => q.id !== x.id)); toca(() => apunteQuitar(x.id), E2("Quitado del historial", "Removed from the history")); }]]) })),
        ...citas.map((x): Fila => { const g = x.garantia; return { key: x.numero, ic: "wrench", forma: "cir", t: nm(x.svc) || E2("Servicio", "Service"), chev: true, on: () => router.push(`/cita/${x.numero}`), lin: [`${x.negocio}, ${dia(x.ymd)}${x.total > 0 ? `. ${precioCitaL(x.total, x, es)}` : ""}`, g ? (g.vigente ? E2(`Garantía hasta el ${dia(g.hasta)}`, `Warranty until ${dia(g.hasta)}`) : E2(`La garantía venció el ${dia(g.hasta)}`, `Warranty ended ${dia(g.hasta)}`)) : null] }; })] } : { type: "note", s: E2("Todavía no hay nada anotado.", "Nothing logged yet.") },
      ...ver.filter((b) => b && b.type === "more"),
      gars.length > 0 && { type: "sec", t: E2("Usar una garantía", "Use a warranty") },
      gars.length > 0 && { type: "rows", rows: gars.map((x): Fila => ({ key: x.numero, ic: "shield", forma: "cir", t: nm(x.svc) || E2("Servicio", "Service"), lin: [`${x.negocio}, ${E2(`hasta el ${dia(x.garantia!.hasta)}`, `until ${dia(x.garantia!.hasta)}`)}`, nm(garantiaDetalle(x.garantia!))], chev: true, on: () => router.push(`/cita/${x.numero}/ayuda`) })) },
    ];
    const tm = modo?.k === "equipo" ? (modo.id ? E2("Editar equipo", "Edit item") : E2("Agregar equipo", "Add item")) : modo?.k === "anotar" ? E2("Lo hice yo", "I did it myself") : E2("¿Qué te recordamos?", "What should we remind you?");
    return (<>
      <Marco es={es} code="USR-CASAS" back={arriba ? "/cuenta" : "/cuenta/casas"} t={arriba ? E2("Mi casa", "My home") : c.dir} s="" act={act} yo={yo} ui={ui} blocks={L} />
      {modo ? <HojaForma es={es} t={tm} cerrar={() => abrir(null)} bloques={blocks} /> : null}
    </>);
  }
  return <Marco es={es} code="USR-CASAS" back="/cuenta/casas" t={c.dir} yo={yo} ui={ui} blocks={blocks}
    s={modo?.k === "equipo" ? (modo.id ? E2("EDITAR EQUIPO", "EDIT ITEM") : E2("AGREGAR EQUIPO", "ADD ITEM")) : modo?.k === "anotar" ? E2("LO HICE YO", "I DID IT MYSELF") : modo?.k === "rec" ? E2("NUEVO RECORDATORIO", "NEW REMINDER") : metaCasa(c, es)} />;
}
