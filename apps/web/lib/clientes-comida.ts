import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { DEV_NEGOCIO } from "./cobros";
import { recogerQuitaSql } from "./reparto-comun";
import { uuidONulo } from "./llave-sql";
import { soloLectura } from "./vista-equipo";

/* C-12 (docs/diseno/plan/comida-parte-4.md, N1 y N2; 1508) · Los clientes de un negocio de Comida: cuánto y cada cuánto piden AHÍ, y la nota del equipo.
   · Solo para quien atiende pedidos en ese negocio; el equipo de To'Latino que mira el panel no ve las notas.
   · Sin teléfono ni apellido completo: se ve lo mismo que en la lista de pedidos.
   · La nota no va a avisos, registros ni auditoría (se audita que cambió, nunca el texto). Guardián notaClientePrivada.
   Comparado (regla 4): Square (visitas, gasto y nota del cliente) y Toast Guestbook. */
type Bi = { es: string; en: string };
export type ClienteFila = { id: string; quien: string; pedidos: number; gastado: number; primera: string; ultima: string; cadaDias: number | null; conNota: boolean };
export type ClienteFicha = ClienteFila & { nota: string | null; notaAt: string | null; favoritos: { nombre: Bi; veces: number }[]; ultimos: { numero: string; at: string; cents: number; modo: string; estado: string }[] };
export const NOTA_MAX = 300;
const PAG = 30;
const PUEDE = `b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.clientes', b.city_id) and atiende_pedidos(b.id, $2::uuid)`;
/* Los clientes y sus notas, tras un cambio de dueño: solo los del dueño de hoy. Provisional: para que se queden con el negocio, las dos valen "true". No es la regla del dinero (cierre-dia › MIO). */
const DE_HOY = { pedido: `(not (select negocio_tuvo_otro_dueno($1)) or not operacion_de_dueno_anterior($1, o.id))`, nota: `cuenta_que_queda(t.dueno) is not distinct from negocio_dueno_al($1, now())` };
const DE_AQUI = `o.business_id = $1 and o.status = 'done' and o.total_cents > 0 and not o.mayoreo and ${DE_HOY.pedido}`;
/* Lo que valió un pedido para el negocio va sin los cargos de la app y sin lo que se le devolvió. */
const FILA = `u.id::text, coalesce(nullif(btrim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien, g.n as pedidos, g.c as gastado, to_char(g.a at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as primera,
  to_char(g.z at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ultima, case when g.n > 1 then greatest(1, round(extract(epoch from g.z - g.a) / 86400 / (g.n - 1)))::int end as "cadaDias"`;
const DIO = `(select o.user_id, count(*)::int as n, sum(greatest(0, o.total_cents - o.service_fee_cents - o.small_order_fee_cents - ${recogerQuitaSql("o")} - coalesce((select sum(${DEV_NEGOCIO("dv")}) from payments dv where dv.operation_id = o.id and dv.kind = 'full'), 0)))::int as c, min(o.sent_at) as a, max(o.sent_at) as z from operations o where o.kind = 'order' and ${DE_AQUI} group by 1)`;
/* Lo mismo, de una sola persona ($3). */
const DIO_UNO = `(select o.user_id, count(*)::int as n, sum(greatest(0, o.total_cents - o.service_fee_cents - o.small_order_fee_cents - ${recogerQuitaSql("o")} - coalesce((select sum(${DEV_NEGOCIO("dv")}) from payments dv where dv.operation_id = o.id and dv.kind = 'full'), 0)))::int as c, min(o.sent_at) as a, max(o.sent_at) as z from operations o where o.kind = 'order' and ${DE_AQUI} and o.user_id = $3::uuid group by 1)`;
export type OrdenClientes = "ultima" | "pedidos" | "gastado";
const ORDEN: Record<OrdenClientes, string> = { ultima: "g.z", pedidos: "g.n", gastado: "g.c" };

/* La lista, con búsqueda por nombre. null = apagado o sin permiso. */
export async function clientesDe(negocio: string, persona: string, x: { q?: string; orden?: string; antes?: string | null }): Promise<{ filas: ClienteFila[]; mas: string | null } | null> {
  if (!uuidONulo(persona) || !(await qAcceso({ negocio }, `select 1 from businesses b where b.id = $1 and ${PUEDE}`, [negocio, persona])).rowCount) return null;
  const o: OrdenClientes = x.orden === "pedidos" || x.orden === "gastado" ? x.orden : "ultima", K = o === "ultima" ? `(extract(epoch from g.z) * 1000000)::bigint` : `${ORDEN[o]}::bigint`;
  const busca = String(x.q ?? "").trim().toLowerCase().slice(0, 40).replace(/[%_\\]/g, "\\$&"), cur = /^(\d{1,17})\.([0-9a-f-]{36})$/.exec(String(x.antes ?? "")), v: unknown[] = [negocio];
  const w = ["u.purged_at is null", ...(busca ? [`lower(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)) like $${v.push(`%${busca}%`)}`] : []), ...(cur ? [`(${K}, u.id) < ($${v.push(cur[1])}::bigint, $${v.push(uuidONulo(cur[2]!))}::uuid)`] : [])];
  // nosemgrep: tolatino-sql-con-texto-interpolado — FILA, DIO, K y ORDEN son fijos; w solo lleva condiciones fijas con $n (la búsqueda y el cursor validado van como parámetros)
  const r = (await txAcceso({ negocio }, (c) => c.query<ClienteFila & { k: string }>(`select ${FILA}, exists (select 1 from cliente_notas t where t.business_id = $1 and t.user_id = u.id and t.nota is not null and ${DE_HOY.nota}) as "conNota", ${K}::text as k from ${DIO} g join users u on u.id = g.user_id where ${w.join(" and ")} order by ${K} desc, u.id desc limit ${PAG + 1}`, v))).rows;
  const F = r.slice(0, PAG), z = F[PAG - 1];
  return { filas: F.map(({ k: _k, ...y }) => (soloLectura() ? { ...y, conNota: false } : y)), mas: r.length > PAG && z ? `${z.k}.${z.id}` : null };
}
/* La ficha: lo de la fila, sus platos de siempre, sus últimos pedidos aquí y la nota. */
export async function clienteDe(negocio: string, persona: string, cliente: string): Promise<ClienteFicha | null> {
  if (!uuidONulo(persona) || !uuidONulo(cliente)) return null;
  const f = (await txAcceso({ negocio }, (c) => c.query<ClienteFicha>(
    `select ${FILA}, n.nota is not null as "conNota", n.nota, case when n.nota is not null then to_char(n.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end as "notaAt",
            (select coalesce(json_agg(json_build_object('nombre', y.name, 'veces', y.v) order by y.v desc, y.id), '[]') from (select l.item_id as id, (array_agg(l.name order by l.id desc))[1] as name, count(distinct l.operation_id)::int as v
               from operation_lines l join operations o on o.id = l.operation_id where o.kind = 'order' and ${DE_AQUI} and o.user_id = u.id and l.item_id is not null group by 1 order by 3 desc, 1 limit 3) y) as favoritos,
            (select coalesce(json_agg(json_build_object('numero', y.number, 'at', y.at, 'cents', y.c, 'modo', y.mode, 'estado', y.status) order by y.id desc), '[]') from (select o.id, o.number, to_char(o.sent_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, greatest(0, o.total_cents - o.service_fee_cents - o.small_order_fee_cents - ${recogerQuitaSql("o")} - coalesce((select sum(${DEV_NEGOCIO("dv")}) from payments dv where dv.operation_id = o.id and dv.kind = 'full'), 0)) as c, coalesce(o.mode, 'pickup') as mode, o.status
               from operations o where o.business_id = $1 and o.kind = 'order' and o.user_id = u.id and ${DE_HOY.pedido} order by o.id desc limit 10) y) as ultimos
       from ${DIO_UNO} g join users u on u.id = g.user_id and u.purged_at is null join businesses b on b.id = $1 and ${PUEDE} left join lateral (select t.nota, t.updated_at from cliente_notas t where t.business_id = $1 and t.user_id = u.id and ${DE_HOY.nota} order by t.updated_at desc limit 1) n on true`, [negocio, persona, cliente]))).rows[0];
  return !f ? null : soloLectura() ? { ...f, nota: null, notaAt: null, conNota: false } : f;
}
/* Escribe, cambia o quita (vacía) la nota. En una transacción declarada para el negocio ({ negocio }). */
export async function guardarNotaCliente(c: PoolClient, negocio: string, persona: string, cliente: string, texto: unknown): Promise<{ ok: true; habia: boolean; hay: boolean } | { ok: false; msg: Bi }> {
  const nota = String(texto ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if ([...nota].length > NOTA_MAX) return { ok: false, msg: { es: `La nota va hasta ${NOTA_MAX} letras.`, en: `The note goes up to ${NOTA_MAX} characters.` } };
  const no = { ok: false as const, msg: { es: "Ese cliente no está en tu lista.", en: "That client isn’t on your list." } };
  if (soloLectura() || !uuidONulo(persona) || !uuidONulo(cliente) || !(await c.query(`select 1 from businesses b where b.id = $1 and ${PUEDE}`, [negocio, persona])).rowCount) return no;
  if (!(await c.query(`select 1 from operations o where o.kind = 'order' and ${DE_AQUI} and o.user_id = $2::uuid limit 1`, [negocio, cliente])).rowCount) return no;
  // Se escribe siempre en la del dueño de hoy; la de otro dueño no se toca.
  const antes = (await c.query<{ si: boolean }>(`select t.nota is not null as si from cliente_notas t where t.business_id = $1 and t.user_id = $2::uuid and cuenta_que_queda(t.dueno) is not distinct from negocio_dueno_al($1, now()) for update`, [negocio, cliente])).rows, habia = antes.some((y) => y.si);
  if (!nota && !habia) return { ok: true, habia: false, hay: false };
  try {
    // Si ese dueño juntó sus dos cuentas puede haber dos filas suyas: cambian las dos.
    if (antes.length) await c.query(`update cliente_notas t set nota = $3, escrita_por = $4::uuid where t.business_id = $1 and t.user_id = $2::uuid and cuenta_que_queda(t.dueno) is not distinct from negocio_dueno_al($1, now())`, [negocio, cliente, nota || null, persona]);
    else await c.query(`insert into cliente_notas (business_id, user_id, city_id, nota, escrita_por) select b.id, $2::uuid, b.city_id, $3, $4::uuid from businesses b where b.id = $1
      on conflict (business_id, user_id, dueno) do update set nota = excluded.nota, escrita_por = excluded.escrita_por`, [negocio, cliente, nota || null, persona]);
  } catch (e) { if (["nota_sin_pedido", "nota_quien", "nota_cuenta_borrada"].includes((e as { hint?: string }).hint ?? "") || (e as { code?: string }).code === "23503") return no; throw e; }
  return { ok: true, habia, hay: !!nota };
}
export const clienteValido = (id: unknown): string | null => uuidONulo(String(id ?? ""));
