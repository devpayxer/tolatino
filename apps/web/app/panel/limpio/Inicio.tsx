"use client";
/* 28 dic (LU) · Panel nuevo › Inicio: lo que te espera, lo vendido, lo que falta hoy y lo que todavía no usas. Los datos y las acciones son los bloques de Hoy de siempre (Panel.tsx › hoy):
   los que tienen sitio en el dibujo van ahí; los demás siguen debajo, en su orden. */
import type { PanelAccion as Accion, PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { BotonDeFila, frase, IconoLimpio, PanelBloquesLimpio, Trazo, type IconoLimpioId } from "@tolatino/ui/limpio";
import { nombreVisible } from "@/lib/textos-cuenta";
import type { Ctx } from "../Panel";
import { reqRow } from "../Pedidos";
import { comoLlega, junta } from "./Pedidos";
import { Sugeridas } from "./Funciones";
import { usd2 } from "./nombres";

const HORA = /^\d{1,2}(:\d\d)? (AM|PM)$/;
/* «Cita #C-12» + «Rosa · Corte · hoy · 3:00 PM» se dice con la persona primero. */
const conPersona = (x: Fila) => { const p = String(x.s ?? "").split(" · ").filter(Boolean); return x.t.includes("#") && p.length > 1 ? { t: p[0]!, p: p.slice(1) } : { t: x.t, p }; };
/* El día de la semana de la ciudad, que manda el servidor: el de hace siete días es el mismo. */
const diaDe = (ymd: string, es: boolean) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${ymd}T12:00:00Z`));
type Espera = { key: string; k: IconoLimpioId; t: string; s: string; abrir: () => void; a: Accion };
const ICONOS: Record<string, IconoLimpioId> = { calendar: "citas", restaurant: "rsv", bag: "pedidos", truck: "entrega", ticket: "eventos", users: "gente", chat: "msj", bubble: "msj", star: "nov", wrench: "taller", edit: "cot", brief: "jobs", store: "tienda", party: "rsv" };

export function Inicio({ c, bloques, ir }: { c: Ctx; bloques: (Bloque | null)[]; ir: (a: string) => void }) {
  const { E2, es, d } = c, bs = bloques.filter((b): b is Bloque => !!b), ver = E2("Ver", "See"), at = E2("Atrás", "Back");
  const E: Espera[] = [];
  for (const x of c.ped?.hoy?.vivos ?? []) {
    const abrir = () => ir(`/hoy/pedidos?det=ped:${x.numero}`), n = nombreVisible(x.who, es), s = `${junta(es ? x.lineas.es : x.lineas.en, comoLlega(c, x))}.`;
    if (x.st === "pend") E.push({ key: `ped:${x.numero}`, k: "pedidos", t: n, s, abrir, a: reqRow(c, x).acts?.[0] ?? { l: x.trae?.alergia ? E2("Contestar", "Reply") : ver, onClick: abrir } });
    else if (x.falta) E.push({ key: `lleva:${x.numero}`, k: "entrega", t: E2(`¿Quién le lleva a ${n.split(" ")[0]}?`, `Who takes ${n.split(" ")[0]}’s order?`), s, abrir, a: { l: E2("Escoger", "Pick"), onClick: abrir } });
  }
  /* Una fila que pide algo (en su bloque va marcada para actuar) sube a «Te espera»; el resto de su bloque se queda en su sitio. */
  const sube = (x: Fila, msj = false) => { const p = conPersona(x), abrir = () => x.onClick?.(), a = x.acts?.find((z) => z.v === "primary") ?? x.acts?.[0], tg = x.tag && !a && !msj ? frase(x.tag) : "", pide = tg.endsWith("?"); // una pregunta («¿Ya llegaste?») va primero: al final se cortaba en el teléfono
    E.push({ key: x.key ?? `${x.t}|${x.s}`, k: msj ? "msj" : ICONOS[x.icon ?? ""] ?? "pedidos", t: p.t, s: pide ? `${tg} ${p.p.join(", ")}`.trim() : junta(p.p.join(", "), tg), abrir, a: a ?? { l: msj ? E2("Contestar", "Reply") : ver, onClick: abrir } }); };
  // Lo que el modelo no dibuja aquí y está a un toque en su entrada: los encargos, en Pedidos (el que espera respuesta sí sube a «Te espera»), las reseñas, en Mi página, y los próximos eventos privados, en Reservaciones. Quien no tiene esa entrada lo sigue viendo aquí.
  const enSuSitio = (b: Bloque) => (c.lim?.entradas ?? []).some((e) => e.k === (b.lim === "enc" ? "pedidos" : b.lim === "resenas" ? "pagina" : b.lim === "evp" ? "rsv" : ""));
  const agenda: Fila[] = [], avisos: Bloque[] = [], resto: Bloque[] = []; let saludo = "", visto = false;
  for (const b of bs) {
    if (b.lim === "saludo" && b.type === "head") { saludo = b.t; continue; }
    if (b.lim === "cif" || b.lim === "nada") continue; // las cuentas van en el menú y en lo vendido; «Nada pendiente» lo dice esta pantalla
    if (b.type !== "rows") { (b.type === "note" && !visto && b.lim !== "abajo" ? avisos : resto).push(b); if (b.type !== "note") visto = true; continue; }
    if (b.lim === "agenda") { agenda.push(...b.items); continue; }
    if (b.lim === "jobs") { (c.jobs?.hoy ?? []).forEach((x, i) => { const abrir = () => b.items[i]?.onClick?.(), dia = (l: string) => new Intl.DateTimeFormat(l, { timeZone: d.hoy.tz, day: "numeric", month: "short" }).format(new Date(x.at));
      E.push({ key: `vap:${x.id}`, k: "jobs", t: x.name, s: E2(`Pidió el puesto de ${x.title.es} el ${dia("es-US")}.`, `Applied for ${x.title.en || x.title.es} on ${dia("en-US")}.`), abrir, a: { l: ver, onClick: abrir } }); }); continue; }
    visto = true;
    const quedan = b.items.filter((x) => { const va = b.lim === "espera" || b.lim === "msj" || (x.tone === "action" && !!x.tag && !!x.onClick); if (va) sube(x, b.lim === "msj"); return !va; });
    if (quedan.length && !enSuSitio(b)) resto.push({ ...b, items: quedan });
  }
  const espera = (c.lim?.entradas ?? []).reduce((n, e) => n + (e.n ?? 0), 0), v = c.lim?.ventas ?? 0, antes = c.lim?.antes;
  return (<>
    <div className="lm-cb"><div><h1 className="lm-h1">{saludo}</h1></div></div>
    <PanelBloquesLimpio bloques={avisos} atras={at} />
    {E.length ? <><h2 className="lm-st">{E2("Te espera", "Waiting on you")}</h2><div className="lm-ls" role="list">{E.map((x) => (
      <div key={x.key} role="listitem" className="lm-fi"><div className="lm-es"><IconoLimpio k={x.k} n={42} />
        <span className="lm-tx" role="button" tabIndex={0} style={{ cursor: "pointer" }} onClick={x.abrir} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); x.abrir(); } }}><b>{x.t}</b><p className="lm-dl">{x.s}</p></span>
        {d.soloVer ? null : <BotonDeFila v="primary" a={x.a} fila={x.key} />}</div></div>))}</div></>
      : espera ? null : <div className="lm-dia" role="status"><Trazo d="listo" n={22} /><b>{E2("Estás al día. No hay nada esperando.", "You are all caught up. Nothing is waiting.")}</b></div>}
    {c.vendido == null ? null : <div className="lm-vt"><strong>{usd2(c.vendido)}</strong><p>{v ? E2(`${v} ${v === 1 ? "venta" : "ventas"} hoy.`, `${v} ${v === 1 ? "sale" : "sales"} today.`) : E2("Todavía no hay ventas hoy.", "No sales yet today.")}{antes ? E2(` El ${diaDe(d.hoy.fecha, true)} pasado a esta hora llevabas ${usd2(antes)}.`, ` By this time last ${diaDe(d.hoy.fecha, false)} you had ${usd2(antes)}.`) : ""}</p>{c.comida?.dinero?.cierre ? <button type="button" className="lm-lk" style={{ marginTop: 4 }} onClick={() => ir("/cobros/cierre")}>{E2("Ver el cierre de hoy", "See today’s end of day")}</button> : null}</div>}
    <p className="lm-in">{d.kpis.viewsToday === 1 ? E2("1 vista a tu página hoy.", "1 view of your page today.") : E2(`${d.kpis.viewsToday} vistas a tu página hoy.`, `${d.kpis.viewsToday} views of your page today.`)}</p>
    {agenda.length ? <><h2 className="lm-st">{E2("Lo que falta hoy", "Still to come today")}</h2><div className="lm-ls" role="list">{agenda.map((x, i) => { const p = conPersona(x), h = p.p.find((z) => HORA.test(z)), hoy = E2("hoy", "today"); return (
      <div key={x.key ?? i} role="listitem" className="lm-fi"><div className="lm-es" role="button" tabIndex={0} onClick={x.onClick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); x.onClick?.(); } }}>
        {h ? <b style={{ width: 76, flex: "none", fontSize: 16, fontWeight: 700 }}>{h}</b> : null}<span className="lm-tx"><b>{p.t}</b><p>{p.p.filter((z) => z !== h && z.toLowerCase() !== hoy).join(", ")}</p></span>{x.tag ? <span className="lm-tag" data-t={x.tone}>{frase(x.tag)}</span> : null}<Trazo d="sigue" /></div></div>); })}</div></> : null}
    <PanelBloquesLimpio bloques={resto} atras={at} />
    <Sugeridas c={c} ir={ir} />
  </>);
}
