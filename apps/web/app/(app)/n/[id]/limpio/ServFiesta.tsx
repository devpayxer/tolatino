"use client";
/* 30 dic (MG) · Fiestas en la página nueva: «¿Está libre tu fecha?», las filas, la hoja del servicio y la de «Tu fecha». El gancho (useFiesta), el calendario y el guardado son los de Fiesta.tsx.
   Guardar tu fecha no aparta nada; la fecha es tuya cuando te la confirman. */
import { useEffect, useState, useTransition } from "react";
import { fiDatos, fiNota, usd, type Fi } from "../Fiesta";
import { diaFiesta, dispoFiesta, EVT, findes, GUESTS, metaFiesta, precioFiesta, sumarDias, WHERE } from "@/lib/fiestas-comun";
import { verAviso } from "@/lib/ver-aviso";
import { enLinea, Incluye, juntar, Kaj, PieServ, trasPrecio } from "./ExtraServ";
import { Aviso, HojaSvc, Pildoras, PestServicio, Precio, Tuyo, type FilaD } from "./PestServicio";

function TuFecha({ v, cap }: { v: Fi; cap?: number | null }) {
  const { E2, fecha, fp, es } = v;
  if (!v.pro) return null;
  const d = cap !== undefined ? dispoFiesta(fp.cal, fecha, es, cap) : v.dispo;
  return <Tuyo pantalla={fecha ? "Ficha · Tu fecha" : "Ficha · ¿Está libre tu fecha?"} ic="dateFree" k={fecha ? E2("Tu fecha", "Your date") : E2("¿Está libre tu fecha?", "Is your date free?")}
    t={fecha ? `${v.diaF}${fecha.g ? E2(`, ${fecha.g} invitados`, `, ${fecha.g} guests`) : ""}` : E2("Agrega tu fecha", "Add your date")} s={fecha ? "" : d.t} estado={fecha ? { t: d.t, tono: d.ok ? "ok" : "mal" } : null}
    accion={fecha ? E2("Cambiar", "Change") : E2("Agregar", "Add")} al={() => v.setFechaHoja(true)} />;
}
/* Lo primero del Resumen: los próximos fines de semana del calendario del negocio, lo ocupado apagado, y «Pedir esta fecha». */
export function FechaDeFiesta({ v, ir }: { v: Fi; ir: (tab: string) => void }) {
  const { E2, es, fp, fecha } = v, { cal } = fp, [el, setEl] = useState<string | null>(null), [err, setErr] = useState(""), [busy, start] = useTransition();
  if (!v.pro || fp.soloTienda) return null;
  const D = (ymd: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { ...o, timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`)), may = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const mia = fecha && fecha.day >= cal.hoy && fecha.day <= cal.hasta ? fecha.day : null, fines = findes(cal.hoy, 10).filter((d) => d <= cal.hasta), dias = mia && !fines.includes(mia) ? [...fines, mia].sort() : fines;
  const x = el ?? mia, d = x ? dispoFiesta(cal, { e: fecha?.e ?? "", g: fecha?.g ?? null, w: fecha?.w ?? "", day: x }, es) : null, px = cal.libres[0], largo = (y: string) => D(y, { weekday: "long", day: "numeric", month: "long" }).replace(",", es ? "" : ",");
  if (!dias.length) return null;
  const L = fp.servicios.filter((s) => s.k !== "visita"), pedir = () => { if (!x || busy) return; setErr(""); start(async () => { const e = await v.guardar({ e: fecha?.e ?? "", g: fecha?.g ?? null, w: fecha?.w ?? "", day: x }); if (e) setErr(e); else if (L.length === 1 && !(L[0]!.k === "cotiza" && fp.cotOff)) v.router.push(`/n/${fp.negocio.id}/fiesta?s=${L[0]!.id}&d=${x}`); else ir("cat"); }); };
  return <div className="lcs-pz"><Kaj pantalla="Ficha · ¿Está libre tu fecha?" t={E2("¿Está libre tu fecha?", "Is your date free?")} x={px ? E2(`${may(D(dias[0]!, { month: "long" }))}. La próxima libre es el ${D(px, { weekday: "long" })} ${D(px, { day: "numeric" })}.`, `${D(dias[0]!, { month: "long" })}. The next free date is ${D(px, { weekday: "long" })}, ${D(px, { month: "long", day: "numeric" })}.`) : E2("Pregunta por fechas.", "Ask for dates.")}>
    <div className="lcs-dias" role="group" aria-label={E2("Fechas", "Dates")}>{dias.map((y) => { const no = cal.ocupadas.includes(y); return <button key={y} type="button" disabled={no && y !== mia} aria-pressed={x === y} aria-label={`${may(largo(y))}${no ? E2(", ocupado", ", booked") : ""}`} onClick={() => { setErr(""); setEl(y); }}><small>{may(D(y, { weekday: "short" }).replace(".", ""))}</small><b>{D(y, { day: "numeric" })}</b>{no ? <small>{E2("Ocupado", "Booked")}</small> : null}</button>; })}</div>
    {x && d ? <div className="lcs-res" role="status"><p><b>{d.ok ? E2(`${may(largo(x))}, libre`, `${largo(x)}, free`) : d.t.replace(/ · /g, ", ")}</b><small>{d.ok ? E2("No aparta nada todavía", "Nothing is held yet") : E2("Escoge otra fecha", "Choose another date")}</small></p>
      {!d.ok ? null : fp.booking ? <button type="button" className="lc-b1" disabled={busy} onClick={pedir}>{E2("Pedir esta fecha", "Request this date")}</button> : fp.negocio.telefono ? <button type="button" className="lc-b1" onClick={v.llamar}>{E2("Llamar", "Call")}</button> : null}</div> : null}
    {err ? <div role="alert" ref={verAviso} className="lcn-err">{err}</div> : null}
    <p className="lc-gris lcs-leg">{v.linea}</p>
  </Kaj></div>;
}
/* Una fila como el modelo; si ya hay fecha, dice si ese servicio está libre ese día. */
export const filaFiesta = (v: Fi) => (it: Fi["top"][number]): FilaD => { const { fp, es, nm, fecha } = v, s = fp.servicios.find((x) => x.id === it.id)!, P = precioFiesta(s, es), des = nm(s.desc), d = fecha && v.pro && s.k !== "visita" ? dispoFiesta(fp.cal, fecha, es, s.cap, s.dias) : null;
  return { id: it.id, nombre: it.name, foto: it.foto, precio: s.min && P.s ? `${P.l}, ${trasPrecio(P.s)}` : P.l, desc: juntar(des, enLinea(metaFiesta(des ? { ...s, h: null, mont: false } : s, es))), al: v.pro ? () => v.abrir(it.id) : undefined,
    extra: d ? <span className="lcs-est" data-tono={d.ok ? "ok" : "mal"}>{d.t.replace(/ · /g, ", ")}</span> : undefined }; };
export function FiTabL({ v, desk }: { v: Fi; desk: boolean }) {
  const { E2 } = v;
  return <div className="lcs-fotos"><PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={v.es} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(filaFiesta(v)) }))}
    despues={<PieServ es={v.es} leg={E2("Lo que no está escrito en el paquete, no está incluido.", "What is not written in the package is not included.")} notas={[...(v.pro ? [] : [fiNota(v)]), ...v.notes.map(([, t]) => t)]} d={v.pro ? fiDatos(v) : undefined} />} /></div>;
}

export function FiHojaL({ v }: { v: Fi }) {
  const { fp, E2, es, nm, fecha } = v;
  if (!v.hoja || v.fechaHoja) return null; // con «Tu fecha» abierta, esta espera debajo
  const s = fp.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const P = precioFiesta(s, es), visita = s.k === "visita", d = dispoFiesta(fp.cal, fecha, es, s.cap, s.dias), meta = metaFiesta(s, es);
  const pago = visita ? E2("La visita es gratis y no aparta la fecha.", "The tour is free and does not hold the date.")
    : s.gratis ? E2("Es gratis: no se cobra nada ni se pide depósito.", "It is free: nothing is charged and no deposit is needed.")
    : fp.dep ? E2(`Hoy se retiene el depósito de ${usd(fp.dep)} para apartar la fecha y se cobra cuando confirman; se descuenta del total. Si no confirman, se libera completo.`, `Today the ${usd(fp.dep)} deposit is held to reserve the date and charged once they confirm; credited to the total. If they do not confirm, it is fully released.`)
      : E2("No pide depósito. Pagas como diga el acuerdo.", "No deposit. You pay per the agreement.");
  const otra = !visita && fecha && !d.ok, sinApp = !fp.booking || (s.k === "cotiza" && fp.cotOff);
  // 4v: «Pedir la fecha» abre el Booking de Fiestas con el servicio y Tu fecha.
  const go = () => {
    if (otra) { v.cerrar(); v.setFechaHoja(true); return; }
    if (sinApp) return v.llamar();
    const q = new URLSearchParams({ s: s.id }); if (fecha && !visita) q.set("d", fecha.day);
    v.router.push(`/n/${fp.negocio.id}/fiesta?${q.toString()}`);
  };
  const cta = visita ? E2("Apartar la visita", "Book the tour") : otra ? E2("Ver otra fecha", "Pick another date") : sinApp ? E2("Llama para tu fecha", "Call about your date") : E2("Pedir la fecha", "Request the date");
  return (
    <HojaSvc es={es} pantalla="Servicio · Fiestas" t={nm(s.name)} foto={s.foto ?? fp.negocio.foto} cerrar={v.cerrar} pie={{ cta, al: go, ic: otra ? "dateFree" : sinApp && !visita ? "phone" : "calendar" }}>
      {nm(s.desc) ? <p className="lcs-des">{nm(s.desc)}</p> : null}
      <Precio v={P.l} s={[P.s, meta].filter(Boolean).map(enLinea).join(". ") || null} />
      {s.inc.length > 0 ? <><Incluye t={E2("Incluye", "Includes")} L={s.inc.map((z) => nm(z))} /><p className="lc-gris">{E2("Lo que no está escrito en el paquete, no está incluido.", "What is not written in the package is not included.")}</p></> : null}
      {!visita ? <TuFecha v={v} cap={s.cap} /> : null}
      <Aviso ic={visita ? "pin" : "dollar"} t={`${pago} ${v.linea}`} />
    </HojaSvc>
  );
}

/* «Tu fecha»: qué celebras, qué día, cuántos invitados y dónde. Vale para todos los negocios. */
export function FiFechaL({ v }: { v: Fi }) {
  const { fp, E2, es } = v;
  const f0 = v.fecha;
  const [f, setF] = useState<{ e: string; day: string; g: number | null; w: string }>({ e: f0?.e ?? "", day: f0?.day ?? "", g: f0?.g ?? null, w: f0?.w ?? "" });
  const [err, setErr] = useState(""), [busy, start] = useTransition();
  useEffect(() => { if (v.fechaHoja) { setF({ e: v.fecha?.e ?? "", day: v.fecha?.day ?? "", g: v.fecha?.g ?? null, w: v.fecha?.w ?? "" }); setErr(""); } }, [v.fechaHoja, v.fecha]);
  if (!v.fechaHoja) return null;
  const dias = findes(fp.cal.hoy, 8), otra = f.day && !dias.includes(f.day) ? f.day : "";
  const cerrar = () => v.setFechaHoja(false);
  const can = /^\d{4}-\d{2}-\d{2}$/.test(f.day);
  const ver = () => { if (!can) return; setErr(""); start(async () => { const e = await v.guardar(f); if (e) setErr(e); else cerrar(); }); };
  return (
    <HojaSvc es={es} pantalla="Tu fecha" t={E2("Tu fecha", "Your date")} cerrar={cerrar}
      pie={{ cta: busy ? E2("Guardando…", "Saving…") : E2("Ver quién está libre", "See who is free"), al: ver, off: !can || busy, falta: can ? undefined : E2("Falta: el día", "Still needed: the day") }}>
      <p className="lc-gris">{E2("Día, invitados y dónde. Cambia cuando quieras.", "Day, guests and where. Change it any time.")}</p>
      {err ? <div role="alert" ref={verAviso} className="lcn-err">{err}</div> : null}
      <Pildoras t={E2("¿Qué celebras?", "What are you celebrating?")} L={EVT.map(([k, a, b]) => ({ l: es ? a : b, on: f.e === k, al: () => setF({ ...f, e: f.e === k ? "" : k }) }))} />
      <Pildoras t={E2("¿Qué día?", "Which day?")} L={dias.map((d) => ({ l: diaFiesta(d, es), on: f.day === d, al: () => setF({ ...f, day: f.day === d ? "" : d }) }))} ayuda={E2("Te decimos en cada negocio si esa fecha está libre.", "We tell you at each business if that date is free.")} />
      <div className="lcs-campo"><b>{E2("Otra fecha", "Another date")}</b><input type="date" className="lcs-in" aria-label={E2("Otra fecha", "Another date")} value={otra} min={fp.cal.hoy} max={sumarDias(fp.cal.hoy, 730)} onChange={(e) => setF({ ...f, day: e.target.value })} /></div>
      <Pildoras t={E2("¿Cuántos invitados?", "How many guests?")} L={GUESTS.map((g) => ({ l: g === 300 ? "300+" : String(g), on: f.g === g, al: () => setF({ ...f, g: f.g === g ? null : g }) }))} />
      <Pildoras t={E2("¿Dónde?", "Where?")} L={WHERE.map(([k, a, b]) => ({ l: es ? a : b, on: f.w === k, al: () => setF({ ...f, w: f.w === k ? "" : k }) }))} />
      {!fp.sesion ? <small>{E2("Sin cuenta, tu fecha se queda en este teléfono. Entra para guardarla en tu cuenta.", "Without an account, your date stays on this phone. Sign in to save it to your account.")}</small> : null}
      <Aviso ic="dateFree" t={`${v.linea} ${E2("Guardar tu fecha no aparta nada: solo te muestra quién está libre.", "Saving your date holds nothing: it only shows who is free.")}`} />
    </HojaSvc>
  );
}
