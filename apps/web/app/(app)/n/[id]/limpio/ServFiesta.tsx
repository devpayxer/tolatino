"use client";
/* 30 dic (MG) · Fiestas en la página nueva: «¿Está libre tu fecha?», las filas, la hoja del servicio y la de «Tu fecha». El gancho (useFiesta), el calendario y el guardado son los de Fiesta.tsx.
   Guardar tu fecha no aparta nada; la fecha es tuya cuando te la confirman. */
import { useEffect, useState, useTransition } from "react";
import { diaFiesta, dispoFiesta, EVT, findes, GUESTS, metaFiesta, precioFiesta, sumarDias, WHERE } from "@/lib/fiestas-comun";
import { verAviso } from "@/lib/ver-aviso";
import type { Fi } from "../Fiesta";
import { enFrase } from "./Comun";
import { Aviso, Caja, HojaSvc, Pildoras, PestServicio, Precio, Puntos, Tuyo, type FilaD } from "./PestServicio";

const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
function TuFecha({ v, cap }: { v: Fi; cap?: number | null }) {
  const { E2, fecha, fp, es } = v;
  if (!v.pro) return null;
  const d = cap !== undefined ? dispoFiesta(fp.cal, fecha, es, cap) : v.dispo;
  return <Tuyo pantalla={fecha ? "Ficha · Tu fecha" : "Ficha · ¿Está libre tu fecha?"} ic="dateFree" k={fecha ? E2("Tu fecha", "Your date") : E2("¿Está libre tu fecha?", "Is your date free?")}
    t={fecha ? `${v.diaF}${fecha.g ? E2(`, ${fecha.g} invitados`, `, ${fecha.g} guests`) : ""}` : E2("Agrega tu fecha", "Add your date")} s={fecha ? "" : d.t} estado={fecha ? { t: d.t, tono: d.ok ? "ok" : "mal" } : null}
    accion={fecha ? E2("Cambiar", "Change") : E2("Agregar", "Add")} al={() => v.setFechaHoja(true)} />;
}
export function FiTabL({ v, desk }: { v: Fi; desk: boolean }) {
  const { E2 } = v;
  const fila = (it: Fi["top"][number]): FilaD => ({ id: it.id, nombre: it.name, meta: it.meta, precio: it.price, foto: it.foto, cta: v.pro ? (it.visita ? E2("Pedir visita", "Request tour") : E2("Escoger", "Choose")) : undefined, al: v.pro ? () => v.abrir(it.id) : undefined });
  return <PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={v.es} arriba={<TuFecha v={v} />} notas={v.notes} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    despues={!v.pro ? <p className="lc-gris">{v.fp.soloTienda ? E2("Tienda: ve directo, no hace falta cita.", "Store: just walk in, no appointment needed.") : `${E2("No toma reservas en To’Latino: llama para preguntar por tu fecha.", "No To’Latino bookings: call to ask about your date.")} ${v.linea}`}</p> : null} />;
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
  const cta = visita ? E2("Pedir visita", "Request tour") : otra ? E2("Ver otra fecha", "Pick another date") : sinApp ? E2("Llama para tu fecha", "Call about your date") : E2("Pedir la fecha", "Request the date");
  return (
    <HojaSvc es={es} pantalla="Servicio · Fiestas" t={nm(s.name)} foto={s.foto ?? fp.negocio.foto} cerrar={v.cerrar} pie={{ k: P.s ? enFrase(P.s) : E2("Precio", "Price"), v: P.l, cta, al: go, ic: otra ? "dateFree" : sinApp && !visita ? "phone" : "calendar" }}>
      <Precio v={P.l} s={meta ? enFrase(meta) : null} />
      {nm(s.desc) ? <p className="lc-gris">{nm(s.desc)}</p> : null}
      {s.inc.length > 0 ? <Caja t={E2("Incluye", "Includes")} pantalla="Servicio · incluye"><Puntos L={s.inc.map((z) => nm(z))} /><p className="lc-gris">{E2("Lo que no está escrito en el paquete, no está incluido.", "If it is not written in the package, it is not included.")}</p></Caja> : null}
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
