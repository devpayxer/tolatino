/* FI-1a (D5; docs/diseno/plan/fiestas-fi1a.md, P1) · Cancelar una fiesta: qué pasa con el depósito. UNA sola cuenta, sin «server-only»: el servidor decide con ella
   (lib/fiestas-reservas.ts › fiestaCliente) y la pantalla enseña lo mismo. Los días que rigen los da la base (fiesta_plazo, 0901: la política del negocio con la regla de cada
   estado que toca) y se copian en details.terms al pedir: después no los cambia nadie. */
type Bi = { es: string; en: string };
export type Politica = "flexible" | "normal" | "firme";
export const POLITICAS: readonly Politica[] = ["flexible", "normal", "firme"];
export const esPolitica = (x: unknown): x is Politica => POLITICAS.includes(x as Politica);
export const POLITICA_L: Record<Politica, Bi> = { flexible: { es: "Flexible", en: "Flexible" }, normal: { es: "Normal", en: "Standard" }, firme: { es: "Firme", en: "Firm" } };

/* Lo que rige hoy en un lugar: la elegida, los días que valen y, si la regla del estado los acorta, los que tenía. */
export type Plazo = { politica: Politica; dias: number; diasElegida: number; limitada: boolean };

/* Los términos guardados con la solicitud. v1 (antes de la 0901): solo los días, sin rato para arrepentirse. */
export type Terminos = { v?: number; cancel?: number; pol?: string; arrH?: number; arrD?: number };
export const diasDe = (t: Terminos | null | undefined): number => (Number.isFinite(Number(t?.cancel)) && t?.cancel != null ? Number(t.cancel) : 30);

/* solicitud: nadie la confirmó · a_tiempo: con los días de la política · arrepentirse: dentro del rato desde que confirmaron · tarde: el depósito se queda con el negocio ·
   empezo: ya es la hora, no se cancela (lo que toca es «No ha llegado»). Los minutos y los días los cuenta la base. */
export type RazonCx = "solicitud" | "a_tiempo" | "arrepentirse" | "tarde" | "empezo";
export function razonCancelar(o: { status: string; pasada: boolean; diasFaltan: number; minConfirmada: number | null; terms: Terminos | null | undefined }): RazonCx {
  if (o.status !== "confirmed") return "solicitud";
  if (o.pasada) return "empezo";
  if (o.diasFaltan >= diasDe(o.terms)) return "a_tiempo";
  const h = Number(o.terms?.arrH ?? 0), d = Number(o.terms?.arrD ?? 0);
  return (o.terms?.v ?? 1) >= 2 && h > 0 && o.minConfirmada != null && o.minConfirmada < h * 60 && o.diasFaltan > d ? "arrepentirse" : "tarde";
}
export const pierdeDeposito = (r: RazonCx): boolean => r === "tarde";
