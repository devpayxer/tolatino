/* 30 dic (MF) · El icono ilustrado de una categoría en la app nueva del cliente. Componente de SERVIDOR (sin "use client"): pide los datos con import() y manda solo el icono pintado. */
import { createElement, useId, type ReactNode } from "react";
import type { ICONOS_CLIENTE as Datos, PiezaCliente } from "./iconos-cliente-datos";

export type IconoClienteId = keyof typeof Datos;
/* La categoría de la base → su icono en el dibujo. */
export const ICONO_DE_CATEGORIA: Readonly<Record<string, IconoClienteId>> = {
  "NEG-FOOD": "k-menu", "NEG-BELL": "k-corte", "NEG-HOGAR": "hogar", "NEG-AUTO": "llave", "NEG-SALUD": "doctores", "NEG-MERC": "mercado", "NEG-FIESTA": "fiestas", "NEG-NOCHE": "noche", "NEG-TIENDA": "k-pagina",
  "NEG-TRANS": "transporte", "NEG-PRO": "prof", "NEG-EDU": "cursos", "NEG-NINOS": "ninos", "NEG-DEPORTE": "deporte", "NEG-FE": "iglesias", "NEG-INMUEBLE": "casas", "NEG-DEALER": "autos",
};
const pinta = (L: readonly PiezaCliente[], u: string): ReactNode => L.map(([tag, a, dentro], i) => {
  const { style, id, ...r } = a, st = style as Record<string, string> | undefined;
  return createElement(tag, { key: i, ...r, ...(id ? { id: `${u}${id as string}` } : {}), ...(st ? { style: st.clipPath ? { ...st, clipPath: st.clipPath.replace("#", `#${u}`) } : st } : {}) }, dentro ? pinta(dentro, u) : undefined);
});
const Lienzo = ({ L, n, pre }: { L: readonly PiezaCliente[]; n: number; pre: string }) => {
  const u = `${pre}${useId().replace(/\W/g, "")}-`;
  return <svg viewBox="0 0 192 192" width={n} height={n} aria-hidden="true" focusable="false">{pinta(L, u)}</svg>;
};
export async function IconoCliente({ k, n = 56 }: { k: IconoClienteId; n?: number }) {
  const { ICONOS_CLIENTE } = await import("./iconos-cliente-datos");
  return <Lienzo L={ICONOS_CLIENTE[k]} n={n} pre="lci" />;
}
