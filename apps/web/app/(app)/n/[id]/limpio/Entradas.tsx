"use client";
/* 30 dic (MG) · Las entradas de Comida en la página nueva: el Fogón, los pasteles a la medida, la comida por semana y las paradas del camión. Solo la entrada: las mismas props, los mismos
   enlaces y las mismas acciones que las piezas de siempre (FogonPieza, PastelesPieza, SemanaPieza y Paradas). */
import "./menu.css";
import { fotoFondo } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ParadaVista } from "@/lib/camion-comun";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaBoton, diaLargo, horaPared } from "@/lib/encargos-comun";
import type { FogonFicha } from "@/lib/fogon-cliente";
import type { Pastel } from "@/lib/medida";
import { verAviso } from "@/lib/ver-aviso";
import { seguir } from "../acciones-novedades";
import { cuandoEs, guardarParadaElegida, horasDe } from "../Paradas";

const fondo = (u: string | null | undefined, w: number) => (u ? { backgroundImage: fotoFondo(u, w) } : undefined);

export function FogonEntrada({ f, es }: { f: FogonFicha; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  // Los días salen de la venta. Dentro de una semana basta el día («viernes»); más lejos, con su fecha.
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: f.tz }).format(new Date());
  const dia = (ymd: string) => {
    const lejos = (Date.parse(ymd) - Date.parse(hoy)) / 86400000 > 7;
    if (lejos) return es ? diaBoton(ymd).es : diaBoton(ymd).en;
    return new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${ymd}T12:00:00Z`));
  };
  const dias = f.dias.slice(0, 3).map(dia), lista = dias.length < 2 ? dias.join("") : `${dias.slice(0, -1).join(", ")} ${E2("o", "or")} ${dias[dias.length - 1]}`;
  const cierra = dia(new Intl.DateTimeFormat("en-CA", { timeZone: f.tz }).format(new Date(f.cierra)));
  const frase = f.dias.length > 3 ? E2(`Pide hasta el ${cierra}.`, `Order by ${cierra}.`)
    : f.recoge && f.lleva ? E2(`Pide hasta el ${cierra}, para el ${lista}.`, `Order by ${cierra}, for ${lista}.`)
    : f.recoge ? E2(`Pide hasta el ${cierra}, recoge ${lista}.`, `Order by ${cierra}, pick up ${lista}.`) : E2(`Pide hasta el ${cierra}, llega ${lista}.`, `Order by ${cierra}, delivered ${lista}.`);
  return (
    <div data-fogon-pieza="" className="lcm-fogc">
      <span aria-hidden="true" style={fondo(f.foto, 104)} />
      <span><em><Ic n="rayo" s={16} lleno />{E2("Fogón prendido", "Fogón is on")}</em><b>{es ? f.titulo.es : f.titulo.en || f.titulo.es}</b><small suppressHydrationWarning>{frase}</small>
        <small>{f.quedan > 0 ? E2(`${f.quedan === 1 ? "Queda" : "Quedan"} ${f.quedan}`, `${f.quedan} left`) : E2("Agotado", "Sold out")}</small></span>
      <button type="button" className="lc-b2" onClick={() => router.push(`/venta/${f.enlace}`)}>{E2("Ver y pedir", "See and order")}</button>
    </div>
  );
}

export function PastelesEntrada({ L, es }: { L: Pastel[]; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), t = E2("Pasteles a la medida", "Custom cakes");
  return (
    <section data-pasteles-medida="" aria-label={t}><h2>{t}</h2>
      <div className="lcm-filas">{L.map((p) => (
        <div key={p.id} className="lcm-pl">
          <button type="button" className="lcm-plt" onClick={() => router.push(`/pastel/${p.id}`)}><b>{es ? p.nombre.es : p.nombre.en || p.nombre.es}</b><small>{E2(`De ${p.min} a ${p.max} porciones. Pide con ${p.lead} ${p.lead === 1 ? "día" : "días"}.`, `${p.min} to ${p.max} servings. Order ${p.lead} ${p.lead === 1 ? "day" : "days"} ahead.`)}</small><em>{E2(`Desde ${usd(p.desde)}`, `From ${usd(p.desde)}`)}</em></button>
          <span className="lcm-ph" aria-hidden="true"><span style={fondo(p.fotos[0], 118)} /></span>
        </div>))}</div>
    </section>
  );
}

export function SemanaEntrada({ negocio, s, es }: { negocio: string; s: { desde: number; tamanos: number[]; dow: number }; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), ir = () => router.push(`/semana/${negocio}`);
  const lista = (o: string) => (s.tamanos.length < 2 ? String(s.tamanos[0]) : `${s.tamanos.slice(0, -1).join(", ")} ${o} ${s.tamanos[s.tamanos.length - 1]}`);
  const dia = [E2("los domingos", "Sundays"), E2("los lunes", "Mondays"), E2("los martes", "Tuesdays"), E2("los miércoles", "Wednesdays"), E2("los jueves", "Thursdays"), E2("los viernes", "Fridays"), E2("los sábados", "Saturdays")][s.dow];
  const t = E2("Comida por semana", "Weekly meals");
  return (
    <section data-comida-semana="" aria-label={t}><h2>{t}</h2>
      <div className="lcm-fogc" data-semana="">
        <span aria-hidden="true" style={fondo("/paginas/food-formato-comida-preparada-por-semana.10000e1c.webp", 104)} />
        <span><b>{E2(`${lista("o")} platos a la semana`, `${lista("or")} meals a week`)}</b><small>{E2(`Recoges ${dia}. Saltas o terminas cuando quieras.`, `Pick up on ${dia}. Skip or end anytime.`)}</small></span>
        <button type="button" className="lc-b1" onClick={ir}>{E2(`Desde ${usd(s.desde)}`, `From ${usd(s.desde)}`)}</button>
      </div>
    </section>
  );
}

/* Sin la carta a la vista (el Resumen del teléfono), «Pedir» abre la pestaña del menú. */
const irAlMenu = () => { const x = [...document.querySelectorAll<HTMLElement>("[data-msec], [data-lista-menu]")].find((e) => e.offsetParent); if (x) x.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); else document.getElementById("tab-cat")?.click(); };
const dow = (ymd: string, es: boolean) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "short" }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\./g, "").replace(/^./, (c) => c.toUpperCase());

export function CamionEntrada({ negocio, L, es, pide, sigue, sesion }: { negocio: string; L: ParadaVista[]; es: boolean; sigue: boolean; sesion: boolean; pide: boolean /* se puede pedir con tarjeta para una parada */ }) {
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
  const primera = (t: string, s: string, b: string, al: (() => void) | undefined) => <div className="lcm-parada" data-aqui={aqui ? "" : undefined}><span className="lcn-cir"><Ic n={aqui ? "pin" : "hora"} /></span><span><b>{t}</b><small>{s}</small></span><button type="button" className="lc-b1" onClick={al}>{b}</button></div>;
  return (
    <section data-camion="" aria-label={E2("Paradas", "Stops")}><h2>{E2("Sus paradas", "Their stops")}</h2>
      {!p ? <div className="lcm-parada"><span className="lcn-cir"><Ic n="pin" /></span><span><b>{E2("Todavía no hay paradas esta semana", "No stops yet this week")}</b><small>{E2("Síguelo y te avisamos cuando llegue a una.", "Follow it and we’ll tell you when it reaches one.")}</small></span></div>
        : aqui ? primera(E2(`Está aquí: ${p.lugar}`, `It’s here: ${p.lugar}`), `${E2("Hasta las", "Until")} ${horaPared(p.hasta)}.`, E2("Cómo llegar", "Directions"), llegar)
          : primera(`${cuandoEs(p, es)}, ${horaPared(p.desde)}: ${p.lugar}`, p.tarde ? E2("Todavía no ha llegado.", "It hasn’t arrived yet.") : pide && p.recibe ? E2("Pide ya y recoge cuando llegue.", "Order now and pick up when it arrives.") : `${horasDe(p, es)}.`, pide && p.recibe ? E2("Pedir", "Order") : E2("Cómo llegar", "Directions"), pide && p.recibe ? () => pedir(p) : llegar)}
      {resto.length ? <>
        <h3>{E2("Después", "After that")}</h3>
        {se.map((x) => (
          <div key={x.id} data-parada={x.id} className="lcm-parada">
            <span className="lcm-fecha"><small>{x.hoy ? E2("Hoy", "Today") : dow(x.dia, es)}</small><b>{Number(x.dia.slice(8))}</b></span>
            <span><b>{x.lugar}</b><small>{horasDe(x, es)}</small></span>
            {sel === x.id ? <span className="lcm-et">{E2("Elegida", "Picked")}</span> : pide && x.recibe ? <button type="button" className="lc-b2" onClick={() => pedir(x)} aria-label={E2(`Pedir para ${x.lugar}`, `Order for ${x.lugar}`)}>{E2("Pedir", "Order")}</button> : null}
          </div>))}
        {resto.length > se.length ? <button type="button" className="lc-lnk" onClick={() => setTodas(true)}>{E2("Ver todas", "See all")}</button> : null}
      </> : null}
      <div className="lcm-parada" data-sigue="">
        <span className="lcn-cir"><Ic n="camp" /></span>
        <span><b>{fol ? E2("Lo sigues", "You follow it") : E2("Entérate cuando llegue", "Know when it arrives")}</b><small>{E2("Un aviso al día como mucho, aunque haga varias paradas.", "One alert a day at most, even with several stops.")}</small>{err ? <span role="alert" ref={verAviso} className="lcn-err">{err}</span> : null}</span>
        <button type="button" className={fol ? "lc-b2" : "lc-b1"} disabled={busy} onClick={alSeguir}>{fol ? E2("Siguiendo", "Following") : E2("Seguir", "Follow")}</button>
      </div>
    </section>
  );
}
