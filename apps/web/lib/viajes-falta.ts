import "server-only";
import type { Pool, PoolClient } from "pg";
import { db } from "./db";
import { tienePrecio, type Attrs } from "./oficios";
import type { Sigue } from "./onb/alta-auto-comun";
import { permisosDe } from "./permisos-negocio";
import { CONTROL_OK } from "./visible-publico";
/* Transporte TR-2 (regla 5 de docs/diseno/plan/transporte-tr2-alta-catalogo.md) · «Te falta esto»: lo que le falta a un negocio para que le reserven, leído de la base cada vez (nunca una
   casilla que se marca a mano). Lo pintan «Publicada» y Tu herramienta. Como «Documentos» de Uber: cada permiso con su estado y su fecha. null = no es de Transporte. Quien llama ya
   comprobó el acceso. */
type Q = Pool | PoolClient;
export async function faltaViajes(negocio: string, c: Q = db()): Promise<Sigue[] | null> {
  const b = (await c.query<{ citas: boolean }>(`select 'citas' = any (modules_on) as citas from businesses where id = $1 and category_id = 'NEG-TRANS'`, [negocio])).rows[0];
  if (!b) return null;
  const I = (await c.query<{ k: string; cents: number; dur: number | null; a: Attrs & { sal?: number[]; st?: string; pax?: number }; gratis: boolean; vivo: boolean; foto: boolean }>(
    `select coalesce(svc_kind, 'priv') as k, price_cents as cents, duration_min as dur, coalesce(svc_attrs, '{}'::jsonb) as a, is_free as gratis, sell and status = 'live' and ${CONTROL_OK("items")} as vivo, photos[1] is not null as foto
       from items where business_id = $1 and module = 'svc' and removed_at is null and not is_extra and coalesce(svc_kind, '') not in ('renta', 'venta', 'auto') order by sort, items.id limit 200`, [negocio])).rows;
  const svc = `/panel/${negocio}/vendes/servicios`, cuenta = (f: (i: (typeof I)[number]) => boolean) => I.filter(f).length, asiento = I.filter((i) => i.k === "asiento");
  const permisos = (await permisosDe(negocio, c)).permisos.filter((p) => p.para.length).map((p): Sigue => ({ k: "permiso", ok: p.estado === "verificada", rev: p.estado === "revision", que: { es: p.t.es, en: p.t.en },
    vence: p.lic?.vence ?? null, href: `/panel/${negocio}/pagina/lic` }));
  const precio = cuenta((i) => !tienePrecio("NEG-TRANS", i.k, i.cents, i.dur, i.a, i.gratis)), destino = cuenta((i) => !i.a.st), salidas = asiento.filter((i) => !i.a.sal?.length).length, asientos = asiento.filter((i) => !(Number(i.a.pax) > 0)).length;
  return [...permisos,
    ...(I.length ? [{ k: "precio", ok: !precio, n: precio, href: svc }, { k: "destino", ok: !destino, n: destino, href: svc }] as Sigue[] : []),
    ...(asiento.length ? [{ k: "salidas", ok: !salidas, n: salidas, href: svc }, { k: "asientos", ok: !asientos, n: asientos, href: svc }] as Sigue[] : []),
    { k: "muestra", ok: I.some((i) => i.vivo), href: svc }, { k: "citas", ok: b.citas, href: `/panel/${negocio}/vendes/citas` },
    ...(I.length ? [{ k: "foto", ok: I.some((i) => i.foto), href: svc }] as Sigue[] : [])];
}
