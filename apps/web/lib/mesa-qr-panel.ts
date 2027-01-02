import "server-only";
import { DE_ANTES } from "./de-quien-sql";
import type { PoolClient } from "pg";
import { txAcceso } from "./acceso-db";
import { tarjetaDe } from "./cobros";
import { soloLectura } from "./vista-equipo";
import { decirRonda, decirSinPagar } from "./mesa-qr-cobro";
import { CAMBIO, deLaBase, leerCuenta, no, NO_EXISTE, rondasDe, type Cuenta, type Res, type Ronda } from "./mesa-qr-lee";

/* C-11b · Las mesas, desde el panel: encender (solo Pro), poner mesas y cambiar su código, aceptar rondas, quitar un plato y cerrar una cuenta que no se pagó en la app. La base mira cada paso (1490). */
const ID = /^\d{1,18}$/;
const texto = (x: unknown, lo: number, hi: number) => { const t = String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim(); return t.length >= lo && t.length <= hi ? t : null; };
const MOTIVO = no("Escribe el motivo, de 3 a 300 letras.", "Write the reason, 3 to 300 characters.");
const conBase = async <T>(f: () => Promise<T>): Promise<T | { ok: false; msg: { es: string; en: string } }> => { try { return await f(); } catch (e) { const d = deLaBase(e); if (d) return d; throw e; } };

export type MesaPanel = { id: string; nombre: string; codigo: string | null /* null: lo mira el equipo de To'Latino */; activa: boolean; cuenta: string | null };
export async function mesasDe(negocio: string): Promise<{ activo: boolean; pausa: string | null; pro: boolean; mesas: MesaPanel[] }> {
  return txAcceso({ negocio }, async (c) => {
    const a = (await c.query<{ activo: boolean; pausa: string | null; pro: boolean }>(`select coalesce(a.activo, false) as activo, a.pausa_equipo as pausa, coalesce(s.plan, 'free') = 'pro' as pro from businesses b left join mesa_ajustes a on a.business_id = b.id left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0]!;
    return { ...a, mesas: (await c.query<MesaPanel>(`select m.id::text, m.nombre, case when $2::boolean then null else m.codigo end as codigo, m.activa, (select q.id::text from mesa_cuentas q where q.mesa_id = m.id and q.estado = 'abierta') as cuenta from salon_mesas m where m.business_id = $1 order by m.activa desc, length(m.nombre), m.nombre limit 400`, [negocio, soloLectura()])).rows };
  });
}
export async function encenderMesas(negocio: string, actorId: string, activo: boolean): Promise<Res> {
  if (activo && !(await tarjetaDe(negocio)).cuenta) return no("Primero conecta tu cuenta de cobro en Cobros.", "First connect your payout account in Payments.");
  return txAcceso({ negocio }, async (c): Promise<Res> => {
    const b = (await c.query<{ pro: boolean; ok: boolean }>(`select coalesce(s.plan, 'free') = 'pro' as pro, b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.mesa_qr', b.city_id) as ok from businesses b left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
    if (activo && !b?.ok) return no("Esto todavía no está disponible para tu negocio.", "This isn’t available for your business yet.");
    if (activo && !b?.pro) return no("El QR de la mesa va con el plan Pro.", "Table QR comes with the Pro plan.");
    await c.query(`insert into mesa_ajustes (business_id, city_id, activo, updated_by) select b.id, b.city_id, $2, $3::uuid from businesses b where b.id = $1 on conflict (business_id) do update set activo = excluded.activo, updated_by = excluded.updated_by`, [negocio, activo, actorId]);
    return { ok: true };
  });
}
const REPETIDA = no("Ya tienes una mesa con ese nombre.", "You already have a table with that name.");
export async function guardarMesa(negocio: string, actorId: string, x: { id?: string | null; nombre?: string; activa?: boolean; codigoNuevo?: boolean }): Promise<Res<{ id: string }>> {
  const nombre = x.nombre === undefined ? undefined : texto(x.nombre, 1, 20);
  if (nombre === null || (!x.id && !nombre)) return no("Ponle un nombre a la mesa, de 1 a 20 letras.", "Name the table, 1 to 20 characters.");
  if (x.id && !ID.test(String(x.id))) return NO_EXISTE;
  try {
    return await txAcceso({ negocio }, async (c): Promise<Res<{ id: string }>> => {
      if (!x.id) return { ok: true, id: (await c.query<{ id: string }>(`insert into salon_mesas (business_id, city_id, nombre, codigo, updated_by) select b.id, b.city_id, $2, mesa_codigo(), $3::uuid from businesses b where b.id = $1 returning id::text`, [negocio, nombre, actorId])).rows[0]!.id };
      const m = (await c.query<{ id: string }>(`select id::text from salon_mesas where id = $1::bigint and business_id = $2 for update`, [x.id, negocio])).rows[0];
      if (!m) return NO_EXISTE;
      if (x.activa === false && (await c.query(`select 1 from mesa_cuentas where mesa_id = $1::bigint and estado = 'abierta'`, [m.id])).rowCount) return no("Esa mesa tiene una cuenta abierta. Ciérrala primero.", "That table has an open check. Close it first.");
      // Q7 · Con el código nuevo, el viejo deja de valer en ese momento. La cuenta abierta sigue.
      await c.query(`update salon_mesas set nombre = coalesce($2, nombre), activa = coalesce($3, activa), codigo = case when $4::boolean then mesa_codigo() else codigo end, codigo_at = case when $4::boolean then now() else codigo_at end, updated_by = $5::uuid where id = $1::bigint`, [m.id, nombre ?? null, x.activa ?? null, x.codigoNuevo === true, actorId]);
      return { ok: true, id: m.id };
    });
  } catch (e) { if ((e as { code?: string }).code === "23505") return REPETIDA; const d = deLaBase(e); if (d) return d; throw e; }
}

/* Mesas ahora: las abiertas y las que quedaron sin pagar. */
export async function cuentasDe(negocio: string): Promise<Cuenta[]> {
  return txAcceso({ negocio }, async (c) => {
    const L = (await c.query<{ id: string }>(`select id::text from mesa_cuentas where business_id = $1 and estado in ('abierta', 'sin_pagar') order by (estado = 'abierta') desc, mesa_cuentas.id desc limit 100`, [negocio])).rows, R: Cuenta[] = [];
    for (const x of L) R.push((await leerCuenta(c, x.id))!);
    return R;
  });
}
export type CuentaNegocio = { c: Cuenta; rondas: Ronda[]; pagos: { op: string | null; quien: string | null; monto: number; propina: number; estado: string; devuelto: number }[] };
export async function cuentaDelNegocio(negocio: string, id: string): Promise<CuentaNegocio | null> {
  if (!ID.test(String(id))) return null;
  return txAcceso({ negocio }, async (c) => {
    const q = await leerCuenta(c, id);
    if (!q || q.biz !== negocio || (await c.query(`select 1 from mesa_cuentas mc where mc.id = $2::bigint and mc.estado <> 'abierta' and ${DE_ANTES("coalesce(mc.cerrada_at, mc.created_at)")}`, [negocio, id])).rowCount) return null;
    const pagos = (await c.query<CuentaNegocio["pagos"][number]>(`select o.number as op, u.first_name as quien, g.monto_cents as monto, g.tip_cents as propina, g.estado, coalesce((select sum(p.refunded_cents)::int from payments p where p.operation_id = g.operation_id), 0) as devuelto from mesa_pagos g left join operations o on o.id = g.operation_id left join users u on u.id = g.user_id and u.status <> 'deleted' where g.cuenta_id = $1::bigint and g.estado <> 'fallo' order by g.id`, [id])).rows;
    const R = await rondasDe(c, id, null);
    // La vista del equipo, solo lectura: ni quiénes, ni sus notas, ni sus alergias.
    if (soloLectura()) return { c: q, rondas: R.map((r) => ({ ...r, quien: null, alergias: null, lineas: r.lineas.map((l) => ({ ...l, nota: null })) })), pagos: pagos.map((p) => ({ ...p, quien: null })) };
    return { c: q, rondas: R, pagos };
  });
}
const PASO = { aceptar: "aceptada", rechazar: "rechazada", preparar: "preparando", servir: "servida" } as const;
export async function pasoRonda(negocio: string, ronda: string, paso: string, motivo?: string): Promise<Res> {
  const e = Object.hasOwn(PASO, paso) ? PASO[paso as keyof typeof PASO] : null, m = e === "rechazada" ? texto(motivo, 3, 300) : null;
  if (!e || !ID.test(String(ronda))) return NO_EXISTE;
  if (e === "rechazada" && !m) return MOTIVO;
  const r = await conBase(() => txAcceso({ negocio }, async (c): Promise<Res> => ((await c.query(`update mesa_rondas set estado = $3, motivo = coalesce($4, motivo) where id = $1::bigint and business_id = $2 and estado <> $3`, [ronda, negocio, e, m])).rowCount ? { ok: true } : CAMBIO)));
  if (r.ok && (e === "aceptada" || e === "rechazada")) await decirRonda(ronda).catch(() => undefined);
  return r;
}
export async function quitarPlato(negocio: string, actorId: string, linea: string, motivo: string): Promise<Res> {
  const m = texto(motivo, 3, 300);
  if (!ID.test(String(linea))) return NO_EXISTE;
  if (!m) return MOTIVO;
  return conBase(() => txAcceso({ negocio }, async (c): Promise<Res> => ((await c.query(`update mesa_lineas l set quitada_at = now(), quitada_por = $3::uuid, quitada_porque = $4 from mesa_cuentas q where l.id = $1::bigint and q.id = l.cuenta_id and q.business_id = $2 and l.quitada_at is null`, [linea, negocio, actorId, m])).rowCount ? { ok: true } : CAMBIO)));
}
/* Q6 · Lo que no se pagó en la app: pagó en persona, se fue sin pagar, o se le perdona. Aquí no se cobra ni se devuelve nada. */
export async function cerrarCuenta(negocio: string, actorId: string, id: string, como: string, motivo = ""): Promise<Res> {
  if (!ID.test(String(id)) || !["en_persona", "sin_pagar", "perdonada"].includes(como)) return NO_EXISTE;
  const m = como === "en_persona" ? texto(motivo, 1, 300) : texto(motivo, 3, 300);
  if (como !== "en_persona" && !m) return MOTIVO;
  const r = await conBase(() => txAcceso({ negocio }, (c) => cerrarEn(c, id, (q) => q.biz === negocio, como, actorId, m)));
  if (r.ok && como === "sin_pagar") await decirSinPagar((r as { q: Cuenta }).q, false).catch(() => undefined);
  return r.ok ? { ok: true } : r;
}
export async function cerrarEn(c: PoolClient, id: string, suya: (q: Cuenta) => boolean, como: string, actorId: string, motivo: string | null): Promise<Res<{ q: Cuenta }>> {
  const q = await leerCuenta(c, id, true);
  if (!q || !suya(q)) return NO_EXISTE;
  return (await c.query(`update mesa_cuentas set estado = $2, cerrada_por = $3::uuid, motivo = $4 where id = $1::bigint and estado in ('abierta', 'sin_pagar') and estado <> $2`, [id, como, actorId, motivo])).rowCount ? { ok: true, q } : CAMBIO;
}
