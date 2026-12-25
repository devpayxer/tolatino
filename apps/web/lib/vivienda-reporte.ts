import "server-only";
import type { Pool, PoolClient } from "pg";
import { db } from "./db";
import { abrirCaso, type ResS } from "./soporte";
import { abrirCasoFrenada } from "./vivienda-cola";

/* 23 dic (Br-2; bienes-raices-completa.md §3 «Cree que lo discriminaron») · «Creo que me discriminaron»: un caso de Soporte de la PERSONA (tema seguridad, prioridad alta), con el negocio y la
   propiedad anotados aparte (housing_reports, 1043). Regla dura: el negocio no se entera de que hay un reporte ni de quién lo hizo; nada de aquí avisa a nadie de su equipo.
   Sobre el negocio solo se abre (o se suma a) su caso en Colas › Vivienda justa, que lo ve el equipo de To'Latino. */
export type LugarReporte = { negocio: string; nombre: string; ciudad: string; item: string | null; propiedad: { es: string; en: string } | null };
export async function lugarReporte(negocio: string, item: string | null): Promise<LugarReporte | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(negocio)) return null;
  const b = (await db().query<{ id: string; name: string; city: string }>(`select id, name, city_id as city from businesses where id = $1 and category_id = 'NEG-INMUEBLE' and status <> 'merged'`, [negocio])).rows[0];
  if (!b) return null;
  // Una propiedad de otro negocio, o que no existe, no entra: el reporte queda sobre el negocio.
  const p = item && /^\d{1,18}$/.test(item) ? (await db().query<{ id: string; name: { es: string; en: string } }>(`select id::text, name from items where id = $1::bigint and business_id = $2`, [item, b.id])).rows[0] : undefined;
  return { negocio: b.id, nombre: b.name, ciudad: b.city, item: p?.id ?? null, propiedad: p ? { es: p.name.es, en: p.name.en || p.name.es } : null };
}
export async function reportarDiscriminacion(userId: string, x: { negocio: string; item: string | null; texto: string; clave: string | null }): Promise<ResS> {
  const l = await lugarReporte(x.negocio, x.item);
  if (!l) return { ok: false, msg: { es: "Ese negocio ya no está. Escríbenos desde Ayuda y soporte.", en: "That business is gone. Write to us from Help and support." } };
  return abrirCaso({ userId, negocio: null }, { tema: "seguridad", texto: x.texto, clave: x.clave },
    { origen: "form", prioridad: "alta", resumen: `Vivienda justa · ${l.nombre}${l.propiedad ? ` · ${l.propiedad.es}` : ""}`.slice(0, 480), vivienda: { negocio: l.negocio, item: l.item, ciudad: l.ciudad } });
}
/* Dentro del candado de la persona (soporte:<cuenta>). */
export async function topeReportes(c: PoolClient, userId: string, negocio: string, max: number): Promise<{ es: string; en: string } | null> {
  const x = (await c.query<{ num: string | null; hoy: number }>(
    `select num, hoy from vivienda_tope($1::uuid, $2)`, [userId, negocio])).rows[0]!;
  if (x.num) return { es: `Ya tienes un reporte abierto sobre este negocio (${x.num}). Escribe ahí lo que falte, en Ayuda y soporte.`, en: `You already have an open report about this business (${x.num}). Add anything else there, in Help and support.` };
  return x.hoy >= max ? { es: "Hiciste muchos reportes hoy. Escribe en uno de los que ya tienes o prueba mañana.", en: "You sent many reports today. Write in one you already have or try tomorrow." } : null;
}
/* Dentro de la transacción del caso (lib/soporte.ts abrirCaso). */
export async function anotarReporte(c: PoolClient, casoId: string, v: { negocio: string; item: string | null; ciudad: string }) {
  await c.query(`insert into housing_reports (case_id, business_id, item_id, city_id) values ($1::bigint, $2, $3::bigint, $4)`, [casoId, v.negocio, v.item, v.ciudad]);
  await abrirCasoFrenada(c, v.negocio, v.ciudad);
}
/* Para el equipo, en el caso del negocio: cuántos reportes y sus números. Sin la persona ni lo que escribió: eso está en Soporte, con su permiso. */
export type ReporteVivienda = { num: string; propiedad: string | null; at: string; abierto: boolean };
export async function reportesDe(c: Pool | PoolClient, negocio: string): Promise<ReporteVivienda[]> {
  return (await c.query<ReporteVivienda>(
    `select s.number as num, i.name->>'es' as propiedad, h.created_at::text as at, s.status not in ('resolved', 'merged') as abierto
       from housing_reports h join support_cases s on s.id = h.case_id left join items i on i.id = h.item_id
      where h.business_id = $1 and h.created_at > now() - interval '365 days' order by h.created_at desc limit 20`, [negocio])).rows;
}
