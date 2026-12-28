/* 28 dic (LU) · Panel nuevo: en una fila o un detalle va primero el nombre del cliente y el número queda en la línea gris. Con el panel de siempre no cambia nada. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { Ctx } from "./Panel";

type Lim = Pick<Ctx, "lim">;
type Cabeza = Extract<Bloque, { type: "head" }>;
const gris = (s: string | undefined, quien: string, numero: string) => [...String(s ?? "").split(" · ").filter((p) => p && p !== quien && p !== `#${numero}`), numero.startsWith("#") ? numero : `#${numero}`].join(" · ");
export const cabezaDe = (c: Lim, quien: string, numero: string, h: Cabeza): Cabeza => (c.lim && quien ? { ...h, eye: h.eye?.replace(` · ${quien.toUpperCase()}`, ""), t: quien, s: gris(h.s, quien, numero) } : h);
export const filaDe = (c: Lim, quien: string, numero: string, f: Fila): Fila => (c.lim && quien ? { ...f, t: quien, s: gris(f.s, quien, numero) } : f);
