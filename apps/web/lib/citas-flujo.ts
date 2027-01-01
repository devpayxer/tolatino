import "server-only";
import { paraTodos, soloCobros, type VarsNegocio } from "./aviso-dinero";
import { ES_UNA_SQL, esUna } from "./pro-camino";
import { cfgSql, valor } from "./config";
import { VIAJE_CUMPLIO } from "./viaje-purga";
import { sinParte, textoParte } from "./partes-vivas";
import { horasTxt, limiteAviso, minTxt } from "./plazo-txt";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { cobrarOperacion, soltarRetencion } from "./cobros";
import { soltadaO, vistaSoltada, type Soltada, type SoltadaVista } from "./devolucion-cancelar";
import { RECIBOS_SQL, type FilaRecibo } from "./cita-recibo";
import { avisarSuDinero, dicho, dineroCliente, dineroNegocio, llaveSalida, saldar, SE_DEBE_SQL, seDebe } from "./devolucion-sola";
import { cobrarLiquidacion, conEstimado, planLiquidar } from "./estimados";
import { montoEntrega } from "./pago-local";
import { OPERACION_DELICADA, SIN_SERVICIO } from "./operacion-delicada";
import { cerrarCita, corregirFinal, cobrarAntesDeCerrar, depositoPendiente, finalMalo, marcarPagoLocal, type Cierre } from "./cita-cierre";
import { aDom, bellDom, abrirPropuesta, alCancelar, barrerSalidas, clienteDiceQueSi, deberDevolucion, enManosDelEquipo, horaDom, LLEGADA_SQL, llegadaPuede, LLEGUE_ANTES_MIN, moverHora, NADIE_FRENA, negocioDiceQueNo, PREGUNTA_MIN, SALIDA_SQL, svcDom, vaAlCliente, yaDijeron } from "./citas-salidas";
import type { Razon } from "./cita-razones";
import { esComoPago } from "./pago-local";
import { contexto, fecha, gente, hm2m, horaL, huecos, ocupadas, DIAS, type Q, cierraA, haceServicio, YA_CIERRA } from "./citas";
import { POR_ASIGNAR, SIN_QUIEN, sinNadie } from "./cita-por-asignar";

/* La vida de una cita después de enviarla (Fase 3 · 3c; prototipo citaVals y Panel v2 reqRow/detBlocks k='cita'):
   - El negocio (o la silla) responde: Confirmar (se cobra el depósito retenido), Otra hora (el sistema propone la
     siguiente hora libre de esa persona; el cliente tiene `cita_prop_h` horas para aceptarla) o No puedo (se libera el depósito).
   - Vence sola: sin respuesta en `expires_h` (2 h por defecto) o antes de la hora; «otra hora» sin respuesta, en su plazo (citas-salidas › abrirPropuesta).
   - El cliente: cancelar (gratis si faltan ≥ `cancel_free_h`: se devuelve el depósito; si no, se queda con el negocio),
     aceptar o no la otra hora, «voy tarde», cambiar (pendiente: misma solicitud; confirmada: el negocio acepta el cambio,
     o al instante si confirma solo; el depósito pasa a la nueva hora).
   - El día de la cita: Llegó · en atención → Terminada · cobrar, o No llegó (el depósito se queda).
   - Ya confirmada, el negocio puede pasarla a otra persona, proponer otra hora o cancelarla (lib/citas-negocio.ts).
   - Recordatorios 24 h y 2 h antes (si los pidió) y «Avísame si se libera una hora» cuando una cita se cae.
   Nada se borra: cada paso es un estado y un evento. */
type Bi = { es: string; en: string };
export type ResC = { ok: true; numero?: string; soltada?: SoltadaVista } | { ok: false; msg: Bi; cargo?: number };
const no = (es: string, en: string): ResC => ({ ok: false, msg: { es, en } });
const NUM = /^C-\d{1,10}$/;
/* Las categorías que dan citas: responder, proponer y aceptar otra hora vale para todas (Doctores y Profesionales también). */
const CON_CITA = ["NEG-BELL", "NEG-TIENDA", "NEG-AUTO", "NEG-HOGAR", "NEG-SALUD", "NEG-PRO"];
import { PASOS_SUYOS, quienCita } from "./citas-quien-regla";
import { usd as money } from "./dinero-comun";
import { cargoVisto } from "./monto-visto";
import { yaEsHora } from "./ya-es-hora";
import { avisoAusente, depVuelve } from "./no-pude-entrar-texto";
import { abrirEspera, deshacerNoLlego, dineroEspera } from "./cita-no-llego";
import { frenoPorReclamo } from "./ayuda-etapa";
import { sinPrecio } from "./oficios-texto";
import { colaAviso } from "./silencio-texto";
import { enteroONulo } from "./llave-sql";
import { venceDeAviso } from "./plazo-negocio";
export type Op = {
  id: string; number: string; status: string; detail: string | null; biz: string; uid: string; mid: string | null; ymd: string; hm: string; dur: number; buf: number; tz: string;
  dep: number; pay: string | null; pid: string | null; amount: number | null; refunded: number | null; cxh: number; conf_tarde: boolean; exp: number; tol: number; mins_to: number; pasan: number; fin: number; nl_min: number; nl_h: string; ido: boolean; det: Record<string, unknown>;
  aprobado: boolean; lleg_tope: number; cam_min: number; nadie_min: number; llego_tras: number; ayuda_viva: boolean; esperaba: boolean; prometio: number | null; // citas-salidas › LLEGADA_SQL
};
const SEL_CITA = `select o.id::text, o.number, o.status, o.status_detail as detail, o.business_id as biz, o.user_id::text as uid, o.member_id::text as mid,
       (o.scheduled_at at time zone c.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone c.timezone, 'HH24:MI') as hm, coalesce(o.duration_min, 30) as dur, o.buffer_min as buf,
       c.timezone as tz, o.deposit_cents as dep, p.status as pay, p.id::text as pid, p.amount_cents as amount, p.refunded_cents as refunded,
       coalesce(bp.cancel_free_h, 2) as cxh, coalesce(bp.expires_h, 2) as exp, coalesce(bp.tolerance_min, 15) as tol, floor(extract(epoch from o.scheduled_at - now()) / 60)::int as mins_to, floor(extract(epoch from now() - o.scheduled_at) / 60)::int as pasan,
       ${SALIDA_SQL}, ${LLEGADA_SQL}, o.details as det
  from operations o join cities c on c.id = o.city_id left join booking_policies bp on bp.business_id = o.business_id
  left join payments p on p.operation_id = o.id and p.kind = 'deposit'`;

async function leerCita(c: Q, where: string, args: unknown[], lock = false): Promise<Op | null> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — leerCita() es privada y cada llamada de este archivo pasa una condición fija con $1/$2
  return (await c.query<Op>(`${SEL_CITA} where o.kind = 'appointment' and ${where}${lock ? " for update of o" : ""}`, args)).rows[0] ?? null;
}
/* La cita de ese negocio, para lib/citas-negocio.ts; `bloquear` toma su fila (dentro del candado del negocio). */
export async function citaDelNegocio(c: import("pg").PoolClient, negocio: string, numero: string, bloquear: boolean): Promise<Op | null> {
  await ponerAcceso(c, { negocio });
  return leerCita(c, "o.business_id = $1 and o.number = $2", [negocio, numero], bloquear);
}
/* E-4 · La llevaba alguien que ya no está y nadie la tomó todavía. (Una cita que nunca tuvo persona, de un negocio que no elige con quién, no es esto.) */
export { POR_ASIGNAR };
export const porAsignar = async (c: Q, o: Pick<Op, "id" | "mid">): Promise<boolean> => !o.mid && (await sinNadie(c, o.id));
/* Al empezar la cita ya no hay hora que cambiar: el cambio abierto, de cualquiera de los dos lados, se cierra (si no, seguiría abierto en el panel y en su cita). Solo
   el cambio de hora: una pregunta de otra clase la cierra quien la contesta o la retira. */
const cerrarCambio = (c: Q, op: string) => c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and kind = 'time' and status = 'open'`, [op]);
export const ev = (c: Q, op: string, kind: string, actor: "user" | "member" | "system" | "compa", actorId: string | null, note?: Bi) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);

/* ── Avisos ── */
async function datos(numero: string) {
  return (await qAcceso<{ uid: string; biz: string; negocio: string; dia: string; dia_en: string; hora: string; cliente: string; servicio: string; servicio_en: string; dep: number; pay: string | null; alt_dia: string | null; alt_dia_en: string | null; alt_hora: string | null; rubro: string | null; una: boolean; silla: string | null; dom: boolean; neutro: boolean }>({ sistema: "avisos-citas" }, 
    `select o.details->>'rubro' as rubro, ${ES_UNA_SQL("o")} as una, ${OPERACION_DELICADA("o")} as neutro, coalesce(o.details->>'dom' = 'true' and not (o.details ? 'rubro'), false) as dom, o.user_id::text as uid, o.business_id as biz, b.name as negocio,
            case when o.details->>'cuenta' = 'silla' then (select m.user_id::text from business_members m where m.id = o.member_id and m.kind = 'renter' and m.status = 'active' and m.leaving is null) end as silla, to_char(o.scheduled_at at time zone c.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone c.timezone, 'FMMM/FMDD') as dia_en, to_char(o.scheduled_at at time zone c.timezone, 'FMHH12:MI AM') as hora,
            coalesce(u.first_name, '') as cliente, coalesce(o.details #>> '{svc,es}', '') as servicio, coalesce(nullif(o.details #>> '{svc,en}', ''), o.details #>> '{svc,es}', '') as servicio_en, o.deposit_cents as dep, p.status as pay,
            to_char((cp.proposed->>'ymd')::date, 'FMDD/FMMM') as alt_dia, to_char((cp.proposed->>'ymd')::date, 'FMMM/FMDD') as alt_dia_en, case when cp.proposed ? 'm' then to_char(make_time(((cp.proposed->>'m')::int / 60), ((cp.proposed->>'m')::int % 60), 0), 'FMHH12:MI AM') end as alt_hora
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id
       left join payments p on p.operation_id = o.id and p.kind = 'deposit'
       left join lateral (select proposed from change_proposals where operation_id = o.id order by id desc limit 1) cp on true
      where o.number = $1 and o.kind = 'appointment'`, [numero]).catch(() => ({ rows: [] }))).rows[0] ?? null;
}
/* 25 nov (LAUNCH e) · El día, la hora propuesta y el servicio salen en los dos idiomas (avisos › avisar pone el de quien lo recibe): antes «26/11» (día/mes) y el
   servicio en español también en un aviso en inglés. Guardián avisoUnIdioma. */
const diaBi = (es: string, en: string): Bi => ({ es, en });
const altBi = (d: { alt_dia: string | null; alt_dia_en: string | null; alt_hora: string | null }): Bi | string => (d.alt_dia && d.alt_hora ? { es: `${d.alt_dia} ${d.alt_hora}`, en: `${d.alt_dia_en} ${d.alt_hora}` } : "");
/* Doctores (4j · §3): cada aviso tiene su versión neutra (sin consultorio, servicio ni paciente); el que no la tiene no sale. */
const SAL_C: Record<string, string> = { cita_ok: "sal_cita_ok", cita_ok_dep: "sal_cita_ok", cita_no: "sal_cita_no", cita_alt: "sal_cita_alt", cita_exp: "sal_cita_exp", cita_rec: "sal_cita_rec", cita_alt_fin: "sal_cita_alt_fin", cita_sinmarcar: "sal_cita_sinmarcar", cita_sehizo: "sal_cita_sehizo", cita_sehizo2: "sal_cita_sehizo2", cita_dijo_si: "sal_cita_dijo_si", cita_equipo: "sal_cita_equipo", cita_equipo_no: "sal_cita_equipo_no", cita_hablada: "sal_cita_hablada",
  cita_prop: "sal_cita_prop", cita_prop_ret: "sal_cita_prop_ret", cita_pasada: "sal_cita_pasada", cita_por_asignar: "sal_cita_por_asignar", cita_biz_cx: "sal_cita_biz_cx", cita_noshow: "sal_cita_noshow", cita_noshow_fix: "sal_cita_noshow_fix", cita_dep_cobrado: "sal_dep_cobrado", cita_dep_no: "sal_dep_no",
  cita_chg_ok: "sal_cita_chg_ok", cita_chg_no: "sal_cita_chg_no" }; // DO-3 (S8) · el paciente cambia la hora sin cancelar
const SAL_N: Record<string, string> = { biz_cita_cx: "biz_sal_cx", biz_cita_alt_ok: "biz_sal_alt_ok", biz_cita_tarde: "biz_sal_tarde", biz_cita_sinmarcar: "biz_sal_sinmarcar", biz_cita_sehizo: "biz_sal_sehizo", biz_cita_sehizo2: "biz_sal_sehizo2", biz_cita_cliente_si: "biz_sal_cliente_si", biz_cita_dijo_si: "biz_sal_dijo_si", biz_cita_equipo: "biz_sal_equipo", biz_cita_hablada: "biz_sal_hablada", biz_cita_prop_no: "biz_sal_prop_no", biz_cita_prop_fin: "biz_sal_prop_no", biz_cita_chg: "biz_sal_chg", biz_cita_exp: "biz_sal_cita_exp", biz_cita_alt_fin: "biz_sal_cita_alt_fin", biz_cita_dep_no: "biz_sal_dep_no" };
// Profesionales (4l): al negocio nunca el trámite (los avisos que lo nombran tienen su versión sin {servicio}).
const PRO_N: Record<string, string> = { biz_cita_cx: "biz_pro_cx" }, PRO_UNA_N: Record<string, string> = { biz_cita_cx: "biz_pro_una_cx" };
const DICEN_DOM = new Set(["cita_ok", "cita_ok_dep", "cita_rec", "cita_chg_ok"]); // BEL-4
async function avisarCliente(numero: string, tpl: string, extra: Record<string, string | Bi> = {}, o: { unaVez?: string } = {}) {
  const d = await datos(numero);
  if (!d) return;
  if (d.rubro === "salud") { const t = SAL_C[tpl]; if (!t) return; tpl = t; }
  const { avisar } = await import("./avisos");
  const dev = extra.dev ?? "";
  await avisar(d.uid, tpl, { negocio: d.negocio, dia: diaBi(d.dia, d.dia_en), hora: horaDom(d.hora, d.dom && DICEN_DOM.has(tpl)), dep: money(d.dep), alt: altBi(d), ...extra, dev }, { href: `/cita/${numero}`, ref: ["appointment", numero], ...(o.unaVez ? { unaVez: o.unaVez } : {}) });
}
/* KC (24 dic) · La silla rentada: el depósito está en la cuenta de quien la renta, y es quien sabe si la cita se hizo. Estos avisos le llegan también, con la misma llave (una vez a cada persona). */
const TAMBIEN_SILLA = new Set(["biz_cita_sehizo", "biz_cita_sehizo2", "biz_cita_cliente_si", "biz_cita_dijo_si", "biz_cita_equipo", "biz_cita_sinmarcar", "biz_cita_hablada", "biz_cita_dep_no"]);
async function avisarNeg(numero: string, tpl: string, extra: VarsNegocio = {}, o: { unaVez?: string } = {}) {
  const d = await datos(numero);
  if (!d) return;
  const silla = TAMBIEN_SILLA.has(tpl) ? d.silla : null;
  if (d.rubro === "salud") { const t = SAL_N[tpl]; if (!t) return; tpl = t; }
  if (d.rubro === "pro" && PRO_N[tpl]) tpl = d.una ? PRO_UNA_N[tpl]! : PRO_N[tpl]!;
  const { avisarNegocio } = await import("./avisos");
  await avisarNegocio(d.biz, tpl, { cliente: d.cliente, servicio: d.neutro ? SIN_SERVICIO : d.servicio ? svcDom({ es: d.servicio, en: d.servicio_en || d.servicio }, d.dom) : "", dia: diaBi(d.dia, d.dia_en), hora: d.hora, dep: "", dinero: "", alt: altBi(d), ...extra }, { href: `/panel/${d.biz}/hoy?det=cita:${numero}`, ref: ["appointment", numero], ...(o.unaVez ? { unaVez: o.unaVez } : {}), ...(silla ? { tambien: silla } : {}) });
}
/* HGR-62 · «Listo» en Hogar y en Auto a domicilio: si el cliente no paga nada (la cubre su plan, vuelve por garantía o es gratis, sin nada más aprobado), el aviso no manda «antes de pagar». La misma cuenta que lib/cita-cubierta.ts. */
const avisoListo = async (opId: string, auto = false): Promise<string> => {
  const q = (await db().query<{ plan: boolean }>(`select o.details ? 'plan' as plan from operations o where o.id = $1::bigint and (o.details ? 'plan' or o.details ? 'warr' or o.details->>'gratis' = 'true') and coalesce(o.total_cents, 0) = 0 and coalesce(o.deposit_cents, 0) = 0
     and coalesce(o.counter_cents, 0) = 0 and not exists (select 1 from estimate_lines l where l.operation_id = o.id and l.decision = 'ok')`, [opId])).rows[0];
  return auto ? (q ? "cita_listo_dom_gratis" : "cita_listo_dom") : !q ? "cita_listo" : q.plan ? "cita_listo_plan" : "cita_listo_gratis";
};
/* Los avisos de una cita, para lib/citas-salidas.ts. */
export const AVISOS = { cliente: (n: string, tpl: string, x?: Record<string, string | Bi>, o?: { unaVez?: string }) => avisarCliente(n, tpl, x, o), negocio: avisarNeg };
/* 9v (quinta tanda) · {dev} con lo que de verdad pasó con la retención (soltarRetencion): se soltó, o la pasarela no la soltó todavía o ya la cobró; nunca «Te devolvemos» de lo que no se cobró. Si otro la movió antes («nada»), no se afirma. */
const devS = (s: Soltada, dep: number) => (dep && s.e !== "nada" ? soltadaO(s, { es: ` No se cobró nada: se soltó la retención de ${money(dep)} de tu tarjeta.`, en: ` Nothing was charged: the ${money(dep)} hold came off your card.` }) : "");

/* 25 nov (restos de la clase) · Lo que el panel le dice al negocio que llega tarde a responder una solicitud que ya venció: lo que está en la base con el
   depósito (vencerCitas ya intentó soltar la retención: soltarRetencion), nunca «se devolvió el depósito» sin mirar. Guardián devueltoSoloSiSalio (13). */
function vencidaPanel(o: Pick<Op, "dep" | "pay" | "amount" | "refunded">): Bi {
  const base = { es: "Pasó el tiempo para responder: la solicitud venció.", en: "The time to reply passed: the request expired." };
  if (!o.dep || !o.pay || o.pay === "failed") return base;
  const m = money(o.amount ?? o.dep);
  if (o.pay === "released") return { es: `${base.es} No se había cobrado nada: se soltó la retención de ${m} de su tarjeta.`, en: `${base.en} Nothing had been charged: the ${m} hold on their card was released.` };
  // Sin afirmar que el equipo tiene el aviso (aquí no se lee la alerta): solo lo que está en la base.
  if (o.pay === "held") return { es: `${base.es} No se había cobrado nada, pero la retención de ${m} de su tarjeta no se soltó todavía: se sigue soltando sola.`, en: `${base.en} Nothing had been charged, but the ${m} hold on their card has not been released yet: it keeps being released automatically.` };
  if (o.pay === "refunded") return { es: `${base.es} Se le devolvieron ${m} a su tarjeta.`, en: `${base.en} ${m} was refunded to their card.` };
  // Cobrado (o devuelto en parte): solo lo que está hecho.
  if (o.pay === "partially_refunded" && o.refunded) return { es: `${base.es} Del depósito de ${m} se le devolvieron ${money(o.refunded)}; el resto sigue cobrado.`, en: `${base.en} Of the ${m} deposit, ${money(o.refunded)} was refunded; the rest is still charged.` };
  return { es: `${base.es} El depósito de ${m} sigue cobrado.`, en: `${base.en} The ${m} deposit is still charged.` };
}
/* «Avísame si se libera una hora»: una cita de ese día se cayó; se avisa una vez a quien lo pidió (con esa persona o
   con cualquiera). */
export async function horaLibre(numero: string) {
  const o = (await db().query<{ biz: string; mid: string | null; ymd: string; negocio: string; rubro: string | null }>(
    `select o.business_id as biz, o.member_id::text as mid, (o.scheduled_at at time zone c.timezone)::date::text as ymd, b.name as negocio, o.details->>'rubro' as rubro
       from operations o join cities c on c.id = o.city_id join businesses b on b.id = o.business_id where o.number = $1`, [numero])).rows[0];
  if (!o || o.rubro === "salud") return;
  const L = (await db().query<{ id: string; uid: string }>(
    `update appointment_alerts set notified_at = now() where business_id = $1 and day = $2::date and removed_at is null and notified_at is null and (member_id is null or member_id = $3::uuid)
     returning id::text, user_id::text as uid`, [o.biz, o.ymd, o.mid])).rows;
  const { avisar } = await import("./avisos");
  const d = new Date(`${o.ymd}T12:00:00Z`);
  for (const a of L) await avisar(a.uid, "cita_libre", { negocio: o.negocio, dia: { es: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, en: `${d.getUTCMonth() + 1}/${d.getUTCDate()}` } }, { href: `/n/${o.biz}?tab=svc`, ref: ["appointment", numero] });
}

/* 21 dic (Auto D-3, cambio 21) · «Tu carro está entregado» (cita_entregada): una vez por cita (llave cita_entregada:<opId>), después de cobrarLiquidacion. Si hubo cobro
   con tarjeta, cobrarLiquidacion ya lo mandó con el monto cobrado (y reemplazó a «Pagado»): la marca deja que este no se sume. Sin cobro (se paga en el negocio), va aquí.
   Revisión de D (dinero) · Si queda una retención con monto por capturar (la captura falló: repararEstimados la reintenta), aquí NO se avisa «lo pagas en el
   negocio» ni se gasta la llave: el reintento que cobra manda este mismo aviso con el monto real (si nunca cobra, el cliente no lee que paga dos veces). */
async function avisarEntrega(opId: string, numero: string) {
  const porCobrar = await qAcceso({ sistema: "estimados" },
    `select 1 from payments where operation_id = $1::bigint and kind in ('estimate', 'extra') and status = 'held' and capture_target_cents > 0 limit 1`, [opId]);
  if (porCobrar.rowCount) return;
  // 23 dic (H-1b) · «Lo pagas en el negocio» solo si debe algo; si no, lo que pasó con su dinero (lib/cita-recibo.ts).
  const r = (await qAcceso<FilaRecibo>({ sistema: "estimados" }, RECIBOS_SQL, [[numero]])).rows[0]?.r ?? null;
  await avisarCliente(numero, "cita_entregada", { num: numero, monto: montoEntrega(r) }, { unaVez: `cita_entregada:${opId}` });
}

/* 21 dic (Auto D-3, cambio 24c) · «Listo aprox.»: la hora en que el taller calcula entregar el carro (operations.ready_at). Solo con el carro en el taller (in, est, work, xtra) y en
   el futuro (hasta 14 días); null la quita. Avisa (cita_eta) cuando CAMBIA, con la llave cita_eta:<opId>:<valor>:<n.º de aviso> y a lo más ETA_AVISOS veces por cita (el contador va en la cita,
   dentro de la misma transacción con candado; la llave lleva además ese número): un taller que la corrige cinco veces no manda cinco push. */
export const ETA_AVISOS = 3;
export async function citaEta(negocio: string, numero: string, cuando: { ymd: string; m: number } | null, actorId: string, alGuardar?: AlGuardar): Promise<ResC> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  if (cuando && !(/^\d{4}-\d{2}-\d{2}$/.test(String(cuando.ymd)) && Number.isInteger(cuando.m) && cuando.m >= 0 && cuando.m < 1440)) return no("Pon un día y una hora válidos.", "Enter a valid day and time.");
  let envio: { llave: string; hora: Bi } | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<ResC> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await leerCita(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    if (o.status !== "confirmed" || o.det?.rubro !== "auto" || !["in", "est", "work", "xtra"].includes(o.detail ?? "")) return no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    const freno = await frenoPorReclamo(c, o.id, "eta"); if (freno) return { ok: false, msg: freno }; // S-85
    const nuevo = cuando ? (await c.query<{ iso: string | null; ok: boolean; hora: string; dia_es: string; dia_en: string; hoy: boolean }>(
      `select t::text as iso, (t > now() and t < now() + interval '14 days') as ok, to_char(t at time zone $3, 'FMHH12:MI AM') as hora, to_char(t at time zone $3, 'FMDD/FMMM') as dia_es, to_char(t at time zone $3, 'FMMM/FMDD') as dia_en,
              (t at time zone $3)::date = (now() at time zone $3)::date as hoy
         from (select (($1::date + make_interval(mins => $2::int)) at time zone $3) as t) x`, [cuando.ymd, cuando.m, o.tz])).rows[0]! : null;
    if (nuevo && !nuevo.ok) return no("Pon una hora que todavía no pasó, dentro de los próximos 14 días.", "Pick a time that has not passed yet, within the next 14 days.");
    const antes = (await c.query<{ v: string | null; n: number }>(`select (extract(epoch from ready_at))::bigint::text as v, coalesce((details->>'eta_n')::int, 0) as n from operations where id = $1::bigint`, [o.id])).rows[0]!;
    const valor = nuevo ? (await c.query<{ v: string }>(`select (extract(epoch from $1::timestamptz))::bigint::text as v`, [nuevo.iso])).rows[0]!.v : null;
    if (valor === antes.v) return { ok: true }; // la misma hora: nada cambia, nada se avisa
    await c.query(`update operations set ready_at = $2::timestamptz, updated_at = now() where id = $1::bigint`, [o.id, nuevo?.iso ?? null]);
    await ev(c, o.id, nuevo ? "eta_set" : "eta_cleared", "member", actorId, nuevo ? { es: `Listo aprox. ${nuevo.hoy ? "" : `${nuevo.dia_es} `}${nuevo.hora}`, en: `Ready about ${nuevo.hoy ? "" : `${nuevo.dia_en} `}${nuevo.hora}` } : { es: "Quitó el «Listo aprox.»", en: "Removed “Ready about”" });
    if (nuevo && antes.n < ETA_AVISOS) {
      await c.query(`update operations set details = details || jsonb_build_object('eta_n', $2::int) where id = $1::bigint`, [o.id, antes.n + 1]);
      // La llave lleva el número de aviso (revisión de D, hallazgo 4): volver a una hora ya avisada (3:00 → 5:00 → 3:00) sí avisa; un reintento de la
      // misma acción no la repite porque «valor === antes.v» sale antes.
      envio = { llave: `cita_eta:${o.id}:${valor}:${antes.n + 1}`, hora: nuevo.hoy ? { es: nuevo.hora, en: nuevo.hora } : { es: `${nuevo.hora} del ${nuevo.dia_es}`, en: `${nuevo.hora} on ${nuevo.dia_en}` } };
    }
    return { ok: true };
  });
  const av = envio as { llave: string; hora: Bi } | null;
  if (r.ok && av) await avisarCliente(numero, "cita_eta", { hora: av.hora }, { unaVez: av.llave });
  return r;
}

/* Por qué se debe lo de cada una (lib/devolucion-sola.ts): entra en la misma sentencia que la vence. */
const VENCIO: Bi = { es: "La cita venció sin respuesta", en: "The booking expired without a reply" };
const SEG_VENCIO: Bi = { es: "No eligió a tiempo y se liberó la hora", en: "Did not choose in time and the time was released" };
const ALT_VENCIO: Bi = { es: "Venció la otra hora de la cita", en: "The booking's new time expired" };
/* {dev} del aviso a quien pagó: lo que de verdad pasó con su dinero, con espacio delante; vacío si no había ninguno. */
const devDe = (L: Awaited<ReturnType<typeof saldar>>): Bi | "" => { if (!L.length) return ""; const t = dineroCliente(L); return { es: ` ${t.es}`, en: ` ${t.en}` }; };

/* ── Vencer lo que nadie contestó (se llama al mirar la cita, el panel o la ficha; barato: índices parciales) ── */
let ultimoBarrido = 0;
let ultimaEntrada = 0; // la pasada por hora de borrarEntradas
export async function vencerCitas(f: { negocio?: string; userId?: string; numero?: string } = {}) {
  // Solicitudes sin respuesta: vencen a las `expires_h` o al llegar la hora.
  const venc = (await db().query<{ id: string; number: string }>(
    `with v as (update operations o set status = 'expired', updated_at = now()
      where o.kind = 'appointment' and o.status = 'pending' and o.respond_by < now() and coalesce(o.status_detail, '') <> 'seg'
        and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3)
      returning o.id, o.number), d as (${SE_DEBE_SQL("$4")}) select v.id::text, v.number from v`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null, JSON.stringify(VENCIO)])).rows;
  // Doctores · «No aceptan tu seguro»: la hora se guarda sp_seguro_guardar_h; si el paciente no elige, se libera (nunca queda tomada).
  const seg = (await db().query<{ id: string; number: string }>(
    `with v as (update operations o set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'seg_vencida', updated_at = now()
      where o.kind = 'appointment' and o.status = 'pending' and o.status_detail = 'seg' and o.respond_by < now()
        and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3)
      returning o.id, o.number), d as (${SE_DEBE_SQL("$4")}) select v.id::text, v.number from v`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null, JSON.stringify(SEG_VENCIO)])).rows;
  for (const x of seg) {
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'cancelled', 'system', $2::jsonb)`, [x.id, JSON.stringify({ es: "No eligió a tiempo: se liberó la hora", en: "Did not choose in time: the time was released" })]);
    const d = await datos(x.number);
    if (d) { const { avisar } = await import("./avisos"); await avisar(d.uid, "sal_cita_seg_fin", { dia: diaBi(d.dia, d.dia_en) }, { href: `/cita/${x.number}`, ref: ["appointment", x.number] }); }
    const L = await saldar(llaveSalida(x.number)); if (!L.length) await dicho(llaveSalida(x.number)); // Doctores no cobra depósito en la app: si hubo dinero, lo dice el barrido
  }
  // «Otra hora» sin respuesta del cliente en su plazo: no hay cita. Toma primero la cita y después la propuesta, como quien acepta: así no se traban, y si la persona la está
  // aceptando ahora mismo la deja para la vuelta siguiente.
  const alt = (await db().query<{ id: string; number: string }>(
    `with k as (select o.id from operations o join change_proposals p on p.operation_id = o.id
                 where o.kind = 'appointment' and o.status = 'change_proposed' and p.status = 'open' and p.side = 'business' and p.respond_by < now()
                   and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3) for update of o skip locked),
          w as (update change_proposals p set status = 'expired', answered_at = now() from k where p.operation_id = k.id and p.status = 'open' and p.side = 'business' and p.respond_by < now() returning k.id),
          v as (update operations o set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'alt_vencida', updated_at = now() from w where o.id = w.id and o.kind = 'appointment' returning o.id, o.number),
          d as (${SE_DEBE_SQL("$4")}) select v.id::text, v.number from v`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null, JSON.stringify(ALT_VENCIO)])).rows;
  // Cambio pedido por el cliente sin respuesta: la cita sigue como estaba.
  const chg = (await db().query<{ number: string }>(
    `update change_proposals p set status = 'expired', answered_at = now() from operations o
      where p.operation_id = o.id and o.kind = 'appointment' and p.status = 'open' and p.side = 'customer' and p.respond_by < now()
        and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3)
      returning o.number`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null])).rows;
  // La hora que propuso el negocio a una cita confirmada, sin respuesta: la cita sigue como estaba, y el negocio lo sabe.
  const prop = (await db().query<{ id: string; number: string }>(
    `update change_proposals p set status = 'expired', answered_at = now() from operations o
      where p.operation_id = o.id and o.kind = 'appointment' and o.status = 'confirmed' and p.status = 'open' and p.side = 'business' and p.respond_by < now()
        and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3)
      returning o.id::text, o.number`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null])).rows;
  for (const x of venc) {
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'expired', 'system', $2::jsonb)`, [x.id, JSON.stringify({ es: "Sin respuesta: venció", en: "No reply: expired" })]);
    const L = await saldar(llaveSalida(x.number));
    await avisarCliente(x.number, "cita_exp", { dev: devDe(L) }); await avisarNeg(x.number, "biz_cita_exp", { dinero: soloCobros(L.length ? dineroNegocio(L) : "") }); await dicho(llaveSalida(x.number)); await horaLibre(x.number);
  }
  for (const x of alt) {
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'alt_expired', 'system', $2::jsonb)`, [x.id, JSON.stringify({ es: "Venció la otra hora", en: "The new time expired" })]);
    const L = await saldar(llaveSalida(x.number));
    await avisarCliente(x.number, "cita_alt_fin", { dev: devDe(L) }); await avisarNeg(x.number, "biz_cita_alt_fin", { dinero: soloCobros(L.length ? dineroNegocio(L) : "") }); await dicho(llaveSalida(x.number)); await horaLibre(x.number);
  }
  for (const x of chg) await avisarCliente(x.number, "cita_chg_no");
  for (const x of prop) {
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'alt_expired', 'system', $2::jsonb)`, [x.id, JSON.stringify({ es: "No contestó la hora propuesta: la cita sigue igual", en: "Did not answer the proposed time: the booking stays as it was" })]);
    await avisarNeg(x.number, "biz_cita_prop_fin");
  }
  // Las citas confirmadas que nadie marcó (lib/citas-salidas.ts): la que se está mirando, ya; todas, en el barrido central (lib/barrido.ts).
  if (f.numero && (await db().query(`select 1 from operations where number = $1 and ($2::text is null or business_id = $2) and ($3::uuid is null or user_id = $3)`, [f.numero, f.negocio ?? null, f.userId ?? null])).rowCount) await barrerSalidas(AVISOS, f.numero).catch((e) => console.error(`[salidas] ${f.numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  // Recordatorios: a lo sumo una vez por minuto por proceso.
  if (Date.now() - ultimoBarrido > 60_000) { ultimoBarrido = Date.now(); await recordatorios().catch(() => undefined); await borrarNotas().catch(() => undefined); await borrarEntradas().catch(() => undefined); await olvidarNoLlego().catch((e) => console.error(`[no-llego] ${String((e as Error)?.message ?? e).slice(0, 200)}`)); await import("./total-escrito").then((t) => t.vencerTotales()).catch(() => undefined); await import("./ayuda-cita").then((a) => a.purgarFotosAyuda()).catch(() => undefined); }
}

/* Seguridad · S-36 · Lo privado de una cita de Doctores o Profesionales sale junto, en una sola sentencia: la nota, el motivo o la situación, el nombre del
   paciente y su edad (op_private) y, de los detalles, «para quién» y el seguro (queda solo si lo aceptaron). A los sp_notas_purga_dias (Configuración) de
   terminada, cancelada, vencida o no confirmada; la que no llega a cerrarse, a esos días después de los ESPERA_TOTAL_DIAS que se espera el total, contados
   desde la fecha de la cita. Lo de las inscripciones (niño, iglesia, otra persona) y la casa tiene su plazo y su barrido; del destinatario de un envío, solo la nota, al terminar.
   Por tandas, con su índice (0806), sin esperar por una cita que otro tiene tomada. Guardianes purgaPorRazon y loPrivadoDeLaCita. */
const ESPERA_TOTAL_DIAS = 30;
const DIAS_PRIVADO = cfgSql("sp_notas_purga_dias");
async function borrarNotas() {
  await qAcceso({ sistema: "barrido-citas" },
    `with z as (
       select p.operation_id from op_private p join operations o on o.id = p.operation_id
        where (p.note_enc is not null or p.answers_enc is not null or p.patient_enc is not null or p.patient_age is not null or p.purge_at is null or coalesce(p.reason, 'destinatario') <> 'destinatario')
          and coalesce(p.reason, '') not in ('nino', 'fe', 'casa', 'otro')
          and (case when o.kind = 'trip' then ${VIAJE_CUMPLIO} -- S-38 · el destinatario de una caja, con la regla de los datos de un viaje (lib/viaje-purga.ts)
                 else (o.status in ('done', 'cancelled', 'expired', 'declined') and coalesce(o.done_at, o.cancelled_at, o.updated_at) < now() - make_interval(days => ${DIAS_PRIVADO})) end
            or (o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed')
                and coalesce(o.scheduled_at, o.sent_at) < now() - make_interval(days => ${ESPERA_TOTAL_DIAS} + ${DIAS_PRIVADO})))
        order by p.operation_id limit 500 for update of p, o skip locked),
     d as (
       update operations o set details = (o.details - 'para' - 'seguro') || case when jsonb_typeof(o.details->'seguro') = 'object' and coalesce(o.details->'seguro'->>'kind', '') <> 'none'
                then jsonb_build_object('seguro', jsonb_build_object('acepta', coalesce((o.details->'seguro'->>'acepta')::boolean, false))) else '{}'::jsonb end
         from z where o.id = z.operation_id and o.details->>'rubro' in ('salud', 'pro') and (o.details ? 'para' or o.details ? 'seguro'))
     update op_private p set note_enc = null, answers_enc = null, near_enc = null, close_code = null, patient_enc = null, patient_age = null, interp = false, reason = case when p.reason = 'destinatario' then p.reason end, purge_at = now()
       from z where p.operation_id = z.operation_id`);
}

/* DO-3 · Doctores: un «No llegó» se guarda sp_nollego_meses (Configuración, 6 como mucho); después la cita queda «sin marcar», como la que nadie marcó: sin done_at y con su
   updated_at de entonces, para que no vuelva a parecer reciente. La marca no está en ningún otro sitio: la línea de tiempo y la auditoría, que no se borran, dicen «Cerrada». Índice 1081. */
async function olvidarNoLlego() {
  await db().query(`update operations set status = 'expired', status_detail = 'sinmarcar', done_at = null, details = details - 'nl'
    where id in (select o.id from operations o where o.kind = 'appointment' and o.details->>'rubro' = 'salud' and o.status = 'done' and o.status_detail = 'noshow'
                    and o.done_at < now() - make_interval(months => ${cfgSql("sp_nollego_meses")}) order by o.done_at limit 500 for update skip locked)`);
  await qAcceso({ sistema: "barrido-citas" }, `select salud_avisos_nollego_fuera()`); // S-121 · el aviso que la contaba se va con ella (1358)
}

/* Cómo entrar a la casa (la llave, el código): la copia de la cita (details.accesoNota) se borra a los mismos días de que termina, y con ella la de la urgencia
   de la que nació (form.acceso, por su número). Con su índice parcial (0581); por tandas, sin esperar por una cita que otro tiene tomada. La nota que la
   persona guardó en su casa (user_homes) es suya y se queda. Guardián direccionDelCliente. */
const DIAS_ENTRADA = `make_interval(days => ${cfgSql("sp_notas_purga_dias")})`;
async function borrarEntradas() {
  await db().query(
    `with p as (update operations o set details = o.details - 'accesoNota', updated_at = now()
                 where o.id in (select z.id from operations z where z.details->>'accesoNota' is not null and z.status in ('done', 'cancelled', 'expired', 'declined')
                                   and coalesce(z.done_at, z.cancelled_at, z.updated_at) < now() - ${DIAS_ENTRADA} order by coalesce(z.done_at, z.cancelled_at, z.updated_at) limit 500 for update skip locked)
                returning o.details#>>'{emer,num}' as num)
     update service_requests r set form = r.form - 'acceso', updated_at = now() from p where r.number = p.num and r.form ? 'acceso'`);
  // Lo que no llegó a ser cita (una urgencia que nadie tomó o se canceló) y los planes cancelados: tablas chicas, una vez por hora y por proceso.
  if (Date.now() - ultimaEntrada < 3600_000) return;
  ultimaEntrada = Date.now();
  await db().query(`update service_requests r set form = r.form - 'acceso', updated_at = now() where r.mode = 'em' and r.form->>'acceso' is not null and r.operation_id is null
                      and r.status not in ('sent', 'answered') and r.updated_at < now() - ${DIAS_ENTRADA}`);
  await db().query(`update plan_subscriptions s set access = null, updated_at = now() where s.status = 'cancelled' and s.access is not null and coalesce(s.cancelled_at, s.updated_at) < now() - ${DIAS_ENTRADA}`);
}

/* Recordatorios 24 h y 2 h antes, a quien lo pidió (Booking › Detalles), una vez cada uno. */
async function recordatorios() {
  for (const [k, desde, hasta] of [["rec24", "2 hours", "24 hours"], ["rec2", "0 minutes", "2 hours"]] as const) { // BEL-1 · «hoy» o «mañana» es el día de la ciudad de la cita, no cuántas horas faltan
    // 9n-4 · La visita de un plan (una cita de $0 que paga el plan) también recibe el suyo: el de 24 h es «Mañana es tu visita» con la franja de
    // llegada (plan_visita). Que sea de $0 no la deja fuera (nada aquí mira el dinero).
    // 24 dic (Belleza, regla 7) · La de un día u hora que el negocio cerró no recibe su recordatorio, salvo «La atiendo igual» (cierraA). No se marca: si después la atiende igual, le llega.
    const V = (await db().query<{ id: string; biz: string; mid: string | null; dur: number; det: Record<string, unknown>; ymd: string; hm: string }>(
      `select o.id::text, o.business_id as biz, o.member_id::text as mid, coalesce(o.duration_min, 30) as dur, o.details as det, (o.scheduled_at at time zone ci.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hm
         from operations o join cities ci on ci.id = o.city_id
        where o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') = '' and coalesce((o.details->>'sms')::boolean, true)
          and not (o.details ? $1) and o.scheduled_at > now() + $2::interval and o.scheduled_at <= now() + $3::interval and o.confirmed_at < now() - interval '10 minutes'`, [k, desde, hasta])).rows;
    const van: string[] = [];
    for (const o of V) if (!(await cierraA(db(), o, o.ymd, hm2m(o.hm)))) van.push(o.id);
    if (!van.length) continue;
    const L = (await db().query<{ number: string; plan: boolean; hoy: boolean; h1: string; h2: string }>(
      `update operations o set details = o.details || jsonb_build_object('${k}', now()), updated_at = now()
        from cities ci
        where ci.id = o.city_id and o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') = '' and coalesce((o.details->>'sms')::boolean, true)
          and not (o.details ? '${k}') and o.scheduled_at > now() + interval '${desde}' and o.scheduled_at <= now() + interval '${hasta}'
          and o.confirmed_at < now() - interval '10 minutes' and o.id = any($1::bigint[])
        returning o.number, coalesce(o.details->>'k', '') = 'plan' as plan, (o.scheduled_at at time zone ci.timezone)::date = (now() at time zone ci.timezone)::date as hoy,
                  to_char(o.scheduled_at at time zone ci.timezone, 'FMHH12:MI AM') as h1, to_char((o.scheduled_at + make_interval(mins => greatest(30, coalesce(o.duration_min, 120)))) at time zone ci.timezone, 'FMHH12:MI AM') as h2`, [van])).rows;
    for (const x of L) {
      if (k === "rec24" && !x.hoy && x.plan && x.h1) await avisarCliente(x.number, "plan_visita", { franja: { es: `${x.h1} y las ${x.h2}`, en: `${x.h1} and ${x.h2}` } });
      else await avisarCliente(x.number, "cita_rec", { cuando: x.hoy ? { es: "hoy", en: "today" } : { es: "mañana", en: "tomorrow" } });
    }
  }
}

/* ── El negocio responde ── */
export type PasoCita = "sehizo" | "nosehizo" | "confirmar" | "otra" | "nopuedo" | "llego" | "nollego" | "terminada" | "noseguro"
  // Auto y Hogar (Fase 4 · 4c): recibido · en camino · llegué · empezar · listo · entregado · no había nadie.
  | "recibido" | "camino" | "llegue" | "empezar" | "listo" | "entregado" | "nadie"
  // BEL-10 · «Me equivoqué»: deshace «No llegó» o «No había nadie» en los primeros minutos (lib/cita-no-llego.ts).
  | "deshacer";
/* 21 dic (Auto D-3, cambio 5) · `millas`: el millaje de entrada que el taller anota al recibir el carro (opcional). Sale por registrarMillaje (lib/vehiculos.ts, la
   única puerta): resuelve el vehículo por la cita de ESTE negocio y no dice nada de él; una cita sin vehículo lo guarda solo en la cita (details.mi_in). */
/* Lo que el negocio se queda del depósito: lo que de verdad se cobró, menos lo devuelto. */
const seQueda = (o: Pick<Op, "pay" | "amount" | "dep" | "refunded">) => o.pay === "captured" || o.pay === "partially_refunded" ? Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0)) : 0;
const QUEDA_BI = (n: number): Bi => ({ es: ` El depósito de ${money(n)} se lo queda el negocio. Si no fue así, pide ayuda desde tu cita.`, en: ` The business keeps the ${money(n)} deposit. If that is not right, ask for help from your booking.` });
export async function citaPaso(negocio: string, numero: string, paso: PasoCita, actorId: string, alGuardar?: AlGuardar, millas?: number | null, cierre?: Cierre | null, ausencia?: import("./no-pude-entrar").Ausencia | null, relevo = false): Promise<ResC> { // relevo (E-4): «No puedo» porque quien la llevaba se va; vale también mientras el paciente elige
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  await vencerCitas({ negocio, numero });
  // E-6 · Cerrar cobra ANTES de la transacción: quien no lleva «Hoy y pedidos» se queda aquí.
  if (paso === "nollego" || paso === "nadie" || paso === "entregado" || paso === "terminada") {
    if (actorId) {
      const q = await quienCita(db(), negocio, actorId, { mid: (await db().query<{ m: string | null }>(`select member_id::text as m from operations where business_id = $1 and number = $2`, [negocio, numero])).rows[0]?.m ?? null });
      if (q !== "todo" && !(q === "mia" && PASOS_SUYOS.has(paso))) return no("Esa cita no existe.", "That booking does not exist.");
    }
    await cobrarAntesDeCerrar({ negocio, numero });
  }
  let despues: (() => Promise<void>) | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<ResC> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await leerCita(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    // E-6 · ¿Quién la mueve? Se mira aquí, con la cita ya bloqueada: si se la pasaron a otra persona o perdió su puesto hace un segundo, no entra. Sin actor es el sistema.
    const quien = actorId ? await quienCita(c, negocio, actorId, o) : "todo";
    if (!quien) return no("Esa cita no existe.", "That booking does not exist.");
    if (quien === "mia") {
      if (!PASOS_SUYOS.has(paso)) return no("Eso lo marca quien lleva «Hoy y pedidos».", "Whoever has “Today and orders” marks that.");
      if (paso === "llego" && o.mins_to > LLEGUE_ANTES_MIN) return no(`Todavía es temprano: marca «Ya llegó» desde 1 hora antes de las ${horaL(hm2m(o.hm))}.`, `It is still early: mark “They are here” from 1 hour before ${horaL(hm2m(o.hm))}.`);
    }
    const ya = no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    // Doctores: «No aceptamos su seguro» — la hora queda guardada (Configuración · sp_seguro_guardar_h) y el paciente elige (seguir sin seguro, otro seguro u otro consultorio).
    if (paso === "noseguro") {
      const sg = o.det?.seguro as { kind?: string; pagoSin?: boolean } | undefined;
      if (o.det?.rubro !== "salud" || o.status !== "pending" || o.detail || !sg || sg.kind === "none" || sg.pagoSin) return ya; // pagoSin: ya eligió pagar sin seguro
      await c.query(`update operations set status_detail = 'seg', respond_by = now() + make_interval(hours => ${cfgSql("sp_seguro_guardar_h")}), answered_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "declined", "member", actorId, { es: "No aceptan su seguro: elige el paciente", en: "Insurance not accepted: the patient chooses" });
      despues = async () => { await avisarSeg(numero); };
      return { ok: true };
    }
    // CIT-3 · Si el consultorio cerró esa hora mientras el paciente elegía, «No puedo» es la salida.
    if (o.detail === "seg" && !(paso === "nopuedo" && (relevo || (await cierraA(c, o, o.ymd, hm2m(o.hm)))))) { const h = await valor("sp_seguro_guardar_h"); return no(`El paciente está eligiendo qué hacer (hasta ${h} h).`, `The patient is choosing what to do (up to ${h} h).`); }
    if (paso === "confirmar" || paso === "nopuedo") {
      // H-1b · «No puedo» vale también mientras el cliente decide si le sirve la otra hora: se cierra la propuesta y sigue el mismo camino (la retención se suelta y la hora queda libre).
      const ok = paso === "confirmar", alt = !ok && o.status === "change_proposed";
      if (o.status !== "pending" && !alt) return o.status === "expired" ? { ok: false, msg: vencidaPanel(o) } : ya;
      if (ok && (await porAsignar(c, o))) return SIN_QUIEN; // E-4 · primero se dice quién la atiende
      if (ok && (await cierraA(c, o, o.ymd, hm2m(o.hm)))) return { ok: false, msg: YA_CIERRA.negocio }; // CIT-3 · cerró ese día después de que se la pidieran
      if (ok && !(await puedeAtenderla(c, o))) return no("Quien atendería esta cita no tiene su licencia al día para esa fecha: no se puede confirmar. Renuévala en Licencias o usa «No puedo».", "The license of whoever would take this booking is not current for that date: it cannot be confirmed. Renew it in Licenses or use “Can’t”.");
      if (alt) await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and side = 'business' and status = 'open'`, [o.id]);
      await c.query(`update operations set status = $2, answered_at = now(), confirmed_at = case when $2 = 'confirmed' then now() end, status_detail = null, updated_at = now(),
                            details = case when $2 = 'confirmed' and deposit_cents > 0 then details || '{"depPorDecir":"nuevo"}'::jsonb else details end where id = $1::bigint`, [o.id, ok ? "confirmed" : "declined"]);
      await ev(c, o.id, ok ? "accepted" : "declined", actorId ? "member" : "system", actorId || null); // E-4 · "" = lo dijo el sistema (barrerRelevos)
      if (!ok) await (await import("./solicitudes")).reabrirPresupuesto(c, o.id, negocio); // HGR-20 · la persona elige a otro de los que le contestaron
      if (!ok) await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "No puede tomar la cita (el negocio)", en: "Cannot take the booking (the business)" }, por: "business", actorId: null });
      despues = ok
        // 24 dic · Con depósito, el aviso sale de lo que pasó con el cobro; si no salió, el barrido lo reintenta y lo dice (lib/cita-deposito.ts).
        ? async () => { if (!o.dep) return avisarCliente(numero, "cita_ok"); await cobrarOperacion(o.id); await (await import("./cita-deposito")).decirDeposito(numero); }
        : async () => { const L = await saldar(llaveSalida(numero)); await avisarCliente(numero, "cita_no", { dev: devDe(L) }); await dicho(llaveSalida(numero)); await horaLibre(numero); };
      return { ok: true };
    }
    if (paso === "otra") {
      if (o.status !== "pending") return ya;
      // La siguiente hora libre de esa persona después de la pedida (prototipo: el negocio no elige la hora).
      const x = await contexto(c, negocio, CON_CITA); if (!x) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE
      const G = await gente(c, x, enteroONulo(o.det?.svcId)), p = G.find((z) => z.id === o.mid);
      if (!p) return no("Esa persona ya no recibe citas. Usa «No puedo».", "That person no longer takes bookings. Use “Can’t”.");
      const occ = await ocupadas(c, x, o.id), i0 = Math.round((Date.parse(o.ymd) - Date.parse(x.hoy)) / 864e5), m0 = hm2m(o.hm);
      let alt: { i: number; m: number } | null = null;
      const hogar = aDom(o.det);
      for (let i = Math.max(0, i0); i < DIAS && !alt; i++) { const h = huecos(x, [p], i, o.dur, o.buf, occ).find((z) => z.free && (i > i0 || z.m > m0) && (!hogar || z.m % 120 === 0)); if (h) alt = { i, m: h.m }; }
      if (!alt && p.lic != null && p.lic < DIAS) return no("No hay otra hora libre mientras su licencia esté al día. Renuévala en Licencias o usa «No puedo».", "There is no other open time while their license is current. Renew it in Licenses or use “Can’t”.");
      if (!alt) return no("No hay otra hora libre en los próximos 14 días. Usa «No puedo».", "There is no other open time in the next 14 days. Use “Can’t”.");
      const ymd = fecha(x.hoy, alt.i);
      const hasta = await abrirPropuesta(c, { id: o.id, ymd, m: alt.m, member: o.mid, tz: o.tz, actorId });
      await c.query(`update operations set status = 'change_proposed', answered_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "change_proposed", "member", actorId, { es: `Propusiste ${ymd.slice(8)}/${Number(ymd.slice(5, 7))} a las ${horaL(alt.m)}`, en: `You proposed ${Number(ymd.slice(5, 7))}/${ymd.slice(8)} at ${horaL(alt.m)}` });
      despues = async () => { const h = limiteAviso(hasta); await avisarCliente(numero, "cita_alt", { dev: { es: ` Tienes hasta las ${h.es}.`, en: ` You have until ${h.en}.` } }); }; // la cola {dev} (0594)
      return { ok: true };
    }
    if (paso === "deshacer") {
      const d = await deshacerNoLlego(c, o.id); if (!d.ok) return d;
      if (o.det?.rubro === "salud") await ev(c, o.id, "reopened", "member", actorId, { es: "Se abrió otra vez", en: "Reopened" }); // como «Cerrada»: lo que no se borra no dice que faltó
      else await ev(c, o.id, "noshow_undone", "member", actorId, { es: "Corrigió que no llegó: la cita sigue", en: "Corrected the no-show: the booking stands" });
      despues = async () => { await avisarCliente(numero, "cita_noshow_fix"); };
      return { ok: true };
    }
    if (o.status !== "confirmed") return ya;
    if (await porAsignar(c, o)) return SIN_QUIEN; // E-4 · ni «Llegó» ni «No llegó» (que se queda el depósito) sin decir quién la atendía
    const freno = await frenoPorReclamo(c, o.id, paso); if (freno) return { ok: false, msg: freno }; // S-85 · en un solo lugar, para todos los pasos de una cita confirmada
    // ── Auto y Hogar: la cita o la visita en curso (status_detail road → in → work → ready → done; noshow). ──
    const rubro = o.det?.rubro as string | undefined;
    /* KC (24 dic) · «Sí, se hizo», cuando ya pasó y nadie la marcó: el negocio la deja donde la dejaría el paso que no tocó, y de ahí sigue el camino de siempre. En el local, atendida o
       recibida; a domicilio, terminada (o donde está el trabajo, si falta el estimado: sin medida o con el precio abierto, S-107); Profesionales, pasó la consulta. */
    if (paso === "sehizo") {
      if (!["", "road"].includes(o.detail ?? "")) return ya;
      if (o.fin < PREGUNTA_MIN) return no(`Podrás decirlo ${PREGUNTA_MIN} minutos después de terminar la cita.`, `You can say it ${PREGUNTA_MIN} minutes after the booking ends.`);
      if ((rubro === "auto" || rubro === "hogar") && aDom(o.det)) {
        const falta = sinPrecio(o.det) && !(await c.query(`select 1 from estimates where operation_id = $1::bigint and status = 'answered'`, [o.id])).rowCount;
        await c.query(`update operations set status_detail = $2, updated_at = now() where id = $1::bigint`, [o.id, falta ? "in" : "ready"]); await cerrarCambio(c, o.id);
        await ev(c, o.id, falta ? "arrived" : "ready", "member", actorId, { es: "Dijiste que sí se hizo", en: "You said it happened" });
        if (!falta) despues = async () => { await avisarCliente(numero, await avisoListo(o.id, rubro === "auto")); };
        return { ok: true };
      }
      if (rubro === "pro") { await c.query(`update operations set status_detail = 'consulted', updated_at = now() where id = $1::bigint`, [o.id]); await cerrarCambio(c, o.id); await ev(c, o.id, "consulted", "member", actorId, { es: "Pasó la consulta", en: "Consultation done" }); return { ok: true }; }
      paso = rubro === "auto" ? "recibido" : "llego";
    }
    /* KC (24 dic) · «No se hizo», cuando no le queda otro paso que marcar (el taller, a domicilio pasada su hora, o el cliente ya dijo que sí): se guarda y la tiene el equipo desde ahora. Ni se devuelve ni se
       cierra sola. Tocarlo dos veces no repite nada. */
    if (paso === "nosehizo") {
      if (!["", "road"].includes(o.detail ?? "") || (await c.query(`select 1 from help_requests where operation_id = $1::bigint and reason = 'noatendio'`, [o.id])).rowCount) return ya;
      if (o.fin < PREGUNTA_MIN) return no(`Podrás decirlo ${PREGUNTA_MIN} minutos después de terminar la cita.`, `You can say it ${PREGUNTA_MIN} minutes after the booking ends.`);
      if (!(await negocioDiceQueNo(c, o.id))) return { ok: true };
      await ev(c, o.id, "team_review", "member", actorId, { es: "El negocio dice que no se hizo: la revisa el equipo de To'Latino", en: "The business says it did not happen: the To'Latino team reviews it" });
      // Si se corta aquí, la pasada de cada hora abre la alerta y avisa.
      despues = async () => { await (await import("./cita-silencio")).pasarAlEquipo(AVISOS, numero).catch((e) => console.error(`[al equipo] ${numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)); };
      return { ok: true };
    }
    // El cliente ya dijo que sí se hizo: «No llegó» o «No había nadie» le quitarían el depósito contra lo que dijo. Si no están de acuerdo, decide el equipo.
    if ((paso === "nollego" || paso === "nadie") && ["", "road"].includes(o.detail ?? "") && yaDijeron(o.det) === "si") return no("El cliente dice que sí se hizo. Si no fue así, toca «No se hizo» y lo revisa el equipo de To'Latino.", "The customer says it happened. If it did not, tap “It did not happen” and the To'Latino team reviews it.");
    // Y si ya la tiene el equipo (nadie contestó, o el negocio dijo «No se hizo»), «No llegó» cerraría su revisión y abriría otra salida para el mismo depósito.
    if ((paso === "nollego" || paso === "nadie") && enManosDelEquipo(o.det, o.detail)) return no("Esta cita la revisa el equipo de To'Latino. Mientras tanto, el dinero no se mueve.", "The To'Latino team is reviewing this booking. Meanwhile, the money does not move.");
    if (["recibido", "camino", "llegue", "empezar", "listo", "entregado", "nadie"].includes(paso)) {
      if (rubro !== "auto" && rubro !== "hogar") return ya;
      const pasa = async (detalle: string, kind: string, nota?: Bi) => { await c.query(`update operations set status_detail = $2, updated_at = now() where id = $1::bigint`, [o.id, detalle]); await cerrarCambio(c, o.id); await ev(c, o.id, kind, "member", actorId, nota); };
      let d = o.detail ?? "";
      const dom = aDom(o.det), autoDom = dom && rubro === "auto";
      // Seguridad · S-87 · Cuándo vale cada uno lo dice llegadaPuede (citas-salidas): «Voy en camino» y «Llegué», hasta 60 minutos después de la franja (Configuración · llegue_tope_min).
      if (paso === "camino") { if (!dom || d) return ya;
        const espera = llegadaPuede(o, "camino"); if (espera) return { ok: false, msg: espera };
        await pasa("road", "on_the_way");
        const enFranja = o.fin < 0 && !o.det?.emer; // pasada la franja, o en una urgencia, el aviso no promete la franja
        despues = async () => { await avisarCliente(numero, autoDom ? "cita_camino_auto" : "cita_camino", enFranja && !autoDom ? { dev: { es: " Llega dentro de tu franja.", en: " They arrive within your window." } } : {}); }; return { ok: true }; }
      if (paso === "llegue") { if (!dom || !["", "road"].includes(d)) return ya;
        const espera = llegadaPuede(o, "llegue"); if (espera) return { ok: false, msg: espera };
        // En una urgencia avisa em_dice (urgencia-otra › avisarLlego, con «busca a otro»); en las demás, cita_llego. Un toque, un aviso.
        await pasa("in", "arrived"); despues = async () => { if (o.det?.emer) await (await import("./urgencia-otra")).avisarLlego(numero); else await avisarCliente(numero, "cita_llego"); }; return { ok: true }; }
      if (paso === "recibido") { if (rubro !== "auto" || dom || d) return ya;
        const mi = millas == null || String(millas).trim() === "" ? null : Math.round(Number(millas));
        if (mi != null && !(Number.isFinite(mi) && mi >= 0 && mi <= 2_000_000)) return no("El millaje no es válido.", "The mileage is not valid.");
        await pasa("in", "received");
        if (mi != null) {
          await c.query(`update operations set details = details || jsonb_build_object('mi_in', $2::int) where id = $1::bigint`, [o.id, mi]);
          // Un fallo del odómetro nunca tumba el «recibí el carro»: va en su punto de guardado.
          await c.query("savepoint mi_taller");
          try { await (await import("./vehiculos")).registrarMillaje(c, { negocio, opNum: numero }, mi, "taller"); await c.query("release savepoint mi_taller"); }
          catch { await c.query("rollback to savepoint mi_taller"); }
        }
        despues = async () => { await avisarCliente(numero, "cita_recibido"); }; return { ok: true };
      }
      if (paso === "empezar") {
        if (d !== "in") return ya;
        // Un servicio con estimado (diagnóstico, visita, «desde», se cotiza…) no empieza sin el OK del cliente (4d).
        const k = (o.det as { k?: string } | null)?.k ?? (await c.query<{ k: string | null }>(`select svc_kind as k from items where id = $1::bigint`, [enteroONulo(o.det?.svcId)])).rows[0]?.k; // la forma que se copió al reservar
        if (conEstimado(rubro, k)) return no("Primero manda el estimado: nada se hace sin su OK.", "Send the estimate first: nothing is done without their OK.");
        await pasa("work", "started");
        if (rubro === "auto") despues = async () => { await avisarCliente(numero, "cita_trabajando", {}, { unaVez: `cita_trabajando:${o.id}` }); };
        return { ok: true };
      }
      // 24 dic · Pidió parar y el equipo la tiene: también la termina con «algo más» sin contestar, que se cierra como que no (abajo).
      const parado = paso === "listo" && ["work", "xtra"].includes(d) && !!(o.det?.sm as { pide?: string } | undefined)?.pide; if (parado) d = "work";
      if (paso === "listo") { if (!["in", "work"].includes(d)) return ya;
        // H-1a · Reservada sin decir la medida o las horas: el cliente solo vio el mínimo. Sin un estimado contestado no hay precio que cerrar.
        if (sinPrecio(o.det) && !(await c.query(`select 1 from estimates where operation_id = $1::bigint and status = 'answered'`, [o.id])).rowCount) return no("Primero manda el estimado: el precio de esta cita está por confirmar.", "Send the estimate first: the price for this booking is still to be confirmed.");
        // 24 dic · Había pedido parar y al final lo terminó: deja de tenerla el equipo. Lo que esperaba al cliente cuenta como que no: se cierra solo con lo aprobado.
        if (parado) { await c.query(`update estimate_lines set decision = 'no', decided_at = now() where operation_id = $1::bigint and is_extra and decision is null`, [o.id]);
          await c.query(`update operations set details = (details - 'ee') #- '{sm,pide}' where id = $1::bigint`, [o.id]); }
        await pasa("ready", "ready"); despues = async () => { await avisarCliente(numero, rubro === "auto" && !dom ? "cita_listo_auto" : await avisoListo(o.id, autoDom)); }; return { ok: true }; }
      if (paso === "entregado") {
        // 31 dic · Dijo que no había llegado nadie y el negocio, que sí estuvo: primero el aviso de cierre, con su plazo, y se cierra sola (citas-salidas › cerrarListas).
        if (d === "ready" && (await c.query(`select 1 from operations o where o.id = $1::bigint and ${NADIE_FRENA}`, [o.id])).rowCount) return no("El cliente dijo que no había llegado nadie. Antes de cerrar la visita le avisamos: si no dice nada en su plazo, se cierra sola.", "The client said nobody had come. We let them know before the visit closes: if they say nothing in time, it closes on its own.");
        const falta = d === "ready" ? await depositoPendiente(c, o.id) : null;
        if (falta) return { ok: false, msg: falta };
        if (d !== "ready" || !(await cerrarCita(c, o.id))) return ya; // D4 · cierra y deja su total final (lib/cita-cierre.ts)
        await ev(c, o.id, "done", "member", actorId, rubro === "auto" && !dom ? { es: "Entregó el carro", en: "Car handed back" } : { es: "Terminó la visita", en: "Visit finished" });
        await planLiquidar(c, o.id, "member", actorId);
        if (esComoPago(cierre?.pago)) await marcarPagoLocal(c, o.id, cierre.pago, actorId); // D5 · si no quedaba nada por pagar en persona, no anota nada
        await (await import("./recordatorios-veh")).alEntregar(c, o.id); // D-4 · recordatorios del carro, en la misma transacción (cambio 18)
        despues = async () => { await cobrarLiquidacion(o.id); if (rubro === "auto") await avisarEntrega(o.id, numero); };
        return { ok: true };
      }
      // No había nadie (a domicilio): ya marcó «Llegué», esperó al cliente y todavía es a tiempo; el depósito sigue la regla de cancelar tarde. Una visita aprobada se termina o va por la Ayuda.
      if (!dom || !["", "road", "in", "est", "work", "xtra", "ready"].includes(d)) return ya;
      const espera = llegadaPuede(o, "nadie"); if (espera) return { ok: false, msg: espera };
      const falta = await depositoPendiente(c, o.id); if (falta) return { ok: false, msg: falta };
      const puesto = await (await import("./cita-cierre")).mostradorPuesto(c, o.id); if (puesto) return puesto;
      // 24 dic · El cliente avisó que no estaría y dejó cómo entrar: hay que decir por qué no se pudo, con foto y habiendo llamado. Si contesta, lo revisa el equipo.
      const E = avisoAusente(o.det) ? await import("./no-pude-entrar") : null, aus = E ? await E.anotarAusencia(c, o.id, actorId, ausencia) : null;
      if (aus && !aus.ok) return aus;
      await c.query(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
      await cerrarCambio(c, o.id);
      const queda = seQueda(o), vuelve = depVuelve(rubro, !!aus?.ok); // S-134
      const que = aus?.ok ? { es: `No se pudo entrar: ${aus.motivo.es}`, en: `Could not get in: ${aus.motivo.en}` } : { es: "No había nadie", en: "Nobody home" };
      await ev(c, o.id, "noshow", "member", actorId, queda ? vuelve ? { es: `${que.es} · el depósito de ${money(queda)} vuelve al cliente`, en: `${que.en} · the ${money(queda)} deposit goes back to the customer` } : { es: `${que.es} · el depósito de ${money(queda)} está en revisión mientras puede contestar`, en: `${que.en} · ${money(queda)} deposit under review while they can reply` } : que);
      // 24 dic (S-88, decisión KA) · La visita de un plan ya está pagada: la primera del mes se repone y la siguiente cuenta como hecha (lib/planes.ts › reponerVisita).
      const P = typeof o.det?.plan === "string" ? await import("./planes") : null, rep = P ? await P.reponerVisita(c, o.id, "nadie") : null;
      if (P && rep) { despues = async () => { await P.avisarReposicion(numero, rep, "nadie"); }; return { ok: true }; } // sin depósito propio: reclama por la Ayuda del plan («Sí estaba en casa»)
      // S-104 · La misma espera que «No llegó»: puede contestar «Sí estuve» y hasta entonces el depósito no es de nadie.
      const hasta = await abrirEspera(c, o.id, o.detail);
      despues = async () => { if (E && aus?.ok) await avisarCliente(numero, "cita_noentro", E.avisoNoEntro(aus, dineroEspera(hasta, queda, vuelve ? "vuelve" : "ausente"))); else { const v = { dinero: dineroEspera(hasta, queda, "casa") }; await avisarCliente(numero, autoDom ? "cita_nadie_auto" : "cita_nadie", v); } };
      return { ok: true };
    }
    // Un solo cierre: Auto y Hogar terminan con «entregado» o «recibí», nunca con los pasos de Belleza (el total y la liquidación van ahí).
    // AUT-19 (24 dic) · Salvo «No llegó» en el taller: el cliente no trajo el carro. Nada se hizo ni se liquida; es la misma espera, el mismo «Sí fui» y el mismo «Me equivoqué» de abajo.
    const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det) && !o.det?.emer;
    if ((rubro === "auto" || rubro === "hogar") && !noTrajo) return no("Esta cita se cierra cuando la entregas, no así.", "This booking closes when you hand it over, not this way.");
    if (paso === "llego") { if (o.detail || o.det?.rubro === "pro") return ya; // Profesionales marca «Pasó la consulta» (total-escrito › pasoPro)
      // Seguridad · S-70 · Antes de su momento no: atenderla quita la cancelación. Para adelantarla está «Proponer otra hora»: la persona la acepta y la cita se mueve.
      const h = await yaEsHora(c, { op: o.id, paso: "llego", que: "hecho" });
      if (!h.vale) return { ok: false, msg: { es: `${h.msg.es} Para empezar antes, propónle otra hora.`, en: `${h.msg.en} To start earlier, propose another time.` } };
      await c.query(`update operations set status_detail = 'live', updated_at = now() where id = $1::bigint`, [o.id]); await cerrarCambio(c, o.id); await ev(c, o.id, "arrived", "member", actorId); return { ok: true }; }
    if (paso === "nollego") {
      if (o.detail) return ya;
      const h = await yaEsHora(c, { op: o.id, paso: "nollego", que: "falto" }); if (!h.vale) return { ok: false, msg: h.msg }; // S-70 · nunca antes de la hora
      // Contestado su «No me atendieron» y mientras puede pedir la revisión, tampoco «No llegó»: le quitaría el depósito. Abierto o en revisión ya lo paró frenoPorReclamo.
      if ((await c.query(`select 1 from help_requests where operation_id = $1::bigint and reason = 'noatendio' and status <> 'resolved'`, [o.id])).rowCount) return no("El cliente dijo que llegó y ya le contestaste. Si no pide que To'Latino lo revise, la cita se cierra sola.", "The client said they came and you already replied. If they don't ask To'Latino to review it, the booking closes on its own.");
      // La tolerancia que se le dijo al cliente (citaVista › tol) y, si avisó que va tarde, los minutos que avisó.
      const pro = o.det?.rubro === "pro", dicho = o.tol + Math.max(0, Math.min(60, Number(o.det?.late) || 0)), espera = pro ? Math.max(dicho, await valor("pro_nollego_min")) : dicho, desde = horaL((hm2m(o.hm) + espera) % 1440);
      if (o.pasan < espera) return no(`Espera hasta las ${desde}: es el tiempo que se le dijo al cliente.`, `Wait until ${desde}: that is the time the customer was told.`);
      const falta = await depositoPendiente(c, o.id); if (falta) return { ok: false, msg: falta }; // lo retenido se cobra antes (cobrarAntesDeCerrar): al cliente nunca se le dice «nada» y se le cobra después
      await c.query(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
      if (pro) { // no gasta la cuota del plan gratis (vuelve si dice «Sí estuve»), y el cliente lo sabe en el momento
        await c.query(`update operations set details = details || jsonb_strip_nulls(jsonb_build_object('qmes', free_quota_month)), free_quota_month = null where id = $1::bigint`, [o.id]);
        despues = async () => { await avisarCliente(numero, esUna(o.det) ? "pro_una_nollego" : "pro_nollego"); };
      }
      await cerrarCambio(c, o.id);
      // POR-8 (23 dic) · Al cliente se le dice que marcaron que no llegó, qué pasó con su depósito y cómo reclamar.
      const queda = seQueda(o);
      if (rubro === "salud") await ev(c, o.id, "done", "member", actorId, { es: "Cerrada", en: "Closed" }); // la línea de tiempo no se borra y esta marca sí (olvidarNoLlego)
      else await ev(c, o.id, "noshow", "member", actorId, queda ? { es: `No llegó · el depósito de ${money(queda)} está en revisión mientras puede contestar`, en: `No-show · ${money(queda)} deposit under review while they can reply` } : undefined);
      if (!pro) { // S-104 · puede contestar «Sí fui»; hasta entonces el depósito no es de nadie
        const hasta = await abrirEspera(c, o.id, o.detail);
        despues = async () => { const v = { dinero: dineroEspera(hasta, queda, bellDom(o.det) ? "casa" : "local") }; await avisarCliente(numero, bellDom(o.det) ? "cita_nadie" : "cita_noshow", v); }; // un aviso por cada vez que se marca: el paso solo pasa una vez
      }
      return { ok: true };
    }
    if (o.detail !== "live") return ya;
    const falta = await depositoPendiente(c, o.id);
    if (falta) return { ok: false, msg: falta };
    const banco = cierre?.final == null ? 0 : Number((await c.query<{ n: number | null }>(`select cita_banco($1::bigint) as n`, [o.id])).rows[0]?.n ?? 0); // S-133 · lo que el banco ya devolvió no es piso
    const malo = finalMalo(cierre?.final, o.pay === "captured" || o.pay === "partially_refunded" ? Math.max(0, o.dep - banco) : 0);
    if (malo) return { ok: false, msg: malo };
    // 23 dic · Reservó con «desde» y el precio final es mayor: se le dice cuánto fue, cuánto vio al reservar y dónde pedir ayuda (antes se enteraba en la caja).
    const visto = o.det?.desde === true && cierre?.final != null ? (await c.query<{ t: number }>(`select total_cents as t from operations where id = $1::bigint`, [o.id])).rows[0]!.t : null;
    if (!(await cerrarCita(c, o.id, cierre?.final ?? null))) return ya;
    await ev(c, o.id, "done", "member", actorId);
    if (visto != null && !o.det?.rubro && cierre!.final! > visto) { const final = cierre!.final!; despues = async () => { await avisarCliente(numero, "cita_precio_final", { monto: money(final), desde: money(visto) }, { unaVez: `cita_precio_final:${o.id}` }); }; }
    if (esComoPago(cierre?.pago)) await marcarPagoLocal(c, o.id, cierre.pago, actorId);
    return { ok: true };
  }).catch(sinParte("negocio")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* 24 dic · El negocio corrige el precio final que puso al cerrar (lib/cita-cierre.ts › corregirFinal). El cliente recibe el aviso con los dos números. */
export async function citaCorrige(negocio: string, numero: string, final: unknown, visto: unknown, actorId: string, alGuardar?: (c: Parameters<AlGuardar>[0], x: { antes: number; ahora: number }) => Promise<void>): Promise<ResC> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  let ya: { antes: number; ahora: number } | null = null;
  const r = await txAuditada(async (c) => { if (ya) await alGuardar?.(c, ya); }, async (c): Promise<ResC> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await leerCita(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    const x = await corregirFinal(c, o.id, final, visto);
    if (!x.ok) return x;
    ya = { antes: x.antes, ahora: x.ahora };
    await ev(c, o.id, "price_fixed", "member", actorId, { es: `Corrigió el precio final · de ${money(x.antes)} a ${money(x.ahora)}`, en: `Final price corrected · from ${money(x.antes)} to ${money(x.ahora)}` });
    return { ok: true };
  });
  const v = ya as { antes: number; ahora: number } | null;
  if (r.ok && v) await avisarCliente(numero, "cita_precio_fix", { antes: money(v.antes), monto: money(v.ahora) });
  return r;
}

/* El negocio responde al cambio que pidió el cliente (cita confirmada). */
export async function citaCambio(negocio: string, numero: string, que: "aceptar" | "rechazar", actorId: string, alGuardar?: AlGuardar): Promise<ResC> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  await vencerCitas({ negocio, numero });
  const r = await txAuditada(alGuardar, async (c): Promise<ResC> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await leerCita(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed") return no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    const p = (await c.query<{ id: string; ymd: string; m: number; con: string | null; nota: boolean }>(`select id::text, proposed->>'ymd' as ymd, (proposed->>'m')::int as m, proposed->>'member' as con, coalesce(proposed->>'nota' = 'true', false) as nota from change_proposals where operation_id = $1::bigint and kind = 'time' and side = 'customer' and status = 'open' order by change_proposals.id desc limit 1`, [o.id])).rows[0];
    if (!p) return no("Ese cambio ya no está pendiente.", "That change is no longer pending.");
    if (que === "rechazar") {
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
      await ev(c, o.id, "change_declined", "member", actorId);
      return { ok: true };
    }
    if (await porAsignar(c, o)) return SIN_QUIEN;
    if (o.detail) return no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen."); // ya empezó: su hora no se mueve
    const freno = await frenoPorReclamo(c, o.id, "cambio"); if (freno) return { ok: false, msg: freno }; // S-85
    const x = await contexto(c, negocio, CON_CITA, { loAceptado: true }); if (!x) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE · la cita ya está aceptada
    const G = await gente(c, x, enteroONulo(o.det?.svcId)), con = p.con ?? o.mid, per = G.find((z) => z.id === con), i = Math.round((Date.parse(p.ymd) - Date.parse(x.hoy)) / 864e5);
    // BEL-3 · La persona pedida (o la misma) se vuelve a mirar: sigue, recibe citas y hace ese servicio; y otra, sin una silla rentada de por medio.
    if (!per?.recibe || !(await haceServicio(c, o.det?.svcId, per.id)) || (con !== o.mid && x.model === "chair" && [per, G.find((z) => z.id === o.mid)].some((z) => z?.kind === "renter")))
      return no("Quien la atendería ya no puede tomarla: no recibe citas o ya no hace ese servicio. Usa «No se puede».", "Whoever would take it no longer can: they do not take bookings or no longer do that service. Use “Can’t”.");
    // La hora pedida sigue libre (sin contar esta misma cita ni su propuesta).
    if (per.lic != null && i >= per.lic) return no("Quien la atendería no tiene su licencia al día para esa fecha. Renuévala en Licencias o usa «No se puede».", "The license of whoever would take it is not current for that date. Renew it in Licenses or use “Can’t”.");
    const occ = (await ocupadas(c, x, o.id));
    if (!huecos(x, [per], i, o.dur, o.buf, occ).some((h) => h.m === p.m && h.free)) return no("Esa hora ya no está libre. Usa «No se puede».", "That time is no longer open. Use “Can’t”.");
    if (p.nota && !(await (await import("./ninos-privado")).aceptarNotaCita(c, { negocio }, o.id, o.det?.para === "kid", p.id))) return no("La nota nueva ya no está. Usa «No se puede» y pídele que lo envíe otra vez.", "The new note is gone. Use “Can’t” and ask them to send it again.");
    if (!(await moverHora(c, { id: o.id, ymd: p.ymd, m: p.m, tz: o.tz, con, por: { evento: "change_accepted", actor: "member", id: actorId } }))) return no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
    return { ok: true };
  });
  if (r.ok) await avisarCliente(numero, que === "aceptar" ? "cita_chg_ok" : "cita_chg_no");
  return r;
}

/* Dentro del candado: esa persona (la de la cita, o `member` si se le va a pasar) sigue en el equipo y nadie más la tiene a esa hora, con su margen y sin contar esta cita. null = sigue
   libre. El texto es para el cliente que acepta la hora que propuso el negocio; el panel dice lo suyo (lib/citas-negocio.ts). */
const SIN_LIC_ESE_DIA: Bi = { es: "Quien te atendería no tiene su licencia al día para esa fecha. Toca «No, gracias» o llama al negocio.", en: "The license of the person who would see you is not current for that date. Tap “No, thanks” or call the business." };
/* S-58 · Una solicitud todavía sin confirmar de Doctores o Profesionales: ¿quien la tiene puede atenderla ese día por su licencia? Lo ya confirmado no pasa por aquí (H-3: se atiende). */
async function puedeAtenderla(c: Q, o: Pick<Op, "id" | "biz" | "mid" | "det">): Promise<boolean> {
  if (!o.mid || (o.det?.rubro !== "salud" && o.det?.rubro !== "pro")) return true;
  return (await c.query<{ ok: boolean }>(`select puede_atender($1, $2::bigint, $3::uuid, o.scheduled_at) as ok from operations o where o.id = $4::bigint`, [o.biz, enteroONulo(o.det?.svcId), o.mid, o.id])).rows[0]?.ok === true;
}
export async function sigueLibre(c: Q, o: Pick<Op, "id" | "biz" | "mid" | "dur" | "buf" | "status" | "det">, ymd: string, m: number, member: string | null = o.mid): Promise<Bi | null> {
  if (!member) return null;
  const x = await contexto(c, o.biz, CON_CITA, { loAceptado: o.status === "confirmed" }); // Decisión DE · lo aceptado se termina
  const p = x ? (await gente(c, x, enteroONulo(o.det?.svcId))).find((z) => z.id === member) : null;
  if (!x || !p) return { es: "Quien te atendería ya no recibe citas. Toca «No, gracias» o llama al negocio.", en: "The person who would see you no longer takes bookings. Tap “No, thanks” or call the business." };
  if (p.lic != null && Math.round((Date.parse(ymd) - Date.parse(x.hoy)) / 864e5) >= p.lic) return SIN_LIC_ESE_DIA; // S-58 · a un día en que su licencia ya no vale no se mueve ni se pasa
  const cruza = (await ocupadas(c, x, o.id)).some((z) => z.m === member && z.ymd === ymd && m < z.e && z.s < m + o.dur + o.buf);
  return cruza ? { es: "Esa hora ya no está libre. Toca «No, gracias» y elige otra.", en: "That time is no longer open. Tap “No, thanks” and choose another." } : null;
}

/* ── El cliente ── */
export type QueCliente = "sehizo" | "cancelar" | "nollego" | "aceptar" | "nogracias" | "tarde" | "recibi" | "sinseguro";
/* 7d · `por`: «compa» cuando la cancelación la preparó El Compa y la persona la confirmó (lib/compa/acciones.ts confirmar): el evento de la
   operación queda con actor 'compa' (MD L1521). Lo demás es idéntico: mismas reglas, plazo, aviso y dinero.
   `visto` (S-62): lo que la pantalla dijo que se pierde al cancelar, en centavos. El Compa solo prepara las gratis: su tarjeta dice 0. */
export async function citaCliente(userId: string, numero: string, que: QueCliente, extra?: number, por: "user" | "compa" = "user", visto: unknown = por === "compa" ? 0 : undefined): Promise<ResC> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  await vencerCitas({ userId, numero });
  if (que === "recibi") await cobrarAntesDeCerrar({ userId, numero });
  const em = await (await import("./urgencia-otra")).urgenciaCliente(userId, numero, que, extra, por); if (em) return em; // la cita de una urgencia: su solicitud cambia con ella
  let despues: (() => Promise<void>) | null = null, soltada: SoltadaVista | undefined;
  const biz = (await db().query<{ b: string }>(`select business_id as b from operations where number = $1 and user_id = $2 and kind = 'appointment'`, [numero, userId])).rows[0]?.b;
  if (!biz) return no("Esa cita no existe.", "That booking does not exist.");
  const r = await tx(async (c): Promise<ResC> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [biz]);
    await ponerAcceso(c, { usuario: userId });
    const o = await leerCita(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    const ya = no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    // Seguridad · S-62 · Al cancelar se compara lo que la pantalla dijo que se perdía con lo que se pierde ahora, con la cita bloqueada y antes de escribir nada.
    const S = alCancelar(o), nadie = S.razon === "no_llego", lic = S.razon === "lic_vencida";
    const dijo = (que === "cancelar" || que === "nollego") && o.status === "confirmed" && ["", "road"].includes(o.detail ?? "") ? yaDijeron(o.det) : null; // KC · la salida ya no es cancelar
    if (dijo) return dijo === "si" ? no("Ya dijiste que sí se hizo. Cuando quede cerrada puedes pedir ayuda si algo salió mal.", "You already said it happened. Once it closes you can ask for help if something went wrong.")
      : no("El negocio dice que la cita no se hizo y la revisa el equipo de To'Latino. Mientras tanto, el dinero no se mueve.", "The business says the booking did not happen and the To'Latino team is reviewing it. Meanwhile, the money does not move.");
    if (que === "cancelar" && S.puede) { const k = cargoVisto(visto, S.queda); if (!k.vale) return { ok: false, msg: k.msg, cargo: k.cargo }; }
    // Doctores: seguir con el precio sin seguro → la cita queda confirmada (se copia el precio; nada se cobra en la app).
    if (que === "sinseguro") {
      if (o.status !== "pending" || o.detail !== "seg" || o.det?.rubro !== "salud") return ya;
      // DO-1 · Solo donde atienden sin seguro (se mira aquí, con la cita bloqueada: la pantalla puede ser vieja).
      if (!(await c.query(`select 1 from health_settings where business_id = $1 and uninsured`, [o.biz])).rowCount) return no("Este consultorio no atiende sin seguro. Cambia de seguro o busca otro consultorio.", "This clinic does not see uninsured patients. Change insurance or find another clinic.");
      // E-4 · Su doctor ya no está y todavía no hay otro: no se confirma sin decir quién atiende, y su hora no vence mientras tanto.
      if (await porAsignar(c, o)) {
        await c.query(`update operations set respond_by = greatest(respond_by, (select vence from plazo_cita(business_id, scheduled_at, sent_at))), updated_at = now() where id = $1::bigint`, [o.id]);
        return no("El consultorio está cambiando a quien te atiende. Tu hora sigue guardada: vuelve a tocar aquí cuando te avisemos.", "The clinic is changing who sees you. Your time is still held: tap here again once we let you know.");
      }
      if (await cierraA(c, o, o.ymd, hm2m(o.hm))) return no("El consultorio ya no abre a esa hora. Cancela esta solicitud y pide otra hora.", "The clinic is no longer open at that time. Cancel this request and ask for another time."); // CIT-3
      if (!(await puedeAtenderla(c, o))) return no("Quien te atendería no tiene su licencia al día para esa fecha. Cancela o llama al consultorio.", "The license of the person who would see you is not current for that date. Cancel or call the clinic.");
      const sin = Math.max(0, Math.round(Number(o.det?.sinSeg ?? 0))), esc = o.det?.esc === true, L = sin ? money(sin) : "", gratis = o.det?.gratis === true; // DO-1 · sin precio dicho no es «Gratis»
      await c.query(`update operations set status = 'confirmed', status_detail = null, respond_by = null, confirmed_at = now(), total_cents = $2, subtotal_cents = $2,
                       details = jsonb_set(jsonb_set(details, '{seguro,acepta}', 'false'::jsonb), '{precio}', $3::jsonb), updated_at = now() where id = $1::bigint`,
        [o.id, sin, JSON.stringify(o.det?.precioSin ?? (gratis ? { es: "Gratis", en: "Free" } : { es: L ? (esc ? `Desde ${L} · SEGÚN TUS INGRESOS` : `${L} · SIN SEGURO`) : "Pregunta el precio · SIN SEGURO", en: L ? (esc ? `From ${L} · INCOME-BASED` : `${L} · UNINSURED`) : "Ask the price · UNINSURED" }))]);
      await ev(c, o.id, "accepted", "user", userId, { es: "Sigue con el precio sin seguro", en: "Continues at the uninsured price" });
      despues = async () => { const d = await datos(numero); if (!d) return; const { avisar, avisarNegocio } = await import("./avisos");
        await avisarNegocio(d.biz, "biz_sal_seg_ok", { dia: diaBi(d.dia, d.dia_en), hora: d.hora }, { href: `/panel/${d.biz}/hoy?det=cita:${numero}`, ref: ["appointment", numero] });
        await avisar(d.uid, "sal_cita_ok", { dia: diaBi(d.dia, d.dia_en), hora: d.hora }, { href: `/cita/${numero}`, ref: ["appointment", numero] }); };
      return { ok: true };
    }
    /* «No llegó» (solo a domicilio, pasados los minutos de Configuración desde el fin de la franja): sale igual que cancelar, y vuelve todo lo pagado. Pasado ese momento,
       «cancelar» da lo mismo. Quien cancela con el negocio en camino cancela tarde. La cuenta es la de la pantalla: citas-salidas › alCancelar. */
    if (que === "cancelar" || que === "nollego") {
      if (!S.puede || (que === "nollego" && (o.status !== "confirmed" || !vaAlCliente(o.det)))) return ya;
      if (que === "nollego" && !nadie && !o.ido) return no(`Todavía no. Podrás marcarlo desde las ${o.nl_h} si nadie llega.`, `Not yet. You can mark it from ${o.nl_h} if nobody comes.`);
      // KG · La visita de un plan que ya se pagó no se cancela aquí: se perdería lo pagado. «No llegó» y la licencia vencida sí, porque se repone.
      // KG + JP · Con registro por mes: a tiempo y sin pagar, sigue aquí; pagada o tarde se decide en la visita, sabiendo qué pasa (plan-botones › visitaPlanCliente).
      if (!nadie && !lic && typeof o.det?.plan === "string") { const delPlan = await (await import("./plan-botones")).antesDeCancelar(c, o.id, numero); if (delPlan) return delPlan; }
      const conf = o.status === "confirmed", aTiempo = S.razon !== "tarde" && S.razon !== "camino", pierde = S.queda > 0;
      const razon: Razon = nadie ? "no_llego" : lic ? "lic_vencida" : conf ? (aTiempo ? "a_tiempo" : "tarde") : "solicitud";
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = $2, details = details || $3::jsonb, updated_at = now() where id = $1::bigint`,
        [o.id, razon, JSON.stringify({ perdio: pierde })]);
      const deuda = await deberDevolucion(c, { opId: o.id, razon, perdio: pierde, actorId: userId }); // lo que se debe, en la misma transacción
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await (await import("./urgencia-otra")).cayoEm(c, o.id, "cliente");
      if (nadie) await (await import("./citas-no-atendida")).cerrarNoAtendida(c, o.id, "La cita quedó cancelada porque el negocio no llegó: se devuelve lo pagado.");
      // La visita de un plan que se perdió así se repone (lib/planes.ts): el plan ya la pagó.
      const rep = (nadie || lic) && typeof o.det?.plan === "string" ? await (await import("./planes")).reponerVisita(c, o.id, lic ? "licencia" : "nollego") : null;
      if (!rep && typeof o.det?.plan === "string") await (await import("./plan-botones")).trasCerrar(c, o.id); // KG + JP · su mes se cierra aquí mismo
      await ev(c, o.id, "cancelled", por, userId, nadie ? { es: "Canceló: el negocio no llegó", en: "Cancelled: the business did not come" } : lic ? { es: "Canceló sin costo: venció la licencia del negocio", en: "Cancelled at no cost: the business license expired" } : pierde && S.razon === "camino" ? { es: "Canceló con el negocio en camino: el depósito se queda", en: "Cancelled with the business on the way: deposit kept" } : pierde ? { es: `Canceló con menos de ${o.cxh} h: el depósito se queda`, en: `Cancelled less than ${o.cxh} h before: deposit kept` } : S.razon === "confirmo_tarde" ? { es: `Canceló sin costo: se confirmó cuando ya faltaban menos de ${o.cxh} h`, en: `Cancelled at no cost: it was confirmed less than ${o.cxh} h before` } : undefined);
      // 9v (sexta tanda) · Lo que de verdad pasó con el depósito (devolucion-sola › saldar: hecha · en camino · fallida, que alerta al equipo · liberada · retenida,
      // que alerta hold_stuck · en disputa · nada), nunca tirar lo que contestó la pasarela. Al negocio, {dinero} de biz_cita_cx (0223) con lo que pasó, y lo que se queda
      // es lo que queda del depósito (una devolución parcial previa ya salió: queda = lo cobrado menos lo devuelto). La pantalla lo lee de la base (citaVista).
      const queda = Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0));
      despues = async () => {
        // No llegaron, o se le dijo que no costaba (S-62): vuelve todo. Si al soltar la retención resulta que ya estaba cobrada, se devuelve (saldar).
        const L = deuda ? await saldar(deuda) : [];
        soltada = vistaSoltada(L[0]);
        if (deuda) await avisarSuDinero(deuda, L);
        if (rep) await (await import("./planes")).avisarReposicion(numero, rep, "otro");
        if (nadie) { await avisarNeg(numero, "biz_cita_nollego", { dinero: soloCobros(dineroNegocio(L)) }); if (deuda) await dicho(deuda); return; }
        await avisarNeg(numero, "biz_cita_cx", { dinero: soloCobros(pierde ? (queda === o.dep ? { es: ` El depósito de ${money(queda)} se queda contigo.`, en: ` The ${money(queda)} deposit stays with you.` }
          : { es: ` Lo que quedaba del depósito (${money(queda)}) se queda contigo.`, en: ` What was left of the deposit (${money(queda)}) stays with you.` }) : dineroNegocio(L)) });
        if (deuda) await dicho(deuda);
        await horaLibre(numero);
      };
      return { ok: true };
    }
    if (que === "aceptar" || que === "nogracias") {
      // Sin confirmar (el negocio no podía a la hora pedida): aceptar la confirma y decir que no la cierra. Ya confirmada (citas-negocio › proponerHora): decir que no la deja como estaba.
      // S-87 · La que se propuso pasada la franja se contesta también si el negocio iba en camino: con el sí, la cita vuelve a estar sin empezar.
      const tarde = o.status === "confirmed" && o.detail === "road" && aDom(o.det), firme = (o.status === "confirmed" && !o.detail) || tarde;
      if (o.status !== "change_proposed" && !firme) return ya;
      const p = (await c.query<{ id: string; ymd: string; m: number; viva: boolean; con: string | null }>(`select id::text, proposed->>'ymd' as ymd, (proposed->>'m')::int as m, proposed->>'member' as con, respond_by > now() as viva from change_proposals where operation_id = $1::bigint and kind = 'time' and side = 'business' and status = 'open' order by change_proposals.id desc limit 1 for update`, [o.id])).rows[0];
      if (!p) return ya;
      if (que === "nogracias") {
        await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
        if (firme) {
          await ev(c, o.id, "alt_declined", "user", userId, { es: "No aceptó la hora propuesta: la cita sigue igual", en: "Declined the proposed time: the booking stays as it was" });
          despues = async () => { await avisarNeg(numero, "biz_cita_prop_no"); };
          return { ok: true };
        }
        await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'alt_no', updated_at = now() where id = $1::bigint`, [o.id]);
        await ev(c, o.id, "alt_declined", "user", userId);
        await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "No le sirvió la otra hora (el cliente)", en: "The other time did not work (the client)" }, por: "policy", actorId: userId });
        despues = async () => { const L = await saldar(llaveSalida(numero)); soltada = vistaSoltada(L[0]); await avisarSuDinero(llaveSalida(numero), L); await avisarNeg(numero, "biz_cita_alt_fin", { dinero: soloCobros(L.length ? dineroNegocio(L) : "") }); await dicho(llaveSalida(numero)); await horaLibre(numero); };
        return { ok: true };
      }
      const freno = await frenoPorReclamo(c, o.id, "cliente"); if (freno) return { ok: false, msg: freno }; // S-85
      if (!p.viva) return no("Pasó el tiempo para aceptar esa hora.", "The time to accept that slot has passed.");
      const con = p.con ?? o.mid; // con quién se propuso: es quien tiene que estar libre y abrir a esa hora
      if (await cierraA(c, { ...o, mid: con }, p.ymd, p.m)) return { ok: false, msg: YA_CIERRA.cliente }; // CIT-3 · el negocio cerró esa hora después de proponerla
      const libre = await sigueLibre(c, o, p.ymd, p.m, con);
      if (libre) return { ok: false, msg: libre };
      if (!(await moverHora(c, { id: o.id, ymd: p.ymd, m: p.m, tz: o.tz, confirma: true, tarde, por: { evento: "alt_accepted", actor: "user", id: userId } }))) return ya;
      await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
      // 24 dic · Con depósito, se dice ahora lo que pasó con el cobro (la base dejó la marca, 0795); si no se pudo, lo dice el barrido (lib/cita-deposito.ts).
      despues = async () => { await cobrarOperacion(o.id); await avisarNeg(numero, "biz_cita_alt_ok"); if (o.dep) await (await import("./cita-deposito")).decirDeposito(numero); };
      return { ok: true };
    }
    // Auto y Hogar: «Ya lo recogí» / «Todo bien»: la cita lista se cierra (lo pagado en el local no pasa por aquí).
    if (que === "recibi") {
      const falta = o.status === "confirmed" && o.detail === "ready" ? await depositoPendiente(c, o.id) : null;
      if (falta) return { ok: false, msg: falta };
      if (o.status !== "confirmed" || o.detail !== "ready" || !(await cerrarCita(c, o.id))) return ya; // D4 · el mismo cierre que «entregado»
      await ev(c, o.id, "done", "user", userId, o.det?.rubro === "auto" && !aDom(o.det) ? { es: "Recogió el carro", en: "Picked up the car" } : { es: "Revisó el trabajo: todo bien", en: "Checked the work: all good" });
      await planLiquidar(c, o.id, "user", userId);
      await (await import("./recordatorios-veh")).alEntregar(c, o.id); // D-4 · recordatorios del carro, en la misma transacción (cambio 18)
      despues = async () => { await cobrarLiquidacion(o.id); if (o.det?.rubro === "auto") await avisarEntrega(o.id, numero); };
      return { ok: true };
    }
    // KC (24 dic) · «Sí, se hizo»: el negocio no la ha marcado. Se guarda y se le dice; si él calla, queda hecha con lo ya acordado (citas-salidas › sinMarcar). Tocarlo dos veces no repite nada.
    if (que === "sehizo") {
      if (o.status !== "confirmed" || !["", "road"].includes(o.detail ?? "")) return ya;
      if (o.fin < PREGUNTA_MIN) return no(`Podrás decirlo ${PREGUNTA_MIN} minutos después de terminar tu cita.`, `You can say it ${PREGUNTA_MIN} minutes after your booking ends.`);
      if ((await c.query(`select 1 from help_requests where operation_id = $1::bigint and reason = 'noatendio'`, [o.id])).rowCount) return no("Ya dijiste que no te atendieron. Mira tu Ayuda.", "You already said you were not seen. Check your Help request.");
      const t = await clienteDiceQueSi(c, o.id);
      if (!t) return { ok: true };
      await ev(c, o.id, "client_done", "user", userId, { es: "El cliente dice que sí se hizo", en: "The customer says it happened" });
      const dinero = colaAviso({ ...t, pago: null, queda: 0 }, "negocio");
      despues = async () => { await avisarNeg(numero, "biz_cita_cliente_si", { dinero: paraTodos(dinero) }, { unaVez: `biz_cita_cliente_si:${o.id}:${o.ymd} ${o.hm}` }); };
      return { ok: true };
    }
    // Voy tarde: confirmada, hasta 2 h antes y hasta 15 min después de la hora.
    if (o.status !== "confirmed" || o.detail) return ya;
    if (o.mins_to > 120 || o.mins_to < -15) return no("Disponible 2 h antes de tu cita.", "Available 2 h before your booking.");
    const min = [5, 10, 15].includes(Number(extra)) ? Number(extra) : 10;
    if (min <= (Number(o.det?.late) || 0)) return { ok: true }; // ya lo dijo: solo se avisa otra vez si llega más tarde
    await c.query(`update operations set late_notice_at = now(), details = details || jsonb_build_object('late', $2::int), updated_at = now() where id = $1::bigint`, [o.id, min]);
    await ev(c, o.id, "late", "user", userId, { es: `Llega ${min} min tarde`, en: `${min} min late` });
    despues = async () => { await avisarNeg(numero, "biz_cita_tarde", { min }); };
    return { ok: true };
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  // 9v (quinta tanda) · La retención que la pasarela no soltó todavía (soltarRetencion: el equipo ya tiene la alerta hold_stuck) también se dice a quien llama.
  // 26 nov (LAUNCH (2)) · Y la que Stripe ya había cobrado: soltada (devolucion-cancelar › vistaSoltada), la pantalla la dice con notaAlSoltar.
  return r.ok && soltada ? { ...r, soltada } : r;
}

/* Aviso al negocio cuando el cliente pide cambiar una cita confirmada (lo llama el Booking al enviar el cambio). */
export async function avisarCambioPedido(numero: string) {
  const p = (await db().query<{ ymd: string; m: number; min: number }>(
    `select p.proposed->>'ymd' as ymd, (p.proposed->>'m')::int as m, greatest(1, ceil(extract(epoch from p.respond_by - now()) / 60))::int as min
       from change_proposals p join operations o on o.id = p.operation_id where o.number = $1 and p.side = 'customer' and p.status = 'open' order by p.id desc limit 1`, [numero])).rows[0];
  if (!p) return;
  await avisarNeg(numero, "biz_cita_chg", { dia: { es: `${Number(p.ymd.slice(8))}/${Number(p.ymd.slice(5, 7))}`, en: `${Number(p.ymd.slice(5, 7))}/${Number(p.ymd.slice(8))}` }, hora: horaL(p.m), min: p.min, ...(await venceDeAviso(numero)) });
}

/* BEL-3 · El cambio quedó guardado solo: el negocio lo sabe, con la hora y la persona que quedaron. */
export async function avisarCitaMovida(numero: string) {
  const con = (await db().query<{ n: string }>(`select split_part(m.display_name, ' ', 1) as n from operations o join business_members m on m.id = o.member_id where o.number = $1 and o.kind = 'appointment'`, [numero])).rows[0]?.n;
  await avisarNeg(numero, "biz_cita_movida", { con: con ? { es: ` con ${con}`, en: ` with ${con}` } : "" });
}

/* Doctores · «No aceptan tu seguro» (neutro). */
async function avisarSeg(numero: string) {
  const d = await datos(numero);
  if (!d) return;
  const { avisar } = await import("./avisos");
  // 9n-5 · {horas}/{hours}: lo que se guarda la hora (Configuración · sp_seguro_guardar_h), para la plantilla que lo diga con el valor.
  const h = await valor("sp_seguro_guardar_h");
  await avisar(d.uid, "sal_cita_seg", { horas: { es: horasTxt(h, true), en: horasTxt(h, false) }, hours: horasTxt(h, false) }, { href: `/cita/${numero}`, ref: ["appointment", numero] });
}

