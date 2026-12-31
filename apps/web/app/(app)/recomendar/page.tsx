import { yo } from "@/lib/cuenta";
import { valores } from "@/lib/config";
import { enOrdenDelDibujo, nombreNuevo } from "@/lib/categorias-nuevo";
import { categorias } from "@/lib/directorio";
import { idioma } from "@/lib/idioma";
import { ciudades, ubicacion } from "@/lib/ubicacion";
import { Recomendar } from "./Recomendar";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { RecomendarNuevo } from "./limpio/Puerta";
import { enComunidad } from "@/lib/comunidad";
import { conCuenta } from "../comunidad/sesion";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Recomienda un negocio · To'Latino", "Recommend a business · To'Latino");

/* APP-NEG-RECOMENDAR (diseño «Recomendar»). ?ciudad = la ciudad «pronto» de donde viene (CitySoon); ?cat = categoría
   (desde la página de categoría); ?q = lo que buscaba en Buscar («Buscabas: …»). */
export default async function Page({ searchParams }: { searchParams: Promise<{ ciudad?: string; cat?: string; q?: string }> }) {
  const [sp, lang, u] = await Promise.all([searchParams, idioma(), yo()]);
  const [loc, cs, cats, cfg] = await Promise.all([ubicacion(u), ciudades(), categorias(lang, null), valores("sms_promociones")]); // 9n · recomendar es pedir: vale también una categoría que la ciudad todavía no ofrece
  const c = cs.find((x) => x.id === sp.ciudad) ?? loc.c;
  const cat = cats.find((x) => x.id === sp.cat || x.slug === sp.cat)?.id ?? null;
  const q = typeof sp.q === "string" ? sp.q.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  const nombre = u ? [u.first_name, u.last_name?.[0] ? `${u.last_name[0]}.` : ""].filter(Boolean).join(" ") || u.nick || null : null;
  /* En la app nueva, un vecino de la Comunidad la ve dentro de su marco (menú, rango y tabla); sin cuenta o sin la bienvenida, sola, como siempre. */
  if (await clienteLimpio()) return (
    <RecomendarNuevo com={u?.first_name && (await enComunidad(u.id)).ok ? (await conCuenta("/recomendar")).me : null} dib={<IconoCliente k="k-tienda" n={120} />} v={{
      lang, ciudad: { id: c.id, n: c.name }, cat, q, cats: enOrdenDelDibujo(cats).map((x) => ({ id: x.id, l: nombreNuevo(x.id, x.label, lang) })),
      yo: u ? { nombre: nombre ?? (lang === "es" ? "Tú" : "You"), primero: u.first_name ?? "" } : null, sms: cfg.sms_promociones === 1,
    }} />
  );
  return (
    <Recomendar v={{
      lang, ciudad: { id: c.id, n: c.name }, cat, q,
      cats: cats.map((x) => ({ id: x.id, l: x.name })),
      yo: u ? { nombre: nombre ?? (lang === "es" ? "Tú" : "You"), primero: u.first_name ?? "" } : null,
      sms: cfg.sms_promociones === 1,   // 10 dic · el SMS al negocio es de promoción: con el interruptor apagado no se promete
    }} />
  );
}
