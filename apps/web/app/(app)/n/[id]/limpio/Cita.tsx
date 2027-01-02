"use client";
/* 30 dic (MG) · «Hacer cita» en la página nueva: la hoja del dibujo. Paso 1, el servicio; paso 2, sus opciones y extras, con quién, el día y la hora. Las horas las decide el servidor
   (horasDeCita) y «Seguir» lleva a /cita con lo elegido, donde se revisa y se envía: el precio que se ve aquí es una vista. Sirve igual en el teléfono y en la computadora. */
import { useTit } from "@/lib/sigla-hora";
import { bajito, Hoja, mayu } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { HorasCita } from "@/lib/citas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horasDeCita } from "../acciones-cita";
import { aprL, citaUrl, diaS, dinero, durL, precio, precioFila, totalAhora, type Svc } from "../Servicios";
import { Cara, enFrase } from "./Comun";

export type Bk = { who: string | null; svc: string | null; opts: Record<string, number>; adds: string[]; i: number; h: number | null; step: 1 | 2 };
export const nuevaBk = (v: Svc): Bk => ({ who: v.sillaFija ?? (v.silla ? null : "any"), svc: null, opts: {}, adds: [], i: 0, h: null, step: 1 });

function useHoras(v: Svc, b: Bk) {
  const [H, setH] = useState<HorasCita | null>(null), [cargando, setCargando] = useState(false), [fallo, setFallo] = useState(false), [otra, setOtra] = useState(0);
  const s = b.svc ? v.cp.servicios.find((x) => x.id === b.svc) ?? null : null;
  const listo = b.step === 2 && !!s && s.opts.every((_, gi) => b.opts[String(gi)] != null) && (!v.silla || !!b.who), key = JSON.stringify([b.svc, b.opts, b.adds, b.who, b.i, otra]);
  useEffect(() => {
    if (!listo || !s) { setH(null); return; }
    let vivo = true; setCargando(true); setFallo(false);
    horasDeCita(v.cp.negocio.id, { svc: s.id, opts: b.opts, adds: b.adds, con: b.who ?? "any", i: b.i }).then((x) => { if (vivo) { setH(x); setCargando(false); } }, () => { if (vivo) { setFallo(true); setCargando(false); } });
    return () => { vivo = false; };
  }, [key, listo]); // eslint-disable-line react-hooks/exhaustive-deps
  return { H, cargando, fallo, reintentar: () => setOtra((n) => n + 1), s, listo };
}
const DOW = (E2: (a: string, b: string) => string) => [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")];

/* «Diciembre y enero»: los meses de los días que se enseñan. */
const meses = (hoy: string, L: { i: number }[], es: boolean) => { const M = [...new Set(L.map((d) => new Date(Date.parse(`${hoy}T12:00:00Z`) + d.i * 864e5).toLocaleDateString(es ? "es-US" : "en-US", { month: "long", timeZone: "UTC" })))]; return M.length ? mayu(M.join(es ? " y " : " and ")) : es ? "Qué día" : "What day"; };
export function HojaCita({ v, bk, setBk, es }: { v: Svc; bk: Bk; setBk: (b: Bk | null) => void; es: boolean }) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const E2 = (a: string, c: string) => dosIdiomas(es, a, c), router = useRouter(), cp = v.cp, nm = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es);
  const up = (o: Partial<Bk>) => setBk({ ...bk, ...o }), { H, cargando, fallo, reintentar, s, listo } = useHoras(v, bk), own = bk.who && bk.who !== "any" ? bk.who : null;
  const deEse = cp.servicios.filter((x) => !own || x.hacen.some((h) => h.id === own)), secs = [...cp.secciones.map((x) => ({ id: x.id, t: nm(x.name) })), { id: "_", t: E2("Otros", "Other") }]
    .map((x) => ({ ...x, items: deEse.filter((y) => (x.id === "_" ? !cp.secciones.some((z) => z.id === y.sec) : y.sec === x.id)) })).filter((x) => x.items.length);
  const quienes = s && !v.sillaFija && (v.silla || (cp.pol.pick && cp.gente.length > 1)) ? cp.gente.filter((p) => s.hacen.some((h) => h.id === p.id)) : [];
  const P = s ? precio(s, cp.extras, bk, own) : null, total = s ? (P && !P.ok ? E2("No disponible", "Not available") : totalAhora(s, cp.extras, bk, v.silla, own, es)) : "";
  const gfalta = s ? s.opts.findIndex((_, gi) => bk.opts[String(gi)] == null) : -1;
  const falta = !s ? E2("Escoge el servicio", "Choose the service") : gfalta >= 0 ? `${E2("Escoge", "Choose")}: ${nm(s.opts[gfalta]!.t).toLowerCase()}` : v.silla && !bk.who ? E2("Escoge con quién", "Choose who") : P && !P.ok ? E2("Escoge otra opción", "Choose another option") : bk.h == null ? E2("Escoge una hora", "Choose a time") : "";
  const extras = cp.extras.filter((a) => !own || !a.hacen.length || a.hacen.some((h) => h.id === own)), libres = (H?.grupos ?? []).flatMap((g) => g.sl), sel = libres.find((x) => x.m === bk.h);
  const persona = own ? cp.gente.find((x) => x.id === own) ?? null : null, dep = persona ? persona.dep : Math.max(0, ...(s ? cp.gente.filter((p) => s.hacen.some((h) => h.id === p.id)) : cp.gente).map((x) => x.dep)), auto = persona ? persona.auto : cp.gente.length > 0 && cp.gente.every((p) => p.auto);
  const elige = (id: string) => setBk({ ...bk, svc: id, opts: {}, adds: [], h: null, step: 2, who: bk.who && bk.who !== "any" && !cp.servicios.find((x) => x.id === id)?.hacen.some((h) => h.id === bk.who) ? nuevaBk(v).who : bk.who });
  const seguir = () => { if (!s || falta || bk.h == null) return; router.push(`${citaUrl(cp.negocio.id, { svc: s.id, opts: bk.opts, adds: bk.adds, con: v.silla ? bk.who : bk.who ?? "any" })}&i=${bk.i}&h=${bk.h}`); };
  const cuando = bk.h != null && sel ? `${diaS(cp.hoy, bk.i, es)}, ${sel.l}` : "";
  return (
    <Hoja t={bk.step === 1 ? E2("Escoge el servicio", "Choose the service") : E2("Escoge la hora", "Choose the time")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setBk(null)} atras={bk.step === 2 ? () => up({ step: 1, h: null }) : undefined} atrasL={E2("Volver", "Back")} data-screen-label="App · Booking"
      pie={bk.step === 2 ? <button type="button" className="lc-gde lcn-gb" disabled={!!falta} onClick={seguir}><span>{falta || `${E2("Seguir", "Continue")}, ${cuando}`}</span><span>{total}</span></button> : undefined}>
      {bk.step === 1 ? secs.map((g) => <section key={g.id}>{secs.length > 1 ? <h3>{mayu(bajito(g.t))}</h3> : null}{g.items.map((x) => <button key={x.id} type="button" className="lcn-opc" data-servicio={x.id} onClick={() => elige(x.id)}><span><b>{nm(x.name)}</b><small>{durL(x.dur)}</small></span><b>{precioFila(x, v.silla, own, es)}</b></button>)}</section>) : s ? <>
        <div className="lcn-rc"><b>{nm(s.name)}</b><small>{durL(P?.dur ?? s.dur)}. {s.gratis && !P?.cents ? E2("No pagas nada por la visita.", "The visit is free.") : cp.dom && cp.dom !== "elige" ? E2("Pagas cuando terminen.", "You pay when they finish.") : E2("Pagas en el local.", "You pay at the shop.")}</small></div>
        {s.opts.map((g, gi) => <section key={gi} role="group" aria-label={nm(g.t)}><h3>{nm(g.t)}</h3><div className="lcn-chips" data-envuelve="">{g.o.map((o, k) => <button key={k} type="button" className="lcn-chip" aria-pressed={bk.opts[String(gi)] === k} onClick={() => up({ opts: { ...bk.opts, [String(gi)]: k }, h: null })}>{nm(o.n)}{o.p ? ` ${o.p > 0 ? "+" : "−"}${dinero(Math.abs(o.p))}` : ""}{o.m ? `, ${o.m > 0 ? "+" : "−"}${Math.abs(o.m)} min` : ""}</button>)}</div></section>)}
        {extras.length ? <section role="group" aria-label={E2("Extras", "Extras")}><h3>{E2("¿Algo más?", "Anything else?")}</h3>{extras.map((a) => <label key={a.id} className="lcn-opc"><input type="checkbox" checked={bk.adds.includes(a.id)} onChange={() => up({ adds: bk.adds.includes(a.id) ? bk.adds.filter((z) => z !== a.id) : [...bk.adds, a.id], h: null })} /><span>{nm(a.name)}<small>{durL(a.dur)}</small></span><b>+{dinero(own ? a.hacen.find((h) => h.id === own)?.cents ?? a.cents : a.cents)}</b></label>)}</section> : null}
        {quienes.length ? <section role="group" aria-label={E2("Con quién", "With whom")}><h3>{E2("Con quién", "With whom")}</h3><div className="lcn-qui">
          {v.silla ? null : <button type="button" aria-pressed={!own} onClick={() => up({ who: "any", h: null })}><Cara nombre="" ic="gente" />{E2("Cualquiera", "Anyone")}</button>}
          {quienes.map((p) => { const nx = v.prx(p.id); return <button key={p.id} type="button" aria-pressed={bk.who === p.id} onClick={() => up({ who: p.id, h: null })}><Cara foto={p.foto} nombre={p.nombre} />{p.corto}<small>{v.silla ? totalAhora(s, cp.extras, bk, true, p.id, es) : nx ? diaS(cp.hoy, nx.i, es) : E2("Sin horas", "No times")}</small></button>; })}</div>
          {persona ? <p className="lc-gris">{enFrase(aprL(persona, es, cp.abierto))}. {persona.dep && !s.gratis ? E2(`Depósito de ${dinero(persona.dep)}.`, `${dinero(persona.dep)} deposit.`) : E2("Sin depósito.", "No deposit.")}</p> : null}</section> : null}
        {listo ? <>
          <h3>{meses(cp.hoy, H?.dias ?? [], es)}</h3><div className="lcn-dias" role="group" aria-label={E2("Qué día", "What day")}>{(H?.dias ?? []).map((d) => <button key={d.i} type="button" disabled={d.off} aria-pressed={bk.i === d.i} onClick={() => up({ i: d.i, h: null })}><small>{d.i === 0 ? E2("Hoy", "Today") : DOW(E2)[d.dow]}</small><b>{d.num}</b></button>)}</div>
          <h3>{tit(E2("Horas libres", "Open times"))}</h3>
          {fallo ? <p className="lc-gris" role="alert">{E2("No se pudieron ver las horas.", "Could not load the times.")} <button type="button" className="lc-lnk" onClick={reintentar}>{E2("Prueba otra vez", "Try again")}</button></p> : cargando && !H ? <p className="lc-gris" role="status">{E2("Buscando horas…", "Finding times…")}</p>
            : libres.some((x) => x.free) ? <div className="lcn-hrs" role="group" aria-label={E2("A qué hora", "What time")} aria-busy={cargando}>{libres.map((x) => <button key={x.m} type="button" disabled={!x.free} aria-pressed={bk.h === x.m} onClick={() => up({ h: x.m })}>{x.l}</button>)}</div>
              : <p className="lc-gris">{H?.seFue ? E2("Esa persona ya no recibe citas. Escoge otra.", "That person no longer takes bookings. Pick someone else.") : E2("No quedan horas este día. Escoge otro.", "No times left this day. Pick another.")}</p>}
          <p className="lc-gris" style={{ marginTop: 14 }}>{s.gratis && !P?.cents ? null : dep ? (auto ? E2(`Se confirma al instante. El depósito de ${dinero(dep)} se cobra al confirmar y se descuenta del total.`, `Confirmed instantly. The ${dinero(dep)} deposit is charged on confirmation and taken off the total.`) : E2(`Todavía no es una cita: el negocio tiene que aceptarla. Si rechaza o no responde a tiempo, el depósito de ${dinero(dep)} se libera.`, `Not a booking yet: the business has to accept it. If it declines or does not reply in time, the ${dinero(dep)} deposit is released.`)) : auto ? E2("Se confirma al instante. Sin depósito.", "Confirmed instantly. No deposit.") : E2("Todavía no es una cita: el negocio tiene que confirmarla.", "Not a booking yet: the business has to confirm it.")}</p></> : null}
      </> : null}
    </Hoja>);
}
