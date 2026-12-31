"use client";
/* 30 dic (MG) · Tiendas en la página nueva: la vitrina con foto, las tallas, lo que va por encargo o en plan de pagos, lo que se compra allá, los servicios y lo que se renta por día.
   El carrito, los topes y lo que se dice salen de useTienda (Tienda.tsx); el servidor vuelve a mirar todo al enviar. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { Foto } from "@tolatino/ui";
import { useEffect, useState } from "react";
import type { ArticuloVenta } from "@/lib/apartados";
import type { ArticuloRenta } from "@/lib/rentas";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaTexto, leerCampos, TOPE_TEXTO_MAX } from "@/lib/encargos-comun";
import { cuotas } from "@/lib/layaway-comun";
import { diasAntes, Foto as SubeFoto, minimoTexto, unidad } from "../encargo";
import { llaveLinea, useTienda, type PropsTienda } from "../Tienda";
import { BarraAbajo } from "./Comun";
import { Antes, Aviso, Buscador, Corazon, Cuanto, sinAcentos, Vitrina } from "./Venta";

export type SeccionTienda = { id: string; name: { es: string; en: string } };
type Bi = { es: string; en: string };
/* Lo que dice la foto: primero lo que impide apartar, luego lo que apura. */
export function marcaDe(x: ArticuloVenta, es: boolean): { t?: string; av?: boolean } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return x.sinTasa ? { t: E2("Solo en la tienda", "In store only") } : x.quedan < 1 ? { t: E2("Agotado", "Sold out"), av: true } : x.encargo ? { t: E2("Por encargo", "Made to order") } : x.quedan <= 3 ? { t: E2(x.quedan === 1 ? "Queda 1" : `Quedan ${x.quedan}`, `${x.quedan} left`), av: true } : x.cond ? { t: x.cond === "u" ? E2("Usada", "Used") : E2("Nueva", "New") } : {};
}
export function abajoDe(x: ArticuloVenta, es: boolean, plan: PropsTienda["plan"]) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), T = x.tallas, l = x.label ? (es ? x.label.es : x.label.en || x.label.es) : E2("Tallas", "Sizes");
  if (x.k === "plan" && plan) return `${E2("Abono", "Down")} ${usd(cuotas(x.precio, plan).abono)}, ${plan.n} ${E2("pagos", "payments")}`;
  if (x.encargo) return [diasAntes(E2, x.encargo.lead), minimoTexto(E2, x.encargo)].filter(Boolean).join(", ");
  return T.length > 1 ? `${/^talla$/i.test(l) ? "Tallas" : /^size$/i.test(l) ? "Sizes" : l} ${T[0]!.label} ${E2("a", "to")} ${T.at(-1)!.label}` : T.length ? `${l} ${T[0]!.label}` : undefined;
}

export function Rentar({ L, negocio, es, ir }: { L: ArticuloRenta[]; negocio: string; es: boolean; ir: (href: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es);
  return <div data-screen-label="Ficha · rentar"><p className="lc-gris">{E2("Pagas por día y dejas un depósito que vuelve a tu tarjeta al traerlo.", "You pay by the day and leave a deposit that goes back to your card when you return it.")}</p>
    <div className="lct-dos">{L.map((x) => { const no = x.quedan < 1, y = <><span className="lct-ff">{x.foto ? <Foto src={x.foto} alt="" ancho={96} /> : <Ic n="hora" s={34} />}</span><span><b>{nm(x.n)}</b>{nm(x.d) ? <small>{nm(x.d)}</small> : null}<span className="lct-pr">{usd(x.precio)} {E2("al día", "a day")}</span><small>{x.dep ? `${E2("Depósito", "Deposit")} ${usd(x.dep)}` : E2("Sin depósito", "No deposit")}{x.veh?.mpd ? E2(`, ${x.veh.mpd} millas al día`, `, ${x.veh.mpd} miles a day`) : ""}</small></span>{no ? <span className="lct-pil">{E2("Rentadas hoy", "All out today")}</span> : <Ic n="sig" s={20} />}</>;
      return no ? <div key={x.id} className="lct-fil" data-renta={x.id}>{y}</div> : <button key={x.id} type="button" className="lct-fil" data-renta={x.id} onClick={() => ir(`/n/${negocio}/rentar?a=${x.id}`)}>{y}</button>; })}</div></div>;
}

export function PestTienda({ secciones = [], nombre, pide = null, alAbrir, sinRenta, ...p }: PropsTienda & { secciones?: SeccionTienda[]; nombre: string; pide?: string | null; alAbrir?: () => void; sinRenta?: boolean }) {
  const { L, V, negocio, es, mia, plan = null, pop = [], sesion = false, local = null } = p, t = useTienda(p);
  const { E2, router, nm, carro, hoja, setHoja, qi, setQi, ti, setTi, gomas, fSize, setFSize, fCond, setFCond, campos, setCampos, campoErr, setCampoErr, subiendo, setSubiendo, tomaEnc, hayEnc, gd, avisoG, guardar, mine, ventas, sinGoma, nC, totC, esPlan, agregar, H, enCarro, ab, abrir, directo, mas, menos, enLinea, nota, cambios } = t;
  const [q, setQ] = useState(""), [g, setG] = useState(""), b = sinAcentos(q.trim()), vivos = V.filter((x) => x.k !== "plan" || !!plan), secs = secciones.filter((s) => vivos.some((x) => x.sec === s.id));
  /* Desde el Resumen o de vuelta de entrar: la hoja de ese artículo se abre una vez. */
  useEffect(() => { if (!pide) return; const x = vivos.find((z) => z.id === pide); if (x) abrir(x); alAbrir?.(); }, [pide]); // eslint-disable-line react-hooks/exhaustive-deps
  const ve = ventas.filter((x) => (x.k !== "plan" || !!plan) && (b ? sinAcentos(`${nm(x.n)} ${nm(x.d)}`).includes(b) : !g || x.sec === g)), ver = () => router.push(`/n/${negocio}/apartar`);
  const Art = ({ x }: { x: ArticuloVenta }) => { const m = marcaDe(x, es), n = enCarro(x); return <Vitrina id={x.id} es={es} foto={x.foto} nombre={nm(x.n)} precio={usd(x.precio)} unidad={x.encargo && x.encargo.pack > 1 ? `/ ${unidad(E2, x.encargo.pack)}` : undefined} antes={x.was != null ? usd(x.was) : null} abajo={abajoDe(x, es, plan)} marca={m.t} avisa={m.av} no={x.quedan < 1 && !x.sinTasa} en={n ? String(n) : undefined} abrir={() => abrir(x)} mas={directo(x) ? () => mas(x) : undefined} menos={() => menos(x)} />; };
  const pops = pop.map((id) => vivos.find((x) => x.id === id)).filter((x): x is ArticuloVenta => !!x), dentro = local?.arts.filter((x) => !x.serv && (!b || sinAcentos(nm(x.n)).includes(b))) ?? [], serv = local?.arts.filter((x) => x.serv) ?? [];
  const arts = (n: number) => `${n} ${n === 1 ? E2("artículo", "item") : E2("artículos", "items")}`, sub = hayEnc ? E2("Se cobra cuando la tienda confirma", "Charged when the store confirms") : enLinea ? E2(`Te lo guardan ${H} h. Tú escoges cuándo pagas`, `Kept ${H} h. You choose when to pay`) : E2(`Te lo guardan ${H} h. Pagas al recoger`, `Kept ${H} h. Pay at pickup`), verL = hayEnc ? E2("Ver encargo", "View order") : E2("Ver apartado", "View hold");
  return <div data-screen-label="Ficha · tienda" data-menu="c">
    {ab ? <button type="button" className="lcn-mia" onClick={() => router.push(`/apartado/${ab.numero}`)}><Ic n="bolsa" /><span><b>{ab.encargo ? E2("Tu encargo", "Your special order") : E2("Tu apartado", "Your hold")}: {arts(ab.n)}, {usd(ab.tot)}</b><small>{ab.st === "confirmed" ? (ab.encargo ? E2("Confirmado", "Confirmed") : E2("Guardado", "Held")) : ab.st === "change_proposed" ? E2("Falta algo", "Item missing") : E2("Enviado", "Sent")}{ab.encargo ? `. ${E2("Para el", "For")} ${es ? diaTexto(ab.encargo).es : diaTexto(ab.encargo).en}` : ""}</small></span><Ic n="sig" s={20} /></button> : null}
    {!gomas && vivos.length > 5 ? <Buscador q={q} al={setQ} nombre={nombre} es={es} /> : null}
    {gomas ? <div className="lcn-chips" role="group" aria-label={E2("Filtrar gomas", "Filter tires")}>
      {mia.goma ? <button type="button" className="lcn-chip" aria-pressed={!!mine} onClick={() => setFSize("mine")}>{E2("Para tu ", "For your ")}{mia.goma.modelo}, {mia.goma.size}</button> : <button type="button" className="lcn-chip" onClick={() => router.push(`/n/${negocio}?tab=svc`)}><Ic n="mas" s={18} />{E2("Agrega tu vehículo", "Add your vehicle")}</button>}
      <button type="button" className="lcn-chip" aria-pressed={fSize === "all"} onClick={() => setFSize("all")}>{E2("Todas las medidas", "All sizes")}</button>
      {(["n", "u"] as const).map((k) => <button key={k} type="button" className="lcn-chip" aria-pressed={fCond === k} onClick={() => setFCond(fCond === k ? "all" : k)}>{k === "n" ? E2("Nuevas", "New") : E2("Usadas", "Used")}</button>)}</div>
      : secs.length > 1 && !b ? <div className="lcn-chips" role="group" aria-label={E2("Secciones", "Sections")}>{[{ id: "", n: E2("Todo", "All") }, ...secs.map((s) => ({ id: s.id, n: nm(s.name) }))].map((s) => <button key={s.id} type="button" className="lcn-chip" aria-pressed={g === s.id} onClick={() => setG(s.id)}>{s.n}</button>)}</div> : null}
    {nC ? <button type="button" className="lct-ped lcn-d" onClick={ver}><Ic n="bolsa" /><span><b>{verL}, {arts(nC)}</b><small>{usd(totC)}. {sub}</small></span><Ic n="sig" s={20} /></button> : null}
    {sinGoma ? <div className="lct-nada"><Ic n="carro" s={40} /><h2>{mine ? E2(`Hoy no hay gomas ${mia.goma!.size}`, `No ${mia.goma!.size} tires today`) : E2("No hay gomas con ese filtro", "No tires with that filter")}</h2><p>{E2("Pregunta al taller: las consiguen en uno o dos días.", "Ask the shop: they can get them in a day or two.")}</p><button type="button" className="lc-b2" onClick={() => { setFSize("all"); setFCond("all"); }}>{E2("Ver todas", "See all")}</button></div> : null}
    {pops.length && !b && !g && pops.length < ve.length ? <section className="lct-g" data-screen-label="Ficha · tienda · lo más pedido"><h3>{E2("Lo más pedido", "Most ordered")}</h3><div className="lct-vits">{pops.map((x) => <Art key={x.id} x={x} />)}</div></section> : null}
    {ve.length ? <section className="lct-g">{pops.length && !b && !g && pops.length < ve.length ? <h3>{E2("Todo", "Everything")}</h3> : null}<div className="lct-vits">{ve.map((x) => <Art key={x.id} x={x} />)}</div></section> : null}
    {(b || g) && !ve.length && !dentro.length ? <div className="lct-nada"><Ic n="lupa" s={40} /><h2>{E2("No encontramos eso", "We could not find that")}</h2><p>{E2("Escribe otra palabra o pregúntale a la tienda.", "Try another word or ask the store.")}</p><button type="button" className="lc-b2" onClick={() => { setQ(""); setG(""); }}>{E2("Ver todo", "See all")}</button></div> : null}
    {L.length && !sinRenta && !b && !g ? <section className="lct-g"><h3>{E2("Se renta por día", "Rent by the day")}</h3><Rentar L={L} negocio={negocio} es={es} ir={(h) => router.push(h)} /></section> : null}
    {dentro.length && !g ? <section className="lct-g" data-screen-label="Tienda · se compra en la tienda"><h3>{E2("Se compra en la tienda", "Bought in store")}</h3><p className="lc-gris">{E2("Esto no se aparta ni se envía: pasa por la tienda.", "These are not held or shipped: stop by the store.")}{dentro.some((x) => x.edad) ? E2(" Lo de 21 o más pide identificación.", " 21+ items need ID.") : ""}</p>
      <div className="lct-vits">{dentro.map((x) => <Vitrina key={x.id} id={x.id} es={es} foto={x.foto} nombre={nm(x.n)} precio={usd(x.precio)} abajo={nm(x.d) || undefined} marca={x.edad ? E2("21 o más, en la tienda", "21+, in store") : E2("Solo en la tienda", "In store only")} />)}</div></section> : null}
    {serv.length && !g && !b ? <section className="lct-g" data-screen-label="Tienda · servicios"><h3>{E2("Servicios en la tienda", "In-store services")}</h3>{serv.map((x) => <div key={x.id} className="lcn-sv" data-local={x.id}><span><b>{nm(x.n)}</b>{nm(x.d) ? <small>{nm(x.d)}</small> : null}</span><em>{usd(x.precio)}</em></div>)}<p className="lct-leg">{E2("Se hacen en la tienda y se pagan ahí: llama o pasa.", "Done and paid at the store: call or stop by.")}</p></section> : null}
    <p className="lct-leg">{(sinRenta ? V.length : L.length || vivos.length) ? nota : ""}{V.some((x) => x.encargo) ? ` ${E2("Lo que va por encargo se paga en línea y se cobra cuando la tienda confirma.", "Made-to-order items are paid online and charged when the store confirms.")}` : ""}{cambios ? ` ${cambios}` : ""}</p>
    {nC ? <BarraAbajo d={{ t: `${usd(totC)}, ${arts(nC)}`, s: sub, cta: verL, al: ver }} /> : null}
    {avisoG && !hoja ? <p className="lct-av" role="status" style={{ position: "sticky", bottom: 100 }}>{avisoG}</p> : null}
    {hoja ? (() => {
      const tl = ti != null ? hoja.tallas[ti] ?? null : null, tq = hoja.tallas.length ? (tl?.quedan ?? 3) : hoja.quedan, enc = hoja.encargo, enPlan = hoja.k === "plan" && !!plan, agotada = hoja.quedan < 1, falta = hoja.tallas.length > 0 && !tl;
      const min = enc ? Math.max(1, enc.min - carro.filter((l) => l.item === hoja.id && llaveLinea(l) !== llaveLinea({ item: hoja.id, v: tl?.id })).reduce((s, l) => s + l.qty, 0)) : 1, max = enc ? 20 : enPlan ? 1 : Math.min(3, Math.max(1, tq)), n = Math.max(min, Math.min(max, qi + 1));
      const cu = enPlan ? cuotas(hoja.precio, plan!) : null, otros = carro.some((l) => esPlan(l.item) !== enPlan || (enPlan && l.item !== hoja.id)), tit = hoja.label ? nm(hoja.label) : E2("Talla", "Size"), m = marcaDe(hoja, es), no = agotada || hoja.sinTasa;
      const listo = () => {
        if (!enc) return agregar(hoja, n, tl?.id);
        if (subiendo) return;
        const v = leerCampos(enc.campos, campos);
        if (!v.ok) { setCampoErr({ campo: v.campo, msg: es ? v.msg.es : v.msg.en }); setTimeout(() => document.querySelector(`[data-campo="${CSS.escape(v.campo)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 0); return; }
        agregar(hoja, n, tl?.id, Object.fromEntries(v.campos.map((x) => [x.k, x.texto ?? x.foto ?? ""])));
      };
      const hechos: string[] = agotada ? [] : hoja.sinTasa ? [E2("Por ahora se compra solo en la tienda.", "For now it is sold in store only.")] : enc ? (tomaEnc ? [E2(`Se hace por encargo: pídelo ${diasAntes(E2, enc.lead)}. Escoges el día antes de enviar y lo recoges en la tienda.`, `Made to order: order ${diasAntes(E2, enc.lead)}. You pick the day before sending and pick it up in store.`), E2("Se paga en línea: se retiene al enviar y se cobra todo cuando la tienda confirma.", "Paid online: held when you send it and charged in full when the store confirms.")] : [])
        : cu ? [E2(`Hoy se retiene el abono de ${usd(cu.abono)} (${plan!.pct}%) y pagas el resto en ${plan!.n} pagos de ${usd(cu.pagos[0]!)}, uno cada ${plan!.cada} días, sin intereses.`, `The ${usd(cu.abono)} down payment (${plan!.pct}%) is held today and you pay the rest in ${plan!.n} payments of ${usd(cu.pagos[0]!)}, one every ${plan!.cada} days, no interest.`), E2("Te lo entregan al terminar de pagar.", "You get it when fully paid.")]
        : [E2(`Te lo guardan ${H} horas, sin pagar nada.`, `They keep it ${H} hours, paying nothing.`), enLinea ? E2("Pagas al recoger, o ahora con tarjeta. El impuesto se suma si el artículo lo lleva; en línea lo ves antes de pagar.", "Pay at pickup, or now by card. Tax is added if the item is taxable; online you see it before paying.") : E2("Pagas en la caja. La tienda suma el impuesto si el artículo lo lleva.", "Pay at the register. The store adds tax if the item is taxable.")];
      return <Hoja t={nm(hoja.n)} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setHoja(null)} data-screen-label="Tienda · artículo" pie={no ? undefined : <span className="lct-pie">{enPlan ? null : <Cuanto q={n} min={min} max={max} es={es} menos={() => setQi(n - 2)} mas={() => setQi(n)} />}<button type="button" className="lc-gde lcn-gb" disabled={falta || (!!enc && (!tomaEnc || subiendo))} onClick={listo}><span>{falta ? `${E2("Escoge", "Choose")}: ${tit.toLowerCase()}` : enc ? E2("Encargar", "Order") : E2("Apartar", "Hold")}</span><span>{usd(cu ? cu.abono : hoja.precio * n)}</span></button></span>}>
        {hoja.foto ? <div className="lct-fg"><div data-fotos={hoja.fotos.length} tabIndex={hoja.fotos.length > 1 ? 0 : undefined} role={hoja.fotos.length > 1 ? "group" : undefined} aria-label={hoja.fotos.length > 1 ? E2(`${hoja.fotos.length} fotos`, `${hoja.fotos.length} photos`) : undefined}>{(hoja.fotos.length ? hoja.fotos : [hoja.foto]).map((x, i) => <Foto key={x} src={x} alt={i ? "" : nm(hoja.n)} ancho={540} urgente={!i} />)}</div>{hoja.fotos.length > 1 ? <em>{E2(`${hoja.fotos.length} fotos`, `${hoja.fotos.length} photos`)}</em> : null}</div> : null}
        <div className="lct-pz"><span>{usd(hoja.precio)}{enc && enc.pack > 1 ? <small> / {unidad(E2, enc.pack)}</small> : null}</span>{hoja.was != null ? <Antes t={usd(hoja.was)} es={es} /> : null}{m.t ? <span className="lct-pil" data-av={m.av ? "" : undefined}>{m.t}</span> : null}<Corazon si={gd.guardado(hoja.id)} al={() => guardar(hoja.id)} es={es} /></div>
        {nm(hoja.d) ? <p className="lct-de">{nm(hoja.d)}</p> : null}
        {hoja.tallas.length ? <div className="lct-gr" role="group" aria-label={tit}><h3>{tit}</h3><div className="lcn-hrs">{hoja.tallas.map((x, i) => <button key={x.id} type="button" disabled={x.quedan < 1} aria-pressed={ti === i} onClick={() => { setTi(i); setQi(0); }}>{x.label}{x.quedan < 1 ? <small>{E2("Agotada", "Sold out")}</small> : x.quedan <= 2 ? <small>{E2(x.quedan === 1 ? "Queda 1" : `Quedan ${x.quedan}`, `${x.quedan} left`)}</small> : null}</button>)}</div></div> : null}
        {enc && !no ? <>{enc.min > 1 ? <p className="lct-leg">{minimoTexto(E2, enc).replace(/^./, (c) => c.toUpperCase())}.</p> : null}{enc.campos.map((c) => { const et = es ? c.es : c.en, v = campos[c.k] ?? "", tope = Math.min(TOPE_TEXTO_MAX, c.tope ?? TOPE_TEXTO_MAX), err = campoErr?.campo === c.k ? campoErr.msg : "", pon = (x: string) => { setCampos((s) => ({ ...s, [c.k]: x })); setCampoErr((e) => (e?.campo === c.k ? null : e)); };
          return <div key={c.k} className="lct-gr" data-campo={c.k}><h3>{et}<small>{c.req ? E2("Obligatorio", "Required") : E2("Si quieres", "Optional")}</small></h3>{c.tipo === "texto" ? <><textarea className="lcn-tex" style={{ marginTop: 6 }} rows={2} value={v} aria-label={et} aria-invalid={!!err} onChange={(e) => pon([...e.target.value].slice(0, tope).join(""))} /><small className="lc-gris">{[...v].length} / {tope}</small></> : <SubeFoto id={v} nombre={et} err={!!err} onId={pon} es={es} sesion={sesion} volver={`/n/${negocio}?tab=shop&producto=${hoja.id}`} onSubiendo={setSubiendo} />}{err ? <p role="alert" className="lcn-err">{err}</p> : null}</div>; })}</> : null}
        {agotada ? <Aviso>{E2("Está agotado: ahora no se aparta ni se encarga. Vuelve a salir cuando la tienda lo tenga.", "Sold out: it cannot be held or ordered right now. It comes back when the store has it.")}</Aviso> : enc && !tomaEnc && !hoja.sinTasa ? <Aviso>{E2("Se hace por encargo y la tienda no está tomando encargos ahora.", "This is made to order and the store is not taking special orders right now.")}</Aviso> : null}
        <ul className="lct-ok">{[...hechos, ...(cambios && !enc ? [cambios] : [])].map((x) => <li key={x} data-cambios={x === cambios ? "" : undefined}><Ic n="ok" s={18} />{x}</li>)}</ul>
        {otros && !no ? <Aviso>{E2("Lo que va en plan se aparta solo: se quita lo demás de tu apartado.", "Layaway items are held on their own: the rest leaves your hold.")}</Aviso> : null}
        {avisoG ? <p role="status" className="lct-leg">{avisoG}</p> : null}
      </Hoja>;
    })() : null}
  </div>;
}
