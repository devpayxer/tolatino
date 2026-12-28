import "server-only";
import { CARA_NEG } from "./foto-se-ve";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { platos, type LineaApertura } from "./apertura";
import { CADA_MIN, negado, PREGUNTA_MIN, RESPUESTA_MIN, type HoraParada, type ParadaVista, type PedidoCamion } from "./camion-comun";
import { db } from "./db";
import { dineroAlCancelar } from "./devolucion-cancelar";
import type { PlanEncargo } from "./encargos";
import { diaTexto, horaPared } from "./encargos-comun";
import { PEDIDO_MIN } from "./plazo-negocio";
import { deber, tomarCobros } from "./salida-tienda";

/* C-9 (LM; plan docs/diseno/plan/comida-parte-2.md, T1 a T12) · Camión y ambulante. El camión publica sus paradas y se le pide para recoger en una.
   - El pedido es un encargo de clase 'parada' (1433): pagado al pedir, para recoger, con su código. Lo que lo cierra o lo devuelve es el camino de siempre (encargos.ts, una llave por pedido).
   - La base decide todo lo que importa, con la parada tomada: que reciba, que la hora quepa, quién contesta un cambio de lugar y a quién se le devuelve (camion_por_devolver).
   - «Estoy aquí» no manda ninguna ubicación: sale el punto que ya se publicó (T5).
   - Todo lo que le toca hacer solo está en PASOS: lo corre el barrido cada minuto y, enseguida, quien tocó el botón. Repetirlo no hace nada dos veces. Guardián camionSinPerderPedidos. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
export type NoCamion = { ok: false; msg: Bi };
const no = (es: string, en: string): NoCamion => ({ ok: false, msg: { es, en } });
export const SIS = { sistema: "camion" } as const, ID = /^\d{1,18}$/, NEGOCIO = /^[a-z0-9-]{1,80}$/;
export const errorCamion = (e: unknown): Bi | null => negado((e as { hint?: string } | null)?.hint);

/* ── Las paradas ── */
export const VISTA = `p.id::text, p.lugar, st_y(p.punto::geometry) as lat, st_x(p.punto::geometry) as lng, p.dia::text as dia, to_char(p.desde at time zone c.timezone, 'HH24:MI') as desde, to_char(p.hasta at time zone c.timezone, 'HH24:MI') as hasta, p.estado,
  p.dia = (now() at time zone c.timezone)::date as hoy, camion_recibe(p.id) as recibe, to_char(p.llego_at at time zone c.timezone, 'HH24:MI') as llego, p.tarde_at is not null and p.estado = 'publicada' as tarde`;
export async function paradasDe(negocio: string, dias = 7): Promise<ParadaVista[]> {
  if (!NEGOCIO.test(negocio)) return [];
  return (await db().query<ParadaVista>(`select ${VISTA} from camion_paradas p join cities c on c.id = p.city_id
    where p.business_id = $1 and p.estado in ('publicada', 'aqui') and p.hasta > now() and p.desde < now() + make_interval(days => $2::int) and camion_encendido(p.business_id) order by p.desde limit 40`, [negocio, dias])).rows;
}
/* La pieza de su página: sus paradas, y si todo lo que vende sale en ellas. null: no es un camión, o está apagado. */
export async function camionEnFicha(negocio: string, yo: string | null): Promise<{ L: ParadaVista[]; solo: boolean; sigue: boolean } | null> {
  if (!NEGOCIO.test(negocio)) return null;
  const k = (await db().query<{ on: boolean; solo: boolean; sigue: boolean }>(`select camion_encendido($1) as on, camion_solo_paradas($1) as solo, $2::uuid is not null and exists (select 1 from follows f where f.follower_user_id = $2::uuid and f.target_kind = 'business' and f.target_id = $1 and f.ended_at is null) as sigue`, [negocio, yo])).rows[0];
  if (!k?.on) return null;
  const L = await paradasDe(negocio, 14);
  return L.length || k.solo ? { L, solo: k.solo, sigue: k.sigue } : null;
}
/* Los camiones de hoy en una ciudad: los que están y los que llegan. Cursor: el último visto. */
export type CamionHoy = ParadaVista & { negocio: string; nombre: string; foto: string | null };
export async function camionesHoy(ciudad: string): Promise<CamionHoy[]> {
  return (await db().query<CamionHoy>(`select * from (select distinct on (p.business_id) ${VISTA}, p.business_id as negocio, b.name as nombre, ${CARA_NEG("b")} as foto, p.desde as orden from camion_paradas p join cities c on c.id = p.city_id join businesses b on b.id = p.business_id
    where p.city_id = $1 and p.dia between (now() at time zone c.timezone)::date - 1 and (now() at time zone c.timezone)::date and p.estado in ('publicada', 'aqui') and p.hasta > now() and camion_encendido(p.business_id) order by p.business_id, p.desde) x
    order by x.estado <> 'aqui', x.orden, x.negocio limit 60`, [ciudad])).rows;
}
/* Las horas de una parada para un pedido que tarda `prep` minutos: cada cuarto de hora, con las llenas dichas. */
type Hora = { h: string; at: Date; prep: Date; llena: boolean; fecha: string; cruza: boolean };
async function horas(c: Q, parada: string, prep: number): Promise<Hora[]> {
  return (await c.query<Hora>(`select to_char(t.at at time zone c.timezone, 'HH24:MI') as h, t.at, t.at - make_interval(mins => $2::int) as prep, camion_en_hora(p.id, t.at) >= p.cupo as llena, p.dia::text as fecha, (t.at at time zone c.timezone)::date > p.dia as cruza
     from camion_paradas p join cities c on c.id = p.city_id cross join lateral generate_series(p.desde, p.hasta - interval '30 minutes', interval '${CADA_MIN} minutes') t(at)
    where p.id = $1::bigint and p.estado in ('publicada', 'aqui') and now() < p.hasta - interval '30 minutes' and t.at - make_interval(mins => $2::int) > now() order by t.at`, [parada, prep])).rows;
}
/* Lo que tarda ESE carrito: el negocio y el plato que más. */
export async function horasDelCarrito(negocio: string, parada: string, items: string[]): Promise<HorasParada> {
  if (!NEGOCIO.test(negocio)) return { ...no("Esta parada ya no recibe pedidos.", "This stop no longer takes orders."), sigue: null };
  const L = items.filter((x) => ID.test(x)).slice(0, 40);
  const n = (await db().query<{ n: number }>(`select coalesce((select prep_min from delivery_settings where business_id = $1), 20) + coalesce((select max(i.extra_min) from items i where i.business_id = $1 and i.id = any($2::bigint[])), 0) as n`, [negocio, L])).rows[0]!.n;
  return horasParada(negocio, parada, n);
}
export type HorasParada = { ok: true; parada: ParadaVista; horas: HoraParada[] } | (NoCamion & { sigue: ParadaVista | null });
export async function horasParada(negocio: string, parada: string, prep: number): Promise<HorasParada> {
  const L = await paradasDe(negocio, 28), p = ID.test(parada) ? L.find((x) => x.id === parada) : undefined, H = p?.recibe ? await horas(db(), p.id, prep) : [];
  if (p && H.length) return { ok: true, parada: p, horas: H.map(({ h, llena }) => ({ h, llena })) };
  return { ...no("Esta parada ya no recibe pedidos.", "This stop no longer takes orders."), sigue: L.find((x) => x.recibe && x.id !== parada) ?? null };
}

/* ── Pedir ── En la transacción que crea el pedido (pedir › crearPedido), antes de retener la tarjeta. Los pedidos de un negocio pasan de uno en uno; si mientras tanto
   la parada se llena, se cancela o se mueve, lo dice la base al guardar (con la parada tomada) y la retención se suelta. */
export type PlanParada = PlanEncargo & { clase: "parada"; answerFrom: null; parada: string; lugar: string; otroDia: boolean; cruza: boolean /* pasada la medianoche de su día */ };
export async function reservarParada(c: PoolClient, x: { negocio: string; parada: unknown; hora: unknown; lugar: unknown /* el que vio al pagar */; prep: number; peticion: boolean; lineas: LineaApertura[] }): Promise<{ ok: true; plan: PlanParada } | (NoCamion & { item?: string })> {
  if (typeof x.parada !== "string" || !ID.test(x.parada) || typeof x.hora !== "string" || !/^\d{2}:\d{2}$/.test(x.hora)) return no("Elige la parada y la hora.", "Pick the stop and the time.");
  const p = (await c.query<{ hoy: boolean; dow: number; lugar: string }>(`select p.lugar, p.dia = (now() at time zone c.timezone - interval '6 hours')::date as hoy, extract(dow from p.dia)::int as dow from camion_paradas p join cities c on c.id = p.city_id
    where p.id = $1::bigint and p.business_id = $2 and camion_recibe(p.id)`, [x.parada, x.negocio])).rows[0];
  if (!p) return no("Esta parada ya no recibe pedidos. Elige otra.", "This stop no longer takes orders. Pick another.");
  if (p.lugar !== x.lugar) return { ok: false, msg: negado("camion_movio")! };
  const h = (await horas(c, x.parada, x.prep)).find((y) => y.h === x.hora);
  if (!h) return { ok: false, msg: negado("camion_hora")! };
  if (h.llena) return { ok: false, msg: negado("camion_lleno")! };
  const r = await platos(c, x.negocio, x.lineas, false);
  if (!r.ok) return { ok: false, msg: r.msg, ...(r.item ? { item: r.item } : {}) };
  const cruza = h.cruza, m = Number(x.hora.slice(0, 2)) * 60 + Number(x.hora.slice(3)) + (cruza ? 1440 : 0);
  for (const y of p.hoy ? [] : r.P) if ((y.vuelve && y.vuelve > h.fecha) || (y.av && Array.isArray(y.av.d) && !(y.av.d.includes(p.dow) && m >= y.av.f && m < y.av.t)))
    return { ...no(`«${y.nombre.es}» no se sirve a esa hora. Quítalo o elige otra parada.`, `“${y.nombre.en || y.nombre.es}” isn’t served at that time. Remove it or pick another stop.`), item: y.id };
  // Con una petición de alergia lo contesta una persona, y siempre antes de empezar a prepararlo.
  const v = x.peticion ? (await c.query<{ vence: Date; da: boolean }>(`select z.vence, z.vence > now() + interval '10 minutes' as da from (select least(vence, $2::timestamptz, cita_tope_envio(now())) as vence from plazo_negocio($1, now(), ${PEDIDO_MIN})) z`, [x.negocio, h.prep])).rows[0]! : null;
  if (v && !v.da) return no("Tu petición de alergia la contesta una persona del negocio y a esa hora ya no da tiempo. Elige una hora más tarde.", "Someone at the business has to answer your allergy request, and there isn’t enough time for that slot. Pick a later time.");
  return { ok: true, plan: { clase: "parada", answerFrom: null, parada: x.parada, lugar: p.lugar, otroDia: !p.hoy, cruza, negocio: x.negocio, modo: "pickup", fecha: h.fecha, hora: x.hora, lead: 0, efectivo: false, campos: Array.from({ length: x.lineas.length }, () => []),
    para: h.at.toISOString(), listo: h.at.toISOString(), prepFrom: h.prep.toISOString(), cancelUntil: h.prep.toISOString(), respondBy: (v?.vence ?? h.prep).toISOString() } };
}
/* Después de guardar el encargo: el pedido queda atado a su parada. El lugar que vale lo pone la base; si no es el que la persona vio, no hay pedido. */
export async function guardarParada(c: PoolClient, op: string, x: PlanParada): Promise<void> {
  const r = await c.query<{ lugar: string }>(`insert into camion_pedidos (operation_id, parada_id, business_id, city_id, hora, lugar, vez) select o.id, p.id, p.business_id, p.city_id, o.scheduled_at, p.lugar, p.vez from operations o, camion_paradas p where o.id = $1::bigint and p.id = $2::bigint returning lugar`, [op, x.parada]);
  if (r.rows[0]?.lugar !== x.lugar) throw Object.assign(new Error("camion: la parada cambió de lugar mientras se pedía"), { hint: "camion_movio" });
}

/* ── Quien pidió ── */
export async function camionDelPedido(userId: string, numero: string): Promise<PedidoCamion | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  const r = (await qAcceso<Omit<PedidoCamion, "cambio"> & { nuevo: string; antes: string; limite: string | null }>({ usuario: userId },
    `select p.id::text as parada, p.business_id as negocio, q.lugar, p.lugar as nuevo, q.lugar as antes, st_y(p.punto::geometry) as lat, st_x(p.punto::geometry) as lng, to_char(p.desde at time zone c.timezone, 'HH24:MI') as desde, to_char(p.hasta at time zone c.timezone, 'HH24:MI') as hasta,
            to_char(q.hora at time zone c.timezone, 'HH24:MI') as hora, p.dia::text as dia, p.dia = (now() at time zone c.timezone)::date as hoy, p.estado, to_char(p.llego_at at time zone c.timezone, 'HH24:MI') as llego, to_char(p.se_fue_at at time zone c.timezone, 'HH24:MI') as "seFue", p.tarde_at is not null and p.estado = 'publicada' as tarde, p.motivo, case when o.status = 'cancelled' and o.cancel_reason in ('parada_cancelada', 'parada_no_llego', 'parada_cambio', 'parada_se_fue') then substr(o.cancel_reason, 8) end as devuelto,
            case when q.vez < p.vez and o.status in ('pending', 'confirmed') and p.estado in ('publicada', 'aqui') and q.contesta_hasta > now() then to_char(q.contesta_hasta at time zone c.timezone, 'HH24:MI') end as limite
       from camion_pedidos q join operations o on o.id = q.operation_id join camion_paradas p on p.id = q.parada_id join cities c on c.id = q.city_id where o.number = $1 and o.user_id = $2::uuid and o.kind = 'order'`, [numero, userId])).rows[0];
  if (!r) return null;
  const { nuevo, antes, limite, ...x } = r;
  return { ...x, cambio: limite ? { antes, lugar: nuevo, hasta: limite } : null };
}
/* «Sí, recojo ahí». Decir que no es cancelar gratis, por el camino de siempre (puedeCancelar lo deja). */
export async function aceptarLugar(userId: string, numero: string): Promise<{ ok: true } | NoCamion> {
  if (!/^\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  const r = await txAcceso({ usuario: userId }, async (c) => {
    const id = (await c.query<{ id: string }>(`select o.id::text from operations o where o.number = $1 and o.user_id = $2::uuid and o.kind = 'order'`, [numero, userId])).rows[0]?.id;
    return id ? (await c.query<{ si: boolean }>(`select camion_acepta($1::bigint) as si`, [id])).rows[0]!.si : false;
  });
  return r ? { ok: true } : no("Ya pasó la hora de contestar: te devolvemos todo.", "The time to reply has passed: we’re refunding everything.");
}

/* ── Lo que pasa solo ── */
const PORQUE: Record<string, Bi> = {
  cancelada: { es: "canceló esa parada", en: "canceled that stop" },
  no_llego: { es: "el camión nunca llegó a esa parada.", en: "the truck never reached that stop." },
  cambio: { es: "la parada cambió de lugar y no contestaste a tiempo.", en: "the stop moved and you didn’t reply in time." },
  se_fue: { es: "el camión se fue antes de la hora que publicó.", en: "the truck left before the time it published." } };
type Pedido = { id: string; uid: string; num: string; biz: string; negocio: string; dia: string; hora: string; lugar: string; nuevo: string; hasta: string; limite: string | null; vez: number; motivo: string | null; ciudad: string };
const PEDIDO = `select o.id::text, o.user_id::text as uid, o.number as num, o.business_id as biz, b.name as negocio, p.dia::text as dia, to_char(q.hora at time zone c.timezone, 'HH24:MI') as hora, q.lugar, p.lugar as nuevo, to_char(p.hasta at time zone c.timezone, 'HH24:MI') as hasta,
  to_char(q.contesta_hasta at time zone c.timezone, 'HH24:MI') as limite, p.vez::int as vez, p.motivo, o.city_id as ciudad from camion_pedidos q join operations o on o.id = q.operation_id join camion_paradas p on p.id = q.parada_id join businesses b on b.id = q.business_id join cities c on c.id = q.city_id`;
const VIVO = `camion_vivo(o.status)`, sinDecir = (k: string) => `not exists (select 1 from notif_once n where n.key = ${k})`;
async function decir(x: Pedido, tpl: string, v: Record<string, string | Bi>, llave = `${tpl}:${x.id}`) {
  await (await import("./avisos")).avisar(x.uid, tpl, { negocio: x.negocio, num: x.num, lugar: x.lugar, dia: diaTexto(x.dia), hora: horaPared(x.hora), ...v }, { href: `/pedido/${x.num}`, ref: ["order", x.num], unaVez: llave });
}
async function alCamion(biz: string, tpl: string, v: import("./aviso-dinero").VarsNegocio, llave: string, ref?: [string, string]) {
  await (await import("./avisos")).avisarNegocio(biz, tpl, v, { href: `/panel/${biz}/paradas`, unaVez: llave, ...(ref ? { ref } : {}) });
}
/* Un pedido que ya no va: la base dice si de verdad toca devolverlo, con su fila tomada; todo vuelve una vez, con la llave de siempre. */
async function devolver(op: string): Promise<void> {
  const por = await txAcceso(SIS, async (c) => {
    await tomarCobros(c, op);
    await c.query(`select 1 from operations where id = $1::bigint for update`, [op]);
    const r = (await c.query<{ por: string; quien: string }>(`select d.por, case when d.por not in ('cancelada', 'se_fue') then 'system' when p.cancelo_equipo then 'admin' else 'business' end as quien from camion_por_devolver(1, $1::bigint) d join camion_paradas p on p.id = d.parada_id`, [op])).rows[0];
    if (!r) return null;
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3, updated_at = now() where id = $1::bigint`, [op, r.quien, `parada_${r.por}`]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'cancelled', $2, $3::jsonb)`, [op, r.quien, JSON.stringify(r.por === "cancelada" ? { es: "Se canceló la parada", en: "The stop was canceled" } : r.por === "no_llego" ? { es: "El camión no llegó", en: "The truck didn’t show up" } : r.por === "se_fue" ? { es: "El camión se fue antes de su hora", en: "The truck left early" } : { es: "No contestó el cambio de lugar", en: "No reply about the new place" })]);
    await deber(c, { opId: op, idem: `ccx-${op}`, motivo: r.por === "cancelada" ? { es: "Se canceló la parada del camión", en: "The truck stop was canceled" } : r.por === "no_llego" ? { es: "El camión no llegó a su parada", en: "The truck never reached its stop" } : r.por === "se_fue" ? { es: "El camión se fue antes de la hora publicada", en: "The truck left before its published time" } : { es: "La parada cambió de lugar", en: "The stop moved" }, por: r.por === "cancelada" || r.por === "se_fue" ? "business" : "policy", actorId: null });
    return r.por;
  });
  if (!por) return;
  const E = await import("./encargos"), dev = await E.devolverEncargo(op, null), x = (await qAcceso<Pedido>(SIS, `${PEDIDO} where o.id = $1::bigint`, [op])).rows[0]!, m = PORQUE[por]!;
  await decir(x, "cam_devuelto", { porque: por === "cancelada" ? { es: `${m.es}: «${x.motivo}».`, en: `${m.en}: “${x.motivo}”.` } : m, dinero: dineroAlCancelar(dev) });
  if (por === "cambio") await alCamion(x.biz, "biz_cam_contesto", { num: x.num }, `biz_cam_contesto:${op}`, ["order", x.num]);
  await E.encargoDicho(op);
}
type Parada = { id: string; biz: string; negocio: string; lugar: string; dia: string; desde: string; hasta: string; limite: string; n: number };
const PARADA = `select p.id::text, p.business_id as biz, b.name as negocio, p.lugar, p.dia::text as dia, to_char(p.desde at time zone c.timezone, 'HH24:MI') as desde, to_char(p.hasta at time zone c.timezone, 'HH24:MI') as hasta, to_char((now() + interval '${RESPUESTA_MIN} minutes') at time zone c.timezone, 'HH24:MI') as limite, camion_faltan(p.id) as n
  from camion_paradas p join businesses b on b.id = p.business_id join cities c on c.id = p.city_id`;
const cuantos = (n: number): Bi => (n === 1 ? { es: "1 pedido", en: "1 order" } : { es: `${n} pedidos`, en: `${n} orders` });
// nosemgrep: tolatino-sql-con-texto-interpolado — `set` y `cuando` son texto fijo de los pasos de aquí abajo; de afuera solo entra el número de la parada, por parámetro
const poner = (set: string, cuando: string) => (id: string) => qAcceso<{ id: string }>(SIS, `update camion_paradas set ${set} where id = $1::bigint and ${cuando} returning id::text`, [id]);
/* Cada paso: a quién le toca (de una parada, o de todas) y qué se hace con cada uno. */
type Paso = [string, (p: string | null) => Promise<void>];
const de = <T extends { id: string }>(nombre: string, sql: string, f: (x: T) => Promise<unknown>): Paso => [nombre, async (p) => {
  // nosemgrep: tolatino-sql-con-texto-interpolado — `sql` es la consulta fija de cada paso de PASOS, aquí abajo; de afuera solo entra el número de la parada, por parámetro
  const L = (await qAcceso<T>(SIS, sql, [p])).rows, B = new (await import("./barrido-uno")).Fallos(`camion.${nombre}`);
  await B.cada(L, (x) => x.id, f); B.fin();
}];
const SOLO = `($1::bigint is null or p.id = $1::bigint)`;
const PASOS: Paso[] = [
  de<Parada>("cerrar", `${PARADA} where p.estado in ('publicada', 'aqui') and p.hasta <= now() and ${SOLO} order by p.hasta, p.id limit 200`, async (x) => {
    if ((await poner(`estado = 'no_llego'`, `estado = 'publicada' and hasta <= now()`)(x.id)).rowCount) { if (x.n) await alCamion(x.biz, "biz_cam_fin", { lugar: x.lugar, dia: diaTexto(x.dia) }, `biz_cam_fin:${x.id}`); }
    else await poner(`estado = 'terminada'`, `estado = 'aqui' and hasta <= now()`)(x.id);
  }),
  ["devolver", async (p) => {
    const B = new (await import("./barrido-uno")).Fallos("camion.devolver");
    await B.cada((await qAcceso<{ id: string }>(SIS, `select operation_id::text as id from camion_por_devolver(200) where $1::bigint is null or parada_id = $1::bigint`, [p])).rows, (x) => `op ${x.id}`, (x) => devolver(x.id)); B.fin();
  }],
  // T12 · Se fue antes: a quien ya se le había pasado la hora con su gracia se le dice que el camión no está, para que no vaya. Lo que no quedó «Listo» lo lleva su propio reloj.
  de<Pedido>("decirSeFue", `${PEDIDO} where camion_ido(o.id) and p.se_fue_at > now() - interval '1 day' and o.status = 'confirmed' and o.stage = 'ready' and not camion_le_toca(q.hora, p.se_fue_at, q.vez >= p.vez) and ${SOLO} and ${sinDecir("'cam_se_fue:' || o.id || ':' || o.user_id")} order by o.id limit 300`, (x) => decir(x, "cam_se_fue", {})),
  // T8 · A los 30 minutos sin «Estoy aquí», primero se le pregunta al negocio; si en 10 más no contesta, se avisa a quien pidió.
  de<Parada>("preguntar", `${PARADA} where p.estado = 'publicada' and p.pregunta_at is null and p.tarde_at is null and p.desde <= now() - interval '${PREGUNTA_MIN} minutes' and p.hasta > now() and camion_faltan(p.id) > 0 and ${SOLO} order by p.desde, p.id limit 100`, async (x) => {
    await alCamion(x.biz, "biz_cam_pregunta", { lugar: x.lugar, hora: horaPared(x.desde), cuantos: cuantos(x.n), limite: horaPared(x.limite) }, `biz_cam_pregunta:${x.id}`);
    await poner(`pregunta_at = now()`, `estado = 'publicada' and pregunta_at is null and tarde_at is null`)(x.id);
  }),
  de<Parada>("tarde", `${PARADA} where p.estado = 'publicada' and p.tarde_at is null and p.pregunta_at <= now() - interval '${RESPUESTA_MIN} minutes' and p.hasta > now() and ${SOLO} order by p.desde, p.id limit 100`, (x) => poner(`tarde_at = now()`, `estado = 'publicada' and tarde_at is null`)(x.id)),
  de<Pedido>("decirTarde", `${PEDIDO} where p.estado = 'publicada' and p.tarde_at is not null and p.hasta > now() and q.created_at < p.tarde_at and ${VIVO} and ${SOLO} and ${sinDecir("'cam_tarde:' || o.id || ':' || o.user_id")} order by q.hora, o.id limit 300`, (x) => decir(x, "cam_tarde", { lugar: x.nuevo, hasta: horaPared(x.hasta) })),
  de<Pedido>("decirCambio", `${PEDIDO} where p.estado in ('publicada', 'aqui') and q.vez < p.vez and q.contesta_hasta > now() and ${VIVO} and ${SOLO} and ${sinDecir("'cam_cambio:' || o.id || ':' || p.vez || ':' || o.user_id")} order by q.hora, o.id limit 300`, (x) => decir(x, "cam_cambio", { lugar: x.nuevo, limite: horaPared(x.limite!) }, `cam_cambio:${x.id}:${x.vez}`)),
  de<Pedido>("decirLlego", `${PEDIDO} where p.estado = 'aqui' and q.vez = p.vez and q.created_at < p.llego_at and o.status = 'confirmed' and ${SOLO} and ${sinDecir("'cam_llego:' || o.id || ':' || o.user_id")} order by q.hora, o.id limit 300`, (x) => decir(x, "cam_llego", {})),
  // T10 · A quienes lo siguen, uno al día por camión aunque haga tres paradas. Quien pidió en esta ya tiene el suyo.
  de<Parada & { llave: string }>("seguidores", `select x.*, 'cam_aqui:' || x.biz || ':' || x.dia as llave from (${PARADA} where p.estado = 'aqui' and p.llego_at > now() - interval '2 hours' and camion_encendido(p.business_id) and ${SOLO} and ${sinDecir("'cam_aqui:' || p.business_id || ':' || p.dia")} order by p.llego_at limit 50) x`, async (x) => {
    if (!(await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [x.llave])).rowCount) return;
    const ids = (await qAcceso<{ id: string }>(SIS, `select f.follower_user_id::text as id from follows f join users u on u.id = f.follower_user_id where f.target_kind = 'business' and f.target_id = $1 and f.ended_at is null and coalesce((u.notif_prefs->>'hoy')::boolean, true)
      and cuenta_estado(u.status, u.status_until) in ('active', 'muted') and not exists (select 1 from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = $2::bigint and o.user_id = u.id and ${VIVO})`, [x.biz, x.id])).rows.map((y) => y.id);
    const v = { negocio: x.negocio, lugar: x.lugar, hasta: horaPared(x.hasta) };
    await (await import("./avisos")).avisarMuchos(ids, "cam_aqui", { es: v, en: v }, { deNegocio: x.biz, href: `/n/${x.biz}` });
  }),
  // Las que se repiten salen una semana antes, con el permiso al día.
  ["repetir", async (p) => {
    if (p) return;
    const L = (await qAcceso<{ id: string; dia: string; biz: string; lugar: string }>(SIS, `select s.id::text, d.dia::text as dia, s.business_id as biz, s.lugar from camion_series s cross join lateral (select g::date as dia from generate_series((now() at time zone zona_ciudad(s.city_id))::date + 1, (now() at time zone zona_ciudad(s.city_id))::date + 7, interval '1 day') g where extract(dow from g)::int = s.dow) d
      where s.activa and camion_encendido(s.business_id) and not exists (select 1 from camion_paradas p where p.serie = s.id and p.dia = d.dia) and ${sinDecir("'cam_repite:' || s.id || ':' || d.dia")} order by s.id limit 200`)).rows;
    const B = new (await import("./barrido-uno")).Fallos("camion.repetir");
    await B.cada(L, (x) => `serie ${x.id}`, async (x) => {
      try { await qAcceso(SIS, `select camion_repetir($1::uuid, $2::date)`, [x.id, x.dia]); } catch (e) {
        const h = (e as { hint?: string }).hint;
        if (h === "camion_permiso") return alCamion(x.biz, "biz_cam_permiso", { dia: diaTexto(x.dia) }, `biz_cam_permiso:${x.id}:${x.dia}`); // cuando lo suba, sale sola
        if (h !== "camion_choca" && h !== "camion_lejos" && h !== "camion_hora") throw e;
        await alCamion(x.biz, "biz_cam_repite", { lugar: x.lugar, dia: diaTexto(x.dia) }, `biz_cam_repite:${x.id}:${x.dia}`);
        await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`cam_repite:${x.id}:${x.dia}`]);
      }
    }); B.fin();
  }],
];
/* Todo lo que toca ahora. Con una parada, solo lo suyo: lo llama quien tocó el botón; si se corta, lo sigue el barrido. */
export async function barrerCamiones(): Promise<void> {
  const B = new (await import("./barrido-uno")).Fallos("camion");
  for (const [n, f] of PASOS) await B.uno(n, () => f(null));
  B.fin();
}
export async function seguir(parada: string): Promise<void> {
  for (const [n, f] of PASOS) await f(parada).catch((e) => console.error(`[camion] ${n} ${parada}: lo sigue el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}
