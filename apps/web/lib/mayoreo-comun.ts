/* P-3 (plan docs/diseno/plan/productos-p3.md) · Mayoreo: las cuentas que comparten la pantalla y el servidor. Puro (sin base ni cookies): la pantalla las usa para
   MOSTRAR; el servidor (lib/mayoreo.ts) las corre otra vez con lo que lee de la base y decide. Todo en centavos enteros. Guardián mayoreoPrecioDeLaBase. */
import { impuestoDeLinea } from "./dinero-comun";
type Bi = { es: string; en: string };
export type Escalon = { n: number; c: number }; // desde n cajas, c centavos cada una
export const ESCALONES_MAX = 4, CAJAS_MAX = 99;
export const EMPAQUES = ["caja", "saco", "bulto", "cubeta", "paleta"] as const;
export type Empaque = (typeof EMPAQUES)[number];
const EMP: Record<Empaque, [Bi, Bi]> = {
  caja: [{ es: "caja", en: "case" }, { es: "cajas", en: "cases" }], saco: [{ es: "saco", en: "sack" }, { es: "sacos", en: "sacks" }],
  bulto: [{ es: "bulto", en: "bundle" }, { es: "bultos", en: "bundles" }], cubeta: [{ es: "cubeta", en: "bucket" }, { es: "cubetas", en: "buckets" }],
  paleta: [{ es: "paleta", en: "pallet" }, { es: "paletas", en: "pallets" }],
};
export const empaqueTexto = (e: string, n: number): Bi => (EMP[e as Empaque] ?? EMP.caja)[n === 1 ? 0 : 1];

/* El precio de UNA caja para esas cajas del producto (sumando sus líneas): el del escalón más alto que alcanza. Con una oferta en vivo rige el menor de los dos;
   nunca se suman. Más cajas nunca suben el precio (la base cierra los escalones; aquí se toma además el menor). */
export function precioCaja(lista: number, escalones: Escalon[], cajas: number, oferta: number | null = null): { cents: number; escalon: number | null; oferta: boolean } {
  let cents = lista, escalon: number | null = null;
  for (const e of escalones) if (cajas >= e.n && e.c < cents) { cents = e.c; escalon = e.n; }
  return oferta != null && oferta < cents ? { cents: oferta, escalon: null, oferta: true } : { cents, escalon, oferta: false };
}
/* «Con 2 cajas más, cada una baja a $16»: el próximo escalón que de verdad baja lo que paga hoy. */
export function proximoEscalon(lista: number, escalones: Escalon[], cajas: number, oferta: number | null = null): { faltan: number; cents: number } | null {
  const hoy = precioCaja(lista, escalones, cajas, oferta).cents, e = escalones.find((x) => x.n > cajas && x.c < hoy);
  return e ? { faltan: e.n - cajas, cents: e.c } : null;
}
/* Lo que sale cada unidad: se calcula, nunca se escribe (centavos, redondeado). */
export const porUnidad = (cents: number, trae: number): number => (trae > 0 ? Math.round(cents / trae) : cents);
/* Porción C · El impuesto de una línea ya aceptada (su tasa está guardada): la cuenta entera de siempre. Sin tasa no es 0: es un error. */
export const impuestoSeguro = (total: number, pct: number | null): number => { const x = impuestoDeLinea(total, pct); if (x === null) throw new Error("mayoreo: una línea sin tasa llegó a la cuenta"); return x; };
export const comisionMayor = (subtotal: number, bp: number): number => Math.max(0, Math.floor((Math.round(subtotal) * bp + 5000) / 10000));
/* Los minutos que el reloj de la ciudad se adelanta entre ahora y el mediodía de ese día (el cambio de hora de primavera); 0 los demás días. */
export function cambioDeHora(tz: string, ahora: Date, fecha: string): number {
  const off = (d: Date) => { const m = /GMT([+-])(\d{2}):(\d{2})/.exec(new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(d).find((x) => x.type === "timeZoneName")?.value ?? ""); return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0; };
  return Math.max(0, off(new Date(`${fecha}T17:00:00Z`)) - off(ahora));
}
/* Lo que falta para el mínimo del pedido (en dinero, sin impuesto ni envío); 0 = ya llegó. */
export const faltaMinimo = (subtotal: number, minimo: number): number => Math.max(0, minimo - subtotal);

export type LineaCuenta = { q: number; unit: number; tax: number | null /* sin tasa: la línea no se vende */ };
export function sumar(L: LineaCuenta[]): { sub: number; tax: number } {
  return L.reduce((a, l) => ({ sub: a.sub + l.unit * l.q, tax: a.tax + impuestoSeguro(l.unit * l.q, l.tax) }), { sub: 0, tax: 0 });
}
/* Lo que vuelve por n cajas que faltaron en una línea de q: las cajas y SU impuesto (lo que se cobró menos lo que se habría cobrado sin ellas). */
export const devolucionDeFalta = (l: LineaCuenta, falta: number): number =>
  l.unit * falta + impuestoSeguro(l.unit * l.q, l.tax) - impuestoSeguro(l.unit * (l.q - falta), l.tax);

/* Los escalones que escribe el mayorista: hasta 4, cada uno con más cajas y menos precio que el anterior, el primero por encima del mínimo y más barato que la
   caja. La base lo vuelve a exigir (item_mayoreo_escalones, item_mayoreo_antes). */
export function leerEscalones(precio: number, minimo: number, x: unknown): { ok: true; escalones: Escalon[] } | { ok: false; msg: Bi } {
  const mal = (es: string, en: string) => ({ ok: false as const, msg: { es, en } }), out: Escalon[] = [];
  if (!Array.isArray(x)) return mal("Revisa los precios por cantidad.", "Check the quantity prices.");
  if (x.length > ESCALONES_MAX) return mal(`Pon hasta ${ESCALONES_MAX} precios por cantidad.`, `Set up to ${ESCALONES_MAX} quantity prices.`);
  for (const e of x as Partial<Escalon>[]) {
    const n = Number(e?.n), c = Number(e?.c), a = out.at(-1);
    if (!Number.isInteger(n) || n < 2 || n > CAJAS_MAX || !Number.isInteger(c) || c < 1) return mal(`Cada precio por cantidad va de 2 a ${CAJAS_MAX} cajas y cuesta más de $0.`, `Each quantity price goes from 2 to ${CAJAS_MAX} cases and costs more than $0.`);
    if (n <= (a?.n ?? minimo)) return mal("Cada precio por cantidad pide más cajas que el anterior y que el mínimo.", "Each quantity price needs more cases than the one before and the minimum.");
    if (c >= (a?.c ?? precio)) return mal("Con más cajas, el precio de cada una tiene que bajar.", "With more cases, the price of each one has to go down.");
    out.push({ n, c });
  }
  return { ok: true, escalones: out };
}

/* Los datos del negocio de quien compra. */
export type Comprador = { nombre: string; giro: string | null; telefono: string | null; calle: string; ciudad: string; estado: string; zip: string };
export type FormaLocal = "efectivo" | "tarjeta";
export type EstadoMayoreo = "espera" | "menos" | "aceptado" | "armando" | "listo" | "camino" | "entregado" | "cancelado" | "rechazado" | "vencido";
export function estadoMayoreo(status: string, stage: string | null, detalle: string | null): EstadoMayoreo {
  if (status === "pending") return detalle === "menos" ? "menos" : "espera";
  if (status === "confirmed") return stage === "on_the_way" ? "camino" : stage === "ready" ? "listo" : stage === "preparing" ? "armando" : "aceptado";
  return status === "done" ? "entregado" : status === "declined" ? "rechazado" : status === "expired" ? "vencido" : "cancelado";
}
export const MOTIVOS_CANCELAR: Record<string, Bi> = {
  sin_existencias: { es: "no hay existencias", en: "out of stock" }, cerrado: { es: "el negocio no abre ese día", en: "the business is closed that day" },
  no_llegamos: { es: "no puede llevarlo a esa dirección", en: "it cannot deliver to that address" }, otro: { es: "el negocio no puede cumplirlo", en: "the business cannot fulfill it" },
};

/* Lo que se escribe en «Vender por caja»: un objeto de límites por campo, el mismo en la caja y en el servidor (el precio, en dólares). */
export const TRAE_CAJA = { min: 0.01, max: 99999 }, DESDE_CAJAS = { min: 2, max: 99 }, PRECIO_CAJA = { min: 0.01, max: 100000 };
