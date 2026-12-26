import "server-only";
import type { PoolClient } from "pg";
import { FOTO_EVENTO } from "./foto-se-ve";
import { firmarQR, matrizQR } from "./boletos-qr";
import { validarCodigo, normalizarCodigo } from "./codigos-evt";
import { comision, type Suelta } from "./cobros";
import { valores } from "./config";
import { dispositivo } from "./cuenta";
import { db, tx } from "./db";
import { ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { ENTORNO } from "./entorno";
import { textoParteFuera } from "./partes-vivas";
import { bi, diaCorto, dinero, estadoOrden, hora, sumarDias, valeL, type Bi, type EstadoOrden } from "./evt-comun";
import { pasarela } from "./pagos/pasarela";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { decirEquipo, INICIO_BOLETO, NOTA_EQUIPO, type NotaEquipo } from "./boletos-ventana";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { guardia } from "./guardia-retencion";
import { nadaSalio } from "./deposito-comun";

/* 6c · Boletos, mesas, extras y códigos: apartar, comprar en nuestra hoja, el boleto y Mis boletos (fase6-eventos.md §3 y §4 6c).
   El servidor decide TODO: precio, existencias, apartado, código, comisión y quién ve qué. El teléfono manda ids y cantidades
   (BoletosIn no trae montos: guardián dineroDelServidor) y muestra lo que vuelve.
   - Existencias sin sobreventa: apartar = una transacción con `update … set held_n = held_n + q where … and sold_n + held_n + q <= quantity`
     (y lo mismo en mesas, extras y el código); si una fila no alcanza, nada se aparta. El check de la tabla es la última barrera
     (guardián boletosSinSobreventa). Agotado es derivado.
   - El apartado vence a evt_apartado_min (Configuración): el barrido lo suelta (vencerApartados) y toda lectura suelta antes los
     vencidos de esa fecha; el contador de la pantalla es solo pantalla (guardián apartadoLoLlevaElServidor).
   - Comprar: candado del apartado (doble toque = una sola orden) → apartado vivo (o se aparta otra vez; si ya no hay: «Se acabaron
     mientras pagabas. No se cobró nada.») → AUTORIZAR la tarjeta (retenerPlataforma, captura manual, idempotente por apartado +
     tarjeta) → se anota la autorización en el apartado → transacción: held → sold, la orden B-…, los boletos con su comisión de
     fee_rules «bol» (5 % + $1 por boleto, sale de lo del organizador: el precio que ve el cliente es el total) → CAPTURAR. Si la captura
     falla: los boletos se anulan, la existencia vuelve y se libera la autorización (guardián nadaSeCobraSinBoleto).
   - El dinero queda en la plataforma (transfer_group = el evento); al organizador se le transfiere después de la fecha (6e).
   - Nadie ve los boletos de otro: toda lectura del cliente va por su user_id; el panel, por su negocio; el admin, por su permiso. */
type Q = Pick<PoolClient, "query">;
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, NUM_B = /^B-\d{1,10}$/, CODIGO_BOL = /^TL-[A-HJ-NP-Z2-9]{3}-[2-9]{4}$/;
export { NUM_B, CODIGO_BOL };
class NoBol extends Error { constructor(public msg: Bi, public extra: Record<string, unknown> = {}) { super(msg.es); } }
const no = (es: string, en: string, extra: Record<string, unknown> = {}) => new NoBol({ es, en }, extra);
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; vencido?: true; tarjeta?: true; agotado?: true; entrar?: true; codigo?: "modo" };

/* Lo que manda el teléfono: ids y cantidades. Nunca precios ni totales. */
export type BoletosIn = { fecha: string; boletos: { id: string; q: number }[]; mesa: string | null; extras: string[]; codigo: string | null };
type Linea = { k: "t" | "m" | "a"; id: string; q: number; unit: number; n: Bi; seats?: number };

/* ── La venta de una fecha: qué se puede hacer ahora (lo decide el servidor) ── */
export type EstadoVenta = "abierta" | "pausada" | "cerrada" | "pasado" | "free" | "sin_cobros";
type FilaVenta = {
  eid: string; slug: string; title: Bi; est: string; entry: string; biz: string; bname: string; mpp: number | null; edad: number; fid: string; ldate: string; city: string; tz: string;
  listable: boolean; dst: string; pasado: boolean; cerrada: boolean; pro: boolean; cuenta: string | null; h0: number; hasta: string; img: string | null; dark: boolean; venue: string;
  kind: "single" | "series" | "span"; span: number; inicio: string;
};
export async function filaVenta(q: Q, fecha: string): Promise<FilaVenta | null> {
  return (await q.query<FilaVenta>(
    `select e.id::text as eid, e.slug, e.title, e.status as est, e.entry, b.id as biz, b.name as bname, e.max_per_person as mpp, e.min_age as edad, d.id::text as fid,
            d.local_date::text as ldate, d.city_id as city, ci.timezone as tz, d.listable, d.status as dst, d.ends_at <= now() as pasado, bol_venta_hasta(e, d) <= now() as cerrada,
            coalesce(st.plan, 'free') = 'pro' as pro, (select k.cuenta from negocio_cuenta_cobro(b.id) k where k.cobra) as cuenta,
            (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0,
            to_char(bol_venta_hasta(e, d) at time zone ci.timezone, 'FMHH12:MI AM') as hasta, f.dark,
            case when e.venue_mode = 'other' then e.venue_name else b.name end as venue, e.kind, e.span_days as span, e.start_date::text as inicio,
            ${FOTO_EVENTO("e")} as img
       from event_dates d join events e on e.id = d.event_id join businesses b on b.id = e.business_id join cities ci on ci.id = d.city_id join event_formats f on f.key = e.format
       left join business_stats_cache st on st.business_id = b.id
      where d.id = $1::bigint`, [fecha])).rows[0] ?? null;
}
/* Free (§6 #5): el módulo Eventos con boletos es Pro. Cobros: cuenta de cobro habilitada y sin pagos retenidos, del modo que corre
   (simulada solo en el sandbox; real solo con la clave de Stripe). */
export function estadoDe(v: FilaVenta): EstadoVenta | null {
  if (!v.listable || v.dst !== "scheduled" || v.entry !== "tickets") return null;
  // 6f · Un evento de varios días vende en su ancla (el último día): las demás fechas no venden por sí solas.
  if (v.kind === "span" && v.ldate !== sumarDias(v.inicio, v.span - 1)) return null;
  if (v.pasado) return "pasado";
  if (v.est === "paused") return "pausada";
  if (v.est !== "live") return null;
  if (v.cerrada) return "cerrada";
  if (!v.pro) return "free";
  if (!pasarela.cuentaUsable(v.cuenta)) return "sin_cobros"; // 9 dic (modo por cuenta) · la simulada fuera de producción aunque haya clave
  return "abierta";
}
export function textoVenta(e: EstadoVenta, hasta: string, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return e === "pausada" ? E2("El organizador pausó la venta por ahora. Los que compraron entran igual.", "The organizer paused sales for now. Those who bought still get in.")
    : e === "cerrada" ? E2(`La venta en línea cerró (${hasta}). En la puerta no se venden boletos.`, `Online sales closed (${hasta}). No tickets are sold at the door.`)
    : e === "pasado" ? E2("Este evento ya terminó.", "This event has ended.")
    : e === "free" || e === "sin_cobros" ? E2("El organizador todavía no vende boletos en To'Latino.", "The organizer does not sell tickets on To'Latino yet.")
    : "";
}

/* ── La pantalla de boletos (APP-EVT-BOLETOS) ── */
export type PantallaBoletos = {
  evento: { id: string; slug: string; title: string; dia: string; h0: number; venue: string; img: string | null; dark: boolean; edad: number; org: string };
  fecha: string; estado: EstadoVenta; aviso: string; apartadoMin: number; maxOrden: number; maxPersona: number; yaTengo: number; conCodigos: boolean;
  tipos: { id: string; n: string; s: string; p: number; quedan: number; vale: string }[];
  mesas: { id: string; z: string; seats: number; min: number; dep: number; quedan: number }[];
  extras: { id: string; n: string; s: string; p: number; mesa: boolean; quedan: number | null }[];
  vivo: string | null; // un apartado vivo de esta persona para esta fecha (volver a pagar)
  /* 6f · Varios días: «VIE 20 NOV – DOM 22 NOV · 3 DÍAS» (cada boleto dice para qué día vale). */
  rango: string | null;
};
/* Lo que queda de un tipo: su existencia y, en varios días, el aforo libre del día más lleno de los días que vale (event_day_stock). */
const QUEDAN_T = `greatest(0, least(s.quantity - s.sold_n - s.held_n, coalesce((select min(k.capacity - k.sold_n - k.held_n) from event_day_stock k join event_dates z on z.id = k.event_date_id
                    where z.event_id = t.event_id and z.status = 'scheduled' and k.capacity > 0 and (t.valid_day is null or z.day_index = t.valid_day)), 2147483647)))::int`;
export async function pantallaBoletos(fecha: string, userId: string | null, es: boolean): Promise<PantallaBoletos | null> {
  if (!ID.test(String(fecha))) return null;
  await vencerApartados({ fecha });
  await primeroLaFila(fecha);
  const v = await filaVenta(db(), fecha);
  const estado = v ? estadoDe(v) : null;
  if (!v || !estado) return null;
  const cfg = await valores("evt_apartado_min", "evt_boletos_por_orden_max", "evt_boletos_persona_fecha_max");
  const dev = userId ? await dispositivo(false) : null;
  const [T, M, A, C, ya, vivo] = await Promise.all([
    db().query<{ id: string; n: Bi; s: Bi; p: number; quedan: number; dy: number | null }>(
      `select t.id::text, t.name as n, t.note as s, t.price_cents as p, ${QUEDAN_T} as quedan, t.valid_day as dy
         from ticket_types t join ticket_stock s on s.ticket_type_id = t.id and s.event_date_id = $2::bigint
        where t.event_id = $1::bigint and not t.off and (t.sales_end_at is null or t.sales_end_at > now()) and bol_tipo_hasta(t.id) > now() order by t.sort, t.id`, [v.eid, fecha]),
    db().query<{ id: string; z: Bi; seats: number; min: number; dep: number; quedan: number }>(
      `select t.id::text, t.zone as z, t.seats, t.min_spend_cents as min, t.deposit_cents as dep, greatest(0, s.quantity - s.sold_n - s.held_n)::int as quedan
         from event_tables t join table_stock s on s.table_id = t.id and s.event_date_id = $2::bigint where t.event_id = $1::bigint and not t.off order by t.sort, t.id`, [v.eid, fecha]),
    db().query<{ id: string; n: Bi; s: Bi; p: number; mesa: boolean; quedan: number | null }>(
      `select id::text, name as n, descr as s, price_cents as p, table_only as mesa, case when quantity is null then null else greatest(0, quantity - sold_n - held_n) end::int as quedan
         from event_addons where event_id = $1::bigint and not off order by sort, event_addons.id`, [v.eid]),
    db().query<{ n: number }>(`select count(*)::int as n from discount_codes where event_id = $1::bigint and status = 'on' and used_n + held_n < uses_max`, [v.eid]),
    userId ? entradasDe(db(), fecha, userId, dev, null, null) : Promise.resolve(0),
    userId ? db().query<{ id: string }>(`select id::text from ticket_holds where user_id = $1 and event_date_id = $2::bigint and status = 'held' and expires_at > now() order by created_at desc limit 1`, [userId, fecha]) : Promise.resolve({ rows: [] as { id: string }[] }),
  ]);
  const nm = (x: Bi) => bi(x, es);
  return {
    evento: { id: v.eid, slug: v.slug, title: nm(v.title), dia: v.ldate, h0: v.h0, venue: v.venue, img: v.img, dark: v.dark, edad: v.edad, org: v.bname },
    fecha, estado, aviso: textoVenta(estado, v.hasta, es), apartadoMin: cfg.evt_apartado_min, maxOrden: cfg.evt_boletos_por_orden_max,
    maxPersona: Math.min(cfg.evt_boletos_persona_fecha_max, v.mpp ?? 1000), yaTengo: ya, conCodigos: (C.rows[0]?.n ?? 0) > 0,
    tipos: T.rows.map((t) => ({ id: t.id, n: nm(t.n), s: nm(t.s), p: t.p, quedan: t.quedan, vale: v.kind === "span" ? valeL(t.dy, v.inicio, v.span, es) : "" })),
    mesas: M.rows.map((m) => ({ id: m.id, z: nm(m.z), seats: m.seats, min: m.min, dep: m.dep, quedan: m.quedan })),
    extras: A.rows.map((a) => ({ id: a.id, n: nm(a.n), s: nm(a.s), p: a.p, mesa: a.mesa, quedan: a.quedan })),
    vivo: vivo.rows[0]?.id ?? null,
    rango: v.kind === "span" ? `${diaCorto(v.inicio, es).toUpperCase()} – ${diaCorto(sumarDias(v.inicio, v.span - 1), es).toUpperCase()} · ${v.span} ${es ? "DÍAS" : "DAYS"}` : null,
  };
}

/* La ficha del evento: si se vende ahora, por qué no, y lo que queda de cada boleto y mesa. */
export type VentaFicha = { estado: EstadoVenta; aviso: string; agotado: boolean; espera: number; pol: { cancelarH: number; transferirH: number }; tipos: { n: string; s: string; p: number; quedan: number; vale: string }[]; mesas: { z: string; seats: number; min: number; dep: number; quedan: number }[] };
export async function ventaFicha(fecha: string, es: boolean): Promise<VentaFicha | null> {
  if (!ID.test(String(fecha))) return null;
  await vencerApartados({ fecha });
  await primeroLaFila(fecha);
  const v = await filaVenta(db(), fecha), estado = v ? estadoDe(v) : null;
  if (!v || !estado) return null;
  const [T, M, W, cfg] = await Promise.all([
    db().query<{ n: Bi; s: Bi; p: number; quedan: number; dy: number | null; corte: boolean }>(
      `select t.name as n, t.note as s, t.price_cents as p, ${QUEDAN_T} as quedan, t.valid_day as dy, bol_tipo_hasta(t.id) <= now() as corte
         from ticket_types t join ticket_stock s on s.ticket_type_id = t.id and s.event_date_id = $2::bigint where t.event_id = $1::bigint and not t.off order by t.sort, t.id`, [v.eid, fecha]),
    db().query<{ z: Bi; seats: number; min: number; dep: number; quedan: number }>(
      `select t.zone as z, t.seats, t.min_spend_cents as min, t.deposit_cents as dep, greatest(0, s.quantity - s.sold_n - s.held_n)::int as quedan
         from event_tables t join table_stock s on s.table_id = t.id and s.event_date_id = $2::bigint where t.event_id = $1::bigint and not t.off order by t.sort, t.id`, [v.eid, fecha]),
    db().query<{ n: number }>(`select count(*)::int as n from waitlist where event_date_id = $1::bigint and status = 'waiting'`, [fecha]),
    valores("bol_cancelar_h", "bol_transferir_h"),
  ]);
  // 6d · Agotado = no queda ningún boleto (la lista de espera se abre con eso; una mesa libre se sigue vendiendo).
  const agotado = T.rows.every((x) => x.quedan === 0) && M.rows.every((x) => x.quedan === 0);
  return { estado, aviso: textoVenta(estado, v.hasta, es), agotado, espera: W.rows[0]?.n ?? 0, pol: { cancelarH: cfg.bol_cancelar_h, transferirH: cfg.bol_transferir_h },
    tipos: T.rows.map((x) => ({ n: bi(x.n, es), s: bi(x.s, es), p: x.p, quedan: x.corte ? 0 : x.quedan, vale: v.kind === "span" ? valeL(x.dy, v.inicio, v.span, es) : "" })),
    mesas: M.rows.map((x) => ({ z: bi(x.z, es), seats: x.seats, min: x.min, dep: x.dep, quedan: x.quedan })) };
}

/* Entradas de una persona para una fecha: boletos vivos (por cuenta, dispositivo o la misma tarjeta guardada) + apartados vivos. */
/* 9k · `huella`: la misma tarjeta FÍSICA en otra cuenta (card.fingerprint; un pm_… es de una sola cuenta) también cuenta para el máximo (L760). */
/* Seguridad · S-02 · Las órdenes de esta fecha pagadas con esta tarjeta (pm) o con la misma tarjeta física (huella) en OTRA cuenta: los cobros tienen RLS y la
   persona solo ve los suyos, así que esto se lee como el sistema (solo los números de operación; nada de la tarjeta sale de aquí). Sin declararlo, la misma
   tarjeta en otra cuenta dejaría de contar para el máximo. */
async function ordenesPorTarjeta(fecha: string, pm: string | null, huella: string | null): Promise<string[]> {
  if (!pm && !huella) return [];
  return (await qAcceso<{ id: string }>({ sistema: "boletos-tope" }, `select distinct t.operation_id::text as id from tickets t join payments p on p.operation_id = t.operation_id
     where t.event_date_id = $1::bigint and t.kind = 'paid' and (($2::text is not null and p.payment_method = $2) or ($3::text is not null and p.card_fingerprint = $3))`, [fecha, pm, huella])).rows.map((r) => r.id);
}
export async function entradasDe(q: Q, fecha: string, userId: string, dev: string | null, pm: string | null, sinApartado: string | null, huella: string | null = null): Promise<number> {
  const porTarjeta = await ordenesPorTarjeta(fecha, pm, huella);
  return (await q.query<{ n: number }>(
    `select (coalesce((select sum(t.admits) from tickets t join operations o on o.id = t.operation_id left join ticket_holds h on h.operation_id = o.id
                        where t.event_date_id = $1::bigint and t.status in ('valid', 'used') and t.kind = 'paid'
                          and (o.user_id = $2 or ($3::uuid is not null and h.device = $3::uuid)
                               or o.id = any($4::bigint[]))), 0)
           + coalesce((select sum(admits_n) from ticket_holds where event_date_id = $1::bigint and status = 'held' and expires_at > now()
                         and (user_id = $2 or ($3::uuid is not null and device = $3::uuid)) and ($5::uuid is null or id <> $5::uuid)), 0))::int as n`,
    [fecha, userId, dev, porTarjeta, sinApartado])).rows[0]?.n ?? 0;
}

/* ── Apartar (al tocar «Continuar»): todo o nada, dentro de una transacción ── */
export async function apartar(userId: string, raw: BoletosIn): Promise<Res<{ apartado: string }>> {
  const fecha = String(raw?.fecha ?? "");
  if (!ID.test(fecha)) return { ok: false, msg: { es: "Esa fecha no existe.", en: "That date does not exist." } };
  const boletos = (Array.isArray(raw?.boletos) ? raw.boletos : []).slice(0, 16).map((b) => ({ id: String(b?.id ?? ""), q: Math.floor(Number(b?.q)) }))
    .filter((b) => ID.test(b.id) && b.q > 0);
  if (boletos.some((b) => !(b.q >= 1 && b.q <= 50)) || new Set(boletos.map((b) => b.id)).size !== boletos.length) return { ok: false, msg: { es: "Revisa las cantidades.", en: "Check the quantities." } };
  const mesa = raw?.mesa != null && ID.test(String(raw.mesa)) ? String(raw.mesa) : null;
  const extras = [...new Set((Array.isArray(raw?.extras) ? raw.extras : []).map(String).filter((x) => ID.test(x)))].slice(0, 12);
  const codigo = raw?.codigo ? normalizarCodigo(raw.codigo) : "";
  if (!boletos.length && !mesa) return { ok: false, msg: { es: "Elige al menos un boleto o una mesa.", en: "Pick at least one ticket or a table." } };
  const dev = await dispositivo(false);
  const cfg = await valores("evt_apartado_min", "evt_boletos_por_orden_max", "evt_boletos_persona_fecha_max", "evt_apartados_vivos_max");
  await vencerApartados({ fecha });
  // 6d · Lo que se liberó es primero para la lista de espera (en orden); lo que nadie de la fila puede usar queda para todos.
  await primeroLaFila(fecha);
  const v0 = await filaVenta(db(), fecha);
  if (!v0 || estadoDe(v0) == null) return { ok: false, msg: { es: "Esa fecha no está a la venta.", en: "That date is not on sale." } };
  let codigoId: string | null = null;
  if (codigo) {
    if (!boletos.length) return { ok: false, msg: { es: "El código vale para boletos, no para la mesa.", en: "The code is for tickets, not the table." } };
    const c = await validarCodigo(userId, dev, v0.eid, codigo);
    if (!c.ok) return { ok: false, msg: c.msg };
    codigoId = c.id;
  }
  try {
    const id = await tx(async (c) => {
      const v = await filaVenta(c, fecha);
      const est = v ? estadoDe(v) : null;
      if (!v || est !== "abierta") throw no(v && est ? textoVenta(est, v.hasta, true) || "Esa fecha no está a la venta." : "Esa fecha no está a la venta.", v && est ? textoVenta(est, v.hasta, false) || "That date is not on sale." : "That date is not on sale.");
      // Volver a elegir reemplaza el apartado anterior de esta fecha.
      for (const h of (await c.query<{ id: string }>(`select id::text from ticket_holds where user_id = $1 and event_date_id = $2::bigint and status = 'held' order by ticket_holds.id`, [userId, fecha])).rows) await soltarEn(c, h.id, "released");
      const vivos = (await c.query<{ n: number }>(`select count(*)::int as n from ticket_holds where user_id = $1 and status = 'held' and expires_at > now()`, [userId])).rows[0]?.n ?? 0;
      if (vivos >= cfg.evt_apartados_vivos_max) throw no("Tienes otras compras de boletos abiertas. Termina o deja vencer una.", "You have other ticket checkouts open. Finish one or let it expire.");
      const nTk = boletos.reduce((s, b) => s + b.q, 0);
      if (nTk > cfg.evt_boletos_por_orden_max) throw no(`Hasta ${cfg.evt_boletos_por_orden_max} boletos por orden.`, `Up to ${cfg.evt_boletos_por_orden_max} tickets per order.`);
      const lineas: Linea[] = [];
      // Boletos (por id, siempre en el mismo orden: dos compras a la vez no se traban).
      for (const b of [...boletos].sort((x, y) => Number(x.id) - Number(y.id))) {
        const r = (await c.query<{ p: number; n: Bi }>(
          `update ticket_stock s set held_n = s.held_n + $3, updated_at = now() from ticket_types t
            where s.ticket_type_id = t.id and t.id = $1::bigint and t.event_id = $4::bigint and not t.off and (t.sales_end_at is null or t.sales_end_at > now()) and bol_tipo_hasta(t.id) > now()
              and s.event_date_id = $2::bigint and s.sold_n + s.held_n + $3 <= s.quantity
          returning t.price_cents as p, t.name as n`, [b.id, fecha, b.q, v.eid])).rows[0];
        if (!r) {
          const x = (await c.query<{ quedan: number; n: Bi }>(`select greatest(0, s.quantity - s.sold_n - s.held_n)::int as quedan, t.name as n from ticket_stock s join ticket_types t on t.id = s.ticket_type_id
                                                              where t.id = $1::bigint and t.event_id = $2::bigint and s.event_date_id = $3::bigint and not t.off`, [b.id, v.eid, fecha])).rows[0];
          if (!x) throw no("Ese boleto ya no se vende.", "That ticket is no longer sold.");
          throw no(x.quedan ? `${x.n.es}: solo quedan ${x.quedan}.` : `${x.n.es}: agotado.`, x.quedan ? `${x.n.en || x.n.es}: only ${x.quedan} left.` : `${x.n.en || x.n.es}: sold out.`, { agotado: true });
        }
        lineas.push({ k: "t", id: b.id, q: b.q, unit: r.p, n: r.n });
      }
      if (mesa) {
        const r = (await c.query<{ dep: number; n: Bi; seats: number }>(
          `update table_stock s set held_n = s.held_n + 1, updated_at = now() from event_tables t
            where s.table_id = t.id and t.id = $1::bigint and t.event_id = $3::bigint and not t.off and s.event_date_id = $2::bigint and s.sold_n + s.held_n + 1 <= s.quantity
          returning t.deposit_cents as dep, t.zone as n, t.seats`, [mesa, fecha, v.eid])).rows[0];
        if (!r) throw no("Esa mesa se agotó. Elige otra.", "That table sold out. Pick another.", { agotado: true });
        lineas.push({ k: "m", id: mesa, q: 1, unit: r.dep, n: r.n, seats: r.seats });
      }
      for (const a of [...extras].sort((x, y) => Number(x) - Number(y))) {
        const r = (await c.query<{ p: number; n: Bi }>(
          `update event_addons set held_n = held_n + 1, updated_at = now() where id = $1::bigint and event_id = $2::bigint and not off and (not table_only or $3)
              and (quantity is null or sold_n + held_n + 1 <= quantity) returning price_cents as p, name as n`, [a, v.eid, !!mesa])).rows[0];
        if (!r) throw no("Ese extra ya no está (o va solo con mesa).", "That extra is not available (or comes only with a table).", { agotado: true });
        lineas.push({ k: "a", id: a, q: 1, unit: r.p, n: r.n });
      }
      // Máximo por persona y fecha (cuenta + dispositivo; la tarjeta se mira al pagar). Las entradas de una mesa cuentan.
      const admits = lineas.reduce((s, l) => s + (l.k === "t" ? l.q : l.k === "m" ? l.seats ?? 1 : 0), 0);
      const maxP = Math.min(cfg.evt_boletos_persona_fecha_max, v.mpp ?? 1000), ya = await entradasDe(c, fecha, userId, dev, null, null);
      if (ya + admits > maxP) throw no(`Hasta ${maxP} entradas por persona para esta fecha${ya ? ` (ya tienes ${ya})` : ""}.`, `Up to ${maxP} entries per person for this date${ya ? ` (you already have ${ya})` : ""}.`);
      // El código: el uso se aparta con la fila bloqueada; una vez por persona y evento.
      const subTk = lineas.filter((l) => l.k === "t").reduce((s, l) => s + l.unit * l.q, 0);
      let desc = 0;
      if (codigoId) {
        const k = (await c.query<{ kind: string; value: number }>(`update discount_codes set held_n = held_n + 1 where id = $1::bigint and event_id = $2::bigint and status = 'on' and used_n + held_n < uses_max returning kind, value`, [codigoId, v.eid])).rows[0];
        if (!k) throw no("Ese código ya se usó todas las veces.", "That code has been used up.");
        if ((await c.query(`select 1 from ticket_holds where code_id = $1::bigint and user_id = $2 and status in ('held', 'converted')`, [codigoId, userId])).rowCount) throw no("Ya usaste ese código en este evento.", "You already used that code for this event.");
        desc = descuentoDe(k.kind, k.value, subTk, nTk);
      }
      const sub = lineas.reduce((s, l) => s + l.unit * l.q, 0), total = sub - desc;
      if (!(total > 0)) throw no("Revisa tu orden.", "Check your order.");
      return (await c.query<{ id: string }>(
        `insert into ticket_holds (user_id, device, event_id, event_date_id, city_id, lines, code_id, subtotal_cents, discount_cents, total_cents, tickets_n, admits_n, expires_at)
         values ($1, $2, $3::bigint, $4::bigint, $5, $6::jsonb, $7::bigint, $8, $9, $10, $11, $12, now() + make_interval(mins => $13::int)) returning id::text`,
        [userId, dev, v.eid, fecha, v.city, JSON.stringify(lineas), codigoId, sub, desc, total, nTk + (mesa ? 1 : 0), Math.max(1, admits), cfg.evt_apartado_min])).rows[0]!.id;
    });
    return { ok: true, apartado: id };
  } catch (e) {
    if (e instanceof NoBol) return { ok: false, msg: e.msg, ...(e.extra as object) };
    // 6f · El aforo de un día (varios días) lo cuenta la base: si un día no alcanza, nada se aparta.
    if ((e as { constraint?: string }).constraint === "event_day_stock_cupo") return { ok: false, msg: { es: "Un día de los que elegiste ya llegó a su aforo. Elige otro día o menos boletos.", en: "One of the days you picked reached its capacity. Pick another day or fewer tickets." }, agotado: true };
    throw e;
  }
}

/* El descuento baja los boletos (no la mesa ni los extras) y nunca deja un boleto en menos de $2 (cubre la comisión de 5 % + $1). */
function descuentoDe(kind: string, value: number, subTk: number, nTk: number) {
  return Math.max(0, Math.min(kind === "pct" ? Math.round((subTk * value) / 100) : value, subTk - 200 * nTk));
}
/* «Aplicar» en la pantalla de boletos: el servidor dice si el código vale y cuánto baja con lo elegido (sin apartar nada). Cuenta como
   intento (límite de intentos). Al continuar, apartar() lo vuelve a decidir con la fila del código bloqueada. */
export async function previoCodigo(userId: string, fecha: string, boletosRaw: unknown, codigoRaw: unknown): Promise<{ ok: true; codigo: string; descuento: number } | { ok: false; msg: Bi }> {
  if (!ID.test(String(fecha))) return { ok: false, msg: { es: "Esa fecha no existe.", en: "That date does not exist." } };
  const v = await filaVenta(db(), fecha);
  if (!v || estadoDe(v) !== "abierta") return { ok: false, msg: { es: "Esa fecha no está a la venta.", en: "That date is not on sale." } };
  const B = (Array.isArray(boletosRaw) ? boletosRaw : []).slice(0, 16).map((b: { id?: unknown; q?: unknown }) => ({ id: String(b?.id ?? ""), q: Math.floor(Number(b?.q)) })).filter((b) => ID.test(b.id) && b.q >= 1 && b.q <= 50);
  if (!B.length) return { ok: false, msg: { es: "Elige tus boletos y después aplica el código.", en: "Pick your tickets, then apply the code." } };
  const codigo = normalizarCodigo(codigoRaw), dev = await dispositivo(false);
  const c = await validarCodigo(userId, dev, v.eid, codigo);
  if (!c.ok) return { ok: false, msg: c.msg };
  const k = (await db().query<{ kind: string; value: number; libre: boolean; usado: boolean }>(
    `select kind, value, used_n + held_n < uses_max as libre, exists (select 1 from ticket_holds h where h.code_id = d.id and h.user_id = $2 and h.status in ('held', 'converted')) as usado
       from discount_codes d where id = $1::bigint`, [c.id, userId])).rows[0];
  if (!k?.libre) return { ok: false, msg: { es: "Ese código ya se usó todas las veces.", en: "That code has been used up." } };
  if (k.usado) return { ok: false, msg: { es: "Ya usaste ese código en este evento.", en: "You already used that code for this event." } };
  const P = (await db().query<{ id: string; p: number }>(`select id::text, price_cents as p from ticket_types where event_id = $1::bigint and id = any($2::bigint[]) and not off`, [v.eid, B.map((b) => b.id)])).rows;
  const subTk = B.reduce((s, b) => s + (P.find((x) => x.id === b.id)?.p ?? 0) * b.q, 0), nTk = B.reduce((s, b) => s + b.q, 0);
  return { ok: true, codigo, descuento: descuentoDe(k.kind, k.value, subTk, nTk) };
}

/* Soltar un apartado (dentro de una transacción): la existencia vuelve. `vencido` solo suelta si de verdad venció. */
async function soltarEn(c: Q, holdId: string, estado: "expired" | "released"): Promise<boolean> {
  const h = (await c.query<{ id: string; fid: string; eid: string; lines: Linea[]; code: string | null }>(
    `select id::text, event_date_id::text as fid, event_id::text as eid, lines, code_id::text as code from ticket_holds
      where id = $1::uuid and status = 'held' ${estado === "expired" ? "and expires_at <= now()" : ""} for update`, [holdId])).rows[0];
  if (!h) return false;
  for (const l of h.lines) {
    if (l.k === "t") await c.query(`update ticket_stock set held_n = held_n - $3, updated_at = now() where ticket_type_id = $1::bigint and event_date_id = $2::bigint`, [l.id, h.fid, l.q]);
    else if (l.k === "m") await c.query(`update table_stock set held_n = held_n - 1, updated_at = now() where table_id = $1::bigint and event_date_id = $2::bigint`, [l.id, h.fid]);
    else await c.query(`update event_addons set held_n = held_n - 1, updated_at = now() where id = $1::bigint`, [l.id]);
  }
  if (h.code) await c.query(`update discount_codes set held_n = held_n - 1 where id = $1::bigint`, [h.code]);
  await c.query(`update ticket_holds set status = $2 where id = $1::uuid`, [h.id, estado]);
  return true;
}
/* Volver a apartar lo de un apartado vencido (al pagar). Todo o nada; false si ya no alcanza. */
async function reapartarEn(c: Q, h: { id: string; fid: string; eid: string; lines: Linea[]; code: string | null }, minutos: number): Promise<boolean> {
  for (const l of h.lines) {
    const r = l.k === "t" ? await c.query(`update ticket_stock set held_n = held_n + $3 where ticket_type_id = $1::bigint and event_date_id = $2::bigint and sold_n + held_n + $3 <= quantity`, [l.id, h.fid, l.q])
      : l.k === "m" ? await c.query(`update table_stock set held_n = held_n + 1 where table_id = $1::bigint and event_date_id = $2::bigint and sold_n + held_n + 1 <= quantity`, [l.id, h.fid])
      : await c.query(`update event_addons set held_n = held_n + 1 where id = $1::bigint and (quantity is null or sold_n + held_n + 1 <= quantity)`, [l.id]);
    if (!r.rowCount) return false;
  }
  if (h.code && !(await c.query(`update discount_codes set held_n = held_n + 1 where id = $1::bigint and status = 'on' and used_n + held_n < uses_max`, [h.code])).rowCount) return false;
  await c.query(`update ticket_holds set status = 'held', expires_at = now() + make_interval(mins => $2::int) where id = $1::uuid`, [h.id, minutos]);
  return true;
}

/* 6e · Cancelar una fecha: todo lo apartado de esas fechas se suelta (la existencia vuelve) dentro de la transacción de la cancelación. */
export async function soltarApartadosDe(c: Q, fechas: string[]): Promise<number> {
  const L = (await c.query<{ id: string }>(`select id::text from ticket_holds where event_date_id = any($1::bigint[]) and status = 'held'`, [fechas])).rows;
  let n = 0;
  for (const h of L) if (await soltarEn(c, h.id, "released")) n++;
  return n;
}
/* «Cambiar» en la pantalla de pago: soltar mi apartado (la existencia vuelve al momento). */
export async function soltarApartado(userId: string, holdId: string): Promise<boolean> {
  if (!UUID.test(holdId)) return false;
  const r = await tx(async (c) => {
    const h = (await c.query<{ fid: string; wl: string | null }>(`select event_date_id::text as fid, waitlist_id::text as wl from ticket_holds where id = $1::uuid and user_id = $2`, [holdId, userId])).rows[0];
    if (!h || !(await soltarEn(c, holdId, "released"))) return null;
    // 6d · Soltar una oferta de la lista de espera = salir de la lista; el lugar pasa a la siguiente.
    if (h.wl) await c.query(`update waitlist set status = 'left' where id = $1::bigint and status = 'offered'`, [h.wl]);
    return h;
  });
  if (r) await primeroLaFila(r.fid);
  return !!r;
}
/* 6d · Antes de apartar o de mostrar lo que queda: si hay lista de espera, lo libre se le ofrece primero (lib/espera.ts). */
async function primeroLaFila(fecha: string) {
  const e = await import("./espera");
  if (await e.hayFila(fecha)) await e.ofrecer(fecha).catch(() => 0);
}

/* Barrido (cada minuto, y al leer una fecha): suelta los apartados vencidos y libera la autorización que quedó sin orden. */
export async function vencerApartados(o: { fecha?: string } = {}): Promise<number> {
  const L = (await db().query<{ id: string }>(
    `select id::text from ticket_holds where status = 'held' and expires_at <= now() ${o.fecha ? "and event_date_id = $1::bigint" : ""} order by expires_at, ticket_holds.id limit 300`, o.fecha ? [o.fecha] : [])).rows;
  let n = 0;
  // 9t9 · Cada apartado por su cuenta (lib/barrido-uno.ts): antes el error de uno se tragaba sin rastro. En el barrido central la tarea sale fallida
  // diciendo cuál; al leer una fecha (la página) queda en el registro y la página sigue, como antes.
  const B = new (await import("./barrido-uno")).Fallos("evtApartados");
  await B.cada(L, (h) => `apartado ${h.id}`, async (h) => { if (await tx((c) => soltarEn(c, h.id, "expired"))) n++; });
  if (!o.fecha) {
    // 26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · Por cobros › soltarSuelta: la que no se suelta se reintenta en el próximo barrido y, pasada la gracia
    // (SUELTA_ESPERA_MIN después de vencer el apartado), alerta y se deja (antes se reintentaba sin fin en silencio); la que Stripe ya había cobrado (sin
    // orden: nadie tiene boletos por ese dinero) alerta en el acto. La que ya tiene su alerta suelta:<pi> no se vuelve a intentar ni tapa a las demás.
    const C = await import("./cobros");
    const P = (await db().query<{ id: string; pi: string; uid: string; biz: string; city: string; amt: number; ultimo: boolean }>(
      `select h.id::text, h.payment_intent as pi, h.user_id::text as uid, e.business_id as biz, h.city_id as city, h.total_cents as amt, h.expires_at < now() - make_interval(mins => $1::int) as ultimo
         from ticket_holds h join events e on e.id = h.event_id
        where h.status in ('expired', 'released') and h.payment_intent is not null and h.operation_id is null and h.pi_released_at is null
          and not exists (select 1 from money_alerts m where m.kind = 'hold_stuck' and m.subject_id = 'suelta:' || h.payment_intent)
        order by h.expires_at, h.id limit 50`, [C.SUELTA_ESPERA_MIN])).rows;
    await B.cada(P, (p) => `autorizacion ${p.id}`, async (p) => {
      const r = await C.soltarSuelta(p.pi, { que: { es: "Autorización de unos boletos que no llegaron a ser orden (el apartado venció o se soltó)", en: "Authorization of tickets that never became an order (the hold expired or was released)" },
        monto: p.amt, persona: p.uid, negocio: p.biz, ciudad: p.city, luego: "deja", ultimo: p.ultimo });
      if (r.e === "liberada") await db().query(`update ticket_holds set pi_released_at = now(), pay_attempts = pay_attempts + 1 where id = $1::uuid`, [p.id]);
    });
    B.fin();
  }
  return n;
}

/* ── La pantalla de pago (APP-EVT-PAGO) ── */
export type PantallaPago = {
  apartado: string; estado: "held" | "expired" | "released" | "converted"; numero: string | null; segundos: number; fecha: string;
  /* cuando · 23 dic (EVT-29) · En varios días, el día de lo que lleva la compra (o el rango si lleva un pase o días distintos): nunca el último del evento por ser la fecha de la orden. */
  evento: { slug: string; title: string; dia: string; h0: number; cuando: string; venue: string; edad: number; org: string; img: string | null; dark: boolean };
  lineas: { k: "t" | "m" | "a"; n: string; q: number; unit: number; seats?: number }[]; subtotal: number; descuento: number; total: number; boletos: number;
  espera: boolean; // 6d · una oferta de la lista de espera («SE LIBERÓ UN LUGAR»)
  /* 9 dic (modo por cuenta) · El modo del cobro: el de la cuenta de cobro del organizador (la simulada al simulador aunque haya clave de Stripe). */
  modo: import("./pagos/pasarela").ModoPago;
};
export async function pantallaPago(userId: string, holdId: string, es: boolean): Promise<PantallaPago | null> {
  if (!UUID.test(String(holdId))) return null;
  const h = (await db().query<{ id: string; st: string; fid: string; lines: Linea[]; sub: number; desc: number; total: number; seg: number; num: string | null; tn: number; espera: boolean }>(
    `select h.id::text, h.status as st, h.event_date_id::text as fid, h.lines, h.subtotal_cents as sub, h.discount_cents as desc, h.total_cents as total,
            greatest(0, extract(epoch from h.expires_at - now()))::int as seg, o.number as num, h.tickets_n as tn, h.waitlist_id is not null as espera
       from ticket_holds h left join operations o on o.id = h.operation_id where h.id = $1::uuid and h.user_id = $2`, [holdId, userId])).rows[0];
  if (!h) return null;
  const v = await filaVenta(db(), h.fid);
  if (!v) return null;
  const vencido = h.st === "held" && h.seg <= 0;
  // 23 dic (EVT-29) · Varios días: los días de lo que se compra (una mesa vale el primero, como la emite la base; null = un pase).
  let cuando = `${diaCorto(v.ldate, es)} · ${hora(v.h0)}`;
  if (v.kind === "span") {
    const D = (await db().query<{ d: string | null; h0: number | null }>(
      `select distinct z.local_date::text as d, (extract(hour from z.starts_at at time zone $4) * 60 + extract(minute from z.starts_at at time zone $4))::int as h0
         from (select t.valid_day as n from ticket_types t where t.id = any($1::bigint[]) union select 0::smallint where $2) x left join event_dates z on z.event_id = $3::bigint and z.day_index = x.n and z.status in ('scheduled', 'done')`,
      [h.lines.filter((l) => l.k === "t").map((l) => l.id), h.lines.some((l) => l.k === "m"), v.eid, v.tz])).rows;
    cuando = D.length === 1 && D[0]!.d && D[0]!.h0 != null ? `${diaCorto(D[0]!.d, es)} · ${hora(D[0]!.h0)}` : `${diaCorto(v.inicio, es)} – ${diaCorto(v.ldate, es)}`;
  }
  return {
    apartado: h.id, estado: vencido ? "expired" : (h.st as PantallaPago["estado"]), numero: h.num, segundos: h.seg, fecha: h.fid,
    evento: { slug: v.slug, title: bi(v.title, es), dia: v.ldate, h0: v.h0, cuando, venue: v.venue, edad: v.edad, org: v.bname, img: v.img, dark: v.dark },
    lineas: h.lines.map((l) => ({ k: l.k, n: bi(l.n, es), q: l.q, unit: l.unit, seats: l.seats })), subtotal: h.sub, descuento: h.desc, total: h.total, boletos: h.tn, espera: h.espera,
    modo: pasarela.cuentaUsable(v.cuenta) ? pasarela.modoDe(v.cuenta) : "apagado",
  };
}

/* ── Pagar (en nuestra hoja) ── */
const limpiarNombre = (x: unknown) => String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\d{3,}/g, "").trim().slice(0, 40);
export async function pagarBoletos(userId: string, holdId: string, pmRaw: unknown, nombresRaw: unknown, entorno: string): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(holdId))) return { ok: false, msg: { es: "Esa compra no existe.", en: "That purchase does not exist." } };
  const pm = typeof pmRaw === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(pmRaw) ? pmRaw : null;
  if (!pm) return { ok: false, msg: { es: "Elige la tarjeta.", en: "Choose the card." }, tarjeta: true };
  const nombres = (Array.isArray(nombresRaw) ? nombresRaw : []).slice(0, 60).map(limpiarNombre);
  const cfg = await valores("evt_apartado_min", "evt_boletos_persona_fecha_max");
  const dev = await dispositivo(false);
  const c = await db().connect();
  const gd = guardia(c);
  let pi: string | null = null, convertido = false;
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId });
    // Candado del apartado: dos toques (o dos pestañas) = una sola orden. No bloquea la fila: la autorización se anota aparte.
    await c.query(`select pg_advisory_xact_lock(hashtext('bol:' || $1))`, [holdId]);
    type H = { id: string; st: string; fid: string; eid: string; lines: Linea[]; code: string | null; sub: number; desc: number; total: number; vivo: boolean; num: string | null; admits: number; city: string; intento: number; wl: string | null };
    const leerH = async (lock: boolean) => (await c.query<H>(
      `select h.id::text, h.status as st, h.event_date_id::text as fid, h.event_id::text as eid, h.lines, h.code_id::text as code, h.subtotal_cents as sub, h.discount_cents as desc,
              h.total_cents as total, h.expires_at > now() as vivo, o.number as num, h.admits_n as admits, h.city_id as city, h.pay_attempts as intento, h.waitlist_id::text as wl
         from ticket_holds h left join operations o on o.id = h.operation_id where h.id = $1::uuid and h.user_id = $2 ${lock ? "for update of h" : ""}`, [holdId, userId])).rows[0];
    let h = await leerH(false);
    if (!h) throw no("Esa compra no existe.", "That purchase does not exist.");
    if (h.st === "converted" && h.num) { await c.query("commit"); return { ok: true, numero: h.num }; }
    if (h.st === "released") throw no("Soltaste estos boletos. Vuelve a elegirlos.", "You let these tickets go. Pick them again.", { vencido: true });
    const v = await filaVenta(c, h.fid), est = v ? estadoDe(v) : null;
    if (!v || est !== "abierta") {
      await tx((x) => soltarEn(x, holdId, "released")).catch(() => undefined);
      throw no(`${v && est ? textoVenta(est, v.hasta, true) : "Esa fecha ya no está a la venta."} No se cobró nada.`, `${v && est ? textoVenta(est, v.hasta, false) : "That date is no longer on sale."} Nothing was charged.`, { vencido: true });
    }
    // 9 dic (revisión de modo por cuenta) · El cobro es de la plataforma y después se le transfiere al organizador: la tarjeta tiene que ser del lado de SU
    // cuenta (simulada con simulada, real con real), o la transferencia saldría de un saldo que nunca recibió el dinero. Antes de cobrar nada y antes de
    // preguntarle nada a Stripe (ni la huella). Una tarjeta sin lado aquí (real en el sandbox sin clave, simulada en producción) sigue a la pasarela, que
    // la rechaza como siempre («no es de prueba»).
    if (pasarela.modoDe(pm) !== "apagado" && !pasarela.mismoLado(pm, v.cuenta)) throw no(`${pasarela.mezcla.es} No se cobró nada.`, `${pasarela.mezcla.en} Nothing was charged.`, { tarjeta: true, codigo: "modo" });
    // 23 dic (TAR-1) · La tarjeta sigue guardada (pudo quitarla en otra pestaña con esta pantalla abierta): si no, se elige otra y el apartado sigue igual.
    const tv = await tarjetaParaCobrar(userId, pm);
    if (!tv.ok) throw no(`${tv.mensaje.es} No se cobró nada.`, `${tv.mensaje.en} Nothing was charged.`);
    // Mientras paga, el apartado no vence (2 min de margen); el contador de la pantalla es solo pantalla.
    if (h.st === "held" && h.vivo) await db().query(`update ticket_holds set expires_at = greatest(expires_at, now() + interval '2 minutes') where id = $1::uuid and status = 'held' and expires_at > now()`, [holdId]);
    // 6d · Una oferta de la lista de espera vencida no se vuelve a apartar: ya pasó a la siguiente persona.
    if (h.wl && (h.st === "expired" || !h.vivo)) throw no("Tu turno venció y el lugar pasó a la siguiente persona. No se cobró nada. Puedes anotarte otra vez.", "Your turn expired and the spot went to the next person. Nothing was charged. You can join again.", { vencido: true });
    // Vencido: se aparta otra vez (en su propia transacción); si ya no hay, no se cobra. Antes, lo libre es de la lista de espera.
    if (h.st === "expired" || !h.vivo) {
      await primeroLaFila(h.fid);
      const otra = await tx(async (x) => {
        if (h!.st === "held") await soltarEn(x, holdId, "expired");
        return reapartarEn(x, h!, cfg.evt_apartado_min);
      }).catch(() => false);
      if (!otra) throw no("Se acabaron mientras pagabas. No se cobró nada.", "They sold out while you were paying. Nothing was charged.", { vencido: true, agotado: true });
      h = (await leerH(false))!;
    }
    // Máximo por persona con la tarjeta (otra cuenta con la misma tarjeta guardada cuenta).
    const ya = await entradasDe(c, h.fid, userId, dev, pm, holdId, await pasarela.huella(pm)), maxP = Math.min(cfg.evt_boletos_persona_fecha_max, v.mpp ?? 1000);
    if (ya + h.admits > maxP) throw no(`Hasta ${maxP} entradas por persona para esta fecha. No se cobró nada.`, `Up to ${maxP} entries per person for this date. Nothing was charged.`);
    // 1) Autorizar la tarjeta (no cobra todavía).
    const cliente = await pasarela.cliente(userId, pm).catch(() => null);
    const ret = await pasarela.retenerPlataforma({ centavos: h.total, pm, cliente, idem: `${holdId}-${pm.slice(-24)}-${h.intento}`, grupo: `evt-${h.eid}`, meta: { hold: holdId, event_id: h.eid, business_id: v.biz }, usuario: { id: userId, negocio: v.biz, ciudad: h.city } });
    if (!ret.ok) throw nadaSalio(ret) ? no(`No se cobró nada y tus boletos siguen guardados. ${ret.mensaje.es}`, `Nothing was charged and your tickets are still held. ${ret.mensaje.en}`, { tarjeta: true })
      : no(`Tus boletos siguen guardados. ${ret.mensaje.es}`, `Your tickets are still held. ${ret.mensaje.en}`, { tarjeta: true });
    pi = ret.pi;
    // 9k · 3-D Secure (L759): la verificación queda a su nombre; la hoja la completa y «Pagar» vuelve a enviar este mismo apartado (la llave con el mismo
    // intento encuentra la retención verificada). No se suelta lo retenido ni cuenta como otro intento.
    const pide = ret.estado === "accion", vf = pide ? (await import("./pagos/verificacion")).pideVerificar(ret) : null;
    // De quién es la autorización y cuánto: si la orden no se guarda, se suelta con el candado del apartado puesto (guardia-retencion).
    if (!vf) await gd.tomar({ pi, que: { es: `Boletos del apartado ${holdId} (se autorizó la tarjeta y la orden no se guardó)`, en: `Tickets of hold ${holdId} (the card was authorized and the order was not saved)` }, monto: h.total, persona: userId, negocio: v.biz, ciudad: h.city, llave: `${holdId}-${pm.slice(-24)}-${h.intento}` });
    await db().query(`update ticket_holds set payment_intent = $2, pi_released_at = null where id = $1::uuid and status = 'held'`, [holdId, pi]);
    if (vf) { pi = null; throw no("Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet.", { tarjeta: true, ...vf }); }
    if (pide) throw no("Tu banco pide una verificación extra. Prueba con otra tarjeta. No se cobró nada.", "Your bank asks for an extra verification. Try another card. Nothing was charged.", { tarjeta: true });
    // 2) La orden y los boletos, con el apartado bloqueado y todavía vivo.
    h = await leerH(true);
    if (!h || h.st !== "held") throw no("Se acabaron mientras pagabas. No se cobró nada.", "They sold out while you were paying. Nothing was charged.", { vencido: true, agotado: true });
    const numero = `B-${(await c.query<{ n: string }>(`select nextval('ticket_order_seq')::text as n`)).rows[0]!.n}`;
    const det = { event_id: h.eid, event_date_id: h.fid, title: v.title, venue: v.venue, local_date: v.ldate, h0: v.h0 };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, discount_cents, total_cents, pay_mode, confirmed_at, client_key, is_test)
       values ($1, 'tickets', $2, $3, $4, 'confirmed', $5::jsonb, $6, $7, $8, 'app', now(), $9::uuid, $10) returning id::text`,
      [numero, h.city, v.biz, userId, JSON.stringify(det), h.sub, h.desc, h.total, holdId, entorno !== "produccion"])).rows[0]!.id;
    // Lo apartado pasa a vendido (la misma fila: si algo no cuadra, la base lo rechaza).
    const nTk = h.lines.filter((l) => l.k === "t").reduce((s, l) => s + l.q, 0);
    let fee = 0, ix = 0, restoDesc = h.desc;
    const subTk = h.lines.filter((l) => l.k === "t").reduce((s, l) => s + l.unit * l.q, 0);
    for (const l of h.lines) {
      await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, null, $2::jsonb, $3, $4, $5, 0, $6::jsonb)`,
        [op, JSON.stringify(l.n), l.q, l.unit, l.unit * l.q, JSON.stringify([{ k: l.k, id: l.id }])]);
      if (l.k === "t") {
        const u = await c.query(`update ticket_stock set held_n = held_n - $3, sold_n = sold_n + $3, updated_at = now() where ticket_type_id = $1::bigint and event_date_id = $2::bigint and held_n >= $3`, [l.id, h.fid, l.q]);
        if (!u.rowCount) throw new Error("existencia de boletos descuadrada");
        for (let i = 0; i < l.q; i++) {
          ix++;
          // El descuento se reparte entre los boletos (el último lleva el resto); la comisión es la del precio pagado.
          const d = ix === nTk ? restoDesc : Math.min(restoDesc, Math.floor((h.desc * l.unit) / Math.max(1, subTk)));
          restoDesc -= d;
          const pagado = l.unit - d, f = Math.min(await comision(c, "bol", pagado, 1), pagado);
          fee += f;
          await c.query(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents, discount_cents)
                         values ($1::bigint, $2::bigint, $3, $4::bigint, $5::bigint, $6, $7, 1, 'paid', $8, $9, $10)`, [h.fid, h.eid, h.city, l.id, op, userId, nombres[ix - 1] || null, pagado, f, d]);
        }
      } else if (l.k === "m") {
        const u = await c.query(`update table_stock set held_n = held_n - 1, sold_n = sold_n + 1, updated_at = now() where table_id = $1::bigint and event_date_id = $2::bigint and held_n >= 1`, [l.id, h.fid]);
        if (!u.rowCount) throw new Error("existencia de mesas descuadrada");
        const f = Math.min(await comision(c, "bol", l.unit, 1), l.unit);
        fee += f;
        await c.query(`insert into tickets (event_date_id, event_id, city_id, table_id, operation_id, holder_user_id, holder_name, admits, kind, price_cents, fee_cents)
                       values ($1::bigint, $2::bigint, $3, $4::bigint, $5::bigint, $6, $7, $8, 'paid', $9, $10)`, [h.fid, h.eid, h.city, l.id, op, userId, nombres[nTk] || null, l.seats ?? 1, l.unit, f]);
      } else {
        const u = await c.query(`update event_addons set held_n = held_n - 1, sold_n = sold_n + 1, updated_at = now() where id = $1::bigint and held_n >= 1`, [l.id]);
        if (!u.rowCount) throw new Error("existencia de extras descuadrada");
      }
    }
    const extrasT = h.lines.filter((l) => l.k === "a").reduce((s, l) => s + l.unit, 0);
    if (extrasT) fee += Math.min(await comision(c, "bol", extrasT, 0), extrasT); // extras: el porcentaje, sin el fijo por boleto
    if (h.code) await c.query(`update discount_codes set held_n = held_n - 1, used_n = used_n + 1 where id = $1::bigint and held_n >= 1`, [h.code]);
    await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method, transfer_group, card_fingerprint)
                   values ($1::bigint, $2, $3, $4, 'full', 'card', $5, $6, $6, $7, 'held', $8, $9, now(), $10, $11, $12, $13)`,
      [op, userId, v.biz, h.city, pi, h.total, Math.min(fee, h.total), ret.marca, ret.ultimos4, pi.startsWith("pi_sim_"), pm, `evt-${h.eid}`, ret.huella && /^[A-Za-z0-9_]{6,64}$/.test(ret.huella) ? ret.huella : null]);
    await c.query(`update operations set pay_status = 'held' where id = $1::bigint`, [op]);
    await c.query(`update ticket_holds set status = 'converted', operation_id = $2::bigint where id = $1::uuid`, [holdId, op]);
    if (h.wl) await c.query(`update waitlist set status = 'converted' where id = $1::bigint and status = 'offered'`, [h.wl]);
    await c.query(`insert into ticket_log (ticket_id, operation_id, city_id, kind, by_user, by_kind) select id, operation_id, city_id, 'emitido', $2, 'user' from tickets where operation_id = $1::bigint`, [op, userId]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'tickets_sold', 'user', $2)`, [op, userId]);
    await gd.guardar();
    convertido = true;
    // 3) Capturar. Si falla, los boletos se anulan, la existencia vuelve y se libera la autorización: nada se cobra sin boleto ni boleto sin cobro.
    const cap = await pasarela.capturarPlataforma(pi, h.total);
    if (!cap.ok) {
      // 26 nov · Si al soltar Stripe la encuentra cobrada (la captura sí salió), «No se cobró nada» sería falso: el equipo de dinero tiene su alerta.
      if ((await anularPorCobro(op, pi, cap.codigo ?? "error", { usuario: userId })) === "cobrada") return { ok: false, msg: { es: "No se pudo completar la compra: el equipo de To'Latino revisa el cobro en tu tarjeta.", en: "The purchase could not be completed: the To'Latino team reviews the charge on your card." }, tarjeta: true };
      return { ok: false, msg: { es: "Tu banco no completó el cobro. No se cobró nada.", en: "Your bank did not complete the charge. Nothing was charged." }, tarjeta: true };
    }
    await marcarCobrado(op, cap.cobrado, h.total, { usuario: userId });
    await despuesDeVender(op).catch(() => undefined);
    return { ok: true, numero };
  } catch (e) {
    let sol: { e: "liberada" | "cobrada" } | null = null;
    if (!convertido) {
      // 26 nov (LAUNCH (1)) · La que no se suelta (o ya estaba cobrada) alerta al equipo de dinero; solo la soltada se marca soltada.
      await gd.fallo();
      const st = pi ? (await pasarela.intento(pi).catch(() => null))?.estado : null;
      sol = st === "canceled" ? { e: "liberada" } : st === "succeeded" ? { e: "cobrada" } : null;
      if (pi && sol?.e === "liberada") await db().query(`update ticket_holds set pi_released_at = now(), pay_attempts = pay_attempts + 1 where id = $1::uuid and operation_id is null`, [holdId]).catch(() => undefined);
    }
    // Cobrada (tiene su alerta): nunca «No se cobró nada».
    const fuera = textoParteFuera(e, "cliente"); // Decisión DE · la base no deja nacer la orden (operations_partes)
    if (fuera) return { ok: false, msg: sol?.e === "cobrada" ? { es: "No se pudo completar la compra: el equipo de To'Latino revisa el cobro en tu tarjeta.", en: "The purchase could not be completed: the To'Latino team reviews the charge on your card." } : fuera };
    if (e instanceof NoBol) return { ok: false, msg: sol?.e === "cobrada" ? { es: e.msg.es.replace("No se cobró nada y tus", "Tus").replace(" No se cobró nada.", ""), en: e.msg.en.replace("Nothing was charged and your", "Your").replace(" Nothing was charged.", "") } : e.msg, ...(e.extra as object) };
    throw e;
  } finally {
    c.release();
  }
}
/* 25 nov (revisión de 483a3af) · cobrado: lo que Stripe capturó de verdad cuando el intento YA estaba capturado (pasarela.capturarPlataforma: un reintento o
   una respuesta perdida). Se anota eso, como cobros › cobrarOperacion, y la comisión nunca pasa de lo cobrado (la liquidación del organizador sale de
   payments: evt_liq_calc; las devoluciones, del tope refunds_tope). Sin cobrado, lo pedido (el total de la orden). Guardián liberarMira.
   25 nov (revisión de 621f214) · pedido: lo que se pidió capturar; si Stripe capturó otro monto, el equipo de dinero lo sabe (dinero-alertas › alertarOtroMonto). */
async function marcarCobrado(op: string, cobrado: number | undefined, pedido: number, quien: Acceso) {
  const pid = await txAcceso(quien, async (c) => {
    const u = await c.query<{ id: string }>(`update payments set status = 'captured', amount_cents = coalesce($2::int, amount_cents), fee_cents = least(fee_cents, coalesce($2::int, amount_cents)), captured_at = now(), failure_code = null, updated_at = now()
                              where operation_id = $1::bigint and kind = 'full' and status = 'held' returning id::text`, [op, cobrado ?? null]);
    if (!u.rowCount) return null;
    await c.query(`update operations set pay_status = 'captured' where id = $1::bigint`, [op]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) select $1::bigint, 'payment_captured', 'system', jsonb_build_object('es', 'Se cobraron ' || to_char(amount_cents / 100.0, 'FM999990.00') || ' dólares', 'en', to_char(amount_cents / 100.0, 'FM999990.00') || ' dollars charged') from payments where operation_id = $1::bigint and kind = 'full'`, [op]);
    return u.rows[0]?.id ?? null;
  });
  // 23 dic (EVT-11) · La tarjeta que pagó queda como predeterminada (la regla de registrarRetencion, en cobros › dejarPredeterminada), solo cuando el cobro salió y si sigue
  // viva. Aparte y sin tumbar nada: los boletos ya están pagados.
  if (pid) await txAcceso({ sistema: "tarjeta-de-boletos" }, async (c) => {
    const p = (await c.query<{ uid: string; pm: string }>(`select p.user_id::text as uid, p.payment_method as pm from payments p where p.id = $1::bigint and p.payment_method is not null and tarjeta_viva(p.user_id, p.payment_method)`, [pid])).rows[0];
    if (p) await (await import("./cobros")).dejarPredeterminada(c, p.uid, p.pm);
  }).catch((e) => console.error(`[cobro] boletos ${op}: la tarjeta que pagó no se marcó como predeterminada: ${String((e as Error)?.message ?? e).slice(0, 160)}`));
  if (pid) await (await import("./dinero-alertas")).alertarOtroMontoPago(pid, pedido, cobrado);
}
/* La captura falló: los boletos se anulan, la existencia vuelve (vendidos → disponibles), el código se devuelve y se libera la tarjeta.
   26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · El cobro se marca soltado SOLO si Stripe lo soltó (antes se marcaba 'released' y después se soltaba
   tirando el resultado): por cobros › soltarSuelta con su fila. La que Stripe ya había cobrado queda 'captured' con lo que capturó y alerta; la que no se
   suelta sigue 'held' y repararBoletos la vuelve a soltar, ya no en silencio (al tope alerta; la alerta se cierra sola cuando se suelta). Dice lo que pasó. */
async function anularPorCobro(op: string, pi: string, codigo: string, quien: Acceso): Promise<Suelta["e"]> {
  await tx(async (c) => {
    const o = (await c.query<{ st: string }>(`select status as st from operations where id = $1::bigint and kind = 'tickets' for update`, [op])).rows[0];
    if (!o || o.st !== "confirmed") return;
    const h = (await c.query<{ fid: string; lines: Linea[]; code: string | null }>(`select event_date_id::text as fid, lines, code_id::text as code from ticket_holds where operation_id = $1::bigint`, [op])).rows[0];
    await c.query(`update tickets set status = 'void', void_reason = 'El cobro no se completó' where operation_id = $1::bigint and status = 'valid'`, [op]);
    await c.query(`insert into ticket_log (ticket_id, operation_id, city_id, kind, by_kind, reason) select id, operation_id, city_id, 'cobro_fallido', 'system', $2 from tickets where operation_id = $1::bigint`, [op, codigo.slice(0, 60)]);
    for (const l of h?.lines ?? []) {
      if (l.k === "t") await c.query(`update ticket_stock set sold_n = sold_n - $3 where ticket_type_id = $1::bigint and event_date_id = $2::bigint`, [l.id, h!.fid, l.q]);
      else if (l.k === "m") await c.query(`update table_stock set sold_n = sold_n - 1 where table_id = $1::bigint and event_date_id = $2::bigint`, [l.id, h!.fid]);
      else await c.query(`update event_addons set sold_n = sold_n - 1 where id = $1::bigint`, [l.id]);
    }
    if (h?.code) await c.query(`update discount_codes set used_n = used_n - 1 where id = $1::bigint and used_n >= 1`, [h.code]);
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system', cancel_reason = 'El cobro no se completó' where id = $1::bigint`, [op]);
    await c.query(`insert into operation_events (operation_id, kind, actor) values ($1::bigint, 'payment_failed', 'system')`, [op]);
  });
  (await import("./pases/pronto")).pasesPronto();
  const p = (await qAcceso<{ id: string; amt: number; uid: string; biz: string; city: string; num: string }>(quien, 
    `select p.id::text, p.amount_cents as amt, p.user_id::text as uid, p.business_id as biz, p.city_id as city, o.number as num from payments p join operations o on o.id = p.operation_id
      where p.operation_id = $1::bigint and p.kind = 'full' and p.stripe_payment_intent = $2 order by p.id desc limit 1`, [op, pi])).rows[0];
  const s = await (await import("./cobros")).soltarSuelta(pi, { que: { es: `Boletos ${p?.num ?? op} (la captura no se completó: ${codigo.slice(0, 60)}; la orden se anuló)`, en: `Tickets ${p?.num ?? op} (the capture did not complete: ${codigo.slice(0, 60)}; the order was voided)` },
    monto: p?.amt ?? 0, persona: p?.uid ?? null, negocio: p?.biz ?? null, ciudad: p?.city ?? null, pago: p?.id ?? null, luego: "sigue" });
  if (s.e === "liberada") await txAcceso(quien, async (c) => {
    await c.query(`update payments set status = 'released', released_at = now(), failure_code = $2, updated_at = now() where operation_id = $1::bigint and kind = 'full' and status = 'held'`, [op, codigo.slice(0, 60)]);
    await c.query(`update operations set pay_status = 'released' where id = $1::bigint and pay_status = 'held'`, [op]);
  });
  else if (s.e === "cobrada") await db().query(`update operations set pay_status = 'captured' where id = $1::bigint`, [op]);
  return s.e;
}
/* Lo que quedó a medias (la app se cortó entre la orden y la captura): capturar o anular. Lo corre el barrido. */
export async function repararBoletos(): Promise<number> {
  const L = (await qAcceso<{ op: string; pi: string; total: number; ok: boolean }>({ sistema: "reparar-boletos" }, 
    `select p.operation_id::text as op, p.stripe_payment_intent as pi, p.amount_cents as total, o.status = 'confirmed' as ok
       from payments p join operations o on o.id = p.operation_id
      where p.transfer_group is not null and p.status = 'held' and o.kind = 'tickets' and p.held_at < now() - interval '2 minutes' order by p.held_at, p.id limit 50`)).rows;
  // 9t9 · Cada orden por su cuenta (lib/barrido-uno.ts), lo más viejo primero: una que falla no deja a las demás sin capturar o anular.
  await (await import("./barrido-uno")).cadaUno("boletosReparar", L, (x) => `op ${x.op}`, async (x) => {
    if (!x.ok) { await anularPorCobro(x.op, x.pi, "orden_cancelada", { sistema: "reparar-boletos" }); return; }
    const r = await pasarela.capturarPlataforma(x.pi, x.total);
    if (r.ok) { await marcarCobrado(x.op, r.cobrado, x.total, { sistema: "reparar-boletos" }); await despuesDeVender(x.op).catch(() => undefined); } else await anularPorCobro(x.op, x.pi, r.codigo ?? "error", { sistema: "reparar-boletos" });

  });
  return L.length;
}

/* Avisos y recibo (una vez por orden: el aviso por la orden, el correo por su idem_key). */
async function despuesDeVender(op: string) {
  const o = (await db().query<{ num: string; uid: string; biz: string; title: Bi; n: number; mesa: number; fecha: string; h0: number; dia: string }>(
    `select o.number as num, o.user_id::text as uid, o.business_id as biz, o.details->'title' as title,
            (select count(*)::int from tickets t where t.operation_id = o.id and t.ticket_type_id is not null) as n,
            (select count(*)::int from tickets t where t.operation_id = o.id and t.table_id is not null) as mesa,
            o.details->>'event_date_id' as fecha, (o.details->>'h0')::int as h0, o.details->>'local_date' as dia
       from operations o where o.id = $1::bigint and o.kind = 'tickets' and o.pay_status = 'captured'`, [op])).rows[0];
  if (!o) return;
  if ((await db().query(`select 1 from notifications where tpl = 'bol_comprado' and ref_kind = 'tickets' and ref_id = $1`, [o.num])).rowCount) return;
  const { avisar, avisarNegocio } = await import("./avisos");
  const { cuandoBi } = await import("./evt-comun");
  // 24 dic · «Cuándo» es el primer día de lo que compró, no el último del evento.
  const sd = (await db().query<{ dia: string; h0: number }>(`select z.local_date::text as dia, (extract(hour from z.starts_at at time zone ci.timezone) * 60 + extract(minute from z.starts_at at time zone ci.timezone))::int as h0
     from tickets t join event_dates z on z.id = any(bol_fechas_validas(t.id)) join cities ci on ci.id = z.city_id where t.operation_id = $1::bigint order by z.starts_at limit 1`, [op])).rows[0];
  if (sd) Object.assign(o, sd);
  const cuantos: Bi = { es: [o.n ? `${o.n} ${o.n === 1 ? "boleto" : "boletos"}` : "", o.mesa ? "1 mesa" : ""].filter(Boolean).join(" y "), en: [o.n ? `${o.n} ${o.n === 1 ? "ticket" : "tickets"}` : "", o.mesa ? "1 table" : ""].filter(Boolean).join(" and ") };
  await avisar(o.uid, "bol_comprado", { evento: o.title, num: o.num, cuantos, cuando: cuandoBi(o.dia, o.h0) }, { href: `/eventos/orden/${o.num}`, ref: ["tickets", o.num] });
  await avisarNegocio(o.biz, "evt_venta", { evento: o.title, cuantos, num: o.num }, { href: `/panel/${o.biz}/eventos?det=evt:${(await db().query<{ e: string }>(`select details->>'event_id' as e from operations where id = $1::bigint`, [op])).rows[0]?.e ?? ""}`, ref: ["tickets", o.num] });
  await (await import("./correo/recibos")).reciboBoletos(op);
}

/* ── Lo que ve el cliente: la orden, Mis boletos y un boleto (solo los suyos) ── */
export type BoletoVista = {
  code: string; tipo: string; nombre: string | null; admits: number; mesa: boolean; estado: "valid" | "used" | "void" | "refunded" | "replaced"; precio: number;
  qr: string | null; matriz: boolean[][] | null;
  // 6d · Transferencia pendiente (a «••23», hasta cuándo se puede recibir): mientras tanto NO hay QR (el anterior quedó anulado).
  envio: { a: string; hasta: string } | null; cortesia: boolean;
  /* 6f · Varios días: para qué días vale («Vale solo el sáb 21 nov» / «Vale los 3 días»). */
  vale: string;
  /* 24 dic · Varios días: el día y la hora de un boleto de un solo día (null: un pase, o un evento de un día). */
  suDia: { dia: string; h0: number } | null;
  /* 6g · La puerta: a qué hora entró (la primera entrada, hora de la ciudad) y si un pase usado todavía entra otro día. */
  entro: string | null; sigue: boolean;
};
type FilaB = { id: string; code: string; fid: string; ver: number; admits: number; st: BoletoVista["estado"]; tn: Bi | null; mz: Bi | null; nombre: string | null; precio: number; envio: { a: string; hasta: string } | null; comp: boolean;
  vd: number[]; sp: { ini: string; n: number } | null; sd: { dia: string; h0: number } | null; entro: string | null; sigue: boolean };
async function vistaBoleto(b: FilaB, es: boolean, conQR: boolean): Promise<BoletoVista> {
  const vale = b.st === "valid" || b.st === "used";
  // Con una transferencia pendiente no se firma ningún QR (guardián qrViejoNoEntra): nadie tiene uno vigente hasta que se reciba o se deshaga.
  const qr = conQR && vale && !b.envio ? await firmarQR({ id: b.id, fecha: b.fid, ver: b.ver, admits: b.admits }) : null;
  return { code: b.code, tipo: b.comp ? (es ? "Cortesía" : "Comp") : b.tn ? bi(b.tn, es) : b.mz ? bi(b.mz, es) : "", nombre: b.nombre, admits: b.admits, mesa: !!b.mz, estado: b.st, precio: b.precio, qr, matriz: qr ? matrizQR(qr) : null,
    envio: b.envio, cortesia: b.comp, vale: b.sp ? valeL(b.vd.length >= b.sp.n ? null : b.vd[0], b.sp.ini, b.sp.n, es) : "", suDia: b.sd,
    entro: b.entro ? (() => { const [h = 0, m = 0] = b.entro.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; })() : null, sigue: !!b.sigue };
}
/* Un pase usado que todavía entra otro día (6g). */
const SIGUE = `t.status = 'used' and exists (select 1 from event_dates z where z.id = any(bol_fechas_validas(t.id)) and z.ends_at > now()
                        and not exists (select 1 from ticket_entries x where x.ticket_id = t.id and x.event_date_id = z.id and x.entered_n >= t.admits))`;
const SEL_B = `select t.id::text, t.code, t.event_date_id::text as fid, t.qr_ver as ver, t.admits, t.status as st, tt.name as tn, et.zone as mz, coalesce(t.holder_name, t.comp_name) as nombre, t.price_cents as precio,
                      t.kind = 'comp' as comp, t.valid_days::int[] as vd,
                      (select case when e2.kind = 'span' then json_build_object('ini', e2.start_date::text, 'n', e2.span_days) end from events e2 where e2.id = t.event_id) as sp,
                      (select case when cardinality(t.valid_days) = 1 then json_build_object('dia', z.local_date::text, 'h0', (extract(hour from z.starts_at at time zone zc.timezone) * 60 + extract(minute from z.starts_at at time zone zc.timezone))::int) end
                         from event_dates z join events ze on ze.id = z.event_id and ze.kind = 'span' join cities zc on zc.id = z.city_id where z.event_id = t.event_id and z.day_index = t.valid_days[1]) as sd,
                      (select to_char(min(x.first_at) at time zone (select timezone from cities where id = t.city_id), 'HH24:MI') from ticket_entries x where x.ticket_id = t.id) as entro,
                      ${SIGUE} as sigue,
                      (select json_build_object('a', '••' || x.to_last2, 'hasta', to_char(x.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) from ticket_transfers x
                        where x.ticket_id = t.id and x.status = 'pending' and x.kind = 'transfer') as envio
                 from tickets t left join ticket_types tt on tt.id = t.ticket_type_id left join event_tables et on et.id = t.table_id`;
/* 6d · Hasta cuándo se transfiere, se cancela y se cambia el nombre (Configuración), y si se puede ahora. 23 dic (S-61) · Por boleto: cuenta desde SU primer día (lib/boletos-ventana),
   no desde la fecha de la orden, que en un evento de varios días es la última. */
export type Ventanas = { transferir: boolean; transferirHasta: string; cancelar: boolean; cancelarHasta: string; horasCancelar: number; horasTransferir: number };
async function ventanas(ids: string[]): Promise<Map<string, Ventanas>> {
  const L = ids.length ? (await db().query<{ id: string; t: boolean; th: string; c: boolean; ch: string; hc: number; ht: number }>(
    `select x.id::text, x.pie and x.ini - make_interval(hours => x.ht) > now() as t, to_char((x.ini - make_interval(hours => x.ht)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as th,
            x.pie and x.ini - make_interval(hours => x.hc) > now() as c, to_char((x.ini - make_interval(hours => x.hc)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ch, x.hc, x.ht
       from (select t.id, ${INICIO_BOLETO} as ini, e.status in ('live', 'paused') and d.status = 'scheduled' as pie, cfg_int('bol_cancelar_h') as hc, cfg_int('bol_transferir_h') as ht
               from tickets t join event_dates d on d.id = t.event_date_id join events e on e.id = t.event_id where t.id = any($1::bigint[])) x`, [ids])).rows : [];
  return new Map(L.map((r) => [r.id, { transferir: r.t, transferirHasta: r.th, cancelar: r.c, cancelarHasta: r.ch, horasCancelar: r.hc, horasTransferir: r.ht }]));
}

export type OrdenVista = {
  numero: string; estado: string; pago: string | null; at: string; evento: { tz: string; slug: string; fecha: string; title: string; dia: string; h0: number; h1: number; venue: string; addr: string | null; lat: number | null; lng: number | null; edad: number; dark: boolean; img: string | null; org: string; start: string; end: string; pasado: boolean; hoy: boolean;
    /* 6f · Varios días: «vie 20 nov – dom 22 nov · 3 días» (la orden vive en el último día). */
    rango: string | null;
    /* 24 dic · Los días de ESTOS boletos (el .ics lleva cada uno a su hora; un boleto del jueves no dice el sábado). */
    dias: { start: string; end: string; dia: string; h0: number }[] };
  boletos: (BoletoVista & { v: Ventanas })[]; lineas: { n: string; q: number; unit: number }[]; subtotal: number; descuento: number; total: number; tarjeta: string | null; devuelto: number;
  // 6d · Ventanas, devoluciones de la orden (pendiente = en camino) y si tiene una ayuda abierta.
  devoluciones: { monto: number; estado: string; por: string; at: string; que: string | null }[]; ayuda: string | null;
};
export async function ordenBoletos(userId: string, numero: string, es: boolean): Promise<OrdenVista | null> {
  if (!NUM_B.test(String(numero))) return null;
  const o = (await qAcceso<{ id: string; st: string; pay: string | null; at: string; sub: number; desc: number; total: number; fid: string; l: { name: Bi; qty: number; unit: number }[];
    brand: string | null; l4: string | null; dev: number }>({ usuario: userId }, 
    `select o.id::text, o.status as st, o.pay_status as pay, to_char(o.sent_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, o.subtotal_cents as sub, o.discount_cents as desc, o.total_cents as total,
            o.details->>'event_date_id' as fid, (select coalesce(json_agg(json_build_object('name', l.name, 'qty', l.qty, 'unit', l.unit_price_cents) order by l.id), '[]') from operation_lines l where l.operation_id = o.id) as l,
            p.card_brand as brand, p.card_last4 as l4, coalesce(p.refunded_cents, 0) as dev
       from operations o left join payments p on p.operation_id = o.id and p.kind = 'full' where o.number = $1 and o.kind = 'tickets' and o.user_id = $2 and o.pay_mode = 'app'`, [numero, userId])).rows[0];
  if (!o) return null;
  const ev = await eventoDeFecha(o.fid, es, (await db().query<{ id: string }>(`select t.id::text from tickets t where t.operation_id = $1::bigint and t.holder_user_id = $2 and t.status in ('valid', 'used')`, [o.id, userId])).rows.map((x) => x.id));
  if (!ev) return null;
  const [B, D, A] = await Promise.all([
    db().query<FilaB>(`${SEL_B} where t.operation_id = $1::bigint and t.holder_user_id = $2 order by t.table_id nulls first, t.id`, [o.id, userId]),
    // 9v · Una fallida que el equipo resolvió a mano (el dinero salió por fuera) cuenta como hecha; una que se volvió a hacer (retry_of) ya la cuenta la nueva.
    qAcceso<{ monto: number; estado: string; por: string; at: string; que: NotaEquipo | null }>({ usuario: userId }, `select r.amount_cents as monto, case when r.status = 'failed' and r.manual_at is not null then 'done' else r.status end as estado, r.initiated_by as por, to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
                                                                             ${NOTA_EQUIPO} as que
                                                                             from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint
                                                                              and not (r.status = 'failed' and exists (select 1 from refunds y where y.retry_of = r.id)) order by r.id`, [o.id]),
    db().query<{ n: string }>(`select number as n from help_requests where operation_id = $1::bigint and user_id = $2`, [o.id, userId]),
  ]);
  const V = await ventanas(B.rows.map((b) => b.id));
  return {
    numero, estado: o.st, pago: o.pay, at: o.at, evento: ev, boletos: await Promise.all(B.rows.map(async (b) => ({ ...(await vistaBoleto(b, es, !ev.pasado)), v: V.get(b.id)! }))),
    lineas: o.l.map((l) => ({ n: bi(l.name, es), q: l.qty, unit: l.unit })), subtotal: o.sub, descuento: o.desc, total: o.total,
    tarjeta: o.brand && o.l4 ? `${o.brand.toUpperCase()} ·· ${o.l4}` : null, devuelto: o.dev,
    devoluciones: D.rows.map((d) => ({ ...d, que: d.que ? bi(decirEquipo(d.que), es) : null })), ayuda: A.rows[0]?.n ?? null,
  };
}
/* boletos: los de quien mira. En un evento de varios días la orden vive en el último: el día, la hora, «ya pasó» y «es hoy» salen de los días de SUS boletos (bol_fechas_validas), no de esa fecha. */
async function eventoDeFecha(fid: string, es: boolean, boletos: string[] = []): Promise<OrdenVista["evento"] | null> {
  const { DIRECCION_EVENTO, PUNTO_EVENTO } = await import("./punto");
  const r = (await db().query<{ tz: string; slug: string; title: Bi; ldate: string; h0: number; h1: number; venue: string; addr: string | null; lat: number | null; lng: number | null; edad: number; dark: boolean; img: string | null; org: string; start: string; end: string; pasado: boolean; hoy: boolean; ini: string | null; sn: number }>(
    `select ci.timezone as tz, e.slug, e.title, d.local_date::text as ldate, case when e.kind = 'span' then e.start_date::text end as ini, e.span_days as sn,
            (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0,
            (extract(epoch from d.ends_at - d.starts_at) / 60)::int + (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h1,
            case when e.venue_mode = 'other' then e.venue_name else b.name end as venue, ${DIRECCION_EVENTO("e", "b")} as addr, ${PUNTO_EVENTO("e", "b")}, e.min_age as edad, f.dark,
            ${FOTO_EVENTO("e")} as img, b.name as org,
            to_char(d.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as start, to_char(d.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "end",
            d.ends_at <= now() as pasado, d.local_date = (now() at time zone ci.timezone)::date as hoy
       from event_dates d join events e on e.id = d.event_id join businesses b on b.id = e.business_id join cities ci on ci.id = d.city_id join event_formats f on f.key = e.format where d.id = $1::bigint`, [fid])).rows[0];
  if (!r) return null;
  const S = r.ini && boletos.length ? (await db().query<{ start: string; end: string; dia: string; h0: number; h1: number; pasado: boolean; hoy: boolean; n: number }>(
    `select to_char(z.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as start, to_char(z.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "end", z.local_date::text as dia,
            (extract(hour from z.starts_at at time zone $2) * 60 + extract(minute from z.starts_at at time zone $2))::int as h0,
            (extract(epoch from z.ends_at - z.starts_at) / 60)::int + (extract(hour from z.starts_at at time zone $2) * 60 + extract(minute from z.starts_at at time zone $2))::int as h1,
            z.ends_at <= now() as pasado, z.local_date = (now() at time zone $2)::date as hoy
       from event_dates z where z.id in (select f from tickets t, unnest(bol_fechas_validas(t.id)) f where t.id = any($1::bigint[])) order by z.starts_at`, [boletos, r.tz])).rows : [];
  const uno = S.length === 1 ? S[0]! : null, prox = S.find((x) => !x.pasado) ?? S.at(-1);
  if (uno) Object.assign(r, { ldate: uno.dia, h0: uno.h0, h1: uno.h1, ini: null });
  if (prox) Object.assign(r, { start: S[0]!.start, end: S.at(-1)!.end, pasado: S.every((x) => x.pasado), hoy: S.some((x) => x.hoy) });
  return { dias: S.length ? S.map((x) => ({ start: x.start, end: x.end, dia: x.dia, h0: x.h0 })) : [{ start: r.start, end: r.end, dia: r.ldate, h0: r.h0 }],
    tz: r.tz, slug: r.slug, fecha: fid, title: bi(r.title, es), dia: r.ldate, h0: r.h0, h1: r.h1, venue: r.venue, addr: r.addr, lat: r.lat, lng: r.lng, edad: r.edad, dark: r.dark, img: r.img, org: r.org, start: r.start, end: r.end, pasado: r.pasado, hoy: r.hoy,
    rango: r.ini ? S.length > 1 ? `${diaCorto(S[0]!.dia, es)} – ${diaCorto(S.at(-1)!.dia, es)} · ${S.length} ${es ? "días" : "days"}` : `${diaCorto(r.ini, es)} – ${diaCorto(r.ldate, es)} · ${r.sn} ${es ? "días" : "days"}` : null };
}

/* Mi cuenta › Boletos: próximos y pasados (por fecha), con el estado de cada boleto. Sin QR en la lista (se abre cada uno). */
export type MisBoletos = { proximos: GrupoMis[]; pasados: GrupoMis[] };
export type GrupoMis = { numero: string; slug: string; fecha: string; title: string; dia: string; h0: number; venue: string; img: string | null; dark: boolean; n: number; mesa: boolean; vivos: number; porUsar: number; devueltos: number; codigos: string[];
  /* 6d · Recibido de otra persona (transferencia o cortesía): se abre el boleto, no la orden (la orden es de quien pagó). Transferidos = los que diste. */
  recibido: boolean; transferidos: number; enviando: number };
export async function misBoletos(userId: string, es: boolean): Promise<MisBoletos> {
  const r = (await db().query<{ num: string; slug: string; fid: string; title: Bi; ldate: string; h0: number; venue: string; img: string | null; dark: boolean; n: number; mesa: boolean; vivos: number; por_usar: number; dev: number; codigos: string[]; pasado: boolean; recibido: boolean; transferidos: number; enviando: number }>(
    `select o.number as num, e.slug, d.id::text as fid, e.title, (min(s.ini) at time zone ci.timezone)::date::text as ldate,
            (extract(hour from min(s.ini) at time zone ci.timezone) * 60 + extract(minute from min(s.ini) at time zone ci.timezone))::int as h0,
            case when e.venue_mode = 'other' then e.venue_name else b.name end as venue, f.dark,
            ${FOTO_EVENTO("e")} as img,
            count(t.id)::int as n, bool_or(t.table_id is not null) as mesa, count(t.id) filter (where t.status in ('valid', 'used'))::int as vivos,
            count(t.id) filter (where d.ends_at > now() and (t.status = 'valid' or (${SIGUE})))::int as por_usar,
            count(t.id) filter (where t.status = 'refunded')::int as dev, array_agg(t.code order by (t.status = 'valid') desc, t.id) as codigos, max(s.fin) <= now() as pasado,
            o.user_id <> $1 as recibido, count(t.id) filter (where t.status = 'replaced')::int as transferidos,
            count(t.id) filter (where exists (select 1 from ticket_transfers x where x.ticket_id = t.id and x.status = 'pending' and x.kind = 'transfer'))::int as enviando
       from tickets t join operations o on o.id = t.operation_id join event_dates d on d.id = t.event_date_id join events e on e.id = d.event_id join businesses b on b.id = e.business_id
       join cities ci on ci.id = d.city_id join event_formats f on f.key = e.format
       -- 24 dic · El día de SUS boletos (en varios días la orden vive en el último): el próximo que le toca y hasta cuándo.
       join lateral (select coalesce(min(z.starts_at) filter (where z.ends_at > now()), max(z.starts_at), d.starts_at) as ini, coalesce(max(z.ends_at), d.ends_at) as fin from event_dates z where z.id = any(bol_fechas_validas(t.id))) s on true
      where t.holder_user_id = $1 and o.status <> 'cancelled'
      group by o.id, e.id, d.id, b.name, ci.timezone, f.dark order by min(s.ini) desc limit 100`, [userId])).rows;
  // Un grupo cuyos boletos están todos transferidos (o enviándose) no tiene QR vivo «tuyo», pero sigue en Próximos mientras se envía.
  const g = (x: (typeof r)[number]): GrupoMis => ({ numero: x.num, slug: x.slug, fecha: x.fid, title: bi(x.title, es), dia: x.ldate, h0: x.h0, venue: x.venue, img: x.img, dark: x.dark, n: x.n, mesa: x.mesa, vivos: x.vivos, porUsar: x.por_usar, devueltos: x.dev, codigos: x.codigos,
    recibido: x.recibido, transferidos: x.transferidos, enviando: x.enviando });
  // Próximos: lo que todavía entra; lo que ya pasó, o sin boletos vivos (devueltos o anulados), va a Pasados.
  return { proximos: r.filter((x) => !x.pasado && (x.vivos > 0 || x.enviando > 0)).reverse().map(g), pasados: r.filter((x) => x.pasado || (x.vivos === 0 && x.enviando === 0)).map(g) };
}
export async function misBoletosN(userId: string | null): Promise<number> {
  if (!userId) return 0;
  return (await db().query<{ n: number }>(`select count(*)::int as n from tickets t where t.holder_user_id = $1 and t.status = 'valid' and exists (select 1 from event_dates z where z.id = any(bol_fechas_validas(t.id)) and z.ends_at > now())`, [userId])).rows[0]?.n ?? 0;
}
export async function miBoleto(userId: string, code: string, es: boolean): Promise<{ b: BoletoVista; numero: string; evento: OrdenVista["evento"]; mia: boolean; ventanas: Ventanas } | null> {
  if (!CODIGO_BOL.test(String(code))) return null;
  const b = (await db().query<FilaB & { num: string; mia: boolean }>(`${SEL_B.replace("select t.id::text", "select o.number as num, o.user_id = $2 and o.pay_mode = 'app' as mia, t.id::text")} join operations o on o.id = t.operation_id where t.code = $1 and t.holder_user_id = $2`, [code, userId])).rows[0];
  if (!b) return null;
  const ev = await eventoDeFecha(b.fid, es, [b.id]);
  if (!ev) return null;
  // mia = la compró esta persona (vuelve a su orden); recibido de otra persona = vuelve a Mis boletos.
  return { b: await vistaBoleto(b, es, !ev.pasado), numero: b.num, evento: ev, mia: b.mia, ventanas: (await ventanas([b.id])).get(b.id)! };
}

/* 8g · El boleto para su pase de Wallet (lib/pases/pases.ts): la MISMA vista que la pantalla del boleto —vistaBoleto: el mismo QR firmado,
   el mismo estado, lo mismo que se muestra— en los dos idiomas, por id. Solo la llama lib/pases (que ya revisó de quién es el pase). Guardián
   paseMismoQr: el pase nunca firma ni arma un QR por su cuenta. */
export type BoletoPase = { es: BoletoVista; en: BoletoVista; evento: { es: OrdenVista["evento"]; en: OrdenVista["evento"] }; holder: string | null; fid: string };
export async function boletoParaPase(ticketId: string): Promise<BoletoPase | null> {
  if (!/^\d{1,18}$/.test(String(ticketId))) return null;
  const b = (await db().query<FilaB & { uid: string | null }>(`${SEL_B.replace("select t.id::text", "select t.holder_user_id::text as uid, t.id::text")} where t.id = $1::bigint`, [ticketId])).rows[0];
  if (!b) return null;
  const [es, en] = await Promise.all([eventoDeFecha(b.fid, true, [b.id]), eventoDeFecha(b.fid, false, [b.id])]);
  if (!es || !en) return null;
  return { es: await vistaBoleto(b, true, !es.pasado), en: await vistaBoleto(b, false, !en.pasado), evento: { es, en }, holder: b.uid, fid: b.fid };
}

/* Seguridad · S-69 · «cobra» = quien mira tiene la parte «Cobros»: sin ella los montos no salen del servidor (null); los conteos, sí. */
/* ── Panel › Eventos › la ficha: lo vendido (evView). Solo de su negocio; compradores con nombre + inicial (sin teléfono ni correo). ── */
export type VentasPanel = {
  venta: EstadoVenta | null; aviso: string; pro: boolean; cobros: boolean;
  kpi: { vendidos: number; capacidad: number; mesas: number; mesasCap: number; ordenes: number; antes: number };
  dinero: { bruto: number; comision: number; descuentos: number; extras: number; depositos: number; neto: number } | null;
  tipos: { id: string; n: string; p: number; vendidos: number; quedan: number; cap: number }[];
  mesas: { n: string; quien: string; num: string }[];
  /* S-72 · antes: la compró a un dueño anterior: entra igual, pero su dinero no es del de hoy (ni lo ve ni lo devuelve). */
  compradores: { quien: string; num: string; boletos: number; mesa: boolean; extras: boolean; at: string; vivos: number; devuelto: number | null; estado: EstadoOrden; antes: boolean }[];
  fecha: string | null;
};
export async function ventasPanel(negocio: string, eventoId: string, fechaVer: string | null, cobra: boolean): Promise<VentasPanel | null> {
  if (!ID.test(eventoId)) return null;
  const e = (await db().query<{ id: string; kind: string }>(`select id::text, kind from events where id = $1::bigint and business_id = $2 and entry = 'tickets'`, [eventoId, negocio])).rows[0];
  if (!e) return null;
  // 6f · En una serie, todo es de LA FECHA QUE ESTÁS VIENDO (la próxima, si no se elige otra); un evento de varios días vende en su ancla.
  const d = (await db().query<{ fid: string }>(
    `select id::text as fid from event_dates where event_id = $1::bigint and ($2::bigint is null or id = $2::bigint) and status <> 'skipped'
        and ($3 <> 'span' or id = evt_ancla($1::bigint)) order by (ends_at > now()) desc, starts_at limit 1`, [eventoId, fechaVer && ID.test(fechaVer) ? fechaVer : null, e.kind])).rows[0];
  const f = e.kind === "series" ? d?.fid ?? "0" : null;
  if (d) await vencerApartados({ fecha: d.fid });
  const v = d ? await filaVenta(db(), d.fid) : null, est = v ? estadoDe(v) : null;
  const [T, M, K, C] = await Promise.all([
    db().query<{ id: string; n: Bi; p: number; vendidos: number; quedan: number; cap: number }>(
      `select t.id::text as id, t.name as n, t.price_cents as p, coalesce(sum(s.sold_n), 0)::int as vendidos, coalesce(sum(greatest(0, s.quantity - s.sold_n - s.held_n)), 0)::int as quedan, coalesce(sum(s.quantity), 0)::int as cap
         from ticket_types t left join ticket_stock s on s.ticket_type_id = t.id and ($2::bigint is null or s.event_date_id = $2::bigint) where t.event_id = $1::bigint and (not t.off or exists (select 1 from ticket_stock z where z.ticket_type_id = t.id and z.sold_n > 0))
        group by t.id order by t.sort, t.id`, [eventoId, f]),
    db().query<{ n: Bi; quien: string; num: string }>(
      `select /* pantalla */ et.zone as n, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Vecino') as quien, o.number as num
         from tickets t join event_tables et on et.id = t.table_id join operations o on o.id = t.operation_id join users u on u.id = o.user_id
        where t.event_id = $1::bigint and t.status in ('valid', 'used') and ($2::bigint is null or t.event_date_id = $2::bigint) order by t.id limit 60`, [eventoId, f]),
    qAcceso<{ vendidos: number; capacidad: number; mesas: number; mesascap: number; ordenes: number; bruto: number; comision: number; descuentos: number; extras: number; depositos: number; antes: number }>({ negocio }, 
      `select (select count(*)::int from tickets where event_id = $1::bigint and ticket_type_id is not null and status in ('valid', 'used') and kind = 'paid' and ($3::bigint is null or event_date_id = $3::bigint)) as vendidos,
              (select coalesce(sum(s.quantity), 0)::int from ticket_stock s join ticket_types t on t.id = s.ticket_type_id where t.event_id = $1::bigint and not t.off and ($3::bigint is null or s.event_date_id = $3::bigint)) as capacidad,
              (select count(*)::int from tickets where event_id = $1::bigint and table_id is not null and status in ('valid', 'used') and ($3::bigint is null or event_date_id = $3::bigint)) as mesas,
              (select coalesce(sum(s.quantity), 0)::int from table_stock s join event_tables t on t.id = s.table_id where t.event_id = $1::bigint and not t.off and ($3::bigint is null or s.event_date_id = $3::bigint)) as mesascap,
              -- S-72 (1247) · Los conteos son de todo el evento (la puerta los necesita); el dinero, solo de lo que vendió el dueño de hoy.
              count(o.id)::int as ordenes, count(o.id) filter (where not h.hoy)::int as antes,
              -- EVT-8 · Lo vendido menos lo devuelto y la comisión que de verdad se queda To'Latino, del libro (evt_tramo_calc, el mismo del pago del martes), de los tramos del dueño de hoy: nunca otra suma.
              (select coalesce(sum(q.gross - q.refunded), 0)::int from events e join event_dates d on d.event_id = e.id cross join lateral (select 0::bigint as t union all select o9.id from business_owner_changes o9 where o9.business_id = e.business_id) z cross join lateral evt_tramo_calc(d.id, z.t) q
                where e.id = $1::bigint and ($3::bigint is null or d.id = $3::bigint) and evt_tramo_de_hoy(e.business_id, z.t)) as bruto,
              (select coalesce(sum(q.fee), 0)::int from events e join event_dates d on d.event_id = e.id cross join lateral (select 0::bigint as t union all select o9.id from business_owner_changes o9 where o9.business_id = e.business_id) z cross join lateral evt_tramo_calc(d.id, z.t) q
                where e.id = $1::bigint and ($3::bigint is null or d.id = $3::bigint) and evt_tramo_de_hoy(e.business_id, z.t)) as comision,
              coalesce(sum(o.discount_cents) filter (where h.hoy), 0)::int as descuentos,
              (select coalesce(sum(l.line_total_cents), 0)::int from operation_lines l join operations z on z.id = l.operation_id where z.kind = 'tickets' and z.status = 'confirmed' and evt_tramo_de_hoy(z.business_id, evt_tramo(z.business_id, z.sent_at)) and (z.details->>'event_id')::bigint = $1::bigint
                  and ($3::bigint is null or (z.details->>'event_date_id')::bigint = $3::bigint) and l.options->0->>'k' = 'a') as extras,
              (select coalesce(sum(t.price_cents), 0)::int from tickets t join operations z on z.id = t.operation_id where t.event_id = $1::bigint and t.table_id is not null and t.status in ('valid', 'used') and evt_tramo_de_hoy(z.business_id, evt_tramo(z.business_id, z.sent_at)) and ($3::bigint is null or t.event_date_id = $3::bigint)) as depositos
         from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded') cross join lateral (select evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) as hoy) h
        where o.kind = 'tickets' and o.business_id = $2 and o.status = 'confirmed' and (o.details->>'event_id')::bigint = $1::bigint and ($3::bigint is null or (o.details->>'event_date_id')::bigint = $3::bigint)`, [eventoId, negocio, f]),
    qAcceso<{ quien: string; num: string; boletos: number; mesa: boolean; extras: boolean; at: string; vivos: number; usados: number; devueltos: number; anulados: number; cobrado: number; devuelto: number; antes: boolean }>({ negocio }, 
      `select /* pantalla */ coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Vecino') as quien, o.number as num,
              (select count(*)::int from tickets t where t.operation_id = o.id and t.ticket_type_id is not null and t.status <> 'replaced') as boletos,
              tk.vivos, tk.usados, tk.devueltos, tk.anulados, case when h.hoy then coalesce((select p.amount_cents from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded', 'refunded')), 0) else 0 end::int as cobrado,
              not h.hoy as antes, case when h.hoy then coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.status in ('pending', 'done')), 0) else 0 end::int as devuelto,
              exists (select 1 from tickets t where t.operation_id = o.id and t.table_id is not null) as mesa,
              exists (select 1 from operation_lines l where l.operation_id = o.id and l.options->0->>'k' = 'a') as extras,
              to_char(o.sent_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
         from operations o join users u on u.id = o.user_id cross join lateral (select evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) as hoy) h
         cross join lateral (select count(*) filter (where t.status = 'valid')::int as vivos, count(*) filter (where t.status = 'used')::int as usados, count(*) filter (where t.status = 'refunded')::int as devueltos,
                                    count(*) filter (where t.status = 'void')::int as anulados from tickets t where t.operation_id = o.id) tk
        where o.kind = 'tickets' and o.pay_mode = 'app' and o.business_id = $2 and o.status = 'confirmed' and (o.details->>'event_id')::bigint = $1::bigint
          and ($3::bigint is null or (o.details->>'event_date_id')::bigint = $3::bigint) order by o.id desc limit 100`, [eventoId, negocio, f]),
  ]);
  const k = K.rows[0]!;
  return {
    venta: est, aviso: est ? textoVenta(est, v!.hasta, true) : "", pro: !!v?.pro, cobros: !!v?.cuenta, fecha: d?.fid ?? null,
    kpi: { vendidos: k.vendidos, capacidad: k.capacidad, mesas: k.mesas, mesasCap: k.mesascap, ordenes: k.ordenes, antes: k.antes },
    dinero: cobra ? { bruto: k.bruto, comision: k.comision, descuentos: k.descuentos, extras: k.extras, depositos: k.depositos, neto: Math.max(0, k.bruto - k.comision) } : null,
    tipos: T.rows.map((t) => ({ id: t.id, n: t.n.es, p: t.p, vendidos: t.vendidos, quedan: t.quedan, cap: t.cap })),
    mesas: M.rows.map((m) => ({ n: m.n.es, quien: m.quien, num: m.num })),
    compradores: C.rows.map(({ usados, devueltos, anulados, cobrado, ...x }) => ({ ...x, devuelto: cobra ? x.devuelto : null, estado: cobra ? estadoOrden({ vivos: x.vivos, usados, devueltos, anulados }, x.devuelto, cobrado) : null })),
  };
}
/* «Reenviar boletos» desde el panel: un aviso en la app a quien compró (sin SMS ni datos del comprador para el negocio). */
export async function reenviarDesdePanel(negocio: string, numero: string): Promise<boolean> {
  if (!NUM_B.test(numero)) return false;
  const o = (await db().query<{ uid: string; title: Bi; id: string }>(`select user_id::text as uid, details->'title' as title, id::text from operations where number = $1 and kind = 'tickets' and business_id = $2 and status = 'confirmed'`, [numero, negocio])).rows[0];
  if (!o) return false;
  await db().query(`insert into ticket_log (ticket_id, operation_id, city_id, kind, by_kind) select id, operation_id, city_id, 'reenviado', 'business' from tickets where operation_id = $1::bigint`, [o.id]);
  await (await import("./avisos")).avisar(o.uid, "bol_reenviado", { evento: o.title }, { href: `/eventos/orden/${numero}`, ref: ["tickets", numero] });
  return true;
}
/* Lo vendido de cada evento para la lista del panel (barra de venta de evrow). */
export async function vendidosPorEvento(negocio: string): Promise<Record<string, number>> {
  const r = (await db().query<{ e: string; n: number }>(`select t.event_id::text as e, count(*)::int as n from tickets t join events e on e.id = t.event_id where e.business_id = $1 and t.ticket_type_id is not null and t.status in ('valid', 'used') group by t.event_id`, [negocio])).rows;
  return Object.fromEntries(r.map((x) => [x.e, x.n]));
}

export const dineroBol = dinero;
export const esPrueba = () => ENTORNO !== "produccion";
