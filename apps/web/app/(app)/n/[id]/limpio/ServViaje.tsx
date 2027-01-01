"use client";
/* 30 dic (MG) · Transporte en la página nueva: precio cerrado con lo que incluye, la próxima salida y la licencia. El gancho (useViaje) es el de Viaje.tsx; el servidor decide. */
import { metaTrans, precioTrans } from "@/lib/transporte-comun";
import { usd } from "@/lib/dinero-comun";
import { fechaEn } from "@/lib/zona";
import { viDatos, viNota, type Vi } from "../Viaje";
import { enLinea, Incluye, juntar, Kaj, Kv, PieServ, trasPrecio } from "./ExtraServ";
import { Aviso, HojaSvc, PestServicio, Precio, type FilaD } from "./PestServicio";

const hora = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
const dura = (m: number) => [m >= 60 ? `${Math.floor(m / 60)} h` : "", m % 60 ? `${m % 60} min` : ""].filter(Boolean).join(" ");
/* Lo primero del Resumen: la próxima salida con asientos de cada ruta (la calcula el servidor) y, en una línea, sus licencias. */
export function SalidasDeViaje({ v }: { v: Vi; ir: (tab: string) => void }) {
  const { E2, tp, nm, es } = v, L = tp.servicios.filter((s) => s.k === "asiento" && s.prox && s.prox.quedan > 0).sort((a, b) => Number(b.prox!.hoy) - Number(a.prox!.hoy) || a.prox!.m - b.prox!.m);
  const a = [...new Set(L.map((s) => (s.to ? nm(s.to) : "")))], uno = a.length === 1 && a[0] ? a[0] : "", s0 = L[0], igual = L.every((s) => s.dmin === s0?.dmin && (s.from ? nm(s.from) : "") === (s0?.from ? nm(s0.from) : ""));
  const x = s0 && igual ? [s0.from ? E2(`Desde ${nm(s0.from)}`, `From ${nm(s0.from)}`) : "", s0.dmin ? dura(s0.dmin) : ""].filter(Boolean).join(", ") : "", fechaL = (d: string) => fechaEn(d, es, null, { day: "numeric", month: "short", year: "numeric" });
  const lic = tp.lic.map((l) => `${nm(l.titulo)}${l.vence ? E2(`, vence el ${fechaL(l.vence)}`, `, expires ${fechaL(l.vence)}`) : ""}`), rev = v.notes.find(([ic]) => ic === "shield")?.[1] ?? "";
  if (!L.length && !lic.length && !rev && v.pro) return null;
  return <div className="lcs-pz">{L.length ? <Kaj pantalla="Resumen · próximas salidas" t={uno ? E2(`Próximas salidas a ${uno}`, `Next departures to ${uno}`) : E2("Próximas salidas", "Next departures")} x={x ? `${x}.` : undefined}>
    {L.map((s) => { const p = s.prox!, app = tp.booking && s.permiso === "ok", q = p.quedan === 1 ? E2("Queda 1 asiento", "1 seat left") : E2(`Quedan ${p.quedan} asientos`, `${p.quedan} seats left`), y = <><span><b>{`${p.hoy ? E2("Hoy", "Today") : E2("Mañana", "Tomorrow")}, ${hora(p.m)}`}</b>{uno ? null : <small>{s.to ? nm(s.to) : nm(s.name)}</small>}<small data-cer={p.quedan < 3 ? "" : undefined}>{q}</small></span></>;
      return app || tp.negocio.telefono ? <button key={s.id} type="button" className="lcs-gru" onClick={() => (app ? v.router.push(`/n/${tp.negocio.id}/viaje?s=${s.id}`) : v.llamar())}>{y}<span className="lc-b2">{app ? E2("Reservar", "Book") : E2("Llamar", "Call")}</span></button> : <div key={s.id} className="lcs-gru">{y}</div>; })}</Kaj> : null}
    {lic.length || rev || !v.pro ? <p className="lc-gris" data-screen-label="Resumen · licencia">{[lic.length === 1 ? E2(`Licencia verificada por To’Latino: ${lic[0]}.`, `License verified by To’Latino: ${lic[0]}.`) : lic.length ? E2(`Licencias verificadas por To’Latino: ${lic.join("; ")}.`, `Licenses verified by To’Latino: ${lic.join("; ")}.`) : "", rev, v.pro ? "" : viNota(v)].filter(Boolean).join(" ")}</p> : null}</div>;
}
/* Una fila como el modelo: qué es y «$35 por persona»; toda la fila abre la hoja. */
export const filaViaje = (v: Vi) => (it: Vi["top"][number]): FilaD => { const { tp, es, nm } = v, s = tp.servicios.find((x) => x.id === it.id)!, P = precioTrans(s, es), des = nm(s.desc), tras = /^(POR|PER) /.test(P.s);
  return { id: it.id, nombre: it.name, foto: it.foto, precio: tras ? `${P.l} ${trasPrecio(P.s)}` : P.l, desc: juntar(des, [tras || !P.s || des.toLowerCase().includes(enLinea(P.s).toLowerCase()) ? "" : enLinea(P.s), des ? "" : enLinea(metaTrans(s, es))].filter(Boolean).join(". ")), al: v.pro ? () => v.abrir(it.id) : undefined }; };
export function ViTabL({ v, desk }: { v: Vi; desk: boolean }) {
  const { E2, tp } = v, d = viDatos(v), peajes = tp.servicios.length > 0 && tp.servicios.every((s) => s.inc.some((z) => /peaje|toll/i.test(`${z.es} ${z.en}`)));
  return <div className="lcs-fotos"><PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={v.es} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(filaViaje(v)) }))}
    despues={<PieServ es={v.es} leg={peajes ? E2("El precio es cerrado: incluye los peajes.", "The price is fixed: it includes tolls.") : tp.servicios.length > 0 && tp.servicios.every((s) => s.k === "caja") ? E2("El precio es cerrado: incluye lo que dice cada caja.", "The price is fixed: it includes what each box lists.")
      : tp.servicios.some((s) => s.k === "caja") ? E2("El precio es cerrado: incluye lo que dice cada servicio.", "The price is fixed: it includes what each service lists.") : E2("El precio es cerrado: incluye lo que dice cada viaje.", "The price is fixed: it includes what each trip lists.")} notas={[...(v.pro ? [] : [viNota(v)]), ...v.notes.map(([, t]) => t)]} d={{ pasos: [], facts: d.facts.filter(([ic]) => (v.pro ? ic !== "dollar" : ic === "shield")) }} />} /></div>;
}

export function ViHojaL({ v }: { v: Vi }) {
  const { tp, E2, es, nm } = v;
  if (!v.hoja) return null;
  const s = tp.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const P = precioTrans(s, es), cot = s.k === "cotiza";
  const pago = s.permiso === "llama" ? E2("Se pide llamando: el negocio te dice cuándo puede.", "Request it by phone: the business tells you when it can.") : cot ? E2("Mandas fotos y te dan el precio cerrado. No se cobra nada hasta que lo aceptes.", "Send photos and get a fixed price. Nothing is charged until you accept it.")
    : s.gratis ? E2("Es gratis: no se cobra nada ni se pide tarjeta.", "It is free: nothing is charged and no card is needed.")
    : !tp.cobra ? E2("Le pagas directo al negocio: en la app no se cobra nada.", "You pay the business directly: nothing is charged in the app.")
    : tp.enLugar ? E2("Al reservar no se cobra nada ni se pide tarjeta: pagas en el lugar.", "Nothing is charged when you book and no card is needed: you pay in person.")
    : E2("Se retiene en tu tarjeta al reservar y se cobra cuando confirman. Si no sale o no confirman, se libera completo.", "Held on your card when you book and charged once they confirm. If it does not run or they do not confirm, it is fully released.");
  const enApp = tp.booking && !(cot && tp.cotOff) && s.permiso === "ok";
  const go = () => { if (!enApp) return v.llamar(); v.router.push(`/n/${tp.negocio.id}/viaje?s=${s.id}`); };
  const cta = s.permiso === "llama" ? E2("Llamar", "Call") : !enApp ? E2("Llama para reservar", "Call to book") : s.k === "caja" ? E2("Mandar una caja", "Send a box") : cot ? E2("Pedir precio", "Get a price") : E2("Reservar", "Book");
  const ruta = [s.from ? nm(s.from) : "", s.to ? nm(s.to) : ""].filter(Boolean);
  const sale = s.sal.length ? s.sal.map((h) => hora(h * 60)).join(", ") : "", kv: [string, string][] = [...(ruta.length ? [[E2("Ruta", "Route"), ruta.join(E2(" a ", " to "))] as [string, string]] : []), ...(sale ? [[E2("Sale", "Departs"), sale] as [string, string]] : []), ...(s.prox?.quedan ? [[E2("Próxima", "Next"), `${s.prox.hoy ? E2("hoy", "today") : E2("mañana", "tomorrow")}, ${hora(s.prox.m)}, ${E2(`quedan ${s.prox.quedan}`, `${s.prox.quedan} left`)}`] as [string, string]] : []), ...(s.dmin ? [[E2("Dura", "Takes"), dura(s.dmin)] as [string, string]] : [])], espera = metaTrans({ ...s, sal: [], prox: null, inc: [], wait: s.inc.some((z) => /espera|wait/i.test(z.es)) ? null : s.wait }, es);
  const bags = tp.h?.bags && s.k === "asiento" ? `${E2(`${tp.h.bags} maletas incluidas`, `${tp.h.bags} bags included`)}${tp.h.extraBag != null ? E2(`, la extra ${usd(tp.h.extraBag)}`, `, extra bag ${usd(tp.h.extraBag)}`) : ""}` : "";
  return (
    <HojaSvc es={es} pantalla="Servicio · Transporte" t={nm(s.name)} foto={s.foto ?? tp.negocio.foto} cerrar={v.cerrar} pie={{ cta, al: go, ic: !enApp ? "phone" : s.k === "caja" ? "bag" : "calendar" }}>
      {nm(s.desc) ? <p className="lcs-des">{nm(s.desc)}</p> : null}
      <Precio v={P.l} s={[P.s, espera].filter(Boolean).map(enLinea).join(". ") || null} />
      {kv.length ? <Kv L={kv} /> : null}
      <Incluye t={E2("Incluye", "Includes")} L={s.inc.map((z) => nm(z))} />
      {bags ? <Aviso ic="bag" t={bags} /> : null}
      <Aviso ic={cot ? "image" : "dollar"} t={`${pago} ${v.linea}`} />
    </HojaSvc>
  );
}
