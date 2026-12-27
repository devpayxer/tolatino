import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { qAcceso, txAcceso } from "./acceso-db";
import { db } from "./db";
import { cuentaAlRecoger, errorFogon, leerLineas, productosDe, puedeVender, vencerFogon, ventaDe, type LineaF, type LineaIn, type NoFogon, type ProductoF } from "./fogon";
import { sinEntregaEncargo } from "./pedir";

/* F-2 (1404) · Pedido a mano: el negocio lo arma para alguien que se lo pidió por teléfono o en persona; la cantidad queda apartada y el enlace sirve para pagarlo, una vez y con cuenta.
   Comparado con Hotplate (enlace de pago) y Square (enlace de cobro que vence). El enlace no se guarda en claro ni enseña el nombre: solo qué es, para cuándo y cuánto falta para que venza. */
const TOKEN = /^[A-Za-z0-9_-]{32}$/, ID = /^\d{1,18}$/, UUID = /^[0-9a-f-]{36}$/, MAX_VIVOS = 50;
export const HORAS_ENLACE = [1, 2, 4, 12, 24, 48] as const;
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });
const huella = (t: string) => createHash("sha256").update(`fogon-enlace:${t}`).digest("hex");
const rastro = (c: { query: (q: string, v: unknown[]) => Promise<unknown> }, por: string, accion: string, venta: string, ciudad: string, despues: unknown) =>
  c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, $2, 'fogon', $3, $4, $5::jsonb)`, [por, accion, venta, ciudad, JSON.stringify(despues)]);

/* Quien llama ya exigió «Hoy y pedidos» de ese negocio. El enlace se devuelve una sola vez: después solo queda su huella. */
export async function crearPedidoAMano(negocio: string, por: string, x: { venta: string; hora: string; modo?: "pickup" | "delivery"; lineas: LineaIn[]; horas: number; para?: string }): Promise<{ ok: true; enlace: string; apartado: string; vence: string; total: number | null /* a domicilio depende de la dirección */ } | NoFogon> {
  if (!ID.test(String(x?.venta)) || !ID.test(String(x?.hora))) return no("Elige el día y la hora.", "Pick the day and time.");
  if (!HORAS_ENLACE.includes(x.horas as 1)) return no("Elige cuánto dura el enlace.", "Choose how long the link lasts.");
  const v = await ventaDe(db(), { id: x.venta });
  if (!v || v.biz !== negocio || v.estado === "borrador") return no("Esa venta no existe.", "That sale does not exist.");
  const pv = await puedeVender(db(), negocio), modo = x.modo === "delivery" ? "delivery" : "pickup", para = String(x.para ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 60) || null;
  if (!pv.ok) return pv;
  if (modo === "delivery") { const m = await sinEntregaEncargo(db(), pv.b, "otroDia"); if (m) return { ok: false, msg: m }; }
  await vencerFogon({ venta: x.venta });
  const t = randomBytes(24).toString("base64url");
  let P: ProductoF[] = [];
  try {
    return await txAcceso({ negocio }, async (c): Promise<{ ok: true; enlace: string; apartado: string; vence: string; total: number | null /* a domicilio depende de la dirección */ } | NoFogon> => {
      await c.query(`select pg_advisory_xact_lock(hashtextextended('fogon-enlaces:' || $1, 0))`, [x.venta]);
      await c.query(`select 1 from fogones where id = $1::bigint for share`, [x.venta]);
      if ((await c.query<{ n: number }>(`select count(*)::int as n from fogon_enlaces l join fogon_apartados a on a.id = fogon_actual(l.apartado_id) where l.fogon_id = $1::bigint and a.status = 'held'`, [x.venta])).rows[0]!.n >= MAX_VIVOS) return no(`Hasta ${MAX_VIVOS} enlaces por pagar a la vez en una venta.`, `Up to ${MAX_VIVOS} unpaid links at a time in a sale.`);
      P = await productosDe(c, x.venta);
      const l = leerLineas(P, x.lineas);
      if (!l.ok) return l;
      // Nunca vence después de lo último que se puede pedir para esa hora.
      const a = (await c.query<{ id: string; vence: string }>(`select n.id::text, to_char(h.v at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence from (select least(clock_timestamp() + make_interval(hours => $5::int), fogon_limite($2::bigint)) as v) h, lateral (select fogon_apartar(null, $1::bigint, $2::bigint, $3, $4::jsonb, $6, $7, h.v) as id) n`,
        [x.venta, x.hora, modo, JSON.stringify(l.L), x.horas, l.sub, l.unidades])).rows[0]!;
      await c.query(`insert into fogon_enlaces (apartado_id, fogon_id, business_id, city_id, huella, para, created_by) select $1::uuid, f.id, f.business_id, f.city_id, $3, $4, $5::uuid from fogones f where f.id = $2::bigint`, [a.id, x.venta, huella(t), para, por]);
      if (l.notas) await c.query(`update fogon_apartados set notas = $2::jsonb where id = $1::uuid`, [a.id, l.notas]);
      await rastro(c, por, "fogon.enlace.crear", x.venta, pv.b.city, { apartado: a.id, unidades: l.unidades, vence: a.vence });
      return { ok: true, enlace: t, apartado: a.id, vence: a.vence, total: modo === "pickup" ? (await cuentaAlRecoger(c, pv.b.city, l.L, l.sub)).total : null };
    });
  } catch (e) { const m = errorFogon(e, P); if (m) return m; throw e; }
}
/* Los enlaces de una venta, para su negocio. */
export async function enlacesDeVenta(negocio: string, venta: string): Promise<{ apartado: string; para: string | null; estado: "por_pagar" | "pagado" | "vencido"; numero: string | null; vence: string; unidades: number }[]> {
  if (!ID.test(String(venta))) return [];
  return (await qAcceso<{ apartado: string; para: string | null; estado: "por_pagar" | "pagado" | "vencido"; numero: string | null; vence: string; unidades: number }>({ negocio },
    `select l.apartado_id::text as apartado, l.para, case a.status when 'held' then 'por_pagar' when 'converted' then 'pagado' else 'vencido' end as estado, o.number as numero, to_char(a.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence, a.unidades::int as unidades
       from fogon_enlaces l join fogon_apartados a on a.id = fogon_actual(l.apartado_id) left join operations o on o.id = a.operation_id where l.business_id = $1 and l.fogon_id = $2::bigint order by l.id desc limit 100`, [negocio, venta])).rows;
}
/* El negocio lo quita: la cantidad vuelve. Si ya se está pagando, no. */
export async function quitarEnlace(negocio: string, por: string, apartado: string): Promise<{ ok: true } | NoFogon> {
  if (!UUID.test(String(apartado))) return no("Ese enlace no existe.", "That link does not exist.");
  return txAcceso({ negocio }, async (c): Promise<{ ok: true } | NoFogon> => {
    // Si al esperar el candado el carrito pasó a otro (cambiaron la hora), se busca el de ahora.
    for (let i = 0; i < 4; i++) {
    const a = (await c.query<{ id: string; st: string; venta: string; city: string; pagando: boolean }>(`select a.id::text, a.status as st, a.fogon_id::text as venta, a.city_id as city, coalesce(a.pagando_hasta > clock_timestamp(), false) as pagando from fogon_apartados a where a.id = fogon_actual($1::uuid) and exists (select 1 from fogon_enlaces l where l.apartado_id = $1::uuid and l.business_id = $2) for update of a`, [apartado, negocio])).rows[0];
    if (!a) return no("Ese enlace no existe.", "That link does not exist.");
    if (a.st === "converted") return no("Ese enlace ya se pagó: cancélalo desde su pedido.", "That link was already paid: cancel it from its order.");
    if (a.pagando) return no("Lo están pagando en este momento. Espera un minuto.", "It is being paid right now. Wait a minute.");
    if (a.st === "held") { await c.query(`select fogon_soltar($1::uuid, 'released')`, [a.id]); await rastro(c, por, "fogon.enlace.quitar", a.venta, a.city, { apartado }); return { ok: true }; }
    const ya = (await c.query<{ id: string | null }>(`select fogon_actual($1::uuid)::text as id`, [apartado])).rows[0]?.id;
    if (!ya || ya === a.id) return { ok: true }; // ya no está apartado
    }
    return no("Lo están cambiando en este momento. Prueba otra vez.", "It is being changed right now. Try again.");
  });
}
/* Lo que se ve antes de entrar con una cuenta: qué es y cuándo vence. Sin nombres, sin direcciones y sin el número del carrito. */
export async function verEnlace(t: string): Promise<{ enlace: string; total: number | null; negocio: string; negocioId: string; titulo: { es: string; en: string }; lineas: Pick<LineaF, "n" | "q" | "unit">[]; fecha: string; hora: string; modo: "pickup" | "delivery"; segundos: number; estado: "vivo" | "pagado" | "vencido" } | null> {
  if (typeof t !== "string" || !TOKEN.test(t)) return null;
  const x = (await qAcceso<{ enlace: string; city: string; sub: number; negocio: string; negocioId: string; titulo: { es: string; en: string }; l: LineaF[]; fecha: string; hora: string; modo: "pickup" | "delivery"; segundos: number; estado: "vivo" | "pagado" | "vencido" }>({ sistema: "fogon" },
    `select f.enlace, a.city_id as city, a.subtotal_cents as sub, b.name as negocio, b.id as "negocioId", f.titulo, a.lineas as l, d.fecha::text as fecha, to_char(h.inicio at time zone zona_ciudad(a.city_id), 'HH24:MI') as hora, a.modo, greatest(0, extract(epoch from a.expires_at - clock_timestamp()))::int as segundos,
            case when a.status = 'converted' then 'pagado' when a.status = 'held' and a.expires_at > clock_timestamp() and f.estado in ('programada', 'cerrada') then 'vivo' else 'vencido' end as estado
       from fogon_enlaces l join fogon_apartados a on a.id = fogon_actual(l.apartado_id) join fogones f on f.id = a.fogon_id join businesses b on b.id = f.business_id join fogon_horas h on h.id = a.hora_id join fogon_dias d on d.id = h.dia_id where l.huella = $1`, [huella(t)])).rows[0];
  if (!x) return null;
  const { l, city, sub, ...r } = x;
  return { ...r, total: r.modo === "pickup" ? (await cuentaAlRecoger(db(), city, l, sub)).total : null, lineas: l.map((y) => ({ n: y.n, q: y.q, unit: y.unit })) };
}
/* Con su cuenta: desde aquí es su carrito y se paga como cualquiera (lib/fogon › pagarFogon). */
export async function tomarEnlace(userId: string, t: string): Promise<{ ok: true; apartado: string; pagado: boolean } | NoFogon> {
  const NO = no("Ese enlace no existe.", "That link does not exist.");
  if (typeof t !== "string" || !TOKEN.test(t)) return NO;
  const x = (await txAcceso({ usuario: userId }, (c) => c.query<{ r: string; ap: string | null }>(`select r, ap::text from fogon_tomar($1, $2::uuid)`, [huella(t), userId]))).rows[0]!;
  if ((x.r === "mio" || x.r === "pagado") && x.ap) return { ok: true, apartado: x.ap, pagado: x.r === "pagado" };
  if (x.r === "otro") return no("Este enlace ya lo está usando otra cuenta.", "Another account is already using this link.");
  if (x.r === "carrito") return no("Ya tienes un carrito abierto en esta venta. Págalo o vacíalo, y vuelve a abrir el enlace.", "You already have an open cart in this sale. Pay for it or empty it, then open the link again.");
  if (x.r === "vencido") return no("Este enlace venció. Pídele otro al negocio.", "This link expired. Ask the business for a new one.");
  return NO;
}
/* El nombre que puso el negocio se borra 30 días después de creado: ya no hace falta. */
export async function purgarEnlaces(): Promise<void> {
  await qAcceso({ sistema: "fogon" }, `update fogon_enlaces set para = null where para is not null and created_at < now() - interval '30 days'`);
}
