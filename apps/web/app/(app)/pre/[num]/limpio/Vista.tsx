"use client";
/* 30 dic (MG), 31 dic (MJ) · Lo que pasa después de pedir un precio, igual que el modelo aprobado: cómo va en grande, las respuestas para comparar una al lado de la otra y, a la derecha, lo que se
   mandó. Como Thumbtack (comparar respuestas en tarjetas iguales) y uShip (escoger una y las demás se cierran). Solo pinta: en qué va (k), qué se puede reservar o apartar y a dónde lleva se deciden
   en Solicitud.tsx y SolicitudAuto.tsx. */
import "@tolatino/ui/limpio-formas";
import "../../../limpio/pedir.css";
import "./pre.css";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { Foto } from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, EstadoLf, FilaLf, Kv } from "@tolatino/ui/limpio-formas";
import { mayu, seguido } from "@tolatino/ui/limpio-frase";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { visitaCero } from "@/lib/oficios-texto";
import type { OpcionesPieza } from "@/lib/apartados";
import type { Destino, SolicitudVista } from "@/lib/solicitudes";
import { FLOTA_CADA_ETIQ, FLOTA_TIPO_ETIQ, LL_PREF_ETIQ, PZ_LADO_ETIQ, visitaDe, type LlPref, type PzLado } from "@/lib/solicitudes-comun";
import { verAviso } from "@/lib/ver-aviso";
import { CabEstado } from "../../../limpio/Estado";
import { DeQuien } from "../../../limpio/Pedir";
import { enLetras } from "../../../limpio/pedir-comun";

const ApartarPieza = dynamic(() => import("../apartar/ApartarPieza").then((m) => m.ApartarPieza), { loading: () => null });
export type DibujoEstado = "msj" | "recibo" | "citas" | "tienda" | "oficio";
export type Dibujos = Record<DibujoEstado, ReactNode>;
/* En qué va: las de una sola (rng, see, no) y las de varias (part, all). */
export type EstadoCot = "sent" | "rng" | "see" | "no" | "part" | "all" | "used" | "exp" | "ven" | "fue" | "cx";
type Boton = { t: string; al: () => void };
export type DatosCot = {
  s: SolicitudVista; es: boolean; k: EstadoCot; dibujos: Dibujos; auto: boolean; volver: () => void; error: string | null; ocupado: boolean; cierre: string | null; recorrido?: number | null; nota: string;
  /* Lo que se puede hacer con cada respuesta (null = nada). */
  escoger: (x: Destino) => (() => void) | null; cta?: { diag: boolean; precio: string | null; credito: boolean; al: () => void } | null;
  ir: (r: string) => void; otros: (() => void) | null; otraVez: (() => void) | null; cancelar: (() => void) | null; ver?: Boton | null;
  /* Pieza: los días y las horas de cada respuesta que se puede apartar; se apartan en su hoja. */
  apartados?: Record<string, OpcionesPieza>; abrir?: string | null;
};
const rango = (es: boolean, lo?: number, hi?: number) => (!lo ? "" : hi && hi > lo ? dosIdiomas(es, `${usd(lo)} a ${usd(hi)}`, `${usd(lo)} to ${usd(hi)}`) : usd(lo));
const LUGAR = (es: boolean): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { techo: E2("Techo", "Roof"), cocina: E2("Cocina", "Kitchen"), bano: E2("Baño", "Bathroom"), sotano: E2("Sótano", "Basement"), cuarto: E2("Cuarto", "Bedroom"), sala: E2("Sala", "Living room"), afuera: E2("Afuera", "Outside"), toda: E2("Toda la casa", "Whole house") }; };
const LUZ = (es: boolean): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { ce: "Check engine", bat: E2("Batería", "Battery"), temp: E2("Temperatura", "Temperature"), abs: E2("Frenos o ABS", "Brakes or ABS"), oil: E2("Aceite", "Oil"), tpms: E2("Presión de gomas", "Tire pressure") }; };
const sinPunto = (x: string) => x.replace(/ · /g, ", ");

/* «Lo que mandaste», con los nombres del modelo. */
function loMandado(s: SolicitudVista, es: boolean, recorrido?: number | null): [string, string][] {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), f = s.form, si = (x: boolean) => (x ? E2("Sí", "Yes") : "No"), tr = s.mode === "tr", lado = f.lado && f.lado in PZ_LADO_ETIQ ? nm(PZ_LADO_ETIQ[f.lado as PzLado]) : "";
  const L: [string, string | null | undefined | false][] = [
    [E2("Trabajo", "Job"), s.mode === "pz" && f.pieza ? null : nm(s.svc)], [E2("Vehículo", "Vehicle"), f.veh && `${f.veh.t}${f.veh.mi ? `, ${f.veh.mi.toLocaleString("en-US")} mi` : ""}`], [E2("Casa", "Home"), f.casa?.dir],
    [E2("Dónde", "Where"), [...new Set([...(f.areas ?? []), ...(f.area ? [f.area] : [])])].map((k) => LUGAR(es)[k] ?? k).join(", ")], [E2("Luces", "Lights"), f.luces.map((k) => LUZ(es)[k] ?? k).join(", ")], [E2("Código", "Code"), f.code], [E2("Equipo", "Equipment"), [f.marca, f.edad].filter(Boolean).join(", ")],
    [E2("Qué pasa", "What is going on"), f.nota], [E2("Medidas", "Measurements"), f.medidas], ...(f.resp ?? []).map((r): [string, string] => [nm(r.q), r.a]), [E2("Va por seguro", "Insurance"), f.seguro != null && si(f.seguro)],
    [tr ? E2("Sale de", "Leaves from") : E2("Dónde está", "Where it is"), s.lugar && `${s.lugar.texto}${s.lugar.ref ? `, ${s.lugar.ref}` : ""}`], [E2("Llega a", "Goes to"), tr && s.lugar?.dest?.texto],
    [E2("Fecha", "Date"), f.tr && mayu(new Date(`${f.tr.fecha}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).split(", ").join(" "))], [E2("Enciende", "Starts"), f.tr && si(f.tr.enc)], [E2("Rueda", "Rolls"), f.tr && si(f.tr.rueda)],
    [E2("Cuántos", "How many"), f.flota && String(f.flota.n)], [E2("Tipos", "Types"), f.flota && f.flota.tipos.map((t) => nm(FLOTA_TIPO_ETIQ[t])).join(", ")], [E2("Cada cuánto", "How often"), f.flota && nm(FLOTA_CADA_ETIQ[f.flota.cada])],
    [E2("Lado", "Side"), lado], [E2("Número de parte", "Part number"), f.parte], ["VIN", f.vin], [E2("Placa", "Plate"), f.placa], [E2("Medida", "Size"), f.llanta?.medida], [E2("Cantidad", "Quantity"), f.llanta && String(f.llanta.n)], [E2("Cómo", "Condition"), f.llanta && nm(LL_PREF_ETIQ[f.llanta.pref as LlPref] ?? LL_PREF_ETIQ.cualquiera)],
    [E2("Cómo entrar", "How to get in"), f.acceso], [E2("Para cuándo", "When"), s.mode === "pre" && (f.cuando === "hoy" ? E2("Lo necesito hoy", "I need it today") : f.cuando === "nada" ? E2("Sin prisa", "No rush") : E2("Esta semana", "This week"))],
    [E2("Enviada", "Sent"), s.enviadaBi ? nm(s.enviadaBi) : s.enviada]];
  const r = L.filter((x): x is [string, string] => !!x[1]).map(([a, b]): [string, string] => [a, sinPunto(b)]);
  if (recorrido != null) r.splice(r.findIndex((x) => x[0] === E2("Llega a", "Goes to")) + 1, 0, [E2("Distancia", "Distance"), E2(`Unas ${recorrido} millas en línea recta`, `About ${recorrido} miles in a straight line`)]);
  return r;
}

export function CotLimpia(p: DatosCot) {
  const { s, es, k } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [hoja, setHoja] = useState<"canc" | "preg" | string | null>(p.abrir && p.apartados?.[p.abrir] ? `ap:${p.abrir}` : null), [foto, setFoto] = useState<string | null>(null);
  const D = s.destinos, n = D.length, uno = s.mode === "pre", P = s.mode === "pz", goma = P && !!s.form.llanta, tr = s.mode === "tr", flota = s.form.flota, d0 = D[0]!, sirve = (x: Destino) => !x.fue && (P ? x.st === "ten" || x.st === "con" : x.st === "rng" || x.st === "see");
  const precio = (x: Destino) => (P ? x.pz?.precio ?? 0 : x.reply?.lo ?? 0), G = D.filter(sirve).sort((a, b) => (precio(a) || Infinity) - (precio(b) || Infinity)), con = G.filter((x) => precio(x) > 0);
  const elegido = D.find((x) => x.st === "used"), solto = D.filter((x) => x.solto).map((x) => x.negocio.nombre), y = E2(" y ", " and "), viva = ["sent", "rng", "see", "no", "part", "all"].includes(k), H = `${s.plazo} ${s.plazo === 1 ? E2("hora", "hour") : E2("horas", "hours")}`;
  const contestaron = D.filter((x) => x.st !== "sent" || x.fue).length, faltan = n - contestaron, quien = n === 1 ? d0.negocio.nombre : E2(`${n} negocios`, `${n} businesses`), vale = s.valida ? nm(s.valida) : "", gratisNo = E2("No se cobró nada.", "Nothing was charged.");
  const tipo = uno ? E2("Precio con fotos", "Price from photos") : goma ? E2("Gomas", "Tires") : P ? E2("Pieza", "Part") : tr ? E2("Traslado", "Transport") : flota ? E2("Varios carros", "Several cars") : p.auto ? E2("Taller", "Shop") : E2("Presupuesto", "Estimate");
  const nombre = goma ? E2(`${s.form.llanta!.n} ${s.form.llanta!.n === 1 ? "goma" : "gomas"} ${s.form.llanta!.medida}`, `${s.form.llanta!.n} ${s.form.llanta!.n === 1 ? "tire" : "tires"} ${s.form.llanta!.medida}`) : P && s.form.pieza ? mayu(s.form.pieza) : flota ? E2(`Mantener ${flota.n} ${flota.n === 1 ? "vehículo" : "vehículos"}`, `Maintain ${flota.n} ${flota.n === 1 ? "vehicle" : "vehicles"}`) : nm(s.svc);

  /* La cabeza: título, línea y dibujo de cada momento. */
  const cab = ((): [string, string, DibujoEstado] => {
    if (s.cierre) return [E2("La cerró To’Latino", "To’Latino closed it"), `${p.cierre ? `${p.cierre} ` : ""}${gratisNo}`, "tienda"];
    if (k === "cx") return [E2("La cancelaste", "You cancelled it"), gratisNo, "msj"];
    if (k === "fue") return n === 1 ? [E2("Ya no está disponible", "No longer available"), `${E2(`${d0.negocio.nombre} dejó de dar ese servicio.`, `${d0.negocio.nombre} stopped offering that service.`)} ${gratisNo}`, "tienda"] : [E2("Ya no están disponibles", "No longer available"), `${E2("Dejaron de dar ese servicio.", "They stopped offering that service.")} ${gratisNo}`, "tienda"];
    if (solto.length && (k === "all" || k === "exp" || k === "part")) return [solto.length === 1 ? E2(`${solto[0]} ya no puede`, `${solto[0]} can no longer do it`) : E2(`${solto.join(" y ")} ya no pueden`, `${solto.join(" and ")} can no longer do it`), G.length ? E2("Los otros precios siguen en pie. Escoge otro.", "The other prices still stand. Choose another.") : E2("No quedan más precios. Pídeles a otros.", "No prices are left. Ask others."), "citas"];
    if (uno) {
      const eg = d0.negocio.nombre, r = d0.reply ?? {};
      if (k === "sent") return [E2("Ya lo tienen", "They have it"), s.vence ? E2(`${eg} contesta antes del ${sinPunto(seguido(s.vence.es, true))}.`, `${eg} replies before ${sinPunto(s.vence.en)}.`) : E2(`${eg} contesta en ${H}.`, `${eg} replies within ${H}.`), "msj"];
      if (k === "rng") return [rango(es, r.lo, r.hi), `${E2(`Te lo dio ${eg}.`, `From ${eg}.`)}${vale ? ` ${E2(`Vale hasta el ${seguido(vale, true)}.`, `Good until ${vale}.`)}` : ""}`, "recibo"];
      if (k === "see") return [E2("Hay que verlo", "They need to see it"), `${E2("Con las fotos no pueden darte un precio.", "They cannot price it from photos.")}${r.lo ? ` ${E2(`Calculan ${rango(true, r.lo, r.hi)}.`, `They expect ${rango(false, r.lo, r.hi)}.`)}` : ""}`, "oficio"];
      if (k === "no") return [E2("No hacen ese trabajo", "They do not do that job"), s.otros.length ? E2("Estos negocios sí lo hacen.", "These businesses do.") : E2("No encontramos otro en tu ciudad que lo haga. No se cobró nada.", "We found no other in your city that does it. Nothing was charged."), "oficio"];
      if (k === "used") return [E2("Ya reservaste", "You booked"), E2("Si el precio se pasa de lo que te dijeron, te explican por qué antes de que apruebes.", "If the price goes over what they told you, they explain why before you approve."), "citas"];
      if (k === "ven") return [E2("Ese precio venció", "That price expired"), E2("Valía 7 días. Pídelo otra vez, con las mismas fotos.", "It was good for 7 days. Ask again, with the same photos."), "citas"];
      return [E2("No contestaron", "They did not reply"), E2(`Pasaron las ${H}. Puedes mandarla otra vez.`, `The ${H} passed. You can send it again.`), "msj"];
    }
    if (k === "sent") return [E2("Ya la mandamos", "We sent it"), E2(`A ${quien}. ${n === 1 ? "Contesta" : "Contestan"} en ${H}.`, `To ${quien}. They reply within ${H}.`), "msj"];
    if (k === "used") return [E2(`Escogiste a ${elegido?.negocio.nombre ?? ""}`, `You chose ${elegido?.negocio.nombre ?? ""}`), `${n > 1 ? E2("A los demás les avisamos.", "We let the others know.") : ""}${P ? ` ${E2("Pagas en la caja.", "You pay at the counter.")}` : ""}`.trim() || gratisNo, "citas"];
    if (k === "ven") return [E2("Los precios vencieron", "The prices expired"), E2("Pídelos otra vez, con lo mismo que mandaste.", "Ask again, with the same details."), "citas"];
    if (k === "exp" && !D.some((x) => x.st === "no")) return [E2("No contestaron", "They did not reply"), E2(`Pasaron las ${H}. Puedes mandarla otra vez.`, `The ${H} passed. You can send it again.`), "msj"];
    if (k === "exp" || !G.length && !faltan) return [P ? E2("Nadie la tiene", "Nobody has it") : E2("Nadie te dio un precio", "Nobody gave you a price"), E2("Pruébalo con otros negocios.", "Try other businesses."), "oficio"];
    const t = P ? (G.length === 1 ? E2("Uno la tiene", "One has it") : E2(`${mayu(enLetras(true, G.length))} la tienen`, `${mayu(enLetras(false, G.length))} have it`)) : !con.length ? E2("Hay que verlo", "They need to see it") : con.length === 1 ? E2("Ya tienes un precio", "You have one price") : E2(`Ya tienes ${enLetras(true, con.length)} precios`, `You have ${enLetras(false, con.length)} prices`);
    return [t, faltan ? `${E2(`${contestaron === 1 ? "Contestó" : "Contestaron"} ${contestaron} de ${n}.`, `${contestaron} of ${n} replied.`)} ${faltan === 1 ? E2("Falta uno.", "One left.") : E2(`Faltan ${enLetras(true, faltan)}.`, `${mayu(enLetras(false, faltan))} left.`)}` : n === 1 ? E2("Ya te contestaron.", "They replied.") : E2("Ya contestaron todos.", "Everyone replied."), "recibo"];
  })();

  /* Preguntar: a uno, su chat; a varios, primero a quién. */
  const chat = (id: string) => p.ir(`/cuenta/mensajes/${id}`), preguntables = D.filter((x) => !x.fue), pregunta = () => (preguntables.length > 1 ? setHoja("preg") : chat((preguntables[0] ?? d0).negocio.id));
  const comparar = !uno && (k === "part" || k === "all") && G.length > 0;
  const datos = (x: Destino): [string, ReactNode, string?][] => { const r = x.reply ?? {}, L = (a?: readonly string[]) => (a ?? []).join(". ");
    if (P && x.pz) return [[E2("Condición", "Condition"), nm(x.pz.condTxt)], [E2("Garantía", "Warranty"), x.pz.gar ? E2(`${x.pz.gar} días`, `${x.pz.gar} days`) : E2("Sin garantía", "No warranty")], x.pz.que === "ten" ? [E2("La tiene", "Has it"), E2("Hoy", "Today")] : [E2("La consigue", "Can get it"), E2(`En ${x.pz.dias} ${x.pz.dias === 1 ? "día" : "días"}`, `In ${x.pz.dias} ${x.pz.dias === 1 ? "day" : "days"}`)], ...(x.pz.hasta ? [[E2("Vale hasta", "Good until"), sinPunto(nm(x.pz.hasta))] as [string, string]] : [])];
    const v = !p.auto && !uno ? visitaDe(x, true)?.cents ?? 0 : null;
    return [...(r.inc?.length ? [[E2("Incluye", "Includes"), L(r.inc), "cot-inc"] as [string, string, string]] : []), ...(r.chg?.length ? [[E2("Puede cambiar", "Can change"), L(r.chg), "cot-chg"] as [string, string, string]] : []), ...(r.dias ? [[uno ? E2("Tardan", "Takes") : E2("Tarda", "Takes"), String(r.dias)] as [string, string]] : []),
      ...(v != null ? [[E2("Visita", "Visit"), v ? usd(v) : visitaCero({}, es).corto] as [string, string]] : []), ...(!uno && x.vale ? [[E2("Vale hasta", "Good until"), sinPunto(nm(x.vale))] as [string, string]] : [])]; };
  const porque = (x: Destino) => { const q = x.negocio.nombre; return x.fue ? E2(`${q} ya no está disponible.`, `${q} is no longer available.`) : x.st === "no" ? (P ? E2(`${q} no la tiene.`, `${q} does not have it.`) : E2(`${q} no hace este trabajo.`, `${q} does not do this job.`)) : x.solto ? E2(`${q} ya no puede.`, `${q} can no longer do it.`) : x.st === "expired" && x.reply ? E2(`El precio de ${q} venció.`, `The price from ${q} expired.`) : x.st === "expired" ? E2(`${q} no contestó.`, `${q} did not reply.`) : E2(`Lo de ${q} se cerró.`, `${q} was closed.`); };
  const fuera = D.filter((x) => !sirve(x) && !(x.st === "sent" && !x.fue) && x.st !== "used");
  const Espera = (x: Destino) => <div key={x.negocio.id} className="sl-e"><i>{(x.negocio.cara ?? x.negocio.foto) ? <Foto src={(x.negocio.cara ?? x.negocio.foto)} alt="" ancho={42} /> : <Ic n="tienda" s={20} />}</i><span><b>{x.negocio.nombre}</b><small>{k === "sent" ? E2("Ya la recibió", "Received it") : E2("Todavía no contesta", "No reply yet")}</small></span><i className="sl-gira" aria-hidden="true" /></div>;
  const abre = hoja?.startsWith("ap:") ? p.apartados?.[hoja.slice(3)] : null, deAp = abre ? D.find((x) => x.negocio.id === abre.negocio.id) : null;
  const precios = elegido && k === "used" ? (P ? (elegido.reply?.precio ? usd(elegido.reply.precio) : "") : rango(es, elegido.reply?.lo, elegido.reply?.hi)) : "";

  return (
    <div data-lc="" data-screen-label={P ? "APP-NEG-AUTO-PIEZA-ESTADO" : p.auto && !uno ? "APP-NEG-AUTO-COTIZAR-ESTADO" : p.auto ? "APP-NEG-AUTO-PREEST-ESTADO" : "APP-NEG-HOGAR-PREEST-ESTADO"} data-estado={k} className="lf-raiz">
      <div className="lf-pag lf-media">
        <BarraLf t={`${tipo} ${s.numero}`} atrasL={E2("Volver al negocio", "Back to the business")} onAtras={p.volver} />
        <div className="lf-dosc"><div className="lf-izq">
          <CabEstado etq={p.auto && !uno ? "Cotización · estado" : "Pre-estimado · estado"} dibujo={p.dibujos[cab[2]]} sup={nombre} h1={cab[0]} d={cab[1]} />
          {p.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} /> : null}
          {uno && k === "rng" ? <div data-screen-label="Pre-estimado · respuesta" className="sl-deci"><div className="lf-caja">{datos(d0).map(([a, b]) => <Kv key={a} k={a} v={b} />)}</div>{d0.reply?.nota ? <p className="lf-leg">{d0.reply.nota}</p> : null}
            {p.cta ? <button type="button" className="lc-gde" onClick={p.cta.al}>{E2("Reservar", "Book")}</button> : null}<button type="button" className="lc-b2 sl-gr" onClick={pregunta}>{E2("Preguntar algo", "Ask something")}</button></div> : null}
          {uno && k === "see" && p.cta ? <div data-screen-label="Pre-estimado · respuesta" className="sl-deci">{p.cta.precio ? <div className="lf-caja"><Kv k={p.cta.diag ? E2("Diagnóstico", "Diagnosis") : E2("Visita", "Visit")} v={p.cta.precio} />{p.cta.credito ? <p className="lf-leg">{E2("Si lo arreglas ahí, se descuenta del total.", "If you fix it there, it comes off the total.")}</p> : null}</div> : null}{d0.reply?.nota ? <p className="lf-leg">{d0.reply.nota}</p> : null}
            <button type="button" className="lc-gde" onClick={p.cta.al}>{p.cta.diag ? E2("Reservar el diagnóstico", "Book the diagnosis") : p.cta.precio ? E2("Reservar la visita", "Book the visit") : E2("Reservar para que lo vean", "Book so they see it")}</button></div> : null}
          {uno && k === "no" ? <div className="sl-deci">{d0.reply?.nota ? <p className="lf-leg">{d0.reply.nota}</p> : null}{s.otros.length ? <div>{s.otros.map((o) => <FilaLf key={o.id} foto={o.foto} i="tienda" t={o.nombre} d={sinPunto(o.meta)} href={`/n/${o.id}?tab=svc`} />)}</div> : null}
            {p.otros ? <button type="button" className="lc-gde" onClick={p.otros}>{p.auto ? E2("Buscar otro negocio", "Find another business") : E2("Pedir a hasta tres", "Ask up to three")}</button> : null}</div> : null}
          {comparar ? <div className="sl-cmp" data-screen-label={P || p.auto ? "Cotización · comparar" : "Presupuestos · comparar"} data-varias={G.length > 1 ? "" : undefined}>
            {G.map((x, i) => { const r = x.reply ?? {}, al = p.escoger(x), apa = p.apartados?.[x.negocio.id]; return <article key={x.negocio.id} className="sl-t">{i === 0 && con.length > 1 ? <EstadoLf tono="vi">{E2("El más bajo", "Lowest")}</EstadoLf> : null}
              <header><a className="sl-n" href={`/n/${x.negocio.id}`}><i>{(x.negocio.cara ?? x.negocio.foto) ? <Foto src={(x.negocio.cara ?? x.negocio.foto)} alt="" ancho={48} /> : <Ic n="tienda" s={20} />}</i><span><b>{x.negocio.nombre}</b><small><DeQuien es={es} est={x.est} millas={x.millas} /></small></span></a>
                <b className="sl-p">{P ? usd(precio(x)) : rango(es, r.lo, r.hi) || E2("Hay que verlo", "They need to see it")}{goma ? <small data-por-llanta="">{E2("cada una, instalada", "each, installed")}</small> : null}</b></header>
              {goma && s.form.llanta!.n > 1 ? <p data-total-llantas="">{E2(`Las ${s.form.llanta!.n}: ${usd(precio(x) * s.form.llanta!.n)}`, `All ${s.form.llanta!.n}: ${usd(precio(x) * s.form.llanta!.n)}`)}</p> : null}
              {!P && x.st === "see" && r.lo ? <p>{E2("Hay que verlo. El precio puede cambiar.", "They need to see it. The price may change.")}</p> : null}{(P ? x.pz?.nota : r.nota) ? <p>{P ? x.pz!.nota : r.nota}</p> : null}
              <dl className="sl-dl">{datos(x).map(([a, b, z]) => <div key={a} data-pieza={z}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
              <footer className="sl-dos"><button type="button" className="lc-b2" aria-label={`${E2("Preguntar", "Ask")}, ${x.negocio.nombre}`} onClick={() => chat(x.negocio.id)}>{E2("Preguntar", "Ask")}</button>
                {al ? <button type="button" className="lc-b1" aria-label={`${P ? E2("Apartar", "Hold") : E2("Escoger", "Choose")}, ${x.negocio.nombre}`} onClick={() => (P && apa ? setHoja(`ap:${x.negocio.id}`) : al())}>{P ? E2("Apartar", "Hold") : E2("Escoger", "Choose")}</button> : null}</footer></article>; })}
            {fuera.map((x) => <p key={x.negocio.id} className="lc-gris">{porque(x)}{x.reply?.nota && x.st === "no" ? ` ${x.reply.nota}` : ""}</p>)}{D.filter((x) => x.st === "sent" && !x.fue).map(Espera)}</div>
            : !uno && viva ? <div className="sl-cmp">{D.filter((x) => x.st === "sent" && !x.fue).map(Espera)}{fuera.map((x) => <p key={x.negocio.id} className="lc-gris">{porque(x)}{x.reply?.nota && x.st === "no" ? ` ${x.reply.nota}` : ""}</p>)}</div> : null}
          {p.ver || p.otraVez || (p.otros && !(uno && k === "no")) ? <div className="sl-deci">{p.ver ? <button type="button" className="lc-gde" onClick={p.ver.al}>{p.ver.t}</button> : null}
            {p.otraVez ? <button type="button" className="lc-gde" disabled={p.ocupado} onClick={p.otraVez}>{k === "ven" ? E2("Pedirlo otra vez", "Ask again") : E2("Mandarla otra vez", "Send it again")}</button> : null}
            {p.otros && !(uno && ["sent", "rng", "see", "no"].includes(k)) ? <button type="button" className={p.otraVez ? "lc-b2 sl-gr" : "lc-gde"} onClick={p.otros}>{k === "fue" || uno ? E2("Buscar otro negocio", "Find another business") : P ? E2("Preguntarles a otros", "Ask others") : E2("Pedirles a otros", "Ask others")}</button> : null}</div> : null}
          <div className="lf-gru sl-filas">{viva && !(uno && (k === "rng" || k === "no")) ? <FilaLf i="msj" t={E2("Preguntar algo", "Ask something")} d={E2("Sin dar tu teléfono", "Without giving your phone")} onClick={pregunta} /> : null}
            {uno && p.otros && ["sent", "rng", "see"].includes(k) ? <FilaLf i="tienda" t={E2("Buscar otro negocio", "Find another business")} d={p.auto ? undefined : E2("Compara con hasta tres", "Compare up to three")} onClick={p.otros} /> : null}
            <FilaLf i="ayu" t={E2("Ayuda", "Help")} href="/ayuda" />
            {p.cancelar ? <FilaLf i="x" t={E2("Ya no lo necesito", "I no longer need it")} d={E2("Es gratis", "It is free")} onClick={() => setHoja("canc")} off={p.ocupado} /> : null}</div>
        </div>
        <aside className="lf-lado"><h2>{E2("Lo que mandaste", "What you sent")}</h2>{s.fotos.length ? <div className="sl-ft">{s.fotos.map((u) => <button key={u} type="button" aria-label={E2("Ver la foto", "See the photo")} onClick={() => setFoto(u)}><Foto src={u} alt="" ancho={110} /></button>)}</div> : null}
          <div className="sl-kv">{loMandado(s, es, p.recorrido).map(([a, b]) => <Kv key={a} k={a} v={b} />)}</div>{precios ? <p className="lf-leg">{E2(`Escogiste ${precios}.`, `You chose ${precios}.`)}</p> : null}{viva ? <p className="lf-leg">{p.nota}</p> : null}</aside></div>
      </div>
      {hoja === "preg" ? <Hoja t={E2("¿A quién le preguntas?", "Who do you ask?")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setHoja(null)}><div className="lf-gru">{preguntables.map((x) => <FilaLf key={x.negocio.id} i="msj" t={x.negocio.nombre} onClick={() => chat(x.negocio.id)} />)}</div></Hoja> : null}
      {hoja === "canc" && p.cancelar ? <SeguroHoja es={es} t={E2("¿Ya no lo necesitas?", "No longer need it?")} d={n > 1 ? E2("Los negocios dejan de verla y se cierra.", "The businesses stop seeing it and it closes.") : E2("El negocio deja de verla y se cierra.", "The business stops seeing it and it closes.")} si={E2("Sí, cerrarla", "Yes, close it")} ocupado={p.ocupado} alSi={() => { setHoja(null); p.cancelar!(); }} alNo={() => setHoja(null)} /> : null}
      {foto ? <Hoja t={E2("Tu foto", "Your photo")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setFoto(null)}><div className="sl-gran"><Foto src={foto} alt={E2("La foto que mandaste", "The photo you sent")} ancho={640} /></div></Hoja> : null}
      {abre ? <ApartarPieza o={abre} es={es} limpio sub={deAp?.pz ? `${nm(deAp.pz.condTxt)}, ${deAp.pz.gar ? E2(`garantía de ${deAp.pz.gar} días`, `${deAp.pz.gar}-day warranty`) : E2("sin garantía", "no warranty")}` : undefined} cerrar={() => setHoja(null)} /> : null}
    </div>
  );
}

/* La pregunta antes de cerrar algo, en su hoja, como en el modelo: el «sí» grande y «No, volver» debajo. */
export function SeguroHoja({ es, t, d, si, no, ocupado, alSi, alNo, pieza = "cancelar-solicitud" }: { pieza?: string; es: boolean; t: string; d: string; si: string; no?: string; ocupado: boolean; alSi: () => void; alNo: () => void }) {
  return <Hoja t={t} cerrarL={dosIdiomas(es, "Cerrar", "Close")} onCerrar={alNo} data-pieza={pieza}><p className="lc-gris">{d}</p><div className="sl-deci"><button type="button" className="lc-gde" disabled={ocupado} onClick={alSi}>{si}</button><button type="button" className="lc-b2 sl-gr" disabled={ocupado} onClick={alNo}>{no ?? dosIdiomas(es, "No, volver", "No, go back")}</button></div></Hoja>;
}
