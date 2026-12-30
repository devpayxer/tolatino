import "server-only";
import type { Staff } from "./admin";
import { auditar } from "./admin";
import { qAcceso } from "./acceso-db";
import { Fallos } from "./barrido-uno";
import { db, tx } from "./db";
import type { NoFogon } from "./fogon";
import { cancelarPedidos, vivos } from "./fogon-panel";
import { ventasDeNegocio, type VentaPanel } from "./fogon-panel-lee";
import { leerMotivoCxEq } from "./pedido-cancelar-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* F-3 (plan docs/diseno/plan/fogon-f3.md) · El Fogón desde el Super Admin (Negocios 360° › Lo que vende): ver las ventas de un negocio y cancelar una, con motivo. Cancelar devuelve el dinero a todos:
   pide el permiso de dinero (tx:aprobar), la ciudad de su rol y que ni el negocio ni ningún pedido de la venta sea suyo. Marca primero y cancela pedido por pedido; lo que quede lo termina el barrido. */
type Bi = { es: string; en: string };
const PUBLICADA: Record<string, string> = { programada: "publicada", cerrada: "cerrada", borrador: "borrador" };
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });
export type { VentaPanel };
/* Negocios 360°: si su ciudad lo tiene encendido y sus ventas. */
export const fogon360 = async (negocio: string): Promise<{ ciudad: boolean; ventas: VentaPanel[] }> => ({
  ciudad: (await db().query<{ si: boolean }>(`select flag_en_ciudad('comida.fogon', city_id) as si from businesses where id = $1`, [negocio])).rows[0]?.si === true, ventas: await ventasFogonAdmin(negocio) });
export const ventasFogonAdmin = async (negocio: string): Promise<VentaPanel[]> => (await ventasDeNegocio(negocio)).filter((v) => v.estado !== "borrador");

export async function cancelarVentaEquipo(s: Staff, x: { venta: string; motivo: unknown; texto?: unknown }): Promise<{ ok: true; pedidos: number; faltan: number } | NoFogon> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela ventas con pedidos cobrados (es el permiso de dinero).", "Your role does not cancel sales with paid orders (it's the money permission).");
  const mo = leerMotivoCxEq(x?.motivo, x?.texto);
  if (!mo.ok) return { ok: false, msg: mo.msg as Bi };
  if (!/^\d{1,18}$/.test(String(x?.venta))) return no("Esa venta no existe.", "That sale does not exist.");
  const r = await tx(async (c): Promise<{ ok: true } | NoFogon> => {
    const f = (await c.query<{ estado: string; city: string; biz: string; por: string | null; equipo: boolean }>(`select estado, city_id as city, business_id as biz, cancelada_por::text as por, cancelada_equipo as equipo from fogones where id = $1::bigint and estado <> 'borrador' and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [x.venta, s.ciudadesRol])).rows[0];
    if (!f) return no("Esa venta no existe o no es de tus ciudades.", "That sale does not exist or is not in your cities.");
    if (await esSuNegocio(c, s.id, f.biz)) return no("Esa venta es de un negocio tuyo: la cancela otra persona del equipo.", "That sale belongs to a business of yours: another team member cancels it.");
    if (f.estado === "cancelada") return { ok: true };
    // De quién son los pedidos y los carritos que se están pagando: nadie se devuelve a sí mismo.
    const U = (await c.query<{ u: string }>(`select distinct user_id::text as u from fogon_apartados where fogon_id = $1::bigint and user_id is not null and status in ('held', 'converted') and vuelto_at is null`, [x.venta])).rows.map((y) => y.u);
    if (await esSuPersona(c, s.id, ...U)) return no("Hay un pedido de tu cuenta en esa venta: la cancela otra persona del equipo.", "There is an order from your account in that sale: another team member cancels it.");
    await c.query(`update fogones set estado = 'cancelada', cancelada_at = now(), cancelada_por = $2::uuid, cancelada_equipo = true, motivo = $3 where id = $1::bigint`, [x.venta, s.id, mo.t ? `otro:${mo.t}` : mo.m]);
    await auditar(c, { actor: s.id, action: "fogon.cancelar_equipo", targetKind: "fogon", targetId: x.venta, city: f.city, before: { estado: PUBLICADA[f.estado] ?? "publicada" }, after: { estado: "cancelada" }, reason: mo.t ?? mo.m });
    return { ok: true };
  });
  if (!r.ok) return r;
  const pedidos = await vivos(x.venta);
  await cancelarPedidos(new Fallos("fogonCancelar"), x.venta);
  return { ok: true, pedidos, faltan: await vivos(x.venta) };
}

/* ── Quién le paga el impuesto al estado (1415) ── Un dato por estado; lo confirma el contador. Un cambio es una regla nueva desde ahora y no toca lo ya vendido. */
export type ImpuestoQuien = { estado: string; quien: "plataforma" | "negocio"; desde: string; motivo: string };
export const impuestoQuien = async (): Promise<ImpuestoQuien[]> => (await db().query<ImpuestoQuien>(`select distinct on (r.state) r.state as estado, r.quien, to_char(r.effective_from at time zone (select c.timezone from cities c where c.state = r.state order by c.id limit 1), 'YYYY-MM-DD') as desde, r.reason as motivo from tax_remitters r where r.effective_from <= now() order by r.state, r.effective_from desc, r.id desc`)).rows;
export async function ponerImpuestoQuien(s: Staff, x: { estado: string; quien: string; motivo: unknown }): Promise<{ ok: true } | NoFogon> {
  if (!s.puede("plan", "aprobar")) return no("Tu rol no cambia impuestos.", "Your role does not change taxes.");
  if (s.ciudadesRol.length) return no("Vale para todo un estado: lo cambia quien tiene todas las ciudades.", "It applies to a whole state: someone with every city changes it.");
  const m = String(x?.motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (m.length < 3 || m.length > 300) return no("Escribe el motivo, de 3 a 300 letras.", "Write the reason, 3 to 300 characters.");
  if (x.quien !== "plataforma" && x.quien !== "negocio") return no("Elige quién lo paga.", "Choose who pays it.");
  return tx(async (c): Promise<{ ok: true } | NoFogon> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('tax_remitters:' || $1, 0))`, [String(x.estado)]);
    const v = (await c.query<{ quien: string }>(`select impuesto_lo_paga(c.state, now()) as quien from cities c where c.state = $1 limit 1`, [String(x.estado)])).rows[0];
    if (!v) return no("Ese estado no tiene ciudades.", "That state has no cities.");
    if (v.quien === x.quien) return no("Ya es así.", "It is already set that way.");
    await c.query(`insert into tax_remitters (state, quien, reason, created_by) values ($1, $2, $3, $4::uuid)`, [x.estado, x.quien, m, s.id]);
    await auditar(c, { actor: s.id, action: "plan.impuesto_quien_paga", targetKind: "tax_remitter", targetId: x.estado, before: { quien: v.quien }, after: { quien: x.quien }, reason: m });
    return { ok: true };
  });
}
