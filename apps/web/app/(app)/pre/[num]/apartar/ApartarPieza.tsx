"use client";
/* C-2a · «Apartar con este»: la pieza y su precio (de la respuesta del negocio), cuándo pasas (los días y horas que ofrece el servidor; con «la consigo
   en N días», desde ese día) y confirmar. No se cobra nada en la app: la recoges y pagas en caja; el negocio confirma, propone otra hora o dice que no.
   Compuesto con las piezas del Apartado de la Tienda. */
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType } from "react";
import type { OpcionesPieza } from "@/lib/apartados";
import { apartarConEste } from "../acciones";
import { useLlave } from "../../../llave/useLlave"; // Seguridad · S-65
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { verAviso } from "@/lib/ver-aviso";
import { enFrase } from "@tolatino/ui/limpio-frase";

// La vista del dibujo aprobado (cliente.limpio): se pide solo con el interruptor encendido.
const ApartarL = dynamic(() => import("./limpio/Vista").then((m) => m.ApartarL), { loading: () => null });

type N = "Icon" | "Button" | "DateStrip" | "TimeSlots";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, DateStrip, TimeSlots } = UI as unknown as Record<N, ComponentType<any>>;
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const exacto = (c: number) => usd(c); // la regla única del dinero: «$99», «$99.50»
const DOW = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")]; };
const hL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; };

export function ApartarPieza({ o, es, limpio = false, sub, cerrar }: { o: OpcionesPieza; es: boolean; limpio?: boolean; sub?: string /* condición y garantía */; cerrar?: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), num = o.numero;
  const [nota, setNota] = useState(""), [sms, setSms] = useState(true), [i, setI] = useState(() => Math.max(0, o.dias.findIndex((d) => d.horas.length))), [h, setH] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  const llave = useLlave("pieza", num, es, true), clave = llave.clave; // Seguridad · S-65
  const dia = o.dias[i] ?? null, d12 = (f: string) => new Date(`${f}T12:00:00Z`);
  // Con «la consigo en N días» el día «hoy» o «mañana» del servidor no aplica: se dice con la fecha.
  const dL = (d: OpcionesPieza["dias"][number]) => (o.desde === 0 && d.k === "hoy" ? E2("Hoy", "Today") : o.desde === 0 && d.k === "man" ? E2("Mañana", "Tomorrow") : `${DOW(es)[d12(d.f).getUTCDay()]!.charAt(0)}${DOW(es)[d12(d.f).getUTCDay()]!.slice(1).toLowerCase()} ${d12(d.f).getUTCDate()}`);
  const dias = o.dias.map((d, k) => ({ id: `d${k}`, dow: o.desde === 0 && d.k === "hoy" ? E2("HOY", "TODAY") : DOW(es)[d12(d.f).getUTCDay()], num: String(d12(d.f).getUTCDate()), off: !d.horas.length }));
  const miss = h == null || !dia ? [E2("Elige cuándo pasas", "Pick when you come")] : [];
  const enviar = async () => {
    if (miss.length || ocupado || !dia || h == null) return;
    setOcupado(true); setError(null);
    const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; }
    const r = await apartarConEste({ numero: num, negocio: o.negocio.id, dia: dia.f, hora: h, nota, sms, clave: clave.current }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!(await llave.contesto(r, r.ok ? `/apartado/${r.numero}` : null))) return;
    if (r.ok) router.push(`/apartado/${r.numero}`); else setError(es ? r.msg.es : r.msg.en);
  };
  const ll = o.n > 1 || o.pieza.startsWith("Llanta "); // C-2b · llantas: el precio es por llanta y el total, precio × cantidad (los dos los dice el servidor)
  const cuando = dia && h != null ? `${dL(dia)} · ${hL(h)}` : "—";
  const filas: [string, string][] = [[E2("PIEZA", "PART"), o.pieza], ...(ll ? [[E2("PRECIO", "PRICE"), E2(`${exacto(o.precio)} por llanta · ${o.n} llantas = ${exacto(o.total)}`, `${exacto(o.precio)} per tire · ${o.n} tires = ${exacto(o.total)}`)] as [string, string]] : [[E2("PRECIO", "PRICE"), exacto(o.precio)] as [string, string]]), [E2("DÓNDE", "WHERE"), o.negocio.alConfirmar ? E2("El negocio te da la dirección al confirmar", "The business gives you the address when it confirms") : o.negocio.dir || o.negocio.nombre],
    [E2("CUÁNDO", "WHEN"), cuando], [E2("TE LA GUARDAN", "HELD FOR"), E2(`${o.horas} horas`, `${o.horas} hours`)], [E2("CÓMO SE PAGA", "HOW YOU PAY"), E2("En caja, al recogerla", "At the counter, when you pick it up")]];
  const ponDia = (id: string) => { setI(Number(id.slice(1))); setH(null); }, ponHora = (t: string) => { const m = dia?.horas.find((z) => hL(z) === t); if (m != null) setH(m); }, volver = () => volverA(router, `/pre/${num}`);
  const llegan = o.desde > 0 ? E2(`La consiguen en ${o.desde} días: eliges desde ese día.`, `They can get it in ${o.desde} days: you pick from that day.`) : null, guardan = E2(`Te la guardan ${o.horas} horas desde esa hora.`, `They hold it ${o.horas} hours from that time.`);
  const smsT = E2("Avisos por SMS", "Text updates"), smsD = E2("Cuando el negocio te la confirme. Antes de que venza te avisamos en la app.", "When the business confirms it. Before it expires we let you know in the app.");
  if (limpio) return <ApartarL es={es} volver={cerrar ?? volver} pieza={o.pieza} negocio={o.negocio.nombre} sub={sub ?? o.negocio.nombre} dias={dias.map((d) => ({ ...d, dow: enFrase(d.dow) }))} dia={`d${i}`} onDia={ponDia} espera={o.desde} horas={(dia?.horas ?? []).map(hL)} hora={h != null ? hL(h) : null} onHora={ponHora} guarda={o.horas} donde={filas.find(([k]) => k === E2("DÓNDE", "WHERE"))![1]}
    nota={nota} onNota={setNota} sms={sms} onSms={() => setSms(!sms)} precio={exacto(ll ? o.total : o.precio)} cada={ll ? E2(`${exacto(o.precio)} cada una, instalada`, `${exacto(o.precio)} each, installed`) : null} error={error} ocupado={ocupado} enviar={() => void enviar()} capas={llave.hoja} />;
  const cuerpo = (
    <div className="flex flex-col gap-3">
      <div className={`flex items-center gap-3 p-3.5 ${caja}`}>
        <span className="h-[54px] w-[54px] flex-none rounded-[15px] bg-photo-bg" style={o.negocio.foto ? { backgroundImage: fotoFondo(o.negocio.foto, 54), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
        <div className="min-w-0 flex-1"><div className="font-display text-[16px] font-extrabold leading-[1.2] tracking-[-0.02em]">{o.pieza}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{o.negocio.nombre.toUpperCase()}</div></div>
        <span className="flex-none text-right"><span className="block font-display text-[18px] font-extrabold tracking-[-0.03em]">{exacto(ll ? o.total : o.precio)}</span>{ll && <span data-por-llanta className="mt-0.5 block text-[11px] font-semibold text-ink/60">{E2(`${exacto(o.precio)} por llanta · ${o.n} llantas`, `${exacto(o.precio)} per tire · ${o.n} tires`)}</span>}</span>
      </div>
      <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div><div className={K}>{E2("DÍA", "DAY")}</div>
          {llegan && <div className="mt-1.5 text-[12px] font-medium leading-[1.5] text-ink/60">{llegan}</div>}
          <div className="mt-[11px] grid min-w-0"><DateStrip days={dias} selected={`d${i}`} onSelect={ponDia} /></div></div>
        <div><div className={K}>{E2("HORA EN QUE PASAS", "PICKUP TIME")}</div>
          {dia?.horas.length ? <div className="mt-[9px] grid"><TimeSlots slots={dia.horas.map((m) => ({ t: hL(m), taken: false }))} selected={h != null ? hL(h) : ""} onSelect={ponHora} /></div>
            : <div className="mt-2 text-[12.5px] font-medium text-ink/60">{E2("Cerrado ese día.", "Closed that day.")}</div>}</div>
        <div className="flex items-start gap-2 rounded-[12px] bg-paper px-3 py-2.5"><span className="grid flex-none pt-0.5"><Icon name="clock" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{guardan}</span></div>
      </div>
      <div className={`flex flex-col gap-4 p-4 ${caja}`}>
        <div><div className="flex justify-between gap-2.5"><span className="font-display text-[16px] font-extrabold tracking-[-0.03em]">{E2("Nota para el negocio", "Note for the business")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 200</span></div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 200))} rows={2} aria-label={E2("Nota para el negocio", "Note for the business")} placeholder={E2("Ej.: llego después del trabajo…", "E.g. I come after work…")} className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" /></div>
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{smsT}</span><span className="mt-0.5 block text-[12px] font-medium text-ink/60">{smsD}</span></span>
          <span role="switch" aria-checked={sms} aria-label={smsT} tabIndex={0} onClick={() => setSms(!sms)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSms(!sms); } }} className="relative h-6 w-[42px] flex-none cursor-pointer rounded-full" style={{ background: sms ? "var(--tl-ink)" : "rgba(11,14,18,.15)" }}><span className="absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-[left]" style={{ left: sms ? 21 : 3 }} /></span>
        </div>
      </div>
      <div className={`overflow-hidden ${caja}`}>
        <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{E2("RESUMEN", "SUMMARY")}</div></div>
        <div className="px-[15px] py-0.5">{filas.map(([k, v], z) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${z ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-pretty text-right text-[12.5px] font-bold leading-[1.45]">{v}</span></div>)}</div>
      </div>
      <div className="flex items-center gap-2.5 rounded-[14px] bg-signal/[.12] px-3.5 py-3"><Icon name="shield" size={16} color="var(--tl-open-text)" /><span className="text-pretty text-[12.5px] font-extrabold leading-[1.4] text-open-text">{E2("Hoy no se cobra nada. El negocio confirma, propone otra hora o te dice que no.", "Nothing is charged today. The business confirms, proposes another time or tells you no.")}</span></div>
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
    </div>
  );
  const barra = (
    <div className="flex flex-col gap-2">
      {miss.length > 0 && <div className="text-[12px] font-semibold leading-[1.45] text-ink/60"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("TE FALTA · ", "STILL NEEDED · ")}</span>{miss.join(" · ")}</div>}
      <div className="grid"><Button block icon="bag" disabled={miss.length > 0 || ocupado} onClick={enviar}>{ocupado ? E2("Apartando…", "Holding…") : E2("Apartar la pieza", "Hold the part")}</Button></div>
    </div>
  );
  return (
    <div data-screen-label="APP-NEG-AUTO-PIEZA-APARTAR" className="min-h-[100dvh] bg-paper pb-[170px] lg:pb-14">
      {llave.hoja}
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={16} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{E2("Apartar con este", "Hold with this one")}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${o.negocio.nombre} · #${num}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto max-w-[620px] px-4 pt-4">{cuerpo}<div className="mt-4 hidden lg:block">{barra}</div></div>
      <div data-screen-label="Apartar pieza · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px] lg:hidden">{barra}</div>
    </div>
  );
}
