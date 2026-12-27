"use client";
/* C-7c · El pastel ya no se puede pedir (lo quitaron, o el negocio no está tomando pedidos): se dice y se vuelve. */
import { useRouter } from "next/navigation";
import { Marco } from "../../venta/[enlace]/Marco";
import { Button, e2, Encabezado, tx, type E2 } from "../piezas";

export function NoSeOfrece({ msg, es }: { msg: { es: string; en: string }; es: boolean }) {
  const E: E2 = e2(es), router = useRouter(), volver = () => router.push("/negocios");
  return <Marco es={es} pantalla="PASTEL-NO" titulo={E("Pastel a la medida", "Custom cake")} sub="TO'LATINO" volver={volver} atras={E("Negocios", "Businesses")}
    izq={<Encabezado k={E("AHORA NO", "NOT RIGHT NOW")} t={E("Este pastel no se puede pedir", "This cake can’t be ordered")} s={tx(msg, es)} />} der={<div className="grid"><Button variant="action" block onClick={volver}>{E("Ver negocios", "See businesses")}</Button></div>} />;
}
