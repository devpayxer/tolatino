import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import * as U from "./barrido-uno";
import { alCliente, alNegocio, CAMBIO, cuando, ev, leer, leerSuelta, no, NO_EXISTE, type Res, type Sol } from "./catering-lee";
import { NUM_CAT, type Bi } from "./catering-comun";
import type { Intencion } from "./cobro-fuera";
import { cargoVisto, montoVisto } from "./monto-visto";
import { CAPTURA_TERMINAL, cobrarOperacion, tarjetaDe } from "./cobros";
import { valores } from "./config";
import { db } from "./db";
import { usd } from "./dinero-comun";
import { dicho, dineroCliente, dineroNegocio, saldar, seDebe, voyADecirlo } from "./devolucion-sola";
import { negocioSeFue, puedeCobrarNuevo } from "./partes-vivas";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* C-8a y C-8b · El dinero de un evento con comida ya aceptado: el resto, la propina, cancelar y lo que hace el reloj. Reglas C5 a C10 y C20 (docs/diseno/plan/comida-parte-3.md).
   - El resto y la propina son cobros con la tarjeta guardada (lib/cobro-fuera.ts, tipo «catering», ref = la operación): una intención por propósito, nunca dos en camino.
   - El monto sale siempre de la base: el total acordado menos lo que ya entró. Si al anotarse ya no cuadra (se canceló, cambió), ese cobro vuelve entero.
   - Cancelar escribe la deuda en la misma transacción (lib/devolucion-sola.ts, llave cat-<número>); el depósito solo se queda si cancela la persona después del plazo o si nunca pagó el resto. */
const SIS: Acceso = { sistema: "catering" };
const PM = /^pm_[A-Za-z0-9_]{3,200}$/;
type Quien = "primera" | "segunda" | "persona" | "propina";
type Cobro = { ok: true; monto: number } | { ok: false; msg: Bi; camino?: true; cambio?: true; tarjeta?: true };
class NoCuadra extends Error {}

/* Un «no» del banco al cobro del reloj que todavía no movió el resto. Una sola condición: con ella el barrido lo aplica y con ella se espera antes de anotar otro intento. Lo que no llegó al banco no es un «no». */
const NO_SIN_APLICAR = `(i.purpose = 'resto' and i.status = 'failed' and coalesce(i.last_error, '') not in ('sin_mandar', 'nunca_llego', 'devuelto') and (i.detail->>'quien' = 'primera' and e.resto = 'por_cobrar' or i.detail->>'quien' = 'segunda' and e.resto = 'fallo'))`;
/* ── Cobrar el resto ── Con la operación tomada se decide y se anota en la misma transacción. */
async function empezar(numero: string, quien: Exclude<Quien, "propina">, x: { userId?: string; pm?: string; visto?: number } = {}): Promise<{ a: Intencion } | { r: Cobro } | null> {
  const CF = await import("./cobro-fuera"), s0 = await leerSuelta(numero);
  if (!s0 || (x.userId && s0.uid !== x.userId)) return { r: NO_EXISTE };
  const vivo = await CF.enCamino("catering", s0.id);
  if (vivo) return quien === "persona" ? { r: { ok: false, msg: CF.EN_CAMINO, camino: true } } : { a: vivo };
  const T = await tarjetaDe(s0.biz);
  return txAcceso(SIS, async (c): Promise<{ a: Intencion } | { r: Cobro } | null> => {
    const s = await leer(c, { sistema: "catering" }, numero, true);
    if (!s) return { r: NO_EXISTE };
    if (s.resto === "pagado" && s.st === "confirmed") return quien === "persona" ? { r: { ok: true, monto: 0 } } : null;
    if (s.st !== "confirmed" || s.paso || !["por_cobrar", "fallo"].includes(s.resto)) return { r: CAMBIO };
    const falta = s.total - s.pagado;
    if (falta <= 0) { await c.query(`update catering_eventos set resto = 'pagado' where operation_id = $1::bigint`, [s.id]); return null; }
    if (quien === "persona") {
      if (s.det) return { r: no("Hay un cambio pendiente. Termínalo o déjalo como estaba, y después paga.", "There is a pending change. Finish it or keep things as they were, then pay.", { cambio: true }) };
      const v = montoVisto({ total: x.visto }, { total: falta });
      if (!v.vale) return { r: { ok: false, msg: v.msg, cambio: true } };
    } else {
      // Se mira otra vez con la fila tomada: el cambio o el pago a mano pudieron llegar antes. Nunca sin su aviso de antes.
      const toca = (await c.query<{ si: boolean }>(`select case when $2 = 'primera' then e.resto = 'por_cobrar' and e.plazo_at <= now() and e.resto_avisado_at <= now() - make_interval(hours => cfg_int('catering_resto_aviso_h')) else e.resto = 'fallo' and e.resto_hasta <= now() end as si from catering_eventos e where e.operation_id = $1::bigint`, [s.id, quien])).rows[0]!.si;
      if (!toca) return null;
      // El banco ya dijo que no y todavía no se aplica (aplicarNo): primero eso. En la misma mirada, lo que otra vuelta dejó en camino: lo termina ella o el barrido.
      if ((await c.query(`select 1 from offsession_charges i join catering_eventos e on e.operation_id = i.operation_id where i.kind = 'catering' and i.ref_id = $1 and (i.status = 'pending' or ${NO_SIN_APLICAR}) limit 1`, [s.id])).rowCount) return null;
    }
    const pm = x.pm ?? s.pm;
    if (!T.cuenta || !(await puedeCobrarNuevo({ negocio: s.biz }, c)).ok) return { r: no("El negocio no puede cobrar ahora. Escríbele por Mensajes; no se cobró nada.", "The business can’t take payments right now. Write them in Messages; nothing was charged.") };
    if (!pm) return { r: no("Elige la tarjeta con que pagas.", "Choose the card you pay with.", { tarjeta: true }) };
    const fee = (await c.query<{ f: number }>(`select greatest(0, catering_comision($2::int) - coalesce((select sum(p.fee_cents) from payments p where p.operation_id = $1::bigint and p.kind = 'deposit' and p.status in ('held', 'captured', 'partially_refunded')), 0))::int as f`, [s.id, s.total])).rows[0]!.f;
    return { a: await CF.anotarCobro({ kind: "catering", ref: s.id, para: "resto", op: s.id, negocio: s.biz, ciudad: s.city, payer: s.uid, monto: falta, fee, destino: T.cuenta, pm, idem: (n) => `cat-resto-${numero}-${n}`, detalle: { quien, numero } }, c) };
  });
}
/* El cobro ya pasó: se anota con la operación tomada, en la transacción que lo marca hecho. */
async function anotar(c: PoolClient, a: Intencion, h: { pi: string; marca: string | null; l4: string | null }): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, SIS);
  const D = a.detalle as { quien: Quien; numero: string }, tip = a.para === "propina", s = await leer(c, { sistema: "catering" }, D.numero, true);
  if (!s || (tip ? s.st !== "done" : s.st !== "confirmed" || !["por_cobrar", "fallo"].includes(s.resto) || s.total - s.pagado !== a.monto)) throw new NoCuadra(`catering ${D.numero}: el cobro ya no corresponde`);
  await c.query(
    `insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, payment_method)
     select $1::bigint, $2::uuid, $3, $4, $5, 'card', $6, $7, $7, $8, 'captured', coalesce($9, t.marca), coalesce($10, t.l4), now(), $11, $12 from (select 1) z left join tarjeta_resumen($12) t on true`,
    [s.id, a.payer, a.negocio, s.city, tip ? "tip" : "balance", h.pi, a.monto, a.fee, h.marca, h.l4, h.pi.startsWith("pi_sim_"), a.pm]);
  if (!tip) await c.query(`update catering_eventos set resto = 'pagado' where operation_id = $1::bigint`, [s.id]);
  if (!tip && s.semana) await c.query(`update chef_semanas set fallos = 0 where id = $1::bigint and fallos > 0`, [s.semana]);
  await ev(c, s.id, "payment_captured", "system", null, tip ? { es: `Propina de ${usd(a.monto)}`, en: `${usd(a.monto)} tip` } : { es: `Se cobraron ${usd(a.monto)}: el resto`, en: `${usd(a.monto)} charged: the balance` });
}
/* También la llama el barrido de los cobros con tarjeta guardada (cobro-fuera › terminarIntencion). true = quedó cobrado. */
export async function terminarCobroCatering(a: Intencion): Promise<boolean> { return (await terminar(a)).ok; }
async function terminar(a: Intencion): Promise<Cobro> {
  const CF = await import("./cobro-fuera"), D = a.detalle as { quien: Quien; numero: string };
  // Se canceló y el cobro nunca salió: no sale.
  if (!a.enviada && a.para === "resto" && (await leerSuelta(D.numero))?.st !== "confirmed" && (await CF.soltarSinMandar(a.id, "sin_mandar"))) return CAMBIO;
  let pi = "", r: Awaited<ReturnType<typeof CF.terminarCobro>>;
  try { r = await CF.terminarCobro(a, (c, h) => { pi = h.pi; return anotar(c, a, h); }); }
  catch (e) {
    if (!pi || !(e instanceof NoCuadra)) throw e;
    await CF.devolverSinAplicar(a, pi, { es: "y el evento se canceló o cambió mientras se cobraba", en: "and the event was cancelled or changed while it was being charged" });
    return no("Tu evento cambió mientras se cobraba. Ese cobro se devuelve entero.", "Your event changed while it was being charged. That charge is refunded in full.", { camino: true });
  }
  if (r.ok) {
    if (!r.ya) await decirCobrado(D.numero, a).catch((e) => console.error(`[catering] ${D.numero}: aviso del cobro: ${String((e as Error)?.message ?? e).slice(0, 160)}`));
    return { ok: true, monto: a.monto };
  }
  if (r.enCamino && !r.noLlego) return { ok: false, msg: r.msg, camino: true };
  if (!r.enCamino) await aplicarNo(D.numero, a.id);
  return { ok: false, msg: r.msg, tarjeta: true };
}
async function decirCobrado(numero: string, a: Intencion): Promise<void> {
  const s = await leerSuelta(numero);
  if (!s) return;
  const m = usd(a.monto), dinero = { es: ` Se cobraron ${m}.`, en: ` ${m} was charged.` };
  if (a.para === "propina") { await alNegocio(s, "biz_cat_propina", { dinero: { es: ` Son ${m}.`, en: ` It’s ${m}.` } }); return; }
  await alCliente(s, "cat_resto_ok", { monto: m });
  await alNegocio(s, "biz_cat_resto", { dinero });
}
/* C7 · El «no» del banco al cobro del reloj, una vez: el primero abre las horas para pagar con otra tarjeta; el segundo cancela con la regla del negocio. Lo que falla cuando paga la persona solo se lo dice la pantalla. */
async function aplicarNo(numero: string, intento: string): Promise<void> {
  const s = await txAcceso(SIS, async (c): Promise<(Sol & { que: Quien }) | null> => {
    const s = await leer(c, { sistema: "catering" }, numero, true);
    if (s?.st !== "confirmed") return null;
    const i = (await c.query<{ que: Quien }>(`select detail->>'quien' as que from offsession_charges where id = $1::bigint and kind = 'catering' and purpose = 'resto' and status = 'failed' and coalesce(last_error, '') not in ('sin_mandar', 'nunca_llego', 'devuelto')`, [intento])).rows[0];
    if (i?.que === "primera" && s.resto === "por_cobrar") {
      await c.query(`update catering_eventos e set resto = 'fallo', resto_hasta = least(now() + make_interval(hours => cfg_int('catering_resto_otra_h')), greatest(o.scheduled_at - interval '2 hours', now() + interval '1 hour'), o.scheduled_at) from operations o where o.id = e.operation_id and e.operation_id = $1::bigint`, [s.id]);
      await ev(c, s.id, "payment_failed", "system", null, { es: "La tarjeta no pasó al cobrar el resto", en: "The card failed when charging the balance" });
      return { ...(await leer(c, { sistema: "catering" }, numero))!, que: "primera" };
    }
    return i?.que === "segunda" && s.resto === "fallo" ? { ...s, que: "segunda" } : null;
  });
  if (!s) return;
  if (s.que === "segunda") { await cerrarCatering(numero, { por: "sin_pagar" }); return; }
  await decirFallo(s);
}
async function decirFallo(s: Sol): Promise<void> {
  if (!s.restoHasta) return;
  const hasta = cuando(s.restoHasta, s.tz);
  await alCliente(s, "cat_resto_no", { monto: usd(s.total - s.pagado), hasta });
  await alNegocio(s, "biz_cat_resto_no", { hasta });
}

/* ── Lo que hace la persona ── */
export async function pagarResto(userId: string, numero: string, pm: string, visto: number): Promise<Cobro> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  if (typeof pm !== "string" || !PM.test(pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  const e = await empezar(numero, "persona", { userId, pm, visto });
  return !e ? CAMBIO : "r" in e ? e.r : terminar(e.a);
}
/* Otra tarjeta para el resto, antes de que se cobre. */
export async function cambiarTarjetaCatering(userId: string, numero: string, pm: string, de: string | null = null): Promise<Res> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  if (typeof pm !== "string" || !PM.test(pm)) return no("Elige una tarjeta.", "Choose a card.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  // Con un cobro en camino, cambiarla no cambia ese cobro: primero se termina.
  const CF = await import("./cobro-fuera"), s0 = await leerSuelta(numero);
  if (s0?.uid === userId && (await CF.enCamino("catering", s0.id))) return { ok: false, msg: CF.EN_CAMINO, camino: true };
  return txAcceso({ usuario: userId }, async (c): Promise<Res> => {
    const s = await leer(c, { usuario: userId }, numero, true);
    if (!s) return NO_EXISTE;
    if (s.st !== "confirmed" || !["por_cobrar", "fallo"].includes(s.resto) || (de !== null && s.pm !== de)) return CAMBIO;
    await c.query(`update catering_eventos set pm = $2, autorizo_at = now() where operation_id = $1::bigint`, [s.id, pm]);
    await ev(c, s.id, "card_changed", "user", userId);
    return { ok: true };
  });
}
/* C20 · Una propina por evento, al terminar y hasta unos días después. Entera para el negocio. */
export async function propinaCatering(userId: string, numero: string, cents: number, pm: string): Promise<Cobro> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  if (!Number.isInteger(cents) || cents < 100 || cents > 100_000) return no("La propina va de $1 a $1,000.", "Tips go from $1 to $1,000.");
  if (typeof pm !== "string" || !PM.test(pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  const s0 = await leerSuelta(numero);
  if (!s0 || s0.uid !== userId) return NO_EXISTE;
  const CF = await import("./cobro-fuera"), T = await tarjetaDe(s0.biz);
  if (await CF.enCamino("catering", s0.id)) return { ok: false, msg: CF.EN_CAMINO, camino: true };
  const e = await txAcceso(SIS, async (c): Promise<{ a: Intencion } | { r: Cobro }> => {
    const s = await leer(c, { sistema: "catering" }, numero, true);
    if (s?.st !== "done") return { r: no("La propina se deja cuando termina el evento.", "You can tip once the event is over.") };
    const m = (await c.query<{ a: boolean; ya: boolean }>(`select o.scheduled_at + make_interval(mins => o.duration_min) + make_interval(days => cfg_int('catering_propina_dias')) > now() as a, exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'tip') as ya from operations o where o.id = $1::bigint`, [s.id])).rows[0]!;
    if (m.ya) return { r: no("Ya dejaste propina para este evento.", "You already tipped for this event.", { cambio: true }) };
    if (!m.a) return { r: no("Ya pasaron los días para dejar propina.", "The days to leave a tip have passed.") };
    if (!T.cuenta || !(await puedeCobrarNuevo({ negocio: s.biz }, c)).ok) return { r: no("El negocio no puede cobrar ahora. No se cobró nada.", "The business can’t take payments right now. Nothing was charged.") };
    return { a: await CF.anotarCobro({ kind: "catering", ref: s.id, para: "propina", op: s.id, negocio: s.biz, ciudad: s.city, payer: userId, monto: cents, fee: 0, destino: T.cuenta, pm, idem: (n) => `cat-propina-${numero}-${n}`, detalle: { quien: "propina", numero } }, c) };
  });
  return "r" in e ? e.r : terminar(e.a);
}

/* ── Cancelar un evento ya pagado ── */
export type Cierre = { por: "cliente"; userId: string; visto: number } | { por: "negocio"; actorId: string; negocio: string; motivo: string; alGuardar?: (c: PoolClient) => Promise<unknown> } | { por: "equipo"; actorId: string; motivo: string; alGuardar?: (c: PoolClient) => Promise<unknown> } | { por: "sin_pagar" };
/* C9 · Lo que se pierde si la persona cancela ahora: el depósito después del plazo; nada antes, ni si el negocio dejó de dar servicio. */
export async function pierdeAhora(c: PoolClient, s: Sol): Promise<number> {
  return s.st !== "confirmed" || s.aTiempo || (await negocioSeFue(c, s.biz)) ? 0 : Math.min(s.tarde, s.pagado);
}
const YA_PASO = no("El evento ya empezó. Si algo salió mal, abre Ayuda.", "The event already started. If something went wrong, open Help.");
export async function cerrarCatering(numero: string, x: Cierre): Promise<Res<{ pierde: number }>> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  const CF = await import("./cobro-fuera"), s0 = await leerSuelta(numero);
  if (!s0 || (x.por === "cliente" && s0.uid !== x.userId) || (x.por === "negocio" && s0.biz !== x.negocio)) return NO_EXISTE;
  if (s0.st !== "confirmed") return CAMBIO;
  // Lo que la persona leyó que perdía, antes de tocar nada; con la fila tomada se vuelve a mirar.
  if (x.por === "cliente") {
    const costo = await txAcceso(SIS, (c) => pierdeAhora(c, s0));
    const v = cargoVisto(x.visto, costo);
    if (!v.vale) return { ok: false, msg: v.msg, cambio: true };
  }
  // Un cobro que ya salió hacia el banco se termina antes de cancelar: si no, nadie sabría qué devolver.
  const vivo = await CF.enCamino("catering", s0.id);
  if (vivo && !(await CF.soltarSinMandar(vivo.id, "sin_mandar"))) return no("Se está cobrando un pago de este evento. Espera unos minutos y vuelve a intentarlo.", "A payment for this event is being charged. Wait a few minutes and try again.", { camino: true });
  const conRegla = x.por === "cliente" || x.por === "sin_pagar";
  // Lo que se queda el negocio tiene que estar cobrado: un depósito recién retenido se cobra primero.
  if (conRegla && !s0.aTiempo && s0.retenido) await cobrarOperacion(s0.id).catch(() => undefined);
  const idem = `cat-${numero}`;
  let s: Sol | null = null;
  const r = await txAcceso(SIS, async (c): Promise<Res<{ pierde: number }>> => {
    s = await leer(c, { sistema: "catering" }, numero, true);
    if (s?.st !== "confirmed") return CAMBIO;
    if (s.paso && x.por !== "equipo" && x.por !== "sin_pagar") return YA_PASO;
    // A la hora del evento, lo que nunca se pudo cobrar tampoco sigue. Si no se llegó a probar su tarjeta, no es culpa de la persona: vuelve todo.
    const nuncaSeProbo = x.por === "sin_pagar" && s.resto === "por_cobrar";
    if (x.por === "sin_pagar" && s.resto !== "fallo" && !(nuncaSeProbo && s.paso)) return CAMBIO;
    // Con la fila tomada nadie anota otro cobro; uno que se anotó entre medias se termina primero.
    if ((await c.query(`select 1 from offsession_charges where kind = 'catering' and ref_id = $1 and status = 'pending'`, [s.id])).rowCount) return no("Se está cobrando un pago de este evento. Espera unos minutos y vuelve a intentarlo.", "A payment for this event is being charged. Wait a few minutes and try again.", { camino: true });
    let pierde = conRegla && !nuncaSeProbo ? await pierdeAhora(c, s) : 0;
    if (pierde > 0 && s.retenido) {
      const f = (await c.query<{ f: string | null }>(`select failure_code as f from payments where operation_id = $1::bigint and status = 'held' limit 1`, [s.id])).rows[0]?.f ?? "";
      if (!CAPTURA_TERMINAL.has(f)) return no("El banco todavía no confirma tu depósito. Espera unos minutos y vuelve a intentarlo.", "The bank hasn’t confirmed your deposit yet. Wait a few minutes and try again.", { camino: true });
      pierde = 0; // el banco no deja cobrarlo: se suelta entero
    }
    if (x.por === "cliente") { const w = cargoVisto(x.visto, pierde); if (!w.vale) return { ok: false, msg: w.msg, cambio: true }; }
    const motivo = x.por === "negocio" || x.por === "equipo" ? x.motivo : null;
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = $2, cancelled_at = now(), cancel_reason = $3, details = case when $4::text is null then details else details || jsonb_build_object('motivo', $4::text) end, updated_at = now() where id = $1::bigint`,
      [s.id, x.por === "cliente" ? "user" : x.por === "negocio" ? "business" : x.por === "equipo" ? "admin" : "system", x.por === "sin_pagar" ? "catering_sin_pagar" : pierde > 0 ? "catering_tarde" : x.por === "cliente" ? "catering_a_tiempo" : "catering", motivo]);
    if (["por_cobrar", "fallo", "pagado"].includes(s.resto)) await c.query(`update catering_eventos set resto = 'cerrado' where operation_id = $1::bigint`, [s.id]);
    await seDebe(c, { opId: s.id, idem, seQueda: pierde, kinds: ["deposit", "balance"], por: x.por === "negocio" ? "business" : "policy", actorId: x.por === "sin_pagar" ? null : x.por === "cliente" ? x.userId : x.actorId,
      motivo: pierde > 0 ? { es: "Evento con comida cancelado después del plazo: el depósito se queda con el negocio", en: "Food event cancelled after the deadline: the business keeps the deposit" } : { es: "Evento con comida cancelado: vuelve todo", en: "Food event cancelled: everything goes back" } });
    await ev(c, s.id, "cancelled", x.por === "cliente" ? "user" : x.por === "negocio" ? "member" : x.por === "equipo" ? "admin" : "system", x.por === "cliente" ? x.userId : x.por === "sin_pagar" ? null : x.actorId,
      pierde > 0 ? { es: `Cancelado; el depósito (${usd(pierde)}) se queda`, en: `Cancelled; the deposit (${usd(pierde)}) stays` } : { es: "Cancelado; vuelve todo", en: "Cancelled; everything goes back" });
    // C24 · Dos visitas seguidas que no se pudieron cobrar ponen el plan en pausa.
    if (x.por === "sin_pagar" && !nuncaSeProbo && s.semana) await c.query(`update chef_semanas set fallos = fallos + 1, estado = case when fallos + 1 >= 2 then 'pausa' else estado end, motivo = case when fallos + 1 >= 2 then 'tarjeta' else motivo end where id = $1::bigint and estado = 'activo'`, [s.semana]);
    if (x.por === "negocio" || x.por === "equipo") await x.alGuardar?.(c);
    return { ok: true, pierde };
  });
  if (!r.ok || !s) return r;
  // El dinero se mueve ya; si algo falla, lo termina el barrido de las deudas y su aviso lo da él.
  const v = s as Sol, L = await saldar(idem).catch(() => null);
  if (L && (await voyADecirlo(idem))) {
    const queda: Bi | null = r.pierde > 0 ? v.semanal ? { es: `El negocio se queda con ${usd(r.pierde)} por cancelar después del plazo.`, en: `The business keeps ${usd(r.pierde)} for cancelling after the deadline.` } : { es: `El depósito de ${usd(r.pierde)} se queda con el negocio.`, en: `The business keeps the ${usd(r.pierde)} deposit.` } : null;
    const c = L.length || !queda ? dineroCliente(L) : null, n = L.length || !queda ? dineroNegocio(L) : null, une = (a: Bi | null, b: Bi | null): Bi => ({ es: [a?.es, b?.es].filter(Boolean).join(" "), en: [a?.en, b?.en].filter(Boolean).join(" ") });
    const porque: Bi | null = x.por === "sin_pagar" ? v.resto === "por_cobrar" ? { es: "No se pudo cobrar lo que faltaba.", en: "The balance couldn’t be charged." } : { es: "No se pagó lo que faltaba.", en: "The balance wasn’t paid." } : null, dn = une(porque, une(queda && (v.semanal ? { es: `Te quedas con ${usd(r.pierde)}.`, en: `You keep ${usd(r.pierde)}.` } : { es: `Te quedas con el depósito (${usd(r.pierde)}).`, en: `You keep the deposit (${usd(r.pierde)}).` }), n));
    const a = x.por === "negocio" || x.por === "equipo" ? await alCliente(v, "cat_cancelado_negocio", { motivo: x.motivo, dinero: une(queda, c) }) : await alCliente(v, "cat_cancelado", { dinero: une(porque, une(queda, c)) });
    const b = await alNegocio(v, "biz_cat_cx", { dinero: { es: ` ${dn.es}`, en: ` ${dn.en}` } });
    if (a && b) await dicho(idem);
  }
  return r;
}

/* La dirección, las alergias y las notas de lo que ya terminó se vacían a su plazo (Configuración › Retención). Lo acordado y el dinero se quedan. Con un reclamo abierto, se espera. */
export async function vaciarCatering(): Promise<number> {
  const cerrada = `o.status in ('done', 'cancelled', 'declined', 'expired') and greatest(o.updated_at, o.scheduled_at) < now() - make_interval(days => cfg_int('retener_catering_dias')) and not exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')
    and not exists (select 1 from chef_semanas w where w.origen_id = o.id and w.estado <> 'terminado')`; // C24 · la casa de un plan que sigue se guarda en su primera visita
  // nosemgrep: tolatino-sql-con-texto-interpolado — «cerrada» es un texto fijo de esta función
  const a = await qAcceso(SIS, `update catering_lugar l set calle = null, apto = null, ciudad = null, zip = null, instrucciones = null, geo = null, vaciado_at = now() from operations o where o.id = l.operation_id and l.vaciado_at is null and ${cerrada}`);
  // nosemgrep: tolatino-sql-con-texto-interpolado — «cerrada» es un texto fijo de esta función
  const b = await qAcceso(SIS, `update catering_datos d set alergenos = null, alergia_nota = null, nota = null, vaciado_at = now() from operations o where o.id = d.operation_id and d.vaciado_at is null and ${cerrada}`);
  return (a.rowCount ?? 0) + (b.rowCount ?? 0);
}

/* ── Lo que hace el reloj, cada minuto (lib/barrido.ts) ── numero: solo esa (al abrir su pantalla y en las pruebas). */
export async function barrerCatering(numero: string | null = null): Promise<void> {
  const B = new U.Fallos("catering"), cfg = await valores("catering_resto_aviso_h");
  // nosemgrep: tolatino-sql-con-texto-interpolado — «q» es siempre una condición fija escrita en esta función; el número y los vistos van por parámetro
  const lista = (q: string) => (vistos: string[]) => qAcceso<{ num: string; id: string }>(SIS, `select o.number as num, o.id::text from operations o join catering_eventos e on e.operation_id = o.id where ${q} and ($1::text is null or o.number = $1) and not (o.number = any($2::text[])) order by o.id limit 50`, [numero, vistos]).then((r) => r.rows);
  const tanda = (q: string, f: (x: { num: string; id: string }) => Promise<unknown>) => U.porTandas(B, 50, lista(q), (x) => x.num, f, { clave: (x) => x.num });
  const ULTIMA = `(select q.valid_until from catering_propuestas q where q.operation_id = o.id order by q.version desc limit 1)`;
  // C15 · Nadie contestó a tiempo, o la propuesta venció sin aceptarse. No hay dinero.
  const vencer = (de: string, detalle: string, cond: string, cli: Bi, neg: Bi) => tanda(`o.status = '${de}' and ${cond}`, async (x) => {
    const s = await txAcceso(SIS, async (c) => {
      // nosemgrep: tolatino-sql-con-texto-interpolado — «cond» es un texto fijo de las dos llamadas de abajo
      const u = await c.query(`update operations o set status = 'expired', status_detail = $2, respond_by = null, updated_at = now() where o.id = $1::bigint and o.status = $3 and ${cond}`, [x.id, detalle, de]);
      if (!u.rowCount) return null;
      await ev(c, x.id, "expired", "system", null, cli);
      return leer(c, { sistema: "catering" }, x.num);
    });
    if (!s) return;
    await alCliente(s, "cat_vence", { que: cli });
    await alNegocio(s, "biz_cat_vence", { porque: neg });
  });
  await vencer("pending", "sin_respuesta", `o.respond_by < now()`, { es: "No respondieron a tiempo.", en: "They did not reply in time." }, { es: "No respondiste a tiempo.", en: "You did not reply in time." });
  await vencer("change_proposed", "propuesta_vencida", `${ULTIMA} <= now()`, { es: "La propuesta venció sin aceptarse.", en: "The proposal expired without being accepted." }, { es: "Tu propuesta venció sin aceptarse.", en: "Your proposal expired without being accepted." });
  // C11 · Un cambio sin contestar o sin aceptar cuando llega el plazo: el evento sigue como se acordó.
  await tanda(`o.status = 'confirmed' and (o.status_detail in ('change_req', 'change_quote') and e.plazo_at <= now() or o.status_detail = 'change_quote' and ${ULTIMA} <= now())`, async (x) => {
    const s = await txAcceso(SIS, async (c) => {
      const s = await leer(c, { sistema: "catering" }, x.num, true);
      if (s?.st !== "confirmed" || !["change_req", "change_quote"].includes(s.det ?? "")) return null;
      await c.query(`update operations set status_detail = null, updated_at = now() where id = $1::bigint`, [x.id]);
      await ev(c, x.id, "change_expired", "system", null, { es: "El cambio venció: sigue lo acordado", en: "The change expired: the agreement stands" });
      return s;
    });
    if (!s) return;
    const vez = `${x.num}:${s.det}:${s.plazo}`;
    if (s.det === "change_req") await alCliente(s, "cat_cambio_no", { motivo: { es: "no contestó a tiempo", en: "no reply in time" } }, `cat_cambio_no:${vez}`);
    else await alNegocio(s, "biz_cat_cambio_no", {}, `biz_cat_cambio_no:${vez}`);
  });
  // C6 · El aviso de antes, y el cobro cuando toca. Sin aviso no hay cobro.
  await tanda(`o.status = 'confirmed' and e.resto = 'por_cobrar' and e.resto_avisado_at is null and e.plazo_at <= now() + make_interval(hours => cfg_int('catering_resto_aviso_h')) and o.scheduled_at > now()`, async (x) => {
    const s = await leerSuelta(x.num);
    if (!s?.plazo) return;
    const dia = new Date(Math.max(new Date(s.plazo).getTime(), Date.now() + cfg.catering_resto_aviso_h * 3_600_000)).toISOString(), hasta = cuando(s.plazo, s.tz);
    const gratis: Bi = s.aTiempo ? { es: ` Puedes cambiar o cancelar gratis hasta el ${hasta.es}.`, en: ` You can change or cancel for free until ${hasta.en}.` } : { es: "", en: "" };
    if (await alCliente(s, "cat_resto_aviso", { monto: usd(s.total - s.pagado), cuando: cuando(dia, s.tz), gratis }, `cat_resto_aviso:${s.num}:${s.total}:${s.plazo}`)) await qAcceso(SIS, `update catering_eventos e set resto_avisado_at = now() from operations o where o.id = e.operation_id and e.operation_id = $1::bigint and e.resto = 'por_cobrar' and e.resto_avisado_at is null and o.total_cents = $2`, [x.id, s.total]);
  });
  // Un «no» del banco que quedó sin aplicar (el proceso se cortó) va antes que otro intento. Se pide como el sistema: sin decir quién pide, la base no enseña el evento y nadie lo aplicaría.
  // Por tandas: uno que todavía no se puede cerrar (el depósito sin confirmar) no tapa a los demás.
  await U.porTandas(B, 50, async (vistos) => (await qAcceso<{ id: string; num: string }>(SIS, `select i.id::text, i.detail->>'numero' as num from offsession_charges i join catering_eventos e on e.operation_id = i.operation_id where i.kind = 'catering' and ${NO_SIN_APLICAR}
      and ($1::text is null or i.detail->>'numero' = $1) and not (i.id = any($2::bigint[])) order by i.id limit 50`, [numero, vistos])).rows, (x) => x.num, (x) => aplicarNo(x.num, x.id), { clave: (x) => x.id });
  const cobrar = async (num: string, quien: "primera" | "segunda") => { const e = await empezar(num, quien); if (e && "a" in e) await terminar(e.a); };
  await tanda(`o.status = 'confirmed' and o.scheduled_at > now() and e.resto = 'por_cobrar' and e.plazo_at <= now() and e.resto_avisado_at <= now() - make_interval(hours => cfg_int('catering_resto_aviso_h'))`, (x) => cobrar(x.num, "primera"));
  await tanda(`o.status = 'confirmed' and o.scheduled_at > now() and e.resto = 'fallo' and e.resto_hasta <= now()`, (x) => cobrar(x.num, "segunda"));
  // Llegó la hora y lo que faltaba no se cobró: se cancela. Nunca termina «hecho» con algo por cobrar.
  await tanda(`o.status = 'confirmed' and o.scheduled_at <= now() and e.resto in ('por_cobrar', 'fallo')`, (x) => cerrarCatering(x.num, { por: "sin_pagar" }));
  // Mañana es el evento (una vez), y lo que ya pasó.
  await tanda(`o.status = 'confirmed' and e.resto = 'pagado' and o.scheduled_at > now() and o.scheduled_at < now() + interval '24 hours' and not o.details ? 'recordado'`, async (x) => {
    if (!(await qAcceso(SIS, `update operations set details = details || '{"recordado":true}'::jsonb where id = $1::bigint and not details ? 'recordado'`, [x.id])).rowCount) return;
    const s = await leerSuelta(x.num);
    if (s) { await alCliente(s, "cat_manana"); await alNegocio(s, "biz_cat_manana"); }
  });
  // C19 · Dos días antes, si el negocio no ha dicho quién va a la casa.
  await tanda(`o.status = 'confirmed' and e.clase in ('chef', 'barra') and not exists (select 1 from business_members m where m.id = e.va_member_id and m.status = 'active' and m.removed_at is null) and o.scheduled_at > now() and o.scheduled_at < now() + interval '48 hours' and not o.details ? 'quien_pedido'`, async (x) => {
    const s = await leerSuelta(x.num);
    if (s && (await alNegocio(s, "biz_cat_quien"))) await qAcceso(SIS, `update operations set details = details || '{"quien_pedido":true}'::jsonb where id = $1::bigint`, [x.id]);
  });
  const FIN = `o.scheduled_at + make_interval(mins => o.duration_min) + interval '12 hours' < now()`;
  await tanda(`o.status = 'confirmed' and e.resto in ('sin', 'pagado') and ${FIN} and not exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')`, async (x) => {
    const s = await txAcceso(SIS, async (c) => {
      if (!(await c.query(`update operations o set status = 'done', status_detail = null, done_at = now(), updated_at = now() where o.id = $1::bigint and o.status = 'confirmed' and ${FIN}`, [x.id])).rowCount) return null;
      await ev(c, x.id, "done", "system", null, { es: "Pasó el evento", en: "The event is over" });
      return leer(c, { sistema: "catering" }, x.num);
    });
    if (s) await alCliente(s, "cat_listo");
  });
  // Lo que se canceló por otro lado (el negocio dejó de dar servicio, la cuenta se borró): no queda nada por cobrar.
  await qAcceso(SIS, `update catering_eventos e set resto = 'cerrado' from operations o where o.id = e.operation_id and e.resto in ('por_cobrar', 'fallo') and o.status in ('cancelled', 'declined', 'expired') and ($1::text is null or o.number = $1)`, [numero]);
  B.fin();
}
