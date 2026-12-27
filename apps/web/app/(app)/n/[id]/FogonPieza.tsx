"use client";
/* F-3 (dibujo fogon-ficha) · La pieza de la ficha: la venta con fecha abierta, encima del menú. La ficha no cambia en nada más. */
import * as UI from "@tolatino/ui";
import { fotoFondo } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaBoton } from "@/lib/encargos-comun";
import type { FogonFicha } from "@/lib/fogon-cliente";

type N = "Button" | "Tag";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Tag } = UI as unknown as Record<N, ComponentType<any>>;

export function FogonPieza({ f, es }: { f: FogonFicha; es: boolean }) {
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
    <div data-fogon-pieza className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">
      <div aria-hidden className="h-[150px] bg-photo-bg lg:h-full lg:min-h-[190px]" style={f.foto ? { background: `center/cover ${fotoFondo(f.foto, 480)}` } : undefined} />
      <div className="p-4">
        <Tag tone="action">{E2("FOGÓN PRENDIDO", "FOGÓN IS ON")}</Tag>
        <div className="mt-2.5 font-display text-[22px] font-extrabold leading-[1.1] tracking-[-0.035em]">{es ? f.titulo.es : f.titulo.en || f.titulo.es}</div>
        <div className="mt-1.5 text-[13px] font-medium leading-[1.5] text-ink/70" suppressHydrationWarning>{frase}</div>
        <div className="mt-3.5 flex items-center justify-between gap-3">
          {f.quedan > 0 ? <span className="font-mono text-[11px] font-bold tracking-[0.08em] text-ink/70">{E2(`${f.quedan === 1 ? "QUEDA" : "QUEDAN"} ${f.quedan}`, `${f.quedan} LEFT`)}</span> : <Tag tone="ink">{E2("AGOTADO", "SOLD OUT")}</Tag>}
          <Button size="md" onClick={() => router.push(`/venta/${f.enlace}`)}>{E2("Ver y pedir", "See and order")}</Button>
        </div>
      </div>
    </div>);
}
