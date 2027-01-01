import "server-only";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { ALERGENOS, type Bi } from "./catering-comun";
import { db, tx } from "./db";
import { cuentaLinea, type Grupos } from "./linea-menu";
import { alNegocio, CAMBIO, cuentaSuelta, deLaBase, leerCuenta, no, NO_EXISTE, nombreDe, rondasDe, SIS, type Cuenta, type Res, type Ronda } from "./mesa-qr-lee";
import { montoVisto } from "./monto-visto";
import { notaLinea } from "./nota-linea";
import { sinParte } from "./partes-vivas";
import { base, menuPublico } from "./pedir";

/* C-11b · La mesa, para quien está sentado en ella. Ver la carta no pide entrar; pedir y pagar, sí (Q2). El dinero está en lib/mesa-qr-cobro.ts.
   - El precio de cada línea lo suma aquí la función de siempre (lib/linea-menu.ts) con el menú que leyó el servidor; el impuesto, lo que falta y la comisión, la base (1490).
   - La primera ronda de cada persona la acepta el personal (Q7): pedir desde casa con una foto del código no llega a la cocina.
   - Quien todavía no tiene una ronda aceptada ve los totales de la mesa, no lo que pidieron los demás. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, COD = /^[A-Z2-9]{12}$/, ID = /^\d{1,18}$/;
export type Mesa = { negocio: { id: string; nombre: string }; mesa: string; recibe: boolean };
/* Lo que se ve al escanear. null: ese código ya no vale. */
export async function mesaDelCodigo(codigo: string): Promise<Mesa | null> {
  if (!COD.test(String(codigo))) return null;
  const m = (await qAcceso<{ biz: string; n: string; mesa: string; r: boolean }>(SIS, `select m.business_id as biz, b.name as n, m.nombre as mesa, mesa_recibe(m.business_id) as r from salon_mesas m join businesses b on b.id = m.business_id where m.codigo = $1 and m.activa and b.status = 'active'`, [codigo])).rows[0];
  if (!m) return null;
  return { negocio: { id: m.biz, nombre: m.n }, mesa: m.mesa, recibe: m.r && (await atiende(m.biz)) };
}
async function atiende(negocio: string): Promise<boolean> {
  const b = await base(db(), negocio);
  return !!b && b.open && !b.cerrado && !b.pause_until && b.mods.includes("menu") && !b.off.menu;
}

export type LineaIn = { item: string; ch?: Record<string, number[]>; k?: Record<string, string[]>; q: number; nota?: string };
type Lista = { item: string; q: number; unit: number; opciones: { g: Bi; o: Bi; n: number; cents: number }[]; nota: string | null; tax: number };
/* Las líneas con su precio de ahora. Lo que solo se vende por encargo, lo agotado, lo de otra hora y el alcohol no entran. */
async function armar(negocio: string, userId: string, lineas: unknown): Promise<Res<{ L: Lista[]; total: number }>> {
  if (!Array.isArray(lineas) || !lineas.length || lineas.length > 40) return no("Elige qué vas a pedir.", "Choose what to order.");
  const m = await menuPublico(negocio, "es", userId);
  if (!m || m.vacio) return no("Este negocio no recibe pedidos desde la mesa ahora. Pide al personal.", "This business is not taking table orders right now. Order with the staff.");
  const g = (await db().query<{ id: string; n: Bi; o: { es: string; en?: string }[] }>(`select id::text, name as n, options as o from option_groups where business_id = $1 and removed_at is null`, [negocio])).rows, G = new Map(g.map((x) => [x.id, x]));
  const grps: Grupos = Object.fromEntries(Object.values(m.grps).map((x) => [x.id, { req: x.req, max: x.max, o: x.o.map((o) => ({ k: o.k, cents: o.cents, off: o.off })) }]));
  const L: Lista[] = [], van = new Map<string, number>();
  for (const l of lineas as LineaIn[]) {
    const it = ID.test(String(l?.item)) ? m.items[String(l.item)] : undefined;
    if (!it) return no("Uno de esos platos ya no está en la carta. Revisa tu ronda.", "One of those dishes is no longer on the menu. Check your round.", { cambio: true });
    if (it.nosell || it.sinCobro || it.encargo || it.edad > 0 || it.alc || it.tax === null) return no(`«${it.name}» no se pide desde la mesa. Pídelo al personal.`, `“${it.name}” can’t be ordered from the table. Ask the staff.`, { cambio: true });
    if (it.ago || it.hrsOff) return no(`«${it.name}» no está disponible ahora. Quítalo de tu ronda.`, `“${it.name}” is not available now. Remove it from your round.`, { cambio: true });
    const q = Number(l.q), ya = (van.get(it.id) ?? 0) + (Number.isInteger(q) ? q : 0), tope = Math.min(it.left ?? 50, it.maxQ || 50, 50);
    if (!Number.isInteger(q) || q < 1 || ya > tope) return no(`«${it.name}»: hasta ${tope}.`, `“${it.name}”: up to ${tope}.`, { cambio: true });
    van.set(it.id, ya);
    const c = cuentaLinea({ cents: it.cents, grp: it.grp }, grps, { ch: l.ch && typeof l.ch === "object" ? l.ch : {}, k: l.k ?? null, q });
    if (c.mal) return c.mal.por === "falta" || c.mal.por === "pasa" ? no(`Revisa las opciones de «${it.name}».`, `Check the options for “${it.name}”.`) : no(`La carta cambió. Revisa «${it.name}».`, `The menu changed. Check “${it.name}”.`, { cambio: true });
    const nota = notaLinea(l.nota);
    if (!nota.ok) return nota;
    L.push({ item: it.id, q, unit: c.unit, nota: nota.nota, tax: it.tax, opciones: c.ops.map((o) => { const x = G.get(o.gid)!, op = x.o[o.ix]!; return { g: x.n, o: { es: op.es, en: op.en || op.es }, n: o.n, cents: o.cents }; }) });
  }
  return { ok: true, L, total: L.reduce((n, x) => n + x.unit * x.q, 0) };
}
/* Lo que cuesta la ronda, sin impuesto, para enseñarlo antes de mandarla. */
export async function precioRonda(userId: string, codigo: string, lineas: LineaIn[]): Promise<Res<{ total: number }>> {
  const m = await mesaDelCodigo(codigo);
  if (!m) return deLaBase({ hint: "mesa_codigo" })!;
  const a = await armar(m.negocio.id, userId, lineas);
  return a.ok ? { ok: true, total: a.total } : a;
}

export type RondaIn = { codigo: string; lineas: LineaIn[]; alergenos?: string[]; alergiaNota?: string; visto: number; clave: string };
export async function pedirRonda(userId: string, x: RondaIn): Promise<Res<{ cuenta: string; ronda: string; espera: boolean }>> {
  if (!UUID.test(String(x?.clave))) return no("Vuelve a abrir la carta.", "Open the menu again.");
  const ya = await yaPedida(userId, x.clave);
  if (ya) return ya;
  const m = await mesaDelCodigo(x.codigo);
  if (!m) return deLaBase({ hint: "mesa_codigo" })!;
  if (!m.recibe) return deLaBase({ hint: "mesa_cerrada" })!;
  const an = notaLinea(x.alergiaNota), al = [...new Set((Array.isArray(x.alergenos) ? x.alergenos : []).map(String))];
  if (!an.ok) return an;
  if (al.some((z) => !(ALERGENOS as readonly string[]).includes(z))) return no("Revisa las alergias.", "Check the allergies.");
  const a = await armar(m.negocio.id, userId, x.lineas);
  if (!a.ok) return a;
  const v = montoVisto({ total: x.visto }, { total: a.total });
  if (!v.vale) return { ok: false, msg: v.msg, cambio: true };
  let r: { cuenta: string; ronda: string; espera: boolean };
  try {
    r = await tx(async (c) => {
      await ponerAcceso(c, { usuario: userId });
      const cuenta = (await c.query<{ id: string }>(`select mesa_entrar($1::uuid, $2, true)::text as id`, [userId, x.codigo])).rows[0]!.id;
      const n = (await c.query<{ id: string; e: string }>(`insert into mesa_rondas (cuenta_id, business_id, city_id, user_id, n, clave) select q.id, q.business_id, q.city_id, $2::uuid, 1, $3::uuid from mesa_cuentas q where q.id = $1::bigint returning id::text, estado as e`, [cuenta, userId, x.clave])).rows[0]!;
      // La cuenta, el nombre y el impuesto de cada línea los pone la base; lo que lleva cuenta de inventario se descuenta ahí, con el plato tomado, siempre en el mismo orden: dos mesas a la vez no se traban.
      for (const l of [...a.L].sort((p, q) => Number(p.item) - Number(q.item))) await c.query(`insert into mesa_lineas (ronda_id, cuenta_id, item_id, nombre, opciones, nota, qty, unit_cents, total_cents, tax_pct) values ($1::bigint, $2::bigint, $3::bigint, '{}', $4::jsonb, $5, $6::int, $7::int, $6::int * $7::int, $8)`, [n.id, cuenta, l.item, JSON.stringify(l.opciones), l.nota, l.q, l.unit, l.tax]);
      if (al.length || an.nota) await c.query(`insert into mesa_datos (ronda_id, alergenos, alergia_nota) values ($1::bigint, $2::text[], $3)`, [n.id, al.length ? al : null, an.nota]);
      return { cuenta, ronda: n.id, espera: n.e === "nueva" };
    });
  } catch (e) {
    const otra = await yaPedida(userId, x.clave); // dos toques a la vez: el segundo contesta con la ronda del primero
    if (otra) return otra;
    if (["23505", "40P01"].includes(String((e as { code?: string }).code))) return CAMBIO;
    return deLaBase(e) ?? sinParte("cliente")(e);
  }
  if (r.espera) await alNegocio({ biz: m.negocio.id, mesa: m.mesa }, "biz_mqr_ronda", { cliente: await nombreDe(userId) }, `biz_mqr_ronda:${r.ronda}`).catch(() => false);
  return { ok: true, ...r };
}
async function yaPedida(userId: string, clave: string): Promise<{ ok: true; cuenta: string; ronda: string; espera: boolean } | null> {
  const y = (await qAcceso<{ c: string; r: string; e: string }>({ usuario: userId }, `select cuenta_id::text as c, id::text as r, estado as e from mesa_rondas where user_id = $1::uuid and clave = $2::uuid`, [userId, clave])).rows[0];
  return y ? { ok: true, cuenta: y.c, ronda: y.r, espera: y.e === "nueva" } : null;
}
/* Q5 · Quien pidió la quita solo antes de que la cocina empiece. */
export async function cancelarRonda(userId: string, ronda: string): Promise<Res> {
  if (!ID.test(String(ronda))) return NO_EXISTE;
  try {
    const n = await txAcceso({ usuario: userId }, async (c) => (await c.query(`update mesa_rondas set estado = 'cancelada' where id = $1::bigint and user_id = $2::uuid and estado in ('nueva', 'aceptada')`, [ronda, userId])).rowCount);
    return n ? { ok: true } : no("La cocina ya empezó esa ronda. Habla con el personal.", "The kitchen already started that round. Talk to the staff.", { cambio: true });
  } catch (e) { const d = deLaBase(e); if (d) return d; throw e; }
}

/* ── La cuenta ── */
export type VistaCuenta = { c: Cuenta; mio: { total: number; pagado: number; falta: number }; rondas: Ronda[] | null /* null: todavía no tiene una ronda aceptada */; pagos: { id: string; monto: number; propina: number; estado: string; op: string | null }[] };
export async function verCuenta(userId: string, id: string): Promise<VistaCuenta | null> {
  if (!ID.test(String(id))) return null;
  return txAcceso({ usuario: userId }, async (q) => {
    const c = await leerCuenta(q, id);
    if (!c) return null;
    const mio = (await q.query<{ total: number; pagado: number; falta: number }>(`select total, pagado, falta from mesa_suma($1::bigint, $2::uuid)`, [id, userId])).rows[0]!, R = await rondasDe(q, id, userId);
    const dentro = R.some((r) => r.mia && ["aceptada", "preparando", "servida"].includes(r.estado));
    const pagos = (await q.query<VistaCuenta["pagos"][number]>(`select g.id::text, g.monto_cents as monto, g.tip_cents as propina, g.estado, o.number as op from mesa_pagos g left join operations o on o.id = g.operation_id where g.cuenta_id = $1::bigint and g.user_id = $2::uuid order by g.id`, [id, userId])).rows;
    return { c: { ...c, motivo: null } /* el motivo de cerrarla es del negocio */, mio, rondas: dentro ? R : R.some((r) => r.mia) ? R.filter((r) => r.mia) : null, pagos };
  });
}
/* Se suma a la cuenta abierta sin pedir nada (para pagar por los demás). null: no hay cuenta abierta. */
export async function sumarme(userId: string, codigo: string): Promise<Res<{ cuenta: string | null }>> {
  if (!COD.test(String(codigo))) return deLaBase({ hint: "mesa_codigo" })!;
  try { return { ok: true, cuenta: await txAcceso({ usuario: userId }, async (c) => (await c.query<{ id: string | null }>(`select mesa_entrar($1::uuid, $2, false)::text as id`, [userId, codigo])).rows[0]!.id) }; }
  catch (e) { return deLaBase(e) ?? sinParte("cliente")(e); }
}
/* Q6 · Lo que dejó sin pagar en ese negocio, para llevarlo ahí. */
export async function loQueDebo(userId: string, negocio: string): Promise<Cuenta | null> {
  const id = (await qAcceso<{ id: string | null }>({ usuario: userId }, `select mesa_debe($1::uuid, $2)::text as id`, [userId, negocio])).rows[0]?.id;
  const c = id ? await cuentaSuelta(id) : null;
  return c && { ...c, motivo: null };
}
