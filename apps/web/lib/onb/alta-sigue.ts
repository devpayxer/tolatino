import { cuentaActiva } from "../cuenta-activa";
import { loQueCobra } from "../cobros-modulos";
import { db } from "../db";
import { pasarela } from "../pagos/pasarela";
import { loQueSigue } from "./alta-auto";
import type { Sigue } from "./alta-auto-comun";
import { faltaViajes } from "../viajes-falta";
import { sigueCatalogo, siguePermiso } from "./alta-catalogo";
import { especialidadPanel } from "../especialidad-servicio";

/* «Lo que sigue» de un negocio recién publicado, al publicar y al volver a abrir la pantalla: el permiso que falte (CA-7a); lo de Auto por familia, o el
   precio de lo que creó el alta (CA-5); y conectar la cuenta de cobro si algo de lo suyo se cobra en la app (IV, POR-7; con To'Latino sin cobros, no). */
export async function sigueDe(negocio: string): Promise<Sigue[]> {
  const v = await faltaViajes(negocio); // TR-2 · Transporte tiene su lista entera (permisos, precio, horas, asientos)
  if (v) return [...v, ...await sigueCobro(negocio)];
  const [p, a, cobro] = [await siguePermiso(negocio), await loQueSigue(negocio), await sigueCobro(negocio)];
  return [...(await sigueRevision(negocio)), ...p, ...(await sigueEspecialidad(negocio)), ...(a.length ? a : await sigueCatalogo(negocio)), ...cobro];
}
/* Lo que el negocio tiene guardado, en una sola lectura. COM-38 · Se puede publicar sin platos, pero se dice: mientras no haya ninguno, el primer paso es el menú; con uno ya guardado manda «Pon el
   precio» (sigueCatalogo) o lo que está en revisión. 1146 (IX) · Lo que escribió a mano y se guardó oculto hasta revisarlo: lo lee al publicar, con cómo seguir. */
async function sigueRevision(negocio: string): Promise<Sigue[]> {
  const r = (await db().query<{ menu: boolean; L: string[] | null }>(
    `select b.category_id = 'NEG-FOOD' and not coalesce(bool_or(i.module = 'menu' and not i.is_extra), false) as menu, array_agg(i.name->>'es' order by v.id) filter (where v.id is not null) as "L"
       from businesses b left join items i on i.business_id = b.id and i.removed_at is null left join item_text_reviews v on v.item_id = i.id and v.business_id = b.id and v.estado = 'abierta' and v.grado = 'claro'
      where b.id = $1 group by b.id`, [negocio])).rows[0], L = r?.L ?? [];
  return [...(L[0] ? [{ k: "revision" as const, ok: false, n: L.length, href: `/panel/${negocio}/vendes`, que: { es: `«${L[0]}»${L.length > 1 ? ` y ${L.length - 1} más` : ""}`, en: `“${L[0]}”${L.length > 1 ? ` and ${L.length - 1} more` : ""}` } }] : []),
    ...(r?.menu ? [{ k: "menu" as const, ok: false, href: `/panel/${negocio}/vendes/menu` }] : [])];
}
/* S-91 · Lo que escribió él y todavía no dice de qué especialidad es. */
async function sigueEspecialidad(negocio: string): Promise<Sigue[]> {
  const n = (await especialidadPanel(negocio)).faltan.length;
  return n ? [{ k: "especialidad", ok: false, n, href: `/panel/${negocio}/vendes/servicios?det=esp:lista` }] : [];
}
async function sigueCobro(negocio: string): Promise<Sigue[]> {
  const b = (await db().query<{ cat: string; mods: string[] | null }>(`select category_id as cat, modules_on as mods from businesses where id = $1`, [negocio])).rows[0];
  if (!b || !loQueCobra(b.cat, b.mods ?? []).length) return [];
  const ok = await cuentaActiva(negocio);
  return ok || pasarela.modo() !== "apagado" ? [{ k: "cobro", ok, href: `/panel/${negocio}/cobros` }] : [];
}
