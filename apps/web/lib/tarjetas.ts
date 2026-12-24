import "server-only";
import { guardados, horarios, nombresSub, type Resultado } from "./categoria";
import type { Lang } from "./idioma";
import { historiasDeNegocios } from "./hoy";
import { recibenPedidos } from "./pide-en-app";
import { videosVivos } from "./video-negocio";
import { botonPrincipal, chipsTarjeta, dondeTarjeta, estado, metaTarjeta, resenas, type Tarjeta } from "./tarjeta";

/* Arma las tarjetas de una lista: horario de la semana, nombres de subcategorías, guardados y quién recibe pedidos en consultas fijas
   (nunca una por negocio). */
export async function armarTarjetas(ciudad: string, items: Resultado[], lang: Lang, userId: string | null): Promise<Tarjeta[]> {
  const ids = items.map((x) => x.id);
  if (!ids.length) return [];
  const pros = items.filter((x) => x.pro).map((x) => x.id);
  const [hor, nom, fav, vids, hist, piden] = await Promise.all([
    horarios(ciudad, ids),
    nombresSub([...new Set(items.flatMap((x) => x.subs.slice(0, 2)))], lang),
    guardados(userId, ids),
    videosVivos(pros), // C-001 · el video aprobado de los Pro
    historiasDeNegocios(pros), // C-001 · el anillo (Hoy en el barrio del negocio)
    recibenPedidos(items.filter((x) => x.cat === "NEG-FOOD" || x.cat === "NEG-MERC").map((x) => x.id)), // A-2 · S8 · «Ordenar» solo donde se puede
  ]);
  return items.map((b) => {
    const tj = (b.attrs.tarjeta ?? {}) as { offer?: { es?: string; en?: string }; status?: { es: string; en: string } };
    const st = estado(hor.porId.get(b.id) ?? [], hor.ahora, b.open, lang, tj.status ?? null, hor.cerrados.has(b.id), hor.temporales.has(b.id));
    const btn = botonPrincipal(b.cat, b.pro, b.tags, lang, piden.has(b.id), b.phone ? b.perfilSub?.cta : undefined);
    const rv = resenas(b.rating, b.reviews, lang);
    return {
      id: b.id, plan: b.pro ? "pro" : "free", name: b.name, verified: b.verified,
      meta: metaTarjeta(b.cat, b.pro, b.subs.map((s) => nom.get(s) ?? "").filter(Boolean), b.mi, b.radius, b.fromHome, lang),
      donde: dondeTarjeta(b.cat, b.mi, b.radius, b.fromHome, lang),
      rating: rv.rating, reviews: rv.reviews, reviewsNote: rv.note, status: st.text, open: st.open,
      photo: b.photo, fotos: b.fotos ?? (b.photo ? [b.photo] : []), nfotos: b.nfotos ?? (b.photo ? 1 : 0), chips: chipsTarjeta(b.cat, b.pro, b.tags, b.attrs, lang), offer: b.pro ? tj.offer?.[lang] ?? null : null,
      cta: btn.label, ctaIcon: btn.icon, accion: btn.accion, saved: fav.has(b.id),
      phone: b.phone, lat: b.lat, lng: b.lng,
      video: b.pro ? vids.get(b.id) ?? null : null, historia: b.pro ? hist.get(b.id) ?? null : null,
    };
  });
}
