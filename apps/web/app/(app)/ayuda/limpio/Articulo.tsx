"use client";
/* El artículo en la app nueva. El texto llega ya filtrado por audiencia; un artículo pausado solo dice que se está revisando. */
import { volverA } from "@/lib/volver-atras";
import { mesLargo } from "@/lib/mes-largo";
import "@tolatino/ui/limpio-ayuda.css";
import { BarraAtras, Grupo, Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { Md } from "../md";
import type { CtxArticulo } from "../[slug]/ArticuloAyuda";
import { paraQuien } from "./Centro";
import { Pie } from "./Comun";

type Bi = { es: string; en: string };
export function ArticuloVista(c: CtxArticulo) {
  const { es, ver, a, tema, mismos } = c;
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), L = (x: Bi) => (es ? x.es : x.en || x.es), router = useRouter(), en = ver === "en";
  const volver = () => volverA(router, tema ? `/ayuda?t=${tema.key}` : "/ayuda");
  const pausado = a.status === "paused", soloAviso = pausado && !a.paused_reason; // un vecino: solo que se está revisando; el equipo lo sigue leyendo
  const mas = mismos.length ? <Grupo t={`${E2("Más de ", "More on ")}${tema ? L(tema.label).toLowerCase() : ""}`}>{mismos.map((x) => <Renglon key={x.slug} t={L(x.title)} al={() => router.push(`/ayuda/${x.slug}`)} />)}</Grupo> : null;
  const otra = <Pie es={es} conSesion={c.conSesion} dib={c.dib} label="Ayuda · ¿no es lo que buscabas?" />;
  return (
    <div data-lc="" data-ayn="" data-pantalla="WEB-AYUDA-ARTICULO" data-ayuda={a.slug} className="lc-pag">
      <article className="lc-ayp lc-k7at" lang={ver}>
        <BarraAtras t={E2("Centro de ayuda", "Help center")} volver={E2("Volver", "Back")} al={volver} h1={false} />
        {soloAviso ? null : <><button type="button" className="lc-lnk" onClick={volver}>{tema ? L(tema.label) : E2("Ayuda", "Help")}</button>
        <h1>{en ? a.title.en : a.title.es}</h1>
        <div className="lc-k7ac" data-screen-label="Ayuda · artículo · título">
          <span>{en ? "Updated" : "Actualizado el"} {en ? c.fecha : mesLargo(c.fecha)}</span>
          {paraQuien(a.audience, es) ? <Pildora>{paraQuien(a.audience, es)}</Pildora> : null}
          {a.status === "live" || a.paused_reason ? <button type="button" className="lc-b2" data-idioma={en ? "es" : "en"} onClick={c.cambiarIdioma}>{en ? "Ver en español" : "Ver en inglés"}</button> : null}
        </div>
        </>}
        {soloAviso ? <div data-estado="pausado" className="lc-nada"><span className="lc-nai" aria-hidden="true">{c.dib}</span><h1 className="lc-hola">{E2("Este artículo se está revisando", "This article is being reviewed")}</h1>
          <p>{E2("El equipo lo está poniendo al día. Mientras, mira los otros de este tema.", "The team is updating it. Meanwhile, see the others on this topic.")}</p></div> : null}
        {pausado && !soloAviso ? (
          <div data-estado="pausado"><Vacio chico={false} icono={c.dib} t={E2("Este artículo se está revisando", "This article is being reviewed")} d={
            E2(`Pausado por el equipo: ${a.paused_reason}. El Centro de ayuda no lo muestra a nadie más hasta que se vuelva a usar.`, `Paused by the team: ${a.paused_reason}. The Help center shows it to nobody else until it is used again.`)} /></div>) : null}
        {c.grupos.map((g, i) => (
          <section key={i} className="lc-k7s2" data-screen-label="Ayuda · artículo · sección" data-equipo={g[0]!.equipo ? "1" : undefined}>
            {g.map((s, j) => {
              const H = s.nivel === 2 ? "h2" : "h3";
              return <div key={j} className="lc-k7s2">
                <H>{s.heading}</H>
                {s.equipo && (j === 0 || !g[0]!.equipo) ? <p><Pildora>{E2("Solo equipo", "Team only")}</Pildora></p> : null}
                {s.body ? <div className="flex flex-col gap-2.5"><Md texto={s.body} vis={c.vis} es={!en} /></div> : null}
              </div>;
            })}
          </section>))}
        {mas}{otra}
      </article>
    </div>
  );
}
