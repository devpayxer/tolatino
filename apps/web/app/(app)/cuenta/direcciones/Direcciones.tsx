"use client";
/* USR-DIRECCIONES (diseño Mi cuenta · addrsV): la lista con la predeterminada, «Usar por defecto» y Agregar. */
import { conRed, esFallo } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Direccion } from "@/lib/direcciones";
import { dirPredeterminada } from "../acciones";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { Editor } from "./[id]/Editor";
import { useLimpio } from "../limpio/Interruptor";

export const LB = (es: unknown) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { casa: [E2("Casa", "Home"), "home"], trabajo: [E2("Trabajo", "Work"), "brief"], otra: [E2("Otra", "Other"), "pin"] } as const; };
// 9m · Todo EE. UU.: el lugar y el estado de la dirección (del Censo) cuando no es de una de nuestras ciudades.
export const lineaDir = (a: Pick<Direccion, "street" | "apt" | "zip" | "ciudad"> & Partial<Pick<Direccion, "lugar" | "estado">>, comoSeEscribe = false) => ((s: string) => (comoSeEscribe ? s : s.toUpperCase()))(
  `${a.street}${a.apt ? `, ${a.apt}` : ""} · ${a.ciudad ? `${a.ciudad.nombre} ` : a.lugar ? `${a.lugar}, ${a.estado ?? ""} ` : ""}${a.zip}`);

export function Direcciones({ es, yo, dirs, zona, volver, centro = null }: { centro?: [number, number] | null; es: boolean; yo: Yo; dirs: Direccion[]; zona: { name: string; zips: string[]; ciudadDe: Record<string, string> } | null; volver: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi(), [, start] = useTransition();
  const limpio = useLimpio(), [ed, setEd] = useState<Direccion | "nueva" | null>(null);
  const v = volver ? `?volver=${encodeURIComponent(volver)}` : "";
  const nueva = () => router.push(`/cuenta/direcciones/nueva${v}`);
  const blocks: Bloque[] = [
    dirs.length ? { type: "rows", rows: dirs.map((a) => {
      const L = LB(es)[a.label] ?? LB(es).otra;
      return {
        key: a.id, ic: L[1], al: "flex-start" as const, t: L[0], tag: a.isDefault ? [E2("PREDETERMINADA", "DEFAULT"), "action"] as [string, string] : null,
        s: lineaDir(a, limpio), x: [a.instructions ? `${E2("Para el repartidor: ", "For the driver: ")}${a.instructions}` : "", !a.ubicada ? E2("No la encontramos en el mapa: sirve para recoger; para delivery, revisa la calle y el número.", "We couldn't find it on the map: fine for pickup; for delivery, check the street and number.") : !a.ciudad ? E2("Fuera de la zona de entrega: puedes recoger, pero no te llevan el pedido.", "Outside the delivery area: you can pick up, but they won't deliver there.") : "", a.pin ? E2("Pin puesto por ti en la puerta.", "Pin placed by you at the door.") : ""].filter(Boolean).join(" · "),
        chev: !limpio, on: () => router.push(`/cuenta/direcciones/${a.id}${v}`),
        acts: a.isDefault ? (limpio ? [[E2("Editar", "Edit"), "secondary", () => router.push(`/cuenta/direcciones/${a.id}${v}`)]] as [string, string, () => void][] : undefined) : [...(limpio ? [[E2("Editar", "Edit"), "secondary", () => router.push(`/cuenta/direcciones/${a.id}${v}`)] as [string, string, () => void]] : []), [E2("Usar por defecto", "Make default"), "secondary", () => start(async () => { const r = await conRed(() => dirPredeterminada(a.id)); if (r.ok) { if (volver) { router.push(volver); return; } ui.toast(E2("Ahora es tu dirección predeterminada.", "Now your default address.")); refrescar(router); } else ui.toast(esFallo(r) ? E2(r.msg.es, r.msg.en) : E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); })]],
      };
    }) } : { type: "empty", ic: "home", t: E2("Sin direcciones", "No addresses"), s: E2("Guarda tu casa o tu trabajo y pide sin escribirla cada vez.", "Save home or work and order without typing it each time.") },
    { type: "acts", btns: [[E2("Agregar dirección", "Add address"), "primary", "plus", nueva]], cols: "minmax(0,260px)" },
  ];
  if (limpio) {
    const usar = (a: Direccion) => start(async () => { const r = await conRed(() => dirPredeterminada(a.id)); if (r.ok) { if (volver) { router.push(volver); return; } ui.toast(E2("Ahora va primero al pedir", "Now it goes first when you order")); refrescar(router); } else ui.toast(esFallo(r) ? E2(r.msg.es, r.msg.en) : E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); });
    return (<>
      <Marco es={es} code="USR-DIRECCIONES" back={volver ?? "/cuenta"} t={E2("Direcciones", "Addresses")} s="" yo={yo} ui={ui} act={{ ic: "plus", l: E2("Agregar", "Add"), aria: E2("Agregar dirección", "Add address"), on: () => (volver ? nueva() : setEd("nueva")) }} blocks={[
        dirs.length ? { type: "rows", rows: dirs.map((a) => ({ key: a.id, ic: (LB(es)[a.label] ?? LB(es).otra)[1], t: (LB(es)[a.label] ?? LB(es).otra)[0], tag: a.isDefault ? [E2("La primera al pedir", "First when ordering"), "action"] as [string, string] : null,
          lin: [`${a.street}${a.apt ? `, ${a.apt}` : ""}, ${a.zip}`, a.instructions, !a.ubicada ? E2("No sale en el mapa: revisa la calle y el número", "Not on the map: check the street and number") : !a.ciudad ? E2("Fuera de la zona de entrega: puedes recoger", "Outside the delivery area: you can pick up") : null],
          acts: [[E2("Editar", "Edit"), "secondary", () => (volver ? router.push(`/cuenta/direcciones/${a.id}${v}`) : setEd(a))], ...(a.isDefault ? [] : [[E2("Usar primero", "Use first"), "secondary", () => usar(a)]])] as [string, string, () => void][] })) }
          : { type: "empty", ic: "home", t: E2("Sin direcciones", "No addresses"), s: E2("Guarda tu casa o tu trabajo y pide sin escribirla cada vez.", "Save home or work and order without typing it each time.") }]} />
      {ed ? <Editor es={es} yo={yo} cur={ed === "nueva" ? null : ed} primera={!dirs.length} zona={zona} volver={null} centro={centro} uiDe={ui} hoja={() => setEd(null)} /> : null}
    </>);
  }
  return (
    <Marco es={es} code="USR-DIRECCIONES" back={volver ?? "/cuenta"} t={E2("Direcciones", "Addresses")} s={`${dirs.length}${E2(" GUARDADAS · PARA TUS PEDIDOS", " SAVED · FOR YOUR ORDERS")}`}
      act={{ ic: "plus", l: E2("Agregar", "Add"), on: nueva }} blocks={blocks} yo={yo} ui={ui}
      rcards={zona ? [{ label: "Direcciones · zona", k: E2("ZONA DE ENTREGA", "DELIVERY AREA"), t: `${zona.name} · ${zona.zips.join(" · ")}`, s: E2("Si guardas una dirección fuera de la zona, puedes recoger, pero no te llevan el pedido.", "If you save an address outside the area you can pick up, but they will not deliver there.") }] : []} />
  );
}
