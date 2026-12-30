"use client";
/* El Centro de ayuda en la app nueva. Solo pinta: qué se puede leer lo decide el servidor. */
import "@tolatino/ui/limpio-ayuda.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Grupo, Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxCentro } from "../CentroAyuda";
import { Pie } from "./Comun";

type Bi = { es: string; en: string };
const TRAZO: Record<string, TrazoLc> = { users: "gente", search: "lupa", bag: "bolsa", calendar: "cal", ticket: "tarj", chat: "msj", store: "tienda", grid: "filtro", shield: "escu" };
export const paraQuien = (a: string, es: boolean) => (a === "equipo" ? (es ? "Solo equipo" : "Team only") : a === "negocio" ? (es ? "Para tu negocio" : "For your business") : a === "portero" ? (es ? "Para la puerta" : "For the door") : null);

export function CentroVista(c: CtxCentro) {
  const { es, q, t, temas, lista, hallados, v } = c;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = (x: Bi) => (es ? x.es : x.en || x.es), router = useRouter();
  const tema = (k: string) => temas.find((x) => x.key === k);
  const nres = (n: number) => `${n} ${n === 1 ? E2("resultado", "result") : E2("resultados", "results")}`;
  const fila = (slug: string, titulo: Bi) => <a key={slug} className="lc-k7ar" href={`/ayuda/${slug}`} data-ayuda={slug} onClick={(e) => { e.preventDefault(); router.push(`/ayuda/${slug}`); }}><b>{L(titulo)}</b></a>;
  const delTema = t ? lista.filter((x) => x.topic === t) : [];
  return (
    <div data-lc="" data-ayn="" data-pantalla="WEB-AYUDA" className="lc-pag"><div className="lc-conc">
      <div className="lc-ayp" style={{ width: "100%" }}>
        <BarraAtras t={E2("Centro de ayuda", "Help center")} volver={E2("Volver", "Back")} al={() => router.push("/soporte")} h1={false} />
        <h1 className="lc-hola" data-screen-label="Ayuda · título">{E2("¿Qué quieres saber?", "What do you want to know?")}</h1>
        <form role="search" className="lc-bmen" onSubmit={(e) => { e.preventDefault(); c.buscar(v); }}>
          <Ic n="lupa" s={20} /><input value={v} onChange={(e) => c.setV(e.target.value.slice(0, 120))} name="q" enterKeyHint="search" autoComplete="off" aria-label={E2("Buscar en la ayuda", "Search help")} placeholder={E2("Busca: devolución, cancelar, boletos", "Search: refund, cancel, tickets")} />
          {v ? <button type="button" className="lc-red" aria-label={E2("Borrar", "Clear")} onClick={() => { c.setV(""); if (q) c.buscar(""); }}><Ic n="x" s={18} /></button> : null}
        </form>
        {hallados ? (
          <div data-screen-label="Ayuda · resultados">
            {hallados.length ? <><p className="lc-gris lc-mt">{nres(hallados.length)} «{q}»</p>
              {hallados.map((h) => {
                const tm = tema(h.topic), meta = [tm ? L(tm.label) : "", h.audience === "equipo" ? E2("solo equipo", "team only") : ""].filter(Boolean).join(", ");
                return <a key={h.slug} className="lc-k7ar" data-ayuda={h.slug} href={`/ayuda/${h.slug}${h.lang !== (es ? "es" : "en") ? `?l=${h.lang}` : ""}`} onClick={(e) => { e.preventDefault(); router.push(`/ayuda/${h.slug}${h.lang !== (es ? "es" : "en") ? `?l=${h.lang}` : ""}`); }}>
                  <b>{L(h.title)}</b><small>{h.heading}: {h.snippet}</small>{meta ? <small>{meta}</small> : null}</a>;
              })}</>
              : <Vacio chico={false} icono={c.dib} t={E2("No encontramos nada con eso", "Nothing found for that")} d={E2("Prueba con otra palabra (por ejemplo «cancelar» o «tarjeta») o mira los temas.", "Try another word (for example “cancel” or “card”) or browse the topics.")} b={E2("Ver los temas", "See the topics")} al={() => { c.setV(""); c.buscar(""); }} />}
          </div>
        ) : t && tema(t) ? (
          <section data-screen-label="Ayuda · tema" data-tema={t}>
            <p className="lc-mt"><button type="button" className="lc-chipx" aria-label={E2(`Quitar el tema ${L(tema(t)!.label)}`, `Remove topic ${L(tema(t)!.label)}`)} onClick={() => router.push("/ayuda", { scroll: false })}>{L(tema(t)!.label)}<Ic n="x" s={16} /></button></p>
            <p className="lc-gris lc-mt">{L(tema(t)!.lead)}</p>
            {paraQuien(tema(t)!.audience, es) ? <p className="lc-mt"><Pildora>{paraQuien(tema(t)!.audience, es)}</Pildora></p> : null}
            <p className="lc-gris lc-mt">{nres(delTema.length)}</p>
            {delTema.map((x) => fila(x.slug, x.title))}
          </section>
        ) : <>
          {temas.length > 1 ? <div className="lc-enm" data-screen-label="Ayuda · temas"><Grupo t={E2("Temas", "Topics")}><div className="lc-k7te">
            {temas.map((x) => <button key={x.key} type="button" onClick={() => router.push(`/ayuda?t=${x.key}`)}><Ic n={TRAZO[x.icon] ?? "lista"} />{L(x.label)}</button>)}
          </div></Grupo></div> : null}
          {temas.map((s) => {
            const items = lista.filter((x) => x.topic === s.key);
            if (!items.length) return null;
            return <section key={s.key} className="lc-grc" data-screen-label="Ayuda · tema" data-tema={s.key}>
              <div className="lc-cab"><h2>{L(s.label)}</h2>{paraQuien(s.audience, es) ? <Pildora>{paraQuien(s.audience, es)}</Pildora> : null}</div>
              <p className="lc-gris">{L(s.lead)}</p>
              {items.map((x) => fila(x.slug, x.title))}
            </section>;
          })}
        </>}
        {c.equipo ? <p className="lc-gris lc-mt">{E2("Ves también la ayuda del equipo porque eres del equipo de To’Latino. Un vecino nunca la ve.", "You also see team help because you are on the To’Latino team. Neighbors never see it.")}</p> : null}
        <Pie es={es} t={E2("¿No encontraste lo que buscas?", "Didn’t find what you need?")} conSesion={c.conSesion} dib={c.dib} />
      </div>
      <aside className="lc-cml2" aria-label={E2("Temas", "Topics")}>
        <h2>{E2("Temas", "Topics")}</h2>
        {temas.map((x) => <Renglon key={x.key} ic={TRAZO[x.icon] ?? "lista"} t={L(x.label)} der={<span className="lc-gris">{x.n}</span>} al={() => router.push(`/ayuda?t=${x.key}`)} />)}
      </aside>
    </div></div>
  );
}
