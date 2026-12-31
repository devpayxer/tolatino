import "server-only";
import type { PoolClient } from "pg";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { notaLinea } from "./nota-linea";
import { COBRO_ABIERTO, COBRO_ESPERA, cobroPorAclarar, KIND_REPARTO, NUM_REPARTO, yaSalioSql, totalPagaSql } from "./reparto-comun";
import { DONDE_MAX, RAZONES_PASE, type PasePanel, type PaseRep } from "./repartidor-pase-comun";
import { empezar as empezarRuta, type RutaToken } from "./ruta";

/* repartidor2-6 · Pasar un pedido que YA SALIÓ a otro repartidor (como DoorDash y Uber: una vez recogido no se reasigna solo; allí lo resuelve soporte, aquí el negocio con su gente).
   El negocio lo pide y el pedido cambia de manos solo cuando la persona nueva confirma que lo tiene; hasta entonces es del primero, que lo puede entregar. La base (1282) cierra la
   petición si el pedido se entrega, se cancela o cambia de repartidor por otro lado. Candados: persona (despacho:<uid>) → pedido → petición, como el despacho. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
type No = ReturnType<typeof no>;
const ID = /^\d{1,18}$/;
const PASE_MIN = 30; // lo que espera una petición sin respuesta
export type AvisoPase = ({ a: "persona"; vars: Record<string, string | Bi> } | { a: "negocio"; vars: import("./aviso-dinero").VarsNegocio }) & { id: string; tpl: string; numero: string };
const candado = (c: PoolClient, uid: string) => c.query(`select pg_advisory_xact_lock(hashtextextended('despacho:' || $1::uuid::text, 0))`, [uid]);

/* Por qué ESA persona no puede llevar este pedido ahora (null = puede). La misma vara al pedirlo y al confirmarlo. */
async function noPuede(c: PoolClient, negocio: string, driverId: string, alcohol: boolean): Promise<{ msg: Bi } | { uid: string; nombre: string }> {
  const d = (await c.query<{ nombre: string; uid: string | null; sancion: string | null }>(
    `select display_name as nombre, user_id::text as uid, repartidor_sancionado(user_id) as sancion from delivery_drivers where id = $1::bigint and business_id = $2 and status = 'active'`, [driverId, negocio])).rows[0];
  if (!d?.uid) return no("Ese repartidor no está activo.", "That driver is not active.");
  if (d.sancion) return no("To'Latino suspendió a ese repartidor: elige a otra persona.", "To'Latino suspended that driver: choose someone else.");
  if (alcohol && !(await c.query<{ x: boolean }>(`select repartidor_puede_alcohol($1::uuid, $2) as x`, [d.uid, negocio])).rows[0]?.x)
    return no("Este pedido lleva alcohol y ese repartidor no tiene su constancia RAMP vigente: elige a otra persona.", "This order has alcohol and that driver has no current RAMP certificate: choose someone else.");
  if ((await c.query<{ x: boolean }>(`select repartidor_ocupado($1::uuid) as x`, [d.uid])).rows[0]?.x)
    return no("Ese repartidor ya lleva un viaje: elige a otra persona o espera a que termine.", "That driver is already on a trip: choose someone else or wait until they finish.");
  return { uid: d.uid, nombre: d.nombre };
}
const corto = (n: string) => n.split(" ")[0] || n;

/* El negocio lo pide. Con el pedido y el candado de la persona ya tomados por quien llama (asignarRepartidor, cuando nadie lo lleva) o por pedirPase. */
export async function abrirPase(c: PoolClient, p: { op: string; numero: string; negocio: string; nombreNegocio: string; ciudad: string; de: string | null; para: string; razon: string; donde: string | null; alcohol: boolean; actorId: string }): Promise<{ ok: true; avisos: AvisoPase[] } | No> {
  if (await cobroPorAclarar(c, p.op)) return { ok: false, msg: COBRO_ABIERTO }; // 0829 · alguien dice que ya cobró este pedido: primero se decide
  const q = await noPuede(c, p.negocio, p.para, p.alcohol);
  if ("msg" in q) return { ok: false, msg: q.msg };
  // Con el pedido tomado por quien llama, nadie más abre otra a la vez: se mira antes de escribir.
  if ((await c.query(`select 1 from delivery_handoffs where operation_id = $1::bigint and status = 'open' and expires_at > now()`, [p.op])).rowCount)
    return no("Ya le pediste a alguien que lo reciba. Espera su respuesta o cancela el cambio.", "You already asked someone to take it. Wait for their answer or cancel the handover.");
  await c.query(`update delivery_handoffs set status = 'expired' where operation_id = $1::bigint and status = 'open' and expires_at <= now()`, [p.op]);
  await c.query(
    `insert into delivery_handoffs (operation_id, city_id, business_id, from_driver, to_driver, reason, meet, requested_by, expires_at)
     values ($1::bigint, $2, $3, $4::bigint, $5::bigint, $6, $7, $8::uuid, now() + make_interval(mins => $9::int))`,
    [p.op, p.ciudad, p.negocio, p.de, p.para, p.razon, p.donde, p.actorId, PASE_MIN]);
  // El lugar no va en el aviso (se queda guardado): se lee en la app mientras la petición está abierta.
  const avisos: AvisoPase[] = [{ a: "persona", id: q.uid, tpl: "drv_pasar", vars: { negocio: p.nombreNegocio, num: p.numero }, numero: p.numero }];
  if (p.de) {
    const antes = (await c.query<{ uid: string | null }>(`select user_id::text as uid from delivery_drivers where id = $1::bigint`, [p.de])).rows[0]?.uid;
    if (antes) avisos.push({ a: "persona", id: antes, tpl: "drv_pasar_tu", vars: { repartidor: corto(q.nombre), num: p.numero }, numero: p.numero });
  }
  return { ok: true, avisos };
}

export async function pedirPase(negocio: string, numero: string, driverId: string, razon: string, dondeTxt: string, actorId: string, alGuardar?: AlGuardar): Promise<{ ok: true; avisos: AvisoPase[] } | No> {
  if (!NUM_REPARTO.test(numero) || !ID.test(driverId)) return no("Ese pedido no existe.", "That order does not exist.");
  if (!(RAZONES_PASE as readonly string[]).includes(razon)) return no("Elige por qué cambia de repartidor.", "Choose why the driver is changing.");
  const t = notaLinea(dondeTxt, DONDE_MAX);
  if (!t.ok) return t;
  if (!t.nota || t.nota.length < 3) return no("Escribe dónde se encuentran.", "Write where they will meet.");
  return txAuditada(alGuardar, async (c) => {
    const uid = (await c.query<{ uid: string | null }>(`select user_id::text as uid from delivery_drivers where id = $1::bigint and business_id = $2`, [driverId, negocio])).rows[0]?.uid;
    if (uid) await candado(c, uid);
    const o = (await c.query<{ id: string; status: string; stage: string | null; ciudad: string; drv: string | null; alcohol: boolean; negocio: string; salio: boolean }>(
      `select o.id::text, o.status, o.stage, o.city_id as ciudad, o.driver_id::text as drv, o.alcohol, b.name as negocio, ${yaSalioSql("o")} as salio
         from operations o join businesses b on b.id = o.business_id where o.business_id = $1 and o.number = $2 and o.kind in ${KIND_REPARTO} and coalesce(o.mode, 'pickup') = 'delivery' for update of o`, [negocio, numero])).rows[0];
    if (!o || o.status !== "confirmed" || o.stage === "delivered") return no("Ese pedido ya no está en camino.", "That order is no longer on the way.");
    if (!o.drv || !o.salio) return no("Ese pedido todavía no lo recoge nadie: cámbialo de repartidor directamente.", "Nobody has picked up that order yet: just change the driver.");
    if (o.drv === driverId) return no("Ese repartidor ya lo lleva.", "That driver already has it.");
    return abrirPase(c, { op: o.id, numero, negocio, nombreNegocio: o.negocio, ciudad: o.ciudad, de: o.drv, para: driverId, razon, donde: t.nota, alcohol: o.alcohol, actorId });
  });
}

export async function cancelarPase(negocio: string, numero: string, alGuardar?: AlGuardar): Promise<{ ok: true; avisos: AvisoPase[] } | No> {
  if (!NUM_REPARTO.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  return txAuditada(alGuardar, async (c) => {
    const o = (await c.query<{ id: string }>(`select id::text from operations where business_id = $1 and number = $2 and kind in ${KIND_REPARTO} for update`, [negocio, numero])).rows[0];
    const h = o ? (await c.query<{ id: string }>(`update delivery_handoffs set status = 'cancelled' where operation_id = $1::bigint and status = 'open' returning id::text`, [o.id])).rows[0] : null;
    if (!h) return no("Ese cambio ya no está pendiente.", "That handover is no longer pending.");
    return { ok: true, avisos: await cerrados(c, h.id) } as const;
  });
}

/* La persona nueva responde: «Ya lo tengo» (cambia de manos, con su ruta) o «No puedo». */
export async function responderPase(userId: string, id: string, tengo: boolean): Promise<{ ok: true; numero: string; ruta: RutaToken | null; avisos: AvisoPase[] } | No> {
  if (!ID.test(id)) return no("Ese cambio ya no está pendiente.", "That handover is no longer pending.");
  return tx(async (c) => {
    await candado(c, userId);
    const op = (await c.query<{ op: string }>(`select h.operation_id::text as op from delivery_handoffs h join delivery_drivers d on d.id = h.to_driver where h.id = $1::bigint and d.user_id = $2::uuid and d.business_id = h.business_id`, [id, userId])).rows[0]?.op;
    if (!op) return no("Ese cambio no es para ti.", "That handover is not for you.");
    const o = (await c.query<{ numero: string; negocio: string; nombre: string; cliente: string; alcohol: boolean; stage: string | null }>(
      `select o.number as numero, o.business_id as negocio, b.name as nombre, o.user_id::text as cliente, o.alcohol, o.stage from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint for update of o`, [op])).rows[0]!;
    const h = (await c.query<{ para: string; de: string | null; vivo: boolean; mio: boolean }>(
      `select h.to_driver::text as para, (select d.user_id::text from delivery_drivers d where d.id = h.from_driver) as de, h.status = 'open' and h.expires_at > now() as vivo, h.status = 'accepted' and o.driver_id = h.to_driver as mio from delivery_handoffs h join operations o on o.id = h.operation_id where h.id = $1::bigint for update of h`, [id])).rows[0]!;
    if (h.mio && tengo) return { ok: true, numero: o.numero, ruta: await empezarRuta(c, op, userId, o.stage === "on_the_way" ? "recogi" : "empezar"), avisos: [] } as const; // el mismo toque dos veces
    if (!h.vivo) return no("Ese cambio ya no está pendiente. Habla con el negocio.", "That handover is no longer pending. Talk to the business.");
    if (tengo && (await cobroPorAclarar(c, op))) return { ok: false, msg: COBRO_ESPERA } as const; // 0829 · un cobro por aclarar: primero se decide (la base lo repite)
    const q = tengo ? await noPuede(c, o.negocio, h.para, o.alcohol) : null;
    if (q && "msg" in q) return no("Ahora no puedes llevar este pedido: termina tu viaje o revisa tus papeles.", "You cannot take this order right now: finish your trip or check your documents.");
    if (!q) {
      await c.query(`update delivery_handoffs set status = 'declined' where id = $1::bigint`, [id]);
      return { ok: true, numero: o.numero, ruta: null, avisos: await cerrados(c, id) } as const;
    }
    // La petición primero: al cambiar de repartidor, la base cierra las que sigan abiertas.
    await c.query(`update delivery_handoffs set status = 'accepted', told = true where id = $1::bigint`, [id]);
    await c.query(`update operations set driver_id = $2::bigint, updated_at = now() where id = $1::bigint`, [op, h.para]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_assigned', 'member', $2, $3::jsonb)`,
      [op, userId, JSON.stringify({ es: `Ahora lo lleva ${q.nombre}`, en: `Now with ${q.nombre}` })]);
    const vars = { repartidor: corto(q.nombre), num: o.numero, negocio: o.nombre }, a = (de: "persona" | "negocio", quien: string, tpl: string): AvisoPase => ({ a: de, id: quien, tpl, vars, numero: o.numero });
    return { ok: true, numero: o.numero, ruta: await empezarRuta(c, op, userId, o.stage === "on_the_way" ? "recogi" : "empezar"),
      avisos: [a("persona", o.cliente, "drv_cambio"), a("negocio", o.negocio, "biz_pasar_ok"), ...(h.de ? [a("persona", h.de, "drv_pasado")] : [])] } as const;
  });
}

/* Cómo terminó una que no se hizo: a quién decírselo. Marca lo avisado en la misma transacción, así nadie lo recibe dos veces. */
async function cerrados(c: PoolClient, id: string): Promise<AvisoPase[]> {
  const h = (await c.query<{ st: string; numero: string; biz: string; negocio: string; uid: string | null; nombre: string; de: string | null }>(
    `update delivery_handoffs h set told = true from operations o, businesses b, delivery_drivers d
      where h.id = $1::bigint and not h.told and h.status in ('cancelled', 'declined', 'expired') and o.id = h.operation_id and b.id = h.business_id and d.id = h.to_driver and d.business_id = h.business_id
      returning h.status as st, o.number as numero, h.business_id as biz, b.name as negocio, d.user_id::text as uid, d.display_name as nombre,
                (select f.user_id::text from delivery_drivers f where f.id = h.from_driver and o.driver_id = f.id and o.status = 'confirmed') as de`, [id])).rows[0];
  if (!h) return [];
  const vars = { num: h.numero, negocio: h.negocio, repartidor: corto(h.nombre) }, out: AvisoPase[] = [];
  if (h.st !== "declined" && h.uid) out.push({ a: "persona", id: h.uid, tpl: "drv_pasar_no", vars, numero: h.numero });
  if (h.de) out.push({ a: "persona", id: h.de, tpl: "drv_pasar_no", vars, numero: h.numero });
  if (h.st !== "cancelled") out.push({ a: "negocio", id: h.biz, tpl: "biz_pasar_no", vars, numero: h.numero });
  return out;
}
export async function avisarPase(L: AvisoPase[]): Promise<void> {
  const { avisar, avisarNegocio } = await import("./avisos");
  let fallo: unknown = null; // uno que no sale no deja sin aviso a los demás; quien llama sabe que alguno falló
  for (const x of L) try {
    const merc = x.numero.startsWith("M-"), ref = ["order", x.numero] as [string, string];
    if (x.a === "negocio") await avisarNegocio(x.id, x.tpl, x.vars, { href: `/panel/${x.id}/hoy?det=${merc ? "merc" : "ped"}:${x.numero}`, ref });
    else await avisar(x.id, x.tpl, x.vars, { href: x.tpl === "drv_cambio" ? `/${merc ? "mercado" : "pedido"}/${x.numero}` : "/repartidor", ref });
  } catch (e) { fallo = e; }
  if (fallo) throw fallo;
}
/* Otra persona llevaba este pedido antes (aunque se lo hayan quitado primero): el cliente sabe el nombre nuevo. Se llama antes de anotar la asignación de ahora. */
export async function avisoDeCambio(c: PoolClient, op: string, x: { cliente: string; negocio: string; numero: string; nombre: string }): Promise<AvisoPase[]> {
  if (!(await c.query(`select 1 from operation_events where operation_id = $1::bigint and kind = 'driver_assigned' limit 1`, [op])).rowCount) return [];
  return [{ a: "persona", id: x.cliente, tpl: "drv_cambio", vars: { repartidor: corto(x.nombre), num: x.numero, negocio: x.negocio }, numero: x.numero }];
}
/* Quien salió del equipo ya no recibe lo que le iban a pasar: se cierra (el barrido se lo dice al negocio y a quien lo lleva). Va al final de la salida, después de sus pedidos. */
export const cerrarPasesDe = (c: Pick<PoolClient, "query">, driverId: string) => c.query(`update delivery_handoffs set status = 'declined' where to_driver = $1::bigint and status = 'open'`, [driverId]);
/* El barrido: las que nadie contestó vencen, y las que cerró la base (se entregó, se canceló) se le dicen a quien esperaba. */
export async function vencerPases(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("pasesRepartidor");
  const L = (await db().query<{ id: string; op: string }>(
    `select id::text, operation_id::text as op from delivery_handoffs where (status = 'open' and expires_at <= now()) or (status <> 'open' and not told) order by delivery_handoffs.id limit 200`)).rows;
  await B.cada(L, (x) => x.id, async (x) => {
    const avisos = await tx(async (c) => {
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      await c.query(`update delivery_handoffs set status = 'expired' where id = $1::bigint and status = 'open' and expires_at <= now()`, [x.id]);
      return cerrados(c, x.id);
    });
    await avisarPase(avisos);
  });
  B.fin();
  return L.length;
}

/* Lo que ve cada quien. */
export async function paseDelPanel(negocio: string, numero: string): Promise<PasePanel | null> {
  if (!NUM_REPARTO.test(numero)) return null;
  return (await db().query<PasePanel>(
    `select p.display_name as para, f.display_name as de, h.meet as donde, greatest(0, ceil(extract(epoch from h.expires_at - now()) / 60))::int as min
       from delivery_handoffs h join operations o on o.id = h.operation_id join delivery_drivers p on p.id = h.to_driver and p.business_id = h.business_id left join delivery_drivers f on f.id = h.from_driver
      where h.business_id = $1 and o.number = $2 and h.status = 'open' and h.expires_at > now()`, [negocio, numero])).rows[0] ?? null;
}
export async function misPases(userId: string): Promise<PaseRep[]> {
  // La dirección completa la ve cuando confirma que lo tiene (misEntregas); antes, solo la calle sin número, como en una oferta.
  return (await db().query<{ id: string; numero: string; nombre: string; tel: string | null; otro: string | null; donde: string | null; calle: string | null; efectivo: number | null; alcohol: boolean; entra: boolean }>(
    `select h.id::text, o.number as numero, b.name as nombre, b.phone as tel, split_part(case when d.id = h.to_driver then f.display_name else p.display_name end, ' ', 1) as otro, h.meet as donde,
            calle_sin_numero(o.details->'to'->>'street') as calle, case when o.pay_mode = 'entrega' then ${totalPagaSql("o")} end as efectivo, o.alcohol, d.id = h.to_driver as entra
       from delivery_drivers d join delivery_handoffs h on (h.to_driver = d.id or h.from_driver = d.id) join operations o on o.id = h.operation_id join businesses b on b.id = h.business_id
            join delivery_drivers p on p.id = h.to_driver and p.business_id = h.business_id left join delivery_drivers f on f.id = h.from_driver
      where d.user_id = $1::uuid and d.status = 'active' and h.status = 'open' and h.expires_at > now() order by h.id limit 10`, [userId])).rows
    .map((x) => ({ id: x.id, numero: x.numero, negocio: { nombre: x.nombre, tel: x.tel }, otro: x.otro, donde: x.donde, calle: x.calle || null, efectivo: x.efectivo, alcohol: x.alcohol, entra: x.entra }));
}
