import "server-only";
import type { Staff } from "./admin";
import type { PoolClient } from "pg";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { qAcceso, txAcceso } from "./acceso-db";
import { cifrar, huella } from "./cifrado";
import { consumirCodigo, ErrorCuenta, normalizarTelefono, pedirCodigo } from "./cuenta";
import { COBRA_POR_LA_APP, cobraPorLaApp, cerrarTraspaso, conTraspasos, daActiva, genteDe, HORAS_AVISO, tomarTraspasos, type Gente } from "./negocio-cambios";
import { esSuPersona } from "./su-persona";

/* 23 dic (decisión DE, plan cta2 parte B; 1124) · El traspaso de un negocio. Lo pide su dueño con un código por SMS, lo acepta quien lo recibe con el enlace de su SMS y lo
   aplica un Admin en Colas › Cambios sensibles (lib/negocio-cambios.ts). Decide SIEMPRE el servidor:
   · solo el dueño activo y único lo pide, lo ve y lo cancela; con el negocio de otro, la misma respuesta que si no existe;
   · la respuesta al pedir es la misma tenga o no cuenta ese teléfono, y también si el SMS no sale: el dueño solo ve sus 4 últimos hasta que lo acepten;
   · en la base queda la huella del código del enlace, nunca el código; el enlace solo sirve a la cuenta con ESE teléfono verificado y a cualquier otra no le dice nada;
   · aceptar NO cambia el dueño: encola el cambio. Candados: caso → cambio → negocio → traspaso → cuenta de quien recibe.
   Las tablas del traspaso son del sistema (RLS): quién es la persona lo dice la sesión, y cada función de aquí comprueba que es suyo. */
type Bi = { es: string; en: string };
export type ResTr<T = object> = ({ ok: true } & T) | { ok: false; mensaje: Bi };
const no = (es: string, en: string): { ok: false; mensaje: Bi } => ({ ok: false, mensaje: { es, en } });
export const CODIGO_TR = /^[A-Za-z0-9_-]{16}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NEGOCIO = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SISTEMA = { sistema: "traspaso" } as const;
const TOPE_NEGOCIO = 3, TOPE_PERSONA = 5, TOPE_MALOS = 8, DIAS_TELEFONO = 7;
const NO_EXISTE = () => no("Ese negocio no existe o no es tuyo.", "That business does not exist or is not yours.");
const NO_SIRVE = () => no("Ese enlace no sirve con esta cuenta: venció, ya se usó o es para otro teléfono. Entra con el teléfono que recibió el SMS o pide uno nuevo.", "That link does not work with this account: it expired, was already used or is for another phone. Sign in with the phone that got the text or ask for a new one.");
const MUCHOS = () => no("Muchos intentos. Espera una hora.", "Too many tries. Wait an hour.");
const VENCIO = () => no("Ese traspaso venció. Pídele al dueño que lo mande otra vez.", "That handover expired. Ask the owner to send it again.");
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

export type Destino = { miembro: string } | { telefono: string };
export type EstadoTr = "offered" | "accepted" | "applied" | "declined" | "canceled" | "expired" | "rejected";
/* Lo que ve el dueño. `quien` solo cuando ya lo aceptaron; antes, los 4 últimos. `desde`: cuándo lo puede aplicar el equipo (72 h desde su aviso). */
export type TraspasoDueno = { id: string; estado: EstadoTr; l4: string | null; quien: string | null; pedido: string; vence: string; acepto: string | null; desde: string | null; termino: string | null; puedeCancelar: boolean };
/* Lo que ve quien recibe. Antes de aceptar: el dueño como nombre e inicial y solo cuántas personas entran al panel y a la puerta (`cuantos`); los nombres (`gente`, vacía antes), al aceptar. `cobro`: el negocio tiene cuenta de cobro (la confirma al recibirlo). */
export type TraspasoVista = { id: string; estado: "offered" | "accepted"; negocio: { id: string; nombre: string }; de: string; vence: string; cuantos: { panel: number; puerta: number }; gente: Gente[]; cobro: boolean; pro: boolean };

const auditar = (c: PoolClient, x: { quien: string; accion: string; negocio: string; ciudad: string; after: unknown }) =>
  c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb)`, [x.quien, x.accion, x.negocio, x.ciudad, JSON.stringify(x.after)]);

/* El negocio, bloqueado, solo si esta persona es su dueña activa y única. */
type Neg = { id: string; name: string; status: string; city: string; tel: string };
async function suNegocio(c: Pick<PoolClient, "query">, userId: string, negocio: string, candado = true): Promise<Neg | null> {
  if (!UUID.test(String(userId)) || typeof negocio !== "string" || negocio.length > 80 || !NEGOCIO.test(negocio)) return null;
  if (candado) await c.query(`select 1 from businesses where id = $1 for update`, [negocio]);
  return (await c.query<Neg>(
    `select b.id, b.name, b.status, b.city_id as city, u.phone as tel from businesses b join users u on u.id = $2::uuid
      where b.id = $1 and b.owner_user_id = u.id and b.status <> 'merged' and u.phone is not null and u.phone_verified_at is not null
        and exists (select 1 from business_members m where m.business_id = b.id and m.user_id = u.id and m.kind = 'owner' and m.status = 'active')
        and not exists (select 1 from business_members o where o.business_id = b.id and o.kind = 'owner' and o.status = 'active' and o.user_id is distinct from u.id)`, [negocio, userId])).rows[0] ?? null;
}
const sePuede = (st: string) => st === "active" || st === "temp_closed" || st === "hidden";
const CERRADO = () => no("Este negocio no está activo ahora: no se puede pasar.", "This business is not active right now: it can’t be handed over.");
const COBRA = () => no(COBRA_POR_LA_APP.es, COBRA_POR_LA_APP.en);
/* Otro cambio de dueño o una fusión en la cola. */
const otroPendiente = async (c: PoolClient, negocio: string) => !!(await c.query(
  `select 1 from sensitive_changes where type in ('transferOwner', 'mergeBiz') and status = 'pending' and (target_id = $1 or payload->>'dup' = $1)`, [negocio])).rowCount;
const PENDIENTE = () => no("El equipo de To’Latino ya tiene un cambio de este negocio en revisión. Espera a que termine.", "The To’Latino team already has a change to this business under review. Wait until it ends.");
/* Lo que frena pedir (sin gastar nada): lo miran el código, el pedido y la pantalla. */
async function freno(c: PoolClient, b: Neg, userId: string): Promise<{ ok: false; mensaje: Bi } | null> {
  if (!sePuede(b.status)) return CERRADO();
  if (await cobraPorLaApp(c, b.id)) return COBRA();
  if ((await c.query(`select 1 from account_changes where user_id = $1::uuid and kind = 'phone' and at > now() - make_interval(days => $2::int) limit 1`, [userId, DIAS_TELEFONO])).rowCount)
    return no("Cambiaste tu teléfono hace poco. Por seguridad, espera 7 días para pasar un negocio.", "You changed your phone recently. For safety, wait 7 days to hand over a business.");
  if (await otroPendiente(c, b.id)) return PENDIENTE();
  if ((await c.query(`select 1 from negocio_traspasos where business_id = $1 and (status = 'accepted' or (status = 'offered' and expires_at > now()))`, [b.id])).rowCount)
    return no("Ya tienes un traspaso de este negocio en curso. Cancélalo para empezar otro.", "You already have a handover of this business in progress. Cancel it to start another.");
  const n = (await c.query<{ neg: number; per: number }>(
    `select (select count(*)::int from audit_entries where target_kind = 'business' and target_id = $1 and action = 'traspaso.pedir' and at > now() - interval '1 day') as neg,
            (select count(*)::int from audit_entries where actor_kind = 'user' and actor_id = $2 and action = 'traspaso.pedir' and at > now() - interval '1 day') as per`, [b.id, userId])).rows[0]!;
  if (n.neg >= TOPE_NEGOCIO || n.per >= TOPE_PERSONA) return no("Ya lo pediste varias veces hoy. Prueba mañana.", "You already asked several times today. Try tomorrow.");
  return null;
}

/* 1 · El código para pedirlo: por SMS al teléfono del dueño, con su propio propósito (no sirve para nada más, ni otro sirve aquí). */
export async function pedirCodigoTraspaso(userId: string, negocio: string): Promise<ResTr<{ reenviarEn: number; codigoPrueba?: string }>> {
  const r = await txAcceso(SISTEMA, async (c) => {
    const b = await suNegocio(c, userId, negocio);
    return b ? (await freno(c, b, userId)) ?? { ok: true as const, b } : NO_EXISTE();
  });
  if (!r.ok) return r;
  try { return { ok: true, ...(await pedirCodigo(r.b.tel, "biz_transfer", r.b.name)) }; } catch (e) {
    if (!(e instanceof ErrorCuenta)) throw e;
    if (e.codigo === "espera" && e.detalle) return no(e.detalle.es, e.detalle.en);
    return e.codigo === "espera" ? no("Espera un momento para pedir otro código.", "Wait a moment to ask for another code.")
      : no("No se pudo mandar el código. Prueba más tarde.", "The code could not be sent. Try later.");
  }
}

/* 2 · El pedido. El código se gasta en esta transacción (y solo cuando todo lo demás ya pasó). */
export async function pedirTraspaso(userId: string, negocio: string, destino: Destino, codigo: string, lang: "es" | "en" = "es"): Promise<ResTr<{ t: TraspasoDueno }>> {
  const k = randomBytes(12).toString("base64url"); // 96 bits; sale en el SMS y en ningún otro sitio
  const r = await txAcceso(SISTEMA, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`traspaso-pide:${userId}`]); // el tope por persona, contado de a uno
    const b = await suNegocio(c, userId, negocio);
    if (!b) return NO_EXISTE();
    const f = await freno(c, b, userId);
    if (f) return f;
    let tel: string | null = null;
    if (destino && "miembro" in destino) {
      tel = !UUID.test(String(destino.miembro)) ? null : (await c.query<{ tel: string | null }>(
        `select u.phone as tel from business_members m join users u on u.id = m.user_id where m.id = $1::uuid and m.business_id = $2 and m.status = 'active' and m.kind <> 'owner'`, [destino.miembro, b.id])).rows[0]?.tel ?? null;
      if (!tel) return no("Esa persona del equipo todavía no tiene cuenta. Escribe su teléfono.", "That team member does not have an account yet. Write their phone.");
    } else tel = normalizarTelefono(destino && typeof destino.telefono === "string" ? destino.telefono : "");
    if (!tel) return no("Escribe un teléfono de EE. UU. de 10 números.", "Write a 10-digit US phone number.");
    if (huella(tel) === huella(b.tel)) return no("Ese es tu teléfono. Escribe el de la otra persona.", "That is your phone. Write the other person’s.");
    const v = await consumirCodigo(c, b.tel, "biz_transfer", String(codigo ?? "")); // devuelve, no lanza: un intento malo queda contado
    if (v !== "ok") return v === "codigo_incorrecto" ? no("Ese código no es. Revísalo.", "That code is not right. Check it.") : v === "demasiados" ? no("Muchos intentos con ese código. Pide otro.", "Too many tries with that code. Ask for another.") : no("Ese código venció. Pide otro.", "That code expired. Ask for another.");
    for (const x of (await c.query<{ id: string }>(`select id::text from negocio_traspasos where business_id = $1 and status = 'offered' and expires_at <= now()`, [b.id])).rows)
      await cerrarTraspaso(c, { id: x.id, estado: "expired", actor: { kind: "system", id: null }, razon: "vencio" });
    const id = (await c.query<{ id: string }>(
      `insert into negocio_traspasos (business_id, city_id, from_user, to_phone_enc, to_phone_hash, to_phone_last4, code_hash) values ($1, $2, $3::uuid, $4, $5, $6, $7) returning id::text`,
      [b.id, b.city, userId, cifrar(tel), huella(tel), tel.slice(-4), huella(k)])).rows[0]!.id;
    await auditar(c, { quien: userId, accion: "traspaso.pedir", negocio: b.id, ciudad: b.city, after: { traspaso: id, termina_en: tel.slice(-4) } });
    return { ok: true as const, id, tel, b };
  });
  if (!r.ok) return r;
  // Los mismos pasos haya o no cuenta, y nada de lo que falle aquí cambia la respuesta.
  await avisarAlDueno(r.id).catch((e) => console.error("[traspaso] el aviso al dueño: se repite al mirarlo", e));
  await (await import("./sms/codigo")).smsTraspaso(r.tel, `/traspaso/${k}`, lang).catch((e) => console.error("[traspaso] el SMS a quien recibe no salió", e));
  const t = await delDueno(userId, r.b.id);
  return t ? { ok: true, t } : NO_EXISTE();
}
/* El aviso al dueño («si no fuiste tú, cancélalo»). Las 72 h corren desde uno que de verdad se encoló por SMS o al teléfono: el que solo quedó en la campana (STOP, sin app, falló) no
   cuenta, la cola lo dice y se vuelve a intentar, una vez al día como mucho, cuando alguien mira o acepta el traspaso y en el barrido. */
async function avisarAlDueno(id: string): Promise<void> {
  const t = (await qAcceso<{ de: string; l4: string | null; negocio: string; nombre: string; dia: string }>(SISTEMA,
    `select t.from_user::text as de, t.to_phone_last4 as l4, t.business_id as negocio, b.name as nombre, hoy_en_ciudad(t.city_id)::text as dia from negocio_traspasos t join businesses b on b.id = t.business_id
      where t.id = $1::bigint and t.owner_notified_at is null and t.status in ('offered', 'accepted')`, [id])).rows[0];
  if (!t) return;
  const v = await (await import("./avisos")).avisar(t.de, "traspaso_pedido", { negocio: t.nombre, l4: t.l4 ?? "····" }, { href: "/cuenta/ajustes", ref: ["business", t.negocio], unaVez: `traspaso_pedido:${id}:${t.dia}` });
  if (v === true) await qAcceso(SISTEMA, `update negocio_traspasos t set owner_notified_at = now() where t.id = $1::bigint and t.owner_notified_at is null
    and exists (select 1 from notifications n where n.user_id = t.from_user and n.tpl = 'traspaso_pedido' and n.ref_id = t.business_id and n.created_at >= t.created_at
                   and (n.sms_status in ('pruebas', 'pendiente', 'enviado', 'respaldo') or n.push_status in ('pruebas', 'pendiente', 'enviado')))`, [id]);
}

async function delDueno(userId: string, negocio: string): Promise<TraspasoDueno | null> {
  return (await qAcceso<TraspasoDueno>(SISTEMA,
    // nosemgrep: tolatino-sql-con-texto-interpolado — ISO() solo recibe nombres de columna fijos de aquí
    `select /* pantalla */ t.id::text, case when t.status = 'offered' and t.expires_at <= now() then 'expired' else t.status end as estado, t.to_phone_last4 as l4,
            case when t.to_user is not null then coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Vecino') end as quien,
            ${ISO("t.created_at")} as pedido, ${ISO("t.expires_at")} as vence, ${ISO("t.accepted_at")} as acepto, ${ISO("t.owner_notified_at + make_interval(hours => $3::int)")} as desde, ${ISO("t.ended_at")} as termino,
            t.status = 'accepted' or (t.status = 'offered' and t.expires_at > now()) as "puedeCancelar"
       from negocio_traspasos t left join users u on u.id = t.to_user where t.business_id = $1 and t.from_user = $2::uuid order by t.id desc limit 1`, [negocio, userId, HORAS_AVISO])).rows[0] ?? null;
}
/* Quien dio el negocio lo ve terminado durante estos días: el nombre del negocio, a quién (nombre e inicial) y cuándo. Nada más: ya no es suyo. */
const DIAS_TERMINADO = 30;
export type TraspasoTerminado = { a: string; fecha: string };
async function terminadoDe(userId: string, negocio: string): Promise<(TraspasoTerminado & { nombre: string }) | null> {
  if (!UUID.test(String(userId)) || typeof negocio !== "string" || negocio.length > 80 || !NEGOCIO.test(negocio)) return null;
  return (await qAcceso<TraspasoTerminado & { nombre: string }>(SISTEMA,
    // nosemgrep: tolatino-sql-con-texto-interpolado — ISO() solo recibe nombres de columna fijos de aquí
    `select /* pantalla */ b.name as nombre, ${ISO("t.ended_at")} as fecha,
            coalesce(nullif(trim(coalesce(split_part(trim(u.first_name), ' ', 1), '') || coalesce(' ' || nullif(left(trim(u.last_name), 1), '') || '.', '')), ''), 'Vecino') as a
       from negocio_traspasos t join businesses b on b.id = t.business_id left join users u on u.id = t.to_user
      where t.business_id = $1 and t.from_user = $2::uuid and t.status = 'applied' and t.ended_at > now() - make_interval(days => $3::int) and b.owner_user_id is distinct from $2::uuid
      order by t.id desc limit 1`, [negocio, userId, DIAS_TERMINADO])).rows[0] ?? null;
}
/* Para la pantalla del dueño: el último traspaso de su negocio (null si nunca), por qué no puede pedir otro ahora y si la cuenta de cobro espera su confirmación. Para quien ya
   lo dio, solo `terminado` (lo demás en null). */
export async function estadoTraspaso(userId: string, negocio: string): Promise<ResTr<{ negocio: { id: string; nombre: string }; t: TraspasoDueno | null; freno: Bi | null; confirmarCuenta: { banco: string | null } | null; terminado: TraspasoTerminado | null }>> {
  const r = await txAcceso(SISTEMA, async (c) => {
    const b = await suNegocio(c, userId, negocio);
    if (!b) return null;
    const k = (await c.query<{ banco: string | null }>(
      `select a.bank_last4 as banco from payout_holds h join stripe_accounts a on a.business_id = h.business_id where h.business_id = $1 and h.cause = 'traspaso' and h.released_at is null`, [b.id])).rows[0] ?? null;
    return { b, f: (await freno(c, b, userId))?.mensaje ?? null, k };
  });
  if (!r) {
    const f = await terminadoDe(userId, negocio);
    return f ? { ok: true, negocio: { id: negocio, nombre: f.nombre }, t: null, freno: null, confirmarCuenta: null, terminado: { a: f.a, fecha: f.fecha } } : NO_EXISTE();
  }
  let t = await delDueno(userId, r.b.id);
  if (t?.puedeCancelar && !t.desde) { await avisarAlDueno(t.id).catch(() => undefined); t = await delDueno(userId, r.b.id); }
  return { ok: true, negocio: { id: r.b.id, nombre: r.b.name }, t, freno: r.f, confirmarCuenta: r.k, terminado: null };
}

/* 3 · Cancelar, hasta que se aplique: cierra también su cambio y su caso. */
export async function cancelarTraspaso(userId: string, negocio: string): Promise<ResTr> {
  const r = await conTraspasos(() => txAcceso(SISTEMA, async (c) => {
    if (!(await suNegocio(c, userId, negocio, false))) return NO_EXISTE();
    // Caso → cambio → negocio → traspaso; y con todo bloqueado se vuelve a mirar.
    await tomarTraspasos(c, [negocio]);
    if (!(await suNegocio(c, userId, negocio))) return NO_EXISTE();
    const t = (await c.query<{ id: string }>(`select id::text from negocio_traspasos where business_id = $1 and from_user = $2::uuid and (status = 'accepted' or (status = 'offered' and expires_at > now()))`, [negocio, userId])).rows[0];
    const x = t ? await cerrarTraspaso(c, { id: t.id, estado: "canceled", actor: { kind: "user", id: userId }, razon: "lo_cancelo_el_dueno" }) : null;
    return x ? { ok: true as const, x } : no("No hay un traspaso en curso.", "There is no handover in progress.");
  }));
  if (!r.ok) return r;
  if (r.x.a) await (await import("./avisos")).avisar(r.x.a, "traspaso_cancelado", { negocio: r.x.nombre }, { href: "/cuenta", ref: ["business", r.x.negocio] }).catch(() => undefined);
  return { ok: true };
}

/* 4 · El enlace. Un código que no existe, ya se usó o es de otro teléfono contesta lo mismo, y suma un intento. */
const malos = async (userId: string) => (await db().query<{ n: number }>(`select count(*)::int as n from audit_entries where actor_kind = 'user' and actor_id = $1 and action = 'traspaso.codigo_malo' and at > now() - interval '1 hour'`, [userId])).rows[0]!.n;
const anotarMalo = (userId: string) => db().query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, after) values ('user', $1, 'traspaso.codigo_malo', 'user', '{}'::jsonb)`, [userId]);
type Mio = { id: string; negocio: string; st: EstadoTr; vencido: boolean };
/* El traspaso de este código SOLO si es para el teléfono verificado de esta cuenta. */
async function delEnlace(userId: string, code: string): Promise<ResTr<{ m: Mio }>> {
  if (!UUID.test(String(userId))) return NO_SIRVE();
  if ((await malos(userId)) >= TOPE_MALOS) return MUCHOS();
  const tel = (await db().query<{ tel: string | null }>(`select phone as tel from users where id = $1::uuid and phone_verified_at is not null`, [userId])).rows[0]?.tel ?? null;
  const m = tel && CODIGO_TR.test(String(code ?? "")) ? (await qAcceso<Mio>(SISTEMA,
    `select id::text, business_id as negocio, status as st, expires_at <= now() as vencido from negocio_traspasos where code_hash = $1 and to_phone_hash = $2 and (to_user is null or to_user = $3::uuid)`, [huella(String(code)), huella(tel), userId])).rows[0] : undefined;
  if (!m) { await anotarMalo(userId); return NO_SIRVE(); }
  return { ok: true, m };
}
export async function verTraspaso(userId: string, code: string): Promise<ResTr<{ v: TraspasoVista }>> {
  const r = await delEnlace(userId, code);
  if (!r.ok) return r;
  if (r.m.st === "offered" && r.m.vencido) return VENCIO();
  const v = await txAcceso(SISTEMA, async (c) => {
    // nosemgrep: tolatino-sql-con-texto-interpolado — ISO() solo recibe nombres de columna fijos de aquí
    const t = (await c.query<{ id: string; estado: "offered" | "accepted"; bid: string; nombre: string; de: string; deId: string; vence: string; cobro: boolean; pro: boolean; corto: string }>(
      `select /* pantalla */ t.id::text, t.status as estado, b.id as bid, b.name as nombre, coalesce(nullif(trim(coalesce(d.first_name, '') || ' ' || coalesce(d.last_name, '')), ''), 'Dueño') as de, d.id::text as "deId",
              coalesce(nullif(trim(coalesce(split_part(trim(d.first_name), ' ', 1), '') || coalesce(' ' || nullif(left(trim(d.last_name), 1), '') || '.', '')), ''), 'Dueño') as corto,
              ${ISO("t.expires_at")} as vence, exists (select 1 from stripe_accounts a where a.business_id = b.id) as cobro,
              exists (select 1 from subscriptions s where s.business_id = b.id and s.status in ('trial', 'active', 'past_due', 'courtesy', 'canceling')) as pro
         from negocio_traspasos t join businesses b on b.id = t.business_id join users d on d.id = t.from_user where t.id = $1::bigint and t.status in ('offered', 'accepted')`, [r.m.id])).rows[0];
    return t ? { t, gente: await genteDe(c, t.bid, t.deId) } : null;
  });
  if (!v) return NO_SIRVE();
  const { bid, nombre, de, corto, id, estado, vence, cobro, pro } = v.t, suyo = estado === "accepted";
  return { ok: true, v: { id, estado, vence, cobro, pro, de: suyo ? de : corto, negocio: { id: bid, nombre }, cuantos: { panel: v.gente.filter((x) => x.panel).length, puerta: v.gente.filter((x) => x.puerta).length }, gente: suyo ? v.gente : [] } };
}

/* 5 · Aceptar: no cambia el dueño; deja el cambio en la cola para que lo aplique un Admin. */
export async function aceptarTraspaso(userId: string, code: string): Promise<ResTr<{ negocio: { id: string; nombre: string } }>> {
  const e = await delEnlace(userId, code);
  if (!e.ok) return e;
  const r = await txAcceso(SISTEMA, async (c) => {
    // Negocio → traspaso → cuenta de quien recibe (el caso y el cambio nacen aquí). Con todo bloqueado se vuelve a mirar todo.
    const b = (await c.query<{ name: string; status: string; owner: string | null; city: string }>(`select name, status, owner_user_id::text as owner, city_id as city from businesses where id = $1 for update`, [e.m.negocio])).rows[0];
    const t = (await c.query<{ st: EstadoTr; de: string; tel: string | null; vencido: boolean }>(`select status as st, from_user::text as de, to_phone_hash as tel, expires_at <= now() as vencido from negocio_traspasos where id = $1::bigint for update`, [e.m.id])).rows[0];
    if (!b || !t || t.st !== "offered") return NO_SIRVE();
    if (t.vencido) { await cerrarTraspaso(c, { id: e.m.id, estado: "expired", actor: { kind: "system", id: null }, razon: "vencio" }); return VENCIO(); }
    const u = (await c.query<{ tel: string | null; status: string; ok: boolean; borrandose: boolean; nombre: string | null }>(
      `select phone as tel, status, phone_verified_at is not null as ok, delete_at is not null as borrandose, nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') as nombre from users where id = $1::uuid for update`, [userId])).rows[0];
    if (!u?.tel || huella(u.tel) !== t.tel) return NO_SIRVE();
    if (u.status !== "active" || !u.ok || u.borrandose) return no("Tu cuenta no puede recibir un negocio ahora: tiene que estar activa, con el teléfono verificado y sin borrado pedido.", "Your account can’t receive a business right now: it has to be active, with a verified phone and no deletion requested.");
    if (await esSuPersona(c, userId, t.de)) return no("Ese negocio ya es de tu persona: no se pasa a otra cuenta tuya.", "That business already belongs to you: it can’t be handed to another account of yours.");
    if (!sePuede(b.status) || !(await daActiva(c, t.de)) || !(await suNegocio(c, t.de, e.m.negocio))) return no("Este negocio ya no se puede pasar. Habla con su dueño.", "This business can no longer be handed over. Talk to its owner.");
    if (await cobraPorLaApp(c, e.m.negocio)) return COBRA();
    if (await otroPendiente(c, e.m.negocio)) return PENDIENTE();
    await c.query("savepoint encola");
    let cs: string;
    try {
      cs = (await c.query<{ id: string }>(
        `insert into sensitive_changes (type, target_kind, target_id, city_id, payload, reason, requested_by) values ('transferOwner', 'business', $1, $2, $3::jsonb, $4, $5::uuid) returning id`,
        [e.m.negocio, b.city, JSON.stringify({ to: userId, traspaso: e.m.id, de: t.de }), "Lo pidió el dueño con su código por SMS y quien lo recibe aceptó con su cuenta.", t.de])).rows[0]!.id;
    } catch (x) {
      if ((x as { code?: string }).code !== "23505") throw x;
      await c.query("rollback to savepoint encola"); // otro cambio entró a la vez: se dice, no revienta
      return PENDIENTE();
    }
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id, business_id, priority) select 'cambio', 'sensitive_change', $1, $2, $3, case when d.delete_at is null then 'normal' else 'alta' end from users d where d.id = $4::uuid`, [cs, b.city, e.m.negocio, t.de]);
    await c.query(`update negocio_traspasos set status = 'accepted', to_user = $2::uuid, change_id = $3, accepted_at = now() where id = $1::bigint`, [e.m.id, userId, cs]);
    await auditar(c, { quien: userId, accion: "traspaso.aceptar", negocio: e.m.negocio, ciudad: b.city, after: { traspaso: e.m.id, pedido: cs } });
    return { ok: true as const, de: t.de, nombre: b.name, persona: u.nombre };
  });
  if (!r.ok) return r;
  await avisarAlDueno(e.m.id).catch(() => undefined);
  await (await import("./avisos")).avisar(r.de, "traspaso_aceptado", { persona: r.persona ?? { es: "Un vecino", en: "A neighbor" }, negocio: r.nombre }, { href: "/cuenta/ajustes", ref: ["business", e.m.negocio] }).catch(() => undefined);
  return { ok: true, negocio: { id: e.m.negocio, nombre: r.nombre } };
}
export async function rechazarTraspaso(userId: string, code: string): Promise<ResTr> {
  const e = await delEnlace(userId, code);
  if (!e.ok) return e;
  const x = await txAcceso(SISTEMA, async (c) => {
    await c.query(`select 1 from businesses where id = $1 for update`, [e.m.negocio]);
    const t = (await c.query<{ tel: string | null }>(
      `select u.phone as tel from negocio_traspasos t join users u on u.id = $2::uuid where t.id = $1::bigint and t.status = 'offered' and u.phone_verified_at is not null for update of t`, [e.m.id, userId])).rows[0];
    return t?.tel ? cerrarTraspaso(c, { id: e.m.id, estado: "declined", actor: { kind: "user", id: userId }, razon: "no_lo_acepto" }) : null;
  });
  if (!x) return NO_SIRVE();
  await (await import("./avisos")).avisar(x.de, "traspaso_no_acepto", { negocio: x.nombre }, { href: "/cuenta/ajustes", ref: ["business", x.negocio] }).catch(() => undefined);
  return { ok: true };
}

/* 6 · Después de recibirlo: el nuevo dueño confirma que la cuenta de cobro es la suya y los envíos al banco siguen (si no los sostiene otra causa). */
export async function confirmarCuentaCobro(userId: string, negocio: string): Promise<ResTr> {
  const r = await txAcceso(SISTEMA, async (c) => {
    const b = await suNegocio(c, userId, negocio);
    if (!b) return NO_EXISTE();
    if (!(await c.query(`select 1 from payout_holds where business_id = $1 and cause = 'traspaso' and released_at is null`, [b.id])).rowCount) return no("No hay nada que confirmar.", "There is nothing to confirm.");
    // S-96 · Con devoluciones a clientes sin terminar los pagos no salen: el mismo control que el equipo (lib/frenar.ts › quitarPausa), y se dice.
    const quita = (idioma: 0 | 1) => (x: string, y: string) => (idioma ? y : x), F = await import("./frenar"), yo = { id: userId, role: "dueno" as const };
    const q = await F.quitarPausa(c, yo, b.id, "traspaso", "", null, quita(0));
    if (q.err !== null) return no(q.err, (await F.quitarPausa(c, yo, b.id, "traspaso", "", null, quita(1))).err ?? q.err);
    await auditar(c, { quien: userId, accion: "cobros.confirmar_cuenta", negocio: b.id, ciudad: b.city, after: { causa: "traspaso" } });
    return { ok: true as const };
  });
  if (r.ok) await (await import("./pagos-banco")).aplicarPausaEnStripe(negocio).catch((x) => console.error("[traspaso] la pausa de los pagos: la repite el barrido", x));
  return r;
}

/* 7 · El barrido: lo que nadie aceptó a tiempo vence y suelta el teléfono y las huellas; y al dueño que todavía no recibió ningún aviso se le intenta otra vez. */
export async function barrerTraspasos(negocio: string | null = null): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("traspasos");
  await U.porTandas(B, 100, async (vistos) => (await qAcceso<{ id: string; negocio: string }>(SISTEMA,
    `select t.id::text, t.business_id as negocio from negocio_traspasos t where t.status = 'offered' and t.expires_at <= now() and not (t.id = any($1::bigint[])) and ($2::text is null or t.business_id = $2::text) order by t.expires_at, t.id limit 100`, [vistos, negocio])).rows, (x) => x.id,
  (x) => conTraspasos(() => txAcceso(SISTEMA, async (c) => {
    await tomarTraspasos(c, [x.negocio]);
    if ((await c.query(`select 1 from negocio_traspasos where id = $1::bigint and status = 'offered' and expires_at <= now()`, [x.id])).rowCount)
      await cerrarTraspaso(c, { id: x.id, estado: "expired", actor: { kind: "system", id: null }, razon: "vencio" });
  })));
  const L = (await qAcceso<{ id: string }>(SISTEMA, `select t.id::text from negocio_traspasos t where t.status in ('offered', 'accepted') and t.owner_notified_at is null and t.created_at < now() - interval '1 hour' and t.created_at > now() - interval '14 days' and ($1::text is null or t.business_id = $1::text)
     and not exists (select 1 from notif_once o where o.key = 'traspaso_pedido:' || t.id || ':' || hoy_en_ciudad(t.city_id)::text || ':' || t.from_user) order by t.created_at, t.id limit 100`, [negocio])).rows;
  await B.cada(L, (x) => `aviso ${x.id}`, (x) => avisarAlDueno(x.id));
  B.fin();
}

/* 8 · La ficha 360 del Super Admin: los traspasos de un negocio, del más nuevo al más viejo (los 20 últimos). La puerta de las demás lecturas de esa ficha: quien ve Negocios, en sus
   ciudades (si no, vacío). Sin teléfonos: ni completo ni sus últimos números. */
export type Traspaso360 = { id: string; estado: EstadoTr; de: string; a: string | null; pedido: string; acepto: string | null; termino: string | null;
  /* Quién lo terminó: null si sigue vivo. `nombre` es de quien del equipo decidió, o de la persona; con «sistema», null. */
  decidio: { quien: "equipo" | "dueno" | "recibe" | "sistema"; nombre: string | null } | null; razon: string | null };
export async function traspasosDelNegocio(s: Staff, negocio: string): Promise<Traspaso360[]> {
  if (!s.puede("neg", "ver") || typeof negocio !== "string" || negocio.length > 80 || !NEGOCIO.test(negocio)) return [];
  const nom = (u: string, si: string) => `coalesce(nullif(trim(coalesce(${u}.first_name, '') || ' ' || coalesce(${u}.last_name, '')), ''), '${si}')`;
  const L = (await qAcceso<Omit<Traspaso360, "decidio"> & { equipo: string | null }>({ equipo: s.id },
    // nosemgrep: tolatino-sql-con-texto-interpolado — ISO() y nom() solo reciben nombres fijos de aquí
    `select /* pantalla */ t.id::text, case when t.status = 'offered' and t.expires_at <= now() then 'expired' else t.status end as estado, ${nom("d", "Dueño")} as de,
            case when t.to_user is not null then ${nom("n", "Vecino")} end as a, ${ISO("t.created_at")} as pedido, ${ISO("t.accepted_at")} as acepto,
            ${ISO("coalesce(t.ended_at, case when t.status = 'offered' and t.expires_at <= now() then t.expires_at end)")} as termino, t.end_reason as razon,
            case when t.status in ('applied', 'rejected') and e.id is not null then ${nom("e", "Equipo")} end as equipo
       from negocio_traspasos t join businesses b on b.id = t.business_id join users d on d.id = t.from_user left join users n on n.id = t.to_user
       left join sensitive_changes c on c.id = t.change_id left join users e on e.id = c.decided_by
      where t.business_id = $1 and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[])) order by t.id desc limit 20`, [negocio, s.cities])).rows;
  return L.map(({ equipo, ...t }) => ({ ...t, decidio: t.estado === "offered" || t.estado === "accepted" ? null
    : t.estado === "applied" || t.estado === "rejected" ? { quien: "equipo", nombre: equipo }
    : t.estado === "declined" ? { quien: "recibe", nombre: t.a }
    : t.estado === "canceled" && t.razon === "lo_cancelo_el_dueno" ? { quien: "dueno", nombre: t.de } : { quien: "sistema", nombre: null } }));
}
