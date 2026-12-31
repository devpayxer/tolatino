import "server-only";
import { SUBS_A_LA_VISTA } from "./visible-publico";
import { db } from "./db";
import type { Lang } from "./idioma";
import { centroSQL, DENTRO, radioSQL, type Punto } from "./punto";

/* Directorio: lecturas públicas. Todo con ciudad; derivados de business_stats_cache; «abierto ahora» con la hora local
   de la ciudad (no la del servidor). */

export const HOME_CATS = ["NEG-FOOD", "NEG-BELL", "NEG-HOGAR", "NEG-FIESTA", "NEG-SALUD", "NEG-MERC", "NEG-NOCHE"]; // prototipo HOME_CATS
export const HOME_CATS_NUEVO = ["NEG-FOOD", "NEG-BELL", "NEG-HOGAR", "NEG-AUTO", "NEG-SALUD", "NEG-MERC", "NEG-FIESTA"]; // 30 dic (MF) · las del dibujo aprobado
const ORDEN_ABIERTO = ["NEG-FOOD", "NEG-BELL", "NEG-MERC", "NEG-SALUD", "NEG-AUTO", "NEG-TIENDA", "NEG-HOGAR", "NEG-TRANS"]; // prototipo openNow()

export type Cat = { id: string; label: string; name: string; icon: string; slug: string };
/* URL legible y en español de cada categoría (/c/comida). Sale del nombre corto ES del diseño. */
export const slugCat = (cortoEs: string) => cortoEs.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/* 9n · `ciudad`: sin las categorías apagadas en esa ciudad (Super Admin › Catálogo › activa por ciudad); null = todas las encendidas. */
export async function categorias(lang: Lang, ciudad: string | null): Promise<Cat[]> {
  const r = await db().query<{ id: string; short: string; name: string; icon: string; es: string }>(
    `select id, short->>$1 as short, name->>$1 as name, icon, short->>'es' as es from categories
      where status = 'on' and ($2::text is null or not ($2 = any(off_cities))) order by sort`, [lang, ciudad]);
  return r.rows.map((c) => ({ id: c.id, label: c.short, name: c.name, icon: c.icon, slug: slugCat(c.es) }));
}

/* La foto de un negocio al tamaño que pide la tarjeta. Solo las fotos de ejemplo de la semilla del sandbox son de Pexels (se piden con h=350, como el prototipo; la CSP
   de producción no las deja pasar y producción no las tiene); las de un negocio real son nuestras y pasan sin cambio. Las portadas de las páginas de categoría son
   archivos propios (/paginas/…): tampoco se tocan. */
export const foto = (url: string | null, h = 350) => (url && url.includes("images.pexels.com") ? `${url.split("?")[0]}?auto=compress&cs=tinysrgb&h=${h}` : url);

export type Fila = { id: string; name: string; meta: string; verified: boolean; slot: string | null; image: string | null;
  /* 16 dic · «Abierto ahora» opción A del fundador (fila limpia, estilo Yelp): la meta en minúsculas, la hora de cierre y lo que ofrece como chips con icono. */
  linea?: string; cierra?: string | null; servicios?: { t: string; icon: string }[] };
/* «22:00» → «10 PM», «21:30» → «9:30 PM» (la hora de cierre de hoy). */
const horaCorta = (hm: string | null) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hm ?? ""); if (!m) return null;
  const h = Number(m[1]) % 24, mm = Number(m[2]);
  return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};
/* Lo que ofrece, de su línea de servicio («Pickup 20 min · Delivery», «Sin cita · fila de 3 carros»): cada parte corta es un chip con su icono. */
const ICONO_SRV: [RegExp, string][] = [[/pickup|recoger/i, "bag"], [/delivery|domicilio|entrega/i, "truck"], [/sin cita|walk/i, "clock"], [/cita|reserva|appointment|book/i, "calendar"]];
const servicios = (eta: string | null) => (eta ?? "").split(" · ").map((x) => x.trim()).filter((x) => x && x.length <= 24).slice(0, 2)
  .map((t) => ({ t: (t.charAt(0).toUpperCase() + t.slice(1)).replace(" hasta las ", " hasta ").replace(" until ", " till "), icon: ICONO_SRV.find(([re]) => re.test(t))?.[1] ?? "clock" }));

/* Abierto ahora: Pro, con foto, abierto en este momento; el más cercano de cada categoría en el orden del diseño. */
export async function abiertoAhora(p: Punto, lang: Lang, n: number): Promise<Fila[]> {
  const r = await db().query<{ id: string; name: string; cat: string; r: string | null; mi: number; sub: string | null; verified: boolean; eta: string | null; url: string | null; cierra: string | null }>(
    `with c as (select id, ${centroSQL(p)} as center, timezone from cities where id = $1),
          ahora as (select (now() at time zone c.timezone) as t from c)
     select b.id, b.name, b.category_id as cat, s.rating_avg::text as r,
            round((st_distance(b.geo_publico, c.center) / 1609.34)::numeric, 1)::float as mi,
            (select sc.name->>$2 from subcategorias_vivas sc where sc.id = any(${SUBS_A_LA_VISTA("b")}) order by array_position(${SUBS_A_LA_VISTA("b")}, sc.id) limit 1) as sub,
            s.verified, b.category_attrs->'tarjeta'->'eta'->>$2 as eta,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as url,
            (select g->>1 from jsonb_array_elements(h.ranges) g where (g->>0)::time <= ahora.t::time
               and ((g->>1)::time > ahora.t::time or (g->>1)::time <= (g->>0)::time) limit 1) as cierra
       from businesses b join business_stats_cache s on s.business_id = b.id, c, ahora
       join business_hours h on true
      where b.city_id = $1 and b.status = 'active' and s.plan = 'pro' and ${DENTRO(radioSQL(p))}
        and h.business_id = b.id and h.module = '' and h.weekday = extract(dow from ahora.t)::int and h.open
        and exists (select 1 from jsonb_array_elements(h.ranges) g
                     where (g->>0)::time <= ahora.t::time
                       and ((g->>1)::time > ahora.t::time or (g->>1)::time <= (g->>0)::time))
        and exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible')
      order by b.category_id, mi`,
    [p.ciudad, lang],
  );
  const out: Fila[] = [];
  // El más cercano de cada categoría; si a esta hora no alcanza (de noche cierran varias), el segundo de cada una, y así: la fila no queda con huecos.
  const porCat = ORDEN_ABIERTO.map((cat) => r.rows.filter((x) => x.cat === cat)), vueltas = n > 4 ? n : 1;
  for (const b of Array.from({ length: vueltas }, (_, i) => porCat.map((l) => l[i])).flat()) {
    if (out.length >= n) break;
    if (!b) continue;
    const sub = (b.sub ?? "").toUpperCase();
    out.push({
      id: b.id, name: b.name, verified: b.verified, image: foto(b.url),
      meta: `${b.r ? `★ ${b.r} · ` : ""}${b.mi != null ? `${b.mi} MI` : lang === "en" ? "COMES TO YOU" : "A DOMICILIO"}${sub ? ` · ${sub.length > 18 ? (sub.split(" ")[0] ?? sub) : sub}` : ""}`,
      slot: ((b.eta ?? "").split(" · ")[0] ?? "").replace(" hasta las ", " hasta ").replace(" until ", " till ") || null,
      linea: [b.r ? `★ ${b.r}` : null, b.mi != null ? `${b.mi} mi` : lang === "en" ? "Comes to you" : "A domicilio", b.sub].filter(Boolean).join(" · "),
      cierra: horaCorta(b.cierra), servicios: servicios(b.eta),
    });
  }
  return out;
}
