"use client";
/* C-7c · «Ver otras reposterías»: una lista corta con la fila del menú de siempre (MenuItemRow); tocar una abre su página. */
import { volverAntes } from "@/lib/volver-atras";
import { dosIdiomas } from "@/lib/dos-idiomas";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { ComponentType, ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import type { reposterias } from "@/lib/medida";
import { Marco } from "../../venta/[enlace]/Marco";
import { Button, Encabezado } from "../piezas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { MenuItemRow } = UI as unknown as Record<"MenuItemRow", ComponentType<any>>;
const OtrasLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.OtrasLimpio));
export function Otras({ L, es, limpio, dib }: { L: Awaited<ReturnType<typeof reposterias>>; es: boolean; limpio?: boolean; dib?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), ir = (id: string) => router.push(`/n/${id}`);
  if (limpio) return <OtrasLimpio L={L} es={es} dib={dib} />;
  return <Marco es={es} pantalla="PASTEL-OTRAS" titulo={E2("Pasteles a la medida", "Custom cakes")} sub={E2(`${L.length} ${L.length === 1 ? "REPOSTERÍA" : "REPOSTERÍAS"}`, `${L.length} ${L.length === 1 ? "BAKERY" : "BAKERIES"}`)} volver={() => volverAntes(router, "/c/comida")} atras={E2("Volver", "Back")}
    izq={L.length ? <>{L.map((b) => <div key={b.id} className="grid min-w-0"><MenuItemRow lang={es ? "ES" : "EN"} card abre name={b.nombre} desc={E2(`${b.n} ${b.n === 1 ? "pastel" : "pasteles"} a la medida`, `${b.n} custom ${b.n === 1 ? "cake" : "cakes"}`)} price={E2(`Desde ${usd(b.desde)}`, `From ${usd(b.desde)}`)} qty={0} image={b.foto ?? undefined} onOpen={() => ir(b.id)} onPlus={() => ir(b.id)} /></div>)}</>
      : <Encabezado k={E2("AHORA NO", "NOT RIGHT NOW")} t={E2("No hay otra en tu ciudad", "There isn’t another one in your city")} s={E2("Puedes ver los demás negocios de comida.", "You can see the other food businesses.")} />}
    der={L.length ? null : <div className="grid"><Button variant="action" block onClick={() => router.push("/negocios")}>{E2("Ver negocios", "See businesses")}</Button></div>} />;
}
