"use server";
/* Menú del panel (Lo que vendes › Menú): platos, categorías, grupos de opciones, inventario y horarios. Cada acción:
   mismo sitio, miembro activo con acceso a «Lo que vendes» (parte cat), datos revisados en el servidor y una línea en la
   auditoría. Nada se borra (removed_at). Los pedidos ya hechos guardan su copia del plato: cambiar aquí no los toca. */
import { contradiceTexto, leerDietary, marSinDecir, type Dietary } from "@/lib/dieta";
import { AVISO_PANEL, avisoPanel, noSeCopia } from "@/lib/derechos-retencion";
import { mismoOrigen } from "@/lib/cuenta";
import { db, tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { PoolClient } from "pg";
import type { Res } from "./acciones";
import { recalcularFiltrosRetail } from "@/lib/retail";
import { esClaseRestringida } from "@/lib/drive-clases";
import { editorDe } from "@/lib/modulos-editor";
import { AGOTADO_SQL, QUEDAN_SQL } from "@/lib/menu";
import { catalogoOn } from "@/lib/onb/alta-catalogo";
import { CLASES_EBT, esClaseImpuesto } from "@/lib/clases-impuesto";
import { comoTalla, esPasoLb } from "@/lib/unidad-venta";
import { guardarCombo, leerCombos } from "@/lib/combos";
import { leerDinero, primerMal, LIM_NUM, numeroDe, parejas, pideConfirmar, type CambioPrecio } from "@/lib/dinero-comun";
import { revisarEscritos } from "@/lib/escrito-a-mano";

type Bi = { es: string; en: string };
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const ID = /^\d{1,18}$/;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const TAGS = new Set(["pica", "veg", "sg", "mar", "lac", "hue", "nuez"]);
const avOk = (av: unknown): { f: number; t: number; d: number[] } | null => {
  if (!av || typeof av !== "object") return null;
  const a = av as { f: unknown; t: unknown; d: unknown };
  const f = Number(a.f), t = Number(a.t), d = Array.isArray(a.d) ? [...new Set(a.d.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))] : [];
  if (!Number.isInteger(f) || !Number.isInteger(t) || f < 0 || t > 1440 || t - f < 30 || f % 30 || t % 30 || !d.length) return null;
  return { f, t, d: d.sort() };
};

async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, "cat") : null;
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}
async function hacer(id: string, fn: (c: PoolClient, a: Acceso) => Promise<Res | null>): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await tx((c) => fn(c, a));
  return r ?? { ok: true };
}
/* Mercados y Tiendas venden «productos» (module shop) con el mismo constructor; Comida, «platos» (menu): la única lista, lib/modulos-editor.ts. */
async function moduloDe(c: PoolClient, negocio: string): Promise<"menu" | "shop"> {
  const k = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1`, [negocio])).rows[0]?.cat;
  return editorDe(k ?? "") ?? "menu";
}
const SK_MERC = ["peso", "unid", "plato"], SK_TIENDA = ["unid", "talla", "plan", "serv"];
export type ShopIn = { k: string; ebt: boolean; edad: number; tienda: boolean; label: string; tallas: string[] };
const hoyLocal = `(now() at time zone (select c.timezone from cities c join businesses b on b.city_id = c.id where b.id = $1) - interval '6 hours')::date`;

/* ── Plato: crear o guardar ── */
export type PlatoIn = {
  name: string; en: string; desc: string; descEn: string; price: string; sec: string; tax: number; photos: string[]; sell: boolean; ch: string[];
  ago: boolean; agoU: string; stk: string; left: number; par: number; maxQ: number; tags?: string[] /* la app de antes; la de ahora manda dietary */; dietary?: Dietary; extra: number; feat: boolean; avail: string; av: unknown; grp: string[];
  shop?: ShopIn | null;
  clase?: string | null; // CA-7a, porción C · la clase de impuesto del artículo (lib/clases-impuesto.ts); null = la de su sugerido, o ninguna
  lbStep?: number; // C-6 (0854) · un plato por libra, de a cuánto se vende: 1, 0.5 o 0.25
  rest?: string | null; // 9dd-4 · lo que DoorDash no lleva (items.restricted): una clase de lib/drive-clases.ts o null. Un pedido con un artículo marcado nunca va por DoorDash.
};

/* Lo guardado de un plato o producto, con lo que su plantilla fija (t_*). «ago» y «left» son los de ahora mismo, como los enseña la pantalla. */
type Guardado = { sec: string | null; name: Bi; descr: Partial<Bi>; cents: number; tax: number; photos: string[]; sell: boolean; ch: string[]; ago: boolean; agoU: string; stk: string; left: number; par: number; maxQ: number;
  tags: string[]; dietary: Dietary; extra: number; feat: boolean; avail: string; av: unknown; grp: string[]; restricted: string | null; unit: string; lbStep: number; clase: string | null; alc: boolean; tpl: boolean;
  k: string | null; ebt: boolean; edad: number; tienda: boolean; label: Bi | null; tallas: string[]; t_edad: number; t_tienda: boolean; t_restr: string | null };
async function guardado(c: PoolClient, negocio: string, item: string, mod: string): Promise<Guardado | null> {
  const tz = `(select c.timezone from cities c join businesses b on b.city_id = c.id where b.id = $1)`;
  return (await c.query<Guardado>(
    `select i.section_id::text as sec, i.name, i.descr, i.price_cents as cents, i.tax_pct::float as tax, i.photos, i.sell, i.channels as ch, ${AGOTADO_SQL("i", tz)} as ago, i.sold_out_until as "agoU", i.stock_mode as stk,
            ${QUEDAN_SQL("i", tz)} as left, i.stock_par as par, i.max_qty as "maxQ", i.tags, i.dietary, i.extra_min as extra, i.featured as feat, i.avail, i.av, array(select x::text from unnest(i.group_ids) x) as grp, i.restricted, i.unit, i.lb_step::float as "lbStep",
            i.tax_class as clase, i.alcohol_class is not null as alc, i.template_id is not null as tpl, i.shop_kind as k, i.ebt, i.age_min as edad, i.in_store_only as tienda, i.size_label as label,
            array(select v.label from item_variants v where v.item_id = i.id and v.removed_at is null order by v.sort, v.id) as tallas,
            coalesce((select t.age_min from service_templates t where t.id = i.template_id and t.module <> 'svc'), 0)::int as t_edad,
            coalesce((select t.in_store_only from service_templates t where t.id = i.template_id and t.module <> 'svc'), false) as t_tienda, (select t.restricted from service_templates t where t.id = i.template_id) as t_restr
       from items i where i.id = $2::bigint and i.business_id = $1 and i.module = $3 and i.removed_at is null for update of i`, [negocio, item, mod])).rows[0] ?? null;
}
/* Regla 3 de la porción C · Un campo que NO llega (undefined: una pestaña o una app de antes) se guarda como estaba: nunca se borra. */
function completar(p: PlatoIn, g: Guardado): PlatoIn {
  const base: PlatoIn = { name: g.name.es, en: g.name.en ?? "", desc: g.descr?.es ?? "", descEn: g.descr?.en ?? "", price: String(g.cents / 100), sec: g.sec ?? "", tax: g.tax, photos: g.photos, sell: g.sell, ch: g.ch, ago: g.ago, agoU: g.agoU, stk: g.stk,
    left: Math.max(0, g.left), par: g.par, maxQ: g.maxQ, tags: g.tags, dietary: g.dietary, extra: g.extra, feat: g.feat, avail: g.avail, av: g.av, grp: g.grp, clase: g.clase, rest: g.restricted };
  const shop0: ShopIn = { k: g.k ?? "unid", ebt: g.ebt, edad: g.edad, tienda: g.tienda, label: g.label?.es ?? "Talla", tallas: g.tallas };
  const llega = <T extends object>(x: T | null | undefined) => Object.fromEntries(Object.entries(x ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;
  return { ...base, ...llega(p), shop: { ...shop0, ...llega(p?.shop) } };
}
/* Cómo se dice la talla, en los dos idiomas. */
const DICE_TALLA = new Set(["Talla", "Número", "Medida", "Tamaño"]);

export async function platoGuardar(negocio: string, itemId: string, entra: PlatoIn, confirmado?: CambioPrecio[] | null): Promise<Res & { id?: string; aviso?: Bi }> {
  if (!(await entrar(negocio))) return SIN_ACCESO;
  const nuevo = itemId === "new";
  if (!nuevo && !ID.test(itemId)) return no("Ese plato no existe.", "That item doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const b = a.negocio.id, mod = await moduloDe(c, b);
    const prev = nuevo ? null : await guardado(c, b, itemId, mod);
    if (!nuevo && !prev) return no("Ese plato ya no está en tu menú.", "That item is no longer on your menu.");
    const p = prev ? completar(entra, prev) : entra;
    const name = txt(p?.name, 60), en = txt(p?.en, 60), desc = txt(p?.desc, 140), descEn = txt(p?.descEn, 140);
    const leido = leerDinero(p?.price, LIM_NUM.plato), malP = primerMal([p?.price, (t) => leerDinero(t, LIM_NUM.plato)]);
    if (name.length < 2) return no("Escribe el nombre del plato.", "Write the item name.");
    if (malP) return no(malP.es, malP.en);
    if (!leido.ok) return no("Escribe el precio.", "Enter the price.");
    const cents = leido.v, pide = pideConfirmar([{ campo: "precio", antes: prev?.cents, ahora: cents }], confirmado);
    if (pide) return pide;
    if (!ID.test(String(p?.sec))) return no("Elige la categoría.", "Pick the category.");
    const ch = (Array.isArray(p?.ch) ? p.ch : []).filter((x) => x === "dlv" || x === "pick");
    const sell = !!p?.sell;
    if (sell && !ch.length) return no("Enciende delivery o recoger, o apaga «Se pide en línea».", "Turn on delivery or pickup, or turn off “Ordered online”.");
    const avail = ["cat", "siempre", "own"].includes(p?.avail) ? p.avail : "cat", av = avail === "own" ? avOk(p?.av) : null;
    if (avail === "own" && !av) return no("Elige los días y las horas de su horario.", "Pick the days and hours.");
    const stk = ["none", "day", "qty"].includes(p?.stk) ? p.stk : "none";
    const left = Math.max(0, Math.min(stk === "qty" ? 999 : 300, Math.round(Number(p?.left) || 0))), par = Math.max(1, Math.min(300, Math.round(Number(p?.par) || 1)));
    const maxQ = Math.max(0, Math.min(99, Math.round(Number(p?.maxQ) || 0))), extra = Math.max(0, Math.min(60, Math.round((Number(p?.extra) || 0) / 5) * 5));
    const tags = [...new Set((Array.isArray(p?.tags) ? p.tags : []).filter((t) => TAGS.has(t)))];
    // C-6 · Lo que lleva, en tres estados (0850): solo claves conocidas con «si» o «no»; lo que se contradice no se guarda, se dice qué choca.
    const dieta = leerDietary(p?.dietary), choca = contradiceTexto(dieta);
    if (choca) return no(choca.es, choca.en);
    const mar = marSinDecir(dieta, itemId === "new" ? tags : (await c.query<{ t: string[] | null }>(`select i.tags as t from items i where i.id = $1::bigint and i.business_id = $2`, [ID.test(itemId) ? itemId : null, a.negocio.id])).rows[0]?.t ?? []);
    if (mar) return no(mar.es, mar.en);
    // Solo null explícito quita la marca de lo que DoorDash no lleva; otra cosa que no sea una clase no se acepta. Sin llegar, la guardada (completar).
    if (p?.rest !== undefined && p.rest !== null && !esClaseRestringida(p.rest)) return no("Vuelve a elegir si DoorDash lo puede llevar.", "Choose again whether DoorDash can carry it.");
    // Regla 3 · El tabaco de un sugerido lo es siempre; un alcohol sin clasificar, mientras no diga otra cosa.
    const restLlega = p?.rest === undefined ? undefined : prev?.t_restr === "tabaco" ? "tabaco" : (p.rest as string | null) ?? prev?.t_restr ?? null;
    const rest = restLlega === undefined ? (prev?.restricted ?? null) : restLlega;
    const tabaco = rest === "tabaco";
    // La clase de impuesto (regla 14): solo la que el dueño elige, donde el catálogo está encendido o en algo que salió de un sugerido. A lo ya publicado nadie se la pone.
    const clase = p?.clase ?? null;
    if (clase !== null && !esClaseImpuesto(clase)) return no("Vuelve a elegir qué es para el impuesto.", "Choose again what it is for tax.");
    if (clase !== (prev?.clase ?? null) && !prev?.tpl && !(await catalogoOn(c, a.negocio.category_id))) return no("Esa opción todavía no está en tu categoría.", "That option is not in your category yet.");
    // El impuesto de siempre: 0 o 6; el que no llega se queda como estaba.
    const tax = prev && entra?.tax === undefined ? prev.tax : Number(p?.tax) === 0 ? 0 : 6, agoU = ["hoy", "vie", "manual"].includes(p?.agoU) ? p.agoU : "hoy";
    if (!(await c.query(`select 1 from item_sections where id = $1::bigint and business_id = $2 and module = $3 and removed_at is null`, [p.sec, b, mod])).rowCount) return no("Esa categoría ya no existe.", "That category no longer exists.");
    // La edad, «solo en la tienda» y EBT de un plato no tienen interruptor: se quedan como estaban. Quitarle la marca de tabaco o alcohol se los quita, salvo que su sugerido los fije.
    const quita = !!prev && (prev.restricted === "tabaco" || prev.restricted === "alcohol") && rest !== prev.restricted;
    let edad = tabaco ? 21 : quita ? 0 : prev?.edad ?? 0, tienda = tabaco || (quita ? false : prev?.tienda ?? false), ebt = prev?.ebt ?? false;
    // Productos de mercado o tienda: cómo se vende, EBT (solo comida que no está caliente), 21+ (siempre solo en la tienda), tallas.
    let sh: { k: string; label: Bi | null; tallas: string[] } | null = null;
    if (mod === "shop") {
      const merc = a.negocio.category_id === "NEG-MERC", S = p?.shop, prevK = prev ? prev.k ?? "unid" : null;
      const k = String(S?.k ?? "");
      if (k !== prevK && !(merc ? SK_MERC : SK_TIENDA).includes(k)) return no("Elige cómo se vende.", "Pick how it is sold.");
      // Las tallas van con «Con tallas», y se quedan en lo que ya las tenía sin cambiar cómo se vende (un sugerido con plan de pagos o por unidad que viene en tallas).
      const lleva = k === "talla" || (k === prevK && prev!.tallas.length > 0), vistas = new Set<string>();
      const tallas = lleva ? (Array.isArray(S?.tallas) ? S.tallas : []).map((x) => comoTalla(txt(x, 16))).filter((x) => x.length >= 1 && !vistas.has(x.toLowerCase()) && !!vistas.add(x.toLowerCase())) : [];
      if (k === "talla" && !tallas.length) return no("Escribe las tallas (ej. S, M, L).", "Write the sizes (e.g. S, M, L).");
      if (tallas.length > 20) return no("Hasta 20 tallas.", "Up to 20 sizes.");
      const lab = txt(S?.label, 12) || "Talla";
      edad = tabaco || Number(S?.edad) === 21 ? 21 : 0;
      tienda = edad === 21 || k === "serv" || !!S?.tienda;
      ebt = merc && (k === "peso" || k === "unid") && !!S?.ebt && (clase === null || CLASES_EBT.has(clase)); // EBT paga comida: lo de otra clase (limpieza, desechables, mascotas) nunca la lleva
      sh = { k, label: !tallas.length ? null : lab === prev?.label?.es ? prev.label : { es: lab, en: DICE_TALLA.has(lab) ? "Size" : lab }, tallas };
    }
    // Lo que fija su sugerido no se baja (la base, items_de_su_plantilla, lo corrige igual).
    edad = Math.max(edad, prev?.t_edad ?? 0); tienda = tienda || (prev?.t_tienda ?? false) || edad > 0; ebt = ebt && edad === 0;
    // Porción C · Con la categoría encendida, lo nuevo dice qué es antes de venderse, y a lo que ya lo dice no se le quita (volvería al impuesto de siempre). Lo guardado de antes
    // sigue igual hasta que su dueño elija; lo que solo se compra en la tienda puede esperar hasta que deje de serlo. Lo de un sugerido sin clase no tiene tasa: no se vende.
    if (clase === null && !tienda && !prev?.tpl && (nuevo || prev!.clase !== null || prev!.tienda) && (await catalogoOn(c, a.negocio.category_id)))
      return no("Elige qué es, para el impuesto. Sin eso no se puede vender.", "Choose what it is, for tax. Without it, it cannot be sold.");
    // Regla 7 · Por qué se cobra: por libra lo que se pesa; lo demás conserva la suya (un plato por persona sigue por persona).
    const unit = sh ? (sh.k === "peso" ? "lb" : prev && prev.unit !== "lb" ? prev.unit : "u") : prev?.unit ?? "u";
    // C-6 (0854) · De a cuánto se vende lo que va por libra: solo un plato del menú y con menu_completo encendido. Apagado, o si no llega (una pestaña de antes), se queda como estaba.
    let lbStep = prev?.lbStep ?? 1;
    if (!sh && unit === "lb" && entra?.lbStep !== undefined && (await c.query<{ on: boolean }>(`select enabled as on from feature_flags where key = 'menu_completo'`)).rows[0]?.on === true) {
      if (!esPasoLb(entra.lbStep)) return no("Vuelve a elegir de a cuánto se vende.", "Choose again how much it is sold by.");
      lbStep = entra.lbStep;
    }
    const grp = [...new Set((Array.isArray(p?.grp) ? p.grp : []).filter((x) => ID.test(String(x))))];
    const okG = (await c.query<{ id: string }>(`select id::text from option_groups where business_id = $1 and removed_at is null and id = any($2::bigint[])`, [b, grp])).rows.map((x) => x.id);
    const grupos = grp.filter((x) => okG.includes(x));
    // Fotos: las que ya tenía el plato, las de la galería del negocio o las que la persona acaba de subir. Hasta 5.
    const fot = [...new Set((Array.isArray(p?.photos) ? p.photos : []).filter((u) => typeof u === "string" && u.length < 500))].slice(0, 5);
    const nuevas = fot.filter((u) => !(prev?.photos ?? []).includes(u));
    if (nuevas.length) {
      const der = await noSeCopia(c, { fotos: nuevas });
      if (der.fotos.length) return no(AVISO_PANEL.es, AVISO_PANEL.en);
      const mias = (await c.query<{ url: string }>(
        `select url from media where url = any($1::text[]) and status = 'visible' and not rev_sin_c2 and not private and ((owner_kind = 'business' and owner_id = $2) or (owner_kind = 'user' and owner_id = $3))`, [nuevas, b, a.yo.id])).rows.map((x) => x.url);
      if (nuevas.some((u) => !mias.includes(u))) return no("Vuelve a subir la foto.", "Upload the photo again.");
    }
    // Lo que no se pide en la app (21+, servicio, solo en la tienda) no se puede pedir en línea. Un plato con alcohol clasificado conserva lo suyo: lo decide el alcohol.
    const vende = tienda && !(prev?.alc && !sh) ? false : sell;
    const vals = [b, p.sec, JSON.stringify({ es: name, en }), JSON.stringify({ es: desc, en: descEn }), cents, tax, fot, vende, ch, !!p?.ago, agoU, stk, left, par, maxQ, tags, extra, !!p?.feat, avail, av ? JSON.stringify(av) : null, grupos,
      mod, unit, sh?.k ?? null, ebt, edad, tienda, sh?.label ? JSON.stringify(sh.label) : null, rest, clase, JSON.stringify(dieta), lbStep];
    let id = itemId;
    if (nuevo) {
      id = (await c.query<{ id: string }>(
        `insert into items (business_id, section_id, name, descr, price_cents, tax_pct, photos, sell, channels, sold_out, sold_out_until, stock_mode, stock_left, stock_par, max_qty, tags, extra_min, featured, avail, av, group_ids,
                            module, unit, shop_kind, ebt, age_min, in_store_only, size_label, restricted, tax_class, dietary, lb_step, sold_out_at, stock_day, sort)
         values ($1, $2::bigint, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb, $21::bigint[], $22, $23, $24, $25, $26, $27, $28::jsonb, $29, $30, $31::jsonb, $32, case when $10 then now() end, ${hoyLocal},
                 (select coalesce(max(sort), 0) + 1 from items where business_id = $1 and section_id = $2::bigint)) returning id::text`, vals)).rows[0]!.id;
    } else {
      await c.query(
        `update items set section_id = $2::bigint, name = $3::jsonb, descr = $4::jsonb, price_cents = $5, tax_pct = $6, photos = $7, sell = $8, channels = $9,
                sold_out = $10, sold_out_until = $11, sold_out_at = case when $10 and not sold_out then now() when not $10 then null else sold_out_at end,
                stock_mode = $12, stock_left = $13, stock_par = $14, stock_day = ${hoyLocal}, max_qty = $15, tags = $16, extra_min = $17, featured = $18, avail = $19, av = $20::jsonb,
                group_ids = $21::bigint[], unit = $23, shop_kind = $24, tax_class = $30, dietary = $31::jsonb, lb_step = $32,
                -- 9al-7 · Un artículo con alcohol clasificado (Alcohol, acciones-alcohol.ts) sigue 21+, «alcohol» y sin EBT: solo «Quitar el alcohol» lo cambia.
                ebt = case when alcohol_class is null then $25 else false end, age_min = case when alcohol_class is null then $26 else 21 end,
                in_store_only = case when alcohol_class is null then $27 else in_store_only end, size_label = $28::jsonb,
                restricted = case when alcohol_class is null then $29 else 'alcohol' end, updated_at = now()
          where id = $33::bigint and business_id = $1 and module = $22`, [...vals, itemId]);
    }
    // Tallas: las nuevas entran en 0 (se suben en Tu herramienta); las que se quitan quedan con removed_at. Escribirla con otras mayúsculas es la misma talla, con lo que le queda.
    if (sh) {
      const cur = (await c.query<{ id: string; label: string }>(`select id::text, label from item_variants where item_id = $1::bigint and removed_at is null order by item_variants.id`, [id])).rows;
      const igual = (x: string, y: string) => x.toLowerCase() === y.toLowerCase();
      for (const v of cur) if (!sh.tallas.some((l) => igual(l, v.label))) await c.query(`update item_variants set removed_at = now(), updated_by = $2 where id = $1::bigint`, [v.id, a.yo.id]);
      for (const [i2, l] of sh.tallas.entries()) {
        const v = cur.find((x) => x.label === l) ?? cur.find((x) => igual(x.label, l));
        if (v) await c.query(`update item_variants set sort = $2, label = $3 where id = $1::bigint`, [v.id, i2, l]);
        else await c.query(`insert into item_variants (item_id, business_id, label, sort, stock_left, updated_by) values ($1::bigint, $2, $3, $4, 0, $5)`, [id, b, l, i2, a.yo.id]);
      }
    }
    const de = (r: string | null, e: number, k: string | null, t: number) => ({ ...(prev?.restricted || rest ? { noDoorDash: r } : {}), ...((prev?.edad ?? 0) !== edad ? { edad: e } : {}), ...((prev?.clase ?? null) !== clase ? { impuesto: k } : {}), ...(prev && (prev.tax === 0) !== (tax === 0) ? { exento: t === 0 } : {}) });
    await auditar(c, a, nuevo ? (mod === "shop" ? "producto.agregar" : "menu.plato.agregar") : (mod === "shop" ? "producto.editar" : "menu.plato.editar"), prev ? { plato: prev.name.es, precio: prev.cents, ...(prev.lbStep !== lbStep ? { deA: prev.lbStep } : {}), ...de(prev.restricted, prev.edad, prev.clase, prev.tax) } : null, { plato: name, precio: cents, ...((prev?.lbStep ?? 1) !== lbStep ? { deA: lbStep } : {}), ...de(rest, edad, clase, tax) });
    const { aviso } = await revisarEscritos(c, b, [id]); // 1146 · lo escrito a mano, contra el catálogo
    if (mod === "shop") await recalcularFiltrosRetail(c, b);
    // 24 dic · Se guarda lo escrito, pero lo que oculta un aviso de derechos de autor no sale en la página: se dice en vez de «ya se ve».
    const der = nuevo ? null : await avisoPanel(c, "item", id);
    return { ok: true, id, ...(der ?? aviso ? { aviso: der ?? aviso } : {}) } as Res & { id: string; aviso?: Bi };
  });
}

/* ── Agotado / disponible de un plato ── */
export async function platoAgotar(negocio: string, itemId: string, agotar: boolean, hasta: string): Promise<Res> {
  if (!ID.test(itemId)) return no("Ese plato no existe.", "That item doesn’t exist.");
  const u = ["hoy", "vie", "manual"].includes(hasta) ? hasta : "hoy";
  return hacer(negocio, async (c, a) => {
    const der = !agotar && (await c.query(`select 1 from items where id = $2::bigint and business_id = $1`, [a.negocio.id, itemId])).rowCount ? await avisoPanel(c, "item", itemId) : null;
    if (der) return no(der.es, der.en);
    const n = (await c.query(
      `update items set sold_out = $3, sold_out_until = $4, sold_out_at = case when $3 then now() end,
              stock_left = case when not $3 and stock_mode = 'day' and (stock_day is null or stock_day < ${hoyLocal}) then greatest(0, stock_par - apartado_del_dia(id, ${hoyLocal})) when not $3 and stock_mode <> 'none' and stock_left = 0 then case when stock_mode = 'day' then greatest(0, stock_par - apartado_del_dia(id, ${hoyLocal})) else 1 end else stock_left end,
              stock_day = case when not $3 and stock_mode <> 'none' then ${hoyLocal} else stock_day end, updated_at = now()
        where id = $2::bigint and business_id = $1 and removed_at is null returning name->>'es' as n`, [a.negocio.id, itemId, agotar, u])).rows[0];
    if (!n) return no("Ese plato ya no está en tu menú.", "That item is no longer on your menu.");
    await auditar(c, a, agotar ? "menu.plato.agotar" : "menu.plato.activar", null, { plato: n.n, hasta: agotar ? u : null });
    return null;
  });
}

/* ── Inventario: − / + en la cuenta (en 0 se agota solo) o empezar a contar ── */
export async function platoCuenta(negocio: string, itemId: string, delta: number, modo?: "day" | "qty"): Promise<Res> {
  if (!ID.test(itemId)) return no("Ese plato no existe.", "That item doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const b = a.negocio.id;
    if (modo) {
      const n = (await c.query(`update items set stock_mode = $3, stock_par = case when $3 = 'day' then 20 else stock_par end, stock_left = case when $3 = 'day' then 20 else 10 end, stock_day = ${hoyLocal}, sold_out = false, updated_at = now()
                                 where id = $2::bigint and business_id = $1 and removed_at is null and stock_mode = 'none'`, [b, itemId, modo])).rowCount;
      if (!n) return no("Ese plato ya se cuenta.", "That item is already counted.");
      await auditar(c, a, "menu.inventario.contar", null, { plato: itemId, modo });
      return null;
    }
    const d = Math.sign(Number(delta) || 0);
    const r = (await c.query<{ left: number }>(
      `update items i set stock_left = greatest(0, (case when i.stock_mode = 'day' and (i.stock_day is null or i.stock_day < ${hoyLocal}) then greatest(0, i.stock_par - apartado_del_dia(i.id, ${hoyLocal})) else i.stock_left end) + $3),
              stock_day = ${hoyLocal}, updated_at = now()
        where i.id = $2::bigint and i.business_id = $1 and i.removed_at is null and i.stock_mode <> 'none' returning i.stock_left as left`, [b, itemId, d])).rows[0];
    if (!r) return no("Ese plato no se cuenta.", "That item is not counted.");
    if (r.left === 0) await c.query(`update items set sold_out = true, sold_out_until = case when stock_mode = 'day' then 'hoy' else 'manual' end, sold_out_at = now() where id = $1::bigint`, [itemId]);
    else await c.query(`update items set sold_out = false where id = $1::bigint and sold_out and stock_left > 0`, [itemId]);
    return null;
  });
}

/* ── Ordenar un plato dentro de su categoría ── */
export async function platoMover(negocio: string, itemId: string, dir: number): Promise<Res> {
  if (!ID.test(itemId)) return no("Ese plato no existe.", "That item doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const L = (await c.query<{ id: string }>(`select id::text from items where business_id = $1 and section_id = (select section_id from items where id = $2::bigint and business_id = $1) and removed_at is null order by sort, items.id for update`, [a.negocio.id, itemId])).rows.map((x) => x.id);
    const i = L.indexOf(itemId), j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= L.length) return null;
    [L[i], L[j]] = [L[j]!, L[i]!];
    for (let k = 0; k < L.length; k++) await c.query(`update items set sort = $2 where id = $1::bigint`, [L[k], k]);
    return null;
  });
}

/* ── Duplicar / quitar un plato ── */
/* Arreglo de CA-5 · La copia conserva la subcategoría: la copia de un plato o producto del alta, sin precio todavía, sigue oculta y sin vender
   (PLATO_VIVO, PRODUCTO_MERCADO_VIVO y el disparador de la 0522); sin ella salía a $0 en la página.
   CA-7a, P2 · Y su plantilla, su edad, «solo en la tienda» y su alcohol: copiar no le quita el control a nada.
   Porción C, regla 7 · Y todo lo demás: cómo se vende, su unidad, EBT, su clase de impuesto, sus marcas y sus tallas (en 0: la copia no tiene existencias contadas). */
class NoSeCopia extends Error { constructor(readonly msg: Bi) { super(msg.es); } }
export async function platoDuplicar(negocio: string, itemId: string): Promise<Res & { id?: string; aviso?: Bi }> {
  if (!ID.test(itemId)) return no("Ese plato no existe.", "That item doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    // C-6 · Un combo se copia con sus partes; si hoy no se pueden copiar todas, no se copia: la copia sería un plato normal al precio del combo.
    const k = (await leerCombos(c, a.negocio.id, itemId))[itemId];
    if (k && (!k.on || !k.pro || k.mal || k.huecos.some((h) => !h.partes.length || h.partes.some((p) => p.mal)))) return no("Este combo no se puede duplicar ahora. Ábrelo y mira qué le falta.", "This combo can’t be duplicated right now. Open it to see what’s missing.");
    // Lo que oculta un aviso de derechos no se copia; una foto suya retenida tampoco (lib/derechos-retencion.ts noSeCopia).
    const o = (await c.query<{ photos: string[] | null }>(`select photos from items where id = $2::bigint and business_id = $1 and removed_at is null`, [a.negocio.id, itemId])).rows[0];
    const der = await noSeCopia(c, { kind: "item", id: o ? itemId : null, fotos: o?.photos ?? [] });
    if (der.cosa) return no(der.cosa.es, der.cosa.en);
    const r = (await c.query<{ id: string }>(
      `insert into items (business_id, module, section_id, name, descr, price_cents, unit, lb_step, tax_pct, photos, sell, channels, stock_mode, stock_left, stock_par, stock_day, max_qty, tags, dietary, extra_min, avail, av, group_ids, template_id, age_min, in_store_only, alcohol_class, alcohol_ml, shop_kind, ebt, size_label, tax_class, attrs, alcohol_abv, restricted, sort, subcategory_id)
       select business_id, module, section_id, jsonb_set(name, '{es}', to_jsonb(left(name->>'es' || ' (copia)', 60))), descr, price_cents, unit, lb_step, tax_pct, photos, sell, channels, stock_mode, stock_left, stock_par, stock_day, max_qty, tags, dietary, extra_min, avail, av, group_ids, template_id, age_min, in_store_only, alcohol_class, alcohol_ml, shop_kind, ebt, size_label, tax_class, attrs, alcohol_abv, restricted, sort + 1, subcategory_id
         from items where id = $2::bigint and business_id = $1 and removed_at is null returning id::text`, [a.negocio.id, itemId])).rows[0];
    if (!r) return no("Ese plato ya no está en tu menú.", "That item is no longer on your menu.");
    await c.query(`insert into item_variants (item_id, business_id, label, sort, stock_left, updated_by) select $1::bigint, business_id, label, sort, 0, $3 from item_variants where item_id = $2::bigint and business_id = $4 and removed_at is null`, [r.id, itemId, a.yo.id, a.negocio.id]);
    if (k) {
      const g = await guardarCombo(c, a.negocio.id, r.id, k.huecos.map((h) => ({ id: null, es: h.name.es, en: h.name.en ?? "", req: h.req, min: h.min, max: h.max, p: h.partes.map((p) => ({ id: p.id, extra: (p.extra / 100).toFixed(2), max: p.max })) })));
      if (!g.ok) throw new NoSeCopia(g.msg); // deshace la copia entera
    }
    if (der.fotos.length) await c.query(`update items set photos = array(select f.u from unnest(photos) with ordinality as f(u, n) where not (f.u = any ($2::text[])) order by f.n) where id = $1::bigint`, [r.id, der.fotos]);
    const { aviso } = await revisarEscritos(c, a.negocio.id, [r.id]); // 1146 · la copia tampoco se salta la revisión
    await auditar(c, a, "menu.plato.duplicar", null, { de: itemId, nuevo: r.id });
    return { ok: true, id: r.id, ...(der.faltan && aviso ? { aviso: { es: `${aviso.es} ${der.faltan.es}`, en: `${aviso.en} ${der.faltan.en}` } } : der.faltan ? { aviso: der.faltan } : aviso ? { aviso } : {}) } as Res & { id: string };
  }).catch((e) => { if (e instanceof NoSeCopia) return no(e.msg.es, e.msg.en); throw e; });
}

/* ── Cambios en lote (Seleccionar): agotar hoy, activar, mover, precio, dónde se pide, quitar ── */
/* 22 dic (hallazgos A y B, dinero) · El lote nunca le inventa un precio a lo que no lo tiene ni lo pone a la venta sin él:
   · «Precio» no toca las filas a $0 (antes salían a $0.25, $0.50 o $1.00 sin que el dueño escribiera nada).
   · «Dónde se pide» (delivery, pickup) no toca lo del catálogo (plantilla o subcategoría) a $0: la regla del disparador de la 0522; antes tumbaba TODO el lote.
   Las demás sí cambian; `fuera` y `aviso` dicen cuántas quedaron sin tocar. Si no queda ninguna, no cambia nada y se dice. Guardián servicioSinPrecioOculto. */
const SIN_PRECIO = `price_cents <= 0`, CATALOGO_SIN_PRECIO = `(price_cents <= 0 and (template_id is not null or subcategory_id is not null))`;
export async function platosLote(negocio: string, ids: string[], op: string, val?: string): Promise<Res & { fuera?: number; aviso?: Bi }> {
  const L = [...new Set((Array.isArray(ids) ? ids : []).filter((x) => ID.test(String(x))))].slice(0, 500);
  if (!L.length) return no("Elige al menos un plato.", "Pick at least one item.");
  // `fuera`: las que no se tocaron, por no tener precio (sinP) o porque las oculta un aviso de derechos de autor (ret; 24 dic).
  let fuera = 0, sinP = 0, ret: string[] = [];
  const pon = (): Bi => {
    const D = ret.length ? { es: `No se encendieron: ${ret.length}. ${AVISO_PANEL.es}`, en: `Not turned on: ${ret.length}. ${AVISO_PANEL.en}` } : null;
    if (!sinP) return D ?? { es: "", en: "" };
    return { es: `Ponle precio a ${sinP} primero.${D ? ` ${D.es}` : ""}`, en: `Set a price on ${sinP} first.${D ? ` ${D.en}` : ""}` };
  };
  const r = await hacer(negocio, async (c, a) => {
    const b = a.negocio.id, w = `business_id = $1 and id = any($2::bigint[]) and removed_at is null`;
    // Las que no se pueden cambiar por no tener precio (y las del catálogo sin él), con el lote bloqueado: nadie les cambia el precio mientras tanto.
    // true = no queda ninguna que cambiar.
    const entran = () => L.filter((x) => !ret.includes(x));
    const ninguna = async (cual: "sin" | "cat" | "on") => {
      const x = (await c.query<{ id: string; sin: boolean; cat: boolean }>(
        `select id::text, price_cents <= 0 as sin, price_cents <= 0 and (template_id is not null or subcategory_id is not null) as cat
           from items where business_id = $1 and id = any($2::bigint[]) and removed_at is null order by items.id for update`, [b, L])).rows;
      // Encender (o poner a la venta) lo que oculta un aviso no lo muestra: se queda como está. Cambiar el precio sí entra.
      ret = cual === "sin" ? [] : (await c.query<{ id: string }>(`select x.id::text from unnest($1::bigint[]) x(id) where derechos_retenido('item', x.id::text) is not null`, [x.map((y) => y.id)])).rows.map((y) => y.id);
      sinP = cual === "on" ? 0 : x.filter((y) => y[cual] && !ret.includes(y.id)).length;
      fuera = sinP + ret.length;
      return fuera > 0 && fuera === x.length;
    };
    if (op === "ago") await c.query(`update items set sold_out = true, sold_out_until = 'hoy', sold_out_at = now(), updated_at = now() where ${w}`, [b, L]);
    else if (op === "on" && (await ninguna("on"))) return no(pon().es, pon().en);
    else if (op === "on") await c.query(`update items set sold_out = false, sold_out_at = null, stock_left = case when stock_mode = 'day' and (stock_day is null or stock_day < ${hoyLocal}) then greatest(0, stock_par - apartado_del_dia(id, ${hoyLocal})) when stock_mode <> 'none' and stock_left = 0 then case when stock_mode = 'day' then greatest(0, stock_par - apartado_del_dia(id, ${hoyLocal})) else 1 end else stock_left end, stock_day = ${hoyLocal}, updated_at = now() where ${w}`, [b, entran()]);
    else if (op === "move") {
      if (!ID.test(String(val)) || !(await c.query(`select 1 from item_sections where id = $1::bigint and business_id = $2 and removed_at is null`, [val, b])).rowCount) return no("Esa categoría ya no existe.", "That category no longer exists.");
      await c.query(`update items set section_id = $3::bigint, updated_at = now() where ${w}`, [b, L, val]);
    } else if (op === "price") {
      // Redondea a $0.25 (diseño): +5 %, +10 %, +$0.50, +$1, −$1. Mínimo $0.25.
      const F: Record<string, string> = { p5: "price_cents * 1.05", p10: "price_cents * 1.10", a50: "price_cents + 50", a100: "price_cents + 100", m100: "price_cents - 100" };
      if (!F[String(val)]) return no("Elige el cambio de precio.", "Pick the price change.");
      if (await ninguna("sin")) return no(pon().es, pon().en);
      await c.query(`update items set price_cents = greatest(25, round((${F[String(val)]}) / 25.0) * 25), updated_at = now() where ${w} and not ${SIN_PRECIO}`, [b, L]);
    } else if (op === "ch") {
      if ((val === "ambos" || val === "pick") && (await ninguna("cat"))) return no(pon().es, pon().en);
      if (val === "ambos") await c.query(`update items set sell = true, channels = '{dlv,pick}', updated_at = now() where ${w} and not ${CATALOGO_SIN_PRECIO}`, [b, entran()]);
      else if (val === "pick") await c.query(`update items set sell = true, channels = '{pick}', updated_at = now() where ${w} and not ${CATALOGO_SIN_PRECIO}`, [b, entran()]);
      else if (val === "cat") await c.query(`update items set sell = false, updated_at = now() where ${w}`, [b, L]);
      else return no("Elige dónde se pide.", "Pick where it is ordered.");
    } else if (op === "del") await c.query(`update items set removed_at = now() where ${w}`, [b, L]);
    else return no("Esa acción no existe.", "That action doesn’t exist.");
    await auditar(c, a, `menu.lote.${op}`, null, { platos: L.length - fuera, valor: val ?? null, ...(sinP ? { sin_precio: sinP } : {}), ...(ret.length ? { retenidos: ret.length } : {}) });
    return null;
  });
  return r.ok && fuera ? { ...r, fuera, aviso: pon() } : r;
}

/* ── Categoría: crear o guardar, mostrar u ocultar, ordenar, quitar (sus platos pasan a otra) ── */
export async function categoriaGuardar(negocio: string, secId: string, p: { name: string; en: string; avail: string; av: unknown; visible: boolean }): Promise<Res & { id?: string }> {
  const nuevo = secId === "new";
  if (!nuevo && !ID.test(secId)) return no("Esa categoría no existe.", "That category doesn’t exist.");
  const name = txt(p?.name, 40), en = txt(p?.en, 40), avail = p?.avail === "own" ? "own" : "siempre", av = avail === "own" ? avOk(p?.av) : null;
  if (name.length < 2) return no("Escribe el nombre de la categoría.", "Write the category name.");
  if (avail === "own" && !av) return no("Elige al menos un día.", "Pick at least one day.");
  return hacer(negocio, async (c, a) => {
    const b = a.negocio.id;
    const mod = await moduloDe(c, b);
    if ((await c.query(`select 1 from item_sections where business_id = $1 and module = $4 and removed_at is null and lower(name->>'es') = lower($2) and id::text <> $3`, [b, name, secId, mod])).rowCount)
      return no("Ya tienes una categoría con ese nombre.", "You already have a category with that name.");
    let id = secId;
    // nosemgrep: tolatino-sql-con-texto-interpolado — mod sale de moduloDe(): «menu» o «shop», nada más
    if (nuevo) id = (await c.query<{ id: string }>(`insert into item_sections (business_id, name, avail, av, visible, sort, module) values ($1, $2::jsonb, $3, $4::jsonb, $5, (select coalesce(max(sort), 0) + 1 from item_sections where business_id = $1), '${mod}') returning id::text`,
      [b, JSON.stringify({ es: name, en }), avail, av ? JSON.stringify(av) : null, p?.visible !== false])).rows[0]!.id;
    else if (!(await c.query(`update item_sections set name = $3::jsonb, avail = $4, av = $5::jsonb, visible = $6, updated_at = now() where id = $2::bigint and business_id = $1 and removed_at is null`,
      [b, secId, JSON.stringify({ es: name, en }), avail, av ? JSON.stringify(av) : null, p?.visible !== false])).rowCount) return no("Esa categoría ya no existe.", "That category no longer exists.");
    await auditar(c, a, nuevo ? "menu.categoria.agregar" : "menu.categoria.editar", null, { categoria: name });
    return { ok: true, id } as Res & { id: string };
  });
}
export async function categoriaVisible(negocio: string, secId: string, visible: boolean): Promise<Res> {
  if (!ID.test(secId)) return no("Esa categoría no existe.", "That category doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    if (!(await c.query(`update item_sections set visible = $3, updated_at = now() where id = $2::bigint and business_id = $1 and removed_at is null`, [a.negocio.id, secId, !!visible])).rowCount) return no("Esa categoría ya no existe.", "That category no longer exists.");
    await auditar(c, a, visible ? "menu.categoria.mostrar" : "menu.categoria.ocultar", null, { categoria: secId });
    return null;
  });
}
export async function categoriaMover(negocio: string, secId: string, dir: number): Promise<Res> {
  if (!ID.test(secId)) return no("Esa categoría no existe.", "That category doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const L = (await c.query<{ id: string }>(`select id::text from item_sections where business_id = $1 and module = $2 and removed_at is null order by sort, item_sections.id for update`, [a.negocio.id, await moduloDe(c, a.negocio.id)])).rows.map((x) => x.id);
    const i = L.indexOf(secId), j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= L.length) return null;
    [L[i], L[j]] = [L[j]!, L[i]!];
    for (let k = 0; k < L.length; k++) await c.query(`update item_sections set sort = $2 where id = $1::bigint`, [L[k], k]);
    return null;
  });
}
export async function categoriaQuitar(negocio: string, secId: string, pasarA: string | null): Promise<Res> {
  if (!ID.test(secId)) return no("Esa categoría no existe.", "That category doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const b = a.negocio.id;
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from items where section_id = $1::bigint and business_id = $2 and removed_at is null`, [secId, b])).rows[0]!.n;
    if (n) {
      if (!pasarA || !ID.test(pasarA) || pasarA === secId || !(await c.query(`select 1 from item_sections where id = $1::bigint and business_id = $2 and removed_at is null`, [pasarA, b])).rowCount)
        return no("Elige a qué categoría pasan sus platos.", "Pick which category its items move to.");
      await c.query(`update items set section_id = $1::bigint, updated_at = now() where section_id = $2::bigint and business_id = $3 and removed_at is null`, [pasarA, secId, b]);
    }
    if (!(await c.query(`update item_sections set removed_at = now() where id = $1::bigint and business_id = $2 and removed_at is null`, [secId, b])).rowCount) return no("Esa categoría ya no existe.", "That category no longer exists.");
    await auditar(c, a, "menu.categoria.quitar", { categoria: secId, platos: n }, { pasan_a: pasarA });
    return null;
  });
}

type OpcionIn = { es: string; en: string; p: string | number; on: boolean; dietary?: Dietary; max?: number; sub?: string | null };
const leerOpcion = (t: unknown) => leerDinero(t, LIM_NUM.opcion);
const opcionesDe = (o: unknown) => (Array.isArray(o) ? (o as OpcionIn[]) : []).map((x) => ({ es: txt(x?.es, 40), en: txt(x?.en, 40), cents: numeroDe(x?.p, leerOpcion, 0), on: x?.on !== false, dietary: x?.dietary === undefined ? undefined : leerDietary(x.dietary), max: x?.max, sub: x?.sub })).filter((x) => x.es).slice(0, 30);
const opcionMal = (o: unknown) => primerMal(...(Array.isArray(o) ? (o as OpcionIn[]) : []).filter((x) => txt(x?.es, 40)).map((x) => [x?.p, leerOpcion] as const));

/* ── Grupo de opciones: crear o guardar (con los platos que lo usan), agotar una opción, duplicar, quitar ── */
export async function grupoGuardar(negocio: string, grpId: string, p: { es: string; en: string; req: boolean; max: number; o: OpcionIn[]; use: string[]; sug?: { item: string; g: number } | null }, confirmado?: CambioPrecio[] | null): Promise<Res & { id?: string }> {
  const nuevo = grpId === "new";
  if (!nuevo && !ID.test(grpId)) return no("Ese grupo no existe.", "That group doesn’t exist.");
  const es = txt(p?.es, 40), en = txt(p?.en, 40);
  const opts = opcionesDe(p?.o);
  // C-6 (reglas 2 y 4) · Lo que una opción lleva se comprueba igual que lo del plato.
  for (const o of opts) { const x = o.dietary && contradiceTexto(o.dietary); if (x) return no(`«${o.es}»: ${x.es}`, `“${o.en || o.es}”: ${x.en}`); }
  if (es.length < 2) return no("Escribe el nombre del grupo.", "Write the group name.");
  const malO = opcionMal(p?.o);
  if (malO) return no(malO.es, malO.en);
  if (!opts.length) return no("Agrega al menos una opción con nombre.", "Add at least one named option.");
  const use = [...new Set((Array.isArray(p?.use) ? p.use : []).filter((x) => ID.test(String(x))))];
  return hacer(negocio, async (c, a) => {
    const b = a.negocio.id;
    // Porción C, regla 8 · Un grupo que viene de las opciones de un sugerido: el precio de CADA opción lo escribe el dueño (0 si no cuesta más). Uno en blanco no se
    // guarda como gratis: una talla grande saldría al precio de la chica.
    const sug = nuevo && p?.sug ? p.sug : null;
    if (sug && (!ID.test(String(sug.item)) || !Number.isInteger(sug.g) || sug.g < 0 || sug.g > 9)) return no("Esas opciones ya no están.", "Those options are gone.");
    if (sug && p.o.some((o) => txt(o?.es, 40) && !/\d/.test(String(o?.p ?? "")))) return no("Pon el precio de cada opción. Si no cuesta más, escribe 0.", "Set the price of each option. If it costs nothing extra, type 0.");
    if (sug && !(await c.query(`select 1 from items i join service_templates t on t.id = i.template_id and t.module <> 'svc' where i.id = $1::bigint and i.business_id = $2 and i.removed_at is null and t.opts->($3::int) is not null
      and not coalesce((t.opts->($3::int)->>'talla')::boolean, false)`, [sug.item, b, sug.g])).rowCount) return no("Esas opciones ya no están.", "Those options are gone.");
    if (!nuevo) {
      // Una opción ya guardada (por su nombre; si cambió el nombre, por su lugar entre las que quedan sueltas) que cambia diez veces o más se confirma.
      const viejas = (await c.query<{ o: { es: string; cents: number }[] }>(`select options as o from option_groups where id = $2::bigint and business_id = $1 and removed_at is null for update`, [b, grpId])).rows[0]?.o ?? [];
      const era = parejas(opts, viejas, (o) => o.es);
      const pide = pideConfirmar(opts.map((o, i) => ({ campo: `opcion:${i}`, nombre: { es: o.es, en: o.en || o.es }, antes: era[i]?.cents, ahora: o.cents })), confirmado);
      if (pide) return pide;
    }
    // C-6 (0852) · Cuántas veces y qué grupo abre: solo con menu_completo encendido. Apagado, o si no llega (una pestaña de antes), la opción conserva lo que tenía; nunca se borra callado.
    const completo = (await c.query<{ on: boolean }>(`select enabled as on from feature_flags where key = 'menu_completo'`)).rows[0]?.on === true;
    type Op = { es: string; en: string; cents: number; on: boolean; dietary?: Dietary; max?: number; sub?: string };
    const antes = nuevo ? [] : (await c.query<{ o: Op[] }>(`select options as o from option_groups where id = $2::bigint and business_id = $1 and removed_at is null for update`, [b, grpId])).rows[0]?.o ?? [];
    // Lo anterior de cada opción: la del mismo nombre (dos iguales, en su orden); si se renombró y siguen siendo las mismas, la de su puesto. De esa, un «no lleva» no pasa a otro nombre.
    const usada = new Set<number>(), deNombre = opts.map((o) => { const i = antes.findIndex((x, k) => !usada.has(k) && x.es === o.es); if (i >= 0) usada.add(i); return i; });
    const lista: Op[] = opts.map((o, j) => {
      const k = deNombre[j]!, w = antes.length === opts.length && !usada.has(j) ? antes[j] : undefined;
      const v = k >= 0 ? antes[k] : w && { ...w, dietary: Object.fromEntries(Object.entries(w.dietary ?? {}).filter(([, x]) => x === "si")) as Dietary }, d = o.dietary ?? v?.dietary, sub = completo && o.sub !== undefined ? (o.sub && ID.test(String(o.sub)) ? String(o.sub) : undefined) : v?.sub;
      const veces = completo && o.max !== undefined ? Math.max(1, Math.min(20, Math.round(Number(o.max) || 1))) : v?.max ?? 1;
      return { es: o.es, en: o.en, cents: o.cents, on: o.on, ...(d && Object.keys(d).length ? { dietary: d } : {}), ...(sub ? { sub } : veces > 1 ? { max: veces } : {}) };
    });
    const max = Math.max(1, Math.min(20, Math.round(Number(p?.max) || 1), lista.reduce((n, o) => n + (o.max ?? 1), 0)));
    if (completo && lista.some((o) => o.sub) && (lista.some((o) => o.sub === grpId) || (await c.query<{ n: number }>(`select count(distinct g.id)::int as n from option_groups g where g.business_id = $1 and g.removed_at is null and g.id = any($2::bigint[]) and not jsonb_path_exists(g.options, '$[*].sub')`,
      [b, lista.flatMap((o) => (o.sub ? [o.sub] : []))])).rows[0]!.n !== new Set(lista.flatMap((o) => (o.sub ? [o.sub] : []))).size || (!nuevo && (await c.query(`select 1 from option_groups where business_id = $1 and removed_at is null and jsonb_path_exists(options, '$[*] ? (@.sub == $yo)', jsonb_build_object('yo', $2::text)) limit 1`, [b, grpId])).rowCount)))
      return no("Ese grupo no se puede abrir desde una opción: es un solo paso. Elige otro.", "That group cannot open from an option: it is one step only. Pick another.");
    let id = grpId;
    if (nuevo) id = (await c.query<{ id: string }>(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, $2::jsonb, $3, $4, $5::jsonb) returning id::text`, [b, JSON.stringify({ es, en }), !!p?.req, max, JSON.stringify(lista)])).rows[0]!.id;
    else if (!(await c.query(`update option_groups set name = $3::jsonb, required = $4, max_pick = $5, options = $6::jsonb, updated_at = now() where id = $2::bigint and business_id = $1 and removed_at is null`,
      [b, grpId, JSON.stringify({ es, en }), !!p?.req, max, JSON.stringify(lista)])).rowCount) return no("Ese grupo ya no existe.", "That group no longer exists.");
    // Los platos que lo usan: se agrega al final de los que lo empiezan a usar; se quita de los que ya no.
    await c.query(`update items set group_ids = array_append(group_ids, $2::bigint), updated_at = now() where business_id = $1 and removed_at is null and id = any($3::bigint[]) and not ($2::bigint = any(group_ids))`, [b, id, use]);
    await c.query(`update items set group_ids = array_remove(group_ids, $2::bigint), updated_at = now() where business_id = $1 and removed_at is null and not (id = any($3::bigint[])) and $2::bigint = any(group_ids)`, [b, id, use]);
    await auditar(c, a, nuevo ? "menu.grupo.agregar" : "menu.grupo.editar", null, { grupo: es, opciones: opts.length, platos: use.length });
    return { ok: true, id } as Res & { id: string };
  });
}
export async function grupoOpcion(negocio: string, grpId: string, idx: number, on: boolean): Promise<Res> {
  if (!ID.test(grpId) || !Number.isInteger(idx) || idx < 0 || idx > 29) return no("Esa opción no existe.", "That option doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const r = (await c.query(`update option_groups set options = jsonb_set(options, array[$3::text, 'on'], to_jsonb($4::boolean)), updated_at = now()
                               where id = $2::bigint and business_id = $1 and removed_at is null and jsonb_array_length(options) > $3 returning id`, [a.negocio.id, grpId, idx, !!on])).rowCount;
    if (!r) return no("Esa opción ya no existe.", "That option no longer exists.");
    await auditar(c, a, on ? "menu.opcion.activar" : "menu.opcion.agotar", null, { grupo: grpId, opcion: idx });
    return null;
  });
}
export async function grupoDuplicar(negocio: string, grpId: string): Promise<Res & { id?: string }> {
  if (!ID.test(grpId)) return no("Ese grupo no existe.", "That group doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const r = (await c.query<{ id: string }>(`insert into option_groups (business_id, name, required, max_pick, options)
       select business_id, jsonb_set(name, '{es}', to_jsonb(left(name->>'es' || ' (copia)', 40))), required, max_pick, options from option_groups where id = $2::bigint and business_id = $1 and removed_at is null returning id::text`, [a.negocio.id, grpId])).rows[0];
    if (!r) return no("Ese grupo ya no existe.", "That group no longer exists.");
    return { ok: true, id: r.id } as Res & { id: string };
  });
}
export async function grupoQuitar(negocio: string, grpId: string): Promise<Res> {
  if (!ID.test(grpId)) return no("Ese grupo no existe.", "That group doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const b = a.negocio.id;
    if (!(await c.query(`update option_groups set removed_at = now() where id = $2::bigint and business_id = $1 and removed_at is null`, [b, grpId])).rowCount) return no("Ese grupo ya no existe.", "That group no longer exists.");
    await c.query(`update items set group_ids = array_remove(group_ids, $2::bigint), updated_at = now() where business_id = $1 and $2::bigint = any(group_ids)`, [b, grpId]);
    // C-6 (0852) · Las opciones que lo abrían dejan de abrirlo: con el paso roto no se podrían ni elegir ni volver a guardar.
    await c.query(`update option_groups g set options = (select jsonb_agg(case when e.o->>'sub' = $2::text then e.o - 'sub' else e.o end order by e.n) from jsonb_array_elements(g.options) with ordinality e(o, n))
      where g.business_id = $1 and g.removed_at is null and jsonb_path_exists(g.options, '$[*] ? (@.sub == $yo)', jsonb_build_object('yo', $2::text))`, [b, grpId]);
    await auditar(c, a, "menu.grupo.quitar", { grupo: grpId }, null);
    return null;
  });
}

/* ── Horarios: pausa, tiempo extra, último pedido, aviso de pocos ── */
export async function menuAjustes(negocio: string, p: { pause?: string | null; busy?: number; last?: number; low?: number; alergias?: boolean }): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    const b = a.negocio.id;
    await c.query(`insert into menu_settings (business_id) values ($1) on conflict do nothing`, [b]);
    if (p && "pause" in p) {
      const k = p.pause;
      if (k === null) await c.query(`update menu_settings set pause_until = null, pause_kind = null, updated_at = now() where business_id = $1`, [b]);
      else if (k === "15" || k === "30" || k === "60") await c.query(`update menu_settings set pause_until = now() + make_interval(mins => $2), pause_kind = $3, updated_at = now() where business_id = $1`, [b, Number(k), k]);
      else if (k === "dia") await c.query(
        `update menu_settings set pause_until = (date_trunc('day', now() at time zone (select c.timezone from cities c join businesses x on x.city_id = c.id where x.id = $1)) + interval '30 hours') at time zone (select c.timezone from cities c join businesses x on x.city_id = c.id where x.id = $1),
                pause_kind = 'dia', updated_at = now() where business_id = $1`, [b]);
      else return no("Elige por cuánto.", "Pick how long.");
    }
    if (p && "busy" in p) { if (![0, 10, 20, 30].includes(Number(p.busy))) return no("Elige el tiempo extra.", "Pick the extra time."); await c.query(`update menu_settings set busy_min = $2, updated_at = now() where business_id = $1`, [b, Number(p.busy)]); }
    if (p && "last" in p) { if (![0, 15, 30, 45].includes(Number(p.last))) return no("Elige el último pedido.", "Pick the last order time."); await c.query(`update menu_settings set last_min = $2, updated_at = now() where business_id = $1`, [b, Number(p.last)]); }
    if (p && "low" in p) { if (![0, 2, 3, 5].includes(Number(p.low))) return no("Elige cuándo avisarte.", "Pick when to alert you."); await c.query(`update menu_settings set low_alert = $2, updated_at = now() where business_id = $1`, [b, Number(p.low)]); }
    if (p && "alergias" in p) { if (typeof p.alergias !== "boolean") return no("Elige si las atiendes.", "Pick whether you take them."); await (await import("@/lib/alergia-pedido")).ponerAtiendeAlergias(c, b, p.alergias); }
    await auditar(c, a, "menu.ajustes", null, p ?? null);
    return null;
  });
}
