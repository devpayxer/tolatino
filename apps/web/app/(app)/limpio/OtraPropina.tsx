"use client";
/* «Otra propina»: la misma hoja en el pago de un pedido y en el de una venta con fecha. La lee el mismo lector del servidor (cajaDinero, LIM_NUM.propina); el monto que se cobra lo decide el servidor. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { CampoDineroLf } from "@tolatino/ui/limpio-formas";
import { useState } from "react";
import { cajaDinero, leerDinero, LIM_NUM } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { PROPINA_DESPUES } from "@/lib/propina-comun";
import { plata } from "./dinero";
import "./propina.css";

/* La de después de entregar (tanda 1): de $1 a $100, y sin «Sin propina», porque no dejarla es no escogerla. */
export function OtraPropinaDespues({ es, de, cierra, poner, nota }: { es: boolean; de: string; cierra: () => void; poner: (v: string, centavos: number) => void; nota: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [v, setV] = useState(de), r = v.trim() ? leerDinero(v, LIM_NUM.propina) : null, c = r?.ok ? r.v : 0, bien = c >= PROPINA_DESPUES.min && c <= PROPINA_DESPUES.max;
  const mal = !r || bien || (r.ok && !c) ? null : !r.ok && !/^\d+(\.\d{0,2})?$/.test(v.trim()) ? (es ? r.msg.es : r.msg.en) : E2("La propina va de $1 a $100.", "Tips go from $1 to $100.");
  return <Hoja t={E2("Otra propina", "Other tip")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={!bien} onClick={() => { poner(v.trim(), c); cierra(); }}>{bien ? E2(`Poner ${plata(c)}`, `Add ${plata(c)}`) : E2("Escribe cuánto", "Enter an amount")}</button>}>
    <div data-propina-otra><CampoDineroLf k={E2("Cuánto", "How much")} val={v} onChange={setV} ph="5" leido={mal ? { ok: false, t: mal } : null} max={6} ayuda={nota} /></div></Hoja>;
}
/* nota: para quién es, dicho por la pantalla que la abre. */
export function OtraPropina({ es, de, cierra, poner, nota, recoger = false }: { recoger?: boolean /* al recoger, el botón dice «Poner», como su dibujo */; es: boolean; de: string; cierra: () => void; poner: (v: string) => void; nota?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [v, setV] = useState(de), c = cajaDinero(E2, { k: E2("Monto de la propina", "Tip amount"), val: v, onChange: setV, cero: true, ...LIM_NUM.propina }), l = c.leido, bien = !!v && !!l?.ok;
  const n = bien ? leerDinero(v, { ...LIM_NUM.propina, cero: true }) : null, cents = n?.ok ? n.v : 0; // lo que se lee («3,5» son $3.50), no el texto de la caja
  return <Hoja t={E2("Otra propina", "Another tip")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={!bien} onClick={() => { poner(v); cierra(); }}>{!bien ? E2("Escribe cuánto", "Enter an amount") : cents > 0 ? `${recoger ? E2("Poner ", "Add ") : E2("Dejar ", "Leave ")}${plata(cents)}` : E2("Sin propina", "No tip")}</button>}>
    <div data-propina-otra><CampoDineroLf k={c.k} val={v} onChange={c.onChange} leido={l} max={8} ayuda={`${nota ? `${nota} ` : ""}${E2("Con 0 no dejas propina.", "With 0 you leave no tip.")}`} /></div></Hoja>;
}
