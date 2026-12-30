import { usd } from "@/lib/dinero-comun";
/* 30 dic (LV) · En la app nueva los montos de una cuenta van siempre con sus centavos («$24.00»), para que la columna cuadre. Solo escribe: el número es el del servidor. */
export const conCentavos = (t: string): string => (/\d$/.test(t) && !/\.\d\d$/.test(t) ? `${t}.00` : t);
export const plata = (cents: number): string => conCentavos(usd(cents));
/* «Visa ·· 4242» se lee «Visa 4242» en el dibujo nuevo. */
export const sinPuntos = (t: string) => t.replaceAll(" ·· ", " ");
