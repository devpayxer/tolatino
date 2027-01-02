import "server-only";
import type { PoolClient } from "pg";
import { accesoPuesto, ponerAcceso, txAcceso, volverAcceso } from "./acceso-db";
import { DEV_NEGOCIO } from "./cobros";
import { HILO_DE_ANTES } from "./de-quien-sql";
import { LISTO_AHORA_SQL } from "./pedido-tarde-comun";
import { recogerQuitaSql } from "./reparto-comun";
import { uuidONulo } from "./llave-sql";
import { soloLectura } from "./vista-equipo";

/* C-12 (docs/diseno/plan/comida-parte-4.md, N1 y N2; 1508 y 1524) · Los clientes de un negocio de Comida: cuánto y cada cuánto piden AHÍ, y la nota del equipo.
   · Solo para quien lleva «Clientes» (cli) en ese negocio: el dueño, o a quien se la dio. «Hoy y pedidos» no alcanza. El equipo de To'Latino que mira el panel no ve las notas.
   · Sin teléfono ni apellido completo: «María G.»; quien tiene un solo nombre, tal cual.
   · Las notas se leen y se escriben con la persona declarada (comoPersona): la base vuelve a mirar que lleve «Clientes».
   · La nota no va a avisos, registros ni auditoría (se audita que cambió, nunca el texto). Guardián notaClientePrivada.
   Comparado (regla 4): Square (visitas, gasto y nota del cliente) y Toast Guestbook. */
type Bi = { es: string; en: string };
export type ClienteFila = { id: string; quien: string; pedidos: number; gastado: number; primera: string; ultima: string; cadaDias: number | null; conNota: boolean };
export type ClienteFicha = ClienteFila & { nota: string | null; notaAt: string | null; favoritos: { nombre: Bi; veces: number }[]; ultimos: { numero: string; at: string; cents: number; modo: string; estado: string }[];
  ahora: { numero: string; texto: Bi; modo: string; mi: number | null; listo: string | null; cents: number }[]; hilo: string | null /* la conversación de un pedido suyo, si sigue abierta */ };
export const NOTA_MAX = 300;
const PAG = 30;
const PUEDE = `b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.clientes', b.city_id) and atiende_clientes(b.id, $2::uuid)`;
/* Los clientes y sus notas, tras un cambio de dueño: solo los del dueño de hoy. Provisional: para que se queden con el negocio, las dos valen "true". No es la regla del dinero (cierre-dia › MIO). */
const DE_HOY = { pedido: `(not (select negocio_tuvo_otro_dueno($1)) or not operacion_de_dueno_anterior($1, o.id))`, nota: `cuenta_que_queda(t.dueno) is not distinct from negocio_dueno_al($1, now())` };
const DE_AQUI = `o.business_id = $1 and o.status = 'done' and o.total_cents > 0 and not o.mayoreo and ${DE_HOY.pedido}`;
const QUIEN = `coalesce(nullif(concat_ws(' ', nullif(btrim(u.first_name), ''), nullif(left(btrim(u.last_name), 1), '') || '.'), ''), '—')`;
/* Lo que valió un pedido para el negocio va sin los cargos de la app y sin lo que se le devolvió. */
const FILA = `u.id::text, ${QUIEN} as quien, g.n as pedidos, g.c as gastado, to_char(g.a at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as primera,
  to_char(g.z at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ultima, case when g.n > 1 then greatest(1, round(extract(epoch from g.z - g.a) / 86400 / (g.n - 1)))::int end as "cadaDias"`;
const DIO = `(select o.user_id, count(*)::int as n, sum(greatest(0, o.total_cents - o.service_fee_cents - o.small_order_fee_cents - ${recogerQuitaSql("o")} - coalesce((select sum(${DEV_NEGOCIO("dv")}) from payments dv where dv.operation_id = o.id and dv.kind = 'full'), 0)))::int as c, min(o.sent_at) as a, max(o.sent_at) as z from operations o where o.kind = 'order' and ${DE_AQUI} group by 1)`;
/* Lo mismo, de una sola persona ($3). */
const DIO_UNO = `(select o.user_id, count(*)::int as n, sum(greatest(0, o.total_cents - o.service_fee_cents - o.small_order_fee_cents - ${recogerQuitaSql("o")} - coalesce((select sum(${DEV_NEGOCIO("dv")}) from payments dv where dv.operation_id = o.id and dv.kind = 'full'), 0)))::int as c, min(o.sent_at) as a, max(o.sent_at) as z from operations o where o.kind = 'order' and ${DE_AQUI} and o.user_id = $3::uuid group by 1)`;
export type OrdenClientes = "ultima" | "pedidos" | "gastado";
const ORDEN: Record<OrdenClientes, string> = { ultima: "g.z", pedidos: "g.n", gastado: "g.c" };

/* Lo de las notas, con la persona declarada. Al terminar, la transacción vuelve a quien estaba declarado. */
async function comoPersona<T>(c: PoolClient, persona: string, hacer: () => Promise<T>): Promise<T> {
  const era = await accesoPuesto(c);
  await ponerAcceso(c, { usuario: persona });
  const r = await hacer();
  await volverAcceso(c, era);
  return r;
}

/* La lista, con búsqueda por nombre. null = apagado o sin permiso. duenoNuevo: el día (YYYY-MM-DD, en la ciudad del negocio) desde el que es de su dueño de hoy; null si no cambió de dueño. */
export async function clientesDe(negocio: string, persona: string, x: { q?: string; orden?: string; antes?: string | null }): Promise<{ filas: ClienteFila[]; mas: string | null; duenoNuevo: string | null } | null> {
  if (!uuidONulo(persona)) return null;
  const o: OrdenClientes = x.orden === "pedidos" || x.orden === "gastado" ? x.orden : "ultima", K = o === "ultima" ? `(extract(epoch from g.z) * 1000000)::bigint` : `${ORDEN[o]}::bigint`;
  const busca = String(x.q ?? "").trim().toLowerCase().slice(0, 40).replace(/[%_\\]/g, "\\$&"), cur = /^(\d{1,17})\.([0-9a-f-]{36})$/.exec(String(x.antes ?? "")), v: unknown[] = [negocio];
  const w = ["u.purged_at is null", ...(busca ? [`lower(${QUIEN}) like $${v.push(`%${busca}%`)}`] : []), ...(cur ? [`(${K}, u.id) < ($${v.push(cur[1])}::bigint, $${v.push(uuidONulo(cur[2]!))}::uuid)`] : [])];
  return txAcceso({ negocio }, async (c) => {
    const b = (await c.query<{ desde: string | null }>(`select to_char(comida_dueno_desde(b.id) at time zone ci.timezone, 'YYYY-MM-DD') as desde from businesses b join cities ci on ci.id = b.city_id where b.id = $1 and ${PUEDE}`, [negocio, persona])).rows[0];
    if (!b) return null;
    // nosemgrep: tolatino-sql-con-texto-interpolado — FILA, DIO, K y ORDEN son fijos; w solo lleva condiciones fijas con $n (la búsqueda y el cursor validado van como parámetros)
    const r = (await c.query<Omit<ClienteFila, "conNota"> & { k: string }>(`select ${FILA}, ${K}::text as k from ${DIO} g join users u on u.id = g.user_id where ${w.join(" and ")} order by ${K} desc, u.id desc limit ${PAG + 1}`, v)).rows;
    const F = r.slice(0, PAG), z = F[PAG - 1];
    const con = new Set(soloLectura() || !F.length ? [] : (await comoPersona(c, persona, () => c.query<{ id: string }>(`select t.user_id::text as id from cliente_notas t where t.business_id = $1 and t.user_id = any($2::uuid[]) and t.nota is not null and ${DE_HOY.nota}`, [negocio, F.map((y) => y.id)]))).rows.map((y) => y.id));
    return { filas: F.map(({ k: _k, ...y }) => ({ ...y, conNota: con.has(y.id) })), mas: r.length > PAG && z ? `${z.k}.${z.id}` : null, duenoNuevo: b.desde };
  });
}
/* La ficha: lo de la fila, sus platos de siempre, sus últimos pedidos aquí y la nota. */
export async function clienteDe(negocio: string, persona: string, cliente: string): Promise<ClienteFicha | null> {
  if (!uuidONulo(persona) || !uuidONulo(cliente)) return null;
  return txAcceso({ negocio }, async (c) => {
    const r = (await c.query<Omit<ClienteFicha, "nota" | "notaAt" | "conNota" | "hilo" | "ahora" | "ultimos"> & { ultimos: (ClienteFicha["ultimos"][number] & { total: number; mi: number | null; listo: string | null; reciente: boolean; es: string; en: string })[] }>(
    `select ${FILA},
            (select coalesce(json_agg(json_build_object('nombre', y.name, 'veces', y.v) order by y.v desc, y.id), '[]') from (select l.item_id as id, (array_agg(l.name order by l.id desc))[1] as name, count(distinct l.operation_id)::int as v
               from operation_lines l join operations o on o.id = l.operation_id where o.kind = 'order' and ${DE_AQUI} and o.user_id = u.id and l.item_id is not null group by 1 order by 3 desc, 1 limit 3) y) as favoritos,
            (select coalesce(json_agg(json_build_object('numero', y.number, 'at', y.at, 'cents', y.c, 'modo', y.mode, 'estado', y.status, 'total', y.total_cents, 'mi', y.mi, 'listo', y.listo, 'reciente', y.reciente, 'es', y.es, 'en', y.en) order by y.id desc), '[]') from (select o.id, o.number, to_char(o.sent_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, greatest(0, o.total_cents - o.service_fee_cents - o.small_order_fee_cents - ${recogerQuitaSql("o")} - coalesce((select sum(${DEV_NEGOCIO("dv")}) from payments dv where dv.operation_id = o.id and dv.kind = 'full'), 0)) as c, coalesce(o.mode, 'pickup') as mode, o.status, o.total_cents - ${recogerQuitaSql("o")} as total_cents, (o.details->'to'->>'mi')::float8 as mi,
               case when o.status = 'confirmed' then to_char(${LISTO_AHORA_SQL} at time zone (select z.timezone from cities z where z.id = o.city_id), 'HH24:MI') end as listo,
               (case when o.status in ('pending', 'change_proposed', 'confirmed') then greatest(o.scheduled_at, o.sent_at) else coalesce(o.done_at, o.cancelled_at, o.updated_at) end) > now() - interval '7 days' as reciente,
               (select string_agg(l.qty || ' ' || coalesce(l.name->>'es', ''), ', ' order by l.id) from operation_lines l where l.operation_id = o.id) as es,
               (select string_agg(l.qty || ' ' || coalesce(nullif(l.name->>'en', ''), l.name->>'es', ''), ', ' order by l.id) from operation_lines l where l.operation_id = o.id) as en
               from operations o where o.business_id = $1 and o.kind = 'order' and o.user_id = u.id and ${DE_HOY.pedido} order by o.id desc limit 30) y) as ultimos
       from ${DIO_UNO} g join users u on u.id = g.user_id and u.purged_at is null join businesses b on b.id = $1 and ${PUEDE}`, [negocio, persona, cliente])).rows[0];
    if (!r) return null;
    // Lo abierto sale de esos mismos pedidos (misma condición DE_HOY). La conversación ya abierta con él (aquí no se crea ninguna), solo para quien lleva Mensajes y mientras un pedido suyo
    // siga en curso o sea de hace 7 días o menos (la regla de lib/mensajes.ts › HACE_POCO). La de un dueño anterior se
    // esconde con la misma regla que Mensajes (HILO_DE_ANTES, 1519): lo que no se ve allí tampoco sale aquí.
    const ahora = r.ultimos.filter((x) => ["pending", "change_proposed", "confirmed"].includes(x.estado)).slice(0, 5)
      .map((x) => ({ numero: x.numero, texto: { es: x.es, en: x.en }, modo: x.modo, mi: x.mi, listo: x.listo, cents: x.total }));
    const h = soloLectura() || !r.ultimos.some((x) => x.reciente) ? undefined : (await c.query<{ id: string }>(`select t.id::text from chat_threads t where t.business_id = $1 and t.user_id = $3::uuid and t.blocked_at is null and t.last_text is not null and not ${HILO_DE_ANTES("t")} and equipo_hoy_puede(t.business_id, $2::uuid, array['msg'])`, [negocio, persona, cliente])).rows[0];
    const f = { ...r, ahora, hilo: h?.id ?? null, ultimos: r.ultimos.slice(0, 10).map((x) => ({ numero: x.numero, at: x.at, cents: x.cents, modo: x.modo, estado: x.estado })) };
    if (soloLectura()) return { ...f, nota: null, notaAt: null, conNota: false };
    const n = (await comoPersona(c, persona, () => c.query<{ nota: string | null; at: string }>(`select t.nota, to_char(t.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from cliente_notas t where t.business_id = $1 and t.user_id = $2::uuid and ${DE_HOY.nota} order by t.updated_at desc limit 1`, [negocio, cliente]))).rows[0];
    return { ...f, nota: n?.nota ?? null, notaAt: n?.nota ? n.at : null, conNota: !!n?.nota };
  });
}
/* Escribe, cambia o quita (vacía) la nota. En una transacción declarada para el negocio ({ negocio }). */
export async function guardarNotaCliente(c: PoolClient, negocio: string, persona: string, cliente: string, texto: unknown): Promise<{ ok: true; habia: boolean; hay: boolean } | { ok: false; msg: Bi }> {
  const nota = String(texto ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if ([...nota].length > NOTA_MAX) return { ok: false, msg: { es: `La nota va hasta ${NOTA_MAX} letras.`, en: `The note goes up to ${NOTA_MAX} characters.` } };
  const no = { ok: false as const, msg: { es: "Ese cliente no está en tu lista.", en: "That client isn’t on your list." } };
  if (soloLectura() || !uuidONulo(persona) || !uuidONulo(cliente) || !(await c.query(`select 1 from businesses b where b.id = $1 and ${PUEDE}`, [negocio, persona])).rowCount) return no;
  if (!(await c.query(`select 1 from operations o where o.kind = 'order' and ${DE_AQUI} and o.user_id = $2::uuid limit 1`, [negocio, cliente])).rowCount) return no;
  try {
    return await comoPersona(c, persona, async () => {
      // Se escribe siempre en la del dueño de hoy; la de otro dueño no se toca.
      const antes = (await c.query<{ si: boolean }>(`select t.nota is not null as si from cliente_notas t where t.business_id = $1 and t.user_id = $2::uuid and cuenta_que_queda(t.dueno) is not distinct from negocio_dueno_al($1, now()) for update`, [negocio, cliente])).rows, habia = antes.some((y) => y.si);
      if (!nota && !habia) return { ok: true as const, habia: false, hay: false };
      // Si ese dueño juntó sus dos cuentas puede haber dos filas suyas: cambian las dos.
      if (antes.length) await c.query(`update cliente_notas t set nota = $3, escrita_por = $4::uuid where t.business_id = $1 and t.user_id = $2::uuid and cuenta_que_queda(t.dueno) is not distinct from negocio_dueno_al($1, now())`, [negocio, cliente, nota || null, persona]);
      else await c.query(`insert into cliente_notas (business_id, user_id, city_id, nota, escrita_por) select b.id, $2::uuid, b.city_id, $3, $4::uuid from businesses b where b.id = $1
      on conflict (business_id, user_id, dueno) do update set nota = excluded.nota, escrita_por = excluded.escrita_por`, [negocio, cliente, nota || null, persona]);
      return { ok: true as const, habia, hay: !!nota };
    });
  } catch (e) { if (["nota_sin_pedido", "nota_quien", "nota_cuenta_borrada"].includes((e as { hint?: string }).hint ?? "") || (e as { code?: string }).code === "23503") return no; throw e; }
}
export const clienteValido = (id: unknown): string | null => uuidONulo(String(id ?? ""));
