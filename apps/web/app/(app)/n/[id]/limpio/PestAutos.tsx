"use client";
/* 30 dic (MG) · Venta de autos en la página nueva: el lote con filtros y orden, los servicios y el carro abierto con su total en la puerta. Las cuentas, los textos de ley (el salvage, el
   pago de ejemplo, los retiros) y a dónde lleva cada botón son los de useDealer y lib/autos-comun. El servidor no guarda carros favoritos: por eso no hay corazón aquí. */
import { useState } from "react";
import { CampoDinero } from "@tolatino/ui";
import { mayu } from "@tolatino/ui/limpio-cliente";
import { bhphTexto, DRIVE, FUEL, GARANTIA, notasCarro, pagoTexto, pctBp, PLACAS_APARTE, SIN_GARANTIA, TITULO, totalPagoTexto, TRANS, usd } from "@/lib/autos-comun";
import type { RespParaTi } from "@/lib/autos-para-ti";
import { pctFino } from "@/lib/autos-para-ti-comun";
import type { CarroPub } from "@/lib/autos-publico";
import { cajaDinero, leerDolares, numeroDe } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ESTADOS } from "@/lib/estados";
import { noCircula, QUE } from "@/lib/visitas-inm-comun";
import { carroParaTi } from "../acciones-para-ti";
import type { DlV } from "../Dealer";
import { notaParaTi } from "../ParaTi";
import { Abierto, Caja, Kv, Oks, Pregunta, Riel, Servs, Tarjeta, type Anun } from "./Anuncio";
import { Bloque, enFrase } from "./Comun";
import { Aviso } from "./Venta";

const mil = (n: number) => n.toLocaleString("en-US");
const usoDe = (x: CarroPub, es: boolean) => (x.miles != null ? `${mil(x.miles)} ${dosIdiomas(es, "millas", "miles")}` : x.hours != null ? `${mil(x.hours)} ${dosIdiomas(es, "horas de motor", "engine hours")}` : "");
const puertaL = (x: CarroPub, es: boolean) => (x.puerta.tags == null ? dosIdiomas(es, "En la puerta, sin placas", "Out the door, before tags") : dosIdiomas(es, "En la puerta", "Out the door"));
const anun = (v: DlV, x: CarroPub, notas: string[]): Anun => ({ id: x.id, foto: x.fotos[0] ?? null, precio: usd(x.puerta.price), t: v.nm(x.name), marca: x.status === "pending" ? v.E2("Apartado", "On hold") : x.bhph ? v.E2("Sin crédito", "No credit") : undefined,
  l: [[usoDe(x, v.es), TITULO(v.E2)[x.title].toLowerCase()].filter(Boolean).join(", "), `${puertaL(x, v.es)}, ${usd(x.puerta.otd)}`], ojo: x.title === "salvage" ? notas[0] : undefined });
const puede = (v: DlV) => v.pro || v.pide;
export const hayCarros = (v: DlV) => v.ap.carros.length > 0;

export function Carros({ v }: { v: DlV }) {
  const { E2, ap } = v, [f, setF] = useState(""), [o, setO] = useState("p"), C = ap.carros;
  const F: [string, string, (x: CarroPub) => boolean][] = [["bhph", E2("Sin crédito", "No credit"), (x) => !!x.bhph], ["m15", E2("Menos de $15,000", "Under $15,000"), (x) => x.puerta.price < 1500000], ["4x4", E2("4x4 y AWD", "4x4 and AWD"), (x) => x.drive === "4x4" || x.drive === "awd"], ["lim", E2("Título limpio", "Clean title"), (x) => x.title === "limpio"]];
  const fs = F.filter(([, , p]) => { const n = C.filter(p).length; return n > 0 && n < C.length; }), pasa = fs.find(([k]) => k === f)?.[2], uso = (x: CarroPub) => x.miles ?? 1e9, l = C.filter((x) => !pasa || pasa(x)).sort((a, b) => (o === "p" ? a.puerta.price - b.puerta.price : o === "a" ? b.year - a.year : uso(a) - uso(b)));
  if (!C.length) return <p className="lc-gris">{E2("Ahora no tiene carros a la vista en To’Latino: pregunta en el lote.", "No cars listed on To’Latino right now: ask at the lot.")}</p>;
  return <div data-screen-label="Ficha · autos">{fs.length ? <div className="lcn-chips" role="group" aria-label={E2("Filtrar carros", "Filter cars")}>{[["", E2("Todos", "All")] as const, ...fs].map(([k, t]) => <button key={k} type="button" className="lcn-chip" aria-pressed={k ? f === k : !pasa} onClick={() => setF(k)}>{t}</button>)}</div> : null}
    {C.length > 1 ? <div className="lct-cnt"><b role="status">{l.length === 1 ? E2("1 carro", "1 car") : E2(`${l.length} carros`, `${l.length} cars`)}</b><label>{E2("Ordenar", "Sort")} <select value={o} onChange={(e) => setO(e.target.value)}><option value="p">{E2("Precio", "Price")}</option><option value="a">{E2("Más nuevos", "Newest")}</option><option value="m">{E2("Menos millas", "Fewest miles")}</option></select></label></div> : null}
    <div className="lct-anus">{l.map((x) => <Tarjeta key={x.id} a={anun(v, x, notasCarro(x, v.es))} abrir={puede(v) ? () => v.abrir(x.id) : undefined} />)}</div>{v.top ? <Pregunta {...v.top} /> : null}<Oks l={v.notes.map(([, t]) => t.replace(/ · /g, ", "))} /></div>;
}
export function ServiciosAutos({ v }: { v: DlV }) {
  const G = [...v.ap.secciones.map((s) => ({ t: v.nm(s.name), l: v.ap.servicios.filter((x) => x.sec === s.id) })), { t: "", l: v.ap.servicios.filter((x) => !v.ap.secciones.some((s) => s.id === x.sec)) }].filter((g) => g.l.length);
  return <>{G.map((g) => <div key={g.t} className={g.t && G.length > 1 ? "lct-g" : undefined}>{g.t && G.length > 1 ? <h3>{g.t}</h3> : null}<Servs l={g.l.map(v.itemS)} es={v.es} puede={puede(v)} abrir={v.abrir} /></div>)}{!v.ap.carros.length ? <>{v.top ? <Pregunta {...v.top} /> : null}<Oks l={v.notes.map(([, t]) => t.replace(/ · /g, ", "))} /></> : null}</>;
}
export function ResumenAutos({ v, tope, verCarros, verServ }: { v: DlV; tope: number; verCarros: () => void; verServ: () => void }) {
  const { E2, ap } = v, S = ap.servicios.slice(0, 2);
  return <>{ap.carros.length ? <Bloque t={v.tabL} ver={E2(`Ver los ${ap.carros.length}`, `See all ${ap.carros.length}`)} alVer={verCarros}><Riel l={ap.carros.slice(0, Math.max(tope, v.pro ? 6 : tope)).map((x) => anun(v, x, notasCarro(x, v.es)))} abrir={(id) => (puede(v) ? v.abrir(id) : verCarros())} /></Bloque> : null}
    {S.length ? <Bloque t={E2("Servicios", "Services")} ver={ap.servicios.length > S.length ? E2(`Ver los ${ap.servicios.length}`, `See all ${ap.servicios.length}`) : undefined} alVer={verServ}><Servs l={S.map(v.itemS)} es={v.es} puede={puede(v)} abrir={v.abrir} /></Bloque> : null}
    {v.top2 ? <p className="lct-leg">{enFrase(v.top2.k)}: {v.top2.v}. {v.top2.s}</p> : null}{!v.pro && !ap.pausa ? <p className="lct-leg">{E2("Pide la prueba de manejo o la cita aquí, o llama al lugar.", "Request the test drive or booking here, or call the place.")}</p> : null}</>;
}
function ParaTi({ item, estado, trade, es }: { item: string; estado: string; trade: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nombre = (k: string) => (es ? ESTADOS[k]!.es : ESTADOS[k]!.en), [st, setSt] = useState(estado), [val, setVal] = useState(""), [r, setR] = useState<RespParaTi | null>(null), [va, setVa] = useState(false);
  const cambio = trade ? numeroDe(val, leerDolares, 0) : 0, calcula = async () => { setVa(true); try { setR(await carroParaTi(item, st, cambio)); } catch { setR(null); } finally { setVa(false); } };
  return <Caja t={trade ? E2("Para tu estado y tu carro a cambio", "For your state and your trade-in") : E2("Para tu estado", "For your state")} data-screen-label="Carro · para ti"><p className="lc-gris">{E2("El total del anuncio es con el impuesto del dealer. Calcula el tuyo.", "The listing’s total uses the dealer’s tax. Work out yours.")}</p>
    <label className="lct-cam">{E2("Dónde lo registras", "Where you register it")}<select value={st} onChange={(e) => { setSt(e.target.value); setR(null); }}>{Object.keys(ESTADOS).sort((a, b) => nombre(a).localeCompare(nombre(b), es ? "es" : "en")).map((k) => <option key={k} value={k}>{nombre(k)}</option>)}</select></label>
    {trade ? <div className="lct-din" style={{ marginTop: 14 }}><CampoDinero {...cajaDinero(E2, { k: E2("Cuánto vale tu carro, en dólares (opcional)", "What your car is worth, in dollars (optional)"), val, cero: true, enteros: true, ph: "0", onChange: (x) => { setVal(x); setR(null); } })} /></div> : null}
    <button type="button" className="lc-b2" disabled={va || Number.isNaN(cambio)} onClick={calcula}>{E2("Calcular", "Calculate")}</button>
    <div aria-live="polite">{r?.ok ? <><Kv l={[[E2("Precio", "Price"), usd(r.c.precio)], [`${E2("Impuesto", "Tax")} ${pctFino(r.c.tasaBp, es)}`, usd(r.c.impuesto)], r.c.placas != null && [E2("Placas y título", "Tags and title"), usd(r.c.placas)], [E2("Cargo del dealer", "Dealer fee"), usd(r.c.cargo)], r.c.cambio > 0 && [E2("Tu carro a cambio", "Your trade-in"), `−${usd(r.c.cambio)}`], [E2("Total estimado para ti", "Estimated total for you"), usd(r.c.total), true]]} /><p className="lct-leg">{notaParaTi(r.c, es)}</p></>
      : r ? <p className="lct-leg">{r.por === "estado" ? E2("Todavía no tenemos el impuesto de ese estado. Pídele al dealer la cuenta por escrito.", "We do not have that state’s tax yet. Ask the dealer for the numbers in writing.") : r.por === "valor" ? E2("Ese valor pasa del precio de este carro. Pídele al dealer la cuenta por escrito.", "That value is above this car’s price. Ask the dealer for the numbers in writing.") : E2("Ese carro ya no está. Recarga la página.", "That car is gone. Reload the page.")}</p> : null}</div></Caja>;
}
export function HojaAutos({ v }: { v: DlV }) {
  const { ap, E2, nm, es } = v, c = v.hoja ? ap.carros.find((x) => x.id === v.hoja) : undefined, s = v.hoja && !c ? ap.servicios.find((x) => x.id === v.hoja) : undefined, id = (c ?? s)?.id;
  if (!id) return null;
  const al = () => { v.cerrar(); if (v.pide) v.acc.pedir(v.pedirHref(id)); else if (ap.negocio.telefono) v.acc.llamar(); else v.acc.escribir(id); }, foto = ap.negocio.foto ? [ap.negocio.foto] : [];
  if (s) { const it = v.itemS(s); return <Abierto key={id} t={it.name} fotos={s.foto ? [s.foto] : foto} precio={it.price} sub={it.desc} es={es} cerrar={v.cerrar} etiqueta="Servicio · autos" pie={{ t: it.price, s: enFrase(it.meta), cta: v.pide ? it.btn : v.llamarC.l, al }}>
    <Oks l={[s.cents ? E2("El precio es el total; lo que va aparte se dice antes.", "The price is the total; anything extra is stated first.") : s.gratis ? E2("Es gratis y no te compromete.", "It is free and commits you to nothing.") : E2("El negocio no puso precio: pídelo por escrito antes de aceptar.", "The business set no price: get it in writing before you agree."), v.pide ? E2("Pides el día y la hora aquí; te confirman.", "Request the day and time here; they confirm.") : E2("Se pide llamando o escribiendo al lugar.", "Request it by calling or messaging the place.")]} /></Abierto>; }
  const x = c!, p = x.puerta, de = (L: readonly (readonly [string, string, string])[], k: string | null) => (k ? (L.find((t) => t[0] === k) ?? L[0]!)[es ? 1 : 2] : ""), pct = es ? pctBp(p.taxBp).replace(" %", "%") : pctBp(p.taxBp).replace(" %", "%"), pago = pagoTexto(x.est, es), bh = bhphTexto(x.bhph, es), notas = notasCarro(x, es), R = x.retiros ?? [], otros = ap.carros.filter((y) => y.id !== x.id).slice(0, 6), h = x.history ? (x.historySrc ?? E2("Sí", "Yes")) : E2("No lo trae", "Not included");
  return <Abierto key={id} t={nm(x.name)} fotos={x.fotos.length ? x.fotos : foto} precio={usd(p.price)} sub={nm(x.desc)} es={es} cerrar={v.cerrar} comparte={`/n/${ap.negocio.id}?item=${x.id}`} etiqueta="Carro · hoja" pie={{ t: usd(p.otd), s: puertaL(x, es), cta: v.pide ? (es ? QUE[noCircula(x) ? "lote" : "prueba"].pedir.es : QUE[noCircula(x) ? "lote" : "prueba"].pedir.en) : v.llamarC.l, al }}
    tres={[x.hours != null && x.miles == null ? [E2("Horas de motor", "Engine hours"), mil(x.hours)] : x.miles != null ? [E2("Millas", "Miles"), mil(x.miles)] : null, x.drive ? [E2("Tracción", "Drive"), de(DRIVE, x.drive)] : [E2("Año", "Year"), String(x.year)], [E2("Título", "Title"), mayu(TITULO(E2)[x.title].replace(/^Título /, "").replace(/ title$/, ""))]].filter((y) => y !== null) as [string, string][]}>
    {x.title === "salvage" ? <Aviso>{notas[0]}</Aviso> : null}{x.status === "pending" ? <Aviso>{E2("Alguien ya lo apartó en persona.", "Someone already put it on hold in person.")}</Aviso> : null}{R.some((y) => y.noManejar) ? <Aviso>{E2("No lo manejes: tiene un retiro del fabricante. Mira abajo cuál.", "Do not drive it: it has a manufacturer recall. See which one below.")}</Aviso> : null}
    <Caja t={E2("Lo que pagas en total", "What you pay in total")} data-screen-label="Carro · en la puerta"><Kv l={[[E2("Precio", "Price"), usd(p.price)], [`${E2("Impuesto", "Tax")} ${pct}`, usd(p.tax)], [E2("Cargo del dealer", "Dealer fee"), usd(p.fee)], [E2("Placas y título", "Tags and title"), p.tags == null ? E2("Aparte", "Separate") : usd(p.tags)], [puertaL(x, es), usd(p.otd), true]]} /><p className="lct-leg">{p.tags == null ? (es ? PLACAS_APARTE.es : PLACAS_APARTE.en) : E2("Antes de firmar te lo dan por escrito. Nada se agrega después.", "You get it in writing before you sign. Nothing is added later.")}</p></Caja>
    {pago ? <Caja t={E2("Si lo pagas por mes", "If you pay monthly")} data-screen-label="Carro · pago de ejemplo"><p><b>{pago}</b></p><p className="lct-leg">{totalPagoTexto(x.est!, es)}. {es ? SIN_GARANTIA.es : SIN_GARANTIA.en}</p></Caja> : null}
    {bh ? <Caja t={E2("Sin crédito", "No credit")} data-screen-label="Carro · compre aquí pague aquí"><p><b>{bh}</b></p><p className="lct-leg">{es ? SIN_GARANTIA.es : SIN_GARANTIA.en}</p></Caja> : null}
    {ap.estado ? <ParaTi item={x.id} estado={ap.estado} trade={ap.trade} es={es} /> : null}
    <h2>{E2("El carro", "The car")}</h2><div className="lct-lkv"><Kv l={[[E2("Año", "Year"), String(x.year)], [E2("Transmisión", "Transmission"), de(TRANS, x.trans)], [E2("Combustible", "Fuel"), de(FUEL, x.fuel)], [E2("Tracción", "Drive"), de(DRIVE, x.drive)], [E2("Título", "Title"), TITULO(E2)[x.title]], [E2("Historial", "History"), h], [E2("Inspección del estado", "State inspection"), x.inspeccion ? E2("Sí", "Yes") : "No"], [E2("Garantía", "Warranty"), GARANTIA(es)[x.warranty]], x.vin ? ["VIN", x.vin] : null]} /></div>
    <section data-screen-label="Carro · lo que debes saber"><h2>{E2("Lo que debes saber", "Good to know")}</h2><Oks l={notas} /></section>
    {ap.retirosCargados || R.length ? <section data-screen-label="Carro · retiros del fabricante"><h2>{E2("Avisos del fabricante", "Manufacturer recalls")}{R.length ? `: ${R.length}` : ""}</h2>{R.slice(0, 4).map((y) => <div key={y.campana} className="lcn-sv" data-retiro={y.campana}><span><b>{y.noManejar ? E2("No lo manejes. ", "Do not drive. ") : ""}{y.componente ?? E2("Retiro", "Recall")}</b>{y.resumen ? <small>{y.resumen}</small> : null}<small>NHTSA {y.campana}{y.fecha ? `, ${y.fecha}` : ""}</small></span></div>)}
      {es && R.some((y) => y.resumen) ? <p className="lct-leg">El texto es el oficial de NHTSA, en inglés.</p> : null}<p className="lct-leg">{R.length ? E2(`Son los retiros de este modelo y año. Si este carro ya se arregló lo confirma su VIN${x.vin ? ` (${x.vin})` : ""}: pídele el comprobante al dealer o búscalo en nhtsa.gov/recalls. Arreglarlo es gratis en el concesionario de la marca.`, `These are the recalls for this model and year. Whether this car was fixed is confirmed by its VIN${x.vin ? ` (${x.vin})` : ""}: ask the dealer for proof or look it up at nhtsa.gov/recalls. The repair is free at the brand’s dealership.`) : E2("NHTSA no tiene retiros para este modelo y año.", "NHTSA has no recalls for this model and year.")}</p></section> : null}
    <p className="lct-leg">{E2("La prueba de manejo es gratis y no te compromete. Pides el día y la hora aquí; te confirman.", "The test drive is free and commits you to nothing. Request the day and time here; they confirm.")}</p>
    {otros.length ? <><h2>{E2("Otros en este lote", "Others on this lot")}</h2><Riel l={otros.map((x) => anun(v, x, notasCarro(x, v.es)))} abrir={(z) => v.abrir(z)} /></> : null}
  </Abierto>;
}
