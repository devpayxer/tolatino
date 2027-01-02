import "server-only";
import { DE_ANTES, YA_ERA_DE_OTRO } from "./de-quien-sql";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { alCliente, errorMedida, type NoMedida } from "./medida";
import { MOTIVOS, type EstadoMedida, type MotivoMedida, type OpcionMedida } from "./medida-comun";
import { comision } from "./cobros";
import { valor } from "./config";
import { db, tx } from "./db";
import { usd } from "./dinero-comun";
import { FOTO_PASTEL } from "./foto-pastel";
import { fotosDeCatalogoOk, fotosPorAviso } from "./fotos-catalogo";
import { puedeVender } from "./fogon";
import { notaLinea } from "./nota-linea";
import { soloLectura } from "./vista-equipo";

/* C-7c (plan docs/diseno/plan/comida-parte-2.md; base 1431) · El pastel a la medida, del lado del negocio: lo que ofrece, los pedidos de precio, ponerle precio y «No puedo hacerlo». Quien llama ya exigió
   «Hoy y pedidos» de ese negocio. Comparado con Square (el estimado: precio, qué incluye y hasta cuándo vale) y Etsy (el pedido a la medida se contesta desde el mismo mensaje).
   Lo personal (la idea, las alergias, las fotos) lo lee solo ese negocio, con su acceso; el equipo mirando el panel (solo lectura) no lo recibe. */
type Bi = { es: string; en: string };
const no = (es: string, en: string): NoMedida => ({ ok: false, msg: { es, en } });
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PARED = "'YYYY-MM-DD HH24:MI'";
const ent = (v: unknown, a: number, z: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= a && v <= z;
const T = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, n);

export type PastelPanel = { id: string; nombre: Bi; desde: number; clase: string; sabores: OpcionMedida[]; rellenos: OpcionMedida[]; min: number; max: number; lead: number; cap: number; activo: boolean; fotos: string[]; tasa: boolean };
const PASTEL = `p.id::text, p.nombre, p.desde_cents as desde, p.tax_class as clase, p.sabores, p.rellenos, p.porc_min as min, p.porc_max as max, p.lead_days as lead, p.cap_dia as cap, p.activo, ${FOTO_PASTEL("p.id")} as fotos, medida_tasa(p.id) is not null as tasa`;
export const pastelesPanel = async (negocio: string): Promise<PastelPanel[]> => (await db().query<PastelPanel>(`select ${PASTEL} from medida_pasteles p where p.business_id = $1 and p.retirado_at is null order by p.sort, p.id`, [negocio])).rows;

export type FilaMedida = { id: string; estado: EstadoMedida; cliente: string; nombre: Bi; porciones: number; fecha: string; para: string; responde: string; cents: number | null; vence: string | null; numero: string | null; foto: string | null };
export type MedidasPanel = { ciudad: boolean; pausado: string | null; falta: Bi | null; pasteles: PastelPanel[]; esperan: FilaMedida[]; mandados: FilaMedida[]; pagados: FilaMedida[] };
const FILA = `select m.id::text, m.estado, coalesce(nullif(btrim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '') as cliente, m.nombre, m.porciones, m.fecha::text as fecha, to_char(m.para at time zone c.timezone, ${PARED}) as para, to_char(m.respond_by at time zone c.timezone, ${PARED}) as responde,
       coalesce(v.cents, (select p.cents from medida_precios p where p.medida_id = m.id order by p.id desc limit 1)) as cents, to_char(v.vale_hasta at time zone c.timezone, ${PARED}) as vence, o.number as numero, case when $2::boolean then null else (select q.url from medida_fotos x join media q on q.id = x.media_id where x.medida_id = m.id and x.quitada_at is null and q.status = 'visible' and q.purged_at is null order by x.sort, q.id limit 1) end as foto
  from medidas m join users u on u.id = m.user_id join cities c on c.id = m.city_id left join operations o on o.id = m.operation_id left join lateral medida_precio_vigente(m.id) v on true where m.business_id = $1`;
/* que: «lista», los pedidos; «entrada», cuántos esperan; «ajustes» y «sin», lo que se ofrece y ningún pedido (quien lleva el menú sin «Hoy y pedidos» no lee los de nadie). */
export async function medidasPanel(negocio: string, que: "lista" | "entrada" | "ajustes" | "sin"): Promise<MedidasPanel | null> {
  const n = (await db().query<{ ciudad: boolean; pausado: string | null }>(`select flag_en_ciudad('comida.pastel_medida', city_id) as ciudad, modules_off->'medida'->>'reason' as pausado from businesses where id = $1 and category_id = 'NEG-FOOD'`, [negocio])).rows[0];
  if (!n) return null;
  const pasteles = await pastelesPanel(negocio), v = [negocio, soloLectura()], filas = (r: { rows: FilaMedida[] }) => r.rows;
  const falta = async () => { const pv = n.ciudad && pasteles.length ? await puedeVender(db(), negocio, "medida", true) : null; return pv && !pv.ok ? pv.msg : null; };
  if (que === "ajustes" || que === "sin") return { ...n, falta: que === "ajustes" ? await falta() : null, pasteles, esperan: [], mandados: [], pagados: [] };
  // La entrada en «Lo que vendes» solo cuenta los que esperan; la pantalla, las tres listas.
  const esperan = filas(await qAcceso<FilaMedida>({ negocio }, `${FILA} and m.estado = 'pidiendo' and m.respond_by > now() order by m.respond_by, m.id limit 60`, v));
  if (que === "entrada") return { ...n, falta: null, pasteles, esperan, mandados: [], pagados: [] };
  const [mandados, pagados, f] = await Promise.all([qAcceso<FilaMedida>({ negocio }, `${FILA} and m.estado = 'precio' and v.id is not null order by v.vale_hasta, m.id limit 60`, v).then(filas), qAcceso<FilaMedida>({ negocio }, `${FILA} and m.estado = 'pagada' and o.status = 'confirmed' order by m.para, m.id limit 60`, v).then(filas), falta()]);
  return { ...n, falta: f, pasteles, esperan, mandados, pagados };
}

export type MedidaPanel = FilaMedida & { hora: string; sabor: Bi | null; relleno: Bi | null; modo: "pickup" | "delivery"; version: number; idea: string | null; alergenos: string[]; alergiaNota: string | null; incluye: string | null; fotos: string[]; nPagados: number; cap: number; comision: number /* centésimas de % */; vencida: boolean; motivo: MotivoMedida | null; hilo: string | null; desde: number };
export async function medidaPanel(negocio: string, id: string): Promise<MedidaPanel | null> {
  if (!UUID.test(id)) return null;
  const ver = soloLectura();
  const m = (await qAcceso<Omit<MedidaPanel, "comision">>({ negocio },
    `select f.*, to_char(m.para at time zone c.timezone, 'HH24:MI') as hora, m.sabor, m.relleno, m.modo, m.version, m.motivo, case when not $2::boolean then d.idea end as idea, case when $2::boolean then '{}'::text[] else coalesce(d.alergenos, '{}'::text[]) end as alergenos, case when not $2::boolean then d.alergia_nota end as "alergiaNota",
            case when not $2::boolean then d.incluye end as incluye, p.cap_dia as cap, p.desde_cents as desde, medidas_del_dia(m.pastel_id, m.fecha) as "nPagados", m.estado = 'pidiendo' and m.respond_by <= now() or m.estado = 'precio' and f.vence is null as vencida, (select t.id::text from chat_threads t where t.user_id = m.user_id and t.business_id = m.business_id and t.blocked_at is null) as hilo,
            case when $2::boolean then '{}'::text[] else array(select q.url from medida_fotos x join media q on q.id = x.media_id where x.medida_id = m.id and x.quitada_at is null and q.status = 'visible' and q.purged_at is null order by x.sort, q.id) end as fotos
       from (${FILA} and m.id = $3::uuid) f join medidas m on m.id = uuid_o_nulo(f.id) join cities c on c.id = m.city_id join medida_pasteles p on p.id = m.pastel_id left join medida_datos d on d.medida_id = m.id
      where not (case when m.operation_id is not null then ${YA_ERA_DE_OTRO("m.operation_id")} when m.estado in ('pidiendo', 'precio') then false else ${DE_ANTES("coalesce(m.cerrada_at, m.updated_at)")} end)`, [negocio, ver, id])).rows[0];
  return m ? { ...m, comision: await comision(db(), "ped", 10000) } : null;
}

/* Un pastel a la medida pagado, para recoger: se entrega con el código de quien lo pidió o, desde su hora, con su identificación. El código nunca llega al panel. */
export type EntregaMedidaP = { agotado: boolean; quedan: number; idYa: boolean };
export async function entregaMedida(op: string): Promise<EntregaMedidaP | null> {
  const k = (await db().query<{ n: number | null; ya: boolean }>(`select k.intentos as n, o.scheduled_at <= now() as ya from operations o left join delivery_codes k on k.operation_id = o.id where o.id = $1::bigint and o.mode = 'pickup' and o.status = 'confirmed' and (medida_de(o.id) or semana_de(o.id) or camion_de(o.id))`, [op])).rows[0];
  if (!k) return null;
  const q = Math.max(0, (await valor("entrega_codigo_intentos")) - (k.n ?? 99));
  return { agotado: q === 0, quedan: q, idYa: k.ya };
}

/* ── Ponerle precio ── version: la que vio el negocio; si la persona cambió lo que pide mientras tanto, no entra (la base lo repite). */
async function enNegocio<R>(negocio: string, fn: (c: PoolClient) => Promise<R>): Promise<R | NoMedida> {
  try { return await txAcceso({ negocio }, fn); } catch (e) { const m = errorMedida(e); if (m) return m; throw e; }
}
type Tomada = { estado: EstadoMedida; version: number; biz: string; modo: string };
const tomar = async (c: PoolClient, negocio: string, id: string) => (await c.query<Tomada>(`select estado, version, business_id as biz, modo from medidas where id = $1::uuid and business_id = $2 for update`, [id, negocio])).rows[0];
const NO_ES = no("Ese pedido de precio no existe.", "That price request does not exist.");
const CAMBIO = no("Este pedido de precio ya cambió. Actualiza la pantalla.", "This price request already changed. Refresh the screen.");
export async function ponerPrecio(negocio: string, por: string, id: string, x: { version: number; cents: number; incluye?: string }): Promise<{ ok: true } | NoMedida> {
  if (!UUID.test(String(id))) return NO_ES;
  if (!ent(x?.cents, 100, 1000000)) return no("Pon un precio entre $1 y $10,000.", "Set a price between $1 and $10,000.");
  const t = notaLinea(x.incluye, 300);
  if (!t.ok) return t;
  const pv = await puedeVender(db(), negocio, "medida", true);
  if (!pv.ok) return no("Ahora no puedes mandar precios: revisa que tu negocio esté abierto al público y cobrando con tarjeta.", "You can’t send prices right now: check that your business is live and taking cards.");
  const r = await enNegocio(negocio, async (c): Promise<{ ok: true; precio: string } | NoMedida> => {
    const m = await tomar(c, negocio, id);
    if (!m) return NO_ES;
    if (m.version !== x.version || (m.estado !== "pidiendo" && m.estado !== "precio")) return CAMBIO;
    const min = m.modo !== "delivery" ? 0 : pv.b.tramos?.length ? Math.min(...pv.b.tramos.map((y) => y.min)) : pv.b.min_order_cents; // C-7a · con envío por distancia, el más bajo: el precio lo pone el negocio, y la distancia solo cambia el envío
    if (min && x.cents < min) return no(`Tú llevas a domicilio desde ${usd(min)}. Pon ese precio o más, o cambia tu mínimo en Entrega.`, `You deliver from ${usd(min)}. Set that price or more, or change your minimum in Delivery.`);
    // El mismo precio que ya está puesto (dos toques): no se repite ni se avisa otra vez.
    const ya = (await c.query<{ id: string }>(`select v.id::text from medida_precio_vigente($1::uuid) v join medida_datos d on d.medida_id = $1::uuid where v.cents = $2 and coalesce(d.incluye, '') = $3`, [id, x.cents, t.nota ?? ""])).rows[0];
    if (ya) return { ok: true, precio: ya.id };
    const p = (await c.query<{ id: string }>(`insert into medida_precios (medida_id, city_id, version, cents, vale_hasta, created_by) select $1::uuid, m.city_id, $2, $3, now(), $4::uuid from medidas m where m.id = $1::uuid returning id::text`, [id, m.version, x.cents, por])).rows[0]!.id;
    await c.query(`update medida_datos set incluye = $2, mensaje = null where medida_id = $1::uuid`, [id, t.nota || null]);
    return { ok: true, precio: p };
  });
  if (!r.ok) return r;
  await alCliente(id, "med_precio", `med_precio:${r.precio}`);
  return { ok: true };
}
export async function noPuedo(negocio: string, id: string, x: { version: number; motivo: string; mensaje?: string }): Promise<{ ok: true } | NoMedida> {
  if (!UUID.test(String(id))) return NO_ES;
  if (!MOTIVOS.some((m) => m.k === x?.motivo)) return no("Elige por qué.", "Pick the reason.");
  const t = notaLinea(x.mensaje, 300);
  if (!t.ok) return t;
  const r = await enNegocio(negocio, async (c): Promise<{ ok: true } | NoMedida> => {
    const m = await tomar(c, negocio, id);
    if (!m) return NO_ES;
    if (m.estado === "no_puede" && m.version === x.version) return { ok: true };
    if (m.version !== x.version || (m.estado !== "pidiendo" && m.estado !== "precio")) return CAMBIO;
    await c.query(`update medidas set estado = 'no_puede', motivo = $2 where id = $1::uuid`, [id, x.motivo]);
    await c.query(`update medida_datos set mensaje = $2, incluye = null where medida_id = $1::uuid`, [id, t.nota || null]);
    return { ok: true };
  });
  if (!r.ok) return r;
  await alCliente(id, "med_no", `med_no:${id}:${x.version}`);
  return { ok: true };
}
/* «Preguntar algo»: la conversación de siempre con quien pidió, solo mientras su pedido de precio está abierto y sin bloqueo. No se puede buscar ni escribir a nadie más desde aquí. */
export async function preguntar(negocio: string, id: string): Promise<{ ok: true; hilo: string } | NoMedida> {
  if (!UUID.test(String(id)) || soloLectura()) return NO_ES;
  const t = (await qAcceso<{ id: string }>({ negocio },
    `insert into chat_threads (user_id, business_id, city_id, context) select m.user_id, m.business_id, m.city_id, jsonb_build_object('es', coalesce(m.nombre->>'es', ''), 'en', coalesce(m.nombre->>'en', '')) from medidas m join users u on u.id = m.user_id
      where m.id = $1::uuid and m.business_id = $2 and m.estado in ('pidiendo', 'precio') and u.status in ('active', 'muted')
     on conflict (user_id, business_id) do update set last_at = chat_threads.last_at where chat_threads.blocked_at is null returning id::text`, [id, negocio])).rows[0];
  return t ? { ok: true, hilo: t.id } : no("No se le puede escribir por esto.", "You can’t message them about this.");
}

/* ── Los ajustes de un pastel ── Lo ya pedido conserva su nombre y sus plazos; un precio puesto no cambia. */
export type PastelIn = { nombre: Bi; desde: number; clase: string; sabores: string[]; rellenos: string[]; min: number; max: number; lead: number; cap: number; fotos: string[]; activo: boolean };
const opciones = (L: unknown, antes: OpcionMedida[]): OpcionMedida[] | null => {
  if (!Array.isArray(L) || L.length > 12) return null;
  const R = L.map((x) => T(x, 40)).filter(Boolean);
  if (new Set(R.map((x) => x.toLowerCase())).size !== R.length) return null;
  return R.map((es) => antes.find((a) => a.es === es) ?? { es, en: es });
};
export async function guardarPastel(negocio: string, por: string, id: string | null, x: PastelIn): Promise<{ ok: true; id: string } | NoMedida> {
  if (id != null && !ID.test(id)) return no("Ese pastel no existe.", "That cake does not exist.");
  const es = T(x?.nombre?.es, 60), nombre = { es, en: T(x?.nombre?.en, 60) || es };
  if (es.length < 2) return no("Ponle un nombre.", "Give it a name.");
  if (!ent(x.desde, 100, 1000000)) return no("Pon desde cuánto cuesta, entre $1 y $10,000.", "Set the starting price, between $1 and $10,000.");
  if (!["comida_preparada", "comida_casa", "exento"].includes(x.clase)) return no("Elige su impuesto.", "Choose its tax.");
  if (!ent(x.min, 1, 500) || !ent(x.max, 1, 500) || x.min > x.max) return no("Revisa las porciones: el mínimo no puede pasar del máximo.", "Check the servings: the minimum can’t be above the maximum.");
  if (!ent(x.lead, 1, 60)) return no("Los días de anticipación van de 1 a 60.", "Days ahead go from 1 to 60.");
  if (!ent(x.cap, 1, 99)) return no("Los pasteles por día van de 1 a 99.", "Cakes per day go from 1 to 99.");
  const fotos = Array.isArray(x.fotos) ? [...new Set(x.fotos.map(String))] : [];
  if (fotos.length > 6) return no("Hasta 6 fotos.", "Up to 6 photos.");
  // El nombre y las opciones viajan en avisos: sin teléfonos, correos ni enlaces.
  for (const t of [nombre.es, nombre.en, ...(Array.isArray(x.sabores) ? x.sabores : []), ...(Array.isArray(x.rellenos) ? x.rellenos : [])]) { const n = notaLinea(t, 60); if (!n.ok) return n; }
  const r = await tx(async (c): Promise<{ ok: true; id: string } | NoMedida> => {
    const n = (await c.query<{ city: string }>(`select city_id as city from businesses where id = $1 and category_id = 'NEG-FOOD' and flag_en_ciudad('comida.pastel_medida', city_id)`, [negocio])).rows[0];
    if (!n) return no("Todavía no está disponible en tu ciudad.", "It is not available in your city yet.");
    await (await import("./acceso-db")).ponerAcceso(c, { negocio });
    const v = id ? (await c.query<PastelPanel>(`select ${PASTEL} from medida_pasteles p where p.id = $1::bigint and p.business_id = $2 and p.retirado_at is null for update of p`, [id, negocio])).rows[0] : undefined;
    if (id && !v) return no("Ese pastel no existe.", "That cake does not exist.");
    if (!id && (await c.query<{ n: number }>(`select count(*)::int as n from medida_pasteles where business_id = $1 and retirado_at is null`, [negocio])).rows[0]!.n >= 30) return no("Puedes tener hasta 30.", "You can have up to 30.");
    const sab = opciones(x.sabores, v?.sabores ?? []), rel = opciones(x.rellenos, v?.rellenos ?? []);
    if (!sab || !rel) return no("Revisa los sabores y los rellenos: hasta 12, sin repetir.", "Check the flavors and fillings: up to 12, without repeating.");
    const nuevas = fotos.filter((f) => !v?.fotos.includes(f));
    if (nuevas.length) {
      const der = await fotosPorAviso(c, { negocio, userId: por, itemId: null, fotos: nuevas });
      if (der) return no(der.es, der.en);
      if (!(await fotosDeCatalogoOk(c, { negocio, userId: por, itemId: null, fotos: nuevas }))) return no("Una de las fotos no se puede usar. Súbela otra vez.", "One of the photos can't be used. Upload it again.");
    }
    const V = [JSON.stringify(nombre), x.desde, x.clase, JSON.stringify(sab), JSON.stringify(rel), x.min, x.max, x.lead, x.cap, x.activo !== false];
    const pid = v ? v.id : (await c.query<{ id: string }>(`insert into medida_pasteles (business_id, city_id, nombre, desde_cents, tax_class, sabores, rellenos, porc_min, porc_max, lead_days, cap_dia, activo) values ($1, $2, $3::jsonb, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11, $12) returning id::text`, [negocio, n.city, ...V])).rows[0]!.id;
    if (v) await c.query(`update medida_pasteles set nombre = $2::jsonb, desde_cents = $3, tax_class = $4, sabores = $5::jsonb, rellenos = $6::jsonb, porc_min = $7, porc_max = $8, lead_days = $9, cap_dia = $10, activo = $11 where id = $1::bigint`, [pid, ...V]);
    await c.query(`update medida_pastel_fotos f set quitada_at = now() from media m where m.id = f.media_id and f.pastel_id = $1::bigint and f.quitada_at is null and not (m.url = any($2::text[]))`, [pid, fotos]);
    for (const [i, u] of fotos.entries()) await c.query(`insert into medida_pastel_fotos (pastel_id, media_id, sort) select $1::bigint, m.id, $3 from media m where m.url = $2 and not m.private and m.status = 'visible' and m.purged_at is null on conflict (pastel_id, media_id) do update set sort = excluded.sort, quitada_at = null`, [pid, u, i]);
    if (!(await c.query<{ t: string | null }>(`select medida_tasa($1::bigint)::text as t`, [pid])).rows[0]?.t) throw new SinTasa(); // nada queda guardado
    await rastro(c, por, v ? "medida.pastel_cambiar" : "medida.pastel_crear", pid, n.city, v ? { nombre: v.nombre.es, desde: v.desde, activo: v.activo } : null, { nombre: es, desde: x.desde, activo: x.activo !== false });
    return { ok: true, id: pid };
  }).catch((e: unknown) => { if (e instanceof SinTasa) return no("Todavía no tenemos el impuesto de esa clase en tu ciudad. Escríbenos y lo ponemos.", "We don’t have the tax for that class in your city yet. Message us and we’ll set it."); throw e; });
  return r;
}
class SinTasa extends Error {}
export async function quitarPastel(negocio: string, por: string, id: string): Promise<{ ok: true } | NoMedida> {
  if (!ID.test(String(id))) return no("Ese pastel no existe.", "That cake does not exist.");
  return txAcceso({ negocio }, async (c): Promise<{ ok: true } | NoMedida> => {
    const p = (await c.query<{ city: string; n: string }>(`update medida_pasteles set retirado_at = now(), activo = false where id = $1::bigint and business_id = $2 and retirado_at is null returning city_id as city, nombre->>'es' as n`, [id, negocio])).rows[0];
    if (!p) return { ok: true }; // ya estaba quitado
    await rastro(c, por, "medida.pastel_quitar", id, p.city, { nombre: p.n }, null);
    return { ok: true };
  });
}
const rastro = (c: PoolClient, por: string, accion: string, id: string, city: string, antes: unknown, despues: unknown) => c.query(
  `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'medida_pastel', $3, $4, $5::jsonb, $6::jsonb)`, [por, accion, id, city, JSON.stringify(antes), JSON.stringify(despues)]);
