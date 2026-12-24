"use client";
/* P-3 · Negocios 360° › Vende de un mercado de agricultores: sus puestos y lo que trae cada uno, para ocultar o volver a mostrar con motivo.
   De los apartados solo cuántos, nunca de quién (lib/puestos.ts puestosAdmin). */
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PuestoAdmin } from "@/lib/puestos";
import { puestoOcultar, puestoProductoOcultar } from "./acciones-negocios";
import type { Confirmar } from "./Colas";
import { useLangAdmin } from "./idioma-admin";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { AdminList, AdminNote } = UI as unknown as Record<"AdminList" | "AdminNote", ComponentType<any>>;

export function N360Puestos({ negocio, puestos, puede, confirmar }: { negocio: string; puestos: PuestoAdmin[]; puede: boolean;
  confirmar: (x: Confirmar) => void }) {
  const es = useLangAdmin() === "es";
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const PL = [E2("Producto que no corresponde a un mercado", "Item that does not belong at a market"), E2("Precios o fotos engañosos", "Misleading prices or photos"), E2("Venta que la ley no permite en la app", "A sale the law does not allow in the app"), E2("Lo pidió el mercado", "The market asked for it")];
  const acciones = (nombre: string, oculto: boolean, f: (ocultar: boolean, m: string) => ReturnType<typeof puestoOcultar>) => (puede ? [oculto
    ? { label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => confirmar({ titulo: E2(`¿Por qué vuelve «${nombre}»?`, `Why is “${nombre}” coming back?`), nota: "interna", hacer: (m) => f(false, m) }) }
    : { label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => confirmar({ titulo: E2(`Ocultar «${nombre}»`, `Hide “${nombre}”`), sub: E2("Deja de salir en la página. Quien lo lleva ve el motivo.", "It stops showing on the page. Whoever runs it sees the reason."), peligro: true, plantillas: PL, nota: "persona", hacer: (m) => f(true, m) }) }] : undefined);
  if (!puestos.length) return <AdminNote tone="info" icon="store">{E2("Este mercado todavía no tiene puestos.", "This market has no stalls yet.")}</AdminNote>;
  return (
    <>
      <AdminList label={E2(`PUESTOS · ${puestos.length}`, `STALLS · ${puestos.length}`)} rows={puestos.map((p) => ({
        icon: "store", title: p.lugar ? `${p.nombre} · ${p.lugar}` : p.nombre,
        sub: `${p.conVendedor ? E2("Con vendedor", "Has a vendor") : E2("Lo lleva el mercado", "Run by the market")} · ${p.apartados30} ${E2("apartados en 30 días", "reservations in 30 days")}${p.quitado ? E2(" · Quitado", " · Removed") : ""}${p.oculto != null ? E2(` · Oculto: ${p.oculto}`, ` · Hidden: ${p.oculto}`) : ""}`,
        tag: p.oculto != null ? E2("OCULTO", "HIDDEN") : undefined, tone: "danger", actions: p.quitado ? undefined : acciones(p.nombre, p.oculto != null, (o, m) => puestoOcultar(negocio, p.id, o, m)) }))} />
      {puestos.filter((p) => p.productos.length).map((p) => (
        <AdminList key={p.id} label={E2(`PRODUCTOS DE ${p.nombre.toUpperCase()} · ${p.productos.length}`, `ITEMS AT ${p.nombre.toUpperCase()} · ${p.productos.length}`)} rows={p.productos.map((i) => {
          const n = es ? i.nombre.es : i.nombre.en;
          return { icon: "bag", title: n, sub: `${usd(i.cents)}${i.oculto != null ? E2(` · Oculto: ${i.oculto}`, ` · Hidden: ${i.oculto}`) : ""}`, tag: i.oculto != null ? E2("OCULTO", "HIDDEN") : undefined, tone: "danger", actions: acciones(n, i.oculto != null, (o, m) => puestoProductoOcultar(negocio, i.id, o, m)) };
        })} />))}
    </>
  );
}
