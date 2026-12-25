/* CA-7a, porción P (decisión CZ) · La regla única del total de un servicio, para todos los motores de reserva. Sin acceso a la base: la usan el servidor,
   la ficha, el Booking y el panel.
   · Un servicio sale o se reserva a $0 solo si el negocio lo dice: lo marcó «Gratis» (items.is_free) o su propio precio ya era $0 y nada lo bajó.
   · Ningún cálculo recorta un total a $0: si una opción resta tanto como el precio o más, ese total no vale (null) y no se muestra ni se reserva.
   Lo que sí se recorta a 0 en otras partes no pasa por aquí: lo que queda de una devolución, un cupón o un crédito sobre un total ya válido.
   Comparado (regla 4): Thumbtack y Angi (el profesional declara el presupuesto gratis) y Eventbrite (la entrada «Free» es un tipo, no un precio en 0). */
import { usd } from "./dinero-comun";
export function totalSinRecorte(base: number, cambios: readonly number[] = []): number | null {
  if (!Number.isFinite(base) || base < 0 || !cambios.every((p) => Number.isFinite(p))) return null;
  const t = cambios.reduce((a, p) => a + p, base);
  if (t > 0) return t;
  return t === 0 && base === 0 && cambios.every((p) => p >= 0) ? 0 : null;
}

type Bi = { es: string; en: string };
type Grupo = { t?: Bi; o: readonly { n: Bi; p: number }[] };
/* La peor combinación que puede elegir un cliente: el precio más barato (tamaño, silla o precio del servicio) con la opción más barata de cada grupo.
   null = se puede guardar. Si no, el mensaje que dice qué corregir. */
export function peorCombinacion(bases: readonly number[], opts: readonly Grupo[] | null | undefined): { es: string; en: string } | null {
  const minimas = (Array.isArray(opts) ? opts : []).flatMap((g) => { const o = [...(g?.o ?? [])].sort((a, b) => a.p - b.p)[0]; return o ? [o] : []; });
  const L = bases.length ? bases : [0];
  if (L.every((b) => totalSinRecorte(b, minimas.map((o) => o.p)) !== null)) return null;
  const restan = minimas.filter((o) => o.p < 0), es = restan.map((o) => `«${o.n.es}»`).join(" y "), en = restan.map((o) => `“${o.n.en || o.n.es}”`).join(" and ");
  return { es: `Con ${es || "esas opciones"} el servicio queda en $0 o menos. Sube el precio o baja lo que ${restan.length > 1 ? "restan esas opciones" : "resta esa opción"}.`,
    en: `With ${en || "those options"} the service comes to $0 or less. Raise the price or lower what ${restan.length > 1 ? "those options take off" : "that option takes off"}.` };
}

/* Lo que un servicio «Gratis» no puede llevar: nada que cobre. Mira lo que mandó el panel (opciones, extras y los datos de la forma de cobrar), antes de limpiarlo. */
const COBRA_K = ["child", "gov", "dep", "alt", "sur"] as const;
export function gratisCobra(a: unknown, opts?: unknown, porPersona?: readonly unknown[]): boolean {
  const x = (a && typeof a === "object" ? a : {}) as Record<string, unknown>, n = (v: unknown) => Number(v) || 0;
  return COBRA_K.some((k) => n(x[k]) !== 0) || x.hr === true || (Array.isArray(x.sz) && x.sz.some((v) => n(v) !== 0))
    || (Array.isArray(x.x) && x.x.some((z) => n((z as { p?: unknown })?.p) !== 0))
    || (Array.isArray(opts) && opts.some((g) => Array.isArray((g as { o?: unknown })?.o) && (g as { o: { p?: unknown }[] }).o.some((o) => n(o?.p) !== 0)))
    || (porPersona ?? []).some((v) => v !== -1 && n(v) > 0);
}
export const GRATIS_NO_COBRA: Bi = { es: "Un servicio gratis no lleva opciones, extras, depósito ni precios por persona. Quítalos o ponle precio.", en: "A free service can’t have priced options, extras, a deposit or per-person prices. Remove them or set a price." };
/* Los datos de la forma de cobrar que en un servicio gratis no significan nada (se descuenta, según ingresos, plan de pagos, primera clase gratis). */
export function sinCobros<T extends object>(a: T | null | undefined): T {
  const x = { ...(a ?? {}) } as Record<string, unknown>;
  for (const k of ["cred", "free", "esc", "plan_n", "g1", "hr", "sz", "mes", "cov", ...COBRA_K]) delete x[k];
  return x as T;
}

/* Lo que el cliente vio y lo que se le cobra (0536): la pantalla manda `vistoGratis` y cada motor lo compara con el servicio que acaba de leer. Si ya no es gratis, la reserva no
   entra con el precio nuevo sin que lo vea. Sin el campo (una app anterior) no se compara nada. Un $0 sin la marca también se le muestra como «Gratis»; lo que se cotiza, no. */
type VeGratis = { gratis?: boolean; cents: number; k?: string | null };
export const esGratis = (s: VeGratis): boolean => s.gratis === true || (s.cents === 0 && s.k !== "cotiza");
export const PRECIO_CAMBIO: Bi = { es: "El precio de este servicio cambió. Revísalo antes de reservar.", en: "The price of this service changed. Check it before booking." };
export const precioCambio = (visto: unknown, s: VeGratis): Bi | null => (visto === true && !esGratis(s) ? PRECIO_CAMBIO : null);
/* 24 dic (familia de S-62) · Lo que la pantalla enseñó al enviar (`visto`) contra lo que el servidor acaba de contar: si el precio o el depósito subieron, o con depósito la cancelación gratis
   se acortó, la reserva no se crea: se dice lo nuevo, la pantalla se refresca y la persona decide. Si bajaron, se aplica lo más bajo sin preguntar. El total ya trae opciones, extras y el
   precio de la persona. Sin `visto` (una página abierta de antes) no se compara. Guardián precioVistoAlReservar. */
export type Visto = { total: number; dep?: number; cxh?: number };
export function subioLoVisto(v: unknown, ahora: { total: number; dep?: number; cxh?: number; pct?: boolean }): Bi | null {
  const x = v as Visto | null | undefined, n = (z: unknown): z is number => typeof z === "number" && Number.isInteger(z) && z >= 0;
  if (!x || !n(x.total)) return null;
  const dep = ahora.dep ?? 0, v1 = (c: number) => (ahora.pct ? `${c / 100}%` : usd(c)), es: string[] = [], en: string[] = [];
  if (ahora.total > x.total) { es.push(`el precio ahora es ${v1(ahora.total)}${x.total ? ` (viste ${v1(x.total)})` : ""}`); en.push(`the price is now ${v1(ahora.total)}${x.total ? ` (you saw ${v1(x.total)})` : ""}`); }
  if (n(x.dep) && dep > x.dep) { es.push(`el depósito ahora es ${usd(dep)}${x.dep ? ` (viste ${usd(x.dep)})` : ""}`); en.push(`the deposit is now ${usd(dep)}${x.dep ? ` (you saw ${usd(x.dep)})` : ""}`); }
  if (dep > 0 && n(x.cxh) && ahora.cxh != null && ahora.cxh > x.cxh) { es.push(`cancelar gratis ahora es hasta ${ahora.cxh} h antes (viste ${x.cxh} h)`); en.push(`free cancellation is now up to ${ahora.cxh} h before (you saw ${x.cxh} h)`); }
  return es.length ? { es: `Algo cambió mientras reservabas: ${es.join("; ")}. No se reservó ni se cobró nada. Si estás de acuerdo, envíala otra vez.`, en: `Something changed while you were booking: ${en.join("; ")}. Nothing was booked or charged. If you agree, send it again.` } : null;
}

/* Decisión DG (0536) · El depósito de una visita: UNA cuenta para lo que ve el cliente (ficha y Booking) y lo que retiene el servidor (lib/visitas.ts).
   El tope de un estado es un dato (deposit_rules), nunca un número escrito aquí. topesDe junta las reglas de los estados que tocan (el del negocio y el de la casa):
   · la categoría no tiene regla en ningún estado → [] = sin tope, como siempre;
   · en alguno de los estados que tocan falta la regla o está apagada, o no se sabe el del negocio → "cero" = no se retiene nada (nunca «sin tope»);
   · el del negocio tiene regla y no se sabe el de la casa (su código postal no existe) → "zip": se corrige la dirección antes de reservar (faltaZip);
   · si no, todas las que tocan, y manda la más estricta. */
export type ReglaDeposito = { scope: string; over: number; num: number; den: number; on: boolean };
export type Topes = "cero" | "zip" | { over: number; num: number; den: number }[];
export function topesDe(reglas: readonly ReglaDeposito[], negocio: string | null | undefined, casa?: { estado: string | null | undefined } | null): Topes {
  if (!reglas.length) return [];
  const estados = casa?.estado ? [negocio, casa.estado] : [negocio];
  const L = [...new Set(estados)].map((e) => reglas.find((r) => r.on && !!e && r.scope === e));
  if (L.some((r) => !r)) return "cero";
  return casa && !casa.estado ? "zip" : L.map((r) => ({ over: r!.over, num: r!.num, den: r!.den }));
}
/* 24 dic (Autos) · En qué formas de cobrar se puede pedir depósito: la pantalla de Citas ofrece estas y el servidor guarda estas. Una que no está aquí se rechaza: si se tirara en silencio, la lista
   quedaría vacía, y vacía quiere decir «en todos». Fuera, las que nunca lo llevan (depositoDe): grúa, emergencia y plan. */
export const CON_DEPOSITO: Record<"auto" | "hogar", readonly string[]> = { auto: ["fijo", "desde", "cotiza", "diag", "goma", "insp", "lav"], hogar: ["visita", "fijo", "hora", "area", "pres"] };
type PolDeposito = { dep: number; kinds: string[]; min: number | null; big: number | null; bigOver: number | null };
/* Solo si el negocio pide; por forma de cobrar (vacío = todas); un monto más alto desde el precio de «trabajo grande»; nunca en «sin cita» ni grúa, ni más
   que el precio (salvo «desde» y lo que se cotiza, que no tienen el final; la visita de un presupuesto sí lo tiene: `visita`, conVisitaCot), ni más que el tope de cada estado que toca. */
export function depositoDe(pol: PolDeposito, s: { k: string; a: { walk?: boolean } | null; gratis?: boolean; visita?: number }, precio: number, topes: Topes): number {
  if (s.gratis) return 0; // CZ · «Gratis» no retiene nada
  if (topes === "cero" || topes === "zip") return 0;
  if (!pol.dep || s.a?.walk || s.k === "grua" || s.k === "emer" || s.k === "plan") return 0;
  if (pol.kinds?.length && !pol.kinds.includes(s.k)) return 0;
  if (pol.min && precio < pol.min) return 0;
  const amt = Math.min(pol.big && pol.bigOver && precio >= pol.bigOver ? pol.big : pol.dep, s.visita ?? Infinity);
  const dep = precio > 0 && !["desde", "cotiza", "pres"].includes(s.k) ? Math.min(amt, precio) : amt;
  return topes.reduce((d, r) => (precio > r.over ? Math.min(d, Math.floor((precio * r.num) / r.den)) : d), dep);
}
/* El depósito depende del estado de la casa y su código postal no es de ninguno: no se reserva a $0, se pide corregirlo. Solo si habría depósito. */
export const REVISA_ZIP: Bi = { es: "Revisa el código postal de tu dirección.", en: "Check the ZIP code of your address." };
export const faltaZip = (pol: PolDeposito, s: Parameters<typeof depositoDe>[1], precio: number, topes: Topes): boolean => topes === "zip" && depositoDe(pol, s, precio, []) > 0;
