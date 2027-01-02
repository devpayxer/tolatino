import "server-only";
import { qAcceso } from "./acceso-db";
import { uuidONulo } from "./llave-sql";
import { cuentaLinea } from "./linea-menu";
import { carritoDeOps, type OpGuardada } from "./linea-pedido";
import { menuPublico, type MenuPublico } from "./pedir";

/* C-7a (docs/diseno/plan/comida-parte-4.md, R1; 1502) · «Volver a pedir» en un toque: el carrito de un pedido suyo con el menú y los precios de HOY, y la lista de lo que cambió. No cobra ni envía nada:
   la pantalla lo pone en el carrito y lleva a pagar, donde el servidor calcula otra vez. Lo que tiene su propia pantalla (un encargo, un Fogón, una semana, una parada) manda allí.
   Comparado (regla 4): Uber Eats y DoorDash (repetir desde la lista; avisan de lo que ya no hay). */
type Bi = { es: string; en: string };
export type LineaCarrito = { id: string; q: number; ch: Record<string, number[]>; k: Record<string, string[]>; nt: string; lb?: number };
/* no_esta: ya no se vende · hoy_no: agotado o fuera de su hora · elige: hay que abrirlo y escoger otra vez · opcion: una opción que ya no está (se quitó) · quedan: hay menos · precio: cuesta otra cosa. */
export type Cambio = { item: string; nombre: Bi; que: "no_esta" | "hoy_no" | "elige" | "opcion" | "quedan" | "precio"; opcion?: Bi; antes?: number; ahora?: number; foto?: string | null };
export type Repetido = { va: "pagar" | "menu"; negocio: string; nombre: string; abierto: boolean; modo: "pickup" | "delivery"; otroModo: boolean; lineas: LineaCarrito[]; cambios: Cambio[]; subtotal: number }
  | { va: "encargo" | "fogon" | "semana" | "parada"; negocio: string; nombre: string };
type Linea = { id: string | null; name: Bi; q: number; unit: number; options: unknown; lb: number | null; nota: string | null };

export async function repetirPedido(userId: string, numero: string, lang: "es" | "en"): Promise<{ ok: true; r: Repetido } | { ok: false; msg: Bi; apagado?: true /* comida.repetir no está en su ciudad: la pantalla hace lo de siempre */ }> {
  const NO = { ok: false as const, msg: { es: "Ese pedido no se puede repetir.", en: "That order can’t be repeated." } };
  if (!uuidONulo(userId) || !/^\d{1,12}$/.test(numero)) return NO;
  const o = (await qAcceso<{ negocio: string; nombre: string; modo: "pickup" | "delivery"; clase: "encargo" | "fogon" | "semana" | "parada" | "apertura" | null; on: boolean; lineas: Linea[] }>({ usuario: userId },
    `select o.business_id as negocio, b.name as nombre, coalesce(o.mode, 'pickup') as modo, flag_en_ciudad('comida.repetir', o.city_id) as on, (select e.clase from operation_encargos e where e.operation_id = o.id) as clase,
            (select coalesce(json_agg(json_build_object('id', l.item_id::text, 'name', l.name, 'q', l.qty, 'unit', l.unit_price_cents, 'options', l.options, 'lb', l.lb::float, 'nota', l.instructions) order by l.id), '[]') from operation_lines l where l.operation_id = o.id) as lineas
       from operations o join businesses b on b.id = o.business_id where o.user_id = $1::uuid and o.number = $2 and o.kind = 'order'`, [userId, numero])).rows[0];
  if (!o) return NO;
  if (!o.on) return { ...NO, apagado: true };
  if (o.clase && o.clase !== "apertura") return { ok: true, r: { va: o.clase, negocio: o.negocio, nombre: o.nombre } };
  const m = await menuPublico(o.negocio, lang, userId);
  if (!m) return { ok: false, msg: { es: `${o.nombre} ya no toma pedidos en línea.`, en: `${o.nombre} no longer takes online orders.` } };
  const puede = m.estado.modes, modo = !puede.length || puede.includes(o.modo) ? o.modo : puede[0]!;
  const v = conElMenuDeHoy(m, o.lineas, modo);
  return { ok: true, r: { va: v.lineas.length ? "pagar" : "menu", negocio: o.negocio, nombre: o.nombre, abierto: m.estado.canOrd, modo, otroModo: modo !== o.modo, ...v } };
}

export function conElMenuDeHoy(m: Pick<MenuPublico, "items" | "grps">, L: readonly Linea[], modo: "pickup" | "delivery"): { lineas: LineaCarrito[]; cambios: Cambio[]; subtotal: number } {
  const lineas: LineaCarrito[] = [], cambios: Cambio[] = [], usado = new Map<string, number>();
  let subtotal = 0;
  for (const l of L) {
    const it = l.id ? m.items[l.id] : undefined, di = (c: Omit<Cambio, "item" | "nombre">) => void cambios.push({ item: l.id ?? "", nombre: l.name, foto: it?.img ?? null, ...c });
    if (!l.id || !it || it.nosell || it.sinCobro || (modo === "pickup" ? !it.pick : !it.dlv)) { di({ que: "no_esta" }); continue; }
    if (it.encargo) { di({ que: "elige" }); continue; } // hoy se hace por encargo: pide su fecha y lo que se personaliza
    if (it.ago || it.hrsOff) { di({ que: "hoy_no" }); continue; }
    const { ops, fuera } = opcionesDeHoy(m, l.options);
    const c = carritoDeOps(ops), lb = it.lb && l.lb ? l.lb : null;
    if (!!l.lb !== !!it.lb) { di({ que: "elige" }); continue; } // antes por libra y hoy por unidades, o al revés
    const cabe = Math.max(0, Math.min(it.left ?? 99, it.maxQ || 99) - (usado.get(l.id) ?? 0)), q = lb ? 1 : Math.min(l.q, cabe);
    if (q < 1 || (lb && Math.ceil(lb) > cabe)) { di({ que: "hoy_no" }); continue; }
    const r = cuentaLinea({ cents: it.cents, grp: it.grp, lb: it.lb }, m.grps, { ch: c.ch, k: c.k, q, lb });
    if (r.mal) { di({ que: "elige" }); continue; } // sin una obligatoria, o sus opciones ya son otras
    for (const f of fuera) di({ que: "opcion", opcion: f });
    if (!lb && q < l.q) di({ que: "quedan", antes: l.q, ahora: q });
    if (!fuera.length && r.unit !== l.unit) di({ que: "precio", antes: l.unit, ahora: r.unit });
    usado.set(l.id, (usado.get(l.id) ?? 0) + (lb ? Math.ceil(lb) : q));
    subtotal += r.total;
    lineas.push({ id: l.id, q, ...c, nt: l.nota ?? "", ...(lb ? { lb } : {}) });
  }
  return { lineas, cambios, subtotal };
}
/* Las opciones guardan el lugar que tenían: si el dueño las movió, se buscan por su nombre; la que ya no está o se agotó, fuera (y se dice). Lo de dentro de otra opción no se adivina: si cambió, se vuelve a elegir. */
function opcionesDeHoy(m: Pick<MenuPublico, "grps">, options: unknown): { ops: OpGuardada[]; fuera: Bi[] } {
  const ops: OpGuardada[] = [], fuera: Bi[] = [];
  for (const o of (Array.isArray(options) ? options : []) as OpGuardada[]) {
    const g = o?.gid == null ? undefined : m.grps[o.gid], ya = g?.o[o.ix];
    if (o.c && o.c !== o.gid) { ops.push(o); continue; }
    const ix = ya && ya.k === o.o?.es ? o.ix : (g?.o.findIndex((x) => x.k === o.o?.es) ?? -1);
    if (ix < 0 || g!.o[ix]!.off) fuera.push(o?.o ?? { es: "", en: "" }); else ops.push({ ...o, ix });
  }
  return { ops, fuera };
}
