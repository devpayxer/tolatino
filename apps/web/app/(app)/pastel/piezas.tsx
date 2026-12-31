"use client";
/* C-7c · Piezas que comparten las pantallas del pastel a la medida del cliente. Marcado de los dibujos aprobados (diseno-fogon/ClientePastel.tsx). */
import type { ReactNode } from "react";
import { NOMBRES, type Clave } from "@/lib/dieta";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo, diaTexto, franjaTexto, horaPared } from "@/lib/encargos-comun";
import type { MedidaVista } from "@/lib/medida";
import { urlFotoPrivada } from "../n/[id]/encargo";
import { caja, Foto, Icon, K, tx } from "../venta/[enlace]/piezas";

export { Button, caja, Chip, Foto, Icon, K, tx } from "../venta/[enlace]/piezas";
export type Textos = (a: string, b: string) => string;
export const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/* «sábado 16 de enero, 12:00 PM» de una hora de pared «AAAA-MM-DD HH:MM». Con entrega, su franja. */
export const largo = (pared: string, es: boolean, entrega = false) => `${tx(diaLargo(pared.slice(0, 10)), es)}, ${entrega ? franjaTexto(pared.slice(11)) : horaPared(pared.slice(11))}`;
export const corto = (pared: string, es: boolean, entrega = false) => `${tx(diaTexto(pared.slice(0, 10)), es)}, ${entrega ? franjaTexto(pared.slice(11)) : horaPared(pared.slice(11))}`;
export const sub = (v: { fecha: string }, E: Textos, es: boolean) => `${E("PARA EL", "FOR")} ${tx(diaTexto(v.fecha), es)}`.toUpperCase();

export const Dato = ({ a, b }: { a: string; b: string }) => (
  <div className="flex items-baseline justify-between gap-4 border-t border-ink/[.07] py-2.5 first:border-t-0"><span className="flex-none text-[12.5px] font-medium text-ink/60">{a}</span><span className="min-w-0 break-words text-right text-[13px] font-bold">{b}</span></div>);
export const Miniatura = ({ src, quitar, onQuitar, onVer, ver }: { src: string; quitar?: string; onQuitar?: () => void; onVer?: () => void; ver?: string }) => (
  <span className="relative flex-none">{onVer ? <button type="button" aria-label={ver} onClick={onVer} className="block"><Foto src={src} w={240} className="size-[76px] rounded-[14px]" /></button> : <Foto src={src} w={240} className="size-[76px] rounded-[14px]" />}
    {quitar ? <button type="button" aria-label={quitar} onClick={onQuitar} className="absolute -right-1.5 -top-1.5 grid size-7 place-items-center rounded-full bg-ink after:absolute after:-inset-2 after:content-['']"><Icon name="close" size={13} color="var(--tl-white)" /></button> : null}</span>);
export const alergiaTexto = (v: { alergenos: string[]; alergiaNota: string | null }, es: boolean) => [...v.alergenos.map((k) => { const n = NOMBRES[k as Clave]?.n; return n ? tx(n, es) : ""; }), v.alergiaNota ?? ""].filter(Boolean).join(", ");
export const detalles = (v: MedidaVista, E: Textos, es: boolean): [string, string][] => ([
  [E("Para", "For"), mayus(corto(v.para, es, v.modo === "delivery"))], v.modo === "delivery" ? [E("Lo recibes", "You get it"), E("A domicilio", "Delivered")] : null, [E("Porciones", "Servings"), String(v.porciones)],
  v.sabor ? [E("Sabor", "Flavor"), tx(v.sabor, es)] : null, v.relleno ? [E("Relleno", "Filling"), tx(v.relleno, es)] : null, alergiaTexto(v, es) ? [E("Alergias", "Allergies"), alergiaTexto(v, es)] : null,
] as ([string, string] | null)[]).filter((x): x is [string, string] => !!x);

export const Encabezado = ({ k, t, s, children }: { k: string; t: string; s: string; children?: ReactNode }) => (
  <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6"><div className={K}>{k}</div><h2 className="m-0 mt-[7px] text-balance font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[32px]">{t}</h2><div className="mt-[7px] text-pretty text-[13.5px] font-medium leading-[1.5] text-ink/65">{s}</div>{children}</div>);
export const Dice = ({ quien, children }: { quien: string; children: ReactNode }) => (
  <div className="mt-4 rounded-[14px] bg-ink/5 px-4 py-3"><div className="text-[12.5px] font-bold">{quien}</div><p className="m-0 mt-1 break-words text-[13.5px] font-medium leading-[1.5]">{children}</p></div>);
export const LoPedido = ({ v, es }: { v: MedidaVista; es: boolean }) => { const E = (a: string, b: string) => dosIdiomas(es, a, b); return (
  <div className={caja}>
    <div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{E("Lo que pediste", "What you asked for")}</div>
    {v.idea ? <div className="mt-3 flex items-start gap-3">{v.fotoIds[0] ? <Miniatura src={urlFotoPrivada(v.fotoIds[0])} /> : null}<p className="m-0 min-w-0 break-words text-[13px] font-medium leading-[1.5] text-ink/75">{v.idea}</p></div> : null}
    {v.fotoIds.length > 1 ? <div className="mt-2.5 flex gap-3">{v.fotoIds.slice(1).map((f) => <Miniatura key={f} src={urlFotoPrivada(f)} />)}</div> : null}
    <div className={v.idea ? "mt-2.5 border-t border-ink/[.07]" : "mt-1"}>{detalles(v, E, es).map(([a, b]) => <Dato key={a} a={a} b={b} />)}</div>
  </div>); };
/* Con una alergia marcada, antes de aprobar: el texto que ya usa AlergiaPedido.tsx al pagar. */
export const AvisoAlergia = ({ v, es }: { v: MedidaVista; es: boolean }) => { const E = (a: string, b: string) => dosIdiomas(es, a, b), a = alergiaTexto(v, es); return !a ? null : (
  <div data-pastel-alergia className="flex items-start gap-[11px] rounded-2xl bg-pro/[.16] px-4 py-3.5"><span className="grid flex-none pt-px"><Icon name="info" size={17} color="var(--tl-pro-ink)" /></span>
    <div className="min-w-0"><div className="break-words text-[13.5px] font-bold">{E(`Marcaste una alergia: ${a.toLowerCase()}`, `You marked an allergy: ${a.toLowerCase()}`)}</div><p className="m-0 mt-1 text-[12.5px] font-medium leading-[1.5] text-ink/75">{E("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")}</p></div></div>); };
