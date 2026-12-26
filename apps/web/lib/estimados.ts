import "server-only";
import { soloCobros } from "./aviso-dinero";
import { SIN_QUIEN, sinNadie } from "./cita-por-asignar";
import { cuentaDeOperacion } from "./cuenta-cobro-dueno";
import type { PoolClient } from "pg";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { alertarNoSeCobra, CAPTURA_TERMINAL, comision, soltarSuelta, type Retenida } from "./cobros";
import { txConRetencion, type Guardia } from "./guardia-retencion";
import { YA_NO_SE_COBRA } from "./cobro-freno";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import { pasarela } from "./pagos/pasarela";
import { bancoPide } from "./pagos/verificacion";
import { soloLectura } from "./vista-equipo";
import { tarifaDe } from "./tarifa";
import { seDescuenta } from "./oficios-texto";
import { descuentoVisita, repartoAlCerrar, retenerPorExtra } from "./cuenta-cita";
import { anotarTope, cumplirTope, marcarSoltadas, tomarRetenidas, topeAlAprobar, topeDeCita } from "./deposito-tope";
import { alAprobar, type AlAprobar, type TopeCita } from "./deposito-tope-comun";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* Estimado / precio completo línea por línea y «algo más» (Fase 4 · bloque 4d). Diseño: neg-auto-flow.js y
   neg-hogar-flow.js (citaVals › est, xtra, ready, done; totals). Plan: docs/diseno/plan/fase4-hogar-auto.md §3 y §4d.
   Reglas que no se apagan:
   - Nada se hace ni se cobra sin el OK del cliente: se retiene SOLO lo aprobado (cada aprobación retiene lo que falta).
   - Los montos de cada línea los calcula la base (mano de obra = horas × tarifa del panel; impuesto según tax_rules).
   - Lo final nunca sube: al terminar, cada línea puede bajar (la pieza salió más barata) y se libera la diferencia.
   - Al liquidar: lo final menos el depósito se reparte entre las retenciones vivas (estimado → algo más); lo que sobra se
     libera. Si el negocio no cobra con tarjeta, nada se retiene y el total se paga en el local.
   - Todo dentro del candado de la cita del negocio; cada movimiento de dinero es idempotente y deja su evento. */
type Q = PoolClient | ReturnType<typeof db>;
type Bi = { es: string; en: string };
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; tarjeta?: boolean; cambio?: boolean; verificar?: import("./pagos/pasarela").Verificar };
import { usd as money } from "./dinero-comun";
import { aplicarRebaja, devolverRebaja } from "./ayuda-acuerdo";
import { frenoPorReclamo } from "./ayuda-etapa";
import { devolverSobra, PERDIDO } from "./deposito-sobra";
import { RECIBOS_SQL, type FilaRecibo, type ReciboCita } from "./cita-recibo";
import { puedeCobrarNuevo, textoParte } from "./partes-vivas";
import type { ComoPago } from "./pago-local";
const no = (es: string, en: string, x: { tarjeta?: boolean; cambio?: boolean } = {}): { ok: false; msg: Bi; tarjeta?: boolean; cambio?: boolean } => ({ ok: false, msg: { es, en }, ...x });
const NUM = /^C-\d{1,10}$/;
const ev = (c: Q, op: string, kind: string, actor: "user" | "member" | "system", actorId: string | null, note?: Bi) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);

/* ¿A qué cuenta va el dinero de la cita? La cuenta de cobro del negocio con cargos habilitados (como el depósito de
   citas.ts: una simulada solo en el sandbox; una real, solo con la clave de Stripe). Sin cuenta, todo se paga en el local. */
async function tarjetaDe(negocio: string): Promise<{ on: boolean; cuenta: string | null }> {
  const a = (await db().query<{ acct: string }>(`select cuenta as acct from negocio_cuenta_cobro($1) where cobra`, [negocio])).rows[0]?.acct ?? null;
  const ok = !!pasarela.cuentaUsable(a); // 9 dic (modo por cuenta)
  return { on: ok, cuenta: ok ? a : null };
}

/* Servicios que llevan estimado (en el diseño, isEstK): el resto tiene precio cerrado y solo admite «algo más». */
const EST_K: Record<string, string[]> = { auto: ["diag", "desde", "cotiza"], hogar: ["visita", "pres", "hora", "area"] };
export const conEstimado = (rubro: string | null | undefined, k: string | null | undefined) => !!rubro && !!k && (EST_K[rubro] ?? []).includes(k);

export type Op = { id: string; numero: string; biz: string; city: string; cat: string; uid: string; status: string; detail: string | null; det: { rubro?: string; svcId?: string; emer?: unknown; k?: string; dom?: unknown; adds?: { cents?: number }[]; siNo?: number } | null; sub: number; sobra: number | null; most: number; mostComo: ComoPago | null; k: string | null; free: boolean };
const SEL = `select o.id::text, o.number as numero, o.business_id as biz, o.city_id as city, b.category_id as cat, o.user_id::text as uid, o.status, o.status_detail as detail, o.details as det,
                    o.subtotal_cents as sub, o.surplus_cents as sobra, o.counter_cents as most, o.counter_how as "mostComo", i.svc_kind as k, coalesce(i.svc_attrs->>'free' = 'true', false) as free
               from operations o join businesses b on b.id = o.business_id left join items i on i.id = entero_o_nulo(o.details->>'svcId')
              where o.kind = 'appointment'`;

/* Lo reservado que cuenta y lo que se puede descontar si aprueba algo (diseño totals): diagnóstico y visita se cobran y se descuentan
   SIEMPRE (seDescuenta, 22 dic), como máximo hasta lo aprobado (IP, 23 dic: descuentoVisita); «desde», «se cotiza», por hora y por medida los reemplaza el estimado; un precio cerrado cuenta
   completo. La forma de cobrar es la que se copió al reservar (details.k): si el negocio la cambia después, esa cita no cambia. Se
   descuenta el diagnóstico o la visita, no los extras que el cliente sumó al reservar (details.adds). Un estimado ya creado conserva
   su credit_cents: esto solo corre al crear uno. */
const extrasDe = (o: Op) => (o.det?.adds ?? []).reduce((n, x) => n + (Number(x?.cents) || 0), 0);
/* 24 dic · «Gratis si lo arreglan»: lo que paga quien no aprueba nada; 0 = la cita no lleva esa opción y rige «lo mínimo es la visita». Manda lo que se copió al reservar
   (details.siNo, siNoDe). Una visita de antes no lo copió: vale lo que su servicio dice hoy. Un diagnóstico de antes en $0 se queda en $0: al reservar no se le dijo otra cosa. */
export function siNoCita(o: Op): number {
  const k = o.det?.k ?? o.k ?? "fijo", v = Number(o.det?.siNo);
  if (!seDescuenta(k)) return 0;
  if (o.det?.siNo != null) return Number.isInteger(v) && v > 0 ? v : 0;
  return k === "visita" && o.free ? Math.max(0, o.sub - extrasDe(o)) : 0;
}
function regla(o: Op): { base: number; credit: number } {
  const r = o.det?.rubro, k = o.det?.k ?? o.k ?? "fijo";
  if (r === "auto" && (k === "desde" || k === "cotiza")) return { base: 0, credit: 0 };
  if (r === "hogar" && (k === "hora" || k === "area")) return { base: 0, credit: 0 };
  if (seDescuenta(k)) {
    // El diagnóstico en $0 con su «si no» se reservó sin sumar: entra en la cuenta aquí, con el estimado. Sin aprobar nada se paga; si aprueba algo, se descuenta entero.
    const v = Math.max(0, o.sub - extrasDe(o)), si = k === "diag" && !v ? siNoCita(o) : 0;
    return { base: o.sub + si, credit: v + si };
  }
  return { base: o.sub, credit: 0 };
}

/* ── Lo que se muestra (cliente, panel, admin) ── */
export type LineaEst = { id: string; urg: "now" | "soon" | "later"; t: Bi; why: Bi; parts: { n: Bi; cents: number }[]; partsC: number; hrs: number; rate: number; lab: number; tax: number; tot: number; final: number | null; foto: string | null; fotoId: string | null; extra: boolean; dec: "ok" | "no" | null };
export type Estimado = { v: number; st: "sent" | "answered" | "superseded"; rate: number; partsBp: number; base: number; credit: number; minimo: boolean; at: string; by: string | null; lineas: LineaEst[]; versiones: number };
const MARCA: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", mc: "Mastercard", amex: "Amex", discover: "Discover", disc: "Discover" };
export type PagoCita = { kind: string; seq: number; st: string; retenido: number; cobrado: number; tarjeta: string | null };
export type DineroCita = {
  tarjeta: boolean;          // el negocio cobra con tarjeta en la app (si no, todo se paga en el local)
  base: number; credito: number; aprobado: number; final: number; dep: number;
  banco: number;             // 24 dic (S-133) · del depósito, lo que su banco ya le devolvió por una disputa antes de terminar: ya no cuenta en «dep» (cita_banco, 1373)
  // credito y final salen de lo final; sobre lo aprobado, apTotal (antes de rebajas de «lo final») y apCredito
  apTotal: number; apCredito: number;
  objetivo: number;          // lo aprobado que falta pagar (apTotal − depósito − lo anotado en persona)
  mostrador: number; mostradorComo: ComoPago | null; // 24 dic · lo que el negocio anotó que ya le pagaron en persona antes de cerrar: la app no lo cobra
  mostradorSobra: number;    // de eso, lo que pasa de la cuenta: lo devuelve el negocio, en persona
  vuelve: number;            // 23 dic (DS) · Auto y Hogar: lo que vuelve a la tarjeta por haber pagado de más (abierta, lo que volvería al cerrar así)
  volvio: number;            // de eso, lo que ya salió (devoluciones hechas de la sobra y de la rebaja)
  rebaja: number;            // 22 dic (S4) · lo acordado en la Ayuda a media cita: «final» ya viene rebajado
  retenido: number; cobrado: number; liberado: number; local: number; pagos: PagoCita[];
  recibo: ReciboCita | null; // 23 dic (H-1b) · cerrada: lo que pagó en total y lo que falta (lib/cita-recibo.ts). Las pantallas solo lo muestran
  cierre: { tarjeta: number; local: number }; // al cerrar: lo que se cobra de lo retenido y lo que se le paga al negocio en persona
};
export type EstadoEstimado = { tope: TopeCita | null /* Hogar con regla del estado, con la cita abierta: los datos de la cuenta (deposito-tope-comun › alAprobar) */; estimado: Estimado | null; extras: LineaEst[]; dinero: DineroCita; regla: TopeCita["reglas"] | null /* la misma regla, para decir cómo se paga antes de que llegue el estimado: también por confirmar o con otra hora propuesta. Solo se muestra */; mas: { sube: number; retiene: number; tope?: AlAprobar } | null /* «Algo más» sin decidir: lo que sube la cuenta y lo que se retiene al decir que sí */; conEst: boolean; siNo: number /* «gratis si lo arreglan»: lo que paga si no aprueba nada (0 = no lleva esa opción) */ };

async function lineas(c: Q, opId: string, estId: string | null): Promise<LineaEst[]> {
  return (await c.query<LineaEst>(
    `select l.id::text, l.urgency as urg, l.title as t, l.why, l.parts, l.parts_cents as "partsC", l.labor_hours::float as hrs, (select e.labor_rate_cents from estimates e where e.id = l.estimate_id) as rate, l.labor_cents as lab, l.tax_cents as tax, l.line_total_cents as tot,
            l.final_cents as final, m.url as foto, l.photo_id::text as "fotoId", l.is_extra as extra, l.decision as dec
       from estimate_lines l left join media m on m.id = l.photo_id and m.status = 'visible'
      where l.operation_id = $1::bigint and ${estId ? "l.estimate_id = $2::bigint and not l.is_extra" : "l.is_extra"} order by l.sort, l.id`, estId ? [opId, estId] : [opId])).rows;
}

export async function estadoEstimado(c: Q, opId: string): Promise<EstadoEstimado> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "estimados" }); // Seguridad · S-02 (0471)
  const o = (await c.query<Op>(`${SEL} and o.id = $1::bigint`, [opId])).rows[0];
  if (!o) throw new Error("operación");
  const e = (await c.query<{ id: string; v: number; st: Estimado["st"]; rate: number; pbp: number; base: number; credit: number; minimo: boolean; at: string; by: string | null; n: number }>(
    `select e.id::text, e.version as v, e.status as st, e.labor_rate_cents as rate, e.parts_tax_bp as pbp, e.base_cents as base, e.credit_cents as credit, e.visit_min as minimo, e.sent_at as at, m.display_name as by,
            (select count(*)::int from estimates where operation_id = e.operation_id) as n
       from estimates e left join business_members m on m.id = e.created_by
      where e.operation_id = $1::bigint and e.status <> 'superseded' order by e.version desc limit 1`, [opId])).rows[0];
  const L = e ? await lineas(c, opId, e.id) : [];
  const X = await lineas(c, opId, null);
  // Sin estimado cuenta lo reservado, sea cual sea la forma de cobrar (lo mismo que cita_total_final, 0582): regla() es para crear uno.
  // Sin decidir todavía: se aprobará con la regla de hoy (o sin mínimo, si es «gratis si lo arreglan»), aunque se mandara antes. Ya decidido: con la que se aprobó.
  const siNo = siNoCita(o);
  const est: Estimado | null = e && L.length ? { v: e.v, st: e.st, rate: e.rate, partsBp: e.pbp, base: e.base, credit: e.credit, minimo: e.st === "sent" ? !siNo : e.minimo, at: e.at, by: e.by, lineas: L, versiones: e.n } : null;
  return { estimado: est, extras: X, ...(await dineroDe(c, o, e ? { base: e.base, credit: e.credit, minimo: e.minimo } : { base: o.sub, credit: 0, minimo: false }, [...L, ...X], e?.st === "sent")), conEst: conEstimado(o.det?.rubro, o.det?.k ?? o.k), siNo }; // la forma que se copió al reservar, como regla()
}

async function dineroDe(c: Q, o: Op, r: { base: number; credit: number; minimo: boolean }, L: LineaEst[], espera = false): Promise<Pick<EstadoEstimado, "dinero" | "mas" | "tope" | "regla">> {
  const P = (await c.query<{ kind: string; seq: number; st: string; held: number | null; amount: number; refunded: number; l4: string | null; brand: string | null; vieja: boolean; soltando: boolean }>(
    `select kind, seq, case when status = 'held' and coalesce(capture_target_cents, 0) = 0 and not (${NO_MUERTA}) then 'released' else status end as st, held_cents as held, amount_cents as amount, refunded_cents as refunded, card_last4 as l4, card_brand as brand, status = 'released' and failure_code is not distinct from 'soltar' as soltando,
            exists (select 1 from hold_renewals h where h.payment_id = payments.id and h.status in ('done', 'failed')) as vieja
       from payments where operation_id = $1::bigint order by created_at, id`, [o.id])).rows;
  const ap = L.filter((l) => l.dec === "ok"), regulares = ap.filter((l) => !l.extra);
  // DS (23 dic) · En Auto y Hogar el total es lo aprobado, aunque sea menos que el depósito: la diferencia vuelve (lib/deposito-sobra.ts). En lo demás, nunca menos que el depósito
  // cobrado. El mismo piso que cita_total_final (0587).
  const oficio = ["auto", "hogar"].includes(o.det?.rubro ?? ""), piso = oficio ? 0 : Number((await c.query<{ n: number | null }>(`select cita_deposito($1::bigint) as n`, [o.id])).rows[0]?.n ?? 0);
  // Lo aprobado manda en lo que se retiene; lo final, en lo que se cobra. Cada uno con su descuento de la visita (0733).
  const aprobado = ap.reduce((n, l) => n + l.tot, 0), finLineas = ap.reduce((n, l) => n + (l.final ?? l.tot), 0), aprobo = regulares.length > 0;
  const credito = descuentoVisita(r.credit, finLineas, aprobo, r.minimo), apCredito = descuentoVisita(r.credit, aprobado, aprobo, r.minimo), apTotal = r.base - apCredito + aprobado;
  const final = Math.max(piso, r.base - credito + finLineas);
  // 22 dic (S4) · La rebaja acordada en la Ayuda se resta después del piso, como en cita_total_final (0584): si el depósito ya la pasa, la diferencia se devuelve al cerrar.
  const rebaja = Number((await c.query<{ n: number }>(`select coalesce(sum(agreed_cents), 0)::int as n from help_requests where operation_id = $1::bigint and agreed_state in ('agreed', 'applied')`, [o.id])).rows[0]?.n ?? 0), neto = Math.max(0, final - rebaja);
  // S-133 · Lo que el banco ya le devolvió no está pagado: la misma cuenta que cita_deposito (1373). Lo retenido no sube: la diferencia se paga en persona.
  const banco = Number((await c.query<{ n: number | null }>(`select cita_banco($1::bigint) as n`, [o.id])).rows[0]?.n ?? 0);
  const dep = Math.max(0, P.filter((p) => p.kind === "deposit" && ["captured", "partially_refunded"].includes(p.st)).reduce((n, p) => n + p.amount - p.refunded, 0) - banco);
  const vivos = P.filter((p) => ["estimate", "extra"].includes(p.kind));
  const retenido = vivos.filter((p) => p.st === "held").reduce((n, p) => n + (p.held ?? p.amount), 0);
  const cobrado = vivos.filter((p) => ["captured", "partially_refunded", "refunded"].includes(p.st)).reduce((n, p) => n + p.amount, 0);
  const liberado = vivos.reduce((n, p) => n + (p.soltando ? 0 /* la pasarela todavía no la soltó */ : p.st === "released" ? p.held ?? p.amount : ["captured", "partially_refunded", "refunded"].includes(p.st) ? Math.max(0, (p.held ?? p.amount) - p.amount) : 0), 0);
  // Hogar abierta: con la cuenta que de verdad va a retener, porque la cuenta con el tope suelta lo de antes.
  const cu = o.det?.rubro === "hogar" && o.status === "confirmed" ? await cuentaDeCita(c, o) : null, tarjeta = cu ? cu.on && !!cu.cuenta : (await tarjetaDe(o.biz)).on;
  const mostrador = o.most, pagado = dep + mostrador, objetivo = Math.max(0, apTotal - dep - mostrador);
  // Cerrada: la cuenta de cita_en_persona (0582), la misma que leen el cliente, el panel y el Super Admin.
  const local = o.status === "done" ? Number((await c.query<{ n: number | null }>(`select cita_en_persona($1::bigint) as n`, [o.id])).rows[0]?.n ?? 0) : Math.max(0, objetivo - rebaja - retenido - cobrado);
  // 24 dic · Lo que se paga en persona se queda en persona: la tarjeta cobra solo lo que se aprobó con ella (lib/cuenta-cita.ts).
  const falta = Math.max(0, neto - pagado - cobrado), H = vivos.filter((p) => p.st === "held" && !p.vieja), vivo = H.reduce((n, p) => n + (p.held ?? p.amount), 0);
  const bajo = (extra: boolean) => (H.some((p) => (p.kind === "extra") === extra) ? 0 : ap.filter((l) => l.extra === extra).reduce((n, l) => n + l.tot - (l.final ?? l.tot), 0));
  const cierre = repartoAlCerrar({ falta, vivo, local: Math.max(0, objetivo - vivo - cobrado), bajaLocal: bajo(false) + bajo(true) });
  const x = L.find((l) => l.extra && l.dec == null), conX = (lin: number) => r.base - descuentoVisita(r.credit, lin, aprobo, r.minimo) + lin;
  const conEl = x ? Math.max(0, Math.max(piso, conX(finLineas + x.tot)) - rebaja) : 0, mas0 = x ? retenerPorExtra({ antes: neto, despues: conEl, pagado, tope: Math.max(0, conX(aprobado + x.tot) - pagado - vivo) }) : null;
  // 25 dic (Hogar) · Con el tope del estado: el total que cuenta es el final (con lo que ya bajó) más lo nuevo.
  const tope = o.det?.rubro === "hogar" && o.status === "confirmed" ? await topeDeCita(c, o.id) : null, ta = mas0 && tope ? alAprobar({ total: conEl, hoy: mas0.retiene, tarjeta, tope }) : null;
  // Por confirmar o con otra hora propuesta todavía no se aprueba nada: la regla se lee solo para decirla (lib/cita-cuenta.ts › pagaAlResponder); «tope» y lo que se retiene no cambian.
  const regla = tope?.reglas ?? (o.det?.rubro === "hogar" && ["pending", "change_proposed"].includes(o.status) ? (await topeDeCita(c, o.id))?.reglas ?? null : null);
  const mas = mas0 && ta?.toca ? { sube: mas0.sube, retiene: ta.retener, tope: ta } : mas0;
  // Lo que vuelve a la tarjeta por haber pagado de más. Abierta: lo que volvería si se cerrara así. Cerrada: lo que quedó anotado al cerrar, con la parte de la rebaja.
  // Una cancelada o vencida sigue su propia regla (el depósito puede quedarse con el negocio): aquí no promete nada. Lo que el banco devolvió por una disputa perdida se descuenta.
  const cerrada = oficio && o.status === "done" && o.detail === "done";
  const v = cerrada ? (await c.query<{ due: number; volvio: number; perdido: number }>(
    `select coalesce((select sum(h.agreed_due_cents) from help_requests h where h.operation_id = $1::bigint and h.agreed_state = 'applied'), 0)::int as due,
            coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'done'
              and (r.idem_key like 'dsb-' || $1::text || '-p%' or exists (select 1 from help_requests h where h.operation_id = $1::bigint and r.idem_key like 'ayr-' || h.id::text || '-p%'))), 0)::int as volvio,
            (select ${PERDIDO} from operations o where o.id = $1::bigint) as perdido`, [o.id])).rows[0]! : null;
  const volvio = v?.volvio ?? 0, vuelve = v ? Math.max(volvio, (o.sobra ?? 0) + v.due - v.perdido) : !espera /* AUT-33 · con el estimado sin contestar no se sabe si sobra */ && oficio && ["pending", "change_proposed", "confirmed"].includes(o.status) ? Math.max(0, dep + cobrado - neto) : 0;
  const recibo = cerrada ? (await c.query<FilaRecibo>(RECIBOS_SQL, [[o.numero]])).rows[0]?.r ?? null : null;
  return { mas, tope, regla, dinero: { recibo, tarjeta, mostrador, mostradorComo: o.mostComo, mostradorSobra: Math.max(0, mostrador - Math.max(0, neto - dep - cobrado)), base: r.base, credito, aprobado, apTotal, apCredito, final: neto, rebaja, vuelve, volvio, dep, banco, objetivo, retenido, cobrado, liberado, local, cierre,
    pagos: P.map((p) => ({ kind: p.kind, seq: p.seq, st: p.st, retenido: p.held ?? p.amount, cobrado: ["captured", "partially_refunded", "refunded"].includes(p.st) ? p.amount : 0, tarjeta: p.l4 ? `${MARCA[p.brand ?? ""] ?? p.brand ?? ""} ·· ${p.l4}` : null })) } };
}

/* La cuenta que cobra lo de esta cita. La usan la cuenta con el tope del estado (lo que se dice) y retenerFalta (lo que se hace): nunca dos respuestas distintas. */
async function cuentaDeCita(c: Q, o: Op): Promise<{ on: boolean; cuenta: string | null }> {
  const suya = await cuentaDeOperacion(c, o.id), t = suya ? { on: suya.cobra, cuenta: suya.cuenta } : await tarjetaDe(o.biz);
  return t;
}

/* ── Retener lo que falta (dentro del candado). Devuelve el pago creado o un error de tarjeta. ── */
/* S-100 · La llave dice de qué es: la versión del estimado o la pregunta de «Algo más» (`linea`), y la tarjeta. El monto lo compara la pasarela. */
async function retenerFalta(c: PoolClient, o: Op, kind: "estimate" | "extra", seq: number, linea: string, pm: string | null, falta: number, gd: Pick<Guardia, "tomar">): Promise<Res<{ pi: string | null }>> {
  if (falta <= 0) return { ok: true, pi: null };
  // 24 dic (1144) · Lo que falta va a la cuenta que ya cobró en esta cita (un cambio de dueño a mitad no la parte en dos); sin cobros todavía, a la de hoy.
  const t = await cuentaDeCita(c, o);
  if (!t.on || !t.cuenta) return { ok: true, pi: null };
  if (!pm || !/^pm_[A-Za-z0-9_]{3,200}$/.test(pm)) return no("Elige la tarjeta.", "Choose the card.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(o.uid, pm);
  if (!tv.ok) return no(tv.mensaje.es, tv.mensaje.en);
  // Seguridad · S-02 (0466) · tarjeta_viva pregunta por la persona: la transacción la declara si aún no declara a nadie (nunca cambia otra declaración).
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: o.uid });
  const own = (await c.query<{ v: boolean }>(`select tarjeta_viva($1::uuid, $2) as v`, [o.uid, pm])).rows[0]?.v;
  if (!own && pasarela.modo() !== "simulador") return no("Esa tarjeta no es tuya.", "That card is not yours.", { tarjeta: true });
  const fee = Math.min(await comision(c, "cita", falta), falta);
  const cliente = await pasarela.cliente(o.uid, pm).catch(() => null);
  const r = await pasarela.retener({ centavos: falta, comision: fee, destino: t.cuenta, pm, cliente, pago: `${kind}-${o.id}-`, idem: `${kind}-${o.id}-${linea}-${pm.slice(-24)}`, usuario: { id: o.uid, negocio: o.biz, ciudad: o.city }, meta: { appointment: o.numero, business_id: o.biz, kind } });
  if (!r.ok) return no(r.mensaje.es, r.mensaje.en, { tarjeta: true });
  if (r.estado === "accion") return bancoPide(r, { que: { es: `Cita ${o.numero} (lo que falta del estimado pidió verificación del banco)`, en: `Appointment ${o.numero} (the rest of the estimate asked for bank verification)` }, monto: falta, persona: o.uid, negocio: o.biz, ciudad: o.city });
  await gd.tomar({ pi: r.pi, que: { es: `Cita ${o.numero} (se retuvo lo que falta del estimado y no se guardó)`, en: `Appointment ${o.numero} (the rest of the estimate was held and not saved)` }, monto: falta, persona: o.uid, negocio: o.biz, ciudad: o.city, llave: `${kind}-${o.id}-${linea}-${pm.slice(-24)}` });
  await c.query(
    `insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method)
     values ($1::bigint, $2, $3, $4, $5, $6, 'card', $7, $8, $8, $9, 'held', $10, $11, now(), $12, $13)`,
    [o.id, o.uid, o.biz, o.city, kind, seq, r.pi, falta, fee, r.marca, r.ultimos4, r.pi.startsWith("pi_sim_"), pm]);
  await ev(c, o.id, "payment_held", "system", null, { es: `Se retuvieron ${money(falta)} en la tarjeta`, en: `${money(falta)} held on the card` });
  return { ok: true, pi: r.pi };
}
/* 25 dic (dinero) · La que el banco ya soltó (su código lo anota el vigilante, cobro-dicho.ts) sigue 'held' en el libro mientras la cita está en pie, pero ya no es dinero retenido: no cuenta en la
   cuenta, no se renueva y no se cobra al cerrar; ese monto se paga en persona. Prueba: pruebas/e2e/estimado-retencion-muerta.cjs. */
const NO_MUERTA = `coalesce(payments.failure_code, '') not in ${CAPTURA_TERMINAL_SQL}`;
/* 26 nov (LAUNCH (i)) · Una retención vieja con su renovación cerrada (hold_renewals done/failed) ya no cuenta, aunque Stripe todavía no la haya soltado. */
const vivoRetenido = async (c: Q, opId: string) => Number((await c.query<{ n: number }>(`select coalesce(sum(held_cents), 0)::int as n from payments where operation_id = $1::bigint and kind in ('estimate', 'extra') and status = 'held' and ${NO_MUERTA}
    and not exists (select 1 from hold_renewals h where h.payment_id = payments.id and h.status in ('done', 'failed'))`, [opId])).rows[0]!.n);

/* 25 dic (Hogar) · Con el tope del estado, la pantalla enseñó también lo que vuelve, lo que se suelta y lo de en persona: tienen que ser los mismos. Una que no los dice no aprueba. */
type VioTope = { vuelve?: number; suelta?: number; persona?: number };
const SIN_TOPE: AlAprobar = { toca: false, retener: 0, suelta: 0, vuelve: 0, persona: 0, regla: null };
const topeVisto = (t: AlAprobar, v: VioTope) => !t.toca || ((v.persona ?? -1) === t.persona && (v.vuelve ?? -1) === t.vuelve && (v.suelta ?? -1) === t.suelta);
/* Retenida la nueva: lo de antes queda marcado para soltar y el depósito permitido, anotado; todo o nada. */
async function anotarAlAprobar(c: PoolClient, o: Op, ids: string[], t: AlAprobar, total: number, pi: string | null): Promise<void> {
  if (o.det?.rubro !== "hogar") return;
  if (t.toca && t.retener > 0 && !pi) throw new Error("estimados: el tope pedía retener y no se retuvo nada"); // antes de soltar lo que ya estaba
  if (t.suelta) await marcarSoltadas(c, ids, t.suelta);
  await anotarTope(c, o.id, await topeAlAprobar(c, o.id, total));
}

/* ── Validar las líneas que manda el negocio (el servidor decide; el cliente solo muestra) ── */
export type LineaIn = { urg: string; t: string; why: string; piezas: { n: string; cents: number }[]; horas: number; foto: string | null; tEn?: string; whyEn?: string; piezasEn?: string[] };
type LineaOk = { urg: "now" | "soon" | "later"; t: Bi; why: Bi; parts: { n: Bi; cents: number }[]; partsC: number; horas: number; foto: string | null };
const PIEZA_MAX = 2_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function limpiar(L: unknown, extra: boolean): LineaOk[] | Bi {
  if (!Array.isArray(L) || !L.length) return { es: "Agrega al menos una línea.", en: "Add at least one line." };
  if (L.length > 20) return { es: "Hasta 20 líneas por estimado.", en: "Up to 20 lines per estimate." };
  const out: LineaOk[] = [];
  for (const x of L as LineaIn[]) {
    const urg = extra ? "now" : x?.urg;
    if (!["now", "soon", "later"].includes(urg)) return { es: "Cada línea dice si es necesaria ahora, recomendada o puede esperar.", en: "Each line says if it is needed now, recommended or can wait." };
    const t = String(x.t ?? "").trim().replace(/\s+/g, " "), why = String(x.why ?? "").trim().replace(/\s+/g, " ");
    if (t.length < 2 || t.length > 90) return { es: "Cada línea lleva qué es (2 a 90 letras).", en: "Each line needs what it is (2 to 90 characters)." };
    if (why.length < 2 || why.length > 240) return { es: `«${t}»: di por qué hace falta.`, en: `“${t}”: say why it is needed.` };
    const P = Array.isArray(x.piezas) ? x.piezas : [];
    if (P.length > 6) return { es: "Hasta 6 piezas o materiales por línea.", en: "Up to 6 parts or materials per line." };
    const parts = P.map((p, j) => ({ n: { es: String(p?.n ?? "").trim().slice(0, 60), en: String(x.piezasEn?.[j] ?? p?.n ?? "").trim().slice(0, 60) }, cents: Math.round(Number(p?.cents)) }));
    const cara = parts.find((p) => p.cents > PIEZA_MAX);
    if (cara) return { es: `«${cara.n.es || t}»: cada pieza o material va hasta ${money(PIEZA_MAX)}. Si cuesta más, repártelo en dos.`, en: `“${cara.n.en || t}”: each part or material goes up to ${money(PIEZA_MAX)}. If it costs more, split it in two.` };
    if (parts.some((p) => !p.n.es || !(p.cents >= 0))) return { es: `«${t}»: cada pieza o material lleva nombre y precio.`, en: `“${t}”: each part or material needs a name and a price.` };
    const horas = Math.round(Number(x.horas) * 10) / 10;
    if (!(horas >= 0) || horas > 200) return { es: `«${t}»: las horas van de 0 a 200.`, en: `“${t}”: hours go from 0 to 200.` };
    const partsC = parts.reduce((n, p) => n + p.cents, 0);
    if (partsC + horas <= 0) return { es: `«${t}»: ponle precio (pieza, material o mano de obra).`, en: `“${t}”: give it a price (part, material or labor).` };
    const foto = typeof x.foto === "string" && UUID.test(x.foto) ? x.foto : null;
    if ((urg === "now" || extra) && !foto) return { es: `«${t}»: lo necesario ahora va con foto (el cliente la ve).`, en: `“${t}”: what is needed now goes with a photo (the client sees it).` };
    out.push({ urg: urg as LineaOk["urg"], t: { es: t, en: String(x.tEn ?? t).trim().slice(0, 90) || t }, why: { es: why, en: String(x.whyEn ?? why).trim().slice(0, 240) || why }, parts, partsC, horas, foto });
  }
  return out;
}

async function insertarLineas(c: PoolClient, o: Op, estId: string, L: LineaOk[], extra: boolean, actorId: string): Promise<boolean> {
  let i = Number((await c.query<{ n: number }>(`select coalesce(max(sort), -1)::int + 1 as n from estimate_lines where estimate_id = $1::bigint`, [estId])).rows[0]!.n);
  for (const l of L) {
    const id = (await c.query<{ id: string }>(
      `insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, photo_id, is_extra)
       values ($1::bigint, $2::bigint, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8, $9, $10::uuid, $11) returning id::text`,
      [estId, o.id, i++, l.urg, JSON.stringify(l.t), JSON.stringify(l.why), JSON.stringify(l.parts), l.partsC, l.horas, l.foto, extra])).rows[0]!.id;
    if (l.foto) {
      // La foto la subió quien arma el estimado y no está usada en otra cosa.
      const u = await c.query(`update media set owner_kind = 'estimate_line', owner_id = $1 where id = $2::uuid and uploaded_by = $3 and owner_kind = 'user' and status = 'visible'`, [id, l.foto, actorId]);
      // Una versión nueva del estimado puede reusar la foto de una línea anterior de la misma cita.
      if (!u.rowCount && !(await c.query(`select 1 from estimate_lines where photo_id = $1::uuid and operation_id = $2::bigint and id <> $3::bigint`, [l.foto, o.id, id])).rowCount) return false;
    }
  }
  return true;
}

/* Una urgencia de auxilio de Auto (la cita que nace de aceptarEm) se paga al negocio al terminar, al precio de salida: nunca lleva estimado ni
   «algo más» en la app. La de Hogar sí (lo que haga falta después de la salida se cotiza en la app). La regla vive solo aquí. */
const URGENCIA_AUTO = no("Una urgencia de auxilio no lleva estimado ni extras en la app: se paga al negocio al terminar.", "A roadside emergency has no estimate or extras in the app: it is paid to the business when the job is done.");
export async function abrirEstimado(c: PoolClient, negocio: string, numero: string, porCliente: string | null): Promise<Op | typeof URGENCIA_AUTO | null> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  const o = (await c.query<Op>(`${SEL} and o.business_id = $1 and o.number = $2 ${porCliente ? "and o.user_id = $3" : ""} for update of o`, porCliente ? [negocio, numero, porCliente] : [negocio, numero])).rows[0] ?? null;
  if (!o || !(o.det?.rubro === "auto" || o.det?.rubro === "hogar")) return null;
  if (o.det.rubro === "auto" && o.det.emer) return URGENCIA_AUTO;
  return o;
}
const VERSION_NUEVA = no("El negocio mandó una versión nueva. Mírala antes de responder.", "The business sent a new version. Look at it before you answer.", { cambio: true });
const OTRO_NUMERO = no("El monto cambió. Míralo otra vez antes de aprobar.", "The amount changed. Check it again before approving.", { cambio: true });
const YA = no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
/* 24 dic · El negocio pidió parar (estimado-silencio › pedirPararAlEquipo): mientras el equipo decide no se pregunta, no se aprueba ni se retira nada (y nada nuevo se retiene). */
export const pidioParar = (o: { detail: string | null; det: unknown }): boolean => ["work", "xtra"].includes(o.detail ?? "") && !!(o.det as { sm?: { pide?: string } } | null)?.sm?.pide;
export const EN_REVISION = no("El equipo de To'Latino está revisando esta cita: por ahora no se pide ni se aprueba nada nuevo.", "The To'Latino team is reviewing this booking: for now nothing new is asked or approved.");
const negocioDe = async (numero: string, userId: string) => (await db().query<{ b: string }>(`select business_id as b from operations where number = $1 and user_id = $2 and kind = 'appointment'`, [numero, userId])).rows[0]?.b ?? null;

/* 21 dic (Auto D-3, cambio 21) · unaVez: la llave de los avisos de progreso (cita_trabajando:<opId>, cita_entregada:<opId>): se llega a
   ellos por más de un camino y se vuelve a entrar (xtra → work); la marca por persona (notif_once) los deja salir una sola vez. */
async function avisarC(numero: string, tpl: string, v: Record<string, string | { es: string; en: string }>, o: { unaVez?: string } = {}) {
  const d = (await db().query<{ uid: string; negocio: string }>(`select o.user_id::text as uid, b.name as negocio from operations o join businesses b on b.id = o.business_id where o.number = $1`, [numero])).rows[0];
  if (!d) return;
  await (await import("./avisos")).avisar(d.uid, tpl, { negocio: d.negocio, num: numero, ...v }, { href: `/cita/${numero}`, ref: ["appointment", numero], ...(o.unaVez ? { unaVez: o.unaVez } : {}) });
}
const SIN_MONTO: Bi = { es: "pago", en: "payment" }; // la frase de quien no lleva Cobros: «La retención de pago de la cita…»
async function avisarN(numero: string, tpl: string, v: import("./aviso-dinero").VarsNegocio) {
  const d = (await db().query<{ biz: string; cliente: string }>(`select o.business_id as biz, coalesce(u.first_name, '') as cliente from operations o join users u on u.id = o.user_id where o.number = $1`, [numero])).rows[0];
  if (!d) return;
  await (await import("./avisos")).avisarNegocio(d.biz, tpl, { cliente: d.cliente, num: numero, ...v }, { href: `/panel/${d.biz}/hoy?det=cita:${numero}`, ref: ["appointment", numero] });
}

/* 22 dic (D1) · Horas a $0 no se mandan. tarifaDe nunca da 0: esto frena «algo más» sobre un estimado viejo que se guardó con tarifa 0 (cambiársela cambiaría
   las líneas que el cliente ya aprobó). */
const sinTarifa = (rate: number, L: LineaOk[]) => rate <= 0 && L.some((l) => l.horas > 0);
const SIN_TARIFA = no("Este estimado no tiene tarifa por hora. Quita las horas y pon la mano de obra con su precio.", "This estimate has no hourly rate. Remove the hours and enter the labor with its price.");
const SIN_TASA = no("Falta el impuesto de tu estado: To’Latino lo revisa.", "Your state’s tax is missing: To’Latino will check it.");
/* 0788 · La regla de impuesto de su ciudad, solo si el negocio está en el estado de su ciudad; si no, no hay tasa (null) y no se manda. */
async function tasaEstimado(c: Q, negocio: string, ciudad: string, cat: string): Promise<{ p: number; l: number } | null> {
  const r = (await c.query<{ ok: boolean; p: number | null; l: number | null }>(
    `select ciudad_da_tasa($1) as ok, t.p, t.l from (select 1) x left join lateral (select parts_bp as p, labor_bp as l from tax_rules where city_id = $2 and category_id = $3 and effective_from <= now() order by effective_from desc, id desc limit 1) t on true`, [negocio, ciudad, cat])).rows[0]!;
  return r.ok ? { p: r.p ?? 0, l: r.l ?? 0 } : null;
}

/* ── El negocio manda el estimado (o una versión nueva mientras el cliente no responde) ── */
export async function mandarEstimado(negocio: string, numero: string, actorId: string, L: unknown, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  const lin = limpiar(L, false);
  if (!Array.isArray(lin)) return { ok: false, msg: lin };
  let tpl = "";
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrirEstimado(c, negocio, numero, null);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    if ("msg" in o) return o;
    if (await sinNadie(c, o.id)) return SIN_QUIEN;
    if (o.status !== "confirmed" || !["in", "est"].includes(o.detail ?? "")) return YA;
    const freno = await frenoPorReclamo(c, o.id, "estimado"); if (freno) return { ok: false, msg: freno }; // S-85
    if (!conEstimado(o.det?.rubro, o.det?.k ?? o.k)) return no("Este servicio tiene precio cerrado: lo que encuentres va como «Algo más».", "This service has a set price: anything you find goes as “Something else”.");
    if ((await c.query(`select 1 from estimates where operation_id = $1::bigint and status = 'answered'`, [o.id])).rowCount) return no("Ya respondió el estimado: lo nuevo va como «Algo más».", "They already answered: anything new goes as “Something else”.");
    const prev = (await c.query<{ v: number }>(`update estimates set status = 'superseded' where operation_id = $1::bigint and status = 'sent' returning version as v`, [o.id])).rows[0];
    const mem = (await c.query<{ id: string }>(`select id::text from business_members where business_id = $1 and user_id = $2 and status = 'active' order by (kind = 'owner') desc limit 1`, [negocio, actorId])).rows[0]?.id ?? null;
    const rate = await tarifaDe(c, negocio);
    if (sinTarifa(rate, lin)) { await c.query("rollback"); return SIN_TARIFA; }
    const tax = await tasaEstimado(c, negocio, o.city, o.cat);
    if (!tax) { await c.query("rollback"); return SIN_TASA; }
    const rg = regla(o), v = (await c.query<{ v: number }>(`select coalesce(max(version), 0)::int + 1 as v from estimates where operation_id = $1::bigint`, [o.id])).rows[0]!.v;
    const est = (await c.query<{ id: string }>(
      `insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, created_by) values ($1::bigint, $2, $3, 'sent', $4, $5, $6, $7, $8, $9) returning id::text`,
      [o.id, o.city, v, rate, tax.p, tax.l, rg.base, rg.credit, mem])).rows[0]!.id;
    if (!(await insertarLineas(c, o, est, lin, false, actorId))) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    const tot = Number((await c.query<{ n: number }>(`select coalesce(sum(line_total_cents), 0)::int as n from estimate_lines where estimate_id = $1::bigint`, [est])).rows[0]!.n);
    await c.query(`update operations set status_detail = 'est', details = details - 'ee', updated_at = now() where id = $1::bigint`, [o.id]);
    await ev(c, o.id, "estimate_sent", "member", actorId, prev
      ? { es: `Mandaste la versión ${v} del estimado · ${lin.length} ${lin.length === 1 ? "línea" : "líneas"} · ${money(tot)}`, en: `You sent estimate version ${v} · ${lin.length} ${lin.length === 1 ? "line" : "lines"} · ${money(tot)}` }
      : { es: `Mandaste el estimado · ${lin.length} ${lin.length === 1 ? "línea" : "líneas"} · ${money(tot)}`, en: `You sent the estimate · ${lin.length} ${lin.length === 1 ? "line" : "lines"} · ${money(tot)}` });
    tpl = o.det?.rubro === "hogar" ? "est_listo_h" : "est_listo";
    return { ok: true };
  });
  if (r.ok) await avisarC(numero, tpl, {});
  return r;
}

/* ── El cliente aprueba línea por línea (ids = las que aprueba; ninguna = solo el diagnóstico o la visita). `vioMinimo`: la pantalla le dijo que la
   visita es lo mínimo. Si esa no es la regla de su cita y con la suya pagaría otra cosa, no se guarda nada y se le pide mirar otra vez. ── */
export async function decidirEstimado(userId: string, numero: string, ids: unknown, pm: string | null, vioMinimo = false, vio: { v?: number; retiene?: number } & VioTope = {}): Promise<Res<{ retenido: number }>> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  const biz = await negocioDe(numero, userId);
  if (!biz) return no("Esa cita no existe.", "That booking does not exist.");
  const sel = Array.isArray(ids) ? [...new Set(ids.map(String).filter((x) => /^\d{1,18}$/.test(x)))] : [];
  let aviso: import("./aviso-dinero").VarsNegocio | null = null, retenido = 0, trabaja: string | null = null, hogar: string | null = null;
  const r = await txConRetencion(async (c, gd): Promise<Res<{ retenido: number }>> => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { usuario: userId }); // Seguridad · S-02 (0471)
    const vivas = await tomarRetenidas(c, biz, numero);
    const o = await abrirEstimado(c, biz, numero, userId);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    if ("msg" in o) return o;
    if (o.status !== "confirmed" || o.detail !== "est") return YA;
    const e = (await c.query<{ id: string; v: number; credit: number }>(`select id::text, version as v, credit_cents as credit from estimates where operation_id = $1::bigint and status = 'sent' order by version desc limit 1`, [o.id])).rows[0];
    if (!e) return YA;
    // 24 dic · Se responde la versión que se vio. Una pantalla que no la dice solo puede aprobar líneas (son de su versión) o responder la primera.
    if (vio.v == null ? !sel.length && e.v > 1 : vio.v !== e.v) return VERSION_NUEVA;
    const L = (await c.query<{ id: string; tot: number }>(`select id::text, line_total_cents as tot from estimate_lines where estimate_id = $1::bigint and not is_extra`, [e.id])).rows;
    if (sel.some((x) => !L.some((l) => l.id === x))) return no("El estimado cambió. Revísalo otra vez.", "The estimate changed. Review it again.");
    const apr = L.filter((l) => sel.includes(l.id)).reduce((s, l) => s + l.tot, 0);
    const minimo = !siNoCita(o); // «gratis si lo arreglan» no tiene mínimo
    if (vioMinimo !== minimo && descuentoVisita(e.credit, apr, sel.length > 0, true) !== descuentoVisita(e.credit, apr, sel.length > 0, false))
      return o.det?.rubro === "auto" ? no("Cambió cómo se descuenta el diagnóstico. Abre la cita otra vez y mira el total antes de aprobar.", "How the diagnosis is credited changed. Open the booking again and check the total before approving.")
        : no("Cambió cómo se descuenta la visita. Abre la cita otra vez y mira el total antes de aprobar.", "How the visit is credited changed. Open the booking again and check the total before approving.");
    // Decisión DE · Aprobar un arreglo es comprometer algo nuevo; no aprobar ninguno (pagar solo lo ya aceptado) siempre se puede.
    if (sel.length) { const pn = await puedeCobrarNuevo({ negocio: biz, persona: userId }, c); if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, "cliente") }; }
    await c.query(`update estimate_lines set decision = case when id = any($2::bigint[]) then 'ok' else 'no' end, decided_at = now() where estimate_id = $1::bigint`, [e.id, sel]);
    await c.query(`update estimates set status = 'answered', answered_at = now(), visit_min = $2 where id = $1::bigint`, [e.id, minimo]);
    const st = await estadoEstimado(c, o.id);
    // 25 dic (Hogar) · Con el tope del estado se retiene lo que cabe; el resto se paga en persona al terminar. Sin regla que toque, lo de siempre.
    const total = Math.max(0, st.dinero.apTotal - st.dinero.rebaja), t = alAprobar({ total, hoy: Math.max(0, st.dinero.objetivo - (await vivoRetenido(c, o.id))), tarjeta: st.dinero.tarjeta, tope: st.tope }), falta = t.retener;
    if (!topeVisto(t, vio)) { await c.query("rollback"); return OTRO_NUMERO; }
    if (vio.retiene != null && vio.retiene !== falta) { await c.query("rollback"); return OTRO_NUMERO; }
    const h = await retenerFalta(c, o, "estimate", e.v, `v${e.v}`, pm, falta, gd);
    if (!h.ok) { await c.query("rollback"); return h; }
    if (h.pi) retenido = falta;
    await anotarAlAprobar(c, o, vivas, t, total, h.pi);
    if (o.det?.rubro === "hogar") hogar = o.id;
    const n = sel.length;
    await c.query(`update operations set status_detail = $2, details = details - 'ee', updated_at = now() where id = $1::bigint`, [o.id, n ? "work" : "ready"]);
    await ev(c, o.id, "lines_approved", "user", userId, n
      ? { es: `Aprobó ${n} de ${L.length} · ${money(apr)}`, en: `Approved ${n} of ${L.length} · ${money(apr)}` }
      : { es: "No aprobó arreglos", en: "Approved no repairs" });
    aviso = { n: String(n), de: String(L.length), monto: soloCobros(money(apr), { es: "míralo en la cita", en: "see the booking" }) };
    if (n > 0 && o.det?.rubro === "auto") trabaja = o.id; // cambio 21: «Empezaron con tu carro» solo si aprobó algo (con nada, pasa a «listo»)
    return { ok: true, retenido };
  });
  if (r.ok && hogar) await cumplirTope(hogar);
  if (r.ok && aviso) await avisarN(numero, "biz_est_ok", aviso);
  if (r.ok && trabaja) await avisarC(numero, "cita_trabajando", {}, { unaVez: `cita_trabajando:${trabaja}` }); // NO en decidirExtra: work se vuelve a entrar tras cada «Algo más»
  return r;
}

/* ── «Algo más»: el negocio para y pregunta (foto + precio). Una a la vez. ── */
export async function pedirExtra(negocio: string, numero: string, actorId: string, linea: unknown, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  const lin = limpiar([linea], true);
  if (!Array.isArray(lin)) return { ok: false, msg: lin };
  let que = "";
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrirEstimado(c, negocio, numero, null);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    if ("msg" in o) return o;
    const pn = await puedeCobrarNuevo({ negocio }, c); // Decisión DE · preguntar por algo más es empezar algo nuevo
    if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, "negocio") };
    if (await sinNadie(c, o.id)) return SIN_QUIEN;
    if (o.status !== "confirmed" || o.detail !== "work") return no("«Algo más» se pide mientras trabajas.", "“Something else” is asked while working.");
    if (pidioParar(o)) return EN_REVISION;
    const freno = await frenoPorReclamo(c, o.id, "extra"); if (freno) return { ok: false, msg: freno }; // S-85
    if ((await c.query(`select 1 from estimate_lines where operation_id = $1::bigint and is_extra and decision is null`, [o.id])).rowCount) return no("Ya hay una pregunta esperando al cliente.", "A question is already waiting for the client.");
    // Un precio cerrado no trae estimado: «algo más» cuelga de un estimado sin líneas propias (con su tarifa e impuesto).
    const ya = (await c.query<{ id: string; r: number }>(`select id::text, labor_rate_cents as r from estimates where operation_id = $1::bigint and status = 'answered' order by version desc limit 1`, [o.id])).rows[0];
    const rate = ya ? ya.r : await tarifaDe(c, negocio);
    if (sinTarifa(rate, lin)) return SIN_TARIFA;
    let e = ya?.id;
    if (!e) {
      const tax = await tasaEstimado(c, negocio, o.city, o.cat);
      if (!tax) return SIN_TASA;
      const rg = regla(o);
      e = (await c.query<{ id: string }>(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values ($1::bigint, $2, 1, 'answered', $3, $4, $5, $6, 0, now()) returning id::text`,
        [o.id, o.city, rate, tax.p, tax.l, rg.base])).rows[0]!.id;
    }
    if (!(await insertarLineas(c, o, e, lin, true, actorId))) { await c.query("rollback"); return no("La foto ya no está. Súbela otra vez.", "The photo is gone. Upload it again."); }
    const tot = Number((await c.query<{ n: number }>(`select line_total_cents as n from estimate_lines where operation_id = $1::bigint and is_extra and decision is null`, [o.id])).rows[0]!.n);
    await c.query(`update operations set status_detail = 'xtra', details = details - 'ee', updated_at = now() where id = $1::bigint`, [o.id]);
    await ev(c, o.id, "extra_asked", "member", actorId, { es: `Preguntaste: ${lin[0]!.t.es} · ${money(tot)}`, en: `You asked: ${lin[0]!.t.en} · ${money(tot)}` });
    que = lin[0]!.t.es;
    return { ok: true };
  });
  if (r.ok) await avisarC(numero, "xtra_pide", { que });
  return r;
}

export async function decidirExtra(userId: string, numero: string, si: boolean, pm: string | null, vio: { retiene?: number; linea?: string } & VioTope = {}): Promise<Res<{ retenido: number }>> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  const biz = await negocioDe(numero, userId);
  if (!biz) return no("Esa cita no existe.", "That booking does not exist.");
  let que = "", retenido = 0, hogar: string | null = null;
  const r = await txConRetencion(async (c, gd): Promise<Res<{ retenido: number }>> => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { usuario: userId }); // Seguridad · S-02 (0471)
    const vivas = await tomarRetenidas(c, biz, numero);
    const o = await abrirEstimado(c, biz, numero, userId);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    if ("msg" in o) return o;
    if (o.status !== "confirmed" || o.detail !== "xtra") return YA;
    if (si && pidioParar(o)) return EN_REVISION; // un «no» no mueve dinero, y la cita sigue con el equipo
    const l = (await c.query<{ id: string; t: Bi; tot: number }>(`select id::text, title as t, line_total_cents as tot from estimate_lines where operation_id = $1::bigint and is_extra and decision is null`, [o.id])).rows[0];
    if (!l) return YA;
    if (vio.linea != null && vio.linea !== l.id) return OTRO_NUMERO;
    // Se retiene solo lo aprobado ahora: el número del botón. Lo que se paga en persona sigue en persona (S-108).
    const falta = si ? (await estadoEstimado(c, o.id)).mas?.retiene ?? 0 : 0;
    if (si && vio.retiene != null && vio.retiene !== falta) return OTRO_NUMERO;
    const st = si && o.det?.rubro === "hogar" ? await estadoEstimado(c, o.id) : null, mas = st?.mas;
    if (mas?.tope && !topeVisto(mas.tope, vio)) return OTRO_NUMERO;
    if (si) { const pn = await puedeCobrarNuevo({ negocio: biz, persona: userId }, c); if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, "cliente") }; }
    await c.query(`update estimate_lines set decision = $2, decided_at = now() where id = $1::bigint`, [l.id, si ? "ok" : "no"]);
    if (si) {
      const seq = Number((await c.query<{ n: number }>(`select coalesce(max(seq), 0)::int + 1 as n from payments where operation_id = $1::bigint and kind = 'extra'`, [o.id])).rows[0]!.n);
      const h = await retenerFalta(c, o, "extra", seq, `l${l.id}`, pm, falta, gd);
      if (!h.ok) { await c.query("rollback"); return h; }
      if (h.pi) retenido = falta;
      if (st && mas) { await anotarAlAprobar(c, o, vivas, mas.tope ?? SIN_TOPE, st.dinero.final + mas.sube, h.pi); hogar = o.id; }
    }
    await c.query(`update operations set status_detail = 'work', details = details - 'ee', updated_at = now() where id = $1::bigint`, [o.id]);
    await ev(c, o.id, si ? "extra_ok" : "extra_no", "user", userId, si ? { es: `Aprobó: ${l.t.es} · ${money(l.tot)}`, en: `Approved: ${l.t.en} · ${money(l.tot)}` } : { es: `No aprobó: ${l.t.es}`, en: `Declined: ${l.t.en}` });
    que = l.t.es;
    return { ok: true, retenido };
  });
  if (r.ok && hogar) await cumplirTope(hogar);
  if (r.ok) await avisarN(numero, si ? "biz_xtra_ok" : "biz_xtra_no", { que });
  return r;
}

/* ── Lo final: una línea aprobada puede bajar (nunca subir) antes de entregar. Todo o nada: con el candado puesto se leen y bloquean todas las líneas, se
   revisan todas y solo entonces se escribe. Una línea repetida («5» y «05») o un monto que no es número: no se guarda nada. ── */
export async function ajustarFinal(negocio: string, numero: string, actorId: string, finales: unknown, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero) || !finales || typeof finales !== "object" || Array.isArray(finales)) return no("Esa cita no existe.", "That booking does not exist.");
  const crudo = Object.entries(finales as Record<string, unknown>), MAL = no("Revisa los montos.", "Check the amounts.");
  if (!crudo.length || crudo.length > 200 || crudo.some(([k, v]) => !/^\d{1,18}$/.test(k) || typeof v !== "number" || !Number.isFinite(v) || v < 0)) return MAL;
  const F = crudo.map(([k, v]) => [k, v === null || v === "" ? NaN : Math.round(Number(v))] as const); // un monto vacío no es $0: se rechaza
  if (F.some(([, v]) => !(v >= 0))) return no("Revisa los montos.", "Check the amounts.");
  const pide = new Map(F.map(([k, v]) => [String(BigInt(k)), v]));
  if (pide.size !== F.length) return MAL;
  let aviso: { tpl: string; antes: number; total: number } | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrirEstimado(c, negocio, numero, null);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    if ("msg" in o) return o;
    if (await sinNadie(c, o.id)) return SIN_QUIEN;
    if (o.status !== "confirmed" || !["work", "ready"].includes(o.detail ?? "")) return YA;
    const L = (await c.query<{ id: string; tot: number; fin: number | null }>(
      `select id::text, line_total_cents as tot, final_cents as fin from estimate_lines where operation_id = $1::bigint and decision = 'ok' and id = any($2::bigint[]) order by estimate_lines.id for update`, [o.id, [...pide.keys()]])).rows;
    if (L.length !== pide.size) return no("Esa línea no está aprobada.", "That line is not approved.");
    const alta = L.find((l) => pide.get(l.id)! > l.tot);
    if (alta) return no(`Lo final no puede pasar lo aprobado (${money(alta.tot)}).`, `The final amount cannot go over what was approved (${money(alta.tot)}).`);
    const total = async () => Number((await c.query<{ n: number | null }>(`select total as n from cita_total_final($1::bigint)`, [o.id])).rows[0]?.n ?? 0);
    const antes = await total(), baja = L.reduce((n, l) => n + (l.fin ?? l.tot) - pide.get(l.id)!, 0);
    // Sin monto propio la que queda como lo aprobado.
    await c.query(`update estimate_lines l set final_cents = x.v from unnest($2::bigint[], $3::integer[]) as x(id, v) where l.id = x.id and l.operation_id = $1::bigint`,
      [o.id, L.map((l) => l.id), L.map((l) => (pide.get(l.id) === l.tot ? null : pide.get(l.id)!))]);
    const despues = await total(), minimo = baja > 0 && antes - despues < baja; // lo mínimo es la visita: el total baja menos que la línea
    await ev(c, o.id, "final_adjusted", "member", actorId, baja > 0 ? { es: `Lo final bajó ${money(baja)}${minimo ? ` · el total queda en ${money(despues)}` : ""}`, en: `Final went down ${money(baja)}${minimo ? ` · the total stays at ${money(despues)}` : ""}` }
      : L.every((l) => pide.get(l.id) === l.tot) ? { es: "Lo final quedó como lo aprobado", en: "Final kept as approved" } : { es: `Lo final quedó en ${money(despues)}`, en: `Final set to ${money(despues)}` });
    if (despues !== antes) aviso = { tpl: despues < antes ? "est_baja" : "est_sube", antes, total: despues }; // subir: solo lo que se había bajado, nunca más de lo aprobado
    return { ok: true };
  });
  // Uno por cambio: guardar lo mismo otra vez no mueve el total y no avisa.
  if (r.ok && aviso) { const a = aviso as { tpl: string; antes: number; total: number }; await avisarC(numero, a.tpl, { antes: money(a.antes), total: money(a.total) }); }
  return r;
}

/* ── 24 dic · Lo que ya le pagaron en persona, con la cita abierta: la app no lo cobra. El monto es el que falta en persona según el servidor; `vio`, el que el negocio
   vio al tocar. `como` nulo lo quita (se equivocó). Es un dato, no un cobro. Ya cerrada, lo anota citaPagoLocal (lib/cita-cierre.ts). ── */
const CON_CARRO = ["in", "est", "work", "xtra", "ready"];
export async function anotarMostrador(negocio: string, numero: string, actorId: string, como: ComoPago | null, vio: number, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  if (como !== null && !["cash", "card", "other"].includes(como)) return no("Elige cómo te pagó.", "Choose how they paid.");
  return txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrirEstimado(c, negocio, numero, null);
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    if ("msg" in o) return o;
    if (o.status !== "confirmed" || !CON_CARRO.includes(o.detail ?? "")) return YA;
    const n = como === null ? o.most : (await estadoEstimado(c, o.id)).dinero.cierre.local;
    if (n <= 0) return no("No queda nada por anotar.", "There is nothing to note.");
    if (vio !== n) return no(`El monto cambió: ahora son ${money(n)}. Revísalo y vuelve a tocar.`, `The amount changed: it is now ${money(n)}. Check it and tap again.`, { cambio: true });
    await c.query(`update operations set counter_cents = $2, counter_how = $3, updated_at = now() where id = $1::bigint`, [o.id, como === null ? 0 : o.most + n, como]);
    const L: Record<string, Bi> = { cash: { es: "en efectivo", en: "in cash" }, card: { es: "con tarjeta, en persona", en: "by card, in person" }, other: { es: "de otra forma", en: "another way" } };
    await ev(c, o.id, como === null ? "counter_undone" : "counter_paid", "member", actorId, como === null ? { es: `El negocio quitó el pago en persona de ${money(n)}`, en: `The business removed the ${money(n)} in-person payment` }
      : { es: `Según el negocio, pagó ${money(n)} ${L[como]!.es}`, en: `According to the business, ${money(n)} was paid ${L[como]!.en}` });
    return { ok: true };
  });
}

/* ── Liquidar (dentro de la transacción que cierra la cita): fija cuánto se cobra de cada retención. Después de
   confirmar la transacción, `cobrarLiquidacion` hace las llamadas a la pasarela (idempotentes; repararPagos reintenta). ── */
export async function planLiquidar(c: PoolClient, opId: string, actor: "user" | "member" | "system", actorId: string | null): Promise<void> {
  const st = await estadoEstimado(c, opId), d = st.dinero;
  const P = (await c.query<{ id: string; held: number; viva: boolean }>(
    `select id::text, held_cents as held, ${NO_MUERTA} as viva from payments where operation_id = $1::bigint and kind in ('estimate', 'extra') and status = 'held'
        and not exists (select 1 from hold_renewals h where h.payment_id = payments.id and h.status in ('done', 'failed')) order by case kind when 'estimate' then 0 else 1 end, seq`, [opId])).rows;
  // Lo que se cobra a la tarjeta es lo que dijo la pantalla (d.cierre): lo de en persona no pasa a la tarjeta.
  let resto = d.cierre.tarjeta;
  // A domicilio no hay local: se paga al negocio, en persona.
  const enCasa = !!(await c.query(`select 1 from operations where id = $1::bigint and (details->>'rubro' = 'hogar' or details->>'dom' = 'true')`, [opId])).rowCount;
  for (const p of P) { const t = p.viva ? Math.min(resto, p.held) : 0; resto -= t; await c.query(`update payments set capture_target_cents = $2, updated_at = now() where id = $1::bigint`, [p.id, t]); }
  await aplicarRebaja(c, opId); // 22 dic (S4) · lo acordado en la Ayuda queda aplicado aquí, una vez: d.final ya viene rebajado
  // La sobra la anotó la base al cerrar (0587), sin lo que ya devolvió el banco (devolverSobra); d.vuelve la trae junto con la parte de la rebaja, que ya tiene su línea.
  const sobra = Number((await c.query<{ n: number | null }>(`select greatest(0, o.surplus_cents - ${PERDIDO}) as n from operations o where o.id = $1::bigint`, [opId])).rows[0]?.n ?? 0);
  if (!st.estimado && !st.extras.length && !sobra) return;
  const tarj = d.cierre.tarjeta - resto, enP = Math.max(0, d.final - d.dep - tarj);
  await ev(c, opId, "settled", actor, actorId, sobra > 0
    ? { es: `Lo final: ${money(d.final)} · vuelven ${money(sobra)} a la tarjeta: es lo que sobró del depósito`, en: `Final: ${money(d.final)} · ${money(sobra)} goes back to the card: what was left of the deposit` }
    : tarj > 0
    ? { es: `Lo final: ${money(d.final)} · en tarjeta ${money(tarj)}${enP ? ` · ${enCasa ? "al negocio, en persona," : "en el local"} ${money(enP)}` : ""}`, en: `Final: ${money(d.final)} · on card ${money(tarj)}${enP ? ` · ${enCasa ? "to the business, in person," : "in person"} ${money(enP)}` : ""}` }
    : { es: `Lo final: ${money(d.final)} · se paga ${enCasa ? "al negocio, en persona" : "en el local"}${d.dep ? ` (menos el depósito de ${money(d.dep)})` : ""}`, en: `Final: ${money(d.final)} · paid ${enCasa ? "to the business, in person" : "in person"}${d.dep ? ` (minus the ${money(d.dep)} deposit)` : ""}` });
}

/* 25 dic (dinero) · Lo aprobado de una cita ya hecha que la tarjeta no dejó cobrar, con su alerta anotada: se suelta y pasa a pagarse en persona (cita_en_persona solo descuenta lo retenido). Conserva su monto
   por cobrar: la alerta sigue abierta y la cuenta de la cita dice qué no se cobró. Si no se pudo soltar, lo repite el barrido. */
async function pasarAEnPersona(opId: string): Promise<void> {
  const L = (await qAcceso<{ id: string; pi: string; t: number; num: string }>({ sistema: "estimados" },
    `select p.id::text, p.stripe_payment_intent as pi, p.capture_target_cents as t, o.number as num from payments p join operations o on o.id = p.operation_id
      where p.operation_id = $1::bigint and p.kind in ('estimate', 'extra') and p.status = 'held' and p.capture_target_cents > 0 and o.kind = 'appointment' and o.status = 'done' and ${YA_NO_SE_COBRA} order by p.id`, [opId])).rows;
  for (const p of L) {
    const s = await soltarSuelta(p.pi, { que: { es: `Cita ${p.num} (la tarjeta no se dejó cobrar)`, en: `Appointment ${p.num} (the card could not be charged)` }, monto: p.t, luego: "deja", ultimo: false });
    // La pasarela dice que ya la había cobrado: se le quita la marca y el barrido la anota como cobrada, con lo que se cobró de verdad (cobrarLiquidacion).
    if (s.e === "cobrada") {
      await qAcceso({ sistema: "estimados" }, `update payments set failure_code = null, updated_at = now() where id = $1::bigint and status = 'held' and stripe_payment_intent = $2`, [p.id, p.pi]);
      await (await import("./dinero-alertas")).cerrarAlertaSola("hold_stuck", `suelta:${p.pi}`, { es: "Era el cobro de esta cita: se anota como cobrado.", en: "It was this booking’s charge: it is recorded as charged." });
      continue;
    }
    // La que no se pudo soltar pasa al final de la fila: vuelve a los 10 minutos y no tapa a las demás.
    if (s.e !== "liberada") { await qAcceso({ sistema: "estimados" }, `update payments set updated_at = now() where id = $1::bigint and status = 'held'`, [p.id]); continue; }
    const u = await qAcceso({ sistema: "estimados" }, `update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held' and stripe_payment_intent = $2`, [p.id, p.pi]);
    if (u.rowCount) await ev(db(), opId, "payment_released", "system", null, { es: `${money(p.t)} no se pudieron cobrar en la tarjeta: se pagan en persona`, en: `${money(p.t)} could not be charged to the card: it is paid in person` });
  }
  if (L.length) await ponerEstadoPago(opId);
}
/* Cómo quedó el pago de la cita: retenido si queda algo retenido, cobrado si algo se cobró y, si todo se soltó, suelto. */
async function ponerEstadoPago(opId: string): Promise<void> {
  await qAcceso({ sistema: "estimados" }, `update operations set pay_status = (select case when bool_or(status = 'held') then 'held' when bool_or(status = 'captured') then 'captured' when bool_and(status in ('released', 'failed')) then 'released' else pay_status end from payments where operation_id = $1::bigint) where id = $1::bigint`, [opId]);
}
export async function cobrarLiquidacion(opId: string): Promise<void> {
  // 22 dic (S4) · Lo que la rebaja acordada pasa de lo que faltaba por cobrar vuelve de lo ya pagado. Un error aquí no detiene los cobros: lo termina barrerRebajas.
  await devolverRebaja(opId).catch((e) => { console.error(`[ayuda] rebaja de la operación ${opId}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); });
  // DS (23 dic) · Lo que sobró del depósito vuelve aquí, después de la rebaja. Lo que no salga lo termina barrerSobras.
  await devolverSobra(opId).catch((e) => { console.error(`[depósito] sobra de la operación ${opId}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); });
  const P = (await qAcceso<{ id: string; pi: string; held: number; t: number; num: string; uid: string; biz: string; city: string; vence: string | null }>({ sistema: "estimados" }, 
    `select p.id::text, p.stripe_payment_intent as pi, p.held_cents as held, p.capture_target_cents as t, o.number as num, p.user_id::text as uid, p.business_id as biz, p.city_id as city, (select ((p.held_at + interval '7 days') at time zone c.timezone)::date::text from cities c where c.id = p.city_id) as vence from payments p join operations o on o.id = p.operation_id
      where p.operation_id = $1::bigint and p.kind in ('estimate', 'extra') and p.status = 'held' and p.capture_target_cents is not null and not (p.capture_target_cents > 0 and ${YA_NO_SE_COBRA})`, [opId])).rows;
  if (!P.length) return;
  // Comisión sobre lo cobrado sin impuesto (proporcional al impuesto de lo aprobado).
  const tx0 = (await db().query<{ tax: number; tot: number }>(`select coalesce(sum(tax_cents), 0)::int as tax, coalesce(sum(line_total_cents), 0)::int as tot from estimate_lines where operation_id = $1::bigint and decision = 'ok'`, [opId])).rows[0]!;
  // Si la visita es lo mínimo (0733), la parte que lo aprobado no cubre también se cobra y no lleva impuesto.
  const parte = (await db().query<{ n: number }>(`select greatest(0, e.credit_cents - $2::int)::int as n from estimates e where e.operation_id = $1::bigint and e.status = 'answered' and e.visit_min and exists (select 1 from estimate_lines l where l.estimate_id = e.id and l.decision = 'ok' and not l.is_extra) order by e.version desc limit 1`, [opId, tx0.tot])).rows[0]?.n ?? 0;
  const sinImp = (n: number) => (tx0.tot ? Math.round(n * (1 - tx0.tax / (tx0.tot + parte))) : n);
  let cob = 0, lib = 0;
  const porCobrar = P.reduce((n, p) => n + p.t, 0);
  // La tarjeta suelta una retención a los 7 días: la primera fecha en que vence lo que falta por cobrar.
  const vence = P.filter((p) => p.t > 0 && p.vence).map((p) => p.vence!).sort()[0]?.split("-").map(Number);
  for (const p of P) {
    if (p.t > 0) {
      // Seguridad · S-128 · Justo antes de cobrar: con una disputa abierta de esta cita no se cobra. Sigue retenido, el equipo lo sabe (una vez) y el barrido lo vuelve a mirar.
      if ((await db().query<{ d: boolean }>(`select cita_en_disputa($1::bigint) as d`, [opId])).rows[0]?.d !== false) {
        await (await import("./dinero-alertas")).alertar("hold_stuck", `disputa:${opId}`, { monto: porCobrar, negocio: p.biz, ciudad: p.city, detalle: {
          es: `${p.num}: quedan ${money(porCobrar)} por cobrar de lo aprobado y el banco tiene una disputa abierta de esta cita. No se cobró. ${vence ? `La retención vence el ${vence[2]}/${vence[1]}/${vence[0]}. ` : ""}Se cobra solo cuando el banco conteste, si la retención sigue viva; si vence antes, resuélvelo con el negocio y la persona.`,
          en: `${p.num}: ${money(porCobrar)} of the approved work is still to be charged and the bank has an open dispute on this booking. Nothing was charged. ${vence ? `The hold expires on ${vence[1]}/${vence[2]}/${vence[0]}. ` : ""}It charges on its own once the bank answers, if the hold is still alive; if it expires first, sort it out with the business and the person.` } });
        continue;
      }
      const fee = Math.min(await comision(db(), "cita", sinImp(p.t)), p.t);
      const r = await pasarela.cobrar(p.pi, p.t, fee);
      if (!r.ok) { await qAcceso({ sistema: "estimados" }, `update payments set failure_code = $2, updated_at = now() where id = $1::bigint and status = 'held' and stripe_payment_intent = $3`, [p.id, r.codigo ?? "error", p.pi]);
        // S-130 · Lo que la pasarela ya no deja cobrar: el equipo lo sabe una vez y el barrido deja de reintentarlo (YA_NO_SE_COBRA).
        if (CAPTURA_TERMINAL.has(r.codigo ?? "")) await alertarNoSeCobra(opId, p.id, p.t, r.codigo!);
        if (CAPTURA_TERMINAL.has(r.codigo ?? "")) await (await import("./cobro-dicho")).avisarSinCobro(opId, { pid: p.id, pi: p.pi, monto: p.t }).catch((e) => console.error(`[estimados] cobro ${p.id}: el aviso no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
        continue; }
      // 25 nov · Ya capturado (reintento o respuesta perdida): se anota lo que Stripe capturó de verdad (r.cobrado), no lo pedido.
      const t = r.cobrado ?? p.t;
      const u = await qAcceso({ sistema: "estimados" }, `update payments set status = 'captured', amount_cents = $2, fee_cents = least($3::int, $2::int), captured_at = now(), failure_code = null, updated_at = now() where id = $1::bigint and status = 'held'`, [p.id, t, fee]);
      if (u.rowCount) { cob += t; lib += Math.max(0, p.held - t); await ev(db(), opId, "payment_captured", "system", null, { es: `Se cobraron ${money(t)}${p.held > t ? ` y se liberaron ${money(p.held - t)}` : ""}`, en: `${money(t)} charged${p.held > t ? ` and ${money(p.held - t)} released` : ""}` }); }
      // 25 nov (revisión de 621f214) · Otro monto que el pedido (Stripe ya lo había capturado): el equipo de dinero lo sabe (dinero-alertas › alertarOtroMonto).
      if (u.rowCount) await (await import("./dinero-alertas")).alertarOtroMontoPago(p.id, p.t, r.cobrado);
    } else {
      // 26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · Por cobros › soltarSuelta con su fila: la que Stripe ya había cobrado queda 'captured' con lo que
      // capturó y alerta; la que no se suelta la sigue soltando el barrido, ya no en silencio (al tope, SUELTA_INTENTOS, alerta; se cierra sola al soltarse).
      const r = await soltarSuelta(p.pi, { que: { es: `Cita ${p.num} (al liquidar no quedaba nada que cobrar de esta retención)`, en: `Appointment ${p.num} (nothing was left to charge from this hold at settlement)` },
        monto: p.held, persona: p.uid, negocio: p.biz, ciudad: p.city, pago: p.id, luego: "sigue" });
      if (r.e !== "liberada") continue;
      const u = await qAcceso({ sistema: "estimados" }, `update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held'`, [p.id]);
      if (u.rowCount) { lib += p.held; await ev(db(), opId, "payment_released", "system", null, { es: `Se liberaron ${money(p.held)} retenidos`, en: `${money(p.held)} held was released` }); }
    }
  }
  await pasarAEnPersona(opId);
  await ponerEstadoPago(opId);
  const num = P[0]!.num;
  if (cob > 0) {
    // 21 dic (Auto D-3, cambio 21) · Una cita de Auto que se entrega: el aviso de la entrega trae el monto cobrado y REEMPLAZA a «Pagado» (no se suman dos push por la misma entrega).
    const auto = (await db().query<{ id: string }>(`select id::text from operations where id = $1::bigint and details->>'rubro' = 'auto'`, [opId])).rows[0];
    if (auto) await avisarC(num, "cita_entregada", { monto: { es: `se cobró ${money(cob)} a tu tarjeta${lib > 0 ? ` y se liberó ${money(lib)}` : ""}`, en: `${money(cob)} charged to your card${lib > 0 ? ` and ${money(lib)} released` : ""}` } }, { unaVez: `cita_entregada:${opId}` });
    else await avisarC(num, "cita_pagada", { monto: money(cob), libre: lib > 0 ? { es: ` · liberado ${money(lib)}`, en: ` · ${money(lib)} released` } : "" });
    await avisarN(num, "biz_cita_pagada", { monto: soloCobros(money(cob), { es: "en la app", en: "in the app" }) });
  }
}

/* ── Retenciones de más de 7 días (la tarjeta suelta una autorización a los 7 días): a los 6 días y 20 horas se libera y se
   vuelve a retener fuera de sesión con la misma tarjeta. Si el banco no deja, ese monto se paga en el local y se avisa. ── */
/* 9t6 (0204) · Como una intención (lib/renovar-retencion.ts): «sin respuesta» no suelta la vieja ni avisa a nadie; se reintenta con la misma llave mientras
   Stripe la recuerda y la vieja sigue viva, y después se le pregunta a la pasarela. La vieja sigue retenida en el libro mientras la renovación va en camino
   (este barrido la vuelve a recorrer); las que ya se preguntaron hace menos de CADA_MIN esperan su turno sin tapar a las demás. */
export async function renovarRetenciones(negocio: string): Promise<void> {
  const RR = await import("./renovar-retencion");
  const L = (await qAcceso<{ id: string }>({ sistema: "estimados" }, 
    `select p.id::text from payments p join operations o on o.id = p.operation_id
      where p.business_id = $1 and p.status = 'held' and p.kind in ('estimate', 'extra') and p.capture_target_cents is null and o.status = 'confirmed' and (coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL} or exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status = 'pending' and h.sent_at is not null)) -- la muerta solo si su renovación ya salió: hay que saber cómo quedó
        and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))
        and p.held_at < now() - make_interval(hours => ${RR.HORAS_RENOVAR})
        and not exists (select 1 from hold_renewals h join gateway_checks g on g.subject_kind = 'hold_renewals' and g.subject_id = h.id
                         where h.payment_id = p.id and h.status = 'pending' and g.at > now() - make_interval(mins => ${(await import("./consulta-pasarela")).CADA_MIN}))
      order by p.held_at limit 10`, [negocio])).rows;
  // 9t9 · Cada retención por su cuenta (lib/barrido-uno.ts): antes el error de una se tragaba (solo el registro); ahora la tarea sale fallida diciendo cuál.
  await (await import("./barrido-uno")).cadaUno(`renovar ${negocio}`, L, (p) => `pago ${p.id}`, async (p) => {
    const x = await renovacionRetencion(p.id);
    if (x) await RR.renovarRetencion(x);
  });
}
/* 9t6 · La renovación de lo retenido de un estimado o de «algo más», armada desde la base (el barrido, el barrido central de renovaciones, «Preguntar a
   Stripe ahora» y la decisión del equipo). Lo que ven la persona y el negocio dice el motivo verdadero: su banco no dejó (hold_fallo), o no se pudo
   renovar (hold_no_renovada: Stripe no la tiene, o se soltó la que salió de más). Mientras va en camino no se le avisa nada a nadie. */
export async function renovacionRetencion(pago: string): Promise<import("./renovar-retencion").Renovar | null> {
  if (!/^\d{1,18}$/.test(String(pago))) return null;
  const p = (await qAcceso<{ id: string; op: string; kind: "estimate" | "extra"; pi: string; held: number; pm: string | null; casa: boolean; num: string; uid: string; city: string; biz: string; cta: string | null }>({ sistema: "estimados" }, 
    `select p.id::text, p.cuenta_cobro as cta, p.operation_id::text as op, p.kind, p.stripe_payment_intent as pi, p.held_cents as held, p.payment_method as pm, (coalesce(o.details->>'rubro', '') = 'hogar' or coalesce(o.details->>'dom', '') = 'true') as casa, o.number as num, o.user_id::text as uid, o.city_id as city, p.business_id as biz
       from payments p join operations o on o.id = p.operation_id where p.id = $1::bigint and p.kind in ('estimate', 'extra')`, [pago])).rows[0];
  if (!p) return null;
  const t = await tarjetaDe(p.biz);
  const fee = Math.min(await comision(db(), "cita", p.held), p.held);
  const local = p.casa ? "al negocio, en persona" : "en el local", localE = p.casa ? "to the business, in person" : "in person"; // a domicilio no hay local
  return {
    kind: "estimado", pago: p.id, pi: p.pi, op: p.op, negocio: p.biz, ciudad: p.city, uid: p.uid, monto: p.held, fee, destino: p.cta ?? (t.on ? t.cuenta : null), pm: p.pm, idem: `renov-${p.id}`,
    meta: { appointment: p.num, business_id: p.biz, kind: p.kind },
    nueva: async (c, r) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "estimados" }); // Seguridad · S-02 (0471)
      const seq = Number((await c.query<{ n: number }>(`select coalesce(max(seq), 0)::int + 1 as n from payments where operation_id = $1::bigint and kind = $2`, [p.op, p.kind])).rows[0]!.n);
      const id = (await c.query<{ id: string }>(
        `insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method, renewed_from)
         values ($1::bigint, $2, $3, $4, $5, $6, 'card', $7, $8, $8, $9, 'held', coalesce($10, (select v.card_brand from payments v where v.id = $14::bigint)),
                 coalesce($11, (select v.card_last4 from payments v where v.id = $14::bigint)), now(), $12, $13, $14::bigint) returning id::text`,
        // La marca y los últimos 4: los que dio la pasarela; cerrada por la consulta no los trae, y es la misma tarjeta que la retención vieja.
        [p.op, p.uid, p.biz, p.city, p.kind, seq, r.pi, p.held, fee, r.marca, r.l4, r.pi.startsWith("pi_sim_"), p.pm, p.id])).rows[0]!.id;
      await ev(c, p.op, "hold_renewed", "system", null, { es: `Se renovó la retención de ${money(p.held)}`, en: `The ${money(p.held)} hold was renewed` });
      return id;
    },
    fallo: async (c, m) => { await ev(c, p.op, "hold_failed", "system", null, m === "banco" ? { es: `La retención de ${money(p.held)} no se pudo renovar: el banco no dejó; se paga ${local}`, en: `The ${money(p.held)} hold could not be renewed: the bank declined; paid ${localE}` }
      : { es: `La retención de ${money(p.held)} no se pudo renovar: se paga ${local}`, en: `The ${money(p.held)} hold could not be renewed: paid ${localE}` }); },
    // 26 nov (LAUNCH «el dinero dice lo que pasó» (i), Opus) · «Pagas eso en el negocio» / «cóbralo en el local» solo si Stripe soltó la vieja; si no la soltó
    // todavía o ya la había cobrado, hold_fallo_suelta y biz_hold_fallo_suelta (0226) con {dinero}: el mismo texto de lo soltado (devolucion-cancelar).
    avisar: async (m, s) => {
      if (s.e === "liberada") { await avisarC(p.num, m === "banco" ? "hold_fallo" : "hold_no_renovada", { monto: money(p.held) }); await avisarN(p.num, "biz_hold_fallo", { monto: soloCobros(money(p.held), SIN_MONTO) }); return; }
      const D = await import("./devolucion-cancelar");
      const v = s.e === "cobrada" ? { e: "cobrada" as const, monto: s.cobrado } : { e: "retenida" as const, monto: p.held };
      const cli = D.soltadaO(v, "", "cliente") as Bi, neg = D.soltadaO(v, "", "negocio") as Bi;
      await avisarC(p.num, "hold_fallo_suelta", { monto: money(p.held), dinero: v.e === "retenida" ? { es: `${cli.es} Lo de la cita lo pagas en el negocio.`, en: `${cli.en} You pay for the booking at the business.` } : cli });
      await avisarN(p.num, "biz_hold_fallo_suelta", { monto: soloCobros(money(p.held), SIN_MONTO), dinero: soloCobros(v.e === "retenida" ? { es: `${neg.es} Cóbralo en ${p.casa ? "persona" : "el local"}.`, en: `${neg.en} Collect it in person.` }
        : { es: `${neg.es} No lo cobres en ${p.casa ? "persona" : "el local"} hasta que To'Latino lo revise.`, en: `${neg.en} Do not collect it in person until To'Latino reviews it.` }, v.e === "retenida" ? { es: ` Cóbralo en ${p.casa ? "persona" : "el local"}.`, en: " Collect it in person." } : { es: ` No lo cobres en ${p.casa ? "persona" : "el local"} hasta que To'Latino lo revise.`, en: " Do not collect it in person until To'Latino reviews it." }) });
    },
  };
}

/* Reintenta lo que quedó a medias: liquidaciones cuyo cobro falló y retenciones de citas que ya no siguen. */
export async function repararEstimados(negocio: string): Promise<void> {
  if (soloLectura()) return; // 9n-23 · la vista del equipo (solo lectura) no cobra ni libera nada al mirar: lo hace el barrido de cada minuto
  // 9t9 · Solo lo que el cuerpo hace algo con ello (una con su monto a cobrar todavía «confirmada» no hace nada y ocupaba la tajada para siempre), lo más
  // viejo primero (antes sin orden), y cada cita por su cuenta (lib/barrido-uno.ts), también la renovación de después. S-128 · La que espera a una disputa, ya con su alerta, no ocupa la tajada.
  const L = (await qAcceso<{ op: string; st: string; t: number | null }>({ sistema: "estimados" }, 
    `select p.operation_id::text as op, o.status as st, max(p.capture_target_cents) as t from payments p join operations o on o.id = p.operation_id
      where p.business_id = $1 and p.status = 'held' and p.kind in ('estimate', 'extra') and ((p.capture_target_cents is not null and o.status = 'done'
               and not (p.capture_target_cents > 0 and cita_en_disputa(o.id) and exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'disputa:' || o.id::text))
               and not (p.capture_target_cents > 0 and ${YA_NO_SE_COBRA})) or o.status in ('cancelled', 'declined', 'expired'))
      group by p.operation_id, o.status order by min(p.held_at) nulls first, p.operation_id limit 20`, [negocio])).rows;
  const B = new (await import("./barrido-uno")).Fallos(`estimados.reparar ${negocio}`);
  await B.cada(L, (x) => `op ${x.op}`, async (x) => {
    if (x.st === "done" && x.t != null) await cobrarLiquidacion(x.op);
    else if (x.st !== "confirmed" && x.st !== "done") {
      await qAcceso({ sistema: "estimados" }, `update payments set capture_target_cents = 0 where operation_id = $1::bigint and kind in ('estimate', 'extra') and status = 'held'`, [x.op]);
      await cobrarLiquidacion(x.op);
    }
  });
  // Lo que ya no se deja cobrar y sigue retenido (no se pudo soltar en el momento): aparte, para que no ocupe la tajada de lo que sí.
  const N = (await qAcceso<{ op: string }>({ sistema: "estimados" }, `select p.operation_id::text as op from payments p join operations o on o.id = p.operation_id
      where p.business_id = $1 and p.status = 'held' and p.kind in ('estimate', 'extra') and p.capture_target_cents > 0 and o.kind = 'appointment' and o.status = 'done' and ${YA_NO_SE_COBRA} and p.updated_at < now() - interval '10 minutes' group by p.operation_id order by min(p.updated_at), p.operation_id limit 20`, [negocio])).rows;
  await B.cada(N, (x) => `en persona ${x.op}`, (x) => pasarAEnPersona(x.op));
  await B.uno("renovar", () => renovarRetenciones(negocio));
  B.fin();
}

/* ── Plantillas del panel (por clase de trabajo de la categoría) ── */
export type Plantilla = { cls: string; clsName: Bi; urg: "now" | "soon" | "later"; t: Bi; why: Bi; parts: { n: Bi; cents: number }[]; horas: number; extra: boolean };
export async function plantillas(cat: string): Promise<Plantilla[]> {
  return (await db().query<Plantilla>(
    `select cls, cls_name as "clsName", urgency as urg, title as t, why, parts, labor_hours::float as horas, is_extra as extra from estimate_templates where category_id = $1 and status = 'active' order by cls, sort, id limit 300`, [cat])).rows;
}
