import "server-only";
import { yaEraDeOtro } from "./de-quien";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { CON_GARANTIA_VIVA } from "./garantia-reclamo";
import { ES_UNA_SQL, llevaGob } from "./pro-camino";
import { respuestasPro } from "./citas-pro";
import { pagoDicho } from "./deposito-comun";
import { CIERRE_SQL, FALTO_SQL, type Falto, NADIE_FRENA, REVISA_EQUIPO, LIMITE_SQL, PREGUNTA_SQL, preguntaVista, type FilaPregunta } from "./citas-salidas";
import { pasoDelCobro } from "./sin-cobros";
import { cuentaCita } from "./cita-cuenta-db";
import type { Pregunta } from "./silencio-texto";
import { ESPERA_EST_SQL } from "./estimado-silencio";
import { ausenciaDe, type CitaVista } from "./citas";
import { avisoAusente } from "./no-pude-entrar-texto";
import type { Cierre, Limite } from "./plazo-txt";
import { PUEDE_MARCAR } from "./salud-proxima";
import type { ProximaPanel } from "./salud-proxima-comun";
import { estadoEstimado, type EstadoEstimado } from "./estimados";
import { db } from "./db";
import { qAcceso, txAcceso } from "./acceso-db";
import { POR_ASIGNAR, vencerCitas } from "./citas-flujo";
import { descifrar } from "./cifrado";
import { CORRIGE_HASTA, CORRIGE_SQL } from "./cita-cierre";
import { SILLA_VISTA, type SillaVista } from "./dinero-silla";
import { VE_TELEFONO } from "./ve-telefono";
import { soloLectura } from "./vista-equipo";
import { OPERACION_DELICADA } from "./operacion-delicada";
import { valor } from "./config";
import type { EnPersona } from "./pago-local";
import { tarifaDe } from "./tarifa";
import { direccionCita, lugarCita, type DirVista, type LugarVista } from "./lugar-auto";
import { cantidadMedidaDe, precioVivo, type CantMedida } from "./oficios-texto";
import { diaBi } from "./dos-idiomas";

/* Citas en el panel del negocio (Panel v2 · reqRow/detBlocks k='cita', Hoy y Clientes). El servidor decide el estado:
   antes de leer se vencen las que nadie contestó. Con sillas rentadas cada barbero ve las suyas y el dueño todas. */
type Bi = { es: string; en: string };
export type StCita = "seg" | "pend" | "ok" | "alt" | "in" | "road" | "work" | "ready" | "est" | "xtra" | "done" | "nos" | "no" | "exp" | "sm" | "cx"; // sm: nadie la marcó (22 dic) · road/work/ready: Auto y Hogar (4c)
export type FilaCita = {
  numero: string; who: string; svc: Bi; ymd: string; dia: number; m: number; dur: number; st: StCita; con: string | null; dep: number; chg: boolean; late: number | null; hace: number;
  rubro: "auto" | "hogar" | null; // obligatorio: un campo opcional se pierde en silencio al copiar fila por fila
  porAsignar: boolean; // E-4 · la llevaba alguien que ya no está
  salud: boolean; // Doctores (4j): el seguro, la nota cifrada y «No aceptamos su seguro»
  tapada: boolean; // Seguridad · S-99
  silla: SillaVista | null; // S-105 · con depósito y silla rentada: quién lo tiene, y si es quien mira
  falta: boolean; // Profesionales: pasó la consulta y el cliente espera el total por escrito
  dom: boolean; // Auto C1 y BEL-4: la cita va a donde está el carro o la clienta (details.dom); la fila no dice «en el taller» ni «en el local»
};
export type FiltroCita = "all" | "pend" | "cur" | "done" | "no";
const ST = `case when o.status = 'pending' and o.status_detail = 'seg' then 'seg' when o.status = 'pending' then 'pend' when o.status = 'change_proposed' then 'alt'
                 when o.status = 'confirmed' and o.status_detail in ('live', 'in') then 'in' when o.status = 'confirmed' and o.status_detail in ('road', 'work', 'ready', 'est', 'xtra') then o.status_detail when o.status = 'confirmed' then 'ok'
                 when o.status = 'done' and o.status_detail = 'noshow' then 'nos' when o.status = 'done' then 'done'
                 when o.status = 'declined' then 'no' when o.status = 'expired' and o.status_detail = 'sinmarcar' then 'sm' when o.status = 'expired' then 'exp' else 'cx' end`;
const FALTA_TOTAL = `(o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail = 'consulted')`; // con el mismo predicado que su índice (1181)
/* $n: la persona que mira (quien renta lee su depósito como suyo). */
const COLS = (n: number) => `o.number as numero, trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')) as who, coalesce(o.details->'svc', '{"es":"","en":""}'::jsonb) as svc,
              (o.scheduled_at at time zone c.timezone)::date::text as ymd, ((o.scheduled_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int as dia,
              (extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int as m, coalesce(o.duration_min, 30) as dur,
              ${ST} as st, m.display_name as con, o.deposit_cents as dep, case when o.deposit_cents > 0 then ${SILLA_VISTA("o", "m", `$${n}`)} end as silla,
              exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open') as chg,
              (o.details->>'late')::int as late, floor(extract(epoch from now() - o.sent_at) / 60)::int as hace,
              case when o.details->>'rubro' in ('auto', 'hogar') then o.details->>'rubro' end as rubro, coalesce(o.details->>'rubro' = 'salud', false) as salud, ${soloLectura() ? OPERACION_DELICADA("o") : "false"} as reservada, ${POR_ASIGNAR} as "porAsignar",
              coalesce(o.details->>'dom' = 'true', false) as dom, coalesce(${FALTA_TOTAL} and not ${ES_UNA_SQL("o")}, false) as falta`;
const DESDE = `from operations o join cities c on c.id = o.city_id and o.kind = 'appointment' join users u on u.id = o.user_id left join business_members m on m.id = o.member_id`;

/* Doctores en la vista del equipo (vista-equipo.ts): una cita se ve como «Cita», sin el servicio ni si falta decidir por el seguro; el servicio ya dice para qué es. Guardián saludSinDatosAlEquipo.
   S-99 · Una cita reservada (OPERACION_DELICADA) sale igual que una de Doctores, y la marca no viaja a la pantalla. Guardián citaReservadaAlEquipo.
   Ni el depósito ni el paso del trabajo (en camino, trabajando, con estimado) ni que no llegó salen: también dicen qué se pidió. */
const PASO_TAPADO: Partial<Record<string, StCita>> = { seg: "pend", road: "ok", work: "in", ready: "in", est: "in", xtra: "in", nos: "done" };
const paraEquipo = <T extends FilaCita>({ reservada, ...x }: T & { reservada?: boolean }): T => (soloLectura() && (x.salud || reservada)
  ? { ...x, svc: { es: "Cita", en: "Visit" }, st: PASO_TAPADO[x.st] ?? x.st, tapada: true, dep: 0, silla: null, rubro: null, dom: false, falta: false } : { ...x, tapada: false }) as unknown as T;

/* Lo vivo: pendientes, otra hora propuesta y confirmadas de hoy en adelante (Hoy y la agenda). */
export async function citasVivas(negocio: string, quien: string | null = null): Promise<FilaCita[]> {
  await vencerCitas({ negocio });
  return (await db().query<FilaCita>(
    `select ${COLS(2)} ${DESDE}
      where o.business_id = $1 and o.kind = 'appointment' and (o.status in ('pending', 'change_proposed') or (o.status = 'confirmed' and o.scheduled_at > now() - interval '12 hours') or ${FALTA_TOTAL})
      order by (o.status = 'pending') desc, o.scheduled_at limit 200`, [negocio, quien])).rows.map(paraEquipo);
}
/* Seguridad · S-99 · Si las cuentas de citas por servicio o por persona salen en la vista del equipo. */
export async function citasTapadas(negocio: string): Promise<boolean> {
  if (!soloLectura()) return false;
  return (await db().query<{ si: boolean }>(`select exists (select 1 from operations o where o.business_id = $1 and o.kind = 'appointment' and ${OPERACION_DELICADA("o")} is not false) as si`, [negocio])).rows[0]?.si !== false;
}
export async function citasPendientes(negocio: string) {
  return (await db().query<{ n: number }>(`select count(*)::int as n from operations where business_id = $1 and kind = 'appointment' and status = 'pending'`, [negocio])).rows[0]?.n ?? 0;
}

/* 2 ene (OC) · La fila de un trabajo de antes con garantía vigente: qué fue y cuándo, sin quién, con quién ni su dinero (su detalle: garantia-reclamo › garantiaDeAntes). */
const deAntes = <T extends FilaCita>(x: T): T => ({ ...x, who: "Cliente", con: null, dep: 0, silla: null, late: null, porAsignar: false, falta: false });
/* Clientes › Citas: por estado, buscar por nombre o número, paginado por cursor (id). */
export async function citasLista(negocio: string, f: FiltroCita, q: string, antes: string | null, quien: string | null = null) {
  await vencerCitas({ negocio });
  const NOSHOW = soloLectura() ? "(o.status_detail = 'noshow' and coalesce(o.details->>'rubro', '') <> 'salud')" : "(o.status_detail = 'noshow')"; // el equipo no sabe quién no llegó a su cita de Doctores
  const APARTE = soloLectura() ? `(${NOSHOW} and ${OPERACION_DELICADA("o")} is false)` : NOSHOW; // Seguridad · S-99
  const W: Record<FiltroCita, string> = {
    all: "true", pend: "o.status in ('pending', 'change_proposed')", cur: "o.status = 'confirmed'", done: `o.status = 'done' and ${APARTE} is not true`,
    no: `(o.status in ('declined', 'expired', 'cancelled') or ${APARTE})`,
  };
  const r = await db().query<FilaCita & { id: string; antes: boolean }>(
    `select o.id::text, z.antes, ${COLS(4)} ${DESDE} cross join lateral (select ${YA_ERA_DE_OTRO()} as antes) z
      where o.business_id = $1 and o.kind = 'appointment' and ${W[f] ?? "true"} and (not z.antes or ${soloLectura() ? "false" : CON_GARANTIA_VIVA}) and ($3::bigint is null or o.id < $3::bigint)
        and ($2 = '' or o.number ilike '%' || $2 || '%' or not z.antes and (u.first_name ilike $2 || '%' or u.last_name ilike $2 || '%'))
      order by o.id desc limit 31`, [negocio, q.trim().slice(0, 40), antes && /^\d{1,18}$/.test(antes) ? antes : null, quien]);
  const filas = r.rows.slice(0, 30);
  return { filas: filas.map(({ id: _id, antes, ...x }) => paraEquipo(antes ? deAntes(x) : x)), mas: r.rows.length > 30 ? filas[filas.length - 1]!.id : null, pend: await citasPendientes(negocio) };
}

/* Placa y VIN de la cita para el negocio: mientras está abierta y hasta PV_DIAS días después de cerrarse (terminada, no se presentó, cancelada,
   rechazada o vencida). El cierre es el momento de ese estado: done_at, cancelled_at o, en las rechazadas y vencidas, la respuesta o el plazo. */
export const PV_DIAS = 30;
const PV_VISIBLE = `(o.status not in ('done', 'cancelled', 'declined', 'expired')
              or coalesce(o.done_at, o.cancelled_at, case when o.status in ('declined', 'expired') then coalesce(o.answered_at, o.respond_by) end, o.updated_at) > now() - interval '${PV_DIAS} days')`;
/* El historial de una cita tapada: solo lo que habla de la hora y de si llegó. Es la lista de lo que SÍ sale: un paso nuevo queda fuera hasta que se ponga aquí. */
const LO_QUE_SALE = new Set(["sent", "accepted", "declined", "expired", "cancelled", "change_proposed", "change_withdrawn", "change_requested", "change_accepted", "change_declined", "changed", "alt_accepted", "alt_declined", "alt_expired", "late", "arrived", "done"]);
/* El detalle de una cita para el negocio. */
export type CitaPanel = FilaCita & {
  esperaEst: import("./silencio-texto").EsperaEstimado | null; cierreAvisado: Cierre; /* 31 dic · tras «No ha llegado nadie», se cierra con aviso previo y no a mano (citas-salidas › NADIE_FRENA) */ ausencia: CitaVista["ausencia"]; ausente: boolean; parar: boolean; // 24 dic · lo que espera al cliente, «No pude entrar», si avisó que no estaría y si el negocio ya pidió parar
  pregunta: Pregunta | null; // KC (24 dic) · ya pasó y nadie la marcó: qué pasa y cuándo si nadie contesta (silencio-texto.ts)
  falto: Falto | null; // S-104 · marcada «No llegó»: hasta cuándo puede contestar, si el depósito está detenido y si todavía se puede deshacer
  corrige: Limite | null; // hasta cuándo se corrige el precio final (null = ya no, o no lo puso el negocio)
  casaDom: import("./lugar-auto").DirVista | null; // BEL-4 · Belleza a domicilio: las millas mientras espera, la dirección confirmada, nada al terminar (direccionCita)
  cuenta: import("./cita-cuenta").CuentaCita | null; // HGR-14 · lo cobrado, lo devuelto y lo que queda en persona: la misma cuenta que ve el cliente
  gratis: boolean; // 0536 · el negocio marcó el servicio «Gratis»
  garantiaSinCargo: boolean; // HGR-54 · la visita que vuelve sin cargo por una garantía: nació a $0 y no hay nada que cobrar
  tel: string | null; telYa: boolean; nota: string | null; para: string; nombre: string | null; edad: string | null; opts: { g: Bi; o: Bi; p: number }[]; adds: { name: Bi; cents: number }[];
  total: number; desde: boolean; hasta: number | null; pago: string | null; devuelto: number; fotos: string[]; responde: Limite | null; alt: { ymd: string; m: number; hasta: Limite | null } | null; cambio: { ymd: string; m: number; hasta: Limite | null; con: string | null; nota: string | null; cambiaNota: boolean } | null; // BEL-3 · con: pide a otra persona; nota: cómo quedaría su nota (vacía = la quita)
  tl: { t: Bi; at: Bi; cobro?: true /* habla del cobro */; sin?: Bi /* y así se lee sin Cobros (sin-cobros) */ }[]; auto: boolean; // la fecha de cada paso y la del pago van en los dos órdenes: 23/12 · 12/23
  eta: { ymd: string; m: number; txt: string } | null; // 21 dic (Auto D-3) · «Listo aprox.» que puso el taller (operations.ready_at, hora local del negocio)
  cant: CantMedida; // Cierre de Auto (CT) · cuántas unidades (por goma, sensor o eje); sin unidad o de antes, 1
  enPersona: (EnPersona & { cuandoEn: string | null }) | null; // 22 dic (D5) · ya cerrada: lo que se le paga al negocio en persona y cómo dijo que le pagaron (null = no aplica)
  est: EstadoEstimado | null; rate: number; taxBp: number; pre: { num: string; lo: number; hi: number } | null; plan: string | null; // 4d: el estimado, la tarifa y el impuesto de piezas (para ver el total mientras se arma)
  of: { veh: string | null; mi: number | null;
    /* La cita va a su casa (Hogar) y lo que toca ver de ella, por lib/lugar-auto.ts direccionCita: la dirección y cómo entrar, solo con la cita confirmada. */
    hogar: boolean; casa: DirVista | null; inq: boolean; w: string | null; win: number | null; luces: string[]; area: string | null; piezas: boolean;
    /* B3 · las respuestas a las preguntas del servicio (con la pregunta copiada al reservar), «va por seguro» (null = no se preguntó) y la placa y el VIN
       de la COPIA guardada al reservar (solo si el perfil los pide): el negocio los ve mientras la cita está abierta y hasta PV_DIAS después de cerrarse.
       En la vista del equipo (solo lectura) ni placa, ni VIN, ni respuestas libres. */
    mayor: number | null; // S-1 · la edad mínima que el cliente confirmó al reservar (Belleza)
    respuestas: Array<import("./catalogo-sub").Respuesta>; seguro: boolean | null; placa: string | null; vin: string | null;
    /* Auto C1 · A domicilio (el mecánico va a donde está el carro) y el lugar por lib/lugar-auto.ts lugarCita: exacto solo con la cita confirmada y fuera
       de la vista de solo lectura; si no, la zona aproximada y las millas. */
    dom: boolean; lugar: LugarVista | null;
    /* La cita nació de una urgencia (se paga al negocio al terminar: sin estimado ni «algo más» en Auto). */
    emer: boolean } | null;
  // Doctores (4j · §3): lo ve solo el consultorio de esta cita, con acceso a «Hoy y pedidos». La nota se descifra aquí y se borra a los sp_notas_purga_dias (Configuración).
  prof: { modo: string; sit: string | null; nota: string | null; /* PR-2b · lo que contestó a las preguntas del trámite (cifrado; la vista del equipo no lo abre) */ resp: Array<import("./catalogo-sub").Respuesta>; precio: Bi; paso: string | null; honorario: number; gov: number; gx: boolean; hrs: string | null; det: { cred?: boolean; k?: string; honorario?: number }; totalDias: number; escribir: boolean } & import("./total-escrito").VistaPro | null; // Profesionales (4l): situación (clave), nota cifrada, cómo
  sal: { seguro: Bi | null; acepta: boolean; ninguno: boolean; last4: string | null; para: string | null; motivo: string | null; nota: string | null; interp: boolean; tele: boolean; precio: Bi; segH: number; volver: ProximaPanel; ses: import("./salud-sesiones").Sesion | null } | null;
};
export async function citaPanel(negocio: string, numero: string, actorId: string): Promise<CitaPanel | null> {
  if (!/^C-\d{1,10}$/.test(numero)) return null;
  await vencerCitas({ negocio, numero });
  if (await yaEraDeOtro(negocio, numero)) return null;
  const r = (await qAcceso<FilaCita & { id: string; viva: boolean; nota: string | null; det: Record<string, unknown>; total: number; pago: string | null; pfallo: string | null; devuelto: number; fotos: string[]; responde: Limite | null; tz: string; auto: boolean; resp: Array<import("./catalogo-sub").Respuesta> | null; placa: string | null; vin: string | null;
    alt: { ymd: string; m: number } | null; alt_hasta: Limite | null; chgp: { ymd: string; m: number; nota?: boolean } | null; chg_hasta: Limite | null; chg_id: string | null; chg_con: string | null;
    eta_ymd: string | null; eta_m: number | null; eta_txt: string | null; falto: Falto | null; corrige: Limite | null; lp: import("./pago-local").ComoPago | null; lp_at: string | null; lp_at_en: string | null; lp_falta: number | null; uid: string; ee: import("./silencio-texto").EsperaEstimado | null; nadie_frena: boolean; cierre: Cierre } & FilaPregunta>({ negocio },
    `select o.id::text, o.user_id::text as uid, o.status in ('pending', 'change_proposed', 'confirmed') as viva, ${COLS(4)}, case when not $3::boolean then o.customer_note end as nota, o.details as det, case when not $3::boolean then o.customer_answers end as resp,
            case when not $3::boolean and ${PV_VISIBLE} then o.customer_plate end as placa, case when not $3::boolean and ${PV_VISIBLE} then o.customer_vin end as vin, o.total_cents as total, p.status as pago, p.failure_code as pfallo, coalesce(p.refunded_cents, 0) as devuelto, c.timezone as tz, ${PREGUNTA_SQL}, ${REVISA_EQUIPO} as sm_dec, ${NADIE_FRENA} as nadie_frena, ${CIERRE_SQL}, ${ESPERA_EST_SQL("c.timezone")} as ee,
            coalesce(case when b.svc_model = 'chair' then m.chair_auto end, bp.auto_approve, false) as auto,
            array(select x.url from media x where x.owner_kind = 'appointment' and x.owner_id = o.id::text and x.status = 'visible' order by x.sort) as fotos,
            case when o.respond_by is not null then ${LIMITE_SQL("o.respond_by", "c.timezone")} end as responde,
            ${FALTO_SQL} as falto, case when ${CORRIGE_SQL} then ${LIMITE_SQL(CORRIGE_HASTA, "c.timezone")} end as corrige,
            o.local_paid as lp, to_char(o.local_paid_at at time zone c.timezone, 'FMHH12:MI AM · FMDD/FMMM') as lp_at, to_char(o.local_paid_at at time zone c.timezone, 'FMHH12:MI AM · FMMM/FMDD') as lp_at_en, cita_por_pagar(o.id) as lp_falta,
            (o.ready_at at time zone c.timezone)::date::text as eta_ymd, (extract(hour from o.ready_at at time zone c.timezone) * 60 + extract(minute from o.ready_at at time zone c.timezone))::int as eta_m,
            to_char(o.ready_at at time zone c.timezone, 'FMDD/FMMM FMHH12:MI AM') as eta_txt,
            (select q.proposed from change_proposals q where q.operation_id = o.id and q.side = 'business' and q.status = 'open' order by q.id desc limit 1) as alt,
            (select ${LIMITE_SQL("q.respond_by", "c.timezone")} from change_proposals q where q.operation_id = o.id and q.side = 'business' and q.status = 'open' order by q.id desc limit 1) as alt_hasta,
            (select q.proposed from change_proposals q where q.operation_id = o.id and q.side = 'customer' and q.status = 'open' order by q.id desc limit 1) as chgp,
            (select ${LIMITE_SQL("q.respond_by", "c.timezone")} from change_proposals q where q.operation_id = o.id and q.side = 'customer' and q.status = 'open' order by q.id desc limit 1) as chg_hasta,
            (select q.id::text from change_proposals q where q.operation_id = o.id and q.side = 'customer' and q.status = 'open' order by q.id desc limit 1) as chg_id,
            (select z.display_name from change_proposals q join business_members z on z.id = uuid_o_nulo(q.proposed->>'member') and z.business_id = o.business_id and z.id is distinct from o.member_id where q.operation_id = o.id and q.side = 'customer' and q.status = 'open' order by q.id desc limit 1) as chg_con
       ${DESDE} join businesses b on b.id = o.business_id left join booking_policies bp on bp.business_id = o.business_id left join payments p on p.operation_id = o.id and p.kind = 'deposit'
      where o.business_id = $1 and o.number = $2 and o.kind = 'appointment'`, [...[negocio, numero, soloLectura()], actorId ?? null])).rows[0];
  if (!r) return null;
  Object.assign(r, paraEquipo(r));
  // De lo guardado en la cita, el equipo recibe solo de qué rubro es: ni su seguro, ni para quién, ni lo que le dijeron del precio, ni su nota o sus fotos.
  // S-121 · Pasada la cita, su total tampoco: con seguro es cero y sin seguro no.
  if (r.salud && !r.viva) r.total = 0;
  if (r.tapada) Object.assign(r, { det: r.salud ? { rubro: "salud" } : {}, nota: null, total: 0, fotos: [], ee: null, pago: null, pfallo: null, devuelto: 0, lp_falta: null, eta_ymd: null, falto: null });
  const tl = (await db().query<{ kind: string; note: Bi | null; ymd: string; h: string }>(
    `select e.kind, case when not $3::boolean then e.note end as note, to_char(e.at at time zone $2, 'YYYY-MM-DD') as ymd, to_char(e.at at time zone $2, 'FMHH12:MI AM') as h from operation_events e where e.operation_id = $1::bigint order by e.at, e.id`, [r.id, r.tz, soloLectura()])).rows
    .filter((e) => !((soloLectura() || !r.viva) && r.salud && e.kind === "declined" && r.st !== "no") && !(r.tapada && !LO_QUE_SALE.has(e.kind)) && !(r.tapada && e.kind === "declined" && r.st !== "no")); // un «no» del que la cita siguió es el del seguro
  const K: Record<string, Bi> = {
    sent: { es: "Pidió la cita", en: "Booking requested" }, accepted: { es: "Confirmada", en: "Confirmed" }, declined: { es: "No se pudo", en: "Declined" }, expired: { es: "Venció sin respuesta", en: "Expired without reply" },
    change_proposed: { es: "Propusiste otra hora", en: "You proposed another time" }, alt_accepted: { es: "Aceptó la otra hora", en: "Accepted the new time" }, alt_declined: { es: "No aceptó la otra hora", en: "Declined the new time" },
    change_withdrawn: { es: "Retiraste la hora propuesta", en: "You withdrew the proposed time" }, alt_expired: { es: "Venció la otra hora", en: "The new time expired" }, cancelled: { es: "Canceló", en: "Cancelled" }, late: { es: "Avisó que llega tarde", en: "Said they are late" },
    arrived: { es: "Llegó · en atención", en: "Arrived · in progress" }, on_the_way: { es: "Va en camino", en: "On the way" }, received: { es: "Recibió el carro", en: "Car received" },
    started: { es: "Empezó el trabajo", en: "Work started" }, ready: { es: "Listo", en: "Ready" }, noshow: { es: "No llegó", en: "No-show" }, reopened: { es: "Se abrió otra vez", en: "Reopened" }, noshow_undone: { es: "Corrigieron «No llegó»: la cita sigue", en: "No-show corrected: the booking stands" }, noshow_reply: { es: "Vale que sí fue: nadie contestó", en: "It stands that they came: no reply" }, price_fixed: { es: "Corrigió el precio final", en: "Final price corrected" }, done: { es: "Terminada", en: "Done" },
    changed: { es: "Cambió la hora", en: "Changed the time" }, change_requested: { es: "Pidió cambiar la hora", en: "Asked to change the time" }, change_accepted: { es: "Aceptaste el cambio", en: "You accepted the change" },
    change_declined: { es: "No se pudo el cambio", en: "Change declined" }, payment_captured: { es: "Depósito cobrado", en: "Deposit charged" }, payment_released: { es: "Depósito liberado", en: "Deposit released" }, refunded: { es: "Depósito devuelto", en: "Deposit refunded" },
  };
  const d = r.det as { opts?: CitaPanel["opts"]; adds?: CitaPanel["adds"]; para?: string; nombre?: string | null; edad?: string | null; veh?: { t: string; mi?: number | null }; casa?: { tenure: string }; w?: string; win?: number; luces?: string[]; area?: string | null; piezas?: boolean; rubro?: string; plan?: string; pre?: { num: string; lo: number; hi: number }; preFotos?: string[]; dom?: boolean };
  // Ni-1 · Los datos de un niño: solo en este detalle y solo por leerNino, que anota quién los vio (lo de antes de Ni-1 se ve cuando el barrido lo pasa a su sitio).
  const nino = d.para === "kid" ? await (await import("./ninos-privado")).leerNino(r.id, { negocio, actor: actorId }) : null;
  // BEL-3 · La nota que pide con el cambio: la de un niño viene en lo que ya abrió leerNino; las demás, cifradas aparte.
  const pideNota = r.chgp?.nota === true && r.chg_id ? (d.para === "kid" ? (nino?.pide?.de === r.chg_id ? nino.pide.t : null) : await (await import("./ninos-privado")).leerNotaPedida(r.id, negocio, r.chg_id)) : null;
  const oficio = d.rubro === "auto" || d.rubro === "hogar";
  const est = oficio ? await txAcceso({ negocio }, (c) => estadoEstimado(c, r.id)) : null;
  const x4d = oficio ? (await db().query<{ tax: number }>(
    `select coalesce((select parts_bp from tax_rules t join businesses b on b.id = o.business_id where t.city_id = o.city_id and t.category_id = b.category_id and ciudad_da_tasa(b.id) and t.effective_from <= now() order by t.effective_from desc, t.id desc limit 1), 0) as tax
       from operations o where o.id = $1::bigint`, [r.id])).rows[0] ?? { tax: 0 } : { tax: 0 };
  const rate = oficio ? await tarifaDe(db(), negocio, !soloLectura()) : 0;
  const telF = (await db().query<{ tel: string | null; fue: boolean }>(`select case when ${soloLectura() ? "false" : VE_TELEFONO("o")} then u.phone end as tel, o.status in ('done', 'cancelled') and o.confirmed_at is not null as fue from operations o join users u on u.id = o.user_id where o.id = $1::bigint`, [r.id])).rows[0], tel = telF?.tel ?? null;
  return {
    pregunta: preguntaVista({ ...r, sm_plan: r.sm_plan == null ? null : 0 }), falto: r.falto, corrige: soloLectura() ? null : r.corrige,
    esperaEst: r.ee, cierreAvisado: r.nadie_frena && r.st === "ready" ? r.cierre ?? { k: "ayuda" } : null, ausencia: soloLectura() ? null : ausenciaDe(r.det), ausente: avisoAusente(r.det), parar: r.sm_eq && !!(r.det as { sm?: { pide?: string } })?.sm?.pide,
    telYa: !tel && !!telF?.fue && !soloLectura(),
    numero: r.numero, who: r.who, svc: r.svc, ymd: r.ymd, dia: r.dia, m: r.m, dur: r.dur, st: r.st, con: r.con, porAsignar: r.porAsignar, dep: r.dep, silla: r.silla, chg: r.chg, late: r.late, hace: r.hace, falta: r.falta, rubro: (r as { rubro?: "auto" | "hogar" | null }).rubro ?? null, salud: d.rubro === "salud", tapada: r.tapada, dom: d.dom === true,
    casaDom: d.dom === true && !d.rubro ? await direccionCita(db(), { negocio, opId: r.id, mira: actorId }) : null, // BEL-4 · la misma puerta: millas, la dirección confirmada, y nada al terminar
    tel, nota: d.para === "kid" ? nino?.nota ?? null : r.nota, para: d.rubro === "salud" || d.rubro === "pro" ? "me" : d.para ?? "me", nombre: d.para === "kid" ? nino?.nombre ?? null : d.nombre ?? null, edad: nino?.rango ?? null, opts: d.opts ?? [], adds: d.adds ?? [], gratis: (r.det as { gratis?: boolean }).gratis === true, garantiaSinCargo: !!(r.det as { warr?: string }).warr, ...precioVivo(r.total, r.det, est, r.st === "done"), // S-107 · con el estimado contestado, lo aprobado
    pago: pagoDicho(["ok", "in", "road", "work", "ready", "est", "xtra", "done", "nos"].includes(r.st) ? "confirmed" : r.st, r.pago, r.pfallo), devuelto: r.devuelto, fotos: [...(r.fotos ?? []), ...(["no", "exp", "cx"].includes(r.st) ? [] : d.preFotos ?? [])], responde: r.responde, auto: r.auto,
    alt: r.alt ? { ymd: r.alt.ymd, m: r.alt.m, hasta: r.alt_hasta } : null, cambio: r.chgp ? { ymd: r.chgp.ymd, m: r.chgp.m, hasta: r.chg_hasta, con: r.chg_con, nota: pideNota, cambiaNota: r.chgp.nota === true && !r.tapada } : null,
    eta: r.eta_ymd && r.eta_m != null ? { ymd: r.eta_ymd, m: r.eta_m, txt: r.eta_txt ?? "" } : null,
    tl: tl.map((e) => ({ t: (r.tapada ? null : ((soloLectura() || (!r.viva && e.kind === "accepted")) && r.salud ? null : e.note)) ?? (soloLectura() && e.kind === "cancelled" ? { es: "Cancelada", en: "Cancelled" } : K[e.kind]) ?? { es: e.kind, en: e.kind }, at: { es: `${e.h} · ${diaBi(e.ymd).es}`, en: `${e.h} · ${diaBi(e.ymd).en}` }, ...(pasoDelCobro(e.kind, e.note) ? { cobro: true as const, ...(!pasoDelCobro(e.kind, null) && K[e.kind] ? { sin: K[e.kind] } : {}) } : {}) })),
    cuenta: r.tapada ? null : await cuentaCita({ negocio }, numero),
    enPersona: r.lp_falta != null && d.rubro !== "salud" && d.rubro !== "pro" ? { falta: r.lp_falta, como: r.lp, cuando: r.lp_at, cuandoEn: r.lp_at_en } : null,
    est, rate, taxBp: x4d.tax, pre: d.pre ?? null, plan: d.plan ?? null, cant: cantidadMedidaDe(r.det),
    prof: d.rubro === "pro" ? await (async () => {
      const z = r.det as { modo?: string; precio?: Bi; honorario?: number; gov?: number; gx?: boolean; hrs?: string | null; k?: string; cred?: boolean };
      const p = (await qAcceso<{ reason: string | null; note_enc: Buffer | null; answers_enc: Buffer | null }>({ negocio }, `select p.reason, p.note_enc, p.answers_enc from op_private p where p.operation_id = $1::bigint`, [r.id])).rows[0];
      // El paso sale de la cita, no de la fila privada: esa puede no existir o no verse, y el panel volvía a ofrecer «Pasó la consulta» con el trámite contratado.
      const paso = (await db().query<{ paso: string | null }>(`select status_detail as paso from operations where id = $1::bigint`, [r.id])).rows[0]?.paso ?? null;
      const { vistaPro } = await import("./total-escrito"), { puedeEscribir } = await import("./mensajes");
      // 9n-23 · En la vista del equipo (solo lectura) la situación y la nota privadas no salen (el Super Admin nunca las muestra).
      const priv = !soloLectura();
      return { modo: z.modo ?? "oficina", sit: priv ? p?.reason ?? null : null, nota: priv ? descifrar(p?.note_enc) : null, resp: priv ? respuestasPro(descifrar(p?.answers_enc)) : [], precio: z.precio ?? { es: "", en: "" }, paso,
        honorario: z.k === "fijo" || z.k === "hora" ? /* «se cotiza» trae un precio DE PARTIDA («Desde $25 por página»): el total lo escribe la oficina */ Number(z.honorario ?? 0) : 0, gov: Number(z.gov ?? 0), gx: llevaGob(z), hrs: z.hrs ?? null, ...(await vistaPro({ negocio }, r.id)), det: { cred: z.cred, k: z.k, honorario: z.honorario }, escribir: await puedeEscribir({ negocio }, negocio, numero),
        totalDias: await valor("sp_total_escrito_dias") }; // 9n-5 · cuánto vale el total que se manda (Configuración)
    })() : null,
    sal: d.rubro === "salud" && !soloLectura() ? await (async () => {
      const z = r.det as { seguro?: { kind?: string; acepta?: boolean; last4?: string | null; nombre?: Bi }; para?: string; tele?: boolean; precio?: Bi; gratis?: boolean };
      const S = await import("./salud-sesiones"), ses = await S.sesionDe({ userId: r.uid, negocio, numero: r.numero, det: r.det }); // DO-7 · qué sesión del paquete es
      const p = (await qAcceso<{ reason: string | null; note_enc: Buffer | null; interp: boolean }>({ negocio }, `select reason, note_enc, interp from op_private where operation_id = $1::bigint`, [r.id])).rows[0];
      // Seguridad · S-36 · El seguro, los 4 últimos y «para quién»: solo mientras la cita sigue viva y nunca en la vista del equipo.
      const viva = !soloLectura() && r.viva, seg = viva ? z.seguro ?? null : null, corto = (t: string) => (viva ? t : t.split(" · ")[0]!);
      const vo = (await qAcceso<ProximaPanel>({ negocio }, `select p.follow_on::text as fecha, ${PUEDE_MARCAR} and p.follow_sent_at is null as puede from operations o left join op_private p on p.operation_id = o.id where o.id = $1::bigint`, [r.id])).rows[0];
      return { seguro: seg?.nombre ?? null, acepta: !!seg?.acepta, ninguno: seg?.kind === "none", last4: seg?.last4 ?? null, para: viva ? z.para ?? null : null,
        motivo: !soloLectura() ? p?.reason ?? null : null, nota: !soloLectura() ? descifrar(p?.note_enc) : null, interp: !!p?.interp, volver: vo ?? { fecha: null, puede: false }, ses, tele: !!z.tele, precio: !viva && ses && ses.n > 1 && !z.gratis ? { es: "Del paquete", en: "Part of the package" } /* ya pasó: ni otro precio ni pista de su seguro */ : S.precioDeSesion(viva || z.gratis ? { es: corto(z.precio?.es ?? ""), en: corto(z.precio?.en ?? "") } : { es: "", en: "" } /* S-121 · ya pasó: el texto y la cifra de con y sin seguro eran distintos; no sale ninguno */, ses, viva && !seg?.acepta && !z.gratis),
        segH: await valor("sp_seguro_guardar_h") }; // 9n-5 · cuánto se guarda la hora con «No aceptamos su seguro» (Configuración)
    })() : null,
    of: d.veh || d.casa || d.rubro === "auto" || r.resp?.length || (r.det as { mayor?: unknown }).mayor ? { mayor: Number((r.det as { mayor?: unknown }).mayor) || null, veh: d.veh?.t ?? null, mi: d.veh?.mi ?? null, hogar: !!d.casa, casa: d.casa ? await direccionCita(db(), { negocio, opId: r.id }) : null, inq: d.casa?.tenure === "inq", w: d.w ?? null, win: d.win ?? null, luces: d.luces ?? [], area: d.area ?? null, piezas: !!d.piezas,
      respuestas: d.para === "kid" ? nino?.resp ?? [] : r.resp ?? [], seguro: typeof (r.det as { seguro?: unknown }).seguro === "boolean" ? (r.det as { seguro: boolean }).seguro : null, placa: r.placa, vin: r.vin,
      dom: d.dom === true && !!d.rubro, lugar: d.dom === true && d.rubro ? await lugarCita(db(), { negocio, opId: r.id }) : null, emer: !!(r.det as { emer?: unknown }).emer } : null,
  };
}
