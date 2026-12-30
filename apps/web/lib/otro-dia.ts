import "server-only";
import { db } from "./db";
import { diaLargo } from "./encargos-comun";
import { puedeVender } from "./fogon";
import { semanaEnFicha } from "./semana";
import { llegoSql } from "./reparto-comun";

/* 30 dic (MC, MG) · Lo que se pide hoy para otro día en una ciudad, y el pedido que sigue en marcha: solo lectura, para la lista de Comida y el Inicio nuevos (cliente.limpio).
   Quién puede vender lo dicen las mismas reglas de su página (puedeVender): aquí no sale nada que al abrirlo no se pueda pedir. */
type Bi = { es: string; en: string };
export type FogonCiudad = { enlace: string; titulo: Bi; foto: string | null; negocio: string; hasta: Bi; desde: number };
/* La venta abierta y pública que cierra primero de cada negocio (como en su página), con algo que quede. De una cocina en casa sale el nombre, nunca dónde está. */
export async function fogonesDeCiudad(ciudad: string): Promise<FogonCiudad[]> {
  const L = (await db().query<{ biz: string; negocio: string; enlace: string; titulo: Bi; foto: string | null; hasta: string; desde: number | null }>(
    `select x.*, (select min(p.precio_cents)::int from fogon_productos p where p.fogon_id = x.id and p.suelto and not p.off) as desde from (
       select distinct on (f.business_id) f.id, f.business_id as biz, b.name as negocio, f.enlace, f.titulo, f.cierra_at, to_char(f.cierra_at at time zone c.timezone, 'YYYY-MM-DD') as hasta,
              (select m.url from media m where m.id = f.foto_media and m.status = 'visible' and m.purged_at is null and not m.private) as foto
         from fogones f join businesses b on b.id = f.business_id join cities c on c.id = f.city_id
        where f.city_id = $1 and f.estado = 'programada' and not f.privada and f.abre_at <= now() and f.cierra_at > now() and flag_en_ciudad('comida.fogon', f.city_id) and negocio_recibe(b.id)
          and exists (select 1 from fogon_horas h where h.fogon_id = f.id and not h.off and fogon_limite(h.id) > now()) and fogon_quedan_total(f.id) > 0
        order by f.business_id, f.cierra_at, f.id) x order by x.cierra_at, x.id limit 12`, [ciudad])).rows;
  const ok = await Promise.all(L.map(async (x) => x.desde != null && (await puedeVender(db(), x.biz)).ok));
  return L.filter((_, i) => ok[i]).map((x) => ({ enlace: x.enlace, titulo: x.titulo, foto: x.foto, negocio: x.negocio, hasta: diaLargo(x.hasta), desde: x.desde! }));
}
export type CocinaSemana = { id: string; nombre: string; foto: string | null; desde: number; tamanos: number[] };
/* Las cocinas de una ciudad que hoy apuntan gente a su comida por semana. */
export async function cocinasDeSemana(ciudad: string): Promise<CocinaSemana[]> {
  const L = (await db().query<{ id: string; nombre: string; foto: string | null }>(
    `select b.id, b.name as nombre, (select m.url from semana_platos p join semanas s on s.id = p.semana_id join media m on m.id = p.foto and m.status = 'visible' and m.purged_at is null where s.plan_id = sp.id and p.quitado_at is null and s.estado = 'publicada' order by s.recoge_on desc, p.sort, p.id limit 1) as foto
       from semana_planes sp join businesses b on b.id = sp.business_id where sp.city_id = $1 and sp.activo and sp.retirado_at is null and flag_en_ciudad('comida.semana', sp.city_id) and negocio_recibe(b.id) order by b.name, b.id limit 30`, [ciudad])).rows;
  const S = await Promise.all(L.map((b) => semanaEnFicha(b.id)));
  return L.flatMap((b, i) => (S[i] ? [{ ...b, desde: S[i]!.desde, tamanos: S[i]!.tamanos }] : []));
}
/* Su pedido de comida que sigue en marcha HOY (el último que aceptaron; si no, el último que mandó). Uno para otro día no sale hasta que llega su día. Solo el suyo. */
export type EnMarchaV = { numero: string; negocio: string; t: Bi };
export async function pedidoEnMarcha(userId: string): Promise<EnMarchaV | null> {
  const o = (await db().query<{ numero: string; negocio: string; st: string; stage: string | null; lleva: boolean; llego: boolean }>(
    `select o.number as numero, b.name as negocio, o.status as st, o.stage, coalesce(o.mode, 'pickup') = 'delivery' as lleva, ${llegoSql("o", "(select d.user_id from delivery_drivers d where d.id = o.driver_id)")} as llego
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
      where o.user_id = $1 and o.kind = 'order' and coalesce(o.stage, '') not in ('delivered', 'picked_up') and (o.status = 'confirmed' or o.status = 'pending' and o.respond_by > now())
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id and e.fecha <> (now() at time zone c.timezone)::date)
        and coalesce(o.scheduled_at, o.sent_at) > now() - interval '1 day'
      order by (o.status = 'confirmed') desc, o.id desc limit 1`, [userId])).rows[0];
  if (!o) return null;
  const t: Bi = o.st === "pending" ? { es: "Esperando que el negocio acepte", en: "Waiting for the business to accept" } : o.lleva && o.stage === "on_the_way" ? (o.llego ? { es: "Tu pedido llegó", en: "Your order is here" } : { es: "Va en camino", en: "On the way" })
    : !o.lleva && o.stage === "ready" ? { es: "Tu pedido está listo", en: "Your order is ready" } : { es: "Están preparando tu comida", en: "Your food is being prepared" };
  return { numero: o.numero, negocio: o.negocio, t };
}
