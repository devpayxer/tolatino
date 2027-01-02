import "server-only";
import { cfgSql } from "./config";
import { textoParteFuera } from "./partes-vivas";
import { NO_ENTREGADO_SQL, SIN_LLEGAR_SQL } from "./entrega-tarde-comun";
import { NO_ESTABA_LISTO_SQL, NO_RECOGIDO_SQL } from "./pedido-tarde-comun";
import { FRANJA_MIN } from "./encargos-comun";
import { horasTxt } from "./plazo-txt";
import { AYUDA_HORAS, AYUDA_VENCE, AYUDA_VENCIDA, horasAyudaAhora } from "./plazo-negocio";
import { qAcceso } from "./acceso-db";
import { pasarLoDeAntes } from "./ayuda-de-quien";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { COLA_AYUDA_SQL } from "./colas";
import { NADIE_ATENDIO } from "./ayuda-etapa";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { FOTO_AYUDA_SQL } from "./ayuda-cita";
import { FOTO_AYUDA_NEGOCIO } from "./fotos-privadas";
import { soloLectura } from "./vista-equipo";
import { tapar } from "./compa/tapar";

/* Ayuda con el pedido (diseño Mi cuenta · hoja help; Super Admin secSop). La persona abre una solicitud sobre un pedido
   terminado (hasta 7 días); el negocio responde en las horas de Configuración (ayuda_negocio_h); si no responde, o si la persona pide que To'Latino la revise,
   pasa a la cola «Ayuda con pedidos» (sop) y To'Latino la resuelve con un mensaje. Una por pedido. */
type Bi = { es: string; en: string };
export type Motivo = "falta" | "equivocado" | "frio" | "danado" | "tarde" | "nollego" | "nolisto" | "pago" | "otro";
export const MOTIVOS: Motivo[] = ["falta", "equivocado", "frio", "danado", "tarde", "nollego", "nolisto", "pago", "otro"];
export type Quiere = "reponer" | "devolver" | "avisar";
export type ItemAyuda = { n: string; q: number; l?: string /* la línea del pedido, si se pidió por plato */ };
export type ResA = { ok: true; numero?: string; alMomento?: boolean /* 1514 */ } | { ok: false; msg: Bi };
const no = (es: string, en: string): ResA => ({ ok: false, msg: { es, en } });
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
export type Ayuda = { id: string; number: string; reason: Motivo; items: ItemAyuda[]; wants: Quiere; body: string | null; status: "open" | "answered" | "escalated" | "resolved"; reply: string | null; replyAt: string | null; resolution: string | null; resolvedAt: string | null; at: string; vence: string; porUsuario: boolean; plazoH: number; delEquipo: boolean;
  foto?: string | null; // P-2b · la foto privada de lo que llegó mal en un encargo (la ruta con permiso decide otra vez quién la abre)
  encargo: boolean }; // P-2b · de un encargo con fecha (F-1: nunca un pedido para otro día): se devuelve o se acuerda, nunca «Reponer sin costo» (la pantalla no lo ofrece y el servidor lo niega)
/* La solicitud con la zona del pedido y la de la ciudad de quien la mira (para decir hasta cuándo responden). */
export type AyudaConZonas = Ayuda & { tz: string; tzYo: string };
const COLS = `h.id::text, h.number, h.reason, h.items, h.wants, h.body, h.status, h.reply, ${ISO("h.reply_at")} as "replyAt", h.resolution, ${ISO("h.resolved_at")} as "resolvedAt", ${ISO("h.created_at")} as at,
  ${ISO(AYUDA_VENCE("h."))} as vence, coalesce(h.escalated_by = 'user', false) as "porUsuario", ${AYUDA_HORAS("h.")} as "plazoH",
  coalesce(h.escalated_by = 'system' and h.escalated_at < ${AYUDA_VENCE("h.")}, false) as "delEquipo",
  exists (select 1 from operation_encargos ee where ee.operation_id = h.operation_id and ee.clase = 'encargo') as encargo`;
// Una función: ayuda-cita también importa este archivo, y su constante se lee al consultar, no al cargar.
const FOTO = () => `(select ${FOTO_AYUDA_SQL} from media m where m.owner_kind = 'help' and m.owner_id = h.id::text and m.private and m.status = 'visible' and m.purged_at is null order by m.sort, m.id limit 1)`;
/* P-2b · Los motivos de un encargo que admiten una foto: llegó dañado, equivocado o incompleto. */
export const CON_FOTO: readonly string[] = ["danado", "equivocado", "falta"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* P-2b · Un encargo con entrega aceptado cuya franja ya pasó sin que nadie lo marcara entregado: se puede abrir «No me llegó», hasta 7 días después.
   A-1 (regla 10) · Y un pedido de hoy que sigue en camino pasado su plazo (entrega-tarde-comun). */
const NO_LLEGO = `(${SIN_LLEGAR_SQL} or exists (select 1 from operation_encargos ee where ee.operation_id = o.id and ee.modo = 'delivery' and o.status = 'confirmed' and coalesce(o.stage, '') <> 'delivered'
  and o.scheduled_at + interval '${FRANJA_MIN} minutes' <= now() and o.scheduled_at > now() - interval '7 days'))`;
/* P-2b y A-1 (regla 12) · Un pedido o un encargo que el negocio marcó como no entregado: quien lo pidió puede no estar de acuerdo y pedir ayuda, hasta 7 días después. */
const NO_ENTREGADO = NO_ENTREGADO_SQL;
export const MOTIVOS_NO_ENTREGADO: readonly string[] = ["nollego", "pago", "otro"];
/* S-89 · «No estaba listo»: dicen que está y no está, pasó su hora, o se cerró diciendo que nadie lo recogió (hasta 7 días después). */
export const MOTIVOS_NO_RECOGIDO: readonly string[] = ["nolisto", "pago", "otro"];

/* Pasa a To'Latino lo que el negocio no respondió a tiempo (help_requests.respond_by, 0598; barato: índice parcial de las abiertas). */
export async function escalarVencidas() {
  // 22 dic (S4) · Desde que se pidió o se amplió. «No me atendieron» con la cita sin empezar no escala: al vencer se cancela y se devuelve (lib/citas-no-atendida.ts).
  const vencida = `status = 'open' and ${AYUDA_VENCIDA("")}
        and reason <> 'sifui' -- S-104 · al vencer, vale lo que dijo la persona (lib/cita-no-llego › barrerSiFui)
        and not (reason = 'noatendio' and exists (select 1 from operations o where o.id = help_requests.operation_id and ${NADIE_ATENDIO}))`;
  // Lo que se pidió en el mismo momento en que cambiaba el dueño, o que alguien tenía tomado entonces: pasa al equipo en la vuelta siguiente, sin esperar a que venza.
  const D = (await qAcceso<{ biz: string }>({ sistema: "ayuda" }, `select distinct h.business_id as biz from help_requests h join business_owner_changes k on k.business_id = h.business_id and k.at > now() - interval '30 days' where h.status = 'open' and ${AYUDA_DE_HOY()} is not true limit 20`)).rows;
  for (const x of D) await tx((c) => pasarLoDeAntes(c, x.biz));
  const hay = await db().query(`select 1 from help_requests where ${vencida} limit 1`);
  if (!hay.rowCount) return;
  await tx(async (c) => {
    const L = (await c.query<{ id: string; business_id: string; city_id: string }>(
      `update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system', updated_at = now()
        where ${vencida} returning id::text, business_id, city_id`)).rows;
    for (const h of L) await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'normal' on conflict do nothing`, [h.id, h.business_id, h.city_id]);
  });
}

/* ── La persona ── */
export async function ayudaDePedido(userId: string, numero: string) {
  await escalarVencidas();
  const r = (await db().query<{ tz: string; tzYo: string; negocio: string; puede: boolean; hecho: boolean; delivery: boolean; encargo: boolean; nollego: boolean; noent: boolean; nolisto: boolean; norec: boolean; lineas: ItemAyuda[] }>(
    `select (select timezone from cities where id = o.city_id) as tz, zona_persona(o.user_id) as "tzYo", o.business_id as negocio, (o.status = 'done' or o.stage in ('delivered', 'picked_up')) and coalesce(o.done_at, o.updated_at) > now() - interval '7 days' as puede,
            (o.status = 'done' or o.stage in ('delivered', 'picked_up')) as hecho, o.mode = 'delivery' as delivery,
            exists (select 1 from operation_encargos ee where ee.operation_id = o.id and ee.clase = 'encargo') as encargo, ${NO_LLEGO} as nollego, ${NO_ENTREGADO} as noent, ${NO_ESTABA_LISTO_SQL} as nolisto, ${NO_RECOGIDO_SQL} as norec,
            coalesce((select jsonb_agg(jsonb_build_object('n', coalesce(linea_nombre(l.item_id, l.name, l.operation_id)->>'es', ''), 'q', l.qty) order by l.id) from operation_lines l where l.operation_id = o.id), '[]') as lineas
       from operations o where o.number = $1 and o.user_id = $2 and o.kind = 'order'`, [numero, userId])).rows[0];
  if (!r) return null;
  const a = (await db().query<Ayuda>(`select ${COLS}, ${FOTO()} as foto from help_requests h join operations o on o.id = h.operation_id where o.number = $1 and h.user_id = $2`, [numero, userId])).rows[0] ?? null;
  // 9n-5 · Las horas que tiene el negocio para responder, para decirlas antes de pedir: con el local cerrado son más que las de Configuración (plazo_ayuda).
  // P-2b · soloNoLlego: todavía no consta entregado, así que el único motivo es «No me llegó». repone: ¿se puede pedir que lo repongan? (en un encargo, no; tampoco lo que no
  // consta entregado: al cerrarlo su dinero vuelve, y reponerlo además sería pagarlo dos veces).
  // noEntregado: el negocio lo cerró sin entregarlo: no le llegó, el pago u otra cosa.
  const abierta = !r.puede && !r.noent && !r.norec; // S-89 · solo los motivos de uno que sigue abierto
  return { puede: (r.puede || r.nollego || r.noent || r.nolisto) && !a, soloNoListo: abierta && r.nolisto, tambienNoLlego: abierta && r.nollego, noRecogido: r.norec, noEntregado: r.noent, soloNoLlego: r.nollego && abierta && !r.nolisto, repone: r.delivery && !r.encargo && r.hecho, conFoto: r.encargo, hecho: r.hecho, delivery: r.delivery, lineas: r.lineas, a: a ? ({ ...a, tz: r.tz, tzYo: r.tzYo } as AyudaConZonas) : a, plazoH: a ? a.plazoH : await horasAyudaAhora(r.negocio) };
}
export type AyudaIn = { reason: string; items?: ItemAyuda[]; wants?: string; body?: string; foto?: string | null; platos?: unknown /* 1513 · Comida, plato por plato: lib/ayuda-platos.ts */ };
const POR_PLATO = new Set(["falta", "equivocado", "frio", "danado"]);
export async function pedirAyuda(userId: string, numero: string, p: AyudaIn): Promise<ResA> {
  if (p?.platos !== undefined) return (await import("./ayuda-platos")).pedirPorPlatos(userId, numero, p);
  if (!/^\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  const reason = String(p?.reason ?? "");
  if (!(MOTIVOS as string[]).includes(reason)) return no("Elige qué pasó.", "Choose what happened.");
  const txt = tapar(String(p?.body ?? "").trim().slice(0, 300)).texto.slice(0, 300) || null;
  const wants = ["reponer", "devolver", "avisar"].includes(String(p?.wants)) ? String(p.wants) : "avisar";
  if (reason === "otro" && !txt) return no("Cuéntale al negocio qué pasó.", "Tell the business what happened.");
  const foto = p?.foto ? String(p.foto).toLowerCase() : null, sinFoto = () => no("Sube la foto otra vez.", "Upload the photo again.");
  if (foto && !UUID.test(foto)) return sinFoto();
  return tx(async (c) => {
    const o = (await c.query<{ id: string; business_id: string; city_id: string; ok: boolean; encargo: boolean; nollego: boolean; noent: boolean; nolisto: boolean; norec: boolean }>(
      `select o.id::text, o.business_id, o.city_id, exists (select 1 from operation_encargos ee where ee.operation_id = o.id and ee.clase = 'encargo') as encargo, ${NO_LLEGO} as nollego, ${NO_ENTREGADO} as noent, ${NO_ESTABA_LISTO_SQL} as nolisto, ${NO_RECOGIDO_SQL} as norec, (o.status = 'done' or o.stage in ('delivered', 'picked_up')) and coalesce(o.done_at, o.updated_at) > now() - interval '7 days' as ok
         from operations o where o.number = $1 and o.user_id = $2 and o.kind = 'order' for update`, [numero, userId])).rows[0];
    if (!o) return no("Ese pedido no existe.", "That order does not exist.");
    if (o.noent && !MOTIVOS_NO_ENTREGADO.includes(reason)) return o.encargo ? no("Este encargo no se entregó: elige «No me llegó», el pago u otro problema.", "This special order was not delivered: choose “It never arrived”, the payment or another issue.")
      : no("Este pedido no se entregó: elige «No me llegó», el pago u otro problema.", "This order was not delivered: choose “It never arrived”, the payment or another issue.");
    // S-89 · «No estaba listo»: mientras sigue abierto (y ya pasó su hora) o si se cerró como que nadie lo recogió.
    if (reason === "nolisto" && !o.nolisto) return no("«No estaba listo» se dice cuando ya pasó la hora de tu pedido y no te lo dieron.", "“It was not ready” is for when your order's time has passed and you did not get it.");
    if (o.norec && !MOTIVOS_NO_RECOGIDO.includes(reason)) return no("Este pedido se cerró sin recoger: elige «No estaba listo», el pago u otro problema.", "This order was closed without pickup: choose “It was not ready”, the payment or another issue.");
    if (!o.ok && !o.noent && !o.norec && !(o.nolisto && reason === "nolisto") && !(o.nollego && reason === "nollego")) return o.nollego && !o.encargo ? no("Este pedido todavía no consta como entregado: por ahora solo puedes decir «No me llegó».", "This order is not marked as delivered yet: for now you can only say “It never arrived”.") : o.nollego ? no("Este encargo todavía no consta como entregado: por ahora solo puedes decir «No me llegó».", "This special order is not marked as delivered yet: for now you can only say “It did not arrive”.") : no("La ayuda con un pedido se pide hasta 7 días después de recibirlo.", "Order help can be asked up to 7 days after you got it.");
    // Los platos: solo los del pedido y hasta la cantidad que se pidió.
    const L = (await c.query<{ n: string; q: number }>(`select coalesce(linea_nombre(item_id, name, operation_id)->>'es', '') as n, qty as q from operation_lines where operation_id = $1::bigint`, [o.id])).rows;
    const items = (Array.isArray(p?.items) ? p.items : []).map((x) => { const l = L.find((y) => y.n === String(x?.n ?? "")); return l ? { n: l.n, q: Math.max(1, Math.min(l.q, Math.round(Number(x?.q) || 1))) } : null; }).filter((x): x is ItemAyuda => !!x);
    if (POR_PLATO.has(reason) && !items.length) return no("Elige qué platos.", "Choose which dishes.");
    if (wants === "reponer" && o.encargo) return no("Un encargo se hace para una fecha: pide que te devuelvan el dinero o acuérdalo con el negocio.", "A special order is made for a date: ask for your money back or settle it with the business.");
    if (wants === "reponer" && !o.ok) return no("Este pedido no consta como entregado: pide que te devuelvan el dinero.", "This order is not marked as delivered: ask for your money back.");
    if (wants === "reponer" && !POR_PLATO.has(reason) && reason !== "nollego") return no("Eso no se puede reponer.", "That cannot be replaced.");
    // P-2b · La foto: solo en un encargo que llegó mal; de quien la pide, privada, ya revisada y sin usar en otra cosa. Con candado: no puede ir a dos ayudas a la vez.
    if (foto) {
      if (!o.encargo || !CON_FOTO.includes(reason)) return no("Aquí no se agrega una foto.", "A photo can’t be added here.");
      const m = await c.query(
        `select 1 from media where id = $1::uuid and uploaded_by = $2::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url = '/api/medios/privada/' || id::text
            and not exists (select 1 from rentals r where r.damage_photo = media.id or r.said_photo = media.id) for update`, [foto, userId]);
      if (!m.rowCount) return sinFoto();
    }
    // 9t · el tope sale de Configuración (ayuda_tope_dia, 0182), leído en la misma consulta que cuenta.
    const { n, tope } = (await c.query<{ n: number; tope: number }>(`select count(*)::int as n, ${cfgSql("ayuda_tope_dia")} as tope from help_requests where user_id = $1 and created_at > now() - interval '1 day'`, [userId])).rows[0]!;
    if (n >= tope) return no("Abriste muchas solicitudes hoy. Prueba mañana.", "You opened many requests today. Try tomorrow.");
    const r = await c.query<{ id: string; number: string }>(
      `insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, items, wants, body) values ('H-' || nextval('help_request_number_seq'), $1, $2, $3, $4, $5, $7::jsonb, $8, $6)
       on conflict (operation_id) do nothing returning id::text, number`, [o.id, o.business_id, o.city_id, userId, reason, txt, JSON.stringify(items), wants]);
    if (!r.rows[0]) return no("Ya tienes una solicitud para este pedido.", "You already have a request for this order.");
    await pasarLoDeAntes(c, o.business_id, o.id);
    if (foto) {
      const m = await c.query(`update media set owner_kind = 'help', owner_id = $1, sort = 0 where id = $2::uuid and uploaded_by = $3::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null`, [r.rows[0].id, foto, userId]);
      if (!m.rowCount) throw new Error("ayuda: la foto ya no se puede usar");
    }
    return { ok: true as const, numero: r.rows[0].number };
  });
}
/* La persona pide que To'Latino revise (después de la respuesta del negocio). */
export async function pedirRevisionAyuda(userId: string, numero: string): Promise<ResA> {
  return tx(async (c) => {
    const h = (await c.query<{ id: string; business_id: string; city_id: string }>(
      `update help_requests h set status = 'escalated', escalated_at = now(), escalated_by = 'user', updated_at = now() from operations o
        where o.id = h.operation_id and o.number = $1 and h.user_id = $2 and h.status = 'answered' returning h.id::text, h.business_id, h.city_id`, [numero, userId])).rows[0];
    if (!h) return no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'normal' on conflict do nothing`, [h.id, h.business_id, h.city_id]);
    return { ok: true as const };
  });
}
/* 1514 · Lo mismo, con la solicitud ya tomada en la transacción de quien llama («¿Se resolvió?» «No»: lib/ayuda-momento.ts). */
export async function pasarAlEquipo(c: import("pg").PoolClient, hid: string): Promise<void> {
  const h = (await c.query<{ business_id: string; city_id: string }>(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'user', updated_at = now() where id = $1::bigint and status = 'answered' returning business_id, city_id`, [hid])).rows[0];
  if (!h) throw new Error("ayuda: la solicitud ya no está contestada");
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'normal' on conflict do nothing`, [hid, h.business_id, h.city_id]);
}

/* ── El negocio ── */
// S-73 · En la vista del equipo (solo lectura) lo que escribieron las dos partes no sale de aquí: se ve qué pasó, qué pide y en qué va. El texto se lee en Colas, con el caso.
const paraQuienMira = <T extends { body: string | null; reply: string | null; resolution: string | null }>(r: T): T => (soloLectura() ? { ...r, body: null, reply: null, resolution: null } : r);
export async function ayudasNegocio(negocio: string) {
  await escalarVencidas();
  return (await db().query<Ayuda & { num: string; quien: string }>(
    `select /* pantalla */ ${COLS}, o.number as num, coalesce(u.first_name, 'Cliente') as quien from help_requests h join operations o on o.id = h.operation_id join users u on u.id = h.user_id
      where h.business_id = $1 and h.status = 'open' and o.kind = 'order' and ${AYUDA_DE_HOY()} order by h.created_at limit 10`, [negocio])).rows.map(paraQuienMira);
}
export async function ayudaPanel(negocio: string, numero: string) {
  // P-2b · La foto, solo para el negocio (nunca para el equipo que mira su panel: la ve en Colas, con el caso) y con su plazo.
  return (await db().query<Ayuda>(`select ${COLS}, case when not $3::boolean and ${FOTO_AYUDA_NEGOCIO} then ${FOTO()} end as foto from help_requests h join operations o on o.id = h.operation_id where o.number = $1 and h.business_id = $2 and ${AYUDA_DE_HOY()}`, [numero, negocio, soloLectura()])).rows.map(paraQuienMira)[0] ?? null;
}
export async function responderAyuda(negocio: string, numero: string, texto: string, actorId: string, alGuardar?: AlGuardar): Promise<ResA> {
  const t = String(texto ?? "").trim();
  if (t.length < 5) return no("Escribe tu respuesta.", "Write your reply.");
  if (t.length > 500) return no("Máximo 500 letras.", "Up to 500 characters.");
  return txAuditada(alGuardar, async (c): Promise<ResA> => {
    const r = await c.query(
      `update help_requests h set status = 'answered', reply = $3, reply_at = now(), reply_by = $4, updated_at = now() from operations o
        where o.id = h.operation_id and o.number = $1 and h.business_id = $2 and h.status = 'open' and ${AYUDA_DE_HOY()}`, [numero, negocio, t, actorId]);
    return r.rowCount ? { ok: true } : no("Esta solicitud ya cambió (pasó a To'Latino o ya respondiste).", "This request already changed (it went to To'Latino or you already replied).");
  });
}

/* ── 9n-4 · Reponer sin costo (LAUNCH L339): la solicitud que pide «Que me lo repongan» se contesta con un pedido NUEVO de $0 (pay_mode 'none')
   con los platos de la solicitud (o todo el pedido si no le llegó), del mismo negocio, a la misma dirección o para recoger, que sigue el flujo de
   siempre: entra aceptado a la cocina del negocio y, si es delivery, al Repartidor (su código, la oferta, la prueba). Una reposición por
   solicitud (help_requests.replacement_op_id es único); no cuenta para el tope de Free; el precio de cada plato queda en $0 (nada se cobra ni
   se devuelve: la devolución a la tarjeta es otro camino, «Devolver dinero» o «Resolver y devolver»). Lo hace el negocio (al responder, permiso
   «Hoy y pedidos») o el equipo de To'Latino (Colas, al resolver). Corre dentro de la transacción de quien llama. ── */
type NoA = { ok: false; msg: Bi };
/* 5 dic (9w-12d; revisión de Opus a 9w-9c) · Un «no» DESPUÉS de escribir (el pedido de $0, sus renglones y eventos) se LANZA: la transacción de quien llama
   se deshace entera (con return, txAuditada confirmaba un pedido de $0 con la solicitud sin tocar). Quien llama lo vuelve a «no» (reponerPedido, reponerSop).
   Guardián sinRetornoTrasEscribir (también en los ayudantes que reciben `c`). */
export class NoReponerTarde extends Error {
  constructor(readonly msg: Bi) { super(msg.es); this.name = "NoReponerTarde"; }
}
export async function reponerEn(c: import("pg").PoolClient, x: { numero: string; negocio: string | null; texto: string; actorId: string; por: "business" | "admin" }): Promise<{ ok: true; nuevo: string; hid: string; biz: string; city: string } | NoA> {
  const t = String(x.texto ?? "").trim();
  if (t.length < 5) return no("Escribe tu respuesta.", "Write your reply.") as NoA;
  if (t.length > 500) return no("Máximo 500 letras.", "Up to 500 characters.") as NoA;
  const h = (await c.query<{ hid: string; status: string; reason: string; items: ItemAyuda[]; rep: string | null; op: string; enc: boolean; sinEntregar: boolean; biz: string; city: string; uid: string; mode: string; det: Record<string, unknown>; prep: number; test: boolean }>(
    `select h.id::text as hid, h.status, h.reason, h.items, h.replacement_op_id::text as rep, o.id::text as op, exists (select 1 from operation_encargos ee where ee.operation_id = o.id and ee.clase = 'encargo') as enc, /* F-1 · un pedido para otro día, ya entregado, es un pedido normal */
            o.status = 'cancelled' or o.status = 'confirmed' and coalesce(o.stage, '') not in ('delivered', 'picked_up') as "sinEntregar", o.business_id as biz, o.city_id as city, o.user_id::text as uid,
            coalesce(o.mode, 'pickup') as mode, o.details as det, coalesce(d.prep_min, 20) as prep, o.is_test as test
       from help_requests h join operations o on o.id = h.operation_id left join delivery_settings d on d.business_id = o.business_id
      where o.number = $1 and o.kind = 'order' and ($2::text is null or h.business_id = $2 and ${AYUDA_DE_HOY()}) for update of h`, [x.numero, x.negocio])).rows[0];
  if (!h) return no("Esa solicitud no existe.", "That request does not exist.") as NoA;
  // P-2b · Reponer crea un pedido para HOY: un encargo no se repone así. Se devuelve el dinero o se acuerda otra fecha con un encargo nuevo.
  if (h.enc) return no("Un encargo no se repone para hoy: devuelve el dinero o acuerda con el cliente.", "A special order is not replaced for today: refund the money or settle it with the client.") as NoA;
  // A-1 · Ni uno que sigue en camino o se cerró sin entregarse: al cerrarlo su dinero vuelve; reponerlo además sería pagarlo dos veces.
  if (h.sinEntregar) return no("Este pedido no consta como entregado y no se repone. Si sigue en camino y no llegó, ciérralo con «No pudimos llevarlo»: el cliente recupera su dinero.", "This order is not marked as delivered and is not replaced. If it is still on its way and did not arrive, close it with “We could not deliver it”: the customer gets their money back.") as NoA;
  if (h.rep) return no("Este pedido ya se repuso.", "This order was already replaced.") as NoA;
  if (x.por === "business" ? h.status !== "open" : !["open", "answered", "escalated"].includes(h.status)) return no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.") as NoA;
  if (!POR_PLATO.has(h.reason) && h.reason !== "nollego") return no("Eso no se repone: contesta con un mensaje.", "That is not replaced: reply with a message.") as NoA;
  // Los platos: los de la solicitud (hasta lo que se pidió) o, si no le llegó, todo el pedido. El precio, $0.
  const L = (await c.query<{ id: string; item: string | null; name: Bi; qty: number; options: unknown; nota: string | null; lb: number | null }>(
    `select id::text, item_id::text as item, name, qty, options, instructions as nota, lb::float as lb from operation_lines where operation_id = $1::bigint order by operation_lines.id`, [h.op])).rows;
  const sel = h.reason === "nollego" || !h.items?.length ? L.map((l) => ({ l, q: l.qty }))
    : h.items.map((i) => { const l = L.find((y) => (i.l ? y.id === i.l : (y.name?.es ?? "") === i.n)); return l ? { l, q: Math.max(1, Math.min(l.qty, Math.round(Number(i.q) || 1))) } : null; }).filter((z): z is { l: (typeof L)[number]; q: number } => !!z);
  if (!sel.length) return no("No encontramos esos platos en el pedido.", "We could not find those dishes in the order.") as NoA;
  const num = (await c.query<{ n: string }>(`select nextval('operations_order_seq')::text as n`)).rows[0]!.n;
  const delivery = h.mode === "delivery" && !!h.det?.to;
  const det = delivery ? { to: h.det.to, drop: h.det.drop ?? null, repone: x.numero } : { pickupNote: h.det?.pickupNote ?? null, repone: x.numero };
  const nuevo = (await c.query<{ id: string }>(
    `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, ready_at, customer_note, subtotal_cents, tax_cents, total_cents, pay_mode, respond_by,
                             confirmed_at, answered_at, free_quota_month, client_key, is_test, details, delivery_cents, tip_cents)
     values ($1, 'order', $2, $3, $4::uuid, 'confirmed', 'accepted', $5, now() + make_interval(mins => $6::int), $7, 0, 0, 0, 'none', now(), now(), now(), null, gen_random_uuid(), $8, $9::jsonb, 0, 0)
     returning id::text`,
    [num, h.city, h.biz, h.uid, delivery ? "delivery" : "pickup", h.prep, `Reposición sin costo del pedido #${x.numero}`, h.test, JSON.stringify(det)])
    .catch((e: unknown) => { const m = textoParteFuera(e, "negocio"); throw m ? new NoReponerTarde(m) : e; })).rows[0]!.id; // Decisión DE
  for (const z of sel) await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, instructions, lb) values ($1::bigint, $2, $3::jsonb, $4, 0, 0, 0, $5::jsonb, $6, $7::numeric)`,
    [nuevo, z.l.item, JSON.stringify(z.l.name), z.q, JSON.stringify(z.l.options ?? []), z.l.nota, z.l.lb]);
  const ev = (op: string, kind: string, note: Bi) => c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, x.por === "admin" ? "admin" : "member", x.actorId, JSON.stringify(note)]);
  await ev(nuevo, "accepted", { es: `Reposición sin costo del pedido #${x.numero}`, en: `Free replacement of order #${x.numero}` });
  await ev(h.op, "replaced", { es: `Se repone sin costo: pedido #${num}`, en: `Replaced at no cost: order #${num}` });
  const u = await c.query(x.por === "business"
    ? `update help_requests set status = 'answered', reply = $2, reply_at = now(), reply_by = $3, replacement_op_id = $4::bigint, updated_at = now() where id = $1::bigint and status = 'open' and replacement_op_id is null`
    : `update help_requests set replacement_op_id = $4::bigint, updated_at = now() where id = $1::bigint and replacement_op_id is null and $2::text is not null and $3::uuid is not null`, [h.hid, t, x.actorId, nuevo]);
  if (!u.rowCount) throw new NoReponerTarde({ es: "Esta solicitud ya cambió. Actualiza la pantalla.", en: "This request already changed. Refresh the screen." });
  return { ok: true, nuevo: num, hid: h.hid, biz: h.biz, city: h.city };
}
/* El negocio responde «Te lo reponemos» (Panel › el pedido › Ayuda). */
export async function reponerPedido(negocio: string, numero: string, texto: string, actorId: string, alGuardar?: AlGuardar<{ nuevo: string }>): Promise<ResA & { nuevo?: string }> {
  if (!/^\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  return txAuditada(alGuardar, async (c) => { const r = await reponerEn(c, { numero, negocio, texto, actorId, por: "business" }); return r.ok ? { ok: true as const, numero, nuevo: r.nuevo } : r; })
    .catch((e: unknown) => { if (e instanceof NoReponerTarde) return { ok: false as const, msg: e.msg }; throw e; });
}
/* El aviso al cliente con el enlace al pedido nuevo. */
export async function avisarRepuesto(numeroNuevo: string) {
  const o = (await db().query<{ uid: string; negocio: string; de: string | null }>(
    `select o.user_id::text as uid, b.name as negocio, o.details->>'repone' as de from operations o join businesses b on b.id = o.business_id where o.number = $1 and o.kind = 'order'`, [numeroNuevo])).rows[0];
  if (!o) return;
  await (await import("./avisos")).avisar(o.uid, "pedido_repuesto", { negocio: o.negocio, num: numeroNuevo, de: o.de ?? "" }, { href: `/pedido/${numeroNuevo}`, ref: ["order", numeroNuevo] });
}

/* Avisos de la ayuda: al cliente cuando responden o se resuelve; al negocio cuando se abre. */
export async function avisarAyuda(numeroPedido: string, tpl: "help_reply" | "help_done" | "biz_help") {
  const { avisar, avisarNegocio } = await import("./avisos");
  const h = (await db().query<{ uid: string; hnum: string; negocio: string; biz: string; cliente: string | null; ph: number; deHoy: boolean; abierta: boolean }>(
    `select ${AYUDA_DE_HOY()} as "deHoy", ${AYUDA_HORAS("h.")} as ph, h.user_id::text as uid, h.number as hnum, b.name as negocio, b.id as biz, u.first_name as cliente, h.status = 'open' as abierta from help_requests h join operations o on o.id = h.operation_id join businesses b on b.id = h.business_id join users u on u.id = h.user_id where o.number = $1`, [numeroPedido])).rows[0];
  if (!h) return;
  // 9n-5 · {horas}/{hours}: el plazo que tiene de verdad (respond_by), para la plantilla que lo diga con el valor.
  if (tpl === "biz_help" && !h.deHoy) return; // la atiende el equipo
  if (tpl === "biz_help" && (!h.abierta || (await (await import("./ayuda-momento")).salioAlMomento(h.hnum)))) return; // 1514 · salió al momento, o volvió y el negocio ya tiene su aviso
  if (tpl === "biz_help") await avisarNegocio(h.biz, "biz_help", { cliente: h.cliente ?? { es: "Un cliente", en: "A customer" }, num: numeroPedido, horas: { es: horasTxt(h.ph, true), en: horasTxt(h.ph, false) }, hours: horasTxt(h.ph, false) }, { href: `/panel/${h.biz}/hoy?det=ped:${numeroPedido}`, ref: ["help", h.hnum] });
  else await avisar(h.uid, tpl, { negocio: h.negocio, num: h.hnum }, { href: `/pedido/${numeroPedido}`, ref: ["help", h.hnum] });
}
