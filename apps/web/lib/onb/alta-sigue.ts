import { cuentaActiva } from "../cuenta-activa";
import { loQueCobra } from "../cobros-modulos";
import { db } from "../db";
import { pasarela } from "../pagos/pasarela";
import { loQueSigue } from "./alta-auto";
import type { Sigue } from "./alta-auto-comun";
import { faltaViajes } from "../viajes-falta";
import { sigueCatalogo, siguePermiso } from "./alta-catalogo";

/* «Lo que sigue» de un negocio recién publicado, al publicar y al volver a abrir la pantalla: el permiso que falte (CA-7a); lo de Auto por familia, o el
   precio de lo que creó el alta (CA-5); y conectar la cuenta de cobro si algo de lo suyo se cobra en la app (IV, POR-7; con To'Latino sin cobros, no). */
export async function sigueDe(negocio: string): Promise<Sigue[]> {
  const v = await faltaViajes(negocio); // TR-2 · Transporte tiene su lista entera (permisos, precio, horas, asientos)
  if (v) return [...v, ...await sigueCobro(negocio)];
  const [p, a, cobro] = [await siguePermiso(negocio), await loQueSigue(negocio), await sigueCobro(negocio)];
  return [...(await sigueRevision(negocio)), ...p, ...(await sigueMenu(negocio)), ...(a.length ? a : await sigueCatalogo(negocio)), ...cobro];
}
/* COM-38 · Se puede publicar sin platos, pero se dice: mientras no haya ninguno, el primer paso es el menú. Con uno ya guardado manda «Pon el precio» (sigueCatalogo) o lo que está en revisión. */
async function sigueMenu(negocio: string): Promise<Sigue[]> {
  const v = (await db().query(`select 1 from businesses b where b.id = $1 and b.category_id = 'NEG-FOOD' and not exists (select 1 from items i where i.business_id = b.id and i.module = 'menu' and i.removed_at is null and not i.is_extra)`, [negocio])).rowCount;
  return v ? [{ k: "menu", ok: false, href: `/panel/${negocio}/vendes/menu` }] : [];
}
/* 1146 (IX) · Lo que escribió a mano y se guardó oculto hasta revisarlo: lo lee al publicar, con cómo seguir. */
async function sigueRevision(negocio: string): Promise<Sigue[]> {
  const L = (await db().query<{ n: string }>(`select i.name->>'es' as n from item_text_reviews v join items i on i.id = v.item_id where v.business_id = $1 and v.estado = 'abierta' and v.grado = 'claro' and i.removed_at is null order by v.id`, [negocio])).rows;
  if (!L[0]) return [];
  return [{ k: "revision", ok: false, n: L.length, href: `/panel/${negocio}/vendes`, que: { es: `«${L[0].n}»${L.length > 1 ? ` y ${L.length - 1} más` : ""}`, en: `“${L[0].n}”${L.length > 1 ? ` and ${L.length - 1} more` : ""}` } }];
}
async function sigueCobro(negocio: string): Promise<Sigue[]> {
  const b = (await db().query<{ cat: string; mods: string[] | null }>(`select category_id as cat, modules_on as mods from businesses where id = $1`, [negocio])).rows[0];
  if (!b || !loQueCobra(b.cat, b.mods ?? []).length) return [];
  const ok = await cuentaActiva(negocio);
  return ok || pasarela.modo() !== "apagado" ? [{ k: "cobro", ok, href: `/panel/${negocio}/cobros` }] : [];
}
