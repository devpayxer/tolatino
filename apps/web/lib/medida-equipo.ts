import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { db } from "./db";
import { alCliente, alNegocio, errorMedida, type NoMedida } from "./medida";
import type { EstadoMedida } from "./medida-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* C-7c · El pastel a la medida desde el Super Admin (Negocios 360° › Lo que vende): los pedidos de precio de un negocio y cerrar uno, con motivo. El equipo ve el pastel, las porciones, las fechas, el precio y
   cómo va; nunca quién lo pidió, la idea, las alergias ni las fotos. Cerrar no mueve dinero (nada se ha cobrado): pide retirar en Negocios, la ciudad de su rol y que no sea de un negocio o una persona suya. */
type Bi = { es: string; en: string };
const no = (es: string, en: string): NoMedida => ({ ok: false, msg: { es, en } });
export type MedidaAdmin = { id: string; estado: EstadoMedida; nombre: Bi; porciones: number; fecha: string; pidio: string; cents: number | null; vence: string | null; numero: string | null };
export async function medida360(negocio: string): Promise<{ ciudad: boolean; mes: number; ofrece: number; pedidos: MedidaAdmin[] }> {
  const n = (await qAcceso<{ ciudad: boolean; mes: number; ofrece: number }>({ sistema: "medida" }, `select flag_en_ciudad('comida.pastel_medida', b.city_id) as ciudad, (select count(*)::int from medidas m where m.business_id = b.id and m.created_at >= date_trunc('month', now() at time zone c.timezone) at time zone c.timezone) as mes,
       (select count(*)::int from medida_pasteles p where p.business_id = b.id and p.retirado_at is null and p.activo) as ofrece from businesses b join cities c on c.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  const pedidos = (await qAcceso<MedidaAdmin>({ sistema: "medida" },
    `select m.id::text, case when m.estado = 'precio' and v.id is null then 'vencida' else m.estado end as estado, m.nombre, m.porciones, m.fecha::text as fecha, to_char(m.updated_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as pidio, u.cents, to_char(least(u.vale_hasta, m.corte) at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as vence, o.number as numero
       from medidas m join cities c on c.id = m.city_id left join operations o on o.id = m.operation_id left join lateral medida_precio_vigente(m.id) v on true left join lateral (select p.cents, p.vale_hasta from medida_precios p where p.medida_id = m.id order by p.id desc limit 1) u on true
      where m.business_id = $1 order by (m.estado in ('pidiendo', 'precio')) desc, m.created_at desc, m.id limit 40`, [negocio])).rows;
  return { ciudad: n?.ciudad === true, mes: n?.mes ?? 0, ofrece: n?.ofrece ?? 0, pedidos };
}
export async function cerrarMedida(s: Staff, x: { id: string; motivo: unknown }): Promise<{ ok: true } | NoMedida> {
  if (!s.puede("neg", "retirar")) return no("Tu rol no cierra pedidos de precio.", "Your role does not close price requests.");
  const m = String(x?.motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (m.length < 3 || m.length > 300) return no("Escribe el motivo, de 3 a 300 letras.", "Write the reason, 3 to 300 characters.");
  if (!/^[0-9a-f-]{36}$/i.test(String(x?.id))) return no("Ese pedido de precio no existe.", "That price request does not exist.");
  let r: { ok: true } | NoMedida;
  try {
    r = await txAcceso({ sistema: "medida" }, async (c): Promise<{ ok: true } | NoMedida> => {
      const v = (await c.query<{ estado: string; biz: string; uid: string; city: string }>(`select estado, business_id as biz, user_id::text as uid, city_id as city from medidas where id = $1::uuid and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [x.id, s.ciudadesRol])).rows[0];
      if (!v) return no("Ese pedido de precio no existe o no es de tus ciudades.", "That price request does not exist or is not in your cities.");
      if ((await esSuNegocio(c, s.id, v.biz)) || (await esSuPersona(c, s.id, v.uid))) return no("Es de un negocio o de una cuenta tuya: lo cierra otra persona del equipo.", "It belongs to a business or account of yours: another team member closes it.");
      if (v.estado === "cerrada") return { ok: true };
      if (v.estado !== "pidiendo" && v.estado !== "precio") return no("Ese pedido de precio ya no está abierto.", "That price request is no longer open.");
      await c.query(`update medidas set estado = 'cerrada', cerrada_por = $2::uuid, cerrada_motivo = $3 where id = $1::uuid`, [x.id, s.id, m]);
      await auditar(c, { actor: s.id, action: "medida.cerrar_equipo", targetKind: "medida", targetId: x.id, city: v.city, before: { estado: v.estado === "precio" ? "con precio" : "espera precio" }, after: { estado: "cerrado" }, reason: m });
      return { ok: true };
    });
  } catch (e) { const f = errorMedida(e); if (f) return f; throw e; }
  if (!r.ok) return r;
  await alCliente(x.id, "med_cerrada", `med_cerrada:${x.id}`);
  await alNegocio(x.id, "biz_med_cerrada", `biz_med_cerrada:${x.id}`);
  return { ok: true };
}
/* Para la ayuda y El Compa: si su ciudad lo tiene encendido. */
export const pastelEnCiudad = async (ciudad: string): Promise<boolean> => (await db().query<{ si: boolean }>(`select flag_en_ciudad('comida.pastel_medida', $1) as si`, [ciudad])).rows[0]?.si === true;
