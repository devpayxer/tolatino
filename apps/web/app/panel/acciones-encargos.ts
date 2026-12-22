"use server";
/* P-2 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos del panel (Comida y Tiendas): la regla de cada producto (anticipación, paquete, mínimo y hasta 2 campos)
   y los ajustes del negocio (cupo por día, hasta cuántos días adelante y efectivo). Como el menú: mismo sitio, miembro con «Lo que vendes» (parte cat), datos
   revisados aquí y una línea en la auditoría, en la misma transacción. Cambiarlos no toca los encargos ya hechos: guardan su copia. */
import { notaLinea } from "@/lib/nota-linea";
import { mismoOrigen } from "@/lib/cuenta";
import { cfgSql } from "@/lib/config";
import { tx } from "@/lib/db";
import { CAMPOS_MAX, PAQUETES, TOPE_TEXTO_MAX, type CampoEncargo } from "@/lib/encargos-comun";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { PoolClient } from "pg";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const entero = (v: unknown, a: number, z: number): number | null => { const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,4}$/.test(v.trim()) ? Number(v) : NaN; return Number.isInteger(n) && n >= a && n <= z ? n : null; };

async function hacer(id: unknown, fn: (c: PoolClient, a: Acceso) => Promise<Res>): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "cat") : null;
  return a ? tx((c) => fn(c, a)) : SIN_ACCESO;
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}
type Lim = { a: number; z: number; d: number; dias: number; on: boolean; modulo: "menu" | "shop" };
/* Los topes de Configuración y los días del negocio, con el candado del negocio: el producto y los ajustes se miran uno al otro. */
async function limites(c: PoolClient, a: Acceso): Promise<Lim | null> {
  await c.query(`select 1 from businesses where id = $1 for no key update`, [a.negocio.id]);
  return (await c.query<Lim>(`select ${cfgSql("encargo_anticipacion_min")}::int as a, ${cfgSql("encargo_anticipacion_max")}::int as z, ${cfgSql("encargo_dias_max")}::int as d,
      least(coalesce((select s.dias_max from encargo_settings s where s.business_id = b.id), 30), ${cfgSql("encargo_dias_max")})::int as dias, flag_en_ciudad('productos.encargos', b.city_id) as on, case b.category_id when 'NEG-FOOD' then 'menu' else 'shop' end as modulo
      from businesses b where b.id = $1 and b.category_id in ('NEG-FOOD', 'NEG-TIENDA')`, [a.negocio.id])).rows[0] ?? null;
}
const NO_CATEGORIA = no("Los encargos son para negocios de Comida y Bebidas y para Tiendas.", "Special orders are for Food & Drink businesses and Stores.");

export type EncargoItemIn = { on: boolean; lead: number; pack: number; min: number; campos: { k?: string; tipo: "texto" | "foto"; es: string; en: string; req: boolean; tope?: number }[] };
export async function encargoGuardarItem(negocio: string, itemId: string, p: EncargoItemIn): Promise<Res> {
  if (!/^\d{1,18}$/.test(String(itemId ?? ""))) return no("Ese producto no existe.", "That item doesn’t exist.");
  return hacer(negocio, async (c, a) => {
    const L = await limites(c, a);
    if (!L) return NO_CATEGORIA;
    const it = (await c.query<{ name: { es: string }; k: string | null }>(`select name, shop_kind as k from items where id = $1::bigint and business_id = $2 and module = $3 and removed_at is null for update`, [itemId, a.negocio.id, L.modulo])).rows[0];
    if (!it) return no("Ese producto no existe.", "That item doesn’t exist.");
    const antes = (await c.query(`select enabled, lead_days, pack, min_packs, campos from item_encargo where item_id = $1::bigint`, [itemId])).rows[0] ?? null;
    if (p?.on !== true) { // Apagar nunca se niega: deja su regla guardada para cuando lo encienda otra vez.
      if (!antes?.enabled) return { ok: true };
      await c.query(`update item_encargo set enabled = false, updated_by = $2::uuid, updated_at = now() where item_id = $1::bigint`, [itemId, a.yo.id]);
      await auditar(c, a, "encargo.item", { item: it.name.es, ...antes }, { item: it.name.es, enabled: false });
      return { ok: true };
    }
    if (it.k === "plan") return no("Lo que va en plan de pagos no se vende por encargo.", "Layaway items can’t be sold as special orders.");
    if (!L.on) return no("Los encargos todavía no están disponibles en tu ciudad.", "Special orders are not available in your city yet.");
    const lead = entero(p.lead, L.a, L.z), pack = entero(p.pack, 1, 24), min = entero(p.min, 1, 20);
    if (lead == null) return no(`La anticipación es de ${L.a} a ${L.z} días.`, `Notice is ${L.a} to ${L.z} days.`);
    if (lead >= L.dias) return no(`Recibes encargos hasta ${L.dias} días adelante: la anticipación tiene que ser menor.`, `You take special orders up to ${L.dias} days ahead: the notice must be shorter.`);
    if (pack == null || !(PAQUETES as readonly number[]).includes(pack)) return no("Elige cuántos trae el paquete: 1, 6, 12 o 24.", "Pick how many come in a pack: 1, 6, 12 or 24.");
    if (min == null) return no("El mínimo es de 1 a 20 paquetes.", "The minimum is 1 to 20 packs.");
    const C = Array.isArray(p.campos) ? p.campos : [];
    if (C.length > CAMPOS_MAX) return no(`Pide hasta ${CAMPOS_MAX} datos por producto.`, `Ask for up to ${CAMPOS_MAX} details per item.`);
    const campos: CampoEncargo[] = [], usado = new Set<string>();
    for (const x of C) {
      const es = txt(x?.es, 60), en = txt(x?.en, 60) || es, tipo = x?.tipo;
      if (tipo !== "texto" && tipo !== "foto") return no("Elige si el dato es un texto o una foto.", "Choose whether the detail is text or a photo.");
      if (es.length < 2 || es.length > 40 || en.length < 2 || en.length > 40) return no("El nombre de cada dato es de 2 a 40 letras.", "Each detail’s name is 2 to 40 characters.");
      // El cliente lee este nombre: sin teléfonos, correos ni enlaces (la misma regla de la nota por línea).
      if (!notaLinea(es).ok || !notaLinea(en).ok) return no("En el nombre de un dato no van teléfonos, correos ni enlaces.", "No phone numbers, emails or links in a detail’s name.");
      const tope = tipo === "texto" ? entero(x.tope ?? 60, 1, TOPE_TEXTO_MAX) : null;
      if (tipo === "texto" && tope == null) return no(`El texto es de 1 a ${TOPE_TEXTO_MAX} letras.`, `The text is 1 to ${TOPE_TEXTO_MAX} characters.`);
      // El nombre fijo del campo no cambia al editar su etiqueta; uno nuevo toma el primero libre.
      let k = typeof x.k === "string" && /^[a-z][a-z0-9_]{0,19}$/.test(x.k) && !usado.has(x.k) ? x.k : "";
      if (!k) for (let i = 1; !k; i++) if (!usado.has(`c${i}`) && !C.some((y) => y?.k === `c${i}`)) k = `c${i}`;
      usado.add(k);
      campos.push({ k, tipo, es, en, req: x.req === true, ...(tope != null ? { tope } : {}) });
    }
    try {
      await c.query("savepoint encargo");
      await c.query(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, pack, min_packs, campos, updated_by) values ($1::bigint, $2, $3, true, $4, $5, $6, $7::jsonb, $8::uuid)
        on conflict (item_id) do update set enabled = true, lead_days = excluded.lead_days, pack = excluded.pack, min_packs = excluded.min_packs, campos = excluded.campos, updated_by = excluded.updated_by, updated_at = now()`,
        [itemId, a.negocio.id, a.negocio.city_id, lead, pack, min, JSON.stringify(campos), a.yo.id]);
    } catch (e) {
      if ((e as { hint?: string })?.hint !== "encargo_alcohol") throw e;
      await c.query("rollback to savepoint encargo");
      return no("El alcohol no se vende por encargo.", "Alcohol can’t be sold as a special order.");
    }
    await auditar(c, a, "encargo.item", antes ? { item: it.name.es, ...antes } : null, { item: it.name.es, enabled: true, lead_days: lead, pack, min_packs: min, campos });
    return { ok: true };
  });
}

export type EncargoAjustesIn = { cupoDia: number | null; diasMax: number; efectivo: boolean };
export async function encargoGuardarAjustes(negocio: string, p: EncargoAjustesIn): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    const L = await limites(c, a);
    if (!L) return NO_CATEGORIA;
    const cupo = p?.cupoDia == null ? null : entero(p.cupoDia, 1, 500), dias = entero(p?.diasMax, 1, L.d);
    if (p?.cupoDia != null && cupo == null) return no("El cupo por día es de 1 a 500, o sin tope.", "The daily limit is 1 to 500, or no limit.");
    if (dias == null) return no(`Recibe encargos hasta ${L.d} días adelante, como máximo.`, `Take special orders up to ${L.d} days ahead at most.`);
    const largo = (await c.query<{ n: number }>(`select coalesce(max(lead_days), 0)::int as n from item_encargo where business_id = $1 and enabled`, [a.negocio.id])).rows[0]!.n;
    if (dias <= largo) return no(`Tienes un producto que pide ${largo} días de anticipación: recibe encargos más adelante que eso.`, `You have an item that needs ${largo} days’ notice: take special orders further ahead than that.`);
    const antes = (await c.query(`select cap_dia, dias_max, efectivo from encargo_settings where business_id = $1`, [a.negocio.id])).rows[0] ?? null;
    const des = { cap_dia: cupo, dias_max: dias, efectivo: p?.efectivo === true };
    await c.query(`insert into encargo_settings (business_id, city_id, cap_dia, dias_max, efectivo, updated_by) values ($1, $2, $3, $4, $5, $6::uuid)
      on conflict (business_id) do update set cap_dia = excluded.cap_dia, dias_max = excluded.dias_max, efectivo = excluded.efectivo, updated_by = excluded.updated_by, updated_at = now()`,
      [a.negocio.id, a.negocio.city_id, des.cap_dia, des.dias_max, des.efectivo, a.yo.id]);
    await auditar(c, a, "encargo.ajustes", antes, des);
    return { ok: true };
  });
}
