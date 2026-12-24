/* BO (11 dic) · La cuenta del cargo de servicio al cliente y del pedido pequeño, en centavos enteros (redondeo a la mitad hacia arriba). Es LA MISMA que
   la base (0415 › margen_cargos): el servidor congela con ella al pedir y la base la vuelve a comprobar al insertar (operations_cargos_antes); la pantalla
   la usa solo para MOSTRAR lo que el servidor va a cobrar con la regla que el servidor le dio. Sin «server-only»: función pura. Guardián cargoServicioDelServidor.
   - Solo con tarjeta: en efectivo o pagando en el local, 0 y 0 (no hay Stripe ni nada que cobrarle a nadie).
   - base = subtotal menos el descuento del negocio (cupón): lo que el cliente paga por la comida, la misma base de la comisión.
   - servicio = mín(máx(redondeo(base × %), mínimo), máximo); pequeño = monto si base < umbral. */
import { enPunto } from "./dinero-comun";
export type ReglaCargos = { regla: string | null; bp: number; min: number; max: number; bajo: number; pequeno: number };
export type Cargos = { servicio: number; pequeno: number };

export function cargosDe(r: Pick<ReglaCargos, "bp" | "min" | "max" | "bajo" | "pequeno">, base: number, tarjeta: boolean): Cargos {
  if (!tarjeta || !(base > 0)) return { servicio: 0, pequeno: 0 };
  const b = Math.round(base);
  const servicio = Math.min(r.max, Math.max(r.min, Math.floor((b * r.bp + 5000) / 10000)));
  return { servicio, pequeno: b < r.bajo ? r.pequeno : 0 };
}

/* B1 · ¿La regla que la pantalla dice haber mostrado es la que rige? Con tarjeta es OBLIGATORIA: tiene que venir y ser exactamente la vigente (su id o
   null = la de fábrica). Ausente (undefined: pantalla vieja en caché u otro cliente), de otro tipo, o distinta → no se cobra. Nunca «si viene, compara». */
export function reglaVistaVale(vista: unknown, rige: string | null): boolean {
  if (vista !== null && typeof vista !== "string") return false;
  return vista === rige;
}

/* 9dd-10 · ¿El precio que la pantalla dice haber mostrado es el que el servidor va a cobrar? El envío, la propina y el total, en centavos enteros, tienen
   que venir y ser exactamente los del servidor (un precio del menú, el envío o la propina que cambiaron entre la pantalla y el envío). Ausente, de otro
   tipo o distinto → no se envía ni se retiene nada («el precio cambió», con el nuevo). Nunca «si viene, compara»: nunca se cobra un monto que no vio. */
export type PrecioVisto = { envio: number; propina: number; total: number };
export function precioVistoVale(visto: unknown, cobra: PrecioVisto): boolean {
  if (!visto || typeof visto !== "object") return false;
  const v = visto as Record<string, unknown>;
  for (const k of ["envio", "propina", "total"] as const) if (!Number.isSafeInteger(v[k]) || v[k] !== cobra[k]) return false;
  return true;
}

/* Lo que se escribe como porcentaje o dinero (dos decimales como mucho) en centésimas enteras: «8» → 800, «8.5» → 850, «0» → 0, «$4.99» → 499.
   Estricto: nunca quita un signo ni letras: «-5», «5.001», «1e3», «5 %», «» → null. El tope lo pone quien llama. */
export function centesimasDeTexto(t: unknown, o: { dinero?: boolean } = {}): number | null {
  if (typeof t !== "string" && typeof t !== "number") return null;
  // 23 dic (ADM-10) · Primero la regla única (dinero-comun): «8,5» → 8.5; lo que se lee de dos maneras no pasa.
  const x = enPunto(t, { dinero: o.dinero, decimales: o.dinero ? 2 : 3 }) ?? ""; // en un porcentaje «5,555» no son miles: se pregunta
  const m = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(x);
  if (!m) return null;
  const c = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return Number.isSafeInteger(c) ? c : null;
}
