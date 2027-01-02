"use client";
/* 24 dic · Reservar la visita «que vuelva sin cargo» que el negocio aceptó (/n/{negocio}/visita?warr=H-…), con las piezas de «Cambiar la hora» (el paso «Día y hora» del Booking). Un solo paso:
   qué cubre (lo de tu cita, sin nada que elegir), cuándo y, en casa, cómo entran. Lo que no cubre se dice aparte: va en otra cita y se paga. Si el negocio ya no puede recibirla, dice por qué y
   deja escribirle o pedir que To'Latino lo revise. Las horas, lo que cubre y si se puede los decide el servidor (lib/visita-garantia.ts). */
import { useTit } from "@/lib/sigla-hora";
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import type { HorasGarantia } from "@/lib/visita-garantia";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { vibrar } from "@/lib/nativo/haptica";
import { ayudaCitaResponder } from "../../../cita/[num]/ayuda/acciones";
import { useLlave } from "../../../llave/useLlave"; // Seguridad · S-65
import { horasDeGarantia, pedirGarantia } from "./acciones";

type N = "Icon" | "Button" | "StepHeader" | "DateStrip" | "TimeSlots" | "Chip";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, StepHeader, DateStrip, TimeSlots, Chip } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
const horaL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const hL = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
type Bi = { es: string; en: string };
/* Lo que la pantalla enseña de la cita original: solo texto; lo que se reserva lo arma el servidor. `de`: la cita original (C-…). Sin `g`, la garantía ya no vale. */
export type GarantiaVista = { num: string; de: string; svc: Bi; opts: Bi[]; adds: Bi[]; auto: boolean; franja: boolean; veh: string | null; lugar: string | null; inq: boolean };

/* 30 dic (MG) · La vista del diseño nuevo solo se baja con cliente.limpio encendido; la lógica es la misma (useVisitaGarantia). */
const VisitaGarantiaL = dynamic(() => import("./VisitaGarantiaL").then((m) => m.VisitaGarantiaL), { loading: () => null });
export type PropsVisitaGarantia = Parameters<typeof useVisitaGarantia>[0];
export function useVisitaGarantia({ neg, g, alto: alto0, es }: { neg: { id: string; nombre: string; telefono: string | null }; g: GarantiaVista | null; alto: Bi | null; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: Bi) => (es ? b.es : b.en || b.es);
  const DOW = [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")];
  const DL = [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")];
  const router = useRouter(), llave = useLlave("cita", neg.id, es, !!g && !alto0), clave = llave.clave, franja = !!g?.franja, num = g?.num ?? "";
  const [i, setI] = useState(0), [hSel, setH] = useState<number | null>(null), [H, setHoras] = useState<HorasGarantia | null>(null), [cargando, setCargando] = useState(!!g && !alto0);
  const [acceso, setAcceso] = useState<"casa" | "llave">("casa"), [accNota, setAccNota] = useState(""), [landlord, setLandlord] = useState(false);
  const [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const pedir = useCallback((k: number) => horasDeGarantia(num, k).catch(() => null), [num]);
  useEffect(() => { if (!num || alto0) return; let vivo = true; setCargando(true); void pedir(i).then((x) => { if (!vivo) return; setHoras(x); setCargando(false); }); return () => { vivo = false; }; }, [pedir, i, num, alto0]);
  const G = H && !("no" in H) ? H : null, alto = alto0 ?? (H && "no" in H ? H.no : !cargando && !H ? { es: "No pudimos leer las horas. Recarga la página.", en: "We could not load the times. Reload the page." } : null);
  const diaDe = (ymd: string, k: number) => { const d = new Date(`${ymd}T12:00:00Z`); return k === 0 ? E2("hoy", "today") : k === 1 ? E2("mañana", "tomorrow") : `${DL[d.getUTCDay()]} ${d.getUTCDate()}`; };
  const cuando = (m: number) => (franja ? `${hL(m)}–${hL(m + 120)}` : horaL(m));
  const dia = G?.dias[i], nueva = hSel != null && dia ? `${cap(diaDe(dia.ymd, i))} · ${cuando(hSel)}` : null, listo = hSel != null && !ocupado && (!g?.inq || landlord);
  const slots = (G?.sl ?? []).map((h) => ({ t: cuando(h.m), taken: !h.free, m: h.m })), hayLibres = slots.some((x) => !x.taken);
  const volver = () => volverA(router, g ? `/cita/${g.de}/ayuda` : `/n/${neg.id}?tab=svc`);
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const sinRed = () => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } });
  const enviar = async () => {
    if (!listo || hSel == null) return;
    setOcupado(true); setError(null);
    const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; }
    const r = await pedirGarantia(neg.id, { warr: num, i, m: hSel, clave: clave.current, acceso, accesoNota: accNota, landlord }).catch(sinRed);
    if (!(await llave.contesto(r, r.ok ? `/cita/${r.numero}` : null))) { setOcupado(false); return; }
    if (r.ok) { vibrar("hecho"); router.push(`/cita/${r.numero}`); return; }
    if ("entrar" in r && r.entrar) return entrar();
    setError(nm(r.msg)); setOcupado(false);
    if ("hora" in r && r.hora) { setH(null); void pedir(i).then(setHoras); }
  };
  const revisar = async () => {
    if (!g || ocupado) return;
    setOcupado(true); setError(null);
    const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; }
    const r = await ayudaCitaResponder(g.de, "revisar", clave.current).catch(sinRed);
    if (r.ok) { router.push(`/cita/${g.de}/ayuda`); return; }
    setError(nm(r.msg)); setOcupado(false);
  };
  const falta = alto ? "" : hSel == null ? (franja ? E2("Elige la franja", "Choose the window") : E2("Elige día y hora", "Choose day and time")) : g?.inq && !landlord ? E2("Confirma el permiso de tu landlord", "Confirm your landlord’s permission") : "";

  const filas: [string, string][] = !g ? [] : [[E2("SERVICIO", "SERVICE"), nm(g.svc)], ...(g.opts.length ? [[E2("OPCIONES", "OPTIONS"), g.opts.map(nm).join(" · ")] as [string, string]] : []), ...(g.adds.length ? [["EXTRAS", g.adds.map(nm).join(" · ")] as [string, string]] : []),
    ...(g.veh ? [[E2("VEHÍCULO", "VEHICLE"), g.veh] as [string, string]] : []), [E2("DÓNDE", "WHERE"), g.lugar ?? E2("En el local", "At the shop")], [E2("CUÁNDO", "WHEN"), nueva ?? "—"], ["TOTAL", "$0"]];
  const T = E2("Reservar la visita sin cargo", "Book the free visit");
  const vacioL = dia ? franja ? E2(`No quedan franjas ${i > 1 ? "el " : ""}${diaDe(dia.ymd, i)}`, `No windows left ${i > 1 ? "on " : ""}${diaDe(dia.ymd, i)}`) : E2(`No quedan horas ${i > 1 ? "el " : ""}${diaDe(dia.ymd, i)}`, `No times left ${i > 1 ? "on " : ""}${diaDe(dia.ymd, i)}`) : "";
  return { neg, g, es, E2, nm, DOW, router, llave, franja, i, setI, hSel, setH, acceso, setAcceso, accNota, setAccNota, landlord, setLandlord, error, ocupado, G, cargando, alto, cuando, slots, hayLibres, listo, volver, enviar, revisar, falta, vacioL, filas, T };
}

export function VisitaGarantia({ limpio, ...p }: PropsVisitaGarantia & { limpio?: boolean }) {
  return limpio ? <VisitaGarantiaL {...p} /> : <VisitaGarantiaDeSiempre {...p} />;
}
function VisitaGarantiaDeSiempre(p: PropsVisitaGarantia) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const { neg, g, es, E2, nm, DOW, router, llave, franja, i, setI, hSel, setH, acceso, setAcceso, accNota, setAccNota, landlord, setLandlord, error, ocupado, G, cargando, alto, cuando, slots, hayLibres, listo, volver, enviar, revisar, falta, vacioL, filas, T } = useVisitaGarantia(p);
  const aviso = (
    <div className="flex items-start gap-2.5 rounded-2xl bg-signal/[.14] px-3.5 py-[13px]">
      <span className="grid flex-none pt-px"><Icon name="shield" size={16} color="var(--tl-open-text)" /></span>
      <div className="min-w-0 flex-1"><div className="text-[13px] font-bold leading-[1.4] text-open-text">{E2("Visita sin cargo", "Free visit")}</div>
        <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-open-text">{E2(`${neg.nombre} aceptó volver por tu cita ${g?.de ?? ""}. Es por el mismo trabajo: no pagas nada ni dejas tarjeta.`, `${neg.nombre} agreed to come back for your booking ${g?.de ?? ""}. It is for the same job: you pay nothing and leave no card.`)}</div></div>
    </div>
  );
  const errorBox = error ? <div role="alert" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null;
  const sinPoder = alto && (
    <div data-pieza="garantia-no" className={`flex flex-col gap-3.5 p-4 ${caja}`}>
      <div className="text-pretty text-[13.5px] font-bold leading-[1.45]">{nm(alto)}</div>
      {g && <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Lo que te aceptaron sigue en pie. Escríbele al negocio o pide que To’Latino lo revise: te contestamos en 48 h.", "What they agreed to still stands. Message the business or ask To’Latino to review it: we reply within 48 h.")}</div>}
      <div className="flex gap-2">
        {neg.telefono && <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="phone" onClick={() => { location.href = `tel:${neg.telefono}`; }}>{E2("Llamar", "Call")}</Button></div>}
        <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${neg.id}${g ? `?op=${encodeURIComponent(g.de)}` : ""}`)}>{E2("Mensaje", "Message")}</Button></div>
      </div>
      {g && <div className="grid"><Button variant="primary" size="md" icon="shield" disabled={ocupado} onClick={() => void revisar()}>{E2("Pedir revisión a To’Latino", "Ask To’Latino to review")}</Button></div>}
      {errorBox}
    </div>
  );
  const bloqueHora = (
    <div className={`flex flex-col gap-4 p-4 ${caja}`}>
      <div><div className={K}>{E2("DÍA", "DAY")}</div><div className="mt-[11px] grid min-w-0">{G ? <DateStrip days={G.dias.map((d) => ({ id: `d${d.i}`, dow: d.i === 0 ? E2("HOY", "TODAY") : DOW[d.dow], num: d.num, off: d.off }))} selected={`d${i}`} onSelect={(id: string) => { setI(Number(id.slice(1))); setH(null); }} /> : <div className="h-[66px]" />}</div></div>
      {!G ? <div className="h-24 animate-pulse rounded-[15px] bg-paper" /> : hayLibres ? (
        <div aria-busy={cargando}><div className={K}>{tit(franja ? E2("LLEGA ENTRE", "ARRIVES BETWEEN") : E2("HORA", "TIME"))}</div><div className="mt-[9px] grid"><TimeSlots slots={slots.map(({ t, taken }) => ({ t, taken }))} selected={hSel != null ? cuando(hSel) : ""} onSelect={(t: string) => { const x = slots.find((z) => z.t === t && !z.taken); if (x) setH(x.m); }} /></div></div>
      ) : (
        <div aria-busy={cargando} className="flex flex-col gap-2.5 rounded-[15px] bg-paper px-[15px] py-3.5">
          <div className="text-[13.5px] font-bold leading-[1.4]">{vacioL}</div>
          {G.sig && <button type="button" onClick={() => { setI(G.sig!.i); setH(null); }} className="inline-flex min-h-11 items-center text-left text-[12.5px] font-bold text-action">{E2(`Ver el siguiente día libre · desde las ${horaL(G.sig.m)}`, `See the next open day · from ${horaL(G.sig.m)}`)}</button>}
        </div>
      )}
      {g && !g.auto && (
        <div className="border-t border-ink/[.07] pt-3.5"><div className={K}>{E2("¿VAS A ESTAR EN CASA?", "WILL YOU BE HOME?")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{([["casa", E2("Sí, estaré en casa", "Yes, I will be home")], ["llave", E2("No: dejo cómo entrar", "No: I leave access instructions")]] as const).map(([k, l]) => <Chip key={k} variant={acceso === k ? "selected" : "filter"} onClick={() => setAcceso(k)}>{l}</Chip>)}</div>
          {acceso === "llave" && <input aria-label={E2("Cómo entrar", "Access")} value={accNota} onChange={(e) => setAccNota(e.target.value.slice(0, 120))} placeholder={E2("Ej.: la llave está con la vecina del 114", "E.g. the key is with the neighbor at 114")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 text-[13px] font-semibold outline-none" />}
          {g.inq && <div className="mt-3 flex flex-wrap gap-2"><Chip variant={landlord ? "selected" : "filter"} onClick={() => setLandlord(!landlord)}>{E2("Tengo el permiso de mi landlord", "I have my landlord’s permission")}</Chip></div>}
        </div>
      )}
    </div>
  );
  const resumen = g && (
    <div data-pieza="garantia-cubre" className={`overflow-hidden ${caja}`}>
      <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{E2("LO QUE CUBRE", "WHAT IT COVERS")}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{neg.nombre}</div></div>
      <div className="px-[15px] py-0.5">{filas.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v}</span></div>)}</div>
      <div className="border-t border-ink/[.07] px-[15px] py-3 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("¿Necesitas algo más? Resérvalo en otra cita: eso sí se paga.", "Need something else? Book it separately: that one is paid.")}</div>
    </div>
  );
  const boton = <Button variant="primary" block disabled={!listo} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : E2("Reservar sin cargo", "Book at no charge")}</Button>;

  return (
    <div className="min-h-[100dvh] bg-paper">
      <div data-screen-label="Visita sin cargo · móvil" className="pb-[150px] lg:hidden">
        <div className="sticky top-[57px] z-20 grid"><StepHeader title={T} step={1} total={1} backLabel={E2("Volver", "Back")} onBack={volver} /></div>
        <div className="flex flex-col gap-3 px-4 pt-4">{sinPoder ? <>{sinPoder}{resumen}</> : <>{aviso}{bloqueHora}{resumen}{errorBox}</>}</div>
        {!sinPoder && <div data-screen-label="Visita sin cargo · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">
          <div className="flex">{boton}</div>
          {falta && <div className="mt-[9px] text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{falta.toUpperCase()}</div>}
        </div>}
      </div>
      <div data-screen-label="Visita sin cargo · desktop" className="mx-auto hidden max-w-[1180px] px-[30px] pb-[60px] pt-[22px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{g ? E2("Tu solicitud", "Your request") : neg.nombre}</button>
        <div className="mt-3.5"><h1 className="m-0 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">{T}</h1><div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{`${neg.nombre}${g ? ` · ${nm(g.svc)}` : ""}`.toUpperCase()}</div></div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-col gap-3">{sinPoder || <>{aviso}{bloqueHora}</>}</div>
          <aside className="sticky top-[96px] flex flex-col gap-3">{resumen}
            {!sinPoder && <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white px-5 py-[18px] shadow-[var(--shadow-float)]">{falta && <div className="text-center text-[12px] font-bold text-pro-ink">{falta}</div>}<div className="flex">{boton}</div>{errorBox}</div>}
          </aside>
        </div>
      </div>
      {llave.hoja}
    </div>
  );
}
