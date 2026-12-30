"use client";
/* P-3 · Ficha del mercado de agricultores: el próximo día, la temporada, los puestos con lo de «Esta semana» y la hoja para apartar. No cobra nada:
   se paga en el puesto, y SNAP y vales solo informan. El servidor decide qué hay y si se puede (lib/puestos.ts). Las tarjetas y la hoja son las de
   Mercados (./Mercado.tsx). */
import * as UI from "@tolatino/ui";
import { fotoFondo } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType } from "react";
import type { MercadoPuestos, ProductoPuesto, PuestoPublico } from "@/lib/puestos";
import { CANT_MAX, PAGOS, POR, diaLargo, programasTexto, type Bi } from "@/lib/puestos-comun";
import { horaPared } from "@/lib/encargos-comun";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { puestoApartar } from "../../puesto/acciones";
import { useLlave } from "../../llave/useLlave"; // Seguridad · S-65
import { verAviso } from "@/lib/ver-aviso";

type N = "Icon" | "Button" | "Chip" | "QtyStepper";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, QtyStepper } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.16em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.08] bg-white p-4";
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
export const DIAS: [string, string][] = [["domingo", "Sunday"], ["lunes", "Monday"], ["martes", "Tuesday"], ["miércoles", "Wednesday"], ["jueves", "Thursday"], ["viernes", "Friday"], ["sábado", "Saturday"]];
export const aproximado = (p: ProductoPuesto) => p.por === "lb" || /\b(unas|unos|about|aprox|approx)/i.test(`${p.detalle.es} ${p.detalle.en}`);

export function PuestosFicha({ m, es, sesion, desk }: { m: MercadoPuestos; es: boolean; sesion: boolean; desk?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es);
  const [filtro, setFiltro] = useState<"todos" | "tarjeta" | "snap">("todos"), [abierta, setAbierta] = useState<string | null>(null);
  const t = m.temporada, prox = m.proximo;
  const con = { tarjeta: m.puestos.filter((p) => p.pagos.includes("tarjeta")), snap: m.puestos.filter((p) => p.programas?.snap) };
  const filtros = ([["tarjeta", E2("Aceptan tarjeta", "Take cards")], ["snap", "SNAP (EBT)"]] as const).filter(([k]) => con[k].length > 0 && con[k].length < m.puestos.length);
  const L = filtro === "todos" || !filtros.some(([k]) => k === filtro) ? m.puestos : con[filtro];
  const hoja = m.puestos.find((p) => p.id === abierta);
  const pagosTxt = (x: string[]) => x.map((k) => nm(PAGOS[k] ?? { es: k, en: k })).join(" · ");
  return (
    <section data-screen-label="Ficha · mercado de agricultores" className="flex flex-col gap-4">
      <div className={caja} data-pieza="proximo-mercado">
        <div className={K}>{m.abierto ? E2("ABIERTO AHORA", "OPEN NOW") : E2("PRÓXIMO DÍA DE MERCADO", "NEXT MARKET DAY")}</div>
        <div className="mt-2 font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{prox ? nm(prox.dia) : E2("Sin fecha publicada", "No date posted")}</div>
        {prox && <div className="mt-1 text-[13.5px] font-semibold text-ink/70">{`${horaPared(prox.abre)}–${horaPared(prox.cierra)}`}</div>}
        {m.horario.length > 0 && <div className="mt-2 text-[12.5px] font-medium text-ink/60">{m.horario.map((h) => `${nm({ es: DIAS[h.dia]![0], en: DIAS[h.dia]![1] })} ${horaPared(h.abre)}–${horaPared(h.cierra)}`).join(" · ")}</div>}
        {t && <div className="mt-2 text-[12.5px] font-medium text-ink/60">{`${E2("Temporada: ", "Season: ")}${nm(diaLargo(t.desde))} – ${nm(diaLargo(t.hasta))}`}{!t.dentro && t.vuelve ? <span className="font-bold text-ink">{` · ${E2("Vuelve el ", "Back on ")}${nm(diaLargo(t.vuelve))}`}</span> : null}</div>}
        {(m.pagos.length > 0 || m.programas) && (
          <div className="mt-3 border-t border-ink/[.08] pt-3">
            <div className={K}>{E2("CÓMO PAGAR", "HOW TO PAY")}</div>
            {m.pagos.length > 0 && <div className="mt-1.5 text-[13px] font-bold">{pagosTxt(m.pagos)}</div>}
            {m.programas && <div className="mt-1.5 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{nm(programasTexto(m.programas, "mercado"))}</div>}
          </div>)}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[18px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[24px]">{E2("Puestos", "Stalls")}</h2>
        {m.apartar && <span className="text-[12.5px] font-medium text-ink/60">{E2("Aparta y paga en el puesto", "Reserve and pay at the stall")}</span>}
      </div>
      {filtros.length > 0 && (
        <div className="hs flex gap-2 overflow-x-auto" role="group" aria-label={E2("Filtrar puestos", "Filter stalls")}>
          {[["todos", E2("Todos", "All")] as const, ...filtros].map(([k, l]) => <Chip key={k} variant={(filtro === k) ? "selected" : "filter"} onClick={() => setFiltro(k as typeof filtro)}>{l}</Chip>)}
        </div>)}
      {!L.length && <div className={`${caja} text-[13px] font-medium text-ink/60`}>{E2("Todavía no hay puestos publicados.", "No stalls posted yet.")}</div>}
      <div className={desk ? "grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] items-start gap-3" : "flex flex-col gap-3"}>
        {L.map((p) => <Tarjeta key={p.id} p={p} es={es} apartable={m.apartar} onApartar={() => setAbierta(p.id)} pagosTxt={pagosTxt} />)}
      </div>
      {hoja && hoja.proximo && <Hoja key={hoja.id} m={m} p={hoja} es={es} sesion={sesion} onClose={() => setAbierta(null)} />}
    </section>
  );
}

function Tarjeta({ p, es, apartable, onApartar, pagosTxt }: { p: PuestoPublico; es: boolean; apartable: boolean; onApartar: () => void; pagosTxt: (x: string[]) => string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es), router = useRouter();
  const d = p.proximo;
  return (
    <article className={caja} data-puesto={p.id}>
      <div className="flex items-start gap-3">
        {p.foto && <span className="h-14 w-14 flex-none rounded-[15px] bg-photo-bg" style={fondo(p.foto, 56)} />}
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-extrabold leading-[1.3]">{p.nombre}</div>
          <div className="mt-0.5 text-[12px] font-medium text-ink/60">{[p.lugar, nm(p.vende)].filter(Boolean).join(" · ")}</div>
          {d ? <div className="mt-1 font-mono text-[10px] font-semibold tracking-[0.04em] text-ink/60">{`${E2("VIENE EL ", "COMING ")}${nm(d.dia).toUpperCase()}`}</div> : <div className="mt-1 font-mono text-[10px] font-semibold tracking-[0.04em] text-ink/60">{E2("SIN PRÓXIMA FECHA", "NO UPCOMING DATE")}</div>}
          {p.pagina && <button type="button" onClick={() => router.push(`/n/${p.pagina!.id}`)} className="inline-flex min-h-9 items-center text-[12.5px] font-bold text-action">{E2("Ver su página", "See their page")}</button>}
        </div>
      </div>
      {p.semana.length > 0 && d && (
        <div className="mt-3 border-t border-ink/[.08] pt-3">
          <div className={K}>{`${E2("ESTA SEMANA · HASTA EL ", "THIS WEEK · UNTIL ")}${nm(d.dia).toUpperCase()}`}</div>
          {p.semana.map((x) => (
            <div key={x.id} className="mt-2 flex items-center gap-3">
              {x.foto && <span className="h-10 w-10 flex-none rounded-[11px] bg-photo-bg" style={fondo(x.foto, 40)} />}
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold leading-[1.3]">{nm(x.nombre)}</span>
                {(nm(x.detalle) || x.quedan != null) && <span className="block text-[11.5px] font-medium text-ink/60">{[nm(x.detalle), x.quedan == null ? "" : x.quedan === 0 ? E2("Ya está todo apartado", "Fully reserved") : E2(`Quedan ${x.quedan}`, `${x.quedan} left`)].filter(Boolean).join(" · ")}</span>}
              </span>
              <span className="flex-none text-right"><span className="block font-display text-[15px] font-extrabold leading-none">{usd(x.cents)}</span><span className="mt-1 block text-[10.5px] font-semibold text-ink/60">{nm(POR[x.por] ?? POR.unidad!)}</span></span>
            </div>))}
        </div>)}
      {p.suele.length > 0 && <div className="mt-3 text-[12px] font-medium leading-[1.5] text-ink/60"><span className="font-bold">{E2("Suele traer: ", "Usually has: ")}</span>{p.suele.map((x) => nm(x.nombre)).join(", ")}</div>}
      {(p.pagos.length > 0 || p.programas) && (
        <div className="mt-3 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70">
          {p.pagos.length > 0 && <div><span className="font-bold">{E2("Pagas con: ", "Pay with: ")}</span>{pagosTxt(p.pagos)}</div>}
          {p.programas && <div className="mt-1">{nm(programasTexto(p.programas, "puesto"))}</div>}
        </div>)}
      {apartable && d && p.semana.some((x) => x.quedan !== 0) && (d.apartar
        ? <div className="mt-3 flex"><Button block variant="soft" icon="bag" onClick={onApartar}>{E2("Apartar", "Reserve")}</Button></div>
        : <div className="mt-3 text-[12px] font-semibold text-ink/60">{E2("Ya pasó la hora para apartar: cómpralo en el mercado.", "Too late to reserve: buy it at the market.")}</div>)}
    </article>
  );
}

/* 30 dic (MG) · Lo que hace la hoja, sin dibujo: la pintan Hoja (la de siempre) y limpio/PestPuestos.tsx (interruptor cliente.limpio). */
export function useApartarPuesto({ m, p, es, sesion, primero }: { m: MercadoPuestos; p: PuestoPublico; es: boolean; sesion: boolean; primero?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es), router = useRouter();
  const d = p.proximo!;
  const [q, setQ] = useState<Record<string, number>>(primero ? { [primero]: 1 } : {}), [nota, setNota] = useState(""), [aviso, setAviso] = useState<string | null>(null), [busy, setBusy] = useState(false), [precios, setPrecios] = useState<Record<string, number>>({});
  // Seguridad · S-65 · La llave la da el servidor; si cambió lo que se aparta desde el último envío, otra.
  const mandado = useRef<string | null>(null), llave = useLlave("puesto", p.id, es, sesion, () => { mandado.current = null; });
  const precio = (x: ProductoPuesto) => precios[x.id] ?? x.cents;
  const lineas = p.semana.filter((x) => (q[x.id] ?? 0) > 0), total = lineas.reduce((a, x) => a + precio(x) * q[x.id]!, 0), aprox = lineas.some(aproximado);
  const poner = (x: ProductoPuesto, n: number) => setQ((s) => ({ ...s, [x.id]: Math.max(0, Math.min(Math.min(CANT_MAX, x.quedan ?? CANT_MAX), n)) }));
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(`/n/${m.negocio.id}`)}`);
  const apartar = async () => {
    if (!sesion) { entrar(); return; }
    setBusy(true); setAviso(null);
    const lleva = { fecha: d.fecha, nota, lineas: lineas.map((x) => ({ producto: x.id, q: q[x.id]!, visto: precio(x) })) }, firma = JSON.stringify(lleva);
    let falta = await llave.lista();
    if (!falta && mandado.current !== null && mandado.current !== firma) falta = await llave.otra();
    if (falta) { setAviso(nm(falta)); setBusy(false); return; }
    mandado.current = firma;
    const r = await puestoApartar({ puesto: p.id, clave: llave.clave.current, ...lleva }).catch(() => null);
    if (r && !(await llave.contesto(r, r.ok ? `/puesto/apartado/${r.numero}` : null))) { setBusy(false); return; }
    if (r?.ok) { router.push(`/puesto/apartado/${r.numero}`); return; }
    setBusy(false);
    if (!r) { setAviso(E2("No se pudo apartar. Revisa tu conexión.", "Could not reserve. Check your connection.")); return; }
    if (r.entrar) { entrar(); return; }
    setAviso(nm(r.msg));
    if (r.precio) setPrecios((s) => ({ ...s, ...Object.fromEntries(r.precio!.map((x) => [x.producto, x.cents])) }));
    if (r.producto && r.quedan != null) setQ((s) => ({ ...s, [r.producto!]: Math.min(s[r.producto!] ?? 0, r.quedan!) }));
    if (r.fecha || r.producto) refrescar(router);
  };
  return { E2, nm, d, q, nota, setNota, aviso, busy, precio, lineas, total, aprox, poner, apartar, llave };
}
function Hoja({ m, p, es, sesion, onClose }: { m: MercadoPuestos; p: PuestoPublico; es: boolean; sesion: boolean; onClose: () => void }) {
  const { E2, nm, d, q, nota, setNota, aviso, busy, precio, lineas, total, aprox, poner, apartar, llave } = useApartarPuesto({ m, p, es, sesion });
  return (
    <div data-screen-label="Puesto · apartar" className="fixed inset-0 z-[60]">
      <div onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={`${E2("Apartar en ", "Reserve at ")}${p.nombre}`} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[560px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex flex-none items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0"><div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{p.nombre}</div><div className="mt-1.5 text-[13px] font-semibold text-ink/65">{`${nm(d.dia)}, ${horaPared(d.abre)}–${horaPared(d.cierra)}`}</div></div>
          <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-ink/[.06]"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-5 pt-4">
          {p.semana.map((x) => (
            <div key={x.id} className="flex items-center gap-3 border-b border-ink/[.07] py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-bold leading-[1.3]">{nm(x.nombre)}</div>
                <div className="mt-0.5 text-[12px] font-medium text-ink/60">{[nm(x.detalle), `${usd(precio(x))} ${nm(POR[x.por] ?? POR.unidad!)}`, x.quedan != null ? (x.quedan ? E2(`quedan ${x.quedan}`, `${x.quedan} left`) : E2("todo apartado", "fully reserved")) : ""].filter(Boolean).join(" · ")}</div>
              </div>
              {x.quedan === 0 ? null : (q[x.id] ?? 0) > 0 ? <QtyStepper value={q[x.id]} lang={es ? "ES" : "EN"} onDec={() => poner(x, q[x.id]! - 1)} onInc={() => poner(x, q[x.id]! + 1)} />
                : <Button variant="soft" size="md" onClick={() => poner(x, 1)}>{E2("Agregar", "Add")}</Button>}
            </div>))}
          <div className="mt-4 text-[15px] font-bold">{E2("Nota para el puesto · opcional", "Note for the stall · optional")}</div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={140} aria-label={E2("Nota para el puesto", "Note for the stall")} placeholder={E2("Ej.: los más maduros", "E.g. the ripest ones")} className="mt-2.5 box-border w-full resize-none rounded-[14px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13px] font-medium leading-[1.5] text-ink outline-none" />
          <div className="mt-4 rounded-2xl bg-paper px-3.5 py-3 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75" data-corte>
            <span className="font-bold text-ink">{E2("Pagas en el puesto. ", "You pay at the stall. ")}</span>
            {E2(`La app no cobra nada. Puedes apartar y cancelar hasta el ${d.corte.es}. El puesto confirma antes de que abra el mercado.`, `The app charges nothing. You can reserve and cancel until ${d.corte.en}. The stall confirms before the market opens.`)}
          </div>
        </div>
        {aviso && <div role="alert" ref={verAviso} className="mx-4 mb-2 rounded-[13px] bg-ink px-3.5 py-[11px] text-[12.5px] font-bold text-white">{aviso}</div>}
        {!lineas.length && <div data-te-falta="" className="flex-none px-4 pb-2 text-center text-[12px] font-bold text-pro-ink">{E2("Falta: elige qué apartar", "Still needed: pick what to reserve")}</div>}
        <div className="flex flex-none items-center gap-3 border-t border-ink/[.08] bg-white px-4 pb-[22px] pt-3 lg:pb-4">
          <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{aprox ? E2("APROXIMADO", "APPROXIMATE") : "TOTAL"}</div><div className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{usd(total)}</div></div>
          <div className="flex min-w-0 flex-1"><Button block icon="bag" disabled={!lineas.length || busy} onClick={apartar}>{sesion ? E2("Apartar", "Reserve") : E2("Entra para apartar", "Sign in to reserve")}</Button></div>
        </div>
      </div>
      {llave.hoja}
    </div>
  );
}
