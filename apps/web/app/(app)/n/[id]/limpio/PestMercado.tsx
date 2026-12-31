"use client";
/* 30 dic (MG) · Mercados en la página nueva: los pasillos con foto y «+», lo que va por caja (mayoreo), la hoja del producto, «Tu pedido» y cómo se cobra lo que va por peso.
   El carrito, los precios de vista y lo que se puede pedir salen de useMerc y useMay (Mercado.tsx, Mayoreo.tsx); el servidor lo revisa todo al enviar. */
import { bajito, Hoja, Ic, mayu } from "@tolatino/ui/limpio-cliente";
import { Foto } from "@tolatino/ui";
import { useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import { porUnidad, precioCaja } from "@/lib/mayoreo-comun";
import { cajasTexto, escalonesTexto, porUnaTexto, vieneTexto } from "@/lib/mayoreo-texto";
import { elegirOpciones, type GrupoMerc } from "@/lib/merc-opciones";
import type { ProdMerc } from "@/lib/merc-publico";
import { masOpcion } from "@/lib/merc-texto";
import { NOTA_LINEA_MAX, notaLinea } from "@/lib/nota-linea";
import { verAviso } from "@/lib/ver-aviso";
import { Lleva } from "../Lleva";
import { siguienteTexto, type May } from "../Mayoreo";
import { QTY, unidadMerc, type LineaMerc, type Me } from "../Mercado";
import { Bloque, enFrase as fr, Lado, LadoVacio, type BarraD } from "./Comun";
import { Antes, Aviso, Buscador, Corazon, Cuanto, sinAcentos, Vitrina } from "./Venta";

const lleno = (v: Me) => (v.mp.lleno ? <Aviso data-merc-lleno="">{v.E2(`Este mercado no toma más pedidos en línea este mes. Ve directo${v.mp.negocio.telefono ? " o llámalo" : ""}.`, `This market takes no more online orders this month. Walk in${v.mp.negocio.telefono ? " or call" : ""}.`)}</Aviso> : null);
const uds = (v: Me, id: string) => (v.mio?.lines ?? []).filter((l) => l.item === id).reduce((a, l) => a + l.q, 0);
/* El servidor solo toma estas cantidades (QTY_MERC, lib/mercado.ts): menos y más van de una a la otra. */
const paso = (L: number[], q: number, d: 1 | -1) => (d > 0 ? L.find((x) => x > q) : L.filter((x) => x < q).at(-1)) ?? q;
/* El «+» agrega directo solo lo que va por unidad, sin opciones y sin otro mercado en el pedido; lo demás abre la hoja. */
const directo = (v: Me, p: ProdMerc) => v.pod(p) && p.k !== "peso" && !p.grp.length && !v.otroMercado;
export function Producto({ v, p, estante }: { v: Me; p: ProdMerc; estante?: boolean }) {
  const { E2 } = v, q = uds(v, p.id), puede = v.pod(p), mas = () => (directo(v, p) ? v.agregar(p, { q: paso(QTY[p.k], q, 1) }) : v.abrir(p.id));
  const menos = () => { if ((v.mio?.lines ?? []).filter((l) => l.item === p.id).length > 1) v.verPedido(); else if (q > 1 && directo(v, p)) v.agregar(p, { q: paso(QTY[p.k], q, -1) }); else v.quitar(p.id); };
  return <Vitrina id={p.id} es={v.es} foto={p.foto} nombre={v.nm(p.name)} precio={p.k === "peso" && !estante ? `${usd(p.cents)}/lb` : usd(p.cents)} estante={estante} unidad={p.k === "peso" && estante ? E2("por libra", "per pound") : undefined} antes={p.was != null ? v.antes(p) : null} abajo={p.k === "plato" ? E2("Listo para llevar", "Ready to go") : undefined}
    marca={p.ago ? E2("Se acabó hoy", "Sold out today") : p.edad ? (p.alcohol ? E2("21 o más", "21+") : E2("21 o más, en la tienda", "21+, in store")) : p.tienda ? E2("Solo en la tienda", "In store only") : undefined} no={p.ago} en={q ? (p.k === "peso" ? `${q} lb` : String(q)) : undefined} abrir={() => v.abrir(p.id)} mas={puede ? mas : undefined} menos={menos} />;
}

export function TuPedido({ v }: { v: Me }) {
  const { E2 } = v;
  if (!v.mio || !v.tot.n) return null;
  return <button type="button" className="lct-ped" data-screen-label="Ficha · tu pedido del mercado" onClick={v.verPedido}><Ic n="bolsa" /><span><b>{E2("Tu pedido", "Your order")}, {v.tot.n} {v.tot.n === 1 ? E2("producto", "item") : E2("productos", "items")}</b><small>{E2("Estimado", "Estimate")} {usd(v.tot.est)}{v.tot.lb > 0 ? E2(". Lo que va por peso se cobra al pesar", ". By-weight items are charged when weighed") : ""}</small></span><Ic n="sig" s={20} /></button>;
}

export function Pasillos({ v, escribir }: { v: Me; escribir: (() => void) | null }) {
  const { E2 } = v, [q, setQ] = useState(""), [g, setG] = useState(""), b = sinAcentos(q.trim()), secs = v.secs.map((s) => ({ ...s, t: fr(s.title) }));
  const ve = secs.filter((s) => !g || b || s.title === g).map((s) => ({ ...s, items: s.items.filter((p) => !b || sinAcentos(`${v.nm(p.name)} ${v.nm(p.desc)}`).includes(b)) })).filter((s) => s.items.length);
  const pie = [v.ord && v.mp.prods.some((p) => p.k === "peso") ? E2("Lo que va por peso lo cobran por lo que pese de verdad, con la foto de la balanza.", "By-weight items are charged for what they really weigh, with the scale photo.") : "", v.h.ebt ? E2("EBT solo en la tienda.", "EBT in store only.") : ""].filter(Boolean).join(" ");
  return <div data-screen-label="Ficha · productos" data-menu="c">
    {lleno(v)}{v.may ? <Mayoreo v={v.may} /> : null}<TuPedido v={v} />
    {v.mp.prods.length ? <Buscador q={q} al={setQ} nombre={v.mp.negocio.nombre} es={v.es} /> : null}
    {!b && secs.length > 1 ? <div className="lct-pas" role="group" aria-label={E2("Pasillos", "Aisles")}>{secs.map((s) => { const f = s.items.find((p) => p.foto)?.foto; return <button key={s.title} type="button" aria-pressed={g === s.title} onClick={() => setG(g === s.title ? "" : s.title)}><i>{f ? <Foto src={f} alt="" ancho={76} /> : <Ic n="bolsa" s={28} />}</i><b>{s.t}</b></button>; })}</div> : null}
    {ve.map((s) => <section key={s.title} className="lct-g"><h3>{s.t}</h3><div className="lct-vits">{s.items.map((p) => <Producto key={p.id} v={v} p={p} estante />)}</div></section>)}
    {b && !ve.length ? <div className="lct-nada"><Ic n="lupa" s={40} /><h2>{E2(`No encontramos «${q.trim()}»`, `Nothing found for “${q.trim()}”`)}</h2><p>{E2("Escríbele al supermercado, a veces lo consiguen.", "Message the supermarket, sometimes they can get it.")}</p><button type="button" className="lc-b2" onClick={escribir ?? (() => setQ(""))}>{escribir ? E2("Preguntar", "Ask") : E2("Ver todo", "See all")}</button></div> : null}
    {pie ? <p className="lct-leg">{pie}</p> : null}
  </div>;
}

/* ── Por caja (mayoreo) ── */
export function Condiciones({ v }: { v: May }) {
  const c = v.cat, E2 = (a: string, b: string) => dosIdiomas(v.es, a, b);
  return <Aviso ic="tienda" data-may-condiciones="">{c.minimo ? `${E2("Pedido mínimo", "Minimum order")} ${usd(c.minimo)}` : E2("Sin pedido mínimo", "No minimum order")}{c.entrega.on && !c.lleno && c.minimoEntrega > c.minimo ? E2(`, con entrega ${usd(c.minimoEntrega)}`, `, ${usd(c.minimoEntrega)} with delivery`) : ""}. {c.soloNegocios ? E2("Vende solo a negocios.", "Sells to businesses only.") : E2("Vende a negocios y a cualquier persona.", "Sells to businesses and to anyone.")}</Aviso>;
}
export function Mayoreo({ v }: { v: May }) {
  const { cat, es, C } = v, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), p = v.hoja ? cat.productos.find((x) => x.id === v.hoja) : undefined;
  return <section className="lct-g" data-screen-label="Ficha · al por mayor"><h3>{E2("Por caja", "By the case")}</h3><Condiciones v={v} />
    <div className="lct-dos">{cat.productos.map((x) => {
      const q = C.son.get(x.id) ?? 0, hoy = precioCaja(x.cents, x.escalones, q || x.min, x.oferta).cents, sig = siguienteTexto(x, q, es), n = nm(x.nombre), mas = () => (x.grupos.length ? v.abrir(x.id) : v.cambiar(x, 1));
      return <div key={x.id} data-caja={x.id} className="lct-fil"><span className="lct-ff">{x.foto ? <Foto src={x.foto} alt="" ancho={96} /> : <Ic n="bolsa" s={34} />}</span><div><b>{n}</b><span className="lct-pr">{usd(hoy)}{x.was != null ? <Antes t={usd(x.was)} es={es} /> : null}</span><small>{vieneTexto(x, es)}, {porUnaTexto(porUnidad(hoy, x.trae), x, es)}</small>
        {x.escalones.length ? <small data-escalones="">{escalonesTexto(x.escalones, x.empaque, es).replace(/ · /g, ", ")}</small> : null}{sig ? <small data-siguiente="" className="lc-abi" style={{ color: "var(--vt)" }}>{sig}</small> : null}
        <div className="lct-pils">{x.min > 1 ? <span className="lct-pil">{E2("Mínimo", "Minimum")} {cajasTexto(x.empaque, x.min, es)}</span> : null}{!x.puede && !cat.lleno ? <span className="lct-pil">{E2("No se puede pedir ahora", "Not available now")}</span> : !cat.lleno && x.quedan != null && x.quedan <= 10 ? <span className="lct-pil" data-av="">{E2(`Quedan ${x.quedan}`, `${x.quedan} left`)}</span> : null}</div></div>
        {!x.puede ? null : q ? <Cuanto q={q} min={0} max={Math.min(99, x.quedan ?? 99)} es={es} nombre={n} menos={() => (x.grupos.length ? v.ordenar() : v.cambiar(x, -1))} mas={mas} /> : <button type="button" className="lc-b2" aria-label={`${E2("Agregar", "Add")}: ${n}`} onClick={mas}>{E2("Agregar", "Add")}</button>}</div>; })}</div>
    {cat.lleno ? null : <><button type="button" className="lc-gde" style={{ marginTop: 16 }} disabled={!C.n} onClick={v.ordenar}>{C.n ? `${E2("Ordenar", "Order")}, ${usd(C.sub)}` : E2("Ordenar", "Order")}</button>{!C.n ? <p className="lct-leg" data-te-falta="">{cat.productos.some((x) => x.puede) ? E2("Falta: escoge al menos una caja", "Still needed: pick at least one case") : E2("Ahora no hay cajas para pedir", "No cases to order right now")}</p> : null}</>}
    {p ? <HojaProducto key={p.id} es={es} p={{ name: p.nombre, cents: p.cents, grp: p.grupos, k: "unid", nota: true }} puede foto={p.foto} onClose={v.cerrar} cta={E2("Agregar", "Add")} min={p.min} max={Math.min(99, p.quedan ?? 99)} unidadDe={(q) => precioCaja(p.cents, p.escalones, q + (C.son.get(p.id) ?? 0), p.oferta).cents}
      precio={<span>{usd(precioCaja(p.cents, p.escalones, p.min, p.oferta).cents)}</span>} descr={vieneTexto(p, es)} onOk={(x) => v.agregar({ item: p.id, ...x })} /> : null}
  </section>;
}

/* ── La hoja del producto ── */
type ConOpciones = { name: { es: string; en: string }; cents: number; grp: GrupoMerc[] };
/* Lo elegido al abrir (la misma regla de Mercado.tsx): nuevo, la primera de cada grupo obligatorio de una sola si no cuesta más; al editar, solo lo que sigue igual. */
function inicial(p: ConOpciones, l: LineaMerc | null): Record<string, number[]> {
  if (!l) return Object.fromEntries(p.grp.flatMap((g) => { const ix = g.o.findIndex((o) => !o.off); return g.req && g.max === 1 && ix >= 0 && !g.o[ix]!.cents ? [[g.id, [ix]]] : []; }));
  if (l.ch == null) { const E = elegirOpciones(p.name, p.grp, l); return E.ok ? Object.fromEntries(E.ops.map((o) => [o.gid, [o.ix]])) : {}; }
  return Object.fromEntries(p.grp.map((g) => [g.id, (l.ch?.[g.id] ?? []).filter((ix, i) => { const o = g.o[ix]; return !!o && !o.off && l.k?.[g.id]?.[i] === o.es && l.c?.[g.id]?.[i] === o.cents; }).slice(0, g.max)]));
}
export function HojaProducto({ es, p, linea = null, puede, foto, precio, descr, tags, noPuede, corazon, pieNo, aviso, ebt, avisoCaja, otro, cta, onOk, onClose, pasos = null, min = pasos?.[0] ?? 1, max = pasos?.at(-1) ?? 99, unidadDe }: {
  es: boolean; p: ConOpciones & { k: string; nota: boolean }; linea?: LineaMerc | null; puede: boolean; foto: string | null; precio: ReactNode; descr?: string; tags?: string[]; noPuede?: ReactNode; corazon?: ReactNode; pieNo?: ReactNode; aviso?: string | null; ebt?: boolean; avisoCaja?: string | null; otro?: boolean; cta: string;
  onOk: (x: Omit<LineaMerc, "item">) => void; onClose: () => void; pasos?: number[] | null; min?: number; max?: number; unidadDe?: (q: number) => number }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), peso = p.k === "peso";
  const [q, setQ] = useState(linea?.q ?? min), [sel, setSel] = useState(() => inicial(p, linea)), [nota, setNota] = useState(linea?.nota ?? ""), grupos = p.grp.filter((g) => g.o.some((o) => !o.off));
  const total = unidadMerc(p, sel, unidadDe ? unidadDe(q) : p.cents) * q, n = p.nota ? notaLinea(nota) : null, faltan = grupos.filter((g) => g.req && !(sel[g.id] ?? []).length);
  const titulo = (g: GrupoMerc) => (/^corte$/i.test(g.name.es) ? E2("¿Cómo lo quieres?", "How do you want it?") : /^punto$/i.test(g.name.es) ? E2("¿De qué punto?", "How ripe?") : nm(g.name));
  const elegir = (g: GrupoMerc, ix: number) => setSel((s) => { const c = s[g.id] ?? [], nx = c.includes(ix) ? (g.req && g.max === 1 ? c : c.filter((x) => x !== ix)) : g.max === 1 ? [ix] : c.length < g.max ? [...c, ix] : c; return { ...s, [g.id]: nx }; });
  const ok = () => {
    const ch = Object.fromEntries(p.grp.flatMap((g) => (sel[g.id]?.length ? [[g.id, [...sel[g.id]!].sort((a, b) => a - b)]] : []))), de = <T,>(f: (o: GrupoMerc["o"][number]) => T) => Object.fromEntries(p.grp.flatMap((g) => (ch[g.id] ? [[g.id, ch[g.id]!.map((i) => f(g.o[i]!))]] : [])));
    onOk({ q, ch, k: de((o) => o.es), c: de((o) => o.cents), ...(n?.ok && n.nota ? { nota: n.nota } : {}) });
  };
  return <Hoja t={nm(p.name)} cerrarL={E2("Cerrar", "Close")} onCerrar={onClose} data-screen-label="Producto · Mercados"
    pie={puede ? <span className="lct-pie"><Cuanto q={q} l={peso ? `${q} lb` : undefined} min={min} max={max} es={es} menos={() => setQ(pasos ? paso(pasos, q, -1) : q - 1)} mas={() => setQ(pasos ? paso(pasos, q, 1) : q + 1)} /><button type="button" className="lc-gde lcn-gb" disabled={faltan.length > 0 || (!!n && !n.ok)} onClick={ok}><span>{faltan.length === 1 ? `${E2("Escoge", "Choose")}: ${nm(faltan[0]!.name).toLowerCase()}` : faltan.length ? E2(`Escoge ${faltan.length} opciones`, `Choose ${faltan.length} options`) : cta}</span><span data-total-linea="">{usd(total)}</span></button></span> : pieNo}>
    {foto ? <div className="lct-fg"><div><Foto src={foto} alt="" ancho={540} urgente /></div>{corazon}</div> : null}
    <div className="lct-pz">{precio}{foto ? null : corazon}</div>{descr ? <p className="lct-de">{descr}</p> : null}{tags ? <Lleva tags={tags} contiene es={es} /> : null}{avisoCaja ? <p role="alert" className="lcn-err">{avisoCaja}</p> : null}
    {puede ? <>{grupos.map((g) => { const cur = sel[g.id] ?? [], una = g.max === 1 && g.req; return <div key={g.id} className="lct-gr" role="group" aria-label={titulo(g)}><h3>{titulo(g)}<small>{g.req ? (g.max > 1 ? E2(`Escoge hasta ${g.max}`, `Choose up to ${g.max}`) : E2("Escoge 1", "Choose 1")) : E2(`Si quieres, hasta ${g.max}`, `Optional, up to ${g.max}`)}</small></h3>
      {g.o.map((o, i) => (o.off ? null : <label key={i} className="lcn-opc"><input type={una ? "radio" : "checkbox"} name={`g-${g.id}`} checked={cur.includes(i)} disabled={g.max > 1 && !cur.includes(i) && cur.length >= g.max} onChange={() => elegir(g, i)} /><span>{nm(o)}</span><b>{masOpcion(o.cents, peso)}</b></label>))}</div>; })}
      <p className="lct-leg">{peso ? E2(`Pagas lo que pese de verdad. Hoy se retienen ${usd(Math.round(total * 1.1))} y te mandan la foto de la balanza.`, `You pay what it really weighs. ${usd(Math.round(total * 1.1))} is held today and they send the scale photo.`) : E2("Precio del estante. Si no hay, te preguntan antes de cambiarlo.", "Shelf price. If it is out, they ask before swapping.")}{otro ? E2(" Tienes un pedido en otro mercado: si agregas aquí, se reemplaza.", " You have an order at another market; adding here replaces it.") : ""}</p>{ebt ? <p className="lct-leg">{E2("Se puede pagar con EBT en la tienda.", "Can be paid with EBT in store.")}</p> : null}
      {p.nota ? <label className="lct-nota"><b>{E2("Nota para el mostrador", "Note for the counter")}<em> {E2("si quieres", "optional")}</em></b><input value={nota} maxLength={NOTA_LINEA_MAX} aria-label={E2("Nota para el mostrador", "Note for the counter")} placeholder={E2("Sin hueso, en trozos chicos", "Boneless, in small pieces")} onChange={(e) => setNota(e.target.value)} />
        {n && !n.ok ? <span key="mal" role="status" data-bajo-campo="" ref={verAviso} className="lcn-err">{nm(n.msg)}</span> : null}</label> : null}</> : noPuede}
    {aviso ? <p role="status" className="lct-leg">{aviso}</p> : null}
  </Hoja>;
}
export function HojaMercado({ v }: { v: Me }) {
  const { mp, E2, nm } = v, p = v.hoja ? mp.prods.find((x) => x.id === v.hoja) : undefined;
  if (!p) return null;
  return <HojaProducto key={p.id} es={v.es} p={p} pasos={QTY[p.k]} puede={v.pod(p)} foto={p.foto} descr={nm(p.desc)} tags={p.tags} onClose={v.cerrar} onOk={(x) => v.agregar(p, x)} cta={E2("Agregar", "Add")} otro={v.otroMercado} ebt={p.ebt && !p.edad && v.h.ebt} aviso={v.avisoG} corazon={<Corazon si={v.guardado(p.id)} al={() => v.guardar(p.id)} es={v.es} />}
    precio={<><span>{usd(p.cents)}{p.k === "peso" ? <small> {E2("por libra", "per pound")}</small> : null}</span>{p.was != null ? <Antes t={v.antes(p)} es={v.es} /> : null}</>}
    noPuede={<Aviso ic={p.edad ? "ale" : "tienda"}>{p.ago ? E2("Se acabó hoy. Vuelve mañana.", "Sold out today. Back tomorrow.") : p.edad && !p.alcohol ? E2("21 o más, con identificación: se compra en la tienda. No se pide por la app.", "21+ with ID: bought in store. Not ordered in the app.") : !v.ord ? E2("Este mercado no toma pedidos en To’Latino: ve directo.", "This market does not take To’Latino orders: walk in.") : E2("Solo en la tienda: no se pide por la app.", "In store only: not ordered in the app.")}</Aviso>}
    pieNo={<button type="button" className="lc-gde" onClick={v.llegar}>{E2("Cómo llegar", "Directions")}</button>} />;
}

/* ── Resumen, barra y columna ── */
export function ResumenMercado({ v }: { v: Me }) {
  if (v.may && !v.mp.prods.length) return <Bloque t={v.E2("Por caja", "By the case")} data-screen-label="Resumen · al por mayor"><Condiciones v={v.may} />{lleno(v)}</Bloque>;
  return <>{lleno(v)}<TuPedido v={v} /></>;
}
/* Las preguntas del mercado, para «Antes de ir». */
export function preguntasMercado(v: Me): [string, string][] {
  const { E2, h, mp } = v;
  if (!mp.prods.length || !(mp.pro || mp.ord)) return [];
  return [...(v.ord ? [[E2("¿Cómo se cobra lo que va por peso?", "How are by-weight items charged?"), E2("1. Agregas lo que quieres; por libra es un estimado.\n2. Se retiene el estimado más 10%. No se cobra todavía.\n3. Lo pesan y te mandan la foto de la balanza.\n4. Se cobra lo que pesó y el resto se libera en 3 a 5 días.", "1. Add what you want; by the pound is an estimate.\n2. The estimate plus 10% is held. Nothing is charged yet.\n3. They weigh it and send the scale photo.\n4. You pay what it weighed and the rest is released in 3 to 5 days.")] as [string, string]] : []),
    [E2("¿Lo pesan delante de ti?", "Is it weighed in front of you?"), h.pesa ? E2("Sí: la balanza está de frente al cliente.", "Yes: the scale faces the customer.") : E2("Pregunta en el mostrador.", "Ask at the counter.")],
    ...(v.ord ? [[E2("¿Y si algo no hay?", "What if something is out?"), E2("Te preguntan antes de cambiarlo por otro. Si no contestas en 10 minutos, lo quitan y no se cobra.", "They ask before swapping. If you do not answer in 10 minutes, it is removed and not charged.")] as [string, string]] : []),
    [E2("¿Aceptan EBT?", "Do they take EBT?"), h.ebt ? E2("Sí, en la tienda. Los pedidos de la app no se pagan con EBT. El EBT no cubre comida caliente, alcohol, tabaco, limpieza ni comida de mascotas.", "Yes, in store. App orders are not paid with EBT. EBT does not cover hot food, alcohol, tobacco, cleaning items or pet food.") : E2("No.", "No.")],
    ...(mp.edad21 ? [[E2("¿Piden identificación?", "Do they ask for ID?"), mp.prods.some((p) => p.alcohol) ? E2("Sí: el alcohol, el tabaco y el vape son para mayores de 21. Para el alcohol confirmas tu edad al pagar y muestras tu identificación al recibirlo; el tabaco y el vape se compran en la tienda.", "Yes: alcohol, tobacco and vape are 21+. For alcohol you confirm your age when you pay and show ID when you receive it; tobacco and vape are bought in store.") : E2("Sí: licor, cerveza, tabaco y vape son para mayores de 21, con identificación, y se compran en la tienda.", "Yes: liquor, beer, tobacco and vape are 21+ with ID and bought in store.")] as [string, string]] : [])];
}
const datosDe = (v: Me) => v.riel.map((x) => ({ k: fr(x.k), v: x.v.replace(/ · /g, ", ") }));
/* Qué dice la barra de abajo: el pedido que llevas, o cómo se compra. */
export function barraMercado(v: Me, ver: () => void): BarraD {
  const { E2 } = v, may = v.mp.lleno ? null : v.may;
  if (may && (may.C.n || !v.mp.prods.length)) return { t: may.C.n ? usd(may.C.sub) : E2("Por caja", "By the case"), s: may.cat.minimo ? `${E2("Mínimo", "Minimum")} ${usd(may.cat.minimo)}` : E2("Sin mínimo", "No minimum"), cta: E2("Ordenar", "Order"), al: may.C.n ? may.ordenar : ver };
  if (v.mio && v.tot.n) return { t: `${E2("Estimado", "Estimate")} ${usd(v.tot.est)}`, s: v.tot.lb > 0 ? E2("Se cobra lo que pese", "You pay what it weighs") : undefined, total: usd(v.tot.est), cta: `${E2("Ver mi compra", "View my order")} (${v.tot.n})`, al: v.verPedido };
  const d = datosDe(v)[0]!;
  return v.ord ? { t: v.h.env && v.h.pk ? E2("Delivery o recoger", "Delivery or pickup") : v.h.env ? "Delivery" : E2("Para recoger", "For pickup"), s: v.h.pk ? (/^(en|in) /i.test(d.v) ? `${E2("Listo", "Ready")} ${d.v.charAt(0).toLowerCase()}${d.v.slice(1)}` : d.v) : undefined, cta: E2("Comprar", "Shop"), al: ver } : { t: E2("Compras en el local", "Shop in store"), s: v.mp.negocio.direccion ?? undefined, cta: E2("Cómo llegar", "Directions"), al: v.llegar };
}
export function LadoMercado({ v, ver, estado, abierto, dib }: { v: Me; ver: () => void; dib?: ReactNode; estado: string; abierto: boolean }) {
  const b = barraMercado(v, ver);
  if (v.ord && !v.tot.n && !lleno(v) && !v.may?.C.n) return <LadoVacio dib={dib} t={v.E2("Tu compra está vacía", "Your order is empty")} s={v.E2("Toca un producto para agregarlo.", "Tap a product to add it.")} />;
  return <Lado t={b.t} estado={estado} abierto={abierto} datos={datosDe(v)} cta={b.cta} al={b.al}>{lleno(v)}<p className="lct-leg">{v.linea}</p></Lado>;
}
