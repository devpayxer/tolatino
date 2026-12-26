import "server-only";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { Fallos, porTandas } from "./barrido-uno";
import { devolverAlCancelar } from "./cobros";
import { db, tx } from "./db";
import { dineroAlCancelar, usdTxt } from "./devolucion-cancelar";
import { montoDe } from "./monto";
import { PRECIO_CON_COBROS, type Bi } from "./transporte-comun";
import { cambioAbierto } from "./viajes-cambio-leer";
import { candadoViaje } from "./viajes-salidas";
import { AVISOS_VIAJE, DIAS_VIAJE, HORAS_PRIV, NUM_V, diaBi, ev, horaL, leerViaje, permisoDelGuardado, soltarAsientos, tomarAsientos } from "./viajes";
import { enteroONulo } from "./llave-sql";

/* 23 dic (Transporte TR-1, regla 9 de docs/diseno/plan/transporte-tr1-dinero-salidas.md) · Cambiar la hora (o la salida) o bajar el precio de algo ya confirmado: el negocio lo pide y
   el cliente lo acepta. Hasta que acepta, manda lo acordado: la reserva sigue confirmada, con su hora y su precio. Una propuesta abierta por reserva; vence a las 24 h o a la hora del
   viaje, lo que llegue antes. Un precio menor devuelve la diferencia, con la llave de la propuesta. Un precio MAYOR no entra por aquí: se cobra aparte, con el resto de la mudanza (TR-6). */
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const CAMBIO = no("Este viaje ya cambió. Actualiza la pantalla.", "This trip already changed. Refresh the screen.");
const SIN_COBROS = no(PRECIO_CON_COBROS.es, PRECIO_CON_COBROS.en);
const txtCambio = (x: { ymd: string | null; m: number | null; cents: number | null }): Bi => (x.cents != null ? { es: `bajar el precio a ${usdTxt(x.cents)}`, en: `lowering the price to ${usdTxt(x.cents)}` } : { es: `el ${diaBi(x.ymd!).es} a las ${horaL(x.m!)}`, en: `${diaBi(x.ymd!).en} at ${horaL(x.m!)}` });

export async function proponerCambio(negocio: string, numero: string, x: { run?: string; day?: string; m?: number; cents?: number; motivo?: string }, actorId: string, pagar: boolean): Promise<Res> {
  if (!NUM_V.test(numero)) return no("Ese viaje no existe.", "That trip does not exist.");
  if (x.cents != null && pagar !== true) return SIN_COBROS; // Seguridad · S-122
  const motivo = String(x.motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  if (motivo.length < 4) return no("Escribe el motivo: tu cliente lo ve.", "Write the reason: your customer sees it.");
  let cambio: Bi | null = null;
  const r = await tx(async (c): Promise<Res> => {
    await candadoViaje(c, numero);
    await ponerAcceso(c, { negocio });
    const o = await leerViaje(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Ese viaje no existe.", "That trip does not exist.");
    if (o.status !== "confirmed" || o.marcado || o.past) return CAMBIO;
    if (await cambioAbierto(c, o.id)) return no("Ya le pediste un cambio: espera su respuesta.", "You already asked for a change: wait for the reply.");
    let p: { ymd: string | null; m: number | null; run: string | null; cents: number | null };
    if (x.cents != null) {
      const cents = montoDe(x.cents, o.tot);
      if (!cents || cents < 100 || cents >= o.tot) return no(`Escribe un precio menor que ${usdTxt(o.tot)}.`, `Write a price lower than ${usdTxt(o.tot)}.`);
      if (o.pay === "held") return no("El cobro todavía no termina. Prueba en unos minutos.", "The charge has not finished yet. Try again in a few minutes.");
      p = { ymd: null, m: null, run: null, cents };
    } else if (o.det.k === "asiento") {
      if (!/^\d{1,18}$/.test(String(x.run ?? ""))) return no("Elige la otra salida.", "Pick the other departure.");
      const z = (await c.query<{ ymd: string; m: number }>(
        `select (r.run_at at time zone $3)::date::text as ymd, (extract(hour from r.run_at at time zone $3) * 60 + extract(minute from r.run_at at time zone $3))::int as m from trip_runs r
          where r.id = $1::bigint and r.business_id = $2 and r.item_id = $5::bigint and r.status = 'scheduled' and r.run_at > now() and r.seats_total - r.seats_outside - r.seats_booked >= $4 and r.id::text <> $6`,
        [x.run, negocio, o.tz, Number(o.det.adults ?? 0) + Number(o.det.kids ?? 0), enteroONulo(o.det.svcId), String(o.det.run ?? "")])).rows[0];
      if (!z) return no("Esa salida no tiene cupo.", "That departure has no room.");
      p = { ...z, run: String(x.run), cents: null };
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.day ?? "")) || !HORAS_PRIV.includes(Number(x.m))) return no("Elige el día y la hora.", "Pick the day and time.");
      const d = (await c.query<{ ok: boolean }>(`select ($1::date + make_interval(mins => $2::int)) at time zone $3 > now() and $1::date < (now() at time zone $3)::date + $4::int as ok`, [x.day, Number(x.m), o.tz, DIAS_VIAJE])).rows[0];
      if (!d?.ok) return no("Elige una hora que no haya pasado, dentro de esta semana.", "Pick a time that has not passed, within this week.");
      if (x.day === o.ymd && Number(x.m) === o.m) return no("Esa es la hora que ya tiene.", "That is the time it already has.");
      p = { ymd: String(x.day), m: Number(x.m), run: null, cents: null };
    }
    // Seguridad · S-37 · La hora nueva también necesita su permiso vigente en su fecha.
    if (p.ymd && (await permisoDelGuardado(c, o, { ymd: p.ymd, m: p.m! })) !== "ok") return no("Tu licencia no está vigente para esa fecha. Propón otra o revisa Tus licencias.", "Your license is not valid for that date. Propose another or check Your licenses.");
    await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
    await c.query(
      `insert into change_proposals (operation_id, kind, proposed, reason, created_by, side, respond_by)
       select o.id, $2, $3::jsonb, $4::jsonb, $5, 'business', least(now() + interval '24 hours', o.scheduled_at, ($6::date + make_interval(mins => $7::int)) at time zone $8) from operations o where o.id = $1::bigint`,
      [o.id, p.cents != null ? "price" : "time", JSON.stringify(p), JSON.stringify({ es: motivo, en: motivo }), actorId, p.ymd, p.m, o.tz]);
    cambio = txtCambio(p);
    await ev(c, o.id, "change_asked", "member", actorId, { es: `El negocio pide un cambio (${(cambio as Bi).es}): ${motivo}`, en: `The business asks for a change (${(cambio as Bi).en}): ${motivo}` });
    return { ok: true };
  });
  if (r.ok && cambio) await AVISOS_VIAJE.cliente(numero, "viaje_cambio", { cambio });
  return r;
}

/* El cliente contesta EL cambio que vio (id): si el negocio pidió otro mientras tanto, no se acepta a ciegas. */
export async function responderCambio(userId: string, numero: string, id: string, si: boolean): Promise<Res & { dinero?: Bi }> {
  if (!NUM_V.test(numero)) return no("Ese viaje no existe.", "That trip does not exist.");
  let precio: { op: string; cents: number } | null = null;
  const r = await tx(async (c): Promise<Res> => {
    await candadoViaje(c, numero);
    await ponerAcceso(c, { usuario: userId });
    const o = await leerViaje(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o) return no("Ese viaje no existe.", "That trip does not exist.");
    const p = o.status === "confirmed" ? await cambioAbierto(c, o.id, true) : null;
    if (!p || p.id !== String(id)) return CAMBIO;
    if (!si) {
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1::bigint`, [p.id]);
      await ev(c, o.id, "change_kept", "user", userId, { es: "No aceptó el cambio: queda como estaba", en: "Did not accept the change: it stays as it was" });
      return { ok: true };
    }
    if (o.marcado) return CAMBIO;
    if (p.cents != null) {
      if (p.cents >= o.tot || o.pay === "held") return CAMBIO;
      await c.query(`update operations set total_cents = $2::int, subtotal_cents = $2::int, updated_at = now() where id = $1::bigint`, [o.id, p.cents]);
      precio = { op: o.id, cents: p.cents };
    } else {
      if ((await permisoDelGuardado(c, o, { ymd: p.ymd!, m: p.m! })) !== "ok") return no("El negocio no tiene vigente la licencia para esa fecha. Tu viaje queda como estaba.", "The business does not have a valid license for that date. Your trip stays as it was.");
      if (p.run) {
        // Primero el asiento nuevo: si no cabe, se queda con el suyo.
        const viejo = String(o.det.run ?? "");
        if (!(await tomarAsientos(c, o.id, p.run, Number(o.det.adults ?? 0) + Number(o.det.kids ?? 0)))) return no("Esa salida ya se llenó. Tu viaje queda como estaba.", "That departure filled up. Your trip stays as it was.");
        await soltarAsientos(c, o.id, viejo);
      }
      await c.query(`update operations set scheduled_at = ($2::date + make_interval(mins => $3::int)) at time zone $4, details = (case when $5::text is null then details else jsonb_set(details, '{run}', to_jsonb($5::text)) end) - 'espera', updated_at = now() where id = $1::bigint`, [o.id, p.ymd, p.m, o.tz, p.run]);
    }
    await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1::bigint`, [p.id]);
    const t = txtCambio(p);
    await ev(c, o.id, "change_ok", "user", userId, { es: `Aceptó el cambio: ${t.es}`, en: `Accepted the change: ${t.en}` });
    return { ok: true };
  });
  if (!r.ok) return r;
  const d = precio ? await devolverDiferencia((precio as { op: string }).op, String(id), (precio as { cents: number }).cents, userId) : null;
  await AVISOS_VIAJE.negocio(numero, si ? "biz_viaje_cambio_ok" : "biz_viaje_cambio_no");
  return d ? { ok: true, dinero: d } : r;
}
/* La diferencia de un precio menor: lo cobrado menos el precio nuevo, con la llave de la propuesta (una sola, la pida la persona o el barrido). */
async function devolverDiferencia(op: string, id: string, cents: number, actorId: string | null): Promise<Bi | null> {
  const p = (await qAcceso<{ id: string; pay: string; pid: string; amount: number; refunded: number }>({ sistema: "cobros" },
    `select operation_id::text as id, status as pay, id::text as pid, amount_cents as amount, refunded_cents as refunded from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [op])).rows[0];
  return p ? dineroAlCancelar(await devolverAlCancelar(p, { actorId, motivo: "Precio menor acordado", idem: `vpr-${id}`, por: "policy", seQueda: cents })) : null;
}

/* El barrido: la propuesta que nadie contestó se cierra y queda lo acordado; y la diferencia que faltó pedir. */
export async function barrerCambiosViaje(): Promise<void> {
  const B = new Fallos("viajesCambios");
  const V = (await db().query<{ num: string; viva: boolean }>(
    `update change_proposals p set status = 'expired', answered_at = now() from operations o
      where o.id = p.operation_id and o.kind = 'trip' and o.status <> 'change_proposed' and p.side = 'business' and p.status = 'open' and p.respond_by <= now() returning o.number as num, o.status = 'confirmed' as viva`)).rows;
  await B.cada(V.filter((x) => x.viva), (x) => `cambio ${x.num}`, (x) => AVISOS_VIAJE.negocio(x.num, "biz_viaje_cambio_no"));
  await porTandas(B, 50, async (vistos) => (await qAcceso<{ id: string; op: string; cents: number }>({ sistema: "cobros" },
    `select c.id::text, o.id::text as op, (c.proposed->>'cents')::int as cents from change_proposals c join operations o on o.id = c.operation_id join payments p on p.operation_id = o.id and p.kind = 'full'
      where o.kind = 'trip' and o.status in ('confirmed', 'done') and c.kind = 'price' and c.status = 'accepted' and c.answered_at between now() - interval '10 days' and now() - interval '5 minutes' and not (c.id = any ($1::bigint[]))
        and p.status in ('captured', 'partially_refunded') and p.amount_cents - coalesce(p.refunded_cents, 0) > (c.proposed->>'cents')::int and (c.proposed->>'cents')::int = o.total_cents
        and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = 'vpr-' || c.id::text)) order by c.id limit 50`, [vistos])).rows,
    (x) => x.id, async (x) => { await devolverDiferencia(x.op, x.id, x.cents, null); });
  B.fin();
}
