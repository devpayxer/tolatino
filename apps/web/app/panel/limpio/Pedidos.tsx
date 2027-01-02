"use client";
/* 28 dic (LU) · Panel nuevo › Pedidos: la lista de lo que está en marcha y el pedido al lado (en el teléfono, uno u otro). Todo lo que se puede hacer sale de los bloques de siempre
   (Pedidos.tsx, MercadoPanel.tsx, Apartados.tsx), con sus permisos y sus condiciones: aquí solo se colocan. */
import { volviendo } from "@/lib/volver-atras";
import { useEffect, useState, type ReactNode } from "react";
import type { PanelAccion as Accion, PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { AvanceLimpio, BotonLimpio, conCentavos, frase, IconoLimpio, PanelBloquesLimpio, PasosLimpio, Trazo } from "@tolatino/ui/limpio";
import { abre } from "@/lib/equipo-partes";
import { marcadoDe } from "@/lib/pedido-minutos-comun";
import { nombreVisible } from "@/lib/textos-cuenta";
import type { FilaViva } from "@/lib/pedidos";
import type { Ctx } from "../Panel";
import { alergiaLinea } from "../AlergiaPanel";
import { hoyApartados } from "../Apartados";
import { hoyMercado } from "../MercadoPanel";
import { hoyTablero, pedidosEsperan } from "../Pedidos";
import { tieneCobros } from "../cobros-permiso";
import { usd2 } from "./nombres";
import { ChipsCocina, HojaTicket, VistaCocina } from "./Cocina";

type Bs = (Bloque | null)[];
type De<T extends Bloque["type"]> = Extract<Bloque, { type: T }>;
const GRUPOS = ["nuevos", "preparando", "listos", "camino"] as const;
type Grupo = (typeof GRUPOS)[number];
type Linea = { det: string; g: Grupo | "ya"; n: string; t: string; sub: string; li: string; al?: string; va?: [string, string] | null };

/* Frases seguidas: la que viene vacía no deja un punto suelto. */
export const junta = (...f: string[]) => f.filter(Boolean).join(". ");
export const comoLlega = (c: Ctx, x: FilaViva) => {
  const { E2 } = c, h = x.programado ?? (x.st === "ok" && x.va ? horaDe(c, x.va[1]) : x.recoge ?? null);
  return x.modo === "Delivery" ? `Delivery${x.mi != null ? `, ${x.mi} mi` : ""}` : `${E2("Recoger", "Pickup")}${h ? `, ${h}` : ""}`;
};
const horaDe = (c: Ctx, iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: c.d.hoy.tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const avance = (va: [string, string], ahora: number) => { const a = Date.parse(va[0]), b = Date.parse(va[1]); return b > a ? ((ahora - a) / (b - a)) * 100 : 100; };

function lineas(c: Ctx): Linea[] {
  const { E2, es } = c, L: Linea[] = [];
  for (const x of c.ped?.hoy?.vivos ?? []) {
    const al = x.trae?.alergia === "negocio" ? E2("Petición de alergia: ábrelo para contestar", "Allergy request: open it to answer") : x.trae?.alergia ? E2("Propusiste un cambio. Espera al cliente", "You suggested a change. Waiting on the client")
      : x.trae?.peticion ? frase(alergiaLinea(c, x.trae.peticion)) : x.vaTarde ? E2("Va tarde", "Running late") : x.falta ? E2("Falta quien lo lleve", "Needs someone to take it") : undefined;
    L.push({ det: `ped:${x.numero}`, g: x.st === "pend" ? "nuevos" : x.st === "ok" ? "preparando" : x.st === "ready" ? "listos" : "camino", n: nombreVisible(x.who, es), t: usd2(x.amt),
      sub: x.encargo ? `${es ? x.encargo.dia.es : x.encargo.dia.en}, ${x.encargo.hora}` : `${comoLlega(c, x)}${x.lleva === "doordash" ? E2(", con DoorDash", ", with DoorDash") : x.lleva === "ext" ? E2(", con una app externa", ", with an external app") : x.rep ? E2(`. Lo lleva ${x.rep}`, `. ${x.rep} is taking it`) : ""}`, li: es ? x.lineas.es : x.lineas.en, al, va: x.st === "pend" || x.st === "ok" ? x.va : null }); // sin botón: se acepta en Inicio o dentro del pedido, como en el modelo
  }
  // Mercado y apartados: el estado y su frase son los de sus propias filas.
  const filas = (bs: Bloque[]) => new Map(bs.flatMap((b) => (b.type === "rows" ? b.items.map((f): [string, Fila] => [String(f.key), f]) : [])));
  const M = c.mped?.hoy ?? [], fm = M.length ? filas(hoyMercado(c)) : null;
  for (const x of M) L.push({ det: `merc:${x.numero}`, g: x.st === "pending" ? "nuevos" : x.st === "done" ? "ya" : x.detalle === "listo" ? "listos" : x.detalle === "camino" ? "camino" : "preparando", n: x.who, t: usd2(x.est),
    sub: `${x.modo === "delivery" ? "Delivery" : E2("Recoger", "Pickup")}, ${x.cuando}`, li: junta(`${x.n} ${x.n === 1 ? E2("artículo", "item") : E2("artículos", "items")}`, frase(fm?.get(x.numero)?.tag ?? "")) });
  const A = c.citas?.apartados ?? [], fa = A.length ? filas(hoyApartados(c)) : null;
  for (const x of A) { const f = fa?.get(x.numero), partes = String(f?.s ?? "").split(" · ").slice(1);
    L.push({ det: `apt:${x.numero}`, g: x.st === "pending" || x.st === "change_proposed" ? "nuevos" : x.st === "done" ? "ya" : x.etapa === "on_the_way" ? "camino" : x.etapa === "ready" || (!x.ship && !x.encargo) ? "listos" : "preparando",
      n: x.cliente, t: usd2(x.tot), sub: `${x.n} ${x.n === 1 ? E2("artículo", "item") : E2("artículos", "items")}${partes.length ? `, ${partes.join(", ")}` : ""}`, li: frase(f?.tag ?? "") }); }
  return L;
}

const BUSCANDO = /[?&](h|q|m|l|p|antes)=/;
export function ListaPedidos({ c, extra }: { c: Ctx; extra: Bs }) {
  const { E2 } = c, H = c.ped?.hoy, tablero = !!H && BUSCANDO.test(c.consulta ?? ""), L = lineas(c), ya = L.filter((x) => x.g === "ya");
  const nom: Record<Grupo, string> = { nuevos: E2("Nuevos", "New"), preparando: E2("Preparando", "Preparing"), listos: E2("Listos", "Ready"), camino: E2("En camino", "On the way") };
  const Fila1 = (x: Linea) => (
    <button key={x.det} type="button" className="lm-or" data-nuevo={x.g === "nuevos" ? "" : undefined} aria-current={c.ruta.det === x.det ? "true" : undefined} onClick={() => c.det(x.det)}>
      <span className="lm-fl"><b>{x.n}</b><b>{x.t}</b></span><p>{x.sub}</p>{x.li ? <p>{x.li}</p> : null}{x.al ? <p className="lm-al">{x.al}</p> : null}
      {x.va ? <AvanceLimpio pct={x.g === "nuevos" ? 100 - avance(x.va, c.ahora) : avance(x.va, c.ahora)} ambar={x.g === "nuevos"} /> : null}
    </button>);
  if (tablero) return <div className="lm-pad" style={{ display: "flex", flexDirection: "column", gap: 14 }}><button type="button" className="lm-lk" onClick={() => volviendo(() => c.nav(`/panel/${c.d.id}/hoy/pedidos`))}><Trazo d="atras" /> {E2("Lo que está en marcha", "In progress")}</button>
    <PanelBloquesLimpio bloques={hoyTablero(c).filter((b) => b?.type !== "group")} atras={E2("Atrás", "Back")} /></div>;
  const vivos = L.length - ya.length, nYa = H?.cuentas.hechos ?? 0, resto = extra.filter((b): b is Bloque => !!b);
  const pinta = (B: Bloque[]) => (B.length ? <div className="lm-pad" style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloquesLimpio bloques={B} atras={E2("Atrás", "Back")} /></div> : null);
  return (<>
    {pinta(resto.filter((b) => b.type === "note"))}
    {vivos ? GRUPOS.map((g) => { const x = L.filter((z) => z.g === g); return x.length ? <section key={g} aria-label={nom[g]}><h2 className="lm-gp">{nom[g]} {x.length}</h2>{x.map(Fila1)}</section> : null; })
      : pedidosEsperan(c) ? null : <div className="lm-vac"><IconoLimpio k="pedidos" n={64} /><b>{E2("No hay nada pendiente", "Nothing pending")}</b><p>{E2("Te avisamos al instante cuando llegue algo.", "We alert you the moment something arrives.")}</p></div>}
    {H ? <div className="lm-pad" style={{ paddingTop: 8 }}><button type="button" className="lm-lk" onClick={() => c.nav(`/panel/${c.d.id}/hoy/pedidos?h=hechos`)}>{nYa ? E2(`Ver terminados hoy (${nYa})`, `See finished today (${nYa})`) : E2("Buscar un pedido", "Find an order")}</button></div> : null}
    {ya.length ? <><div className="lm-pad" style={{ paddingTop: 8 }}><button type="button" className="lm-lk" aria-expanded={!!c.ui.ya} onClick={() => c.setUi({ ya: !c.ui.ya })}>{E2(`Ver terminados hoy (${ya.length})`, `See finished today (${ya.length})`)}</button></div>{c.ui.ya ? ya.map(Fila1) : null}</> : null}
    {pinta(resto.filter((b) => b.type !== "note"))}
  </>);
}

/* Cuánto queda para contestar, segundo a segundo. Antes de montar usa el reloj de la página (lib/ahora.tsx), para que el servidor y el navegador digan lo mismo. */
function Contesta({ c, va }: { c: Ctx; va: [string, string] }) {
  const [t, setT] = useState(c.ahora);
  useEffect(() => { setT(Date.now()); const i = setInterval(() => setT(Date.now()), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.round((Date.parse(va[1]) - t) / 1000)), l = s >= 3600 ? horaDe(c, va[1]) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return <AvanceLimpio ambar pct={100 - avance(va, t)} t={s >= 3600 ? c.E2(`Contesta antes de las ${l}`, `Reply before ${l}`) : c.E2(`Contesta en ${l}`, `Reply within ${l}`)} />;
}

/* «¿En cuánto está listo?»: como en el modelo. Si faltan más de 45 minutos sale primero el tiempo que ya se calculó, marcado. */
function EnCuantoEsta({ c }: { c: Ctx }) {
  const x = c.ped!.det!, q = x.enCuanto; if (!q) return null;
  const k = `min:${x.numero}`, m = marcadoDe(q), on = (c.ui[k] as number | undefined) ?? m;
  return <PanelBloquesLimpio bloques={[{ type: "chips", k: c.E2("¿En cuánto está listo?", "How soon is it ready?"), items: [...(m ? [] : [0]), ...q.min].map((n) => ({ l: `${n || q.falta} min`, v: on === n ? "selected" : "filter", onClick: () => c.setUi({ [k]: n }) })) }]} atras="" />;
}

const clic = (a: Accion | undefined, c: Ctx) => ({ disabled: c.pending || a?.off, onClick: () => a?.onClick?.() });
/* «Quién lo lleva»: quien ya lo tiene, la oferta abierta o a quién dárselo. */
function Quien({ c, bs }: { c: Ctx; bs: Bloque[] }) {
  const { E2 } = c, de = (k: string) => bs.find((b) => b.lim === k), lleva = de("lleva") as De<"rows"> | undefined, oferta = de("oferta") as De<"note"> | undefined, ofrece = de("ofrece") as De<"acts"> | undefined, quien = de("quien") as De<"rows"> | undefined, nadie = de("nadie") as De<"note"> | undefined;
  if (!lleva && !oferta && !quien && !nadie) return null;
  if (lleva) { const x = lleva.items[0]!, a = x.acts?.[0]; return (
    <div className="lm-qui"><div className="lm-es"><IconoLimpio k="entrega" n={34} /><span className="lm-tx"><b>{E2(`Lo lleva ${x.t}`, `${x.t} is taking it`)}</b>{x.s ? <p>{x.s}</p> : null}</span>{a ? <BotonLimpio {...clic(a, c)}>{a.l}</BotonLimpio> : null}</div></div>); }
  return (
    <div className="lm-qui" data-falta=""><div className="lm-tx"><b>{E2("¿Quién lo lleva?", "Who takes it?")}</b>{oferta || nadie ? <p>{(oferta ?? nadie)!.t}</p> : null}</div>
      {(oferta ?? nadie)?.cta ? <button type="button" className="lm-lk" onClick={(oferta ?? nadie)!.onCta}>{(oferta ?? nadie)!.cta}</button> : null}
      {ofrece ? <button type="button" className="lm-qo" {...clic(ofrece.items[0], c)}><IconoLimpio k="equipo" n={30} /><span className="lm-tx"><b>{ofrece.items[0]!.l}</b><p>{E2("El primero que acepta va por él.", "The first to accept heads there.")}</p></span><Trazo d="sigue" /></button> : null}
      {quien?.items.map((x) => <div key={x.key} style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid var(--l)" }}>
        <button type="button" className="lm-qo" style={{ borderTop: 0 }} aria-label={E2(`Asignar a ${x.t}`, `Assign to ${x.t}`)} {...clic(x.acts?.[0], c)}><IconoLimpio k="entrega" n={30} /><span className="lm-tx"><b>{x.t}</b>{x.s ? <p>{x.s}</p> : null}</span>{x.acts?.[1] ? null : <Trazo d="sigue" />}</button>
        {x.acts?.[1] ? <BotonLimpio {...clic(x.acts[1], c)}>{x.acts[1].l}</BotonLimpio> : null}</div>)}
      <button type="button" className="lm-qo" disabled><IconoLimpio k="entrega" n={30} /><span className="lm-tx"><b>{E2("Repartidor de To’Latino", "To’Latino driver")}</b><p>{E2("Todavía no está en tu ciudad", "Not in your city yet")}</p></span></button>
    </div>);
}

/* El pedido de Comida: el dibujo arriba y cada bloque de siempre en su sitio. Lo que no tiene sitio propio sale en su orden, nunca se pierde. */
export function PedidoLimpio({ c, bloques, cerrar }: { c: Ctx; bloques: Bs; cerrar: ReactNode }) {
  const { E2, es } = c, x = c.ped!.det!, bs = bloques.filter((b): b is Bloque => !!b), de = (...k: string[]) => bs.filter((b) => b.lim && k.includes(b.lim)), at = E2("Atrás", "Back");
  const iC = bs.findIndex((b) => b.lim === "cuenta"), suelto = (b: Bloque) => !b.lim, antes = bs.slice(0, Math.max(0, iC)).filter(suelto), despues = bs.slice(iC + 1).filter(suelto);
  const v = c.ped?.hoy?.vivos?.find((z) => z.numero === x.numero), vivo = ["pend", "ok", "ready", "out"].includes(x.st), del = x.modo === "Delivery", mi = x.entrega?.to?.mi ?? x.entrega?.cerca?.mi ?? null;
  // Los del modelo: tres para recoger y cuatro en un delivery. El que lleva tu equipo no se marca listo aparte (cambiarPaso): al salir en camino, los dos quedan hechos.
  const pasos = [E2("Nuevos", "New"), E2("Preparando", "Preparing"), E2("Listos", "Ready"), ...(del ? [E2("En camino", "On the way")] : [])], ya = x.st === "pend" ? 0 : x.st === "ok" ? 1 : x.st === "ready" ? 2 : pasos.length - 1;
  const sinQuien = !de("lleva").length && de("quien", "nadie", "oferta").length > 0; // con «¿Quién lo lleva?» abierto, eso es lo primero: «Salió en camino» no compite
  const cu = de("cuenta")[0] as De<"rows"> | undefined, items = cu?.items.slice(0, -1) ?? [], pagoL = (de("cab").find((b) => b.type === "kv") as De<"kv"> | undefined)?.items[2]?.v, q = c.ped?.queda, cobrado = !!x.pago && tieneCobros(c) && x.pago.estado === "captured";
  const cta: [string, string, boolean?][] = [[E2("Comida", "Food"), usd2(x.sub)], ...(del ? [["Delivery", usd2(x.envio)] as [string, string]] : []), ...(x.propina ? [[E2("Propina", "Tip"), usd2(x.propina)] as [string, string]] : []), ...(x.cupon ? [[`${E2("Cupón", "Coupon")} ${x.cupon.code}`, `−${usd2(x.cupon.cents)}`] as [string, string]] : []),
    [E2("Impuesto", "Tax"), usd2(x.tax)], ...(x.servicio ? [[E2("Cargo de To’Latino", "To’Latino fee"), usd2(x.servicio)] as [string, string]] : []), [cobrado ? E2("Pagó con tarjeta", "Paid by card") : "Total", usd2(x.amt), true],
    // Desde lo que pagó con tarjeta: cada línea resta y la suma da lo que queda (lib/pedidos.ts › quedaDelPedido).
    ...(q ? [...(q.cobrado === x.amt ? [] : [[E2("Cobrado en su tarjeta", "Charged to their card"), usd2(q.cobrado)]]), ...(q.dev ? [[E2("Devuelto", "Refunded"), `−${usd2(q.dev)}`]] : []), ...(q.serv ? [[E2("Cargo de To’Latino, no es tuyo", "To’Latino fee, not yours"), `−${usd2(q.serv)}`]] : []),
      [E2("Comisión", "Commission"), `−${usd2(q.com)}`], [E2("Te queda", "You keep"), usd2(q.neto), true]] as [string, string, boolean?][] : [])];
  const pieF = de("pieF")[0] as De<"acts"> | undefined, pie = de("pie") as De<"acts">[], hayTk = c.comida?.ticket === x.numero, links = de("enlace") as De<"acts">[], can = de("cancela") as De<"acts">[], fin = de("fin");
  const botones: { a: Accion; v: string; ancho?: boolean }[] = pieF ? [{ a: { ...pieF.items[1]!, l: E2("Volver", "Go back") }, v: "secondary" }, { a: pieF.items[0]!, v: "danger", ancho: true }]
    : pie.flatMap((b) => b.items).sort((a, b) => Number(a.v === "primary") - Number(b.v === "primary")).map((a) => ({ a, v: a.v === "primary" && !sinQuien ? "primary" : "secondary", ancho: a.v === "primary" }));
  return (<>
    <div className="lm-rueda">
      {cerrar}
      <div><div className="lm-fl"><h1 className="lm-h1">{nombreVisible(x.who, es)}</h1><b className="lm-h1">{usd2(x.amt)}</b></div>
        <p className="lm-in">{!del && !x.encargo && v ? comoLlega(c, v) : del ? `Delivery${mi != null ? `, ${mi} mi` : ""}` : E2("Recoger", "Pickup")}. {x.encargo ? `${es ? x.encargo.dia.es : x.encargo.dia.en}, ${x.encargo.hora}. ` : ""}#{x.numero}</p></div>
      {vivo ? <PasosLimpio pasos={pasos} ya={ya} l={E2("Cómo va el pedido", "Order progress")} /> : <div className="lm-nt"><span>{es ? x.s.es : x.s.en}</span></div>}
      {x.st === "pend" && v?.va ? <Contesta c={c} va={v.va} /> : x.st === "ok" && v?.va ? <AvanceLimpio pct={avance(v.va, c.ahora)} t={E2(`Listo a las ${horaDe(c, v.va[1])}`, `Ready at ${horaDe(c, v.va[1])}`)} /> : null}
      {x.st === "pend" && !pieF ? <EnCuantoEsta c={c} /> : null}
      <PanelBloquesLimpio bloques={antes} atras={at} />
      <Quien c={c} bs={bs} />
      <div>{items.map((l, i) => l.img ? <PanelBloquesLimpio key={i} bloques={[{ type: "rows", items: [l] }]} atras={at} /> : <div key={i} className="lm-li"><span>{l.t.replace(" × ", " ")}{l.s ? <small>{l.s}</small> : null}</span><span>{conCentavos(String(l.r ?? ""))}</span></div>)}</div>
      {x.nota ? <div className="lm-nt" data-t="warn"><span>{x.nota}</span></div> : null}
      <div className="lm-cu2">{cta.map(([l, m, b], i) => <div key={i} data-b={b ? "" : undefined}><span>{l}</span><span>{m}</span></div>)}{pagoL ? <div><span>{E2("Pago", "Payment")}</span><span>{pagoL}</span></div> : null}</div>
      <PanelBloquesLimpio bloques={de("dir")} atras={at} />
      <PanelBloquesLimpio bloques={despues} atras={at} />
      <PanelBloquesLimpio bloques={de("form")} atras={at} />
      {pieF || (!links.length && !can.length && !hayTk) ? null : <div className="lm-lks">{hayTk ? <button type="button" className="lm-lk" onClick={() => c.setUi({ tk: x.numero })}>{E2("Ver el ticket", "See the ticket")}</button> : null}{links.flatMap((b) => b.items).map((a) => <button key={a.l} type="button" className="lm-lk" {...clic(a, c)}>{a.l}</button>)}{can.flatMap((b) => b.items).map((a) => <button key={a.l} type="button" className="lm-lk" data-rojo="" {...clic(a, c)}>{a.l}</button>)}</div>}
      {hayTk && c.ui.tk === x.numero ? <HojaTicket c={c} numero={x.numero} cerrar={() => c.setUi({ tk: null })} /> : null}
      {fin.length ? <details><summary className="lm-lk" style={{ listStyle: "none", cursor: "pointer" }}>{E2("Ver el historial", "See the history")}</summary><PanelBloquesLimpio bloques={fin.map((b) => ({ ...b, k: undefined }) as Bloque)} atras={at} /></details> : null}
    </div>
    {botones.length ? <div className="lm-pie">{botones.map(({ a, v: vv, ancho }) => <BotonLimpio key={a.l} v={vv} grande ancho={ancho} {...clic(a, c)}>{a.l.replace(/\$[\d,]+$/, conCentavos)}</BotonLimpio>)}</div> : null}
  </>);
}

/* El detalle, en cualquier sitio (columna, hoja o pantalla): el pedido con su dibujo; lo demás, sus bloques. */
export function DetalleLimpio({ c, bloques, cerrar }: { c: Ctx; bloques: Bs; cerrar: ReactNode }) {
  if (c.ruta.det?.startsWith("ped:") && c.ped?.det) return <PedidoLimpio c={c} bloques={bloques} cerrar={cerrar} />;
  return <div className="lm-rueda">{cerrar}<PanelBloquesLimpio bloques={bloques.map((b) => (b?.type === "head" ? { ...b, onBack: undefined } : b))} atras={c.E2("Atrás", "Back")} /></div>;
}
export function PantallaPedidos({ c, extra, D, tras }: { c: Ctx; extra: Bs; D: Bs | null; tras: ReactNode }) {
  // En computadora se entra con el primer pedido nuevo ya abierto, como en el modelo. Solo se mira: reemplaza la dirección (así «atrás» del navegador sale de Pedidos) y no contesta nada. Buscando o viendo los terminados, y a To'Latino mirando el panel, no.
  const { det } = c, cocina = c.comida?.cocina?.on ? c.comida.cocina : null, enCocina = !!cocina && !!c.ui.co;
  const primero = !enCocina && c.desk && !D && !c.ruta.det && !c.d.soloVer && !BUSCANDO.test(c.consulta ?? "") ? lineas(c).find((x) => x.g === "nuevos")?.det ?? null : null;
  useEffect(() => { if (primero) det(primero, true); }, [primero, det]);
  const { E2 } = c, titulo = E2("Pedidos", "Orders"), puedeAj = abre(c.d, "cat");
  const cerrar = c.desk ? null : <button type="button" className="lm-vol" onClick={c.closeDet}><Trazo d="atras" /> {titulo}</button>;
  const ajustes = puedeAj ? <button type="button" className="lm-lk" onClick={() => c.go("mod", "pedidos")}>{E2("Ajustes", "Settings")}</button> : null;
  if (enCocina && !D) return <div className="lm-an"><div className="lm-cb"><div><h1 className="lm-h1">{titulo}</h1></div>{ajustes}</div>{tras}<ChipsCocina c={c} /><VistaCocina c={c} cocina={cocina!} /></div>;
  return (
    <div className="lm-dos">
      {c.desk || !D ? <div className="lm-iz"><div className="lm-cb"><div><h1 className="lm-h1">{titulo}</h1></div>{ajustes}</div>{cocina ? <div className="lm-pad" style={{ paddingBottom: 8 }}><ChipsCocina c={c} /></div> : null}{tras}<ListaPedidos c={c} extra={extra} /></div> : null}
      {D ? <aside className="lm-de" data-screen-label="Panel v2 · detalle"><DetalleLimpio c={c} bloques={D} cerrar={cerrar} /></aside>
        : c.desk ? <div className="lm-de">{primero ? null : <div className="lm-vac" style={{ margin: "auto" }}><IconoLimpio k="pedidos" n={64} /><b>{E2("Escoge un pedido", "Pick an order")}</b><p>{E2("Aquí ves lo que pidió y lo que sigue.", "Here you see what they ordered and what comes next.")}</p></div>}</div> : null}
    </div>);
}
