"use client";
/* «Otra propina»: la misma hoja en el pago de un pedido y en el de una venta con fecha. La lee el mismo lector del servidor (cajaDinero, LIM_NUM.propina); el monto que se cobra lo decide el servidor. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { CampoLf } from "@tolatino/ui/limpio-formas";
import { useState } from "react";
import { cajaDinero, LIM_NUM } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import "./propina.css";

/* nota: para quién es, dicho por la pantalla que la abre. */
export function OtraPropina({ es, de, cierra, poner, nota }: { es: boolean; de: string; cierra: () => void; poner: (v: string) => void; nota?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [v, setV] = useState(de), c = cajaDinero(E2, { k: E2("Monto de la propina", "Tip amount"), val: v, onChange: setV, cero: true, ...LIM_NUM.propina }), l = c.leido, bien = !!v && !!l?.ok;
  return <Hoja t={E2("Otra propina", "Another tip")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={!bien} onClick={() => { poner(v); cierra(); }}>{!bien ? E2("Escribe cuánto", "Enter an amount") : Number(v) > 0 ? `${E2("Dejar ", "Leave ")}${l!.t}` : E2("Sin propina", "No tip")}</button>}>
    <div data-propina-otra><CampoLf oculta antes="$" autoFocus data-letra-propia="" data-foco="caja" l={c.k} inputMode="decimal" autoComplete="off" value={v} maxLength={8} placeholder="0" onChange={(e) => c.onChange(e.target.value)} error={l && !l.ok ? l.t : undefined} ayuda={`${nota ? `${nota} ` : ""}${E2("Con 0 no dejas propina.", "With 0 you leave no tip.")}`} /></div></Hoja>;
}
