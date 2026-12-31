"use client";
/* Cambiar de día la visita de un plan de meses fijos: los mismos días y franjas de «Cambiar la hora» (n/[id]/visita/CambiarHora.tsx), hasta 60 días después de su fecha original.
   Los días, las franjas y el tope los decide el servidor (lib/plan-botones.ts › cambiarFija). */
import * as UI from "@tolatino/ui";
import { useEffect, useState, type ComponentType } from "react";
import type { DiasFija } from "@/lib/plan-botones";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cambiarFijaAccion, diasFijaAccion } from "./acciones";
import dynamic from "next/dynamic";

const DiaFijaLimpio = dynamic(() => import("./limpio/Piezas").then((m) => m.DiaFijaLimpio), { loading: () => null });

type N = "Button" | "DateStrip" | "TimeSlots";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, DateStrip, TimeSlots } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const hL = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`; };
const RED = { ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } };

export function DiaFija({ cita, es, listo, cerrar, limpio = false }: { limpio?: boolean; cita: string; es: boolean; listo: (dicho: string) => void; cerrar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = es ? "es-US" : "en-US";
  const [D, setD] = useState<DiasFija | null>(null), [dia, setDia] = useState<string | null>(null), [m, setM] = useState<number | null>(null), [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  const pon = (r: DiasFija) => { setD(r); if (r.ok) setDia((d) => d ?? r.dias.find((x) => x.sl.some((h) => h.free))?.ymd ?? null); };
  useEffect(() => { let vivo = true; void diasFijaAccion(cita).catch(() => RED).then((r) => { if (vivo) pon(r); }); return () => { vivo = false; }; }, [cita]);
  const f = (ymd: string, o: Intl.DateTimeFormatOptions) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString(L, { ...o, timeZone: "UTC" });
  const G = D?.ok ? D : null, sl = (G?.dias.find((x) => x.ymd === dia)?.sl ?? []).map((h) => ({ t: `${hL(h.m)}–${hL(h.m + 120)}`, taken: !h.free, m: h.m }));
  const enviar = async () => {
    if (!dia || m == null || ocupado) return;
    setOcupado(true); setError(null);
    const r = await cambiarFijaAccion(cita, dia, m).catch(() => RED);
    setOcupado(false);
    if (r.ok) return listo(es ? r.dicho.es : r.dicho.en);
    setError(es ? r.msg.es : r.msg.en); setM(null); void diasFijaAccion(cita).catch(() => RED).then(pon);
  };
  if (limpio) return <DiaFijaLimpio es={es} D={D} G={G} dia={dia} m={m} ocupado={ocupado} error={error} sl={sl} f={f} elegirDia={(id) => { setDia(id); setM(null); }} elegirHora={setM} enviar={() => void enviar()} cerrar={cerrar} />;
  return (
    <div data-pieza="plan-dia-fija">
      <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("Cambiar el día", "Change the day")}</div>
      <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{E2("En este plan no se salta la visita, porque la vas pagando cada mes: cámbiala de día, hasta 60 días después.", "On this plan a visit is not skipped, because you pay for it every month: change its day, up to 60 days later.")}{G ? ` ${E2(`Puede ser hasta el ${f(G.hasta, { day: "numeric", month: "long" })}.`, `It can be up to ${f(G.hasta, { day: "numeric", month: "long" })}.`)}` : ""}</p>
      {(error || (D && !D.ok)) && <div role="alert" className="mt-3 text-pretty rounded-2xl bg-danger/10 px-3.5 py-3 text-[12.5px] font-bold leading-[1.5] text-danger">{error ?? (D && !D.ok ? (es ? D.msg.es : D.msg.en) : "")}</div>}
      {!D && <div className="mt-4 h-24 animate-pulse rounded-[15px] bg-paper" />}
      {G && <div className="mt-4"><div className={K}>{dia ? f(dia, { month: "long", year: "numeric" }).toUpperCase() : E2("DÍA", "DAY")}</div>
        <div className="mt-[11px] grid min-w-0"><DateStrip days={G.dias.map((d) => ({ id: d.ymd, dow: f(d.ymd, { weekday: "short" }).replace(".", "").toUpperCase(), num: String(Number(d.ymd.slice(8))), off: !d.sl.some((h) => h.free) }))} selected={dia ?? ""} onSelect={(id: string) => { setDia(id); setM(null); }} /></div></div>}
      {G && (dia ? <div className="mt-4"><div className={K}>{E2("LLEGA ENTRE", "ARRIVES BETWEEN")}</div><div className="mt-[9px] grid"><TimeSlots slots={sl.map(({ t, taken }) => ({ t, taken }))} selected={sl.find((x) => x.m === m)?.t ?? ""} onSelect={(t: string) => { const x = sl.find((z) => z.t === t && !z.taken); if (x) setM(x.m); }} /></div></div>
        : <div className="mt-4 rounded-[15px] bg-paper px-[15px] py-3.5 text-[13px] font-bold leading-[1.45]">{E2("No quedan días libres en ese plazo. Escríbele al negocio.", "No open days left in that period. Message the business.")}</div>)}
      <div className="mt-5 flex flex-col gap-2">
        {G && dia && <div className="grid"><Button icon="calendar" disabled={m == null || ocupado} onClick={() => void enviar()}>{ocupado ? E2("Cambiando…", "Changing…") : E2("Cambiar a este día", "Move to this day")}</Button></div>}
        <div className="grid"><Button variant="secondary" onClick={cerrar}>{E2("Cerrar", "Close")}</Button></div>
      </div>
    </div>
  );
}
