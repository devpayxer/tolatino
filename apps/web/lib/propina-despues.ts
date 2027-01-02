import "server-only";
import type { PoolClient } from "pg";
import { soloCobros } from "./aviso-dinero";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { YA_NO_SE_COBRA } from "./cobro-freno";
import { alertarNoSeCobra, CAPTURA_TERMINAL, devolverPago, tarjetaDe, tarjetaRechazada, vendedorDeOperacion, type Retenida } from "./cobros";
import { cfgSql } from "./config";
import { db } from "./db";
import { usd } from "./dinero-comun";
import { alertarOtroMontoPago } from "./dinero-alertas";
import { guardia } from "./guardia-retencion";
import { montoVisto } from "./monto-visto";
import { pasarela, type Verificar } from "./pagos/pasarela";
import { cerrarLlave, llaveCambiada } from "./llave-servidor";
import { horaPared } from "./encargos-comun";
import { PROPINA_DESPUES, propinaDespues, SUMAS_DESPUES, type PropinaIn } from "./propina-comun";
import { noEstaGuardada, tarjetaParaCobrar } from "./tarjeta-viva";
import { fechaEn } from "./zona";

/* C-7a (docs/diseno/plan/comida-parte-4.md, P2 a P5; 1501) · Propina después: una por pedido, ya entregado o recogido y pagado en la app. Es otro cobro del mismo pedido (payments.kind 'tip'),
   sin comisión: entero al negocio, y si lo llevó un repartidor, marcada como suya (Ganancias la suma). Se retiene y se cobra enseguida; si el proceso muere en medio, el barrido la termina con la
   misma llave, así que nunca se cobra dos veces. Si después se devuelve el pedido entero, vuelve también. */
type Bi = { es: string; en: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, PM = /^pm_[A-Za-z0-9_]{3,200}$/;
type No = { ok: false; msg: Bi; tarjeta?: true; verificar?: Verificar };
const no = (es: string, en: string, x: Partial<No> = {}): No => ({ ok: false, msg: { es, en }, ...x });
const NO_BANCO = no("Tu banco no dejó cobrar la propina. No se cobró nada: prueba con otra tarjeta.", "Your bank declined the tip. Nothing was charged: try another card.", { tarjeta: true });
const NO_TOCA = no("En este pedido ya no se puede dejar propina.", "You can no longer leave a tip on this order.");

type Fila = { id: string; negocio: string; nombre: string; city: string; puede: boolean; hasta: string | null; recien: boolean; monto: number | null; estado: string | null; marca: string | null; l4: string | null; reparto: string | null };
const FILA = `select o.id::text, o.business_id as negocio, b.name as nombre, o.city_id as city, t.monto, t.estado, t.marca, t.l4, split_part(d.display_name, ' ', 1) as reparto, coalesce(o.done_at > now() - interval '12 hours', false) as recien,
       to_char((o.done_at + make_interval(days => ${cfgSql("propina_despues_dias")}::int)) at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as hasta,
       (o.status = 'done' and o.pay_mode = 'app' and clock_timestamp() <= o.done_at + make_interval(days => ${cfgSql("propina_despues_dias")}::int) and flag_en_ciudad('comida.propina_despues', o.city_id) and not operacion_de_banco_anterior(o.business_id, o.id)
         and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded') and not cobro_en_disputa(p.id))
         and not exists (select 1 from drive_deliveries x where x.operation_id = o.id and x.accepted_at is not null)) as puede
  from operations o join businesses b on b.id = o.business_id left join delivery_drivers d on d.id = o.driver_id join cities c on c.id = o.city_id
  left join lateral (select p.amount_cents as monto, p.status as estado, p.card_brand as marca, p.card_last4 as l4 from payments p where p.operation_id = o.id and p.kind = 'tip' and p.status not in ('released', 'failed') limit 1) t on true
 where o.user_id = $1::uuid and o.number = $2 and o.kind = 'order'`;

/* Para la pantalla del pedido: si se puede dejar, los montos que se ofrecen, hasta cuándo (en la hora de su ciudad), si acaba de recibirlo, para quién es, y lo que ya dejó, con qué tarjeta. null = ese pedido no es suyo. */
export type PropinaVista = { puede: boolean; hasta: Bi | null; recien: boolean; negocio: string; repartidor: string | null; opciones: { k: string; centavos: number }[]; dejada: number | null; tarjeta: string | null; devuelta: boolean };
const MARCA: Record<string, string> = { visa: "Visa", mc: "Mastercard", mastercard: "Mastercard", amex: "Amex", disc: "Discover", discover: "Discover" };
/* «lunes 4, 1:14 PM», ya en la hora del negocio. */
const plazo = (x: string): Bi => { const [dia, h] = x.split(" ") as [string, string], t = (es: boolean) => `${fechaEn(dia, es, null, { weekday: "long" })} ${Number(dia.slice(8))}, ${horaPared(h)}`; return { es: t(true), en: t(false) }; };
export async function propinaDespuesDe(userId: string, numero: string): Promise<PropinaVista | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  const f = (await qAcceso<Fila>({ usuario: userId }, FILA, [userId, numero])).rows[0];
  if (!f) return null;
  const cobra = f.puede && f.monto == null && (await tarjetaDe(f.negocio)).on;
  return { puede: cobra, hasta: f.hasta ? plazo(f.hasta) : null, recien: f.recien, negocio: f.nombre, repartidor: f.reparto || null, dejada: f.monto, tarjeta: f.marca && f.l4 ? `${MARCA[f.marca] ?? f.marca} ·· ${f.l4}` : null, devuelta: f.estado === "refunded",
    opciones: SUMAS_DESPUES.map((n) => ({ k: `s${n}`, centavos: n })) };
}

/* `visto` = los centavos que enseñó la pantalla: solo se comparan. `clave` = la del toque: repetirla no retiene otra vez. */
export async function dejarPropina(userId: string, x: { numero: string; propina: PropinaIn; pm: string; clave: string; visto: number }): Promise<{ ok: true; centavos: number } | No> {
  if (!/^\d{1,12}$/.test(String(x?.numero ?? "")) || !UUID.test(String(x?.clave ?? ""))) return NO_TOCA;
  if (!PM.test(String(x.pm ?? ""))) return no("Elige con qué tarjeta la dejas.", "Choose the card for the tip.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, x.pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  const c = await db().connect(), dinero = guardia(c);
  let pago = "", centavos = 0;
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId });
    const sale = async (r: No | { ok: true; centavos: number }) => { await dinero.deshacer(); return r; };
    await c.query(`select pg_advisory_xact_lock(hashtextextended('propina:' || $1::text, 0))`, [x.numero]);
    const f = (await c.query<Fila>(FILA, [userId, x.numero])).rows[0];
    if (!f) return await sale(NO_TOCA);
    if (f.estado === "refunded") return await sale(NO_TOCA);
    if (f.monto != null) return await sale(f.monto === x.visto ? { ok: true, centavos: f.monto } : no(`Ya dejaste ${usd(f.monto)} de propina en este pedido.`, `You already left a ${usd(f.monto)} tip on this order.`));
    const cambia = await llaveCambiada(c, userId, x.clave, "propina_despues", `${x.numero}-${x.visto}`); // la da el servidor, una por pedido y monto
    if (cambia) return await sale({ ok: false, msg: cambia });
    if (!f.puede) return await sale(NO_TOCA);
    const e = propinaDespues(x.propina);
    if (!e.ok) return await sale({ ok: false, msg: e.msg });
    centavos = e.v;
    if (centavos < PROPINA_DESPUES.min || centavos > PROPINA_DESPUES.max) return await sale(no(`La propina va de ${usd(PROPINA_DESPUES.min)} a ${usd(PROPINA_DESPUES.max)}.`, `Tips go from ${usd(PROPINA_DESPUES.min)} to ${usd(PROPINA_DESPUES.max)}.`));
    const vio = montoVisto({ total: x.visto }, { total: centavos }, { total: { es: "la propina es", en: "the tip is" } });
    if (!vio.vale) return await sale(no(vio.msg.es, vio.msg.en));
    const T = await tarjetaDe(f.negocio);
    if (!T.on || !T.cuenta) return await sale(no("Este negocio no está cobrando con tarjeta ahora.", "This business is not taking cards right now."));
    const obo = await vendedorDeOperacion(c, f.id);
    const cliente = await pasarela.cliente(userId, x.pm).catch(() => null);
    const r = await pasarela.retener({ centavos, comision: 0, destino: T.cuenta, pm: x.pm, cliente, idem: `prop-${x.clave}-${x.pm.slice(-24)}`, meta: { order: x.numero, business_id: f.negocio, tipo: "propina" }, ...(obo ? { aNombreDe: obo } : {}), usuario: { id: userId, negocio: f.negocio } });
    if (!r.ok) {
      const s = await sale("definitivo" in r && r.definitivo && !noEstaGuardada(r.codigo) ? NO_BANCO : { ok: false, msg: r.mensaje, ...(noEstaGuardada(r.codigo) ? {} : { tarjeta: true as const }) });
      if ("definitivo" in r && r.definitivo) await tarjetaRechazada(userId, x.pm);
      return s;
    }
    const retenido: Retenida = { pi: r.pi, que: { es: "Una propina que no se guardó", en: "A tip that was not saved" }, monto: centavos, persona: userId, negocio: f.negocio, ciudad: f.city, llave: `prop-${x.clave}-${x.pm.slice(-24)}` };
    if (r.estado === "accion") {
      const v = (await import("./pagos/verificacion")).pideVerificar(r);
      if (v) { await c.query("rollback"); return no("Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet.", { tarjeta: true, ...v }); }
      await dinero.tomar(retenido);
      return await sale(no("Tu banco pide una verificación extra. Prueba con otra tarjeta.", "Your bank asks for an extra verification. Try another card.", { tarjeta: true }));
    }
    await dinero.tomar(retenido);
    pago = (await c.query<{ id: string }>(
      `insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method, stripe_on_behalf_of)
       values ($1::bigint, $2::uuid, $3, $4, 'tip', 1 + (select count(*) from payments z where z.operation_id = $1::bigint and z.kind = 'tip'), 'card', $5, $6, $6, 0, 'held', $7, $8, now(), $9, $10, $11) returning id::text`,
      [f.id, userId, f.negocio, f.city, r.pi, centavos, r.marca, r.ultimos4, r.pi.startsWith("pi_sim_"), x.pm, r.aNombreDe ?? null])).rows[0]!.id;
    await cerrarLlave(c, userId, x.clave, "propina_despues", `${x.numero}-${x.visto}`, { ref: `payments:${pago}`, monto: centavos });
    await dinero.guardar();
  } catch (e) {
    await dinero.fallo();
    const h = (e as { hint?: string } | null)?.hint ?? "";
    if (h.startsWith("propina_") || h === "drive_propina") return NO_TOCA;
    throw e;
  } finally { c.release(); }
  const q = await cobrarPropina(pago);
  return q === "no" ? NO_BANCO : { ok: true, centavos };
}

/* Cobra una propina retenida. «espera»: la pasarela no contestó; la termina el barrido. «no»: ese intento ya no se deja cobrar y queda libre para otro. */
export async function cobrarPropina(pago: string): Promise<"cobrada" | "espera" | "no"> {
  const p = (await qAcceso<{ pi: string; n: number; op: string; num: string; uid: string; negocio: string; nombre: string; cliente: string | null; drv: string | null; rep: string | null }>({ sistema: "cobros" },
    `select p.stripe_payment_intent as pi, p.amount_cents as n, o.id::text as op, o.number as num, o.user_id::text as uid, o.business_id as negocio, b.name as nombre, nullif(btrim(u.first_name), '') as cliente, d.user_id::text as drv, d.display_name as rep
       from payments p join operations o on o.id = p.operation_id join businesses b on b.id = o.business_id join users u on u.id = o.user_id left join delivery_drivers d on d.id = o.driver_id where p.id = $1::bigint and p.kind = 'tip' and p.status = 'held'`, [pago])).rows[0];
  if (!p) return "cobrada";
  const r = await pasarela.cobrar(p.pi, p.n, 0);
  const { avisar, avisarNegocio } = await import("./avisos");
  if (!r.ok) {
    const fin = CAPTURA_TERMINAL.has(r.codigo ?? "");
    const u = await qAcceso({ sistema: "cobros" }, `update payments set failure_code = $2, status = case when $3::boolean then 'failed' else status end, updated_at = now() where id = $1::bigint and status = 'held'`, [pago, r.codigo ?? "error", fin]);
    if (CAPTURA_TERMINAL.has(r.codigo ?? "")) await alertarNoSeCobra(p.op, pago, p.n, r.codigo ?? "error");
    if (fin && u.rowCount) await avisar(p.uid, "propina_no", { negocio: p.nombre, monto: usd(p.n) }, { href: `/pedido/${p.num}`, ref: ["order", p.num], unaVez: `propina_no:${pago}` }).catch(() => undefined);
    return fin ? "no" : "espera";
  }
  const hecha = await txAcceso({ sistema: "cobros" }, async (c: PoolClient) => {
    const u = await c.query(`update payments set status = 'captured', amount_cents = $2, captured_at = now(), failure_code = null, updated_at = now() where id = $1::bigint and status = 'held'`, [pago, r.cobrado ?? p.n]);
    if (u.rowCount) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'tip_added', 'system', $2::jsonb)`, [p.op, JSON.stringify({ es: `Dejó ${usd(p.n)} de propina`, en: `Left a ${usd(p.n)} tip` })]);
    return !!u.rowCount;
  });
  if (!hecha) return "cobrada";
  await alertarOtroMontoPago(pago, p.n, r.cobrado);
  await avisarNegocio(p.negocio, "biz_propina", { cliente: p.cliente ?? { es: "Cliente", en: "Customer" }, num: p.num, monto: soloCobros(usd(p.n), { es: "una propina", en: "a tip" }), rep: p.rep ? { es: ` Es de ${p.rep}, que lo llevó.`, en: ` It belongs to ${p.rep}, who delivered it.` } : "" }, { href: `/panel/${p.negocio}/hoy?det=ped:${p.num}`, ref: ["order", p.num], unaVez: `propina:${pago}` }).catch(() => undefined);
  await (await import("./correo/recibos")).reciboPedido(p.op, pago).catch(() => undefined); // el recibo otra vez, ahora con la propina (uno por propina)
  if (p.drv) await avisar(p.drv, "drv_propina", { monto: usd(p.n), num: p.num, negocio: p.nombre }, { href: "/repartidor", ref: ["order", p.num], unaVez: `propina_rep:${pago}` }).catch(() => undefined);
  return "cobrada";
}

/* El barrido: cobra las que quedaron retenidas y devuelve la de un pedido devuelto entero (P5), con la misma llave siempre. */
export async function barrerPropinas(): Promise<number> {
  const L = (await qAcceso<{ id: string }>({ sistema: "cobros" }, `select p.id::text from payments p where p.kind = 'tip' and p.status = 'held' and p.held_at < now() - interval '1 minute' and not (p.status = 'held' and ${YA_NO_SE_COBRA}) order by p.held_at limit 50`)).rows;
  for (const x of L) await cobrarPropina(x.id).catch((e) => console.error(`[propina] cobro ${x.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  const D = (await qAcceso<{ id: string; n: number }>({ sistema: "cobros" },
    `select p.id::text, cobro_queda(p.id) as n from payments p where p.kind = 'tip' and p.status in ('captured', 'partially_refunded') and cobro_queda(p.id) > 0 and not cobro_en_disputa(p.id)
        and exists (select 1 from payments f where f.operation_id = p.operation_id and f.kind = 'full' and f.status = 'refunded')
        and not exists (select 1 from refunds r where r.payment_id = p.id and r.idem_key = 'prd-' || p.id::text) order by p.id limit 50`)).rows;
  for (const x of D) await devolverPago({ paymentId: x.id, centavos: x.n, por: "policy", actorId: null, motivo: "Se devolvió el pedido entero", idem: `prd-${x.id}` }).catch((e) => console.error(`[propina] devolver ${x.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return L.length + D.length;
}

/* Lo que le dejaron después al repartidor fijo de un negocio en los últimos 9 días, por negocio y día de su ciudad, ya sin lo devuelto. Los cobros no los lee quien reparte: aquí solo sale la suma de los suyos. */
export async function propinasDelRepartidor(userId: string): Promise<{ id: string; dia: string; propinas: number }[]> {
  if (!UUID.test(userId)) return [];
  return (await qAcceso<{ id: string; dia: string; propinas: number }>({ sistema: "cobros" },
    `select d.business_id as id, to_char(p.captured_at at time zone c.timezone, 'YYYY-MM-DD') as dia, sum(p.amount_cents - p.refunded_cents)::int as propinas
       from payments p join operations o on o.id = p.operation_id join delivery_drivers d on d.id = o.driver_id join cities c on c.id = o.city_id
      where d.user_id = $1::uuid and d.kind = 'fixed' and p.kind = 'tip' and p.status in ('captured', 'partially_refunded') and p.captured_at >= now() - interval '9 days' group by 1, 2`, [userId])).rows;
}
