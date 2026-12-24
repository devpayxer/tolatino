import "server-only";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { PASOS_CANCELABLES, PASOS_EN_CAMINO } from "./reparto-comun";
import { buscarRepartidor, SOLTAR_ESPERA_WEB_MS, soltarTramoConCandado } from "./repartidor-ofertas";
import { esSuNegocio, esSuPersona } from "./su-persona";
import { sinControl, usd } from "./dinero-comun";

/* 9w-12i4 · Super Admin › el detalle de un envío › «Cancelar» y «Volver a buscar» (plan repartidor-envios-mandao.md §6.5, «Operación en vivo»). Las dos con
   «Transacciones › aprobar», en las ciudades del rol, con su motivo (3 a 200 letras) y su auditoría; lo suyo (su persona o un negocio suyo) lo decide otra
   persona del equipo (esSuPersona / esSuNegocio, antes de escribir).
   · Cancelar: los tramos en pie pasan a «cancelled» con el papel del equipo y el motivo (tramo_mover: la base decide si el paso existe; cancelar la ida
     cancela sola la vuelta programada) y se suelta lo retenido con sinRepartidorDetalle (con el candado del tramo: soltarTramoConCandado, 9w-12j4), la MISMA función que usa quien cancela un Mandao (cancelarMandao) y el
     barrido. Aquí NUNCA se cobra nada: lo hace el equipo, no la persona. Revisión de Opus (9w-12i4) · (1) Con un repartidor en camino (PASOS_EN_CAMINO) el
     equipo NO cancela: cancelar gratis le quitaría lo de la cancelación (es de quien pide, desde su Mandao; si el problema es el repartidor, «Quitar y
     reasignar»). Un tramo ya recogido tampoco (lo termina soporte). (2) Todo bajo el candado de los tramos del envío y en UNA transacción, con la auditoría
     dentro: un repartidor que acepta mientras tanto espera al candado y encuentra el tramo cancelado (antes: se leía, y entre la lectura y el cambio un
     repartidor podía aceptar y el equipo lo cancelaba gratis con él en camino); o se cancelan todos o ninguno. (3) `capturados` cuenta solo lo cobrado de los
     tramos que ESTA acción canceló (antes contaba el de una ida ya entregada y mandaba a «Devolver al cliente» lo que el repartidor sí se ganó), y el aviso
     de un Mandao con una parte ya cobrada no dice «No se te cobró nada». 9w-12p2 · Lo ya CAPTURADO de un tramo cancelado se devuelve en la misma acción si
     quien cancela lo elige («Cancelar y devolver»: el camino de «Devolver al cliente», ver cancelarEnvioEquipo); si no, se cuenta y se devuelve con «Devolver al
     cliente» de cada cobro (repDevolver → devolverTramo).
   · Volver a buscar: un tramo «nadie lo tomó» (no_driver) vuelve a «buscando» con el papel del equipo y se da la primera ronda (buscarRepartidor, la función
     del despacho). Revisión de Opus (9w-12i4) · Solo un tramo SIN cobros de tarjeta (un Envío de negocio): el de un Mandao suelta su dinero solo al quedar
     «nadie lo tomó» (el barrido, en ese mismo minuto, y lo reintenta mientras Stripe no conteste), así que «retenido» en la base no asegura que siga retenido
     en Stripe (una vuelta sin respuesta pudo soltarlo) ni que el barrido no lo esté soltando en ese momento: buscar otra vez dejaría a quien lo tome sin con qué
     pagarle. Volver a retener es de quien paga (pedirlo otra vez); se dice así. Bajo el candado del tramo, en una transacción con su auditoría. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const ID = /^[0-9]{1,18}$/, NUM = /^[A-Za-z0-9-]{2,24}$/;
const TERMINADO = new Set(["delivered", "returned", "cancelled"]);
/* Los pasos con palabras para el historial (nada interno en la auditoría que lee una persona). */
const PASO_ES: Record<string, string> = { scheduled: "Programado", waiting_counterpart: "Esperando a la otra persona", searching: "Buscando repartidor", offered: "Ofrecido", accepted: "Aceptado", at_pickup: "En la recogida", no_driver: "Nadie lo tomó" };
const EN_CAMINO = no("Un repartidor ya va en camino: el equipo no lo cancela gratis (le quitaría lo de la cancelación). Si quien lo pidió quiere cancelar, lo hace desde su app y la cancelación va entera al repartidor; si el problema es el repartidor, quítalo con «Quitar y reasignar».",
  "A driver is already on the way: the team does not cancel it for free (the driver would lose the cancellation fee). If the requester wants to cancel, they do it from their app and the fee goes entirely to the driver; if the problem is the driver, remove them with “Remove and reassign”.");
const RECOGIDO = no("Ya se recogió: ya no se puede cancelar. Si hay un problema, lo termina soporte.", "It was already picked up: it can no longer be canceled. If there is a problem, support finishes it.");
const CON_TARJETA = no("Este viaje se paga con la tarjeta de quien lo pidió: cuando nadie lo toma, ese dinero se suelta solo, y buscar otra vez dejaría a quien lo tome sin con qué pagarle. Cancélalo, y quien lo pidió puede pedirlo otra vez.",
  "This trip is paid with the requester’s card: when nobody takes it, that money is released on its own, and searching again would leave whoever takes it with nothing to be paid with. Cancel it, and the requester can order it again.");
const motivoLimpio = (m: unknown) => sinControl(m); // 11 dic (QA6) · sin caracteres de control (lib/dinero-comun; guardián dineroEntradaEstricta)

type Tramo = { id: string; seq: number; estado: string; usuario: string | null };
async function envioDelEquipo(s: Staff, numero: string) {
  const e = (await db().query<{ op: string; ciudad: string; pide: string; negocio: string | null }>(
    `select o.id::text as op, sh.city_id as ciudad, sh.requested_by::text as pide, sh.business_id as negocio
       from shipments sh join operations o on o.id = sh.operation_id where o.number = $1 and ($2::text[] is null or sh.city_id = any($2::text[]))`, [numero, s.cities.length ? s.cities : null])).rows[0];
  if (!e) return null;
  const tramos = (await db().query<Tramo>(
    `select l.id::text, l.seq, l.status as estado, d.user_id::text as usuario from delivery_legs l left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') where l.operation_id = $1::bigint order by l.seq`, [e.op])).rows;
  return { ...e, tramos };
}

/* 9w-12p2 (LAUNCH «"Cancelar" del equipo no devuelve lo ya capturado», el plan: «cancelar con devolución») · `devolver`: la llave de ESTA acción (la pone la
   pantalla al abrir la hoja). Con ella, lo ya cobrado de los tramos que esta acción cancela se devuelve en la MISMA transacción que los cancela: por cada
   cobro, la intención de devolución de «Devolver al cliente» (repartidor-dinero › intencionDevolucionTramo: las mismas reglas, la misma tabla, la misma
   auditoría) con lo que falta por devolver (lo decide el servidor con el cobro bloqueado; lo que otra persona ya devolvió o tiene en camino no se vuelve a
   devolver) y su llave dev-<llave>-c<cobro>. Se cancela y se devuelve todo, o nada. Después, cada devolución va a Stripe (ejecutarDevolucionTramo, la misma).
   La misma llave otra vez no cancela ni devuelve dos veces: contesta lo que ya pasó. Lo cobrado de un tramo que sí se hizo (la ida entregada) no se toca. */
/* 9w-12r1 · porAprobar / centavosPorAprobar: las que la base dejó «por aprobar» (pasan lo que se devuelve sin segunda firma, 0310): no se mandan ni cuentan en
   `centavos` (no se le dice al cliente que se le devuelven hasta que otra persona las apruebe). */
type Devuelto = { centavos: number; hechas: number; enCamino: number; fallidas: number; porAprobar: number; centavosPorAprobar: number };
class NoDevuelve extends Error { constructor(public x: { ok: false; msg: Bi }) { super("no_devuelve"); } }
const LLAVE = /^[A-Za-z0-9_-]{8,80}$/;
async function mandarDevoluciones(ids: string[]): Promise<Devuelto> {
  const out: Devuelto = { centavos: 0, hechas: 0, enCamino: 0, fallidas: 0, porAprobar: 0, centavosPorAprobar: 0 };
  if (!ids.length) return out;
  const RD = await import("./repartidor-dinero");
  for (const id of ids) {
    const e = await RD.ejecutarDevolucionTramo(id).catch(() => "pending" as const);
    if (e === "done") out.hechas++; else if (e === "failed") out.fallidas++; else if (e === "awaiting") out.porAprobar++; else if (e !== "rejected") out.enCamino++;
  }
  const t = (await db().query<{ n: string; p: string }>(`select coalesce(sum(amount_cents) filter (where status in ('pending', 'done')), 0)::text as n, coalesce(sum(amount_cents) filter (where status = 'awaiting'), 0)::text as p
     from leg_charge_refunds where id = any($1::bigint[])`, [ids])).rows[0];
  out.centavos = Number(t?.n ?? 0); out.centavosPorAprobar = Number(t?.p ?? 0);
  return out;
}
/* Lo cobrado de esos tramos que todavía falta por devolver (lo devuelto o en camino no cuenta; una fallida sí falta). */
async function porDevolver(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  return Number((await db().query<{ n: number }>(
    `select count(*)::int as n from leg_charges c where c.leg_id = any($1::bigint[]) and c.status in ('captured', 'partially_refunded')
        and c.amount_cents > coalesce((select sum(r.amount_cents) from leg_charge_refunds r where r.charge_id = c.id and r.status not in ('failed', 'rejected')), 0)`, [ids])).rows[0]?.n ?? 0);
}

export async function cancelarEnvioEquipo(s: Staff, numero: string, motivo: string, devolver: string | null = null): Promise<{ ok: true; cancelados: number; capturados: number; quedan: number; devuelto: Devuelto | null } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela envíos.", "Your role does not cancel deliveries.");
  const m = motivoLimpio(motivo);
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se cancela (de 3 a 200 letras).", "Write why it is canceled (3 to 200 characters).");
  if (!NUM.test(String(numero ?? ""))) return no("Ese envío ya no está.", "That delivery is no longer there.");
  if (devolver != null && !LLAVE.test(String(devolver))) return no("Vuelve a abrir la hoja para cancelar.", "Open the sheet again to cancel.");
  const e = await envioDelEquipo(s, String(numero));
  if (!e) return no("Ese envío ya no está.", "That delivery is no longer there.");
  if (await esSuPersona(db(), s.id, e.pide, ...e.tramos.map((t) => t.usuario))) return no("Ese envío es tuyo (lo pediste o lo llevas): lo decide otra persona del equipo.", "That delivery is yours (you requested it or deliver it): another team member decides it.");
  if (await esSuNegocio(db(), s.id, e.negocio)) return no("Ese envío es de un negocio tuyo: lo decide otra persona del equipo.", "That delivery belongs to a business of yours: another team member decides it.");
  // La misma llave otra vez (doble toque, la red que corta la respuesta): ya se canceló con ella; se contesta lo que pasó, sin cancelar ni devolver otra vez.
  // 9w-12p2 · Las dos a la vez: la segunda espera el candado, ve el envío terminado y contesta igual (yaConLlave, otra vez después de la transacción).
  const yaConLlave = async (): Promise<{ ok: true; cancelados: number; capturados: number; quedan: number; devuelto: Devuelto | null } | null> => {
    // Seguridad · S-65
    if (!devolver) {
      const y = (await db().query<{ ids: string[] | null }>(
        `select array(select x from jsonb_array_elements_text(a.after->'tramos') x) as ids from audit_entries a
          where a.action = 'reparto.cancelar' and a.target_kind = 'operation' and a.target_id = $1 and a.actor_id = $2 and a.reason = $3 and a.after->>'llave' is null and a.at > now() - interval '10 minutes' order by a.id desc limit 1`, [e.op, s.id, m])).rows[0];
      return y ? { ok: true, cancelados: y.ids?.length ?? 0, capturados: await porDevolver(y.ids ?? []), quedan: 0, devuelto: null } : null;
    }
    const ya = (await db().query<{ ids: string[] | null }>(
      `select array(select x from jsonb_array_elements_text(a.after->'tramos') x) as ids from audit_entries a
        where a.action = 'reparto.cancelar' and a.target_kind = 'operation' and a.target_id = $1 and a.after->>'llave' = $2 order by a.id desc limit 1`, [e.op, String(devolver)])).rows[0];
    if (!ya) return null;
    const ids = ya.ids ?? [];
    const dv = (await db().query<{ id: string }>(`select r.id::text from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where c.leg_id = any($1::bigint[]) and r.idem_key like $2`, [ids, `dev-${devolver}-c%`])).rows.map((x) => x.id);
    return { ok: true, cancelados: ids.length, capturados: await porDevolver(ids), quedan: 0, devuelto: await mandarDevoluciones(dv) };
  };
  const ya = await yaConLlave();
  if (ya) return ya;
  const vivos = e.tramos.filter((t) => !TERMINADO.has(t.estado));
  if (!vivos.length) return no("Ese envío ya terminó: no hay nada que cancelar.", "That delivery already ended: there is nothing to cancel.");
  if (vivos.some((t) => PASOS_EN_CAMINO.has(t.estado))) return EN_CAMINO;
  if (vivos.some((t) => !PASOS_CANCELABLES.has(t.estado))) return RECOGIDO;
  // Bajo el candado de TODOS los tramos del envío (en orden, como tramo_mover), se vuelve a mirar cada paso y se cancela; la auditoría va en la misma
  // transacción. Un error de la base deshace todo (ninguno queda cancelado a medias). 9w-12p2 · Y, con `devolver`, las devoluciones de lo ya cobrado.
  let r: { ok: true; ids: string[]; antes: string[]; devs: string[] } | { ok: false; msg: Bi };
  try {
    r = await tx(async (c) => {
      const L = (await c.query<{ id: string; s: string }>(`select l.id::text, l.status as s from delivery_legs l where l.operation_id = $1::bigint order by l.id for update`, [e.op])).rows;
      const enPie = L.filter((t) => !TERMINADO.has(t.s));
      if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: s.id }); // Seguridad · S-65 · la llave tiene RLS
      if (devolver) { const cb = await llaveCambiada(c, s.id, String(devolver), "cancelar_envio", String(numero)); if (cb) return no(cb.es, cb.en); } // Seguridad · S-65
      if (!enPie.length) return no("Ese envío ya terminó: no hay nada que cancelar.", "That delivery already ended: there is nothing to cancel.");
      if (enPie.some((t) => PASOS_EN_CAMINO.has(t.s))) return EN_CAMINO;
      if (enPie.some((t) => !PASOS_CANCELABLES.has(t.s))) return RECOGIDO;
      for (const t of enPie) {
        // La vuelta programada se cancela sola con la ida (delivery_legs_despues): se vuelve a mirar antes de moverla.
        const ahora = (await c.query<{ s: string }>(`select status as s from delivery_legs where id = $1::bigint`, [t.id])).rows[0]?.s;
        if (!ahora || TERMINADO.has(ahora)) continue;
        await c.query(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'admin', null, $3)).status`, [t.id, s.id, m]);
      }
      const ids = enPie.map((t) => t.id), devs: string[] = [];
      let total = 0;
      if (devolver) {
        const RD = await import("./repartidor-dinero");
        const C = (await c.query<{ id: string }>(`select k.id::text from leg_charges k where k.leg_id = any($1::bigint[]) and k.status in ('captured', 'partially_refunded') order by k.id`, [ids])).rows;
        for (const k of C) {
          const x = await RD.intencionDevolucionTramo(c, s, k.id, "resto", m, `dev-${devolver}-c${k.id}`);
          if (x && "ok" in x) throw new NoDevuelve(x);
          if (x && x.estado !== "done") { devs.push(x.id); total += x.monto; }
        }
      }
      const antes = enPie.map((t) => PASO_ES[t.s] ?? "—");
      const conLlave = devolver ? { llave: String(devolver), devolver: usd(total) } : {};
      await auditar(c, { actor: s.id, action: "reparto.cancelar", targetKind: "operation", targetId: e.op, city: e.ciudad, before: { envio: String(numero), tramos: antes }, after: { tramos: ids, ...conLlave, cancelados: enPie.length }, reason: m });
      if (devolver) await cerrarLlave(c, s.id, String(devolver), "cancelar_envio", String(numero), { numero: String(numero) }); // Seguridad · S-65
      return { ok: true as const, ids, antes, devs };
    });
  } catch (x) {
    if (x instanceof NoDevuelve) return x.x;
    const t = String((x as Error)?.message ?? x);
    if (/más de lo cobrado/.test(t)) return no("Lo cobrado cambió mientras tanto: míralo otra vez. No se canceló nada.", "What was charged changed in the meantime: look at it again. Nothing was canceled.");
    console.error(`[reparto] cancelar ${e.op}: ${t.slice(0, 200)}`);
    return no("No se pudo cancelar: el envío cambió mientras tanto. Míralo otra vez.", "It could not be canceled: the delivery changed in the meantime. Look at it again.");
  }
  if (!r.ok) return (await yaConLlave()) ?? r;
  // Lo retenido de cada tramo que ESTA acción canceló se suelta (nunca el de otro); la red del barrido, canceladosPorSoltar, lo vuelve a intentar si Stripe no
  // contestó. 9w-12j4 (revisión de Opus) · Es una petición web: si el barrido está soltando ESE tramo, se espera a lo sumo SOLTAR_ESPERA_WEB_MS (no los 15 s del barrido)
  // y lo que quede lo dice `quedan` (la red lo vuelve a intentar).
  let quedan = 0;
  for (const id of r.ids) {
    const x = await soltarTramoConCandado(id, { esperaMs: SOLTAR_ESPERA_WEB_MS }).catch(() => null);
    quedan += x?.quedan ?? 0;
  }
  // 9w-12p2 · Las devoluciones de esta acción, a Stripe (la que no contesta la termina el barrido con su llave; la que Stripe rechaza deja su alerta).
  const devuelto = devolver ? await mandarDevoluciones(r.devs) : null;
  // 9w-12r1 · Lo que quedó por aprobar (pasa lo que se devuelve sin segunda firma): el aviso al equipo de dinero, una vez por esta acción.
  if (devuelto?.porAprobar) await (await import("./repartidor-dinero")).avisarDevolucionPorAprobar(s.id, e.ciudad, devuelto.centavosPorAprobar).catch(() => undefined);
  // Lo cobrado de ESOS tramos que todavía falta por devolver (sin «devolver»: se devuelve con «Devolver al cliente»), y si el envío tiene algo cobrado de un tramo
  // que sí se hizo (la ida entregada).
  const k = (await db().query<{ n: number; otros: number }>(
    `select count(*) filter (where c.leg_id = any($1::bigint[]))::int as n, count(*) filter (where not (c.leg_id = any($1::bigint[])))::int as otros
       from leg_charges c where c.leg_id in (select l.id from delivery_legs l where l.operation_id = $2::bigint) and c.status in ('captured', 'partially_refunded')
        and c.amount_cents > coalesce((select sum(x.amount_cents) from leg_charge_refunds x where x.charge_id = c.id and x.status not in ('failed', 'rejected')), 0)`, [r.ids, e.op])).rows[0];
  const capturados = k?.n ?? 0, yaCobrado = capturados + (k?.otros ?? 0) > 0;
  // Un Mandao: quien lo pidió lo sabe, con el mismo aviso de siempre («mandao_cancelado»). Un Envío de negocio: el negocio lo ve en su panel y, desde 9w-12j4, se le avisa (biz_env_cancelado_equipo).
  if (!e.negocio) {
    const { avisar } = await import("./avisos");
    const cargo = devuelto && devuelto.centavos > 0
      ? { es: `Lo canceló el equipo de To’Latino, sin costo: te devolvemos ${usd(devuelto.centavos)} a tu tarjeta.`, en: `The To’Latino team canceled it, at no cost: we’re refunding ${usd(devuelto.centavos)} to your card.` }
      // 9w-12r1 · Por aprobar (segunda firma): no se promete un monto que otra persona todavía tiene que aprobar, ni se dice «no se te cobró nada».
      : devuelto && devuelto.porAprobar > 0
      ? { es: "Lo canceló el equipo de To’Latino, sin costo. Lo que ya se te cobró lo está revisando el equipo para devolvértelo.", en: "The To’Latino team canceled it, at no cost. The team is reviewing what you were already charged to refund it." }
      : yaCobrado
      ? { es: "Lo que faltaba lo canceló el equipo de To’Latino, sin costo: no se te cobra nada más.", en: "The To’Latino team canceled what was left, at no cost: you won’t be charged anything else." }
      : { es: "No se te cobró nada: lo canceló el equipo de To’Latino.", en: "You were not charged: the To’Latino team canceled it." };
    await avisar(e.pide, "mandao_cancelado", { numero: String(numero), cargo }, { href: `/mandao?n=${String(numero)}`, unaVez: `mdo-cancel-equipo:${e.op}` }).catch(() => undefined);
  } else {
    // 9w-12j4 · Un Envío de negocio: el negocio lo sabe (antes solo lo veía si abría su panel). Plantilla ES/EN biz_env_cancelado_equipo (0296), a sus dueños, una vez por
    // envío (unaVez) y respetando lo que el negocio apagó en «Lo que te avisamos». El aviso nunca deshace la cancelación: si falla, queda en el registro del servidor.
    try {
      const { avisarNegocio } = await import("./avisos");
      await avisarNegocio(e.negocio, "biz_env_cancelado_equipo", { numero: String(numero) }, { href: `/panel/${e.negocio}/hoy`, ref: ["leg", r.ids[0]!], unaVez: `env-cancel-equipo:${e.op}` });
    } catch (x) { console.error(`[reparto] cancelar ${e.op}: el aviso al negocio no salió: ${String((x as Error)?.message ?? x).slice(0, 200)}`); }
  }
  // 9w-12p2 · Pidió devolver y no quedó nada que devolver: `devuelto` en 0 solo si esos tramos sí tuvieron algo cobrado (otra persona ya lo devolvió o va en
  // camino); sin nada cobrado nunca, null (la respuesta dice «No se cobró nada»).
  const huboCobro = !!devuelto && !devuelto.centavos && ((await db().query(`select 1 from leg_charges c where c.leg_id = any($1::bigint[]) and c.status in ('captured', 'partially_refunded', 'refunded') limit 1`, [r.ids])).rowCount ?? 0) > 0;
  return { ok: true, cancelados: r.ids.length, capturados, quedan, devuelto: devuelto && (devuelto.centavos > 0 || devuelto.porAprobar > 0 || huboCobro) ? devuelto : null };
}

/* «Volver a buscar»: un tramo sin repartidor porque nadie lo tomó. */
export async function volverABuscarEquipo(s: Staff, tramo: string, motivo: string): Promise<{ ok: true; oferta: boolean } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no vuelve a buscar repartidor.", "Your role does not search for a driver again.");
  const m = motivoLimpio(motivo);
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se vuelve a buscar (de 3 a 200 letras).", "Write why the search is restarted (3 to 200 characters).");
  if (!ID.test(String(tramo ?? ""))) return no("Ese viaje no existe.", "That trip does not exist.");
  const l = (await db().query<{ ciudad: string; estado: string; op: string; numero: string; pide: string; negocio: string | null; usuarios: string[] | null; conCobros: boolean }>(
    `select l.city_id as ciudad, l.status as estado, l.operation_id::text as op, o.number as numero, sh.requested_by::text as pide, sh.business_id as negocio,
            array(select d.user_id::text from delivery_legs x join delivery_drivers d on d.id = x.driver_id and (d.business_id is not null or d.kind = 'independent') where x.operation_id = l.operation_id) as usuarios,
            exists (select 1 from leg_charges c where c.leg_id = l.id) as "conCobros"
       from delivery_legs l join shipments sh on sh.operation_id = l.operation_id join operations o on o.id = l.operation_id
      where l.id = $1::bigint and ($2::text[] is null or l.city_id = any($2::text[]))`, [tramo, s.cities.length ? s.cities : null])).rows[0];
  if (!l) return no("Ese viaje no existe.", "That trip does not exist.");
  if (await esSuPersona(db(), s.id, l.pide, ...(l.usuarios ?? []))) return no("Ese envío es tuyo (lo pediste o lo llevas): lo decide otra persona del equipo.", "That delivery is yours (you requested it or deliver it): another team member decides it.");
  if (await esSuNegocio(db(), s.id, l.negocio)) return no("Ese envío es de un negocio tuyo: lo decide otra persona del equipo.", "That delivery belongs to a business of yours: another team member decides it.");
  if (l.estado !== "no_driver") return no("Solo se vuelve a buscar un viaje que nadie tomó.", "Only a trip that nobody took is searched again.");
  if (l.conCobros) return CON_TARJETA;
  // Bajo el candado del tramo: se vuelve a mirar el paso y que no tenga cobros, se mueve y se audita en la misma transacción.
  let r: { ok: true } | { ok: false; msg: Bi };
  try {
    r = await tx(async (c) => {
      const x = (await c.query<{ s: string; cobros: boolean }>(`select l.status as s, exists (select 1 from leg_charges k where k.leg_id = l.id) as cobros from delivery_legs l where l.id = $1::bigint for update`, [tramo])).rows[0];
      if (!x || x.s !== "no_driver") return no("Solo se vuelve a buscar un viaje que nadie tomó.", "Only a trip that nobody took is searched again.");
      if (x.cobros) return CON_TARJETA;
      await c.query(`select (tramo_mover($1::bigint, 'searching', $2::uuid, 'admin', null, $3)).status`, [tramo, s.id, m]);
      await auditar(c, { actor: s.id, action: "reparto.rebuscar", targetKind: "delivery_leg", targetId: String(tramo), city: l.ciudad, before: { envio: l.numero, paso: "Nadie lo tomó" }, after: { paso: "Buscando repartidor" }, reason: m });
      return { ok: true as const };
    });
  } catch (x) {
    console.error(`[reparto] volver a buscar ${tramo}: ${String((x as Error)?.message ?? x).slice(0, 200)}`);
    return no("No se pudo volver a buscar: el viaje cambió mientras tanto. Míralo otra vez.", "It could not search again: the trip changed in the meantime. Look at it again.");
  }
  if (!r.ok) return r;
  const b = await buscarRepartidor(String(tramo));
  return { ok: true, oferta: b.ok ? !!b.oferta : false };
}
