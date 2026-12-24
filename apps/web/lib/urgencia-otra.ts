import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { avisar, avisarNegocio } from "./avisos";
import { cerrarNoAtendida } from "./citas-no-atendida";
import type { Razon } from "./cita-razones";
import { alCancelar, deberDevolucion } from "./citas-salidas";
import { ev, type QueCliente, type ResC } from "./citas-flujo";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { avisarSuDinero, dicho, saldar } from "./devolucion-sola";
import { millasDeSolicitud, volverASalir } from "./solicitudes";
import { candadoEm, PROMETIDA_SQL } from "./urgencia-ronda";

/* 24 dic · Urgencias que se caen (Hogar y Auto, 0738). Comparado con Uber (si el conductor cancela, el sistema intenta con otro solo) y con AAA (avisa cuando va en camino): aquí, además, se
   pregunta a la hora prometida y se dan teléfonos si no queda nadie. La solicitud E-… es la misma: conserva sus fotos, su lugar y su destino, y no nace otra.
   · El negocio cancela → sale EN EL MOMENTO a los demás, sin él. Pasadas em_sola_h desde que la tomó no sale sola: queda «Mandarla otra vez».
   · No marcó «Llegué» a su hora prometida + em_nollego_min → se le pregunta a la persona, y «Buscar a otro» cancela con él y la manda a los demás. También si él dice que llegó y la persona
     dice que no hay nadie, mientras no haya estimado.
   · Marcó «Llegué» → se le avisa a la persona en el momento y se le recuerda una vez, em_nollego_min después de lo último entre «Llegué» y la hora prometida, mientras no haya estimado.
   · Marcó «No había nadie» y la persona sí estaba → «Buscar a otro» dentro de em_sola_h: la visita queda como la cerraron, se anota lo que dijo ella y la solicitud sale a los demás.
   · La persona cancela → nunca se vuelve a mandar.   · No queda a quién mandarla → «nobody» en el momento, y la pantalla da los teléfonos.
   cayoEm va DENTRO de la transacción que cancela la cita: solicitud y cita cambian juntas o no cambian. Quien la dejó ya no es de esa solicitud: con la cita cancelada tampoco ve la
   dirección, cómo entrar ni el destino (lib/lugar-auto.ts), ni el teléfono (lib/ve-telefono.ts). El orden de los candados está en lib/urgencia-ronda.ts. Guardián urgenciaSigueASuCita. */
type Bi = { es: string; en: string };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
/* Marcó «Llegué» y no ha mandado un estimado ni empezado. Y «No había nadie» todavía a tiempo de buscar a otro. Con «o» = operations. */
const DICE_SQL = `o.status = 'confirmed' and o.status_detail = 'in' and not exists (select 1 from estimates e where e.operation_id = o.id)`;
const RECIENTE_SQL = `coalesce(o.done_at > now() - make_interval(hours => ${cfgSql("em_sola_h")}), false)`;
export type PorQue = "cancelled" | "late" | "not_there" | "address" | "cliente";

/* La cita `opId` acaba de quedar cancelada en esta transacción (o quedó en «No había nadie» y la persona dice que sí estaba), con «cita:»+negocio y su fila tomados. null: no era de una urgencia, o su solicitud ya no va con ella (no se repite). */
export async function cayoEm(c: PoolClient, opId: string, por: PorQue): Promise<"sent" | "nobody" | "cancelled" | null> {
  const u = (await c.query<{ uid: string }>(`select r.user_id::text as uid from service_requests r join operations o on o.id = r.operation_id where r.operation_id = $1::bigint and r.mode = 'em' and (o.status = 'cancelled' or (o.status = 'done' and o.status_detail = 'noshow'))`, [opId])).rows[0];
  if (!u) return null;
  await candadoEm(c, u.uid);
  const s = (await c.query<{ id: string; biz: string; tiempo: boolean }>(
    `select r.id::text, r.accepted_business_id as biz, coalesce(r.accepted_at > now() - make_interval(hours => ${cfgSql("em_sola_h")}), false) as tiempo
       from service_requests r where r.operation_id = $1::bigint and r.mode = 'em' and r.status = 'taken' for update of r`, [opId])).rows[0];
  if (!s) return null;
  if (por === "cliente") {
    await c.query(`update request_targets set status = 'cancelled' where request_id = $1::bigint and status in ('sent', 'taken')`, [s.id]);
    await c.query(`update service_requests set status = 'cancelled', updated_at = now() where id = $1::bigint`, [s.id]);
    return "cancelled";
  }
  await c.query(`update request_targets set status = 'closed', fell_at = now(), fell_why = $3, fell_op = $4::bigint where request_id = $1::bigint and business_id = $2`, [s.id, s.biz, por, opId]);
  // Si lo tocó la persona, sale siempre; si canceló el negocio, sola solo dentro de em_sola_h.
  return volverASalir(c, s.id, u.uid, opId, por !== "cancelled" || s.tiempo);
}

/* ── Después de guardar ── Los avisos de esta salida. Se pueden pedir otra vez (barrido): cada uno lleva su llave por solicitud, salida y negocio, y no se repite. true: era una urgencia (quien
   llama no manda el aviso de una cita normal). `dinero`: lo que de verdad pasó con lo pagado; vacío si no hubo nada, que es lo normal: en una urgencia no se cobra al aceptar. */
export async function avisarCaida(cita: string, pago: Bi | "" = ""): Promise<boolean> {
  const s = (await db().query<{ rid: string; num: string; st: string; ronda: number; uid: string; svc: Bi; por: string; biz: string; negocio: string; cliente: string | null; ultima: boolean }>(
    `select r.id::text as rid, r.number as num, r.status as st, r.em_round as ronda, r.user_id::text as uid, r.form->'svc' as svc,
            t.fell_why as por, t.business_id as biz, b.name as negocio, nullif(u.first_name, '') as cliente, not exists (select 1 from request_targets z where z.request_id = r.id and z.fell_at > t.fell_at) as ultima
       from operations o join request_targets t on t.fell_op = o.id join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id join users u on u.id = r.user_id where o.kind = 'appointment' and o.number = $1`, [cita])).rows[0];
  if (!s) return false;
  let dinero = pago;
  if (!s.ultima) return true; // ya hubo otra salida después: esa lleva los suyos
  const una = (que: string) => `${que}:${s.num}:${s.ronda}`, ref: [string, string] = ["request", s.num];
  let bien = true;
  const y = (r: boolean | undefined) => { if (r === false) bien = false; };
  const solto = s.por === "cancelled" || s.por === "address"; // la dejó el negocio
  if (s.por === "address") dinero = { es: `${dinero ? dinero.es : ""} Dijo que la dirección está mal.`, en: `${dinero ? dinero.en : ""} They said the address is wrong.` };
  if (!solto) y(await avisarNegocio(s.biz, "biz_em_cx", { cliente: s.cliente ?? { es: "El cliente", en: "The customer" }, num: s.num }, { href: `/panel/${s.biz}/hoy?det=cita:${cita}`, ref: ["appointment", cita], unaVez: una("biz_em_cx") }));
  if (s.st === "sent") {
    const B = (await db().query<{ b: string }>(`select t.business_id as b from request_targets t join service_requests r on r.id = t.request_id where t.request_id = $1::bigint and t.status = 'sent' and t.notified_at >= r.reopened_at order by t.sort, t.id`, [s.rid])).rows.map((x) => x.b);
    const mi = await millasDeSolicitud(s.rid, B);
    for (const b of B) y(await avisarNegocio(b, "biz_em", { que: s.svc, mi: mi[b] ?? "—" }, { href: `/panel/${b}/hoy?det=sol:${s.num}`, ref, unaVez: una(`biz_em:${b}`) }));
    if (solto) y(await avisar(s.uid, "em_otra", { negocio: s.negocio, dinero }, { href: `/pre/${s.num}`, ref, unaVez: una("em_otra") }));
  } else if (s.st === "nobody") y(await avisar(s.uid, "em_cayo", { negocio: s.negocio, dinero }, { href: `/pre/${s.num}`, ref, unaVez: una("em_cayo") }));
  if (bien) await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [una("em_ronda")]);
  return true;
}

/* ── La persona ── «Buscar a otro» (nollego) y «Ya no la necesito» (cancelar) en la cita de una urgencia. null: no es una urgencia, y sigue el camino de siempre (citas-flujo › citaCliente).
   `visto` = 1: su pantalla ya decía que el negocio llegó («{negocio} dice que ya llegó»). Sin eso, si «Llegué» ganó mientras tocaba, no se cancela: se le dice y elige otra vez. */
type Fila = { id: string; biz: string; negocio: string; status: string; detail: string | null; det: Record<string, unknown>; por: string | null; hora: string; desde: string; ya: boolean; estimado: boolean; reciente: boolean;
  dep: number; pid: string | null; pay: string | null; amount: number | null; refunded: number | null };
export async function urgenciaCliente(userId: string, cita: string, que: QueCliente, visto: unknown, por: "user" | "compa"): Promise<ResC | null> {
  if (que !== "cancelar" && que !== "nollego") return null;
  const q = (await db().query<{ biz: string }>(`select business_id as biz from operations where number = $1 and user_id = $2::uuid and kind = 'appointment' and details ? 'emer' and exists (select 1 from service_requests r where r.user_id = $2::uuid and r.mode = 'em' and r.number = operations.details#>>'{emer,num}')`, [cita, userId])).rows[0];
  if (!q) return null;
  let o = null as Fila | null, soltada = false, deuda = null as string | null, hecho = null as "sent" | "nobody" | "cancelled" | null;
  const r = await tx(async (c): Promise<ResC | null> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [q.biz]);
    await ponerAcceso(c, { usuario: userId });
    o = (await c.query<Fila>(
      `select o.id::text, o.business_id as biz, (select b.name from businesses b where b.id = o.business_id) as negocio, o.status, o.status_detail as detail, o.details as det, o.cancelled_by as por,
              to_char(${PROMETIDA_SQL} at time zone c.timezone, 'FMHH12:MI AM') as hora, to_char((${PROMETIDA_SQL} + make_interval(mins => ${cfgSql("em_nollego_min")})) at time zone c.timezone, 'FMHH12:MI AM') as desde,
              ${PROMETIDA_SQL} + make_interval(mins => ${cfgSql("em_nollego_min")}) <= now() as ya, exists (select 1 from estimates e where e.operation_id = o.id) as estimado,
              ${RECIENTE_SQL} as reciente,
              o.deposit_cents as dep, p.id::text as pid, p.status as pay, p.amount_cents as amount, p.refunded_cents as refunded
         from operations o join cities c on c.id = o.city_id left join payments p on p.operation_id = o.id and p.kind = 'deposit' where o.number = $1 and o.user_id = $2::uuid for update of o`, [cita, userId])).rows[0] ?? null;
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    const d = o.detail ?? "", cx = que === "cancelar", yaCambio = no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    if (o.status === "cancelled") return cx ? await cerrarBusqueda(c, userId, o.id, yaCambio) : (await vaPorEsta(c, o.id)) ? { ok: true } : yaCambio;
    // «No había nadie» y la persona dice que sí estaba: la visita no se toca (tampoco su dinero); la solicitud sale a los demás.
    if (!cx && o.status === "done" && d === "noshow") {
      if (await vaPorEsta(c, o.id)) return { ok: true };
      if (!o.reciente) return no("Ya pasó mucho tiempo desde esa visita. Pide otra urgencia.", "It has been too long since that visit. Ask for another emergency.");
      if (!(await cayoEm(c, o.id, "not_there"))) return yaCambio;
      await ev(c, o.id, "note", por, userId, { es: "Buscó a otro: dijo que sí estaba y que no llegó nadie", en: "Found someone else: said they were there and nobody came" });
      soltada = true;
      return { ok: true };
    }
    if (o.status !== "confirmed" || !["", "road", "in"].includes(d)) return yaCambio;
    if (d === "in" && o.estimado) return no("Ya te mandó un estimado. Contéstalo en tu visita o pide ayuda.", "They already sent you an estimate. Answer it in your visit or ask for help.");
    if (d === "in" && Number(visto) !== 1) return no(`${o.negocio} dice que ya llegó. Si no hay nadie, actualiza la pantalla y elige otra vez.`, `${o.negocio} says they arrived. If nobody is there, refresh the screen and choose again.`);
    if (!cx && d !== "in" && !o.ya) return no(`Prometió llegar cerca de las ${o.hora}. Podrás buscar a otro desde las ${o.desde}.`, `They promised to arrive around ${o.hora}. You can find someone else from ${o.desde}.`);
    // En una urgencia no hay depósito. Si algún día lo hubiera y se perdiera al cancelar, manda la regla del dinero (y su confirmación) de citaCliente.
    if (cx && alCancelar({ status: o.status, detail: o.detail, det: o.det, mins_to: 0, cxh: 0, conf_tarde: false, fin: -1, nl_min: 0, ido: false, dep: o.dep, pay: o.pay, amount: o.amount, refunded: o.refunded }).queda > 0) return null;
    const razon: Razon = cx ? "a_tiempo" : "no_llego";
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = $2, details = details || '{"perdio": false}'::jsonb, updated_at = now() where id = $1::bigint`, [o.id, razon]);
    deuda = await deberDevolucion(c, { opId: o.id, razon, perdio: false, actorId: userId }); // si hubo algún pago, lo que se debe, en la misma transacción
    await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
    await cerrarNoAtendida(c, o.id, cx ? "El cliente canceló la urgencia." : "El cliente buscó a otro para la urgencia: el negocio no llegó.");
    await ev(c, o.id, "cancelled", por, userId, cx ? { es: "Canceló: ya no la necesita", en: "Cancelled: no longer needed" } : d === "in" ? { es: "Buscó a otro: dijo que no había llegado nadie", en: "Found someone else: said nobody had arrived" } : { es: "Buscó a otro: el negocio no llegó a su hora", en: "Found someone else: the business did not come on time" });
    hecho = await cayoEm(c, o.id, cx ? "cliente" : d === "in" ? "not_there" : "late");
    return { ok: true };
  });
  if (r?.ok && soltada) await avisarCaida(cita);
  if (!r?.ok || !hecho) return r;
  // En una urgencia no se cobra al aceptar. Si aun así hubo un pago, vuelve por la puerta común: a la persona se le dice ya; al negocio, en el barrido (barrerDeudas).
  const x = o! as Fila, D = deuda ? await saldar(deuda) : [];
  if (deuda && D.length) await avisarSuDinero(deuda, D); else if (deuda) await dicho(deuda);
  if (que === "nollego") await avisarCaida(cita);
  else {
    const u = (await db().query<{ n: string | null }>(`select nullif(first_name, '') as n from users where id = $1::uuid`, [userId])).rows[0]?.n;
    await avisarNegocio(x.biz, "biz_em_no", { cliente: u ?? { es: "El cliente", en: "The customer" }, num: String((x.det.emer as { num?: string } | undefined)?.num ?? "") }, { href: `/panel/${x.biz}/hoy?det=cita:${cita}`, ref: ["appointment", cita], unaVez: `biz_em_no:${cita}` });
  }
  return r;
}
/* «{negocio} dice que ya llegó»: al marcarlo (vez 1) y, si sigue igual, una vez más (vez 2). Solo mientras no haya estimado. Lleva su llave: pedirlo dos veces no lo repite. */
export async function avisarLlego(cita: string, vez: 1 | 2 = 1): Promise<void> {
  const x = (await db().query<{ uid: string; negocio: string }>(`select o.user_id::text as uid, b.name as negocio from operations o join businesses b on b.id = o.business_id join service_requests r on r.operation_id = o.id and r.mode = 'em' and r.status = 'taken'
     where o.number = $1 and o.kind = 'appointment' and ${DICE_SQL}`, [cita])).rows[0];
  if (!x) return;
  const llave = vez === 1 ? `em_dice:${cita}` : `em_dice2:${cita}`;
  if ((await avisar(x.uid, "em_dice", { negocio: x.negocio }, { href: `/cita/${cita}`, ref: ["appointment", cita], unaVez: llave })) !== false) await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [llave]);
}
/* El negocio canceló justo antes de que la persona tocara cancelar: ella dijo que no la quiere, así que tampoco se sigue buscando. Si otro ya la tomó, esa visita no se toca. */
async function cerrarBusqueda(c: PoolClient, userId: string, opId: string, ya: ResC): Promise<ResC> {
  await candadoEm(c, userId);
  const s = (await c.query<{ id: string }>(
    `select r.id::text from service_requests r where r.user_id = $1::uuid and r.mode = 'em' and r.status in ('sent', 'nobody') and exists (select 1 from request_targets t where t.request_id = r.id and t.fell_op = $2::bigint
        and not exists (select 1 from request_targets z where z.request_id = r.id and z.fell_at > t.fell_at)) for update of r`, [userId, opId])).rows[0];
  if (!s) return ya;
  await c.query(`update service_requests set status = 'cancelled', updated_at = now() where id = $1::bigint`, [s.id]);
  await c.query(`update request_targets set status = 'cancelled' where request_id = $1::bigint and status = 'sent'`, [s.id]);
  return { ok: true };
}
/* Doble toque en «Buscar a otro»: la cita ya se canceló por eso y la solicitud ya salió. */
const vaPorEsta = async (c: PoolClient, opId: string) => !!(await c.query(`select 1 from request_targets where fell_op = $1::bigint and fell_why in ('late', 'not_there')`, [opId])).rowCount;

/* ── Lo que enseña la pantalla ── De una urgencia de esa persona, por su cita (C-…) o por su solicitud (E-…). Las palabras las pone la pantalla; aquí van los hechos. */
export type UrgenciaVista = {
  numero: string; rubro: "hogar" | "auto"; st: "sent" | "nobody" | "taken" | "cancelled";
  busco: boolean;                                                     // false: quedó sin nadie y todavía no se buscó a otro
  direccion: { negocios: string[]; negada: boolean } | null;          // quienes dijeron que la dirección está mal; negada: la persona contestó que está bien
  salioA: number;                                                     // a cuántos les salió esta vez y sigue abierta
  cayo: { negocio: string; porque: "cancelled" | "late" | "not_there" | "address"; cita: string; dinero: boolean } | null; // el último que la tomó y no fue; dinero: hubo un pago en esa cita (no decir «no se cobró nada»)
  cita: { numero: string; st: string; paso: string; negocio: string; telefono: string | null; hora: string; desde: string; pregunta: boolean; dice: boolean; nadie: boolean; reciente: boolean } | null; // nadie: el negocio marcó «No había nadie» (reciente: todavía se puede buscar a otro); pregunta: ya se puede buscar a otro; dice: marcó «Llegué» y no hay estimado
};
export async function urgenciaVista(userId: string, numero: string): Promise<UrgenciaVista | null> {
  if (!/^[CE]-\d{1,10}$/.test(numero)) return null;
  const r = (await qAcceso<Omit<UrgenciaVista, "cita"> & { cita: UrgenciaVista["cita"] }>({ usuario: userId },
    `select r.number as numero, r.rubro, r.status as st, r.em_busco as busco, (select count(*)::int from request_targets t where t.request_id = r.id and t.status = 'sent' and r.status = 'sent') as "salioA",
            (select jsonb_build_object('negocios', jsonb_agg(b.name order by t.fell_at), 'negada', t.denied_at is not null) from request_targets t join businesses b on b.id = t.business_id
              where t.request_id = r.id and (t.fell_why = 'address' or t.denied_at is not null) group by t.denied_at is not null order by t.denied_at is not null limit 1) as direccion,
            (select jsonb_build_object('negocio', b.name, 'porque', t.fell_why, 'cita', o.number, 'dinero', exists (select 1 from payments p where p.operation_id = o.id and p.status <> 'failed'))
               from request_targets t join businesses b on b.id = t.business_id left join operations o on o.id = t.fell_op where t.request_id = r.id and t.fell_at is not null order by t.fell_at desc limit 1) as cayo,
            (select jsonb_build_object('numero', o.number, 'st', o.status, 'paso', coalesce(o.status_detail, ''), 'negocio', b.name, 'telefono', b.phone, 'hora', to_char(${PROMETIDA_SQL} at time zone c.timezone, 'FMHH12:MI AM'),
                      'desde', to_char((${PROMETIDA_SQL} + make_interval(mins => ${cfgSql("em_nollego_min")})) at time zone c.timezone, 'FMHH12:MI AM'),
                      'pregunta', o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and ${PROMETIDA_SQL} + make_interval(mins => ${cfgSql("em_nollego_min")}) <= now(),
                      'dice', ${DICE_SQL}, 'nadie', o.status = 'done' and o.status_detail = 'noshow', 'reciente', ${RECIENTE_SQL})
               from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id where o.id = r.operation_id) as cita
       from service_requests r where r.user_id = $1::uuid and r.mode = 'em'
        and r.number = case when $2 like 'E-%' then $2 else (select x.details#>>'{emer,num}' from operations x where x.number = $2 and x.user_id = $1::uuid) end`, [userId, numero])).rows[0];
  return r ?? null;
}

/* ── El barrido, cada minuto ── (1) la hora prometida sin «Llegué»: al negocio, una vez; (2) em_nollego_min después: a la persona, una vez, y si él dice que llegó, su recordatorio; (3) una cita de urgencia que se canceló por un
   camino que no pasó por cayoEm; (4) los avisos de una salida que no terminaron de mandarse. Lo de más de seis horas ya no se pregunta. */
export async function barrerUrgencias(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("urgencias");
  // Una que aceptó la versión anterior de la app (antes de la 0738, o mientras las dos conviven) no trae su hora prometida: la de aceptar más los minutos que dijo.
  await db().query(`update operations o set promised_at = ${PROMETIDA_SQL} from service_requests r where r.operation_id = o.id and r.mode = 'em' and r.status = 'taken' and o.kind = 'appointment' and o.status = 'confirmed' and o.promised_at is null`);
  type P = { num: string; biz: string; uid: string; negocio: string; hora: string; h15: string; ya: boolean; tarde: boolean; llego: boolean };
  const T = (await db().query<P>(
    `select o.number as num, o.business_id as biz, o.user_id::text as uid, b.name as negocio, to_char(o.promised_at at time zone c.timezone, 'FMHH12:MI AM') as hora, x.t <= now() as ya,
            to_char(x.t at time zone c.timezone, 'FMHH12:MI AM') as h15, exists (select 1 from notif_once k where k.key = 'em_tarde:' || o.number) as tarde, exists (select 1 from notif_once k where k.key = 'em_pregunta:' || o.number) as llego
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id cross join lateral (select o.promised_at + make_interval(mins => ${cfgSql("em_nollego_min")}) as t) x
      where o.kind = 'appointment' and o.status = 'confirmed' and o.promised_at between now() - interval '6 hours' and now() and coalesce(o.status_detail, '') in ('', 'road')
        and (not exists (select 1 from notif_once k where k.key = 'em_tarde:' || o.number) or (x.t <= now() and not exists (select 1 from notif_once k where k.key = 'em_pregunta:' || o.number)))
      order by o.promised_at, o.id limit 200`)).rows;
  const marca = (k: string) => db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [k]);
  await B.cada(T, (x) => `cita ${x.num}`, async (x) => {
    const ref: [string, string] = ["appointment", x.num];
    if (!x.tarde && !x.ya) { if (await avisarNegocio(x.biz, "biz_em_tarde", { hora: x.hora, h15: x.h15 }, { href: `/panel/${x.biz}/hoy?det=cita:${x.num}`, ref, unaVez: `biz_em_tarde:${x.num}` })) await marca(`em_tarde:${x.num}`); }
    if (x.ya && !x.llego) { if ((await avisar(x.uid, "em_llego", { negocio: x.negocio, hora: x.hora }, { href: `/cita/${x.num}`, ref, unaVez: `em_llego:${x.num}` })) !== false) { await marca(`em_pregunta:${x.num}`); await marca(`em_tarde:${x.num}`); } }
  });
  const D = (await db().query<{ num: string; uno: boolean; dos: boolean }>(
    `select x.* from (select o.number as num, o.promised_at as t, o.id, not exists (select 1 from notif_once k where k.key = 'em_dice:' || o.number) as uno,
              greatest(o.promised_at, (select max(z.at) from operation_events z where z.operation_id = o.id and z.kind = 'arrived')) + make_interval(mins => ${cfgSql("em_nollego_min")}) <= now()
                and not exists (select 1 from notif_once k where k.key = 'em_dice2:' || o.number) as dos
         from service_requests r join operations o on o.id = r.operation_id where r.mode = 'em' and r.status = 'taken' and o.kind = 'appointment' and o.promised_at > now() - interval '6 hours' and ${DICE_SQL}) x
      where x.uno or x.dos order by x.t, x.id limit 200`)).rows;
  await B.cada(D, (x) => `llegó ${x.num}`, (x) => avisarLlego(x.num, x.uno ? 1 : 2));
  const S = (await db().query<{ op: string; num: string; biz: string; por: PorQue }>(
    `select o.id::text as op, o.number as num, o.business_id as biz, case when o.cancel_reason in ('no_llego', 'no_atendio') then 'late' when o.cancelled_by = 'business' then 'cancelled' else 'cliente' end as por
       from service_requests r join operations o on o.id = r.operation_id where r.mode = 'em' and r.status = 'taken' and r.accepted_at > now() - interval '3 days' and o.status = 'cancelled' order by r.id limit 100`)).rows;
  await B.cada(S, (x) => `caída ${x.num}`, async (x) => {
    const que = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "urgencias" });
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      return cayoEm(c, x.op, x.por);
    });
    if (que === "sent" || que === "nobody") await avisarCaida(x.num);
  });
  const R = (await db().query<{ num: string }>(
    `select o.number as num from service_requests r join lateral (select t.fell_op from request_targets t where t.request_id = r.id and t.fell_at is not null order by t.fell_at desc limit 1) t on true join operations o on o.id = t.fell_op
      where r.reopened_at between now() - interval '1 hour' and now() - interval '30 seconds' and r.em_round > 1 and not exists (select 1 from notif_once k where k.key = 'em_ronda:' || r.number || ':' || r.em_round) order by r.reopened_at, r.id limit 100`)).rows;
  await B.cada(R, (x) => `avisos ${x.num}`, (x) => avisarCaida(x.num));
  B.fin();
}
