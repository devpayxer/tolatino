import { yo } from "@/lib/cuenta";
import { categorias } from "@/lib/directorio";
import { categoriaPorSlug, conteos, filtros, mosaicos } from "@/lib/categoria";
import { familiasComida, leerUrlComida, pedidoGrupos, urlComida } from "@/lib/categoria-comida";
import { idioma } from "@/lib/idioma";
import { leerCaja, MAPA_MAX, negociosMapa, type FiltroMapa } from "@/lib/mapa";
import { ubicacion } from "@/lib/ubicacion";
import { PantallaPronto } from "../PantallaPronto";
import { Mapa } from "./Mapa";
import { titulo } from "@/lib/titulo";
import { enOrdenDelDibujo, nombreNuevo } from "@/lib/categorias-nuevo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { MapaNuevo } from "../limpio/Puerta";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Mapa · To'Latino", "Map · To'Latino");

type SP = { cat?: string; sub?: string; f?: string; pais?: string; tipo?: string; need?: string; m?: string; ctx?: string; caja?: string };

/* APP-NEG-MAPA (diseño «Mapa»): pines + lista con los filtros de donde vienes (la categoría manda ?cat, ?sub, ?f y
   ctx=1; Comida además ?pais y ?tipo) y los del propio mapa (?m = open · ver · pro; sin contexto, ?cat como chip de categoría). */
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, lang, u] = await Promise.all([searchParams, idioma(), yo()]);
  const loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  const es = lang === "es";
  const cats = await categorias(lang, loc.ciudad); // 9n · sin las apagadas en la ciudad
  const c = typeof sp.cat === "string" ? await categoriaPorSlug(sp.cat) : null;
  const ctx = !!c && sp.ctx === "1";
  // Del contexto de la categoría: mosaico y filtros, validados contra lo que la categoría ofrece. Comida se lee con la misma función que su lista
  // (antojos, país, tipo de comida, tipo de lugar, precio y distancia incluidos).
  const comida = c && ctx && c.id === "NEG-FOOD" ? leerUrlComida(c.page, await filtros(c.id, lang), await familiasComida(c.id), sp) : null;
  const reglas = c && ctx && !comida ? mosaicos(c.page) : null;
  const sub = comida ? comida.regla : reglas && typeof sp.sub === "string" && reglas.has(sp.sub) ? reglas.get(sp.sub)! : null;
  const validos = c && ctx && !comida ? new Set((await filtros(c.id, lang)).map((x) => x.key)) : new Set<string>();
  const fs = comida ? comida.f : [...new Set(String(sp.f ?? "").split(",").filter((k) => validos.has(k)))];
  // Lo que se lleva para volver a la lista con los mismos filtros.
  const deVuelta = comida ? urlComida(comida) : { ...(typeof sp.sub === "string" && sub ? { sub: sp.sub } : {}), ...(fs.length ? { f: fs.join(",") } : {}) };
  const m: FiltroMapa = (["open", "ver", "pro"] as const).find((x) => x === sp.m) ?? "all";
  // 9m · ?caja= (pines por el recuadro visible, L63): solo cuando la pantalla vio el tope; el servidor lo valida.
  const caja = leerCaja(sp.caja);
  const [res, n] = await Promise.all([negociosMapa(loc, { cat: c?.id ?? null, sub, filtros: fs, f: m, caja, grupos: comida && c ? pedidoGrupos(c.page, { filtros: comida.f, pais: comida.pais, tipo: comida.tipo, famSubs: comida.famSubs }) : undefined }, lang), ctx ? Promise.resolve(null) : conteos(loc)]);
  const cat = c ? cats.find((x) => x.id === c.id) ?? null : null;
  const limpio = await clienteLimpio(), M = limpio ? MapaNuevo : Mapa;
  return (
    <M v={{
      lang, ciudad: loc.c.name, rad: loc.rad, centro: [loc.lat, loc.lng], f: m, ctx, catSlug: cat?.slug ?? null,
      // Contexto de la categoría: lo que se lleva para volver con los mismos filtros.
      volver: ctx && cat ? `/c/${cat.slug}?${new URLSearchParams(deVuelta)}`.replace(/\?$/, "") : null,
      titulo: (cat && limpio ? nombreNuevo(cat.id, cat.label, lang) : cat?.name) ?? (es ? "Negocios cerca de ti" : "Businesses near you"),
      cats: n ? (limpio ? enOrdenDelDibujo(cats) : cats).filter((x) => (n.get(x.id) ?? 0) > 0).map((x) => ({ slug: x.slug, l: limpio ? nombreNuevo(x.id, x.label, lang) : x.label })) : [],
      total: res.total, adentro: res.adentro, sinPin: res.sinPin, pins: res.pins, tope: MAPA_MAX, caja: !!caja,
    }} />
  );
}
