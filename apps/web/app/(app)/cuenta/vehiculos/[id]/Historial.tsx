"use client";
/* USR-VEHICULO · El historial de un vehículo (mandato D de Auto, D-2). Comparado (regla 4): Openbay y YourMechanic (el historial se llena solo con
   cada servicio y cada uno abre su recibo), Carfax Car Care («Lo hice yo» con fecha, millaje y nota; los retiros abiertos por modelo y año con qué
   hacer) y Tekmetric / Shopmonkey (lo que el taller recomendó y no se aprobó queda en el carro como «Recomendado pendiente»). Compuesto con los
   bloques de Mi cuenta (Marco) y la hoja de «Tu vehículo» (HojaVeh). «Recordármelo» llega con los recordatorios (D-4). */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import type { CitaVeh, Pagina, ServicioPropio, SolVeh, Vehiculo } from "@/lib/vehiculos";
import type { Retiro } from "@/lib/retiros";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../../Marco";
import { cajaFecha } from "../../fechas";
import { HojaVeh, vehName } from "../../../n/[id]/Oficios";
import { metaVeh } from "../Vehiculos";
import { histMas, servAgregar, servMas, servQuitar, vehMillaje } from "../acciones";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;
const caja = (ymd: string, es: boolean) => cajaFecha(`${ymd}T12:00:00Z`, "UTC", es);
const fechaL = (ymd: string, es: boolean) => { const c = caja(ymd, es); return es ? `${c.dd} ${c.mo} ${ymd.slice(0, 4)}` : `${c.mo} ${c.dd}, ${ymd.slice(0, 4)}`; };
const hoyYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const EN_TALLER = ["in", "est", "work", "xtra", "ready"];

export function Historial({ es, yo, v, hist, serv, sols, retiros, cruza }: { es: boolean; yo: Yo; v: Vehiculo; hist: Pagina<CitaVeh>; serv: Pagina<ServicioPropio>; sols: SolVeh[]; retiros: Retiro[]; cruza: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const router = useRouter(), ui = useCuentaUi(), [ocupado, start] = useTransition();
  const [masH, setMasH] = useState<CitaVeh[]>([]), [sigH, setSigH] = useState<string | null | undefined>(undefined);
  const [masS, setMasS] = useState<ServicioPropio[]>([]), [sigS, setSigS] = useState<string | null | undefined>(undefined);
  const [anotar, setAnotar] = useState(false), [f, setF] = useState({ fecha: hoyYmd(), mi: "", que: "", nota: "" }), [err, setErr] = useState<string | null>(null);
  const [hojaMi, setHojaMi] = useState(false), [mi, setMi] = useState("");
  const citas = [...hist.filas, ...masH.filter((z) => !hist.filas.some((q) => q.numero === z.numero))], sH = sigH === undefined ? hist.sigue : sigH;
  const props = [...serv.filas, ...masS.filter((z) => !serv.filas.some((q) => q.id === z.id))], sS = sigS === undefined ? serv.sigue : sigS;
  const mil = (n: number | null) => (n != null ? `${n.toLocaleString("en-US")} mi` : "");
  const URG: Record<string, [string, string]> = { now: [E2("NECESARIO AHORA", "NEEDED NOW"), "danger"], soon: [E2("PRONTO", "SOON"), "action"], later: [E2("PUEDE ESPERAR", "CAN WAIT"), "neutral"] };

  const guardarServ = () => start(async () => {
    const r = await servAgregar(v.id, { fecha: f.fecha, millas: f.mi ? Number(f.mi) : null, que: f.que, nota: f.nota || null }).catch(() => null);
    if (!r?.ok) { setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar. Revisa tu conexión.", "Could not save. Check your connection.")); return; }
    setAnotar(false); setF({ fecha: hoyYmd(), mi: "", que: "", nota: "" }); setMasS([]); setSigS(undefined); ui.toast(E2("Anotado en el historial.", "Added to the history.")); refrescar(router);
  });
  const quitarServ = (s: ServicioPropio) => ui.setHoja({ title: E2("¿Quitar lo que anotaste?", "Remove this entry?"), sub: s.que, yes: E2("Quitar", "Remove"), peligro: true,
    onYes: () => start(async () => { const r = await servQuitar(s.id).catch(() => null); if (r?.ok) { setMasS((x) => x.filter((z) => z.id !== s.id)); ui.toast(E2("Quitado del historial.", "Removed from the history.")); refrescar(router); } }) });
  const guardarMi = () => { if (!mi || ocupado) return; start(async () => { const r = await vehMillaje(v.id, Number(mi)).catch(() => null);
    if (r?.ok) { setHojaMi(false); ui.toast(E2("Millaje al día.", "Mileage updated.")); refrescar(router); } else ui.toast(E2("Revisa el millaje.", "Check the mileage.")); }); };

  const filaCita = (c: CitaVeh): Fila => {
    const g = c.garantia, enT = c.st === "ok" && EN_TALLER.includes(c.paso ?? "");
    const x = [c.aprobado.length ? E2(`Aprobado: ${c.aprobado.map((l) => nm(l.t)).join(", ")}.`, `Approved: ${c.aprobado.map((l) => nm(l.t)).join(", ")}.`) : "",
      g ? (g.vigente ? E2(`Garantía de ${g.m} meses${g.mi ? ` o ${g.mi.toLocaleString("en-US")} mi` : ""}: vigente hasta el ${fechaL(g.hasta, true)}.`, `${g.m}-month${g.mi ? ` or ${g.mi.toLocaleString("en-US")} mi` : ""} warranty: valid until ${fechaL(g.hasta, false)}.`)
        : E2(`Garantía de ${g.m} meses: venció el ${fechaL(g.hasta, true)}.`, `${g.m}-month warranty: ended ${fechaL(g.hasta, false)}.`)) : ""].filter(Boolean).join(" ");
    return { key: c.numero, date: caja(c.ymd, es), al: "flex-start", t: nm(c.svc) || E2("Servicio", "Service"), chev: true, on: () => router.push(`/cita/${c.numero}`),
      tag: c.st === "done" ? [E2("ENTREGADO", "DONE"), "signal"] : enT ? [E2("EN EL TALLER", "AT THE SHOP"), "action"] : [E2("CONFIRMADA", "CONFIRMED"), "neutral"],
      s: [c.negocio, c.millas != null ? E2(`entró con ${mil(c.millas)}`, `in at ${mil(c.millas)}`) : ""].filter(Boolean).join(" · ").toUpperCase(),
      v: c.total > 0 ? usd(c.total) : undefined, vs: c.total > 0 ? c.numero : undefined, x: x || undefined };
  };
  const pend = citas.flatMap((c) => c.pendiente.map((l, i) => ({ c, l, i })));

  const blocks: (Bloque | false)[] = anotar ? [
    !!err && { type: "note", tone: "danger", ic: "warning", s: err },
    { type: "form", fields: [
      { k: E2("¿QUÉ LE HICISTE?", "WHAT DID YOU DO?"), v: f.que, onV: (x) => { setF({ ...f, que: x }); setErr(null); }, max: 80, ph: E2("Ej.: Cambio de aceite y filtro", "E.g. Oil and filter change") },
      { k: E2("FECHA", "DATE"), v: f.fecha, onV: (x) => { setF({ ...f, fecha: x }); setErr(null); }, type: "date", max: 10 },
      { k: E2("MILLAJE", "MILEAGE"), opt: E2("OPCIONAL", "OPTIONAL"), v: f.mi, onV: (x) => setF({ ...f, mi: x.replace(/\D/g, "").slice(0, 7) }), im: "numeric", ph: v.mileage != null ? String(v.mileage) : E2("Ej.: 84200", "E.g. 84200"), max: 7 },
      { k: E2("NOTA", "NOTE"), opt: E2("OPCIONAL", "OPTIONAL"), v: f.nota, onV: (x) => setF({ ...f, nota: x }), ta: true, max: 300, ph: E2("Marca del aceite, dónde compraste la pieza…", "Oil brand, where you bought the part…") },
    ] },
    { type: "acts", btns: [[E2("Guardar en el historial", "Save to history"), "primary", "check", guardarServ, ocupado], [E2("Volver", "Back"), "secondary", "chevronLeft", () => { setAnotar(false); setErr(null); }]], cols: "repeat(2,minmax(0,220px))" },
  ] : [
    { type: "kv", rows: [
      { k: E2("TIPO", "TYPE"), v: metaVeh(v, es).split(" · ")[0] ?? "" },
      { k: E2("MILLAJE", "MILEAGE"), v: v.mileage != null ? mil(v.mileage) : E2("Sin anotar", "Not set"), l: E2("Actualizar", "Update"), on: () => { setMi(""); setHojaMi(true); } },
      ...(v.tire ? [{ k: E2("GOMAS", "TIRES"), v: v.tire }] : []),
      ...(v.placa || v.vin ? [{ k: E2("PLACA · VIN", "PLATE · VIN"), v: metaVeh(v, es).split(" · ").filter((z) => /^(PLACA|PLATE|VIN) /.test(z)).join(" · ") }] : []),
    ] },
    cruza && retiros.length > 0 && { type: "sec", t: E2("Retiros para tu modelo y año", "Recalls for your model and year"), s: E2(`${retiros.length} del fabricante (NHTSA)`, `${retiros.length} from the manufacturer (NHTSA)`) },
    ...(cruza ? retiros.map((r): Bloque => ({ type: "note", tone: r.noManejar ? "danger" : "warn", ic: "warning", t: `${r.noManejar ? E2("No lo manejes · ", "Do not drive · ") : ""}${r.componente ?? r.campana}`,
      s: `${r.resumen ?? ""}${r.arreglo ? ` ${E2("Qué hacer:", "What to do:")} ${r.arreglo}` : ""} ${E2(`Campaña ${r.campana}.`, `Campaign ${r.campana}.`)}`.trim() })) : []),
    { type: "note", tone: "info", ic: "info", s: E2("Los retiros públicos de NHTSA van por modelo y año, no por tu carro. Confirma con tu VIN en nhtsa.gov/recalls o con el concesionario: el arreglo de un retiro es gratis.",
      "NHTSA public recalls are listed by model and year, not by your car. Check with your VIN at nhtsa.gov/recalls or with the dealer: a recall repair is free.") },
    { type: "sec", t: E2("Historial", "History"), s: E2("Las citas de este vehículo en To’Latino", "This vehicle’s bookings on To’Latino") },
    citas.length ? { type: "rows", rows: citas.map(filaCita) } : { type: "empty", ic: "calendar", t: E2("Sin citas todavía", "No bookings yet"), s: E2("Cada cita que reserves con este vehículo queda aquí, con su recibo y su garantía.", "Every booking with this vehicle shows up here, with its receipt and warranty.") },
    !!sH && { type: "more", l: ocupado ? E2("Cargando…", "Loading…") : E2("Ver más citas", "Show more bookings"), on: () => { if (!ocupado && sH) start(async () => { const r = await histMas(v.id, sH).catch(() => null); if (r?.ok) { setMasH([...masH, ...r.filas]); setSigH(r.sigue); } else ui.toast(E2("No se pudo cargar. Recarga la página.", "Could not load. Reload the page.")); }); } },
    pend.length > 0 && { type: "sec", t: E2("Recomendado pendiente", "Recommended, pending"), s: E2("El taller lo recomendó y no lo aprobaste", "The shop recommended it and you did not approve it") },
    pend.length > 0 && { type: "rows", rows: pend.map(({ c, l, i }): Fila => ({ key: `${c.numero}-${i}`, ic: "wrench", ibg: "rgba(255,176,32,.14)", ifg: "var(--tl-pro-ink)", t: nm(l.t), tag: URG[l.urg] ?? null,
      s: `${c.negocio} · ${fechaL(c.ymd, es)}`.toUpperCase(), chev: true, on: () => router.push(`/cita/${c.numero}`) })) },
    { type: "sec", t: E2("Lo hice yo", "I did it myself"), s: E2("Lo que le haces tú o en otro lugar", "What you do yourself or elsewhere"), a: E2("Anotar", "Add"), onA: () => { setErr(null); setAnotar(true); } },
    props.length ? { type: "rows", rows: props.map((s): Fila => ({ key: s.id, ic: "check", ibg: "rgba(0,229,196,.12)", ifg: "var(--tl-open-text)", al: "flex-start", t: s.que,
      s: [fechaL(s.ymd, es), mil(s.millas)].filter(Boolean).join(" · ").toUpperCase(), x: s.nota ?? undefined, acts: [[E2("Quitar", "Remove"), "secondary", () => quitarServ(s)]] })) }
      : { type: "note", tone: "info", ic: "edit", s: E2("Anota el aceite que cambiaste tú o lo que te hicieron fuera de To’Latino: queda en el historial de este vehículo.", "Log the oil you changed yourself or work done outside To’Latino: it stays in this vehicle’s history.") },
    !!sS && { type: "more", l: ocupado ? E2("Cargando…", "Loading…") : E2("Ver más", "Show more"), on: () => { if (!ocupado && sS) start(async () => { const r = await servMas(v.id, sS).catch(() => null); if (r?.ok) { setMasS([...masS, ...r.filas]); setSigS(r.sigue); } else ui.toast(E2("No se pudo cargar. Recarga la página.", "Could not load. Reload the page.")); }); } },
    sols.length > 0 && { type: "sec", t: E2("Lo que pediste", "Your requests"), s: E2("Pre-estimados, cotizaciones y piezas de este vehículo", "Pre-estimates, quotes and parts for this vehicle"), a: E2("Ver todas", "See all"), onA: () => router.push("/cuenta/cotizaciones") },
    sols.length > 0 && { type: "rows", rows: sols.map((s): Fila => ({ key: s.numero, ic: "dollar", t: nm(s.que) || s.numero, s: `${s.numero} · ${fechaL(s.ymd, es)}`.toUpperCase(), chev: true, on: () => router.push(`/pre/${s.numero}`) })) },
    { type: "acts", btns: [[E2("Anotar lo que hice", "Log what I did"), "primary", "plus", () => { setErr(null); setAnotar(true); }], [E2("Actualizar millaje", "Update mileage"), "secondary", "car", () => { setMi(""); setHojaMi(true); }]], cols: "repeat(2,minmax(0,220px))" },
  ];
  return (<>
    <Marco es={es} code="USR-VEHICULOS" back="/cuenta/vehiculos" t={vehName(v, es)} s={anotar ? E2("LO HICE YO", "I DID IT MYSELF") : E2("HISTORIAL, LO HICE YO Y RETIROS", "HISTORY, DIY LOG AND RECALLS")} blocks={blocks} yo={yo} ui={ui} />
    {hojaMi && <HojaVeh etiqueta="Mis vehículos · millaje" titulo={E2("Millaje de hoy", "Today's mileage")} sub={vehName(v, es)} cerrar={() => setHojaMi(false)} cerrarL={E2("Cerrar", "Close")}
      pie={<div className="flex"><Button block disabled={!mi || ocupado} onClick={guardarMi}>{ocupado ? E2("Guardando…", "Saving…") : E2("Guardar millaje", "Save mileage")}</Button></div>}>
      <div><label htmlFor="veh-mi" className="font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60">{E2("MILLAS EN EL TABLERO", "MILES ON THE DASH")}</label>
        <input id="veh-mi" autoFocus inputMode="numeric" value={mi} onChange={(e) => setMi(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder={v.mileage != null ? String(v.mileage) : E2("Ej.: 84200", "E.g. 84200")}
          className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" /></div>
    </HojaVeh>}
  </>);
}
