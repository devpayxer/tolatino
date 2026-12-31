"use client";
/* 30 dic (MF) · APP-EVT-BUSQ en la app nueva (cliente.limpio). Todo lo decide Eventos.tsx (mismos enlaces, mismos conteos, misma página del servidor); aquí solo se pinta:
   título y «Mis boletos», días, géneros, lo de esta noche en grande, patrocinados, «N eventos» con su orden, los afiches y las páginas. Los filtros van en la columna (computadora) o en la hoja. */
import "@tolatino/ui/limpio-eventos.css";
import "@tolatino/ui/limpio-evento.css";
import { Hoja, Ic, useAvisoCorto } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./frase";
import { Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { EnlaceCat, EnlacePagina } from "../../c/[slug]/EnlaceCat";
import { AnchoCorrecto } from "../../c/[slug]/AnchoCorrecto";
import { contarEntradaPatrocinio } from "@/lib/contar-toque";
import { hora } from "@/lib/evt-comun";
import type { TarjetaEvt } from "@/lib/evt-publico";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useGuardar } from "../comun";
import { AficheE, diaPildora, TarjetaEvento } from "./TarjetaEvento";

type Enl = { id: string; label: string; href: string; on: boolean };
export type CtxCartelera = {
  es: boolean; movil: boolean; ciudad: string; estado: string; hoy: string; n: number; hay: boolean; nFiltros: number; verN: string; limpiarTodo: string; misHref: string; bol: number; rsvp: number; cifras: string; sinNada: boolean;
  dias: { id: string; semana: string; numero: string; n: number; activo: boolean; vacio: boolean; href: string; etiqueta: string }[];
  iconos: (Enl & { vacio: boolean })[]; grupos: { id: string; titulo: string; radio: boolean; filas: (Enl & { count: number })[] }[];
  distancia: { titulo: string; opciones: Enl[] }; chips: { id: string; label: string; href?: string }[]; atajos: Enl[];
  orden: { valor: string; opciones: { id: string; label: string; href: string }[] };
  pag: { pagina: number; paginas: number; rango: string; antes: string | null; despues: string | null; /* las páginas cercanas, con su dirección */ cerca: [number, string][] };
  items: TarjetaEvt[]; spon: (TarjetaEvt & { sid: string })[]; dib?: ReactNode;
};

export function CarteleraLimpia(c: CtxCartelera) {
  const { es, movil, ciudad, hoy, n, hay, items } = c, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const av = useAvisoCorto(), g = useGuardar(Object.fromEntries(items.map((x) => [x.id, x.saved])), av.avisar, es);
  const [hoja, setHoja] = useState(false);
  const hero = !hay && c.pag.pagina === 1 ? items.find((x) => x.ldate === hoy) ?? null : null;
  const Filtros = (
    <>
      {c.grupos.map((gr) => (
        <fieldset className="lc-grf" key={gr.id}><legend>{gr.titulo}</legend><div>
          {gr.filas.map((o) => (!o.count && !o.on
            ? <span key={o.id} className="lc-opp lc-off" aria-disabled="true">{o.label}<small>{o.count}</small></span>
            : <EnlaceCat key={o.id} href={o.href} className={`lc-opp${o.on ? " lc-si" : ""}`} aria-current={o.on ? "true" : undefined}>{o.label}<small>{o.count}</small></EnlaceCat>))}
        </div></fieldset>))}
      <fieldset className="lc-grf"><legend>{c.distancia.titulo}</legend><div>
        {c.distancia.opciones.map((o) => <EnlaceCat key={o.id} href={o.href} className={`lc-opp${o.on ? " lc-si" : ""}`} aria-current={o.on ? "true" : undefined}>{o.label}</EnlaceCat>)}
      </div></fieldset>
    </>);
  return (
    <div data-lc=""><div className="lc-pag lc-evp" data-pantalla="APP-EVT-BUSQ" data-screen-label={movil ? "APP-EVT-BUSQ · móvil" : "APP-EVT-BUSQ · desktop"} data-vista={movil ? "movil" : "escritorio"} data-hoy={hoy}>
      <AnchoCorrecto movil={movil} />
      <div className="lc-cmh">
        <div className="lc-evtit"><h1 className="lc-hola">{E2(`Eventos en ${ciudad}`, `Events in ${ciudad}`)}</h1><p className="lc-gris lc-solo-c">{enFrase(c.cifras)}</p></div>
        <EnlacePagina href={c.misHref} className="lc-b2"><Ic n="bol" s={19} />{E2("Mis boletos", "My tickets")}</EnlacePagina>
        <EnlacePagina href="/eventos/publicar" className="lc-b1 lc-solo-c">{E2("Publica tu evento", "Publish your event")}</EnlacePagina>
      </div>
      {c.bol + c.rsvp > 0 ? <EnlacePagina href={c.misHref} className="lc-ofer lc-solo"><b>{E2("Mis boletos y RSVP", "My tickets & RSVPs")}<small>{[c.bol ? `${c.bol} ${c.bol === 1 ? E2("boleto", "ticket") : E2("boletos", "tickets")}` : "", c.rsvp ? `${c.rsvp} RSVP` : ""].filter(Boolean).join(", ")}</small></b><Ic n="sig" s={20} /></EnlacePagina> : null}

      <section data-screen-label="APP-EVT-BUSQ · cartelera">
        <h2 className="lc-oculto">{E2("Cartelera", "Listings")}</h2>
        <nav className="lc-dias lc-evs" aria-label={E2("Días", "Days")} data-tl="CarruselDias">
          {c.dias.map((d) => {
            const x = <><small>{d.id === "mas" ? E2("Más", "More") : d.id === hoy ? E2("Hoy", "Today") : d.semana.charAt(0) + d.semana.slice(1).toLowerCase()}</small><b>{d.id === "mas" ? <Ic n="sig" s={19} /> : d.numero}</b><i>{d.n || "—"}</i></>;
            return d.vacio && !d.activo ? <span key={d.id} data-dia={d.id} className="lc-dia lc-off" aria-label={d.etiqueta} role="link" aria-disabled="true">{x}</span>
              : <EnlaceCat key={d.id} href={d.href} data-dia={d.id} data-dia-on={d.activo ? "" : undefined} className={`lc-dia${d.activo ? " lc-si" : ""}`} aria-current={d.activo ? "true" : undefined} aria-label={d.etiqueta}>{x}</EnlaceCat>;
          })}
        </nav>
        <nav className="lc-chips" aria-label={E2("Géneros y tipos de evento", "Genres and event types")} data-tl="FilaIconos">
          <button type="button" className={`lc-chip lc-solo${c.nFiltros ? " lc-si" : ""}`} aria-haspopup="dialog" onClick={() => setHoja(true)}><Ic n="filtro" s={19} />{E2("Filtros", "Filters")}{c.nFiltros ? `, ${c.nFiltros}` : ""}</button>
          {c.iconos.map((t) => <EnlaceCat key={t.id} href={t.href} className={`lc-chip${t.on ? " lc-si" : ""}${t.vacio ? " lc-tenue" : ""}`} aria-current={t.on ? "true" : undefined}>{t.label}</EnlaceCat>)}
        </nav>
        <div className="lc-opps lc-atajos lc-solo">{c.atajos.map((a) => <EnlaceCat key={a.id} href={a.href} className={`lc-opp${a.on ? " lc-si" : ""}`} aria-current={a.on ? "true" : undefined}>{a.label}</EnlaceCat>)}</div>

        <div className="lc-lisg lc-evg">
          <aside className="lc-filc lc-solo-c" aria-label={E2("Filtros", "Filters")}>
            <div className="lc-st"><h2>{E2("Filtros", "Filters")}</h2>{c.chips.length ? <EnlaceCat href={c.limpiarTodo} className="lc-lnk">{E2("Borrar todo", "Clear all")}</EnlaceCat> : null}</div>
            {Filtros}
          </aside>
          <div className="lc-evcol">
            {hero ? <>
              <EnlacePagina href={hero.href} className="lc-hoyn lc-evh" data-evento={hero.id}>
                <AficheE src={hero.img} ancho={640} urgente />
                <span className="lc-hnt"><em className="lc-queda" data-cl="">{hero.h0 >= 18 * 60 ? E2("Esta noche", "Tonight") : E2("Hoy", "Today")}</em></span>
                <span className="lc-hnb"><b>{hero.title}</b><span>{hero.venue}, {hora(hero.h0)}</span></span>
              </EnlacePagina>
              <EnlacePagina href="/eventos/esta-noche" className="lc-b2 lc-anc lc-evn">{E2("Pasar los afiches uno por uno", "Flip through the posters one by one")}</EnlacePagina>
            </> : null}

            {c.spon.length > 0 && !hay ? (
              <section className="lc-pats" data-screen-label="Eventos · Patrocinados (C-022)" data-patrocinados-evt={c.spon.length} aria-label={E2("Patrocinados", "Sponsored")}>
                {c.spon.map((p) => (
                  <EnlacePagina key={p.sid} href={p.href} className="lc-fcon lc-neb" data-patrocinado-evt={p.sid} onClick={() => contarEntradaPatrocinio("evento", p.sid)}>
                    <span className="lc-patf"><AficheE src={p.img} ancho={120} /></span>
                    <span><small>{E2("Patrocinado", "Sponsored")}</small><b>{p.title}</b><small>{p.venue}, {diaPildora(p.ldate, hoy, es)}, {hora(p.h0)}{p.edad ? `, ${p.edad}+` : ""}</small></span>
                    <span className="lc-b2">{p.price}</span>
                  </EnlacePagina>))}
              </section>) : null}

            <div id="resultados" data-fc-top="">
              <div className="lc-cnv">
                <b data-resultados={n}>{n === 1 ? E2("1 evento", "1 event") : E2(`${n} eventos`, `${n} events`)}</b>
                <label>{E2("Ordenar", "Sort")} <select value={c.orden.valor} aria-label={E2("Ordenar", "Sort")} onChange={(e) => router.push(c.orden.opciones.find((o) => o.id === e.target.value)?.href ?? "/eventos", { scroll: false })}>{c.orden.opciones.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
              </div>
              {c.chips.length ? (
                <div className="lc-opps lc-marcados" data-tl="ChipsMarcados">
                  {c.chips.map((x) => <EnlaceCat key={x.id} href={x.href ?? "/eventos"} className="lc-opp lc-si" aria-label={`${E2("Quitar", "Remove")} ${x.label}`}>{x.label}<Ic n="x" s={15} /></EnlaceCat>)}
                  <EnlaceCat href={c.limpiarTodo} className="lc-lnk">{movil ? E2("Borrar", "Clear") : E2("Borrar todo", "Clear all")}</EnlaceCat>
                </div>) : null}
              {n === 0 ? (
                <Vacio data-vacio="" t={c.sinNada && !hay ? E2(`Todavía no hay eventos en ${ciudad}`, `There are no events in ${ciudad} yet`) : E2("No hay eventos con esos filtros", "No events with those filters")}
                  b={hay ? E2("Borrar filtros", "Clear filters") : undefined} al={() => router.push(c.limpiarTodo, { scroll: false })} />
              ) : <div className="lc-crts" data-lista="eventos">{items.map((k) => <TarjetaEvento key={k.id} k={k} es={es} hoy={hoy} on={g.on[k.id] ?? k.saved} alGuardar={() => void g.toggle(k.id)} />)}</div>}
              {c.pag.paginas > 1 ? (
                <nav className="lc-pags" data-tl="Paginacion" aria-label={E2("Páginas", "Pages")}>
                  {c.pag.antes ? <EnlacePagina href={c.pag.antes} className="lc-b2">{E2("Anterior", "Previous")}</EnlacePagina> : <span />}
                  <p aria-label={E2(`Página ${c.pag.pagina} de ${c.pag.paginas}`, `Page ${c.pag.pagina} of ${c.pag.paginas}`)}>{E2(`Página ${c.pag.pagina} de ${c.pag.paginas}`, `Page ${c.pag.pagina} of ${c.pag.paginas}`)}<br />{c.pag.rango}</p>
                  <span className="lc-pagn lc-solo-c">{c.pag.cerca.map(([p, h]) => p === c.pag.pagina ? <b key={p} aria-current="page">{p}</b> : <EnlacePagina key={p} href={h} aria-label={E2(`Ir a la página ${p}`, `Go to page ${p}`)}>{p}</EnlacePagina>)}</span>
                  {c.pag.despues ? <EnlacePagina href={c.pag.despues} className="lc-b2">{E2("Siguiente", "Next")}</EnlacePagina> : <span />}
                </nav>) : null}
            </div>

            <section className="lc-publi lc-sec" data-screen-label="APP-EVT-BUSQ · para quien organiza">
              {c.dib ? <span aria-hidden="true">{c.dib}</span> : null}
              <div><h2>{E2("¿Organizas un evento?", "Do you organize an event?")}</h2><p>{E2("Viene con Pro: To’Latino lo revisa y sale aquí, con RSVP o boletos.", "Comes with Pro: To’Latino reviews it and it shows here, with RSVP or tickets.")}</p>
                <EnlacePagina href="/eventos/publicar" className="lc-b1">{E2("Publica tu evento", "Publish your event")}</EnlacePagina></div>
            </section>
          </div>
        </div>
      </section>
      {hoja ? (
        <Hoja t={E2("Filtros", "Filters")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setHoja(false)} data-screen-label="Eventos · filtros"
          pie={<>{c.chips.length ? <EnlaceCat href={c.limpiarTodo} className="lc-b2">{E2("Borrar todo", "Clear all")}</EnlaceCat> : null}<button type="button" className="lc-gde" onClick={() => setHoja(false)}>{c.verN}</button></>}>{Filtros}</Hoja>) : null}
      {av.aviso}
    </div></div>);
}
