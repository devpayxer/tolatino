import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { qAcceso, ponerAcceso, type Acceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { dineroPlanSoltado, MOTIVOS_SOLTAR_EQ, SIN_UNIDAD, UNIDAD_DUDOSA, type PlanSoltado } from "./apartado-soltar-comun";
import { db, tx, type AlGuardar } from "./db";
import { dineroAlCancelarVarios, type DevCancelar } from "./devolucion-cancelar";
import { dicho, saldar, seDebe } from "./devolucion-sola";
import { usd } from "./dinero-comun";
import { soltarCuotas } from "./layaway";
import { leerMotivoCxEq, leerMotivoSoltar, motivoCxNegTexto } from "./pedido-cancelar-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* TIE-0 · S4 (plan docs/diseno/plan/tiendas-completa.md) · Soltar un apartado YA confirmado: se dañó, se vendió o no aparece. Lo hace la tienda (con motivo) o el
   equipo de To'Latino. Como Shopify (motivo + si vuelve al inventario) y Target (se suelta lo retenido y se avisa).
   - Qué se suelta: confirmado y sin salir. Un encargo con fecha tiene su «Cancelar y devolver» (P-2); un envío que ya salió, «No se pudo entregar» (A-1).
   - El dinero es siempre del cliente: lo retenido se suelta entero; lo cobrado vuelve entero; de un plan vuelve TODO lo abonado, sin el cargo de cancelación (la
     culpa no es suya): lo de la app a la tarjeta, lo pagado en la tienda lo devuelve la tienda.
   - Quién: sin dinero en la app, quien tiene «Hoy y pedidos»; con dinero, además «Cobros» (o el dueño, o todo el panel). El equipo: tx:aprobar, su ciudad y
     nunca lo suyo. Se mira con los candados puestos.
   - Candados en el orden de la entrega: cobros, plan, apartado. Contra «Lo recogió», «Enviado», el vencimiento y «Cancelar» del cliente gana uno solo.
   - Si el proceso cae después de guardar, lo que se debe ya está escrito (seDebe): lo termina barrerDeudas. Una sola vez.
   Guardián apartadoSoltado (guardianes/fragmentos/apartado-soltado.mjs). */
type Bi = { es: string; en: string };
export type ResSoltar = { ok: true; dinero: Bi; vuelven: number; quedan: number } | { ok: false; msg: Bi };
type Quien = { k: "negocio"; id: string; negocio: string; cobros: boolean } | { k: "equipo"; id: string; ciudades: string[] };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const NUM = /^A-\d{1,10}$/;
const acceso = (q: Quien): Acceso => (q.k === "negocio" ? { negocio: q.negocio } : { equipo: q.id });
const NO_EXISTE = no("Ese apartado no existe.", "That hold does not exist.");

export async function soltarApartadoNegocio(x: { negocio: string; userId: string; cobros: boolean; numero: string; motivo: unknown; texto?: unknown; faltan?: unknown }, alGuardar?: AlGuardar): Promise<ResSoltar> {
  const mo = leerMotivoSoltar(x.motivo, x.texto);
  if (!mo.ok) return mo;
  return soltar({ k: "negocio", id: x.userId, negocio: x.negocio, cobros: x.cobros === true }, String(x.numero ?? ""), mo, Array.isArray(x.faltan) ? x.faltan.slice(0, 50).map(String) : [], alGuardar);
}
export async function soltarApartadoEquipo(s: Staff, x: { numero: string; motivo: unknown; texto?: unknown }): Promise<ResSoltar> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela apartados (es el permiso de dinero).", "Your role does not cancel holds (it's the money permission).");
  const mo = leerMotivoCxEq(x.motivo, x.texto);
  if (!mo.ok) return mo;
  if (!MOTIVOS_SOLTAR_EQ.includes(mo.m)) return no("Ese motivo no es para un apartado.", "That reason is not for a hold.");
  const V = await import("./sistema/vidrio"); // S-99 · lo reservado se abre antes con motivo
  if (await V.operacionCerrada(s.id, String(x.numero ?? ""))) return { ok: false, msg: V.OPERACION_CERRADA };
  return soltar({ k: "equipo", id: s.id, ciudades: s.ciudadesRol }, String(x.numero ?? ""), mo, []);
}

type Op = { id: string; uid: string; biz: string; bname: string; ciudad: string; plan: boolean; sms: boolean };
async function soltar(q: Quien, numero: string, mo: { m: string; t: string | null }, faltan: string[], alGuardar?: AlGuardar): Promise<ResSoltar> {
  if (!NUM.test(numero)) return NO_EXISTE;
  const o = (await db().query<Op>(
    `select o.id::text, o.user_id::text as uid, o.business_id as biz, b.name as bname, o.city_id as ciudad, coalesce((o.details->>'sms')::boolean, true) as sms, exists (select 1 from layaway_plans lp where lp.operation_id = o.id) as plan
       from operations o join businesses b on b.id = o.business_id where o.number = $1 and o.kind = 'hold' and ($2::text is null or o.business_id = $2) and (cardinality($3::text[]) = 0 or o.city_id = any($3::text[]))`,
    [numero, q.k === "negocio" ? q.negocio : null, q.k === "equipo" ? q.ciudades : []])).rows[0];
  if (!o) return NO_EXISTE;
  if (q.k === "equipo") {
    if (await esSuPersona(db(), q.id, o.uid)) return no("Ese apartado es tuyo: lo suelta otra persona del equipo.", "That hold is yours: another team member cancels it.");
    if (await esSuNegocio(db(), q.id, o.biz)) return no("Ese apartado es de un negocio tuyo: lo suelta otra persona del equipo.", "That hold belongs to a business of yours: another team member cancels it.");
  }
  const m = motivoCxNegTexto(mo.m, mo.t), nota = `${q.k === "negocio" ? "La tienda" : "El equipo de To'Latino"} soltó el apartado ${numero}: ${m.es}`.slice(0, 200), llave = `pcx-${o.id}`;

  const guardar = () => tx(async (c): Promise<{ ok: true; vuelven: number; quedan: number } | { ok: false; msg: Bi }> => {
    if (q.k === "negocio") await ponerAcceso(c, { negocio: q.negocio });
    else await ponerAcceso(c, { equipo: q.id });
    await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [o.id]);
    await c.query(`select 1 from layaway_plans where operation_id = $1::bigint for update`, [o.id]);
    const z = (await c.query<{ st: string; etapa: string | null; app: boolean; enc: boolean; paga: boolean }>(
      `select o.status as st, o.stage as etapa, o.pay_mode = 'app' as app, exists (select 1 from operation_encargos e where e.operation_id = o.id) as enc,
              exists (select 1 from payments p where p.operation_id = o.id and (p.kind = 'balance' and p.status = 'held' and p.held_at > now() - interval '10 minutes'
                or p.kind = 'deposit' and p.status = 'held' and o.confirmed_at > now() - interval '2 minutes')) as paga
         from operations o where o.id = $1::bigint for update of o`, [o.id])).rows[0];
    if (!z) return NO_EXISTE;
    if (z.enc) return no("Esto es un encargo con fecha: se cancela desde su propio detalle.", "This is a special order: it is cancelled from its own page.");
    if (z.st !== "confirmed") return no("Este apartado ya no está guardado. Actualiza la pantalla.", "This hold is no longer being kept. Refresh the screen.");
    if (z.etapa === "on_the_way") return no("Ya salió: si no llegó, usa «No se pudo entregar».", "It already shipped: if it did not arrive, use “Could not deliver”.");
    if (q.k === "negocio" && (z.app || o.plan) && !q.cobros) return no("Soltarlo mueve dinero: lo hace el dueño o quien tiene «Cobros».", "Releasing it moves money: the owner or someone with “Payouts” does it.");
    if (z.paga) return no("Se está cobrando un pago del plan ahora mismo. Espera unos minutos y vuelve a intentarlo.", "A plan payment is being charged right now. Wait a few minutes and try again.");
    const L = (await c.query<{ id: string }>(`select id::text from operation_lines where operation_id = $1::bigint and status = 'ok' order by operation_lines.id`, [o.id])).rows.map((l) => l.id);
    // Lo que ya no está no vuelve a las existencias. Con un solo artículo es ese; con varios lo dice la tienda.
    const sin = mo.m === UNIDAD_DUDOSA || (SIN_UNIDAD.includes(mo.m) && L.length === 1) ? L : SIN_UNIDAD.includes(mo.m) ? [...new Set(faltan)] : [];
    if (SIN_UNIDAD.includes(mo.m) && (!sin.length || sin.some((l) => !L.includes(l)))) return no("Elige qué artículo ya no tienes.", "Pick which item you no longer have.");
    // Todo lo que pagó o tiene retenido vuelve, sin cargo: queda escrito aquí mismo (lib/devolucion-sola.ts).
    await seDebe(c, { opId: o.id, idem: llave, motivo: { es: nota, en: `${q.k === "negocio" ? "The store" : "The To'Latino team"} released hold ${numero}: ${m.en}`.slice(0, 200) }, por: q.k === "negocio" ? "business" : "policy", actorId: q.id });
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3, status_detail = 'soltado',
                     details = details || jsonb_build_object($4::text, jsonb_build_object('m', $3::text, 't', $5::text), 'sinUnidad', $6::jsonb), updated_at = now() where id = $1::bigint and status = 'confirmed'`,
      [o.id, q.k === "negocio" ? "business" : "admin", mo.m, q.k === "negocio" ? "cxNeg" : "cxEq", mo.t, JSON.stringify(sin)]);
    // Un plan soltado no deja cargo: vuelve todo lo abonado (reembolsarPlan devuelve lo cobrado menos fee_kept_cents).
    await c.query(`update layaway_plans set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, fee_kept_cents = 0, updated_at = now() where operation_id = $1::bigint and status in ('pending', 'active', 'late', 'paid')`, [o.id, q.k === "negocio" ? "business" : "admin"]);
    await volver(c, o.id, sin);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'cancelled', $2, $3::uuid, $4::jsonb)`,
      [o.id, q.k === "negocio" ? "business" : "admin", q.id, JSON.stringify(q.k === "negocio" ? { es: `La tienda lo soltó: ${m.es}`, en: `Released by the store: ${m.en}` } : { es: `Lo soltó el equipo de To'Latino: ${m.es}`, en: `Released by the To'Latino team: ${m.en}` })]);
    if (q.k === "equipo") await auditar(c, { actor: q.id, action: "apartado.soltar_equipo", targetKind: "operation", targetId: o.id, city: o.ciudad, before: { apartado: numero, estado: "confirmado" }, after: { apartado: numero, estado: "cancelado", motivo: mo.m, texto: mo.t }, reason: m.es });
    await alGuardar?.(c);
    return { ok: true, vuelven: L.length - sin.length, quedan: sin.length };
  });
  // Dos que se bloquean entre sí (el cliente cancela a la vez): la base tumba a uno; se intenta otra vez y se ve cómo quedó.
  const r = await guardar().catch((e) => { if ((e as { code?: string })?.code !== "40P01") throw e; return guardar(); });
  if (!r.ok) return r;
  // Ya está soltado y guardado. Si el dinero falla aquí, lo termina el barrido (barrerDeudas), y el aviso sale igual con lo que diga la base.
  if (o.plan) await soltarCuotas(o.id).catch((e) => console.error(`[soltar] ${numero}: la cuota retenida la suelta el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  const D = await saldar(llave).catch((e) => { console.error(`[soltar] ${numero}: el dinero lo termina el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return pendiente(q, o); }), cli = await dineroSoltado(o, D, "cliente"), tie = await dineroSoltado(o, D, "tienda");
  // El texto libre de «otro» no sale por SMS ni push: lo ve en su apartado. Dicho a las dos partes, el barrido no lo repite.
  if (await avisar(q, o, numero, motivoCxNegTexto(mo.m, null), cli, tie)) await dicho(llave);
  return { ...r, dinero: tie };
}
/* Lo que sí sigue en la tienda vuelve a las existencias (las líneas que no están en «sin»). */
async function volver(c: PoolClient, op: string, sin: string[]) {
  await c.query(`update items i set stock_left = i.stock_left + l.qty, updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.item_id = i.id and l.status = 'ok' and l.variant_id is null and i.stock_mode = 'qty' and not (l.id = any($2::bigint[]))`, [op, sin]);
  await c.query(`update item_variants v set stock_left = least(9999, v.stock_left + l.qty), updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.variant_id = v.id and l.status = 'ok' and not (l.id = any($2::bigint[]))`, [op, sin]);
}
/* Lo que falta por mover, dicho como está en la base (el barrido lo termina). El plan lo lee planSoltado. */
async function pendiente(q: Quien, o: Op): Promise<DevCancelar[]> {
  if (o.plan) return [];
  return (await qAcceso<{ st: string; ret: number; falta: number }>(acceso(q), `select status as st, coalesce(held_cents, amount_cents) as ret, amount_cents - refunded_cents as falta from payments where operation_id = $1::bigint and kind = 'full' and status in ('held', 'captured', 'partially_refunded') order by payments.id`, [o.id])).rows
    .map((p) => (p.st === "held" ? { e: "retenida" as const, monto: p.ret } : { e: "en_camino" as const, monto: p.falta }));
}
async function dineroSoltado(o: Op, D: DevCancelar[], para: "cliente" | "tienda"): Promise<Bi> {
  if (o.plan) return dineroPlanSoltado(await planSoltado(o.id), para, usd);
  const t = dineroAlCancelarVarios(D, para === "cliente" ? "cliente" : "negocio");
  return t.es.trim() ? { es: t.es.trim(), en: t.en.trim() } : { es: "No se le había cobrado nada.", en: "They had not been charged anything." };
}
/* Lo que de verdad pasó con el dinero de un plan soltado, leído de sus cobros. También lo dice la página del cliente (lib/cierre-cliente.ts). */
export async function planSoltado(op: string): Promise<PlanSoltado> {
  return (await qAcceso<PlanSoltado>({ sistema: "apartado-soltar" },
    `with p as (select p.*, exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review')) as dis,
                     exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('lost', 'accepted')) as perd from payments p where p.operation_id = $1::bigint and p.kind in ('deposit', 'balance'))
     select coalesce(sum(refunded_cents), 0)::int as devuelto,
            coalesce(sum(amount_cents - refunded_cents) filter (where status in ('captured', 'partially_refunded') and not dis and not perd), 0)::int as camino,
            coalesce(sum(amount_cents - refunded_cents) filter (where status in ('captured', 'partially_refunded') and dis), 0)::int as disputa,
            coalesce(sum(amount_cents - refunded_cents) filter (where status in ('captured', 'partially_refunded') and perd and not dis), 0)::int as banco,
            coalesce(sum(coalesce(held_cents, amount_cents)) filter (where status = 'held'), 0)::int as retenido,
            (select coalesce(sum(l.amount_cents), 0)::int from layaway_payments l join layaway_plans lp on lp.id = l.plan_id where lp.operation_id = $1::bigint and l.status = 'waived') as tienda from p`, [op])).rows[0]!;
}
/* true: las dos partes quedaron avisadas (a la tienda solo se le avisa si lo soltó el equipo: si fue ella, ya lo vio en su pantalla). */
async function avisar(q: Quien, o: Op, numero: string, motivo: Bi, cli: Bi, tie: Bi): Promise<boolean> {
  const A = await import("./avisos"), ref: [string, string] = ["apartado", numero], tpl = q.k === "equipo" ? "cx_equipo" : "merc_cx_neg", esp = (t: Bi): Bi => ({ es: ` ${t.es}`, en: ` ${t.en}` });
  const uno = await A.avisar(o.uid, tpl, { negocio: o.bname, num: numero, motivo, dinero: esp(cli) }, { href: `/apartado/${numero}`, ref, sinSms: !o.sms, unaVez: `${tpl}:${o.id}` }).catch(() => false);
  const otro = q.k !== "equipo" || await A.avisarNegocio(o.biz, "biz_cx_equipo", { num: numero, motivo, dinero: soloCobros(esp(tie)) }, { href: `/panel/${o.biz}/hoy?det=apt:${numero}`, ref, unaVez: `biz_cx_equipo:${o.id}` }).catch(() => false);
  return uno !== false && otro !== false;
}
/* Cada minuto, justo antes de barrerDeudas (lib/barrido.ts): el apartado soltado cuyo aviso no llegó a quedar (el proceso cayó, o falló el envío). Manda el MISMO aviso, con su
   motivo y lo pagado en la tienda; cada uno lleva su llave (unaVez), así que quien ya lo tiene no lo recibe otra vez. */
export async function barrerSoltados(numero: string | null = null): Promise<void> {
  const L = (await db().query<Op & { numero: string; idem: string; por: string; m: string }>(
    `select o.id::text, o.number as numero, o.user_id::text as uid, o.business_id as biz, b.name as bname, o.city_id as ciudad, coalesce((o.details->>'sms')::boolean, true) as sms, exists (select 1 from layaway_plans lp where lp.operation_id = o.id) as plan,
            d.idem_key as idem, o.cancelled_by as por, o.cancel_reason as m
       from refund_dues d join operations o on o.id = d.operation_id join businesses b on b.id = o.business_id
      where d.told_at is null and d.idem_key = 'pcx-' || o.id and o.kind = 'hold' and o.status = 'cancelled' and o.status_detail = 'soltado' and d.created_at < now() - interval '2 minutes' and d.created_at > now() - interval '2 days' and ($1::text is null or o.number = $1)
      order by d.id limit 50`, [numero])).rows;
  const B = new (await import("./barrido-uno")).Fallos("soltados");
  await B.cada(L, (x) => x.numero, async (x) => {
    const q: Quien = x.por === "admin" ? { k: "equipo", id: "", ciudades: [] } : { k: "negocio", id: "", negocio: x.biz, cobros: true };
    if (x.plan) await soltarCuotas(x.id);
    const D = await saldar(x.idem);
    if (await avisar(q, x, x.numero, motivoCxNegTexto(x.m, null), await dineroSoltado(x, D, "cliente"), await dineroSoltado(x, D, "tienda"))) await dicho(x.idem);
  });
  B.fin();
}
