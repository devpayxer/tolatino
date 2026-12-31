import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { cerrarEn } from "./mesa-qr-panel";
import { cuentaSuelta, deLaBase, no, NO_EXISTE, SIS, type Estado, type Res, type Suma } from "./mesa-qr-lee";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* C-11b · El QR de la mesa desde el Super Admin (Negocios 360° › Lo que vende): cómo lo tiene un negocio, sus cuentas, pausarlo y perdonar una cuenta sin pagar (la que no deja pedir a alguien ahí). Con motivo,
   de sus ciudades y nunca de un negocio o de una persona suya. Ve la mesa, el dinero y cuántos eran; nunca el código, quiénes, qué pidieron ni las alergias. Devolver un pago va por Transacciones (MQ-…), como todo. */
const SUYO = no("Es de un negocio o de una cuenta tuya: lo hace otra persona del equipo.", "It belongs to a business or account of yours: another team member does it.");
export type CuentaAdmin = { id: string; mesa: string; estado: Estado; motivo: string | null; abierta: string; personas: number; pagos: number; suma: Suma };
export type Mesas360 = { ciudad: boolean; pro: boolean; activo: boolean; pausa: string | null; mesas: number; cuentas: CuentaAdmin[] };
export async function mesas360(negocio: string): Promise<Mesas360> {
  const a = (await qAcceso<Omit<Mesas360, "cuentas">>(SIS,
    `select flag_en_ciudad('comida.mesa_qr', b.city_id) as ciudad, coalesce(s.plan, 'free') = 'pro' as pro, coalesce(a.activo, false) as activo, a.pausa_equipo as pausa, (select count(*)::int from salon_mesas m where m.business_id = b.id and m.activa) as mesas
       from businesses b left join mesa_ajustes a on a.business_id = b.id left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!a) return { ciudad: false, pro: false, activo: false, pausa: null, mesas: 0, cuentas: [] };
  const cuentas = (await qAcceso<CuentaAdmin>(SIS,
    `select q.id::text, mesa_nombre(q.mesa_id) as mesa, q.estado, q.motivo, to_char(q.created_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as abierta, x.personas, (select count(*)::int from mesa_pagos g where g.cuenta_id = q.id and g.estado = 'pagado') as pagos,
            jsonb_build_object('sub', s.sub, 'tax', s.tax, 'total', s.total, 'pagado', s.pagado, 'falta', s.falta) as suma
       from (select * from mesa_cuentas where business_id = $1 order by (estado in ('abierta', 'sin_pagar')) desc, mesa_cuentas.id desc limit 40) q join cities c on c.id = q.city_id cross join lateral mesa_suma(q.id) s cross join lateral mesa_cuantos(q.id) x`, [negocio])).rows;
  return { ...a, cuentas };
}
const motivoDe = (x: unknown) => { const m = String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim(); return m.length >= 3 && m.length <= 300 ? m : null; };
const MOTIVO = no("Escribe el motivo, de 3 a 300 letras.", "Write the reason, 3 to 300 characters."), ROL = no("Tu rol no hace esto.", "Your role does not do this.");
export async function pausarMesasEquipo(s: Staff, x: { negocio: string; pausar: boolean; motivo: unknown }): Promise<Res> {
  if (!s.puede("neg", "retirar")) return ROL;
  const m = motivoDe(x?.motivo);
  if (!m) return MOTIVO;
  return txAcceso({ equipo: s.id }, async (c): Promise<Res> => {
    const b = (await c.query<{ id: string; city: string; pausa: string | null }>(`select b.id, b.city_id as city, a.pausa_equipo as pausa from businesses b left join mesa_ajustes a on a.business_id = b.id where b.id = $1`, [String(x?.negocio ?? "")])).rows[0];
    if (!b || (s.ciudadesRol.length && !s.ciudadesRol.includes(b.city))) return no("Ese negocio no existe o no es de tus ciudades.", "That business does not exist or is not in your cities.");
    if (await esSuNegocio(c, s.id, b.id)) return SUYO;
    await c.query(`insert into mesa_ajustes (business_id, city_id, pausa_equipo, updated_by) values ($1, $2, $3, $4::uuid) on conflict (business_id) do update set pausa_equipo = excluded.pausa_equipo, updated_by = excluded.updated_by`, [b.id, b.city, x.pausar === true ? m : null, s.id]);
    await auditar(c, { actor: s.id, action: x.pausar === true ? "mesa.pausar_equipo" : "mesa.soltar_equipo", targetKind: "business", targetId: b.id, city: b.city, before: { pausa: b.pausa }, after: { pausa: x.pausar === true ? m : null }, reason: m });
    return { ok: true };
  });
}
/* Q6 · Perdonar: la cuenta deja de estar sin pagar y esa persona vuelve a poder pedir ahí. No mueve dinero. */
export async function perdonarCuentaEquipo(s: Staff, x: { cuenta: string; motivo: unknown }): Promise<Res> {
  if (!s.puede("neg", "retirar")) return ROL;
  const id = String(x?.cuenta ?? ""), m = motivoDe(x?.motivo), q = await cuentaSuelta(id);
  if (!m) return MOTIVO;
  if (!q || (s.ciudadesRol.length && !s.ciudadesRol.includes(q.city))) return NO_EXISTE;
  if (q.estado !== "sin_pagar") return no("Solo se perdona una cuenta que quedó sin pagar.", "Only a check that was left unpaid can be forgiven.", { cambio: true });
  try {
    return await txAcceso({ equipo: s.id }, async (c): Promise<Res> => {
      if (await esSuNegocio(c, s.id, q.biz)) return SUYO;
      for (const p of (await c.query<{ u: string }>(`select user_id::text as u from mesa_personas where cuenta_id = $1::bigint`, [id])).rows) {
        if (await esSuPersona(c, s.id, p.u)) return SUYO;
      }
      const r = await cerrarEn(c, id, (z) => z.estado === "sin_pagar", "perdonada", s.id, "Perdonada por To'Latino"); // el motivo del equipo queda solo en la auditoría: esto lo lee el negocio
      if (!r.ok) return r;
      await auditar(c, { actor: s.id, action: "mesa.perdonar", targetKind: "business", targetId: q.biz, city: q.city, before: { cuenta: id, falta: q.suma.falta }, after: { estado: "perdonada" }, reason: m });
      return { ok: true };
    });
  } catch (e) { const d = deLaBase(e); if (d) return d; throw e; }
}
