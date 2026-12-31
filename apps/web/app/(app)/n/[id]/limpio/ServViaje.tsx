"use client";
/* 30 dic (MG) · Transporte en la página nueva: precio cerrado con lo que incluye, la próxima salida y la licencia. El gancho (useViaje) es el de Viaje.tsx; el servidor decide. */
import { metaTrans, precioTrans } from "@/lib/transporte-comun";
import { estadoNombre } from "@/lib/estados";
import { usd } from "@/lib/dinero-comun";
import { fechaEn } from "@/lib/zona";
import type { Vi } from "../Viaje";
import { enFrase } from "./Comun";
import { Aviso, Caja, HojaSvc, PestServicio, Precio, Puntos, type FilaD } from "./PestServicio";

export function ViTabL({ v, desk }: { v: Vi; desk: boolean }) {
  const { E2, tp, nm } = v;
  const fila = (it: Vi["top"][number]): FilaD => ({ id: it.id, nombre: it.name, meta: it.meta, precio: it.price, foto: it.foto, cta: v.pro ? (/^(Reservar|Book)$/.test(it.btn) ? E2("Escoger", "Choose") : it.btn) : undefined, al: v.pro ? () => v.abrir(it.id) : undefined });
  // TR-2 (regla 11) · Cada permiso verificado: de qué estado es, cuándo se revisó y hasta cuándo vale.
  const fechaL = (d: string) => fechaEn(d, v.es, null, { day: "numeric", month: "short", year: "numeric" });
  const lic = tp.lic.map((l) => [nm(l.titulo), l.estado ? nm(estadoNombre(l.estado)) : "",
    l.revisada ? E2(`verificada por To’Latino el ${fechaL(l.revisada)}`, `verified by To’Latino on ${fechaL(l.revisada)}`) : E2("verificada por To’Latino", "verified by To’Latino"), l.vence ? E2(`vence el ${fechaL(l.vence)}`, `expires ${fechaL(l.vence)}`) : ""].filter(Boolean).join(", "));
  return <PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={v.es} notas={v.notes} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    despues={<>
      {!v.pro ? <p className="lc-gris">{`${tp.tope ? E2("Este mes ya no recibe más reservas en línea: llama para tu viaje.", "No more online bookings this month: call about your trip.") : E2("No reserva en To’Latino: llama para tu viaje.", "No To’Latino bookings: call about your trip.")} ${v.linea}`}</p> : null}
      {lic.length ? <Caja t={E2("Licencia", "License")} pantalla="Resumen · datos del viaje"><Puntos L={lic} /></Caja> : null}
    </>} />;
}

export function ViHojaL({ v }: { v: Vi }) {
  const { tp, E2, es, nm } = v;
  if (!v.hoja) return null;
  const s = tp.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const P = precioTrans(s, es), meta = metaTrans(s, es), cot = s.k === "cotiza";
  const pago = s.permiso === "llama" ? E2("Se pide llamando: el negocio te dice cuándo puede.", "Request it by phone: the business tells you when it can.") : cot ? E2("Mandas fotos y te dan el precio cerrado. No se cobra nada hasta que lo aceptes.", "Send photos and get a fixed price. Nothing is charged until you accept it.")
    : s.gratis ? E2("Es gratis: no se cobra nada ni se pide tarjeta.", "It is free: nothing is charged and no card is needed.")
    : !tp.cobra ? E2("Le pagas directo al negocio: en la app no se cobra nada.", "You pay the business directly: nothing is charged in the app.")
    : tp.enLugar ? E2("Al reservar no se cobra nada ni se pide tarjeta: pagas en el lugar.", "Nothing is charged when you book and no card is needed: you pay in person.")
    : E2("Se retiene en tu tarjeta al reservar y se cobra cuando confirman. Si no sale o no confirman, se libera completo.", "Held on your card when you book and charged once they confirm. If it does not run or they do not confirm, it is fully released.");
  const enApp = tp.booking && !(cot && tp.cotOff) && s.permiso === "ok";
  const go = () => { if (!enApp) return v.llamar(); v.router.push(`/n/${tp.negocio.id}/viaje?s=${s.id}`); };
  const cta = s.permiso === "llama" ? E2("Llamar", "Call") : !enApp ? E2("Llama para reservar", "Call to book") : s.k === "caja" ? E2("Enviar una caja", "Send a box") : cot ? E2("Pedir precio cerrado", "Get a fixed price") : E2("Reservar", "Book");
  const ruta = [s.from ? nm(s.from) : "", s.to ? nm(s.to) : ""].filter(Boolean).join(" → ");
  const bags = tp.h?.bags && s.k === "asiento" ? `${E2(`${tp.h.bags} maletas incluidas`, `${tp.h.bags} bags included`)}${tp.h.extraBag != null ? E2(`, la extra ${usd(tp.h.extraBag)}`, `, extra bag ${usd(tp.h.extraBag)}`) : ""}` : "";
  return (
    <HojaSvc es={es} pantalla="Servicio · Transporte" t={nm(s.name)} foto={s.foto ?? tp.negocio.foto} cerrar={v.cerrar} pie={{ k: E2("Precio cerrado", "Fixed price"), v: P.l, cta, al: go, ic: !enApp ? "phone" : s.k === "caja" ? "bag" : "calendar" }}>
      <Precio v={P.l} s={P.s ? enFrase(P.s) : null} />
      {nm(s.desc) ? <p className="lc-gris">{nm(s.desc)}</p> : null}
      {ruta || meta ? <Caja>{ruta ? <b>{ruta}{s.dmin ? `, ${Math.floor(s.dmin / 60)} h${s.dmin % 60 ? ` ${s.dmin % 60} min` : ""}` : ""}</b> : null}{meta ? <p className="lc-gris">{enFrase(meta)}</p> : null}</Caja> : null}
      {s.inc.length > 0 ? <Caja t={E2("El precio incluye", "The price includes")} pantalla="Servicio · incluye"><Puntos L={s.inc.map((z) => nm(z))} /></Caja> : null}
      {bags ? <Aviso ic="bag" t={bags} /> : null}
      <Aviso ic={cot ? "image" : "dollar"} t={`${pago} ${v.linea}`} />
    </HojaSvc>
  );
}
