import "server-only";
import { DE_ANTES, HILO_DE_ANTES, MSJ_DE_ANTES, YA_ERA_DE_OTRO } from "./de-quien-sql";
import { horarioHabitualFe, textoHorarioFe } from "./fe-horario";
import { ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { cfgSql } from "./config";
import { FOTO_NEG } from "./foto-se-ve";
import type { PoolClient } from "pg";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { tapar } from "./compa/tapar";
import { BORRADO_POR_PLAZO, SE_BORRA } from "./salud-mensajes";
import { normalizarDatos } from "./texto-datos";
import { soloLectura } from "./vista-equipo";
import { detectarIdioma, idiomaTexto } from "./traductor";

/* Mensajes cliente ↔ negocio (bloque 2p; modelo ChatThread · Message; Mi cuenta USR-MENSAJES / USR-CHAT-NEG; Panel v2 sec
   «msg»). Reglas, todas en el servidor:
   - Una conversación por vecino y negocio. Escribe cualquier vecino con cuenta a un negocio activo con dueño; el negocio
     contesta (no escribe en frío; Profesionales sí puede escribir primero sobre una consulta suya: ESCRIBE_SQL). El contexto es el pedido o la reservación más reciente, si viene de ahí.
   - Sin teléfonos en el texto (de nadie): el negocio comparte el suyo con un botón y queda como mensaje del sistema.
   - Límites: 20 mensajes cada 10 minutos por persona; 8 conversaciones nuevas al día. Un negocio puede bloquear.
   - Respuesta automática fuera de horario (si el negocio la enciende): una cada 12 horas por conversación.
   - 7f · Respuestas automáticas de El Compa (Pro, encendidas por el negocio, fuera de su horario): si El Compa va a contestar, NO sale la
     respuesta fija; el hilo queda marcado (compa_pending_until) y El Compa contesta aparte, sin que nadie espere (lib/compa/respuesta-auto,
     after() y el barrido). Si El Compa está apagado en cualquier nivel, al tope o falla al decidir, todo es como antes (la fija).
   - Avisos: al negocio cuando llega el primer mensaje sin leer; al vecino cuando el negocio contesta y no tenía nada sin leer.
   - Nada se borra: un mensaje se oculta con motivo (moderación) y sale como «Mensaje oculto por To’Latino».
   - 9t · Fotos (una por mensaje; el mensaje puede ser solo la foto). La sube /api/mensajes/foto (privada, revisada por el modelo propio al
     subirla); aquí se ata al mensaje (solo quien la subió, sin usar, de las últimas 24 h) y, si quedó en revisión, abre el caso en la cola
     «medios». Quién la ve lo decide /api/mensajes/foto/{id}; aquí solo se dice su estado (ok, en revisión, quitada) y la dirección a quien la
     puede ver. En revisión: quien la mandó la ve con «En revisión»; la otra parte ve «Foto en revisión» sin la foto.
   - 9t · Idioma: se detecta al enviar (traductor propio, ANTES de la transacción; si no se sabe, el de la app de quien escribe) para «Ver
     traducción» (lib/traduccion.ts, kind chat_message). */
type Bi = { es: string; en: string };
export type ResM = { ok: true; id?: string; compa?: boolean; tapado?: boolean; revision?: boolean } | { ok: false; msg: Bi };
const no = (es: string, en: string): ResM => ({ ok: false, msg: { es, en } });
export const MAX_TEXTO = 1000;
const TEL = /(\d[\s.\-()]*){10}/;
export const conTelefono = (t: string) => TEL.test(normalizarDatos(t)); // 11 dic (OP1 · C): sobre el texto normalizado (lib/texto-datos.ts)
const corto = (t: string) => (t.length > 150 ? `${t.slice(0, 147).trimEnd()}…` : t);
const ISO = (c: string) => `to_char(${c} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/* 9m · Mensajes tapa como Soporte (L1063): tarjetas, seguro social, códigos y contraseñas quedan «[tapado]» ANTES de guardar (y la base rechaza el que
   se salte esto: chat_messages_sin_secretos, 0143); quien escribe ve «No compartas eso aquí». Después, la regla de los teléfonos. */
function limpiar(texto: unknown, conFoto = false): { ok: true; t: string; tapado: boolean } | { ok: false; r: ResM } {
  const tp = tapar(String(texto ?? ""));
  const t = tp.texto.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!t && !conFoto) return { ok: false, r: no("Escribe tu mensaje.", "Type your message.") };
  if (t.length > MAX_TEXTO) return { ok: false, r: no(`Máximo ${MAX_TEXTO} letras.`, `${MAX_TEXTO} characters at most.`) };
  if (conTelefono(t)) return { ok: false, r: no("Por seguridad, sin teléfonos en los mensajes.", "For your safety, no phone numbers in messages.") };
  return { ok: true, t, tapado: tp.tapado };
}

/* 9t · La foto que se manda: el id de /api/mensajes/foto (un uuid) o nada. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fotoId = (f: unknown): string | null => (typeof f === "string" && UUID.test(f) ? f : null);
const FOTO_TXT = "Foto · Photo"; // lo que dicen la lista y el aviso cuando el mensaje es solo la foto (la lista lo muestra en su idioma)
/* Ata la foto al mensaje, dentro de la transacción del envío. tomarFoto (ANTES de guardar el mensaje; la bloquea): solo la que subió esta persona,
   sin usar, de las últimas 24 h y no quitada; si no, el envío no sale. ponerFoto (con el id del mensaje): la ata y, si el modelo la dejó en
   revisión, la marca (cola «medios» del Super Admin, con la ciudad de la conversación): no se ve hasta que una persona decida. */
type FotoTomada = { id: string; status: string; nota: string | null };
async function tomarFoto(c: PoolClient, f: string, quien: string): Promise<FotoTomada | null> {
  return (await c.query<FotoTomada>(
    `select id::text, status, check_note as nota from media where id = $1::uuid and owner_kind = 'chat' and owner_id = 'pendiente' and uploaded_by = $2 and private
        and purged_at is null and status in ('visible', 'review') and created_at > now() - interval '24 hours' for update`, [f, quien])).rows[0] ?? null;
}
async function ponerFoto(c: PoolClient, fo: FotoTomada, msgId: string, quien: string, ciudad: string | null): Promise<void> {
  await c.query(`update media set owner_id = $2 where id = $1::uuid and owner_id = 'pendiente'`, [fo.id, msgId]);
  if (fo.status !== "review") return;
  const { marcar } = await import("./moderacion");
  await marcar(c, { kind: "media", id: fo.id, regla: "img", autor: quien, ciudad, detalle: `Foto de Mensajes. ${fo.nota ?? "Espera revisión."}` });
}
const FOTO_NO = no("Esa foto ya no se puede mandar. Elígela otra vez.", "That photo can no longer be sent. Pick it again.");

/* ── Vecino ── */
export type Hilo = { id: string; negocio: string; nombre: string; foto: string | null; ctx: Bi | null; last: string | null; lastFrom: string; at: string; unread: number; borra: string | null };
export async function misHilos(userId: string, antes?: string | null): Promise<{ hilos: Hilo[]; mas: string | null }> {
  const L = (await qAcceso<Hilo & { cur: string }>({ usuario: userId }, 
    `select t.id::text, t.business_id as negocio, b.name as nombre, t.context as ctx, t.last_text as last, t.last_from as "lastFrom", ${ISO("t.last_at")} as at, t.user_unread as unread, ${ISO(SE_BORRA)} as borra,
            ${FOTO_NEG("b")} as foto,
            ${ISO("t.last_at")} || '|' || t.id as cur
       from chat_threads t join businesses b on b.id = t.business_id
      where t.user_id = $1 and t.last_text is not null and ($2::text is null or (t.last_at, t.id) < (split_part($2, '|', 1)::timestamptz, split_part($2, '|', 2)::bigint))
      order by t.last_at desc, t.id desc limit 31`, [userId, antes && /^[0-9TZ:.-]+\|\d+$/.test(antes) ? antes : null])).rows;
  const mas = L.length > 30 ? L[29]!.cur : null;
  return { hilos: L.slice(0, 30).map(({ cur: _c, ...h }) => { void _c; return h; }), mas };
}
export async function sinLeerCliente(userId: string): Promise<number> {
  return (await qAcceso<{ n: number }>({ usuario: userId }, `select coalesce(sum(user_unread), 0)::int as n from chat_threads where user_id = $1`, [userId])).rows[0]?.n ?? 0;
}

/* 9t · foto: la dirección privada (/api/mensajes/foto/{id}) si quien mira la puede ver; fotoEst: ok · revision (el modelo la marcó o no
   respondió; solo quien la mandó la ve) · quitada (el equipo la quitó con motivo); lang: el idioma del texto («Ver traducción»; null = no se sabe). */
export type Msj = { id: string; de: "user" | "business" | "auto" | "system"; t: string; at: string; oculto: boolean; quien: string | null; compa: boolean;
  foto: string | null; fotoEst: "ok" | "revision" | "quitada" | null; lang: "es" | "en" | null };
type FilaMsj = Omit<Msj, "foto" | "fotoEst"> & { fid: string | null; fst: string | null; fsub: string | null };
// Seguridad · S-02 · chat_messages tiene RLS: se lee con qAcceso (la persona o el negocio del hilo); el filtro va en __filtro__.
const MSJS = `select /* pantalla */ m.id::text, m.sender as de, case when m.hidden_at is null then m.body else '' end as t, m.hidden_at is not null as oculto, ${ISO("m.created_at")} as at, m.compa,
       case when m.sender = 'business' then (select coalesce(nullif(trim(coalesce(u.first_name, '')), ''), 'Equipo') from users u where u.id = m.sender_user_id) end as quien,
       case when m.hidden_at is null then m.lang end as lang, case when m.hidden_at is null then m.media_id::text end as fid, x.status as fst, x.uploaded_by::text as fsub
  from chat_messages m left join media x on x.id = m.media_id where m.thread_id = $1 and m.hidden_reason is distinct from '${BORRADO_POR_PLAZO}' __filtro__ order by m.id desc limit 120`;
/* Lo que la pantalla recibe de cada foto (nunca quién la subió). La vista de solo lectura del equipo (9n-23) no ve las fotos: la dirección
   privada no la dejaría pasar (no es miembro del negocio); sale «Foto» sin la foto. */
function conFoto(L: FilaMsj[], yo: string | null): Msj[] {
  const sv = soloLectura();
  return L.map(({ fid, fst, fsub, ...m }) => {
    if (!fid) return { ...m, foto: null, fotoEst: null };
    if (fst === "removed") return { ...m, foto: null, fotoEst: "quitada" };
    const est = fst === "review" ? "revision" as const : "ok" as const;
    const ve = !sv && (est === "ok" || (!!yo && fsub === yo));
    return { ...m, foto: ve ? `/api/mensajes/foto/${fid}` : null, fotoEst: est };
  });
}

export type Conversacion = { id: string | null; negocio: { id: string; nombre: string; foto: string | null; cat: string; rating: number | null; abierto: boolean; telefono: string | null }; ctx: Bi | null; msjs: Msj[]; bloqueado: boolean; puede: boolean; motivo: Bi | null;
  compaEscribe: boolean;
  emergencia: boolean; salud: boolean; borra: string | null };   // la línea fija del 911 y el 988: Doctores, abogados y Profesionales (donde El Compa no contesta solo)
/* La conversación del vecino con un negocio (aunque todavía no exista: se crea al primer mensaje). Marca leído. */
export async function conversacionCliente(userId: string, negocio: string, opId?: string | null, srv?: unknown, seguir = false): Promise<Conversacion | null> {
  const b = (await db().query<{ id: string; nombre: string; foto: string | null; cat: string; rating: number | null; abierto: boolean; activo: boolean; dueño: boolean; salud: boolean; tel: string | null }>(
    `select b.id, b.name as nombre, b.phone as tel, b.category_id = 'NEG-SALUD' as salud, coalesce(c.name ->> 'es', b.category_id) as cat, s.rating_avg::float as rating, b.status = 'active' as activo,
            coalesce(negocio_abierto(b.id, now() at time zone ci.timezone), false) as abierto,
            exists (select 1 from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active') as "dueño",
            ${FOTO_NEG("b")} as foto
       from businesses b join cities ci on ci.id = b.city_id left join categories c on c.id = b.category_id left join business_stats_cache s on s.business_id = b.id
      where b.id = $1`, [String(negocio ?? "")])).rows[0];
  if (!b) return null;
  const t = (await qAcceso<{ id: string; ctx: Bi | null; blocked: boolean; unread: number; escribe: boolean; borra: string | null }>({ usuario: userId }, 
    `select id::text, ${ISO(SE_BORRA)} as borra, context as ctx, blocked_at is not null as blocked, user_unread as unread, coalesce(compa_pending_until < now() + interval '2 minutes', false) as escribe
       from chat_threads t where user_id = $1 and business_id = $2`, [userId, b.id])).rows[0];
  const deOp = opId ? await contextoDe(userId, b.id, opId) : null;
  // 1261 · La puerta por la que la abre: un servicio que El Compa no lee lo deja fuera; «Escribir», sin decir de cuál, borra de dónde nacía (compa_hilo_puerta).
  if (t) await qAcceso({ usuario: userId }, `select compa_hilo_puerta($1::bigint, $2::bigint, $3::bigint, $4, false)`, [t.id, deOp?.op ?? null, servicioDe(srv), seguir]);
  let ctx = t?.ctx ?? null;
  if (deOp) ctx = deOp.ctx;
  const msjs = t ? conFoto((await qAcceso<FilaMsj>({ usuario: userId }, MSJS.replace("__filtro__", ""), [t.id])).rows.reverse(), userId) : [];
  if (t?.unread) await qAcceso({ usuario: userId }, `update chat_threads set user_unread = 0, user_read_at = now() where id = $1`, [t.id]);
  const puede = b.activo && b.dueño && !t?.blocked;
  // Si la lectura falla, la conversación abre igual y la línea sale: de más no hace daño.
  const emergencia = await (await import("./compa/respuesta-auto")).lineaEmergencia(b.id, t?.id ?? null).catch(() => true);
  return {
    id: t?.id ?? null, negocio: { id: b.id, nombre: b.nombre, foto: b.foto, cat: b.cat, rating: b.rating, abierto: b.abierto, telefono: b.activo ? b.tel : null }, ctx, msjs, bloqueado: !!t?.blocked, puede, compaEscribe: !!t?.escribe, salud: b.salud, borra: t?.borra ?? null, emergencia,
    motivo: puede ? null : t?.blocked ? { es: "Este negocio no recibe mensajes tuyos.", en: "This business does not take messages from you." }
      : !b.dueño ? { es: "Este negocio todavía no está en To’Latino: llámalo.", en: "This business is not on To’Latino yet: call them." }
      : { es: "Este negocio no recibe mensajes ahora.", en: "This business is not taking messages now." },
  };
}
/* Mensajes nuevos desde un id (la pantalla abierta pregunta cada pocos segundos). Marca leído. */
export async function nuevosCliente(userId: string, threadId: string, desde: string): Promise<Msj[]> {
  const t = (await qAcceso<{ id: string }>({ usuario: userId }, `select id::text from chat_threads where id = $1 and user_id = $2`, [Number(threadId) || 0, userId])).rows[0];
  if (!t) return [];
  const L = conFoto((await qAcceso<FilaMsj>({ usuario: userId }, MSJS.replace("__filtro__", "and m.id > $2"), [t.id, Number(desde) || 0])).rows.reverse(), userId);
  if (L.length) await qAcceso({ usuario: userId }, `update chat_threads set user_unread = 0, user_read_at = now() where id = $1`, [t.id]);
  return L;
}

/* ?srv= es el servicio de la ficha desde donde escribe; la base mira que sea de ese negocio (compa_hilo_puerta, 1261). */
const servicioDe = (s: unknown): string | null => (typeof s === "string" && /^\d{1,18}$/.test(s) ? s : null);
/* ?op= es el número del pedido o la reservación (como sale en pantalla); solo cuenta si es de esta persona y de este negocio. */
async function contextoDe(userId: string, negocio: string, num: string): Promise<{ op: string; ctx: Bi } | null> {
  const o = (await db().query<{ id: string; kind: string; number: string }>(
    `select o.id::text as id, o.kind, o.number from operations o where o.number = $1 and o.user_id = $2 and o.business_id = $3 order by o.id desc limit 1`, [String(num).slice(0, 20), userId, negocio])).rows[0];
  if (!o) return null;
  return { op: o.id, ctx: o.kind === "private_event" ? { es: `Evento privado #${o.number}`, en: `Private event #${o.number}` } : o.kind === "table" ? { es: `Reservación #${o.number}`, en: `Reservation #${o.number}` } : o.kind === "appointment" ? { es: `Cita #${o.number}`, en: `Booking #${o.number}` } : { es: `Pedido #${o.number}`, en: `Order #${o.number}` } };
}

/* El vecino escribe. */
export async function enviarCliente(userId: string, negocio: string, texto: unknown, opId?: string | null, foto?: unknown, srv?: unknown, seguir = false): Promise<ResM> {
  const f = fotoId(foto);
  const L = limpiar(texto, !!f);
  if (!L.ok) return L.r;
  const b = (await db().query<{ id: string; name: string; city: string; activo: boolean; auto: boolean; abierto: boolean; dueño: boolean }>(
    `select b.id, b.name, b.city_id as city, b.status = 'active' as activo, b.chat_auto_reply as auto, coalesce(negocio_abierto(b.id, now() at time zone ci.timezone), false) as abierto,
            exists (select 1 from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active') as "dueño"
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [String(negocio ?? "")])).rows[0];
  if (!b || !b.activo || !b.dueño) return no("Este negocio no recibe mensajes ahora.", "This business is not taking messages now.");
  const [r10, nuevosHoy, previo] = await Promise.all([
    qAcceso<{ n: number }>({ usuario: userId }, `select count(*)::int as n from chat_messages where sender_user_id = $1 and sender = 'user' and created_at > now() - interval '10 minutes'`, [userId]),
    qAcceso<{ n: number }>({ usuario: userId }, `select count(*)::int as n from chat_threads t where t.user_id = $1 and t.created_at > now() - interval '1 day' and exists (select 1 from chat_messages m where m.thread_id = t.id and m.sender = 'user')`, [userId]),
    qAcceso<{ id: string }>({ usuario: userId }, `select id::text from chat_threads where user_id = $1 and business_id = $2`, [userId, b.id]),
  ]);
  if ((r10.rows[0]?.n ?? 0) >= 20) return no("Estás escribiendo muy rápido. Espera unos minutos.", "You are writing too fast. Wait a few minutes.");
  const ctx = opId ? await contextoDe(userId, b.id, opId) : null;
  // 7f · ¿Contesta El Compa? Solo fuera del horario (la misma regla que la respuesta fija), y lo decide lib/compa (Pro, encendido, interruptores,
  // tope, límites). Cualquier falla = no: todo sigue como antes.
  // 9n-7 · Con «Si no contestas en N min» o «Siempre, al instante» El Compa también contesta con el negocio abierto: el servidor decide el CUÁNDO.
  // 1261 · Aquí solo si el negocio lo permite («ajustes»): si El Compa lee ESTA conversación se decide abajo, con el hilo ya ligado a su servicio.
  const compa = await (await import("./compa/respuesta-auto")).compaCuando(b.id, previo.rows[0]?.id ?? null, userId, "ajustes").catch(() => null);
  const { compaLee } = await import("./compa/respuesta-auto");
  const crisis = await (await import("./compa/respuesta-auto")).compaCrisis(b.id, L.t, "ajustes").catch(() => false);
  const yo = (await db().query<{ nombre: string | null; lang: string }>(`select nullif(trim(coalesce(first_name, '') || ' ' || left(coalesce(last_name, ''), 1)), '') as nombre, coalesce(lang, 'es') as lang from users where id = $1`, [userId])).rows[0];
  // 9t · El idioma del texto (para «Ver traducción»), ANTES de abrir la transacción: enviar nunca espera al traductor con la base tomada.
  const lang = L.t ? idiomaTexto(await detectarIdioma(L.t), yo?.lang) : null;
  const r = await txAcceso({ usuario: userId }, async (c) => {
    const fo = f ? await tomarFoto(c, f, userId) : null; // 9t · antes de crear la conversación: sin la foto, el envío no sale
    if (f && !fo) return FOTO_NO;
    let t = (await c.query<{ id: string; blocked: boolean; biz_unread: number; auto_reciente: boolean }>(
      `select id::text, blocked_at is not null as blocked, biz_unread,
              exists (select 1 from chat_messages m where m.thread_id = chat_threads.id and m.sender = 'auto' and not m.compa and m.created_at > now() - interval '12 hours') as auto_reciente
         from chat_threads where user_id = $1 and business_id = $2 for update`, [userId, b.id])).rows[0];
    if (!t) {
      if ((nuevosHoy.rows[0]?.n ?? 0) >= 8) return no("Ya empezaste muchas conversaciones hoy. Sigue mañana.", "You started many conversations today. Continue tomorrow.");
      t = (await c.query<{ id: string; blocked: boolean; biz_unread: number; auto_reciente: boolean }>(
        `insert into chat_threads (user_id, business_id, city_id, operation_id, context) values ($1, $2, $3, $4, $5::jsonb)
         on conflict (user_id, business_id) do update set last_at = chat_threads.last_at
         returning id::text, blocked_at is not null as blocked, biz_unread, false as auto_reciente`,
        [userId, b.id, b.city, ctx?.op ?? null, JSON.stringify(ctx?.ctx ?? { es: "Consulta general", en: "General question" })])).rows[0]!;
    }
    if (t.blocked) return no("Este negocio no recibe mensajes tuyos.", "This business does not take messages from you.");
    const m = (await c.query<{ id: string }>(`insert into chat_messages (thread_id, sender, sender_user_id, body, media_id, lang) values ($1, 'user', $2, $3, $4::uuid, $5) returning id::text`,
      [t.id, userId, L.t, fo?.id ?? null, lang])).rows[0]!;
    if (fo) await ponerFoto(c, fo, m.id, userId, b.city);
    await c.query(`update chat_threads set last_at = now(), last_from = 'user', last_text = $2, biz_unread = biz_unread + 1,
                          operation_id = coalesce($3, operation_id), context = coalesce($4::jsonb, context) where id = $1`, [t.id, corto(L.t || FOTO_TXT), ctx?.op ?? null, ctx ? JSON.stringify(ctx.ctx) : null]);
    await c.query(`select compa_hilo_puerta($1::bigint, $2::bigint, $3::bigint, $4, true)`, [t.id, ctx?.op ?? null, servicioDe(srv), seguir]);
    const lee = (crisis || !!compa) && (await compaLee(b.id, t.id, c)); // con el hilo tomado y ya ligado a su operación o su servicio
    let auto = false;
    // 7f · El Compa contesta aparte (sin que nadie espere): se marca el hilo y NO sale la fija. Si no, la respuesta fija de siempre.
    if (crisis && lee) await c.query(`update chat_threads set compa_pending_until = coalesce(compa_pending_until, now()) where id = $1`, [t.id]);
    else if (lee && compa === "ahora") await c.query(`update chat_threads set compa_pending_until = coalesce(compa_pending_until, now()) where id = $1`, [t.id]);
    // 9n-7 · «Si no contestas en N min»: la espera empieza con el primer mensaje sin contestar (los que siguen no la alargan).
    else if (lee && compa === "espera") await c.query(`update chat_threads set compa_wait_until = coalesce(compa_wait_until, now() + make_interval(mins => cfg_int('compa_auto_espera_min'))) where id = $1`, [t.id]);
    else if (b.auto && !b.abierto && !t.auto_reciente) { await ponerRespuestaFija(c, t.id, b.name, yo?.lang === "en" ? "en" : "es"); auto = true; }
    return { ok: true as const, id: t.id, avisar: t.biz_unread === 0, auto, lee, m: m.id, revision: fo?.status === "review" };
  });
  if (!r.ok) return r;
  if ("avisar" in r && r.avisar) {
    await qAcceso({ usuario: userId }, `update chat_threads set biz_notified_at = now() where id = $1`, [r.id]);
    await (await import("./avisos")).avisarHilo(b.id, "biz_msg", { cliente: yo?.nombre ?? { es: "Un cliente", en: "A customer" }, texto: corto(L.t || FOTO_TXT).slice(0, 80) }, r.id!).catch(() => undefined);
  }
  return { ok: true, id: r.id, compa: "lee" in r && r.lee && (compa === "ahora" || crisis), tapado: L.tapado, revision: "revision" in r && !!r.revision };   // 9n-7 · «espera» no corre el turno ya: lo hace el barrido al vencer
}
/* La respuesta fija fuera de horario (2p), tal cual: la usa enviarCliente y, si El Compa no pudo contestar al final (se apagó o llegó al tope
   entre el mensaje y su respuesta), lib/compa también, para que el cliente reciba exactamente lo de siempre. */
export const textoFijo = (nombre: string, lang: "es" | "en") => (lang === "en" ? `Thanks for writing to ${nombre}. We are closed now; we will reply when we open.` : `Gracias por escribir a ${nombre}. Ahora estamos cerrados; te contestamos cuando abramos.`);
/* Iglesias (Seguridad · S-36): detrás de la fija va su horario de misas o cultos de siempre (lib/fe-horario.ts). Sale solo de su herramienta: no mira el mensaje. */
export async function ponerRespuestaFija(c: PoolClient, threadId: string, nombre: string, lang: "es" | "en") {
  const fe = (await c.query<{ id: string }>(`select t.business_id as id from chat_threads t join businesses b on b.id = t.business_id where t.id = $1 and b.category_id = 'NEG-FE'`, [threadId])).rows[0];
  const H = fe ? await horarioHabitualFe(c, fe.id) : [];
  const txt = `${textoFijo(nombre, lang)}${textoHorarioFe(H, lang)}`;
  await c.query(`insert into chat_messages (thread_id, sender, body) values ($1, 'auto', $2)`, [threadId, txt]);
  await c.query(`update chat_threads set last_at = now(), last_from = 'auto', last_text = $2 where id = $1`, [threadId, corto(txt)]);
}

/* ── Negocio ──
   2 ene (OC) · Si el negocio cambió de dueño, quien llega lee los mensajes desde el cambio y lo último que nadie contestó; lo demás se queda con quien la atendió (MSJ_DE_ANTES, lib/de-quien-sql). El corte
   va en cada lectura: la lista, la conversación, lo nuevo, la foto, «Ver traducción» y lo que lee El Compa. El cliente ve su conversación entera. Guardián mensajesDelDueno.
   23 dic (S-73) · En la vista del equipo (soloLectura) salen cuántos mensajes hay, con quién y la fecha; el texto no se lee de la base. El equipo lee una
   conversación solo desde su caso abierto (Colas › Mensajes reportados). Guardián panelEquipoSoloLectura. */
// Lo que dice la lista cuando lo último que se escribió es de antes (en los dos idiomas, como los avisos del sistema).
const DEL_ANTERIOR = "Lo de antes se queda con el dueño anterior. · What came before stays with the previous owner.";
export type HiloNeg = { id: string; quien: string; ctx: Bi | null; last: string | null; lastFrom: string; at: string; unread: number; lleva: string | null; bloqueado: boolean; lastCompa: boolean; sinCompa: boolean; pregunta?: string | null /* en Hoy: lo último que escribió el cliente, aunque ya haya contestado El Compa */ };
export async function hilosNegocio(negocio: string, filtro: "todas" | "sin" = "todas", antes?: string | null, conPregunta = false /* solo el Inicio del panel nuevo */): Promise<{ hilos: HiloNeg[]; mas: string | null; sinLeer: number; auto: boolean }> {
  const [L, k] = await Promise.all([
    qAcceso<HiloNeg & { cur: string }>({ negocio }, 
      `select /* pantalla */ t.id::text, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Cliente') as quien, case when t.operation_id is not null and ${YA_ERA_DE_OTRO("t.operation_id", "$1")} then null else t.context end as ctx, case when $4::boolean then null when ua.si is true then '${DEL_ANTERIOR}' else t.last_text end as last,
              case when ua.si is true then 'system' else t.last_from end as "lastFrom", ${ISO("t.last_at")} as at, t.biz_unread as unread, t.blocked_at is not null as bloqueado,
              ua.si is not true and t.last_from = 'auto' and coalesce((select m.compa from chat_messages m where m.thread_id = t.id order by m.id desc limit 1), false) as "lastCompa",
              hilo_compa_lee(t.id, t.business_id) is not true as "sinCompa",
              case when $4::boolean or not $5::boolean then null else (select left(m.body, 160) from chat_messages m where m.thread_id = t.id and m.sender = 'user' and m.hidden_at is null and not ${MSJ_DE_ANTES("m", "$1", "t.id")} order by m.id desc limit 1) end as pregunta,
              (select coalesce(nullif(trim(coalesce(a.first_name, '')), ''), 'Equipo') from users a where a.id = t.assigned_user_id) as lleva,
              ${ISO("t.last_at")} || '|' || t.id as cur
         from chat_threads t join users u on u.id = t.user_id
         left join lateral (select ${MSJ_DE_ANTES("mu", "$1", "t.id")} as si from chat_messages mu where mu.thread_id = t.id order by mu.id desc limit 1) ua on true -- lo último que se escribió, ¿es de antes?
        where t.business_id = $1 and t.last_text is not null and not ${HILO_DE_ANTES("t")} and ($2 = 'todas' or t.biz_unread > 0)
          and ($3::text is null or (t.last_at, t.id) < (split_part($3, '|', 1)::timestamptz, split_part($3, '|', 2)::bigint))
        order by t.last_at desc, t.id desc limit 41`, [negocio, filtro, antes && /^[0-9TZ:.-]+\|\d+$/.test(antes) ? antes : null, soloLectura(), conPregunta]),
    qAcceso<{ n: number; auto: boolean }>({ negocio }, `select (select count(*)::int from chat_threads where business_id = $1 and biz_unread > 0) as n, (select chat_auto_reply from businesses where id = $1) as auto`, [negocio]),
  ]);
  const mas = L.rows.length > 40 ? L.rows[39]!.cur : null;
  return { hilos: L.rows.slice(0, 40).map(({ cur: _c, ...h }) => { void _c; return h; }), mas, sinLeer: k.rows[0]?.n ?? 0, auto: !!k.rows[0]?.auto };
}
export type ConvNeg = { id: string; quien: string; ctx: Bi | null; msjs: Msj[]; lleva: string | null; llevaId: string | null; bloqueado: boolean; telCompartido: boolean; sinCompa: boolean; borra: string | null; deAntes: boolean /* hay mensajes que se quedan con el dueño anterior */; equipo: { id: string; nombre: string }[];
  tapada?: { n: number; desde: string | null; hasta: string | null } };
export async function conversacionNegocio(negocio: string, threadId: string, yo?: string | null, opNum?: string | null): Promise<ConvNeg | null> {
  const t = (await qAcceso<{ id: string; quien: string; uid: string; ctx: Bi | null; unread: number; lleva: string | null; llevaId: string | null; bloqueado: boolean; tel: boolean; sinCompa: boolean; borra: string | null; deAntes: boolean }>({ negocio }, 
    `select /* pantalla */ t.id::text, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Cliente') as quien, t.user_id::text as uid, case when t.operation_id is not null and ${YA_ERA_DE_OTRO("t.operation_id", "$2")} then null else t.context end as ctx, t.biz_unread as unread,
            t.assigned_user_id::text as "llevaId", (select coalesce(nullif(trim(coalesce(a.first_name, '')), ''), 'Equipo') from users a where a.id = t.assigned_user_id) as lleva,
            t.blocked_at is not null as bloqueado, t.phone_shared_at is not null and not ${DE_ANTES("t.phone_shared_at", "$2")} as tel, hilo_compa_lee(t.id, t.business_id) is not true as "sinCompa", ${ISO(SE_BORRA)} as borra,
            exists (select 1 from chat_messages m where m.thread_id = t.id and m.hidden_reason is distinct from '${BORRADO_POR_PLAZO}' and ${MSJ_DE_ANTES("m", "$2", "t.id")}) as "deAntes"
       from chat_threads t join users u on u.id = t.user_id where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")}`, [Number(threadId) || 0, negocio])).rows[0];
  if (!t) return null;
  if (soloLectura()) {
    const k = (await qAcceso<{ n: number; desde: string | null; hasta: string | null }>({ negocio }, `select count(*)::int as n, ${ISO("min(m.created_at)")} as desde, ${ISO("max(m.created_at)")} as hasta from chat_messages m where m.thread_id = $1`, [t.id])).rows[0];
    return { id: t.id, quien: t.quien, ctx: t.ctx, msjs: [], lleva: t.lleva, llevaId: t.llevaId, bloqueado: t.bloqueado, telCompartido: t.tel, sinCompa: t.sinCompa, equipo: [], tapada: k ?? { n: 0, desde: null, hasta: null }, borra: t.borra, deAntes: t.deAntes };
  }
  const [M, E] = await Promise.all([
    qAcceso<FilaMsj>({ negocio }, MSJS.replace("__filtro__", `and not ${MSJ_DE_ANTES("m", "$2", "$1")}`), [t.id, negocio]),
    db().query<{ id: string; nombre: string }>(
      `select m.user_id::text as id, coalesce(nullif(trim(coalesce(u.first_name, '')), ''), m.display_name, 'Equipo') as nombre from equipo_hoy e join business_members m on m.id = e.member_id join users u on u.id = e.user_id
        where e.business_id = $1 and e.partes && array['all', 'msg']::text[] order by (m.kind = 'owner') desc, m.id`, [negocio]),
  ]);
  // 9n-23 · En la vista del equipo (solo lectura) abrir la conversación no la marca leída: sigue «sin leer» para el dueño.
  if (t.unread && !soloLectura()) await qAcceso({ negocio }, `update chat_threads set biz_unread = 0, biz_read_at = now() where id = $1`, [t.id]);
  const ctx = opNum ? (await contextoDe(t.uid, negocio, opNum))?.ctx ?? t.ctx : t.ctx; // C-11a · de qué mesa o pedido se le escribe
  return { id: t.id, quien: t.quien, ctx, msjs: conFoto(M.rows.reverse(), yo ?? null), lleva: t.lleva, llevaId: t.llevaId, bloqueado: t.bloqueado, telCompartido: t.tel, sinCompa: t.sinCompa, borra: t.borra, deAntes: t.deAntes, equipo: E.rows };
}
export async function nuevosNegocio(negocio: string, threadId: string, desde: string, yo?: string | null): Promise<Msj[]> {
  const t = (await qAcceso<{ id: string }>({ negocio }, `select t.id::text from chat_threads t where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")}`, [Number(threadId) || 0, negocio])).rows[0];
  if (!t) return [];
  const L = conFoto((await qAcceso<FilaMsj>({ negocio }, MSJS.replace("__filtro__", `and m.id > $2 and not ${MSJ_DE_ANTES("m", "$3", "$1")}`), [t.id, Number(desde) || 0, negocio])).rows.reverse(), yo ?? null);
  if (L.length) await qAcceso({ negocio }, `update chat_threads set biz_unread = 0, biz_read_at = now() where id = $1`, [t.id]);
  return L;
}

/* C-11a · El negocio le escribe primero a su cliente, solo por algo que ese cliente tiene con él: una mesa o un pedido en curso, o cerrado hace 7 días o menos. Lo que quedó sin marcar
   se cuenta desde su hora: una mesa vieja que nadie cerró no deja escribir para siempre. Con la conversación bloqueada, no. */
const HACE_POCO = `(case when o.status in ('pending', 'change_proposed', 'confirmed') then greatest(o.scheduled_at, o.sent_at) else coalesce(o.done_at, o.cancelled_at, o.updated_at) end) > now() - interval '7 days'`;
async function aQuienEscribe(negocio: string, numero: string): Promise<{ uid: string; city: string } | null> {
  return (await qAcceso<{ uid: string; city: string }>({ negocio },
    `select o.user_id::text as uid, o.city_id as city from operations o join users u on u.id = o.user_id
      where o.business_id = $1 and o.number = $2 and o.kind in ('table', 'order') and u.status in ('active', 'muted') and ${HACE_POCO} and not ${YA_ERA_DE_OTRO("o.id", "o.business_id")}
        and not exists (select 1 from chat_threads t where t.user_id = o.user_id and t.business_id = o.business_id and t.blocked_at is not null) order by o.id desc limit 1`, [negocio, String(numero ?? "").slice(0, 20)])).rows[0] ?? null;
}
export const puedeEscribirle = async (negocio: string, numero: string): Promise<boolean> => !!(await aQuienEscribe(negocio, numero));
/* Abre la conversación (o la que ya tenían, sin tocarle nada). El cliente no ve nada hasta el primer mensaje. Nadie más se puede buscar ni escribir desde aquí. */
export async function abrirHiloDe(negocio: string, numero: string): Promise<ResM> {
  const num = String(numero ?? "").slice(0, 20), o = await aQuienEscribe(negocio, num);
  if (!o) return no("No se le puede escribir por esto: ya pasaron 7 días o tienes la conversación bloqueada.", "You can't message them about this: 7 days have passed or you blocked the conversation.");
  const x = await contextoDe(o.uid, negocio, num);
  const t = (await qAcceso<{ id: string }>({ negocio },
    `insert into chat_threads (user_id, business_id, city_id, operation_id, context) values ($1, $2, $3, $4, $5::jsonb)
     on conflict (user_id, business_id) do update set last_at = chat_threads.last_at returning id::text`, [o.uid, negocio, o.city, x?.op ?? null, x ? JSON.stringify(x.ctx) : null])).rows[0];
  return t ? { ok: true, id: t.id } : no("No se pudo abrir la conversación.", "Could not open the conversation.");
}

/* PR-1 · Profesionales escribe primero, solo sobre una consulta suya viva (o recién cerrada): la persona sale de la consulta, nunca del panel, y va a la misma conversación de siempre, con
   sus filtros y límites. No de una cancelada o rechazada, ni a quien el negocio bloqueó. Con alias o. */
const ESCRIBE_SQL = `o.kind = 'appointment' and o.details->>'rubro' = 'pro' and persona_recibe(o.user_id) and negocio_recibe(o.business_id) and (o.status in ('pending', 'change_proposed', 'confirmed')
    or o.status = 'done' and o.done_at > now() - interval '7 days'
    or o.status = 'expired' and o.status_detail = 'sinmarcar' and o.updated_at > now() - make_interval(days => ${cfgSql("pro_sipaso_d")})) and not ${YA_ERA_DE_OTRO("o.id", "o.business_id")}`;
const CITA_HILO = /^C-\d{1,10}$/;
export async function puedeEscribir(quien: Acceso, negocio: string, numero: string): Promise<boolean> {
  if (soloLectura()) return false;
  return !!(await qAcceso(quien, `select 1 from operations o where o.business_id = $1 and o.number = $2 and ${ESCRIBE_SQL}
     and not exists (select 1 from chat_threads t where t.user_id = o.user_id and t.business_id = o.business_id and t.blocked_at is not null)`, [negocio, numero])).rowCount;
}
async function hiloDeConsulta(c: PoolClient, negocio: string, numero: string): Promise<string | null> {
  return (await c.query<{ id: string }>(
    `insert into chat_threads (user_id, business_id, city_id, operation_id, context)
     select o.user_id, o.business_id, o.city_id, o.id, jsonb_build_object('es', 'Cita #' || o.number, 'en', 'Booking #' || o.number) from operations o where o.business_id = $1 and o.number = $2 and ${ESCRIBE_SQL}
     on conflict (user_id, business_id) do update set operation_id = excluded.operation_id, context = excluded.context where chat_threads.blocked_at is null returning id::text`, [negocio, numero])).rows[0]?.id ?? null;
}

/* El negocio contesta (quien tenga Mensajes en el panel). `threadId`: la conversación, o el número de una consulta (C-…) para escribir primero. */
export async function enviarNegocio(negocio: string, nombreNegocio: string, userId: string, threadId: string, texto: unknown, foto?: unknown, opNum?: string | null): Promise<ResM> {
  if (conTelefono(tapar(String(texto ?? "")).texto)) return no("Sin teléfonos en el texto: usa «Compartir mi teléfono».", "No phone numbers in the text: use “Share my phone”.");
  const f = fotoId(foto);
  const L = limpiar(texto, !!f);
  if (!L.ok) return L.r;
  const r10 = (await qAcceso<{ n: number }>({ negocio }, `select count(*)::int as n from chat_messages m join chat_threads t on t.id = m.thread_id where t.business_id = $1 and m.sender = 'business' and m.created_at > now() - interval '10 minutes'`, [negocio])).rows[0]?.n ?? 0;
  if (r10 >= 120) return no("Demasiados mensajes seguidos. Espera unos minutos.", "Too many messages in a row. Wait a few minutes.");
  // 9t · El idioma del texto (para «Ver traducción»), ANTES de abrir la transacción; si no se sabe, el de la app de quien contesta.
  const app = L.t ? (await qAcceso<{ lang: string | null }>({ negocio }, `select lang from users where id = $1`, [userId])).rows[0]?.lang : null;
  const lang = L.t ? idiomaTexto(await detectarIdioma(L.t), app) : null;
  const r = await txAcceso({ negocio }, async (c) => {
    if (f && CITA_HILO.test(threadId)) return "foto" as const; // al escribir primero, solo texto: una foto rechazada dejaría la conversación abierta y vacía
    const hilo = CITA_HILO.test(threadId) ? await hiloDeConsulta(c, negocio, threadId) : threadId;
    if (!hilo) return "cita" as const;
    const t = (await c.query<{ id: string; user: string; unread: number; city: string | null; bloq: boolean; vacia: boolean }>(`select id::text, user_id::text as user, user_unread as unread, city_id as city, blocked_at is not null as bloq, last_text is null as vacia from chat_threads t where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")} for update of t`, [Number(hilo) || 0, negocio])).rows[0];
    if (!t) return null;
    if (t.bloq) return "bloq" as const; // no podría contestar
    // El primer mensaje sale con la misma regla que abrir (una consulta ya pasó la suya, arriba): una conversación vacía guardada no sirve para escribirle meses después.
    if (t.vacia && !CITA_HILO.test(threadId) && !(await c.query(`select 1 from operations o where o.business_id = $1 and o.user_id = $2::uuid and o.kind in ('table', 'order') and ${HACE_POCO} and not ${YA_ERA_DE_OTRO("o.id", "o.business_id")} limit 1`, [negocio, t.user])).rowCount) return "tarde" as const;
    const x = opNum ? await contextoDe(t.user, negocio, opNum) : null;
    const fo = f ? await tomarFoto(c, f, userId) : null;
    if (f && !fo) return "foto" as const;
    const m = (await c.query<{ id: string }>(`insert into chat_messages (thread_id, sender, sender_user_id, body, media_id, lang) values ($1, 'business', $2, $3, $4::uuid, $5) returning id::text`,
      [t.id, userId, L.t, fo?.id ?? null, lang])).rows[0]!;
    if (fo) await ponerFoto(c, fo, m.id, userId, t.city);
    await c.query(`update chat_threads set last_at = now(), last_from = 'business', last_text = $2, user_unread = user_unread + 1, biz_unread = 0, biz_read_at = now(),
                          assigned_user_id = coalesce(assigned_user_id, $3), operation_id = coalesce($4::bigint, operation_id), context = coalesce($5::jsonb, context) where id = $1`,
      [t.id, corto(L.t || FOTO_TXT), userId, x?.op ?? null, x ? JSON.stringify(x.ctx) : null]);
    return { ...t, revision: fo?.status === "review" };
  });
  if (r === "foto") return FOTO_NO;
  if (r === "tarde") return no("Ya pasaron 7 días de su mesa o su pedido: no puedes empezar tú la conversación.", "7 days have passed since their table or order: you can't start the conversation.");
  if (r === "bloq") return no("Bloqueaste a esta persona: desbloquéala para escribirle.", "You blocked this person: unblock them to message them.");
  if (r === "cita") return no("Ya no puedes escribirle por esta consulta.", "You can no longer message them about this consultation.");
  if (!r) return no("No encontramos esa conversación.", "We could not find that conversation.");
  if (r.unread === 0) {
    const { avisar } = await import("./avisos");
    await avisar(r.user, "msg_user", { negocio: nombreNegocio, texto: corto(L.t || FOTO_TXT).slice(0, 80) }, { deNegocio: negocio, href: `/cuenta/mensajes/${negocio}?de=msj`, ref: ["chat", r.id], negocio }).catch(() => undefined);
  }
  return { ok: true, id: r.id, tapado: L.tapado, revision: r.revision };
}
/* Compartir el teléfono de la página (mensaje del sistema; una vez). */
export async function compartirTelefono(negocio: string, userId: string, threadId: string): Promise<ResM> {
  const b = (await qAcceso<{ name: string; phone: string | null }>({ negocio }, `select name, phone from businesses where id = $1`, [negocio])).rows[0];
  if (!b?.phone) return no("Tu página no tiene teléfono. Agrégalo en Tu página.", "Your page has no phone. Add it in Your page.");
  const d = b.phone.replace(/\D/g, "").slice(-10), bonito = d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : b.phone;
  return txAcceso({ negocio }, async (c) => {
    const t = (await c.query<{ id: string; ya: boolean }>(`select id::text, phone_shared_at is not null and not ${DE_ANTES("t.phone_shared_at", "$2")} as ya from chat_threads t where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")} for update of t`, [Number(threadId) || 0, negocio])).rows[0];
    if (!t) return no("No encontramos esa conversación.", "We could not find that conversation.");
    if (t.ya) return { ok: true } as ResM;
    const txt = `${b.name} compartió su teléfono: ${bonito} · ${b.name} shared their phone: ${bonito}`;
    await c.query(`insert into chat_messages (thread_id, sender, sender_user_id, body) values ($1, 'system', $2, $3)`, [t.id, userId, txt]);
    await c.query(`update chat_threads set phone_shared_at = now(), last_at = now(), last_from = 'system', last_text = $2, user_unread = user_unread + 1 where id = $1`, [t.id, corto(txt)]);
    return { ok: true } as ResM;
  });
}
export async function asignarHilo(negocio: string, threadId: string, a: string | null): Promise<ResM> {
  if (a) {
    const ok = (await db().query(`select 1 where equipo_hoy_puede($1, $2::uuid, array['msg'])`, [negocio, a])).rowCount;
    if (!ok) return no("Esa persona no lleva Mensajes en tu equipo.", "That person does not handle Messages on your team.");
  }
  const r = await qAcceso({ negocio }, `update chat_threads t set assigned_user_id = $3 where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")}`, [Number(threadId) || 0, negocio, a]);
  return r.rowCount ? { ok: true } : no("No encontramos esa conversación.", "We could not find that conversation.");
}
export async function bloquearHilo(negocio: string, userId: string, threadId: string, bloquear: boolean, alGuardar?: AlGuardar): Promise<ResM> {
  return txAuditada(alGuardar, async (c): Promise<ResM> => {
    await ponerAcceso(c, { negocio });
    const r = await c.query(`update chat_threads t set blocked_at = case when $3 then now() else null end, blocked_by = case when $3 then $4::uuid else null end where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")}`,
      [Number(threadId) || 0, negocio, !!bloquear, userId]);
    return r.rowCount ? { ok: true } : no("No encontramos esa conversación.", "We could not find that conversation.");
  });
}
export async function autoRespuesta(negocio: string, on: boolean, alGuardar?: AlGuardar): Promise<ResM> {
  return txAuditada(alGuardar, async (c): Promise<ResM> => {
    await c.query(`update businesses set chat_auto_reply = $2, updated_at = now() where id = $1`, [negocio, !!on]);
    return { ok: true };
  });
}

/* Reportar una conversación (vecino o negocio). Una vez por persona; el equipo de To'Latino la puede leer solo así. */
const MOTIVOS = new Set(["spam", "off", "pii", "otro", "compa"]);
export async function reportarChat(userId: string, threadId: string, lado: "user" | "business", negocio: string | null, motivo: string, nota: string): Promise<ResM> {
  if (!MOTIVOS.has(motivo)) return no("Elige un motivo.", "Pick a reason.");
  type T = { id: string; biz: string; city: string | null };
  const t = (lado === "user"
    ? await qAcceso<T>({ usuario: userId }, `select id::text, business_id as biz, city_id as city from chat_threads where id = $1 and user_id = $2`, [Number(threadId) || 0, userId])
    : await qAcceso<T>({ negocio: String(negocio) }, `select id::text, business_id as biz, city_id as city from chat_threads t where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")}`, [Number(threadId) || 0, negocio])).rows[0];
  if (!t) return no("No encontramos esa conversación.", "We could not find that conversation.");
  const ya = (await db().query(`select 1 from content_reports where target_kind = 'chat' and target_id = $1 and reporter_user_id = $2 and status = 'open'`, [t.id, userId])).rowCount;
  if (ya) return { ok: true };
  await tx(async (c) => {
    // 5c: si ya la había reportado y el caso se cerró, el reporte se vuelve a abrir (antes fallaba con la llave única).
    await c.query(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, by_business, reason, note) values ('chat', $1, $2, $3, $4, $5, $6, $7)
                   on conflict (target_kind, target_id, reporter_user_id) do update set status = 'open', reason = excluded.reason, note = excluded.note, decided_by = null, decided_at = null, created_at = now()`,
      [t.id, t.biz, t.city, userId, lado === "business", motivo, tapar(String(nota ?? "").trim()).texto.slice(0, 300) || null]);
    // Abre el caso en la cola «Mensajes reportados» (uno abierto por conversación).
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('chat', 'chat_thread', $1, $2, $3)
                   on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [t.id, t.biz, t.city]);
  });
  return { ok: true };
}

/* 9t · La foto que el equipo aprueba (estaba en revisión, cola «medios»): la otra parte recibe el aviso de siempre (biz_msg al equipo que lleva
   Mensajes, msg_user al cliente) con «Foto · Photo», una vez (la decisión cierra el caso). Con la conversación bloqueada, nada. Fuera de la
   transacción de la decisión (como todo aviso). LAUNCH «Mensajes · lo que quedó de 9t» (4). */
export async function avisarFotoAprobada(media: string, staffId: string): Promise<void> {
  // Seguridad · S-02 (revisión de 0470, B1) · lo lee la persona del equipo que decidió (equipo), no el sistema.
  const x = (await qAcceso<{ tid: string; de: string; user: string; biz: string; negocio: string; cliente: string | null; bloqueado: boolean }>({ equipo: staffId }, 
    `select t.id::text as tid, m.sender as de, t.user_id::text as user, t.business_id as biz, b.name as negocio, t.blocked_at is not null as bloqueado,
            nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as cliente
       from chat_messages m join chat_threads t on t.id = m.thread_id join businesses b on b.id = t.business_id join users u on u.id = t.user_id
      where m.media_id = $1::uuid`, [media])).rows[0];
  if (!x || x.bloqueado) return;
  if (x.de === "user") await (await import("./avisos")).avisarHilo(x.biz, "biz_msg", { cliente: x.cliente ?? { es: "Un cliente", en: "A customer" }, texto: FOTO_TXT }, x.tid);
  else if (x.de === "business") {
    const { avisar } = await import("./avisos");
    await avisar(x.user, "msg_user", { negocio: x.negocio, texto: FOTO_TXT }, { deNegocio: x.biz, href: `/cuenta/mensajes/${x.biz}?de=msj`, ref: ["chat", x.tid], negocio: x.biz });
  }
}
