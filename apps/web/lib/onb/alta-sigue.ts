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
  return [...p, ...(a.length ? a : await sigueCatalogo(negocio)), ...cobro];
}
async function sigueCobro(negocio: string): Promise<Sigue[]> {
  const b = (await db().query<{ cat: string; mods: string[] | null }>(`select category_id as cat, modules_on as mods from businesses where id = $1`, [negocio])).rows[0];
  if (!b || !loQueCobra(b.cat, b.mods ?? []).length) return [];
  const ok = await cuentaActiva(negocio);
  return ok || pasarela.modo() !== "apagado" ? [{ k: "cobro", ok, href: `/panel/${negocio}/cobros` }] : [];
}
