"use client";
/* 24 dic (Va-1h, D2 y D3) · «Para tu estado y tu carro a cambio» en la hoja de un carro: un ESTIMADO aparte, rotulado así, que no toca el total en la puerta del anuncio. La cuenta es del
   servidor (lib/autos-para-ti.ts). Comparado (regla 4): Carvana y CarMax piden dónde lo registras y descuentan tu carro en la misma cuenta. Aquí además se dice la fecha y la fuente del
   impuesto, y si no se sabe el de un estado, se dice en vez de poner otro. */
import { useState } from "react";
import { CampoDinero } from "@tolatino/ui";
import type { RespParaTi } from "@/lib/autos-para-ti";
import { pctFino, type ParaTi as Cuenta } from "@/lib/autos-para-ti-comun";
import { usd } from "@/lib/autos-comun";
import { cajaDinero, leerDolares, numeroDe } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ESTADOS } from "@/lib/estados";
import { carroParaTi } from "./acciones-para-ti";
import { Caja } from "./Kit4i";

const campo = "box-border min-h-11 w-full rounded-[13px] border border-ink/[.12] bg-white px-[13px] py-[11px] text-[16px] font-medium";
export function notaParaTi(c: Cuenta, es: boolean) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const dia = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return [
    c.cambio > 0 && (c.baja ? E2("En este estado tu carro a cambio se resta antes del impuesto, si lo entregas en la misma compra.", "In this state your trade-in comes off before tax, if you hand it over in the same purchase.")
      : c.baja === false ? E2("En este estado tu carro a cambio no baja el impuesto.", "In this state your trade-in does not lower the tax.") : E2("No sabemos si en este estado tu carro a cambio baja el impuesto: aquí no lo baja.", "We do not know if your trade-in lowers the tax in this state: here it does not.")),
    c.cambio > 0 && E2("El valor de tu carro es el que pusiste; el dealer lo confirma por escrito al verlo.", "Your car’s value is the one you entered; the dealer confirms it in writing after seeing it."),
    c.placas == null && E2("Placas y título van aparte.", "Tags and title are separate."),
    c.tasaBp > 0 && (c.casa ? E2("Es el impuesto de donde está el dealer: si vives en otro condado o ciudad, puede ser otro.", "This is the tax where the dealer is: if you live in another county or city, it may differ.") : E2("Tu condado o tu ciudad pueden sumar impuesto.", "Your county or city may add tax.")),
    !c.casa && c.fuente && c.fecha && E2(`Impuesto del estado: ${c.fuente}, ${dia(c.fecha)}.`, `State tax: ${c.fuente}, ${dia(c.fecha)}.`),
    E2("Es un estimado: el precio del anuncio no cambia.", "This is an estimate: the listing’s price does not change."),
  ].filter(Boolean).join(" ");
}
export function ParaTi({ item, estado, trade, es }: { item: string; estado: string; trade: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nombre = (k: string) => (es ? ESTADOS[k]!.es : ESTADOS[k]!.en);
  const [st, setSt] = useState(estado), [val, setVal] = useState(""), [r, setR] = useState<RespParaTi | null>(null), [va, setVa] = useState(false);
  const cambia = (f: () => void) => { f(); setR(null); };
  const cambio = trade ? numeroDe(val, leerDolares, 0) : 0; // mal escrito = NaN: la caja lo dice y no se calcula
  const calcula = async () => { setVa(true); try { setR(await carroParaTi(item, st, cambio)); } catch { setR(null); } finally { setVa(false); } };
  const linea = (k: string, v: string, fuerte = false) => (
    <div key={k} className={`flex items-baseline justify-between gap-3 py-1.5 text-[13.5px] ${fuerte ? "border-t border-ink/[.1] font-extrabold" : "font-semibold text-ink/70"}`}><span className="min-w-0 text-pretty">{k}</span><span className="flex-none tabular-nums text-ink">{v}</span></div>);
  const pct = (c: Cuenta) => pctFino(c.tasaBp, es);
  const nota = (c: Cuenta) => notaParaTi(c, es);
  return (
    <Caja k={trade ? E2("PARA TU ESTADO Y TU CARRO A CAMBIO", "FOR YOUR STATE AND YOUR TRADE-IN") : E2("PARA TU ESTADO", "FOR YOUR STATE")} label="Carro · para ti">
      <div className="mt-1.5 text-pretty text-[13px] font-medium leading-[1.5] text-ink/70">{E2("El total del anuncio es con el impuesto del dealer. Calcula el tuyo.", "The listing’s total uses the dealer’s tax. Work out yours.")}</div>
      <label className="mt-3 flex flex-col gap-1.5"><span className="text-[12.5px] font-bold">{E2("Dónde lo registras", "Where you register it")}</span>
        <select value={st} onChange={(e) => cambia(() => setSt(e.target.value))} className={campo}>{Object.keys(ESTADOS).sort((a, b) => nombre(a).localeCompare(nombre(b), es ? "es" : "en")).map((k) => <option key={k} value={k}>{nombre(k)}</option>)}</select></label>
      {trade && <div className="mt-2.5"><CampoDinero {...cajaDinero(E2, { k: E2("Cuánto vale tu carro, en dólares (opcional)", "What your car is worth, in dollars (optional)"), val, cero: true, enteros: true, ph: "0", onChange: (v) => cambia(() => setVal(v)) })} /></div>}
      <button type="button" disabled={va || Number.isNaN(cambio)} onClick={calcula} className="mt-3 min-h-11 w-full rounded-full border border-ink/[.14] bg-white px-4 text-[14px] font-extrabold disabled:opacity-50">{E2("Calcular", "Calculate")}</button>
      <div aria-live="polite">
        {r?.ok && <div className="mt-3">
          {linea(E2("Precio", "Price"), usd(r.c.precio))}
          {linea(E2(`Impuesto ${pct(r.c)}`, `Tax ${pct(r.c)}`), usd(r.c.impuesto))}
          {r.c.placas != null && linea(E2("Placas y título", "Tags and title"), usd(r.c.placas))}
          {linea(E2("Cargo del dealer", "Dealer fee"), usd(r.c.cargo))}
          {r.c.cambio > 0 && linea(E2("Tu carro a cambio", "Your trade-in"), `−${usd(r.c.cambio)}`)}
          {linea(E2("Total estimado para ti", "Estimated total for you"), usd(r.c.total), true)}
          <div className="mt-1.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{nota(r.c)}</div>
        </div>}
        {r && !r.ok && <div className="mt-3 text-pretty text-[13px] font-semibold leading-[1.5] text-ink/70">{r.por === "estado" ? E2("Todavía no tenemos el impuesto de ese estado. Pídele al dealer la cuenta por escrito.", "We do not have that state’s tax yet. Ask the dealer for the numbers in writing.")
          : r.por === "valor" ? E2("Ese valor pasa del precio de este carro. Pídele al dealer la cuenta por escrito.", "That value is above this car’s price. Ask the dealer for the numbers in writing.") : E2("Ese carro ya no está. Recarga la página.", "That car is gone. Reload the page.")}</div>}
      </div>
    </Caja>
  );
}
