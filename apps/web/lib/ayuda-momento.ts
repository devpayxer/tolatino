import "server-only";
import type { PoolClient } from "pg";
import { accesoPuesto, ponerAcceso, qAcceso, txAcceso, volverAcceso } from "./acceso-db";
import { soloCobros } from "./aviso-dinero";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { auditar, type Staff } from "./admin";
import { anotarDevolucionPago, costoParaElNegocio, ejecutarDevolucionPago } from "./cobros";
import { cfgSql } from "./config";
import { usd } from "./dinero-comun";
import { horasTxt } from "./plazo-txt";
import { esSuPersona } from "./su-persona";

/* 1 ene 2027 · Comida, devolver al momento (docs/diseno/plan/comida-ayuda-motor.md, B1 a B10 y F1; 1514) · Al pedir la ayuda por platos, el servidor decide en la misma transacción: o devuelve solo
   lo pagado por esos platos, o la contesta el negocio. La persona recibe la misma respuesta sea cual sea la causa; la causa queda en instant_refunds.why y solo la lee el equipo.
   La paga el negocio con la devolución de siempre (cobros.ts), con la llave aym-<solicitud>-p<cobro>. Lo que pase después con ella lo sigue la base (refunds_al_momento).
   Guardián devolverAlMomento. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const SISTEMA = { sistema: "ayuda-momento" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const LLAVE_MOMENTO = /^aym-(\d{1,18})-p\d{1,18}$/;

/* El candado de la tarjeta, después del de la persona y antes de los cobros: dos cuentas con la misma tarjeta no pasan a la vez. */
export async function candadoTarjeta(c: PoolClient, userId: string, numero: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtext('tarjeta:' || z.h)) from (select distinct p.card_fingerprint as h from payments p join operations o on o.id = p.operation_id
     where o.number = $1 and o.user_id = $2::uuid and p.kind = 'full' and p.card_fingerprint is not null order by 1) z`, [numero, userId]);
}

/* Por qué no sale al momento (la primera que toque), o null si sale. Todo con los cobros y el pedido ya tomados. */
const CAUSA = `select case
    when b.id is not null then 'bloqueo'
    when u.id is null or cuenta_estado(u.status, u.status_until) <> 'active' then 'cuenta'
    when es_su_negocio(h.user_id, array[h.business_id]) or exists (select 1 from business_members m where m.business_id = h.business_id and m.status <> 'removed' and cuenta_que_queda(m.user_id) = cuenta_que_queda(h.user_id)) then 'su_negocio'
    when operacion_de_dueno_anterior(h.business_id, h.operation_id) then 'dueno_anterior'
    when exists (select 1 from operation_lines l where l.operation_id = h.operation_id and l.alcohol_class is not null) then 'alcohol'
    when exists (select 1 from drive_deliveries d where d.operation_id = h.operation_id and not exists (select 1 from drive_closures z where z.delivery_id = d.id)) then 'entrega_abierta'
    when p.refunded_cents > 0 or exists (select 1 from refunds r join payments y on y.id = r.payment_id where y.operation_id = h.operation_id and r.status <> 'failed') then 'otra_devolucion'
    when p.id is null or p.status <> 'captured' or p.otros > 1 then 'cobro'
    when p.card_fingerprint is null then 'sin_huella'
    when cobro_en_disputa(p.id) or cobro_en_duda(p.id) is not null or cobro_al_banco(p.id) > 0 then 'disputa'
    when i.n = 0 or i.sin_monto > 0 then 'sin_monto'
    when i.sin_foto > 0 then 'sin_foto'
    when i.mala_foto > 0 then 'foto'
    when i.total <= 0 or i.total > ${cfgSql("ayuda_momento_cents")} or i.total > cobro_queda(p.id) then 'monto'
    when (select count(*) from instant_refunds x where x.state in ('pending', 'done', 'fuera') and x.created_at > now() - make_interval(days => ${cfgSql("ayuda_momento_dias")})
           and (cuenta_que_queda(x.user_id) = cuenta_que_queda(h.user_id) or x.card_fingerprint = p.card_fingerprint)) >= ${cfgSql("ayuda_momento_veces")} then 'veces'
  end as why, p.id::text as pago, p.card_fingerprint as huella, i.total, ${cfgSql("ayuda_reclamo_dias")} as dias
  from help_requests h join operations o on o.id = h.operation_id left join users u on u.id = h.user_id
  left join lateral (select y.*, count(*) over () as otros from payments y where y.operation_id = h.operation_id and y.kind = 'full' and y.status not in ('failed', 'released') order by y.id desc limit 1) p on true
  left join lateral (select z.id from instant_blocks z where z.lifted_at is null and (cuenta_que_queda(z.user_id) = cuenta_que_queda(h.user_id)
      or z.cards && array(select m.card_fingerprint from payment_methods m where m.card_fingerprint is not null and m.user_id::text = any (sus_cuentas(h.user_id)) union select p.card_fingerprint where p.card_fingerprint is not null)) limit 1) b on true
  cross join lateral (select count(*)::int as n, coalesce(sum(t.amount_cents), 0)::int as total, count(*) filter (where t.amount_cents is null)::int as sin_monto, count(*) filter (where t.photo_id is null)::int as sin_foto,
      count(*) filter (where f.id is not null and (f.sha256 is null or f.created_at < o.sent_at or retencion_viva(f.id)
        or exists (select 1 from media g where g.sha256 = f.sha256 and g.id <> f.id and (g.owner_kind <> 'user' or g.uploaded_by is distinct from f.uploaded_by or foto_de_salud(g.id)))))::int as mala_foto
      from help_request_items t left join media f on f.id = t.photo_id where t.help_id = h.id) i
 where h.id = $1::bigint`;

/* En la transacción que abre la ayuda. Devuelve la devolución anotada (se manda después del commit) o null: la contesta el negocio. */
export async function decidirAlMomento(c: PoolClient, help: string): Promise<string | null> {
  const antes = await accesoPuesto(c);
  await ponerAcceso(c, { sistema: "ayuda-momento" });
  try {
    if (!(await c.query(`select 1 from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint and flag_en_ciudad('comida.devolver_al_momento', o.city_id)`, [help])).rowCount) return null;
    const d = (await c.query<{ why: string | null; pago: string | null; huella: string | null; total: number; dias: number }>(CAUSA, [help])).rows[0]!;
    let why = d.why, id: string | null = null;
    if (!why) {
      const a = await anotarDevolucionPago(c, { paymentId: d.pago!, centavos: d.total, por: "policy", actorId: null, motivo: "Ayuda con el pedido: devolución al momento", idem: `aym-${help}-p${d.pago}` });
      if (a.ok && a.estado === "pending") id = a.id; else why = "cobro";
    }
    await c.query(
      `insert into instant_refunds (help_id, operation_id, payment_id, refund_id, business_id, user_id, city_id, card_fingerprint, amount_cents, state, why, claim_days)
       select h.id, h.operation_id, $2::bigint, $3::bigint, h.business_id, h.user_id, h.city_id, $4, $5::int, case when $3::bigint is null then 'no' else 'pending' end, $6, case when $3::bigint is not null then $7::int end from help_requests h where h.id = $1::bigint`,
      [help, d.pago, id, d.huella, d.total, why, d.dias]);
    if (!id) return null;
    // La contesta el sistema aquí mismo: abierta, el plazo la pasaría al equipo.
    const t = `Te devolvemos ${usd(d.total)} a tu tarjeta.`;
    if (!(await c.query(`update help_requests set status = 'answered', reply = $2, reply_at = now(), reply_by = null, updated_at = now() where id = $1::bigint and status = 'open'`, [help, t])).rowCount) throw new Error("al momento: la solicitud ya cambió");
    return id;
  } finally {
    await volverAcceso(c, antes).catch(() => undefined); // si la transacción ya se cayó, no hay nada que devolver
  }
}

/* Después del commit. true: se hizo o va en camino (el barrido la termina con la misma llave). false: el banco dijo que no y la contesta el negocio. */
export async function mandarAlMomento(id: string): Promise<boolean> {
  const r = await ejecutarDevolucionPago(id, { nadieMira: true }).catch((e) => { console.error(`[al momento] devolución ${id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return { ok: false as const, enCamino: true }; });
  return r.ok || !!("enCamino" in r && r.enCamino);
}

/* Lo que se avisa cuando la devolución cambió (cobros.ts la cierra o la da por fallida, aunque sea días después). */
export async function avisarAlMomento(devolucion: string): Promise<void> {
  const x = await txAcceso(SISTEMA, async (c) => {
    const z = (await c.query<{ st: string; n: number; num: string; hnum: string; biz: string; cliente: string | null; hasta: string | null; hastaEn: string | null; open: boolean; deHoy: boolean; h: number; vence: string }>(
      `select i.state as st, i.amount_cents as n, o.number as num, h.number as hnum, h.business_id as biz, u.first_name as cliente, h.status = 'open' as open, ${AYUDA_DE_HOY()} as "deHoy",
              to_char(i.claim_until at time zone ci.timezone, 'DD/MM/YYYY') as hasta, to_char(i.claim_until at time zone ci.timezone, 'MM/DD/YYYY') as "hastaEn",
              greatest(1, ceil(extract(epoch from h.respond_by - now()) / 3600))::int as h, extract(epoch from h.respond_by)::bigint::text as vence
         from instant_refunds i join help_requests h on h.id = i.help_id join operations o on o.id = h.operation_id join cities ci on ci.id = i.city_id left join users u on u.id = h.user_id where i.refund_id = $1::bigint`, [devolucion])).rows[0];
    return z ? { ...z, costo: z.st === "done" ? await costoParaElNegocio(c, devolucion) : 0 } : null;
  });
  if (x?.st === "failed") await (await import("./ayuda-reclamo")).reclamoDeFallida(devolucion);
  if (!x || !x.deHoy) return; // la de un dueño anterior la lleva el equipo
  const { avisarNegocio } = await import("./avisos"), cliente = x.cliente ?? { es: "Un cliente", en: "A customer" }, o = { href: `/panel/${x.biz}/hoy?det=ped:${x.num}`, ref: ["help", x.hnum] as [string, string] };
  if (x.st === "done") await avisarNegocio(x.biz, "biz_ayuda_momento", { cliente, num: x.num, monto: soloCobros(usd(x.n), { es: "una devolución", en: "a refund" }),
    dinero: soloCobros({ es: ` Te costó ${usd(x.costo)}. Puedes reclamar hasta el ${x.hasta}.`, en: ` It cost you ${usd(x.costo)}. You can dispute it until ${x.hastaEn}.` }) }, { ...o, unaVez: `aym:${devolucion}:si` });
  else if (x.st === "failed" && x.open) await avisarNegocio(x.biz, "biz_ayuda_vuelve", { cliente, num: x.num, horas: { es: horasTxt(x.h, true), en: horasTxt(x.h, false) } }, { ...o, unaVez: `aym:${devolucion}:no` });
}

/* ¿La que no salió volvió a alguien que la va a mirar sabiendo que no salió? Si la persona ya la había pasado al equipo, no: lo dice la alerta de dinero. */
export const volvioAlNegocio = async (devolucion: string): Promise<boolean> => !!(await qAcceso(SISTEMA, `select 1 from instant_refunds i join help_requests h on h.id = i.help_id where i.refund_id = $1::bigint and h.status = 'open'`, [devolucion])).rowCount;

/* Lo que ve la persona: nada si la contesta el negocio; si no, cuánto y en qué va. */
export type AlMomento = { monto: number; e: "camino" | "hecha" };
export async function alMomentoDelCliente(userId: string, numero: string): Promise<AlMomento | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  const r = (await qAcceso<{ n: number; st: string }>(SISTEMA, `select i.amount_cents as n, i.state as st from instant_refunds i join operations o on o.id = i.operation_id where o.number = $1 and o.user_id = $2::uuid and i.state in ('pending', 'done', 'fuera')`, [numero, userId])).rows[0];
  return r ? { monto: r.n, e: r.st === "pending" ? "camino" : "hecha" } : null;
}
/* Lo que ve el negocio (quien lleva Cobros): cuánto salió, cuánto le costó y hasta cuándo puede reclamar. Sin la causa, la huella ni el límite. */
export async function alMomentoDelNegocio(negocio: string, numero: string): Promise<{ monto: number; e: "camino" | "hecha" | "no_salio"; costo: number | null; hasta: string | null } | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  return txAcceso(SISTEMA, async (c) => {
    const r = (await c.query<{ n: number; st: string; dev: string; hasta: string | null }>(
      `select i.amount_cents as n, i.state as st, i.refund_id::text as dev, to_char(i.claim_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta
         from instant_refunds i join help_requests h on h.id = i.help_id join operations o on o.id = h.operation_id where o.number = $1 and h.business_id = $2 and i.state <> 'no' and ${AYUDA_DE_HOY()}`, [numero, negocio])).rows[0];
    return r ? { monto: r.n, e: r.st === "pending" ? "camino" as const : r.st === "failed" ? "no_salio" as const : "hecha" as const, costo: r.st === "done" ? await costoParaElNegocio(c, r.dev) : null, hasta: r.hasta } : null;
  });
}

/* ¿Se intentó al momento? El negocio ya tiene, o tendrá, su propio aviso. */
export const salioAlMomento = async (solicitud: string): Promise<boolean> => !!(await qAcceso(SISTEMA, `select 1 from instant_refunds i join help_requests h on h.id = i.help_id where h.number = $1 and i.state <> 'no'`, [solicitud])).rowCount;

/* F1 · «¿Se resolvió?»: una vez, solo quien pidió. «No» la pasa al equipo por el camino de hoy (pedirRevisionAyuda). */
export async function seResolvio(userId: string, numero: string, si: boolean): Promise<{ ok: true } | No> {
  if (!/^\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  return txAcceso({ usuario: userId }, async (c) => {
    const h = (await c.query<{ id: string }>(
      `select h.id::text from help_requests h join operations o on o.id = h.operation_id
        where o.number = $1 and h.user_id = $2::uuid and o.kind = 'order' and h.solved is null and (h.status = 'answered' or ($3::boolean and h.status = 'resolved')) and exists (select 1 from help_request_items i where i.help_id = h.id) for update of h`,
      [numero, userId, si === true])).rows[0];
    if (!h) return no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");
    await c.query(`update help_requests set solved = $2::boolean, solved_at = now(), updated_at = now() where id = $1::bigint`, [h.id, si === true]);
    if (si !== true) await (await import("./ayuda")).pasarAlEquipo(c, h.id);
    return { ok: true as const };
  });
}

/* B5 · El equipo le quita a alguien la devolución al momento, o se la devuelve, con motivo y auditoría. Sigue teniendo la ayuda de siempre. Quien llama ya pasó puede(…). */
export async function quitarAlMomento(s: Staff, uid: string, motivo: string): Promise<{ ok: true } | No> {
  const t = String(motivo ?? "").trim();
  if (!UUID.test(uid)) return no("Esa persona no existe.", "That person does not exist.");
  if (t.length < 5 || t.length > 300) return no("Escribe el motivo.", "Write the reason.");
  return txAcceso({ equipo: s.id }, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [uid]);
    if (await esSuPersona(c, s.id, uid)) return no("No puedes decidir sobre tu propia cuenta.", "You cannot decide on your own account.");
    const b = (await c.query<{ city: string }>(
      `select u.home_city_id as city from users u where u.id = $1::uuid and u.merged_into is null and u.home_city_id is not null and (cardinality($2::text[]) = 0 or u.home_city_id = any ($2::text[]))
          and not exists (select 1 from instant_blocks z where z.lifted_at is null and z.user_id::text = any (sus_cuentas(u.id)))`, [uid, s.cities])).rows[0];
    if (!b) return no("Ya la tenía quitada, o no es de tus ciudades.", "It was already removed, or it is not in your cities.");
    await c.query(
      `insert into instant_blocks (user_id, city_id, cards, reason, created_by)
       select u.id, u.home_city_id, array(select m.card_fingerprint from payment_methods m where m.user_id::text = any (sus_cuentas(u.id)) and m.card_fingerprint is not null union select i.card_fingerprint from instant_refunds i where i.user_id::text = any (sus_cuentas(u.id)) and i.card_fingerprint is not null union select y.card_fingerprint from payments y where y.user_id::text = any (sus_cuentas(u.id)) and y.card_fingerprint is not null), $2, $3::uuid
         from users u where u.id = $1::uuid`, [uid, t, s.id]);
    await auditar(c, { actor: s.id, action: "ayuda.al_momento.quitar", targetKind: "user", targetId: uid, city: b.city, after: { al_momento: "quitada" }, reason: t });
    return { ok: true as const };
  });
}
export async function devolverleAlMomento(s: Staff, uid: string, motivo: string): Promise<{ ok: true } | No> {
  const t = String(motivo ?? "").trim();
  if (!UUID.test(uid)) return no("Esa persona no existe.", "That person does not exist.");
  if (t.length < 5 || t.length > 300) return no("Escribe el motivo.", "Write the reason.");
  return txAcceso({ equipo: s.id }, async (c) => {
    if (await esSuPersona(c, s.id, uid)) return no("No puedes decidir sobre tu propia cuenta.", "You cannot decide on your own account.");
    const b = (await c.query<{ city: string }>(
      `select city_id as city from instant_blocks where lifted_at is null and user_id::text = any (sus_cuentas($1::uuid)) and (cardinality($2::text[]) = 0 or city_id = any ($2::text[])) for update`, [uid, s.cities])).rows[0];
    if (!b) return no("No la tenía quitada, o no es de tus ciudades.", "It was not removed, or it is not in your cities.");
    await c.query(`update instant_blocks set lifted_at = now(), lifted_by = $3::uuid, lifted_reason = $2 where lifted_at is null and user_id::text = any (sus_cuentas($1::uuid)) and (cardinality($4::text[]) = 0 or city_id = any ($4::text[]))`, [uid, t, s.id, s.cities]);
    await auditar(c, { actor: s.id, action: "ayuda.al_momento.devolver", targetKind: "user", targetId: uid, city: b.city, after: { al_momento: "puesta" }, reason: t });
    return { ok: true as const };
  });
}
