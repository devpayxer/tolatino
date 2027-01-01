"use client";
/* C-7c · El pastel ya no se puede pedir (lo quitaron, o el negocio no está tomando pedidos): se dice y se vuelve. */
import { volverA } from "@/lib/volver-atras";
import { dosIdiomas } from "@/lib/dos-idiomas";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Marco } from "../../venta/[enlace]/Marco";
import { Button, Encabezado, tx } from "../piezas";

const NoSeOfreceLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.NoSeOfreceLimpio));

export function NoSeOfrece({ msg, es, limpio, dib }: { msg: { es: string; en: string }; es: boolean; limpio?: boolean; dib?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), volver = () => volverA(router, "/negocios");
  if (limpio) return <NoSeOfreceLimpio es={es} msg={msg} dib={dib} volver={volver} />;
  return <Marco es={es} pantalla="PASTEL-NO" titulo={E2("Pastel a la medida", "Custom cake")} sub="TO'LATINO" volver={volver} atras={E2("Negocios", "Businesses")}
    izq={<Encabezado k={E2("AHORA NO", "NOT RIGHT NOW")} t={E2("Este pastel no se puede pedir", "This cake can’t be ordered")} s={tx(msg, es)} />} der={<div className="grid"><Button variant="action" block onClick={volver}>{E2("Ver negocios", "See businesses")}</Button></div>} />;
}
