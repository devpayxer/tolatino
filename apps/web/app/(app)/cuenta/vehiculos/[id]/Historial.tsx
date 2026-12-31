"use client";
/* USR-VEHICULO · El historial de un vehículo (mandato D de Auto, D-2). Comparado (regla 4): Openbay y YourMechanic (el historial se llena solo con
   cada servicio y cada uno abre su recibo), Carfax Car Care («Lo hice yo» con fecha, millaje y nota; los retiros abiertos por modelo y año con qué
   hacer) y Tekmetric / Shopmonkey (lo que el taller recomendó y no se aprobó queda en el carro como «Recomendado pendiente»). Compuesto con los
   bloques de Mi cuenta (Marco) y la hoja de «Tu vehículo» (HojaVeh). D-4 · Recordatorios (Carfax Car Care: lo que llegue primero, tiempo o millas, «Ya lo hice» reinicia; Tekmetric: lo
   rechazado vuelve como recordatorio): cada uno con Ya lo hice (pide el millaje, opcional), Recordar en 2 semanas, No me avises y Reservar; «Nuevo
   recordatorio» y «Recordármelo» en lo recomendado pendiente. */
import { precioCitaL } from "@/lib/oficios-texto";
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import type { CitaVeh, Pagina, ServicioPropio, SolVeh, Vehiculo } from "@/lib/vehiculos";
import type { Recordatorio } from "@/lib/recordatorios-veh";
import type { Retiro } from "@/lib/retiros";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useAhora } from "@/lib/ahora";
import { HojaForma } from "../../limpio/HojaForma";
import { usd, enteroDe, leerEntero, malEscrito, primerMal, tecleo } from "@/lib/dinero-comun";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../../Marco";
import { cajaFecha, diaL } from "../../fechas";
import { HojaVeh, vehName } from "../../../n/[id]/Oficios";
import { metaVeh } from "../Vehiculos";
import { histMas, recApagar, recAplazar, recCrear, recHecho, recRecordarmelo, recReservar, servAgregar, servMas, servQuitar, vehMillaje } from "../acciones";
import { hoyEn } from "@/lib/fecha-local";
import { useLimpio, useRotulo } from "../../limpio/Interruptor";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;
const caja = (ymd: string, es: boolean) => cajaFecha(`${ymd}T12:00:00Z`, "UTC", es);
const fechaL = (ymd: string, es: boolean) => { const c = caja(ymd, es); return es ? `${c.dd} ${c.mo} ${ymd.slice(0, 4)}` : `${c.mo} ${c.dd}, ${ymd.slice(0, 4)}`; };
const EN_TALLER = ["in", "est", "work", "xtra", "ready"];

export function Historial({ es, yo, v, hist, serv, sols, retiros, cruza, recs, arriba = [], act, uiDe, mas = [] }: { arriba?: Bloque[] /* dibujo nuevo: la rejilla de tus vehículos */; act?: { l: string; ic: string; on: () => void; aria?: string }; uiDe?: ReturnType<typeof useCuentaUi>; mas?: [string, string, () => void][]; es: boolean; yo: Yo; v: Vehiculo; hist: Pagina<CitaVeh>; serv: Pagina<ServicioPropio>; sols: SolVeh[]; retiros: Retiro[]; cruza: boolean; recs: Recordatorio[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const u = useRotulo(), limpio = useLimpio(), ahora = useAhora(), uiMia = useCuentaUi(), ui = uiDe ?? uiMia;
  const router = useRouter(), [ocupado, start] = useTransition();
  const [masH, setMasH] = useState<CitaVeh[]>([]), [sigH, setSigH] = useState<string | null | undefined>(undefined);
  const [masS, setMasS] = useState<ServicioPropio[]>([]), [sigS, setSigS] = useState<string | null | undefined>(undefined);
  const [anotar, setAnotar] = useState(false), [f, setF] = useState({ fecha: hoyEn(yo.tz), mi: "", que: "", nota: "" }), [err, setErr] = useState<string | null>(null);
  const [hojaMi, setHojaMi] = useState(false), [mi, setMi] = useState("");
  const [nuevo, setNuevo] = useState(false), [fr, setFr] = useState({ que: "", fecha: "", mi: "", cada: "" }), [hecho, setHecho] = useState<Recordatorio | null>(null);
  const citas = [...hist.filas, ...masH.filter((z) => !hist.filas.some((q) => q.numero === z.numero))], sH = sigH === undefined ? hist.sigue : sigH;
  const props = [...serv.filas, ...masS.filter((z) => !serv.filas.some((q) => q.id === z.id))], sS = sigS === undefined ? serv.sigue : sigS;
  const mil = (n: number | null) => (n != null ? `${n.toLocaleString("en-US")} mi` : "");
  const URG: Record<string, [string, string]> = { now: [E2("NECESARIO AHORA", "NEEDED NOW"), "danger"], soon: [E2("PRONTO", "SOON"), "action"], later: [E2("PUEDE ESPERAR", "CAN WAIT"), "neutral"] };

  const guardarServ = () => start(async () => {
    const malN = primerMal([f.mi, leerEntero]); if (malN) { setErr(E2(malN.es, malN.en)); return; }
    const r = await servAgregar(v.id, { fecha: f.fecha, millas: f.mi.trim() ? enteroDe(f.mi) : null, que: f.que, nota: f.nota || null }).catch(() => null);
    if (!r?.ok) { setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar. Revisa tu conexión.", "Could not save. Check your connection.")); return; }
    setAnotar(false); setF({ fecha: hoyEn(yo.tz), mi: "", que: "", nota: "" }); setMasS([]); setSigS(undefined); ui.toast(E2("Anotado en el historial.", "Added to the history.")); refrescar(router);
  });
  const quitarServ = (s: ServicioPropio) => ui.setHoja({ title: E2("¿Quitar lo que anotaste?", "Remove this entry?"), sub: s.que, yes: E2("Quitar", "Remove"), peligro: true,
    onYes: () => start(async () => { const r = await servQuitar(s.id).catch(() => null); if (r?.ok) { setMasS((x) => x.filter((z) => z.id !== s.id)); ui.toast(E2("Quitado del historial.", "Removed from the history.")); refrescar(router); } else ui.toast(r ? E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.") : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); }) });
  const guardarMi = () => { if (!leerEntero(mi).ok || ocupado) return; start(async () => { const r = await vehMillaje(v.id, enteroDe(mi)).catch(() => null);
    if (r?.ok) { setHojaMi(false); ui.toast(E2("Millaje al día.", "Mileage updated.")); refrescar(router); } else ui.toast(E2("Revisa el millaje.", "Check the mileage.")); }); };

  const filaCita = (c: CitaVeh): Fila => {
    const g = c.garantia, enT = c.st === "ok" && EN_TALLER.includes(c.paso ?? "");
    const x = [c.aprobado.length ? E2(`Aprobado: ${c.aprobado.map((l) => nm(l.t)).join(", ")}.`, `Approved: ${c.aprobado.map((l) => nm(l.t)).join(", ")}.`) : "",
      g ? (g.vigente ? E2(`Garantía de ${g.m} meses${g.mi ? ` o ${g.mi.toLocaleString("en-US")} mi` : ""}: vigente hasta el ${fechaL(g.hasta, true)}.`, `${g.m}-month${g.mi ? ` or ${g.mi.toLocaleString("en-US")} mi` : ""} warranty: valid until ${fechaL(g.hasta, false)}.`)
        : E2(`Garantía de ${g.m} meses: venció el ${fechaL(g.hasta, true)}.`, `${g.m}-month warranty: ended ${fechaL(g.hasta, false)}.`)) : ""].filter(Boolean).join(" ");
    return { key: c.numero, date: caja(c.ymd, es), al: "flex-start", t: nm(c.svc) || E2("Servicio", "Service"), chev: true, on: () => router.push(`/cita/${c.numero}`),
      tag: c.st === "done" ? [E2("ENTREGADO", "DONE"), "signal"] : enT ? [E2("EN EL TALLER", "AT THE SHOP"), "action"] : [E2("CONFIRMADA", "CONFIRMED"), "neutral"],
      s: u([c.negocio, c.millas != null ? E2(`entró con ${mil(c.millas)}`, `in at ${mil(c.millas)}`) : ""].filter(Boolean).join(" · ")),
      v: c.total > 0 ? precioCitaL(c.total, c, es) : undefined, vs: c.total > 0 ? c.numero : undefined, x: x || undefined };
  };
  const pend = citas.flatMap((c) => c.pendiente.map((l, i) => ({ c, l, i })));
  /* D-4 · Recordatorios. */
  // Desde el aviso de la campana: «Ya lo hice» llega con ?rec=<id>&c=<ciclo>&hecho=1 y abre la hoja del millaje de ESE recordatorio (si sigue en ese ciclo).
  useEffect(() => { const q = new URLSearchParams(window.location.search), r = recs.find((z) => z.id === q.get("rec") && String(z.ciclo) === q.get("c"));
    if (r && q.get("hecho") === "1") { setMi(""); setHecho(r); } }, [recs]);
  const recYa = (r: Recordatorio) => { setMi(""); setHecho(r); };
  const guardarHecho = () => { if (!hecho || ocupado || primerMal([mi, leerEntero])) return; const r0 = hecho; start(async () => { const r = await recHecho(r0.id, r0.ciclo, mi.trim() ? enteroDe(mi) : null).catch(() => null);
    if (!r) { ui.toast(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); return; }
    setHecho(null); ui.toast(r?.ok ? E2("Listo: empieza de nuevo desde hoy.", "Done: it starts again from today.") : E2("Ya estaba al día.", "It was already up to date.")); refrescar(router); }); };
  const recOtra = (r: Recordatorio) => start(async () => { const x = await recAplazar(r.id, r.ciclo).catch(() => null); ui.toast(x?.ok ? E2("Te lo recordamos en 2 semanas.", "We will remind you in 2 weeks.") : E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.")); refrescar(router); });
  const recNo = (r: Recordatorio) => ui.setHoja({ title: E2("¿No te avisamos de esto?", "Stop this reminder?"), sub: nm(r.titulo), yes: E2("No me avises", "Stop reminding me"), peligro: true,
    onYes: () => start(async () => { const x = await recApagar(r.id).catch(() => null); if (x?.ok) { ui.toast(E2("No te avisamos más de esto.", "We will not remind you about this anymore.")); refrescar(router); } else ui.toast(x ? E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.") : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); }) });
  const recRes = (r: Recordatorio) => start(async () => { const x = await recReservar(r.id).catch(() => null); if (x?.ok && x.href) router.push(x.href); else ui.toast(E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.")); });
  const crearRec = () => start(async () => {
    const malN = primerMal([fr.mi, leerEntero], [fr.cada, leerEntero]); if (malN) { setErr(E2(malN.es, malN.en)); return; }
    const r = await recCrear(v.id, { que: fr.que, fecha: fr.fecha || null, millas: fr.mi.trim() ? enteroDe(fr.mi) : null, cadaMeses: fr.cada.trim() ? enteroDe(fr.cada) : null }).catch(() => null);
    if (!r?.ok) { setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar. Revisa tu conexión.", "Could not save. Check your connection.")); return; }
    setNuevo(false); setFr({ que: "", fecha: "", mi: "", cada: "" }); ui.toast(E2("Recordatorio creado.", "Reminder created.")); refrescar(router);
  });
  const cuando = (r: Recordatorio) => [r.aplazado ? E2(`aplazado al ${fechaL(r.aplazado, true)}`, `snoozed to ${fechaL(r.aplazado, false)}`) : r.fecha ? E2(`el ${fechaL(r.fecha, true)}`, `on ${fechaL(r.fecha, false)}`) : "",
    r.millas != null ? (r.aplazado || r.fecha ? E2(`o a las ${mil(r.millas)}`, `or at ${mil(r.millas)}`) : E2(`a las ${mil(r.millas)}`, `at ${mil(r.millas)}`)) : ""].filter(Boolean).join(" ");
  const filaRec = (r: Recordatorio): Fila => ({ key: r.id, ic: r.tipo === "recomendado" ? "wrench" : r.tipo === "propio" ? "bell" : "car", al: "flex-start", t: nm(r.titulo),
    tag: r.toca ? [E2("YA TOCA", "DUE NOW"), "action"] : r.aplazado ? [E2("APLAZADO", "SNOOZED"), "neutral"] : null,
    s: u([cuando(r), r.negocio ?? ""].filter(Boolean).join(" · ")),
    x: r.cadaMeses || r.cadaMillas ? E2(`Cada ${[r.cadaMeses ? `${r.cadaMeses} ${r.cadaMeses === 1 ? "mes" : "meses"}` : "", r.cadaMillas ? `${r.cadaMillas.toLocaleString("en-US")} mi` : ""].filter(Boolean).join(" o ")}${r.cadaMeses && r.cadaMillas ? ": lo que llegue primero" : ""}.`,
      `Every ${[r.cadaMeses ? `${r.cadaMeses} ${r.cadaMeses === 1 ? "month" : "months"}` : "", r.cadaMillas ? `${r.cadaMillas.toLocaleString("en-US")} mi` : ""].filter(Boolean).join(" or ")}${r.cadaMeses && r.cadaMillas ? ": whichever comes first" : ""}.`) : undefined,
    acts: [[E2("Reservar", "Book"), "primary", () => recRes(r)], [E2("Ya lo hice", "Done"), "secondary", () => recYa(r)], ...(r.toca ? [[E2("En 2 semanas", "In 2 weeks"), "secondary", () => recOtra(r)] as [string, string, () => void]] : []), [E2("No me avises", "Stop"), "secondary", () => recNo(r)]] });

  const fNuevo: (Bloque | false)[] = [
    !!err && { type: "note", tone: "danger", ic: "warning", s: err, fallo: true },
    { type: "form", fields: [
      { k: E2("¿QUÉ TE RECORDAMOS?", "WHAT SHOULD WE REMIND YOU?"), v: fr.que, onV: (x) => { setFr({ ...fr, que: x }); setErr(null); }, max: 80, ph: E2("Ej.: Cambiar las plumas del limpiaparabrisas", "E.g. Replace the wiper blades") },
      { k: E2("FECHA", "DATE"), opt: E2("LO QUE LLEGUE PRIMERO", "WHICHEVER COMES FIRST"), v: fr.fecha, onV: (x) => { setFr({ ...fr, fecha: x }); setErr(null); }, type: "date", max: 10 },
      { k: E2("A LAS MILLAS", "AT MILEAGE"), opt: E2("OPCIONAL", "OPTIONAL"), v: fr.mi, onV: (x) => { setFr({ ...fr, mi: tecleo(x) }); setErr(null); }, im: "numeric", ph: v.mileage != null ? String(v.mileage + 3000) : E2("Ej.: 90000", "E.g. 90000"), max: 9 },
      { k: E2("REPETIR CADA (MESES)", "REPEAT EVERY (MONTHS)"), opt: E2("OPCIONAL", "OPTIONAL"), v: fr.cada, onV: (x) => setFr({ ...fr, cada: tecleo(x) }), im: "numeric", ph: "6", max: 2 },
    ] },
    { type: "note", tone: "info", ic: "bell", s: E2("Te avisamos por la app a la hora de tu ciudad. Puedes apagarlos en Mi cuenta › Avisos.", "We notify you in the app at your city's time. You can turn them off in My account › Notifications.") },
    { type: "acts", btns: [[E2("Crear recordatorio", "Create reminder"), "primary", "check", crearRec, ocupado], [E2("Volver", "Back"), "secondary", "chevronLeft", () => { setNuevo(false); setErr(null); }]], cols: "repeat(2,minmax(0,220px))" },
  ], fAnotar: (Bloque | false)[] = [
    !!err && { type: "note", tone: "danger", ic: "warning", s: err, fallo: true },
    { type: "form", fields: [
      { k: E2("¿QUÉ LE HICISTE?", "WHAT DID YOU DO?"), v: f.que, onV: (x) => { setF({ ...f, que: x }); setErr(null); }, max: 80, ph: E2("Ej.: Cambio de aceite y filtro", "E.g. Oil and filter change") },
      { k: E2("FECHA", "DATE"), v: f.fecha, onV: (x) => { setF({ ...f, fecha: x }); setErr(null); }, type: "date", max: 10 },
      { k: E2("MILLAJE", "MILEAGE"), opt: E2("OPCIONAL", "OPTIONAL"), v: f.mi, onV: (x) => setF({ ...f, mi: tecleo(x) }), im: "numeric", ph: v.mileage != null ? String(v.mileage) : E2("Ej.: 84200", "E.g. 84200"), max: 9 },
      { k: E2("NOTA", "NOTE"), opt: E2("OPCIONAL", "OPTIONAL"), v: f.nota, onV: (x) => setF({ ...f, nota: x }), ta: true, max: 300, ph: E2("Marca del aceite, dónde compraste la pieza…", "Oil brand, where you bought the part…") },
    ] },
    { type: "acts", btns: [[E2("Guardar en el historial", "Save to history"), "primary", "check", guardarServ, ocupado], [E2("Volver", "Back"), "secondary", "chevronLeft", () => { setAnotar(false); setErr(null); }]], cols: "repeat(2,minmax(0,220px))" },
  ], ver: (Bloque | false)[] = [
    { type: "kv", rows: [
      { k: E2("TIPO", "TYPE"), v: metaVeh(v, es).split(" · ")[0] ?? "" },
      { k: E2("MILLAJE", "MILEAGE"), v: v.mileage != null ? mil(v.mileage) : E2("Sin anotar", "Not set"), l: E2("Actualizar", "Update"), on: () => { setMi(""); setHojaMi(true); } },
      ...(v.tire ? [{ k: E2("GOMAS", "TIRES"), v: v.tire }] : []),
      ...(v.placa || v.vin ? [{ k: E2("PLACA · VIN", "PLATE · VIN"), v: metaVeh(v, es).split(" · ").filter((z) => /^(PLACA|PLATE|VIN) /.test(z)).join(" · ") }] : []),
    ] },
    cruza && retiros.length > 0 && { type: "sec", t: E2("Retiros para tu modelo y año", "Recalls for your model and year"), s: E2(`${retiros.length} del fabricante (NHTSA)`, `${retiros.length} from the manufacturer (NHTSA)`) },
    ...(cruza ? retiros.map((r): Bloque => ({ type: "note", tone: r.noManejar ? "danger" : "warn", ic: "warning", t: `${r.noManejar ? E2("No lo manejes · ", "Do not drive · ") : ""}${r.componente ?? r.campana}`,
      s: `${r.resumen ?? ""}${r.arreglo ? ` ${E2("Qué hacer:", "What to do:")} ${r.arreglo}` : ""} ${E2(`Campaña ${r.campana}.`, `Campaign ${r.campana}.`)}`.trim() })) : []),
    { type: "note", tone: "info", ic: "info", s: E2("Los retiros públicos de NHTSA van por modelo y año, no por tu carro, y su texto oficial está en inglés. Confirma con tu VIN en nhtsa.gov/recalls o con el concesionario: el arreglo de un retiro es gratis.",
      "NHTSA public recalls are listed by model and year, not by your car. Check with your VIN at nhtsa.gov/recalls or with the dealer: a recall repair is free.") },
    { type: "sec", t: E2("Recordatorios", "Reminders"), s: E2("Lo que llegue primero: la fecha o las millas", "Whichever comes first: the date or the miles"), a: E2("Nuevo", "New"), onA: () => { setErr(null); setNuevo(true); } },
    recs.length ? { type: "rows", rows: recs.map(filaRec) } : { type: "note", tone: "info", ic: "bell", s: E2("Cuando un taller te entregue el carro tras un cambio de aceite, una rotación o la inspección, el siguiente queda aquí solo. También puedes crear el tuyo.",
      "When a shop hands back your car after an oil change, a rotation or the inspection, the next one shows up here on its own. You can also create your own.") },
    { type: "sec", t: E2("Historial", "History"), s: E2("Las citas de este vehículo en To’Latino", "This vehicle’s bookings on To’Latino") },
    citas.length ? { type: "rows", rows: citas.map(filaCita) } : { type: "empty", ic: "calendar", t: E2("Sin citas todavía", "No bookings yet"), s: E2("Cada cita que reserves con este vehículo queda aquí, con su recibo y su garantía.", "Every booking with this vehicle shows up here, with its receipt and warranty.") },
    !!sH && { type: "more", l: ocupado ? E2("Cargando…", "Loading…") : E2("Ver más citas", "Show more bookings"), on: () => { if (!ocupado && sH) start(async () => { const r = await histMas(v.id, sH).catch(() => null); if (r?.ok) { setMasH([...masH, ...r.filas]); setSigH(r.sigue); } else ui.toast(E2("No se pudo cargar. Recarga la página.", "Could not load. Reload the page.")); }); } },
    pend.length > 0 && { type: "sec", t: E2("Recomendado pendiente", "Recommended, pending"), s: E2("El taller lo recomendó y no lo aprobaste", "The shop recommended it and you did not approve it") },
    pend.length > 0 && { type: "rows", rows: pend.map(({ c, l, i }): Fila => ({ key: `${c.numero}-${i}`, ic: "wrench", ibg: "rgba(255,176,32,.14)", ifg: "var(--tl-pro-ink)", t: nm(l.t), tag: URG[l.urg] ?? null,
      s: u(`${c.negocio} · ${fechaL(c.ymd, es)}`), chev: true, on: () => router.push(`/cita/${c.numero}`),
      acts: [[E2("Recordármelo", "Remind me"), "secondary", () => start(async () => { const r = await recRecordarmelo(l.id).catch(() => null); ui.toast(r?.ok ? E2("Queda en tus recordatorios.", "Added to your reminders.") : E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.")); refrescar(router); })]] })) },
    { type: "sec", t: E2("Lo hice yo", "I did it myself"), s: E2("Lo que le haces tú o en otro lugar", "What you do yourself or elsewhere"), a: E2("Anotar", "Add"), onA: () => { setErr(null); setAnotar(true); } },
    props.length ? { type: "rows", rows: props.map((s): Fila => ({ key: s.id, ic: "check", ibg: "rgba(0,229,196,.12)", ifg: "var(--tl-open-text)", al: "flex-start", t: s.que,
      s: u([fechaL(s.ymd, es), mil(s.millas)].filter(Boolean).join(" · ")), x: s.nota ?? undefined, acts: [[E2("Quitar", "Remove"), "secondary", () => quitarServ(s)]] })) }
      : { type: "note", tone: "info", ic: "edit", s: E2("Anota el aceite que cambiaste tú o lo que te hicieron fuera de To’Latino: queda en el historial de este vehículo.", "Log the oil you changed yourself or work done outside To’Latino: it stays in this vehicle’s history.") },
    !!sS && { type: "more", l: ocupado ? E2("Cargando…", "Loading…") : E2("Ver más", "Show more"), on: () => { if (!ocupado && sS) start(async () => { const r = await servMas(v.id, sS).catch(() => null); if (r?.ok) { setMasS([...masS, ...r.filas]); setSigS(r.sigue); } else ui.toast(E2("No se pudo cargar. Recarga la página.", "Could not load. Reload the page.")); }); } },
    sols.length > 0 && { type: "sec", t: E2("Lo que pediste", "Your requests"), s: E2("Pre-estimados, cotizaciones y piezas de este vehículo", "Pre-estimates, quotes and parts for this vehicle"), a: E2("Ver todas", "See all"), onA: () => router.push("/cuenta/cotizaciones") },
    sols.length > 0 && { type: "rows", rows: sols.map((s): Fila => ({ key: s.numero, ic: "dollar", t: nm(s.que) || s.numero, s: u(`${s.numero} · ${fechaL(s.ymd, es)}`), chev: true, on: () => router.push(`/pre/${s.numero}`) })) },
    { type: "acts", btns: [[E2("Anotar lo que hice", "Log what I did"), "primary", "plus", () => { setErr(null); setAnotar(true); }], [E2("Actualizar millaje", "Update mileage"), "secondary", "car", () => { setMi(""); setHojaMi(true); }]], cols: "repeat(2,minmax(0,220px))" },
  ];
  const blocks = nuevo ? fNuevo : anotar ? fAnotar : ver;
  if (limpio) {
    /* 31 dic (MJ) · El dibujo: los datos en una caja, lo que toca y el historial juntos; anotar, recordar y el millaje, en hojas. */
    const opc = (l: [string, string, () => void][]) => ui.setHoja({ title: E2("Opciones", "Options"), yes: "", onYes: () => undefined, opciones: l }), dl = (ymd: string) => diaL(ymd, yo.tz, es, ahora);
    const masRec = (r: Recordatorio): [string, string, () => void][] => [...(r.toca ? [["clock", E2("Recordármelo en 2 semanas", "Remind me in 2 weeks"), () => recOtra(r)] as [string, string, () => void]] : [["calendar", E2("Reservar", "Book"), () => recRes(r)], ["check", E2("Ya lo hice", "I did it"), () => recYa(r)]] as [string, string, () => void][]), ["close", E2("No me avises más de esto", "Stop reminding me about this"), () => recNo(r)]];
    const dia = (ymd: string) => diaL(ymd, yo.tz, es, ahora, true), mill = (n: number) => `${n.toLocaleString("en-US")} ${E2("millas", "miles")}`, elD = (ymd: string) => `${E2("el", "on")} ${dia(ymd)}`;
    const toca = (r: Recordatorio) => [r.aplazado ?? r.fecha ? elD((r.aplazado ?? r.fecha)!) : "", r.millas != null ? `${r.aplazado || r.fecha ? E2("o a las ", "or at ") : E2("a las ", "at ")}${mill(r.millas)}` : ""].filter(Boolean).join(" ").replace(/^el (hoy|mañana|ayer)/, "$1").replace(/^on (today|tomorrow|yesterday)/, "$1").replace(/^./, (x) => x.toUpperCase());
    const citaL = (c: CitaVeh): Fila => { const g = c.garantia, enT = c.st === "ok" && EN_TALLER.includes(c.paso ?? ""); return { key: c.numero, ic: "wrench", forma: "cir", t: nm(c.svc) || E2("Servicio", "Service"), chev: true, on: () => router.push(`/cita/${c.numero}`),
      lin: [`${c.negocio}, ${enT ? E2("en el taller hoy", "at the shop today") : dia(c.ymd)}${c.total > 0 ? `. ${precioCitaL(c.total, c, es)}` : ""}`, g ? (g.vigente ? E2(`Garantía hasta el ${dia(g.hasta)}`, `Warranty until ${dia(g.hasta)}`) : E2(`La garantía venció el ${dia(g.hasta)}`, `Warranty ended ${dia(g.hasta)}`)) : null] }; };
    const L: (Bloque | false)[] = [...arriba,
      cruza && retiros.length > 0 && { type: "pieza", el: <button type="button" className="lf-aviso cl-ret" data-tono="av" onClick={() => ui.setHoja({ title: E2("Retiro del fabricante", "Manufacturer recall"), sinPie: true, yes: "", onYes: () => undefined, cuerpo: [...retiros.map((r): Bloque => ({ type: "note", tone: r.noManejar ? "danger" : "warn", t: `${r.noManejar ? E2("No lo manejes. ", "Do not drive. ") : ""}${r.componente ?? r.campana}`, s: `${r.resumen ?? ""}${r.arreglo ? ` ${E2("Qué hacer:", "What to do:")} ${r.arreglo}` : ""} ${E2(`Campaña ${r.campana}.`, `Campaign ${r.campana}.`)}`.trim() })),
          { type: "note", s: E2("Sale por modelo y año, según NHTSA. Confírmalo con tu VIN en nhtsa.gov/recalls.", "Listed by model and year, per NHTSA. Confirm it with your VIN at nhtsa.gov/recalls.") }] })}><UI.Icon name="warning" size={22} /><span><b>{E2(`${retiros.length} ${retiros.length === 1 ? "retiro" : "retiros"} para tu modelo`, `${retiros.length} ${retiros.length === 1 ? "recall" : "recalls"} for your model`)}</b><small>{E2("El arreglo es gratis", "The repair is free")}</small></span><UI.Icon name="chevronRight" size={20} /></button> },
      { type: "pieza", el: <div className="lf-caja cl-datos">{([[E2("Millas", "Miles"), v.mileage != null ? v.mileage.toLocaleString("en-US") : E2("Sin anotar", "Not set")], ...(v.placa ? [[E2("Placa", "Plate"), v.placa]] : []), ...(v.tire ? [[E2("Gomas", "Tires"), v.tire]] : []), ...(v.vin ? [["VIN", `…${v.vin.slice(-6)}`]] : [])] as [string, string][]).map(([k, x]) => <div key={k} className="cl-kv"><span>{k}</span><b>{x}</b></div>)}
        <div className="cl-acts"><button type="button" className="lc-b2" onClick={() => { setMi(""); setHojaMi(true); }}>{E2("Poner millaje", "Set mileage")}</button>{mas.length ? <button type="button" className="lc-b2" onClick={() => opc(mas)}>{E2("Más", "More")}</button> : null}</div></div> },
      { type: "sec", t: E2("Lo que toca", "What is due"), a: E2("Nuevo", "New"), onA: () => { setErr(null); setNuevo(true); } },
      recs.length ? { type: "rows", rows: recs.map((r): Fila => ({ key: r.id, ic: "clock", t: nm(r.titulo), tag: r.toca ? [E2("Ya toca", "Due now"), "pro"] : null, lin: [toca(r), r.negocio], ...(r.toca ? { acts: [[E2("Reservar", "Book"), "negro", () => recRes(r)], [E2("Ya lo hice", "I did it"), "secondary", () => recYa(r)], [E2("Más", "More"), "secondary", () => opc(masRec(r))]] } : { chev: true, on: () => opc(masRec(r)) }) })) } : { type: "note", s: E2("Todo al día.", "All up to date.") },
      { type: "sec", t: E2("Historial", "History"), a: E2("Lo hice yo", "I did it myself"), onA: () => { setErr(null); setAnotar(true); } },
      citas.length || props.length ? { type: "rows", rows: [...props.map((x): Fila => ({ key: x.id, ic: "check", forma: "cir", t: x.que, lin: [`${dl(x.ymd)}, ${E2("lo hiciste tú", "you did it")}${x.millas != null ? `. ${mill(x.millas)}` : ""}`, x.nota], chev: true, on: () => opc([["close", E2("Quitar del historial", "Remove from history"), () => quitarServ(x)]]) })), ...citas.map(citaL)] } : { type: "note", s: E2("Todavía no hay nada anotado.", "Nothing logged yet.") },
      ...ver.filter((b) => b && b.type === "more"),
      pend.length > 0 && { type: "sec", t: E2("Recomendado y sin hacer", "Recommended, not done") },
      pend.length > 0 && { type: "rows", rows: pend.map(({ c, l, i }): Fila => ({ key: `${c.numero}-${i}`, ic: "wrench", forma: "cir", t: nm(l.t), lin: [`${c.negocio}, ${dia(c.ymd)}`], on: () => router.push(`/cita/${c.numero}`),
        der: [E2("Recordármelo", "Remind me"), () => start(async () => { const r = await recRecordarmelo(l.id).catch(() => null); ui.toast(r?.ok ? E2("Queda en lo que toca", "Added to what is due") : E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.")); refrescar(router); })] })) },
    ];
    const deMillas = (t: string, l: string, si: string, on: () => void, no: boolean, cerrar: () => void) => <HojaForma es={es} t={t} cerrar={cerrar} bloques={[{ type: "form", fields: [{ k: l, v: mi, onV: (x) => setMi(tecleo(x)), im: "numeric", ph: v.mileage != null ? String(v.mileage) : "84210", max: 9, err: malEscrito(E2, mi, leerEntero) || undefined }] }, { type: "acts", btns: [[ocupado ? E2("Guardando…", "Saving…") : si, "primary", "", on, no]] }]} />;
    return (<>
      <Marco es={es} code="USR-VEHICULOS" back={arriba.length ? "/cuenta" : "/cuenta/vehiculos"} t={arriba.length ? E2("Mis vehículos", "My vehicles") : vehName(v, es)} s="" act={act} blocks={L} yo={yo} ui={ui} />
      {nuevo ? <HojaForma es={es} t={E2("¿Qué te recordamos?", "What should we remind you?")} cerrar={() => { setNuevo(false); setErr(null); }} bloques={fNuevo.filter((b) => b && (b.type !== "note" || b.fallo))} /> : null}
      {anotar ? <HojaForma es={es} t={E2("Lo hice yo", "I did it myself")} cerrar={() => { setAnotar(false); setErr(null); }} bloques={fAnotar} /> : null}
      {hojaMi ? deMillas(E2("Millaje de hoy", "Today's mileage"), E2("Millas en el tablero", "Miles on the dash"), E2("Guardar", "Save"), guardarMi, !leerEntero(mi).ok || ocupado, () => setHojaMi(false)) : null}
      {hecho ? deMillas(nm(hecho.titulo), E2("Millas de hoy, si quieres", "Miles today, if you want"), E2("Ya lo hice", "I did it"), guardarHecho, ocupado, () => setHecho(null)) : null}
    </>);
  }
  return (<>
    <Marco es={es} code="USR-VEHICULOS" back="/cuenta/vehiculos" t={vehName(v, es)} s={nuevo ? E2("NUEVO RECORDATORIO", "NEW REMINDER") : anotar ? E2("LO HICE YO", "I DID IT MYSELF") : E2("HISTORIAL, LO HICE YO Y RETIROS", "HISTORY, DIY LOG AND RECALLS")} blocks={blocks} yo={yo} ui={ui} />
    {hojaMi && <HojaVeh etiqueta="Mis vehículos · millaje" titulo={E2("Millaje de hoy", "Today's mileage")} sub={vehName(v, es)} cerrar={() => setHojaMi(false)} cerrarL={E2("Cerrar", "Close")}
      pie={<div className="flex"><Button block disabled={!leerEntero(mi).ok || ocupado} onClick={guardarMi}>{ocupado ? E2("Guardando…", "Saving…") : E2("Guardar millaje", "Save mileage")}</Button></div>}>
      <div><label htmlFor="veh-mi" className="font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60">{E2("MILLAS EN EL TABLERO", "MILES ON THE DASH")}</label>
        <input id="veh-mi" autoFocus inputMode="numeric" value={mi} onChange={(e) => setMi(tecleo(e.target.value))} placeholder={v.mileage != null ? String(v.mileage) : E2("Ej.: 84200", "E.g. 84200")}
          className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />{malEscrito(E2, mi, leerEntero) ? <div role="alert" className="mt-1.5 text-[12px] font-semibold text-danger">{malEscrito(E2, mi, leerEntero)}</div> : null}</div>
    </HojaVeh>}
    {hecho && <HojaVeh etiqueta="Mis vehículos · ya lo hice" titulo={E2("¿Cuántas millas tiene hoy?", "How many miles today?")} sub={`${nm(hecho.titulo)} · ${vehName(v, es)}`} cerrar={() => setHecho(null)} cerrarL={E2("Cerrar", "Close")}
      pie={<div className="flex"><Button block disabled={ocupado} onClick={guardarHecho}>{ocupado ? E2("Guardando…", "Saving…") : E2("Ya lo hice", "Done")}</Button></div>}>
      <div><label htmlFor="rec-mi" className="font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60">{E2("MILLAS EN EL TABLERO · OPCIONAL", "MILES ON THE DASH · OPTIONAL")}</label>
        <input id="rec-mi" autoFocus inputMode="numeric" value={mi} onChange={(e) => setMi(tecleo(e.target.value))} placeholder={v.mileage != null ? String(v.mileage) : E2("Ej.: 84200", "E.g. 84200")}
          className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />{malEscrito(E2, mi, leerEntero) ? <div role="alert" className="mt-1.5 text-[12px] font-semibold text-danger">{malEscrito(E2, mi, leerEntero)}</div> : null}</div>
    </HojaVeh>}
  </>);
}
