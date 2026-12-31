"use client";
/* 30 dic (MG) · Reseñas en la página nueva del negocio: la pestaña, las primeras (dos; tres en Free, como las manda el servidor) del Resumen, «Reportar reseña», el visor de fotos y el aviso. Las reglas son las de
   Resenas.tsx (useResenas y v.card): aquí solo se pinta con la forma del dibujo. */
import "./resenas.css";
import { bajito, Estrella, Hoja, Ic, mayu } from "@tolatino/ui/limpio-cliente";
import { useEffect, useState } from "react";
import type { Tarjeta } from "@/lib/resenas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conRed, esFallo } from "@/lib/con-red";
import { verAviso } from "@/lib/ver-aviso";
import { fotoFondo } from "@tolatino/ui";
import { useAvisoFallo } from "../../../AvisoFallo";
import { LineaTr } from "../../../Traducir";
import { masResenas } from "../acciones-resena";
import { aspectos, aspNota, aspTit, revWhen, type CtlResenas } from "../Resenas";
import { Cara, enFrase, Notas } from "./Comun";

const E = (es: boolean) => (a: string, b: string) => dosIdiomas(es, a, b);
/* «HACE 3 DÍAS» → «Hace 3 días». */
const cuando = (d: number, es: boolean) => mayu(bajito(revWhen(d, es)));
/* La etiqueta de dónde salió la reseña, en palabras. */
function origen(c: Tarjeta, es: boolean): string | null {
  const T = E(es);
  if (c.src === "vis") return null;
  if (c.src === "dl") return T("Compra confirmada, delivery", "Confirmed purchase, delivery");
  if (c.src === "pk") return T("Compra confirmada, para recoger", "Confirmed purchase, pickup");
  if (c.src === "rsv") return T("Reserva confirmada", "Confirmed reservation");
  return c.pro ? T(`Cita confirmada, con ${c.pro}`, `Confirmed appointment, with ${c.pro}`) : T("Cita confirmada", "Confirmed appointment");
}

function Resena({ v, c, corta }: { v: CtlResenas; c: Tarjeta; corta?: boolean }) {
  const { es, r } = v, T = E(es), p = v.card(c, corta ? { summary: true } : {}), o = origen(c, es), h = p.helpful;
  const util = h ? h.label.replace(/^(Útil|Helpful)/, T("Me sirvió", "Helpful")).replace(/ · (\d+)/, " ($1)") : "", on = !!h?.color && h.color.includes("action");
  return (
    <article className="lcr-rsn" data-mia={p.mine ? "" : undefined} data-resena={c.id}>
      <header><Cara nombre={c.name} /><div><b>{c.name}{p.mine ? `, ${T("tu reseña", "your review")}` : ""}</b>
        <small><span role="img" aria-label={T(`${c.stars} de 5 estrellas`, `${c.stars} out of 5 stars`)}>{Array.from({ length: c.stars }, (_, i) => <Estrella key={i} s={15} />)}</span> {cuando(c.d, es)}{c.editada ? T(", editada", ", edited") : ""}</small>
        <small>{enFrase(p.who)}</small></div></header>
      {o ? <p className="lcr-vrf"><Ic n="ok" s={17} />{o}</p> : <p><small>{T("Visitante", "Visitor")}</small></p>}
      {p.facts.length ? <ul className="lcr-hechos">{p.facts.map((f) => <li key={f.label} data-tono={f.color.includes("danger") ? "mal" : f.color.includes("open") ? "bien" : undefined}>{f.label}</li>)}</ul> : null}
      <p>{p.body}</p>{p.translate ? <LineaTr t={p.translate} mt={3} /> : null}
      {p.recommend ? <p className="lc-gris">{p.recommend.label} {p.recommend.text.replace(/ · /g, ", ")}</p> : null}
      {p.photos.length ? <div className="lcr-fot">{p.photos.map((f, i) => <button key={i} type="button" aria-label={T(`Ver foto ${i + 1}`, `See photo ${i + 1}`)} style={{ backgroundImage: f.image }} onClick={f.onClick} />)}</div> : null}
      {p.reply && c.reply ? <div className="lcr-resp"><b>{c.reply.offer ? T(`Quiere arreglarlo, ${r.negocio.name}`, `Wants to make it right, ${r.negocio.name}`) : T(`Respuesta de ${r.negocio.name}`, `Reply from ${r.negocio.name}`)}</b>
        <small>{cuando(c.reply.d, es)}{c.reply.ed ? T(", editada", ", edited") : ""}</small><div>{p.reply.text}</div></div> : null}
      {h || p.edit || p.report ? <div className="lcr-pie">
        {h ? <button type="button" className="lcr-util" aria-pressed={h.onClick ? on : undefined} disabled={!h.onClick} onClick={h.onClick}><Ic n="gus" s={18} />{util}</button> : null}
        {p.edit ? <button type="button" className="lcr-util" onClick={p.edit.onClick}>{p.edit.label}</button> : null}
        {p.report ? <button type="button" className="lcr-util" disabled={!p.report.onClick} onClick={p.report.onClick}>{p.report.label}</button> : null}</div> : null}
    </article>
  );
}

/* «Tu pedido de hoy»: la reseña verificada de lo que acaba de pasar. */
function Pide({ v }: { v: CtlResenas }) {
  const { r, es } = v, T = E(es);
  if (!r.prompt) return null;
  const k = r.prompt.kind, n = r.prompt.numero;
  const [rot, nom] = k === "order" || k === "market_order" ? [T("Tu pedido de hoy", "Your order today"), T("Pedido #", "Order #")]
    : k === "table" ? [T("Tu mesa de hoy", "Your table today"), T("Reservación ", "Booking ")]
    : r.prompt.visita ? [T("Tu visita de hoy", "Your visit today"), T("Visita ", "Visit ")]
    : k === "appointment" ? [T("Tu cita de hoy", "Your appointment today"), T("Cita ", "Appointment ")]
    : k === "hold" ? [T("Tu apartado de hoy", "Your hold today"), T("Apartado ", "Hold ")]
    : k === "party" ? [T("Tu fiesta de hoy", "Your party today"), T("Fiesta ", "Party ")]
    : k === "trip" ? [T("Tu viaje de hoy", "Your trip today"), T("Viaje ", "Trip ")]
    : k === "night" ? [T("Tu noche de hoy", "Your night today"), T("Noche ", "Night ")]
    : [T("Tu inscripción", "Your enrollment"), T("Inscripción ", "Enrollment ")];
  return (
    <div className="lcr-pide" data-screen-label="Reseñas · tu pedido"><small>{rot}</small><h3>{T("¿Cómo estuvo?", "How was it?")}</h3>
      <small>{T(`${nom}${n}, toca las estrellas y sale como reseña verificada.`, `${nom}${n}, tap the stars and it posts as a verified review.`)}</small>
      <div className="lcr-cinco">{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" aria-label={`${i} ★`} onClick={() => v.porEstrellas(i)}><Estrella s={24} /></button>)}</div></div>
  );
}
const Escribir = ({ v }: { v: CtlResenas }) => v.r.propio ? null : <button type="button" className="lc-b2 lcr-anc" onClick={v.escribir}>{v.r.tengo ? E(v.es)("Ver tu reseña", "See your review") : E(v.es)("Escribir una reseña", "Write a review")}</button>;

/* Cuántas son de alguien que compró, reservó o visitó. En su pestaña y en el Resumen, con 5 reseñas o más. */
function Verif({ v }: { v: CtlResenas }) {
  const { r, es } = v, T = E(es), vl = r.negocio.verL, okVer = r.ver > 0 && (!vl || vl.ok != null);
  return <p className="lcr-ver" data-si={okVer ? "" : undefined}><Ic n={okVer ? "ok" : "gente"} s={17} />{vl ? (okVer ? `${r.ver} ${bajito(vl.ok ?? "")}` : enFrase(vl.no)) : okVer ? T(`${r.ver} verificadas por pedido o reserva`, `${r.ver} verified by order or booking`) : T("Reseñas de visitantes, aún sin pedidos verificados", "Visitor reviews, no verified orders yet")}</p>;
}
/* En el Resumen, debajo de las notas: «tu pedido de hoy», las primeras (dos; tres en Free, como las manda el servidor) y el botón (sin reseñas, el botón ya lo pone la página). */
export function ResenasDeResumen({ v }: { v: CtlResenas }) {
  return <>{v.r.n >= 5 && v.r.avg != null ? <Verif v={v} /> : null}<Pide v={v} />{v.r.destacadas.map((c) => <Resena key={c.id} v={v} c={c} corta />)}{v.r.n > 0 ? <Escribir v={v} /> : null}</>;
}

export function PestResenas({ v, desk, onMenu }: { v: CtlResenas; desk: boolean; onMenu: () => void }) {
  const { r, es } = v, T = E(es);
  const [q, setQ] = useState({ f: "all", star: 0, sort: "rec" });
  const [lista, setLista] = useState<{ cards: Tarjeta[]; n: number; cursor: string | null } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [fallo, decir] = useAvisoFallo();
  const pedir = async (nq: typeof q, cursor: string | null, toque = true) => {
    setCargando(true);
    const x = await conRed(async () => ({ ok: true as const, x: await masResenas(v.negocioId, { ...nq, cursor, miembro: r.miembro }) }));
    setCargando(false);
    if (esFallo(x) || !x.ok) { if (toque) decir(T("No se pudo cargar. Revisa tu conexión.", "Could not load. Check your connection.")); return; }
    const d = x.x;
    setLista((l) => (cursor && l ? { cards: [...l.cards, ...d.cards], n: d.n, cursor: d.cursor } : d));
  };
  useEffect(() => { if (r.n > 0) void pedir(q, null, false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cambiar = (o: Partial<typeof q>) => { const nq = { ...q, ...o }; setQ(nq); void pedir(nq, null); };
  const filt = q.f !== "all" || !!q.star, rich = r.n >= 5 && r.avg != null, asp = aspectos(v).map((x) => ({ k: enFrase(x.k), v: x.v })), vl = r.negocio.verL;
  const FL: [string, string][] = [["all", T("Todas", "All")], ...(vl && vl.ok == null ? [] : [["ver", T("Confirmadas", "Verified")] as [string, string]]), ["ph", T("Con fotos", "With photos")],
    ...(r.negocio.pro ? [["reply", T("Con respuesta", "Replied")] as [string, string]] : []), ["crit", T("Críticas, 1 a 3 ★", "Critical, 1 to 3 ★")]];
  const SO: [string, string][] = [["rec", T("Más recientes", "Newest")], ["help", T("Más útiles", "Most helpful")], ["hi", T("Más altas", "Highest")], ["lo", T("Más bajas", "Lowest")]];
  const como: [string, string, string][] = [
    ["ok", T("Verificada:", "Verified:"), T("pediste, recogiste o reservaste por To'Latino.", "you ordered, picked up or booked on To'Latino.")],
    ["yo", T("Visitante:", "Visitor:"), T("dice que fue, sin compra en la app. Se marca.", "says they went, with no purchase in the app. It is labeled.")],
    ["escu", r.negocio.pro ? T("El negocio responde,", "The business can reply,") : T("El negocio no responde", "The business does not reply"),
      r.negocio.pro ? T("pero no puede borrarla, cambiarla ni pagar por reseñas.", "but cannot delete, edit or pay for reviews.") : T("reseñas en To'Latino, ni puede borrarlas.", "to reviews on To'Latino, and cannot delete them.")],
    ["ale", T("Solo se oculta", "It is only hidden"), T("lo que rompe las reglas: insultos, datos personales o reseñas falsas.", "if it breaks the rules: insults, personal data or fake reviews.")],
  ];
  const cuantas = (n: number) => n === 1 ? T("1 reseña", "1 review") : T(`${n} reseñas`, `${n} reviews`);
  return (
    <div data-screen-label={desk ? "Ficha · reseñas · desktop" : "Ficha · reseñas"}>
      {rich ? <Notas nota={r.avg!} n={r.n} l={cuantas(r.n)} datos={asp} />
        : r.n ? <div className="lcr-vac"><b>{T(`${r.n} ${r.n === 1 ? "reseña" : "reseñas"} en To'Latino`, `${r.n} ${r.n === 1 ? "review" : "reviews"} on To'Latino`)}</b><p className="lc-gris">{T("Con menos de 5 reseñas no mostramos promedio.", "With fewer than 5 reviews we show no average.")}</p></div>
        : <div className="lcr-vac"><b>{T("Aún sin reseñas", "No reviews yet")}</b><p className="lc-gris">{T("¿Ya fuiste? Cuéntanos cómo te fue.", "Been there? Tell us how it went.")}</p></div>}
      {rich ? <Verif v={v} /> : null}
      {asp.length ? <p className="lcr-nota">{rich ? null : <><b>{enFrase(aspTit(v))}: </b>{asp.map((a) => `${a.k} ${a.v}`).join(", ")}. </>}{aspNota(v)}</p> : null}
      {rich ? <div className="lcr-barras" role="group" aria-label={T("Filtrar por estrellas", "Filter by stars")}>{r.bars.map(([n, p]) => <button key={n} type="button" aria-pressed={q.star === n} aria-label={T(`${n} estrellas, ${p}%`, `${n} stars, ${p}%`)} onClick={() => cambiar({ star: q.star === n ? 0 : n })}><span>{n} ★</span><i><i style={{ width: `${p}%` }} /></i><span>{p}%</span></button>)}</div> : null}
      {r.temas?.length ? <div data-bloque="temas"><h3>{T("Lo que más mencionan", "What people mention most")}</h3><ul className="lcr-temas">{r.temas.map((x) => <li key={x.k}>{enFrase(es ? x.es : x.en)}, {x.n}</li>)}</ul><p className="lcr-nota">{T("Cuántas reseñas lo mencionan. Sale de lo que escriben los clientes.", "How many reviews mention it. Taken from what customers write.")}</p></div> : null}
      {r.prompt ? <Pide v={v} /> : <Escribir v={v} />}
      {r.top.length ? <><h3>{T("Los más recomendados", "Most recommended")}</h3><div className="lc-riel lcr-top">{r.top.map((d) => <button key={d.id} type="button" onClick={onMenu}><i style={d.ph ? { backgroundImage: fotoFondo(d.ph, 240) } : undefined} /><b>{es ? d.name.es : d.name.en || d.name.es}</b><small>{d.n}{T(" la recomiendan", " recommend it")}</small></button>)}</div></> : null}
      {r.n > 0 ? <>
        <div className="lcn-chips" role="group" aria-label={T("Filtros", "Filters")} style={{ marginTop: 14 }}>{FL.map(([k, l]) => <button key={k} type="button" className="lcn-chip" aria-pressed={q.f === k} onClick={() => cambiar({ f: k })}>{l}</button>)}</div>
        <div className="lcr-cnt"><b>{lista ? (filt ? T(`${cuantas(lista.n)} con estos filtros`, `${cuantas(lista.n)} with these filters`) : cuantas(lista.n)) : ""}</b>
          <label>{T("Ordenar", "Sort")} <select value={q.sort} onChange={(e) => cambiar({ sort: e.target.value })}>{SO.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
        {filt ? <button type="button" className="lc-lnk" onClick={() => cambiar({ f: "all", star: 0 })}>{T("Quitar filtros", "Clear filters")}</button> : null}
        {(lista?.cards ?? []).map((c) => <Resena key={c.id} v={v} c={c} />)}
        {lista && !lista.cards.length ? <div className="lcr-vac"><b>{T("Ninguna reseña con estos filtros", "No reviews with these filters")}</b><p className="lc-gris">{T("Prueba con otros o quítalos.", "Try others or clear them.")}</p></div> : null}
        {lista?.cursor ? <button type="button" className="lc-b2 lcr-anc" disabled={cargando} onClick={() => pedir(q, lista.cursor)}>{T("Ver más reseñas", "See more reviews")}</button> : null}</> : null}
      <div className="lcr-como"><h3>{T("Cómo funcionan las reseñas", "How reviews work")}</h3><ul>{como.map(([ic, t, z]) => <li key={ic}><Ic n={ic as "ok"} s={18} /><span><b>{t}</b> {z}</span></li>)}</ul></div>
      {fallo}
    </div>
  );
}

/* Capas: el aviso de «Me sirvió», la hoja «Reportar reseña» y el visor de fotos. */
export function CapasResenas({ v }: { v: CtlResenas }) {
  const { rep, setRep, pv, setPv, es, aviso } = v, T = E(es);
  const WHY: [string, string][] = [["fake", T("No fue cliente o es falsa", "Not a real customer, or fake")], ["off", T("Ofensiva o discriminatoria", "Offensive or discriminatory")], ["pii", T("Tiene datos personales", "Contains personal data")],
    ["spam", T("Spam o publicidad", "Spam or advertising")], ["coi", T("La escribió el dueño o la competencia", "Written by the owner or a competitor")], ["otro", T("Otra cosa", "Something else")]];
  const n = pv ? pv.c.fotos.length : 0, i = pv && n ? ((pv.i % n) + n) % n : 0;
  useEffect(() => {
    if (!pv) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPv(null); else if (n > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) setPv({ ...pv, i: pv.i + (e.key === "ArrowLeft" ? -1 : 1) }); };
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, [pv, n, setPv]);
  return <>
    {aviso ? <div data-lc=""><div role="status" data-screen-label="Reseñas · aviso" className="lc-avi">{aviso}</div></div> : null}
    {rep ? <Hoja t={rep.sent ? T("Recibimos tu reporte", "We got your report") : T("Reportar reseña", "Report review")} cerrarL={T("Cerrar", "Close")} onCerrar={() => setRep(null)} data-screen-label="Reseñas · reportar"
      pie={rep.sent ? <button type="button" className="lc-gde" onClick={() => setRep(null)}>{T("Listo", "Done")}</button> : <button type="button" className="lc-gde" disabled={!rep.why || rep.busy} onClick={v.enviarRep}>{T("Enviar reporte", "Send report")}</button>}>
      {rep.sent ? <p role="status">{T("To'Latino la revisa en 48 h. Mientras tanto sigue visible.", "To'Latino reviews it within 48 h. Meanwhile it stays visible.")}</p> : <>
        <small>{T("Reseña de ", "Review by ")}{rep.name}, {bajito(rep.when)}</small>
        <h3>{T("¿Qué pasa con esta reseña?", "What is wrong with it?")}</h3>
        <div role="radiogroup" aria-label={T("¿Qué pasa con esta reseña?", "What is wrong with it?")}>{WHY.map(([k, l]) => <label key={k} className="lcn-opc"><input type="radio" name="rep-resena" checked={rep.why === k} onChange={() => setRep({ ...rep, why: k })} /><span>{l}</span></label>)}</div>
        <textarea className="lcn-tex" rows={3} value={rep.note} onChange={(e) => setRep({ ...rep, note: e.target.value.slice(0, 300) })} placeholder={T("Cuéntanos qué viste… (opcional)", "Tell us what you saw… (optional)")} aria-label={T("Detalle", "Details")} />
        <p className="lcr-nota">{T("Reportar no la quita: la revisa una persona de To'Latino. Solo se oculta si rompe las reglas.", "Reporting does not remove it: a person at To'Latino reviews it. It is only hidden if it breaks the rules.")}</p>
        {rep.err ? <p role="alert" ref={verAviso} className="lcn-err">{rep.err}</p> : null}</>}
    </Hoja> : null}
    {pv && n ? <div data-lc=""><div className="lcr-visor" role="dialog" aria-modal="true" aria-label={T("Foto de la reseña", "Review photo")} data-screen-label="Reseñas · foto" data-escape="propio">
      <header><span><b>{pv.c.name}, {bajito(revWhen(pv.c.d, es))}</b><small>{i + 1} / {n}</small></span><button type="button" autoFocus className="lc-red" aria-label={T("Cerrar", "Close")} onClick={() => setPv(null)}><Ic n="x" /></button></header>
      <div style={{ backgroundImage: fotoFondo(pv.c.fotos[i], 540) }} />
      <footer>{n > 1 ? <><button type="button" className="lc-red" aria-label={T("Anterior", "Previous")} onClick={() => setPv({ ...pv, i: i - 1 })}><Ic n="atras" /></button><button type="button" className="lc-red" aria-label={T("Siguiente", "Next")} onClick={() => setPv({ ...pv, i: i + 1 })}><Ic n="sig" /></button></> : null}</footer>
    </div></div> : null}
  </>;
}
