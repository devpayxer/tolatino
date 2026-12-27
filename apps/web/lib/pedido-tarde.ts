import "server-only";
import { soloCobros } from "./aviso-dinero";
import { CAPTURA_TERMINAL } from "./deposito-comun";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { cobrarOperacion, devDeLaLlave } from "./cobros";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { usd } from "./dinero-comun";
import { FRANJA_MIN } from "./encargos-comun";
import { DISPUTA_VIVA } from "./mercado";
import { totalPagaSql } from "./reparto-comun";
import { CERRO_RELOJ_SQL, DEL_RELOJ_SQL, paginaDe, panelDe, verNumero, AVISO_CLIENTE_SQL, CLIENTE_CANCELA_SQL, EFECTIVA_SQL, esMotivoTarde, ESPERA_DESDE_SQL, ESPERA_DOORDASH_SQL, MISMA_HORA_MANANA, MOTIVO_TARDE_L, NADIE_DESDE_SQL, GUARDA_MAS_SQL, GUARDA_NUEVA_SQL, GUARDA_VECES, HASTA_SQL, RECUERDA_SQL, REP_NO_LLEGA_SQL, AYUDA_VIVA_SQL, NO_RECOGIDO_SQL, OTRA_HORA_MIN, OTRA_HORA_VECES,
  PLAZO_CANCELA_SQL, PLAZO_SOLO_SQL, PLAZO_TARDE_EQUIPO_SQL, PROMETIDA_SQL, VIGENTE_SQL, PROPONE_SQL, SE_CANCELA_SOLO_SQL, SE_CIERRA_SQL, SIN_LISTO_SQL, SIN_RECOGER_SQL, FOGON_SIN_MARCAR_SQL, aLas, cuando, type CierreTarde, type SinRecoger, type TardeCliente, type TardePanel } from "./pedido-tarde-comun";

/* S-89 (docs/diseno/plan/s89-pedido-que-no-queda-listo.md) · El pedido del día o el encargo aceptado que llega a su hora sin estar listo (o sin salir), y el listo que
   nadie recoge. Antes se quedaban para siempre: el cliente, pagado y sin salida. Comparado con DoorDash (el negocio ajusta el tiempo; lo que tarda demasiado se
   cancela y el cliente recibe todo) y Uber Eats (el restaurante avisa del retraso; «cancelar» se abre cuando va muy tarde).
   - A la hora: al negocio, con sonido. Puede marcarlo «Listo» o proponer otra hora (hasta dos veces).
   - Después: al cliente. Puede esperar, aceptar la otra hora o cancelar con todo de vuelta (pedido-cancelar › cancelarTardeCliente).
   - Sin noticias del negocio: el equipo lo ve (alerta listo_stuck) y, más tarde, se cancela solo (cancelarTardeSolo).
   - Listo y nadie lo recoge: se le recuerda al cliente y se guarda hasta que cierra el local (un encargo, hasta el cierre del día siguiente; el negocio puede dar más). Después
     queda «No recogido»: la comida se hizo y lo cobrado se queda, como «nadie lo recibió» (EA-1); quien pidió tiene 7 días para decir que no estaba listo.
   - Asignado y su repartidor no llega por él: al negocio, para que lo cambie.
   Los plazos y las condiciones, en pedido-tarde-comun; el dinero de una cancelación, solo en pedido-cancelar. */
type Bi = { es: string; en: string };
export type ResTarde = { ok: true; hora?: Bi } | { ok: false; msg: Bi };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const NUMERO = /^(?:M-)?\d{1,12}$/;
const CAMBIO = no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
const ES_ENCARGO = `exists (select 1 from operation_encargos e where e.operation_id = o.id and e.clase = 'encargo')`;
const pared = (x: string) => `to_char(${x} at time zone c.timezone, 'YYYY-MM-DD HH24:MI')`;
const oNada = (x: string | null, hoy: string): Bi | null => (x ? cuando(x, hoy) : null);
/* Lo que pasaría a esa hora: listo para recoger, saldría o (un encargo con entrega) llegaría. */
const queria = (t: Bi, envio: boolean, enc: boolean): Bi => (!envio ? { es: `estaría listo para ${t.es}`, en: `would be ready for ${t.en}` } : enc ? { es: `llegaría antes de ${t.es}`, en: `would arrive before ${t.en}` } : { es: `saldría ${aLas(t).es}`, en: `would leave ${aLas(t).en}` });
/* Al avisar, el dinero se nombra solo si pagó en la app. */
const vuelve = (app: boolean): Bi => (app ? { es: " y te devolvemos todo", en: " and we refund everything" } : { es: "", en: "" });

/* ── Lo que ve cada quien ── */
type FilaT = { hoy: string; era: string; nueva: string | null; veces: number; acepto: boolean; espera: boolean; puede: boolean; desde: string | null; sola: string | null; paso: boolean; visible: boolean; propone: boolean; enc: boolean; envio: boolean; dd: boolean };
const COLS_T = `to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy, ${pared(PROMETIDA_SQL)} as era, ${pared("d.new_at")} as nueva, coalesce(d.times, 0)::int as veces, d.accepted_at is not null as acepto, d.waits_at is not null as espera,
  ${CLIENTE_CANCELA_SQL} as puede, case when d.accepted_at is not null then ${pared(`(d.new_at + ${AVISO_CLIENTE_SQL})`)} else ${pared(`(${PROMETIDA_SQL} + ${PLAZO_CANCELA_SQL})`)} end as desde,
  case when not ${ESPERA_DOORDASH_SQL} then ${pared(`(${EFECTIVA_SQL} + ${PLAZO_SOLO_SQL})`)} end as sola, now() >= ${EFECTIVA_SQL} as paso, ${ES_ENCARGO} as enc, coalesce(o.mode, 'pickup') = 'delivery' as envio,
  (d.new_at is not null or now() >= ${PROMETIDA_SQL} + ${AVISO_CLIENTE_SQL}) as visible, ${PROPONE_SQL} as propone, ${ESPERA_DOORDASH_SQL} as dd`;
const DE_T = `from operations o join cities c on c.id = o.city_id left join operation_delays d on d.operation_id = o.id`;

export async function tardeDelCliente(userId: string, numero: string): Promise<TardeCliente | null> {
  if (!NUMERO.test(numero)) return null;
  const x = (await db().query<FilaT>(`select ${COLS_T} ${DE_T} where o.number = $1 and o.user_id = $2::uuid and ${SIN_LISTO_SQL}`, [numero, userId])).rows[0];
  if (!x || !x.visible) return null;
  const nueva = oNada(x.nueva, x.hoy);
  return { era: cuando(x.era, x.hoy), nueva: nueva && queria(nueva, x.envio, x.enc), hora: nueva, dd: x.dd, visto: x.nueva, paso: x.paso, acepto: x.acepto, espera: x.espera, puede: x.puede, desde: x.puede ? null : oNada(x.desde, x.hoy), sola: oNada(x.sola, x.hoy), veces: x.veces };
}
/* El panel: mientras se le puede proponer otra hora, ya la propuso o ya pasó la suya. Las horas que se ofrecen salen ya calculadas y con el negocio abierto. */
export async function tardeDelPanel(negocio: string, numero: string): Promise<TardePanel | null> {
  if (!NUMERO.test(numero)) return null;
  const x = (await db().query<FilaT & { op: string }>(`select o.id::text as op, ${COLS_T} ${DE_T} where o.number = $1 and o.business_id = $2 and ${SIN_LISTO_SQL}`, [numero, negocio])).rows[0];
  if (!x || !(x.paso || x.nueva || x.propone)) return null;
  const L = x.propone ? await horasQuePuede(db(), x.op, x.enc) : [];
  return { era: cuando(x.era, x.hoy), dd: x.dd, paso: x.paso, nueva: oNada(x.nueva, x.hoy), acepto: x.acepto, espera: x.espera, puede: x.puede, desde: x.puede ? null : oNada(x.desde, x.hoy), sola: oNada(x.sola, x.hoy),
    propone: L.map((h) => ({ min: h.min, at: h.at.toISOString(), hora: cuando(h.pared, x.hoy) })) };
}
export async function sinRecogerDelPanel(negocio: string, numero: string): Promise<SinRecoger | null> {
  if (!NUMERO.test(numero)) return null;
  const x = (await db().query<{ hoy: string; hasta: string | null; mas: string | null; puede: boolean; alcohol: boolean; may: boolean }>(
    `select to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy, ${pared(HASTA_SQL)} as hasta, coalesce(now() >= ${SE_CIERRA_SQL}, false) as puede, o.alcohol, o.mayoreo as may,
            case when not o.alcohol and (select d.hold_until is not null and d.hold_times < ${GUARDA_VECES} from operation_delays d where d.operation_id = o.id) then ${pared(GUARDA_MAS_SQL)} end as mas
       from operations o join cities c on c.id = o.city_id where o.number = $1 and o.business_id = $2 and ${SIN_RECOGER_SQL} and now() >= ${VIGENTE_SQL}`, [numero, negocio])).rows[0];
  return x ? { hasta: oNada(x.hasta, x.hoy), mas: oNada(x.mas, x.hoy), puede: x.puede, alcohol: x.alcohol, devuelve: x.may } : null;
}

/* ── Otra hora ── */
type Q = Pick<PoolClient, "query">;
/* De la hora en punto de 5 en 5, hacia arriba y siempre después de la prometida (un encargo se puede mover antes de que llegue la suya). «Mañana, misma hora» = la prometida, el primer día que quede al menos dos horas por delante. Cerrado a esa hora, no se
   ofrece (sin horario puesto, no se sabe: se ofrece).
   visto (COM-26): la hora que decía el botón. La lista avanza de 5 en 5 minutos con el reloj; si la que se vio es de hace un momento (hasta VISTO_MIN) y no ha pasado, es esa y no la siguiente. */
const VISTO_MIN = 10;
async function horasQuePuede(c: Q, op: string, enc: boolean, visto: Date | null = null): Promise<{ min: number; at: Date; pared: string }[]> {
  return (await c.query<{ min: number; at: Date; pared: string }>(
    `select x.min, x.at, ${pared("x.at")} as pared from operations o join cities c on c.id = o.city_id
       cross join lateral (select y.min, case when $3::timestamptz > now() and extract(epoch from $3::timestamptz)::numeric % 300 = 0 and y.at - $3::timestamptz between interval '0' and interval '${VISTO_MIN} minutes' then $3::timestamptz else y.at end as at from (select m.min, case when m.min = ${MISMA_HORA_MANANA}
           then ((${PROMETIDA_SQL} at time zone c.timezone) + make_interval(days => greatest(1, ceil(extract(epoch from now() + interval '2 hours' - ${PROMETIDA_SQL}) / 86400)::int))) at time zone c.timezone
           else to_timestamp(ceil(extract(epoch from now() + make_interval(mins => m.min)) / 300) * 300) end as at from unnest($2::int[]) m(min)) y) x
      where o.id = $1::bigint and x.at > ${PROMETIDA_SQL} and x.at <= coalesce(camion_hasta(o.id), x.at) and (negocio_abierto(o.business_id, (x.at at time zone c.timezone)::timestamp) or not exists (select 1 from business_hours h where h.business_id = o.business_id and h.module = '' and h.open))
      order by x.at`, [op, [...(enc ? OTRA_HORA_MIN.encargo : OTRA_HORA_MIN.pedido)], visto])).rows;
}
/* COM-26 · Se manda la hora que decía el botón (visto): si ya no es una de las que se pueden, no se cambia por otra; se vuelve a mirar la lista.
   El negocio propone otra hora (la acción del panel ya comprobó su permiso). El reloj y las veces se miran otra vez con el pedido tomado. */
export async function proponerHora(negocio: string, numero: string, userId: string, min: unknown, visto: unknown, alGuardar?: AlGuardar): Promise<ResTarde> {
  if (!NUMERO.test(numero)) return CAMBIO;
  const v = typeof visto === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(visto) ? new Date(visto) : null, vio = v && !Number.isNaN(v.getTime()) ? v : null;
  const r = await txAuditada(alGuardar, async (c): Promise<{ ok: true; op: string; at: string; hoy: string; uid: string; biz: string; enc: boolean; envio: boolean; app: boolean; veces: number } | { ok: false; msg: Bi }> => {
    const id = (await c.query<{ id: string }>(`select o.id::text from operations o where o.business_id = $1 and o.number = $2 and ${DEL_RELOJ_SQL} for update of o`, [negocio, numero])).rows[0]?.id;
    if (!id) return no("Ese pedido no existe.", "That order does not exist.");
    const o = (await c.query<{ puede: boolean; vivo: boolean; veces: number; enc: boolean; envio: boolean; app: boolean; uid: string; biz: string; ciudad: string; hoy: string }>(
      `select ${PROPONE_SQL} as puede, ${SIN_LISTO_SQL} as vivo, coalesce(d.times, 0)::int as veces, ${ES_ENCARGO} as enc, coalesce(o.mode, 'pickup') = 'delivery' as envio, o.pay_mode = 'app' as app, o.user_id::text as uid, b.name as biz, o.city_id as ciudad,
              to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy
         ${DE_T} join businesses b on b.id = o.business_id where o.id = $1::bigint`, [id])).rows[0]!;
    if (!o.vivo) return CAMBIO;
    if (!o.puede) return o.veces >= OTRA_HORA_VECES ? no("Ya propusiste otra hora dos veces: márcalo listo o cancélalo.", "You already suggested another time twice: mark it ready or cancel it.")
      : no("Todavía no: se propone otra hora cuando llega la hora prometida o cuando pasa la que ya propusiste.", "Not yet: you can suggest another time once the promised time, or the one you already suggested, has come.");
    const h = (await horasQuePuede(c, id, o.enc, vio)).find((x) => x.min === min);
    if (!h) return no("Elige una de las horas de la lista.", "Choose one of the times on the list.");
    if (h.at.getTime() !== vio?.getTime()) return no("Las horas cambiaron mientras elegías. Míralas otra vez y elige una.", "The times changed while you were choosing. Check them again and choose one.");
    await c.query(`insert into operation_delays (operation_id, business_id, city_id, times, new_at, proposed_at, proposed_by) values ($1::bigint, $2, $3, 1, $4, now(), $5::uuid)
                   on conflict (operation_id) do update set times = operation_delays.times + 1, new_at = excluded.new_at, proposed_at = excluded.proposed_at, proposed_by = excluded.proposed_by, accepted_at = null, waits_at = null`, [id, negocio, o.ciudad, h.at, userId]);
    const t = cuando(h.pared, o.hoy);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'new_time', 'member', $2, $3::jsonb)`, [id, userId, JSON.stringify({ es: `Propuso otra hora: para ${t.es}`, en: `Suggested another time: for ${t.en}` })]);
    return { ok: true, op: id, at: h.pared, hoy: o.hoy, uid: o.uid, biz: o.biz, enc: o.enc, envio: o.envio, app: o.app, veces: o.veces + 1 };
  });
  if (!r.ok) return r;
  const t = cuando(r.at, r.hoy);
  await (await import("./avisos")).avisar(r.uid, "ord_otra_hora", { num: verNumero(numero), negocio: r.biz, que: queria(t, r.envio, r.enc), dinero: vuelve(r.app) }, { href: paginaDe(numero), ref: ["order", numero], unaVez: `ord_otra_hora:${r.op}:${r.veces}` }).catch(() => undefined);
  return { ok: true, hora: t };
}
/* El cliente: «Me sirve» (la hora que vio: si el negocio propuso otra entre medias, la mira primero) o «Seguir esperando». Ninguna mueve dinero. */
export async function aceptarHora(userId: string, numero: string, visto: unknown): Promise<ResTarde> {
  const r = await contestar(userId, numero, true, String(visto ?? ""));
  if (!r) return CAMBIO;
  const t = cuando(r.nueva!, r.hoy);
  await evento(r.op, userId, { es: `Aceptó la otra hora: para ${t.es}`, en: `Accepted the new time: for ${t.en}` }, "new_time_ok");
  await (await import("./avisos")).avisarNegocio(r.biz, "biz_otra_hora_ok", { num: verNumero(numero), hora: t }, { href: panelDe(r.biz, numero), ref: ["order", numero], unaVez: `biz_otra_hora_ok:${r.op}:${r.veces}` }).catch(() => undefined);
  return { ok: true, hora: t };
}
export async function seguirEsperando(userId: string, numero: string): Promise<ResTarde> {
  const r = await contestar(userId, numero, false, null);
  return r ? { ok: true } : CAMBIO;
}
/* Con entrega, la hora que aceptó es la de salir: la de llegada (details.eta, la que leen el cliente, el panel y quien reparte) se mueve con ella y conserva el viaje. «r» guarda desde qué
   hora se contó, para que una segunda propuesta no sume el viaje dos veces. Un encargo promete llegar antes de esa hora: su franja termina ahí. La primera promesa no se toca. */
const MUEVE_LLEGADA = `update operations o set updated_at = now(), details = o.details || jsonb_build_object('eta', (o.details->'eta') || case when x.enc then jsonb_build_object('d1', (x.n - ${FRANJA_MIN} + 1440) % 1440, 'd2', x.n)
      else jsonb_build_object('r', x.n, 'd1', (x.n + least(x.v1, 180)) % 1440, 'd2', (x.n + least(x.v1, 180) + least(x.v2, 180)) % 1440) end)
   from (select p.id, y.n, ${ES_ENCARGO.replace("= o.id", "= p.id")} as enc, ((p.details->'eta'->>'d1')::int - coalesce((p.details->'eta'->>'r')::int, y.r, y.n) + 1440) % 1440 as v1, ((p.details->'eta'->>'d2')::int - (p.details->'eta'->>'d1')::int + 1440) % 1440 as v2
           from operations p join cities c on c.id = p.city_id join operation_delays d on d.operation_id = p.id
           cross join lateral (select extract(hour from d.new_at at time zone c.timezone)::int * 60 + extract(minute from d.new_at at time zone c.timezone)::int as n,
                                      extract(hour from p.ready_at at time zone c.timezone)::int * 60 + extract(minute from p.ready_at at time zone c.timezone)::int as r) y
          where p.id = $1::bigint and p.mode = 'delivery' and jsonb_typeof(p.details->'eta'->'d1') = 'number' and jsonb_typeof(p.details->'eta'->'d2') = 'number') x where o.id = x.id`;
async function contestar(userId: string, numero: string, acepta: boolean, visto: string | null): Promise<{ op: string; biz: string; nueva: string | null; hoy: string; veces: number } | null> {
  if (!NUMERO.test(numero)) return null;
  return tx(async (c) => {
    const id = (await c.query<{ id: string }>(`select o.id::text from operations o where o.user_id = $1::uuid and o.number = $2 and ${DEL_RELOJ_SQL} for update of o`, [userId, numero])).rows[0]?.id;
    if (!id) return null;
    const o = (await c.query<{ op: string; biz: string; ciudad: string; nueva: string | null; hoy: string; veces: number }>(
      `select o.id::text as op, o.business_id as biz, o.city_id as ciudad, ${pared("d.new_at")} as nueva, to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy, coalesce(d.times, 0)::int as veces ${DE_T}
        where o.id = $1::bigint and o.user_id = $2::uuid and ${SIN_LISTO_SQL} and ${acepta ? `d.new_at is not null and d.accepted_at is null and ${pared("d.new_at")} = $3` : `now() >= ${PROMETIDA_SQL} and $3::text is null`}`, [id, userId, visto])).rows[0];
    if (!o) return null;
    await c.query(`insert into operation_delays (operation_id, business_id, city_id) values ($1::bigint, $2, $3) on conflict (operation_id) do nothing`, [id, o.biz, o.ciudad]);
    await c.query(`update operation_delays set ${acepta ? "accepted_at = now()" : "waits_at = coalesce(waits_at, now())"} where operation_id = $1::bigint`, [id]);
    if (acepta) await c.query(MUEVE_LLEGADA, [id]);
    return o;
  });
}
const evento = (op: string, quien: string, nota: Bi, kind: string) => db().query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, 'user', $3, $4::jsonb)`, [op, kind, quien, JSON.stringify(nota)]);

/* ── Listo y nadie lo recogió ── */
/* El negocio le da más tiempo: hasta el cierre del siguiente día que abre, tres veces como mucho. Con alcohol no: no pasa la noche. Al cliente se le dice la hora nueva. */
export async function guardarMas(negocio: string, numero: string, userId: string, alGuardar?: AlGuardar): Promise<ResTarde> {
  if (!NUMERO.test(numero)) return CAMBIO;
  const r = await txAuditada(alGuardar, async (c): Promise<{ ok: true; f: FilaG; veces: number } | { ok: false; msg: Bi }> => {
    const id = (await c.query<{ id: string }>(`select o.id::text from operations o where o.business_id = $1 and o.number = $2 and ${DEL_RELOJ_SQL} for update of o`, [negocio, numero])).rows[0]?.id;
    if (!id) return no("Ese pedido no existe.", "That order does not exist.");
    const o = (await c.query<{ vivo: boolean; alcohol: boolean; veces: number | null }>(`select ${SIN_RECOGER_SQL} as vivo, o.alcohol, (select d.hold_times from operation_delays d where d.operation_id = o.id and d.hold_until is not null) as veces from operations o where o.id = $1::bigint`, [id])).rows[0]!;
    if (!o.vivo) return CAMBIO;
    if (o.alcohol) return no("Este pedido lleva alcohol: no se guarda de un día para otro.", "This order has alcohol: it cannot be held overnight.");
    if (o.veces === null) return no("Todavía no hace falta: primero se lo recordamos al cliente.", "Not needed yet: we remind the client first.");
    if (o.veces >= GUARDA_VECES) return no("Ya le diste más tiempo tres veces.", "You already gave more time three times.");
    await c.query(`update operation_delays d set hold_until = ${GUARDA_MAS_SQL}, hold_times = d.hold_times + 1 from operations o where o.id = d.operation_id and d.operation_id = $1::bigint`, [id]);
    const f = (await c.query<FilaG>(`select ${COLS_G} from operations o join cities c on c.id = o.city_id join businesses b on b.id = o.business_id where o.id = $1::bigint`, [id])).rows[0]!;
    const h = cuando(f.hasta, f.hoy);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'held_longer', 'member', $2, $3::jsonb)`, [id, userId, JSON.stringify({ es: `Lo guarda más tiempo: hasta ${h.es}`, en: `Holding it longer: until ${h.en}` })]);
    return { ok: true, f, veces: o.veces + 1 };
  });
  if (!r.ok) return r;
  await recordar(r.f, `mas${r.veces}`).catch(() => undefined);
  return { ok: true, hora: cuando(r.f.hasta, r.f.hoy) };
}
/* Queda «No recogido» cuando se cumple lo que se le dijo al cliente: lo hace el reloj, o el negocio si algo lo dejó pendiente. La comida se hizo: lo cobrado se queda. El
   alcohol no se entrega a otra persona: vuelve al estante y se devuelve su parte (como cuando no pasa la identificación, con su misma llave). Con una ayuda abierta o una
   disputa no se cierra: eso lo resuelve quien ya lo tiene. */
export const AYUDA_EQ = no("El cliente pidió ayuda con este pedido: decídela en Colas › Ayuda.", "The customer asked for help with this order: decide it in Queues › Help.");
class NoSale extends Error { constructor(readonly msg: Bi) { super(msg.es); } }
export async function cerrarNoRecogido(q: { negocio: string; userId: string } | { sistema: true } | { equipo: string; motivo: string } /* ya con su permiso: fogon-cerrar › cerrarPedidoEquipo */, numero: string): Promise<{ ok: true; ya?: true; dinero: Bi } | { ok: false; msg: Bi }> {
  if (!NUMERO.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  if (numero.startsWith("M-")) return "equipo" in q ? CAMBIO : (await import("./mayoreo-tarde")).cerrarMayoreoNoRecogido(q, numero); // mayoreo: vuelve todo, por el motor de los encargos
  const negocio = "negocio" in q ? q.negocio : null, actor = "negocio" in q ? q.userId : "equipo" in q ? q.equipo : null, por = "negocio" in q ? "business" : "equipo" in q ? "admin" : "system";
  // Fogón · Pasó su día sin marcar: no hace falta «Listo» ni esperar su plazo. El equipo cierra solo esos; el reloj, ninguno.
  type Vive = { listo: boolean; pasado: boolean }; const abierto = (x: Vive) => ("equipo" in q ? x.pasado : x.listo || (!!negocio && x.pasado)), entra = negocio ? { negocio } : "equipo" in q ? { equipo: q.equipo } : { sistema: "pedido-tarde" as const };
  const o0 = (await qAcceso<Vive & { id: string }>(entra, `select o.id::text, ${SIN_RECOGER_SQL} as listo, ${FOGON_SIN_MARCAR_SQL} as pasado from operations o where o.number = $1 and o.kind = 'order' and ($2::text is null or o.business_id = $2)`, [numero, negocio])).rows[0];
  if (!o0) return no("Ese pedido no existe.", "That order does not exist.");
  if (abierto(o0)) await cobrarOperacion(o0.id); // un encargo con el cobro a medias: se termina antes, fuera de la transacción
  const r = await tx(async (c0): Promise<{ ok: true; ya?: true; mandar?: string[] } | { ok: false; msg: Bi }> => {
    const c = c0 as PoolClient;
    if (!(await hayAcceso(c))) await ponerAcceso(c, entra);
    await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [o0.id]);
    await c.query(`select 1 from operations o where o.id = $1::bigint for update of o`, [o0.id]);
    const x = (await c.query<Vive & { stage: string | null; hecho: boolean; toca: boolean; ciudad: string; app: boolean; pago: string | null; alcohol: boolean; ayuda: boolean; disputa: boolean }>(
      `select ${SIN_RECOGER_SQL} as listo, ${FOGON_SIN_MARCAR_SQL} as pasado, o.stage, o.status = 'cancelled' and o.cancel_reason = 'no_recogido' as hecho, coalesce(now() >= ${SE_CIERRA_SQL}, false) as toca, o.city_id as ciudad, o.pay_mode = 'app' as app, o.alcohol,
              (select case when p.status in ('held', 'released') and p.failure_code = any($2::text[]) then 'failed' else p.status end from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) as pago, ${AYUDA_VIVA_SQL} as ayuda,
              exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status in ${DISPUTA_VIVA}) as disputa
         from operations o where o.id = $1::bigint`, [o0.id, [...CAPTURA_TERMINAL]])).rows[0]!, o = { ...x, vivo: abierto(x), toca: x.toca || (!("sistema" in q) && x.pasado) };
    if (o.hecho) return { ok: true, ya: true };
    if (!o.vivo) return CAMBIO;
    if (!o.toca) return no("Todavía no: se le guarda hasta la hora que le dijimos al cliente.", "Not yet: it is held until the time we told the client.");
    if (o.disputa) return no("El cliente reclamó este cobro a su banco: lo resuelve el equipo de To'Latino.", "The client disputed this charge with their bank: the To'Latino team resolves it.");
    if (o.ayuda && "equipo" in q) return AYUDA_EQ;
    if (o.ayuda) return no("El cliente pidió ayuda con este pedido: contéstale. Si en 24 horas no la pasa a To'Latino, puedes cerrarlo.", "The client asked for help with this order: answer them. If they do not send it to To'Latino within 24 hours, you can close it.");
    if (o.app && !["captured", "partially_refunded", "refunded"].includes(o.pago ?? "")) return o.pago === "failed" ? no("La tarjeta de este pedido no se dejó cobrar: no hay nada que quedarse. Ciérralo con «Cancelar pedido».", "The card for this order could not be charged: there is nothing to keep. Close it with “Cancel order”.") : no("El banco todavía no cobra este pedido. Prueba en un momento.", "The bank has not charged this order yet. Try again in a moment.");
    const alc = o.alcohol ? await alcoholAlEstante(c, o0.id, o.app) : { monto: 0, ids: [] };
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = 'no_recogido', updated_at = now() where id = $1::bigint`, [o0.id, por]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'not_collected', $2, $3, $4::jsonb)`,
      [o0.id, negocio ? "member" : por, actor, JSON.stringify("equipo" in q ? { es: "To'Latino lo cerró: nadie lo recogió", en: "To'Latino closed it: nobody picked it up" } : negocio ? { es: "El negocio dijo que nadie lo recogió", en: "The business said nobody picked it up" } : { es: "Se cerró solo: nadie lo recogió", en: "Closed automatically: nobody picked it up" })]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ($1, $2, 'pedido.no_recogido', 'operation', $3, $4, $5::jsonb, $6::jsonb, $7)`,
      ["equipo" in q ? "staff" : negocio ? "user" : "system", actor, o0.id, o.ciudad, JSON.stringify({ pedido: `#${numero}`, estado: o.stage ?? "preparing" }), JSON.stringify({ pedido: `#${numero}`, estado: "cancelado", motivo: "no_recogido", devuelve: alc.monto, efectivo: !o.app }), "equipo" in q ? q.motivo : MOTIVO_TARDE_L.no_recogido.es]);
    return { ok: true, mandar: alc.ids };
  }).catch((e: unknown) => { if (e instanceof NoSale) return { ok: false as const, msg: e.msg }; throw e; });
  if (!r.ok) return r;
  // Lo del alcohol ya quedó anotado con su llave: si la pasarela no contesta, lo termina el barrido de las devoluciones.
  for (const id of r.mandar ?? []) await (await import("./cobros")).ejecutarDevolucionPago(id).catch(() => undefined);
  const dinero = await dineroNoRecogido(o0.id);
  await avisarNoRecogido(o0.id);
  return { ok: true, ...(r.ya ? { ya: true as const } : {}), dinero: dinero.negocio };
}
/* El alcohol de uno que nadie recogió, en la transacción que lo cierra: sus líneas quedan devueltas, vuelve al inventario y su parte (con su impuesto) se anota para devolver.
   Si no se puede anotar, no se cierra nada. */
async function alcoholAlEstante(c: PoolClient, op: string, app: boolean): Promise<{ monto: number; ids: string[] }> {
  await c.query(`update operation_lines l set returned_at = now() where l.operation_id = $1::bigint and l.returned_at is null and l.status = 'ok' and l.alcohol_class is not null`, [op]);
  await (await import("./pedidos")).devolver(c, op, true);
  if (!app) return { monto: 0, ids: [] };
  const z = (await c.query<{ saldo: number; ya: number }>(`select coalesce(sum(cobro_queda(p.id)), 0)::int as saldo, coalesce(sum(cobro_devuelto(p.id)), 0)::int as ya
      from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded')`, [op])).rows[0]!;
  // Lo que el negocio ya le devolvió (por la cerveza o por otra cosa) cuenta: el alcohol no se devuelve dos veces.
  const monto = Math.min(await (await import("./alcohol-entrega")).alcoholDevuelto(op, c) - z.ya, z.saldo);
  if (monto <= 0) return { monto: 0, ids: [] };
  const a = await (await import("./cobros")).anotarDevolucionOperacion(c, { opId: op, centavos: monto, kinds: ["full", "extra"], por: "policy", actorId: null, motivo: "Alcohol que nadie recogió: vuelve a la tienda", idem: `alc-vuelta-${op}` });
  if (!a.ok) throw new NoSale(a.msg);
  return { monto, ids: a.ids };
}
/* Qué fue del dinero de uno que nadie recogió: de los cobros y sus devoluciones (las que van en camino también), sin mover nada. */
export async function dineroNoRecogido(op: string): Promise<{ cliente: Bi; negocio: Bi }> {
  const p = (await qAcceso<{ st: string; dev: number; queda: number }>({ sistema: "pedido-tarde" }, `select p.status as st, cobro_devuelto(p.id) as dev, cobro_queda(p.id) as queda
      from payments p where p.operation_id = $1::bigint and p.kind = 'full' order by p.id desc limit 1`, [op])).rows[0];
  if (!p || p.st === "released" || p.st === "failed") return { cliente: { es: "No se te cobró nada.", en: "You were not charged." }, negocio: { es: "No se cobró nada: se pagaba en el local.", en: "Nothing was charged: it was to be paid at the store." } };
  if (p.queda <= 0) return { cliente: { es: "Se te devolvió todo.", en: "Everything was refunded." }, negocio: { es: "Se devolvió todo.", en: "Everything was refunded." } };
  if (p.dev > 0) return { cliente: { es: `Te devolvemos ${usd(p.dev)}. Los otros ${usd(p.queda)} no: el pedido se preparó.`, en: `We refund ${usd(p.dev)}. The other ${usd(p.queda)} is not refunded: the order was prepared.` },
    negocio: { es: `Se devuelven ${usd(p.dev)} al cliente; los otros ${usd(p.queda)} quedan cobrados.`, en: `${usd(p.dev)} is refunded to the client; the other ${usd(p.queda)} stays charged.` } };
  return { cliente: { es: `No hay devolución de los ${usd(p.queda)}: el pedido se preparó.`, en: `The ${usd(p.queda)} is not refunded: the order was prepared.` }, negocio: { es: `No se devuelve nada: el cobro de ${usd(p.queda)} queda como está.`, en: `Nothing is refunded: the ${usd(p.queda)} charge stays as it is.` } };
}
async function avisarNoRecogido(op: string): Promise<void> {
  const o = (await db().query<{ uid: string; num: string; biz: string }>(`select o.user_id::text as uid, o.number as num, b.name as biz from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.cancel_reason = 'no_recogido'`, [op])).rows[0];
  if (!o) return;
  if (o.num.startsWith("M-")) { await (await import("./mayoreo-tarde")).cerrarMayoreoNoRecogido({ sistema: true }, o.num); return; } // uno de mayoreo ya cerrado: solo termina lo que falte
  const d = (await dineroNoRecogido(op)).cliente;
  await (await import("./avisos")).avisar(o.uid, "ord_no_recogido", { num: verNumero(o.num), negocio: o.biz, dinero: { es: ` ${d.es} Si no estaba listo, ábrelo y pide ayuda: tienes 7 días.`, en: ` ${d.en} If it was not ready, open it and ask for help: you have 7 days.` } }, { href: paginaDe(o.num), ref: ["order", o.num], unaVez: `ord_no_recogido:${op}` }).catch(() => undefined);
}

/* ── El barrido (lib/barrido.ts, cada minuto; operations_pedidos_aceptados_idx, 0865) ── */
const TANDA = 100;
const REINTENTO_MIN = 15;
type FilaB = { id: string; num: string; uid: string; biz: string; negocio: string; ciudad: string; total: number; hoy: string; era: string; desde: string; hasta: string | null; veces: number; envioEnc: boolean; dd: boolean; app: boolean;
  avisaNegocio: boolean; avisaCliente: boolean; avisaEquipo: boolean; cancela: boolean };
const CUANDO_CLIENTE = `coalesce(d.new_at, ${PROMETIDA_SQL}) + ${AVISO_CLIENTE_SQL}`;
const LLAVE_CLIENTE = `'ord_tarde:' || o.id || case when d.new_at is null then '' else ':' || d.times end`;
const marca = (k: string) => db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [k]);
/* El recordatorio dice hasta cuándo se lo guardan y qué pasa con el dinero: es lo que vale. */
type FilaG = { id: string; num: string; uid: string; biz: string; negocio: string; hoy: string; hasta: string; app: boolean; alcohol: boolean; apura: boolean; may: boolean; cam: boolean; ido: boolean };
const colsG = (hasta: string) => `o.id::text, o.number as num, o.user_id::text as uid, o.business_id as biz, b.name as negocio, to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy, o.pay_mode = 'app' as app, o.alcohol, o.mayoreo as may, camion_de(o.id) as cam, camion_ido(o.id) as ido, ${pared(hasta)} as hasta,
  not negocio_abierto(o.business_id, ((${hasta} - interval '5 minutes') at time zone c.timezone)::timestamp) and exists (select 1 from business_hours h where h.business_id = o.business_id and h.module = '' and h.open) as apura`;
const guarda = (x: FilaG): Bi => { const h = cuando(x.hasta, x.hoy), ya: Bi = x.apura ? { es: " A esa hora el local ya está cerrado: pasa cuanto antes o escríbeles.", en: " The business is already closed by then: go as soon as you can or message them." } : { es: "", en: "" },
    id: Bi = { es: `${ya.es}${x.alcohol ? " Lleva tu identificación." : ""}`, en: `${ya.en}${x.alcohol ? " Bring your ID." : ""}` };
  // C-9 · En un camión se guarda hasta que se va, y nunca se va sin devolver antes de media hora de su hora (T12).
  if (x.ido) return { es: "El camión ya se fue y pasó más de media hora de tu hora. Queda como no recogido y no se devuelve, porque ya se preparó" + (x.alcohol ? "; solo vuelve lo del alcohol." : "."), en: "The truck has left and more than half an hour passed since your time. It is marked as not picked up and is not refunded, because it was already prepared" + (x.alcohol ? "; only the alcohol is refunded." : ".") };
  if (x.cam) return { es: `Te espera al menos 30 minutos desde tu hora, y hasta que el camión se vaya: a más tardar ${h.es}.${x.alcohol ? " Lleva tu identificación." : ""} Después queda como no recogido y no se devuelve, porque ya se preparó${x.alcohol ? "; solo vuelve lo del alcohol" : ""}.`, en: `It waits at least 30 minutes from your time, and until the truck leaves: ${h.en} at the latest.${x.alcohol ? " Bring your ID." : ""} After that it is marked as not picked up and is not refunded, because it was already prepared${x.alcohol ? "; only the alcohol is refunded" : ""}.` };
  if (x.may) return { es: `Te lo guardan hasta ${h.es}.${id.es} Después se cancela${x.app ? " y se te devuelve lo que pagaste" : ""}.`, en: `They will hold it until ${h.en}.${id.en} After that it is cancelled${x.app ? " and you get back what you paid" : ""}.` };
  return x.app ? { es: `Te lo guardan hasta ${h.es}.${id.es} Después queda como no recogido y no se devuelve, porque ya se preparó${x.alcohol ? "; solo vuelve lo del alcohol" : ""}.`, en: `They will hold it until ${h.en}.${id.en} After that it is marked as not picked up and is not refunded, because it was already prepared${x.alcohol ? "; only the alcohol is refunded" : ""}.` }
    : { es: `Te lo guardan hasta ${h.es}.${id.es}`, en: `They will hold it until ${h.en}.${id.en}` }; };
const COLS_G = colsG(HASTA_SQL);
/* Lo mismo en su pedido, desde que está listo: hasta cuándo se lo guardan y qué pasa después (antes del primer recordatorio, el plazo que le tocaría). */
export async function guardaDelCliente(userId: string, numero: string): Promise<Bi | null> {
  if (!NUMERO.test(numero)) return null;
  const x = (await db().query<FilaG>(`select ${colsG(`coalesce(${HASTA_SQL}, ${GUARDA_NUEVA_SQL})`)} from operations o join cities c on c.id = o.city_id join businesses b on b.id = o.business_id
    where o.number = $1 and o.user_id = $2::uuid and ${SIN_RECOGER_SQL}`, [numero, userId])).rows[0];
  return x ? guarda(x) : null;
}
/* k: cuál de los recordatorios; cada uno sale una vez. */
async function recordar(x: FilaG, k: string): Promise<void> {
  const llave = `ord_sin_recoger:${x.id}${k === "primero" ? "" : `:${k}`}`;
  // Mayoreo: al cerrarse vuelve todo, así que quien vende se entera antes (por si ya se lo llevaron y no lo marcó). Sin ese aviso no se anota el recordatorio, y sin recordatorio no se cierra.
  if (x.may && !k.startsWith("mas")) {
    const h = cuando(x.hasta, x.hoy), d: Bi = x.app ? { es: " y se le devuelve todo", en: " and fully refunded" } : { es: "", en: "" };
    if ((await (await import("./avisos")).avisarNegocio(x.biz, "biz_sin_recoger", { num: verNumero(x.num), hora: h, dinero: soloCobros(d) }, { href: panelDe(x.biz, x.num), ref: ["order", x.num], unaVez: `biz_sin_recoger:${x.id}:${k}` })) === false) return;
  }
  if (x.ido) { if ((await (await import("./avisos")).avisar(x.uid, "cam_se_fue", { num: x.num, negocio: x.negocio }, { href: paginaDe(x.num), ref: ["order", x.num], unaVez: `cam_se_fue:${x.id}` })) !== false) await marca(llave); return; }
  if ((await (await import("./avisos")).avisar(x.uid, "ord_sin_recoger", { num: verNumero(x.num), negocio: x.negocio, que: guarda(x) }, { href: paginaDe(x.num), ref: ["order", x.num], unaVez: llave })) !== false) await marca(llave);
}
/* Una alerta por pedido: se cierra sola cuando deja de estar atrasado. */
const abierta = (k: string) => `exists (select 1 from money_alerts a where a.kind = 'listo_stuck' and a.subject_id = ${k})`;

export async function barrerPedidosTarde(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("pedidosTarde"), A = await import("./avisos"), D = await import("./dinero-alertas");
  await B.uno("tarde", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<FilaB>(
    `select * from (select o.id::text, o.number as num, o.user_id::text as uid, o.business_id as biz, b.name as negocio, o.city_id as ciudad, coalesce(${totalPagaSql("o")}, 0) as total, to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy,
              ${pared(EFECTIVA_SQL)} as era, ${pared(`(${CUANDO_CLIENTE} - ${AVISO_CLIENTE_SQL} + case when d.accepted_at is null then ${PLAZO_CANCELA_SQL} else ${AVISO_CLIENTE_SQL} end)`)} as desde, null::text as hasta, coalesce(d.times, 0)::int as veces,
              coalesce(o.mode, 'pickup') = 'delivery' and ${ES_ENCARGO} and d.new_at is null as "envioEnc", ${ESPERA_DOORDASH_SQL} as dd, o.pay_mode = 'app' as app, ${EFECTIVA_SQL} as orden,
              not ${ESPERA_DOORDASH_SQL} and now() >= ${EFECTIVA_SQL} and (d.warned_at is null or d.warned_at < ${EFECTIVA_SQL}) as "avisaNegocio",
              now() >= ${CUANDO_CLIENTE} and not exists (select 1 from notif_once n where n.key = ${LLAVE_CLIENTE}) as "avisaCliente",
              now() >= ${EFECTIVA_SQL} + ${PLAZO_TARDE_EQUIPO_SQL} and not ${abierta(`'listo:' || o.id`)} as "avisaEquipo",
              ${SE_CANCELA_SOLO_SQL} and (d.tried_at is null or d.tried_at < now() - interval '${REINTENTO_MIN} minutes') as cancela
         from operations o join cities c on c.id = o.city_id join businesses b on b.id = o.business_id left join operation_delays d on d.operation_id = o.id
        where o.kind in ('order', 'market_order') and ${DEL_RELOJ_SQL} and o.status = 'confirmed' and ${SIN_LISTO_SQL} and now() >= ${PROMETIDA_SQL} and ${EFECTIVA_SQL} > now() - interval '30 days' and not (o.id = any($1::bigint[]))) x
      where x."avisaNegocio" or x."avisaCliente" or x."avisaEquipo" or x.cancela order by x.orden, x.id limit ${TANDA}`, [vistos])).rows, (x) => x.id, async (x) => {
    const ref: [string, string] = ["order", x.num], panel = panelDe(x.biz, x.num);
    // Primero lo que cierra: si se cancela, los demás avisos ya no aplican.
    if (x.cancela) {
      const r = await (await import("./pedido-cancelar")).cancelarTardeSolo(x.num);
      if (r.ok) return;
      await db().query(`update operation_delays set tried_at = now() where operation_id = $1::bigint`, [x.id]);
    }
    // Cada uno por su cuenta: un aviso que no sale no deja a los demás sin el suyo, y se reintenta en la próxima vuelta.
    if (x.avisaNegocio) await B.uno(`negocio ${x.id}`, async () => {
      const salio = x.envioEnc ? await (await import("./encargos-ciclo")).avisarEncargoSinSalir(x.id)
        : await A.avisarNegocio(x.biz, "biz_tarde", { num: verNumero(x.num), hora: cuando(x.era, x.hoy) }, { href: panel, ref, unaVez: `biz_tarde:${x.id}:${x.veces}` });
      if (salio !== false) await db().query(`insert into operation_delays (operation_id, business_id, city_id, warned_at) values ($1::bigint, $2, $3, now()) on conflict (operation_id) do update set warned_at = now()`, [x.id, x.biz, x.ciudad]);
    });
    if (x.avisaCliente) await B.uno(`cliente ${x.id}`, async () => {
      const k = `ord_tarde:${x.id}${x.veces ? `:${x.veces}` : ""}`;
      if ((await A.avisar(x.uid, "ord_tardando", { num: verNumero(x.num), negocio: x.negocio, desde: cuando(x.desde, x.hoy), dinero: vuelve(x.app), que: x.dd ? { es: "está listo y DoorDash todavía no lo recoge", en: "is ready and DoorDash has not picked it up yet" } : { es: "todavía no está", en: "is not ready yet" } }, { href: paginaDe(x.num), ref, unaVez: `ord_tardando:${x.id}:${x.veces}` })) !== false) await marca(k);
    });
    if (x.avisaEquipo) await D.alertar("listo_stuck", `listo:${x.id}`, { monto: x.total, negocio: x.biz, ciudad: x.ciudad, detalle: x.dd
      ? { es: `El pedido ${verNumero(x.num)} de ${x.negocio} está listo desde ${cuando(x.era, x.hoy).es} y DoorDash no lo ha recogido. Míralo en DoorDash y, si no va, cancélalo`, en: `${x.negocio}'s order ${verNumero(x.num)} has been ready since ${cuando(x.era, x.hoy).en} and DoorDash has not picked it up. Check it in DoorDash and cancel it if it is not coming` }
      : { es: `El pedido ${verNumero(x.num)} de ${x.negocio} era para ${cuando(x.era, x.hoy).es} y sigue sin estar listo. Llama al negocio: que lo marque listo, proponga otra hora o lo cancele`, en: `${x.negocio}'s order ${verNumero(x.num)} was for ${cuando(x.era, x.hoy).en} and is still not ready. Call the business: they should mark it ready, suggest another time or cancel it` } });
  }));
  await B.uno("sinRecoger", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<{ id: string; num: string; biz: string; negocio: string; ciudad: string; total: number; hoy: string; era: string; recuerda: string | null; cierra: boolean; alerta: boolean }>(
    `select * from (select o.id::text, o.number as num, o.business_id as biz, b.name as negocio, o.city_id as ciudad, coalesce(${totalPagaSql("o")}, 0) as total, to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy, ${pared(ESPERA_DESDE_SQL)} as era,
              ${ESPERA_DESDE_SQL} as orden, ${RECUERDA_SQL} as recuerda, coalesce(now() >= ${SE_CIERRA_SQL}, false) and (d.tried_at is null or d.tried_at < now() - interval '1 hour') as cierra, ${abierta(`'reco_:' || o.id`)} as alerta
         from operations o join cities c on c.id = o.city_id join businesses b on b.id = o.business_id left join operation_delays d on d.operation_id = o.id
        where o.kind in ('order', 'market_order') and ${DEL_RELOJ_SQL} and o.status = 'confirmed' and ${SIN_RECOGER_SQL} and now() >= ${NADIE_DESDE_SQL} and ${ESPERA_DESDE_SQL} > now() - interval '30 days' and not (o.id = any($1::bigint[]))) x
      where x.recuerda is not null or x.cierra order by x.orden, x.id limit ${TANDA}`, [vistos])).rows, (x) => x.id, async (x) => {
    if (x.recuerda) {
      // La hora se anota antes de decirla, con el pedido tomado: la que se dice es la que vale, aunque el aviso se repita o cambie el horario.
      if (x.recuerda === "primero") await tx(async (c) => { await c.query(`select 1 from operations where id = $1::bigint for update`, [x.id]);
        await c.query(`insert into operation_delays (operation_id, business_id, city_id, hold_until) select o.id, o.business_id, o.city_id, ${GUARDA_NUEVA_SQL} from operations o where o.id = $1::bigint and ${SIN_RECOGER_SQL}
          on conflict (operation_id) do update set hold_until = excluded.hold_until where operation_delays.hold_until is null`, [x.id]); });
      const f = (await db().query<FilaG>(`select ${COLS_G} from operations o join cities c on c.id = o.city_id join businesses b on b.id = o.business_id where o.id = $1::bigint and ${SIN_RECOGER_SQL} and ${HASTA_SQL} is not null`, [x.id])).rows[0];
      if (f) await recordar(f, x.recuerda);
      return;
    }
    const r = await cerrarNoRecogido({ sistema: true }, x.num);
    if (r.ok) return;
    // Lo que no se cierra solo (una ayuda viva, una disputa o un cobro a medias) lo mira el equipo, una vez; y se vuelve a probar cada hora, por si ya se resolvió.
    await db().query(`insert into operation_delays (operation_id, business_id, city_id, tried_at) values ($1::bigint, $2, $3, now()) on conflict (operation_id) do update set tried_at = now()`, [x.id, x.biz, x.ciudad]);
    if (!x.alerta) await D.alertar("listo_stuck", `reco_:${x.id}`, { monto: x.total, negocio: x.biz, ciudad: x.ciudad, detalle: { es: `El pedido ${verNumero(x.num)} de ${x.negocio} está listo desde ${cuando(x.era, x.hoy).es}, nadie lo recogió y no se pudo cerrar solo: ${r.msg.es}`, en: `${x.negocio}'s order ${verNumero(x.num)} has been ready since ${cuando(x.era, x.hoy).en}, nobody picked it up and it could not close by itself: ${r.msg.en}` } });
  }));
  // Asignado y el repartidor no llega por él: al negocio, una vez por cada vez que se asigna, para que le llame o lo cambie.
  await B.uno("repartidorNoLlega", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<{ id: string; num: string; biz: string; rep: string | null; k: string }>(
    `select * from (select o.id::text, o.number as num, o.business_id as biz, nullif(trim(d.display_name), '') as rep, 'biz_rep_no_llega:' || o.id || ':' || coalesce((select max(e.id) from operation_events e where e.operation_id = o.id and e.kind = 'driver_assigned'), 0) as k
         from operations o join delivery_drivers d on d.id = o.driver_id where o.kind = 'order' and o.status = 'confirmed' and ${REP_NO_LLEGA_SQL} and o.sent_at > now() - interval '60 days' and not (o.id = any($1::bigint[]))) x
      where not exists (select 1 from notif_once n where n.key = x.k) order by x.id limit ${TANDA}`, [vistos])).rows, (x) => x.id, async (x) => {
    if ((await A.avisarNegocio(x.biz, "biz_rep_no_llega", { num: x.num, rep: x.rep ?? { es: "El repartidor", en: "The driver" } }, { href: `/panel/${x.biz}/hoy?det=ped:${x.num}`, ref: ["order", x.num], unaVez: x.k })) !== false) await marca(x.k);
  }));
  // Lo mismo con uno cancelado por ir tarde: la función que cancela, sobre uno ya cancelado, solo termina lo que falte (misma llave, mismos avisos una vez).
  await B.uno("avisosCancelados", async () => { for (const x of (await db().query<{ id: string; num: string; uid: string | null }>(`select o.id::text, o.number as num, case when o.cancelled_by = 'user' then o.user_id::text end as uid from operations o
      where o.kind in ('order', 'market_order') and ${DEL_RELOJ_SQL} and o.status = 'cancelled' and ${CERRO_RELOJ_SQL} and o.cancelled_at between now() - interval '1 day' and now() - interval '2 minutes'
        and not exists (select 1 from notif_once n where n.key = 'ord_cx_tarde:' || o.id || ':' || o.user_id) order by o.id limit 50`)).rows)
    await B.uno(`cancelado ${x.id}`, async () => { const P = await import("./pedido-cancelar"); await (x.uid ? P.cancelarTardeCliente(x.uid, x.num) : P.cancelarTardeSolo(x.num)); }); });
  // El aviso de uno que se cerró y no salió (el proceso murió después de cerrar).
  await B.uno("avisos", async () => { for (const x of (await db().query<{ id: string }>(`select o.id::text from operations o where o.kind in ('order', 'market_order') and (${NO_RECOGIDO_SQL} or o.mayoreo and o.status = 'cancelled' and o.cancel_reason = 'no_recogido') and o.cancelled_at between now() - interval '1 day' and now() - interval '2 minutes'
      and not exists (select 1 from notif_once n where n.key = 'ord_no_recogido:' || o.id || ':' || o.user_id) order by o.id limit 50`)).rows) await B.uno(`cerrado ${x.id}`, () => avisarNoRecogido(x.id)); });
  await B.uno("cerrar", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<{ s: string }>(
    `select a.subject_id as s from money_alerts a
      where a.kind = 'listo_stuck' and not (a.subject_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
        and exists (select 1 from operations o where o.id = entero_o_nulo(substr(a.subject_id, 7)) and o.kind in ('order', 'market_order') and ${DEL_RELOJ_SQL} and (o.status <> 'confirmed' or a.subject_id like 'listo:%' and not ${SIN_LISTO_SQL}))
      order by a.id limit ${TANDA}`, [vistos])).rows, (x) => x.s, async (x) => {
    await D.cerrarAlertaSola("listo_stuck", x.s, { es: "Cerrada sola: el pedido ya siguió su camino o se cerró.", en: "Closed by itself: the order moved on or was closed." });
  }));
  B.fin();
}

/* ── Cómo se cuenta uno que se cerró por esto (la página de quien pidió y el panel). El dinero sale de los cobros: nunca de lo que se decidió. ── */
export async function cierreTarde(q: { negocio: string } | { usuario: string }, numero: string): Promise<{ cliente: CierreTarde; negocio: CierreTarde } | null> {
  if (!NUMERO.test(numero)) return null;
  const o = (await db().query<{ id: string; m: string; por: CierreTarde["por"]; may: boolean }>(
    `select o.id::text, o.mayoreo as may, o.cancel_reason as m, o.cancelled_by as por from operations o where o.number = $1 and ${DEL_RELOJ_SQL} and o.status = 'cancelled' and (${CERRO_RELOJ_SQL} or o.cancel_reason = 'no_recogido')
        and ($2::text is not null and o.business_id = $2 or $3::uuid is not null and o.user_id = $3::uuid)`, [numero, "negocio" in q ? q.negocio : null, "usuario" in q ? q.usuario : null])).rows[0];
  if (!o) return null;
  const m = o.m === "no_recogido" ? o.m : esMotivoTarde(o.m) ? o.m : null;
  if (!m) return null;
  const d = m === "no_recogido" && !o.may ? await dineroNoRecogido(o.id) : await dineroCancelado(o.id, o.may ? "ccx" : "pcx");
  return { cliente: { m, por: o.por, dinero: d.cliente }, negocio: { m, por: o.por, dinero: d.negocio } };
}
/* El de uno cancelado por ir tarde: todo de vuelta. Lo que la pasarela todavía no terminó se dice así. */
async function dineroCancelado(op: string, llave: "pcx" | "ccx" /* mayoreo: la de los encargos */): Promise<{ cliente: Bi; negocio: Bi }> {
  const p = (await qAcceso<{ id: string; st: string; falta: number; dev: number; held: number }>({ sistema: "pedido-tarde" },
    `select p.id::text, p.status as st, p.amount_cents - p.refunded_cents as falta, p.refunded_cents as dev, coalesce(p.held_cents, p.amount_cents) as held from payments p where p.operation_id = $1::bigint and p.kind = 'full' order by p.id desc limit 1`, [op])).rows[0];
  const D = await import("./devolucion-cancelar");
  const L: Array<import("./devolucion-cancelar").DevCancelar> = !p || p.st === "failed" ? [] : p.st === "held" ? [{ e: "retenida", monto: p.held }] : p.st === "released" ? [{ e: "liberada", monto: p.held }]
    : [(await devDeLaLlave(p.id, `${llave}-${op}`)) ?? (p.falta > 0 ? { e: "en_camino", monto: p.falta } : { e: "hecha", monto: p.dev })];
  if (!L.length) return { cliente: { es: "No se te cobró nada.", en: "You were not charged." }, negocio: { es: "Pagaba en efectivo o en el local: no había dinero que devolver.", en: "They were paying cash or at the store: there was no money to refund." } };
  const c = D.dineroAlCancelarVarios(await (await import("./devuelto-total")).conLoYaDevuelto(op, L)), n = D.dineroAlCancelarVarios(L, "negocio");
  return { cliente: { es: c.es.trim(), en: c.en.trim() }, negocio: { es: n.es.trim(), en: n.en.trim() } };
}
