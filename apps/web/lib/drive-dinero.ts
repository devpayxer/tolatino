import "server-only";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { devolverOperacion, parteDeFallida } from "./cobros";
import { db, tx } from "./db";
import { usd } from "./dinero-comun";
import { pasarela } from "./pagos/pasarela";
import { esSuPersona } from "./su-persona";
import { hayAcceso, ponerAcceso, qAcceso } from "@/lib/acceso-db";
import {
  CIERRE_BASE, CIERRE_DE, CULPA_DE, devolverAlNegocio, planCierre, type Cierre, type DatosCierre, type ModoCliente, type PlanCierre, type ReglaVigente,
} from "./drive-dinero-calculo";

/* 9dd-2 (BN y BO, 11 dic; plan docs/diseno/plan/doordash-drive.md §4.2–§4.9) · El DINERO de las entregas por DoorDash Drive. Todo apagado tras
   «reparto.drive» (por ciudad). Lo escribe un modelo y lo revisa otro (regla 14). Migraciones 0421 (reglas), 0422 (reparto congelado y entregas), 0423
   (libro, cierre y recobro). El despacho, los avisos y las pantallas son de otros bloques (9dd-3, 9dd-6/7/8): aquí está lo que ellos llaman.
   · Reglas: los LÍMITES de la ciudad (Super Admin, permiso de dinero, motivo y auditoría) y lo que elige el NEGOCIO dentro de ellos (Panel › Entrega,
     versionado). La base las revisa al insertar; aquí se dicen los «no» en ES/EN.
   · Precio congelado (§4.3): pedir.ts calcula el cargo de entrega con la regla (cargoClienteDrive), exige que sea la regla que vio el cliente y congela el
     reparto en la MISMA transacción (congelarDrive → operation_drive_splits): la base comprueba que el pedido cobra exactamente esa cuenta. Una regla nueva
     nunca mueve un pedido hecho (la base no deja cambiar el cargo ni la propina con el reparto puesto).
   · Libro (§4.9): solo inserción, una llave por asiento. Al aceptar, el costo y la propina (anotarAceptada, que llama 9dd-3 en la transacción que acepta).
   · Recobro (§4.5) por UN SOLO CAMINO (guardián driveRecobroUnCamino): el reverso de la transferencia del cobro destino del pedido, AL CIERRE de la entrega
     (pasarela.revertirCobro); lo que se le devuelve al negocio, una transferencia nueva; lo que no cabe, deuda (carry). Nunca application_fee: no se puede
     subir después de capturar y el respaldo decide DoorDash después de cobrar.
   · Propina (§4.6): la del pedido, ENTERA, va a DoorDash y vuelve entera del negocio (sin comisión: la comisión se calcula sobre el subtotal). */

type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const ID = /^\d{1,18}$/;
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u2028-\\u202E\\u2060-\\u2069\\uFEFF]", "g");
const limpiarMotivo = (t: unknown) => (typeof t === "string" ? t : "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
const entero = (x: unknown, min: number, max: number) => (typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : null);
/* Lo que la pasarela contesta sin decir si lo hizo: se vuelve a preguntar con la misma llave (cobros › SIN_RESPUESTA). */
/* M2 · Dos corridas a la vez (el cierre y el barrido, dos personas de Ayuda) mueven el mismo dinero con la misma llave (Stripe y el simulador lo hacen una
   vez) y las dos lo anotan: la segunda choca con el índice único (23505) DESPUÉS de mover el dinero. Eso es «ya hecho», nunca un error. */
const yaHecho = (e: unknown) => { if ((e as { code?: string })?.code !== "23505") throw e; };
const SIN_RESPUESTA = new Set(["red", "api_error", "error", "rate_limit", "rate_limit_error", "lock_timeout", "idempotency_key_in_use", "idempotency_error"]);

/* ── Las reglas ── */

/* La regla de Drive que rige para un negocio AHORA, con «reparto.drive» encendido en su ciudad; null = sin Drive (lo de hoy). El tope que cubre el negocio
   nunca pasa del máximo vigente de la ciudad (un límite bajado después también manda). */
export async function reglaDriveDe(c: Q, negocio: string, ciudad: string): Promise<ReglaVigente | null> {
  const r = (await c.query<{ regla: string; limites: string | null; modo: "fallback" | "always"; cliente: ModoCliente; cargo: number; desde: number; rebajado: number; tope: number; minimo: number; pmin: number; pmax: number; millas: number; espera: number }>(
    `select r.id::text as regla, l.regla_id::text as limites, r.drive_mode as modo, r.customer_mode as cliente, r.customer_fee_cents as cargo, r.over_cents as desde, r.reduced_fee_cents as rebajado,
            least(r.business_cap_cents, l.tope_max) as tope, l.cliente_min as minimo, l.pedido_min as pmin, l.pedido_max as pmax, l.millas_max as millas, l.espera_min as espera
       from drive_regla_negocio($1) r, drive_limites($2) l
      where flag_en_ciudad('reparto.drive', $2) and r.id is not null and r.drive_mode <> 'off' and r.city_id = $2 and drive_puede_negocio($1)`, [negocio, ciudad])).rows[0];
  if (!r) return null;
  return { regla: r.regla, limites: r.limites, modo: r.modo, cliente: r.cliente, cargo: r.cargo, desde: r.desde, rebajado: r.rebajado, tope: r.tope, minimo: r.minimo, pedidoMin: r.pmin, pedidoMax: r.pmax, millasMax: r.millas, esperaMin: r.espera };
}
/* Congela el reparto del pedido (en la transacción que lo crea): todo lo pone la base; aquí solo se dice qué regla del negocio y qué límites de la ciudad
   rigieron (los que vio el cliente: claveDrive). Si cualquiera de los dos ya no es el que rige, la base no lo congela (drive_regla). */
export async function congelarDrive(c: Q, opId: string, R: { regla: string; limites: string | null }): Promise<void> {
  await c.query(
    `insert into operation_drive_splits (operation_id, business_id, city_id, rule_id, limits_rule_id, customer_mode, base_cents, customer_cents, tip_cents, business_cap_cents)
     select o.id, o.business_id, o.city_id, $2::bigint, $3::bigint, 'fixed', 0, 0, 0, 0 from operations o where o.id = $1::bigint`, [opId, R.regla, R.limites]);
}

/* Lo que elige el negocio (Panel › Entrega › DoorDash; la pantalla es de 9dd-7). Quien llama ya comprobó su acceso al panel («dlv») y escribe su
   auditoría en la misma transacción (alGuardar). `vista` = la regla que tenía en pantalla (otra persona cambió mientras: no se pisa). */
export type ValoresDrive = { modo: "off" | "fallback" | "always"; cliente: ModoCliente; cargo: number; desde: number; rebajado: number; tope: number };
export async function guardarReglaDrive(negocio: string, userId: string, v: ValoresDrive, vista: string | null, alGuardar?: (c: PoolClient, id: string) => Promise<void>):
  Promise<{ ok: true; id: string } | { ok: false; msg: Bi }> {
  if (!v || !["off", "fallback", "always"].includes(v.modo) || !["fixed", "free_over", "reduced_over", "full"].includes(v.cliente)) return no("Elige cómo se usa DoorDash y cuánto paga el cliente.", "Choose how DoorDash is used and what the customer pays.");
  const cargo = entero(v.cargo, 0, 5000), tope = entero(v.tope, 0, 1500);
  const desde = v.cliente === "free_over" || v.cliente === "reduced_over" ? entero(v.desde, 1, 50000) : 0;
  const rebajado = v.cliente === "reduced_over" ? entero(v.rebajado, 0, 5000) : 0;
  if (cargo == null) return no("El cargo al cliente va de $0 a $50.", "The customer fee goes from $0 to $50.");
  if (tope == null) return no("Lo que cubres por pedido va de $0 a $15.", "What you cover per order goes from $0 to $15.");
  if (desde == null) return no("Escribe desde qué monto del pedido aplica.", "Write the order amount it applies from.");
  if (rebajado == null || (v.cliente === "reduced_over" && rebajado >= cargo)) return no("El cargo rebajado tiene que ser menor que el cargo.", "The reduced fee has to be lower than the fee.");
  if (vista !== null && (typeof vista !== "string" || !ID.test(vista))) return no("Vuelve a abrir la pantalla.", "Open the screen again.");
  try {
    return await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('drive-regla:' || $1))`, [negocio]);
      if (!(await c.query(`select 1 from businesses where id = $1`, [negocio])).rowCount) return no("Ese negocio no existe.", "That business does not exist.");
      const a = (await c.query<{ id: string | null }>(`select (drive_regla_negocio($1)).id::text as id`, [negocio])).rows[0]?.id ?? null;
      if (a !== vista) return no("Alguien cambió esto mientras lo editabas. Vuelve a abrirlo para ver lo nuevo.", "Someone changed this while you were editing it. Open it again to see the new one.");
      const id = (await c.query<{ id: string }>(
        `insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, over_cents, reduced_fee_cents, business_cap_cents, created_by)
         select b.id, b.city_id, $2, $3, $4, $5, $6, $7, $8::uuid from businesses b where b.id = $1 returning id::text`,
        [negocio, v.modo, v.cliente, cargo, desde, rebajado, tope, userId])).rows[0]!.id;
      await alGuardar?.(c, id);
      return { ok: true as const, id };
    });
  } catch (x) {
    const h = (x as { hint?: string })?.hint;
    // 0430 · El candado del equipo: con DoorDash pausado por To'Latino, el negocio no lo enciende (apagarlo, sí).
    if (h === "drive_pausado") return no("To’Latino pausó DoorDash para tu negocio: por ahora no se puede encender. Si tienes dudas, escríbenos en Ayuda.", "To’Latino paused DoorDash for your business: it can't be turned on for now. If you have questions, write to us in Help.");
    if (h === "drive_cocina_casa") return no("En tu ciudad, DoorDash no lleva por ahora pedidos de cocinas de casa.", "In your city, DoorDash does not carry orders from home kitchens for now.");
    if (h === "drive_categoria_ciudad") return no("En tu ciudad DoorDash no es por ahora para tu tipo de negocio. Si crees que debería, escríbenos en Ayuda.", "In your city DoorDash is not for your kind of business for now. If you think it should be, write to us in Help.");
    if (h === "drive_categoria") return no("DoorDash es para negocios que venden productos con pedidos en la app (enciende Pedidos primero).", "DoorDash is for businesses that sell products with in-app orders (turn on Orders first).");
    if (h === "drive_minimo") return no("En tu ciudad el cliente paga un mínimo por la entrega con DoorDash: sube el cargo.", "In your city the customer pays a minimum for DoorDash delivery: raise the fee.");
    if (h === "drive_tope") return no("Lo que cubres por pedido pasa el máximo de tu ciudad: bájalo.", "What you cover per order is over your city's maximum: lower it.");
    throw x;
  }
}

/* Los límites de la ciudad (Super Admin › Repartidores › DoorDash; la pantalla es de 9dd-8): el permiso de dinero, la ciudad del rol, motivo de 3 a 200 y
   su auditoría en la misma transacción. Versionados (una fila nueva cada vez); las reglas de los negocios que ya existen no se reescriben: el tope que
   pasa del máximo nuevo se recorta al usarse (reglaDriveDe y la base al congelar) y el mínimo del cliente se aplica igual (drive_cargo_cliente). */
export type LimitesDrive = { clienteMin: number; topeMax: number; pedidoMin: number; pedidoMax: number; millasMax: number; esperaMin: number };
export async function limitesDrive(c: Q, ciudad: string): Promise<LimitesDrive & { id: string | null }> {
  const l = (await c.query<{ id: string | null; a: number; b: number; d: number; e: number; f: number; g: number }>(
    `select regla_id::text as id, cliente_min as a, tope_max as b, pedido_min as d, pedido_max as e, millas_max as f, espera_min as g from drive_limites($1)`, [ciudad])).rows[0]!;
  return { id: l.id, clienteMin: l.a, topeMax: l.b, pedidoMin: l.d, pedidoMax: l.e, millasMax: l.f, esperaMin: l.g };
}
/* 9dd-4 (§5) · Quién puede usar Drive en la ciudad: las familias del catálogo y las subcategorías bloqueadas, en la MISMA versión de los límites (0424). */
export type CategoriasDrive = { categorias: string[]; bloqueadas: string[] };
export async function categoriasDrive(c: Q, ciudad: string): Promise<CategoriasDrive> {
  const r = (await c.query<{ categorias: string[]; bloqueadas: string[] }>(`select categorias, bloqueadas from drive_categorias($1)`, [ciudad])).rows[0];
  return { categorias: r?.categorias ?? [], bloqueadas: r?.bloqueadas ?? [] };
}
const CAT = /^NEG-[A-Z]{2,12}$/, SUB = /^NEG-[A-Z]{2,12}-\d{1,3}$/;
const listaDe = (x: unknown, re: RegExp, max: number) => (Array.isArray(x) && x.length <= max && x.every((y) => typeof y === "string" && re.test(y)) ? [...new Set(x as string[])].sort() : null);
/* `cat` (opcional): las listas nuevas; sin ellas, una versión nueva de los límites conserva las vigentes (nunca vuelve sola a las de fábrica). */
export async function nuevosLimitesDrive(s: Staff, ciudad: string, v: LimitesDrive, motivo: string, vista: string | null, cat?: CategoriasDrive | null): Promise<{ ok: true; id: string } | { ok: false; msg: Bi }> {
  if (!s.puede("plan", "aprobar") || !s.puede("tx", "aprobar")) return no("No tienes permiso para cambiar los límites de DoorDash (es el permiso de dinero).", "You don't have permission to change DoorDash limits (it's the money permission).");
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn't in your role.");
  const m = limpiarMotivo(motivo);
  if (m.length < 3 || m.length > 200) return no("Escribe por qué cambian los límites (de 3 a 200 letras).", "Write why the limits change (3 to 200 characters).");
  const x = { a: entero(v?.clienteMin, 0, 2000), b: entero(v?.topeMax, 0, 1500), d: entero(v?.pedidoMin, 0, 50000), e: entero(v?.pedidoMax, 1000, 100000), f: entero(v?.millasMax, 1, 15), g: entero(v?.esperaMin, 0, 30) };
  if (Object.values(x).some((y) => y == null) || x.d! > x.e!) return no("Revisa los límites: algún valor está fuera de lo permitido.", "Check the limits: some value is out of range.");
  if (vista !== null && (typeof vista !== "string" || !ID.test(vista))) return no("Vuelve a abrir la pantalla.", "Open the screen again.");
  const cl = cat == null ? null : { categorias: listaDe(cat.categorias, CAT, 17), bloqueadas: listaDe(cat.bloqueadas, SUB, 60) };
  if (cl && (!cl.categorias || !cl.bloqueadas)) return no("Revisa las categorías: alguna no es del catálogo.", "Check the categories: one is not in the catalog.");
  try {
    return await tx(async (c) => {
      if (!(await c.query(`select 1 from cities where id = $1`, [ciudad])).rowCount) return no("Esa ciudad no existe.", "That city doesn't exist.");
      await c.query(`select pg_advisory_xact_lock(hashtext('drive-limites:' || $1))`, [ciudad]);
      const previo = await limitesDrive(c, ciudad), previoCat = await categoriasDrive(c, ciudad);
      if (previo.id !== vista) return no("Alguien cambió los límites mientras los editabas. Vuelve a abrirlos.", "Someone changed the limits while you were editing them. Open them again.");
      const K = cl ? { categorias: cl.categorias!, bloqueadas: cl.bloqueadas! } : previoCat;
      const id = (await c.query<{ id: string }>(
        `insert into drive_city_rules (city_id, customer_min_cents, business_cap_max_cents, order_min_cents, order_max_cents, max_miles, team_wait_min, created_by, reason, categories, blocked_subcategories)
         values ($1, $2, $3, $4, $5, $6, $7, $8::uuid, $9, $10::text[], $11::text[]) returning id::text`, [ciudad, x.a, x.b, x.d, x.e, x.f, x.g, s.id, m, K.categorias, K.bloqueadas])).rows[0]!.id;
      await auditar(c, { actor: s.id, action: "drive.limites", targetKind: "drive_city_rule", targetId: id, city: ciudad, before: { ...previo, ...previoCat },
        after: { id, clienteMin: x.a, topeMax: x.b, pedidoMin: x.d, pedidoMax: x.e, millasMax: x.f, esperaMin: x.g, categorias: K.categorias, bloqueadas: K.bloqueadas }, reason: m });   // lo validado, nunca el objeto que llegó (campos de más)
      return { ok: true as const, id };
    });
  } catch (e) {
    // 0424 · drive_city_rules_listas: una familia que no vende con pedido en la app o una subcategoría que no existe.
    if ((e as { hint?: string })?.hint === "drive_categorias") return no("Revisa las categorías: alguna no es del catálogo o no vende con pedido en la app.", "Check the categories: one is not in the catalog or does not sell with in-app orders.");
    throw e;
  }
}

/* ── El libro y el recobro ── */

/* Al aceptar una cotización (9dd-3, en la transacción que pasa la entrega a «created» con su precio): el costo y la propina al libro. La base pone los
   montos desde la entrega aceptada (nunca los de quien llama) y la propina tiene que ser la del pedido, entera. */
export async function anotarAceptada(c: Q, entrega: string): Promise<void> {
  for (const k of ["fee", "tip"] as const) {
    await c.query(`insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source) select d.id, d.city_id, $2, -1, $3, 'api' from drive_deliveries d where d.id = $1::bigint`,
      [entrega, k, `drive-${k}-${entrega}`]);
  }
}

/* El estado de dinero de un pedido: su cobro y lo que queda de la transferencia al negocio (lo transferido, menos lo que se llevaron las devoluciones
   estándar en proporción, menos lo que ya revirtió Drive). Lo mismo que Stripe deja revertir. */
async function cobroDe(c: Q, opId: string) {
  const p = (await c.query<{ id: string; pi: string; total: number; fee: number; status: string; estandar: number; todo: number; revertido: number; biz: string }>(
    `select p.id::text, p.stripe_payment_intent as pi, p.amount_cents as total, p.fee_cents as fee, p.status, p.business_id as biz,
            coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('pending', 'done') and not r.keep_transfer), 0)::int as estandar,
            coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('pending', 'done')), 0)::int as todo,
            coalesce((select sum(x.amount_cents) from drive_recoveries x where x.operation_id = p.operation_id and x.kind = 'reverse'), 0)::int as revertido
       from payments p where p.operation_id = $1::bigint and p.kind = 'full' and p.method = 'card' order by p.id desc limit 1`, [opId])).rows[0];
  if (!p) return null;
  // 0432 · Lo que queda de la transferencia lo dice la base (drive_transferencia_resta): también resta la parte del negocio de las devoluciones que pagó
  // To'Latino después de un recobro (refund_share), que ya salió (o va a salir) de esta transferencia.
  const restante = (await c.query<{ n: number }>(`select drive_transferencia_resta($1::bigint) as n`, [p.id])).rows[0]!.n;
  return { ...p, restante };
}

/* 23 dic (doordash-culpas, reglas 9 y 10) · Mercados: la segunda retención (el OK por más) es otro cobro. Lo que queda por devolver de ella y si algo sigue retenido. */
async function extraDe(c: Q, opId: string): Promise<{ resto: number; retenido: number }> {
  return (await c.query<{ resto: number; retenido: number }>(
    `select coalesce(sum(case when p.kind = 'extra' and p.status in ('captured', 'partially_refunded') then p.amount_cents
              - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('pending', 'done')), 0) else 0 end), 0)::int as resto,
            coalesce(sum(case when p.status = 'held' then coalesce(p.held_cents, p.amount_cents) else 0 end), 0)::int as retenido
       from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra') and p.method = 'card'`, [opId])).rows[0]!;
}
/* Quién paga qué si se cierra así, sin tocar nada: la MISMA cuenta de cerrarDrive (datosCierre + planCierre). `real`: en Mercados, lo que se va a cobrar si todavía está retenido. */
export async function previaCierre(c: Q, x: { entrega: string; cierre: Cierre; real?: number }): Promise<PlanCierre | null> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "drive" });
  const d = await entregaParaCerrar(c, x.entrega);
  if (!d) return null;
  const p = await cobroDe(c, d.op), e = await extraDe(c, d.op);
  if (!p) return null;
  const retenido = e.retenido > 0;
  return planCierre(x.cierre, datosCierre(d, retenido ? { ...p, total: Math.max(0, Math.round(x.real ?? 0)), todo: 0 } : p, { cobro: 0, cancelaPedido: false, extra: retenido ? 0 : e.resto }));
}
type EntregaCierre = { id: string; op: string; fee: number | null; tax: number | null; tip: number | null; status: string; aceptada: boolean; returned: boolean; cliente: number; absorbe: boolean; merc: boolean; detalle: string | null };
async function entregaParaCerrar(c: Q, entrega: string): Promise<EntregaCierre | undefined> {
  return (await c.query<EntregaCierre>(
    `select d.id::text, d.operation_id::text as op, d.fee_cents as fee, d.tax_cents as tax, d.tip_cents as tip, d.status, d.accepted_at is not null as aceptada,
            d.returned_at is not null as returned, s.customer_cents as cliente, drive_vuelta_absorbe(d.city_id, coalesce(d.returned_at, now())) as absorbe, o.kind = 'market_order' as merc, o.status_detail as detalle
       from drive_deliveries d join operation_drive_splits s on s.operation_id = d.operation_id join operations o on o.id = d.operation_id where d.id = $1::bigint`, [entrega])).rows[0];
}
const datosCierre = (d: EntregaCierre, p: { total: number; fee: number; restante: number; todo: number }, x: { cobro: number; cancelaPedido: boolean; extra: number }): DatosCierre => ({
  total: p.total, fee: p.fee, restante: p.restante, costo: (d.fee ?? 0) + (d.tax ?? 0), propina: d.tip ?? 0, tarifa: d.fee ?? 0, devuelto: p.todo, vuelta: d.returned,
  cobroDoorDash: x.cobro, cancelaPedido: x.cancelaPedido, vueltaAbsorbe: d.absorbe, extra: x.extra,
});

/* Lo que todavía se le puede devolver al cliente de un pedido, más lo ya pedido con esa llave (devolverOperacion lo descuenta). */
async function quedaPorDevolver(op: string, llave: string): Promise<number> {
  return (await qAcceso<{ n: number }>({ sistema: "drive" },
    `select coalesce(sum((case when p.status in ('captured', 'partially_refunded') then cobro_queda(p.id) else 0 end)
              + coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.idem_key = $2 || '-p' || p.id), 0)), 0)::int as n
       from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra')`, [op, llave])).rows[0]!.n;
}

export type CierreIn = { entrega: string; cierre: Cierre; cobroDoorDash?: number; cancelaPedido?: boolean; actorId: string | null; motivo: string };
/* El CIERRE de una entrega (lo llama 9dd-3 cuando DoorDash la termina, o el equipo): quién paga qué (planCierre), una vez por entrega (drive_closures).
   En la transacción: el cierre, los asientos del libro y los movimientos del recobro. Después, con sus llaves: la devolución al cliente (si toca) y el
   reverso en Stripe. Repetirlo no hace nada dos veces (lee el cierre y termina lo que falte). Con una cancelación que cancela el pedido, la devolución al
   cliente la hace ESTE cierre (9dd-3 no llama además a devolverAlCancelar). */
export async function cerrarDrive(x: CierreIn): Promise<{ ok: true; plan: PlanCierre | null; pendientes: number } | { ok: false; msg: Bi }> {
  if (typeof x?.entrega !== "string" || !ID.test(x.entrega) || !(x.cierre in CIERRE_BASE)) return no("Esa entrega no existe.", "That delivery does not exist.");
  const m = limpiarMotivo(x.motivo);
  if (m.length < 3 || m.length > 200) return no("Falta el motivo del cierre (de 3 a 200 letras).", "The closing reason is missing (3 to 200 characters).");
  const cobro = Math.max(0, Math.round(Number(x.cobroDoorDash) || 0));
  let r: { op: string; plan: PlanCierre | null; refund: number; conserva: boolean; cierre: Cierre };
  try {
    r = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "drive" }); // Seguridad · S-02 (0471)
      // El candado de la entrega (el libro y el recobro de la misma entrega van uno detrás del otro); lo congelado se lee después, sin candado.
      await c.query(`select id from drive_deliveries where id = $1::bigint for update`, [x.entrega]);
      const d = (await c.query<EntregaCierre>(
        `select d.id::text, d.operation_id::text as op, d.fee_cents as fee, d.tax_cents as tax, d.tip_cents as tip, d.status, d.accepted_at is not null as aceptada,
                d.returned_at is not null as returned, s.customer_cents as cliente, drive_vuelta_absorbe(d.city_id, coalesce(d.returned_at, now())) as absorbe,
                exists (select 1 from operations o where o.id = d.operation_id and o.kind = 'market_order') as merc,
                (select o.status_detail from operations o where o.id = d.operation_id) as detalle
           from drive_deliveries d join operation_drive_splits s on s.operation_id = d.operation_id where d.id = $1::bigint`, [x.entrega])).rows[0];
      if (!d) throw new Error("drive: sin entrega");
      // Revisión del 24 dic · Con una disputa viva (o perdida: el banco ya le dio el dinero), un pedido perdido no se devuelve además por aquí. Se vuelve a mirar en CADA intento, también el del
      // barrido: pudo llegar después de decidir. Si el negocio la gana, el barrido termina; si no, el equipo de dinero tiene su alerta (drive-despacho › avisarAtascada).
      if (x.cierre === "perdido" && (await c.query(`select 1 from payments p join disputes x on x.payment_id = p.id where p.operation_id = $1::bigint and x.status in ('needs_response', 'under_review', 'lost', 'accepted') limit 1`, [d.op])).rowCount) throw Object.assign(new Error("drive: en disputa"), { hint: "drive_disputa" });
      const ya = (await c.query<{ closing: string; refund: number; keep: boolean }>(`select closing, customer_refund_cents as refund, keep_transfer as keep from drive_closures where delivery_id = $1::bigint`, [d.id])).rows[0];
      if (ya) return { op: d.op, plan: null, refund: ya.refund, conserva: ya.keep, cierre: CIERRE_DE[ya.closing]! };
      // 23 dic (doordash-culpas, regla 5) · Con el pedido ya decidido por el equipo, el cierre es ese y ningún otro.
      const decidido = CULPA_DE[d.detalle ?? ""];
      if (decidido && decidido !== x.cierre) throw Object.assign(new Error("drive: otra decisión"), { hint: "drive_decidido" });
      const p = await cobroDe(c, d.op);
      const extra = await extraDe(c, d.op);
      // Regla 10 · Un pedido perdido o que falló por el cliente se cierra con todo cobrado: con algo retenido, todavía no.
      if ((x.cierre === "perdido" || x.cierre === "culpa_cliente") && extra.retenido > 0) throw Object.assign(new Error("drive: algo sigue retenido"), { hint: "drive_sin_cobro" });
      // A-1 · Un pedido del mercado se cobra al final: si el viaje se cancela (sin costo de DoorDash) con el dinero solo retenido, el cierre se anota igual (el
      // crédito al libro) y no hay nada que devolver ni recobrar; lo retenido sigue con el pedido, o lo suelta quien lo cancela (lib/pedido-cancelar.ts).
      const retenido = p?.status === "held" && d.merc && cobro === 0 && x.cierre.startsWith("cancela_");
      if (!p || !(retenido || ["captured", "partially_refunded", "refunded"].includes(p.status))) throw Object.assign(new Error("drive: sin cobro"), { hint: "drive_sin_cobro" });
      const costo = (d.fee ?? 0) + (d.tax ?? 0);
      const plan = planCierre(x.cierre, datosCierre(d, retenido ? { total: 0, fee: 0, restante: 0, todo: p.todo } : p, { cobro, cancelaPedido: !!x.cancelaPedido, extra: extra.resto }));
      await c.query(
        `insert into drive_closures (delivery_id, operation_id, city_id, closing, doordash_kept_cents, order_cancelled, customer_refund_cents, keep_transfer, created_by, reason)
         select d.id, d.operation_id, d.city_id, $2, $3, $4, $5, $6, $7::uuid, $8 from drive_deliveries d where d.id = $1::bigint`,
        [d.id, CIERRE_BASE[x.cierre], x.cierre.startsWith("cancela_") ? Math.min(cobro, costo + (d.tip ?? 0)) : 0, !!x.cancelaPedido, plan.cliente, plan.conserva, x.actorId, m]);
      for (const a of plan.libro) {
        await c.query(`insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source, created_by) select d.id, d.city_id, $2, $3, $4, 'system', $5::uuid from drive_deliveries d where d.id = $1::bigint`,
          [d.id, a.kind, a.centavos, `drive-${a.kind}-${d.id}`, x.actorId]);
      }
      const mov = async (kind: "reverse" | "carry", n: number, idem: string) => {
        if (n > 0) await c.query(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason, created_by) select d.id, d.city_id, d.business_id, d.operation_id, $2, $3, $4, $5, $6::uuid from drive_deliveries d where d.id = $1::bigint`,
          [d.id, kind, n, idem, m, x.actorId]);
      };
      await mov("reverse", plan.reverso, `drive-rev-${d.op}`);
      await mov("carry", plan.deuda, `drive-carry-${d.id}`);
      return { op: d.op, plan, refund: plan.cliente, conserva: plan.conserva, cierre: x.cierre };
    });
  } catch (e) {
    const h = (e as { hint?: string })?.hint;
    if ((e as Error)?.message === "drive: sin entrega") return no("Esa entrega no existe.", "That delivery does not exist.");
    if (h === "drive_sin_cobro") return no("El pedido no tiene un cobro hecho con tarjeta.", "The order has no completed card charge.");
    if (h === "drive_disputa") return no("El cliente abrió una disputa con su banco por este pedido: el dinero lo resuelve la disputa.", "The customer opened a dispute with their bank for this order: the dispute settles the money.");
    if (h === "drive_decidido") return no("Ese pedido ya se decidió de otra manera. Actualiza la pantalla para ver cómo quedó.", "That order was already decided differently. Refresh the screen to see how it ended.");
    if (h === "drive_cierre") return no("Ese cierre no cuadra con cómo terminó la entrega.", "That closing does not match how the delivery ended.");
    if (h === "drive_recobro") return no("No se puede recobrar al negocio más de lo que DoorDash cobró.", "The business can't be charged more than DoorDash charged.");
    throw e;
  }
  // Devolución estándar (cancelaciones): primero la devolución, que se lleva lo del negocio en proporción; después el recobro (todo deuda: ya no queda
  // transferencia). Pedido perdido: primero el reverso (el negocio paga la entrega con lo que le queda), después la devolución que paga To'Latino.
  // Revisión del 24 dic · Un pedido perdido devuelve TODO lo que queda: si alguien devolvió una parte por otro lado mientras tanto, se pide el resto (pedir de más no devolvería nada).
  if (r.cierre === "perdido" && r.refund > 0) r.refund = Math.min(r.refund, await quedaPorDevolver(r.op, `drive-dev-${x.entrega}`));
  const kinds = r.cierre === "perdido" ? ["full", "extra"] : ["full"];
  // S-98 · Lo que el banco ya le devolvió a quien pagó no vuelve a salir: del cierre sale solo el resto (con lo que ya salió con esta misma llave).
  const b = (await qAcceso<{ banco: number; cabe: number }>({ sistema: "drive-cierre" }, `select coalesce(sum(cobro_al_banco(p.id)), 0)::int as banco,
      coalesce(sum(case when cobro_en_disputa(p.id) then p.amount_cents else cobro_queda(p.id) + coalesce((select sum(x.amount_cents) from refunds x where x.payment_id = p.id and x.status in ('pending', 'done') and x.idem_key = 'drive-dev-' || $2 || '-p' || p.id), 0) end), 0)::int as cabe
      from payments p where p.operation_id = $1::bigint and p.kind = any($3::text[]) and p.status in ('captured', 'partially_refunded', 'refunded')`, [r.op, x.entrega, kinds])).rows[0]!;
  const toca = b.banco > 0 ? Math.min(r.refund, b.cabe) : r.refund;
  const devolver = async () => (toca <= 0 ? { ok: true as const }
    : r.cierre === "cancela_negocio" ? devolverOperacion({ opId: r.op, centavos: toca, kinds: ["full"], por: "business", actorId: x.actorId, motivo: m, idem: `drive-dev-${x.entrega}`, conservar: r.conserva, delCierre: !r.conserva })
    : devolverOperacion({ opId: r.op, centavos: toca, kinds, por: "policy", actorId: x.actorId, motivo: m, idem: `drive-dev-${x.entrega}`, conservar: r.conserva, delCierre: !r.conserva }));
  let d1: Awaited<ReturnType<typeof devolver>> = { ok: true };
  if (!r.conserva) d1 = await devolver();
  const e = await ejecutarRecobrosDrive(r.op);
  if (r.conserva) d1 = await devolver();
  // S-98 · El banco tiene una disputa: no salió nada. Nadie la repite solo, así que la ve el equipo de dinero, una vez.
  if (!d1.ok && "disputa" in d1 && d1.disputa) await (await import("./dinero-alertas")).alertar("refund_stuck", `disputa:drive-dev-${x.entrega}`, { monto: toca, negocio: null, ciudad: null, detalle: {
    es: `DoorDash cerró una entrega y al cliente le tocaban ${(toca / 100).toFixed(2)} USD, pero el banco tiene una disputa de ese cobro: no se le devolvió nada. Cuando el banco la cierre, mira si todavía falta algo.`,
    en: `DoorDash closed a delivery and the customer was due ${(toca / 100).toFixed(2)} USD, but the bank has a dispute on that charge: nothing was refunded. Once the bank closes it, check whether anything is still owed.` } }).catch(() => undefined);
  if (!d1.ok) return { ok: false, msg: d1.msg };
  return { ok: true, plan: r.plan, pendientes: e.pendientes };
}

/* Manda a Stripe lo que falta del recobro de un pedido (reversos y devoluciones al negocio sin «hecho»), cada uno con su llave. Un «no» definitivo queda
   anotado (failed con su código) y NO se repite solo: el equipo de dinero lo ve en drive_recobro_pedido (pendientes). Sin respuesta, se repite.
   M1 · Pasadas HORAS_LLAVE_DRIVE desde que se anotó el movimiento, Stripe puede haber olvidado la llave (24 h): repetir con ella podría revertir dos veces.
   Desde ahí, ANTES de mandar, se le pregunta a Stripe por el dato propio (metadata tl_drive, pasarela.buscarRecobroDrive): si salió, queda hecho con su id;
   si no, se manda con la llave de esa ventana (<llave>-v<n>); si la consulta no contesta, se espera al próximo barrido; con más de uno, lo ve el equipo. */
/* 0432 (9dd-6, cuarta revisión) · También la PARTE DEL NEGOCIO de una devolución que pagó To'Latino después de un recobro (refund_share, anotada con su
   devolución en cobros › anotarDevolucionPago): un reverso más de la transferencia de ESE cobro, con su llave, y SOLO cuando su devolución quedó hecha (o
   resuelta a mano: el cliente tiene su dinero); la de una devolución en camino espera y la de una fallida no se manda nunca. Un «no» definitivo de Stripe
   (la transferencia ya no alcanza, la cuenta sin saldo) alerta al equipo de dinero, una vez (transfer_reversal_stuck, sujeto «drive-parte:<id>»): queda
   del lado del negocio; al cliente no le toca nada. */
export const HORAS_LLAVE_DRIVE = 20;
/* 0432 · La parte del negocio de una devolución, anotada por cobros › anotarDevolucionPago en SU transacción (la que anota la devolución, con el candado
   del cobro): el único sitio que la escribe. La base comprueba que va con su devolución, su proporción y lo que queda de la transferencia. */
export async function anotarParteDevolucion(c: Q, x: { entrega: string; devolucion: string; centavos: number; credito?: number; actorId: string | null }): Promise<void> {
  if (x.centavos > 0) await c.query(
    `insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason, created_by, refund_id)
     select d.id, d.city_id, d.business_id, d.operation_id, 'refund_share', $2, $3, $4, $5::uuid, $6::bigint from drive_deliveries d where d.id = $1::bigint`,
    [x.entrega, x.centavos, `drive-parte-${x.devolucion}`, `Parte del negocio de la devolución ${x.devolucion}`, x.actorId, x.devolucion]);
  // Lo que de su parte YA se le cobró por una devolución que Stripe dio por fallida (parte huérfana): cuenta para esta y no pasa por Stripe.
  if ((x.credito ?? 0) > 0) await c.query(
    `insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason, created_by, refund_id)
     select d.id, d.city_id, d.business_id, d.operation_id, 'share_credit', $2, $3, $4, $5::uuid, $6::bigint from drive_deliveries d where d.id = $1::bigint`,
    [x.entrega, x.credito, `drive-credito-${x.devolucion}`, `Parte ya cobrada por una devolución fallida: cuenta para la devolución ${x.devolucion}`, x.actorId, x.devolucion]);
}
/* 0432 · Lo que cobros › cerrarDevolucionPago llama cuando una devolución que pagó To'Latino quedó hecha: manda lo que falte del recobro de ese pedido (su
   parte incluida). Sin persona detrás: es el mismo barrido, antes. */
export async function mandarPartesDevolucion(opId: string): Promise<void> { await ejecutarRecobrosDrive(opId); }
export async function ejecutarRecobrosDrive(opId: string, o: { horasLlave?: number } = {}): Promise<{ hechos: number; pendientes: number }> {
  const H = o.horasLlave ?? HORAS_LLAVE_DRIVE;
  // 0432 · La parte de una devolución es un reverso más (de la transferencia del cobro de SU devolución): aquí va como 'reverse', con su marca (parte).
  const R = (await qAcceso<{ id: string; kind: "reverse" | "return"; parte: boolean; n: number; idem: string; horas: number; ultimo: string | null; pi: string | null; acct: string | null; biz: string | null; city: string | null }>({ sistema: "drive" }, 
    `select r.id::text, case when r.kind = 'refund_share' then 'reverse' else r.kind end as kind, r.kind = 'refund_share' as parte, r.amount_cents as n, r.idem_key as idem, extract(epoch from now() - r.created_at)::float8 / 3600 as horas,
            (select x.code from drive_recovery_results x where x.recovery_id = r.id order by x.id desc limit 1) as ultimo,
            case when r.kind = 'refund_share' then (select p.stripe_payment_intent from refunds k join payments p on p.id = k.payment_id where k.id = r.refund_id)
                 else (select p.stripe_payment_intent from payments p where p.operation_id = r.operation_id and p.kind = 'full' and p.method = 'card' order by p.id desc limit 1) end as pi,
            coalesce(operacion_cuenta_cobro(r.operation_id), (select k.cuenta from negocio_cuenta_cobro(r.business_id) k)) as acct, r.business_id as biz, r.city_id as city
       from drive_recoveries r
      where r.operation_id = $1::bigint and (r.kind in ('reverse', 'return') or (r.kind = 'refund_share' and exists (select 1 from refunds k where k.id = r.refund_id and (k.status = 'done' or k.manual_at is not null))))
        and not exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done') order by r.id`, [opId])).rows;
  let hechos = 0, pendientes = 0;
  const hecho = (id: string, sid: string) => db().query(`insert into drive_recovery_results (recovery_id, outcome, stripe_id) values ($1::bigint, 'done', $2)`, [id, sid]).catch(yaHecho);
  // La parte de una devolución que Stripe no dejó revertir: el equipo de dinero lo sabe (una vez por parte); hecha después, su alerta se cierra sola.
  const noSePudo = async (r: (typeof R)[number], codigo: string) => {
    if (!r.parte) return;
    await (await import("./dinero-alertas")).alertar("transfer_reversal_stuck", `drive-parte:${r.id}`, { monto: r.n, negocio: r.biz, ciudad: r.city, detalle: {
      es: `To'Latino le devolvió al cliente un pedido con un recobro de DoorDash y al negocio le tocaban ${usd(r.n)} de esa devolución: Stripe no dejó revertirlos de su transferencia (${codigo}). El cliente ya tiene su dinero. Quedan a cargo del negocio: cóbraselos (o perdónalos) y marca esta alerta resuelta.`,
      en: `To'Latino refunded the customer an order with a DoorDash recovery and the business owed ${usd(r.n)} of that refund: Stripe did not allow reversing it from its transfer (${codigo}). The customer already has the money. It stays on the business's side: collect it (or forgive it) and mark this alert resolved.` } }).catch(() => undefined);
  };
  for (const r of R) {
    if (r.ultimo && !SIN_RESPUESTA.has(r.ultimo)) { await noSePudo(r, r.ultimo); pendientes++; continue; }
    const meta = { tl_drive: r.idem, operation_id: opId }, grupo = `drive-op-${opId}`;
    let llave = r.idem;
    if (r.horas >= H && (r.kind === "reverse" ? r.pi : r.acct)) {
      const b = await pasarela.buscarRecobroDrive(r.idem, r.kind === "reverse" ? { pi: r.pi! } : { grupo, cuenta: r.acct! }).catch(() => ({ ok: false as const }));
      if (!b.ok) { pendientes++; continue; }                       // la consulta no contestó: el próximo barrido vuelve a preguntar
      if ("varios" in b) { await db().query(`insert into drive_recovery_results (recovery_id, outcome, code) values ($1::bigint, 'failed', 'varios_en_stripe')`, [r.id]); pendientes++; continue; }
      if (b.hallado) { await hecho(r.id, b.hallado.id); hechos++; continue; }
      llave = `${r.idem}-v${H > 0 ? Math.floor(r.horas / H) : 1}`;
    }
    const g = r.kind === "reverse"
      ? (r.pi ? await pasarela.revertirCobro(r.pi, r.n, llave, meta).catch(() => ({ ok: false as const, id: undefined, codigo: "error" })) : { ok: false as const, id: undefined, codigo: "sin_cobro" })
      : (r.acct ? await pasarela.transferir({ centavos: r.n, destino: r.acct, grupo, idem: llave, meta }).catch(() => ({ ok: false as const, id: undefined, codigo: "error" })) : { ok: false as const, id: undefined, codigo: "sin_cuenta" });
    if (g.ok && g.id) { await hecho(r.id, g.id); hechos++; }
    else {
      await db().query(`insert into drive_recovery_results (recovery_id, outcome, code) values ($1::bigint, 'failed', left($2, 60))`, [r.id, String(g.codigo ?? "error")]); pendientes++;
      if (!SIN_RESPUESTA.has(String(g.codigo ?? "error"))) await noSePudo(r, String(g.codigo ?? "error").slice(0, 60));
    }
  }
  // La carrera con el webhook: Stripe pudo dar por FALLIDA la devolución mientras su parte iba en vuelo (el aviso de la fallida no la vio hecha todavía).
  // Con una parte recién hecha se mira otra vez: si su devolución quedó fallida, la alerta de la parte huérfana (el mismo sujeto: una sola).
  if (hechos > 0 && R.some((r) => r.parte)) {
    const huerfanas = (await db().query<{ dev: string; biz: string | null; city: string | null }>(
      `select r.refund_id::text as dev, r.business_id as biz, r.city_id as city from drive_recoveries r join refunds k on k.id = r.refund_id
        where r.operation_id = $1::bigint and r.kind = 'refund_share' and k.status = 'failed' and k.manual_at is null
          and exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done')`, [opId]).catch(() => ({ rows: [] }))).rows;
    for (const h of huerfanas) await parteDeFallida({ id: h.dev, biz: h.biz, city: h.city });
  }
  return { hechos, pendientes };
}
/* El barrido: los pedidos con un recobro sin respuesta de Stripe (o que el proceso no llegó a mandar). */
export async function reintentarRecobrosDrive(limite = 100): Promise<number> {
  // Dos lecturas, cada una por su índice parcial (drive_recoveries_por_mandar y, 0432, drive_recoveries_parte_por_mandar).
  const ops = [...(await db().query<{ op: string }>(
    `select distinct r.operation_id::text as op from drive_recoveries r
      where r.kind in ('reverse', 'return') and r.created_at < now() - interval '2 minutes'
        and not exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done') limit $1`, [limite])).rows,
    ...(await db().query<{ op: string }>(
    `select distinct r.operation_id::text as op from drive_recoveries r
      where r.kind = 'refund_share' and r.created_at < now() - interval '2 minutes'
        and exists (select 1 from refunds k where k.id = r.refund_id and (k.status = 'done' or k.manual_at is not null))
        and not exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done') limit $1`, [limite])).rows]
    .filter((o, i, A) => A.findIndex((z) => z.op === o.op) === i);
  let n = 0;
  for (const o of ops) n += (await ejecutarRecobrosDrive(o.op)).hechos;
  return n;
}

/* Culpa de DoorDash con el pedido ENTREGADO (lo que llegó mal o incompleto por el Dasher, §4.8): Ayuda devuelve al cliente lo que toque y lo paga
   To'Latino (sin tocar lo del negocio, que ya pagó la entrega) y lo reclama a DoorDash. Solo después del cierre «entregado» con su recobro. */
export async function devolverCulpaDoorDash(x: { entrega: string; centavos: number; actorId: string; motivo: string; idem: string }): Promise<{ ok: true } | { ok: false; msg: Bi; enCamino?: true; otra?: true }> {
  const m = limpiarMotivo(x.motivo), n = Math.round(Number(x.centavos));
  if (!ID.test(String(x.entrega)) || !(n > 0) || m.length < 3 || m.length > 200 || typeof x.idem !== "string" || !/^[A-Za-z0-9-]{3,80}$/.test(x.idem) || typeof x.actorId !== "string") return no("Revisa el monto y el motivo.", "Check the amount and the reason.");
  const k = (await db().query<{ op: string; closing: string; uid: string }>(`select k.operation_id::text as op, k.closing, o.user_id::text as uid from drive_closures k join operations o on o.id = k.operation_id where k.delivery_id = $1::bigint`, [x.entrega])).rows[0];
  if (!k || k.closing !== "delivered") return no("Esto es para un pedido que DoorDash entregó.", "This is for an order DoorDash delivered.");
  // Nadie del equipo se devuelve dinero a sí mismo (equipoNoActuaSobreSuPersona).
  if (await esSuPersona(db(), x.actorId, k.uid)) return no("Ese pedido es tuyo: lo resuelve otra persona del equipo.", "That order is yours: someone else on the team handles it.");
  const d = await devolverOperacion({ opId: k.op, centavos: n, kinds: ["full", "extra"], por: "admin", actorId: x.actorId, motivo: m, idem: `drive-ayuda-${x.idem}`, conservar: true });
  if (!d.ok) return d;
  await db().query(`insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source, created_by, note) select d.id, d.city_id, 'absorbed', $2, $3, 'staff', $4::uuid, $5 from drive_deliveries d where d.id = $1::bigint`,
    [x.entrega, n, `drive-ayuda-${x.idem}`, x.actorId, m]).catch(yaHecho);
  return { ok: true };
}

/* 23 dic (doordash-culpas, regla 12) · Si el proceso cae (o Stripe no contesta) entre la devolución de Ayuda y su nota, el barrido escribe lo que To'Latino absorbió: una nota por
   toque (la llave sin «-p<cobro>»), con lo que de verdad salió o va en camino. */
export async function anotarAbsorbidoAyuda(): Promise<number> {
  return (await qAcceso({ sistema: "drive" },
    `insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source, created_by, note)
     select x.entrega, x.city_id, 'absorbed', x.n, x.llave, 'staff', x.actor, x.nota
       from (select k.delivery_id as entrega, k.city_id, regexp_replace(r.idem_key, '-p[0-9]+$', '') as llave, sum(r.amount_cents)::int as n, (array_agg(r.actor_id))[1] as actor, left(min(r.reason), 200) as nota
               from drive_closures k join payments p on p.operation_id = k.operation_id join refunds r on r.payment_id = p.id
              where k.closing = 'delivered' and r.idem_key like 'drive-ayuda-%' and r.keep_transfer and r.status = 'done' group by 1, 2, 3
              having max(r.created_at) < now() - interval '10 minutes') x
      where not exists (select 1 from drive_ledger l where l.idem_key = x.llave)
        and not exists (select 1 from refunds r2 where r2.status = 'pending' and r2.idem_key like 'drive-ayuda-%' and regexp_replace(r2.idem_key, '-p[0-9]+$', '') = x.llave)`)).rowCount ?? 0;
}

/* 1515 · Lo que To'Latino le repuso a un negocio por un reclamo ganado que fue culpa de DoorDash: un gasto que se le pide. Con llave propia, aparte de la de Ayuda: el crédito que DoorDash dé por ella no
   vuelve otra vez al negocio, que ya está completo. */
export async function anotarReclamoDoorDash(c: Q, x: { entrega: string; reclamo: string; centavos: number; actorId: string; nota: string }): Promise<void> {
  await c.query(`insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source, created_by, note) select d.id, d.city_id, 'absorbed', $2, $3, 'staff', $4::uuid, $5 from drive_deliveries d where d.id = $1::bigint`,
    [x.entrega, x.centavos, `drive-reclamo-${x.reclamo}`, x.actorId, x.nota.slice(0, 200)]);
}

/* Un crédito de DoorDash por una entrega ya cerrada (su reporte o soporte; 9dd-3/9dd-6 lo conectan): al libro, con su referencia. Si la entrega llegó y
   To'Latino ya devolvió al cliente por culpa del Dasher, o si el Dasher la PERDIÓ (§4.8, M7: el negocio pagó la entrega y To'Latino devolvió al
   cliente), lo que el negocio cubrió de su bolsillo se le devuelve (una transferencia, devolverAlNegocio: N menos lo ya devuelto). En lo demás (vuelta,
   cancelaciones) el crédito se queda con To'Latino, que fue quien pagó. */
export async function creditoDoorDash(x: { entrega: string; centavos: number; ref: string; actorId: string | null }): Promise<{ ok: true; alNegocio: number; ya?: true } | { ok: false; msg: Bi }> {
  const n = Math.round(Number(x.centavos));
  // 23 dic (doordash-culpas, regla 13) · La referencia de DoorDash vale una vez en todo To'Latino, sin distinguir mayúsculas.
  x = { ...x, ref: typeof x.ref === "string" ? x.ref.trim().toUpperCase() : "" };
  if (!ID.test(String(x.entrega)) || !(n > 0) || typeof x.ref !== "string" || !/^[A-Za-z0-9-]{3,80}$/.test(x.ref)) return no("Revisa el crédito.", "Check the credit.");
  let op = "", alNegocio = 0, ya: { entrega: string; n: number; num: string | null } | undefined;
  try {
    await tx(async (c) => {
      await c.query(`select id from drive_deliveries where id = $1::bigint for update`, [x.entrega]);
      const k = (await c.query<{ op: string; closing: string; costo: number; cliente: number; ayuda: number; tomado: number; devuelto: number }>(
        `select k.operation_id::text as op, k.closing, d.fee_cents + d.tax_cents as costo, s.customer_cents as cliente,
                coalesce((select sum(l.amount_cents) from drive_ledger l where l.delivery_id = d.id and l.kind = 'absorbed' and l.idem_key like 'drive-ayuda-%'), 0)::int as ayuda,
                coalesce((select sum(r.amount_cents) from drive_recoveries r where r.operation_id = d.operation_id and r.kind = 'reverse'), 0)::int as tomado,
                coalesce((select sum(r.amount_cents) from drive_recoveries r where r.operation_id = d.operation_id and r.kind = 'return'), 0)::int as devuelto
           from drive_closures k join drive_deliveries d on d.id = k.delivery_id join operation_drive_splits s on s.operation_id = d.operation_id
          where k.delivery_id = $1::bigint`, [x.entrega])).rows[0];
      if (!k) throw Object.assign(new Error("drive: sin cierre"), { hint: "drive_sin_cierre" });
      op = k.op;
      const nuevo = (await c.query(`insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source, created_by, note) select d.id, d.city_id, 'credit', $2, $3, 'report', $4::uuid, $5 from drive_deliveries d where d.id = $1::bigint returning id`,
        [x.entrega, n, `drive-dd-credit-${x.ref}`, x.actorId, `DoorDash ${x.ref}`])).rowCount;
      if (!nuevo) ya = (await c.query<{ entrega: string; n: number; num: string | null }>(`select l.delivery_id::text as entrega, l.amount_cents as n, o.number as num from drive_ledger l left join operations o on o.id = l.operation_id where l.idem_key = $1`, [`drive-dd-credit-${x.ref}`])).rows[0];
      // El mismo crédito otra vez (su llave ya estaba): ya se hizo; no se devuelve ni se dice que se devolvió.
      if (nuevo && ((k.closing === "delivered" && k.ayuda > 0) || k.closing === "lost")) {
        alNegocio = devolverAlNegocio(n, k.costo, k.cliente, k.tomado, k.devuelto);
        // Entregado: el crédito corresponde al reembolso de Ayuda por culpa del Dasher; al negocio nunca vuelve más de lo que se le devolvió al cliente.
        if (k.closing === "delivered") alNegocio = Math.min(alNegocio, Math.max(0, k.ayuda - k.devuelto));
        if (alNegocio > 0) await c.query(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason, created_by) select d.id, d.city_id, d.business_id, d.operation_id, 'return', $2, $3, $4, $5::uuid from drive_deliveries d where d.id = $1::bigint`,
          [x.entrega, alNegocio, `drive-dd-ret-${x.ref}`, `Crédito de DoorDash ${x.ref}`, x.actorId]);
      }
    });
  } catch (e) {
    const h = (e as { hint?: string })?.hint;
    if (h === "drive_sin_cierre") return no("Esa entrega todavía no se cerró.", "That delivery has not been closed yet.");
    if (h === "drive_libro") return no("DoorDash no devuelve más de lo que cobró.", "DoorDash doesn't credit more than it charged.");
    throw e;
  }
  if (ya && (ya.entrega !== x.entrega || ya.n !== n)) return no(`Esa referencia de DoorDash ya está anotada en el pedido ${ya.num ?? "—"} por ${usd(ya.n)}. Revisa el número y el monto.`, `That DoorDash reference is already recorded on order ${ya.num ?? "—"} for ${usd(ya.n)}. Check the number and the amount.`);
  if (ya) return { ok: true, alNegocio: 0, ya: true };
  if (alNegocio > 0) await ejecutarRecobrosDrive(op);
  return { ok: true, alNegocio };
}
