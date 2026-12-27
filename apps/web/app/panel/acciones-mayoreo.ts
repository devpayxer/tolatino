"use server";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · Mayoreo en el panel. La caja de cada producto y los ajustes: miembro con «Lo que vendes» (parte cat). El pedido:
   miembro con «Hoy y pedidos» (parte ord). Lo que devuelve dinero (cancelar y «faltó algo») pide además ser dueño o llevar los pagos, como en Tiendas. Mismo
   sitio, el servidor decide (lib/mayoreo.ts) y cada cambio deja su línea en la auditoría, en la misma transacción. */
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { leerDecimal, leerDinero, leerEntero, pideConfirmar } from "@/lib/dinero-comun";
import { CAJAS_MAX, DESDE_CAJAS, EMPAQUES, leerEscalones, PRECIO_CAJA, TRAE_CAJA, type Escalon } from "@/lib/mayoreo-comun";
import { cancelarMayoreoNegocio, errorMayoreo, faltoMayoreo, pasoMayoreo, proponerMenos, reglasMayoreo, type AjustesMayoreo, type PasoMayoreo } from "@/lib/mayoreo";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { llevaCobros } from "@/lib/sin-cobros";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const SIN_DINERO = no("Esto devuelve dinero al cliente: lo hace el dueño o quien lleva los pagos.", "This refunds the client: the owner or whoever handles payments does it.");
const NO_ESTA = no("Ese producto no existe.", "That item doesn’t exist.");
const entrar = async (id: unknown, parte: "cat" | "ord"): Promise<Acceso | null> => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, parte) : null);
const conDinero = (a: Acceso, parte: "pay") => a.kind === "owner" || a.partes.includes("all") || a.partes.includes(parte);
const auditar = (c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) =>
  c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
const guardar = async (fn: (c: PoolClient) => Promise<Res>): Promise<Res> => { try { return await tx(fn); } catch (e) { const m = errorMayoreo(e); if (m) return { ok: false, mensaje: m }; throw e; } };

export async function mayoreoGuardarAjustes(negocio: string, p: AjustesMayoreo & { leido?: boolean }): Promise<Res> {
  const a = await entrar(negocio, "cat");
  if (!a) return SIN_ACCESO;
  if (!p || ![p.on, p.soloNegocios, p.app, p.efectivo, p.tarjetaLocal].every((x) => typeof x === "boolean")) return no("No se pudo guardar. Recarga la página.", "Could not save. Reload the page.");
  if (!Number.isInteger(p.minimo) || p.minimo < 0 || p.minimo > 1000000) return no("El mínimo del pedido va de $0 a $10,000.", "The order minimum goes from $0 to $10,000.");
  if (!p.app && !p.efectivo && !p.tarjetaLocal) return no("Deja al menos una forma de pago.", "Keep at least one payment method.");
  return guardar(async (c) => {
    const r = await reglasMayoreo(c, a.negocio.id);
    if (!r?.esMayorista) return no("El mayoreo es para negocios de Mayoristas.", "Wholesale is for Wholesaler businesses.");
    // Apagar nunca se niega.
    if (p.on && !r.disponible) return no("El mayoreo todavía no está disponible en tu ciudad.", "Wholesale is not available in your city yet.");
    if (p.on && !r.on && p.leido !== true) return no("Lee primero qué pasa con lo que nadie recoge.", "First read what happens with orders nobody picks up.");
    await c.query(`insert into mayoreo_settings (business_id, city_id, enabled, min_cents, solo_negocios, paga_app, local_efectivo, local_tarjeta, updated_by) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid)
      on conflict (business_id) do update set enabled = excluded.enabled, min_cents = excluded.min_cents, solo_negocios = excluded.solo_negocios, paga_app = excluded.paga_app, local_efectivo = excluded.local_efectivo, local_tarjeta = excluded.local_tarjeta,
        updated_by = excluded.updated_by, updated_at = now()`, [a.negocio.id, a.negocio.city_id, p.on, p.minimo, p.soloNegocios, p.app, p.efectivo, p.tarjetaLocal, a.yo.id]);
    await auditar(c, a, "mayoreo.ajustes", { on: r.on, minimo: r.minimo, soloNegocios: r.soloNegocios, app: r.app, efectivo: r.efectivo, tarjetaLocal: r.tarjetaLocal }, { on: p.on, minimo: p.minimo, soloNegocios: p.soloNegocios, app: p.app, efectivo: p.efectivo, tarjetaLocal: p.tarjetaLocal, ...(p.on && !r.on ? { leyo_lo_no_recogido: true } : {}) });
    return { ok: true };
  });
}

export type CajaIn = { on: boolean; empaque: string; trae: string; unidad: { es: string; en: string }; sueltas: boolean; min: number; escalones: { n: string; c: string }[] /* lo escrito */; confirmado?: unknown };
const palabra = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F<>]/g, " ").replace(/\s+/g, " ").trim() : "");
export async function mayoreoGuardarProducto(negocio: string, itemId: string, p: CajaIn): Promise<Res> {
  const a = await entrar(negocio, "cat");
  if (!a) return SIN_ACCESO;
  if (!/^\d{1,18}$/.test(String(itemId ?? ""))) return NO_ESTA;
  return guardar(async (c) => {
    const r = await reglasMayoreo(c, a.negocio.id);
    if (!r?.esMayorista) return no("El mayoreo es para negocios de Mayoristas.", "Wholesale is for Wholesaler businesses.");
    const it = (await c.query<{ name: { es: string }; cents: number }>(`select name, price_cents as cents from items where id = $1::bigint and business_id = $2 and module = 'shop' and removed_at is null for update`, [itemId, a.negocio.id])).rows[0];
    if (!it) return NO_ESTA;
    const antes = (await c.query(`select enabled, empaque, trae::float as trae, unidad, sueltas, min_cajas, escalones from item_mayoreo where item_id = $1::bigint`, [itemId])).rows[0] ?? null;
    if (p?.on !== true) { // Apagar nunca se niega: deja su caja guardada para cuando la encienda otra vez.
      if (!antes?.enabled) return { ok: true };
      await c.query(`update item_mayoreo set enabled = false, updated_by = $2::uuid, updated_at = now() where item_id = $1::bigint`, [itemId, a.yo.id]);
      await auditar(c, a, "mayoreo.producto", { item: it.name.es, ...antes }, { item: it.name.es, enabled: false });
      return { ok: true };
    }
    if (!r.disponible) return no("El mayoreo todavía no está disponible en tu ciudad.", "Wholesale is not available in your city yet.");
    const es = palabra(p.unidad?.es), en = palabra(p.unidad?.en) || es, tr = leerDecimal(p.trae, TRAE_CAJA);
    if (!(EMPAQUES as readonly string[]).includes(p.empaque)) return no("Elige cómo viene: caja, saco, bulto, cubeta o paleta.", "Choose how it comes: case, sack, bundle, bucket or pallet.");
    if (!tr.ok) return { ok: false, mensaje: tr.msg };
    const trae = tr.v;
    if (!es || es.length > 24 || en.length > 24) return no("Di de qué: latas, libras, botellas (hasta 24 letras).", "Say of what: cans, pounds, bottles (up to 24 characters).");
    if (!Number.isInteger(p.min) || p.min < 1 || p.min > CAJAS_MAX) return no(`El mínimo es de 1 a ${CAJAS_MAX}.`, `The minimum is 1 to ${CAJAS_MAX}.`);
    const L: Escalon[] = [];
    for (const x of Array.isArray(p.escalones) ? p.escalones : []) {
      const n = leerEntero(x?.n, DESDE_CAJAS), k = leerDinero(x?.c, PRECIO_CAJA);
      if (!n.ok) return { ok: false, mensaje: n.msg };
      if (!k.ok) return { ok: false, mensaje: k.msg };
      L.push({ n: n.v, c: k.v });
    }
    const E = leerEscalones(it.cents, p.min, L);
    if (!E.ok) return { ok: false, mensaje: E.msg };
    const viejos = (antes?.escalones ?? []) as Escalon[], pide = pideConfirmar(E.escalones.map((x, i) => ({ campo: `escalon${i + 1}`, nombre: { es: `Precio ${i + 1}`, en: `Price ${i + 1}` }, antes: viejos[i]?.c, ahora: x.c })), p.confirmado); // diez veces o más: se confirma
    if (pide) return pide;
    await c.query(`insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, sueltas, min_cajas, escalones, updated_by) values ($1::bigint, $2, $3, true, $4, $5, $6::jsonb, $7, $8, $9::jsonb, $10::uuid)
      on conflict (item_id) do update set enabled = true, empaque = excluded.empaque, trae = excluded.trae, unidad = excluded.unidad, sueltas = excluded.sueltas, min_cajas = excluded.min_cajas, escalones = excluded.escalones, updated_by = excluded.updated_by, updated_at = now()`,
      [itemId, a.negocio.id, a.negocio.city_id, p.empaque, trae, JSON.stringify({ es, en }), p.sueltas === true, p.min, JSON.stringify(E.escalones), a.yo.id]);
    await auditar(c, a, "mayoreo.producto", antes && { item: it.name.es, ...antes }, { item: it.name.es, enabled: true, empaque: p.empaque, trae, unidad: { es, en }, sueltas: p.sueltas === true, min_cajas: p.min, escalones: E.escalones });
    return { ok: true };
  });
}

const r2 = (r: { ok: true } | { ok: false; msg: { es: string; en: string } }): Res => (r.ok ? { ok: true } : { ok: false, mensaje: r.msg });
export async function mayoreoPaso(negocio: string, numero: string, paso: PasoMayoreo, sabe = false): Promise<Res> {
  const a = await entrar(negocio, "ord");
  if (!a) return SIN_ACCESO;
  if (!["aceptar", "rechazar", "armar", "listo", "salio", "entregado"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  const r = await pasoMayoreo(a.negocio.id, String(numero ?? ""), paso, a.yo.id, (c) => auditar(c, a, `mayoreo.${paso}`, null, { numero, ...(sabe === true ? { sabia_sin_recoger: true } : {}) }), sabe === true);
  if (r.ok && r.cobro === "rechazada" && !llevaCobros(a)) return no("El pago no se confirmó: el pedido no quedó en pie. No lo armes.", "The payment was not confirmed: the order did not go through. Do not pack it.");
  if (r.ok && r.cobro === "rechazada") return no("La tarjeta del cliente no se dejó cobrar: el pedido no quedó en pie. No lo armes.", "The client’s card could not be charged: the order did not go through. Do not pack it.");
  return r2(r);
}
export async function mayoreoMenos(negocio: string, numero: string, hay: { linea: string; q: number }[], sabe = false): Promise<Res> {
  const a = await entrar(negocio, "ord");
  return a ? r2(await proponerMenos(a.negocio.id, String(numero ?? ""), hay, a.yo.id, (c) => auditar(c, a, "mayoreo.menos", null, { numero, hay, ...(sabe === true ? { sabia_sin_recoger: true } : {}) }), sabe === true)) : SIN_ACCESO;
}
export async function mayoreoFalto(negocio: string, numero: string, linea: string, cajas: number, aparte = 0): Promise<Res> {
  const a = await entrar(negocio, "ord");
  if (!a) return SIN_ACCESO;
  if (!conDinero(a, "pay")) return SIN_DINERO;
  return r2(await faltoMayoreo(a.negocio.id, String(numero ?? ""), String(linea ?? ""), cajas, a.yo.id, (c) => auditar(c, a, "mayoreo.falto", null, { numero, linea, cajas, aparte }), Number(aparte)));
}
export async function mayoreoCancelar(negocio: string, numero: string, motivo: string): Promise<Res> {
  const a = await entrar(negocio, "ord");
  if (!a) return SIN_ACCESO;
  if (!conDinero(a, "pay")) return SIN_DINERO;
  return r2(await cancelarMayoreoNegocio(a.negocio.id, String(numero ?? ""), String(motivo ?? ""), a.yo.id, (c) => auditar(c, a, "mayoreo.cancelar", null, { numero, motivo })));
}
