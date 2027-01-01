import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { soloCobros } from "./aviso-dinero";
import * as U from "./barrido-uno";
import { VENTA_DE_HOY } from "./de-quien-sql";
import type { Intencion } from "./cobro-fuera";
import { devolverOperacion, tarjetaDe, type DevueltoVisto } from "./cobros";
import { usd } from "./dinero-comun";
import { ENTORNO } from "./entorno";
import { alCliente, alNegocio, CAMBIO, cuentaSuelta, deLaBase, leerCuenta, no, NO_EXISTE, SIS, type Cuenta, type Res } from "./mesa-qr-lee";
import { montoVisto } from "./monto-visto";
import { parteFuera, puedeCobrarNuevo } from "./partes-vivas";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* C-11b · El dinero de la mesa (Q1, Q4, Q8). Cada pago aparta su parte de la cuenta en la base, que no deja pasar de lo que falta aunque dos paguen a la vez, y sale con la tarjeta
   guardada de quien paga (lib/cobro-fuera.ts, tipo «mesa_qr», ref = el pago). Cobrado, nace su operación (MQ-…) a nombre de quien pagó: su recibo, sus devoluciones y sus disputas van por el camino de siempre.
   Nada se cobra solo: una cuenta que nadie terminó de pagar se cierra sin cobrar (Q6). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, PM = /^pm_[A-Za-z0-9_]{3,200}$/, ID = /^\d{1,18}$/;
export type Modo = "todo" | "mio" | "partes";
/* Q4 · Cuánto toca: todo lo que falta, lo mío, o una de N partes iguales. Nunca más de lo que falta; si quedaran centavos que no se pueden cobrar, van en este pago. */
async function leToca(c: PoolClient, userId: string, q: Cuenta, modo: Modo, partes: number): Promise<number> {
  const mio = modo === "mio" ? (await c.query<{ f: number }>(`select falta as f from mesa_suma($1::bigint, $2::uuid)`, [q.id, userId])).rows[0]!.f : 0;
  const n = Math.max(0, Math.min(q.suma.falta, modo === "todo" ? q.suma.falta : modo === "mio" ? mio : Math.ceil(q.suma.total / partes)));
  return n > 0 && q.suma.falta - n > 0 && q.suma.falta - n < 50 ? q.suma.falta : n;
}
const esModo = (m: unknown): m is Modo => m === "todo" || m === "mio" || m === "partes";
const partesOk = (m: Modo, n: unknown) => m !== "partes" || (Number.isInteger(n) && Number(n) >= 2 && Number(n) <= 30);
export async function cuantoPago(userId: string, cuenta: string, modo: string, partes = 2): Promise<Res<{ monto: number }>> {
  if (!ID.test(String(cuenta)) || !esModo(modo) || !partesOk(modo, partes)) return NO_EXISTE;
  return txAcceso({ usuario: userId }, async (c): Promise<Res<{ monto: number }>> => { const q = await leerCuenta(c, cuenta); return q ? { ok: true, monto: await leToca(c, userId, q, modo, partes) } : NO_EXISTE; });
}
export type PagoIn = { cuenta: string; modo: string; partes?: number; propina: number; pm: string; visto: number /* sin la propina */; clave: string };
export async function pagarMesa(userId: string, x: PagoIn): Promise<Res<{ numero: string; falta: number }>> {
  if (!x || !ID.test(String(x.cuenta)) || !UUID.test(String(x.clave))) return NO_EXISTE;
  const { modo } = x, partes = x.partes ?? 2;
  if (!esModo(modo) || !partesOk(modo, partes)) return no("Elige qué parte pagas.", "Choose what part you pay.");
  if (!Number.isInteger(x.propina) || x.propina < 0 || x.propina > 100_000) return no("La propina va de $0 a $1,000.", "Tips go from $0 to $1,000.");
  if (typeof x.pm !== "string" || !PM.test(x.pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.", { tarjeta: true });
  const CF = await import("./cobro-fuera"), q0 = await cuentaSuelta(x.cuenta);
  if (!q0) return NO_EXISTE;
  const T = await tarjetaDe(q0.biz), tv = await tarjetaParaCobrar(userId, x.pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  let e: { a: Intencion } | { r: Res<{ numero: string; falta: number }> };
  try {
    e = await txAcceso({ usuario: userId }, async (c): Promise<typeof e> => {
      const q = await leerCuenta(c, x.cuenta, true); // la fila de la cuenta, tomada: dos pagos a la vez se miran uno detrás de otro
      if (!q) return { r: NO_EXISTE };
      const ya = (await c.query<{ id: string; e: string; m: number; t: number; num: string | null; q: string }>(`select g.id::text, g.estado as e, g.monto_cents as m, g.tip_cents as t, o.number as num, g.cuenta_id::text as q from mesa_pagos g left join operations o on o.id = g.operation_id where g.user_id = $1::uuid and g.clave = $2::uuid`, [userId, x.clave])).rows[0];
      if (ya) return { r: ya.q !== q.id || ya.t !== x.propina ? CAMBIO : ya.e === "pagado" ? { ok: true, numero: ya.num!, falta: q.suma.falta } : ya.e === "en_camino" ? { ok: false, msg: CF.EN_CAMINO, camino: true } : no("Ese pago no pasó. Prueba con otra tarjeta.", "That payment didn’t go through. Try another card.", { tarjeta: true }) };
      if (!["abierta", "sin_pagar"].includes(q.estado)) return { r: CAMBIO };
      const monto = await leToca(c, userId, q, modo, partes);
      if (!monto) return { r: no("No te falta nada por pagar.", "You have nothing left to pay.", { cambio: true }) };
      const v = montoVisto({ total: x.visto }, { total: monto });
      if (!v.vale) return { r: { ok: false, msg: v.msg, cambio: true } };
      if (monto + x.propina < 50) return { r: no(`Con tarjeta se paga desde ${usd(50)}.`, `Card payments start at ${usd(50)}.`) };
      if (!T.cuenta || !(await puedeCobrarNuevo({ negocio: q.biz }, c)).ok) return { r: no("El negocio no puede cobrar en la app ahora. Paga con el personal; no se cobró nada.", "The business can’t take payments in the app right now. Pay the staff; nothing was charged.") };
      const p = (await c.query<{ id: string; fee: number }>(`insert into mesa_pagos (cuenta_id, business_id, city_id, user_id, modo, monto_cents, tip_cents, pm, clave) values ($1::bigint, $2, $3, $4::uuid, $5, $6, $7, $8, $9::uuid) returning id::text, fee_cents as fee`, [q.id, q.biz, q.city, userId, modo, monto, x.propina, x.pm, x.clave])).rows[0]!;
      return { a: await CF.anotarCobro({ kind: "mesa_qr", ref: p.id, para: "pago", negocio: q.biz, ciudad: q.city, payer: userId, monto: monto + x.propina, fee: p.fee, destino: T.cuenta, pm: x.pm, idem: (n) => `mesa-qr-${p.id}-${n}`, detalle: { cuenta: q.id } }, c) };
    });
  } catch (err) { const d = deLaBase(err); if (d) return d; throw err; }
  if ("r" in e) return e.r;
  const r = await terminar(e.a);
  if (!r.ok) return r;
  return { ok: true, numero: r.numero, falta: (await cuentaSuelta(x.cuenta))?.suma.falta ?? 0 };
}

/* Cobrado: nace la operación de quien pagó, con su cobro, en la transacción que marca hecho el cobro. */
async function anotar(c: PoolClient, a: Intencion, h: { pi: string; marca: string | null; l4: string | null }): Promise<string> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, SIS);
  const g = (await c.query<{ cuenta: string; uid: string; biz: string; city: string; sub: number; tax: number; tip: number; fee: number; clave: string; mesa: string; estado: string; num: string | null }>(
    `select g.cuenta_id::text as cuenta, g.user_id::text as uid, g.business_id as biz, g.city_id as city, g.sub_cents as sub, g.tax_cents as tax, g.tip_cents as tip, g.fee_cents as fee, g.clave::text, mesa_nombre(q.mesa_id) as mesa, g.estado, o.number as num
       from mesa_pagos g join mesa_cuentas q on q.id = g.cuenta_id left join operations o on o.id = g.operation_id where g.id = $1::bigint for update of q, g`, [a.ref])).rows[0];
  if (g?.estado === "pagado") return g.num!;
  if (g?.estado !== "en_camino" || g.sub + g.tax + g.tip !== a.monto) throw new Error(`mesa ${a.ref}: el cobro no corresponde`);
  const num = `MQ-${(await c.query<{ n: string }>(`select nextval('mesa_qr_seq')::text as n`)).rows[0]!.n}`;
  const op = (await c.query<{ id: string; n: string }>(
    `insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, pay_status, client_key, sent_at, confirmed_at, done_at, is_test)
     values ($10, 'dine_in', $1, $2, $3::uuid, 'done', $4::jsonb, $5::int, $6::int, $7::int, $5::int + $6::int + $7::int, 'app', 'captured', $8::uuid, now(), now(), now(), $9) returning id::text, number as n`,
    [g.city, g.biz, a.payer, JSON.stringify({ mesa: g.mesa, cuenta: g.cuenta }), g.sub, g.tax, g.tip, g.clave, ENTORNO !== "produccion", num])).rows[0]!;
  await c.query(
    `insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, payment_method)
     select $1::bigint, $2::uuid, $3, $4, 'full', 'card', $5, $6, $6, $7, 'captured', coalesce($8, t.marca), coalesce($9, t.l4), now(), $10, $11 from (select 1) z left join tarjeta_resumen($11) t on true`,
    [op.id, a.payer, g.biz, g.city, h.pi, a.monto, a.fee, h.marca, h.l4, h.pi.startsWith("pi_sim_"), a.pm]);
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'payment_captured', 'system', $2::jsonb)`, [op.id, JSON.stringify({ es: `Se cobraron ${usd(a.monto)}: mesa ${g.mesa}`, en: `${usd(a.monto)} charged: table ${g.mesa}` })]);
  await c.query(`update mesa_pagos set estado = 'pagado', operation_id = $2::bigint where id = $1::bigint`, [a.ref, op.id]);
  return op.n;
}
const fallo = (pago: string) => qAcceso(SIS, `update mesa_pagos set estado = 'fallo' where id = $1::bigint and estado = 'en_camino'`, [pago]);
/* También la llama el barrido de los cobros con tarjeta guardada (cobro-fuera › terminarIntencion). true = quedó cobrado. */
export async function terminarCobroMesa(a: Intencion): Promise<boolean> { return (await terminar(a)).ok; }
async function terminar(a: Intencion): Promise<Res<{ numero: string }>> {
  const CF = await import("./cobro-fuera");
  let pi = "", numero = "", r: Awaited<ReturnType<typeof CF.terminarCobro>>;
  try { r = await CF.terminarCobro(a, async (c, h) => { pi = h.pi; numero = await anotar(c, a, h); }); }
  catch (e) {
    // El banco cobró y la operación no puede nacer (el negocio o la persona se fueron en ese momento): vuelve entero.
    if (!pi || !parteFuera(e)) throw e;
    await CF.devolverSinAplicar(a, pi, { es: "y el negocio o la persona dejaron de estar en la app mientras se cobraba", en: "and the business or the person left the app while it was being charged" });
    await fallo(a.ref);
    return no("El negocio ya no puede cobrar en la app. Ese cobro se devuelve entero: paga con el personal.", "The business can no longer charge in the app. That charge is refunded in full: pay the staff.");
  }
  if (r.ok) {
    if (!numero) numero = (await qAcceso<{ n: string }>(SIS, `select o.number as n from mesa_pagos g join operations o on o.id = g.operation_id where g.id = $1::bigint`, [a.ref])).rows[0]?.n ?? "";
    await decirPagada(String((a.detalle as { cuenta?: unknown }).cuenta ?? "")).catch(() => undefined);
    return { ok: true, numero };
  }
  if (r.enCamino && !r.noLlego) return { ok: false, msg: r.msg, camino: true };
  await fallo(a.ref); // el banco dijo que no, o ese cobro nunca le llegó (o ya volvió): suelta lo que apartaba
  return { ok: false, msg: r.msg, tarjeta: true };
}
async function decirPagada(cuenta: string): Promise<void> {
  const q = await cuentaSuelta(cuenta);
  if (q?.estado === "pagada") await alNegocio(q, "biz_mqr_pagada", { dinero: soloCobros({ es: ` Se cobraron ${usd(q.suma.pagado)}.`, en: ` ${usd(q.suma.pagado)} was charged.` }) }, `biz_mqr_pagada:${q.id}`);
}

/* Devolver un pago de la mesa, todo o una parte: el negocio, con «Cobros». La cuenta no se vuelve a abrir. */
export async function devolverMesa(negocio: string, numero: string, x: { centavos: number; motivo: string; actorId: string; visto: DevueltoVisto; clave: string }): Promise<Res> {
  if (!/^MQ-\d{1,10}$/.test(String(numero)) || !UUID.test(String(x.clave))) return NO_EXISTE;
  if (!Number.isInteger(x.centavos) || x.centavos < 1) return no("Escribe cuánto devuelves.", "Enter how much you refund.");
  const m = String(x.motivo ?? "").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo, de 3 a 200 letras.", "Write the reason, 3 to 200 characters.");
  const o = (await qAcceso<{ id: string; deHoy: boolean }>({ negocio }, `select v.operation_id::text as id, ${VENTA_DE_HOY("v")} as "deHoy" from (select id as operation_id, business_id from operations where number = $1 and business_id = $2 and kind = 'dine_in') v`, [numero, negocio])).rows[0];
  if (!o) return NO_EXISTE;
  if (!o.deHoy) return no("Esa cuenta la cobró el dueño anterior y el dinero es suyo: si el cliente pide ayuda, lo decide To'Latino.", "The previous owner charged that check and the money is theirs: if the customer asks for help, To'Latino decides.");
  const r = await devolverOperacion({ opId: o.id, centavos: x.centavos, kinds: ["full"], por: "business", actorId: x.actorId, motivo: m, idem: `mqr-dev-${numero}-${x.clave}`, visto: x.visto });
  return r.ok ? { ok: true } : { ok: false, msg: r.msg };
}

/* ── Lo que hace el reloj, cada minuto (lib/barrido.ts) ── cuenta: solo esa (las pruebas). */
type Pide = (cuenta: string | null, vistos: string[]) => Promise<{ rows: { id: string }[] }>;
const FIN = `and ($1::bigint is null or q.id = $1::bigint)`;
const PASOS = {
  // Una ronda que nadie aceptó a tiempo se cierra. Con la función apagada, enseguida.
  ronda: ((k, v) => qAcceso<{ id: string }>(SIS, `select r.id::text from mesa_rondas r join mesa_cuentas q on q.id = r.cuenta_id where r.estado = 'nueva' and (r.created_at < now() - make_interval(mins => cfg_int('mesa_ronda_min')) or not mesa_recibe(r.business_id)) ${FIN} and not (r.id = any($2::bigint[])) order by r.id limit 50`, [k, v])) as Pide,
  decir: ((k, v) => qAcceso<{ id: string }>(SIS, `select r.id::text from mesa_rondas r join mesa_cuentas q on q.id = r.cuenta_id where r.estado in ('rechazada', 'vencida') and r.dicha_at is null and r.updated_at > now() - interval '1 day' ${FIN} and not (r.id = any($2::bigint[])) order by r.id limit 50`, [k, v])) as Pide,
  // Un pago cuyo cobro se cerró por otro camino (el equipo, la consulta a Stripe) suelta lo que apartaba.
  pago: ((k, v) => qAcceso<{ id: string }>(SIS, `select g.id::text from mesa_pagos g join mesa_cuentas q on q.id = g.cuenta_id where g.estado = 'en_camino' and exists (select 1 from offsession_charges f where f.kind = 'mesa_qr' and f.ref_id = g.id::text and f.status = 'failed') and not exists (select 1 from offsession_charges f where f.kind = 'mesa_qr' and f.ref_id = g.id::text and f.status <> 'failed') ${FIN} and not (g.id = any($2::bigint[])) order by g.id limit 50`, [k, v])) as Pide,
  // Q6 · Sin movimiento: la vacía se cierra; la que tiene platos queda «sin pagar» para que el negocio diga qué pasó. Nunca se cobra sola.
  olvidada: ((k, v) => qAcceso<{ id: string }>(SIS, `select q.id::text from mesa_cuentas q where q.estado = 'abierta' and q.movida_at < now() - make_interval(hours => cfg_int('mesa_olvidada_h')) and not exists (select 1 from mesa_rondas r where r.cuenta_id = q.id and r.estado = 'nueva') and not exists (select 1 from mesa_pagos g where g.cuenta_id = q.id and g.estado = 'en_camino') ${FIN} and not (q.id = any($2::bigint[])) order by q.id limit 50`, [k, v])) as Pide,
};
export async function barrerMesas(cuenta: string | null = null): Promise<void> {
  const B = new U.Fallos("mesa_qr");
  const tanda = (k: keyof typeof PASOS, f: (id: string) => Promise<unknown>) => B.uno(k, () => U.porTandas(B, 50, async (v) => (await PASOS[k](cuenta, v)).rows, (x) => `${k} ${x.id}`, (x) => f(x.id), { clave: (x) => x.id }));
  await tanda("ronda", (id) => qAcceso(SIS, `update mesa_rondas set estado = 'vencida' where id = $1::bigint and estado = 'nueva'`, [id]));
  await tanda("decir", decirRonda);
  await tanda("pago", fallo);
  await tanda("olvidada", async (id) => {
    const q = await txAcceso(SIS, async (c) => {
      const s = await leerCuenta(c, id, true);
      if (s?.estado !== "abierta" || s.camino || s.esperando) return null;
      const r = await c.query(`update mesa_cuentas set estado = $2 where id = $1::bigint and estado = 'abierta' and movida_at < now() - make_interval(hours => cfg_int('mesa_olvidada_h'))`, [id, s.suma.total > 0 ? "sin_pagar" : "vacia"]);
      return r.rowCount && s.suma.total > 0 ? s : null;
    });
    if (q) await decirSinPagar(q);
  });
  await B.uno("notas", () => qAcceso(SIS, `update mesa_lineas l set nota = null from mesa_cuentas q where q.id = l.cuenta_id and l.nota is not null and q.cerrada_at < now() - interval '1 day' and ($1::bigint is null or q.id = $1::bigint)`, [cuenta]));
  // Lo personal de una ronda se vacía al día siguiente de cerrarse la cuenta.
  await B.uno("vaciar", () => qAcceso(SIS, `update mesa_datos d set alergenos = null, alergia_nota = null, vaciado_at = now() from mesa_rondas r join mesa_cuentas q on q.id = r.cuenta_id where r.id = d.ronda_id and d.vaciado_at is null and q.cerrada_at < now() - interval '1 day' and ($1::bigint is null or q.id = $1::bigint)`, [cuenta]));
  B.fin();
}
export async function decirRonda(ronda: string): Promise<void> {
  const r = (await qAcceso<{ c: string; uid: string; e: string; m: string | null }>(SIS, `select cuenta_id::text as c, user_id::text as uid, estado as e, motivo as m from mesa_rondas where id = $1::bigint and dicha_at is null`, [ronda])).rows[0], q = r ? await cuentaSuelta(r.c) : null;
  if (!r || !q || !["aceptada", "rechazada", "vencida"].includes(r.e)) return;
  const bien = r.e === "aceptada" ? await alCliente(r.uid, q, "mqr_ok", {}, `mqr_ok:${ronda}`)
    : await alCliente(r.uid, q, "mqr_no", { porque: r.e === "vencida" ? { es: "El personal no la aceptó a tiempo.", en: "The staff did not accept it in time." } : { es: `Motivo: ${r.m}.`, en: `Reason: ${r.m}.` } }, `mqr_no:${ronda}`);
  if (bien) await qAcceso(SIS, `update mesa_rondas set dicha_at = now() where id = $1::bigint`, [ronda]);
}
/* Q6 · A quien pidió y no pagó lo suyo, y al negocio. */
export async function decirSinPagar(q: Cuenta, alDueno = true): Promise<void> {
  const L = (await qAcceso<{ u: string }>(SIS, `select p.user_id::text as u from mesa_personas p cross join lateral mesa_suma(p.cuenta_id, p.user_id) s where p.cuenta_id = $1::bigint and s.falta > 0`, [q.id])).rows;
  for (const x of L) await alCliente(x.u, q, "mqr_sin_pagar", {}, `mqr_sin_pagar:${q.id}`);
  if (alDueno) await alNegocio(q, "biz_mqr_sin_pagar", {}, `biz_mqr_sin_pagar:${q.id}`);
}
