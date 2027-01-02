import "server-only";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { qAcceso, txAcceso } from "./acceso-db";
import { esAlcoholSql } from "./alcohol-comun";
import { comision, tarjetaDe } from "./cobros";
import { valor } from "./config";
import { db } from "./db";
import { CONTROL_OK } from "./visible-publico";
import { FOTO_ITEM } from "./foto-se-ve";
import { horasDe, productosDe, puedeVender, ventaDe, type HoraF, type NoFogon, type ProductoF } from "./fogon";
import { enlacesDeVenta } from "./fogon-enlace";
import type { VentaIn } from "./fogon-panel";
import { VE_LA_NOTA } from "./lugar-pedido";
import { DISPUTA_VIVA } from "./mercado";
import { FOGON_PASADO_SQL, FOGON_SIN_MARCAR_SQL } from "./pedido-tarde-comun";
import { base, sinEntregaEncargo, topeFree } from "./pedir";
import { soloLectura } from "./vista-equipo";

/* F-3 (plan docs/diseno/plan/fogon-f3.md) · Lo que lee el panel del negocio de su Fogón: la lista, lo guardado de una venta para seguirla o repetirla, qué cocinar y quién recoge. Quien llama ya exigió
   «Hoy y pedidos» de ese negocio. Solo lee, salvo «hechas» (cuántas van listas). Comparado con Square (cupo y entrega por fecha) y DoorDash (preparación por producto y hora). */
type Bi = { es: string; en: string };
const ID = /^\d{1,18}$/;
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });

export type VentaPanel = { id: string; enlace: string; titulo: Bi; foto: string | null; estado: "borrador" | "programada" | "abierta" | "cerrada" | "cancelada"; abre: string | null; cierra: string | null; tz: string; dias: string[]; van: number; hay: number; quedan: number; pedidos: number; ventas: number; desde: number | null; porEntregar: number };
export type FogonPanel = { ciudad: boolean; pausado: string | null /* el motivo del equipo */; falta: Bi | null /* por qué no se puede prender ahora */; arreglar?: Arreglo | null /* dónde se arregla */; ventas: VentaPanel[]; comision: { fogon: number; normal: number } /* centésimas de % */; entrega: { puede: boolean; por: Bi | null; envio: number }; libres: number | null /* los pedidos que le quedan este mes con el plan gratis; null = Pro */ };
const LISTA = (donde: string) => `select f.id::text, f.enlace, f.titulo, (select m.url from media m where m.id = f.foto_media and m.status = 'visible' and m.purged_at is null and not m.private) as foto, f.abre_at as abre, f.cierra_at as cierra, c.timezone as tz,
            case when f.estado = 'programada' and now() >= f.cierra_at then 'cerrada' when f.estado = 'programada' and now() >= f.abre_at then 'abierta' else f.estado end as estado,
            array(select d.fecha::text from fogon_dias d where d.fogon_id = f.id order by d.fecha) as dias, v.van, v.pedidos, v.ventas, v.falta as "porEntregar", v.van + v.cesta + fogon_quedan_total(f.id) as hay, fogon_quedan_total(f.id) as quedan,
            (select min(p.precio_cents) from fogon_productos p where p.fogon_id = f.id and p.suelto and not p.off) as desde
       from fogones f join cities c on c.id = f.city_id cross join lateral (select coalesce(sum(a.unidades) filter (where a.status = 'converted'), 0)::int as van, coalesce(sum(a.unidades) filter (where a.status = 'held'), 0)::int as cesta, count(*) filter (where a.status = 'converted')::int as pedidos,
            coalesce(sum(a.subtotal_cents) filter (where a.status = 'converted'), 0)::int as ventas, count(*) filter (where o.status = 'confirmed')::int as falta from fogon_apartados a left join operations o on o.id = a.operation_id where a.fogon_id = f.id and a.vuelto_at is null and a.status in ('held', 'converted')) v where ${donde}`;
const DE_NEGOCIO = LISTA(`f.business_id = $1 order by (f.estado in ('borrador', 'programada')) desc, coalesce(f.cierra_at, f.created_at) desc, f.id desc limit 40`);
const iso = <T extends { abre: string | null; cierra: string | null }>(v: T): T => ({ ...v, abre: v.abre && new Date(v.abre).toISOString(), cierra: v.cierra && new Date(v.cierra).toISOString() });
export const ventasDeNegocio = async (negocio: string): Promise<VentaPanel[]> => (await qAcceso<VentaPanel>({ sistema: "fogon" }, DE_NEGOCIO, [negocio])).rows.map(iso);

/* Por qué no puede vender, dicho al negocio y con el sitio donde se arregla. Quien decide es puedeVender (lib/fogon.ts): esto solo lo explica, en el mismo orden; sin explicación, lo que él diga. */
export type Arreglo = { l: Bi; a: string; parte: string };
export async function faltaFogon(negocio: string, dicho: Bi): Promise<{ falta: Bi; arreglar: Arreglo | null }> {
  const f = (await db().query<{ activo: boolean; menu: boolean; ped: boolean; pausa: string | null; casa: boolean }>(
    `select negocio_recibe(b.id) as activo, 'menu' = any (b.modules_on) as menu, 'pedidos' = any (b.modules_on) as ped, coalesce(b.modules_off->'menu', b.modules_off->'pedidos')->>'reason' as pausa,
            b.works_from_home and b.id = any (cocinas_de_casa()) and not permiso_vigente(b.id, 'licencia_alimentos_casa') as casa from businesses b where b.id = $1`, [negocio])).rows[0];
  const di = (es: string, en: string, l?: Bi, a = "", parte = "cat") => ({ falta: { es, en }, arreglar: l ? { l, a, parte } : null });
  if (!f || !f.activo) return di("Tu página no está publicada. Publícala para prender un Fogón.", "Your page is not live. Publish it to start a Fogón.", { es: "Ver tu página", en: "See your page" }, "", "page");
  if (f.pausa) return di(`To’Latino pausó tus pedidos en línea. Motivo: ${f.pausa}`, `To’Latino paused your online orders. Reason: ${f.pausa}`);
  if (!f.menu) return di("Tu menú está apagado. Enciéndelo para prender un Fogón.", "Your menu is off. Turn it on to start a Fogón.", { es: "Encender el menú", en: "Turn on the menu" }, "/vendes");
  if (!f.ped) return di("Tus pedidos en línea están apagados. Enciéndelos para prender un Fogón.", "Your online orders are off. Turn them on to start a Fogón.", { es: "Encender pedidos", en: "Turn on orders" }, "/vendes");
  if (f.casa) return di("Falta tu licencia de alimentos caseros al día. Súbela para prender un Fogón.", "Your cottage food license is missing or expired. Upload it to start a Fogón.", { es: "Subir la licencia", en: "Upload the license" }, "/pagina/lic", "page");
  const T = await tarjetaDe(negocio), cobra = T.on ? true : (await db().query<{ cobra: boolean }>(`select cobra from negocio_cuenta_cobro($1)`, [negocio])).rows[0]?.cobra === true;
  if (!cobra) return di("Un Fogón se cobra con tarjeta y tu cuenta de cobro no está lista.", "A Fogón is paid by card and your payout account is not ready.", { es: "Ver mis cobros", en: "See my payouts" }, "/cobros", "pay");
  if (!T.on) return di("Un Fogón se cobra con tarjeta. Enciende «Tarjeta en la app» en Pedidos en línea.", "A Fogón is paid by card. Turn on “Card in the app” in Online orders.", { es: "Encenderla", en: "Turn it on" }, "/vendes/pedidos");
  const b = await base(db(), negocio), t = b && b.plan !== "pro" ? await topeFree(db(), b.id, b.mes) : null;
  if (t && t.usados >= t.cap) return di(`Llegaste a los ${t.cap} pedidos del plan gratis este mes. Con Pro no hay límite.`, `You reached the free plan’s ${t.cap} orders this month. Pro has no limit.`, { es: "Ver tu plan", en: "See your plan" }, "/cobros/plan", "pay");
  return { falta: dicho, arreglar: null };
}

export async function fogonPanel(negocio: string): Promise<FogonPanel | null> {
  const n = (await db().query<{ ciudad: boolean; pausado: string | null; envio: number }>(
    `select flag_en_ciudad('comida.fogon', b.city_id) as ciudad, b.modules_off->'fogon'->>'reason' as pausado, coalesce(d.fee_cents, 0)::int as envio from businesses b left join delivery_settings d on d.business_id = b.id where b.id = $1 and b.category_id = 'NEG-FOOD'`, [negocio])).rows[0];
  if (!n) return null;
  const ventas = await ventasDeNegocio(negocio);
  if (!n.ciudad && !ventas.length) return { ciudad: false, pausado: n.pausado, falta: null, ventas, comision: { fogon: 0, normal: 0 }, entrega: { puede: false, por: null, envio: 0 }, libres: null };
  const [pv, b, fog, ped] = [await puedeVender(db(), negocio), await base(db(), negocio), await comision(db(), "fog", 10000), await comision(db(), "ped", 10000)];
  const por = b ? await sinEntregaEncargo(db(), b, "dueno") : null;
  const t = b && b.plan !== "pro" ? await topeFree(db(), b.id, b.mes) : null;
  return { ciudad: n.ciudad, pausado: n.pausado, ...(pv.ok ? { falta: null } : await faltaFogon(negocio, pv.msg)), ventas, comision: { fogon: fog, normal: ped }, entrega: { puede: !!b && !por, por, envio: n.envio }, libres: t ? Math.max(0, t.cap - t.usados) : null };
}

/* ── Prender un Fogón ── Lo del menú que puede ir y, si es un borrador o se repite otro, lo guardado. */
export type PlatoFogon = { id: string; n: Bi; cents: number; foto: string | null; no: Bi | null /* por qué no puede ir */ };
export async function platosParaFogon(negocio: string): Promise<PlatoFogon[]> {
  return (await db().query<Omit<PlatoFogon, "no"> & { tax: boolean; alcohol: boolean; combo: boolean }>(
    `select i.id::text, i.name as n, i.price_cents as cents, ${FOTO_ITEM("i")} as foto, tasa_articulo_o_nula(i.id, b.city_id) is not null as tax, ${esAlcoholSql("i")} as alcohol, exists (select 1 from combo_slots s where s.item_id = i.id and s.removed_at is null) as combo
       from items i join businesses b on b.id = i.business_id left join item_sections s on s.id = i.section_id where i.business_id = $1 and i.module = 'menu' and i.removed_at is null and i.status <> 'hidden' order by s.sort nulls last, i.sort, i.id limit 400`, [negocio])).rows
    .map(({ tax, alcohol, combo, ...i }) => ({ ...i, no: alcohol ? { es: "Lleva alcohol", en: "Has alcohol" } : combo ? { es: "Es un combo: agrega sus platos", en: "It's a combo: add its items" } : !tax ? { es: "Le falta el impuesto", en: "Missing its tax" } : null }));
}
/* La venta guardada, con la forma de lo que se manda a guardar. */
export async function ventaGuardada(negocio: string, id: string): Promise<{ id: string; estado: string; v: VentaIn } | null> {
  if (!ID.test(id)) return null;
  const f = (await db().query<{ estado: string; titulo: Bi; nota: Bi; foto: string | null; abre: string; cierra: string; privada: boolean; reloj: number; tope: number | null; recoge: boolean; lleva: boolean; ah: boolean; am: boolean; aq: boolean }>(
    `select f.estado, f.titulo, f.nota, (select m.url from media m where m.id = f.foto_media and m.status = 'visible' and m.purged_at is null and not m.private) as foto, to_char(f.abre_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as abre, to_char(f.cierra_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as cierra,
            f.privada, f.reloj_min::int as reloj, f.tope_persona::int as tope, f.recoge, f.lleva, f.antes_hora as ah, f.antes_menu as am, f.antes_quedan as aq from fogones f join cities c on c.id = f.city_id where f.id = $1::bigint and f.business_id = $2`, [id, negocio])).rows[0];
  if (!f) return null;
  const [D, G, P] = await Promise.all([
    db().query<{ id: string; fecha: string; a: number; z: number; cada: number; cap: number | null; antes: number; prep: number }>(`select id::text, fecha::text, desde_min::int as a, hasta_min::int as z, cada_min::int as cada, cap_hora::int as cap, antes_min::int as antes, prep_min::int as prep from fogon_dias where fogon_id = $1::bigint order by fogon_dias.fecha`, [id]),
    db().query<{ id: string; nombre: Bi; hay: number }>(`select id::text, nombre, hay from fogon_grupos where fogon_id = $1::bigint order by fogon_grupos.id`, [id]),
    db().query<{ id: string; item: string | null; grupo: string | null; usa: number; precio: number; hay: number; piezas: number | null; sabores: string[]; suelto: boolean; dias: { fecha: string; hay: number }[] }>(
      `select p.id::text, i.id::text as item, p.grupo_id::text as grupo, p.grupo_usa::int as usa, p.precio_cents as precio, p.hay, p.piezas::int, p.sabores::text[] as sabores, p.suelto, coalesce((select jsonb_agg(jsonb_build_object('fecha', d.fecha::text, 'hay', pd.hay) order by d.fecha) from fogon_producto_dias pd join fogon_dias d on d.id = pd.dia_id where pd.producto_id = p.id), '[]'::jsonb) as dias
         from fogon_productos p left join items i on i.id = p.item_id and i.removed_at is null where p.fogon_id = $1::bigint order by p.sort, p.id`, [id]),
  ]);
  const hm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, item = new Map(P.rows.map((p) => [p.id, p.item])), par = (x: string | null) => { const [d = "", h = ""] = (x ?? "").split(" "); return { d, h }; };
  return { id, estado: f.estado, v: {
    titulo: f.titulo, nota: f.nota, foto: f.foto, abre: par(f.abre), cierra: par(f.cierra), privada: f.privada, antesHora: f.ah, antesMenu: f.am, antesQuedan: f.aq, relojMin: f.reloj, topePersona: f.tope, recoge: f.recoge, lleva: f.lleva,
    dias: D.rows.map((d) => ({ fecha: d.fecha, desde: hm(d.a), hasta: hm(d.z), cada: d.cada, capHora: d.cap, antesMin: d.antes, prepMin: d.prep })), grupos: G.rows.map((g) => ({ k: g.id, nombre: g.nombre, hay: g.hay })),
    // Un plato que ya no está en el menú no se repite.
    productos: P.rows.filter((p) => p.item && p.sabores.every((s) => item.get(s))).map((p) => ({ item: p.item!, precio: p.precio, hay: p.hay, grupo: p.grupo, usa: p.usa, piezas: p.piezas, sabores: p.sabores.map((s) => item.get(s)!), suelto: p.suelto, porDia: p.dias })),
  } };
}

/* ── Qué cocinar ── Por día: cuántas se pidieron de cada producto y cuántas van hechas, lo mismo por hora y lo que escribió cada quien. Una caja se cocina por sus sabores: se suman ahí. Lo cancelado no cuenta. */
const quien = `coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '')`;
const VIVO = `o.status in ('confirmed', 'done')`;
export type CocinarF = { venta: { id: string; titulo: Bi }; dias: { id: string; fecha: string; n: number }[]; dia: string; productos: { id: string; n: Bi; pedidas: number; hechas: number }[]; porHora: { hora: string; n: Bi; q: number }[]; notas: { id: string; n: Bi; q: number; nota: string; quien: string }[] };
const titulo = async (negocio: string, venta: string) => (ID.test(venta) ? (await db().query<{ id: string; titulo: Bi }>(`select id::text, titulo from fogones where id = $1::bigint and business_id = $2 and estado <> 'borrador'`, [venta, negocio])).rows[0] : undefined);
/* El día que se abre solo: el primero que no ha pasado, o el último. */
async function diasDe(negocio: string, venta: string, solo: "todos" | "recoge"): Promise<{ id: string; fecha: string; n: number; pasado: boolean }[]> {
  return (await qAcceso<{ id: string; fecha: string; n: number; pasado: boolean }>({ negocio }, solo === "recoge"
    ? `select d.id::text, d.fecha::text, count(o.id)::int as n, d.fecha < (now() at time zone zona_ciudad(d.city_id))::date as pasado from fogon_dias d left join fogon_horas h on h.dia_id = d.id left join fogon_apartados a on a.hora_id = h.id and a.status = 'converted' and a.vuelto_at is null left join operations o on o.id = a.operation_id and ${VIVO} where d.fogon_id = $1::bigint group by d.id order by d.fecha`
    : `select d.id::text, d.fecha::text, coalesce(sum(x.n), 0)::int as n, d.fecha < (now() at time zone zona_ciudad(d.city_id))::date as pasado from fogon_dias d left join lateral (select sum(c.cant) as n from fogon_horas h join fogon_apartados a on a.hora_id = h.id and a.status = 'converted' and a.vuelto_at is null join operations o on o.id = a.operation_id and ${VIVO} join fogon_apartado_cantidades c on c.apartado_id = a.id join fogon_productos p on p.id = c.producto_id and p.piezas is null where h.dia_id = d.id) x on true where d.fogon_id = $1::bigint group by d.id order by d.fecha`, [venta])).rows;
}
const elDia = (D: { id: string; pasado: boolean }[], dia: string | null) => D.find((d) => d.id === dia) ?? D.find((d) => !d.pasado) ?? D[D.length - 1];
export async function cocinarFogon(negocio: string, venta: string, dia: string | null): Promise<CocinarF | null> {
  const v = await titulo(negocio, venta);
  if (!v) return null;
  const D = await diasDe(negocio, venta, "todos"), d = elDia(D, dia);
  if (!d) return null;
  const Q = (await qAcceso<{ id: string; n: Bi; hora: string; q: number; hechas: number }>({ negocio },
    `select p.id::text, p.nombre as n, to_char(h.inicio at time zone zona_ciudad(h.city_id), 'HH24:MI') as hora, sum(c.cant)::int as q, coalesce(max(x.hechas), 0)::int as hechas
       from fogon_horas h join fogon_apartados a on a.hora_id = h.id and a.status = 'converted' and a.vuelto_at is null join operations o on o.id = a.operation_id and ${VIVO} join fogon_apartado_cantidades c on c.apartado_id = a.id join fogon_productos p on p.id = c.producto_id and p.piezas is null
       left join fogon_hechas x on x.producto_id = p.id and x.dia_id = h.dia_id where h.dia_id = $1::bigint group by p.id, h.id order by h.inicio, p.sort, p.id`, [d.id])).rows;
  const nota = soloLectura() ? "false" : VE_LA_NOTA("o");
  const N = (await qAcceso<{ id: string; n: Bi; q: number; nota: string; quien: string }>({ negocio },
    `select x.* from (select l.id::text, l.name as n, l.qty as q, l.instructions as nota, ${quien} as quien, h.inicio, l.id as o1 from fogon_horas h join fogon_apartados a on a.hora_id = h.id and a.status = 'converted' and a.vuelto_at is null join operations o on o.id = a.operation_id and o.status = 'confirmed' join users u on u.id = o.user_id
         join operation_lines l on l.operation_id = o.id where h.dia_id = $1::bigint and coalesce(l.instructions, '') <> '' and ${nota}
       union all select 'n' || o.id, null, 0, o.customer_note, ${quien}, h.inicio, o.id from fogon_horas h join fogon_apartados a on a.hora_id = h.id and a.status = 'converted' and a.vuelto_at is null join operations o on o.id = a.operation_id and o.status = 'confirmed' join users u on u.id = o.user_id
         where h.dia_id = $1::bigint and coalesce(o.customer_note, '') <> '' and ${nota}) x order by x.inicio, x.o1 limit 200`, [d.id])).rows;
  const P = new Map<string, CocinarF["productos"][number]>();
  for (const x of Q) { const p = P.get(x.id) ?? P.set(x.id, { id: x.id, n: x.n, pedidas: 0, hechas: x.hechas }).get(x.id)!; p.pedidas += x.q; }
  return { venta: v, dias: D.map(({ id, fecha, n }) => ({ id, fecha, n })), dia: d.id, productos: [...P.values()].map((p) => ({ ...p, hechas: Math.min(p.hechas, p.pedidas) })), porHora: Q.map((x) => ({ hora: x.hora, n: x.n, q: x.q })), notas: N.map((x) => ({ id: x.id, n: x.n ?? { es: "", en: "" }, q: x.q, nota: x.nota, quien: x.quien })) };
}
/* Suma o corrige las hechas de un producto en un día. Suma sobre lo que haya: dos personas marcando a la vez no se pisan. Nunca menos de cero ni más de lo pedido. */
export async function sumarHechas(negocio: string, producto: string, dia: string, mas: number): Promise<{ ok: true; hechas: number } | NoFogon> {
  if (!ID.test(String(producto)) || !ID.test(String(dia)) || !Number.isInteger(mas) || !mas || Math.abs(mas) > 1000) return no("Revisa la cantidad.", "Check the quantity.");
  return txAcceso({ negocio }, async (c): Promise<{ ok: true; hechas: number } | NoFogon> => {
    const p = (await c.query<{ city: string; q: number }>(`select p.city_id as city, coalesce((select sum(k.cant) from fogon_horas h join fogon_apartados a on a.hora_id = h.id and a.status = 'converted' and a.vuelto_at is null join operations o on o.id = a.operation_id and ${VIVO} join fogon_apartado_cantidades k on k.apartado_id = a.id and k.producto_id = p.id where h.dia_id = d.id), 0)::int as q
         from fogon_productos p join fogones f on f.id = p.fogon_id join fogon_dias d on d.fogon_id = f.id and d.id = $2::bigint where p.id = $1::bigint and f.business_id = $3 and f.estado <> 'borrador'`, [producto, dia, negocio])).rows[0];
    if (!p) return no("Ese producto no es de esta venta.", "That item is not in this sale.");
    const r = (await c.query<{ h: number }>(`insert into fogon_hechas as x (producto_id, dia_id, city_id, hechas) values ($1::bigint, $2::bigint, $3, greatest(0, least($5::int, $4::int))) on conflict (producto_id, dia_id) do update set hechas = greatest(0, least($5::int, least(x.hechas, $5::int) + $4::int)), updated_at = now() returning hechas as h`, [producto, dia, p.city, mas, p.q])).rows[0]!;
    return { ok: true, hechas: r.h };
  });
}

/* ── Quién recoge ── Por hora: quién, qué lleva, lo pagado y si ya se entregó. Lo que va con el repartidor se cuenta aparte. */
export type RecogeF = { venta: { id: string; titulo: Bi }; dias: { id: string; fecha: string; n: number }[]; dia: string; pasado: boolean /* su día ya pasó: se dice qué pasó, sin código */; horas: { hora: string; pedidos: { numero: string; quien: string; total: number; unidades: number; estado: "por_entregar" | "entregado" | "no_recogido"; puedeId: boolean /* ya es su hora: vale su identificación */; quedan: number /* intentos del código */; lineas: { q: number; n: Bi }[] }[] }[]; recogen: number; unidades: number; reparto: { pedidos: number; unidades: number } };
export async function recogeFogon(negocio: string, venta: string, dia: string | null): Promise<RecogeF | null> {
  const v = await titulo(negocio, venta);
  if (!v) return null;
  const D = await diasDe(negocio, venta, "recoge"), d = elDia(D, dia);
  if (!d) return null;
  const max = await valor("entrega_codigo_intentos");
  const R = (await qAcceso<{ numero: string; quien: string; total: number; unidades: number; hora: string; modo: string; st: string; det: string | null; ya: boolean; n: number; lineas: { q: number; n: Bi }[] }>({ negocio },
    `select o.number as numero, ${quien} as quien, o.total_cents as total, a.unidades::int as unidades, to_char(h.inicio at time zone zona_ciudad(h.city_id), 'HH24:MI') as hora, a.modo, o.status as st, o.status_detail as det, o.scheduled_at <= now() as ya, coalesce((select k.intentos from delivery_codes k where k.operation_id = o.id), 0)::int as n,
            (select jsonb_agg(jsonb_build_object('q', l.qty, 'n', l.name) order by l.id) from operation_lines l where l.operation_id = o.id and l.sub_of is null) as lineas
       from fogon_horas h join fogon_apartados a on a.hora_id = h.id and a.status = 'converted' and a.vuelto_at is null join operations o on o.id = a.operation_id and ${VIVO} join users u on u.id = o.user_id where h.dia_id = $1::bigint and not ${YA_ERA_DE_OTRO("o.id", "$2")} order by h.inicio, o.id limit 600`, [d.id, negocio])).rows;
  const H = new Map<string, RecogeF["horas"][number]>(), A = R.filter((x) => x.modo === "pickup"), B = R.filter((x) => x.modo !== "pickup"), suma = (L: typeof R) => L.reduce((n, x) => n + x.unidades, 0);
  for (const x of A) (H.get(x.hora) ?? H.set(x.hora, { hora: x.hora, pedidos: [] }).get(x.hora)!).pedidos.push({ numero: x.numero, quien: x.quien, total: x.total, unidades: x.unidades, estado: x.st === "confirmed" ? "por_entregar" : x.det === "no_recogido" ? "no_recogido" : "entregado", puedeId: x.ya, quedan: Math.max(0, max - x.n), lineas: x.lineas ?? [] });
  return { venta: v, dias: D.map(({ id, fecha, n }) => ({ id, fecha, n })), dia: d.id, pasado: d.pasado, horas: [...H.values()], recogen: A.length, unidades: suma(A), reparto: { pedidos: B.length, unidades: suma(B) } };
}

/* ── Cancelar la venta ── Lo que se ve antes: cuántos pedidos hay dentro y cuánto vuelve, completo, a quienes pidieron. */
/* Lo de un día que ya pasó y nadie marcó no se devuelve solo (cancelarVenta lo exige): primero se dice qué pasó con cada uno. «tarde»: de hoy, con su hora ya pasada y sin marcar. */
export type SinMarcarF = { numero: string; quien: string; total: number; fecha: string; hora: string; entrega: boolean /* a domicilio: se marca en Hoy, como siempre */; lineas: { q: number; n: Bi }[] };
export type CancelarF = { venta: { id: string; titulo: Bi }; pedidos: number; devuelve: number; dias: { fecha: string; pedidos: number; devuelve: number }[]; tarde: number; porMarcar: SinMarcarF[] };
/* Con una disputa viva del banco nadie lo cierra ni lo devuelve desde aquí. */
export const EN_DISPUTA_SQL = `exists (select 1 from payments tp join disputes td on td.payment_id = tp.id where tp.operation_id = o.id and td.status in ${DISPUTA_VIVA})`;
const QUEDA_SQL = `coalesce((select cobro_queda(p.id) from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded', 'refunded') order by p.id desc limit 1), o.total_cents, 0)`;
export async function cancelarDatos(negocio: string, venta: string): Promise<CancelarF | null> {
  if (!ID.test(venta)) return null;
  const f = (await db().query<{ id: string; titulo: Bi }>(`select id::text, titulo from fogones where id = $1::bigint and business_id = $2 and estado in ('programada', 'cerrada')`, [venta, negocio])).rows[0];
  if (!f) return null;
  const P = (await txAcceso({ negocio }, (c) => c.query<SinMarcarF & { pasado: boolean; tarde: boolean; disputa: boolean }>(`select o.number as numero, ${quien} as quien, ${QUEDA_SQL}::int as total, e.fecha::text as fecha, to_char(o.scheduled_at at time zone zona_ciudad(o.city_id), 'HH24:MI') as hora, o.mode = 'delivery' as entrega, ${FOGON_PASADO_SQL} as pasado,
            coalesce(o.mode, 'pickup') <> 'delivery' and o.scheduled_at <= now() as tarde, ${EN_DISPUTA_SQL} as disputa, (select jsonb_agg(jsonb_build_object('q', l.qty, 'n', l.name) order by l.id) from operation_lines l where l.operation_id = o.id and l.sub_of is null) as lineas
       from fogon_apartados a join operations o on o.id = a.operation_id join operation_encargos e on e.operation_id = o.id join users u on u.id = o.user_id
      where a.fogon_id = $1::bigint and a.status = 'converted' and a.vuelto_at is null and o.status = 'confirmed' and o.stage in ('accepted', 'preparing', 'ready') order by o.scheduled_at, o.id`, [venta]))).rows;
  const vuelve = P.filter((x) => !x.pasado), D = new Map<string, CancelarF["dias"][number]>();
  for (const x of vuelve) { const d = D.get(x.fecha) ?? D.set(x.fecha, { fecha: x.fecha, pedidos: 0, devuelve: 0 }).get(x.fecha)!; d.pedidos++; d.devuelve += x.total; }
  return { venta: f, pedidos: vuelve.length, devuelve: vuelve.reduce((n, x) => n + x.total, 0), dias: [...D.values()], tarde: vuelve.filter((x) => x.tarde).length,
    porMarcar: P.filter((x) => x.pasado && !x.disputa).map((x) => ({ numero: x.numero, quien: x.quien, total: x.total, fecha: x.fecha, hora: x.hora, entrega: x.entrega, lineas: x.lineas ?? [] })) };
}
/* ── Cambiar una venta prendida ── Cuánto hay de cada cosa, lo que ya está pedido o en un carrito (de ahí no baja) y cuántos esperan. */
export type CambiarF = { venta: { id: string; titulo: Bi; tz: string; cierra: string }; estado: "programada" | "abierta" | "cerrada"; reabre: boolean /* la cerró a mano y todavía no llega su cierre */; pedidos: number;
  productos: { id: string; n: Bi; foto: string | null; precio: number; hay: number; vendido: number; apartado: number; off: boolean; menu: boolean /* sigue en su menú */; suelto: boolean; grupo: Bi | null; esperan: number }[]; grupos: { id: string; n: Bi; hay: number; vendido: number; apartado: number }[] };
export async function cambiarDatos(negocio: string, venta: string): Promise<CambiarF | null> {
  if (!ID.test(venta)) return null;
  const f = (await qAcceso<{ venta: CambiarF["venta"]; estado: CambiarF["estado"]; reabre: boolean; pedidos: number; grupos: CambiarF["grupos"] | null }>({ negocio },
    `select jsonb_build_object('id', f.id::text, 'titulo', f.titulo, 'tz', c.timezone, 'cierra', f.cierra_at) as venta, case when f.estado = 'cerrada' or now() >= f.cierra_at then 'cerrada' when now() >= f.abre_at then 'abierta' else 'programada' end as estado, f.estado = 'cerrada' and now() < f.cierra_at as reabre,
            (select count(*)::int from fogon_apartados a where a.fogon_id = f.id and a.status = 'converted' and a.vuelto_at is null) as pedidos,
            (select jsonb_agg(jsonb_build_object('id', g.id::text, 'n', g.nombre, 'hay', g.hay, 'vendido', g.vendido, 'apartado', g.apartado) order by g.id) from fogon_grupos g where g.fogon_id = f.id) as grupos
       from fogones f join cities c on c.id = f.city_id where f.id = $1::bigint and f.business_id = $2 and f.estado in ('programada', 'cerrada')`, [venta, negocio])).rows[0];
  if (!f) return null;
  const P = (await db().query<Omit<CambiarF["productos"][number], "menu"> & { item: string | null; vive: boolean }>(
    `select p.id::text, p.nombre as n, ${FOTO_ITEM("i")} as foto, p.precio_cents as precio, p.hay, p.vendido, p.apartado, p.off, p.item_id::text as item, i.id is not null as vive, p.suelto, g.nombre as grupo,
            (select count(*)::int from fogon_espera e where e.producto_id = p.id and e.status = 'waiting') as esperan
       from fogon_productos p left join fogon_grupos g on g.id = p.grupo_id left join items i on i.id = p.item_id and i.removed_at is null and ${CONTROL_OK("i")} where p.fogon_id = $1::bigint order by p.sort, p.id`, [venta])).rows;
  return { ...f, grupos: f.grupos ?? [], productos: P.map(({ item, vive, ...p }) => ({ ...p, menu: !item || vive })) };
}
/* ── Pedido a mano ── Lo que se puede vender, las horas (también las llenas) y los enlaces que siguen sin pagarse. */
export type ManoF = { venta: { id: string; titulo: Bi; tz: string }; modo: "pickup" | "delivery"; productos: Pick<ProductoF, "id" | "nombre" | "foto" | "precio" | "opciones" | "piezas" | "sabores" | "suelto" | "quedan">[]; horas: HoraF[]; enlaces: Awaited<ReturnType<typeof enlacesDeVenta>> };
export async function manoDatos(negocio: string, venta: string): Promise<ManoF | null> {
  const v = ID.test(venta) ? await ventaDe(db(), { id: venta }) : null;
  if (!v || v.biz !== negocio || (v.estado !== "abierta" && v.estado !== "programada" && v.estado !== "cerrada")) return null;
  const [P, H, L] = await Promise.all([productosDe(db(), v.id), horasDe(db(), v.id), enlacesDeVenta(negocio, v.id)]);
  return { venta: { id: v.id, titulo: v.titulo, tz: v.tz }, modo: v.recoge ? "pickup" : "delivery", productos: P.filter((p) => !p.off).map(({ id, nombre, foto, precio, opciones, piezas, sabores, suelto, quedan }) => ({ id, nombre, foto, precio, opciones, piezas, sabores, suelto, quedan })), horas: H.filter((h) => h.puede), enlaces: L.filter((x) => x.estado === "por_pagar") };
}
/* El de un pedido, para su detalle en Hoy: a dónde ir a entregarlo con su código, o si su día ya pasó. */
export const fogonDelPedido = async (negocio: string, op: string): Promise<{ venta: string; dia: string; pasado: boolean; total: number } | null> => (await txAcceso({ negocio }, (c) => c.query<{ venta: string; dia: string; pasado: boolean; total: number }>(
  `select a.fogon_id::text as venta, h.dia_id::text as dia, ${FOGON_SIN_MARCAR_SQL} as pasado, ${QUEDA_SQL}::int as total from fogon_apartados a join operations o on o.id = a.operation_id join fogon_horas h on h.id = a.hora_id where o.id = $1::bigint and o.business_id = $2 and o.status = 'confirmed'`, [op, negocio]))).rows[0] ?? null;
