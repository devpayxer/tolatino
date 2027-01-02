"use client";
/* 22 dic · «Cambiar la hora» de una cita de Auto, Hogar (/n/{negocio}/visita?cambiar=C-…) o Doctores (/consulta?cambiar=C-…, DO-3) ya hecha, con las piezas del paso «Día y hora» del Booking
   (APP-NEG-AUTO-BOOKING / APP-NEG-HOGAR-BOOKING) y el aviso amarillo de «Cambiando tu cita» de Belleza. Un solo paso: el día y la hora (o la franja de 2 h); no se vuelve
   a preguntar nada y se dice qué no cambia. Comparado con Fresha y Booksy: solo se elige la hora nueva, con el mismo servicio y precio, y la de antes sigue en pie hasta
   que el negocio responde. Las horas y si se puede las decide el servidor (lib/visitas-cambio.ts). */
import { useTit } from "@/lib/sigla-hora";
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import type { CitaVista } from "@/lib/citas";
import type { HorasCambio } from "@/lib/visitas-cambio";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd as dinero } from "@/lib/dinero-comun";
import { vibrar } from "@/lib/nativo/haptica";
import { horasDeCambio, pedirCambio } from "./acciones";

type N = "Icon" | "Button" | "StepHeader" | "DateStrip" | "TimeSlots";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, StepHeader, DateStrip, TimeSlots } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
export const horaL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const hL = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* 30 dic (MG) · La vista del diseño nuevo solo se baja con cliente.limpio encendido; la lógica es la misma (useCambiarHora). */
const CambiarHoraL = dynamic(() => import("./CambiarHoraL").then((m) => m.CambiarHoraL), { loading: () => null });
export type PropsCambiarHora = Parameters<typeof useCambiarHora>[0];
export function useCambiarHora({ c, es }: { c: CitaVista; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const DOW = [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")];
  const DL = [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")];
  const router = useRouter(), neg = c.negocio, auto = c.rubro === "auto" || !!c.salud, franja = !auto || c.dom;
  const [i, setI] = useState(Math.max(0, Math.min(13, c.i))), [hSel, setH] = useState<number | null>(null), [H, setHoras] = useState<HorasCambio | null>(null), [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const pedir = useCallback((k: number) => horasDeCambio(neg.id, c.numero, k).catch(() => null), [neg.id, c.numero]);
  useEffect(() => { let vivo = true; setCargando(true); void pedir(i).then((x) => { if (!vivo) return; setHoras(x); setCargando(false); }); return () => { vivo = false; }; }, [pedir, i]);
  const G = H && !("no" in H) ? H : null, alto = H && "no" in H ? H.no : !cargando && !H ? { es: "Esta cita ya no se puede cambiar desde aquí. Llama o escríbele al negocio.", en: "This booking can no longer be changed here. Call or message the business." } : null;
  const diaDe = (ymd: string, k: number) => { const d = new Date(`${ymd}T12:00:00Z`); return k === 0 ? E2("hoy", "today") : k === 1 ? E2("mañana", "tomorrow") : `${DL[d.getUTCDay()]} ${d.getUTCDate()}`; };
  const cuando = (m: number) => (franja ? `${hL(m)}–${hL(m + 120)}` : horaL(m));
  const antes = `${cap(diaDe(c.ymd, c.i))} · ${cuando(c.m)}`, dia = G?.dias[i], nueva = hSel != null && dia ? `${cap(diaDe(dia.ymd, i))} · ${cuando(hSel)}` : null;
  const misma = hSel != null && dia?.ymd === c.ymd && hSel === c.m, listo = hSel != null && !misma && !ocupado;
  const slots = (G?.sl ?? []).map((h) => ({ t: cuando(h.m), taken: !h.free, m: h.m })), hayLibres = slots.some((x) => !x.taken);
  const volver = () => volverA(router, `/cita/${c.numero}`);
  const ya = c.st === "pend" || !!G?.auto, enviarL = ya ? E2("Cambiar a esta hora", "Move to this time") : E2("Pedir el cambio", "Request the change");
  const enviar = async () => {
    if (!listo || hSel == null) return;
    setOcupado(true); setError(null);
    const r = await pedirCambio(neg.id, c.numero, i, hSel).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    if (r.ok) { vibrar("hecho"); router.push(`/cita/${r.numero}${r.cambio ? "?cambio=1" : ""}`); return; }
    if ("entrar" in r && r.entrar) return router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
    setError(es ? r.msg.es : r.msg.en); setOcupado(false);
    if ("hora" in r && r.hora) { setH(null); void pedir(i).then(setHoras); }
  };
  const falta = alto ? "" : hSel == null ? (franja ? E2("Elige la franja", "Choose the window") : E2("Elige día y hora", "Choose day and time")) : misma ? E2("Esa es la hora que ya tienes", "That is the time you already have") : "";

  const filas: [string, string][] = [[E2("SERVICIO", "SERVICE"), nm(c.svc)], [E2("ANTES", "BEFORE"), antes], [E2("NUEVA", "NEW"), nueva ?? "—"]];
  const T = franja ? E2("Cambiar la franja", "Change the window") : E2("Cambiar la hora", "Change the time");
  const avisoT = c.st === "pend" ? E2("Cambiando tu solicitud", "Changing your request") : E2(`Cambiando tu cita de ${antes.charAt(0).toLowerCase() + antes.slice(1)}`, `Changing your booking for ${antes}`);
  const avisoD = c.st === "pend" ? E2(`Elige la nueva hora. ${neg.nombre} todavía no ha respondido.`, `Pick the new time. ${neg.nombre} hasn't replied yet.`)
          : G?.auto ? E2(`${neg.nombre} confirma al instante: la hora nueva queda en cuanto la elijas.`, `${neg.nombre} confirms instantly: the new time is set as soon as you pick it.`)
            : E2(`Tu hora actual sigue tuya hasta que ${neg.nombre} confirme la nueva.`, `Your current time stays yours until ${neg.nombre} confirms the new one.`);
  const vacioL = dia ? franja ? E2(`No quedan franjas ${i > 1 ? "el " : ""}${diaDe(dia.ymd, i)}`, `No windows left ${i > 1 ? "on " : ""}${diaDe(dia.ymd, i)}`) : E2(`No quedan horas ${i > 1 ? "el " : ""}${diaDe(dia.ymd, i)}`, `No times left ${i > 1 ? "on " : ""}${diaDe(dia.ymd, i)}`) : "";
  const igualL = c.dep > 0 ? E2(`Lo demás sigue igual: el precio, tu depósito de ${dinero(c.dep)} y lo que ya le dijiste al negocio.`, `Everything else stays the same: the price, your ${dinero(c.dep)} deposit and what you already told the business.`) : c.salud?.ninguno ? E2("Lo demás sigue igual: el precio, con quién es y lo que ya escribiste. Nada se cobra por cambiarla.", "Everything else stays the same: the price, who you see and what you already wrote. Changing it costs nothing.") : c.salud ? E2("Lo demás sigue igual: tu seguro, con quién es y lo que ya escribiste. Nada se cobra por cambiarla.", "Everything else stays the same: your insurance, who you see and what you already wrote. Changing it costs nothing.") : E2("Lo demás sigue igual: el precio y lo que ya le dijiste al negocio.", "Everything else stays the same: the price and what you already told the business.");
  return { c, es, E2, nm, neg, auto, franja, DOW, i, setI, hSel, setH, G, cargando, alto, cuando, slots, hayLibres, volver, enviarL, ocupado, listo, falta, error, enviar, router, avisoT, avisoD, vacioL, igualL, filas, T };
}

export function CambiarHora({ limpio, ...p }: PropsCambiarHora & { limpio?: boolean }) {
  return limpio ? <CambiarHoraL {...p} /> : <CambiarHoraDeSiempre {...p} />;
}
function CambiarHoraDeSiempre(p: PropsCambiarHora) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const { c, es, E2, nm, neg, auto, franja, DOW, i, setI, hSel, setH, G, cargando, alto, cuando, slots, hayLibres, volver, enviarL, ocupado, listo, falta, error, enviar, router, avisoT, avisoD, vacioL, igualL, filas, T } = useCambiarHora(p);
  const aviso = (
    <div className="flex items-start gap-2.5 rounded-2xl bg-pro/[.12] px-3.5 py-[13px]">
      <span className="grid flex-none pt-px"><Icon name="edit" size={16} color="var(--tl-pro-ink)" /></span>
      <div className="min-w-0 flex-1"><div className="text-[13px] font-bold leading-[1.4] text-pro-ink">{avisoT}</div>
        <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-pro-ink">{avisoD}</div></div>
    </div>
  );
  const sinPoder = alto && (
    <div data-pieza="no-cambia" className={`flex flex-col gap-3.5 p-4 ${caja}`}>
      <div className="text-pretty text-[13.5px] font-bold leading-[1.45]">{es ? alto.es : alto.en}</div>
      <div className="flex gap-2">
        {neg.telefono && <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="phone" onClick={() => { location.href = `tel:${neg.telefono}`; }}>{E2("Llamar", "Call")}</Button></div>}
        <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${neg.id}?op=${encodeURIComponent(c.numero)}`)}>{E2("Mensaje", "Message")}</Button></div>
      </div>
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
    </div>
  );
  const resumen = (
    <div className={`overflow-hidden ${caja}`}>
      <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{auto ? E2("TU CITA", "YOUR BOOKING") : E2("TU VISITA", "YOUR VISIT")}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{neg.nombre}</div></div>
      <div className="px-[15px] py-0.5">{filas.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v}</span></div>)}</div>
      <div className="border-t border-ink/[.07] px-[15px] py-3 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{igualL}</div>
    </div>
  );
  const errorBox = error ? <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null;
  const boton = <Button variant="primary" block disabled={!listo} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : enviarL}</Button>;

  return (
    <div className="min-h-[100dvh] bg-paper">
      <div data-screen-label="Cambiar la hora · móvil" className="pb-[150px] lg:hidden">
        <div className="sticky top-[57px] z-20 grid"><StepHeader title={T} step={1} total={1} backLabel={E2("Volver", "Back")} onBack={volver} /></div>
        <div className="flex flex-col gap-3 px-4 pt-4">{sinPoder || <>{aviso}{bloqueHora}{resumen}{errorBox}</>}</div>
        {!sinPoder && <div data-screen-label="Cambiar la hora · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">
          <div className="flex">{boton}</div>
          {falta && <div className="mt-[9px] text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{falta.toUpperCase()}</div>}
        </div>}
      </div>
      <div data-screen-label="Cambiar la hora · desktop" className="mx-auto hidden max-w-[1180px] px-[30px] pb-[60px] pt-[22px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{E2("Tu cita", "Your booking")}</button>
        <div className="mt-3.5"><h1 className="m-0 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">{T}</h1><div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{`${neg.nombre} · ${nm(c.svc)}`.toUpperCase()}</div></div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-col gap-3">{sinPoder || <>{aviso}{bloqueHora}</>}</div>
          <aside className="sticky top-[96px] flex flex-col gap-3">{resumen}
            {!sinPoder && <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white px-5 py-[18px] shadow-[var(--shadow-float)]">{falta && <div className="text-center text-[12px] font-bold text-pro-ink">{falta}</div>}<div className="flex">{boton}</div>{errorBox}</div>}
          </aside>
        </div>
      </div>
    </div>
  );
}
