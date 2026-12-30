/* 30 dic (MG) · Una ilustración del dibujo aprobado (pedidos, citas y cuenta). Componente de SERVIDOR (sin "use client"), como IconoCliente.tsx: pide los datos con import() y manda solo
   el dibujo pintado. Una pantalla de cliente la recibe ya hecha, como un nodo. */
import { createElement, useId, type ReactNode } from "react";
import type { DIBUJOS_CLIENTE as Datos } from "./dibujos-datos";
import type { PiezaCliente } from "./iconos-cliente-datos";

export type DibujoClienteId = keyof typeof Datos;
const pinta = (L: readonly PiezaCliente[], u: string): ReactNode => L.map(([tag, a, dentro], i) => {
  const { style, id, ...r } = a, st = style as Record<string, string> | undefined;
  return createElement(tag, { key: i, ...r, ...(id ? { id: `${u}${id as string}` } : {}), ...(st ? { style: st.clipPath ? { ...st, clipPath: st.clipPath.replace("#", `#${u}`) } : st } : {}) }, dentro ? pinta(dentro, u) : undefined);
});
const Lienzo = ({ v, t, L, n }: { v: string; t: string; L: readonly PiezaCliente[]; n: number }) => {
  const u = `ldi${useId().replace(/\W/g, "")}-`;
  const [, , w = 1, h = 1] = v.split(" ").map(Number); // n es el alto; el ancho sale de su lienzo
  return <svg viewBox={v} width={Math.round((n * w) / h)} height={n} aria-hidden="true" focusable="false" strokeLinecap="round" strokeLinejoin="round" strokeWidth={t}>{pinta(L, u)}</svg>;
};
export async function DibujoCliente({ k, n = 236 }: { k: DibujoClienteId; n?: number }) {
  const { DIBUJOS_CLIENTE } = await import("./dibujos-datos"), d = DIBUJOS_CLIENTE[k];
  return <Lienzo v={d.v} t={d.t} L={d.L} n={n} />;
}
