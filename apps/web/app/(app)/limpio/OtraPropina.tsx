"use client";
/* «Otra propina»: la misma hoja en el pago de un pedido y en el de una venta con fecha. La lee el mismo lector del servidor (cajaDinero, LIM_NUM.propina); el monto que se cobra lo decide el servidor. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { CampoDineroLf } from "@tolatino/ui/limpio-formas";
import { useState } from "react";
import { cajaDinero, LIM_NUM } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function OtraPropina({ es, de, cierra, poner }: { es: boolean; de: string; cierra: () => void; poner: (v: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [v, setV] = useState(de), { type: _, ...c } = cajaDinero(E2, { k: E2("Monto de la propina", "Tip amount"), val: v, onChange: setV, cero: true, ...LIM_NUM.propina }), bien = !!v && !!c.leido?.ok;
  return <Hoja t={E2("Otra propina", "Another tip")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={!bien} onClick={() => { poner(v); cierra(); }}>{bien ? E2("Dejar esta propina", "Leave this tip") : E2("Escribe cuánto", "Enter an amount")}</button>}>
    <div data-propina-otra><CampoDineroLf {...c} max={8} ayuda={E2("Hasta $100. Con 0 no dejas propina.", "Up to $100. With 0 you leave no tip.")} /></div></Hoja>;
}
