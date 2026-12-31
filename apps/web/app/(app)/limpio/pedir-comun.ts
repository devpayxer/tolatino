/* 31 dic · Pedir un precio (cliente.limpio): lo que comparten las pantallas que arman los datos. Sin estilos ni React. */
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

export type YaAbierta = { numero: string; svc: { es: string; en: string } } | null;
export type ClasePd = { k: "a3" | "pz" | "gom" | "tras" | "flota"; dib: ReactNode; ir: string };
/* Un teléfono dentro de lo que se cuenta: se dice en la pantalla; el servidor lo vuelve a revisar. */
export const TEL_NOTA = /\d{3}\D?\d{3}\D?\d{4}/;
export const lleno = (es: boolean, tope: number): string => (tope === 1 ? dosIdiomas(es, "Ya escogiste uno", "You already chose one") : tope === 2 ? dosIdiomas(es, "Ya escogiste dos", "You already chose two") : dosIdiomas(es, "Ya escogiste tres", "You already chose three"));
/* Uno, dos o tres, con letras. */
export const enLetras = (es: boolean, n: number): string => (n === 1 ? dosIdiomas(es, "uno", "one") : n === 2 ? dosIdiomas(es, "dos", "two") : n === 3 ? dosIdiomas(es, "tres", "three") : String(n));
