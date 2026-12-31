import "server-only";
import { soloCobros } from "./aviso-dinero";
import { txAcceso } from "./acceso-db";
import { DISPUTA_ABIERTA, DOM_SQL, EQ_NUEVO, EQUIPO_RESOLVIO, FIN_SQL, LA_TIENE_EL_EQUIPO, LIMITE_SQL, PREGUNTA_MIN, REVISA_EQUIPO, SIN_OTRO_DUENO, SM_NUEVO, type Avisos } from "./citas-salidas";
import { LLEGO_SIN_MAS } from "./ayuda-etapa";
import { cfgSql } from "./config";
import { PLAN_PARADO_SQL } from "./plan-parada";
import { tx } from "./db";
import { usd } from "./dinero-comun";
import type { Limite } from "./plazo-txt";
import { colaAviso } from "./silencio-texto";

/* 24 dic (decisión KC) · Una cita confirmada que nadie marcó, en cualquier categoría. Este archivo pregunta y pasa al equipo; quien la cierra es citas-salidas › cerrarSinMarcar.
   1. A los 30 minutos de terminar su hora se pregunta a los dos si se hizo, y se guarda en la cita (details.sm) lo que se les dice: `hasta` y `v` (visita_sinmarcar_vuelve). Eso es lo que se
      cumple, aunque la Configuración cambie después.   2. Al día siguiente, el segundo aviso.   3. Pasado `hasta`, cerrarSinMarcar.
   Nada se pregunta de noche: espera a la mañana. Cada aviso lleva su llave (la cita y su hora): un proceso cortado, dos barridos a la vez o una vuelta de más nunca lo repiten.
   details.sm: p1, p2 (cuándo salió cada aviso) · hasta · v · si (el cliente dijo que sí) · no (el negocio dijo que no se hizo) · eq, ep (lo revisa el equipo, y en qué paso estaba). Mover la hora lo borra (moverHora).
   Se lee con citas-salidas por import(): él no importa este archivo arriba. */
const DE_DIA = `extract(hour from now() at time zone c.timezone) between 9 and 20`;
/* Sin marcar, sin que la tenga el equipo y sin un «No me atendieron», ni siquiera resuelto: de esa ya se contestó y no se vuelve a preguntar (lib/citas-no-atendida.ts). */
const CALLADA = `o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and o.details #>> '{sm,eq}' is null and ${SIN_OTRO_DUENO}
        and not exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio')`;
type Fila = { id: string; number: string; epoca: string; si: boolean; v: number; decide: boolean; hasta: Limite; pago: string | null; queda: number; plan: number | null };
const marcar = (id: string, k: "p1" | "p2", epoca: string) => txAcceso({ sistema: "barrido-citas" }, (c) => c.query(
  `update operations set details = jsonb_set(details, array['sm', $2::text], to_jsonb(now())) where id = $1::bigint and details ? 'sm' and extract(epoch from scheduled_at)::bigint = $3::bigint`, [id, k, epoca]));

let ultima = 0; // la pasada de todas, cada 5 minutos por proceso
export async function preguntar(a: Avisos, numero: string | null): Promise<void> {
  if (!numero && Date.now() - ultima < 5 * 60_000) return;
  const LEER = `o.id::text, o.number, extract(epoch from o.scheduled_at)::bigint::text as epoca, o.details #>> '{sm,si}' is not null as si, (o.details #>> '{sm,v}')::int as v, ${REVISA_EQUIPO} as decide,
          ${LIMITE_SQL("(o.details #>> '{sm,hasta}')::timestamptz", "c.timezone")} as hasta,
          (select p.status from payments p where p.operation_id = o.id and p.kind = 'deposit' order by p.id desc limit 1) as pago,
          coalesce((select p.amount_cents - coalesce(p.refunded_cents, 0) from payments p where p.operation_id = o.id and p.kind = 'deposit' order by p.id desc limit 1), 0)::int as queda, ${PLAN_PARADO_SQL("o")} as plan`;
  const cada = async (L: Fila[], k: "p1" | "p2", cli: string, biz: string) => {
    for (const x of L) await (async () => {
      const t = { si: x.si, decide: x.decide, hasta: x.hasta, vuelve: x.v === 1, pago: x.pago, queda: x.queda, plan: x.plan }, llave = (tpl: string) => ({ unaVez: `${tpl}:${x.id}:${x.epoca}` });
      // Quien ya dijo que sí no se pregunta otra vez; el negocio lo supo en ese momento, y el segundo aviso se lo recuerda.
      if (!x.si) await a.cliente(x.number, cli, { dev: colaAviso(t, "cliente") }, llave(cli));
      if (!x.si || k === "p2") await a.negocio(x.number, biz, { dinero: soloCobros(colaAviso(t, "negocio"), colaAviso({ ...t, pago: null, queda: 0 }, "negocio")) }, llave(biz));
      await marcar(x.id, k, x.epoca); // después de mandarlos: si se corta aquí, la vuelta siguiente manda solo el que falte
    })().catch((e) => console.error(`[¿se hizo?] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  };
  const uno = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<Fila>(
    `update operations o set details = jsonb_set(o.details, '{sm}', ${SM_NUEVO} || coalesce(o.details->'sm', '{}'::jsonb)) from cities c
      where c.id = o.city_id and ${CALLADA} and ($1::text is null or o.number = $1) and o.details #>> '{sm,p1}' is null and ${DE_DIA}
        and o.scheduled_at < now() and o.scheduled_at > now() - interval '60 days' and ${FIN_SQL} <= now() - interval '${PREGUNTA_MIN} minutes' returning ${LEER}`, [numero]))).rows;
  await cada(uno, "p1", "cita_sehizo", "biz_cita_sehizo");
  // Al día siguiente (y nunca pegado al primero). Si el aviso salió tarde, quedan al menos 3 horas para contestar: el plazo que se dice nunca ya pasó.
  const dos = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<Fila>(
    `update operations o set details = jsonb_set(o.details, '{sm,hasta}', to_jsonb(greatest((o.details #>> '{sm,hasta}')::timestamptz, now() + interval '3 hours'))) from cities c
      where c.id = o.city_id and ${CALLADA} and ($1::text is null or o.number = $1) and o.details #>> '{sm,p2}' is null and (o.details #>> '{sm,p1}')::timestamptz <= now() - interval '8 hours' and ${DE_DIA}
        and o.scheduled_at < now() and o.scheduled_at > now() - interval '60 days' and (now() at time zone c.timezone)::date > (${FIN_SQL} at time zone c.timezone)::date returning ${LEER}`, [numero]))).rows;
  await cada(dos, "p2", "cita_sehizo2", "biz_cita_sehizo2");
  if (!numero) ultima = Date.now();
}

/* Lo que decide el equipo. `cerrarSinMarcar` ya anotó details.sm.eq en las que llegaron a su hora con trabajo aprobado, una Ayuda o una disputa, y citaPaso en las que el negocio dijo «No se hizo»; aquí
   se suman las visitas empezadas en las que el negocio no marcó nada en el doble de ese plazo (al primero ya se le preguntó: preguntarSiTermino). El carro que está en el taller no entra: puede tardar días.
   Una alerta por cita (visit_stuck) y un aviso a cada uno. Se cierra sola cuando la cita se mueve de paso, y se reabre si vuelve a quedarse parada. Si el equipo la da por resuelta, cerrarSinMarcar la cierra
   sin mover dinero, esté en el paso que esté; con una disputa abierta espera a que el banco conteste, y el equipo recibe otra alerta que lo dice (S-128). */
/* El estimado o «Algo más» que espera al cliente tiene su plazo propio (lib/estimado-silencio.ts); pasada una semana sin que se cumpla, sí la toma el equipo. */
const ESPERA_AL_CLIENTE = `(exists (select 1 from estimates e where e.operation_id = o.id and e.status = 'sent' and o.status_detail = 'est' and e.created_at > now() - interval '7 days')
         or exists (select 1 from estimate_lines l where l.operation_id = o.id and l.is_extra and l.decision is null and o.status_detail = 'xtra' and l.created_at > now() - interval '7 days') or coalesce((o.details #>> '{ee,hasta}')::timestamptz > now() - interval '1 day', false))`;
/* «No ha llegado nadie» sin contestar, o ya con el equipo: su solicitud decide y no se abre otro caso. Contestada («Sí estuve») y sin moverse, sí pasa. */
const NADIE_POR_DECIDIR = `(${LLEGO_SIN_MAS} and exists (select 1 from help_requests hn where hn.operation_id = o.id and hn.reason = 'noatendio' and hn.status in ('open', 'escalated')))`;
export async function pasarAlEquipo(a: Avisos, numero: string | null): Promise<void> {
  const H = cfgSql("cita_sinmarcar_h");
  await txAcceso({ sistema: "barrido-citas" }, (c) => c.query(
    `update operations o set details = jsonb_set(o.details, '{sm}', coalesce(o.details->'sm', '{}'::jsonb) || ${EQ_NUEVO})
      where o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail in ('in', 'est', 'work', 'xtra') and ${DOM_SQL} and ($1::text is null or o.number = $1) and not ${LA_TIENE_EL_EQUIPO} and not ${ESPERA_AL_CLIENTE} and not ${NADIE_POR_DECIDIR}
        and o.scheduled_at < now() - make_interval(hours => 2 * ${H}) and o.scheduled_at > now() - make_interval(hours => 2 * ${H} + 240)
        and not exists (select 1 from operation_events e where e.operation_id = o.id and e.actor = 'member' and e.at > now() - make_interval(hours => 2 * ${H}))`, [numero]));
  const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string; biz: string; city: string; queda: number; ep: string; no: boolean; si: boolean; pide: string | null; eq: string; disputa: boolean; nadie: boolean }>(
    `select o.id::text, o.number, o.business_id as biz, o.city_id as city, coalesce(o.details #>> '{sm,ep}', '') as ep, o.details #>> '{sm,no}' is not null as no, o.details #>> '{sm,si}' is not null as si, ${DISPUTA_ABIERTA} as disputa, (${LLEGO_SIN_MAS} and exists (select 1 from help_requests hn where hn.operation_id = o.id and hn.reason = 'noatendio' and hn.decision = 'no')) as nadie, o.details #>> '{sm,pide}' as pide, extract(epoch from (o.details #>> '{sm,eq}')::timestamptz)::bigint::text as eq,
            coalesce((select sum(p.amount_cents - coalesce(p.refunded_cents, 0)) from payments p where p.operation_id = o.id and p.status in ('held', 'captured', 'partially_refunded')), 0)::int as queda
       from operations o where o.kind = 'appointment' and o.status = 'confirmed' and ${LA_TIENE_EL_EQUIPO} and ($1::text is null or o.number = $1) and ((o.scheduled_at > now() - interval '60 days' and o.scheduled_at < now()) or o.details #>> '{sm,pide}' is not null)
        and not exists (select 1 from money_alerts m left join lateral (select n.action, n.at from money_alert_notes n where n.alert_id = m.id order by n.at desc, n.id desc limit 1) u on true
                         where m.kind = 'visit_stuck' and m.subject_id = 'cita:' || o.id and (coalesce(u.action, '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano') or u.at >= (o.details #>> '{sm,eq}')::timestamptz))
      order by o.scheduled_at limit 100`, [numero]))).rows;
  const { alertar, alertarEnTx, anotarNuevaEnTx, avisarAlEquipo, cerrarAlertaSola } = await import("./dinero-alertas");
  for (const x of L) await (async () => {
    // Los avisos primero, con su llave: si se corta antes de la alerta, la vuelta siguiente termina sin repetirlos. Quien dijo «No se hizo» ya lo leyó en su pantalla.
    if (x.no && !x.pide) await a.cliente(x.number, "cita_equipo_no", {}, { unaVez: `cita_equipo_no:${x.id}` });
    else if (x.pide) await a.cliente(x.number, "cita_equipo_pide", {}, { unaVez: `cita_equipo_pide:${x.id}:${x.eq}` });
    else {
      await a.cliente(x.number, "cita_equipo", {}, { unaVez: `cita_equipo:${x.id}:${x.ep}` });
      await a.negocio(x.number, "biz_cita_equipo", {}, { unaVez: `biz_cita_equipo:${x.id}:${x.ep}` });
    }
    const que = x.no && !x.pide ? { es: `el negocio dice que no se hizo${x.si ? " y el cliente, que sí" : ""}`, en: `the business says it did not happen${x.si ? " and the customer says it did" : ""}` }
      : x.pide ? { es: `el negocio pide parar el trabajo. Dice: «${x.pide}»`, en: `the business asks to stop the work. It says: “${x.pide}”` }
      : x.nadie ? { es: "el cliente dijo que no llegó nadie y el negocio, que sí estuvo; nadie ha dicho cómo terminó. Si no fue nadie, que el negocio la cancele: vuelve todo", en: "the customer said nobody came and the business says they were there; nobody has said how it ended. If nobody came, have the business cancel it: everything goes back" }
      : { es: "nadie ha dicho cómo terminó y tiene trabajo aprobado o empezado, una Ayuda o una disputa", en: "nobody has said how it ended and it has approved or started work, a Help request or a dispute" };
    const y = { monto: x.queda, negocio: x.biz, ciudad: x.city, detalle: {
      es: `${x.number}: ${que.es}. No se devuelve sola: habla con los dos y decide. ${x.queda ? `Pagado o retenido en la app: ${usd(x.queda)}.` : "No hay dinero en la app."} Si se hizo, que el negocio la marque y esta alerta se cierra sola. Al resolverla, la cita se cierra ${x.disputa ? "cuando el banco conteste la disputa" : "en menos de una hora"}: lo cobrado se queda como está y lo retenido se suelta.`,
      en: `${x.number}: ${que.en}. It is not refunded on its own: talk to both and decide. ${x.queda ? `Paid or held in the app: ${usd(x.queda)}.` : "There is no money in the app."} If it happened, have the business mark it and this alert closes itself. Resolving it closes the booking ${x.disputa ? "once the bank answers the dispute" : "within the hour"}: what was charged stays as it is and any hold is released.` } };
    // Nueva, o la que se cerró antes de que esta cita volviera a quedarse parada: se mira con su candado, así dos barridos a la vez no la reabren dos veces.
    const toca = await tx(async (c) => {
      if (await anotarNuevaEnTx(c, "visit_stuck", `cita:${x.id}`, y)) return true;
      const m = (await c.query<{ id: string }>(`select m.id::text from money_alerts m where m.kind = 'visit_stuck' and m.subject_id = 'cita:' || $1 for update`, [x.id])).rows[0];
      const vieja = !!m && (await c.query<{ v: boolean }>(`select n.action in ('resuelta_sola', 'resuelta', 'resuelta_a_mano') and n.at < (select (o.details #>> '{sm,eq}')::timestamptz from operations o where o.id = $2::bigint) as v
        from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1`, [m.id, x.id])).rows[0]?.v === true;
      return vieja && await alertarEnTx(c, "visit_stuck", `cita:${x.id}`, y);
    });
    if (toca) await avisarAlEquipo("visit_stuck", y);
  })().catch((e) => console.error(`[al equipo] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  // Seguridad · S-128 · El equipo ya la resolvió y el banco tiene una disputa abierta: no se cierra todavía. Se le dice una vez; al terminar la disputa se cierra con lo que ya resolvió.
  const E = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string; biz: string; city: string; queda: number }>(
    `select o.id::text, o.number, o.business_id as biz, o.city_id as city,
            coalesce((select sum(p.amount_cents - coalesce(p.refunded_cents, 0)) from payments p where p.operation_id = o.id and p.status in ('held', 'captured', 'partially_refunded')), 0)::int as queda
       from operations o where o.kind = 'appointment' and o.status = 'confirmed' and ${LA_TIENE_EL_EQUIPO} and ${EQUIPO_RESOLVIO} and ${DISPUTA_ABIERTA} and ($1::text is null or o.number = $1) and o.scheduled_at > now() - interval '60 days' and o.scheduled_at < now()
        and not exists (select 1 from money_alerts m where m.kind = 'visit_stuck' and m.subject_id = 'disputa:' || o.id) order by o.scheduled_at limit 100`, [numero]))).rows;
  for (const x of E) await alertar("visit_stuck", `disputa:${x.id}`, { monto: x.queda, negocio: x.biz, ciudad: x.city, detalle: {
    es: `${x.number}: ya la resolviste, pero el banco tiene una disputa abierta de esta cita. No se cierra ni se mueve dinero hasta que conteste; entonces se cierra sola con lo que resolviste.`,
    en: `${x.number}: you already resolved it, but the bank has an open dispute on this booking. It does not close and no money moves until the bank answers; then it closes on its own with what you resolved.` } })
    .catch((e) => console.error(`[al equipo, disputa] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  const C = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ s: string }>(
    `select m.subject_id as s from money_alerts m join operations o on o.id = case when m.subject_id ~ '^(cita|disputa):[0-9]{1,18}$' then split_part(m.subject_id, ':', 2)::bigint end
      where m.kind = 'visit_stuck' and ($1::text is null or o.number = $1) and (o.status <> 'confirmed' or not ${LA_TIENE_EL_EQUIPO})
        and coalesce((select n.action from money_alert_notes n where n.alert_id = m.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano') order by m.id limit 100`, [numero]))).rows;
  for (const x of C) await cerrarAlertaSola("visit_stuck", x.s, x.s.startsWith("disputa:") ? { es: "Cerrada sola: la cita ya no espera al banco.", en: "Closed by itself: the booking is no longer waiting on the bank." } : { es: "Cerrada sola: ya marcaron la cita.", en: "Closed by itself: the booking was marked." });
}
