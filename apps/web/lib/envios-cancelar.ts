import "server-only";
import { db, tx } from "./db";
import { PASOS_CANCELABLES, PASOS_EN_CAMINO } from "./reparto-comun";
import { SOLTAR_ESPERA_WEB_MS, soltarTramoConCandado } from "./repartidor-ofertas";
import { usd } from "./dinero-comun";

/* 9w-con (W2, LAUNCH «Envío de un negocio que nadie tomó, en el panel» §3.6) · «Cancelar con devolución completa», desde el panel del negocio.
   El plan (repartidor-envios-mandao.md §3.6): un Envío que nadie toma vuelve al panel y, si se cancela, la devolución es completa. Aquí NO hay un cobro
   nuevo ni un camino de devolución nuevo: se usa el que ya existe (la misma tabla `leg_charge_refunds`, la misma ejecución a Stripe,
   `ejecutarDevolucionTramo`, y la misma regla de la base: nunca más de lo cobrado, y la segunda firma de 0310 sobre lo grande).
   · Quién: una persona del negocio con el panel «Entrega»; el envío es de SU negocio (la consulta lo pone, nunca el teléfono) y el interruptor
     «reparto.envios» de su ciudad está encendido (si no, se niega).
   · Cuándo: mientras ningún repartidor va en camino ni recogió (PASOS_CANCELABLES, sin PASOS_EN_CAMINO). Con un repartidor en camino el negocio cancela por
     el camino de siempre («Cancelar · $3 para el repartidor», que va entero al repartidor): aquí no se le quita nada.
   · Qué: todos los tramos en pie pasan a «cancelled» (tramo_mover, papel «business»: la base decide si el paso existe) y, en la MISMA transacción, por cada
     cobro ya capturado de esos tramos se escribe la devolución de lo que falta por devolver (lo decide el servidor con el cobro bloqueado; lo devuelto o en
     camino no se vuelve a devolver), con su llave `dev-env-<llave>-c<cobro>` (la misma llave = la misma devolución), y la auditoría. Se cancela y se devuelve
     todo, o nada. Después, lo retenido (aún sin capturar) se suelta con el candado del tramo (la MISMA función de quien cancela un Mandao y del barrido) y
     cada devolución va a Stripe (ejecutarDevolucionTramo).
   · Idempotente: `llave` la pone la pantalla al abrir la confirmación; la misma llave otra vez (doble toque, red cortada) no cancela ni devuelve dos veces:
     contesta lo que pasó. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const NUM_ENVIO = /^E-\d{1,12}$/;
const LLAVE = /^[A-Za-z0-9_-]{8,80}$/;
const TERMINADO = new Set(["delivered", "returned", "cancelled"]);
export type Devuelto = { centavos: number; hechas: number; enCamino: number; fallidas: number; porAprobar: number; centavosPorAprobar: number };
export type Cancelado = { ok: true; cancelados: number; devuelto: Devuelto | null; quedan: number; ya?: true };

const MOTIVO = "Cancelado por el negocio: nadie lo tomó o ya no se necesita";

async function mandar(ids: string[]): Promise<Devuelto> {
  const out: Devuelto = { centavos: 0, hechas: 0, enCamino: 0, fallidas: 0, porAprobar: 0, centavosPorAprobar: 0 };
  if (!ids.length) return out;
  const RD = await import("./repartidor-dinero");
  for (const id of ids) {
    const e = await RD.ejecutarDevolucionTramo(id).catch(() => "pending" as const);
    if (e === "done") out.hechas++; else if (e === "failed") out.fallidas++; else if (e === "awaiting") out.porAprobar++; else if (e !== "rejected") out.enCamino++;
  }
  const t = (await db().query<{ n: string; p: string }>(
    `select coalesce(sum(amount_cents) filter (where status in ('pending', 'done')), 0)::text as n, coalesce(sum(amount_cents) filter (where status = 'awaiting'), 0)::text as p
       from leg_charge_refunds where id = any($1::bigint[])`, [ids])).rows[0];
  out.centavos = Number(t?.n ?? 0); out.centavosPorAprobar = Number(t?.p ?? 0);
  return out;
}

export async function cancelarEnvioConDevolucion(quien: { userId: string; negocio: string }, numero: string, llave: string): Promise<Cancelado | { ok: false; msg: Bi }> {
  if (!NUM_ENVIO.test(String(numero ?? ""))) return no("Ese envío no existe.", "That delivery doesn't exist.");
  if (!LLAVE.test(String(llave ?? ""))) return no("Vuelve a abrir la confirmación para cancelar.", "Open the confirmation again to cancel.");
  const e = (await db().query<{ op: string; ciudad: string; en: boolean }>(
    `select o.id::text as op, s.city_id as ciudad, flag_en_ciudad('reparto.envios', s.city_id) as en
       from shipments s join operations o on o.id = s.operation_id where o.number = $1 and s.business_id = $2 and s.service = 'envio'`, [numero, quien.negocio])).rows[0];
  if (!e) return no("Ese envío no existe.", "That delivery doesn't exist.");
  if (!e.en) return no("Esto todavía no está disponible en tu ciudad.", "This is not available in your city yet.");
  // La misma llave otra vez: ya se canceló con ella. Se contesta lo que pasó, sin cancelar ni devolver otra vez (y sin tocar a Stripe más que para terminar
  // lo que esa misma llave dejó en camino).
  const yaConLlave = async (): Promise<Cancelado | null> => {
    const ya = (await db().query<{ ids: string[] | null }>(
      `select array(select x from jsonb_array_elements_text(a.after->'tramos') x) as ids from audit_entries a
        where a.action = 'envio.cancelar_devolucion' and a.target_kind = 'business' and a.target_id = $1 and a.after->>'envio' = $2 and a.after->>'llave' = $3 order by a.id desc limit 1`,
      [quien.negocio, numero, llave])).rows[0];
    if (!ya) return null;
    const dv = (await db().query<{ id: string }>(`select r.id::text from leg_charge_refunds r where r.idem_key like $1`, [`dev-env-${llave}-c%`])).rows.map((x) => x.id);
    const d = await mandar(dv);
    return { ok: true, ya: true, cancelados: (ya.ids ?? []).length, devuelto: dv.length ? d : null, quedan: 0 };
  };
  const antes = await yaConLlave();
  if (antes) return antes;
  type R = { ok: true; ids: string[]; devs: string[]; ciudad: string } | { ok: false; msg: Bi };
  let r: R;
  try {
    r = await tx(async (c): Promise<R> => {
      // Bajo el candado de TODOS los tramos del envío (en orden, como tramo_mover): se mira cada paso otra vez y se cancela. Un repartidor que acepta mientras
      // tanto espera al candado y encuentra el tramo cancelado (o nos hace ver «en camino» y no se cancela).
      const L = (await c.query<{ id: string; s: string }>(`select l.id::text, l.status as s from delivery_legs l where l.operation_id = $1::bigint order by l.id for update`, [e.op])).rows;
      const enPie = L.filter((t) => !TERMINADO.has(t.s));
      if (!enPie.length) return no("Ese envío ya terminó: no hay nada que cancelar.", "That delivery already ended: there is nothing to cancel.");
      if (enPie.some((t) => PASOS_EN_CAMINO.has(t.s))) return no("Un repartidor ya va en camino. Cancela con «Cancelar · $3 para el repartidor».", "A driver is already on the way. Cancel with “Cancel · $3 goes to the driver”.");
      if (enPie.some((t) => !PASOS_CANCELABLES.has(t.s))) return no("Ya se recogió: ya no se puede cancelar. Si hay un problema, escríbenos.", "It was already picked up: it can no longer be canceled. If there is a problem, write to us.");
      for (const t of enPie) {
        // La vuelta programada se cancela sola con la ida (delivery_legs_despues): se vuelve a mirar antes de moverla.
        const ahora = (await c.query<{ s: string }>(`select status as s from delivery_legs where id = $1::bigint`, [t.id])).rows[0]?.s;
        if (!ahora || TERMINADO.has(ahora)) continue;
        await c.query(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'business', null, $3)).status`, [t.id, quien.userId, "Cancelado por el negocio"]);
      }
      const ids = enPie.map((t) => t.id), devs: string[] = [];
      let total = 0;
      // Lo YA capturado de esos tramos (el cobro bloqueado: lo decide el servidor, no la pantalla): todo lo que falta por devolver, ni un centavo más.
      const C = (await c.query<{ id: string; resto: number }>(
        `select k.id::text, (k.amount_cents - coalesce((select sum(x.amount_cents) from leg_charge_refunds x where x.charge_id = k.id and x.status not in ('failed', 'rejected')), 0))::int as resto
           from leg_charges k where k.leg_id = any($1::bigint[]) and k.status in ('captured', 'partially_refunded') order by k.id for update`, [ids])).rows;
      for (const k of C) {
        if (k.resto < 1) continue;
        const idem = `dev-env-${llave}-c${k.id}`;
        const ins = (await c.query<{ id: string }>(
          `insert into leg_charge_refunds (charge_id, city_id, amount_cents, reason, idem_key, created_by) values ($1::bigint, null, $2, $3, $4, $5::uuid)
           on conflict (idem_key) do nothing returning id::text`, [k.id, k.resto, MOTIVO, idem, quien.userId])).rows[0];
        const fila = ins ?? (await c.query<{ id: string }>(`select id::text from leg_charge_refunds where idem_key = $1 and charge_id = $2::bigint`, [idem, k.id])).rows[0];
        if (!fila) continue;
        devs.push(fila.id); total += k.resto;
        if (ins) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'envio.devolver_tramo', 'leg_charge', $2, $3, null, $4::jsonb, $5)`,
          [quien.userId, k.id, e.ciudad, JSON.stringify({ monto: usd(k.resto), envio: numero }), MOTIVO]);
      }
      // La auditoría va en la misma transacción que el cambio: entran juntos o ninguno.
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'envio.cancelar_devolucion', 'business', $2, $3, $4::jsonb, $5::jsonb)`,
        [quien.userId, quien.negocio, e.ciudad, JSON.stringify({ tramos: enPie.map((t) => t.s) }), JSON.stringify({ envio: numero, llave, tramos: ids, devolver: usd(total) })]);
      return { ok: true, ids, devs, ciudad: e.ciudad };
    });
  } catch (x) {
    const t = String((x as Error)?.message ?? x);
    if (/más de lo cobrado/.test(t)) return no("Lo cobrado cambió mientras tanto: míralo otra vez. No se canceló nada.", "What was charged changed in the meantime: look at it again. Nothing was canceled.");
    console.error(`[envios] cancelar ${e.op}: ${t.slice(0, 200)}`);
    return no("No se pudo cancelar: el envío cambió mientras tanto. Míralo otra vez.", "It could not be canceled: the delivery changed in the meantime. Look at it again.");
  }
  if (!r.ok) return (await yaConLlave()) ?? r;
  // Lo retenido de cada tramo que ESTA acción canceló se suelta (nunca el de otro); la red del barrido (canceladosPorSoltar) lo vuelve a intentar si Stripe no contestó.
  let quedan = 0;
  for (const id of r.ids) {
    const x = await soltarTramoConCandado(id, { esperaMs: SOLTAR_ESPERA_WEB_MS }).catch(() => null);
    quedan += x?.quedan ?? 0;
  }
  const devuelto = r.devs.length ? await mandar(r.devs) : null;
  if (devuelto?.porAprobar) await (await import("./repartidor-dinero")).avisarDevolucionPorAprobar(quien.userId, r.ciudad, devuelto.centavosPorAprobar).catch(() => undefined);
  return { ok: true, cancelados: r.ids.length, devuelto, quedan };
}

/* Lo que dice la pantalla tras cancelar (ES/EN): lo devuelto, lo que va en camino o espera una segunda firma, o que no se cobró nada. */
export function textoCancelado(r: Cancelado): Bi {
  const d = r.devuelto;
  if (!d) return { es: "Envío cancelado. No se cobró nada.", en: "Shipment cancelled. Nothing was charged." };
  if (d.centavos > 0 && !d.fallidas) return d.enCamino
    ? { es: `Envío cancelado. Se devuelven ${usd(d.centavos)}: la devolución va en camino.`, en: `Shipment cancelled. ${usd(d.centavos)} is being refunded: the refund is on its way.` }
    : { es: `Envío cancelado. Se devolvieron ${usd(d.centavos)}.`, en: `Shipment cancelled. ${usd(d.centavos)} was refunded.` };
  if (d.porAprobar > 0) return { es: "Envío cancelado. La devolución la revisa el equipo de To’Latino antes de salir.", en: "Shipment cancelled. The To’Latino team reviews the refund before it goes out." };
  return { es: "Envío cancelado. La devolución no salió todavía: el equipo ya lo sabe y la termina.", en: "Shipment cancelled. The refund has not gone out yet: the team knows and will finish it." };
}
