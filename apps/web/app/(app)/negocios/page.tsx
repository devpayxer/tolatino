import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { textosT } from "@/lib/cms";
import { categorias } from "@/lib/directorio";
import { conteos, destacados, negociosPorId, nuevos } from "@/lib/categoria";
import { armarTarjetas } from "@/lib/tarjetas";
import { ubicacion } from "@/lib/ubicacion";
import { hoyEnElBarrio } from "@/lib/hoy";
import { recomendadosPorVecinos } from "@/lib/comunidad-portada";
import { PantallaPronto } from "../PantallaPronto";
import { Negocios } from "./Negocios";
import { PieWeb } from "../_legal/PieWeb";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { enOrdenDelDibujo, lineaNueva, nombreNuevo } from "@/lib/categorias-nuevo";
import { atajosNuevos, textosNuevos } from "@/lib/textos-nuevo";
import { tarjetasLimpias } from "@/lib/tarjetas-limpias";
import { NegociosNuevo } from "../limpio/Puerta";
import { ICONO_DE_CATEGORIA, IconoCliente } from "@tolatino/ui/limpio-iconos";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Negocios · To'Latino", "Businesses · To'Latino");

/* APP-NEG-HOME. 5e: «Hoy en el barrio» (Novedades < 24 h, en StoryCard) y «Recomendados por vecinos» (los negocios que más
   recomiendan los vecinos en la Comunidad, por votos; sin lo de quien la persona bloqueó o silenció; solo negocios y cuántos, nunca
   quién) salen con datos reales; sin datos, la sección no se pinta (el prototipo los inventaba). */
export default async function Page() {
  const [lang, u] = await Promise.all([idioma(), yo()]);
  const t = await textosT(lang);
  const loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  const CIUDAD = loc.ciudad, ciudad = loc.c;
  const limpio = await clienteLimpio();
  const [cats, n, dest, nue, lineas, hoy, recs] = await Promise.all([
    categorias(lang, loc.ciudad), conteos(loc), destacados(loc, 6), nuevos(loc, limpio ? 18 : 6),
    db().query<{ id: string; l: string | null }>("select id, page->'subs_line'->>$1 as l from categories", [lang]).then((r) => new Map(r.rows.map((x) => [x.id, x.l]))),
    limpio ? null : hoyEnElBarrio(ciudad.id, null, null, loc, 10), recomendadosPorVecinos(ciudad.id, u?.id ?? null, 4),
  ]);
  // 30 dic (MF) · La app nueva del cliente: lo mismo, con el dibujo aprobado. Dos consultas fijas más (la foto y el tipo de los recomendados).
  if (limpio || !hoy) {
    const [d, w, r] = await Promise.all([tarjetasLimpias(CIUDAD, dest, lang, u?.id ?? null), tarjetasLimpias(CIUDAD, nue, lang, u?.id ?? null), negociosPorId(loc, recs.map((x) => x.id)).then((L) => tarjetasLimpias(CIUDAD, L, lang, u?.id ?? null))]);
    const de = new Map(r.map((x) => [x.id, x])), J = atajosNuevos(t.intents, lang), listo = (x: (typeof w)[number]) => Number(!!(x.photo || x.video)) + Number(x.open), N = textosNuevos(t, lang);
    return (<>
      <NegociosNuevo titulo={t.negTitle.replace("{c}", ciudad.name)} es={lang === "es"} destacados={d} nuevos={[...w].sort((a, b) => listo(b) - listo(a)).slice(0, 6)}
        intenciones={[{ l: J.abierto, i: "hora", href: "/abierto" }, { l: J.delivery, i: "moto", href: "/c/comida?f=delivery" }, { l: J.verificados, i: "ok", href: "/buscar?f=verified" }, { l: J.cita, i: "cal", href: "/buscar?f=cita" }, { l: J.domicilio, i: "casa", href: "/buscar?f=domicilio" }, { l: lang === "es" ? "Sin cita" : "Walk-in", i: "giro", href: "/buscar?f=walk" }, { l: J.pago, i: "tarj", href: "/buscar?f=online" }]}
        cats={enOrdenDelDibujo(cats).map((x) => ({ id: x.id, slug: x.slug, l: nombreNuevo(x.id, x.label, lang), linea: lineaNueva(x.id, lineas.get(x.id) ?? "", lang), n: n.get(x.id) ?? 0, icono: <IconoCliente k={ICONO_DE_CATEGORIA[x.id] ?? "k-pagina"} /> }))}
        recs={recs.map((x) => { const y = de.get(x.id); return { ...x, foto: y?.photo ?? null, que: y?.que ?? "", donde: y?.donde ?? "", verificado: y?.verified ?? false }; })} iconoPublica={<IconoCliente k="k-pagina" n={76} />}
        t={{ cats: t.catsSec, dest: N.destacados.replace("{c}", ciudad.name), nuevos: N.nuevos, seeAll: t.seeAll, publica: { allCats: t.allCats, openNow: t.openNow, seeAll: t.seeAll, publishTitle: N.publicaT, publishBody: N.publicaB, publishCta: t.publishCta } }} />
      <PieWeb />
    </>);
  }
  const [tDest, tNue] = await Promise.all([armarTarjetas(CIUDAD, dest, lang, u?.id ?? null), armarTarjetas(CIUDAD, nue, lang, u?.id ?? null)]);
  const c = ciudad?.name ?? "", l = ciudad ? `${ciudad.name.toUpperCase()}, ${ciudad.state}` : "";
  const I = t.intents;
  return (<>
    <Negocios
      titulo={t.negTitle.replace("{c}", c)}
      sub={t.negSub.replace("{l}", l)}
      intenciones={[
        { l: I.abierto, icon: "clock", href: "/abierto" },
        { l: I.delivery, icon: "truck", href: "/c/comida?f=delivery" },
        { l: I.verificados, icon: "shield", href: "/buscar?f=verified" },
        { l: I.cita, icon: "calendar", href: "/buscar?f=cita" },
        { l: I.domicilio, icon: "home", href: "/buscar?f=domicilio" },
        { l: I.pago, icon: "card", href: "/buscar?f=online" },
      ]}
      cats={cats.map((x) => ({ ...x, n: n.get(x.id) ?? 0, linea: lineas.get(x.id) ?? "" }))}
      destacados={tDest}
      nuevos={tNue}
      es={lang === "es"} hoy={hoy.historias} recs={recs}
      t={{
        cats: t.catsSec, dest: t.featTitle.replace("{c}", c), nuevos: t.freshTitle, hoy: t.todayTag, llamar: t.call,
        forBiz: t.forBiz, publishTitle: t.publishTitle, publishBody: t.publishBody, publishCta: t.publishCta,
      }}
    />
    <PieWeb />
  </>);
}
