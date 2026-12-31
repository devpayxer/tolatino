import "server-only";
import type { PoolClient } from "pg";
import { cfgSql } from "./config";
import type { Limite } from "./plazo-txt";

/* 22 dic (Citas · salidas, S4 de docs/diseno/plan/citas-dinero-salidas.md) · En qué momento está la cita de una ayuda. De esto depende si el dinero se devuelve o se acuerda:
   - 'media': Auto y Hogar, en camino, en la casa o el taller, con el estimado o trabajando. Nada se devuelve por la Ayuda (el cobro final lo volvería a tomar): se acuerda una
     rebaja y se aplica al cerrar (lib/ayuda-acuerdo.ts).
   - 'sin': confirmada y sin empezar. Aquí solo cabe «No me atendieron» (lib/citas-no-atendida.ts).   - 'otra': confirmada y empezada en las demás categorías: el dinero espera a que termine.
   - 'fuera': terminada, cancelada o de otro tipo: lo de siempre (se devuelve por la puerta de siempre). Profesionales tras la consulta ('consulted', 'quote', 'hired') también: no cobra en la app.
   Con alias o = operations. */
export type Etapa = "media" | "sin" | "otra" | "fuera";
export const CITA_SIN_EMPEZAR = `(o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') = '')`;
export const CITA_A_MEDIAS = `(o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.details->>'rubro', '') in ('auto', 'hogar') and o.status_detail in ('road', 'in', 'est', 'work', 'xtra', 'ready'))`;
/* 31 dic · «No ha llegado nadie» (docs/diseno/plan/nadie-llego.md): en Hogar y Auto a domicilio, el negocio marcó «Llegué» y no hay nada más: ni estimado ni trabajo. Es el mismo reclamo que «No me
   atendieron» (motivo noatendio), así que lleva su freno, su plazo, su barrido y su cola. La urgencia no: allí está «Buscar a otro» (lib/urgencia-otra.ts). */
export const LLEGO_SIN_MAS = `(o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail = 'in' and (o.details->>'rubro' = 'hogar' or (o.details->>'rubro' = 'auto' and o.details->>'dom' = 'true')) and not o.details ? 'emer'
    and not exists (select 1 from estimates en where en.operation_id = o.id) and not exists (select 1 from estimate_lines el where el.operation_id = o.id and el.decision = 'ok'))`;
/* Lo que se cancela y se devuelve entero con ese reclamo: sin empezar, o en «Llegó» y sin nada más. Una sola cuenta para quien lo cancela, el barrido y lo que pasa al equipo. */
export const NADIE_ATENDIO = `(${CITA_SIN_EMPEZAR} or ${LLEGO_SIN_MAS})`;
/* Lo dijo y sigue sin resolverse: la visita deja de estar «en marcha» para la Ayuda (nada se rebaja: o se cancela, o sigue). */
export const RECLAMO_EN_CASA = `(${LLEGO_SIN_MAS} and exists (select 1 from help_requests hn where hn.operation_id = o.id and hn.reason = 'noatendio' and hn.status <> 'resolved'))`;
export const ETAPA_SQL = `case when ${RECLAMO_EN_CASA} then 'sin' when ${CITA_A_MEDIAS} then 'media' when ${CITA_SIN_EMPEZAR} then 'sin'
    when o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') not in ('consulted', 'quote', 'hired') then 'otra' else 'fuera' end`;
/* 23 dic (Transporte TR-1, regla 10) · El viaje en marcha: el negocio ya marcó que salió, que recogió la caja, que abordó o que no se presentó. Desde ahí se puede pedir ayuda, sin esperar a que llegue. */
export const VIAJE_MARCADO = `(coalesce(o.status_detail, '') in ('camino', 'recogida') or exists (select 1 from run_seats s where s.operation_id = o.id and s.status in ('boarded', 'noshow')))`;
export const VIAJE_EN_MARCHA = `(o.kind = 'trip' and o.status = 'confirmed' and ${VIAJE_MARCADO})`;
/* En el local del negocio (Hogar va siempre a la casa; Auto y Belleza, si se pidió a domicilio: ahí está «No llegó»), pasados los minutos de Configuración desde la hora, y hasta 7 días. */
export const A_DOMICILIO = `(coalesce(o.details->>'rubro', '') = 'hogar' or coalesce(o.details->>'dom', '') = 'true')`;
/* KC (24 dic) · Quien ya dijo que sí se hizo no dice además que no lo atendieron (tiene su Ayuda cuando quede hecha); y si el negocio dijo que no se hizo, ya lo revisa el equipo. */
const SIN_DECIR = `(o.details #>> '{sm,si}' is null and o.details #>> '{sm,no}' is null)`;
export const PUEDE_NO_ATENDIDA = `(${CITA_SIN_EMPEZAR} and not ${A_DOMICILIO} and ${SIN_DECIR}
    and o.scheduled_at <= now() - make_interval(mins => ${cfgSql("cita_noatendio_min")}) and o.scheduled_at > now() - interval '7 days')`;

/* Se espera desde lo último entre «Llegué» y la hora de la visita, el espejo de «No había nadie» (citas-salidas › llegadaPuede). Y hasta 7 días. */
const NADIE_DESDE = `(greatest(o.scheduled_at, coalesce((select max(ea.at) from operation_events ea where ea.operation_id = o.id and ea.kind = 'arrived'), o.updated_at)) + make_interval(mins => ${cfgSql("nadie_llego_min")}))`;
/* Si la visita ya la revisa el equipo (cita-silencio › pasarAlEquipo), no se abre otra decisión sobre el mismo dinero. */
const SIN_EQUIPO = `coalesce(o.details #>> '{sm,eq}' is null or o.details #>> '{sm,ep}' is distinct from 'in', true)`;
export const PUEDE_NADIE_LLEGO = `coalesce(${LLEGO_SIN_MAS} and ${SIN_DECIR} and ${SIN_EQUIPO} and ${NADIE_DESDE} <= now() and ${NADIE_DESDE} > now() - interval '7 days' and not o.details ? 'espero', false)`;

/* La Ayuda con la cita abierta, dicha en Tu cita (citas › citaVista) con las mismas reglas de arriba. momento: 'media' o 'noatendio' = ya se puede pedir. desde: en el local y sin
   empezar, la hora en que se abre «No me atendieron». Con alias c = cities; va en el select de la cita, sin otra consulta. */
export const PEDIR_AYUDA_SQL = `case when ${CITA_A_MEDIAS} then 'media' when ${PUEDE_NO_ATENDIDA} then 'noatendio' end as ay_momento,
       case when ${CITA_SIN_EMPEZAR} and not ${A_DOMICILIO} and ${SIN_DECIR} then to_char((o.scheduled_at + make_interval(mins => ${cfgSql("cita_noatendio_min")})) at time zone c.timezone, 'FMHH12:MI AM') end as ay_desde,
       case when ${LLEGO_SIN_MAS} and ${SIN_DECIR} and ${NADIE_DESDE} > now() - interval '7 days' and ${SIN_EQUIPO} and not o.details ? 'espero' 
         and not exists (select 1 from help_requests hx where hx.operation_id = o.id and hx.reason = 'noatendio') then jsonb_build_object('ya', ${PUEDE_NADIE_LLEGO}, 'desde', to_char(${NADIE_DESDE} at time zone c.timezone, 'FMHH12:MI AM')) end as ay_nadie`;
export type PedirAyuda = { puede: boolean; momento: "media" | "noatendio" | null; desde: string | null; nadie: { ya: boolean; desde: string } | null /* «No ha llegado nadie»: si ya se puede decir, o desde qué hora */ };
export const pedirAyuda = (r: { ay_momento: PedirAyuda["momento"]; ay_desde: string | null; ay_nadie: PedirAyuda["nadie"]; ayuda: unknown }): PedirAyuda => ({ puede: !!r.ay_momento && !r.ayuda, momento: r.ay_momento, desde: r.ay_desde, nadie: r.ay_nadie });

/* 24 dic (S-104) · Después de «No llegó» (lib/cita-no-llego.ts): si la persona puede decir «Sí fui», si el depósito está detenido y si el negocio puede deshacerlo. Con alias o = operations. */
const FALTO = `(o.kind = 'appointment' and o.status = 'done' and o.status_detail = 'noshow' and o.details ? 'nl')`;
const RECLAMO = (st: string) => `exists (select 1 from help_requests hs where hs.operation_id = o.id and hs.reason = 'sifui'${st})`;
export const SIFUI_HASTA = `(o.details #>> '{nl,hasta}')::timestamptz`;
/* La persona todavía puede decir «Sí fui». */
export const PUEDE_SIFUI = `coalesce(${FALTO} and ${SIFUI_HASTA} > now() and not ${RECLAMO("")}, false)`;
/* Seguridad · S-134 (regla KM 2) · En Hogar, si el cliente avisó que no estaría y dejó cómo entrar, y el negocio marcó «No pude entrar», el depósito vuelve al cliente, conteste o no. La regla vive aquí
   (antes de marcar, su gemelo es no-pude-entrar-texto › depVuelve) y nadie la repite. Auto a domicilio y la visita de un plan no entran.
   nl.vuelve: queda escrito al marcar (cita-no-llego › abrirEspera). Las marcadas antes de esta regla entran solo mientras corre su espera.   nl.dev: el barrido ya la atendió (barrerNoEntro). */
export const HOGAR_NO_ENTRO = `(o.kind = 'appointment' and coalesce(o.details->>'rubro', '') = 'hogar' and o.details ? 'ausencia' and not o.details ? 'plan')`;
export const DEP_VUELVE_SQL = `coalesce(${FALTO} and ${HOGAR_NO_ENTRO} and (o.details->'nl' ? 'vuelve' or ${SIFUI_HASTA} > now()), false)`;
const POR_VOLVER = `(not o.details->'nl' ? 'dev' or exists (select 1 from refund_dues rd where rd.operation_id = o.id and rd.status <> 'done'))`;
/* Lo que atiende el barrido: ya no se puede deshacer y todavía no se atendió. */
export const TOCA_VOLVER_SQL = `(${DEP_VUELVE_SQL} and not o.details->'nl' ? 'dev' and o.done_at <= now() - make_interval(mins => ${cfgSql("cita_nollego_deshacer_min")}))`;
/* El depósito no es todavía de nadie: corre la espera, o su reclamo no se ha resuelto. El que vuelve siempre (S-134), hasta que vuelva. */
export const DETENIDO_SQL = `coalesce(case when ${DEP_VUELVE_SQL} then ${POR_VOLVER} else ${FALTO} and ((${SIFUI_HASTA} > now() and not ${RECLAMO("")}) or ${RECLAMO(" and hs.status in ('open', 'escalated')")}) end, false)`;
/* El negocio todavía puede deshacerlo. Con el depósito ya en camino al cliente (nl.dev), no: los dos toman la misma fila y manda el primero. */
export const DESHACE_SQL = `coalesce(${FALTO} and o.done_at > now() - make_interval(mins => ${cfgSql("cita_nollego_deshacer_min")}) and not o.details->'nl' ? 'dev' and not ${RECLAMO("")}, false)`;
/* Quedó que sí fue: el negocio le dio la razón, no contestó a tiempo o el equipo devolvió lo pagado. */
export const ACEPTADO_SQL = `coalesce(${FALTO} and ${RECLAMO(" and hs.status in ('answered', 'resolved') and (hs.decision = 'ok' or (hs.closed_by = 'system' and hs.decision is null) or hs.refunded_cents > 0)")}, false)`;
export type Falto = { hasta: Limite; puede: boolean; detenido: boolean; deshace: boolean; aceptado: boolean; vuelve: boolean }; // vuelve: S-134, el depósito vuelve al cliente siempre
/* Lo mismo para la persona y para el panel. `limite` = LIMITE_SQL(SIFUI_HASTA, zona): lib/citas-salidas › FALTO_SQL. */
export const FALTO_CON = (limite: string) => `case when ${FALTO} then jsonb_build_object('hasta', ${limite}, 'puede', ${PUEDE_SIFUI}, 'detenido', ${DETENIDO_SQL}, 'deshace', ${DESHACE_SQL}, 'aceptado', ${ACEPTADO_SQL}, 'vuelve', ${DEP_VUELVE_SQL}) end`;

/* 24 dic (S-85) · Con su «No me atendieron» sin contestar, el negocio no mueve la cita: ni la empieza, ni la cierra, ni le cambia la hora. Primero contesta; si calla, se cumple lo que se le
   dijo al cliente. Una sola pregunta para todos los pasos y categorías, con la cita ya bloqueada (el reclamo bloquea la misma fila al entrar). En revisión del equipo también frena: con la cita empezada ya no podría cancelarla y devolver (cancelarNoAtendida pide que no haya empezado).
   31 dic · A domicilio frena solo en «Llegó» y sin nada más: si después de «Sí estuve» la visita avanzó y la persona pide revisión, el trabajo sigue y se ve por la rebaja, como toda visita en marcha.
   `paso`: el que se quiere dar («cambio» = aceptar otra hora; «cliente» = lo toca quien reclamó, y se le habla a esa persona). null = puede seguir. */
export async function frenoPorReclamo(c: Pick<PoolClient, "query">, opId: string, paso: string): Promise<{ es: string; en: string } | null> {
  const f = (await c.query<{ status: string; casa: boolean; avanzo: boolean }>(`select status, exists (select 1 from operations o where o.id = operation_id and ${LLEGO_SIN_MAS}) as casa, exists (select 1 from operations o where o.id = operation_id and ${A_DOMICILIO} and not ${LLEGO_SIN_MAS}) as avanzo from help_requests where operation_id = $1::bigint and reason = 'noatendio' and status in ('open', 'escalated')`, [opId])).rows[0], st = f?.avanzo ? undefined : f?.status;
  if (st && f!.casa) return paso === "cliente" ? { es: "Dijiste que no ha llegado nadie: la visita no cambia hasta que eso se resuelva. Míralo en la Ayuda de tu visita.", en: "You said nobody has come: the visit does not change until that is resolved. See it in your visit’s Help." }
    : st === "open" ? { es: "El cliente dice que no ha llegado nadie. Contéstale en la Ayuda antes de seguir.", en: "The client says nobody has come. Answer them in Help before you go on." }
    : { es: "El cliente dijo que no llegó nadie y To'Latino lo está revisando. La visita no se mueve hasta que termine.", en: "The client said nobody came and To'Latino is reviewing it. The visit stays as it is until that is done." };
  if (st && paso === "cliente") return { es: "Dijiste que no te atendieron: la hora no cambia hasta que eso se resuelva. Míralo en la Ayuda de tu cita.", en: "You said you were not seen: the time does not change until that is resolved. See it in your booking’s Help." };
  return !st ? null : st === "open" ? { es: "El cliente dice que llegó y no lo atendieron. Contéstale en la Ayuda antes de seguir.", en: "The client says they came and were not seen. Answer them in Help before you go on." }
    : { es: "El cliente dijo que no lo atendieron y To'Latino lo está revisando. La cita no se mueve hasta que termine.", en: "The client said they were not seen and To'Latino is reviewing it. The booking stays as it is until that is done." };
}

/* El mismo candado que cada paso de la cita (lib/citas-flujo.ts): quien lo toma ve la cita como quedó, y dos a la vez se deciden aquí. */
export async function etapaConCandado(c: PoolClient, negocio: string, opId: string): Promise<Etapa> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  // Los cobros antes que la cita: el orden de todos (salida-tienda › tomarCobros) y el de quien cierra una devolución. Al revés, dos a la vez se bloqueaban entre sí.
  await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [opId]);
  return (await c.query<{ e: Etapa }>(`select ${ETAPA_SQL} as e from operations o where o.id = $1::bigint and o.business_id = $2 for update of o`, [opId, negocio])).rows[0]?.e ?? "fuera";
}
