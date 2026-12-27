import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, type Acceso, txAcceso } from "./acceso-db";
import { devolverTodo } from "./fiestas-devolver";
import { COLA_AYUDA_SQL } from "./colas";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { dineroAlCancelar, dineroAlNegocio, type DevCancelar } from "./devolucion-cancelar";
import { recalcularFiltrosFiesta } from "./fiestas";
import { diasDe, type Terminos } from "./fiestas-politica";
import { vigilarCancelan } from "./fiestas-vigilar";

/* FI-1a, P2 (docs/diseno/plan/fiestas-fi1a.md) · El día de la fiesta. Quién llegó, quién no, y qué pasa con el depósito:
   - «No ha llegado» del cliente devuelve todo solo si el negocio dijo «No voy», o pasó el rato y NO hay una llegada que se sostenga (a menos de unos metros, o que no se pudo medir).
     Con una llegada así decide el equipo: nadie devuelve ni cobra solo.
   - «El cliente no estaba» no cierra nada en el acto: el cliente tiene su plazo para decir «Sí estaba», y eso también lo decide el equipo.
   - Todo paso toma el candado de la fiesta (el mismo de confirmar y cancelar), bloquea la fila y vuelve a mirar: gana uno. El dinero va después, con una llave por fiesta.
   La coordenada del teléfono se compara en la consulta y no se guarda: queda cerca, lejos o sin medir. */
type Bi = { es: string; en: string };
export type ResD = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): ResD & { ok: false } => ({ ok: false, msg: { es, en } });
const CAMBIO = no("Esta fiesta ya cambió. Actualiza la pantalla.", "This party already changed. Refresh the screen.");
const NUM = /^F-\d{1,12}$/;

export type Dia = { id: string; num: string; biz: string; uid: string; city: string; ymd: string; status: string; visita: boolean; donde: { k?: string; id?: string } | null; min: number; dur: number; dep: number; terms: Terminos | null;
  llego: string | null; llego_min: number | null; tarde: string | null; resp: string | null; caso_at: string | null; noestaba: string | null; vence: string | null; llamo1: string | null; llamo1_min: number | null; llamo2: string | null;
  caso: boolean; antes: number; aviso: number; cancela: number; espera: number;
  pay: string | null; pid: string | null; amount: number | null; refunded: number | null };
const SEL = `select o.id::text, o.number as num, o.business_id as biz, o.user_id::text as uid, o.city_id as city, (o.scheduled_at at time zone c.timezone)::date::text as ymd, o.status,
    coalesce((o.details->>'visit')::boolean, false) as visita, o.details->'donde' as donde, floor(extract(epoch from now() - o.scheduled_at) / 60)::int as min, o.duration_min as dur, o.deposit_cents as dep, o.details->'terms' as terms,
    d.arrived_where as llego, floor(extract(epoch from now() - d.arrived_at) / 60)::int as llego_min, d.late_kind as tarde, d.reply as resp, d.case_at::text as caso_at, d.noshow_at::text as noestaba,
    (d.noshow_at + make_interval(hours => ${cfgSql("fiesta_noestaba_resp_h")}))::text as vence, d.call1_at::text as llamo1, floor(extract(epoch from now() - d.call1_at) / 60)::int as llamo1_min, d.call2_at::text as llamo2,
    exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved') as caso,
    ${cfgSql("fiesta_llegue_antes_h")}::int * 60 as antes, ${cfgSql("fiesta_nollego_min")}::int as aviso, ${cfgSql("fiesta_nollego_cancela_min")}::int as cancela, ${cfgSql("fiesta_noestaba_min")}::int as espera,
    p.status as pay, p.id::text as pid, p.amount_cents as amount, p.refunded_cents as refunded
  from operations o join cities c on c.id = o.city_id left join fiesta_dia d on d.operation_id = o.id left join payments p on p.operation_id = o.id and p.kind = 'deposit'
 where o.kind = 'party'`;

/* Lo que se puede hacer ahora, dicho UNA vez: lo miran las pantallas y cada paso lo vuelve a mirar con la fila bloqueada. */
export type Puede = { decidido: boolean; llegue: boolean; contestar: boolean; llamar: boolean; noEstaba: boolean; noHaLlegado: boolean; yaLlego: boolean; cancelar: boolean; revisar: boolean; siEstaba: boolean; terminar: boolean };
export function puedeEl(r: Dia): Puede {
  const viva = r.status === "confirmed" && !r.visita, tarde = !!r.tarde, noVa = r.resp === "no_voy", abierto = r.caso, decidido = !!r.caso_at && !r.caso;
  const llegada = (r.llego === "cerca" || r.llego === "sin_medir") && !noVa; // una llegada que se sostiene: no se devuelve solo
  const pasoElRato = r.min >= r.cancela;
  return {
    decidido: viva && decidido,
    llegue: viva && (!r.llego || r.llego === "lejos") && !abierto && !r.noestaba && r.min >= -r.antes && r.min < r.dur,
    contestar: viva && tarde && !r.resp && (!r.llego || r.llego === "lejos") && !abierto && !decidido,
    llamar: viva && !tarde && !r.noestaba && !abierto && !decidido && r.min >= 0 && r.min < r.dur,
    noEstaba: viva && !tarde && !r.noestaba && !abierto && !decidido && !!r.llego && r.llego !== "lejos" && Math.min(r.min, r.llego_min ?? 0) >= r.espera && !!r.llamo2,
    noHaLlegado: viva && !tarde && !r.noestaba && !abierto && !decidido && r.min >= r.aviso && r.min < r.dur + 1440,
    yaLlego: viva && tarde && !abierto && !decidido,
    cancelar: viva && tarde && !decidido && (noVa || (pasoElRato && !llegada)), // aunque ya lo tenga el equipo: sin llegada no hay nada que decidir, y su caso se cierra con esto
    revisar: viva && tarde && !abierto && !decidido && !noVa && pasoElRato && llegada,
    siEstaba: viva && !!r.noestaba && !abierto && !decidido,
    terminar: r.status === "confirmed" && r.min >= r.dur && !abierto && (decidido || (!tarde && !r.noestaba)),
  };
}

export async function puedeTerminar(c: PoolClient, opId: string): Promise<boolean> {
  const r = (await c.query<Dia>(`${SEL} and o.id = $1::bigint`, [opId])).rows[0];
  return !!r && puedeEl(r).terminar;
}

type Quien = { negocio: string } | { usuario: string } | { sistema: string };
const filtro = (q: Quien) => ("negocio" in q ? { w: "o.business_id = $2", v: q.negocio } : "usuario" in q ? { w: "o.user_id = $2::uuid", v: q.usuario } : { w: "$2::text is not null", v: "x" });
const acceso = (q: Quien): Acceso => ("sistema" in q ? { sistema: "fiestas-dia" } : q);
/* La fiesta con su candado y su fila bloqueada; f decide con lo que hay en ese momento. */
async function conFiesta<T>(q: Quien, numero: string, f: (c: PoolClient, r: Dia) => Promise<T>): Promise<T | (ResD & { ok: false })> {
  if (!NUM.test(numero)) return no("Esa fiesta no existe.", "That party does not exist.");
  const w = filtro(q);
  return tx(async (c) => {
    await ponerAcceso(c, acceso(q));
    // nosemgrep: tolatino-sql-con-texto-interpolado — filtro() da una de tres condiciones fijas; los valores van en $1 y $2
    const leer = async (lock: boolean) => (await c.query<Dia>(`${SEL} and o.number = $1 and ${w.w}${lock ? " for update of o" : ""}`, [numero, w.v])).rows[0];
    const r0 = await leer(false);
    if (!r0) return no("Esa fiesta no existe.", "That party does not exist.");
    await c.query(`select pg_advisory_xact_lock(hashtext('fiesta:' || $1 || ':' || $2))`, [r0.biz, r0.ymd]);
    const r = await leer(true);
    if (!r || r.ymd !== r0.ymd) return CAMBIO;
    await c.query(`insert into fiesta_dia (operation_id, business_id, city_id) values ($1::bigint, $2, $3) on conflict (operation_id) do nothing`, [r.id, r.biz, r.city]);
    // La fila del día se lee otra vez ya con el candado: otra persona pudo escribirla mientras se esperaba.
    return f(c, (await leer(true))!);
  });
}
type Actor = { k: "user" | "member" | "system"; id: string | null };
const ev = (c: PoolClient, op: string, kind: string, a: Actor, note: Bi) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, a.k, a.id, JSON.stringify(note)]);
const avisos = () => import("./fiestas-reservas");

/* El caso para el equipo: la ayuda de esa fiesta, ya escalada, en su cola. Una por fiesta (help_requests_op_idx). */
async function abrirCaso(c: PoolClient, r: Dia, texto: string): Promise<void> {
  const h = (await c.query<{ id: string }>(
    `insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, escalated_at, escalated_by)
     values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, $3, $4::uuid, 'nollego', $5, $6, 'escalated', now(), 'system')
     on conflict (operation_id) do update set status = 'escalated', escalated_at = now(), escalated_by = 'system', updated_at = now() where help_requests.status <> 'resolved' returning id::text`,
    [r.id, r.biz, r.city, r.uid, r.dep ? "devolver" : "avisar", texto.slice(0, 500)])).rows[0];
  if (!h) throw new Error(`fiestas-dia: la fiesta ${r.num} ya tenía una ayuda cerrada`);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'alta' on conflict do nothing`, [h.id, r.biz, r.city]);
  await c.query(`update fiesta_dia set case_at = now(), updated_at = now() where operation_id = $1::bigint`, [r.id]);
  await ev(c, r.id, "day_case", { k: "system", id: null }, { es: "Pasó al equipo de To'Latino", en: "Sent to the To'Latino team" });
}
const avisarCaso = async (numero: string) => { const A = await avisos(); await A.avisarCliente(numero, "fiesta_caso"); await A.avisarNeg(numero, "biz_fiesta_caso"); };

/* ── El negocio ── */
export type Punto = { lat: number; lng: number } | null;
const puntoSano = (p: unknown): Punto => { const x = p as { lat?: unknown; lng?: unknown } | null; return x && typeof x.lat === "number" && typeof x.lng === "number" && Math.abs(x.lat) <= 90 && Math.abs(x.lng) <= 180 ? { lat: x.lat, lng: x.lng } : null; };
export async function yaLlegue(negocio: string, numero: string, actorId: string, punto: unknown): Promise<ResD & { donde?: string }> {
  const p = puntoSano(punto);
  const r = await conFiesta({ negocio }, numero, async (c, x): Promise<ResD & { donde?: string }> => {
    if (!puedeEl(x).llegue) return CAMBIO;
    const k = x.donde?.k ?? "local";
    const m = p && (await c.query<{ m: number | null }>(
      `select round(st_distance(coalesce(${k === "casa" ? `(select a.geo from user_addresses a where a.id = uuid_o_nulo($3) and a.user_id = $4::uuid)` : `(select b.geo from businesses b where b.id = $3 and $4::text is not null)`}), st_setsrid(st_makepoint($1::float8, $2::float8), 4326)::geography))::int as m`,
      [p.lng, p.lat, k === "local" ? x.biz : x.donde?.id ?? null, x.uid])).rows[0]?.m;
    const tope = (await c.query<{ n: number }>(`select ${cfgSql("fiesta_llegue_m")}::int as n`)).rows[0]!.n;
    const donde = m == null ? "sin_medir" : m <= tope ? "cerca" : "lejos";
    await c.query(`update fiesta_dia set arrived_at = now(), arrived_where = $2, reply = null, reply_at = null, updated_at = now() where operation_id = $1::bigint`, [x.id, donde]);
    await ev(c, x.id, "day_arrived", { k: "member", id: actorId }, donde === "cerca" ? { es: "El negocio marcó «Ya llegué», en el lugar", en: "The business marked “I’m here”, at the place" }
      : donde === "lejos" ? { es: "El negocio marcó «Ya llegué», lejos del lugar", en: "The business marked “I’m here”, far from the place" } : { es: "El negocio marcó «Ya llegué» (no se pudo medir dónde)", en: "The business marked “I’m here” (location could not be measured)" });
    return { ok: true, donde };
  });
  if (r.ok && "donde" in r && r.donde !== "lejos") await (await avisos()).avisarCliente(numero, "fiesta_llego");
  return r;
}
export async function contestarTarde(negocio: string, numero: string, actorId: string, resp: "voy" | "no_voy"): Promise<ResD> {
  const r = await conFiesta({ negocio }, numero, async (c, x): Promise<ResD> => {
    if (!puedeEl(x).contestar) return CAMBIO;
    await c.query(`update fiesta_dia set reply = $2, reply_at = now(), updated_at = now() where operation_id = $1::bigint`, [x.id, resp]);
    await ev(c, x.id, "day_reply", { k: "member", id: actorId }, resp === "voy" ? { es: "El negocio contestó que va en camino", en: "The business replied it is on the way" } : { es: "El negocio contestó que no va", en: "The business replied it is not coming" });
    return { ok: true };
  });
  if (r.ok) await (await avisos()).avisarCliente(numero, resp === "voy" ? "fiesta_voy" : "fiesta_novoy");
  return r;
}
/* Tocar «Llamar al cliente»: guarda la hora (hacen falta dos, con 5 minutos entre una y otra) y da el teléfono, solo mientras dura la fiesta; cada vez que se da queda en el historial. */
const ENTRE_LLAMADAS = 5;
export async function llamarCliente(negocio: string, numero: string, actorId: string): Promise<{ ok: true; tel: string } | (ResD & { ok: false })> {
  return conFiesta({ negocio }, numero, async (c, x) => {
    if (!puedeEl(x).llamar) return CAMBIO;
    const tel = (await c.query<{ t: string | null }>(`select phone as t from users where id = $1::uuid`, [x.uid])).rows[0]?.t;
    if (!tel) return no("Esa persona no tiene teléfono en su cuenta.", "That person has no phone on their account.");
    const cual = !x.llamo1 ? "call1_at" : !x.llamo2 && (x.llamo1_min ?? 0) >= ENTRE_LLAMADAS ? "call2_at" : null;
    if (cual) {
      // nosemgrep: tolatino-sql-con-texto-interpolado — cual es uno de dos nombres fijos de columna
      await c.query(`update fiesta_dia set ${cual} = now(), updated_at = now() where operation_id = $1::bigint`, [x.id]);
    }
    await ev(c, x.id, "day_call", { k: "member", id: actorId }, { es: "El negocio llamó al cliente", en: "The business called the customer" });
    return { ok: true as const, tel };
  });
}
export async function clienteNoEstaba(negocio: string, numero: string, actorId: string): Promise<ResD> {
  let caso = false;
  const r = await conFiesta({ negocio }, numero, async (c, x): Promise<ResD> => {
    if (!puedeEl(x).noEstaba) return CAMBIO;
    await c.query(`update fiesta_dia set noshow_at = now(), updated_at = now() where operation_id = $1::bigint`, [x.id]);
    await ev(c, x.id, "day_noshow", { k: "member", id: actorId }, { es: "El negocio dijo que el cliente no estaba", en: "The business said the customer was not there" });
    // Sin poder medir que estuvo en el lugar no corre ningún plazo contra el cliente: lo mira el equipo.
    if (x.llego === "sin_medir") { caso = true; await abrirCaso(c, x, "El negocio dice que llegó y que el cliente no estaba. No se pudo medir dónde estaba el negocio al marcar «Ya llegué»."); }
    return { ok: true };
  });
  if (r.ok) { if (caso) await avisarCaso(numero); else await (await avisos()).avisarCliente(numero, "fiesta_noestaba", { horas: String((await db().query<{ n: number }>(`select ${cfgSql("fiesta_noestaba_resp_h")}::int as n`)).rows[0]!.n) }); }
  return r;
}

/* ── El cliente ── */
export type QueDia = "nollego" | "cerrado" | "yallego" | "cancelar" | "revisar" | "siestaba" | "termino";
export const QUE_DIA: readonly QueDia[] = ["nollego", "cerrado", "yallego", "cancelar", "revisar", "siestaba", "termino"];
export async function diaCliente(userId: string, numero: string, que: QueDia): Promise<ResD> {
  if (que === "termino") return (await avisos()).terminarFiesta({ usuario: userId }, numero, userId);
  if (que === "cancelar") return cancelarNoLlego(userId, numero);
  const yo: Actor = { k: "user", id: userId };
  const r = await conFiesta({ usuario: userId }, numero, async (c, x): Promise<ResD> => {
    const P = puedeEl(x);
    if (que === "nollego" || que === "cerrado") {
      if (!P.noHaLlegado) return CAMBIO;
      await c.query(`update fiesta_dia set late_at = now(), late_kind = $2, reply = null, reply_at = null, updated_at = now() where operation_id = $1::bigint`, [x.id, que === "cerrado" ? "cerrado" : "no_llego"]);
      await ev(c, x.id, "day_late", yo, que === "cerrado" ? { es: "El cliente dijo que está cerrado u ocupado", en: "The customer said it is closed or taken" } : { es: "El cliente dijo que no han llegado", en: "The customer said nobody has arrived" });
    } else if (que === "yallego") {
      if (!P.yaLlego) return CAMBIO;
      await c.query(`update fiesta_dia set late_at = null, late_kind = null, reply = null, reply_at = null, updated_at = now() where operation_id = $1::bigint`, [x.id]);
      await ev(c, x.id, "day_ok", yo, { es: "El cliente dijo que ya está todo bien", en: "The customer said everything is fine now" });
    } else {
      if (que === "siestaba" ? !P.siEstaba : !P.revisar) return CAMBIO;
      await abrirCaso(c, x, que === "siestaba" ? "El negocio dice que el cliente no estaba. El cliente dice que sí estaba." : `El cliente dice que no llegaron. El negocio marcó «Ya llegué» (${x.llego === "cerca" ? "en el lugar" : "no se pudo medir dónde"}).`);
    }
    return { ok: true };
  });
  if (!r.ok) return r;
  if (que === "nollego" || que === "cerrado") await (await avisos()).avisarNeg(numero, "biz_fiesta_tarde");
  if (que === "siestaba" || que === "revisar") await avisarCaso(numero);
  return r;
}

const soltarDia = (c: PoolClient, op: string) => c.query(`update party_days set removed_at = now() where operation_id = $1::bigint and removed_at is null`, [op]);
async function cancelarNoLlego(userId: string, numero: string): Promise<ResD> {
  let o: Dia | null = null;
  const r = await conFiesta({ usuario: userId }, numero, async (c, x): Promise<ResD> => {
    if (!puedeEl(x).cancelar) return CAMBIO;
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'no_llego', details = details || '{"perdio":false}'::jsonb, updated_at = now() where id = $1::bigint`, [x.id]);
    await soltarDia(c, x.id);
    await vigilarCancelan(c, x.biz, x.id);
    await cerrarCaso(c, x.id, "El negocio dijo que no iba: la fiesta quedó cancelada y se devuelve lo pagado.");
    await ev(c, x.id, "cancelled", { k: "user", id: userId }, { es: "El cliente canceló: no llegaron", en: "The customer cancelled: nobody arrived" });
    o = x; return { ok: true };
  });
  if (r.ok && o) {
    const d = await devolver(o, userId, "no_llego"), A = await avisos();
    await A.avisarCliente(numero, "fiesta_nollego", { dinero: dineroAlCancelar(d) }); await A.avisarNeg(numero, "biz_fiesta_nollego", { dinero: soloCobros(dineroAlNegocio(d)) });
    await recalcularFiltrosFiesta(db(), (o as Dia).biz);
  }
  return r;
}
/* Todo lo pagado vuelve, con la llave de la cancelación del cliente (una sola devolución por fiesta, la pida quien la pida). */
type Pago = Pick<Dia, "id" | "num" | "pay" | "pid" | "amount" | "refunded">;
const MOTIVO_DEV: Record<string, string> = { no_llego: "El negocio no llegó a la fiesta", no_estaba: "El cliente no estaba: su política devuelve el depósito", equipo: "Lo decidió el equipo de To'Latino", a_tiempo: "Cancelación a tiempo", arrepentirse: "Cancelación en las primeras 24 horas", solicitud: "Cancelada antes de confirmar", tarde: "Cancelación sin costo: el depósito se cobró a la vez" };
const devolver = (o: Pago, actorId: string | null, cx: string): Promise<DevCancelar> => devolverTodo(o, { actorId, motivo: MOTIVO_DEV[cx] ?? "Cancelación", idem: `fcx-${o.num}`, por: "policy" });
export async function cerrarCaso(c: PoolClient, op: string, motivo: string): Promise<void> {
  const h = (await c.query<{ id: string }>(`update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now(), updated_at = now(), resolution = $2 where operation_id = $1::bigint and reason = 'nollego' and status <> 'resolved' returning id::text`, [op, motivo])).rows[0];
  if (h) await c.query(`update queue_items set status = 'decided', decision = 'cerrada', reason = $2, decided_at = now() where subject_kind = 'help_request' and subject_id = $1 and status = 'open'`, [h.id, motivo]);
}

/* El equipo decide el caso (Colas › Ayuda), con el candado de la fiesta ya tomado (candadoCaso) y dentro de su transacción. Con monto: tiene que ser todo lo que queda, y la fiesta se cancela.
   Sin monto: si el negocio dijo que el cliente no estaba, se cierra con su política; si no, la fiesta sigue y se cierra como cualquiera. Un arreglo a medias va después, desde Transacciones. */
export async function candadoCaso(c: PoolClient, cola: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtext('fiesta:' || o.business_id || ':' || (o.scheduled_at at time zone ci.timezone)::date)) from queue_items q join help_requests h on h.id = q.subject_id::bigint
     join operations o on o.id = h.operation_id join cities ci on ci.id = o.city_id where q.id = $1::bigint and q.subject_kind = 'help_request' and o.kind = 'party'`, [cola]);
}
export type CasoFiesta = { mal: Bi } | { nada: true } | { cancelada: Dia; devuelve: boolean; queda: number };
export async function decidirCaso(c: PoolClient, opId: string, cents: number, staffId: string): Promise<CasoFiesta> {
  const x = (await c.query<Dia>(`${SEL} and o.id = $1::bigint for update of o`, [opId])).rows[0];
  if (!x || x.status !== "confirmed" || !x.caso_at) return { nada: true };
  const queda = x.pay === "held" ? x.dep : x.pay === "captured" || x.pay === "partially_refunded" ? Math.max(0, (x.amount ?? 0) - (x.refunded ?? 0)) : 0, usd = `$${(queda / 100).toFixed(2)}`; /* dinero fijo: super admin */
  if (cents > 0 && cents !== queda) return { mal: queda > 0 ? { es: `Aquí vuelve todo lo pagado (${usd}) y la fiesta se cancela: escribe ese monto, o resuelve sin monto.`, en: `Here everything paid (${usd}) goes back and the party is cancelled: enter that amount, or resolve without one.` }
    : { es: "Ahí no hay nada pagado en la app para devolver.", en: "There is nothing paid in the app there to refund." } };
  if (!cents && !x.noestaba) return { nada: true };
  const pierde = !cents && diasDe(x.terms) > 0 && queda > 0, cx = !cents ? "no_estaba" : x.tarde ? "no_llego" : "equipo";
  await c.query(`update operations set status = 'cancelled', cancelled_by = 'admin', cancelled_at = now(), cancel_reason = $3, details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [x.id, JSON.stringify({ perdio: pierde }), cx]);
  await soltarDia(c, x.id);
  if (cx === "no_llego") await vigilarCancelan(c, x.biz, x.id);
  await ev(c, x.id, "cancelled", { k: "system", id: staffId }, pierde ? { es: "El equipo de To'Latino la cerró: el depósito se queda con el negocio", en: "The To'Latino team closed it: the business keeps the deposit" } : { es: "El equipo de To'Latino la canceló: vuelve todo lo pagado en la app", en: "The To'Latino team cancelled it: everything paid in the app goes back" });
  return { cancelada: x, devuelve: !pierde, queda };
}
/* Después de guardar: el dinero, con la llave de siempre, y los avisos con lo que pasó. */
export async function trasDecidirCaso(d: { cancelada: Dia; devuelve: boolean; queda: number }, staffId: string): Promise<void> {
  const x = d.cancelada, r = d.devuelve ? await devolver(x, staffId, "equipo") : null, A = await avisos(), usd = `$${(d.queda / 100).toLocaleString("en-US")}`;
  await A.avisarCliente(x.num, "fiesta_caso_fin", { dinero: r ? dineroAlCancelar(r) : { es: `El depósito de ${usd} se queda con el negocio.`, en: `The business keeps the ${usd} deposit.` } });
  await A.avisarNeg(x.num, "biz_fiesta_caso_fin", { dinero: soloCobros(r ? dineroAlNegocio(r) : { es: ` El depósito de ${usd} se queda contigo.`, en: ` You keep the ${usd} deposit.` }) });
  await recalcularFiltrosFiesta(db(), x.biz);
}

/* ── Lo que ven las dos pantallas ── */
export type DiaVista = Puede & { min: number; llego: string | null; tarde: string | null; resp: string | null; noEstabaVence: string | null; enCaso: boolean; llamadas: number; lugarFijo: boolean; plazos: { cancela: number; espera: number } };
export async function vistaDia(q: { negocio: string } | { usuario: string }, numero: string): Promise<DiaVista | null> {
  const r = (await txAcceso(q, (c) => ("negocio" in q ? c.query<Dia>(`${SEL} and o.number = $1 and o.business_id = $2`, [numero, q.negocio])
    : c.query<Dia>(`${SEL} and o.number = $1 and o.user_id = $2::uuid`, [numero, q.usuario])))).rows[0];
  return r ? { ...puedeEl(r), min: r.min, llego: r.llego, tarde: r.tarde, resp: r.resp, noEstabaVence: r.vence, enCaso: r.caso && !!r.caso_at, llamadas: r.llamo2 ? 2 : r.llamo1 ? 1 : 0, lugarFijo: (r.donde?.k ?? "local") === "local", plazos: { cancela: r.cancela, espera: r.espera } } : null;
}

/* ── El barrido: nadie se queda a medias ── */
export async function barrerDia(numero: string | null = null): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("fiestasDia");
  // 1 · Un «No ha llegado» que nadie resolvió: al equipo. Nunca devuelve ni cobra solo.
  const T = (await db().query<{ num: string }>(`select o.number as num from fiesta_dia d join operations o on o.id = d.operation_id
    where o.status = 'confirmed' and d.case_at is null and d.late_at <= now() - make_interval(hours => ${cfgSql("fiesta_nollego_equipo_h")}) and ($1::text is null or o.number = $1) order by d.late_at limit 50`, [numero])).rows;
  await B.cada(T, (x) => `sin llegar ${x.num}`, async (x) => {
    let abrio = false;
    await conFiesta({ sistema: "x" }, x.num, async (c, r): Promise<ResD> => { if (r.status !== "confirmed" || !r.tarde || r.caso || r.caso_at) return CAMBIO; await abrirCaso(c, r, "El cliente dijo que no llegaron y ninguno de los dos lo cerró."); abrio = true; return { ok: true }; });
    if (abrio) await avisarCaso(x.num);
  });
  // 2 · «El cliente no estaba» sin respuesta en su plazo: cuenta como cancelada por él, con la política que se guardó al pedir.
  const N = (await db().query<{ num: string }>(`select o.number as num from fiesta_dia d join operations o on o.id = d.operation_id
    where o.status = 'confirmed' and d.case_at is null and d.noshow_at <= now() - make_interval(hours => ${cfgSql("fiesta_noestaba_resp_h")}) and ($1::text is null or o.number = $1) order by d.noshow_at limit 50`, [numero])).rows;
  await B.cada(N, (x) => `no estaba ${x.num}`, async (x) => {
    let o: Dia | null = null, pierde = false;
    await conFiesta({ sistema: "x" }, x.num, async (c, r): Promise<ResD> => {
      if (r.status !== "confirmed" || !r.noestaba || r.caso || r.caso_at) return CAMBIO;
      pierde = diasDe(r.terms) > 0 && r.dep > 0 && (r.pay === "captured" || r.pay === "partially_refunded");
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'no_estaba', details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [r.id, JSON.stringify({ perdio: pierde })]);
      await soltarDia(c, r.id);
      await ev(c, r.id, "cancelled", { k: "system", id: null }, { es: "El cliente no contestó: se cerró con la política de cancelación", en: "The customer did not answer: closed under the cancellation policy" });
      o = r; return { ok: true };
    });
    const f = o as Dia | null; if (!f) return;
    const A = await avisos(), queda = Math.max(0, (f.amount ?? 0) - (f.refunded ?? 0)), d = pierde ? null : await devolver(f, null, "no_estaba"), usd = `$${(queda / 100).toLocaleString("en-US")}`;
    await A.avisarCliente(x.num, "fiesta_noestaba_fin", { dinero: d ? dineroAlCancelar(d) : { es: `El depósito de ${usd} se queda con el negocio.`, en: `The business keeps the ${usd} deposit.` } });
    await A.avisarNeg(x.num, "biz_fiesta_noestaba_fin", { dinero: soloCobros(d ? dineroAlNegocio(d) : { es: ` El depósito de ${usd} se queda contigo.`, en: ` You keep the ${usd} deposit.` }) });
  });
  // 3 · A la hora de acabar se le pregunta al cliente, una vez.
  const Q = (await db().query<{ num: string }>(
    `insert into fiesta_dia (operation_id, business_id, city_id, asked_end_at) select o.id, o.business_id, o.city_id, now() from operations o
      where o.kind = 'party' and o.status = 'confirmed' and not coalesce((o.details->>'visit')::boolean, false) and o.scheduled_at + make_interval(mins => o.duration_min) between now() - interval '12 hours' and now()
        and ($1::text is null or o.number = $1) and not exists (select 1 from fiesta_dia d where d.operation_id = o.id and (d.asked_end_at is not null or d.late_at is not null or d.noshow_at is not null or d.case_at is not null)) limit 100
     on conflict (operation_id) do update set asked_end_at = now(), updated_at = now() where fiesta_dia.asked_end_at is null returning (select number from operations where id = fiesta_dia.operation_id) as num`, [numero])).rows;
  await B.cada(Q, (x) => `terminó ${x.num}`, async (x) => { await (await avisos()).avisarCliente(x.num, "fiesta_fin"); });
  // 4 · Cancelada devolviendo todo y el proceso se cortó antes de pedir el dinero: se pide con su misma llave. Una que falló ya la tiene el equipo: no se repite sola.
  const R = (await qAcceso<Pago & { neg: boolean; cx: string }>({ sistema: "cobros" },
    `select o.id::text, o.number as num, o.cancel_reason = 'negocio' as neg, o.cancel_reason as cx, p.status as pay, p.id::text as pid, p.amount_cents as amount, p.refunded_cents as refunded
       from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit'
      where o.kind = 'party' and o.status = 'cancelled' and o.cancel_reason in ('negocio', 'no_llego', 'no_estaba', 'equipo', 'a_tiempo', 'arrepentirse', 'solicitud', 'tarde') and not coalesce((o.details->>'perdio')::boolean, false)
        and o.cancelled_at between now() - interval '10 days' and now() - interval '5 minutes' and ($1::text is null or o.number = $1) and p.status in ('captured', 'partially_refunded') and p.amount_cents > coalesce(p.refunded_cents, 0)
        and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) in ('fcx-' || o.number, 'fbx-' || o.number)))
      order by o.cancelled_at limit 50`, [numero])).rows;
  await B.cada(R, (x) => `devolver ${x.num}`, async (x) => {
    const d = await (x.neg ? devolverTodo(x, { actorId: null, motivo: "El negocio canceló la fecha", idem: `fbx-${x.num}`, por: "business" }) : devolver(x, null, x.cx));
    // El aviso iba después del dinero: si el proceso se cortó, tampoco salió. Uno solo por persona.
    const A = await avisos(), una = { unaVez: `fiesta_reparada:${x.num}` };
    await A.avisarCliente(x.num, "fiesta_devuelta", { dinero: dineroAlCancelar(d) }, una);
  });
  B.fin();
}
