import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { esAlcoholSql } from "./alcohol-comun";
import { Fallos } from "./barrido-uno";
import { valores } from "./config";
import { db, tx } from "./db";
import { fotosDeCatalogoOk, fotosPorAviso } from "./fotos-catalogo";
import { puedeVender, ventaDe, type NoFogon, type OpcionF } from "./fogon";
import { EN_DISPUTA_SQL } from "./fogon-panel-lee";
import { notaLinea } from "./nota-linea";
import { sinEntregaEncargo } from "./pedir";
import { cancelarAceptadoNegocio, cancelarDeVentaEquipo } from "./pedido-cancelar";
import { leerMotivoCxNeg } from "./pedido-cancelar-comun";
import { FOGON_PASADO_SQL, VUELVE_AL_CANCELAR_SQL } from "./pedido-tarde-comun";

/* F-2 (plan docs/diseno/plan/fogon-f2.md) · El Fogón, del lado del negocio: armar la venta, publicarla, cambiarla con pedidos dentro, cerrarla y cancelarla. Quien llama ya exigió su parte del
   panel («Hoy y pedidos»; cancelar con pedidos cobrados pide también «Cobros»). Comparado con Hotplate (borrador, publicar, cambiar cantidades en vivo) y Eventbrite (cancelar devuelve a todos).
   - En borrador se cambia todo. Publicada, solo lo que no le mueve nada a quien ya pidió: el texto, la foto, el cierre, los topes y las cantidades, nunca por debajo de lo apartado y vendido.
   - Los productos salen del menú: su nombre, su tasa y sus opciones se copian el día que se guardan. Sin tasa, con alcohol o un combo, no entran.
   - Cancelar marca primero la venta y después cancela pedido por pedido, por el camino de siempre (una llave por pedido). Si se corta, el barrido sigue donde iba. */
type Bi = { es: string; en: string };
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });
const HM = /^([01]\d|2[0-3]):[0-5]\d$/, YMD = /^\d{4}-\d{2}-\d{2}$/, ID = /^\d{1,18}$/;
export type VentaIn = {
  titulo: Bi; nota?: Bi; foto?: string | null; abre: { d: string; h: string }; cierra: { d: string; h: string }; privada?: boolean; antesHora?: boolean; antesMenu?: boolean; antesQuedan?: boolean; relojMin?: number; topePersona?: number | null; recoge?: boolean; lleva?: boolean;
  dias: { fecha: string; desde: string; hasta: string; cada?: number; capHora?: number | null; antesMin?: number; prepMin?: number }[];
  grupos?: { k: string; nombre: Bi; hay: number }[];
  productos: { item: string; precio?: number; hay: number; grupo?: string | null; usa?: number; piezas?: number | null; sabores?: string[]; suelto?: boolean; porDia?: { fecha: string; hay: number }[] }[];
};
const T = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, n);
const bi = (x: Bi | undefined, n: number): Bi => { const es = T(x?.es, n); return { es, en: T(x?.en, n) || es }; };
const ent = (v: unknown, a: number, z: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= a && v <= z;
const minDe = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const rastro = (c: PoolClient, x: { por: string; accion: string; venta: string; ciudad: string; antes?: unknown; despues?: unknown }) => c.query(
  `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'fogon', $3, $4, $5::jsonb, $6::jsonb)`, [x.por, x.accion, x.venta, x.ciudad, JSON.stringify(x.antes ?? null), JSON.stringify(x.despues ?? null)]);
const FALLAS: Record<string, Bi> = {
  fogon_lejos: { es: "Los días de entrega van hasta 60 días adelante.", en: "Delivery days go up to 60 days ahead." }, fogon_cancelada: { es: "Esta venta está cancelada.", en: "This sale is cancelled." },
  fogon_con_pedidos: { es: "Con pedidos dentro, el día no se mueve.", en: "With orders inside, the day cannot move." }, fogon_forma: { es: "Ese cambio no se puede hacer en esta venta.", en: "That change cannot be made to this sale." },
};
const dicho = (e: unknown): NoFogon => {
  const x = (e ?? {}) as { hint?: string; constraint?: string }, m = FALLAS[x.hint ?? ""];
  if (m) return { ok: false, msg: m };
  if (/_cupo$/.test(x.constraint ?? "")) return no("No se puede poner menos de lo que ya está pedido o en un carrito.", "It can't go below what is already ordered or in a cart.");
  throw e;
};
/* La venta de ese negocio, tomada. */
async function tomar(c: PoolClient, negocio: string, id: string): Promise<{ id: string; estado: string; city: string; tz: string } | null> {
  if (!ID.test(id)) return null;
  return (await c.query<{ id: string; estado: string; city: string; tz: string }>(`select f.id::text, f.estado, f.city_id as city, ci.timezone as tz from fogones f join cities ci on ci.id = f.city_id where f.id = $1::bigint and f.business_id = $2 for update of f`, [id, negocio])).rows[0] ?? null;
}
const NO_ESTA = no("Esa venta no existe.", "That sale does not exist.");

/* ── Guardar el borrador (entero, cada vez) ── */
export async function guardarBorrador(negocio: string, por: string, id: string | null, x: VentaIn): Promise<{ ok: true; id: string } | NoFogon> {
  const titulo = bi(x?.titulo, 80), nota = bi(x?.nota, 500);
  if (titulo.es.length < 2) return no("Ponle un nombre a la venta.", "Give the sale a name.");
  // El nombre viaja en los avisos: sin teléfonos, correos ni enlaces (tampoco en la nota).
  if ([titulo.es, titulo.en, nota.es, nota.en].some((t) => t && !notaLinea(t, 500).ok)) return no("En el nombre y la nota no van teléfonos, correos ni enlaces.", "No phone numbers, emails or links in the name or the note.");
  for (const p of [x.abre, x.cierra]) if (!YMD.test(String(p?.d)) || !HM.test(String(p?.h))) return no("Di qué día y a qué hora abre y cierra.", "Say which day and time it opens and closes.");
  if (x.recoge === false && !x.lleva) return no("Elige cómo lo reciben: pasan por él o se lo llevas.", "Choose how they get it: pickup or delivery.");
  if (x.topePersona != null && !ent(x.topePersona, 1, 500)) return no("El tope por persona va de 1 a 500, o sin tope.", "The limit per person goes from 1 to 500, or no limit.");
  if (!Array.isArray(x.dias) || !x.dias.length || x.dias.length > 14 || new Set(x.dias.map((d) => d?.fecha)).size !== x.dias.length) return no("Agrega de 1 a 14 días de entrega, sin repetir.", "Add 1 to 14 delivery days, without repeating.");
  for (const d of x.dias) if (!YMD.test(String(d.fecha)) || !HM.test(String(d.desde)) || !HM.test(String(d.hasta)) || ![15, 30, 60].includes(d.cada ?? 30) || (d.capHora != null && !ent(d.capHora, 1, 500)) || !ent(d.antesMin ?? 0, 0, 10080) || !ent(d.prepMin ?? 120, 0, 1440)) return no("Revisa las horas de cada día.", "Check the times of each day.");
  if (!Array.isArray(x.productos) || !x.productos.length || x.productos.length > 40 || new Set(x.productos.map((p) => p?.item)).size !== x.productos.length) return no("Elige de 1 a 40 productos de tu menú, sin repetir.", "Choose 1 to 40 items from your menu, without repeating.");
  const grupos = x.grupos ?? [];
  if (!Array.isArray(grupos) || grupos.length > 10 || new Set(grupos.map((g) => g?.k)).size !== grupos.length || grupos.some((g) => !T(g.nombre?.es, 60) || !ent(g.hay, 0, 100000))) return no("Revisa las cantidades compartidas.", "Check the shared quantities.");
  const items = new Set(x.productos.map((p) => String(p.item)));
  for (const p of x.productos) if (!ID.test(String(p.item)) || !ent(p.hay, 0, 100000) || (p.precio != null && !ent(p.precio, 0, 1000000)) || !ent(p.usa ?? 1, 1, 100) || (p.grupo != null && !grupos.some((g) => g.k === p.grupo))
    || (p.piezas != null && (!ent(p.piezas, 2, 100) || !p.sabores?.length || p.sabores.length > 30 || p.sabores.some((s) => !items.has(s) || s === p.item))) || (p.piezas == null && !!p.sabores?.length)) return no("Revisa las cantidades y los sabores.", "Check the quantities and flavors.");
  return tx(async (c): Promise<{ ok: true; id: string } | NoFogon> => {
    const n = (await c.query<{ city: string; tz: string }>(`select b.city_id as city, ci.timezone as tz from businesses b join cities ci on ci.id = b.city_id where b.id = $1 and flag_en_ciudad('comida.fogon', b.city_id)`, [negocio])).rows[0];
    if (!n) return no("Todavía no está disponible en tu ciudad.", "It is not available in your city yet.");
    const f = id ? await tomar(c, negocio, id) : null;
    if (id && !f) return NO_ESTA;
    if (f && f.estado !== "borrador") return no("Esta venta ya está publicada: cambia solo lo que muestra su pantalla.", "This sale is already published: change only what its screen shows.");
    const I = new Map((await c.query<{ id: string; name: Bi; descr: Bi | null; cents: number; tax: number | null; alcohol: boolean; combo: boolean; grp: string[] }>(
      `select i.id::text, i.name, i.descr, i.price_cents as cents, tasa_articulo_o_nula(i.id, b.city_id)::float as tax, ${esAlcoholSql("i")} as alcohol,
              exists (select 1 from combo_slots s where s.item_id = i.id and s.removed_at is null) as combo, array(select g::text from unnest(i.group_ids) g) as grp from items i join businesses b on b.id = i.business_id
        where i.business_id = $1 and i.id = any($2::bigint[]) and i.module = 'menu' and i.removed_at is null`, [negocio, [...items]])).rows.map((r) => [r.id, r]));
    for (const p of x.productos) {
      const i = I.get(p.item);
      if (!i) return no("Uno de los productos ya no está en tu menú.", "One of the items is no longer on your menu.");
      if (i.alcohol) return no(`«${i.name.es}» lleva alcohol: no va en una venta con fecha.`, `“${i.name.en || i.name.es}” has alcohol: it can't be in a dated sale.`);
      if (i.combo) return no(`«${i.name.es}» es un combo: agrega sus platos por separado.`, `“${i.name.en || i.name.es}” is a combo: add its items separately.`);
      if (i.tax == null) return no(`Falta el impuesto de «${i.name.es}». Ponlo en tu menú y vuelve.`, `“${i.name.en || i.name.es}” is missing its tax. Set it on your menu and come back.`);
    }
    const foto = T(x.foto, 500) || null, suya = async (url: string) => (await c.query<{ id: string }>(`select id::text from media where url = $1 and not private and status = 'visible' and purged_at is null`, [url])).rows[0]?.id ?? null;
    const yaEsta = !!foto && !!f && !!(await c.query(`select 1 from fogones v join media m on m.id = v.foto_media where v.id = $1::bigint and m.url = $2`, [f.id, foto])).rowCount;
    if (foto && !yaEsta) {
      const der = await fotosPorAviso(c, { negocio, userId: por, itemId: null, fotos: [foto] });
      if (der) return no(der.es, der.en);
    }
    const media = foto && (yaEsta || (await fotosDeCatalogoOk(c, { negocio, userId: por, itemId: null, fotos: [foto] }))) ? await suya(foto) : null;
    if (foto && !media) return no("Esa foto no se puede usar. Súbela otra vez.", "That photo can't be used. Upload it again.");
    const G = (await c.query<{ id: string; name: Bi; required: boolean; max: number; options: { es: string; en: string; cents: number; on: boolean; sub?: unknown }[] }>(`select id::text, name, required, max_pick::int as max, options from option_groups where business_id = $1 and removed_at is null and id = any($2::bigint[])`, [negocio, [...new Set([...I.values()].flatMap((i) => i.grp))]])).rows;
    const V = [JSON.stringify(titulo), JSON.stringify(nota), media, `${x.abre.d} ${x.abre.h}`, `${x.cierra.d} ${x.cierra.h}`, n.tz, !!x.privada, x.antesHora !== false, x.antesMenu !== false, x.antesQuedan !== false, [3, 5, 10, 20, 30, 60].includes(x.relojMin ?? 5) ? x.relojMin ?? 5 : 5, x.topePersona ?? null, x.recoge !== false, !!x.lleva];
    try {
      const vid = f ? f.id : (await c.query<{ id: string }>(`insert into fogones (business_id, city_id, titulo, created_by) values ($1, $2, $3::jsonb, $4::uuid) returning id::text`, [negocio, n.city, V[0], por])).rows[0]!.id;
      await c.query(`update fogones set titulo = $2::jsonb, nota = $3::jsonb, foto_media = $4::uuid, abre_at = $5::timestamp at time zone $7, cierra_at = $6::timestamp at time zone $7, privada = $8, antes_hora = $9, antes_menu = $10, antes_quedan = $11, reloj_min = $12, tope_persona = $13, recoge = $14, lleva = $15 where id = $1::bigint`, [vid, ...V]);
      await c.query(`delete from fogon_producto_dias where producto_id in (select p.id from fogon_productos p where p.fogon_id = $1::bigint)`, [vid]);
      await c.query(`delete from fogon_productos where fogon_id = $1::bigint`, [vid]); await c.query(`delete from fogon_grupos where fogon_id = $1::bigint`, [vid]);
      await c.query(`delete from fogon_horas where fogon_id = $1::bigint`, [vid]); await c.query(`delete from fogon_dias where fogon_id = $1::bigint`, [vid]);
      const D = new Map<string, string>(), GG = new Map<string, string>(), P = new Map<string, string>();
      for (const d of [...x.dias].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
        const a = minDe(d.desde), z = minDe(d.hasta) <= a ? minDe(d.hasta) + 1440 : minDe(d.hasta);
        const di = (await c.query<{ id: string }>(`insert into fogon_dias (fogon_id, city_id, fecha, desde_min, hasta_min, cada_min, cap_hora, antes_min, prep_min) values ($1::bigint, $2, $3::date, $4, $5, $6, $7, $8, $9) returning id::text`, [vid, n.city, d.fecha, a, z, d.cada ?? 30, d.capHora ?? null, d.antesMin ?? 0, d.prepMin ?? 120])).rows[0]!.id;
        await c.query(`select fogon_poner_horas($1::bigint)`, [di]); D.set(d.fecha, di);
      }
      for (const g of grupos) GG.set(g.k, (await c.query<{ id: string }>(`insert into fogon_grupos (fogon_id, city_id, nombre, hay) values ($1::bigint, $2, $3::jsonb, $4) returning id::text`, [vid, n.city, JSON.stringify(bi(g.nombre, 60)), g.hay])).rows[0]!.id);
      // Primero lo suelto y después las cajas: una caja nombra a sus sabores.
      for (const [k, p] of [...x.productos.entries()].sort((a, b) => Number(a[1].piezas != null) - Number(b[1].piezas != null))) {
        const i = I.get(p.item)!, ops: OpcionF[] = i.grp.flatMap((g) => { const o = G.find((y) => y.id === g), L = o?.options.filter((z) => z.on) ?? []; return o && L.length ? [{ id: o.id, name: o.name, req: o.required, max: o.max, o: L.map((z) => ({ es: z.es, en: z.en, cents: z.cents })) }] : []; });
        if (p.piezas != null && p.sabores!.some((s) => !P.has(s))) return deshacer(no("Una caja no puede llevar otra caja.", "A box can't include another box."));
        const pid = (await c.query<{ id: string }>(
          `insert into fogon_productos (fogon_id, city_id, item_id, grupo_id, grupo_usa, nombre, descr, precio_cents, opciones, tax_pct, piezas, sabores, suelto, hay, sort) values ($1::bigint, $2, $3::bigint, $4::bigint, $5, $6::jsonb, $7::jsonb, $8, $9::jsonb, $10, $11, $12::bigint[], $13, $14, $15) returning id::text`,
          [vid, n.city, i.id, p.grupo ? GG.get(p.grupo) : null, p.usa ?? 1, JSON.stringify(bi(i.name, 80)), JSON.stringify(bi(i.descr ?? undefined, 500)), p.precio ?? i.cents, JSON.stringify(ops), i.tax, p.piezas ?? null, (p.sabores ?? []).map((s) => P.get(s)), p.piezas != null || p.suelto !== false, p.hay, k])).rows[0]!.id;
        P.set(p.item, pid);
        for (const y of p.porDia ?? []) { if (!D.has(y.fecha) || !ent(y.hay, 0, 100000)) return deshacer(no("Revisa las cantidades por día.", "Check the quantities per day.")); await c.query(`insert into fogon_producto_dias (producto_id, dia_id, city_id, hay) values ($1::bigint, $2::bigint, $3, $4)`, [pid, D.get(y.fecha), n.city, y.hay]); }
      }
      await rastro(c, { por, accion: f ? "fogon.guardar" : "fogon.crear", venta: vid, ciudad: n.city, despues: { titulo, abre: V[3], cierra: V[4], dias: x.dias.length, productos: x.productos.length } });
      return { ok: true, id: vid };
    } catch (e) { if (e instanceof Deshacer) throw e; return deshacer(dicho(e)); }
  }).catch(salir);
}
/* Un «no» a mitad de una transacción la deshace entera: se lanza y se atrapa fuera. */
class Deshacer extends Error { constructor(readonly r: NoFogon) { super(r.msg.es); } }
const deshacer = (r: NoFogon): never => { throw new Deshacer(r); };
const salir = (e: unknown): NoFogon => { if (e instanceof Deshacer) return e.r; throw e; };

/* ── Publicar, cerrar y volver a abrir ── */
export async function publicarVenta(negocio: string, por: string, id: string): Promise<{ ok: true; enlace: string } | NoFogon> {
  if (!ID.test(id)) return NO_ESTA;
  // Lo que van a leer los clientes pasa por la misma revisión de textos que los avisos.
  const e = (await db().query<{ t: string; ciudad: string }>(`select concat_ws(' ', titulo->>'es', titulo->>'en', nota->>'es', nota->>'en') as t, city_id as ciudad from fogones where id = $1::bigint and business_id = $2 and estado = 'borrador'`, [id, negocio])).rows[0];
  if (e) { const r = await (await import("./moderacion")).revisarTextoSuelto(db(), { texto: e.t, autor: por, ciudad: e.ciudad, donde: `Venta con fecha (${id})` }); if (!r.ok) return { ok: false, msg: r.msg }; }
  return tx(async (c): Promise<{ ok: true; enlace: string } | NoFogon> => {
    const f = await tomar(c, negocio, id);
    if (!f) return NO_ESTA;
    if (f.estado === "cancelada") return no("Esta venta está cancelada.", "This sale is cancelled.");
    if (f.estado === "programada") return { ok: true, enlace: (await ventaDe(c, { id }))!.enlace };
    const pv = await puedeVender(c, negocio);
    if (!pv.ok) return no("Para publicar necesitas los pedidos encendidos, tu cuenta de cobro lista y tus permisos al día.", "To publish you need orders on, your payout account ready and your permits up to date.");
    const z = (await c.query<{ fechas: boolean; viejos: boolean; horas: number; venta: number; lleva: boolean }>(
      `select f.abre_at < f.cierra_at and f.cierra_at > now() as fechas, exists (select 1 from fogon_dias d where d.fogon_id = f.id and d.fecha < (now() at time zone $2)::date) as viejos,
              (select count(*)::int from fogon_horas h where h.fogon_id = f.id and not h.off and fogon_limite(h.id) > greatest(now(), f.abre_at)) as horas,
              (select count(*)::int from fogon_productos p where p.fogon_id = f.id and not p.off and p.suelto and p.hay > 0) as venta,
              f.lleva
         from fogones f where f.id = $1::bigint`, [id, f.tz])).rows[0]!;
    if (!z.fechas) return no("El cierre tiene que ser después de abrir, y todavía por llegar.", "It must close after it opens, and still be ahead.");
    if (z.viejos || !z.horas) return no("Cambia los días de entrega: así nadie alcanza a pedir.", "Change the delivery days: as they are, nobody has time to order.");
    if (!z.venta) return no("Pon cuántos hay de al menos un producto.", "Set how many there are of at least one item.");
    const sin = z.lleva ? await sinEntregaEncargo(c, pv.b, "otroDia") : null;
    if (sin) return { ok: false, msg: sin };
    try { await c.query(`update fogones set estado = 'programada', publicada_at = coalesce(publicada_at, now()), cerrada_at = null where id = $1::bigint`, [id]); } catch (e) { return deshacer(dicho(e)); }
    await rastro(c, { por, accion: f.estado === "cerrada" ? "fogon.reabrir" : "fogon.publicar", venta: id, ciudad: f.city, antes: f.estado });
    return { ok: true, enlace: (await ventaDe(c, { id }))!.enlace };
  }).catch(salir);
}
/* Cerrar deja de recibir; los pedidos y los carritos que ya se están pagando siguen. */
export async function cerrarVenta(negocio: string, por: string, id: string): Promise<{ ok: true } | NoFogon> {
  return tx(async (c): Promise<{ ok: true } | NoFogon> => {
    const f = await tomar(c, negocio, id);
    if (!f) return NO_ESTA;
    if (f.estado === "cerrada") return { ok: true };
    if (f.estado !== "programada") return no("Esta venta no está publicada.", "This sale is not published.");
    await c.query(`update fogones set estado = 'cerrada', cerrada_at = now() where id = $1::bigint`, [id]);
    await rastro(c, { por, accion: "fogon.cerrar", venta: id, ciudad: f.city });
    return { ok: true };
  });
}
/* ── Con la venta publicada ── */
export type CambiosVenta = { titulo?: Bi; nota?: Bi; cierra?: { d: string; h: string }; topePersona?: number | null; productos?: { id: string; hay?: number; off?: boolean }[]; grupos?: { id: string; hay: number }[]; horas?: { id: string; tope?: number | null; off?: boolean }[] };
export async function cambiarVenta(negocio: string, por: string, id: string, x: CambiosVenta): Promise<{ ok: true } | NoFogon> {
  const W = await import("./fogon-espera"), min = (await valores("espera_oferta_min")).espera_oferta_min;
  let turnos: string[] = [];
  const r = await tx(async (c): Promise<{ ok: true } | NoFogon> => {
    turnos = [];
    const f = await tomar(c, negocio, id);
    if (!f) return NO_ESTA;
    if (f.estado !== "programada" && f.estado !== "cerrada") return no("Esta venta no está publicada.", "This sale is not published.");
    try {
      const t = x.titulo ? bi(x.titulo, 80) : null;
      if (t && t.es.length < 2) return no("Ponle un nombre a la venta.", "Give the sale a name.");
      if (x.cierra && (!YMD.test(x.cierra.d) || !HM.test(x.cierra.h))) return no("Di qué día y a qué hora cierra.", "Say which day and time it closes.");
      if (x.topePersona != null && !ent(x.topePersona, 1, 500)) return no("El tope por persona va de 1 a 500, o sin tope.", "The limit per person goes from 1 to 500, or no limit.");
      if (x.cierra && !(await c.query(`select 1 from fogones where id = $1::bigint and abre_at < $2::timestamp at time zone $3`, [id, `${x.cierra.d} ${x.cierra.h}`, f.tz])).rowCount) return no("El cierre tiene que ser después de abrir.", "It must close after it opens.");
      await c.query(`update fogones set titulo = coalesce($2::jsonb, titulo), nota = coalesce($3::jsonb, nota), cierra_at = coalesce($4::timestamp at time zone $5, cierra_at), tope_persona = case when $6 then $7::smallint else tope_persona end where id = $1::bigint`,
        [id, t && JSON.stringify(t), x.nota ? JSON.stringify(bi(x.nota, 500)) : null, x.cierra ? `${x.cierra.d} ${x.cierra.h}` : null, f.tz, x.topePersona !== undefined, x.topePersona ?? null]);
      // El mismo orden de siempre (grupo, producto, hora) y por número; la base no deja bajar de lo que ya está pedido.
      const orden = <E extends { id: string }>(L: E[] | undefined) => (Array.isArray(L) ? L.slice(0, 500) : []).filter((y) => ID.test(String(y?.id))).sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
      for (const g of orden(x.grupos)) { if (!ent(g.hay, 0, 100000)) return deshacer(no("Revisa las cantidades compartidas.", "Check the shared quantities.")); await c.query(`update fogon_grupos set hay = $3 where id = $1::bigint and fogon_id = $2::bigint`, [g.id, id, g.hay]); }
      for (const p of orden(x.productos)) { if (p.hay !== undefined && !ent(p.hay, 0, 100000)) return deshacer(no("Revisa las cantidades.", "Check the quantities.")); await c.query(`update fogon_productos set hay = coalesce($3, hay), off = coalesce($4, off), updated_at = now() where id = $1::bigint and fogon_id = $2::bigint`, [p.id, id, p.hay ?? null, p.off ?? null]); }
      for (const h of orden(x.horas)) { if (h.tope != null && !ent(h.tope, 1, 500)) return deshacer(no("Los pedidos por hora van de 1 a 500, o sin tope.", "Orders per hour go from 1 to 500, or no limit.")); await c.query(`update fogon_horas set tope = case when $3 then $4::smallint else tope end, off = coalesce($5, off) where id = $1::bigint and fogon_id = $2::bigint`, [h.id, id, h.tope !== undefined, h.tope ?? null, h.off ?? null]); }
      await rastro(c, { por, accion: "fogon.cambiar", venta: id, ciudad: f.city, despues: { titulo: t ?? undefined, nota: x.nota ? bi(x.nota, 500) : undefined, cierra: x.cierra ? `${x.cierra.d} ${x.cierra.h}` : undefined, topePersona: x.topePersona,
        grupos: orden(x.grupos).map((g) => ({ id: g.id, hay: g.hay })), productos: orden(x.productos).map((p) => ({ id: p.id, hay: p.hay, off: p.off == null ? undefined : !!p.off })), horas: orden(x.horas).map((h) => ({ id: h.id, tope: h.tope, off: h.off == null ? undefined : !!h.off })) } });
      if ((await puedeVender(c, negocio)).ok) turnos = await W.ofrecerEn(c, id, min); // subir la cantidad llama primero a la lista de espera, antes de que nadie más la vea
      return { ok: true };
    } catch (e) { return e instanceof Deshacer ? deshacer(e.r) : deshacer(dicho(e)); }
  }).catch(salir);
  if (r.ok) await W.avisarOfertas(turnos);
  return r;
}
/* ── Cancelar la venta ── Marca primero: desde ahí nadie aparta ni paga. Después suelta los carritos y cancela y devuelve pedido por pedido. Repetirla sigue donde iba. */
export async function cancelarVenta(negocio: string, por: string, id: string, x: { motivo: unknown; texto?: unknown; mensaje?: unknown /* aparte del motivo: les llega a quienes pidieron antes de la cancelación */ }): Promise<{ ok: true; pedidos: number; faltan: number } | NoFogon> {
  const m = leerMotivoCxNeg(x?.motivo, x?.texto);
  if (!m.ok) return m;
  const A = await import("./fogon-avisar"), msj = m.m !== "otro" && String(x?.mensaje ?? "").trim() ? await A.leerAviso(negocio, por, id, x.mensaje) : null;
  if (msj && !msj.ok) return msj;
  let aviso: string | null = null;
  const r = await txAcceso({ negocio }, async (c): Promise<{ ok: true } | NoFogon> => { // fogon_avisos pide saber de qué negocio es
    const f = await tomar(c, negocio, id);
    if (!f) return NO_ESTA;
    if (f.estado === "cancelada") return { ok: true };
    // Lo de días que ya pasaron, sin marcar, no se devuelve solo: pudo entregarse. El negocio lo dice uno por uno antes de cancelar (lo que está en disputa lo decide el banco y no detiene esto).
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from fogon_apartados a join operations o on o.id = a.operation_id where a.fogon_id = $1::bigint and ${FOGON_PASADO_SQL} and not ${EN_DISPUTA_SQL}`, [id])).rows[0]!.n;
    if (n) return no(n === 1 ? "Un pedido de un día que ya pasó sigue sin marcar. Di primero qué pasó con él." : `${n} pedidos de días que ya pasaron siguen sin marcar. Di primero qué pasó con cada uno.`, n === 1 ? "One order from a past day is still open. First say what happened to it." : `${n} orders from past days are still open. First say what happened to each one.`);
    await c.query(`update fogones set estado = 'cancelada', cancelada_at = now(), cancelada_por = $2::uuid, motivo = $3 where id = $1::bigint`, [id, por, m.t ? `otro:${m.t}` : m.m]);
    await rastro(c, { por, accion: "fogon.cancelar", venta: id, ciudad: f.city, antes: f.estado, despues: { motivo: m.m } });
    if (msj?.ok) aviso = (await c.query<{ id: string }>(`insert into fogon_avisos (fogon_id, business_id, city_id, al_cancelar, texto, created_by) values ($1::bigint, $2, $3, true, $4, $5::uuid) returning id::text`, [id, negocio, f.city, msj.texto, por])).rows[0]!.id;
    return { ok: true };
  });
  if (!r.ok) return r;
  if (aviso) await A.enviarAviso(aviso).catch(() => 0); // antes de cancelar: después ya no están en pie. Si no sale, igual reciben la cancelación con su motivo
  const pedidos = await vivos(id), B = new Fallos("fogonCancelar");
  await cancelarPedidos(B, id);
  return { ok: true, pedidos, faltan: await vivos(id) };
}
export const vivos = async (id: string): Promise<number> => (await qAcceso<{ n: number }>({ sistema: "fogon" }, `select count(*)::int as n from fogon_apartados a join operations o on o.id = a.operation_id join fogones f on f.id = a.fogon_id where a.fogon_id = $1::bigint and o.status = 'confirmed' and o.stage in ('accepted', 'preparing', 'ready') and ${VUELVE_AL_CANCELAR_SQL}`, [id])).rows[0]!.n;
export async function cancelarPedidos(B: Fallos, venta: string | null): Promise<void> {
  const H = (await db().query<{ id: string }>(`select a.id::text from fogon_apartados a join fogones f on f.id = a.fogon_id where f.estado = 'cancelada' and a.status = 'held' and coalesce(a.pagando_hasta, '-infinity') < clock_timestamp() and ($1::bigint is null or f.id = $1::bigint) order by a.id limit 500`, [venta])).rows;
  await B.cada(H, (h) => `carrito ${h.id}`, (h) => tx((c) => c.query(`select fogon_soltar($1::uuid, 'released')`, [h.id])));
  const L = (await qAcceso<{ num: string; biz: string; por: string; motivo: string; equipo: boolean }>({ sistema: "fogon" },
    `select o.number as num, f.business_id as biz, f.cancelada_por::text as por, f.motivo, f.cancelada_equipo as equipo from fogones f join fogon_apartados a on a.fogon_id = f.id join operations o on o.id = a.operation_id
      where f.estado = 'cancelada' and o.status = 'confirmed' and o.stage in ('accepted', 'preparing', 'ready') and ${VUELVE_AL_CANCELAR_SQL} and ($1::bigint is null or f.id = $1::bigint) order by o.id limit 200`, [venta])).rows;
  // 27 dic · La cancelación y su devolución quedan juntas en la base; el aviso sale después. Si el proceso murió entre las dos, el pedido ya no está en pie y nadie le decía a quien pagó: la marca del aviso
  // (notif_once) dice a quién le falta, y cancelar otra vez uno ya cancelado solo termina lo que falte (la devolución y el aviso, con sus mismas llaves).
  const S = (await qAcceso<{ num: string; biz: string; por: string; motivo: string; equipo: boolean }>({ sistema: "fogon" },
    `select o.number as num, f.business_id as biz, f.cancelada_por::text as por, f.motivo, f.cancelada_equipo as equipo from fogones f join fogon_apartados a on a.fogon_id = f.id join operations o on o.id = a.operation_id
      where f.estado = 'cancelada' and f.cancelada_at > now() - interval '3 days' and o.status = 'cancelled' and o.cancel_reason is distinct from 'no_recogido' and o.cancelled_at >= f.cancelada_at and o.cancelled_at < now() - interval '1 minute' and o.cancelled_by = case when f.cancelada_equipo then 'admin' else 'business' end
        and ($1::bigint is null or f.id = $1::bigint) and not exists (select 1 from notif_once n where n.key = case when f.cancelada_equipo then 'cx_equipo:' else 'enc_cx_neg:' end || o.id || ':' || o.user_id) order by o.id limit 100`, [venta])).rows;
  await B.cada([...L, ...S], (o) => `pedido ${o.num}`, async (o) => {
    const [k, t] = o.motivo.startsWith("otro:") ? ["otro", o.motivo.slice(5)] : [o.motivo, null];
    const q = o.equipo ? await cancelarDeVentaEquipo(o.por, o.num, { m: k!, t: t ?? null }) : await cancelarAceptadoNegocio({ negocio: o.biz, numero: o.num, userId: o.por, motivo: k, texto: t, puedeDrive: false });
    if (!q.ok) throw new Error(`venta cancelada, pedido ${o.num} sigue vivo: ${q.msg.es}`);
  });
}
/* El barrido: lo que quedó a medias al cancelar una venta. */
export async function terminarVentasCanceladas(): Promise<void> { const B = new Fallos("fogonCancelar"); await cancelarPedidos(B, null); B.fin(); }
