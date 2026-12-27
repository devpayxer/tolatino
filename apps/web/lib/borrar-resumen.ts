import "server-only";
import { txAcceso } from "./acceso-db";
import { db } from "./db";
import { MENSAJES_DE } from "./mensajes-vecinos";
import { NOMBRE, RUTA } from "./negocio-se-fue";
import type { Bi } from "./partes-vivas";

/* CTA-2 · Lo que se va con la cuenta, antes de borrarla (Mi cuenta › Ajustes › Borrar mi cuenta, paso 2). Solo de quien entró: nunca de un id que llegue en la dirección.
   - Sus negocios: donde es el único dueño activo. Se quedarían sin dueño; puede pasarlos antes (lib/traspaso.ts).
   - Lo que tiene en curso: la misma regla con la que la limpieza espera (operacion_viva, 0556). Lo aceptado se cumple; lo que nadie aceptó se cancela (lib/partes-cierre.ts).
   - Cuánto escribió y cuántas monedas tiene. */
export type NegocioQueQueda = { id: string; nombre: string; pro: boolean };
export type EnCurso = { href: string; l: Bi; numero: string; negocio: string | null; aceptado: boolean };
export type AntesDeBorrar = { negocios: NegocioQueQueda[]; curso: EnCurso[]; cursoN: number; publicaciones: number; comentarios: number; mensajes: number; monedas: number };
export const CURSO_MAX = 10;

/* Los mensajes tienen RLS: se cuentan como la persona (los que escribió a negocios y a vecinos). */
const mensajesSuyos = (persona: string): Promise<number> => txAcceso({ usuario: persona }, async (c) => (await c.query<{ n: number }>(
  `select (select count(*)::int from (${MENSAJES_DE}) d) + (select count(*)::int from chat_messages where sender_user_id = $1::uuid and hidden_at is null) as n`, [persona])).rows[0]!.n);

export async function antesDeBorrar(persona: string): Promise<AntesDeBorrar> {
  const [N, C, K, mensajes] = await Promise.all([
    db().query<NegocioQueQueda>(
      `select b.id, b.name as nombre, exists (select 1 from subscriptions s where s.business_id = b.id and s.status in ('trial', 'active', 'past_due', 'courtesy', 'canceling')) as pro
         from business_members m join businesses b on b.id = m.business_id
        where m.user_id = $1::uuid and m.kind = 'owner' and m.status = 'active' and b.status not in ('merged', 'closed')
          and not exists (select 1 from business_members o where o.business_id = m.business_id and o.kind = 'owner' and o.status = 'active' and o.user_id is distinct from m.user_id)
        order by b.name, b.id`, [persona]),
    db().query<{ kind: string; numero: string; negocio: string | null; aceptado: boolean; total: number }>(
      `select o.kind, o.number as numero, b.name as negocio, (o.confirmed_at is not null or o.status = 'confirmed') as aceptado, count(*) over ()::int as total
         from operations o left join businesses b on b.id = o.business_id
        where (o.user_id = $1::uuid and o.status in ('pending', 'change_proposed', 'confirmed') or o.id = any (array(select t.operation_id from tickets t where t.holder_user_id = $1::uuid and t.status in ('valid', 'used'))))
          and operacion_viva(o.id)
        order by coalesce(o.scheduled_at, o.ready_at, o.sent_at), o.number limit ${CURSO_MAX}`, [persona]),
    db().query<{ p: number; c: number; k: number }>(
      `select (select count(*)::int from com_posts where author_user_id = $1::uuid and status = 'visible') as p,
              (select count(*)::int from com_comments where author_user_id = $1::uuid and status = 'visible') as c,
              coalesce((select coins from community_profiles where user_id = $1::uuid), 0)::int as k`, [persona]),
    mensajesSuyos(persona),
  ]);
  const k = K.rows[0]!;
  return {
    negocios: N.rows,
    curso: C.rows.map((x) => ({ href: RUTA[x.kind] ? `${RUTA[x.kind]}/${x.numero}` : "", l: NOMBRE[x.kind] ?? { es: "Pedido", en: "Order" }, numero: x.numero, negocio: x.negocio, aceptado: x.aceptado })),
    cursoN: C.rows[0]?.total ?? 0, publicaciones: k.p, comentarios: k.c, mensajes, monedas: k.k,
  };
}
