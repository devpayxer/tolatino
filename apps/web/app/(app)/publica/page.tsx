import { yo } from "@/lib/cuenta";
import { SIN_ABOGADO } from "@/lib/catalogo-sub";
import { db } from "@/lib/db";
import { ENTORNO } from "@/lib/entorno";
import { idioma } from "@/lib/idioma";
import { diaMes2 } from "@/lib/zona";
import { ubicacion } from "@/lib/ubicacion";
import { controlAlta } from "@/lib/onb/sugerencias";
import type { Borrador, CatalogoPublica, PlantillaCat } from "./logica";
import { valores } from "@/lib/config";
import { enOrdenDelDibujo, nombreNuevo } from "@/lib/categorias-nuevo";
import { categorias } from "@/lib/directorio";
import { SERVICIOS_CONTADOS } from "@/lib/visible-publico";
import { Publica } from "./Publica";
import { PublicaNueva } from "./limpio/Puerta";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente, ICONO_DE_CATEGORIA } from "@tolatino/ui/limpio-iconos";
import { sigueDe } from "@/lib/onb/alta-sigue";
import { titulo } from "@/lib/titulo";
import { compraDigitalAqui } from "@/lib/tiendas/reglas";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Publica tu negocio · To'Latino", "List your business · To'Latino");

/* ONB-NEG-* · Publica tu negocio v2 (diseño «Publica tu negocio v2»). ?paso=A1…F1|H1. */
export default async function Page() {
  // KF (24 dic) · Dentro de las apps de las tiendas, el alta no ofrece Pro: lo decide el servidor.
  const [lang, u, vende] = await Promise.all([idioma(), yo(), compraDigitalAqui()]);
  const loc = await ubicacion(u);
  const r = u ? (await db().query<{ step: string; answers: Partial<Borrador>; business_id: string | null; name: string | null; items: number; fotos: number; hasta: string | null; tz: string | null; minutos: number | null }>(
    `select o.step, o.answers, o.business_id, b.name,
            ${SERVICIOS_CONTADOS("b")} as items, coalesce(s.photo_count, 0) as fotos,
            b.category_attrs->'onb'->'trial'->>'until' as hasta, zona_negocio(b.id) as tz,
            extract(epoch from (o.completed_at - o.started_at))::int / 60 as minutos
       from onboarding_drafts o left join businesses b on b.id = o.business_id left join business_stats_cache s on s.business_id = b.id
      where o.user_id = $1`, [u.id])).rows[0] : null;
  // 9n · Las subcategorías vivas del Catálogo (lo que el servidor guarda al publicar): Publica las ofrece en vez de la lista fija del diseño.
  const subs: Record<string, [string, string][]> = {};
  for (const x of (await db().query<{ cat: string; es: string; en: string }>(
    `select category_id as cat, name->>'es' as es, coalesce(nullif(name->>'en', ''), name->>'es') as en from subcategorias_vivas v where ${SIN_ABOGADO("v.id")} order by category_id, sort`)).rows) (subs[x.cat] ??= []).push([x.es, x.en]);
  // 9n · Lo que el Catálogo decide para Publica: las categorías apagadas en esta ciudad, la plantilla de horario y los ejemplos de cada
  // categoría, y los límites del plan (Configuración).
  const [cats, lim, control, casa] = await Promise.all([
    db().query<{ id: string; onb: PlantillaCat; off: boolean }>(`select id, onb, (status <> 'on' or $1 = any(off_cities)) as off from categories`, [loc.ciudad]),
    valores("free_items", "free_fotos", "free_ops_cap"), controlAlta(),
    db().query<{ pide: boolean }>(`select exists (select 1 from cocina_de_casa_control()) as pide`),
  ]);
  const catalogo: CatalogoPublica = { plantillas: Object.fromEntries(cats.rows.map((x) => [x.id, x.onb ?? {}])), limites: { items: lim.free_items, fotos: lim.free_fotos, ops: lim.free_ops_cap }, control, casaPide: !!casa.rows[0]?.pide };
  const nombre = u ? { nombre: [u.first_name, u.last_name?.[0] ? `${u.last_name[0]}.` : ""].filter(Boolean).join(" ") || u.nick || "", primero: u.first_name ?? "" } : null;
  const sigue = r?.business_id ? (await sigueDe(r.business_id)).filter((x) => vende || x.k !== "pro") : []; // «Lo que sigue»: la misma lista que al publicar
  const datos = {
      lang, subs, catsOff: cats.rows.filter((x) => x.off).map((x) => x.id), catalogo, ciudad: loc.c.name, tz: loc.c.tz, ciudadId: loc.ciudad, usuario: nombre, prueba: ENTORNO !== "produccion", vende,
      inicial: r && !r.business_id ? { paso: r.step, d: r.answers } : null,
      publicado: r?.business_id ? { id: r.business_id, nombre: r.name ?? "", minutos: r.minutos ?? 0, hasta: r.hasta ? diaMes2(r.hasta, r.tz) : { es: "", en: "" }, items: r.items, fotos: r.fotos, sigue } : null,
    };
  // cliente.limpio · La app nueva: la misma lógica con la vista nueva; los dibujos de las categorías se pintan aquí.
  if (await clienteLimpio()) return <PublicaNueva v={datos} nombres={enOrdenDelDibujo(await categorias(lang, loc.ciudad)).map((x) => ({ id: x.id, l: nombreNuevo(x.id, x.label, lang) }))} dib={Object.fromEntries(Object.entries(ICONO_DE_CATEGORIA).map(([c, k]) => [c, <IconoCliente key={c} k={k} n={46} />]))} />;
  return <Publica v={datos} />;
}
