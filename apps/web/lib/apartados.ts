import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { yaEraDeOtro } from "./de-quien";
import { notaLinea } from "./nota-linea";
import { formaExigir } from "./formas-lugar";
import { FORMA_CERRADA } from "./formas-lugar-comun";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { FOTO_ITEM, LOGO_NEG } from "./foto-se-ve";
import { VE_AL_CLIENTE, VE_LA_CASA } from "./lugar-pedido";
import "server-only";
import { diasEspeciales, rangosDia } from "./dias-especiales";
import { sinParte, textoParteFuera } from "./partes-vivas";
import type { PoolClient } from "pg";
import { cfgSql, valor } from "./config";
import { esAlcoholSql } from "./alcohol-comun";
import { db, tx, type AlGuardar } from "./db";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { populares, ventasSqlDe, type Ventas30 } from "./menu-ventas";
import { impuestoDeLinea, sinTasa, usd as money } from "./dinero-comun";
import { PUNTO_PUBLICO } from "./punto";
import { ARTICULO_TIENDA_VIVO, CONTROL_OK } from "./visible-publico";
import type { ReglaItem } from "./encargos-comun";
import { AGOTADO_SQL } from "./menu";
import { soloLectura } from "./vista-equipo";
import { COBRO_SQL, type Cobro } from "./como-se-pago";
import { cargoVisto, montoVisto } from "./monto-visto";
import { avisarSuDinero, dicho, dineroCliente, dineroNegocio, llaveSalida, saldar, voyADecirlo } from "./devolucion-sola";
import { conEspacio, deber, tomarCobros } from "./salida-tienda";

/* Apartar productos (Fase 4 · bloque 4f-3). Diseño: TLApartar.hold → el apartado de Tiendas (neg-tienda-flow.js:
   APP-NEG-TIENDA-APARTADO / -ESTADO). Mismo motor para las tiendas de Auto y Hogar y, después, para Tiendas.
   - Apartar no cobra nada: pagas en la caja. «La tienda suma el impuesto si el artículo lo lleva» (lo pagado en la caja no lleva impuesto en la app; lo pagado en
     línea o con envío sí).
   - Eliges cuándo pasas (hoy, mañana o pasado, a una hora en que abre). Las unidades se reservan al enviarlo.
   - La tienda confirma que lo tiene (te lo guardan hasta tu hora + las horas de la tienda: 24/48/72; Auto y Hogar, 48), dice que falta algo (lo quitas y sigue, o
     cancelas) o que no lo tiene. Si no responde antes de tu hora (con al menos 30 min), vence sin cobrar nada.
   - El negocio marca «Lo recogió». Si no pasas a tiempo, vuelve al estante. Lo que no se lleva vuelve a la tienda.
   - Envío de la tienda (4q-2, solo Tiendas con envío y tarjeta): se retiene lo apartado + el envío al mandarlo; la tienda
     confirma, lo envía (con enlace de seguimiento si tiene) y al marcar «Enviado» se cobra lo que de verdad va (nunca más de
     lo retenido; lo demás se libera). Si no lo tiene, se cancela o no lo envía a tiempo, se libera todo.
   - Layaway (4r, lib/layaway.ts): lo que va «en plan» se aparta solo, con su acuerdo por escrito; se retiene el abono, se cobra
     cuando la tienda confirma y el apartado queda guardado mientras paga (no vence); se recoge al terminar de pagar.
   - P-1 (22 dic) · Pagado en línea y se recoge (solo Tiendas que lo ofrecen; details.como = 'pagado'): al mandarlo se retiene el total (artículos + su
     impuesto), al confirmarlo la tienda nace un código de 4 cifras que solo ve el cliente (delivery_codes), y se cobra cuando la tienda lo entrega, con
     ese código o con la identificación revisada. Un «no» definitivo de la tarjeta suelta lo retenido y el apartado pasa a pagarse en la caja. Guardián
     apartadoPagado (guardianes/fragmentos/productos-p1.mjs).
   - P-2 (22 dic) · Encargos con fecha (details.como = 'encargo'; lib/apartados-encargo.ts): grabados, flores, piñatas. Se retiene al enviarlo, la tienda contesta
     en 24 horas o menos y al confirmarlo se cobra todo; entregarlo no cobra. Todo lo que cambia (enviar, contestar, cancelar, vencer, entregar) sale de aquí
     hacia ese archivo; nada de lo de abajo (existencias, 3 días, la caja) le toca. Guardián encargoConFecha.
   - 9n · Ofertas de productos (Novedades): el precio de cada artículo es oferta_precio() si hay una oferta en vivo para esa persona; si no, el del
     catálogo. La ficha lo muestra (con el de siempre tachado: `was`) y el apartado lo guarda en sus líneas: lo que ves es lo que pagas en la caja, y el
     plan y el envío se calculan sobre ese total. Si la oferta termina después, el apartado ya enviado conserva su precio. Guardián ofertaProductoDelServidor. */
type Bi = { es: string; en: string };
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; cambio?: true };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, YMD = /^\d{4}-\d{2}-\d{2}$/, NUM = /^A-\d{1,10}$/, ID = /^\d{1,18}$/;
const d2s = (d: Date) => d.toISOString().slice(0, 10);
const s2d = (s: string) => new Date(`${s}T12:00:00Z`);
const addD = (s: string, n: number) => { const d = s2d(s); d.setUTCDate(d.getUTCDate() + n); return d2s(d); };
const mins = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const DIA_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], DIA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const horaL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; };
/* TIE-0 · S1 · El reloj de la ciudad de un artículo, para AGOTADO_SQL («hoy» y «hasta el viernes» son los de la tienda). */
export const RELOJ = (i: string) => `(select rc.timezone from businesses rb join cities rc on rc.id = rb.city_id where rb.id = ${i}.business_id)`;
/* «Agotado» de un artículo ya bloqueado (misma regla que apartar): otra talla de algo agotado ni se ofrece ni se acepta. Quien lo marca a la vez, espera. */
const estaAgotado = async (c: PoolClient, item: string): Promise<"agotado" | "fuera" | null> => {
  const i = (await c.query<{ ago: boolean }>(`select ${AGOTADO_SQL("items", RELOJ("items"))} as ago from items where id = $1::bigint and ${CONTROL_OK("items")} and removed_at is null for update`, [item])).rows[0];
  return !i ? "fuera" : i.ago ? "agotado" : null;
};
export const agotado = (n: Bi): Bi => ({ es: `«${n.es}» está agotado. Quítalo para seguir.`, en: `“${n.en || n.es}” is sold out. Remove it to continue.` });
export const MAX_LINEAS = 10, MAX_QTY = 3;

/* ── Lo que se vende en la tienda (ficha › Tienda) ── */
export type TallaVenta = { id: string; label: string; quedan: number };
export type ArticuloVenta = { id: string; n: Bi; d: Bi; precio: number; was: number | null; foto: string | null; fotos: string[]; quedan: number; cond: "n" | "u" | null; size: string | null;
  // Tiendas (4q): cómo se vende, sección y tallas con lo que queda («Talla» / «Número»).
  k: string | null; sec: string | null; tallas: TallaVenta[]; label: Bi | null;
  sinTasa: boolean; // porción C (regla 12) · le falta la tasa de esta ciudad: se ve y no se aparta ni se encarga
  encargo: ReglaItem | null }; // P-2 · se hace por encargo (días antes, paquete, mínimo y lo que se personaliza): va con fecha (ApartarIn.encargo) y no mira lo que queda hoy
/* C-008 · «Lo más pedido» de la tienda: lo que el negocio fija y lo más apartado (y recogido) en 30 días; solo lo que sigue a la venta. */
export async function tiendaPopulares(negocio: string, V: ArticuloVenta[]): Promise<string[]> {
  const [R, F] = await Promise.all([
    db().query<{ id: string; pedidos: number; uds: number; cents: number }>(ventasSqlDe("hold"), [negocio]),
    db().query<{ id: string }>(`select id::text from items where business_id = $1 and module = 'shop' and featured and removed_at is null and status = 'live' and ${CONTROL_OK("items")} order by items.sort, items.id`, [negocio]),
  ]);
  const ventas: Ventas30 = Object.fromEntries(R.rows.map((r) => [r.id, { pedidos: r.pedidos, uds: r.uds, cents: r.cents }]));
  const vende = (id: string) => V.some((x) => x.id === id && x.quedan > 0 && x.k !== "plan");
  return populares(ventas, F.rows.map((r) => r.id).filter(vende), vende);
}
/* TIE-0 · S1 · Lo que la tienda marcó «Agotado» (AGOTADO_SQL, la regla del menú, con el reloj de su ciudad) sale en 0, también por encargo y en cada talla. */
export async function tiendaVenta(negocio: string, userId: string | null = null): Promise<ArticuloVenta[]> {
  return (await db().query<ArticuloVenta & { base: number; ago: boolean; a: { cond?: string; size?: string } }>(
    `select i.id::text, i.name as n, i.descr as d, coalesce(oferta_precio(i.id, $2::uuid), i.price_cents) as precio, i.price_cents as base, i.photos[1] as foto, coalesce(i.photos, '{}') as fotos, ${AGOTADO_SQL("i", RELOJ("i"))} as ago, i.attrs as a, i.shop_kind as k, i.section_id::text as sec, i.size_label as label, tasa_articulo_o_nula(i.id, b.city_id) is null as "sinTasa",
            (select jsonb_build_object('lead', greatest(ie.lead_days, ${cfgSql("encargo_anticipacion_min")})::int, 'pack', ie.pack, 'min', ie.min_packs, 'campos', ie.campos) from item_encargo ie where ie.item_id = i.id and ie.enabled) as encargo,
            coalesce((select jsonb_agg(jsonb_build_object('id', v.id::text, 'label', v.label, 'quedan', v.stock_left) order by v.sort, v.id) from item_variants v where v.item_id = i.id and v.removed_at is null), '[]'::jsonb) as tallas,
            case when exists (select 1 from item_variants v where v.item_id = i.id and v.removed_at is null) then (select coalesce(sum(v.stock_left), 0)::int from item_variants v where v.item_id = i.id and v.removed_at is null)
                 when i.stock_mode = 'qty' then greatest(i.stock_left, 0) else 99 end as quedan
       from items i join businesses b on b.id = i.business_id
      where i.business_id = $1 and ${ARTICULO_TIENDA_VIVO("i")} and b.status = 'active' and 'shop' = any(b.modules_on) and not (b.modules_off ? 'shop')
      order by i.sort, i.id limit 120`, [negocio, userId])).rows.map(({ a, base, ago, ...x }) => ({ ...x, ...(ago ? { quedan: 0, tallas: x.tallas.map((t) => ({ ...t, quedan: 0 })) } : x.encargo ? { quedan: 99, tallas: x.tallas.map((t) => ({ ...t, quedan: 99 })) } : {}), was: base > x.precio ? base : null, d: { es: x.d?.es ?? "", en: x.d?.en ?? "" }, cond: a?.cond === "n" || a?.cond === "u" ? a.cond : null, size: typeof a?.size === "string" ? a.size : null }));
}

/* ── Cuándo pasas: hoy, mañana y pasado; horas en que abre (desde una hora después de abrir; hoy, desde dentro de una hora) ── */
export type DiaApartar = { f: string; k: "hoy" | "man" | "pas"; horas: number[] };
export type EnvioTienda = { fee: number; free: number; dias: string };
export type OpcionesApartar = { negocio: { id: string; nombre: string; dir: string; alConfirmar: boolean; foto: string | null }; dias: DiaApartar[]; arts: ArticuloVenta[]; horas: number; envio: EnvioTienda | null; plan: import("./layaway-comun").ReglaPlan | null;
  // P-1 · ¿Se ofrece pagar ahora con tarjeta lo que se recoge? Lo decide el servidor (pagoRecogerDe).
  pagoLinea: boolean;
  // P-2 · ¿Toma encargos con fecha ahora (su ciudad y su tarjeta)? Los productos que van por encargo lo dicen en arts[].encargo.
  encargos: boolean };
/* P-1 · Pagar en línea lo que se recoge: tienda, su interruptor, su ciudad encendida (tiendas.pago_recoger) y la tarjeta encendida ahora. */
export async function pagoRecogerDe(negocio: string): Promise<boolean> {
  const r = (await db().query(`select 1 from retail_settings r join businesses b on b.id = r.business_id
    where r.business_id = $1 and b.category_id = 'NEG-TIENDA' and b.status = 'active' and r.pay_pickup and flag_en_ciudad('tiendas.pago_recoger', b.city_id)`, [negocio])).rowCount;
  return !!r && (await (await import("./cobros")).tarjetaDe(negocio)).on;
}
/* P-1 · Lo retenido vive unos 7 días en la red de tarjetas: un apartado pagado en línea nunca se guarda más de 6 (los días que se ofrecen + las horas de la
   tienda). seg: los segundos desde ahora hasta que vence. */
export const RETENCION_MAX_DIAS = 6;
export const retencionCabe = (seg: number): boolean => Number.isFinite(seg) && seg > 0 && seg <= RETENCION_MAX_DIAS * 86400;
/* El envío de la tienda (Tu herramienta de Tiendas) solo si la tienda cobra con tarjeta ahora (Preguntas #10). */
async function envioDe(negocio: string): Promise<EnvioTienda | null> {
  const r = (await db().query<{ fee: number; free: number; dias: string }>(`select d.ship_fee_cents as fee, coalesce(d.ship_free_over_cents, 0) as free, coalesce(nullif(d.ship_days, ''), '3-5') as dias
     from delivery_settings d join businesses b on b.id = d.business_id where d.business_id = $1 and b.category_id = 'NEG-TIENDA' and d.ship`, [negocio])).rows[0];
  if (!r) return null;
  const T = await (await import("./cobros")).tarjetaDe(negocio);
  return T.on ? { fee: Math.max(0, r.fee), free: Math.max(0, r.free), dias: /^\d{1,2}(-\d{1,2})?$/.test(r.dias) ? r.dias : "3-5" } : null;
}
/* La dirección a donde se envía (la predeterminada de Mis direcciones); la distancia no importa: va por correo o camión. */
export async function dirEnvio(userId: string, negocio: string): Promise<{ id: string; label: string; street: string } | null> {
  const d = await (await import("./pedir")).dirEntrega(db(), userId, negocio, 100000, null);
  return d ? { id: d.id, label: d.label, street: d.street } : null;
}
export const envioCosto = (e: EnvioTienda, sub: number) => (e.free > 0 && sub >= e.free ? 0 : e.fee);
/* Las horas que la tienda guarda un apartado (Tu herramienta de Tiendas: 24, 48 o 72); Auto, Hogar y los demás, las de Sistema ›
   Configuración (apartado_h, 48 de fábrica; 9n-6). Cada apartado guarda las horas que valían al enviarlo (details.hold_hours). */
export async function horasApartado(negocio: string): Promise<number> {
  return Number((await db().query<{ h: number }>(`select coalesce((select r.hold_hours from retail_settings r join businesses b on b.id = r.business_id where r.business_id = $1 and b.category_id = 'NEG-TIENDA'), ${cfgSql("apartado_h")})::int as h`, [negocio])).rows[0]!.h);
}
/* desde: el primer día que se ofrece, contado desde hoy (C-2a · una pieza que el negocio consigue en N días no se recoge antes de hoy + N). */
async function diasDe(negocio: string, city: string, desde = 0): Promise<DiaApartar[]> {
  const now = (await db().query<{ h: string; m: number }>(`select (now() at time zone timezone)::date::text as h, extract(hour from now() at time zone timezone)::int * 60 + extract(minute from now() at time zone timezone)::int as m from cities where id = $1`, [city])).rows[0]!;
  const H = (await db().query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [negocio])).rows;
  const de = await diasEspeciales(db(), negocio, addD(now.h, desde), 3); // 9n-10 · feriados, días propios y temporada
  return ([0, 1, 2] as const).map((i) => {
    const f = addD(now.h, desde + i), horas: number[] = [];
    for (const [a, z] of rangosDia(H, de, f)) {
      const ini = mins(a), fin = z === "00:00" || z === "24:00" ? 1440 : mins(z);
      let m = desde + i === 0 ? Math.max(ini + 60, Math.ceil((now.m + 60) / 30) * 30) : ini + 60;
      for (; m + 30 <= fin && horas.length < 16; m += 60) horas.push(m);
    }
    return { f, k: (["hoy", "man", "pas"] as const)[i], horas };
  });
}
export async function opcionesApartar(negocio: string, userId: string | null = null): Promise<OpcionesApartar | null> {
  const b = (await db().query<{ nombre: string; dir: string; alConfirmar: boolean; city: string; foto: string | null }>(`select name as nombre, coalesce(case when works_from_home then null else address end, '') as dir, (works_from_home and address is not null) as "alConfirmar", city_id as city, logo_url as foto from businesses where id = $1 and status = 'active'`, [negocio])).rows[0];
  if (!b) return null;
  const arts = await tiendaVenta(negocio, userId);
  if (!arts.length) return null;
  return { negocio: { id: negocio, nombre: b.nombre, dir: b.dir, alConfirmar: b.alConfirmar, foto: b.foto }, dias: await diasDe(negocio, b.city), arts, horas: await horasApartado(negocio), envio: await envioDe(negocio), plan: await (await import("./layaway")).reglaPlan(negocio), pagoLinea: await pagoRecogerDe(negocio), encargos: arts.some((x) => x.encargo) && (await (await import("./apartados-encargo")).tomaEncargos(negocio)) };
}

/* ── Apartar ── */
export type ApartarIn = { negocio: string; lineas: { item: string; qty: number; v?: string | null; campos?: Record<string, string> }[]; dia: string; hora: number; nota?: string; sms?: boolean; clave: string; envio?: { pm: string; dir: string | null } | null;
  // visto: el abono, cada pago y la regla del acuerdo que la persona leyó (S-48).
  plan?: { pm: string; acepto: boolean; visto?: { abono: number; cuota: number; regla: import("./layaway").ReglaPlan } } | null;
  // P-1 · «Ahora, con tarjeta» para recoger: solo la tarjeta; el total lo calcula el servidor.
  pago?: { pm: string } | null;
  // P-2 · Lleva algo por encargo: el día (AAAA-MM-DD) y la hora (HH:MM) de la tienda; con esto «dia» y «hora» no se miran. Va con pago (la tarjeta), visto (el
  // total de cuentaApartar «encargo») y, en cada línea, campos: lo personalizado por nombre de campo (el texto, o el id de la foto privada).
  encargo?: { fecha: string; hora: string } | null;
  // Seguridad · S-48 · El total en centavos que la persona vio, siempre (en la caja, en línea, por envío o en plan). No decide nada: el servidor recalcula y lo
  // compara (monto-visto.ts); si es más, o no viene, no retiene ni guarda. Un encargo pide el mismo total exacto (apartados-encargo.ts).
  visto?: number };
/* P-1 · La cuenta de lo que se paga en línea, la misma para enseñarla y para retener: cada línea con su tasa (tasasDe), redondeada por línea; el envío no
   lleva impuesto. */
export type CuentaApartar = { sub: number; imp: number; envio: number; total: number };
export const cuentaDe = (L: { p: number; qty: number; tax: number }[], envio: EnvioTienda | null): CuentaApartar => {
  const sub = L.reduce((s, l) => s + l.p * l.qty, 0), imp = L.reduce((s, l) => { const x = impuestoDeLinea(l.p * l.qty, l.tax); if (x === null) throw new SinTasa(); return s + x; }, 0), fee = envio ? envioCosto(envio, sub) : 0;
  return { sub, imp, envio: fee, total: sub + imp + fee };
};
/* P-1 · La tasa de cada artículo (tasa_articulo de la base) en la ciudad que toca: al recoger, la del negocio; por envío, la del DESTINO si la dirección cae en una de
   nuestras ciudades (user_addresses.city_id, de su código postal); si no, la del negocio cuando es su mismo estado (el de su dirección, 0782). A otro estado (sin regla cargada) sale sin
   impuesto, como siempre salió: nunca se cobra el de un estado ajeno. La base da error si no hay tasa (nunca un valor supuesto): aquí es
   SinTasa, y no se paga en línea. */
export class SinTasa extends Error {}
export const NO_TASA = no("No se puede pagar en línea ahora. Prueba más tarde o elige pagar en la tienda.", "Online payment is not available right now. Try later or choose to pay in store.");
export async function tasasDe(c: PoolClient | ReturnType<typeof db>, negocio: string, items: string[], dir: { userId: string; id: string } | null): Promise<Map<string, number>> {
  try {
    const R = (await c.query<{ id: string; t: number | null }>(`select i.id::text, case when exists (select 1 from user_addresses a where a.id = $3::uuid and a.user_id = $4::uuid and a.city_id is null and a.state = estado_negocio(b.id)) then tasa_articulo(i.id, b.city_id)
              when exists (select 1 from user_addresses a join cities bc on bc.id = b.city_id where a.id = $3::uuid and a.user_id = $4::uuid and a.city_id is null and a.state <> bc.state) then 0
              when exists (select 1 from user_addresses a join cities bc on bc.id = b.city_id where a.id = $3::uuid and a.user_id = $4::uuid and coalesce(a.city_id, b.city_id) = b.city_id and bc.state <> estado_negocio(b.id)) then null
              else tasa_articulo(i.id, coalesce((select a.city_id from user_addresses a where a.id = $3::uuid and a.user_id = $4::uuid and a.removed_at is null), b.city_id)) end::float as t
       from items i join businesses b on b.id = i.business_id where i.business_id = $1 and i.id = any($2::bigint[])`, [negocio, [...new Set(items)], dir?.id ?? null, dir?.userId ?? null])).rows;
    // 0782 · Un negocio en otro estado que su ciudad enviando a esa ciudad: la tasa del destino no es la suya y no se supone.
    if (R.some((x) => x.t === null)) throw new SinTasa();
    return new Map(R.map((x) => [x.id, x.t!]));
  } catch (e) {
    if (e instanceof SinTasa) throw e;
    if ((e as { code?: string }).code !== "P0001") throw e;
    console.error(`[apartar] ${negocio}: ${String((e as Error).message).slice(0, 200)}`);
    throw new SinTasa();
  }
}
/* P-1 · La vista previa: el desglose ANTES de pagar. como: «tienda» (en la caja, sin impuesto como hoy), «pagado» (en línea y se recoge) o «envio» (dir: la
   dirección elegida, o null = la de siempre; otra dirección puede tener otra tasa: se pide otra vez al cambiarla). */
export async function cuentaApartar(userId: string | null, f: { negocio: string; lineas: { item: string; qty: number }[]; como: "tienda" | "pagado" | "envio" | "encargo"; dir?: string | null }): Promise<Res<CuentaApartar>> {
  const mal = no("Revisa los artículos de tu apartado.", "Check the items in your hold.");
  if (typeof f?.negocio !== "string" || !Array.isArray(f.lineas) || !f.lineas.length || f.lineas.length > MAX_LINEAS || !["tienda", "pagado", "envio", "encargo"].includes(f.como) || (f.dir != null && !UUID.test(String(f.dir)))) return mal;
  const enc = f.como === "encargo" ? await import("./apartados-encargo") : null, tope = enc?.MAX_QTY_ENCARGO ?? MAX_QTY;
  if (f.lineas.some((l) => !ID.test(String(l?.item)) || !Number.isInteger(l?.qty) || l.qty < 1 || l.qty > tope)) return mal;
  if (enc && !(await enc.tomaEncargos(f.negocio))) return no("Esta tienda no está tomando encargos ahora.", "This store is not taking special orders right now.");
  const V = await tiendaVenta(f.negocio, userId), L = f.lineas.map((l) => { const v = V.find((x) => x.id === String(l.item)); return v ? { id: v.id, p: v.precio, qty: l.qty, sin: v.sinTasa ? v.n : null } : null; }).filter((x) => x !== null);
  if (L.length !== f.lineas.length) return no("Algo de tu apartado ya no está en la tienda. Revísalo.", "Something in your hold is no longer in the store. Check it.");
  const sin = L.find((l) => l.sin)?.sin;
  if (sin) return { ok: false, msg: sinTasa(sin) };
  const envio = f.como === "envio" ? await envioDe(f.negocio) : null;
  if (f.como === "envio" && !envio) return no("Esta tienda no está enviando ahora. Elige recogerlo en la tienda.", "This store is not shipping right now. Choose pickup.");
  if (f.como === "pagado" && !(await pagoRecogerDe(f.negocio))) return no("Esta tienda no está cobrando en línea lo que se recoge. Elige pagar en la tienda.", "This store is not taking online payment for pickup. Choose to pay in store.");
  if (f.como === "tienda") return { ok: true, ...cuentaDe(L.map((l) => ({ ...l, tax: 0 })), null) };
  const d = f.como === "envio" && userId ? await (await import("./pedir")).dirEntrega(db(), userId, f.negocio, 100000, f.dir ?? null) : null;
  try {
    const t = await tasasDe(db(), f.negocio, L.map((l) => l.id), d && userId ? { userId, id: d.id } : null);
    return { ok: true, ...cuentaDe(L.map((l) => ({ ...l, tax: t.get(l.id)! })), envio) };
  } catch (e) { if (e instanceof SinTasa) return NO_TASA; throw e; }
}
/* Repetir un plan que ya se guardó (se perdió la respuesta) contesta lo mismo aunque la forma se haya cerrado después. Solo se mira cuando ya se iba a decir que no: lo que decide
   entre dos toques a la vez sigue siendo la clave leída con el candado de la persona, abajo. */
async function yaGuardado(userId: string, clave: string): Promise<{ ok: true; numero: string } | null> {
  const r = (await db().query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`, [userId, clave])).rows[0];
  return r ? { ok: true, numero: r.number } : null;
}
export async function apartar(userId: string, f: ApartarIn, entorno: string, ip: string | null = null): Promise<Res<{ numero: string }>> {
  if (f?.encargo) return (await import("./apartados-encargo")).encargar(userId, f, entorno); // P-2 · con su propio camino: otra retención, otro plazo y otro cobro
  const conPlan = !!f?.plan, conPago = !!f?.pago, ship = !!f?.envio || conPlan;  // el plan, como el envío, no pide «cuándo pasas» y se paga con tarjeta
  if (!UUID.test(String(f?.clave)) || typeof f.negocio !== "string" || (!ship && (!YMD.test(String(f?.dia)) || !Number.isInteger(f?.hora))) || !Array.isArray(f?.lineas)) return no("Revisa tu apartado y vuelve a intentarlo.", "Check your hold and try again.");
  if (conPago && ship) return no("Pagar ahora para recoger no se combina con envío ni con un plan.", "Paying now for pickup cannot be combined with shipping or layaway.");
  if (conPago && (typeof f.pago?.pm !== "string" || !/^pm_[A-Za-z0-9_]{3,80}$/.test(f.pago.pm))) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.");
  if (conPlan && f.envio) return no("Lo que va en plan se recoge en la tienda al terminar de pagar.", "Layaway items are picked up in store when fully paid.");
  if (conPlan && (typeof f.plan?.pm !== "string" || !/^pm_[A-Za-z0-9_]{3,80}$/.test(f.plan.pm))) return no("Elige la tarjeta con que pagas el abono.", "Choose the card for the down payment.");
  if (conPlan && f.plan?.acepto !== true) return no("Lee y acepta el acuerdo del plan.", "Read and accept the plan agreement.");
  if (f?.envio && (typeof f.envio?.pm !== "string" || !/^pm_[A-Za-z0-9_]{3,80}$/.test(f.envio.pm) || (f.envio.dir != null && !UUID.test(String(f.envio.dir))))) return no("Elige la tarjeta con que pagas el envío.", "Choose the card for the shipment.");
  const L = f.lineas.filter((l) => ID.test(String(l?.item)) && Number.isInteger(l?.qty) && l.qty >= 1 && l.qty <= MAX_QTY && (l.v == null || ID.test(String(l.v))));
  if (!L.length || L.length !== f.lineas.length || L.length > MAX_LINEAS || new Set(L.map((l) => `${l.item}:${l.v ?? ""}`)).size !== L.length) return no("Revisa los artículos de tu apartado.", "Check the items in your hold.");
  const nota = String(f.nota ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const nx = notaLinea(nota); if (!nx.ok) return nx; // tampoco correos ni enlaces
  const o = await opcionesApartar(f.negocio, userId);
  if (!o) return no("Esta tienda no aparta en la app ahora.", "This store is not taking holds in the app right now.");
  const dia = o.dias.find((d) => d.f === f.dia);
  if (!ship && (!dia || !dia.horas.includes(f.hora))) return no("Elige cuándo pasas de las horas que se ofrecen.", "Pick when you come from the offered times.");
  if (f.envio && !o.envio) return no("Esta tienda no está enviando ahora. Elige recogerlo en la tienda.", "This store is not shipping right now. Choose pickup.");
  if (conPago && !o.pagoLinea) return no("Esta tienda no está cobrando en línea lo que se recoge. Elige pagar en la tienda.", "This store is not taking online payment for pickup. Choose to pay in store.");
  const lay = await import("./layaway"), regla = conPlan ? await lay.reglaPlan(f.negocio) : null;
  if (conPlan && !regla) return (await yaGuardado(userId, f.clave)) ?? no("Esta tienda no está tomando planes ahora.", "This store is not taking layaway right now.");
  const cob = await import("./cobros"), T = ship || conPago ? await cob.tarjetaDe(f.negocio) : null;  // envío, plan o pagado en línea: con tarjeta
  if (ship && (!T?.on || !T.cuenta)) return no("Esta tienda no está cobrando con tarjeta ahora. Elige recogerlo en la tienda.", "This store is not taking cards right now. Choose pickup.");
  if (conPago && (!T?.on || !T.cuenta)) return no("Esta tienda no está cobrando con tarjeta ahora. Elige pagar en la tienda.", "This store is not taking cards right now. Choose to pay in store.");
  let aviso: { cliente: string | { es: string; en: string }; n: number } | null = null;
  try {
  const r = await (await import("./guardia-retencion")).txConRetencion(async (c, gd): Promise<Res<{ numero: string }>> => {
    // De uno en uno por persona, ANTES de mirar la clave: dos toques a la vez son un solo apartado y una sola retención (y el tope de abiertos se cuenta bien).
    await c.query(`select pg_advisory_xact_lock(hashtextextended('apartar:' || $1::text, 0))`, [userId]);
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "apartado", f.negocio); if (cb) return no(cb.es, cb.en); } // Seguridad · S-65
    if (Number((await c.query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1 and business_id = $2 and kind = 'hold' and status in ('pending', 'change_proposed', 'confirmed') and not exists (select 1 from operation_encargos e where e.operation_id = operations.id)`, [userId, f.negocio])).rows[0]!.n) >= 3)
      return no("Ya tienes 3 apartados abiertos en esta tienda.", "You already have 3 open holds at this store.");
    // Los artículos bloqueados en orden: dos personas a la vez por las últimas unidades → una se las lleva. En su propia sentencia: el precio (y su oferta) se
    // lee después, con lo que haya guardado quien tenía la fila.
    await c.query(`select 1 from items where business_id = $1 and id = any($2::bigint[]) and ${CONTROL_OK("items")} order by items.id for update`, [f.negocio, [...new Set(L.map((l) => l.item))]]);
    const I = (await c.query<{ id: string; n: Bi; p: number; mode: string; left: number; k: string | null; sin: boolean; ago: boolean }>(
      `select id::text, tasa_articulo_o_nula(items.id, (select nb.city_id from businesses nb where nb.id = items.business_id)) is null as sin, name as n, coalesce(oferta_precio(id, $3::uuid), price_cents) as p, stock_mode as mode, stock_left as left, shop_kind as k, ${AGOTADO_SQL("items", RELOJ("items"))} as ago from items
        where business_id = $1 and id = any($2::bigint[]) and module = 'shop' and ${CONTROL_OK("items")} and removed_at is null and sell and not in_store_only and age_min = 0 and not ${esAlcoholSql("items")} and status = 'live' order by items.id for update`, [f.negocio, [...new Set(L.map((l) => l.item))], userId])).rows;
    if (I.length !== new Set(L.map((l) => l.item)).size) return no("Algo de tu apartado ya no está en la tienda. Revísalo.", "Something in your hold is no longer in the store. Check it.");
    // Porción C (regla 12) · Sin tasa no se vende por ningún camino: ni en línea, ni en la caja, ni en plan.
    const sin = I.find((x) => x.sin);
    if (sin) return { ok: false, msg: sinTasa(sin.n) };
    // TIE-0 · S1 · Lo que la tienda marcó «Agotado» no se aparta por ningún camino (con el artículo ya bloqueado), aunque lleve la cuenta y queden.
    const ago = I.find((x) => x.ago);
    if (ago) return { ok: false, msg: agotado(ago.n) };
    // P-2 · Lo que se hace por encargo lo dice la base, no la pantalla: nunca se aparta para hoy ni por este camino (con el artículo ya bloqueado).
    const porEncargo = (await c.query<{ id: string }>(`select item_id::text as id from item_encargo where enabled and item_id = any($1::bigint[]) order by item_id limit 1`, [I.map((x) => x.id)])).rows[0];
    if (porEncargo) { const n = I.find((x) => x.id === porEncargo.id)?.n ?? { es: "Este producto", en: "This item" }; return no(`«${n.es}» se hace por encargo: elige el día y la hora.`, `“${n.en || n.es}” is made to order: pick the day and time.`); }
    // Tallas: si el artículo tiene tallas, la talla es obligatoria y se reserva (una talla en 0 no se aparta).
    const V = (await c.query<{ id: string; item: string; label: string; left: number }>(
      `select id::text, item_id::text as item, label, stock_left as left from item_variants where item_id = any($1::bigint[]) and removed_at is null order by item_variants.id for update`, [I.map((x) => x.id)])).rows;
    for (const l of L) {
      const it = I.find((x) => x.id === l.item)!, vs = V.filter((v) => v.item === l.item);
      if (vs.length) {
        const v = vs.find((z) => z.id === String(l.v ?? ""));
        if (!v) return no(`Elige la talla de «${it.n.es}».`, `Choose the size of “${it.n.en || it.n.es}”.`);
        if (v.left < l.qty) return no(v.left ? `De «${it.n.es}» talla ${v.label} quedan ${v.left}.` : `«${it.n.es}» está agotado en talla ${v.label}.`, v.left ? `Only ${v.left} of “${it.n.en || it.n.es}” size ${v.label} left.` : `“${it.n.en || it.n.es}” is sold out in size ${v.label}.`);
      } else if (l.v != null) return no("Ese artículo no tiene tallas.", "That item has no sizes.");
      else if (it.mode === "qty" && it.left < l.qty) return no(it.left ? `De «${it.n.es}» quedan ${it.left}.` : `«${it.n.es}» se agotó.`, it.left ? `Only ${it.left} of “${it.n.en || it.n.es}” left.` : `“${it.n.en || it.n.es}” sold out.`);
    }
    // Lo que va en plan se aparta solo (con su acuerdo); lo demás, como siempre.
    const enPlan = I.filter((x) => x.k === "plan").length;
    if (enPlan && enPlan !== I.length) return no("Lo que va en plan se aparta solo. Quita lo demás de tu apartado.", "Layaway items are held on their own. Remove the rest from your hold.");
    if (!!enPlan !== conPlan) return no(enPlan ? "Ese artículo va en plan: lee y acepta el acuerdo." : "Ese apartado no es un plan.", enPlan ? "That item is on layaway: read and accept the agreement." : "That hold is not a layaway.");
    // DI (0787) · Un plan nuevo, solo donde el apartado con abonos está abierto; antes de retener. Los que ya están en curso no pasan por aquí.
    if (conPlan && !(await formaExigir(c, "apartado_abonos", f.negocio))) return { ok: false, msg: FORMA_CERRADA };
    const holdH = o.horas;
    const b = (await c.query<{ city: string; tz: string }>(`select b.city_id as city, ci.timezone as tz from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [f.negocio])).rows[0]!;
    const tot = L.reduce((s, l) => s + (I.find((x) => x.id === l.item)?.p ?? 0) * l.qty, 0);
    // P-1 · Lo que se paga en línea (para recoger o por envío) lleva el impuesto de cada artículo, en su propia línea; en la caja y en plan, como siempre.
    const enLinea = conPago || (ship && !conPlan);
    const dir = f.envio ? await (await import("./pedir")).dirEntrega(c, userId, f.negocio, 100000, f.envio.dir) : null;
    if (f.envio && !dir) return no("Agrega la dirección a donde te lo envían.", "Add the address to ship to.");
    const tasa = enLinea ? await tasasDe(c, f.negocio, I.map((x) => x.id), dir ? { userId, id: dir.id } : null) : new Map<string, number>();
    const cta = cuentaDe(L.map((l) => { const it = I.find((x) => x.id === l.item)!; return { p: it.p, qty: l.qty, tax: enLinea ? tasa.get(it.id)! : 0 }; }), f.envio ? o.envio : null), imp = cta.imp;
    // Seguridad · S-48 · Lo que vio la persona (el total y, en plan, el abono, cada pago y la regla), antes de retener o guardar. Vale para todas las formas: en la
    // caja no se cobra nada, pero el precio queda fijado aquí.
    // En plan se mira cada pago (los que vio salen de ese total y esa regla): con una bajada de centavos el último puede quedar mayor que el que vio.
    const cuo = conPlan ? lay.cuotas(tot, regla!) : null, vp = f.plan?.visto, suyos = cuo && Number.isSafeInteger(f.visto) ? lay.cuotas(f.visto!, regla!).pagos : null;
    const mayor = suyos && cuo!.pagos[0]! <= suyos[0]! ? cuo!.pagos.findIndex((m, i) => i > 0 && m > suyos[i]!) : -1, esa = mayor > 0 ? mayor : 0;
    const vio = montoVisto({ total: f.visto, deposito: vp?.abono, cuota: esa ? suyos![esa] : vp?.cuota }, { total: cta.total, ...(cuo ? { deposito: cuo.abono, cuota: cuo.pagos[esa]! } : {}) }, esa ? { cuota: { es: `el pago ${esa + 1} es`, en: `payment ${esa + 1} is` } } : {});
    if (!vio.vale) { await ponerAcceso(c, { usuario: userId }); await (await import("./cobros")).soltarVerificacionVieja(c, userId, f.clave); } // lo que el banco verificó por el monto de antes se suelta ya, no con el barrido
    if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };
    if (regla && (["pct", "n", "cada", "cargo"] as const).some((k) => vp?.regla?.[k] !== regla[k])) { await ponerAcceso(c, { usuario: userId }); await (await import("./cobros")).soltarVerificacionVieja(c, userId, f.clave); return { cambio: true, ...no(
      `Cambiaron las condiciones del plan: ahora el abono es del ${regla.pct} % y el resto va en ${regla.n} pagos, uno cada ${regla.cada} días; si cancelas, se quedan ${regla.cargo} % de lo abonado. Lee el acuerdo y acéptalo otra vez. No se cobró nada ahora.`,
      `The plan terms changed: the down payment is now ${regla.pct}% and the rest goes in ${regla.n} payments, one every ${regla.cada} days; if you cancel, ${regla.cargo}% of what you paid is kept. Read the agreement and accept it again. Nothing was charged just now.`) }; }
    // Cuándo pasa (la hora de la ciudad) y hasta cuándo se guarda.
    const cuando = ship ? null : (await c.query<{ t: string; seg: number }>(`select z.t::text as t, extract(epoch from z.t + make_interval(hours => $4::int) - now())::float as seg from (select (($1::date + make_interval(mins => $2::int)) at time zone $3) as t) z`, [f.dia, f.hora, b.tz, holdH])).rows[0]!;
    if (conPago && !retencionCabe(cuando!.seg)) return no("Para pagarlo ahora, elige un día más cercano.", "To pay now, pick a closer day.");
    if (conPago && tot + imp < 50) return no("Este monto se paga en la tienda.", "This amount is paid in store.");
    const numero = `A-${(await c.query<{ n: string }>(`select nextval('hold_seq')::text as n`)).rows[0]!.n}`;
    // Envío: la dirección (cualquier distancia: va por correo o en el camión de la tienda), el costo y la retención.
    let fee = 0, to: Record<string, unknown> | null = null, ret: Awaited<ReturnType<typeof cob.retenerPedido>> | null = null, suya: import("./cobros").Retenida | null = null;
    if (conPlan) {
      // El abono se retiene hoy (con la persona en la app) y se cobra cuando la tienda confirma que lo tiene.
      const abono = cuo!.abono;
      ret = await cob.retenerPedido({ negocio: f.negocio, cuenta: T!.cuenta!, clave: f.clave, total: abono, subtotal: abono, pm: f.plan!.pm, userId, numero, tipo: "apt" }, c);
      if (!ret.ok) return no(ret.mensaje.es, ret.mensaje.en);
      suya = { pi: ret.pi, que: { es: `Apartado en plan (se retuvo el abono y no se guardó)`, en: `Layaway hold (down payment held and not saved)` }, monto: abono, persona: userId, negocio: f.negocio, ciudad: b.city, llave: ret.llave };
      if (ret.estado === "accion") { const v = (await import("./pagos/verificacion")).pideVerificar(ret); if (!v) await gd.tomar(suya); return { ...no(v ? "Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía." : "Tu banco pide una verificación extra. Prueba con otra tarjeta.", v ? "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet." : "Your bank asks for an extra verification. Try another card."), ...(v ?? {}) }; }
    } else if (ship) {
      fee = cta.envio;  // el envío gratis se mide sobre los artículos, sin el impuesto
      to = { label: dir!.label, street: dir!.street, apt: dir!.apt, zip: dir!.zip, addressId: dir!.id };
      ret = await cob.retenerPedido({ negocio: f.negocio, cuenta: T!.cuenta!, clave: f.clave, total: tot + imp + fee, subtotal: tot, pm: f.envio!.pm, userId, numero, tipo: "apt" }, c);
      if (!ret.ok) return no(ret.mensaje.es, ret.mensaje.en);
      suya = { pi: ret.pi, que: { es: `Pedido con envío (se retuvo y no se guardó)`, en: `Shipped order (held and not saved)` }, monto: tot + imp + fee, persona: userId, negocio: f.negocio, ciudad: b.city, llave: ret.llave };
      if (ret.estado === "accion") { const v = (await import("./pagos/verificacion")).pideVerificar(ret); if (!v) await gd.tomar(suya); return { ...no(v ? "Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía." : "Tu banco pide una verificación extra. Prueba con otra tarjeta o recógelo en la tienda.", v ? "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet." : "Your bank asks for an extra verification. Try another card or pick it up in store."), ...(v ?? {}) }; }
    } else if (conPago) {
      // P-1 · Para recoger, pagado ahora: se retiene el total que calculó el servidor (artículos + impuesto); se cobra al entregarlo (apartadoNegocio «recogio»).
      ret = await cob.retenerPedido({ negocio: f.negocio, cuenta: T!.cuenta!, clave: f.clave, total: tot + imp, subtotal: tot, pm: f.pago!.pm, userId, numero, tipo: "apt" }, c);
      if (!ret.ok) return no(ret.mensaje.es, ret.mensaje.en);
      suya = { pi: ret.pi, que: { es: `Apartado pagado en línea (se retuvo y no se guardó)`, en: `Hold paid online (held and not saved)` }, monto: tot + imp, persona: userId, negocio: f.negocio, ciudad: b.city, llave: ret.llave };
      if (ret.estado === "accion") { const v = (await import("./pagos/verificacion")).pideVerificar(ret); if (!v) await gd.tomar(suya); return { ...no(v ? "Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía." : "Tu banco pide una verificación extra. Prueba con otra tarjeta o paga en la tienda.", v ? "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet." : "Your bank asks for an extra verification. Try another card or pay in store."), ...(v ?? {}) }; }
    }
    if (suya) await gd.tomar(suya);
    // bajo: cuesta menos de lo que vio; la confirmación lo dice.
    const det = { ...(vio.bajo ? { bajo: true } : {}), ...(conPlan ? { sms: f.sms !== false, como: "plan", hold_hours: holdH } : ship ? { sms: f.sms !== false, como: "envio", imp: true, ship: true, to, ship_days: o.envio!.dias, hold_hours: holdH } : { dia: f.dia, hora: f.hora, sms: f.sms !== false, como: conPago ? "pagado" : "tienda", ...(conPago ? { imp: true } : {}), hold_hours: holdH }) };
    const op = conPlan ? (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, respond_by, customer_note, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
       values ($1, 'hold', $2, $3, $4, 'pending', 'sent', 'pickup', now(), now() + interval '400 days', now() + interval '4 hours', nullif($5, ''), $6::jsonb, $7::int, $7::int, 'app', $8::uuid, $9) returning id::text`,
      [numero, b.city, f.negocio, userId, nota, JSON.stringify(det), tot, f.clave, entorno !== "produccion"])).rows[0]!.id
      : ship ? (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, respond_by, customer_note, details, subtotal_cents, delivery_cents, tax_cents, total_cents, pay_mode, client_key, is_test)
       values ($1, 'hold', $2, $3, $4, 'pending', 'sent', 'delivery', now(), now() + interval '6 days', now() + interval '4 hours', nullif($5, ''), $6::jsonb, $7::int, $8::int, $11::int, $7::int + $8::int + $11::int, 'app', $9::uuid, $10) returning id::text`,
      [numero, b.city, f.negocio, userId, nota, JSON.stringify(det), tot, fee, f.clave, entorno !== "produccion", imp])).rows[0]!.id
      : (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, respond_by, customer_note, details, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test)
       values ($1, 'hold', $2, $3, $4, 'pending', 'sent', 'pickup', $5::timestamptz, $5::timestamptz + make_interval(hours => $11::int), greatest(now() + interval '30 minutes', $5::timestamptz - interval '30 minutes'), nullif($6, ''), $7::jsonb, $8::int, $12::int, $8::int + $12::int, $13, $9::uuid, $10) returning id::text`,
      [numero, b.city, f.negocio, userId, cuando!.t, nota, JSON.stringify(det), tot, f.clave, entorno !== "produccion", holdH, imp, conPago ? "app" : "local"])).rows[0]!.id;
    if (ret?.ok && conPlan) {
      await cob.registrarRetencion(c, { opId: op, userId, negocio: f.negocio, city: b.city, total: cuo!.abono, comision: ret.comision, r: ret, pm: f.plan!.pm, kind: "deposit" });
      await lay.crearPlan(c, { opId: op, city: b.city, negocio: o.negocio.nombre, total: tot, r: regla!, ip });
    } else if (ret?.ok) await cob.registrarRetencion(c, { opId: op, userId, negocio: f.negocio, city: b.city, total: tot + imp + fee, comision: ret.comision, r: ret, pm: (f.envio ?? f.pago)!.pm });
    for (const l of L) {
      const it = I.find((x) => x.id === l.item)!;
      const v = V.find((z) => z.id === String(l.v ?? ""));
      // P-1 · tax_pct: la tasa APLICADA (0 si se paga en la caja o en plan); de aquí la toma recalcular.
      await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, variant_id, variant_label) values ($1::bigint, $2::bigint, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::bigint, $9)`, [op, l.item, JSON.stringify(it.n), l.qty, it.p, it.p * l.qty, enLinea ? tasa.get(it.id)! : 0, v?.id ?? null, v?.label ?? null]);
      if (v) await c.query(`update item_variants set stock_left = stock_left - $2, updated_at = now() where id = $1::bigint`, [v.id, l.qty]);
      else if (it.mode === "qty") await c.query(`update items set stock_left = stock_left - $2, updated_at = now() where id = $1::bigint`, [l.item, l.qty]);
    }
    await ev(c, op, "sent", "user", userId, conPlan ? { es: "Mandó el apartado en plan · aceptó el acuerdo · se retuvo el abono", en: "Sent the layaway hold · accepted the agreement · down payment held" } : ship ? { es: `Mandó el pedido con envío · se retuvieron ${money(tot + imp + fee)}`, en: `Sent the order to ship · ${money(tot + imp + fee)} held` } : conPago ? { es: `Mandó el apartado pagado en línea · se retuvieron ${money(tot + imp)}`, en: `Sent the hold paid online · ${money(tot + imp)} held` } : { es: "Mandó el apartado", en: "Sent the hold" });
    aviso = { cliente: (await c.query<{ n: string }>(`select coalesce(nullif(first_name, ''), '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" }, n: L.reduce((s, l) => s + l.qty, 0) };
    await cerrarLlave(c, userId, f.clave, "apartado", f.negocio, { numero }); // Seguridad · S-65
    return { ok: true, numero };
  });
  if (r.ok && aviso) {
    const a = aviso as { cliente: string | { es: string; en: string }; n: number }, av = await import("./avisos"), n = `${a.n} ${a.n === 1 ? "artículo" : "artículos"}`, nEn = `${a.n} ${a.n === 1 ? "item" : "items"}`;
    const d = ship ? null : s2d(f.dia);
    await av.avisarNegocio(f.negocio, "biz_apartado", { cliente: a.cliente, que: conPlan ? { es: `apartó ${n} en plan · confirma que lo tienes (se cobra el abono)`, en: `put ${nEn} on hold on a plan · confirm you have it (the down payment is charged)` } : d ? { es: `apartó ${n} para el ${DIA[d.getUTCDay()]} ${d.getUTCDate()} a las ${horaL(f.hora)}${conPago ? " y lo pagó en línea" : ""} · confirma que lo tienes`, en: `put ${nEn} on hold for ${DIA_EN[d.getUTCDay()]} ${d.getUTCDate()} at ${horaL(f.hora)}${conPago ? " and paid online" : ""} · confirm you have it` } : { es: `pidió ${n} con envío · confirma que lo tienes`, en: `ordered ${nEn} with shipping · confirm you have it` } }, { href: `/panel/${f.negocio}/hoy?det=apt:${r.numero}`, ref: ["apartado", r.numero] });
  }
  return r;
  } catch (e) {
    if (e instanceof SinTasa) return NO_TASA;
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  }
}

/* ── C-2a · Apartar una pieza con la respuesta de un negocio («Apartar con este»). El mismo apartado de la tienda: se recoge en el negocio, se paga en
   la caja, sin pago en línea; el negocio confirma, dice que falta o que no la tiene (apartadoNegocio), y vence igual (barrerApartados). El precio sale
   SOLO de la respuesta del negocio (request_targets.reply), nunca del cliente. Una línea sin artículo de la tienda (item_id null: la pieza no es un
   artículo del catálogo y no se crea ninguno): el nombre es la pieza que preguntó la persona, el precio el de la respuesta, cantidad 1. Se aparta solo
   con una respuesta «ten» o «con» cuyo precio vale todavía, de la propia persona y de un negocio activo; con «con», la recogida no es antes de hoy + N
   días. Todo en UNA transacción con candado sobre la solicitud y el destino: la solicitud queda «used» y ligada al apartado (operation_id), y los
   demás destinos se cierran con su aviso (pz_cerrado). Se guarda sol_pz_vale_h horas desde la hora elegida. ── */
const NUM_PZ = /^Z-\d{1,10}$/;
const LINEA_PIEZA: Bi = { es: "Pieza", en: "Part" };
/* El nombre de una línea al leerla: en la línea sin artículo de un apartado de pieza, la pieza de details.pieza (si sigue ahí); si no, el de la línea. */
const NOMBRE_LINEA = `case when l.item_id is null and o.details ? 'pz' and nullif(o.details->>'pieza', '') is not null then jsonb_build_object('es', o.details->>'pieza', 'en', o.details->>'pieza') else l.name end`;
/* n: cuántas (C-2b, llantas por medida: la cantidad de la solicitud, 1 a 6, que lee SOLO el servidor; una pieza es 1). El precio de la respuesta es por
   unidad (por llanta instalada); el total, precio × n. */
type PiezaVigente = { rid: string; tid: string; pieza: string; precio: number; dias: number; n: number };
async function piezaVigente(c: PoolClient | ReturnType<typeof db>, userId: string, numero: string, negocio: string, bloquear: boolean): Promise<PiezaVigente | null> {
  return (await c.query<PiezaVigente>(
    `select r.id::text as rid, t.id::text as tid, coalesce(r.form->>'pieza', '') as pieza, (t.reply->>'precio')::int as precio, coalesce((t.reply->>'dias')::int, 0) as dias,
            case when r.form ? 'medida' and r.form->>'n' ~ '^[1-6]$' then (r.form->>'n')::int else 1 end as n
       from service_requests r join request_targets t on t.request_id = r.id join businesses b on b.id = t.business_id
      where r.user_id = $1 and r.number = $2 and r.mode = 'pz' and r.status = 'answered' and t.business_id = $3 and t.status in ('ten', 'con')
        and (t.reply->>'hasta')::timestamptz > now() and b.status = 'active' ${bloquear ? "for update of r, t" : ""}`, [userId, numero, negocio])).rows[0] ?? null;
}
export type OpcionesPieza = { numero: string; negocio: { id: string; nombre: string; dir: string; alConfirmar: boolean; foto: string | null }; pieza: string; precio: number; n: number; total: number; desde: number; dias: DiaApartar[]; horas: number };
/* Para la pantalla «Apartar con este»: la pieza, el precio de la respuesta, los días y horas en que se puede pasar y cuántas horas se guarda. */
export async function opcionesPieza(userId: string, numero: string, negocio: string): Promise<OpcionesPieza | null> {
  if (!NUM_PZ.test(String(numero)) || typeof negocio !== "string") return null;
  const v = await piezaVigente(db(), userId, numero, negocio, false);
  if (!v) return null;
  const b = (await db().query<{ nombre: string; dir: string; alConfirmar: boolean; city: string; foto: string | null }>(`select name as nombre, coalesce(case when works_from_home then null else address end, '') as dir, (works_from_home and address is not null) as "alConfirmar", city_id as city, logo_url as foto from businesses where id = $1 and status = 'active'`, [negocio])).rows[0];
  if (!b) return null;
  return { numero, negocio: { id: negocio, nombre: b.nombre, dir: b.dir, alConfirmar: b.alConfirmar, foto: b.foto }, pieza: v.pieza, precio: v.precio, n: v.n, total: v.precio * v.n, desde: v.dias, dias: await diasDe(negocio, b.city, v.dias), horas: await valor("sol_pz_vale_h") };
}
export type ApartarPiezaIn = { numero: string; negocio: string; dia: string; hora: number; nota?: string; sms?: boolean; clave: string };
const NO_PIEZA = no("Esa respuesta ya no se puede apartar: venció, se cerró o ya la apartaste.", "That reply can no longer be held: it expired, closed or you already held it.");
export async function apartarPieza(userId: string, f: ApartarPiezaIn, entorno: string): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !NUM_PZ.test(String(f?.numero)) || typeof f.negocio !== "string" || !YMD.test(String(f?.dia)) || !Number.isInteger(f?.hora)) return no("Revisa tu apartado y vuelve a intentarlo.", "Check your hold and try again.");
  // El filtro de teléfonos mira la nota entera, antes de recortarla.
  const nota0 = String(f.nota ?? "").replace(/\s+/g, " ").trim();
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota0)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const nx = notaLinea(nota0.slice(0, 200)); if (!nx.ok) return nx; // tampoco correos ni enlaces
  const nota = nota0.slice(0, 200);
  // Doble toque: el apartado que ya salió con esta clave.
  const ya0 = (await db().query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`, [userId, f.clave])).rows[0];
  if (ya0) return { ok: true, numero: ya0.number };
  const o = await opcionesPieza(userId, f.numero, f.negocio);
  if (!o) return NO_PIEZA;
  const dia = o.dias.find((d) => d.f === f.dia);
  if (!dia || !dia.horas.includes(f.hora)) return no(o.desde ? `Elige cuándo pasas: desde ${diaApartado(o.dias[0]!.f)}, cuando la tengan.` : "Elige cuándo pasas de las horas que se ofrecen.", o.desde ? `Pick when you come: from ${o.dias[0]!.f}, once they have it.` : "Pick when you come from the offered times.");
  let aviso: { cliente: string | Bi; cerrados: string[] } | null = null;
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "pieza", f.numero); if (cb) return no(cb.es, cb.en); } // Seguridad · S-65
    // El candado sobre la solicitud y el destino: dos toques, o dos respuestas a la vez, apartan una sola vez.
    const v = await piezaVigente(c, userId, f.numero, f.negocio, true);
    if (!v) {
      // El otro toque con la misma clave pudo apartarla mientras este esperaba el candado: se devuelve ese apartado.
      const ya2 = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`, [userId, f.clave])).rows[0];
      return ya2 ? { ok: true, numero: ya2.number } : NO_PIEZA;
    }
    if (v.precio !== o.precio || v.dias !== o.desde || v.n !== o.n) return NO_PIEZA;
    if (Number((await c.query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1 and business_id = $2 and kind = 'hold' and status in ('pending', 'change_proposed', 'confirmed') and not exists (select 1 from operation_encargos e where e.operation_id = operations.id)`, [userId, f.negocio])).rows[0]!.n) >= 3)
      return no("Ya tienes 3 apartados abiertos en este negocio.", "You already have 3 open holds at this business.");
    const b = (await c.query<{ city: string; tz: string }>(`select b.city_id as city, ci.timezone as tz from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [f.negocio])).rows[0]!;
    const numero = `A-${(await c.query<{ n: string }>(`select nextval('hold_seq')::text as n`)).rows[0]!.n}`;
    // La pieza que escribió la persona va en details.pieza (sale al borrar la cuenta: mapa de datos); la línea lleva el nombre fijo LINEA_PIEZA.
    const det = { dia: f.dia, hora: f.hora, sms: f.sms !== false, como: "tienda", hold_hours: o.horas, pz: f.numero, pieza: v.pieza };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, respond_by, customer_note, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
       values ($1, 'hold', $2, $3, $4, 'pending', 'sent', 'pickup', $5::timestamptz, $5::timestamptz + make_interval(hours => $11::int), greatest(now() + interval '30 minutes', $5::timestamptz - interval '30 minutes'), nullif($6, ''), $7::jsonb, $8, $8, 'local', $9::uuid, $10) returning id::text`,
      [numero, b.city, f.negocio, userId, (await c.query<{ t: string }>(`select (($1::date + make_interval(mins => $2::int)) at time zone $3)::text as t`, [f.dia, f.hora, b.tz])).rows[0]!.t, nota, JSON.stringify(det), v.precio * v.n, f.clave, entorno !== "produccion", o.horas])).rows[0]!.id;
    // C-2b · La línea: la cantidad de la solicitud (n, del servidor) y el precio de la respuesta por unidad; su total, precio × n.
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values ($1::bigint, null, $2::jsonb, $4::int, $3::int, $3::int * $4::int, 0)`, [op, JSON.stringify(LINEA_PIEZA), v.precio, v.n]);
    await ev(c, op, "sent", "user", userId, { es: `Apartó la pieza de la solicitud ${f.numero}`, en: `Held the part from request ${f.numero}` });
    await c.query(`update request_targets set closed_from = status, status = 'used' where id = $1::bigint`, [v.tid]);
    await c.query(`update service_requests set status = 'used', operation_id = $2::bigint, updated_at = now() where id = $1::bigint`, [v.rid, op]);
    // Los demás negocios se cierran (y se les avisa después).
    const cerrados = (await c.query<{ b: string }>(`update request_targets set closed_from = status, status = 'closed' where request_id = $1::bigint and id <> $2::bigint and status in ('sent', 'ten', 'con') returning business_id as b`, [v.rid, v.tid])).rows.map((x) => x.b);
    aviso = { cliente: (await c.query<{ n: string }>(`select coalesce(nullif(first_name, ''), '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" }, cerrados };
    await cerrarLlave(c, userId, f.clave, "pieza", f.numero, { numero }); // Seguridad · S-65
    return { ok: true, numero };
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && aviso) {
    const a = aviso as { cliente: string | Bi; cerrados: string[] }, av = await import("./avisos"), d = s2d(f.dia);
    await av.avisarNegocio(f.negocio, "biz_apartado", { cliente: a.cliente, que: { es: `apartó una pieza de la solicitud ${f.numero} para el ${DIA[d.getUTCDay()]} ${d.getUTCDate()} a las ${horaL(f.hora)} · confirma que la tienes`, en: `put a part from request ${f.numero} on hold for ${DIA_EN[d.getUTCDay()]} ${d.getUTCDate()} at ${horaL(f.hora)} · confirm you have it` } }, { href: `/panel/${f.negocio}/hoy?det=apt:${r.numero}`, ref: ["apartado", r.numero] });
    for (const b of a.cerrados) await av.avisarNegocio(b, "pz_cerrado", { cliente: { es: "El cliente", en: "The customer" }, num: f.numero }, { ref: ["request", f.numero] });
  }
  return r;
}

/* ── Lectura ── */
type St = "pending" | "change_proposed" | "confirmed" | "declined" | "expired" | "cancelled" | "done";
export type LineaApartado = { id: string; item: string | null; n: Bi; qty: number; precio: number; total: number; st: "ok" | "out" | "removed"; foto: string | null; talla: string | null;
  otra: { prop: string; label: string } | null; alt: { id: string; label: string; quedan: number }[] };
export type ApartadoVista = { numero: string; st: St; detalle: string | null; biz: string; bname: string; dir: string; alConfirmar: boolean; tel: string | null; foto: string | null; cliente: string; tot: number; lineas: LineaApartado[];
  dia: string; hora: number; sms: boolean; hasta: string; responde: string; faltan: number; nota: string | null; enviado: string; guardado: string | null; recogido: string | null; cxBy: string | null; horas: number;
  // Envío de la tienda (4q-2): a dónde, cuánto, en cuántos días, seguimiento, cuándo salió y el dinero (retenido / cobrado).
  ship: boolean; envio: number; to: string | null; dias: string; track: string | null; salio: string | null; etapa: string; retenido: number | null; cobrado: number | null; tarjeta: string | null;
  // 9v (sexta tanda) · Lo retenido (el envío o el abono del plan) como está en la base: retenido, soltado, cobrado y devuelto. La pantalla nunca dice «Se liberó» sin mirar.
  pago: { st: string; monto: number; devuelto: number } | null;
  cobro: Cobro; // A-2 · cómo va el cobro de verdad (lib/como-se-pago.ts)
  plan: import("./layaway").PlanVista | null;
  // P-1 · pagado: pagado en línea para recoger (se cobra al entregarlo). caja: lo era, el cobro no pasó y se paga en la caja. imp: el impuesto que va en el
  // total (0 en la caja). recogidoCon: cómo se comprobó quién lo recogió.
  // bajo (S-48): al apartarlo costaba menos de lo que la persona vio.
  bajo: boolean; pagado: boolean; caja: boolean; imp: number; recogidoCon: "codigo" | "identificacion" | null;
  // P-2 · Un encargo con fecha (null = un apartado de siempre): para cuándo, plazos, su cobro y lo personalizado. Con él, pagado y caja son false.
  encargo: import("./apartados-encargo").EncargoApartado | null };
/* P-1 · Lo del cliente: su código para recogerlo (solo él lo ve, mientras está guardado y pagado en línea). */
export type ApartadoCliente = ApartadoVista & { codigo: string | null; codigoCerrado: boolean };
/* P-1 · Lo del panel para entregar un pagado en línea: cuántos intentos le quedan al código y desde cuándo vale «Revisé su identificación». Nunca el código. */
export type RecogerPanel = { quedan: number; agotado: boolean; idDesde: string; idYa: boolean };
export type ApartadoPanelVista = ApartadoVista & { recoger: RecogerPanel | null;
  // A-1 · Un envío en camino: cuánto vuelve si no se pudo entregar y si ya pasó su plazo; uno cerrado así, con qué motivo.
  noEntrega: import("./encargo-no-entregado").VistaNoEntrega | null; tarde: boolean; noEntregado: import("./encargo-no-entregado-comun").NoEntrega | null; noEntregar?: boolean /* encargo sin su pago confirmado, para quien no lleva Cobros (sin-cobros) */; sinCobro: boolean /* la tarjeta ya no deja cobrar (el monto no viaja: lo lee también quien no lleva Cobros) */ };
type FilaApt = Omit<ApartadoVista, "cliente"> & { cliente: string | null; op: string; uid: string };
/* Seguridad · S-02 · quien: la persona (lo suyo) o el panel del negocio; lo retenido, lo cobrado y la tarjeta salen de los cobros, con RLS. */
async function leerApartado(quien: { usuario: string } | { negocio: string }, where: string, args: unknown[], soloVer = false): Promise<FilaApt | null> {
  const VE = "usuario" in quien ? "true" : soloVer ? "false" : VE_AL_CLIENTE("o"); // lib/lugar-pedido.ts · la calle, a quien apartó y a la tienda cuando toca
  const x = (await txAcceso(quien, (t) => t.query<FilaApt>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — leerApartado() es privada y cada llamada de este archivo pasa una condición fija con $1/$2
    `select o.id::text as op, o.user_id::text as uid, o.number as numero, o.status as st, o.status_detail as detalle, o.business_id as biz, b.name as bname, coalesce(case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end, '') as dir, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", b.phone as tel, ${LOGO_NEG("b")} as foto,
            nullif(u.first_name, '') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as cliente, o.total_cents as tot,
            o.details->>'dia' as dia, (o.details->>'hora')::int as hora, coalesce((o.details->>'sms')::boolean, true) as sms, o.ready_at as hasta, o.respond_by as responde, greatest(0, round(extract(epoch from o.respond_by - now()) / 60))::int as faltan, ${soloVer ? "null::text" : "o.customer_note"} as nota, o.sent_at as enviado, o.confirmed_at as guardado, o.done_at as recogido, o.cancelled_by as "cxBy", coalesce((o.details->>'hold_hours')::int, 48) as horas,
            o.mode = 'delivery' as ship, coalesce(o.delivery_cents, 0) as envio, nullif(case when ${VE} then concat_ws(' · ', ${"usuario" in quien ? "o.details->'to'->>'label'" : "null"}, concat_ws(', ', o.details->'to'->>'street', nullif(o.details->'to'->>'apt', '')), o.details->'to'->>'zip') else o.details->'to'->>'zip' end, '') as "to", coalesce(o.details->>'ship_days', '3-5') as dias,
            coalesce((o.details->>'bajo')::boolean, false) as bajo, (o.details->>'como' = 'pagado' and o.pay_mode = 'app') is true as pagado, (o.details->>'como' = 'pagado' and o.pay_mode = 'local') is true as caja, coalesce(o.tax_cents, 0) as imp, o.details->>'recogido_con' as "recogidoCon",
            o.details->>'tracking' as track, o.details->>'shipped_at' as salio, o.stage as etapa,
            (select p.held_cents from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) as retenido,
            (select p.amount_cents from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded', 'refunded') order by p.id desc limit 1) as cobrado,
            (select nullif(concat_ws(' ', upper(p.card_brand), p.card_last4), '') from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) as tarjeta,
            (select jsonb_build_object('st', p.status, 'monto', case when p.status in ('captured', 'partially_refunded', 'refunded') then p.amount_cents else coalesce(p.held_cents, p.amount_cents) end, 'devuelto', p.refunded_cents) from payments p where p.operation_id = o.id and p.kind in ('full', 'deposit') order by p.id desc limit 1) as pago,
            ${COBRO_SQL} as cobro
       from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id where o.kind = 'hold' and ${where}`, args))).rows[0];
  if (!x) return null;
  x.lineas = (await db().query<LineaApartado & { fotoPanel: string | null }>(`select l.id::text, l.item_id::text as item, ${NOMBRE_LINEA} as n, l.qty, l.unit_price_cents as precio, l.line_total_cents as total, l.status as st, ${FOTO_ITEM("i")} as foto, i.photos[1] as "fotoPanel", l.variant_label as talla,
      (select jsonb_build_object('prop', cp.id::text, 'label', cp.proposed->>'label') from change_proposals cp where cp.line_id = l.id and cp.kind = 'items' and cp.status = 'open' order by cp.id desc limit 1) as otra,
      case when l.variant_id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', v.id::text, 'label', v.label, 'quedan', v.stock_left) order by v.sort, v.id) from item_variants v
        where v.item_id = l.item_id and v.id <> l.variant_id and v.removed_at is null and v.stock_left >= l.qty), '[]'::jsonb) end as alt
    from operation_lines l join operations o on o.id = l.operation_id left join items i on i.id = l.item_id where l.operation_id = $1::bigint order by l.id`, [x.op])).rows
    .map(({ fotoPanel, ...l }) => ({ ...l, foto: "usuario" in quien ? l.foto : fotoPanel })); // Seguridad · S-84 · la tienda ve la suya por su ruta
  x.plan = await (await import("./layaway")).planDe(x.op, quien);
  x.encargo = await (await import("./apartados-encargo")).encargoDe(x.op, quien);
  return x;
}
export async function apartadoVista(userId: string, numero: string): Promise<ApartadoCliente | null> {
  if (!NUM.test(String(numero))) return null;
  await barrerApartados({ numero });
  const x = await leerApartado({ usuario: userId }, "o.number = $1 and o.user_id = $2", [numero, userId]);
  if (!x) return null;
  const { op: _o, uid: _u, ...v } = x;
  return { ...v, cliente: x.cliente ?? "Cliente", ...((x.pagado || x.encargo) && x.st === "confirmed" ? await codigoDelCliente(x.op, userId) : { codigo: null, codigoCerrado: false }) };
}
/* P-1 · El único sitio que lee el código de recogida para enseñarlo: a quien hizo el apartado. */
async function codigoDelCliente(op: string, userId: string): Promise<{ codigo: string | null; codigoCerrado: boolean }> {
  const k = (await db().query<{ k: string; n: number }>(`select dc.cliente as k, dc.intentos as n from delivery_codes dc join operations o on o.id = dc.operation_id
    where o.id = $1::bigint and o.user_id = $2::uuid and o.kind = 'hold' and o.status = 'confirmed' and o.pay_mode = 'app'`, [op, userId])).rows[0];
  // Con los intentos agotados el código ya no abre nada: no se enseña, se dice que lleve su identificación.
  const cerrado = !!k && k.n >= (await valor("entrega_codigo_intentos"));
  return { codigo: k && !cerrado ? k.k : null, codigoCerrado: cerrado };
}
export async function apartadoPanel(negocio: string, numero: string, soloVer = false): Promise<ApartadoPanelVista | null> {
  if (!NUM.test(String(numero))) return null;
  await barrerApartados({ numero });
  if (await yaEraDeOtro(negocio, numero)) return null;
  const x = await leerApartado({ negocio }, "o.number = $1 and o.business_id = $2", [numero, negocio], soloVer);
  if (!x) return null;
  const { op: _o, uid: _u, ...v } = x;
  let recoger: RecogerPanel | null = null;
  if ((x.pagado || x.encargo) && x.st === "confirmed") {
    const max = await valor("entrega_codigo_intentos");
    const k = (await db().query<{ n: number; de: string; ya: boolean }>(`select coalesce(dc.intentos, 0) as n, o.scheduled_at as de, o.scheduled_at <= now() as ya from operations o left join delivery_codes dc on dc.operation_id = o.id where o.id = $1::bigint`, [x.op])).rows[0]!;
    recoger = { quedan: Math.max(0, max - k.n), agotado: k.n >= max, idDesde: k.de, idYa: k.ya };
  }
  // A dónde se manda: con el apartado confirmado (en curso) y nunca en la vista del equipo, como las citas a domicilio.
  const camino = x.ship && x.st === "confirmed" && x.etapa === "on_the_way";
  const cxr = x.ship && x.st === "cancelled" ? (await qAcceso<{ m: string | null }>({ negocio }, `select o.cancel_reason as m from operations o where o.id = $1::bigint and o.business_id = $2`, [x.op, negocio])).rows[0]?.m : null;
  const { esNoEntrega } = await import("./encargo-no-entregado-comun");
  const extra = { noEntrega: camino ? await (await import("./encargo-no-entregado")).vistaNoEntrega(x.op, negocio) : null, tarde: camino ? await (await import("./entrega-tarde")).vaTarde(negocio, x.op) : false,
    noEntregado: esNoEntrega(cxr) ? cxr : null, sinCobro: x.st === "confirmed" && !x.encargo ? await (await import("./otra-tarjeta")).faltaTarjeta({ negocio }, numero) > 0 : false };
  return { ...v, ...extra, to: x.st === "confirmed" && !soloLectura() ? x.to : null, cliente: x.cliente ?? "Cliente", recoger };
}
export type ApartadoFila = { numero: string; st: St; cliente: string; tot: number; n: number; dia: string; hora: number; hasta: string; responde: string; ship: boolean; etapa: string; plan: string | null; pagado: boolean; caja: boolean;
  encargo: string | null; cobro: Cobro }; // P-2 · la fecha de un encargo (AAAA-MM-DD). Aquí solo sale el que ya se prepara; los que esperan y los de otro día, en su agenda (lib/encargos-panel.ts)
export async function apartadosNegocio(negocio: string): Promise<ApartadoFila[]> {
  await barrerApartados({ negocio });
  return (await txAcceso({ negocio }, (t) => t.query<ApartadoFila>( // los cobros llevan RLS: una consulta para toda la lista
    `select /* pantalla */ o.number as numero, o.status as st, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as cliente, o.total_cents as tot,
            (select coalesce(sum(qty), 0)::int from operation_lines l where l.operation_id = o.id and l.status = 'ok') as n, o.details->>'dia' as dia, (o.details->>'hora')::int as hora, o.ready_at as hasta, o.respond_by as responde, o.mode = 'delivery' as ship, o.stage as etapa, (select lp.status from layaway_plans lp where lp.operation_id = o.id) as plan, (o.details->>'como' = 'pagado' and o.pay_mode = 'app') is true as pagado, (o.details->>'como' = 'pagado' and o.pay_mode = 'local') is true as caja, e.fecha::text as encargo, ${COBRO_SQL} as cobro
       from operations o join users u on u.id = o.user_id left join operation_encargos e on e.operation_id = o.id
      where o.business_id = $1 and o.kind = 'hold' and (o.status in ('pending', 'change_proposed', 'confirmed') or (o.status = 'done' and o.done_at > now() - interval '1 day' and not ${YA_ERA_DE_OTRO()}))
        and (e.operation_id is null or o.status = 'done' or o.status = 'confirmed' and o.stage is distinct from 'accepted')
      order by case o.status when 'pending' then 0 when 'change_proposed' then 1 when 'confirmed' then 2 else 3 end, o.scheduled_at limit 40`, [negocio]))).rows;
}
/* 9t · Mi cuenta › Pedidos › «Apartados» (diseño ordersV: «LO RECOGES Y PAGAS EN EL LOCAL»): los que siguen vivos (enviado, falta algo,
   te lo guardan; en plan o por envío también), con lo apartado, hasta cuándo te lo guardan y el total. Primero el barrido (lo vencido no sale).
   El punto del negocio es el público (PUNTO_PUBLICO: nunca la casa de quien trabaja desde casa). Cada uno abre su página (/apartado/A-…). */
export type ApartadoCuenta = { numero: string; st: "pending" | "change_proposed" | "confirmed"; biz: string; bname: string; foto: string | null; items: string[]; tot: number;
  hasta: string | null; tz: string; ship: boolean; plan: string | null; lat: number | null; lng: number | null; dir: string | null; pagado: boolean; pm: string; cobro: Cobro;
  encargo: { fecha: string; para: Bi; responde: Bi | null; futuro: boolean } | null }; // P-2 · un encargo con fecha (hasta va null: no se guarda «hasta», se hace para su día)
export async function apartadosActivos(userId: string, lang: "es" | "en"): Promise<ApartadoCuenta[]> {
  const { momentoTexto } = await import("./encargos-comun");
  await barrerApartados({ userId });
  return (await txAcceso({ usuario: userId }, (t) => t.query<Omit<ApartadoCuenta, "encargo"> & { enc: { f: string; p: string; r: string | null; futuro: boolean } | null }>(
    `select o.number as numero, o.status as st, o.business_id as biz, b.name as bname,
            coalesce((select ${FOTO_ITEM("i")} from operation_lines l join items i on i.id = l.item_id where l.operation_id = o.id and l.status = 'ok' and ${FOTO_ITEM("i")} is not null order by l.id limit 1), ${LOGO_NEG("b")}) as foto,
            coalesce((select array_agg(case when l.qty > 1 then l.qty || ' × ' else '' end || coalesce(nullif((${NOMBRE_LINEA})->>$2, ''), (${NOMBRE_LINEA})->>'es') order by l.id) from operation_lines l where l.operation_id = o.id and l.status = 'ok'), '{}') as items,
            o.total_cents as tot, case when o.status = 'confirmed' and e.operation_id is null then o.ready_at end as hasta, c.timezone as tz, o.mode = 'delivery' as ship,
            (select lp.status from layaway_plans lp where lp.operation_id = o.id and lp.status not in ('cancelled', 'declined')) as plan,
            ${PUNTO_PUBLICO("b")}, case when b.works_from_home then null else b.address end as dir, (o.details->>'como' = 'pagado' and o.pay_mode = 'app') is true as pagado, o.pay_mode as pm, ${COBRO_SQL} as cobro,
            case when e.operation_id is not null then jsonb_build_object('f', e.fecha::text, 'p', to_char(o.scheduled_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI'), 'r', case when o.status = 'pending' then to_char(o.respond_by at time zone c.timezone, 'YYYY-MM-DD HH24:MI') end, 'futuro', o.status = 'confirmed' and o.stage = 'accepted') end as enc
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id left join operation_encargos e on e.operation_id = o.id
      where o.user_id = $1 and o.kind = 'hold' and o.status in ('pending', 'change_proposed', 'confirmed')
      order by o.status = 'confirmed' desc, o.ready_at nulls last, o.id desc limit 20`, [userId, lang]))).rows.map(({ enc, ...x }) => ({ ...x, encargo: enc ? { fecha: enc.f, para: momentoTexto(enc.p), responde: enc.r ? momentoTexto(enc.r) : null, futuro: enc.futuro } : null }));
}

/* ── Movimientos ── */
async function ev(c: PoolClient | ReturnType<typeof db>, op: string, kind: string, actor: "user" | "business" | "system", actorId: string | null, note: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, JSON.stringify(note)]);
}
/* Lo que no se lleva vuelve al estante (líneas que siguen apartadas). */
async function devolverStock(c: PoolClient, op: string) {
  await c.query(`update items i set stock_left = i.stock_left + l.qty, updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.item_id = i.id and l.status = 'ok' and l.variant_id is null and i.stock_mode = 'qty'`, [op]);
  await c.query(`update item_variants v set stock_left = least(9999, v.stock_left + l.qty), updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.variant_id = v.id and l.status = 'ok'`, [op]);
}
/* Un apartado que nadie aceptó y se cierra solo (lib/partes-cierre.ts), dentro de su transacción: lo apartado vuelve al estante y su plan de pagos por empezar se cierra. Un encargo no tomó existencias. */
export async function soltarSinAceptar(c: PoolClient, op: string): Promise<void> {
  if (!(await c.query(`select 1 from operation_encargos where operation_id = $1::bigint`, [op])).rowCount) await devolverStock(c, op);
  await (await import("./layaway")).cerrarPlanPendiente(c, op, "cancelled");
}
const cerrarPropuestas = (c: PoolClient, op: string, st: "declined" | "expired") => c.query(`update change_proposals set status = $2, answered_at = now() where operation_id = $1::bigint and status = 'open'`, [op, st]);
/* P-1 · El impuesto se recalcula solo en lo que lo llevaba al enviarlo (details.imp: pagado en línea y envío), con la tasa que
   guardó cada línea (nunca la de hoy); lo de antes y lo de la caja, sin él. */
const recalcular = (c: PoolClient, op: string) => c.query(`update operations o set (subtotal_cents, tax_cents, total_cents, updated_at) = (z.sub, z.imp, z.sub + z.imp + coalesce(o.delivery_cents, 0), now())
  from (select x.id, coalesce(sum(l.line_total_cents), 0)::int as sub, case when coalesce((x.details->>'imp')::boolean, false) then coalesce(sum(round(l.line_total_cents * tasa_de_linea(l) / 100)), 0)::int else 0 end as imp
          from operations x left join operation_lines l on l.operation_id = x.id and l.status = 'ok' where x.id = $1::bigint group by x.id) z where o.id = z.id`, [op]);
const hastaL = (iso: string, tz: string): Bi => { const f = (l: string) => new Date(iso).toLocaleString(l, { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); return { es: f("es-US"), en: f("en-US") }; };

// visto (S-62): al cancelar un plan, el cargo en centavos que la pantalla dijo (0 = gratis).
export type QueClienteApt = { que: "cancelar"; visto?: unknown } | { que: "quitar" } | { que: "otraTalla" };
export async function apartadoCliente(userId: string, numero: string, a: QueClienteApt): Promise<Res<{ soltada?: import("./devolucion-cancelar").SoltadaVista; devolucion?: import("./devolucion-cancelar").DevCancelar }>> {
  const x = NUM.test(String(numero)) ? await leerApartado({ usuario: userId }, "o.number = $1 and o.user_id = $2", [numero, userId]) : null;
  if (!x) return no("Ese apartado no existe.", "That hold does not exist.");
  if (x.encargo) return (await import("./apartados-encargo")).encargoCliente(userId, numero, String(a?.que));
  const av = await import("./avisos"), href = { href: `/panel/${x.biz}/hoy?det=apt:${numero}`, ref: ["apartado", numero] as [string, string] };
  // Un plan vivo se cancela con su regla: lo abonado menos el cargo, si es el que la persona vio (S-62).
  const conCargo = async (visto: unknown): Promise<Res> => { const r = await (await import("./layaway")).cancelarPlan({ numero, userId, visto }, "user", userId); return r.ok ? { ok: true } : r; };
  if (a?.que === "cancelar" && x.plan && (x.plan.st === "active" || x.plan.st === "late")) return conCargo(a.visto);
  if (a?.que === "cancelar") {
    const idem = llaveSalida(numero);
    const ok = await tx(async (c): Promise<boolean | "active" | "paid" | { ok: false; msg: Bi; cambio: true }> => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });
      await tomarCobros(c, x.op);
      const pl = await (await import("./layaway")).planTomado(c, x.op); // la tienda pudo confirmarlo hace un instante: entonces manda la regla del plan
      if (pl === "paid") return "paid";
      if (pl === "active" || pl === "late") return "active";
      if (pl) {
        // S-62 · Gratis solo mientras la tienda no confirmó (con el apartado bloqueado). Confirmado, manda su regla; salvo que la tarjeta no haya dejado cobrar el
        // abono: ahí no hay nada cobrado y se sigue pudiendo soltar.
        const st = (await c.query<{ st: string }>(`select status as st from operations where id = $1::bigint for no key update`, [x.op])).rows[0]!.st;
        if (st === "confirmed" && (pl !== "pending" || !(await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'deposit' and status = 'held' and failure_code is not null`, [x.op])).rowCount)) return "active";
        const vio = cargoVisto(a.visto, 0);
        if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };
      }
      const u = await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', updated_at = now() where id = $1::bigint and status in ('pending', 'change_proposed', 'confirmed') and stage is distinct from 'on_the_way'`, [x.op]);
      if (!u.rowCount) return false;
      await devolverStock(c, x.op);
      await cerrarPropuestas(c, x.op, "declined");
      await (await import("./layaway")).cerrarPlanPendiente(c, x.op, "cancelled");
      await ev(c, x.op, "cancelled", "user", userId, { es: "Canceló el apartado", en: "Cancelled the hold" });
      await deber(c, { opId: x.op, idem, motivo: { es: "Canceló el apartado (el cliente)", en: "Hold cancelled (the client)" }, por: "policy", actorId: userId });
      return true;
    });
    if (ok === "active") return conCargo(a.visto);
    if (typeof ok === "object") return ok;
    if (ok === "paid") return no("Ya pagaste todo el plan: está listo para recoger. Si ya no lo quieres, no se cancela solo: escríbenos por Ayuda y lo resolvemos contigo y con la tienda.", "Your plan is fully paid: it is ready for pickup. If you no longer want it, it is not cancelled automatically: write to us in Help and we will sort it out with you and the store.");
    if (!ok) return no("Este apartado ya cerró.", "This hold is already closed.");
    // S-82 · Lo retenido se suelta y lo que Stripe ya había cobrado vuelve solo; a los dos se les dice lo que de verdad pasó, y la pantalla también (devolucion).
    const L = await saldar(idem);
    await avisarSuDinero(idem, L);
    await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: conDinero({ es: "canceló el apartado · vuelve al estante", en: "canceled the hold · it goes back on the shelf" }, L) }, href);
    await dicho(idem);
    const sol = (await import("./devolucion-cancelar")).vistaSoltada(L[0]);
    return { ok: true, ...(sol ? { soltada: sol } : {}), ...(L[0] ? { devolucion: L[0] } : {}) };
  }
  if (a?.que === "quitar") {
    const ok = await tx(async (c) => {
      const u = await c.query(`update operations set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now()), answered_at = coalesce(answered_at, now()), stage = 'accepted', updated_at = now() where id = $1::bigint and status = 'change_proposed'`, [x.op]);
      if (!u.rowCount) return false;
      await c.query(`update operation_lines set status = 'removed' where operation_id = $1::bigint and status = 'out'`, [x.op]);
      await cerrarPropuestas(c, x.op, "declined");
      await recalcular(c, x.op);
      await ev(c, x.op, "accepted", "user", userId, { es: "Quitó lo que faltaba y siguió con lo demás", en: "Removed the missing item and kept the rest" });
      return true;
    }).catch(sinParte("cliente")); // Decisión DE
    if (typeof ok === "object") return ok;
    if (!ok) return no("Eso ya se decidió.", "That was already decided.");
    await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: "quitó lo que faltaba · guárdale lo demás", en: "removed what was missing · keep the rest for them" } }, href);
    return { ok: true };
  }
  if (a?.que === "otraTalla") {
    // «Sí, la otra talla»: la línea pasa a la talla ofrecida (mismo precio) si todavía queda y la tienda no lo marcó «Agotado»; lo demás sigue guardado.
    // Si ya no hay, la oferta se cierra: con más artículos decide si sigue sin ese; si era lo único, el apartado termina ahí y todo vuelve (como «No lo tengo»).
    const idem = llaveSalida(numero);
    let agotada = ""; // dos líneas de la misma talla y ya no alcanza para las dos: se deshace todo
    const r = await tx(async (c): Promise<Res<{ cerrado?: Bi; sinTalla?: Bi }>> => {
      await tomarCobros(c, x.op);
      const o = (await c.query(`select 1 from operations where id = $1::bigint and status = 'change_proposed' for update`, [x.op])).rowCount;
      if (!o) return no("Eso ya se decidió.", "That was already decided.");
      const P = (await c.query<{ id: string; line: string; v: string; label: string }>(
        `select cp.id::text, cp.line_id::text as line, cp.proposed->>'variant' as v, cp.proposed->>'label' as label from change_proposals cp where cp.operation_id = $1::bigint and cp.kind = 'items' and cp.status = 'open' order by cp.id for update`, [x.op])).rows;
      if (!P.length) return no("No te ofrecieron otra talla.", "No other size was offered.");
      const D: { p: (typeof P)[number]; qty: number }[] = [];
      for (const p of P) {
        const l = (await c.query<{ qty: number; item: string; n: Bi }>(`select qty, item_id::text as item, name as n from operation_lines where id = $1::bigint`, [p.line])).rows[0]!;
        const ago = await estaAgotado(c, l.item), hay = !ago && !!(await c.query(`select 1 from item_variants where id = $1::bigint and stock_left >= $2 and removed_at is null for update`, [p.v, l.qty])).rowCount;
        if (hay) { D.push({ p, qty: l.qty }); continue; }
        const por: Bi = ago === "fuera" ? { es: `«${l.n.es}» ya no está en la tienda.`, en: `“${l.n.en || l.n.es}” is no longer in the store.` } : ago ? { es: `«${l.n.es}» ya está agotado en la tienda.`, en: `“${l.n.en || l.n.es}” is now sold out at the store.` } : { es: `La talla ${p.label} ya se acabó.`, en: `Size ${p.label} just sold out.` };
        await cerrarPropuestas(c, x.op, "expired");
        if ((await c.query(`select 1 from operation_lines where operation_id = $1::bigint and status = 'ok' limit 1`, [x.op])).rowCount) return { ok: true, sinTalla: por }; // la oferta queda cerrada; la respuesta («Quítalo…») se dice fuera
        await c.query(`update operations set status = 'declined', status_detail = 'sin_existencia', updated_at = now() where id = $1::bigint`, [x.op]);
        await ev(c, x.op, "declined", "system", null, { es: `Aceptó la otra talla, pero ya no había: ${por.es}`, en: `Accepted the other size, but it was gone: ${por.en}` });
        await deber(c, { opId: x.op, idem, motivo: { es: "La otra talla ya no estaba", en: "The other size was gone" }, por: "policy", actorId: null });
        return { ok: true, cerrado: por };
      }
      for (const { p, qty: q } of D) {
        const v = await c.query(`update item_variants set stock_left = stock_left - $2, updated_at = now() where id = $1::bigint and stock_left >= $2 and removed_at is null`, [p.v, q]);
        if (!v.rowCount) { agotada = p.label; throw new Error("apartados: la otra talla ya no alcanza"); }
        await c.query(`update operation_lines set status = 'ok', variant_id = $2::bigint, variant_label = $3 where id = $1::bigint`, [p.line, p.v, p.label]);
        await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1::bigint`, [p.id]);
      }
      await c.query(`update operation_lines set status = 'removed' where operation_id = $1::bigint and status = 'out'`, [x.op]);
      await recalcular(c, x.op);
      await c.query(`update operations set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now()), answered_at = coalesce(answered_at, now()), stage = 'accepted', updated_at = now() where id = $1::bigint`, [x.op]);
      await ev(c, x.op, "accepted", "user", userId, { es: `Aceptó la otra talla (${P.map((p) => p.label).join(", ")})`, en: `Accepted the other size (${P.map((p) => p.label).join(", ")})` });
      return { ok: true };
    }).catch((e) => agotada ? no(`La talla ${agotada} ya se acabó. Quítalo o cancela.`, `Size ${agotada} just sold out. Remove it or cancel.`) : sinParte("cliente")(e)); // Decisión DE
    if (r.ok && r.sinTalla) return no(`${r.sinTalla.es} Quítalo y sigue con lo demás, o cancela.`, `${r.sinTalla.en} Remove it and keep the rest, or cancel.`);
    if (r.ok && r.cerrado) {
      const L = await saldar(idem), din = L.length ? conEspacio(dineroCliente(L)) : { es: " No se cobró nada.", en: " Nothing was charged." };
      await avisarSuDinero(idem, L);
      await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: conDinero({ es: "aceptó la otra talla, pero ya no había · el apartado se cerró", en: "accepted the other size, but it was gone · the hold was closed" }, L) }, href);
      await dicho(idem);
      return no(`${r.cerrado.es} Era lo único de tu apartado: quedó cerrado.${din.es}`, `${r.cerrado.en} It was the only item in your hold, so it is closed.${din.en}`);
    }
    if (r.ok) await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: "aceptó la otra talla · guárdasela", en: "accepted the other size · set it aside for them" } }, href);
    return r;
  }
  return no("Eso no se puede.", "That cannot be done.");
}

export type QueNegocioApt = { que: "tengo" | "no" | "entregado" | "cancelarPlan" } | { que: "pagoTienda"; cuota: number } | { que: "recogio"; codigo?: string | null; identificacion?: boolean } | { que: "falta"; linea: string } | { que: "talla"; linea: string; variante: string } | { que: "enviado"; track?: string | null }
  // P-2 · Solo de un encargo: «Listo» desde que empieza su preparación, y cancelarlo con todo de vuelta (motivo: MOTIVOS_CX_NEG de pedido-cancelar-comun).
  | { que: "listo" } | { que: "cancelarEncargo"; motivo: string; texto?: string };
/* P-1 · Lo que contesta «Lo recogió» de un pagado en línea. cobro: «cobrado» o «pendiente» (la pasarela no contestó; el barrido lo termina). Si la tarjeta dijo que
   no, la respuesta es un «no» con caja: lo que se cobra en la caja antes de entregarlo. */
export type ResNegocioApt = { ok: true; cobro?: "cobrado" | "pendiente"; monto?: number; dicho?: Bi; devolucion?: import("./devolucion-cancelar").DevCancelar; dinero?: Bi /* S-82 · lo que pasó con el dinero, con espacio delante */; ya?: true } | { ok: false; msg: Bi; neutro?: Bi /* para quien no lleva Cobros (sin-cobros) */; caja?: { monto: number }; agotado?: true; sinCobro?: true /* el banco ya no deja cobrar: no se envía */ };
/* 9n · alGuardar: la auditoría de la acción del panel, escrita en la misma transacción que el cambio de cada paso. */
export async function apartadoNegocio(negocio: string, numero: string, a: QueNegocioApt, actorId: string, alGuardar?: AlGuardar): Promise<ResNegocioApt> {
  const x = NUM.test(String(numero)) ? await leerApartado({ negocio }, "o.number = $1 and o.business_id = $2", [numero, negocio]) : null;
  if (!x) return no("Ese apartado no existe.", "That hold does not exist.");
  if (x.encargo) return (await import("./apartados-encargo")).encargoNegocio(x, negocio, a, actorId, alGuardar);
  const tz = (await db().query<{ tz: string }>(`select ci.timezone as tz from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0]!.tz;
  const av = await import("./avisos"), href = { href: `/apartado/${numero}`, ref: ["apartado", numero] as [string, string], sinSms: !x.sms };
  if (a?.que === "tengo") {
    const u = await tx(async (c) => {
      const u = await c.query(`update operations set status = 'confirmed', stage = 'accepted', confirmed_at = now(), answered_at = now(), updated_at = now() where id = $1::bigint and status = 'pending'`, [x.op]);
      if (!u.rowCount) return u;
      await ev(c, x.op, "accepted", "business", actorId, x.ship ? { es: "La tienda lo tiene: lo prepara para enviar", en: "The store has it: preparing to ship" } : { es: "La tienda lo tiene: se lo guarda", en: "The store has it: held" });
      if (x.plan) await (await import("./cobro-dicho")).porDecir(c, x.op);
      await alGuardar?.(c);
      return u;
    }).catch(sinParte("negocio")); // Decisión DE
    if ("msg" in u) return u;
    if (!u.rowCount) return no("Este apartado ya se respondió.", "This hold was already answered.");
    if (x.plan) await (await import("./layaway")).activarPlan(x.op, { negocio });  // cobra el abono y empieza el calendario (avisa lay_abono)
    else if (x.ship) await av.avisar(x.uid, "apt_prepara", { negocio: x.bname, dias: x.dias }, href);
    else if (x.pagado) await av.avisar(x.uid, "apt_ok_pagado", { negocio: x.bname, hasta: hastaL(x.hasta, tz), monto: money(x.tot) }, href);
    else await av.avisar(x.uid, "apt_ok", { negocio: x.bname, hasta: hastaL(x.hasta, tz), monto: money(x.tot) }, href);
    return { ok: true };
  }
  if (a?.que === "no") {
    const idem = llaveSalida(numero);
    const ok = await tx(async (c) => {
      await tomarCobros(c, x.op);
      const u = await c.query(`update operations set status = 'declined', answered_at = now(), status_detail = 'sin_existencia', updated_at = now() where id = $1::bigint and status = 'pending'`, [x.op]);
      if (!u.rowCount) return false;
      // No lo tiene: la existencia de la app estaba mal. Lo apartado no vuelve al estante (no estaba) y queda en 0.
      await c.query(`update items i set stock_left = 0, updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.item_id = i.id and l.variant_id is null and i.stock_mode = 'qty'`, [x.op]);
      await c.query(`update item_variants v set stock_left = 0, updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.variant_id = v.id`, [x.op]);
      await (await import("./layaway")).cerrarPlanPendiente(c, x.op, "declined");
      await ev(c, x.op, "declined", "business", actorId, { es: "La tienda no lo tiene", en: "The store does not have it" });
      await deber(c, { opId: x.op, idem, motivo: { es: "No lo tiene (la tienda)", en: "Not in stock (the store)" }, por: "business", actorId });
      await alGuardar?.(c);
      return true;
    });
    if (!ok) return no("Este apartado ya se respondió.", "This hold was already answered.");
    // {dinero} de apt_no (0222): lo que de verdad pasó (S-82: lo ya cobrado vuelve solo). A la tienda se lo dice el panel (dinero).
    const L = await saldar(idem);
    await av.avisar(x.uid, "apt_no", { negocio: x.bname, dinero: L.length ? conEspacio(dineroCliente(L)) : { es: " No se cobró nada.", en: " Nothing was charged." } }, href);
    await dicho(idem);
    return { ok: true, ...(L.length ? { dinero: dineroNegocio(L) } : {}) };
  }
  if ((a?.que === "falta" || a?.que === "talla") && x.plan) return no("Un plan no se cambia: si no lo tienes, usa «No lo tengo» (se libera el abono).", "A layaway cannot change: if you do not have it, use “Not in stock” (the down payment is released).");
  if (a?.que === "pagoTienda") { const r = await (await import("./layaway")).pagoEnTienda(negocio, numero, a.cuota, actorId, alGuardar); return r; }
  if (a?.que === "cancelarPlan") { const r = await (await import("./layaway")).cancelarPlan({ numero, negocio }, "business", actorId, alGuardar); return r.ok ? { ok: true, dinero: r.dinero } : r; }
  if (a?.que === "falta") {
    const ln = x.lineas.find((l) => l.id === String(a.linea) && l.st === "ok");
    if (!ln) return no("Elige qué falta.", "Pick what is missing.");
    if (x.lineas.filter((l) => l.st === "ok").length < 2) return no("Si es lo único del apartado, usa «No lo tengo».", "If it is the only item, use “Not in stock”.");
    const ok = await tx(async (c) => {
      const u = await c.query(`update operations set status = 'change_proposed', answered_at = now(), respond_by = now() + interval '24 hours', updated_at = now() where id = $1::bigint and status = 'pending'`, [x.op]);
      if (!u.rowCount) return false;
      await c.query(`update operation_lines set status = 'out' where id = $1::bigint and operation_id = $2::bigint`, [ln.id, x.op]);
      if (ln.talla) await c.query(`update item_variants v set stock_left = 0, updated_at = now() from operation_lines l where l.id = $1::bigint and l.variant_id = v.id`, [ln.id]);
      else await c.query(`update items set stock_left = 0, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [ln.item]);
      await ev(c, x.op, "change_proposed", "business", actorId, { es: `Falta «${ln.n.es}»`, en: `Missing “${ln.n.en || ln.n.es}”` });
      await alGuardar?.(c);
      return true;
    });
    if (!ok) return no("Este apartado ya se respondió.", "This hold was already answered.");
    await av.avisar(x.uid, "apt_falta", { negocio: x.bname, articulo: ln.n }, href);
    return { ok: true };
  }
  if (a?.que === "talla") {
    const ln = x.lineas.find((l) => l.id === String(a.linea) && l.st === "ok" && l.talla);
    if (!ln || !ID.test(String(a.variante))) return no("Elige la talla que ofreces.", "Pick the size you offer.");
    let otra = "";
    const ok = await tx(async (c): Promise<Res> => {
      const ago = ln.item ? await estaAgotado(c, ln.item) : "fuera";
      if (ago === "fuera") return no("Ese artículo ya no está en la tienda: usa «No lo tengo».", "That item is no longer in the store: use “Not in stock”.");
      if (ago) return no(`«${ln.n.es}» está marcado «Agotado»: quítale la marca en Productos para ofrecer otra talla, o usa «No lo tengo».`, `“${ln.n.en || ln.n.es}” is marked “Sold out”: remove the mark in Products to offer another size, or use “Not in stock”.`);
      const v = (await c.query<{ label: string; left: number }>(`select v.label, v.stock_left as left from item_variants v join operation_lines l on l.item_id = v.item_id where l.id = $1::bigint and v.id = $2::bigint and v.removed_at is null and v.id <> l.variant_id`, [ln.id, a.variante])).rows[0];
      if (!v) return no("Esa talla no es de este artículo.", "That size is not for this item.");
      if (v.left < ln.qty) return no(`De la talla ${v.label} no quedan suficientes.`, `Not enough left in size ${v.label}.`);
      const u = await c.query(`update operations set status = 'change_proposed', answered_at = now(), respond_by = now() + interval '24 hours', updated_at = now() where id = $1::bigint and status = 'pending'`, [x.op]);
      if (!u.rowCount) return no("Este apartado ya se respondió.", "This hold was already answered.");
      // La talla pedida no estaba (queda en 0); la otra se reserva solo si el cliente dice que sí.
      await c.query(`update operation_lines set status = 'out' where id = $1::bigint`, [ln.id]);
      await c.query(`update item_variants v set stock_left = 0, updated_at = now() from operation_lines l where l.id = $1::bigint and l.variant_id = v.id`, [ln.id]);
      await c.query(`insert into change_proposals (operation_id, kind, proposed, side, respond_by, created_by, line_id) values ($1::bigint, 'items', $2::jsonb, 'customer', now() + interval '24 hours', $3, $4::bigint)`, [x.op, JSON.stringify({ variant: a.variante, label: v.label }), actorId, ln.id]);
      await ev(c, x.op, "change_proposed", "business", actorId, { es: `Falta «${ln.n.es}» talla ${ln.talla}: ofrecen la ${v.label}`, en: `Missing “${ln.n.en || ln.n.es}” size ${ln.talla}: offering ${v.label}` });
      otra = v.label;
      await alGuardar?.(c);
      return { ok: true };
    });
    if (!ok.ok) return ok;
    await av.avisar(x.uid, "apt_talla", { negocio: x.bname, articulo: ln.n, talla: ln.talla ?? { es: "pedida", en: "as ordered" }, otra }, href);
    return { ok: true };
  }
  if (a?.que === "enviado") {
    // Lo envió: se cobra lo que de verdad va (lo apartado que sigue + el envío; nunca más de lo retenido).
    const t = String((a as { track?: string | null }).track ?? "").trim().slice(0, 300);
    if (t) { let okU = false; try { const z = new URL(t); okU = z.protocol === "https:" && !!z.hostname; } catch { okU = false; } if (!okU) return no("Pega el enlace completo del seguimiento (empieza con https://).", "Paste the full tracking link (starts with https://)."); }
    const D = await import("./cobro-dicho"), mu = await D.retencionMuerta(x.op); // con un «no» claro del banco no sale; si solo no contesta, sigue
    if (mu.muerta) return { ...no(D.NO_SALGA("apartado").es, D.NO_SALGA("apartado").en), sinCobro: true };
    const u = await tx(async (c) => {
      const u = await c.query(`update operations set stage = 'on_the_way', details = details || jsonb_build_object('shipped_at', now(), 'tracking', nullif($2, '')), updated_at = now() where id = $1::bigint and status = 'confirmed' and mode = 'delivery' and stage is distinct from 'on_the_way'`, [x.op, t]);
      if (!u.rowCount) return u;
      await ev(c, x.op, "on_the_way", "business", actorId, { es: t ? "Lo envió · con enlace de seguimiento" : "Lo envió", en: t ? "Shipped · with tracking link" : "Shipped" });
      await D.porDecir(c, x.op);
      await alGuardar?.(c);
      return u;
    });
    if (!u.rowCount) return no("Este pedido no está listo para enviar.", "This order is not ready to ship.");
    await cobrarApartado(x.op, { negocio }).catch((e) => console.error(`[apartado] ${numero}: el cobro al enviar no terminó (el barrido lo reintenta): ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    const d = await D.cobroDe(x.op);
    // El banco dijo que no en ese momento: vuelve a «guardado», sin enviar, y la persona elige otra tarjeta.
    if (d.e === "nunca" && (await noSalio(x.op, negocio))) {
      await D.avisarSinCobro(x.op);
      const m = (await D.retencionMuerta(x.op)).monto || x.tot;
      return { ...no(D.NO_SALGA("apartado").es, D.NO_SALGA("apartado").en), sinCobro: true };
    }
    await D.cobrarYDecir(x.op, async () => undefined, (z) => av.avisar(x.uid, "apt_enviado_din", { negocio: x.bname, dinero: z.cliente }, href));
    return { ok: true, cobro: d.e === "cobrado" ? "cobrado" : "pendiente", ...(d.monto ? { dicho: d.negocio.sin } : {}) };
  }
  if (a?.que === "entregado") {
    const u = await tx(async (c) => {
      const u = await c.query(`update operations set status = 'done', stage = 'delivered', done_at = now(), updated_at = now() where id = $1::bigint and status = 'confirmed' and mode = 'delivery' and stage = 'on_the_way'`, [x.op]);
      if (!u.rowCount) return u;
      await ev(c, x.op, "delivered", "business", actorId, { es: "Entregado", en: "Delivered" });
      await alGuardar?.(c);
      return u;
    });
    if (!u.rowCount) return no("Primero márcalo como enviado.", "Mark it as shipped first.");
    await av.avisar(x.uid, "apt_entregado", { negocio: x.bname }, href);
    return { ok: true };
  }
  if (a?.que === "recogio" && x.plan && x.plan.st !== "paid") return no(`Le falta pagar ${money(x.plan.falta)} del plan: se entrega al terminar de pagar.`, `${money(x.plan.falta)} of the plan is still due: it is handed over when fully paid.`);
  if (a?.que === "recogio" && x.pagado) return entregarPagado(x, negocio, a, actorId, href, alGuardar);
  if (a?.que === "recogio") {
    const u = await tx(async (c) => {
      const u = await c.query(`update operations set status = 'done', stage = 'picked_up', done_at = now(), updated_at = now() where id = $1::bigint and status = 'confirmed' and mode = 'pickup' and not (coalesce(details->>'como', '') = 'pagado' and pay_mode = 'app')`, [x.op]);
      if (!u.rowCount) return u;
      await ev(c, x.op, "picked_up", "business", actorId, { es: `Lo recogió · pagó ${money(x.tot)} en la caja`, en: `Picked up · paid ${money(x.tot)} at the register` });
      await alGuardar?.(c);
      return u;
    });
    if (!u.rowCount) return no("Este apartado no está guardado.", "This hold is not being kept.");
    return { ok: true };
  }
  return no("Eso no se puede.", "That cannot be done.");
}

/* El envío que se acababa de marcar y cuya tarjeta dijo que no: deja de estar «en camino» (nada más lo mueve mientras tanto). */
async function noSalio(op: string, negocio: string): Promise<boolean> {
  return txAcceso({ negocio }, async (c) => {
    await tomarCobros(c, op);
    const u = await c.query(`update operations o set stage = 'accepted', details = o.details - 'shipped_at' - 'tracking' - 'cobroPorDecir', updated_at = now() where o.id = $1::bigint and o.kind = 'hold' and o.status = 'confirmed' and o.stage = 'on_the_way'
        and not exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded', 'refunded'))`, [op]);
    if (u.rowCount) await ev(c, op, "no_sale", "system", null, { es: "La tarjeta no se dejó cobrar: no se envía hasta que ponga otra", en: "The card could not be charged: it does not ship until another card is added" });
    return !!u.rowCount;
  });
}
/* ── P-1 · Entregar un apartado pagado en línea ──
   (1) Una transacción con la operación y su código bloqueados: el código del cliente, o la identificación revisada (desde la hora en que quedó de pasar), y queda
       'done' + 'picked_up': nada lo cancela ni lo vence. Un código que no es se cuenta (y se queda contado); a los entrega_codigo_intentos ya no sirve.
   (2) Después se cobra (cobrarApartado). «Rechazado»: se suelta lo retenido y vuelve a guardado, a pagar en la caja (pasarACaja), y se dice en esta misma respuesta.
       «Sin respuesta»: queda entregado y el barrido termina el cobro. */
async function entregarPagado(x: FilaApt, negocio: string, a: { codigo?: string | null; identificacion?: boolean }, actorId: string, href: { href: string; ref: [string, string]; sinSms: boolean }, alGuardar?: AlGuardar): Promise<ResNegocioApt> {
  const codigo = String(a.codigo ?? "").replace(/\D/g, "").slice(0, 8), porId = a.identificacion === true, max = await valor("entrega_codigo_intentos"), av = await import("./avisos");
  let suelta = false;
  const r = await txAcceso({ negocio }, async (c): Promise<ResNegocioApt> => {
    // Primero el cobro y después la operación, como el resto de lo que mueve dinero (cobros.ts, pasarACaja): dos toques a la vez se esperan en vez de bloquearse entre sí.
    await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by id for update`, [x.op]);
    const o = (await c.query<{ st: string; ya: boolean }>(`select status as st, scheduled_at <= now() as ya from operations where id = $1::bigint and business_id = $2 and kind = 'hold' and mode = 'pickup' and pay_mode = 'app' and details->>'como' = 'pagado' for update`, [x.op, negocio])).rows[0];
    if (!o || o.st !== "confirmed") return no("Este apartado no está guardado.", "This hold is not being kept.");
    // Lo retenido ya se soltó (venció o lo canceló el banco): no se entrega como pagado; pasa a la caja (abajo).
    const pg = (await c.query<{ st: string }>(`select status as st from payments where operation_id = $1::bigint and kind = 'full' order by id desc limit 1 for update`, [x.op])).rows[0];
    if (!pg || pg.st === "released") { suelta = true; return no("Este apartado ya no está pagado en línea. Actualiza la pantalla.", "This hold is no longer paid online. Refresh the screen."); }
    if (porId) {
      if (!o.ya) return no("Con identificación se entrega desde la hora en que quedó de pasar. Antes, pide su código.", "With ID you can hand it over from the time they chose. Before that, ask for the code.");
    } else {
      if (!codigo) return no("Pide el código de 4 cifras: el cliente lo ve en su apartado.", "Ask for the 4-digit code: the customer sees it in their hold.");
      const k = (await c.query<{ cliente: string; n: number }>(`select cliente, intentos as n from delivery_codes where operation_id = $1::bigint for update`, [x.op])).rows[0];
      if (!k || k.n >= max) return { ...no("El código ya no sirve. Revisa su identificación.", "The code no longer works. Check their ID."), agotado: true };
      if (codigo !== k.cliente) {
        const n = (await c.query<{ n: number }>(`update delivery_codes set intentos = intentos + 1 where operation_id = $1::bigint returning intentos as n`, [x.op])).rows[0]!.n, q = max - n;
        return n >= max ? { ...no("El código no coincide y ya no sirve. Revisa su identificación.", "The code does not match and no longer works. Check their ID."), agotado: true }
          : no(`Ese no es su código. Te ${q === 1 ? "queda 1 intento" : `quedan ${q} intentos`}.`, `That is not their code. ${q} ${q === 1 ? "try" : "tries"} left.`);
      }
    }
    await c.query(`update operations set status = 'done', stage = 'picked_up', done_at = now(), details = details || jsonb_build_object('recogido_con', $2::text), updated_at = now() where id = $1::bigint and status = 'confirmed'`, [x.op, porId ? "identificacion" : "codigo"]);
    await ev(c, x.op, "picked_up", "business", actorId, porId ? { es: "Lo recogió · se revisó su identificación · pagado en línea", en: "Picked up · ID checked · paid online" } : { es: "Lo recogió · con su código · pagado en línea", en: "Picked up · with their code · paid online" });
    await alGuardar?.(c);
    return { ok: true };
  });
  const enCaja = (tot: number): ResNegocioApt => ({ neutro: { es: `Cóbrale ${money(tot)} en la caja y después toca «Lo recogió».`, en: `Charge ${money(tot)} at the register, then tap “Picked up”.` }, ...no(`La tarjeta no pasó. Cóbrale ${money(tot)} en la caja y después toca «Lo recogió».`, `The card did not go through. Charge ${money(tot)} at the register, then tap “Picked up”.`), caja: { monto: tot } });
  if (suelta) return (await pasarACaja(x.op, { negocio })) ? enCaja(x.tot) : r;
  if (!r.ok) return r;
  const q = await cobrarApartado(x.op, { negocio }, true);
  // «ya»: nada retenido que cobrar. Si se soltó en medio, a la caja; si otro paso ya lo cobró, pasarACaja no lo mueve.
  if (q.r === "ya") await pasarACaja(x.op, { negocio });
  // S-82 · Pasa a la caja con su deuda: lo retenido se suelta y, si Stripe lo hubiera cobrado, vuelve solo (nunca se paga dos veces).
  if (q.r === "rechazado") await pasarACaja(x.op, { negocio }, true);
  // Se contesta lo que dice la base ahora, no lo supuesto (el barrido pudo terminarlo a la vez).
  const z = (await qAcceso<{ local: boolean; tot: number; cob: number | null }>({ negocio }, `select o.pay_mode = 'local' as local, o.total_cents as tot,
      (select p.amount_cents from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded', 'refunded') order by p.id desc limit 1) as cob from operations o where o.id = $1::bigint`, [x.op])).rows[0]!;
  if (z.local) return enCaja(z.tot);
  const como: Bi = porId ? { es: "con la identificación que revisó", en: "after checking an ID" } : { es: "con tu código", en: "with your code" };
  const dinero: Bi = z.cob != null ? { es: ` Se cobraron ${money(z.cob)} en tu tarjeta.`, en: ` ${money(z.cob)} was charged to your card.` } : { es: ` El cobro de ${money(z.tot)} en tu tarjeta está en camino.`, en: ` The ${money(z.tot)} charge to your card is on its way.` };
  await av.avisar(x.uid, "apt_recogido", { negocio: x.bname, num: x.numero, como, dinero }, href);
  return z.cob != null ? { ok: true, cobro: "cobrado", monto: z.cob } : { ok: true, cobro: "pendiente", monto: z.tot };
}
/* P-1 · La tarjeta no pasó al entregarlo: el apartado vuelve a guardado y se paga en la caja (pay_mode 'local'; desde ahí nada vuelve a cobrar la tarjeta). Un
   update condicionado desde el estado exacto que dejó la entrega, con el cobro releído y bloqueado: si resultó cobrado, no se mueve. Se guarda al menos 2 horas más
   (la persona está en la tienda). El aviso lo manda quien de verdad lo movió, una vez. */
const CAJA = { es: "La tarjeta no pasó al entregar el apartado: se paga en la caja", en: "The card did not go through at pickup: paid at the register" };
const deberCaja = (c: PoolClient, op: string, num: string) => deber(c, { opId: op, idem: `caja-${num}`, motivo: CAJA, por: "policy", actorId: null, dicha: true });
/* rechazada: la tarjeta acaba de decir que no y sigue retenida; se suelta después de moverlo (la deuda). Sin eso solo se mueve lo que ya se soltó. */
async function pasarACaja(op: string, quien: Acceso, rechazada = false): Promise<boolean> {
  const x = await txAcceso(quien, async (c) => {
    await tomarCobros(c, op);
    const p = (await c.query<{ st: string }>(`select status as st from payments where operation_id = $1::bigint and kind = 'full' order by id desc limit 1`, [op])).rows[0];
    if (!p || !(p.st === "released" || (p.st === "held" && rechazada))) return null;
    const u = (await c.query<{ num: string; uid: string; biz: string; tot: number; sms: boolean }>(
      `update operations set status = 'confirmed', stage = 'accepted', pay_mode = 'local', done_at = null, ready_at = greatest(ready_at, now() + interval '2 hours'), details = details - 'recogido_con', updated_at = now()
        where id = $1::bigint and kind = 'hold' and (status = 'done' and stage = 'picked_up' or status = 'confirmed' and $2 = 'released') and pay_mode = 'app' and details->>'como' = 'pagado'
        returning number as num, user_id::text as uid, business_id as biz, total_cents as tot, coalesce((details->>'sms')::boolean, true) as sms`, [op, p.st])).rows[0];
    if (!u) return null;
    await ev(c, op, "a_caja", "system", null, { es: `La tarjeta no pasó: se paga en la caja (${money(u.tot)})`, en: `The card did not go through: paid at the register (${money(u.tot)})` });
    await deberCaja(c, op, u.num);
    return u;
  });
  if (!x) return false;
  const nombre = (await db().query<{ n: string }>(`select name as n from businesses where id = $1`, [x.biz])).rows[0]?.n ?? "";
  const L = await saldar(`caja-${x.num}`), dinero = L.length ? conEspacio(dineroCliente(L)) : { es: " Se liberó lo retenido en tu tarjeta.", en: " The hold on your card was released." };
  await (await import("./avisos")).avisar(x.uid, "apt_caja", { negocio: nombre, num: x.num, monto: money(x.tot), dinero }, { href: `/apartado/${x.num}`, ref: ["apartado", x.num], sinSms: !x.sms });
  return true;
}

/* ── El barrido (idempotente): sin respuesta a tiempo y no pasó en 48 h → vence y vuelve al estante ── */
export async function barrerApartados(f: { negocio?: string; userId?: string; numero?: string }): Promise<void> {
  // 9t9 · El layaway, y después cada apartado, por su cuenta (lib/barrido-uno.ts): uno que falla no deja a los demás sin vencer; la tarea sale fallida.
  const B = new (await import("./barrido-uno")).Fallos("apartados");
  await B.uno("layaway", async () => (await import("./layaway")).barrerPlanes(f));
  const W = f.numero ? "o.number = $1" : f.negocio ? "o.business_id = $1" : f.userId ? "o.user_id = $1" : "true", A = f.numero ? [f.numero] : f.negocio ? [f.negocio] : f.userId ? [f.userId] : [];
  const V = (await db().query<{ op: string; numero: string; st: St; uid: string; biz: string; bname: string; cliente: string | null; sms: boolean; hh: number; ship: boolean; pagado: boolean; enc: boolean }>(
    `select o.id::text as op, exists (select 1 from operation_encargos e where e.operation_id = o.id) as enc, o.number as numero, o.status as st, coalesce((o.details->>'sms')::boolean, true) as sms, coalesce((o.details->>'hold_hours')::int, 48) as hh, o.mode = 'delivery' as ship, (o.details->>'como' = 'pagado' and o.pay_mode = 'app') is true as pagado, o.user_id::text as uid, o.business_id as biz, b.name as bname, nullif(u.first_name, '') as cliente
       from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id
      where ${W} and o.kind = 'hold' and ((o.status in ('pending', 'change_proposed') and o.respond_by < now()) or (o.status = 'confirmed' and o.ready_at < now() and o.stage is distinct from 'on_the_way' and not exists (select 1 from operation_encargos e where e.operation_id = o.id) and not exists (select 1 from layaway_plans lp where lp.operation_id = o.id and lp.status in ('active', 'late', 'paid'))))
      order by case when o.status = 'confirmed' then o.ready_at else o.respond_by end, o.id limit 50`, A)).rows;
  const av = await import("./avisos");
  await B.cada(V, (x) => x.numero, async (x) => {
    // P-2 · Un encargo sin respuesta: su aviso lleva la fecha y no toca las existencias. Uno aceptado no vence (arriba).
    if (x.enc) { await (await import("./apartados-encargo")).soltarSinRespuesta(x.op); return; }
    const det = x.st === "pending" ? "sin_respuesta" : x.st === "change_proposed" ? "sin_decision" : x.ship ? "no_envio" : "no_paso";
    const idem = llaveSalida(x.numero);
    const ok = await tx(async (c) => {
      await tomarCobros(c, x.op);
      if (["active", "late", "paid"].includes((await (await import("./layaway")).planTomado(c, x.op)) ?? "")) return false; // el plan empezó hace un instante: no vence
      const u = await c.query(`update operations set status = 'expired', status_detail = $2, cancelled_at = now(), cancelled_by = 'system', updated_at = now() where id = $1::bigint and status = $3 and (status <> 'confirmed' or (ready_at < now() and stage is distinct from 'on_the_way'))`, [x.op, det, x.st]);
      if (!u.rowCount) return false;
      await devolverStock(c, x.op);
      await cerrarPropuestas(c, x.op, "expired");
      await (await import("./layaway")).cerrarPlanPendiente(c, x.op, "cancelled");
      await ev(c, x.op, "expired", "system", null, det === "no_envio" ? { es: "La tienda no lo envió a tiempo: se suelta lo retenido", en: "The store did not ship in time: the hold is being released" } : det === "no_paso" ? { es: `Pasaron las ${x.hh} horas: volvió al estante`, en: `${x.hh} hours passed: back on the shelf` } : det === "sin_respuesta" ? { es: "La tienda no respondió a tiempo", en: "The store did not reply in time" } : { es: "No decidió a tiempo qué hacer con lo que faltaba", en: "No decision in time on the missing item" });
      await deber(c, { opId: x.op, idem, motivo: { es: "El apartado venció", en: "The hold expired" }, por: "policy", actorId: null });
      return true;
    });
    if (!ok) return;
    // Lo que de verdad pasó con el dinero (S-82: lo ya cobrado vuelve solo); nunca «Se liberó» sin mirar. La plantilla solo lleva {que} (0695).
    const L = await saldar(idem), din = L.length ? dineroCliente(L) : { es: "No se cobró nada.", en: "Nothing was charged." };
    if (!(await voyADecirlo(idem))) return; // con una tanda larga, el barrido de las deudas pudo decirlo ya
    const que0: Bi = det === "no_envio" ? { es: `${x.bname} no envió tu pedido a tiempo.`, en: `${x.bname} did not ship your order in time.` } : det === "no_paso" ? { es: `Pasaron las ${x.hh} horas y tu apartado en ${x.bname} volvió al estante.`, en: `${x.hh} hours passed and your hold at ${x.bname} went back on the shelf.` }
      : det === "sin_respuesta" ? { es: `${x.bname} no respondió a tiempo a tu apartado.`, en: `${x.bname} did not reply to your hold in time.` } : { es: `Tu apartado en ${x.bname} se cerró sin decidir qué hacer con lo que faltaba.`, en: `Your hold at ${x.bname} closed without a decision on the missing item.` };
    const que: Bi = { es: `${que0.es} ${din.es}`, en: `${que0.en} ${din.en}` };
    await av.avisar(x.uid, "apt_vence", { que }, { href: `/apartado/${x.numero}`, ref: ["apartado", x.numero], sinSms: !x.sms });
    // A la tienda: siempre si no contestó; lo demás, cuando había dinero de por medio.
    const queN: Bi = det === "sin_respuesta" ? { es: "su apartado venció sin tu respuesta", en: "their hold expired without your reply" } : det === "no_envio" ? { es: "su pedido venció porque no se envió a tiempo", en: "their order expired because it was not shipped in time" }
      : det === "no_paso" ? { es: "no pasó a tiempo · su apartado vuelve al estante", en: "did not come by in time · the hold goes back on the shelf" } : { es: "no decidió a tiempo · su apartado vuelve al estante", en: "did not decide in time · the hold goes back on the shelf" };
    if (det === "sin_respuesta" || L.length) await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: conDinero(queN, L) }, { href: `/panel/${x.biz}/hoy?det=apt:${x.numero}`, ref: ["apartado", x.numero] });
    await dicho(idem);
  });
  B.fin();
}
/* {que} de biz_apartado con lo que pasó con el dinero detrás (la plantilla pone el punto final). */
const conDinero = (q: Bi, L: Array<import("./devolucion-cancelar").DevCancelar>): Bi & { sin?: Bi } => { if (!L.length) return q; const d = dineroNegocio(L), corta = (t: string) => t.replace(/\.$/, ""); return { es: corta(`${q.es}.${d.es}`), en: corta(`${q.en}.${d.en}`), sin: q }; };
export const horaApartado = horaL;
export const diaApartado = (f: string) => { const d = s2d(f); return `${DIA[d.getUTCDay()]} ${d.getUTCDate()} ${MES[d.getUTCMonth()]}`; };
/* Ficha › Tienda: los apartados abiertos de la persona en esta tienda (la tarjeta «Tu apartado») y la medida de goma de su
   carro (el filtro «Para tu …»). */
export async function tiendaMia(userId: string | null, negocio: string): Promise<{ abiertos: { numero: string; st: St; n: number; tot: number; encargo: string | null }[]; goma: { modelo: string; size: string } | null }> {
  if (!userId) return { abiertos: [], goma: null };
  await barrerApartados({ userId });
  const [A, G] = await Promise.all([
    db().query<{ numero: string; st: St; n: number; tot: number; encargo: string | null }>(`select o.number as numero, o.status as st, (select coalesce(sum(qty), 0)::int from operation_lines l where l.operation_id = o.id and l.status <> 'removed') as n, o.total_cents as tot,
              (select e.fecha::text from operation_encargos e where e.operation_id = o.id) as encargo
      from operations o where o.user_id = $1 and o.business_id = $2 and o.kind = 'hold' and o.status in ('pending', 'change_proposed', 'confirmed') order by o.id desc limit 3`, [userId, negocio]),
    db().query<{ modelo: string; size: string }>(`select model as modelo, tire_size as size from user_vehicles where user_id = $1 and removed_at is null and tire_size is not null order by is_default desc, created_at desc limit 1`, [userId]),
  ]);
  return { abiertos: A.rows, goma: G.rows[0] ?? null };
}

/* ── Dinero del envío de la tienda (4q-2) y de lo pagado en línea que se recoge (P-1) ── */
/* Cobrar al marcar «Enviado»: lo apartado que sigue + el envío, nunca más de lo retenido (la captura parcial libera el resto).
   Comisión del apartado (fee_rules 'apt') solo sobre los artículos. Idempotente: un pago ya cobrado no se toca.
   P-1 · r dice qué pasó: «cobrado» (ahora), «ya» (no había nada retenido que cobrar), «rechazado» (un «no» claro de la pasarela: no se cobró) o «sin_respuesta» (no
   se sabe: el barrido lo repite). Lo que la pasarela ya no deja cobrar nunca (CAPTURA_TERMINAL) avisa al equipo de dinero (cobrar:<cobro>), una vez.
   mostrador: quien entrega resuelve el «no» en el acto (a la caja), sin alerta. */
export type CobroApartado = { r: "cobrado" | "ya" | "rechazado" | "sin_respuesta"; cobrado: number; liberado: number };
export async function cobrarApartado(opId: string, quien: Acceso, mostrador = false): Promise<CobroApartado> {
  const cob = await import("./cobros"), { pasarela } = await import("./pagos/pasarela");
  const p = (await qAcceso<{ id: string; pi: string; held: number; tot: number; sub: number; num: string }>(quien,
    `select p.id::text, o.number as num, p.stripe_payment_intent as pi, p.held_cents as held, o.total_cents as tot,
            (select coalesce(sum(l.line_total_cents), 0)::int from operation_lines l where l.operation_id = o.id and l.status = 'ok') as sub
       from payments p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and o.kind = 'hold' and p.kind = 'full' and p.status = 'held' and not exists (select 1 from operation_encargos e where e.operation_id = o.id) and o.status in ('confirmed', 'done')
          and not (coalesce(o.details->>'como', '') = 'pagado' and (o.pay_mode is distinct from 'app' or o.status <> 'done' or o.stage <> 'picked_up'))`, [opId])).rows[0];
  if (!p) return { r: "ya", cobrado: 0, liberado: 0 };
  const monto = Math.min(p.tot, p.held);
  if (monto <= 0) {
    await tx(async (c) => { await tomarCobros(c, opId); await deber(c, { opId, idem: `cero-${p.num}`, motivo: { es: "Envío de la tienda sin nada que cobrar", en: "Store shipment with nothing to charge" }, por: "policy", actorId: null, dicha: true }); });
    return { r: "ya", cobrado: 0, liberado: (await saldar(`cero-${p.num}`)).reduce((s, d) => s + (d.e === "liberada" ? d.monto : 0), 0) };
  }
  const fee = Math.min(await cob.comision(db(), "apt", Math.min(p.sub, monto)), monto);
  const r = await pasarela.cobrar(p.pi, monto, fee);
  if (!r.ok) {
    const codigo = r.codigo ?? "error";
    await qAcceso(quien, `update payments set failure_code = $2, updated_at = now() where id = $1::bigint and status = 'held' and stripe_payment_intent = $3`, [p.id, codigo, p.pi]);
    if (!mostrador && cob.CAPTURA_TERMINAL.has(codigo)) await cob.alertarNoSeCobra(opId, p.id, monto, codigo);
    return { r: cob.capturaSinRespuesta({ ok: false, codigo }) ? "sin_respuesta" : "rechazado", cobrado: 0, liberado: 0 };
  }
  // 25 nov · Ya capturado (reintento o respuesta perdida): se anota lo que Stripe capturó de verdad (r.cobrado), no lo pedido.
  const real = r.cobrado ?? monto;
  let enCaja = false, cerrado = false;
  const hecho = await txAcceso(quien, async (c) => {
    const u = await c.query(`update payments set status = 'captured', amount_cents = $2, fee_cents = least($3::int, $2::int), captured_at = now(), failure_code = null, updated_at = now() where id = $1::bigint and status = 'held'`, [p.id, real, fee]);
    if (!u.rowCount) return false;
    const z = (await c.query<{ caja: boolean; cx: boolean }>(`update operations set pay_status = 'captured' where id = $1::bigint returning (pay_mode = 'local') is true as caja, status = 'cancelled' as cx`, [opId])).rows[0];
    enCaja = z?.caja ?? false; cerrado = z?.cx ?? false;
    await ev(c, opId, "payment_captured", "system", null, { es: `Se cobraron ${money(real)}${p.held > real ? ` y se liberaron ${money(p.held - real)}` : ""}`, en: `${money(real)} charged${p.held > real ? ` and ${money(p.held - real)} released` : ""}` });
    return true;
  });
  // A-1 · Lo cerraron («No se pudo entregar») mientras la pasarela cobraba el envío: vuelve entero, una vez (y si el proceso muere aquí, el barrido).
  if (hecho && cerrado) { await (await import("./encargo-no-entregado")).devolverTarde(opId); return { r: "ya", cobrado: 0, liberado: 0 }; }
  // P-1 · Salió mientras otro paso ya lo mandaba a la caja: ahí se paga, así que lo cobrado en línea vuelve solo (S-82).
  if (hecho && enCaja) { await tx(async (c) => { await tomarCobros(c, opId); await deberCaja(c, opId, p.num); }); await saldar(`caja-${p.num}`); return { r: "ya", cobrado: 0, liberado: 0 }; }
  // 25 nov (revisión de 621f214) · Otro monto que el pedido (Stripe ya lo había capturado): el equipo de dinero lo sabe (dinero-alertas › alertarOtroMonto).
  if (hecho) await (await import("./dinero-alertas")).alertarOtroMontoPago(p.id, monto, r.cobrado);
  return hecho ? { r: "cobrado", cobrado: real, liberado: Math.max(0, p.held - real) } : { r: "ya", cobrado: 0, liberado: 0 };
}
/* Lo que quedó a medias (una llamada a la pasarela que falló): enviado, entregado o recogido pagado en línea → cobrar; ya no sigue → liberar.
   A-1 · Uno que salió y se cerró sin entregarse sigue con stage 'on_the_way': manda su estado (cancelado), así que se suelta y nunca se cobra.
   P-1 · Lo recién entregado (2 min) lo está cobrando el mostrador: el barrido no se le cruza. Lo que pasó a la caja (pay_mode 'local') NUNCA se cobra: solo se suelta. Lo que la pasarela ya no deja cobrar, con su alerta anotada, no se reintenta
   (como cobros › repararPagos). */
export async function repararApartados(negocio: string) {
  // 9t9 · El layaway y cada apartado por su cuenta (lib/barrido-uno.ts), lo más viejo primero.
  const B = new (await import("./barrido-uno")).Fallos(`apartados.reparar ${negocio}`);
  await B.uno("layaway", async () => (await import("./layaway")).repararPlanes(negocio));
  const cob = await import("./cobros");
  const L = (await qAcceso<{ op: string; num: string; caja: boolean; cobra: boolean; enc: boolean }>({ negocio },
    `select p.operation_id::text as op, o.number as num, o.status in ('confirmed', 'done') as caja, exists (select 1 from operation_encargos e where e.operation_id = o.id) as enc, o.status in ('confirmed', 'done') and (o.pay_mode is distinct from 'local' and (o.stage in ('on_the_way', 'delivered') or (o.stage = 'picked_up' and o.status = 'done'))) as cobra
       from payments p join operations o on o.id = p.operation_id
      where p.business_id = $1 and p.status = 'held' and p.kind = 'full' and o.kind = 'hold'
        and (o.stage in ('on_the_way', 'delivered') or o.status in ('declined', 'cancelled', 'expired') or (o.details->>'como' = 'pagado' and (o.pay_mode = 'local' or (o.stage = 'picked_up' and o.status = 'done'))))
        and not (o.status in ('confirmed', 'done') and o.pay_mode is distinct from 'local' and coalesce(p.failure_code, '') = any($2::text[])
                 and exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrar:' || p.id::text))
        and not (o.stage = 'picked_up' and o.pay_mode = 'app' and o.done_at > now() - interval '2 minutes')
        and not exists (select 1 from refund_dues d where d.operation_id = o.id and d.status <> 'done')
      order by p.held_at nulls first, p.id limit 20`, [negocio, [...cob.CAPTURA_TERMINAL]])).rows;
  await B.cada(L, (x) => `op ${x.op}`, async (x) => {
    // P-2 · Un encargo que ya no va: se suelta y, si resultó cobrado, se devuelve completo (el motor). El cobro pendiente de uno aceptado es de encargos-ciclo.
    if (x.enc) { await (await import("./encargos")).devolverEncargo(x.op, null); return; }
    if (x.cobra) await cobrarApartado(x.op, { negocio });
    else { // S-82 · Cerrada sin su deuda (de antes de que la escribieran las salidas): se escribe y la termina el motor. Con ella abierta, barrerDeudas.
      const idem = x.caja ? `caja-${x.num}` : llaveSalida(x.num);
      await tx(async (c) => { await tomarCobros(c, x.op); if (x.caja) await deberCaja(c, x.op, x.num); else await deber(c, { opId: x.op, idem, motivo: { es: "El apartado ya no va", en: "The hold is off" }, por: "policy", actorId: null, dicha: true }); });
      await saldar(idem);
    }
  });
  // P-1 · La entrega que se cortó entre soltar la tarjeta y pasar a la caja: se termina de pasar (el cobro ya no está retenido y no se cobró). Pasada una hora la
  // persona ya se fue con lo suyo: no se reabre; lo resuelve el equipo de dinero (alerta cobrar:<cobro>, una vez).
  const M = (await qAcceso<{ op: string; pago: string; tot: number; tarde: boolean }>({ negocio },
    `select p.operation_id::text as op, p.id::text as pago, o.total_cents as tot, o.done_at < now() - interval '1 hour' as tarde from payments p join operations o on o.id = p.operation_id
      where p.business_id = $1 and p.status = 'released' and p.kind = 'full' and p.released_at > now() - interval '2 days' and o.kind = 'hold' and o.status = 'done' and o.stage = 'picked_up' and o.pay_mode = 'app' and o.details->>'como' = 'pagado'
        and o.done_at < now() - interval '2 minutes' and not exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrar:' || p.id::text)
      order by p.id limit 20`, [negocio])).rows;
  await B.cada(M, (x) => `a caja ${x.op}`, async (x) => { if (x.tarde) await cob.alertarNoSeCobra(x.op, x.pago, x.tot, "released"); else await pasarACaja(x.op, { negocio }); });
  B.fin();
}
