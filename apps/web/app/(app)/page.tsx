import { yo } from "@/lib/cuenta";
import { abiertoAhora, categorias, HOME_CATS } from "@/lib/directorio";
import { ubicacion } from "@/lib/ubicacion";
import { PantallaPronto } from "./PantallaPronto";
import { idioma } from "@/lib/idioma";
import { pantalla, textosT } from "@/lib/cms";
import { anunciosVivos, homeConfig } from "@/lib/cms-home";
import { Inicio } from "./Inicio";
import { hoyOSemana } from "@/lib/hoy";
import { barrioHablando } from "@/lib/comunidad-inicio";
import { eventosSemana } from "@/lib/evt-publico";
import { faltaAceptar } from "@/lib/legal";
import { HojaTerminos } from "./HojaTerminos";
import { PieWeb } from "./_legal/PieWeb";
import { datosLanding, landingEncendida } from "@/app/acceso/datos";
import { Landing } from "@/app/acceso/Landing";
import { cercanosInicio, puntosInicio } from "@/lib/mapa";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ com?: string }> }) {
  const [lang, u, sp] = await Promise.all([idioma(), yo(), searchParams]);
  // 9h · Producción en acceso anticipado (9t, OK-1): con growth.landing encendido, «/» es la landing (nace apagado; en el sandbox se ve en /acceso).
  if (await landingEncendida()) return <Landing d={await datosLanding(lang)} />;
  const loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  // 5e · Hoy en el barrio (de los negocios, público) y Comunidad «El barrio está hablando» (preguntas con más votos; sin cuenta solo la pregunta y su primera respuesta), con datos reales.
  // 6b · Esta semana: los eventos de los próximos 7 días en el radio (solo lo que sale al público).
  // 9e · La hoja «Aceptar los términos nuevos» sale AQUÍ (la pantalla de inicio, con sesión), nunca encima de una operación en curso.
  // 9f · El Inicio de la ciudad lee el CMS: el aviso y los bloques encendidos (city_home_config), los anuncios vivos y las cadenas (cms_strings, con el
  // código de respaldo). Un bloque apagado ni se consulta. Sin nada editado, sale exactamente como antes.
  const cfg = await homeConfig(loc.c.id), on = (k: string) => cfg.bloques.find((b) => b.key === k)?.on !== false;
  const [cats, abierto, hoy, barrio, semana, faltan, anuncios, h, t] = await Promise.all([categorias(lang, loc.ciudad), on("abierto") ? abiertoAhora(loc, lang, 4) : Promise.resolve([]),
    on("hoy") ? hoyOSemana(loc.c.id, loc, 10) : Promise.resolve({ historias: [], semana: false }), on("comunidad") ? barrioHablando(loc.c.id, u?.id ?? null).catch(() => null) : Promise.resolve(null),
    on("semana") ? eventosSemana(loc, u?.id ?? null, lang === "es", 10) : Promise.resolve(null), u?.first_name ? faltaAceptar(u.id).catch(() => []) : Promise.resolve([]),
    anunciosVivos(loc.c.id, !!u?.first_name, lang), pantalla("APP-HOME", lang), textosT(lang)]);
  // 9m · El mini mapa de la columna derecha (escritorio, L42): los negocios con pin cerca del punto de quien mira; tocarlo abre el Mapa.
  const [puntos, cercanos] = await Promise.all([puntosInicio(loc, 40).catch(() => []), cercanosInicio(loc, lang, 3).catch(() => [])]);
  return (<>
    <Inicio h={h} bloques={cfg.bloques} aviso={cfg.aviso ? cfg.aviso[lang] : null} anuncios={anuncios} semana={semana} cats={cats} inicio={HOME_CATS} abierto={abierto} es={lang === "es"} hoy={hoy.historias} hoySemana={hoy.semana} barrio={barrio} abrir={/^\d{1,18}$/.test(sp.com ?? "") ? sp.com! : null} conSesion={!!u?.first_name} mapa={{ centro: [loc.lat, loc.lng], puntos, rad: loc.rad, cercanos }}
      t={{ allCats: t.allCats, catsTitle: t.catsTitle, openNow: t.openNow, seeAll: t.seeAll, forBiz: t.forBiz, publishTitle: t.publishTitle, publishBody: t.publishBody, publishCta: t.publishCta }} />
    <PieWeb />
    {faltan.length ? <HojaTerminos es={lang === "es"} faltan={faltan} /> : null}
  </>);
}
