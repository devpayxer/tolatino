"use client";
/* El Centro de ayuda en la app nueva. Solo pinta: qué se puede leer lo decide el servidor. */
import { volverA } from "@/lib/volver-atras";
import "@tolatino/ui/limpio-ayuda.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { Ico } from "@tolatino/ui/limpio-formas";
import { BarraAtras, Grupo, Pildora } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxCentro } from "../CentroAyuda";
import { Pie } from "./Comun";
import { PREGUNTAN } from "./preguntan";

type Bi = { es: string; en: string };
const TRAZO: Record<string, TrazoLc> = { users: "yo", search: "lupa", bag: "bolsa", calendar: "cal", chat: "gente", store: "tienda", grid: "filtro", shield: "escu" };
export const paraQuien = (a: string, es: boolean) => (a === "equipo" ? (es ? "Solo equipo" : "Team only") : a === "negocio" ? (es ? "Para tu negocio" : "For your business") : a === "portero" ? (es ? "Para la puerta" : "For the door") : null);

/* El trozo del artículo llega en crudo: sin la cabecera de la tabla («Caso Qué pasa») ni la raya de la lista. */
const limpia = (t: string) => t.replace(/^(Caso Qué pasa( y cuánto vuelve)?|Case What happens)\s+/, "").replace(/^[-–]\s+/, "").replace(/ ([.,;])/g, "$1");

export function CentroVista(c: CtxCentro) {
  const { es, q, t, temas, lista, hallados, v } = c;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = (x: Bi) => (es ? x.es : x.en || x.es), router = useRouter();
  const tema = (k: string) => temas.find((x) => x.key === k);
  const nres = (n: number) => `${n} ${n === 1 ? E2("resultado", "result") : E2("resultados", "results")}`;
  const fila = (slug: string, titulo: Bi, d?: Bi) => <a key={slug} className="lc-k7ar" href={`/ayuda/${slug}`} data-ayuda={slug} onClick={(e) => { e.preventDefault(); router.push(`/ayuda/${slug}`); }}><b>{L(titulo)}</b>{d ? <small>{L(d)}</small> : null}</a>;
  const preguntan = PREGUNTAN.filter((z) => lista.some((x) => x.slug === z.slug));
  const delTema = t ? lista.filter((x) => x.topic === t) : [];
  return (
    <div data-lc="" data-ayn="" data-pantalla="WEB-AYUDA" className="lc-pag">
      <div className="lc-ayp">
        <BarraAtras t={E2("Centro de ayuda", "Help center")} volver={E2("Volver", "Back")} al={() => volverA(router, "/soporte")} h1={false} />
        <h1 className="lc-hola" data-screen-label="Ayuda · título">{E2("¿Qué quieres saber?", "What do you want to know?")}</h1>
        <form role="search" className="lc-bmen" onSubmit={(e) => { e.preventDefault(); c.buscar(v); }}>
          <Ic n="lupa" s={20} /><input value={v} onChange={(e) => c.setV(e.target.value.slice(0, 120))} name="q" enterKeyHint="search" autoComplete="off" aria-label={E2("Buscar en la ayuda", "Search help")} placeholder={E2("Busca: devolución, cancelar, boletos", "Search: refund, cancel, tickets")} />
          {v ? <button type="button" className="lc-red" aria-label={E2("Borrar", "Clear")} onClick={() => { c.setV(""); if (q) c.buscar(""); }}><Ic n="x" s={18} /></button> : null}
        </form>
        {hallados ? (
          <div data-screen-label="Ayuda · resultados">
            {hallados.length ? <><p className="lc-gris lc-mt">{nres(hallados.length)}</p>
              {hallados.map((h) => {
                return <a key={h.slug} className="lc-k7ar" data-ayuda={h.slug} href={`/ayuda/${h.slug}${h.lang !== (es ? "es" : "en") ? `?l=${h.lang}` : ""}`} onClick={(e) => { e.preventDefault(); router.push(`/ayuda/${h.slug}${h.lang !== (es ? "es" : "en") ? `?l=${h.lang}` : ""}`); }}>
                  <b>{L(h.title)}</b><small className="lc-k7res">{limpia(h.snippet)}</small>{h.audience === "equipo" ? <small>{E2("Solo equipo", "Team only")}</small> : null}</a>;
              })}</>
              : <div className="lc-nada"><span className="lc-nai" aria-hidden="true">{c.dib}</span><h2>{E2("No encontramos nada con eso", "Nothing found for that")}</h2><p>{E2("Prueba con otra palabra, como «cancelar» o «tarjeta».", "Try another word, like “cancel” or “card”.")}</p>
                <button type="button" className="lc-b2" onClick={() => { c.setV(""); c.buscar(""); }}>{E2("Ver los temas", "See the topics")}</button></div>}
          </div>
        ) : t && tema(t) ? (
          <section data-screen-label="Ayuda · tema" data-tema={t}>
            <p className="lc-mt"><button type="button" className="lc-chipx" aria-label={E2(`Quitar el tema ${L(tema(t)!.label)}`, `Remove topic ${L(tema(t)!.label)}`)} onClick={() => router.push("/ayuda", { scroll: false })}>{L(tema(t)!.label)}<Ic n="x" s={16} /></button></p>
            {paraQuien(tema(t)!.audience, es) ? <p className="lc-mt"><Pildora>{paraQuien(tema(t)!.audience, es)}</Pildora></p> : null}
            <p className="lc-gris lc-mt">{nres(delTema.length)}</p>
            {delTema.map((x) => fila(x.slug, x.title))}
          </section>
        ) : <>
          {temas.length ? <div data-screen-label="Ayuda · temas"><Grupo t={E2("Temas", "Topics")}><div className="lc-k7te">
            {temas.map((x) => <a key={x.key} href={`/ayuda?t=${x.key}`} onClick={(e) => { e.preventDefault(); router.push(`/ayuda?t=${x.key}`); }}>{x.icon === "ticket" ? <Ico n="bol" /> : <Ic n={TRAZO[x.icon] ?? "lista"} />}{L(x.label)}</a>)}
          </div></Grupo></div> : null}
          {preguntan.length ? <div data-screen-label="Ayuda · lo que más preguntan"><Grupo t={E2("Lo que más nos preguntan", "What people ask most")}>{preguntan.map((z) => fila(z.slug, z.t, z.d))}</Grupo></div> : null}
        </>}
        {c.equipo ? <p className="lc-gris lc-mt">{E2("Ves también la ayuda del equipo porque eres del equipo de To’Latino. Un vecino nunca la ve.", "You also see team help because you are on the To’Latino team. Neighbors never see it.")}</p> : null}
        <Pie es={es} conSesion={c.conSesion} dib={c.dib} />
      </div>
    </div>
  );
}
