import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { pasarLoDeAntes } from "./ayuda-de-quien";
import { alMomentoDelCliente, candadoTarjeta, decidirAlMomento, mandarAlMomento } from "./ayuda-momento";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { pagadoPorLinea, pagadoPorUnidades } from "./ayuda-platos-cuenta";
import { tapar } from "./compa/tapar";
import { cfgSql } from "./config";
import { FOTO_AYUDA_NEGOCIO } from "./fotos-privadas";
import { totalPagaSql } from "./reparto-comun";
import { soloLectura } from "./vista-equipo";

/* 1 ene 2027 · Comida, la ayuda plato por plato (docs/diseno/plan/comida-ayuda-motor.md, A1 a A4 y F2; 1513) · Cada plato se pide por su línea del pedido, con qué pasó y cuántos, y el servidor dice
   cuánto se pagó por eso (ayuda-platos-cuenta). Lo que llega de la pantalla nunca trae un monto. «Le falta algo» y «tamaño equivocado» no llevan: lo pone el negocio. El motivo y los platos de
   siempre (reason, items) se siguen llenando, así que el panel de hoy la lee igual. Con comida.ayuda_por_plato apagado no se abre ninguna; las abiertas se siguen leyendo.
   Es para un pedido de comida del día: un encargo, una venta con fecha, la comida de la semana, lo del camión y el mayoreo siguen con la ayuda de siempre. Guardián ayudaPorPlato. */
type Bi = { es: string; en: string };
export type Que = "no_llego" | "falta_algo" | "tamano" | "otro_plato" | "frio" | "danado";
export const QUES: readonly Que[] = ["no_llego", "falta_algo", "tamano", "otro_plato", "frio", "danado"];
const SIN_MONTO = new Set<Que>(["falta_algo", "tamano"]), CON_FOTO = new Set<Que>(["otro_plato", "frio", "danado"]);
const MOTIVO: Record<Que, "falta" | "equivocado" | "frio" | "danado"> = { no_llego: "falta", falta_algo: "falta", otro_plato: "equivocado", tamano: "equivocado", danado: "danado", frio: "frio" };
const ORDEN = ["falta", "equivocado", "danado", "frio"] as const;
export type PlatoIn = { linea?: unknown; q?: unknown; que?: unknown; cual?: unknown; foto?: unknown };
export type PlatosIn = { platos?: unknown; body?: unknown; wants?: unknown };
type No = { ok: false; msg: Bi };
export type ResPlatos = { ok: true; numero: string; monto: number | null; alMomento: boolean /* B7 · se devolvió ya; si no, contesta el negocio: nunca se dice por qué */ } | No;
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, ID = /^\d{1,18}$/;
const APAGADA = () => no("La ayuda con tu pedido se pide desde «Algo no está bien». Actualiza la pantalla.", "Order help is under “Something is wrong”. Refresh the screen.");

/* Un pedido del día de un negocio de Comida (alias o). */
export const PEDIDO_DEL_DIA = `(o.kind = 'order' and not o.mayoreo and exists (select 1 from businesses bc where bc.id = o.business_id and bc.category_id = 'NEG-FOOD') and not exists (select 1 from operation_encargos ee where ee.operation_id = o.id))`;
const ABIERTA = `flag_en_ciudad('comida.ayuda_por_plato', o.city_id) and ${PEDIDO_DEL_DIA}`;
const A_TIEMPO = `((o.status = 'done' or o.stage in ('delivered', 'picked_up')) and o.status <> 'cancelled' and coalesce(o.done_at, o.updated_at) > now() - interval '7 days')`;

export type LineaPagada = { id: string; n: Bi; qty: number; pagado: number | null };
/* Las líneas de un pedido con lo que se pagó por cada una (null: los números guardados no cuadran y no se promete un monto). */
export async function lineasPagadas(c: Pick<PoolClient, "query">, op: string): Promise<LineaPagada[]> {
  const L = (await c.query<{ id: string; n: Bi; qty: number; total: number; pct: string | null; alc: boolean; sub: number; tax: number; desc: number }>(
    `select l.id::text, coalesce(linea_nombre(l.item_id, l.name, l.operation_id), l.name) as n, l.qty, l.line_total_cents as total, tasa_de_linea(l)::text as pct, l.alcohol_class is not null as alc,
            o.subtotal_cents as sub, o.tax_cents as tax, o.discount_cents as desc
       from operation_lines l join operations o on o.id = l.operation_id where l.operation_id = $1::bigint and l.status = 'ok' and l.returned_at is null order by l.id`, [op])).rows;
  const m = L[0] ? pagadoPorLinea(L.map((l) => ({ id: l.id, total: l.total, qty: l.qty, pct: l.pct, alcohol: l.alc })), { sub: L[0].sub, tax: L[0].tax, desc: L[0].desc }) : null;
  return L.map((l) => ({ id: l.id, n: l.n, qty: l.qty, pagado: m?.get(l.id) ?? null }));
}

/* Lo que se enseña antes de pedir: los platos y cuánto se pagó por uno, por dos, hasta los que llevó. null: no es para este pedido. */
export type PlatoParaPedir = { linea: string; n: Bi; qty: number; montos: number[] | null };
export async function platosParaAyuda(userId: string, numero: string): Promise<{ platos: PlatoParaPedir[] } | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  return txAcceso({ usuario: userId }, async (c) => {
    const o = (await c.query<{ id: string }>(`select o.id::text from operations o where o.number = $1 and o.user_id = $2::uuid and ${ABIERTA} and ${A_TIEMPO} and not exists (select 1 from help_requests h where h.operation_id = o.id)`, [numero, userId])).rows[0];
    if (!o) return null;
    return { platos: (await lineasPagadas(c, o.id)).map((l) => ({ linea: l.id, n: l.n, qty: l.qty, montos: l.pagado === null ? null : Array.from({ length: l.qty }, (_, i) => pagadoPorUnidades(l.pagado!, l.qty, i + 1)) })) };
  });
}

type Plato = { linea: string; q: number; que: Que; cual: string | null; foto: string | null };
/* Lo que llega de la pantalla, con su forma (nada de dinero). */
export function leerPlatos(x: unknown): Plato[] | No {
  if (!Array.isArray(x) || !x.length || x.length > 60) return no("Elige qué platos.", "Choose which dishes.");
  const L: Plato[] = [];
  for (const y of x as (PlatoIn | null)[]) {
    const linea = String(y?.linea ?? ""), q = Number(y?.q), que = String(y?.que ?? "") as Que, cual = tapar(String(y?.cual ?? "").trim().slice(0, 200)).texto.slice(0, 200).trim() || null, foto = y?.foto ? String(y.foto).toLowerCase() : null;
    if (!ID.test(linea) || !Number.isInteger(q) || q < 1 || q > 99 || L.some((z) => z.linea === linea)) return no("Elige qué platos y cuántos.", "Choose which dishes and how many.");
    if (!QUES.includes(que)) return no("Elige qué pasó con cada plato.", "Choose what happened with each dish.");
    if (que === "falta_algo" && !cual) return no("Di qué le faltó al plato.", "Say what was missing from the dish.");
    if (foto && !UUID.test(foto)) return no("Sube la foto otra vez.", "Upload the photo again.");
    if (CON_FOTO.has(que) && !foto) return no("Agrega una foto de ese plato.", "Add a photo of that dish.");
    if (foto && L.some((z) => z.foto === foto)) return no("Cada plato lleva su propia foto.", "Each dish needs its own photo.");
    L.push({ linea, q, que, cual, foto });
  }
  return L;
}

/* Pedir la ayuda por platos. Candados, en este orden: la persona, su tarjeta, los cobros del pedido, el pedido y la solicitud nueva. Lo que vuelve al momento se anota aquí y se manda después del commit. */
export async function pedirPorPlatos(userId: string, numero: string, p: PlatosIn): Promise<ResPlatos> {
  if (!/^\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  const P = leerPlatos(p?.platos);
  if (!Array.isArray(P)) return P;
  const body = tapar(String(p?.body ?? "").trim().slice(0, 300)).texto.slice(0, 300) || null, wants = ["reponer", "devolver", "avisar"].includes(String(p?.wants)) ? String(p.wants) : "devolver";
  const r = await txAcceso({ usuario: userId }, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [userId]); // el de unir cuentas: la misma persona no pide dos veces a la vez
    await candadoTarjeta(c, userId, numero);
    await c.query(`select p.id from payments p join operations o on o.id = p.operation_id where o.number = $1 and o.user_id = $2::uuid and o.kind = 'order' order by p.id for update of p`, [numero, userId]);
    const o = (await c.query<{ id: string; biz: string; city: string; abierta: boolean; ok: boolean }>(
      `select o.id::text, o.business_id as biz, o.city_id as city, ${ABIERTA} as abierta, ${A_TIEMPO} as ok from operations o where o.number = $1 and o.user_id = $2::uuid and o.kind = 'order' for update of o`, [numero, userId])).rows[0];
    if (!o) return no("Ese pedido no existe.", "That order does not exist.");
    if (!o.abierta) return APAGADA();
    // El mismo toque otra vez (o desde otro teléfono): la misma solicitud, con el mismo resultado. Si pide otra cosa, ya tiene una.
    const ya = (await c.query<{ id: string; numero: string; monto: number | null; igual: boolean }>(
      `select h.id::text, h.number as numero, sum(i.amount_cents)::int as monto, coalesce(jsonb_agg(jsonb_build_array(i.line_id::text, i.qty, i.what) order by i.line_id) filter (where i.id is not null), '[]') = $2::jsonb as igual
         from help_requests h left join help_request_items i on i.help_id = h.id where h.operation_id = $1::bigint group by h.id`, [o.id, JSON.stringify([...P].sort((a, b) => (BigInt(a.linea) < BigInt(b.linea) ? -1 : 1)).map((x) => [x.linea, x.q, x.que]))])).rows[0];
    if (ya) return ya.igual ? { ok: true as const, dev: null, ya: ya.id, numero: ya.numero, monto: ya.monto } : no("Ya tienes una solicitud para este pedido.", "You already have a request for this order.");
    if (!o.ok) return no("La ayuda con un pedido se pide hasta 7 días después de recibirlo.", "Order help can be asked up to 7 days after you got it.");
    const L = new Map((await lineasPagadas(c, o.id)).map((l) => [l.id, l])), T: (Plato & { l: LineaPagada; monto: number | null })[] = [];
    for (const x of P) {
      const l = L.get(x.linea);
      if (!l) return no("Ese plato no es de este pedido.", "That dish is not in this order.");
      if (x.q > l.qty) return no(`De «${l.n.es}» pediste ${l.qty}.`, `You ordered ${l.qty} of “${l.n.en || l.n.es}”.`);
      T.push({ ...x, l, monto: SIN_MONTO.has(x.que) || l.pagado === null ? null : pagadoPorUnidades(l.pagado, l.qty, x.q) });
    }
    // Las fotos: de quien pide, privadas, ya revisadas y sin usar en otra cosa. Con candado, siempre en el mismo orden.
    const F = T.map((x) => x.foto).filter((f): f is string => !!f).sort();
    if (F.length && (await c.query(
      `select 1 from media where id = any($1::uuid[]) and uploaded_by = $2::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url = '/api/medios/privada/' || id::text
          and not exists (select 1 from rentals r where r.damage_photo = media.id or r.said_photo = media.id) and not foto_de_salud(media.id) order by id for update`, [F, userId])).rowCount !== F.length) return no("Sube la foto otra vez.", "Upload the photo again.");
    const { n, tope } = (await c.query<{ n: number; tope: number }>(`select count(*)::int as n, ${cfgSql("ayuda_tope_dia")} as tope from help_requests where user_id = $1::uuid and created_at > now() - interval '1 day'`, [userId])).rows[0]!;
    if (n >= tope) return no("Abriste muchas solicitudes hoy. Prueba mañana.", "You opened many requests today. Try tomorrow.");
    const motivo = ORDEN.find((m) => T.some((x) => MOTIVO[x.que] === m))!;
    const h = (await c.query<{ id: string; number: string }>(
      `insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, items, wants, body) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, $3, $4::uuid, $5, $6::jsonb, $7, $8)
       on conflict (operation_id) do nothing returning id::text, number`, [o.id, o.biz, o.city, userId, motivo, JSON.stringify(T.map((x) => ({ n: x.l.n.es, q: x.q, l: x.linea }))), wants, body])).rows[0];
    if (!h) throw new Error("ayuda: ese pedido ya tiene una solicitud"); // con el pedido tomado no pasa
    for (const [i, x] of T.entries()) {
      if (x.foto && !(await c.query(`update media set owner_kind = 'help', owner_id = $1, sort = $4 where id = $2::uuid and uploaded_by = $3::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null`, [h.id, x.foto, userId, i])).rowCount) throw new Error("ayuda: la foto ya no se puede usar");
      await c.query(`insert into help_request_items (help_id, line_id, business_id, user_id, city_id, qty, what, note, photo_id, amount_cents) values ($1::bigint, $2::bigint, $3, $4::uuid, $5, $6, $7, $8, $9::uuid, $10)`, [h.id, x.linea, o.biz, userId, o.city, x.q, x.que, x.cual, x.foto, x.monto]);
    }
    const dev = await decidirAlMomento(c, h.id);
    await pasarLoDeAntes(c, o.biz, o.id);
    return { ok: true as const, dev, ya: null, numero: h.number, monto: T.some((x) => x.monto !== null) ? T.reduce((a, x) => a + (x.monto ?? 0), 0) : null };
  });
  if (!r.ok) return r;
  const { dev, ya, ...si } = r;
  return { ...si, alMomento: ya ? !!(await alMomentoDelCliente(userId, numero)) : dev ? await mandarAlMomento(dev) : false };
}

/* Los platos de una ayuda, para quien la puede leer: quien pidió, el negocio (solo si la ayuda es suya, sin la foto cuando no le toca) y el equipo con su caso. */
export type PlatoAyuda = { linea: string; n: Bi; q: number; que: Que; cual: string | null; foto: string | null; monto: number | null };
const COLS = `i.line_id::text as linea, coalesce(linea_nombre(l.item_id, l.name, l.operation_id), l.name) as n, i.qty as q, i.what as que, i.note as cual, i.amount_cents as monto`;
const FOTO = `(select m.url from media m where m.id = i.photo_id and m.private and m.status = 'visible' and m.purged_at is null)`;
export const platosDelCliente = async (userId: string, numero: string): Promise<PlatoAyuda[]> =>
  (await qAcceso<PlatoAyuda>({ usuario: userId }, `select ${COLS}, ${FOTO} as foto from help_request_items i join help_requests h on h.id = i.help_id join operations o on o.id = h.operation_id join operation_lines l on l.id = i.line_id where o.number = $1 and h.user_id = $2::uuid and o.kind = 'order' order by i.id`, [numero, userId])).rows;
/* Para el equipo, dentro de su caso (quien llama ya declaró quién pregunta y comprobó que le toca). */
export async function platosDeLaAyuda(c: PoolClient, ayuda: string): Promise<PlatoAyuda[]> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "ayuda" });
  return (await c.query<PlatoAyuda>(`select ${COLS}, ${FOTO} as foto from help_request_items i join operation_lines l on l.id = i.line_id where i.help_id = $1::bigint order by i.id`, [ayuda])).rows;
}
export async function platosDelNegocio(negocio: string, numero: string): Promise<PlatoAyuda[]> {
  const ve = soloLectura();
  return (await qAcceso<PlatoAyuda>({ negocio }, `select ${COLS}, case when not $3::boolean and ${FOTO_AYUDA_NEGOCIO} then ${FOTO} end as foto from help_request_items i join help_requests h on h.id = i.help_id join operations o on o.id = h.operation_id join operation_lines l on l.id = i.line_id where o.number = $1 and h.business_id = $2 and o.kind = 'order' and ${AYUDA_DE_HOY()} order by i.id`, [numero, negocio, ve])).rows.map((x) => (ve ? { ...x, cual: null } : x));
}

/* F2 · El recibo por plato: lo pagado, lo devuelto y lo que quedó pagando. Lo devuelto sin decir de qué plato va aparte, y en el pedido entero. */
export type ReciboPlatos = { platos: { linea: string; n: Bi; qty: number; pagado: number | null; devuelto: number; queda: number | null }[]; sinPlato: number; pagado: number; devuelto: number; queda: number };
export async function reciboPorPlato(userId: string, numero: string): Promise<ReciboPlatos | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  return txAcceso({ usuario: userId }, async (c) => {
    const o = (await c.query<{ id: string; cobrado: number; devuelto: number }>(
      `select o.id::text, coalesce(p.cobrado, case when o.pay_mode <> 'app' then ${totalPagaSql("o")} end, 0)::int as cobrado, coalesce(p.devuelto, 0)::int as devuelto
         from operations o left join lateral (select sum(z.amount_cents) as cobrado, sum(z.refunded_cents) as devuelto from payments z where z.operation_id = o.id and z.kind = 'full' and z.status in ('captured', 'partially_refunded', 'refunded')) p on true
        where o.number = $1 and o.user_id = $2::uuid and ${PEDIDO_DEL_DIA}`, [numero, userId])).rows[0];
    if (!o) return null;
    const platos = (await lineasPagadas(c, o.id)).map((l) => ({ linea: l.id, n: l.n, qty: l.qty, pagado: l.pagado, devuelto: 0, queda: l.pagado }));
    return { platos, sinPlato: o.devuelto, pagado: o.cobrado, devuelto: o.devuelto, queda: o.cobrado - o.devuelto };
  });
}
