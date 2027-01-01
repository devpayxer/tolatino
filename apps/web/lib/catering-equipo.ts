import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { cerrarCatering } from "./catering-cobro";
import { pausarSemanaEquipo, reanudarSemanaEquipo } from "./chef-semana";
import { NUM_CAT, type Clase, type Resto } from "./catering-comun";
import { alCliente, CAMBIO, ev, leer, leerSuelta, no, NO_EXISTE, alNegocio, type Res, type Sol } from "./catering-lee";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* C-8a y C-8b · Los eventos con comida desde el Super Admin (Negocios 360° › Lo que vende): lo que ofrece un negocio, sus solicitudes y cancelar una, con motivo. El equipo ve la clase, la fecha, las
   personas, la zona y el dinero; nunca la dirección exacta, las alergias, las notas ni quién lo pidió. Cancelar devuelve todo lo pagado: pide retirar en Negocios y aprobar en Transacciones, la ciudad de
   su rol, y que no sea de un negocio o una persona suya. Devolver una parte va por Transacciones, como todo (lib/devolver-equipo.ts). */
const SUYO = no("Es de un negocio o de una cuenta tuya: lo cancela otra persona del equipo.", "It belongs to a business or account of yours: another team member cancels it.");
export type CateringAdmin = { numero: string; clase: Clase; st: string; det: string | null; cuando: string; personas: number; zona: string; total: number; deposito: number; resto: Resto; pagado: number; devuelto: number; plazo: string | null; versiones: number; pidio: string };
export type Catering360 = { clases: { clase: Clase; ciudad: boolean; permiso: boolean; activo: boolean; min: number; max: number; depositoPct: number; plazoDias: number; platos: number }[]; eventos: CateringAdmin[]; semanas: SemanaAdmin[] };
export type SemanaAdmin = { id: string; origen: string; estado: string; motivo: string | null; total: number; fallos: number; visitas: number; ultimo: string | null };
export async function catering360(negocio: string): Promise<Catering360> {
  const S = { sistema: "catering" } as const;
  const clases = (await qAcceso<Catering360["clases"][number]>(S,
    `select a.clase, flag_en_ciudad(catering_flag(a.clase), a.city_id) as ciudad, catering_permiso(a.business_id, a.clase) as permiso, a.activo, a.min_personas as min, a.max_personas as max, a.deposito_pct as "depositoPct", a.plazo_dias as "plazoDias",
            (select count(*)::int from catering_platos p where p.business_id = a.business_id and p.clase = a.clase and p.ofrece) as platos from catering_ajustes a where a.business_id = $1 order by a.clase`, [negocio])).rows;
  const eventos = (await qAcceso<CateringAdmin>(S,
    `select o.number as numero, e.clase, o.status as st, o.status_detail as det, to_char(o.scheduled_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as cuando, o.party_size as personas, e.zona, coalesce(o.total_cents, 0) as total, coalesce(o.deposit_cents, 0) as deposito, e.resto,
            catering_pagado(o.id) as pagado, coalesce((select sum(p.refunded_cents) from payments p where p.operation_id = o.id), 0)::int as devuelto, to_char(e.plazo_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as plazo,
            (select count(*)::int from catering_propuestas q where q.operation_id = o.id) as versiones, to_char(o.sent_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as pidio
       from catering_eventos e join operations o on o.id = e.operation_id join cities c on c.id = e.city_id where e.business_id = $1 order by (o.status in ('pending', 'change_proposed', 'confirmed')) desc, o.scheduled_at desc, o.id desc limit 40`, [negocio])).rows;
  // C-8b · Los chefs de cada semana: cómo va cada plan y el último cobro. Sin quién.
  const semanas = (await qAcceso<SemanaAdmin>(S,
    `select w.id::text, o.number as origen, w.estado, w.motivo, w.total_cents as total, w.fallos, (select count(*)::int from catering_eventos e join operations x on x.id = e.operation_id where e.semana_id = w.id and x.status in ('confirmed', 'done')) as visitas,
            (select to_char(max(p.captured_at) at time zone c.timezone, 'YYYY-MM-DD HH24:MI') from catering_eventos e join payments p on p.operation_id = e.operation_id where e.semana_id = w.id and p.status in ('captured', 'partially_refunded')) as ultimo
       from chef_semanas w join operations o on o.id = w.origen_id join cities c on c.id = w.city_id where w.business_id = $1 order by (w.estado = 'terminado'), w.id desc limit 40`, [negocio])).rows;
  return { clases, eventos, semanas };
}
export async function cancelarCateringEquipo(s: Staff, x: { numero: string; motivo: unknown }): Promise<Res> {
  if (!s.puede("neg", "retirar") || !s.puede("tx", "aprobar")) return no("Tu rol no cancela eventos con dinero.", "Your role does not cancel events with money.");
  const numero = String(x?.numero ?? ""), m = String(x?.motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (m.length < 3 || m.length > 300) return no("Escribe el motivo, de 3 a 300 letras.", "Write the reason, 3 to 300 characters.");
  if (!NUM_CAT.test(numero)) return NO_EXISTE;
  const o = await leerSuelta(numero);
  if (!o || (s.ciudadesRol.length && !s.ciudadesRol.includes(o.city))) return no("Ese evento no existe o no es de tus ciudades.", "That event does not exist or is not in your cities.");
  const suyo = await txAcceso({ sistema: "catering" }, async (c): Promise<typeof SUYO | null> => {
    if (await esSuNegocio(c, s.id, o.biz)) return SUYO;
    if (await esSuPersona(c, s.id, o.uid)) return SUYO;
    return null;
  });
  if (suyo) return suyo;
  const anota = (c: Parameters<typeof auditar>[0]) => auditar(c, { actor: s.id, action: "catering.cancelar_equipo", targetKind: "operation", targetId: o.id, city: o.city, before: { estado: o.st, pagado: o.pagado }, after: { estado: "cancelled", queda: 0 }, reason: m });
  if (o.st === "confirmed") { const r = await cerrarCatering(numero, { por: "equipo", actorId: s.id, motivo: m, alGuardar: anota }); return r.ok ? { ok: true } : r; }
  // Todavía sin dinero: solo se cierra.
  const v = await txAcceso({ sistema: "catering" }, async (c): Promise<Sol | null> => {
    const z = await leer(c, { sistema: "catering" }, numero, true);
    if (!z || !["pending", "change_proposed"].includes(z.st)) return null;
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = 'admin', cancelled_at = now(), cancel_reason = 'catering', details = details || jsonb_build_object('motivo', $2::text), respond_by = null, updated_at = now() where id = $1::bigint`, [z.id, m]);
    await ev(c, z.id, "cancelled", "admin", s.id);
    await anota(c);
    return z;
  });
  if (!v) return CAMBIO;
  await alCliente(v, "cat_cancelado_negocio", { motivo: m, dinero: "" });
  await alNegocio(v, "biz_cat_cx", {});
  return { ok: true };
}
/* C-8b · Pausar un chef de cada semana (cancela y devuelve lo que falta) o soltar esa pausa: entonces la persona decide si sigue, con el precio de hoy. Mismas puertas que cancelar. */
export async function pausaSemanaEquipo(s: Staff, x: { id: string; pausar: boolean; motivo: unknown }): Promise<Res> {
  if (!s.puede("neg", "retirar") || !s.puede("tx", "aprobar")) return no("Tu rol no pausa planes con dinero.", "Your role does not pause plans with money.");
  const id = String(x?.id ?? ""), m = String(x?.motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (m.length < 3 || m.length > 300) return no("Escribe el motivo, de 3 a 300 letras.", "Write the reason, 3 to 300 characters.");
  const w = /^\d{1,18}$/.test(id) ? (await qAcceso<{ biz: string; uid: string; city: string; estado: string; motivo: string | null }>({ sistema: "catering" }, `select business_id as biz, user_id::text as uid, city_id as city, estado, motivo from chef_semanas where id = $1::bigint`, [id])).rows[0] : null;
  if (!w || (s.ciudadesRol.length && !s.ciudadesRol.includes(w.city))) return no("Ese plan no existe o no es de tus ciudades.", "That plan does not exist or is not in your cities.");
  const suyo = await txAcceso({ sistema: "catering" }, async (c): Promise<typeof SUYO | null> => {
    if (await esSuNegocio(c, s.id, w.biz)) return SUYO;
    if (await esSuPersona(c, s.id, w.uid)) return SUYO;
    return null;
  });
  if (suyo) return suyo;
  const anota = (c: Parameters<typeof auditar>[0]) => auditar(c, { actor: s.id, action: x.pausar ? "chef.pausar_equipo" : "chef.soltar_equipo", targetKind: "business", targetId: w.biz, city: w.city, before: { plan: id, seguia: w.estado === "activo" }, after: { plan: id, pausado_por_el_equipo: x.pausar === true }, reason: m });
  return x.pausar ? pausarSemanaEquipo(id, { actorId: s.id, motivo: m, anota }) : reanudarSemanaEquipo(id, anota);
}
