"use client";
/* Comida, panel nuevo · Delivery: el envío según la distancia (tanda 2) y qué hace quien viene a recoger (tanda 1b), como en el dibujo. Lo que no vale lo dice el servidor
   (lib/tramos-envio.ts y acciones-pedidos › recogidaNota). */
import { useState, type FormEvent } from "react";
import { BotonLimpio, CampoLimpio, HojaAparte, InterruptorLimpio } from "@tolatino/ui/limpio";
import { TRAMOS_MAX, type Tramo } from "@/lib/tramos-envio";
import type { Ctx } from "../Panel";
import type { Res } from "../acciones";
import { envioTramos } from "../acciones-comida";
import { recogidaNota } from "../acciones-pedidos";

type Mal = { es: string; en: string };
const $ = (c: number) => `$${(c / 100).toFixed(2)}`;
// Lo que no es un número va como está (NaN): el servidor dice qué falta.
const num = (t: string) => (/^\s*\$?\s*(\d+(\.\d*)?|\.\d+)\s*$/.test(t) ? Number(t.replace(/[$\s]/g, "")) : NaN);

export function Tramos({ c, T, base }: { c: Ctx; T: Tramo[] | null; base: Tramo }) {
  const { E2, es } = c, [hoja, setHoja] = useState<{ i: number; a: string; b: string; c: string } | null>(null), [mal, setMal] = useState<Mal | null>(null);
  const L = T ?? [], on = !!L.length, millas = (z: number) => `${z} ${z === 1 ? E2("milla", "mile") : E2("millas", "miles")}`;
  // Lo que el servidor no acepta se dice dentro de la hoja, sin cerrarla.
  const guarda = (l: Tramo[], ok: string) => {
    let bien = false;
    void c.run(async () => { const r = await envioTramos(c.d.id, l); if (!r.ok) { setMal(r.mensaje); return { ok: true } as Res; } bien = true; setHoja(null); return r; }, () => (bien ? ok : undefined));
  };
  const abrir = (h: NonNullable<typeof hoja>) => { setMal(null); setHoja(h); };
  const cambia = (x: Partial<{ a: string; b: string; c: string }>) => { setMal(null); setHoja((h) => (h ? { ...h, ...x } : h)); };
  const envia = (e: FormEvent) => {
    e.preventDefault(); if (!hoja) return;
    const n = { mi: num(hoja.a), fee: Math.round(num(hoja.b) * 100), min: hoja.c.trim() ? Math.round(num(hoja.c) * 100) : 0 };
    guarda(hoja.i < 0 ? [...L, n] : L.map((z, i) => (i === hoja.i ? n : z)), E2("Guardado. Tu cliente ya ve el precio nuevo", "Saved. Your customer sees the new price"));
  };
  const titulo = !hoja ? "" : hoja.i < 0 ? E2("Nuevo tramo", "New range") : E2(`Tramo ${hoja.i + 1}`, `Range ${hoja.i + 1}`);
  return (<>
    <div className="lm-es"><span className="lm-tx"><b>{E2("Cobrar según la distancia", "Charge by distance")}</b><p>{E2("Hasta 5 tramos, en línea recta desde tu local.", "Up to 5 ranges, in a straight line from your restaurant.")}</p></span>
      <InterruptorLimpio on={on} label={E2("Cobrar según la distancia", "Charge by distance")} busy={c.pending}
        onTg={() => c.run(() => envioTramos(c.d.id, on ? null : [base]), on ? E2("Un solo precio para toda tu zona", "A single price for your whole area") : E2("Agrega otro tramo para cobrar distinto", "Add another range to charge differently"))} /></div>
    {on ? <>
      <div role="list">{L.map((z, i) => (
        <div key={i} role="listitem" className="lm-fi"><div className="lm-es"><span className="lm-tx">
          <b>{i ? E2(`De ${L[i - 1]!.mi} a ${millas(z.mi)}`, `${L[i - 1]!.mi} to ${millas(z.mi)}`) : E2(`Hasta ${millas(z.mi)}`, `Up to ${millas(z.mi)}`)}</b>
          <p>{z.fee ? E2(`${$(z.fee)} de delivery`, `${$(z.fee)} delivery`) : E2("Delivery gratis", "Free delivery")}, {z.min ? E2(`mínimo ${$(z.min)}`, `${$(z.min)} minimum`) : E2("sin mínimo", "no minimum")}</p></span>
          <BotonLimpio disabled={c.pending} onClick={() => abrir({ i, a: String(z.mi), b: (z.fee / 100).toFixed(2), c: (z.min / 100).toFixed(2) })}>{E2("Cambiar", "Change")}</BotonLimpio></div></div>))}</div>
      {L.length < TRAMOS_MAX ? <button type="button" className="lm-lk" onClick={() => abrir({ i: -1, a: "", b: "", c: (L[L.length - 1]!.min / 100).toFixed(2) })}>{E2("Agregar tramo", "Add a range")}</button>
        : <p className="lm-in">{E2("Ya tienes los 5 tramos.", "You have all 5 ranges.")}</p>}
    </> : null}
    {hoja ? (
      <HojaAparte l={titulo} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setHoja(null)}>
        <h1 className="lm-h1">{titulo}</h1>
        <form onSubmit={envia} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <CampoLimpio l={E2("¿Hasta cuántas millas?", "Up to how many miles?")} inputMode="decimal" placeholder="3" value={hoja.a} onChange={(e) => cambia({ a: e.target.value })} />
          <CampoLimpio l={E2("Lo que cobras por llevarlo", "Your delivery fee")} inputMode="decimal" placeholder="4.99" value={hoja.b} onChange={(e) => cambia({ b: e.target.value })} />
          <CampoLimpio l={E2("Pedido mínimo", "Minimum order")} inputMode="decimal" placeholder="15.00" value={hoja.c} onChange={(e) => cambia({ c: e.target.value })} />
          {hoja.i >= 0 && L.length > 1 ? <button type="button" className="lm-lk" data-rojo="" disabled={c.pending} onClick={() => guarda(L.filter((_, i) => i !== hoja.i), E2("Quitaste ese tramo", "Range removed"))}>{E2("Quitar este tramo", "Remove this range")}</button> : null}
          {mal ? <p className="lm-mal" role="alert">{es ? mal.es : mal.en}</p> : null}
          <BotonLimpio v="primary" grande disabled={c.pending} type="submit">{E2("Guardar", "Save")}</BotonLimpio>
        </form>
      </HojaAparte>) : null}
  </>);
}

export function Recogida({ c, guardada }: { c: Ctx; guardada: string }) {
  const { E2, es } = c, [t, setT] = useState<string | null>(null), [mal, setMal] = useState<Mal | null>(null), titulo = E2("Qué hace quien viene a recoger", "What people do at pickup");
  const envia = (e: FormEvent) => {
    e.preventDefault(); let bien = false;
    void c.run(async () => { const r = await recogidaNota(c.d.id, t ?? guardada); if (!r.ok) { setMal(r.mensaje); return { ok: true } as Res; } bien = true; return r; }, () => (bien ? E2("Guardado", "Saved") : undefined));
  };
  return (
    <form onSubmit={envia} noValidate style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <b className="lm-cp">{titulo}</b>
      <p className="lm-in">{E2("Sale en su pedido. Dile por dónde entrar o a quién preguntar.", "It shows on their order. Tell them which door to use or who to ask.")}</p>
      <div className="lm-campo"><input aria-label={titulo} maxLength={200} placeholder={E2("Entra por la puerta de la Wyoming y pregunta en la caja.", "Use the Wyoming St door and ask at the register.")} value={t ?? guardada} onChange={(e) => { setMal(null); setT(e.target.value); }} /></div>
      {mal ? <p className="lm-mal" role="alert">{es ? mal.es : mal.en}</p> : null}
      <BotonLimpio disabled={c.pending} type="submit">{E2("Guardar", "Save")}</BotonLimpio>
    </form>);
}
