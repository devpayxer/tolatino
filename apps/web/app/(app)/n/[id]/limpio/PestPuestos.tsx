"use client";
/* 30 dic (MG) · El mercado de agricultores en la página nueva: el próximo día, cómo se paga, los puestos con lo de esta semana y la hoja para apartar. No cobra nada: se paga en el puesto.
   Lo que se puede y lo que queda lo dice el servidor (lib/puestos.ts); apartar es el mismo gancho de Puestos.tsx. */
import { Foto } from "@tolatino/ui";
import { Hoja, Ic, mayu } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horaPared } from "@/lib/encargos-comun";
import type { MercadoPuestos, ProductoPuesto, PuestoPublico } from "@/lib/puestos";
import { diaLargo, PAGOS, POR, programasTexto, type Bi } from "@/lib/puestos-comun";
import { verAviso } from "@/lib/ver-aviso";
import { diaSemana } from "@/lib/plazo-txt";
import { useApartarPuesto } from "../Puestos";
import { Bloque, Cara, type BarraD } from "./Comun";
import { Aviso, Cuanto } from "./Venta";

const sinP = (x: string) => x.replace(/ · /g, ", ");
const quedanT = (x: ProductoPuesto, es: boolean) => (x.quedan == null ? "" : x.quedan === 0 ? dosIdiomas(es, "Ya está todo apartado", "Fully reserved") : dosIdiomas(es, x.quedan === 1 ? "Queda 1" : `Quedan ${x.quedan}`, `${x.quedan} left`));
export function barraPuestos(m: MercadoPuestos, es: boolean, ver: () => void): BarraD {
  const p = m.proximo, d = p ? (es ? p.dia.es : p.dia.en) : "";
  return { t: m.abierto ? dosIdiomas(es, "Abierto ahora", "Open now") : p ? mayu(d) : dosIdiomas(es, "Sin fecha publicada", "No date posted"), s: p ? `${horaPared(p.abre)} ${dosIdiomas(es, "a", "to")} ${horaPared(p.cierra)}` : undefined, cta: dosIdiomas(es, "Ver puestos", "See stalls"), al: ver };
}
export function ResumenPuestos({ m, es }: { m: MercadoPuestos; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es), t = m.temporada, h = (a: string, c: string) => `${horaPared(a)} ${E2("a", "to")} ${horaPared(c)}`;
  return <div className="lcn-hoy" data-pieza="proximo-mercado"><small>{m.abierto ? E2("Abierto ahora", "Open now") : E2("Próximo día de mercado", "Next market day")}</small><h2>{m.proximo ? mayu(nm(m.proximo.dia)) : E2("Sin fecha publicada", "No date posted")}</h2>
    <dl>{[m.proximo ? [E2("Hora", "Time"), h(m.proximo.abre, m.proximo.cierra)] : null, t ? [E2("Temporada", "Season"), `${nm(diaLargo(t.desde))} ${E2("a", "to")} ${nm(diaLargo(t.hasta))}`] : null, m.pagos.length ? [E2("Pago", "Payment"), m.pagos.map((k) => nm(PAGOS[k] ?? { es: k, en: k })).join(", ")] : null].filter((x) => x !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {t && !t.dentro && t.vuelve ? <p className="lct-leg">{E2("Vuelve el", "Back on")} {nm(diaLargo(t.vuelve))}.</p> : null}{m.horario.length ? <p className="lct-leg">{m.horario.map((x) => `${mayu(diaSemana(x.dia, es))}, ${h(x.abre, x.cierra)}`).join(". ")}.</p> : null}{m.programas ? <p className="lct-leg">{sinP(nm(programasTexto(m.programas, "mercado")))}</p> : null}</div>;
}
export function PestPuestos({ m, es, sesion }: { m: MercadoPuestos; es: boolean; sesion: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es), router = useRouter(), [f, setF] = useState("todos"), [ab, setAb] = useState<{ p: string; x: string } | null>(null);
  const con: Record<string, PuestoPublico[]> = { tarjeta: m.puestos.filter((p) => p.pagos.includes("tarjeta")), snap: m.puestos.filter((p) => p.programas?.snap) };
  const fs = [["tarjeta", E2("Aceptan tarjeta", "Take cards")], ["snap", "SNAP (EBT)"]].filter(([k]) => con[k!]!.length > 0 && con[k!]!.length < m.puestos.length), L = fs.some(([k]) => k === f) ? con[f]! : m.puestos, hoja = m.puestos.find((p) => p.id === ab?.p), pagos = (x: string[]) => x.map((k) => nm(PAGOS[k] ?? { es: k, en: k })).join(", ");
  return <div data-screen-label="Ficha · mercado de agricultores">
    {fs.length ? <div className="lcn-chips" role="group" aria-label={E2("Filtrar puestos", "Filter stalls")}>{[["todos", E2("Todos", "All")], ...fs].map(([k, l]) => <button key={k} type="button" className="lcn-chip" aria-pressed={f === k || (k === "todos" && L === m.puestos)} onClick={() => setF(k!)}>{l}</button>)}</div> : null}
    {!L.length ? <p className="lc-gris">{E2("Todavía no hay puestos publicados.", "No stalls posted yet.")}</p> : null}
    <div className="lct-dos lct-pus">{L.map((p) => { const d = p.proximo; return <article key={p.id} className="lct-pu" data-puesto={p.id}>
      <div className="lct-puc"><Cara foto={p.foto} nombre={p.nombre} /><div><h3>{p.nombre}</h3><small>{[p.lugar, nm(p.vende)].filter(Boolean).join(". ")}</small><small>{d ? `${E2("Viene el", "Coming")} ${nm(d.dia)}` : E2("Sin próxima fecha", "No upcoming date")}</small>{p.pagina ? <Link className="lc-lnk" href={`/n/${p.pagina!.id}`} prefetch={false}>{E2("Ver su página", "See their page")}</Link> : null}</div></div>
      {d && p.semana.length ? <h4 className="lct-has">{E2(`Esta semana, hasta el ${nm(d.dia)}`, `This week, until ${nm(d.dia)}`)}</h4> : null}
      {d ? p.semana.map((x) => <div key={x.id} className="lcn-sv"><span><b>{nm(x.nombre)}</b><small>{[nm(x.detalle), `${usd(x.cents)} ${nm(POR[x.por] ?? POR.unidad!)}`].filter(Boolean).join(", ")}</small>{quedanT(x, es) ? <small className="lc-cer">{quedanT(x, es)}</small> : null}</span>{m.apartar && d.apartar && x.quedan !== 0 ? <button type="button" className="lc-b2" aria-label={`${E2("Apartar", "Reserve")}: ${nm(x.nombre)}`} onClick={() => setAb({ p: p.id, x: x.id })}>{E2("Apartar", "Reserve")}</button> : null}</div>) : null}
      {p.suele.length ? <p className="lc-gris">{E2("Suele traer", "Usually has")}: {p.suele.map((x) => nm(x.nombre)).join(", ")}</p> : null}{p.pagos.length ? <p className="lc-gris">{E2("Pagas con", "Pay with")}: {pagos(p.pagos)}</p> : null}{p.programas ? <p className="lc-gris">{sinP(nm(programasTexto(p.programas, "puesto")))}</p> : null}
      {m.apartar && d && !d.apartar && p.semana.some((x) => x.quedan !== 0) ? <p className="lc-gris">{E2("Ya pasó la hora para apartar: cómpralo en el mercado.", "Too late to reserve: buy it at the market.")}</p> : null}</article>; })}</div>
    {m.apartar ? <p className="lct-leg">{E2("Hoy no se cobra nada. Pagas en el puesto al recoger.", "Nothing is charged today. You pay at the stall when you pick up.")}</p> : null}
    {hoja?.proximo ? <HojaPuesto key={`${ab!.p}-${ab!.x}`} m={m} p={hoja} es={es} sesion={sesion} primero={ab!.x} cerrar={() => setAb(null)} /> : null}
  </div>;
}
function HojaPuesto({ m, p, es, sesion, primero, cerrar }: { m: MercadoPuestos; p: PuestoPublico; es: boolean; sesion: boolean; primero: string; cerrar: () => void }) {
  const v = useApartarPuesto({ m, p, es, sesion, primero }), { E2, nm, d } = v;
  return <><Hoja t={p.nombre} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} data-screen-label="Puesto · apartar" pie={<button type="button" className="lc-gde lcn-gb" disabled={!v.lineas.length || v.busy} onClick={v.apartar}><span>{!v.lineas.length ? E2("Escoge qué apartar", "Pick what to reserve") : sesion ? E2("Apartar", "Reserve") : E2("Entra para apartar", "Sign in to reserve")}</span><span>{usd(v.total)}</span></button>}>
    <p className="lc-gris">{mayu(nm(d.dia))}, {horaPared(d.abre)} {E2("a", "to")} {horaPared(d.cierra)}</p>
    {p.semana.map((x) => { const q = v.q[x.id] ?? 0, n = nm(x.nombre); return <div key={x.id} className="lcn-sv"><span><b>{n}</b><small>{[nm(x.detalle), `${usd(v.precio(x))} ${nm(POR[x.por] ?? POR.unidad!)}`].filter(Boolean).join(", ")}</small>{quedanT(x, es) ? <small className="lc-cer">{quedanT(x, es)}</small> : null}</span>{x.quedan === 0 ? null : q ? <Cuanto q={q} min={0} max={Math.min(99, x.quedan ?? 99)} es={es} nombre={n} menos={() => v.poner(x, q - 1)} mas={() => v.poner(x, q + 1)} /> : <button type="button" className="lc-b2" aria-label={`${E2("Agregar", "Add")}: ${n}`} onClick={() => v.poner(x, 1)}>{E2("Agregar", "Add")}</button>}</div>; })}
    <div className="lct-gr"><h3>{E2("Nota para el puesto", "Note for the stall")}<small>{E2("si quieres", "optional")}</small></h3><textarea className="lcn-tex" style={{ marginTop: 6 }} rows={2} maxLength={140} value={v.nota} onChange={(e) => v.setNota(e.target.value)} aria-label={E2("Nota para el puesto", "Note for the stall")} placeholder={E2("Los más maduros", "The ripest ones")} /></div>
    {v.aprox ? <p className="lct-leg">{E2("El total es aproximado: lo pesan en el puesto.", "The total is approximate: they weigh it at the stall.")}</p> : null}
    <Aviso ic="tienda" data-corte="">{E2(`Pagas en el puesto; la app no cobra nada. Puedes apartar y cancelar hasta el ${d.corte.es}. El puesto confirma antes de que abra el mercado.`, `You pay at the stall; the app charges nothing. You can reserve and cancel until ${d.corte.en}. The stall confirms before the market opens.`)}</Aviso>
    {v.aviso ? <p role="alert" ref={verAviso} className="lcn-err">{v.aviso}</p> : null}
  </Hoja>{v.llave.hoja}</>;
}
export const BloquePuestos = ({ m, es, sesion, ver }: { m: MercadoPuestos; es: boolean; sesion: boolean; ver?: () => void }) => <Bloque t={dosIdiomas(es, "Puestos", "Stalls")} ver={ver ? dosIdiomas(es, "Ver todos", "See all") : undefined} alVer={ver}><PestPuestos m={m} es={es} sesion={sesion} /></Bloque>;
