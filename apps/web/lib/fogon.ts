import "server-only";
import type { PoolClient } from "pg";
import { cuentaLinea } from "./linea-menu";
import { FOTO_ITEM } from "./foto-se-ve";
import { CONTROL_OK } from "./visible-publico";
import { ponerAcceso } from "./acceso-db";
import { comision, registrarRetencion, soltarSuelta, SUELTA_ESPERA_MIN, tarjetaDe, tarjetaRechazada } from "./cobros";
import { db, tx } from "./db";
import { nadaSalio } from "./deposito-comun";
import { impuestoDeGrupo, leerDinero, LIM_NUM, usd } from "./dinero-comun";
import { FRANJA_MIN } from "./encargos-comun";
import { guardarEncargo } from "./encargos";
import { guardia } from "./guardia-retencion";
import { cargosDe, precioVistoVale, reglaVistaVale, type Cargos, type PrecioVisto } from "./margenes-calculo";
import { reglaCargos } from "./margenes";
import { notaLinea } from "./nota-linea";
import { pasarela } from "./pagos/pasarela";
import { textoParteFuera } from "./partes-vivas";
import { base, dirEntrega, sinEntregaEncargo, topeFree, type Base, type DirEntrega, type DropPref } from "./pedir";
import { envioPara } from "./tramos-envio";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { topePersona } from "./tope-persona";

/* F-2 (KZ, LB, LG; plan docs/diseno/plan/fogon-f2.md) · El Fogón, ventas con fecha: apartar, pagar y vencer. Comparado con Hotplate (abre a la hora, la cantidad se aparta en el carrito, los topes
   se suman) y Eventbrite (una sola compra que cobra y emite). El patrón es el de los boletos (lib/boletos.ts), sobre el pedido con fecha (lib/encargos.ts):
   - La cantidad la mueve solo la base (1400 › fogon_mover), siempre en el mismo orden, y la base no deja pasar de lo que hay. Abrir y cerrar lo decide su reloj.
   - Se autoriza, se guarda el pedido y se captura. El cobro se queda en la plataforma (transfer_group fog-<venta>) hasta entregar. Lo que quede a medias lo terminan los barridos de siempre
     (encargos-ciclo › terminarAceptar), por el camino de la plataforma (cobros › cobrarOperacion).
   - El pedido nace aceptado, con la clase 'fogon'. Cancelar y devolver son los de un pedido con fecha; lo que se cancela vuelve a la venta una vez (disparador de la 1400).
   Guardián: fogonSinSobreventa. */
type Bi = { es: string; en: string };
type Q = PoolClient | ReturnType<typeof db>;
export type NoFogon = { ok: false; msg: Bi; vencido?: true; agotado?: true; menu?: true; hora?: true; tarjeta?: true; cargos?: true; precio?: PrecioVisto; producto?: string; quedan?: number; verificar?: unknown };
const no = (es: string, en: string, x: Omit<NoFogon, "ok" | "msg"> = {}): NoFogon => ({ ok: false, msg: { es, en }, ...x });
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, ENLACE = /^[0-9a-f]{18}$/;
const MAX_POR_LINEA = 99;

/* ── ¿Puede vender? ── La ciudad, el negocio (visible, con sus partes vivas), el permiso de una cocina en casa, los pedidos encendidos y la tarjeta lista. Se mira al publicar, al apartar y otra vez al pagar. */
const VENDE = { fogon: { flag: "comida.fogon", no: no("Este negocio no está tomando pedidos de esta venta ahora.", "This business is not taking orders for this sale right now.") },
  medida: { flag: "comida.pastel_medida", no: no("Este negocio no está tomando pedidos de pasteles ahora.", "This business is not taking cake orders right now.") },
  semana: { flag: "comida.semana", no: no("Este negocio no está ofreciendo comida por semana ahora.", "This business is not offering weekly meals right now.") } } as const; // 1431 · el pastel a la medida mira lo mismo, con su interruptor y su pausa
export async function puedeVender(c: Q, negocio: string, que: keyof typeof VENDE = "fogon", sinTope = false /* M15 · pedir un precio no cuenta para el tope del plan gratis; pagarlo, sí */): Promise<{ ok: true; b: Base; cuenta: string } | NoFogon> {
  const NO = VENDE[que].no;
  const b = await base(c, negocio);
  if (!b || b.cat !== "NEG-FOOD" || !b.mods.includes("menu") || b.off.menu || !b.mods.includes("pedidos") || b.off.pedidos) return NO;
  const p = (await c.query<{ ciudad: boolean; vivo: boolean; permiso: boolean }>(
    `select flag_en_ciudad($2, b.city_id) and b.modules_off->$3::text is null as ciudad, negocio_recibe(b.id) as vivo, not (b.works_from_home and b.id = any (cocinas_de_casa()) and not permiso_vigente(b.id, 'licencia_alimentos_casa')) as permiso
       from businesses b where b.id = $1`, [negocio, VENDE[que].flag, que])).rows[0];
  if (!p?.ciudad || !p.vivo || !p.permiso) return NO;
  const t = await topeFree(c, b.id, b.mes);
  if (!sinTope && b.plan !== "pro" && t.usados >= t.cap) return no("Este negocio no toma más pedidos en línea este mes.", "This business takes no more online orders this month.");
  const T = await tarjetaDe(b.id);
  if (!T.on || !T.cuenta) return no("Este negocio no está cobrando con tarjeta ahora.", "This business is not taking cards right now.");
  return { ok: true, b, cuenta: T.cuenta };
}

/* ── La venta ── */
export type EstadoVenta = "borrador" | "programada" | "abierta" | "cerrada" | "cancelada";
export type VentaFila = { id: string; biz: string; city: string; tz: string; enlace: string; titulo: Bi; nota: Bi; foto: string | null; estado: EstadoVenta; abre: string; cierra: string; privada: boolean; antesHora: boolean; antesMenu: boolean; antesQuedan: boolean;
  relojMin: number; topePersona: number | null; recoge: boolean; lleva: boolean };
/* «Abierta» y «cerrada» las dice el reloj de la base, nunca la pantalla. */
export async function ventaDe(c: Q, x: { id: string } | { enlace: string }): Promise<VentaFila | null> {
  if ("id" in x ? !ID.test(x.id) : !ENLACE.test(x.enlace)) return null;
  return (await c.query<VentaFila>(
    `select f.id::text, f.business_id as biz, f.city_id as city, ci.timezone as tz, f.enlace, f.titulo, f.nota, (select m.url from media m where m.id = f.foto_media and m.status = 'visible' and m.purged_at is null and not m.private) as foto, f.abre_at as abre, f.cierra_at as cierra, f.privada, f.antes_hora as "antesHora", f.antes_menu as "antesMenu", f.antes_quedan as "antesQuedan",
            case when f.estado = 'programada' and clock_timestamp() >= f.cierra_at then 'cerrada' when f.estado = 'programada' and clock_timestamp() >= f.abre_at then 'abierta' else f.estado end as estado,
            f.reloj_min::int as "relojMin", f.tope_persona::int as "topePersona", f.recoge, f.lleva
       from fogones f join cities ci on ci.id = f.city_id where ($1::bigint is null or f.id = $1::bigint) and ($2::text is null or f.enlace = $2) and ($1::bigint is not null or $2::text is not null)`, "id" in x ? [x.id, null] : [null, x.enlace])).rows[0] ?? null;
}
export type OpcionF = { id: string; name: Bi; req: boolean; max: number; o: { es: string; en: string; cents: number }[] };
export type ProductoF = { id: string; nombre: Bi; descr: Bi; foto: string | null; precio: number; tax: number; opciones: OpcionF[]; piezas: number | null; sabores: string[]; suelto: boolean; grupo: string | null; grupoUsa: number; quedan: number; off: boolean };
/* Lo que se vende y cuánto queda ahora: lo menor entre lo suyo y lo de su grupo. Un plato que el negocio quitó de su menú, o que el equipo no deja vender, deja de venderse aquí también. */
export async function productosDe(c: Q, venta: string): Promise<ProductoF[]> {
  return (await c.query<ProductoF>(
    `select p.id::text, p.nombre, p.descr, ${FOTO_ITEM("i")} as foto, p.precio_cents as precio, p.tax_pct::float as tax, p.opciones, p.piezas::int, p.sabores::text[] as sabores, p.suelto, p.grupo_id::text as grupo, p.grupo_usa::int as "grupoUsa", p.off or p.item_id is not null and i.id is null as off,
            greatest(0, least(p.hay - p.apartado - p.vendido, coalesce((g.hay - g.apartado - g.vendido) / p.grupo_usa, p.hay)))::int as quedan
       from fogon_productos p left join fogon_grupos g on g.id = p.grupo_id left join items i on i.id = p.item_id and i.removed_at is null and ${CONTROL_OK("i")} where p.fogon_id = $1::bigint order by p.sort, p.id`, [venta])).rows;
}
export type HoraF = { id: string; fecha: string; hora: string; iso: string; puede: boolean; llena: boolean };
export async function horasDe(c: Q, venta: string): Promise<HoraF[]> {
  return (await c.query<HoraF>(
    `select h.id::text, d.fecha::text as fecha, to_char(h.inicio at time zone ci.timezone, 'HH24:MI') as hora, to_char(h.inicio at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as iso, not h.off and clock_timestamp() < fogon_limite(h.id) as puede,
            coalesce(h.apartado + h.vendido >= h.tope, false) as llena
       from fogon_horas h join fogon_dias d on d.id = h.dia_id join cities ci on ci.id = h.city_id where h.fogon_id = $1::bigint order by h.inicio, h.id`, [venta])).rows;
}

/* ── Apartar ── */
export type LineaIn = { p: string; q: number; ch?: Record<string, number[]>; s?: { p: string; q: number }[]; nota?: string };
export type LineaF = { p: string; q: number; s: { p: string; q: number; n: Bi }[]; n: Bi; unit: number; tax: number; ops: { g: Bi; o: Bi; cents: number }[]; nota?: string };
/* Lo que pidió, leído contra lo que se vende: el precio y la tasa salen de la base. Lo que escribió para cada línea va aparte (notas): se borra en cuanto deja de hacer falta. */
export function leerLineas(P: ProductoF[], entra: unknown): { ok: true; L: LineaF[]; notas: string | null; sub: number; unidades: number } | NoFogon {
  const L: LineaF[] = [], N: string[] = [], por = new Map(P.map((p) => [p.id, p])), CAMBIO = no("La venta cambió. Revisa tu pedido.", "The sale changed. Check your order.", { menu: true });
  if (!Array.isArray(entra) || !entra.length || entra.length > 30) return no("Elige algo de la venta.", "Choose something from the sale.", { menu: true });
  for (const l of entra as LineaIn[]) {
    const p = por.get(String(l?.p ?? "")), q = Number(l?.q);
    if (!p || p.off || !p.suelto) return CAMBIO;
    if (!Number.isInteger(q) || q < 1 || q > MAX_POR_LINEA) return no(`Revisa la cantidad de «${p.nombre.es}».`, `Check the quantity of “${p.nombre.en || p.nombre.es}”.`);
    const ch = l.ch && typeof l.ch === "object" ? l.ch : {}, ops: LineaF["ops"] = [];
    if (Object.keys(ch).some((k) => !p.opciones.some((g) => g.id === k))) return CAMBIO;
    for (const g of p.opciones) {
      const sel = Array.isArray(ch[g.id]) ? [...new Set(ch[g.id]!.map(Number))] : [];
      if (sel.length > g.max || (g.req && !sel.length)) return no(`Elige una opción en «${g.name.es}» de «${p.nombre.es}».`, `Choose an option in “${g.name.en || g.name.es}” for “${p.nombre.en || p.nombre.es}”.`, { producto: p.id });
      for (const i of sel) { const o = Number.isInteger(i) ? g.o[i] : undefined; if (!o) return CAMBIO; ops.push({ g: g.name, o: { es: o.es, en: o.en || o.es }, cents: o.cents }); }
    }
    const s: LineaF["s"] = [];
    if (p.piezas) {
      for (const x of Array.isArray(l.s) ? l.s : []) {
        const f = por.get(String(x?.p ?? "")), n = Number(x?.q);
        if (!f || f.off || !p.sabores.includes(f.id) || !Number.isInteger(n) || n < 1 || n > p.piezas || s.some((y) => y.p === f.id)) return CAMBIO;
        s.push({ p: f.id, q: n, n: f.nombre });
      }
      if (s.reduce((a, x) => a + x.q, 0) !== p.piezas) return no(`Elige las ${p.piezas} piezas de «${p.nombre.es}».`, `Choose the ${p.piezas} pieces of “${p.nombre.en || p.nombre.es}”.`, { producto: p.id });
    } else if (Array.isArray(l.s) && l.s.length) return CAMBIO;
    const nt = notaLinea(l.nota);
    if (!nt.ok) return no(nt.msg.es, nt.msg.en);
    const grps = Object.fromEntries(p.opciones.map((g) => [g.id, { req: g.req, max: g.max, o: g.o.map((o, i) => ({ k: String(i), cents: o.cents, off: false })) }])), unit = cuentaLinea({ cents: p.precio, grp: p.opciones.map((g) => g.id) }, grps, { ch: Object.fromEntries(p.opciones.map((g) => [g.id, [...new Set((Array.isArray(ch[g.id]) ? ch[g.id]! : []).map(Number))]])), q }).unit;
    L.push({ p: p.id, q, s, n: { es: p.nombre.es, en: p.nombre.en || p.nombre.es }, unit, tax: p.tax, ops }); N.push(nt.nota ?? "");
  }
  return { ok: true, L, notas: N.some(Boolean) ? JSON.stringify(N) : null, sub: L.reduce((a, x) => a + x.unit * x.q, 0), unidades: L.reduce((a, x) => a + x.q, 0) };
}
/* Lo que la base niega, dicho a la persona. null = otro error (se lanza). */
export function errorFogon(e: unknown, P: ProductoF[] = []): NoFogon | null {
  const { hint: h, detail: d } = (e ?? {}) as { hint?: string; detail?: string };
  if (!h?.startsWith("fogon_")) return null;
  if (h === "fogon_agotado") {
    const [id = "", q = "0"] = (d ?? "").split(":"), p = P.find((x) => x.id === id), n = Number(q) || 0;
    if (!p) return no("Ya no queda esa cantidad. Baja lo que pides o elige otra cosa.", "There is not that much left. Lower the quantity or choose something else.", { agotado: true, menu: true });
    return n > 0 ? no(`De «${p.nombre.es}» quedan ${n}.`, `Only ${n} left of “${p.nombre.en || p.nombre.es}”.`, { agotado: true, menu: true, producto: p.id, quedan: n }) : no(`«${p.nombre.es}» se agotó.`, `“${p.nombre.en || p.nombre.es}” sold out.`, { agotado: true, menu: true, producto: p.id, quedan: 0 });
  }
  if (h === "fogon_tope") { const [t = "0", y = "0"] = (d ?? "").split(":"); return no(`Hasta ${t} por persona en esta venta${Number(y) ? `; ya pediste ${y}` : ""}.`, `Up to ${t} per person in this sale${Number(y) ? `; you already ordered ${y}` : ""}.`, { menu: true }); }
  return ({
    fogon_no: no("Esa venta no existe.", "That sale does not exist."), fogon_antes: no("Esta venta todavía no abre.", "This sale is not open yet."), fogon_cerrada: no("Esta venta ya cerró.", "This sale is closed."),
    fogon_cancelada: no("El negocio canceló esta venta.", "The business cancelled this sale."), fogon_hora: no("Esa hora ya no se puede pedir. Elige otra.", "That time can no longer be ordered. Pick another.", { hora: true }),
    fogon_hora_llena: no("Esa hora se llenó. Elige otra.", "That time is full. Pick another.", { hora: true }), fogon_modo: no("Esa forma de recibirlo no se ofrece en esta venta.", "This sale does not offer that way to get it."),
    fogon_producto: no("La venta cambió. Revisa tu pedido.", "The sale changed. Check your order.", { menu: true }), fogon_pagando: no("Tu pago de esta venta se está procesando. Espera un momento.", "Your payment for this sale is processing. Wait a moment."),
    fogon_vencido: no("Se acabó el tiempo de tu carrito. No se cobró nada; vuelve a elegir.", "Your cart time ran out. Nothing was charged; choose again.", { vencido: true }),
  } as Record<string, NoFogon>)[h] ?? null;
}
/* La fila de esta máquina: al abrir una venta llegan cientos a la vez sobre las mismas filas. Entran de a pocos y esperan aquí, sin tomar las conexiones del resto de la app. */
const TURNOS = 4;
let dentro = 0;
const espera: (() => void)[] = [];
async function conTurno<R>(f: () => Promise<R>): Promise<R> {
  if (dentro >= TURNOS) await new Promise<void>((r) => espera.push(r)); else dentro++;
  try { return await f(); } finally { const s = espera.shift(); if (s) s(); else dentro--; }
}
/* Una venta privada solo se abre con su enlace; quien ya tiene un carrito en ella (por su enlace de pago o su turno) puede cambiarlo. */
const conCarrito = async (userId: string, venta: string) => !!(await db().query(`select 1 from fogon_apartados where fogon_id = $1::bigint and user_id = $2::uuid and status = 'held'`, [venta, userId])).rowCount;
/* Todo o nada, con el reloj que ya corría si cambia su carrito. El precio se congela aquí. */
export const apartarFogon = (userId: string, x: Parameters<typeof apartarYa>[1]): ReturnType<typeof apartarYa> => conTurno(() => apartarYa(userId, x));
async function apartarYa(userId: string, x: { venta: string; enlace?: string; hora: string; modo?: "pickup" | "delivery"; lineas: LineaIn[]; puesta?: boolean /* F-3 · la hora la puso el sistema; la persona la elige antes de pagar */ }): Promise<{ ok: true; apartado: string; segundos: number } | NoFogon> {
  if (!ID.test(String(x?.venta)) || !ID.test(String(x?.hora))) return no("Elige el día y la hora.", "Pick the day and time.", { hora: true });
  let P: ProductoF[] = [];
  const v = await ventaDe(db(), { id: x.venta });
  if (!v || v.estado === "borrador") return no("Esa venta no existe.", "That sale does not exist.");
  if (v.privada && x.enlace !== v.enlace && !(await conCarrito(userId, x.venta))) return no("Esa venta no existe.", "That sale does not exist.");
  const pv = await puedeVender(db(), v.biz), modo = x.modo === "delivery" ? "delivery" : "pickup";
  if (!pv.ok) return pv;
  if (modo === "delivery") { const m = await sinEntregaEncargo(db(), pv.b, "otroDia"); if (m) return { ok: false, msg: m }; }
  await vencerFogon({ venta: x.venta });
  await (await import("./fogon-espera")).ofrecerFogon(x.venta); // lo que volvió es primero de quien espera
  try {
    return await tx(async (c): Promise<{ ok: true; apartado: string; segundos: number } | NoFogon> => {
      // El mismo candado de la base, antes de leer los precios: dos toques de la misma persona van en fila; después, la venta (sus productos no cambian mientras se aparta).
      await c.query(`select pg_advisory_xact_lock(hashtextextended('fogon:' || $1 || ':' || $2, 0))`, [x.venta, userId]);
      await c.query(`select 1 from fogones where id = $1::bigint for share`, [x.venta]);
      P = await productosDe(c, x.venta);
      const l = leerLineas(P, x.lineas);
      if (!l.ok) return l;
      const a = (await c.query<{ id: string }>(`select fogon_apartar($1::uuid, $2::bigint, $3::bigint, $4, $5::jsonb, $6, $7)::text as id`, [userId, x.venta, x.hora, modo, JSON.stringify(l.L), l.sub, l.unidades])).rows[0]!.id;
      if (l.notas || x.puesta) await c.query(`update fogon_apartados set notas = $2::jsonb, hora_puesta = $3 where id = $1::uuid`, [a, l.notas, !!x.puesta]);
      const s = (await c.query<{ s: number }>(`select greatest(0, extract(epoch from expires_at - clock_timestamp()))::int as s from fogon_apartados where id = $1::uuid`, [a])).rows[0]!.s;
      return { ok: true, apartado: a, segundos: s };
    });
  } catch (e) { const m = errorFogon(e, P); if (m) return m; throw e; }
}
export async function soltarFogon(userId: string, apartado: string): Promise<boolean> {
  if (!UUID.test(apartado)) return false;
  return !!(await tx((c) => c.query<{ ok: boolean }>(`select fogon_soltar(a.id, 'released') as ok from fogon_apartados a where a.id = $1::uuid and a.user_id = $2::uuid and a.status = 'held' and coalesce(a.pagando_hasta, '-infinity') < clock_timestamp()`, [apartado, userId]))).rows[0]?.ok;
}
/* El barrido (cada minuto, y al apartar en esa venta): lo vencido vuelve una vez. Una autorización que quedó sin pedido se suelta con su alerta, como en los boletos. */
export async function vencerFogon(o: { venta?: string } = {}): Promise<number> {
  const L = (await db().query<{ id: string }>(`select a.id::text from fogon_apartados a where a.status = 'held' and a.expires_at <= clock_timestamp() and coalesce(a.pagando_hasta, '-infinity') <= clock_timestamp() and ($1::bigint is null or a.fogon_id = $1::bigint) order by a.expires_at, a.id limit 300`, [o.venta ?? null])).rows;
  let n = 0;
  const B = new (await import("./barrido-uno")).Fallos("fogonApartados");
  await B.cada(L, (h) => `apartado ${h.id}`, async (h) => { if ((await tx((c) => c.query<{ ok: boolean }>(`select fogon_soltar($1::uuid, 'expired') as ok`, [h.id]))).rows[0]?.ok) n++; });
  if (o.venta) return n;
  const S = (await db().query<{ id: string; pi: string; uid: string | null; biz: string; city: string; amt: number; ultimo: boolean }>(
    `select a.id::text, a.payment_intent as pi, a.user_id::text as uid, f.business_id as biz, a.city_id as city, a.subtotal_cents as amt, a.expires_at < now() - make_interval(mins => $1::int) as ultimo from fogon_apartados a join fogones f on f.id = a.fogon_id
      where a.status in ('expired', 'released') and a.payment_intent is not null and a.pi_released_at is null and not exists (select 1 from money_alerts m where m.kind = 'hold_stuck' and m.subject_id = 'suelta:' || a.payment_intent)
      order by a.expires_at, a.id limit 50`, [SUELTA_ESPERA_MIN])).rows;
  await B.cada(S, (p) => `autorizacion ${p.id}`, async (p) => {
    const r = await soltarSuelta(p.pi, { que: SIN_PEDIDO, monto: p.amt, persona: p.uid, negocio: p.biz, ciudad: p.city, luego: "deja", ultimo: p.ultimo });
    if (r.e === "liberada") await db().query(`update fogon_apartados set pi_released_at = now() where id = $1::uuid`, [p.id]);
  });
  B.fin();
  return n;
}
const SIN_PEDIDO: Bi = { es: "Autorización de una venta con fecha que no llegó a ser pedido", en: "Authorization of a dated sale that never became an order" };

/* ── La cuenta ── Cada cargo en su línea; suman exactamente el total. La misma para la pantalla y para cobrar. */
export type CuentaF = { sub: number; tax: number; envio: number; propina: number; cargos: Cargos; total: number; regla: string | null };
export type EntregaIn = { direccion?: string; propina?: { k: string; texto?: string }; entrega?: DropPref };
type Apartado = { id: string; venta: string; biz: string; uid: string | null; st: string; vivo: boolean; num: string | null; lineas: LineaF[]; notas: string[] | null; sub: number; modo: "pickup" | "delivery"; horaId: string; fecha: string; hora: string; iso: string; prep: string; cancela: string; listo: string; intento: number; puesta: boolean };
const leerApartado = async (c: Q, id: string, viaje: number): Promise<Apartado | undefined> => (await c.query<Apartado>(
  `select a.id::text, a.fogon_id::text as venta, f.business_id as biz, a.user_id::text as uid, a.status as st, a.expires_at > clock_timestamp() or coalesce(a.pagando_hasta > clock_timestamp(), false) as vivo, o.number as num, a.lineas, a.notas, a.subtotal_cents as sub, a.modo, h.id::text as "horaId",
          d.fecha::text as fecha, to_char(h.inicio at time zone ci.timezone, 'HH24:MI') as hora, h.inicio as iso, h.inicio - make_interval(mins => x.v) as listo, h.inicio - make_interval(mins => x.v + d.prep_min) as prep,
          least(fogon_limite(h.id), h.inicio - make_interval(mins => x.v + d.prep_min)) as cancela, a.pay_attempts::int as intento, a.hora_puesta as puesta
     from fogon_apartados a join fogones f on f.id = a.fogon_id join fogon_horas h on h.id = a.hora_id join fogon_dias d on d.id = h.dia_id join cities ci on ci.id = a.city_id left join operations o on o.id = a.operation_id
     cross join lateral (select case when a.modo = 'delivery' then $2::int else 0 end as v) x where a.id = $1::uuid`, [id, viaje])).rows[0];
/* La cuenta de lo que se recoge, sin persona ni dirección: la del pedido a mano y la del carrito que venció. La misma suma que cuentaDe. */
export async function cuentaAlRecoger(c: Q, ciudad: string, L: LineaF[], sub: number): Promise<{ sub: number; tax: number; servicio: number; total: number }> {
  const tax = impuestoDeGrupo(L.map((l) => ({ c: l.unit * l.q, pct: l.tax })));
  if (tax === null) throw new Error("fogon: una línea sin tasa llegó a la cuenta");
  const K = cargosDe(await reglaCargos(c, ciudad), sub, true), servicio = K.servicio + K.pequeno;
  return { sub, tax, servicio, total: sub + tax + servicio };
}
async function cuentaDe(c: Q, b: Base, a: Apartado, userId: string, x: EntregaIn): Promise<{ ok: true; K: CuentaF; dir: DirEntrega | null } | NoFogon> {
  const tax = impuestoDeGrupo(a.lineas.map((l) => ({ c: l.unit * l.q, pct: l.tax })));
  if (tax === null) throw new Error("fogon: una línea sin tasa llegó a la cuenta");
  let envio = 0, propina = 0, dir: DirEntrega | null = null;
  if (a.modo === "delivery") {
    const m = await sinEntregaEncargo(c, b, "otroDia");
    if (m) return { ok: false, msg: m };
    dir = await dirEntrega(c, userId, b.id, b.zone_mi, typeof x.direccion === "string" && UUID.test(x.direccion) ? x.direccion : null);
    if (!dir) return no("Agrega la dirección a donde te lo llevan.", "Add the address to deliver to.");
    if (dir.mi == null) return no("No encontramos tu dirección en el mapa. Revisa la calle y el número en Mis direcciones.", "We couldn't find your address on the map. Check the street and number in My addresses.");
    if (!dir.dentro) return no(`Tu dirección queda a ${dir.mi} mi y ${b.name} lleva hasta ${b.zone_mi} mi.`, `Your address is ${dir.mi} mi away and ${b.name} delivers up to ${b.zone_mi} mi.`);
    const W = envioPara({ fee: b.fee_cents, min: b.min_order_cents, tramos: b.tramos }, dir.mi); // C-7a · según la distancia
    if (W.min && a.sub < W.min) return no(`A domicilio desde ${usd(W.min)}.`, `Delivery from ${usd(W.min)}.`, { menu: true });
    envio = b.free_over_cents && a.sub >= b.free_over_cents ? 0 : W.fee;
    if (b.ask_tip && x.propina && typeof x.propina === "object") {
      const k = String(x.propina.k), otra = k === "otro" && String(x.propina.texto ?? "").trim() ? leerDinero(x.propina.texto, LIM_NUM.propina) : null;
      if (otra && !otra.ok) return no(`Propina: ${otra.msg.es}`, `Tip: ${otra.msg.en}`);
      propina = k === "otro" ? (otra?.ok ? otra.v : 0) : ["p15", "p18", "p20"].includes(k) ? Math.round((a.sub * Number(k.slice(1))) / 100) : 0;
    }
  }
  const RC = await reglaCargos(c, b.city), K = cargosDe(RC, a.sub, true);
  return { ok: true, dir, K: { sub: a.sub, tax, envio, propina, cargos: K, total: a.sub + tax + envio + propina + K.servicio + K.pequeno, regla: RC.regla } };
}
/* La pantalla de pago (F-3): lo apartado, lo que falta del reloj y la cuenta. Solo de quien lo apartó. */
export async function carritoFogon(userId: string, apartado: string, x: EntregaIn = {}): Promise<{ ok: true; estado: "vivo" | "vencido" | "pagado"; numero: string | null; segundos: number; a: Pick<Apartado, "venta" | "lineas" | "modo" | "fecha" | "hora" | "horaId" | "cancela" | "puesta">; cuenta: CuentaF; dir: DirEntrega | null } | NoFogon> {
  const NO = no("Ese carrito no existe.", "That cart does not exist.");
  if (!UUID.test(apartado)) return NO;
  const biz = (await db().query<{ biz: string; s: number }>(`select f.business_id as biz, greatest(0, extract(epoch from a.expires_at - clock_timestamp()))::int as s from fogon_apartados a join fogones f on f.id = a.fogon_id where a.id = $1::uuid and a.user_id = $2::uuid`, [apartado, userId])).rows[0];
  const b = biz ? await base(db(), biz.biz) : null;
  if (!biz || !b) return NO;
  const a = (await leerApartado(db(), apartado, b.travel_min))!, r = await cuentaDe(db(), b, a, userId, x);
  if (!r.ok) return r;
  return { ok: true, estado: a.st === "converted" ? "pagado" : a.st === "held" && a.vivo ? "vivo" : "vencido", numero: a.num, segundos: biz.s, a: { venta: a.venta, lineas: a.lineas.map((l, i) => ({ ...l, nota: a.notas?.[i] ?? "" })), modo: a.modo, fecha: a.fecha, hora: a.hora, horaId: a.horaId, cancela: new Date(a.cancela).toISOString(), puesta: a.puesta }, cuenta: r.K, dir: r.dir };
}

/* ── Pagar ── */
const YA_COBRADA: Bi = { es: "No se pudo completar tu pedido: el equipo de To'Latino revisa el cobro en tu tarjeta.", en: "Your order could not be completed: the To'Latino team reviews the charge on your card." };
export type PagoIn = EntregaIn & { apartado: string; pm: string; nota?: string; regla: string | null; visto: PrecioVisto };
export async function pagarFogon(userId: string, p: PagoIn, entorno: string): Promise<{ ok: true; numero: string; cobro: "cobrado" | "pendiente" } | NoFogon> {
  if (!p || !UUID.test(String(p.apartado))) return no("Ese carrito no existe.", "That cart does not exist.");
  const pm = typeof p.pm === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(p.pm) ? p.pm : null;
  if (!pm) return no("Elige con qué tarjeta pagas.", "Choose the card you pay with.", { tarjeta: true });
  const nota = notaLinea(p.nota);
  if (!nota.ok) return no(nota.msg.es, nota.msg.en);
  // 1) Todo lo que se mira y la autorización, sin transacción ni conexión tomada: el banco tarda y al abrir una venta pagan muchos a la vez.
  const z = (await db().query<{ biz: string; viaje: number }>(`select f.business_id as biz, coalesce(s.travel_min, 15)::int as viaje from fogon_apartados a join fogones f on f.id = a.fogon_id left join delivery_settings s on s.business_id = f.business_id where a.id = $1::uuid and a.user_id = $2::uuid`, [p.apartado, userId])).rows[0];
  const a = z ? await leerApartado(db(), p.apartado, z.viaje) : undefined;
  if (!z || !a) return no("Ese carrito no existe.", "That cart does not exist.");
  if (a.st === "converted" && a.num) return { ok: true, numero: a.num, cobro: "cobrado" };
  const VENCIDO = no("Se acabó el tiempo de tu carrito. No se cobró nada; vuelve a elegir.", "Your cart time ran out. Nothing was charged; choose again.", { vencido: true });
  if (a.st !== "held") return VENCIDO;
  if (a.puesta) return no("Elige el día y la hora antes de pagar.", "Pick the day and time before you pay.", { hora: true });
  const pv = await puedeVender(db(), z.biz);
  if (!pv.ok) return pv;
  const b = pv.b, tope = await topePersona(db(), userId, { id: b.id, name: b.name }, "order");
  if (tope) return { ok: false, msg: tope };
  if (pasarela.modoDe(pm) !== "apagado" && !pasarela.mismoLado(pm, pv.cuenta)) return no(`${pasarela.mezcla.es} No se cobró nada.`, `${pasarela.mezcla.en} Nothing was charged.`, { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, pm);
  if (!tv.ok) return no(`${tv.mensaje.es} No se cobró nada.`, `${tv.mensaje.en} Nothing was charged.`, { tarjeta: true });
  const q = await cuentaDe(db(), b, a, userId, p);
  if (!q.ok) return q;
  const K = q.K, precio: PrecioVisto = { envio: K.envio, propina: K.propina, total: K.total };
  // Nunca se cobra un monto que la persona no vio.
  if (!reglaVistaVale(p.regla, K.regla) || !precioVistoVale(p.visto, precio)) return no(`El precio cambió: ahora son ${usd(K.total)}. Revisa el total antes de pagar.`, `The price changed: it is now ${usd(K.total)}. Check the total before you pay.`, { cargos: true, precio });
  const com = Math.min(await comision(db(), "fog", K.sub), K.sub), servicio = K.cargos.servicio + K.cargos.pequeno, cliente = await pasarela.cliente(userId, pm).catch(() => null);
  // Desde aquí el reloj no lo suelta mientras el banco contesta, y no entra otro pago con otra tarjeta u otro monto (paso). Lo que un intento anterior dejó a medias lo averigua y lo suelta la pasarela (intento-tarjeta.ts).
  const llave = `fog-${a.id}-${pm.slice(-24)}-${a.intento}`, paso = `${llave}-${K.total}`;
  const turno = (await db().query<{ r: "si" | "otro" | "vencido" | "pagado" }>(`select fogon_pagando($1::uuid, $2::uuid, $3) as r`, [a.id, userId, paso])).rows[0]!.r;
  const YA = async (): Promise<{ ok: true; numero: string; cobro: "cobrado" }> => ({ ok: true, numero: (await leerApartado(db(), a.id, z.viaje))!.num!, cobro: "cobrado" });
  if (turno === "pagado") return YA();
  if (turno !== "si") return turno === "otro" ? no("Tu pago de esta venta se está procesando. Espera un momento.", "Your payment for this sale is processing. Wait a moment.") : VENCIDO;
  const suelta = (gastada: boolean) => db().query(`update fogon_apartados set pagando_hasta = null, pi_released_at = case when $3 then now() else pi_released_at end, pay_attempts = pay_attempts + $3::boolean::int where id = $1::uuid and status = 'held' and pagando_llave = $2`, [a.id, paso, gastada]).catch(() => undefined);
  let ret: Awaited<ReturnType<typeof pasarela.retenerPlataforma>>;
  try { ret = await pasarela.retenerPlataforma({ centavos: K.total, pm, cliente, idem: `fog-${a.id}-${pm.slice(-24)}-${a.intento}`, grupo: `fog-${a.venta}`, meta: { hold: a.id, sale: a.venta, business_id: b.id }, usuario: { id: userId, negocio: b.id, ciudad: b.city } }); } catch (e) { await suelta(false); throw e; }
  if (!ret.ok) {
    if ("definitivo" in ret && ret.definitivo) await tarjetaRechazada(userId, pm);
    await suelta(false);
    return nadaSalio(ret) ? no(`No se cobró nada y tu carrito sigue guardado. ${ret.mensaje.es}`, `Nothing was charged and your cart is still held. ${ret.mensaje.en}`, { tarjeta: true }) : no(`Tu carrito sigue guardado. ${ret.mensaje.es}`, `Your cart is still held. ${ret.mensaje.en}`, { tarjeta: true });
  }
  const pi = ret.pi, PM = pm, R = ret, A = a, B = b, dir = q.dir, nt = nota.nota ?? "";
  // De quién es la autorización: si esto se corta aquí, la suelta el barrido cuando venza el carrito.
  await db().query(`update fogon_apartados set payment_intent = $2, pi_llave = $3, pi_released_at = null where id = $1::uuid and status = 'held'`, [a.id, pi, llave]);
  if (ret.estado === "accion") {
    const vf = (await import("./pagos/verificacion")).pideVerificar(ret);
    if (vf) await db().query(`update fogon_apartados set pagando_llave = '' where id = $1::uuid and status = 'held' and pagando_llave = $2`, [a.id, paso]);
    if (vf) return no("Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet.", { tarjeta: true, ...vf });
    await suelta(false);
    return no("Tu banco pide una verificación extra. Prueba con otra tarjeta. No se cobró nada.", "Your bank asks for an extra verification. Try another card. Nothing was charged.", { tarjeta: true });
  }
  // 2) El pedido, aceptado y con lo suyo ya vendido, en una sola transacción.
  const g = await conTurno(() => guardar());
  if (!g.ok) return g;
  if (g.ya) return YA();
  // 3) Guardado: se cobra y se dice. Si el proceso muere aquí, lo termina el barrido de los pedidos con fecha.
  const { opId, numero } = g, fin = await (await import("./encargos-ciclo")).terminarAceptar(opId).catch((e) => { console.error(`[fogon] pedido ${opId}: el cobro queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return "pendiente" as const; });
  if (fin === "rechazada") return no("Tu banco no completó el cobro. No se cobró nada y tu pedido no quedó.", "Your bank did not complete the charge. Nothing was charged and your order did not go through.", { tarjeta: true, vencido: true });
  if (fin === "cancelado") return no("El negocio canceló esta venta. Lo cobrado vuelve completo a tu tarjeta.", "The business cancelled this sale. Everything charged goes back to your card.", { vencido: true });
  return { ok: true, numero, cobro: fin === "cobrado" ? "cobrado" : "pendiente" };

  async function guardar(): Promise<{ ok: true; ya: false; opId: string; numero: string } | { ok: true; ya: true } | NoFogon> {
  const a = A, b = B, c = await db().connect(), gd = guardia(c);
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId });
    // Dos toques (o dos teléfonos) = un solo pedido: el segundo espera aquí y encuentra el primero, con la misma autorización.
    await c.query(`select pg_advisory_xact_lock(hashtextextended('fogon-pago:' || $1, 0))`, [a.id]);
    if ((await c.query(`select 1 from fogon_apartados where id = $1::uuid and status = 'converted'`, [a.id])).rowCount) { await c.query("rollback"); return { ok: true, ya: true }; }
    await gd.tomar({ pi, que: SIN_PEDIDO, monto: K.total, persona: userId, negocio: b.id, ciudad: b.city, llave });
    const numero = (await c.query<{ n: string }>(`select nextval('operations_order_seq')::text as n`)).rows[0]!.n;
    const D = p.entrega, min = Number(a.hora.slice(0, 2)) * 60 + Number(a.hora.slice(3, 5));
    const drop: DropPref | null = a.modo === "delivery" ? { drop: "mano", at: Array.isArray(D?.at) ? D.at.filter((x) => ["timbre", "noTimbre", "llamar", "texto"].includes(x)).slice(0, 4) : [], note: String(D?.note ?? "").trim().slice(0, 200) } : null;
    const det = { fogon: a.venta, ...(dir ? { to: { label: dir.label, street: dir.street, apt: dir.apt, zip: dir.zip, mi: dir.mi, addressId: dir.id }, drop, ext: null, eta: { d1: min, d2: (min + FRANJA_MIN) % 1440 } } : { pickupNote: b.pickup_note ?? null }) };
    const opId = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, customer_note, subtotal_cents, tax_cents, total_cents, pay_mode, confirmed_at, answered_at, free_quota_month, client_key, is_test, details,
                               delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id)
       values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', $5, $6::timestamptz, $7::timestamptz, nullif($8, ''), $9, $10, $11, 'app', now(), now(), $12, $13::uuid, $14, $15::jsonb, $16, $17, 0, $18, $19, $20::bigint) returning id::text`,
      [numero, b.city, b.id, userId, a.modo, a.iso, a.listo, nt, K.sub, K.tax, K.total, b.plan === "pro" ? null : b.mes, a.id, entorno !== "produccion", JSON.stringify(det), K.envio, K.propina, K.cargos.servicio, K.cargos.pequeno, K.regla])).rows[0]!.id;
    await c.query(`select fogon_vender($1::uuid, $2::bigint)`, [a.id, opId]);
    await registrarRetencion(c, { opId, userId, negocio: b.id, city: b.city, total: K.total, comision: Math.min(com + servicio, K.total), servicio, r: R, pm: PM, grupo: `fog-${a.venta}` });
    const ids: string[] = [];
    for (const [n, l] of a.lineas.entries()) {
      const ops = [...l.ops.map((o) => ({ ...o })), ...l.s.map((s) => ({ g: { es: "Surtido", en: "Assortment" }, o: { es: `${s.q} ${s.n.es}`, en: `${s.q} ${s.n.en || s.n.es}` }, cents: 0 }))];
      ids.push((await c.query<{ id: string }>(
        `insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, options, instructions)
         select $1::bigint, p.item_id, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::jsonb, nullif($9, '') from fogon_productos p where p.id = $2::bigint returning id::text`,
        [opId, l.p, JSON.stringify(l.n), l.q, l.unit, l.unit * l.q, l.tax, JSON.stringify(ops), a.notas?.[n] ?? ""])).rows[0]!.id);
    }
    await guardarEncargo(c, { opId, userId, lineas: ids, plan: { para: a.iso, listo: a.listo, prepFrom: a.prep, cancelUntil: a.cancela, respondBy: a.prep, negocio: b.id, modo: a.modo, fecha: a.fecha, hora: a.hora, lead: 0, efectivo: false, campos: a.lineas.map(() => []), clase: "fogon" } });
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'sent', 'user', $2)`, [opId, userId]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'accepted', 'system', $2::jsonb)`, [opId, JSON.stringify({ es: "Pedido de una venta con fecha", en: "Order from a dated sale" })]);
    await gd.guardar();
    return { ok: true, ya: false, opId, numero };
  } catch (e) {
    await gd.fallo();
    // Solo la que Stripe soltó se marca soltada; con la llave gastada, el siguiente intento lleva otra.
    const st = (await pasarela.intento(pi).catch(() => null))?.estado;
    await suelta(st === "canceled");
    const m = errorFogon(e) ?? ((f) => (f ? { ok: false as const, msg: f } : null))(textoParteFuera(e, "cliente"));
    if (!m) throw e;
    return st === "succeeded" ? { ...m, msg: YA_COBRADA } : m;
  } finally { c.release(); }
  }
}
