"use client";
/* C-9 (dibujos camion-aqui, camion-luego, camion-nada, camion-pagar y camion-cerrada; plan docs/diseno/plan/comida-parte-2.md, T1 a T12) · Las paradas de un camión en su página, y elegir una al pagar.
   Comparado (BU): StreetFoodFinder (la semana en una lista corta) y Roaming Hunger (la página del camión con su calendario); lo propio es pedir y pagar para una parada. */
import { useTit } from "@/lib/sigla-hora";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { HorasParada } from "@/lib/camion";
import type { ParadaVista } from "@/lib/camion-comun";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import { verAviso } from "@/lib/ver-aviso";
import { seguir } from "./acciones-novedades";
import { Button, caja, Donde, K, Tag, TimeSlots, tx } from "../../venta/[enlace]/piezas";

/* La parada que eligió en la página del camión, hasta que paga (solo en esta pestaña). */
const llave = (negocio: string) => `tl-parada:${negocio}`;
export const paradaElegida = (negocio: string): string | null => { try { return sessionStorage.getItem(llave(negocio)); } catch { return null; } };
export const guardarParadaElegida = (negocio: string, id: string | null) => { try { if (id) sessionStorage.setItem(llave(negocio), id); else sessionStorage.removeItem(llave(negocio)); } catch { /* sin almacén: se elige al pagar */ } };

/* «5:00 a 8:00 PM» · «11:00 AM a 2:00 PM». */
export const horasDe = (p: { desde: string; hasta: string }, es: boolean) => { const a = horaPared(p.desde), b = horaPared(p.hasta); return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} ${es ? "a" : "to"} ${b}`; };
export const cuandoEs = (p: { dia: string; hoy: boolean }, es: boolean) => { const d = tx(diaLargo(p.dia), es); return p.hoy ? dosIdiomas(es, "Hoy", "Today") : d.slice(0, 1).toUpperCase() + d.slice(1); };
const dow = (ymd: string, es: boolean) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "short" }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\./g, "").toUpperCase();
const irAlMenu = () => { const L = [...document.querySelectorAll<HTMLElement>("[data-msec], [data-lista-menu]")].filter((x) => x.offsetParent); L[0]?.scrollIntoView({ behavior: "smooth", block: "start" }); };

export function CamionPieza({ negocio, L, es, pide, sigue, sesion }: { negocio: string; L: ParadaVista[]; es: boolean; sigue: boolean; sesion: boolean; pide: boolean /* se puede pedir con tarjeta para una parada */ }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [sel, setSel] = useState<string | null>(null), [todas, setTodas] = useState(false);
  const p = L[0], aqui = p?.estado === "aqui", resto = L.slice(1), se = todas ? resto : resto.slice(0, 4);
  const pedir = (x: ParadaVista) => { guardarParadaElegida(negocio, x.id); setSel(x.id); irAlMenu(); };
  const llegar = p ? () => abrirComoLlegar({ lat: p.lat, lng: p.lng }) : undefined;
  const router = useRouter(), [fol, setFol] = useState(sigue), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const alSeguir = async () => {
    if (!sesion) return router.push(`/entrar?volver=${encodeURIComponent(`/n/${negocio}`)}`);
    setBusy(true); setErr(null);
    const r = await seguir(negocio).catch(() => null); setBusy(false);
    if (r?.ok) return setFol(!fol);
    if (r && "entrar" in r && r.entrar) return router.push(`/entrar?volver=${encodeURIComponent(`/n/${negocio}`)}`);
    setErr(r && "msg" in r && r.msg ? r.msg[es ? "es" : "en"] : E2("No se pudo. Prueba otra vez.", "That didn’t work. Try again."));
  };
  return (
    <section data-camion aria-label={E2("Paradas", "Stops")} className="flex flex-col gap-3">
      <div className={caja}>
        {!p ? <Donde t={E2("Todavía no hay paradas esta semana", "No stops yet this week")} s={E2("Síguelo y te avisamos cuando llegue a una.", "Follow it and we’ll tell you when it reaches one.")} />
          : aqui ? <Donde t={E2(`Está aquí: ${p.lugar}`, `It’s here: ${p.lugar}`)} s={`${E2("Hasta las", "Until")} ${horaPared(p.hasta)}.`} boton={E2("Cómo llegar", "Directions")} onBoton={llegar} />
            : <Donde t={`${cuandoEs(p, es)}, ${horaPared(p.desde)}: ${p.lugar}`} s={p.tarde ? E2("Todavía no ha llegado.", "It hasn’t arrived yet.") : pide && p.recibe ? E2("Pide ya y recoge cuando llegue.", "Order now and pick up when it arrives.") : `${horasDe(p, es)}.`} {...(pide && p.recibe ? { boton: E2("Pedir", "Order"), onBoton: () => pedir(p) } : { boton: E2("Cómo llegar", "Directions"), onBoton: llegar })} />}
      </div>
      {resto.length ? (
        <div className={caja}>
          <h2 className="m-0 font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{E2("Después", "After that")}</h2>
          <div className="mt-1.5">{se.map((x, i) => (
            <div key={x.id} data-parada={x.id} className={`flex items-center gap-3 py-3 ${i ? "border-t border-ink/[.07]" : ""}`}>
              <span className="grid w-11 flex-none place-items-center rounded-[12px] bg-ink/5 py-1.5"><span className="font-mono text-[9px] font-bold tracking-[0.08em] text-ink/60">{x.hoy ? E2("HOY", "TODAY") : dow(x.dia, es)}</span><span className="font-display text-[17px] font-extrabold leading-[1.1]">{Number(x.dia.slice(8))}</span></span>
              <div className="min-w-0 flex-1"><div className="break-words text-[13.5px] font-bold leading-[1.35]">{x.lugar}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.4] text-ink/60">{horasDe(x, es)}</div></div>
              {sel === x.id ? <Tag tone="signal">{E2("ELEGIDA", "PICKED")}</Tag> : pide && x.recibe ? <button type="button" onClick={() => pedir(x)} aria-label={E2(`Pedir para ${x.lugar}`, `Order for ${x.lugar}`)} className="min-h-11 flex-none text-[12.5px] font-bold text-action">{E2("Pedir", "Order")}</button> : null}
            </div>))}</div>
          {resto.length > se.length ? <button type="button" onClick={() => setTodas(true)} className="min-h-11 text-[12.5px] font-bold text-action">{E2("Ver todas", "See all")}</button> : null}
        </div>) : null}
      <div className={`${caja} flex items-center gap-3`}>
        <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-[1.35]">{fol ? E2("Lo sigues", "You follow it") : E2("Entérate cuando llegue", "Know when it arrives")}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Un aviso al día como mucho, aunque haga varias paradas.", "One alert a day at most, even with several stops.")}</div>{err ? <div role="alert" ref={verAviso} className="mt-1 text-[12px] font-semibold text-danger">{err}</div> : null}</div>
        <Button variant={fol ? "soft" : "secondary"} size="sm" disabled={busy} onClick={alSeguir}>{fol ? E2("Siguiendo", "Following") : E2("Seguir", "Follow")}</Button>
      </div>
    </section>);
}

/* Al pagar: la parada, la hora y cambiarla. */
export function ParaParada({ es, par, paradas, hp, hora, err, local, onHora, onParada }: { es: boolean; par: ParadaVista; paradas: ParadaVista[]; hp: HorasParada | null; hora: string | null; err: string | null; local: boolean /* también se puede pedir en el negocio */; onHora: (h: string) => void; onParada: (id: string | null) => void }) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [abre, setAbre] = useState(false), sigue = hp && !hp.ok ? hp.sigue : null;
  const H = hp?.ok ? hp.horas.map((h) => ({ ...h, t: h.llena ? `${horaPared(h.h).slice(0, -3)} · ${E2("Lleno", "Full")}` : horaPared(h.h) })) : [];
  return (
    <div data-para-cuando className={`${caja} ${err ? "!border-danger" : ""}`}>
      <div className={K}>{E2("RECOGES EN ESTA PARADA", "PICKUP AT THIS STOP")}</div>
      <div className="mt-[11px]"><Donde t={par.lugar} s={`${cuandoEs(par, es)}, ${horasDe(par, es)}`} {...(paradas.length > 1 || local ? { boton: E2("Cambiar", "Change"), onBoton: () => setAbre(!abre) } : {})} /></div>
      {abre ? <div className="mt-2 border-t border-ink/[.07]">{paradas.filter((x) => x.id !== par.id).map((x) => (
        <button key={x.id} type="button" onClick={() => { setAbre(false); onParada(x.id); }} className="block w-full border-b border-ink/[.07] py-3 text-left"><span className="block break-words text-[13.5px] font-bold">{x.lugar}</span><span className="mt-0.5 block text-[12px] font-medium text-ink/60">{cuandoEs(x, es)}, {horasDe(x, es)}</span></button>))}
        {local ? <button type="button" onClick={() => { setAbre(false); onParada(null); }} className="block min-h-11 w-full py-3 text-left text-[13.5px] font-bold">{E2("En el negocio", "At the business")}</button> : null}</div> : null}
      {!hp ? <div className="mt-3.5 text-[12.5px] font-medium text-ink/60">{E2("Buscando las horas…", "Loading times…")}</div>
        : hp.ok ? <><div className="mt-3.5 text-[13.5px] font-bold">{tit(E2("¿A qué hora?", "What time?"))}</div>
          <div className="mt-2 grid"><TimeSlots slots={H.map((h) => ({ t: h.t, taken: h.llena }))} selected={hora ? horaPared(hora) : ""} onSelect={(t: string) => { const h = H.find((x) => x.t === t && !x.llena); if (h) onHora(h.h); }} /></div></>
          : <div data-parada-cerrada className="mt-3.5"><div role="alert" className="text-[13.5px] font-bold leading-[1.4] text-danger">{tx(hp.msg, es)}</div>
            <div className="mt-1 text-[12.5px] font-medium leading-[1.5] text-ink/70">{sigue ? E2(`La próxima es ${sigue.hoy ? "hoy" : `el ${tx(diaLargo(sigue.dia), true)}`}, ${horaPared(sigue.desde)}: ${sigue.lugar}. `, `The next one is ${sigue.hoy ? "today" : tx(diaLargo(sigue.dia), false)}, ${horaPared(sigue.desde)}: ${sigue.lugar}. `) : ""}{E2("No se cobró nada y tu pedido sigue armado.", "You weren’t charged and your order is still here.")}</div>
            {sigue ? <div className="mt-3 flex"><Button variant="secondary" size="md" onClick={() => onParada(sigue.id)}>{E2("Pedir para esa", "Order for that one")}</Button></div> : null}</div>}
      {err ? <div role="alert" className="mt-2.5 text-[12.5px] font-semibold leading-[1.45] text-danger">{err}</div> : null}
    </div>);
}
