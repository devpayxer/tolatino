import "server-only";
import { txConRetencion } from "./guardia-retencion";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { sinParte, textoParteFuera } from "./partes-vivas";
import { esAlcoholSql } from "./alcohol-comun";
import { agotado, cuentaDe, MAX_LINEAS, NO_TASA, RELOJ, SinTasa, tasasDe, type ApartadoVista, type ApartarIn, type QueNegocioApt, type ResNegocioApt } from "./apartados";
import { valor } from "./config";
import { db, tx, type AlGuardar } from "./db";
import type { DevCancelar } from "./devolucion-cancelar";
import { deber, tomarCobros } from "./salida-tienda";
import { sinTasa, usd } from "./dinero-comun";
import { cancelarEncargoNegocio, errorEncargo, fechasPosibles, guardarEncargo, leerPersonalizado, negocioEncargo, puedeCancelar, reservarEncargo, type LineaEncargo, type Personalizado } from "./encargos";
import { avisarEncargoCanceladoNegocio, avisarEncargoNuevo, avisarEncargoRecogido, avisarEncargoVencido, avisarPasoEncargo, cancelarEncargoCliente, terminarAceptar } from "./encargos-ciclo";
import { diaTexto, momentoTexto } from "./encargos-comun";
import { notaLinea } from "./nota-linea";
import { leerMotivoCxNeg, motivoCxNegTexto } from "./pedido-cancelar-comun";
import { montoVisto } from "./monto-visto";
import type { FechasEncargo } from "./pedir";
import { AGOTADO_SQL } from "./menu";
import { CONTROL_OK } from "./visible-publico";

/* P-2, pieza 4 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos con fecha de Tiendas: un apartado (A-…) con details.como = 'encargo'. No es el
   «pagado en línea» de P-1 (como 'pagado': retenido hasta que lo recogen, 6 días como mucho). Aquí:
   - al enviarlo se retiene el total (artículos + su impuesto) y la tienda contesta en 24 horas o menos (respond_by); si no contesta, vence y se suelta;
   - al confirmarlo se cobra TODO; entregarlo, con el código o la identificación, no vuelve a cobrar;
   - no toca las existencias: ni al enviarlo ni al cancelarlo, y no se guarda «3 días»: no vence por no pasar.
   Las reglas (fechas, cupo, plazos, cancelar, devolver) son del motor (lib/encargos.ts); cobrar y avisar, de lib/encargos-ciclo.ts. apartados.ts manda aquí
   todo lo que es un encargo. Lo personalizado no va en avisos, eventos ni auditoría. Guardián encargoConFecha. */
type Bi = { es: string; en: string };
const no = (es: string, en: string, neutro?: Bi): { ok: false; msg: Bi; neutro?: Bi } => ({ ok: false, msg: { es, en }, ...(neutro ? { neutro } : {}) });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
export const MAX_QTY_ENCARGO = 20, MAX_ESPERANDO = 3;
/* Los encargos vivos de un apartado, para las consultas de apartados.ts que son solo de lo de siempre. o: el alias de operations. */
export const ES_ENCARGO = `exists (select 1 from operation_encargos e where e.operation_id = o.id)`;

/* ── ¿Los toma esta tienda? ── La ciudad (productos.encargos) y su cuenta que cobra con tarjeta: un encargo de Tiendas siempre se paga en línea. */
const NO_TOMA = no("Esta tienda no está tomando encargos ahora.", "This store is not taking special orders right now.");
async function tiendaDe(negocio: string): Promise<{ ciudad: string; cuenta: string } | null> {
  if (typeof negocio !== "string" || !/^[a-z0-9-]{1,80}$/.test(negocio)) return null;
  const b = (await db().query(`select 1 from businesses where id = $1 and status = 'active' and category_id = 'NEG-TIENDA' and 'shop' = any(modules_on) and not (modules_off ? 'shop')`, [negocio])).rowCount;
  const n = b ? await negocioEncargo(db(), negocio) : null, T = n?.on ? await (await import("./cobros")).tarjetaDe(negocio) : null;
  return n && T?.on && T.cuenta ? { ciudad: n.ciudad, cuenta: T.cuenta } : null;
}
export const tomaEncargos = async (negocio: string): Promise<boolean> => !!(await tiendaDe(negocio));
/* Los días y las horas en que se puede recoger ESTE apartado. Al enviarlo se decide otra vez, con el cupo bajo candado. */
export async function fechasEncargoTienda(negocio: string, lineas: LineaEncargo[]): Promise<FechasEncargo> {
  if (!(await tiendaDe(negocio))) return NO_TOMA;
  const r = await fechasPosibles(db(), negocio, lineas);
  if (!r.ok) return { ok: false, msg: r.msg, ...("item" in r && r.item ? { item: String(r.item) } : {}) };
  const n = await negocioEncargo(db(), negocio);
  return { ok: true, lead: r.lead, diasMax: r.diasMax, responderH: n?.responderH ?? 24, efectivo: false, tarjeta: true, modo: "pickup", recoge: true, entrega: null, dias: r.dias.map((d) => ({ ...d, dia: diaTexto(d.fecha) })) };
}

/* ── Encargar ── Una transacción: el día con su candado (reservarEncargo) → la tarjeta → la operación y sus líneas → guardarEncargo. Si algo falla después de
   retener, se suelta. */
export type NoEncargar = { ok: false; msg: Bi; cambio?: true; encargo?: { fecha?: true; item?: string; campo?: string } };
export async function encargar(userId: string, f: ApartarIn, entorno: string): Promise<{ ok: true; numero: string } | NoEncargar> {
  if (!UUID.test(String(f?.clave)) || !Array.isArray(f?.lineas)) return no("Revisa tu encargo y vuelve a intentarlo.", "Check your special order and try again.");
  if (f.envio || f.plan) return no("Un encargo se recoge en la tienda y se paga en línea.", "A special order is picked up in store and paid online.");
  const pm = f.pago?.pm;
  if (typeof pm !== "string" || !/^pm_[A-Za-z0-9_]{3,80}$/.test(pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.");
  const L = f.lineas.map((l) => ({ item: String(l?.item ?? ""), qty: l?.qty, v: l?.v == null ? null : String(l.v), campos: l?.campos }));
  if (!L.length || L.length > MAX_LINEAS || L.some((l) => !ID.test(l.item) || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY_ENCARGO || (l.v != null && !ID.test(l.v)))) return no("Revisa los artículos de tu encargo.", "Check the items in your special order.");
  const nota = notaLinea(f.nota);
  if (!nota.ok) return nota;
  const T = await tiendaDe(f.negocio);
  if (!T) return NO_TOMA;
  const cob = await import("./cobros");
  let nuevo = false;
  try {
    const r = await txConRetencion(async (c, gd): Promise<{ ok: true; numero: string } | NoEncargar> => {
      await ponerAcceso(c, { usuario: userId });
      // Los envíos de una persona, de uno en uno: el doble toque encuentra el primero ya guardado (y nunca suelta su retención).
      await c.query(`select pg_advisory_xact_lock(hashtextextended('encargar:' || $1::text, 0))`, [userId]);
      const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1::uuid and client_key = $2::uuid`, [userId, f.clave])).rows[0];
      if (ya) return { ok: true, numero: ya.number };
      { const cb = await llaveCambiada(c, userId, f.clave, "apartado", f.negocio); if (cb) return no(cb.es, cb.en); } // Seguridad · S-65
      const esperando = (await c.query<{ n: number }>(`select count(*)::int as n from operations o where o.user_id = $1::uuid and o.kind = 'hold' and o.status = 'pending' and o.respond_by > now() and ${ES_ENCARGO}`, [userId])).rows[0]!.n;
      if (esperando >= MAX_ESPERANDO) return no(`Tienes ${MAX_ESPERANDO} encargos esperando respuesta. Espera a que te contesten.`, `You have ${MAX_ESPERANDO} special orders waiting for a reply. Wait for an answer.`);
      const res = await reservarEncargo(c, { negocio: f.negocio, userId, modo: "pickup", fecha: f.encargo?.fecha, hora: f.encargo?.hora, lineas: L.map((l) => ({ item: l.item, q: l.qty, campos: l.campos })) });
      if (!res.ok) return { ok: false, msg: res.msg, encargo: { ...(res.fecha ? { fecha: true as const } : {}), ...(res.item ? { item: res.item } : {}), ...(res.campo ? { campo: res.campo } : {}) } };
      const plan = res.plan, ids = [...new Set(L.map((l) => l.item))];
      const I = new Map((await c.query<{ id: string; n: Bi; p: number; sin: boolean; ago: boolean }>(
        `select id::text, tasa_articulo_o_nula(items.id, (select nb.city_id from businesses nb where nb.id = items.business_id)) is null as sin, name as n, coalesce(oferta_precio(id, $3::uuid), price_cents) as p, ${AGOTADO_SQL("items", RELOJ("items"))} as ago from items
          where business_id = $1 and id = any($2::bigint[]) and module = 'shop' and removed_at is null and sell and not in_store_only and age_min = 0 and not ${esAlcoholSql("items")} and status = 'live' and shop_kind is distinct from 'plan' and ${CONTROL_OK("items")}`,
        [f.negocio, ids, userId])).rows.map((x) => [x.id, x]));
      const falta = ids.find((x) => !I.has(x));
      if (falta) return { ...no("Algo de tu encargo ya no está en la tienda. Revísalo.", "Something in your special order is no longer in the store. Check it."), encargo: { item: falta } };
      const sin = ids.map((x) => I.get(x)!).find((x) => x.sin); // porción C (regla 12) · sin tasa no se vende
      if (sin) { const t = sinTasa(sin.n); return { ...no(t.es, t.en), encargo: { item: sin.id } }; }
      const ago = ids.map((x) => I.get(x)!).find((x) => x.ago); // TIE-0 · S1 · lo marcado «Agotado» tampoco se encarga
      if (ago) return { ok: false, msg: agotado(ago.n), encargo: { item: ago.id } };
      // La talla o el color se elige igual que en un apartado; lo que queda hoy no cuenta: se hace para su día.
      const V = (await c.query<{ id: string; item: string; label: string }>(`select id::text, item_id::text as item, label from item_variants where item_id = any($1::bigint[]) and removed_at is null order by item_variants.id`, [ids])).rows;
      for (const l of L) {
        const it = I.get(l.item)!, vs = V.filter((v) => v.item === l.item);
        if (vs.length && !vs.some((v) => v.id === l.v)) return { ...no(`Elige la talla de «${it.n.es}».`, `Choose the size of “${it.n.en || it.n.es}”.`), encargo: { item: l.item } };
        if (!vs.length && l.v != null) return { ...no("Ese artículo no tiene tallas.", "That item has no sizes."), encargo: { item: l.item } };
      }
      // P-1 · El impuesto de cada artículo en la ciudad del negocio, por línea. Si ahora es más que el total que vio (o no llegó), no se retiene nada (monto-visto.ts).
      const tasa = await tasasDe(c, f.negocio, ids, null), cta = cuentaDe(L.map((l) => ({ p: I.get(l.item)!.p, qty: l.qty, tax: tasa.get(l.item)! })), null);
      const vio = montoVisto({ total: f.visto }, { total: cta.total });
      if (!vio.vale) await cob.soltarVerificacionVieja(c, userId, f.clave);
      if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };
      if (cta.total < 50) return no("Este monto es muy bajo para pagarlo en línea.", "This amount is too low to pay online.");
      const numero = `A-${(await c.query<{ n: string }>(`select nextval('hold_seq')::text as n`)).rows[0]!.n}`;
      const ret = await cob.retenerPedido({ negocio: f.negocio, cuenta: T.cuenta, clave: f.clave, total: cta.total, subtotal: cta.sub, pm, userId, numero, tipo: "apt" }, c);
      if (!ret.ok) return no(ret.mensaje.es, ret.mensaje.en);
      const suya: import("./cobros").Retenida = { pi: ret.pi, que: { es: `Encargo (se retuvo y no se guardó)`, en: `Special order (held and not saved)` }, monto: cta.total, persona: userId, negocio: f.negocio, ciudad: T.ciudad, llave: ret.llave };
      if (ret.estado === "accion") {
        const v = (await import("./pagos/verificacion")).pideVerificar(ret);
        if (!v) await gd.tomar(suya);
        return { ...no(v ? "Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía." : "Tu banco pide una verificación extra. Prueba con otra tarjeta.", v ? "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet." : "Your bank asks for an extra verification. Try another card."), ...(v ?? {}) };
      }
      await gd.tomar(suya);
      const [h = 0, m = 0] = plan.hora.split(":").map(Number);
      const op = (await c.query<{ id: string }>(
        `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, respond_by, customer_note, details, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test)
         values ($1, 'hold', $2, $3, $4::uuid, 'pending', 'sent', 'pickup', $5::timestamptz, $5::timestamptz, $6::timestamptz, $7, $8::jsonb, $9, $10, $11, 'app', $12::uuid, $13) returning id::text`,
        [numero, T.ciudad, f.negocio, userId, plan.para, plan.respondBy, nota.nota, JSON.stringify({ ...(vio.bajo ? { bajo: true } : {}), como: "encargo", dia: plan.fecha, hora: h * 60 + m, sms: f.sms !== false, imp: true }), cta.sub, cta.imp, cta.total, f.clave, entorno !== "produccion"])).rows[0]!.id;
      await cob.registrarRetencion(c, { opId: op, userId, negocio: f.negocio, city: T.ciudad, total: cta.total, comision: ret.comision, r: ret, pm });
      const lineas: string[] = [];
      for (const l of L) {
        const it = I.get(l.item)!, v = V.find((z) => z.id === l.v);
        lineas.push((await c.query<{ id: string }>(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, variant_id, variant_label) values ($1::bigint, $2::bigint, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::bigint, $9) returning id::text`,
          [op, l.item, JSON.stringify(it.n), l.qty, it.p, it.p * l.qty, tasa.get(l.item)!, v?.id ?? null, v?.label ?? null])).rows[0]!.id);
      }
      await guardarEncargo(c, { opId: op, userId, plan, lineas });
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'sent', 'user', $2::uuid, $3::jsonb)`,
        [op, userId, JSON.stringify({ es: `Mandó el encargo · se retuvieron ${usd(cta.total)}`, en: `Sent the special order · ${usd(cta.total)} held` })]);
      nuevo = true;
      await cerrarLlave(c, userId, f.clave, "apartado", f.negocio, { numero }); // Seguridad · S-65
      return { ok: true, numero };
    });
    if (r.ok && nuevo) await avisarEncargoNuevo(r.numero).catch(() => undefined);
    return r;
  } catch (e) {
    if (e instanceof SinTasa) return NO_TASA;
    const X = errorEncargo(e);
    if (X) return { ok: false, msg: X, encargo: { ...((e as { hint?: string }).hint === "encargo_lleno" ? { fecha: true as const } : {}) } };
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  }
}

/* ── Leerlo ── Los datos del encargo de un apartado, para quien encargó o su negocio (null = es un apartado de siempre). */
export type EncargoApartado = {
  fecha: string; para: Bi; responde: Bi | null; empieza: Bi; // responde: hasta cuándo contesta la tienda (solo esperando); empieza: su preparación
  futuro: boolean;                                           // confirmado y su preparación no empieza
  cancela: { puede: boolean; hasta: Bi };                    // ¿lo cancela solo quien encargó?
  cobro: "retenido" | "pendiente" | "cobrado" | null;        // pendiente: confirmado y la tarjeta no ha contestado; null: ya no hay nada retenido ni cobrado
  sinCobro: boolean;                                         // la tarjeta no se dejó cobrar al confirmar: se puede hacer otra vez con otra
  puedeListo: boolean; puedeEntregar: boolean;               // lo mismo que decide el servidor al marcar
  personal: Personalizado[] };                               // lo que pidió, por línea (lineas[].id)
export async function encargoDe(op: string, quien: { usuario: string } | { negocio: string }): Promise<EncargoApartado | null> {
  const x = (await qAcceso<{ uid: string; f: string; p: string; r: string | null; i: string; c: string; st: string; stage: string | null; cxr: string | null; pay: string | null; listo: boolean; dia: boolean }>(quien,
    `select o.user_id::text as uid, e.fecha::text as f, to_char(o.scheduled_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as p, to_char(o.respond_by at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as r,
            to_char(e.prep_from at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as i, to_char(e.cancel_until at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as c, o.status as st, o.stage, o.cancel_reason as cxr,
            (select y.status from payments y where y.operation_id = o.id and y.kind = 'full' order by y.id desc limit 1) as pay, now() >= e.prep_from as listo, (now() at time zone c.timezone)::date >= e.fecha as dia
       from operation_encargos e join operations o on o.id = e.operation_id join cities c on c.id = o.city_id where e.operation_id = $1::bigint`, [op])).rows[0];
  if (!x) return null;
  const ok = x.st === "confirmed", cob = x.pay === "captured" || x.pay === "partially_refunded";
  return { fecha: x.f, para: momentoTexto(x.p), responde: x.st === "pending" && x.r ? momentoTexto(x.r) : null, empieza: momentoTexto(x.i), futuro: ok && x.stage === "accepted",
    cancela: { puede: (await puedeCancelar(db(), op, x.uid))?.puede ?? false, hasta: momentoTexto(x.c) }, cobro: x.pay === "held" ? (ok ? "pendiente" : "retenido") : cob ? "cobrado" : null,
    sinCobro: x.st === "cancelled" && x.cxr === "tarjeta", puedeListo: ok && x.listo && cob && x.stage !== "ready", puedeEntregar: ok && x.dia && cob, personal: await leerPersonalizado(op, quien) };
}

/* ── Quien encargó ── Cancelar lo decide el motor (gratis hasta que empieza la preparación). No hay «quitar» ni «otra talla»: un encargo no se cambia. */
export async function encargoCliente(userId: string, numero: string, que: string): Promise<{ ok: true; devolucion: DevCancelar; soltada?: import("./devolucion-cancelar").SoltadaVista } | { ok: false; msg: Bi }> {
  if (que !== "cancelar") return no("Un encargo no se cambia. Puedes cancelarlo a tiempo y hacerlo otra vez.", "A special order cannot be changed. You can cancel it in time and place it again.");
  const r = await cancelarEncargoCliente(userId, numero, null);
  if (!r.ok) return r;
  const s = (await import("./devolucion-cancelar")).vistaSoltada(r.devolucion);
  return { ok: true, devolucion: r.devolucion, ...(s ? { soltada: s } : {}) };
}

/* ── La tienda ── */
const YA_CAMBIO = no("Este encargo ya cambió. Actualiza la pantalla.", "This special order already changed. Refresh the screen.");
type Fila = { status: string; stage: string | null; vivo: boolean; listo: boolean; dia: boolean; hora: boolean };
const PASOS: Record<"tengo" | "no" | "listo", { ev: string; nota: Bi; puede: (o: Fila) => { ok: false; msg: Bi } | null }> = {
  tengo: { ev: "accepted", nota: { es: "La tienda aceptó el encargo", en: "The store accepted the special order" }, puede: (o) => pendiente(o) },
  no: { ev: "declined", nota: { es: "La tienda no pudo aceptar el encargo", en: "The store could not accept the special order" }, puede: (o) => pendiente(o) },
  listo: { ev: "ready", nota: { es: "El encargo está listo", en: "The special order is ready" }, puede: (o) => o.status !== "confirmed" || o.stage === "ready" ? YA_CAMBIO
    : o.listo ? null : no("Es un encargo para otro día: su preparación todavía no empieza.", "This special order is for another day: its preparation has not started.") },
};
function pendiente(o: Fila) {
  if (o.status === "pending" && o.vivo) return null;
  return o.status === "cancelled" ? no("El cliente ya lo canceló.", "The client already cancelled it.") : o.status === "pending" || o.status === "expired" ? no("No se contestó a tiempo: el encargo se liberó.", "It was not answered in time: the special order was released.") : YA_CAMBIO;
}
/* S-148 · «Listo» avisa al cliente de que pase: con el cobro pendiente, o devuelto entero, ni se marca listo ni se entrega. neutro: lo mismo para quien no lleva Cobros. */
const SIN_CONFIRMAR: Bi = { es: "El pago no está confirmado: no lo prepares ni lo entregues.", en: "The payment is not confirmed: do not prepare it or hand it over." };
const PENDIENTE: [string, string, Bi] = ["El cobro de la tarjeta sigue pendiente. Espera un momento y vuelve a intentarlo.", "The card charge is still pending. Wait a moment and try again.", SIN_CONFIRMAR];
const DEVUELTO: [string, string, Bi] = ["Este encargo ya no está pagado: se devolvió el dinero.", "This special order is no longer paid: the money was refunded.", SIN_CONFIRMAR];
const sinPago = (st: string | undefined) => (st === "held" ? no(...PENDIENTE) : st === "captured" || st === "partially_refunded" ? null : no(...DEVUELTO));
async function comoVaElPago(c: import("pg").PoolClient, op: string, negocio: string): Promise<string | undefined> {
  await ponerAcceso(c, { negocio }); // los cobros llevan RLS
  return (await c.query<{ st: string }>(`select status as st from payments where operation_id = $1::bigint and kind = 'full' order by id desc limit 1`, [op])).rows[0]?.st;
}
/* El candado primero; el estado y los plazos se miran con la hora de ese momento (clock_timestamp): quien esperó detrás de «cancelar» ve lo cancelado. */
async function conCandado(c: import("pg").PoolClient, op: string, negocio: string): Promise<Fila | null> {
  if (!(await c.query(`select 1 from operations o where o.id = $1::bigint and o.business_id = $2 and o.kind = 'hold' and ${ES_ENCARGO} for update of o`, [op, negocio])).rowCount) return null;
  return (await c.query<Fila>(`select o.status, o.stage, (o.respond_by > clock_timestamp()) is true as vivo, clock_timestamp() >= e.prep_from as listo, (clock_timestamp() at time zone c.timezone)::date >= e.fecha as dia, clock_timestamp() >= o.scheduled_at as hora
    from operations o join operation_encargos e on e.operation_id = o.id join cities c on c.id = o.city_id where o.id = $1::bigint`, [op])).rows[0] ?? null;
}
export type XApt = Pick<ApartadoVista, "numero"> & { op: string };
export async function encargoNegocio(x: XApt, negocio: string, a: QueNegocioApt, actorId: string, alGuardar?: AlGuardar): Promise<ResNegocioApt> {
  if (a?.que === "recogio") return entregarEncargo(x, negocio, a, actorId, alGuardar);
  if (a?.que === "cancelarEncargo") {
    const mo = leerMotivoCxNeg(a.motivo, a.texto);
    if (!mo.ok) return { ok: false, msg: mo.msg };
    const r = await cancelarEncargoNegocio({ negocio, numero: x.numero, actorId, motivo: motivoCxNegTexto(mo.m, mo.t).es, alGuardar });
    if (!r.ok) return { ok: false, msg: r.msg };
    // El aviso lleva el motivo de la lista: el texto libre no sale por SMS ni push.
    await avisarEncargoCanceladoNegocio(r.opId, motivoCxNegTexto(mo.m, null), r.devolucion);
    return { ok: true, devolucion: r.devolucion };
  }
  if (a?.que !== "tengo" && a?.que !== "no" && a?.que !== "listo") return no("Un encargo no se cambia: acéptalo como lo pidió o di que no puedes.", "A special order cannot be changed: accept it as requested or say you cannot.");
  const p = PASOS[a.que];
  const r = await tx(async (c): Promise<{ ok: true } | { ok: false; msg: Bi; neutro?: Bi }> => {
    if (a.que === "no") await tomarCobros(c, x.op);
    const o = await conCandado(c, x.op, negocio);
    if (!o) return no("Ese encargo no existe.", "That special order does not exist.");
    const mal = p.puede(o) ?? (a.que === "listo" ? sinPago(await comoVaElPago(c, x.op, negocio)) : null);
    if (mal) return mal;
    await c.query(`update operations set status = case $2::text when 'accepted' then 'confirmed' when 'declined' then 'declined' else status end, stage = case $2::text when 'accepted' then 'accepted' when 'ready' then 'ready' else stage end,
        answered_at = case when $2::text = 'ready' then answered_at else now() end, confirmed_at = case when $2::text = 'accepted' then now() else confirmed_at end, updated_at = now() where id = $1::bigint`, [x.op, p.ev]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, 'business', $3::uuid, $4::jsonb)`, [x.op, p.ev, actorId, JSON.stringify(p.nota)]);
    if (a.que === "no") await deber(c, { opId: x.op, idem: `ccx-${x.op}`, motivo: { es: "La tienda no pudo aceptar el encargo", en: "The store could not accept the special order" }, por: "business", actorId });
    await alGuardar?.(c);
    return { ok: true };
  }).catch(sinParte("negocio")); // Decisión DE
  if (!r.ok) return r;
  if (a.que === "listo") { await avisarPasoEncargo(x.numero, "ord_ready"); return { ok: true }; }
  if (a.que === "no") { await avisarPasoEncargo(x.numero, "ord_no"); return { ok: true }; } // suelta la tarjeta y dice lo que de verdad pasó
  const e = await terminarAceptar(x.op);
  if (e === "rechazada") return no("La tarjeta del cliente no se dejó cobrar: el encargo no quedó aceptado. Ya se le avisó para que lo haga otra vez con otra tarjeta.", "The client’s card could not be charged: the special order was not accepted. They were told so they can place it again with another card.", { es: "El encargo no quedó aceptado; el cliente ya lo sabe.", en: "The special order was not accepted; the client already knows." });
  if (e === "cancelado") return no("El cliente ya lo canceló.", "The client already cancelled it.");
  return { ok: true, cobro: e === "cobrado" ? "cobrado" : "pendiente" };
}

/* ── Entregarlo ── Desde su día, con el código de quien encargó o su identificación revisada (desde la hora en que quedó de pasar), como en P-1. Ya está
   cobrado: aquí no se cobra nada. Con el cobro pendiente se intenta terminar antes; sin cobro no se entrega. */
async function entregarEncargo(x: XApt, negocio: string, a: { codigo?: string | null; identificacion?: boolean }, actorId: string, alGuardar?: AlGuardar): Promise<ResNegocioApt> {
  const pagoDe = `select status as st from payments where operation_id = $1::bigint and kind = 'full' order by id desc limit 1`;
  const antes = (await qAcceso<{ st: string; ok: boolean }>({ negocio }, `select y.st, (select o.status = 'confirmed' from operations o where o.id = $1::bigint) as ok from (${pagoDe}) y`, [x.op])).rows[0];
  if (antes?.ok && antes.st === "held") await terminarAceptar(x.op);
  const codigo = String(a.codigo ?? "").replace(/\D/g, "").slice(0, 8), porId = a.identificacion === true, max = await valor("entrega_codigo_intentos");
  const r = await txAcceso({ negocio }, async (c): Promise<ResNegocioApt> => {
    // Primero el cobro y después la operación, como el resto de lo que mueve dinero (cobros.ts, pasarACaja): dos toques a la vez se esperan en vez de bloquearse entre sí.
    await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by id for update`, [x.op]);
    const o = await conCandado(c, x.op, negocio);
    if (!o || o.status !== "confirmed") return YA_CAMBIO;
    if (!o.dia) return no("Es un encargo para otro día: se entrega en su fecha.", "This special order is for another day: hand it over on its date.");
    const pg = (await c.query<{ st: string }>(`${pagoDe} for update`, [x.op])).rows[0];
    if (pg?.st === "held") return no(...PENDIENTE);
    if (pg?.st !== "captured" && pg?.st !== "partially_refunded") return no(...DEVUELTO);
    if (porId) {
      if (!o.hora) return no("Con identificación se entrega desde la hora en que quedó de pasar. Antes, pide su código.", "With ID you can hand it over from the time they chose. Before that, ask for the code.");
    } else {
      if (!codigo) return no("Pide el código de 4 cifras: el cliente lo ve en su encargo.", "Ask for the 4-digit code: the customer sees it in their special order.");
      const k = (await c.query<{ cliente: string; n: number }>(`select cliente, intentos as n from delivery_codes where operation_id = $1::bigint for update`, [x.op])).rows[0];
      if (!k || k.n >= max) return { ...no("El código ya no sirve. Revisa su identificación.", "The code no longer works. Check their ID."), agotado: true };
      if (codigo !== k.cliente) {
        const n = (await c.query<{ n: number }>(`update delivery_codes set intentos = intentos + 1 where operation_id = $1::bigint returning intentos as n`, [x.op])).rows[0]!.n, q = max - n;
        return n >= max ? { ...no("El código no coincide y ya no sirve. Revisa su identificación.", "The code does not match and no longer works. Check their ID."), agotado: true }
          : no(`Ese no es su código. Te ${q === 1 ? "queda 1 intento" : `quedan ${q} intentos`}.`, `That is not their code. ${q} ${q === 1 ? "try" : "tries"} left.`);
      }
    }
    await c.query(`update operations set status = 'done', stage = 'picked_up', done_at = now(), details = details || jsonb_build_object('recogido_con', $2::text), updated_at = now() where id = $1::bigint`, [x.op, porId ? "identificacion" : "codigo"]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'picked_up', 'business', $2::uuid, $3::jsonb)`,
      [x.op, actorId, JSON.stringify(porId ? { es: "Recogió su encargo · se revisó su identificación", en: "Picked up the special order · ID checked" } : { es: "Recogió su encargo · con su código", en: "Picked up the special order · with their code" })]);
    await alGuardar?.(c);
    return { ok: true };
  });
  if (r.ok) await avisarEncargoRecogido(x.op, porId ? { es: "con la identificación que revisó", en: "after checking an ID" } : { es: "con tu código", en: "with your code" });
  return r;
}

/* ── La tienda no contestó a tiempo ── (apartados › barrerApartados) No toca las existencias: no las había tomado. */
export async function soltarSinRespuesta(op: string): Promise<boolean> {
  const ok = await tx(async (c) => {
    await tomarCobros(c, op);
    const u = await c.query(`update operations o set status = 'expired', status_detail = 'sin_respuesta', cancelled_at = now(), cancelled_by = 'system', updated_at = now() where o.id = $1::bigint and o.kind = 'hold' and o.status = 'pending' and o.respond_by <= clock_timestamp() and ${ES_ENCARGO}`, [op]);
    if (u.rowCount) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'expired', 'system', $2::jsonb)`, [op, JSON.stringify({ es: "La tienda no contestó a tiempo", en: "The store did not answer in time" })]);
    if (u.rowCount) await deber(c, { opId: op, idem: `ccx-${op}`, motivo: { es: "La tienda no contestó a tiempo", en: "The store did not answer in time" }, por: "policy", actorId: null });
    return !!u.rowCount;
  });
  if (ok) await avisarEncargoVencido(op);
  return ok;
}
