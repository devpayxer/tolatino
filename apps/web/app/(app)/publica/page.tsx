import { yo } from "@/lib/cuenta";
import { SIN_ABOGADO } from "@/lib/catalogo-sub";
import { db } from "@/lib/db";
import { ENTORNO } from "@/lib/entorno";
import { idioma } from "@/lib/idioma";
import { ubicacion } from "@/lib/ubicacion";
import type { Borrador, CatalogoPublica, PlantillaCat } from "./logica";
import { valores } from "@/lib/config";
import { SERVICIOS_CONTADOS } from "@/lib/visible-publico";
import { Publica } from "./Publica";
import { loQueSigue } from "@/lib/onb/alta-auto";
import { siguePermiso } from "@/lib/onb/alta-catalogo";
import { titulo } from "@/lib/titulo";
import { compraDigitalAqui } from "@/lib/tiendas/reglas";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Publica tu negocio · To'Latino", "List your business · To'Latino");

/* ONB-NEG-* · Publica tu negocio v2 (diseño «Publica tu negocio v2»). ?paso=A1…F1|H1. */
export default async function Page() {
  // KF (24 dic) · Dentro de las apps de las tiendas, el alta no ofrece Pro: lo decide el servidor.
  const [lang, u, vende] = await Promise.all([idioma(), yo(), compraDigitalAqui()]);
  const loc = await ubicacion(u);
  const r = u ? (await db().query<{ step: string; answers: Partial<Borrador>; business_id: string | null; name: string | null; items: number; fotos: number; hasta: string | null; minutos: number | null }>(
    `select o.step, o.answers, o.business_id, b.name,
            ${SERVICIOS_CONTADOS("b")} as items, coalesce(s.photo_count, 0) as fotos,
            to_char((b.category_attrs->'onb'->'trial'->>'until')::timestamptz at time zone zona_negocio(b.id), 'FMDD Mon') as hasta,
            extract(epoch from (o.completed_at - o.started_at))::int / 60 as minutos
       from onboarding_drafts o left join businesses b on b.id = o.business_id left join business_stats_cache s on s.business_id = b.id
      where o.user_id = $1`, [u.id])).rows[0] : null;
  // 9n · Las subcategorías vivas del Catálogo (lo que el servidor guarda al publicar): Publica las ofrece en vez de la lista fija del diseño.
  const subs: Record<string, [string, string][]> = {};
  for (const x of (await db().query<{ cat: string; es: string; en: string }>(
    `select category_id as cat, name->>'es' as es, coalesce(nullif(name->>'en', ''), name->>'es') as en from subcategorias_vivas v where ${SIN_ABOGADO("v.id")} order by category_id, sort`)).rows) (subs[x.cat] ??= []).push([x.es, x.en]);
  // 9n · Lo que el Catálogo decide para Publica: las categorías apagadas en esta ciudad, la plantilla de horario y los ejemplos de cada
  // categoría, y los límites del plan (Configuración).
  const [cats, lim] = await Promise.all([
    db().query<{ id: string; onb: PlantillaCat; off: boolean }>(`select id, onb, (status <> 'on' or $1 = any(off_cities)) as off from categories`, [loc.ciudad]),
    valores("free_items", "free_fotos", "free_ops_cap"),
  ]);
  const catalogo: CatalogoPublica = { plantillas: Object.fromEntries(cats.rows.map((x) => [x.id, x.onb ?? {}])), limites: { items: lim.free_items, fotos: lim.free_fotos, ops: lim.free_ops_cap } };
  const nombre = u ? { nombre: [u.first_name, u.last_name?.[0] ? `${u.last_name[0]}.` : ""].filter(Boolean).join(" ") || u.nick || "", primero: u.first_name ?? "" } : null;
  const sigue = r?.business_id ? [...await siguePermiso(r.business_id), ...(await loQueSigue(r.business_id)).filter((x) => vende || x.k !== "pro")] : []; // E-1 · «Lo que sigue» de un taller de Auto (vacío en lo demás)
  const mes = (s: string | null) => (s && lang === "es" ? s.replace(/Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/, (m) => ({ Jan: "ene", Feb: "feb", Mar: "mar", Apr: "abr", May: "may", Jun: "jun", Jul: "jul", Aug: "ago", Sep: "sep", Oct: "oct", Nov: "nov", Dec: "dic" })[m]!) : s ?? "");
  return (
    <Publica v={{
      lang, subs, catsOff: cats.rows.filter((x) => x.off).map((x) => x.id), catalogo, ciudad: loc.c.name, tz: loc.c.tz, ciudadId: loc.ciudad, usuario: nombre, prueba: ENTORNO !== "produccion", vende,
      inicial: r && !r.business_id ? { paso: r.step, d: r.answers } : null,
      publicado: r?.business_id ? { id: r.business_id, nombre: r.name ?? "", minutos: r.minutos ?? 0, hasta: mes(r.hasta), items: r.items, fotos: r.fotos, sigue } : null,
    }} />
  );
}
