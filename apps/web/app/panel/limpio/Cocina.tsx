"use client";
/* Comida, panel nuevo · La cocina por estación (Pedidos › Cocina) y el ticket, como en el dibujo de la tanda 2. La cocina ve platos, notas y alergia: lo que manda lib/cocina-estaciones.ts.
   Las horas y «hoy» son siempre los de la ciudad del negocio (d.hoy.tz). */
import { useEffect, useState } from "react";
import { BotonLimpio, ChipsLimpios, CuentaLimpia, frase, GruposLimpios, HojaAparte, IconoLimpio, PanelBloquesLimpio, PiezaLimpia, TarjetaCocina, type GrupoPapel, type PiezaPapel } from "@tolatino/ui/limpio";
import type { Cocina, PedidoCocina, Pieza, Ticket } from "@/lib/cocina-estaciones";
import { abre } from "@/lib/equipo-partes";
import { esApp } from "@/lib/nativo/puente";
import { nombreVisible } from "@/lib/textos-cuenta";
import type { Ctx } from "../Panel";
import type { Res } from "../acciones";
import { cocinaHecha } from "../acciones-comida";
import { ticketLeer } from "../acciones-ticket";
import { alergiaLinea } from "../AlergiaPanel";
import { paso } from "../Pedidos";
import { candadoPro } from "../pro-cta";
import { usd2 } from "./nombres";

const reloj = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${h! % 12 || 12}:${String(m).padStart(2, "0")} ${h! > 11 ? "PM" : "AM"}`; };
const horaDe = (c: Ctx, iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: c.d.hoy.tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const juntaOpc = (c: Ctx, O: Pieza["opciones"]) => O.map((o) => `${o.n > 1 ? `${o.n} ` : ""}${c.es ? o.t.es : o.t.en || o.t.es}`).join(", ");
const nom = (c: Ctx, n: { es: string; en: string }) => (c.es ? n.es : n.en || n.es);
const papel = (c: Ctx, p: Pieza): PiezaPapel => ({ t: `${p.q} ${nom(c, p.nombre)}`, o: [p.de ? nom(c, p.de) : "", juntaOpc(c, p.opciones)].filter(Boolean).join(", "), n: p.nota ?? "" });

/* En computadora un pedido abierto ocupa la cocina: al pedirla se cierra (volver, sin otra entrada en «atrás»). */
export function ChipsCocina({ c }: { c: Ctx }) {
  return <ChipsLimpios items={([[false, c.E2("Pedidos", "Orders")], [true, c.E2("Cocina", "Kitchen")]] as const).map(([v, l]) => ({ k: String(v), l, on: !!c.ui.co === v, onClick: () => { c.setUi({ co: v, coE: "" }); if (v && c.ruta.det) c.closeDet(); } }))} />;
}

export function VistaCocina({ c, cocina }: { c: Ctx; cocina: Cocina }) {
  const { E2 } = c, E = (c.ui.coE as string | undefined) ?? "", S = cocina.estaciones;
  const [mal, setMal] = useState<{ es: string; en: string } | null>(null), [ahora, setAhora] = useState(c.ahora);
  useEffect(() => { setAhora(Date.now()); const i = setInterval(() => setAhora(Date.now()), 15_000); return () => clearInterval(i); }, []);
  if (!cocina.pro) return <PanelBloquesLimpio bloques={[candadoPro(c, E2("Esto viene con Pro", "This comes with Pro"), E2("Cada estación ve solo sus platos y marca lo que terminó. Sin Pro, la cocina sigue viendo los pedidos enteros.", "Each station sees only its items and marks what’s done. Without Pro, the kitchen still sees whole orders."))]} atras="" />;
  const P = cocina.pedidos, nombreE = (id: string | null) => (id ? S.find((e) => e.id === id)?.nombre ?? "General" : "General");
  const tiene = (x: PedidoCocina, id: string | null) => x.estaciones.some((e) => e.id === id), hecha = (x: PedidoCocina, id: string | null) => !!x.estaciones.find((e) => e.id === id)?.hecha;
  const faltanDe = (id: string | null) => P.filter((x) => tiene(x, id) && !hecha(x, id)).length;
  const todo = !E, sola = E === "-" ? null : E, vista = P.filter((x) => todo || tiene(x, sola));
  const L = todo ? vista : [...vista].sort((a, b) => Number(hecha(a, sola)) - Number(hecha(b, sola)));
  const chips = [["", E2("Todo", "All"), P.length] as const, ...S.map((e) => [e.id, e.nombre, faltanDe(e.id)] as const), ...(P.some((x) => tiene(x, null)) ? [["-", "General", faltanDe(null)] as const] : [])];
  const toca = (x: PedidoCocina, v: boolean) => {
    let bien = false;
    void c.run(async () => { const r = await cocinaHecha(c.d.id, { numero: x.numero, estacion: sola, hecha: v }); if (!r.ok) { setMal(r.mensaje); return { ok: true } as Res; } bien = true; setMal(null); return r; },
      () => (bien && v ? E2(`${nombreE(sola)} terminó lo suyo del #${x.numero}`, `${nombreE(sola)} finished its part of #${x.numero}`) : undefined));
  };
  const boton = (x: PedidoCocina) => {
    if (!todo) { const ya = hecha(x, sola); return { l: ya ? E2("Deshacer", "Undo") : E2("Hecho", "Done"), v: ya ? "secondary" : "primary", off: c.pending, onClick: () => toca(x, !ya) }; }
    // El mismo paso de siempre. Un delivery que lleva tu equipo no se marca listo (sale en camino, desde el pedido): ahí no hay botón.
    const f = c.ped?.hoy?.vivos?.find((z) => z.numero === x.numero);
    if (!f || (S.length && !x.todas) || (f.modo === "Delivery" && f.lleva !== "doordash" && !f.encargo)) return undefined;
    return { l: E2("Está listo", "It’s ready"), v: "primary", off: c.pending, onClick: () => paso(c, f, "listo") };
  };
  // Delivery que lleva tu equipo: no hay botón; tocar la tarjeta abre el pedido, que es donde sale en camino.
  const delEquipo = (x: PedidoCocina) => { const f = todo ? c.ped?.hoy?.vivos?.find((z) => z.numero === x.numero) : undefined; return f && f.modo === "Delivery" && f.lleva !== "doordash" && !f.encargo
    ? { l: E2("Lo entrega tu equipo. Toca para abrir el pedido.", "Your team delivers it. Tap to open the order."), onClick: () => c.det(`ped:${x.numero}`) } : undefined; };
  const grupos = (x: PedidoCocina): GrupoPapel[] => [...S.map((e) => e.id as string | null), null].filter((id) => (todo || id === sola) && tiene(x, id))
    .map((id) => ({ k: id ?? "-", t: todo && S.length ? `${nombreE(id)}: ${hecha(x, id) ? E2("hecho", "done") : E2("falta", "not yet")}` : undefined, ps: x.piezas.filter((p) => p.estacion === id).map((p) => papel(c, p)) }));
  return (<>
    {S.length ? <ChipsLimpios corre items={chips.map(([id, l, n]) => ({ k: id || "*", l, n: n || "", on: E === id, onClick: () => { setMal(null); c.setUi({ coE: id }); } }))} /> : null}
    {mal ? <p className="lm-mal" role="alert">{nom(c, mal)}</p> : null}
    {L.length ? null : <div className="lm-vac"><IconoLimpio k="menu" n={64} /><b>{P.length ? E2(`${nombreE(sola)} no tiene nada pendiente`, `Nothing waiting for ${nombreE(sola)}`) : E2("No hay nada en la cocina", "Nothing in the kitchen")}</b><p>{P.length ? E2("Cuando entre un plato suyo, sale aquí.", "When one of its items comes in, it shows here.") : E2("Cuando aceptes un pedido, sale aquí.", "When you accept an order, it shows here.")}</p></div>}
    <div className="lm-gd lm-coc">{L.map((x) => { const a = Date.parse(x.aceptado), z = Date.parse(x.listoIso), min = Math.max(1, Math.ceil((z - ahora) / 60000));
      return <TarjetaCocina key={x.numero} num={`#${x.numero}`} hora={E2(`En ${min} min`, `In ${min} min`)} modo={`${x.modo === "delivery" ? "Delivery" : E2("Recoger", "Pickup")}, ${horaDe(c, x.listoIso)}`} pct={z > a ? Math.min(98, 5 + 95 * (ahora - a) / (z - a)) : 98}
        alergia={x.alergia ? frase(alergiaLinea(c, x.alergia)) : undefined} grupos={grupos(x)} nota={x.nota} hecho={!todo && hecha(x, sola)} boton={boton(x)} abrir={delEquipo(x)} />; })}</div>
    {!S.length && P.length && abre(c.d, "cat") ? <><p className="lm-in">{E2("Todo sale junto porque no tienes estaciones.", "Everything shows together because you have no stations.")}</p><button type="button" className="lm-lk" onClick={() => { c.setUi({ mTab: "cocina" }); c.go("mod", "menu"); }}>{E2("Crear estaciones", "Create stations")}</button></> : null}
  </>);
}

/* Dos hojas: la de cocina (sin nombre ni dinero) y la de la bolsa (quién lo recibe y el total; nunca teléfono ni dirección). Al imprimir sale solo la hoja (limpio.css). */
export function HojaTicket({ c, numero, cerrar }: { c: Ctx; numero: string; cerrar: () => void }) {
  const { E2, es } = c, [t, setT] = useState<Ticket | null>(null), [bolsa, setBolsa] = useState(false), [app, setApp] = useState(true);
  useEffect(() => { setApp(esApp()); let vivo = true; ticketLeer(c.d.id, numero).then((r) => { if (!vivo) return; if (r) setT(r); else cerrar(); }, () => { if (vivo) cerrar(); }); return () => { vivo = false; }; }, [c.d.id, numero]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null;
  const [dia, hora] = t.listo.split(" "), hoy = new Intl.DateTimeFormat("en-CA", { timeZone: c.d.hoy.tz }).format(new Date(c.ahora));
  const fecha = dia === hoy ? E2("hoy", "today") : new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dia}T12:00:00Z`));
  const modo = t.modo === "delivery" ? "Delivery" : E2("Recoger", "Pickup"), listo = E2(`${modo}. Listo a las ${reloj(hora!)}, ${fecha}.`, `${modo}. Ready at ${reloj(hora!)}, ${fecha}.`);
  const alergia = t.alergia ? <div className="lm-nt" data-t="danger"><span>{frase(alergiaLinea(c, t.alergia))}</span></div> : null;
  const S = [...new Set(t.piezas.map((p) => p.estacion))], nombres = c.comida?.cocina?.estaciones ?? [];
  // Las estaciones solo se nombran si la pantalla las tiene (la cocina abierta con Pro); si no, la hoja va entera.
  const gr: GrupoPapel[] = nombres.length ? [...nombres.map((e) => e.id), null].filter((id) => S.includes(id)).map((id) => ({ k: id ?? "-", t: S.length > 1 ? nombres.find((e) => e.id === id)?.nombre ?? "General" : undefined, ps: t.piezas.filter((p) => p.estacion === id).map((p) => papel(c, p)) }))
    : [{ k: "-", ps: t.piezas.map((p) => papel(c, p)) }];
  const cta: [string, string, boolean?][] = ([[E2("Comida", "Food"), t.sub], [E2("Descuentos", "Discounts"), -t.descuento], ["Delivery", t.envio], [E2("Impuesto", "Tax"), t.impuesto], [E2("Propina", "Tip"), t.propina], [E2("Cargos", "Fees"), t.cargos]] as [string, number][])
    .filter((z) => z[1]).map(([l, v]) => [l, v < 0 ? `−${usd2(-v)}` : usd2(v)] as [string, string]);
  cta.push([t.pagado ? E2("Pagado con tarjeta", "Paid by card") : E2("Cobrar en efectivo", "Collect in cash"), usd2(t.total), true]);
  return (
    <HojaAparte l="Ticket" titulo="Ticket" cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} pie={app ? undefined : <BotonLimpio v="primary" grande onClick={() => window.print()}>{E2("Imprimir", "Print")}</BotonLimpio>}>
      <ChipsLimpios items={([[false, E2("Para la cocina", "For the kitchen")], [true, E2("Para la bolsa", "For the bag")]] as const).map(([v, l]) => ({ k: String(v), l, on: bolsa === v, onClick: () => setBolsa(v) }))} />
      <div className="lm-tk">
        {bolsa ? <>
          <h2>{t.nombre ? nombreVisible(t.nombre, es).split(" ")[0] : `#${t.numero}`}</h2><p className="lm-sb">{t.negocio}. #{t.numero}</p><p className="lm-sb">{listo}</p>{alergia}
          <div>{t.lineas.map((l, i) => <PiezaLimpia key={i} p={{ t: `${l.q} ${nom(c, l.nombre)}`, o: juntaOpc(c, l.opciones), n: l.nota ?? "", v: usd2(l.cents) }} />)}</div>
          <CuentaLimpia filas={cta} />
        </> : <>
          <h2>#{t.numero}</h2><p className="lm-sb">{listo}</p>{alergia}
          <GruposLimpios gr={gr} />
          {t.nota ? <div className="lm-nt" data-t="warn"><span>{t.nota}</span></div> : null}
        </>}
      </div>
      <p className="lm-in">{bolsa ? E2("Lleva el nombre de quien lo recibe, sin teléfono ni dirección.", "Shows the recipient’s name, without phone or address.") : E2("Sin nombre, teléfono ni precios.", "No name, phone or prices.")}</p>
    </HojaAparte>);
}
