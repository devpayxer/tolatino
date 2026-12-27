import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { errorCamion, ID, seguir, SIS, VISTA, type NoCamion } from "./camion";
import { MOTIVO_MAX, type ParadaVista } from "./camion-comun";
import { diaTexto } from "./encargos-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* C-9 (LM; base 1433) · Los camiones desde el Super Admin (Negocios 360° › Lo que vende): sus paradas, los pedidos de cada una y cancelar una con motivo. Cancelarla devuelve todo a quien pidió, así que es permiso de
   dinero (Transacciones › aprobar); queda en la auditoría y se avisa al negocio. El equipo ve cuántos pedidos hay, nunca de quién. */
type R = { ok: true } | NoCamion;
const no = (es: string, en: string): NoCamion => ({ ok: false, msg: { es, en } });
export type ParadaAdmin = ParadaVista & { pedidos: number; devueltos: number; motivo: string | null; equipo: boolean; seFueAntes: boolean; cobrado: number; hitos: { publico: string; pregunto: string | null; tarde: string | null; llego: string | null; cerro: string } };
const H = (x: string) => `to_char(${x} at time zone c.timezone, 'YYYY-MM-DD HH24:MI')`;
export type Camion360 = { es: boolean; ciudad: boolean; permiso: boolean; vivas: number; paradas: ParadaAdmin[] };
export async function camion360(negocio: string): Promise<Camion360> {
  const b = (await qAcceso<{ es: boolean; ciudad: boolean; permiso: boolean }>(SIS, `select b.subcategory_ids && array['NEG-FOOD-06', 'NEG-FOOD-07']::text[] as es, flag_en_ciudad('comida.camion', b.city_id) as ciudad, camion_permiso(b.id) as permiso from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!b) return { es: false, ciudad: false, permiso: false, vivas: 0, paradas: [] };
  const paradas = (await qAcceso<ParadaAdmin>(SIS, `select ${VISTA}, p.motivo, p.cancelo_equipo as equipo, coalesce(p.se_fue_at < p.hasta, false) as "seFueAntes", (select count(*)::int from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = p.id and (camion_vivo(o.status) or o.status = 'done')) as pedidos,
      (select count(*)::int from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = p.id and o.status = 'cancelled') as devueltos,
      (select coalesce(sum(o.total_cents), 0)::int from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = p.id and o.status in ('confirmed', 'done')) as cobrado,
      json_build_object('publico', ${H("p.created_at")}, 'pregunto', ${H("p.pregunta_at")}, 'tarde', ${H("p.tarde_at")}, 'llego', ${H("p.llego_at")}, 'cerro', ${H("p.updated_at")}) as hitos
    from camion_paradas p join cities c on c.id = p.city_id where p.business_id = $1 order by (p.estado in ('publicada', 'aqui')) desc, p.desde desc limit 20`, [negocio])).rows;
  return { ...b, vivas: paradas.filter((p) => p.estado === "publicada" || p.estado === "aqui").length, paradas };
}
export async function cancelarParadaEquipo(s: Staff, x: { parada: string; motivo: unknown }): Promise<R> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no devuelve dinero (es el permiso de dinero).", "Your role does not refund money (it's the money permission).");
  const m = String(x?.motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (m.length < 3 || m.length > MOTIVO_MAX) return no(`Escribe el motivo, de 3 a ${MOTIVO_MAX} letras.`, `Write the reason, 3 to ${MOTIVO_MAX} characters.`);
  if (!ID.test(String(x?.parada))) return no("Esa parada no existe.", "That stop does not exist.");
  let r: { ok: true; biz: string; lugar: string; dia: string } | NoCamion;
  try {
    r = await txAcceso({ equipo: s.id }, async (c) => {
      const p = (await c.query<{ biz: string; city: string; estado: string; lugar: string; dia: string }>(`select business_id as biz, city_id as city, estado, lugar, dia::text as dia from camion_paradas where id = $1::bigint and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [x.parada, s.ciudadesRol])).rows[0];
      if (!p) return no("Esa parada no existe o no es de tus ciudades.", "That stop does not exist or is not in your cities.");
      if (await esSuNegocio(c, s.id, p.biz)) return no("Es de un negocio tuyo: lo hace otra persona del equipo.", "It belongs to a business of yours: another team member does it.");
      const U = (await c.query<{ u: string }>(`select distinct o.user_id::text as u from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = $1::bigint and o.user_id is not null`, [x.parada])).rows.map((y) => y.u);
      if (await esSuPersona(c, s.id, ...U)) return no("Hay un pedido de tu cuenta en esa parada: la cancela otra persona del equipo.", "There is an order from your account at that stop: another team member cancels it.");
      if (p.estado !== "publicada" && p.estado !== "aqui") return no("Esa parada ya se cerró.", "That stop is already closed.");
      await c.query(`update camion_paradas set estado = 'cancelada', motivo = $2 where id = $1::bigint`, [x.parada, m]);
      await auditar(c, { actor: s.id, action: "camion.cancelar_equipo", targetKind: "camion_parada", targetId: x.parada, city: p.city, before: { lugar: p.lugar }, after: { cancelada: true }, reason: m });
      return { ok: true as const, biz: p.biz, lugar: p.lugar, dia: p.dia };
    });
  } catch (e) { const y = errorCamion(e); if (y) return { ok: false, msg: y }; throw e; }
  if (!r.ok) return r;
  await (await import("./avisos")).avisarNegocio(r.biz, "biz_cam_equipo", { lugar: r.lugar, dia: diaTexto(r.dia), motivo: m }, { href: `/panel/${r.biz}/paradas`, unaVez: `biz_cam_equipo:${x.parada}` });
  await seguir(x.parada);
  return { ok: true };
}
