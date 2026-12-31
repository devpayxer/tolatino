"use client";
/* 30 dic (MG) · La comida en la página nueva: la carta (buscador, secciones, filas con foto y «+»), la hoja del plato, el pedido (hoja, barra y columna) y «Lo más pedido» del Resumen.
   Solo pinta: el carrito, los precios, los totales y los plazos son los de useMenu (MenuCliente.tsx), sin cambiar nada. */
import "./menu.css";
import { fotoFondo } from "@tolatino/ui";
import { Hoja, Ic, recoger, Riel } from "@tolatino/ui/limpio-cliente";
import { useAncho } from "@/app/_ancho/Ancho";
import { FILTROS_DIETA, NOMBRES } from "@/lib/dieta";
import { usd } from "@/lib/dinero-comun";
import { flechas } from "@/lib/tec";
import type { BuscaMn } from "../BuscaMenu";
import { CamposEncargo } from "../encargo";
import { FotosPlato } from "../FotosPlato";
import { Lleva } from "../Lleva";
import type { Mn } from "../MenuCliente";
import { enFrase } from "./Comun";

type Card = Mn["cats"][number]["items"][number];
/* Los precios de la carta llevan siempre sus centavos: «$12» → «$12.00» (solo cómo se escribe; el número es el del gancho). */
const cts = (x: string) => x.replace(/\$(\d{1,3}(?:,\d{3})+|\d+)(?!\d|,\d|\.\d)/g, "$$$1.00");
/* El agotado lo dice en el sitio del precio; «Popular» ya está en el Resumen: ninguno de los dos se repite como etiqueta. */
const AGO = /^(AGOTADO HOY|SOLD OUT TODAY)$/, agotado = (L: { label: string }[]) => L.find((t) => AGO.test(t.label));
const Antes = ({ id, mn }: { id: string; mn: Mn }) => { const w = mn.m.items[id]?.was; return w == null ? null : <s><span className="lc-oculto">{mn.E2("Antes ", "Was ")}</span><span data-precio-antes="">{cts(usd(w))}</span></s>; };
const fondo = (u: string | null | undefined, w: number) => (u ? { backgroundImage: fotoFondo(u, w) } : undefined);
const Etiquetas = ({ L }: { L: { label: string; tone: string }[] }) => { const V = L.filter((t) => t.label !== "POPULAR" && !AGO.test(t.label)); return V.length ? <span className="lcm-ets">{V.map((t) => <span key={t.label} className="lcm-et" data-tono={t.tone}>{enFrase(t.label)}</span>)}</span> : null; };

/* El «+» sobre la foto: sin nada, agrega; con algo, la cantidad; abierto, «−», cuántos y «+» (los mismos nombres de siempre para el lector de pantalla). */
function Mas({ c, desk, mn }: { c: Card; desk: boolean; mn: Mn }) {
  if (c.off) return null;
  const E2 = mn.E2, x = c.qty > 0 && c.open, mas = desk ? c.onPlusD : c.onPlus, menos = desk ? c.onMinusD : c.onMinus;
  return (
    <span className="lcm-mas" data-x={x ? "" : undefined}>
      {x ? <><button type="button" aria-label={c.qty === 1 ? E2("Quitar", "Remove") : E2("Uno menos", "One less")} onClick={() => menos()}><i><Ic n="menos" s={18} /></i></button><b aria-live="polite">{c.qty}</b></> : null}
      <button type="button" aria-label={c.qty === 0 || x ? E2("Agregar", "Add") : `${E2("Cantidad", "Quantity")}: ${c.qty}`} onClick={() => (c.qty === 0 || x ? mas() : c.onExp())}><i data-n={c.qty && !x ? "" : undefined}>{c.qty && !x ? c.qty : <Ic n="mas" s={20} />}</i></button>
    </span>
  );
}

function Fila({ c, desk, mn }: { c: Card; desk: boolean; mn: Mn }) {
  const ago = agotado(c.tags);
  return (
    <div className="lcm-pl" data-plato={c.id} data-off={c.off ? "" : undefined} data-ago={ago ? "" : undefined} data-sel={c.selected ? "" : undefined} onMouseEnter={desk ? c.onEnter : undefined} onMouseLeave={desk ? c.onLeave : undefined}>
      <button type="button" className="lcm-plt" onClick={() => (desk ? c.onDesk() : c.onOpen())}><b>{c.name}</b>{c.desc ? <small>{c.desc}</small> : null}<em>{ago ? enFrase(ago.label) : <>{cts(c.price)}<Antes id={c.id} mn={mn} /></>}{c.forms ? <span className="lcm-formas">{enFrase(c.forms)}</span> : null}</em><Etiquetas L={c.tags} /></button>
      <span className="lcm-ph"><span aria-hidden="true" style={fondo(c.image, 118)} /><Mas c={c} desk={desk} mn={mn} /></span>
    </div>
  );
}

/* Un plato en la tira: foto ancha con «+», nombre y precio. */
const Tira = ({ c, desk, mn }: { c: Card; desk: boolean; mn: Mn }) => (
  <div className="lcm-pop" data-off={c.off ? "" : undefined} data-sel={c.selected ? "" : undefined} onMouseEnter={desk ? c.onEnter : undefined} onMouseLeave={desk ? c.onLeave : undefined}>
    <span className="lcm-popf"><span aria-hidden="true" style={fondo(c.image, 172)} /><Mas c={c} desk={desk} mn={mn} /></span>
    <button type="button" onClick={() => (desk ? c.onDesk() : c.onOpen())}><b>{c.name}</b><em>{cts(c.price)}<Antes id={c.id} mn={mn} /></em></button>
  </div>
);

/* Resumen · hasta 4 platos para pedir directo (los que el gancho destaca). */
export function LoMasPedido({ mn, ver }: { mn: Mn; ver: () => void }) {
  const desk = useAncho() >= 1024;
  if (!mn.tiles.length) return null;
  const t = mn.m.pop.length ? mn.E2("Lo más pedido", "Most popular") : mn.E2("Menú", "Menu"), v = mn.E2("Ver el menú", "See the menu");
  return (
    <section className="lcn-blq" data-screen-label={desk ? "Resumen desktop · menú" : "Resumen · menú"}>
      <div className="lc-st"><h2>{t}</h2><button type="button" className="lc-lnk" aria-label={`${v}: ${t}`} onClick={ver}>{v}</button></div>
      <Riel className="lcm-riel" antes={mn.E2("Anteriores", "Previous")} despues={mn.E2("Más platos", "More dishes")}>{mn.tiles.map((c) => <Tira key={c.id} c={c} desk={desk} mn={mn} />)}</Riel>
    </section>
  );
}

/* C-6 · Buscar dentro del menú y sus filtros de dieta. */
function Busca({ b, mn }: { b: BuscaMn; mn: Mn }) {
  const E2 = mn.E2, l = E2("Buscar en el menú", "Search the menu"), n = mn.m.negocio.nombre;
  return (
    <div data-busca-menu="" className="lcm-busca">
      <div className="lcm-bmen"><Ic n="lupa" s={20} /><input value={b.q} onChange={(e) => b.onQ(e.target.value.slice(0, 60))} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} enterKeyHint="search" autoComplete="off" placeholder={E2(`Buscar en ${n}`, `Search ${n}`)} aria-label={l} />
        {b.q ? <button type="button" className="lc-red" aria-label={E2("Borrar", "Clear")} onClick={() => b.onQ("")}><Ic n="x" s={18} /></button> : null}</div>
      {b.ofrece.length ? <div className="lcn-chips">{FILTROS_DIETA.filter((f) => b.ofrece.includes(f.id)).map((f) => { const n = NOMBRES[f.clave][f.v]; return <span key={f.id} data-dieta={f.id} className="lcm-cw"><button type="button" className="lcn-chip" aria-pressed={b.filtros.includes(f.id)} onClick={() => b.onFiltro(f.id)}>{E2(n.es, n.en)}</button></span>; })}</div> : null}
      {b.filtros.length ? <p data-dieta-nota="" className="lcm-nota">{E2("Solo sale lo que el negocio declaró. Si tienes una alergia, pregúntale antes de pedir.", "Only what the business declared is shown. If you have an allergy, ask before ordering.")}</p> : null}
      <div role="status" className="lc-oculto">{b.n === null ? "" : E2(`${b.n} ${b.n === 1 ? "plato" : "platos"}`, `${b.n} ${b.n === 1 ? "dish" : "dishes"}`)}</div>
      {b.n === 0 ? <div data-busca-nada="" className="lcm-vac"><b>{E2("Nada de este menú coincide", "Nothing on this menu matches")}</b><button type="button" className="lc-lnk" onClick={b.onLimpiar}>{E2("Ver el menú entero", "See the whole menu")}</button></div> : null}
    </div>
  );
}

/* En «Tu pedido» · Recoger o entrega (solo si hay más de una forma) y para cuándo sale. /pagar lo vuelve a preguntar. */
function Modo({ mn }: { mn: Mn }) {
  const E2 = mn.E2, caja = (t: string, p: Record<`data-${string}`, string>) => <div className="lcm-info" {...p}><Ic n="bolsa" s={18} /><span>{t}</span></div>;
  return (
    <div className="lcm-modo">
      {mn.hayEnc ? (mn.encargos.entrega ? caja(E2("Lleva algo por encargo: al pagar eliges el día y si lo recoges o te lo llevan.", "Has something made to order: at checkout you pick the day, and pickup or delivery."), { "data-encargo-como": "" }) : caja(E2("Lleva algo por encargo: solo para recoger en el negocio.", "Has something made to order: pickup at the business only."), { "data-solo-recoger": "" }))
        : mn.modes.length > 1 ? <div role="tablist" className="lcm-modos" onKeyDown={flechas}>{mn.modes.map((x) => <button key={x.k} type="button" role="tab" aria-selected={x.on} onClick={x.onClick}>{x.l}</button>)}</div> : null}
      <p className="lcm-eta"><Ic n="hora" s={16} />{enFrase(recoger(mn.etaCaps, mn.es))}</p>
    </div>
  );
}

/* Cerrado hoy y lo que se cayó del pedido guardado. */
function Avisos({ mn }: { mn: Mn }) {
  return (
    <>
      {mn.est.closed ? <div className="lcm-info" data-alto=""><Ic n="hora" s={18} /><span><b>{mn.est.closedT}</b><small>{mn.est.closedS}</small>{mn.encargos.on ? <b data-encargos-abiertos="">{mn.E2("Los encargos sí se pueden pedir.", "You can still place special orders.")}</b> : null}</span></div> : null}
      {mn.caidos ? <div className="lcm-info" data-caidos="" role="status"><Ic n="ale" s={18} /><span>{mn.caidos.t}</span><button type="button" className="lc-red" aria-label={mn.lbl.close} onClick={mn.caidos.onCerrar}><Ic n="x" s={16} /></button></div> : null}
    </>
  );
}

/* La carta. En la computadora, dos columnas y las secciones quedan bajo la barra pegada (su margen está en menu.css). */
export function PestMenu({ mn, desk }: { mn: Mn; desk: boolean }) {
  const p = desk ? "d-" : "m-", K = mn.chips.filter((c) => c.k !== "pop"), hay = K.some((c) => c.on);
  return (
    <div className="lcm-menu" data-screen-label={desk ? "Ficha · menú · desktop" : "Ficha · menú"}>
      <Avisos mn={mn} />
      {mn.busca ? <Busca b={mn.busca} mn={mn} /> : null}
      {K.length > 1 && !mn.busca?.q ? (
        <div className="lcm-tira" {...(desk ? {} : { "data-mchips": "" })}>
          <div>{K.map((c, i) => <span key={c.k} data-chip={c.k} className="lcm-cw"><button type="button" className="lcn-chip" aria-pressed={hay ? c.on : !i} onClick={desk ? c.onDesk : c.onClick}>{c.l}</button></span>)}</div>
        </div>
      ) : null}
      {mn.cats.map((s) => (
        <div key={s.k} className="lcm-sec" data-msec={`${p}${s.k}`}><h3>{s.title}{s.note ? <small>{enFrase(s.note)}</small> : null}</h3><div className="lcm-filas">{s.items.map((c) => <Fila key={c.id} c={c} desk={desk} mn={mn} />)}</div></div>
      ))}
    </div>
  );
}

const Cant = ({ q, menos, mas, menosL, masL }: { q: number; menos: () => void; mas: () => void; menosL: string; masL: string }) =>
  <span className="lcm-cant"><button type="button" aria-label={menosL} onClick={menos}><Ic n="menos" s={18} /></button><b aria-live="polite">{q}</b><button type="button" aria-label={masL} onClick={mas}><Ic n="mas" s={18} /></button></span>;

/* «Agregar · $14.00» se dibuja como «Agregar» a un lado y el precio al otro. */
const Cta = ({ t }: { t: string }) => { const i = t.lastIndexOf(" · "), m = i > 0 && /^\$/.test(t.slice(i + 3)); return m ? <><span>{t.slice(0, i)}</span><span>{cts(t.slice(i + 3))}</span></> : <span>{t.replace(/ · /g, ", ")}</span>; };

/* La hoja del plato. */
function Plato({ mn }: { mn: Mn }) {
  const sh = mn.sh, E2 = mn.E2;
  if (!sh) return null;
  const alto = sh.desk ? 260 : 220, conFoto = sh.fotos.length > 0 || !!sh.img, faltan = sh.disabled && !sh.no && /^(Elige|Choose)/.test(sh.cta);
  const cuantas = (m: string, req?: boolean, multi?: boolean) => { const n = m.match(/\d+/)?.[0] ?? "1"; return req ? (multi ? E2(`Escoge hasta ${n}`, `Choose up to ${n}`) : E2("Escoge una", "Choose one")) : multi && n !== "1" ? E2(`Si quieres, hasta ${n}`, `Optional, up to ${n}`) : E2("Si quieres", "Optional"); };
  const guarda = <button type="button" className="lc-red lcm-guarda" data-guardar-plato="" aria-label={E2("Guardar plato", "Save dish")} aria-pressed={sh.saved} onClick={sh.onSave}><Ic n="cor" lleno={sh.saved} /></button>;
  return (
    <Hoja t={sh.name} cerrarL={mn.lbl.close} onCerrar={sh.onClose} data-screen-label={sh.desk ? "Menú · plato · desktop" : "Menú · plato y opciones"} pie={<>
      {conFoto ? null : guarda}
      {sh.no ? null : <Cant q={sh.qty} menos={sh.onDec} mas={sh.onInc} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} />}
      <span className="lcm-cta" data-no-se-pide={sh.no ? "" : undefined}><button type="button" className="lc-gde" disabled={sh.disabled} onClick={sh.onAdd}><Cta t={faltan ? `${sh.cta.replace(/^Elige: /, "Escoge: ").replace(/^Elige /, "Escoge ")} · ${sh.price}` : sh.cta} /></button></span>
    </>}>
      {conFoto ? <div className="lcm-foto">{sh.fotos.length ? <div className="lcm-pgr"><FotosPlato fotos={sh.fotos} alto={alto} es={mn.es} nombre={sh.name} /></div> : sh.img ? <div className="lcm-pgr" style={{ height: alto, ...fondo(sh.img, 540) }} /> : null}{guarda}</div> : null}
      {sh.tags.length ? <p className="lcm-precio"><Etiquetas L={sh.tags} /></p> : null}
      {sh.desc ? <p className="lcm-des">{sh.desc}</p> : null}
      <Lleva d={sh.dieta} tags={sh.lleva} contiene={sh.contiene} es={mn.es} elegidas={sh.elegidas} />
      {sh.isCustom ? <div className="lcm-info" data-tono="v"><Ic n="ok" s={18} /><span>{sh.customNote}</span></div> : null}
      {sh.tNote ? <div className="lcm-info"><Ic n="hora" s={18} /><span>{sh.tNote}</span></div> : null}
      {sh.enc?.otraVez ? <div className="lcm-info" data-tono="v" data-personaliza-otra=""><span>{E2("Vuelve a personalizarlo: lo que escribiste y la foto de la otra vez no se copian.", "Personalize it again: last time’s text and photo are not copied.")}</span></div> : null}
      {sh.enc ? <div className="lcm-info" data-nota-encargo=""><Ic n="cal" s={18} /><span>{sh.enc.nota}</span></div> : null}
      {sh.groups.map((g) => (
        <fieldset key={g.k} className="lcm-ops">
          <legend><span>{g.title}</span><small data-listo={g.required && g.done ? "" : undefined}>{cuantas(g.meta, g.required, g.multi)}</small></legend>
          {g.options.map((o, i) => <label key={i} className="lcm-opc" data-off={o.disabled ? "" : undefined}><input type={g.multi ? "checkbox" : "radio"} name={`lcm-${g.k}`} checked={o.selected} disabled={o.disabled} onChange={() => g.onToggle(i)} /><span>{o.label.replace(/ · /g, ", ")}</span>{o.price ? <b>{cts(o.price)}</b> : null}</label>)}
        </fieldset>
      ))}
      {sh.enc ? <CamposEncargo campos={sh.enc.campos} valores={sh.enc.valores} onValor={sh.enc.onValor} error={sh.enc.error} es={mn.es} sesion={mn.sesion} volver={`/n/${mn.m.negocio.id}?tab=menu`} onSubiendo={mn.onSubiendo} /> : null}
      <label className="lct-nota"><b>{E2("Nota para la cocina", "Note for the kitchen")}</b><input value={sh.note} onChange={(e) => sh.onNote(e.target.value)} placeholder={E2("Sin cilantro", "No cilantro")} maxLength={200} /></label>
    </Hoja>
  );
}

/* «¿Otra igual o con cambios?» y «¿Cuál quitas?». */
function Pregunta({ mn }: { mn: Mn }) {
  const a = mn.ask, E2 = mn.E2;
  if (!a) return null;
  const otra = a.kind === "again", etiqueta = otra ? "Menú · otra igual o con cambios" : "Menú · cuál quitas";
  return (
    <Hoja t={otra ? E2("¿Otra igual o con cambios?", "Same again or with changes?") : E2("¿Cuál quitas?", "Which one do you remove?")} cerrarL={mn.lbl.close} onCerrar={mn.closeAsk} data-screen-label={a.desk ? `${etiqueta} · desktop` : etiqueta}
      pie={otra ? undefined : <button type="button" className="lc-gde" onClick={mn.closeAsk}>{mn.lbl.done}</button>}>
      <div className="lcm-cab"><span aria-hidden="true" style={fondo(a.img, 56)} /><span><b>{a.title}</b><small>{enFrase(a.meta)}</small></span></div>
      {otra ? <p className="lcm-rot">{enFrase(a.sameK)}</p> : null}
      {a.rows.map((x, k) => ("onAdd" in x ? (
        <button key={k} type="button" className="lcm-otra" onClick={x.onAdd}><span><b>{x.sum.replace(/ · /g, ", ")}</b><small>{enFrase(x.inL)}</small></span><i><Ic n="mas" s={16} />{cts(x.price)}</i></button>
      ) : (
        <div key={k} className="lcm-ren"><span><b>{x.sum.replace(/ · /g, ", ")}</b><small>{cts(x.price)}</small></span><Cant q={x.q} menos={x.onMinus} mas={x.onPlus} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} /></div>
      )))}
      {otra ? <>
        <button type="button" className="lcm-otra" onClick={a.onCustom}><span><b>{mn.lbl.customT}</b><small>{mn.lbl.customS}</small></span><Ic n="sig" s={20} /></button>
        <label className="lcm-opc"><input type="checkbox" checked={mn.noAsk} onChange={mn.toggleNoAsk} /><span>{mn.lbl.noAsk}</span></label>
      </> : null}
    </Hoja>
  );
}

/* Las líneas del pedido, el envío gratis y los totales (los mismos en la hoja y en la columna). */
function Cuerpo({ mn, desk }: { mn: Mn; desk: boolean }) {
  const E2 = mn.E2, e = mn.ENT, kv = (k: string, v: string) => <div className="lcm-kv"><span>{k}</span><b>{cts(v)}</b></div>;
  return (
    <>
      {mn.lines.map((l) => (
        <div key={l.i} className="lcm-ren" data-linea="">{l.img ? <span className="lcm-mini" aria-hidden="true" style={fondo(l.img, 58)} /> : null}
          <span><b>{l.name}</b>{l.sum ? <small>{l.sum.replace(/ · /g, ", ")}</small> : null}<small>{cts(l.price)}</small><button type="button" className="lc-lnk" aria-label={`${mn.lbl.edit}: ${l.name}`} onClick={() => l.onEdit(desk)}>{mn.lbl.edit}</button></span>
          <Cant q={l.q} menos={l.onDec} mas={l.onInc} menosL={l.q === 1 ? E2("Quitar", "Remove") : E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} />
        </div>
      ))}
      {e.hasFree ? <div className="lcm-envio" data-mal={e.freeFg.includes("danger") ? "" : undefined}><p role={e.freeFg.includes("danger") ? "alert" : undefined}>{cts(e.freeNote)}</p><u><i style={{ width: e.freePct }} /></u></div> : null}
      <div className="lcm-tot">{kv(mn.lbl.sub, mn.sub)}{mn.dl ? kv(mn.lbl.fee, mn.fee) : null}{kv(mn.taxL, mn.tax)}<div className="lcm-kv" data-t=""><span>{mn.lbl.total}</span><b>{cts(mn.total)}</b></div></div>
    </>
  );
}
const Vacio = ({ mn }: { mn: Mn }) => <div className="lcm-vac"><span className="lcn-cir"><Ic n="bolsa" /></span><b>{mn.lbl.empty}</b><p className="lc-gris">{mn.lbl.emptySub}</p></div>;

/* La columna de la computadora. */
export function PlPedido({ mn }: { mn: Mn }) {
  return (
    <div className="lcn-caja lcm-col" data-screen-label="Ficha · menú · tu pedido">
      <h2>{mn.lbl.order}</h2><p className="lc-gris">{mn.countL}</p>
      {mn.canOrd ? <Modo mn={mn} /> : null}
      {mn.empty ? <Vacio mn={mn} /> : <Cuerpo mn={mn} desk />}
      <button type="button" className="lc-gde" disabled={mn.empty} onClick={mn.onPay}><Cta t={mn.cta} /></button>
      <p className="lcm-nota">{mn.lbl.payNote}</p>
    </div>
  );
}

/* Todo lo que flota: barra del pedido (teléfono), aviso, hoja del plato, preguntas y «Tu pedido». */
export function PlCapas({ mn, nombre }: { mn: Mn; nombre: string }) {
  const t = mn.toast, desk = useAncho() >= 1024;
  return (
    <>
      {mn.has && !mn.cartOpen && !mn.sh ? (
        <div className="lcn-barra lcm-barra" data-screen-label="Ficha · barra del pedido">
          <button type="button" className="lc-gde" onClick={mn.openCart}><span><b>{mn.E2("Ver mi pedido", "View my order")}</b><small>{mn.countL}, {enFrase(recoger(mn.etaCaps, mn.es)).replace(/^\p{Lu}(?=\p{Ll}| )/u, (c) => c.toLowerCase())}</small></span><span>{cts(mn.total)}</span></button>
        </div>
      ) : null}
      {t ? <div role="status" className="lc-avi lcm-avi" data-arriba={mn.sh || mn.ask || mn.cartOpen ? "" : undefined}><span>{t.msg.replace(/ · /g, ", ")}</span>{t.undo ? <button type="button" onClick={mn.onUndo}>{mn.lbl.undo}</button> : null}</div> : null}
      <Plato mn={mn} />
      <Pregunta mn={mn} />
      {mn.cartOpen && !desk ? (
        <Hoja t={mn.lbl.order} cerrarL={mn.lbl.close} onCerrar={mn.closeCart} data-screen-label="Menú · tu pedido" pie={<button type="button" className="lc-gde" disabled={mn.empty} onClick={mn.onPay}><Cta t={mn.cta} /></button>}>
          <p className="lc-gris">{nombre}, {mn.countL}</p>
          {mn.canOrd ? <Modo mn={mn} /> : null}
          {mn.empty ? <Vacio mn={mn} /> : <><Cuerpo mn={mn} desk={false} /><p className="lcm-nota">{mn.lbl.payNote}</p></>}
        </Hoja>
      ) : null}
    </>
  );
}
