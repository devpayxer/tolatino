"use client";
/* 30 dic (MF) · Los resultados del Buscar nuevo: lo entendido, las pestañas por tipo, orden y filtros, cada sección, sin resultados y «¿No es lo que buscas?». */
import { enFrase, Hoja, Ic, mayu, recoger } from "@tolatino/ui/limpio-cliente";
import { useState, type ReactNode } from "react";
import { LINEA_FIJA } from "@/lib/comunidad-filtro";
import { FILTROS_DIETA, NOMBRES } from "@/lib/dieta";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import type { VistaBuscar } from "../buscar/Buscar";
import type { useBuscar } from "../buscar/usar-buscar";
import { EventoFila, Foton, llano, PeligroLimpio, PlatoFila, VacanteFila, VecinoFila } from "./BuscarFilas";
import { FilaLimpia } from "./Tarjeta";

const mas100 = (n: number) => (n >= 100 ? "100+" : n);

export function Resultados({ v, B, gente }: { v: VistaBuscar; B: ReturnType<typeof useBuscar>; gente: ReactNode }) {
  const { router, t, f, buscar, ir, recomendar, preguntar, alerta, pedirAlerta, vecL, vecMas, vecCarga, vecinosMasCargar, alertaVac, avisame, es, E2 } = B;
  const R = v.res!;
  const [ordenAbierto, setOrdenAbierto] = useState(false);
  const va = (h: string) => router.push(h);
  const PL = R.platos ?? null, EV = R.eventos ?? null, VA = R.vacantes ?? null;
  const tarjetas = R.tarjetas as TarjetaL[];
  const pestana = (id: string) => () => { ir({ tab: id === "all" ? null : id, p: null }); window.scrollTo(0, 0); };
  const titulo = (x: string, ver?: string, onVer?: () => void) => <div className="lc-st"><h2 className="lc-bq-h2">{x}</h2>{onVer ? <button type="button" className="lc-lnk" aria-label={`${ver}: ${x}`} onClick={onVer}>{ver}</button> : null}</div>;

  const botonAlerta = (clase: string) => <button type="button" className={clase} disabled={alerta} onClick={pedirAlerta}><Ic n={alerta ? "ok" : "camp"} s={19} />{alerta ? t.alertaOn : t.alerta}</button>;
  const botonPregunta = (clase: string) => <button type="button" className={clase} onClick={preguntar}><Ic n="gente" s={19} />{E2("Pregúntale al barrio", "Ask the neighborhood")}</button>;
  const botonRec = (clase: string) => <button type="button" className={clase} onClick={() => va(recomendar)}><Ic n="tienda" s={19} />{t.rec}</button>;

  // Las otras especialidades de lo buscado; la de la fila de arriba no se repite. Se quedan porque la mayoría no se alcanza desde Negocios (la lista filtra por familias).
  const arriba = R.tab === "all" && !R.nada ? R.top?.href : undefined, otras = R.subsLado.filter((s) => s.href !== arriba);
  const VER = E2("Ver todo", "See all");
  const vecinos = (lineas: number, n = 99) => <div className="lc-bq-filas">{vecL.slice(0, n).map((x) => <VecinoFila key={x.id} x={x} es={es} lineas={lineas} onIr={va} />)}</div>;
  const lineaFija = <p className="lc-bq-nota">{es ? LINEA_FIJA.es : LINEA_FIJA.en}</p>;
  const seccionVecinos = R.vecinos && vecL.length > 0 ? (
    <section data-screen-label="APP-BUSCAR · lo que dicen los vecinos">
      {titulo(E2("Lo que dicen los vecinos", "What neighbors say"), VER, R.vecinos.total > 2 ? pestana("vec") : undefined)}
      {vecinos(3, 2)}{lineaFija}
    </section>) : null;
  const seccionEventos = EV && EV.items.length > 0 ? (
    <section data-screen-label="APP-BUSCAR · eventos">
      {titulo(E2("Eventos", "Events"), VER, EV.total > 3 ? pestana("evt") : undefined)}
      <div className="lc-bq-filas">{EV.items.slice(0, 3).map((x) => <EventoFila key={x.fecha} x={x} es={es} onIr={va} />)}</div>
    </section>) : null;
  const seccionPlatos = PL && PL.items.length > 0 ? (
    <section data-screen-label="APP-BUSCAR · platos y servicios">
      {titulo(E2("Platos, productos y servicios", "Dishes, products & services"), VER, PL.total > 4 ? pestana("itm") : undefined)}
      <div className="lc-bq-filas">{PL.items.slice(0, 4).map((x) => <PlatoFila key={x.id} x={x} onIr={va} />)}</div>
    </section>) : null;
  const seccionVacantes = VA && VA.items.length > 0 ? (
    <section data-screen-label="APP-BUSCAR · empleos">
      <div className="lc-st"><h2 className="lc-bq-h2">{E2("Empleos", "Jobs")}</h2><small>{VA.total} {VA.total === 1 ? E2("vacante", "opening") : E2("vacantes", "openings")}, {v.ciudad}</small></div>
      <div className="lc-bq-filas">{VA.items.map((x) => <VacanteFila key={x.id} x={x} onIr={va} />)}</div>
      {alertaVac ? <p data-alerta-vacantes="1" className="lc-bq-listo"><Ic n="ok" s={18} />{E2(`Te avisamos de nuevas vacantes en ${v.ciudad}. Lo quitas en Mi cuenta › Avisos.`, `We will tell you about new jobs in ${v.ciudad}. Turn it off in My account › Notifications.`)}</p>
        : <button type="button" className="lc-b2 lc-bq-anc" onClick={avisame}><Ic n="camp" s={19} />{E2("Avísame de empleos nuevos", "Tell me about new jobs")}</button>}
    </section>) : null;
  const notYet = R.notYet ? (
    <div className="lc-bq-falta"><small>{enFrase(t.notYet)}</small><b>{R.notYet.t}</b><p>{t.notYetB}</p><div>{botonAlerta("lc-b1")}{botonRec("lc-b2")}</div></div>) : null;

  /* Las pestañas: solo las que tienen algo (o la que está puesta). */
  const tabs = ([["biz", t.biz, R.total], ["itm", E2("Platos y servicios", "Dishes & services"), PL?.total ?? 0], ["evt", E2("Eventos", "Events"), EV?.total ?? 0], ["vec", E2("Vecinos", "Neighbors"), R.vecinos?.total ?? 0]] as [string, string, number][])
    .filter(([id, , n]) => n > 0 || R.tab === id);
  const todo = tabs.reduce((a, x) => a + x[2], 0);

  return (
    <div data-screen-label="APP-BUSCAR · resultados">
      {R.peligro ? <PeligroLimpio p={R.peligro} es={es} onIr={va} /> : null}
      {!R.nada || R.intenciones.length > 0 ? <>
        <div className="lc-oculto"><small>{E2("Búsqueda en", "Search in")} {v.ciudad}{v.cat ? `, ${v.cat.label}` : ""}</small><h1>{recoger(R.titulo, es).replace(/ · /g, ", ")}</h1></div>
        {R.mostrarEntendido ? (
          <div className="lc-bq-ente"><span>{llano(t.und)}</span>
            {R.palabras.map((w) => { const i = v.q.indexOf(w), sin = i < 0 ? null : (v.q.slice(0, i) + v.q.slice(i + w.length)).replace(/\s+/g, " ").trim(), l = mayu(w.length > 24 ? `${w.slice(0, 23)}…` : w);
              return sin == null ? <i key={w} className="lc-chip">{l}</i> : <button key={w} type="button" className="lc-chip" data-si="" aria-label={`${E2("Quitar", "Remove")} ${w}`} onClick={() => (sin ? B.buscar(sin) : va(B.ruta))}>{l}<Ic n="x" s={15} /></button>; })}
            {R.intenciones.map((i) => <button key={i.k} type="button" className="lc-chip" data-si="" aria-label={`${E2("Quitar", "Remove")} ${recoger(i.label, es)}`} onClick={() => va(i.quitar)}>{recoger(i.label, es)}<Ic n="x" s={15} /></button>)}
          </div>) : null}
      </> : null}
      {tabs.length > 1 || R.tab !== "all" ? (
        <nav className="lc-bq-tabs lc-corre" aria-label={llano(t.resU)}>
          {([["all", t.todo, todo], ...tabs] as [string, string, number][]).map(([id, l, n]) => <button key={id} type="button" aria-current={R.tab === id ? "page" : undefined} onClick={pestana(id)}>{l} <small>{mas100(n)}</small></button>)}
        </nav>) : null}
      {R.tab === "biz" && R.total > 0 ? (
        <div className="lc-bq-opps lc-bq-filtros lc-corre">
          <button type="button" className="lc-opp" aria-haspopup="dialog" onClick={() => setOrdenAbierto(true)}><Ic n="filtro" s={17} />{t.sorts[R.orden as "rel"]}<Ic n="abajo" s={15} /></button>
          {R.rapidos.map((c) => <button key={c.k} type="button" className="lc-opp" aria-pressed={c.on} onClick={() => va(c.href)}>{recoger(c.l, es)}</button>)}
        </div>) : null}
      {ordenAbierto ? (
        <Hoja t={E2("Ordenar", "Sort")} cerrarL={t.cancel} onCerrar={() => setOrdenAbierto(false)}>
          {(["rel", "near", "best"] as const).map((o) => <button key={o} type="button" className="lc-bq-radio" aria-pressed={R.orden === o} onClick={() => { setOrdenAbierto(false); ir({ orden: o === "rel" ? null : o, p: null }); }}><i />{t.sorts[o]}</button>)}
          <p className="lc-bq-nota">{t.proNote}</p>
        </Hoja>) : null}
      {R.parcial ? <p className="lc-bq-parcial">{t.partial}</p> : null}

      {R.tab === "itm" && PL ? (
        <div data-screen-label="APP-BUSCAR · pestaña platos y servicios">
          <div className="lc-bq-opps lc-bq-filtros lc-corre">
            <button type="button" className="lc-opp" aria-pressed={!PL.ic} onClick={() => ir({ ic: null })}>{`${E2("Todos", "All")} ${PL.total}`}</button>
            {PL.cats.map((c) => <button key={c.slug} type="button" className="lc-opp" aria-pressed={PL.ic === c.slug} onClick={() => ir({ ic: c.slug })}>{`${c.l} ${c.n}`}</button>)}
            <button type="button" className="lc-opp" aria-pressed={PL.precio} onClick={() => ir({ io: PL.precio ? null : "price" })}>{E2("Precio más bajo", "Lowest price")}</button>
            {/* Solo las dietas que algún plato encontrado declara. */}
            {FILTROS_DIETA.filter((x) => PL.dietas.includes(x.id)).map((x) => { const n = NOMBRES[x.clave][x.v], on = PL.dieta.includes(x.id); return <button key={x.id} type="button" className="lc-opp" data-dieta={x.id} aria-pressed={on} onClick={() => ir({ id: (on ? PL.dieta.filter((y) => y !== x.id) : [...PL.dieta, x.id]).join(",") || null })}>{E2(n.es, n.en)}</button>; })}
          </div>
          {PL.dieta.length > 0 ? <p data-dieta-nota="" className="lc-bq-nota">{E2("Solo sale lo que el negocio declaró. Si tienes una alergia, pregúntale antes de pedir.", "Only what the business declared is shown. If you have an allergy, ask before ordering.")}</p> : null}
          {PL.items.length ? <div className="lc-bq-filas">{PL.items.map((x) => <PlatoFila key={x.id} x={x} onIr={va} />)}</div> : <p className="lc-bq-sin">{E2("Nada con ese filtro.", "Nothing with that filter.")}</p>}
        </div>
      ) : R.tab === "evt" ? (
        <div data-screen-label="APP-BUSCAR · pestaña eventos">
          <div className="lc-bq-opps lc-bq-filtros lc-corre">
            {([["all", E2("Todos", "All")], ["d0", E2("Hoy", "Today")], ["wk", E2("Este fin de semana", "This weekend")], ["free", E2("Gratis", "Free")]] as const).map(([k, l]) => (
              <button key={k} type="button" className="lc-opp" aria-pressed={(EV?.f ?? "all") === k} onClick={() => ir({ ef: k === "all" ? null : k })}>{l}</button>))}
          </div>
          {EV && EV.items.length ? <div className="lc-bq-filas">{EV.items.map((x) => <EventoFila key={x.fecha} x={x} es={es} onIr={va} />)}</div> : <p className="lc-bq-sin">{E2("No hay eventos con ese filtro.", "No events with that filter.")}</p>}
        </div>
      ) : R.tab === "vec" && R.vecinos ? (
        <div data-screen-label="APP-BUSCAR · vecinos">
          <p className="lc-bq-nota">{E2(`${mas100(R.vecinos.total)} publicaciones de vecinos, en orden de votos`, `${mas100(R.vecinos.total)} neighbor posts, ordered by votes`)}</p>
          {vecinos(4)}
          {vecMas ? <button type="button" className="lc-b2 lc-bq-anc" disabled={vecCarga} onClick={vecinosMasCargar}>{vecCarga ? E2("Cargando…", "Loading…") : E2("Ver más", "See more")}</button> : null}
          {lineaFija}{botonPregunta("lc-b2 lc-bq-anc")}
        </div>
      ) : R.nada ? (
        <div data-screen-label="APP-BUSCAR · sin resultados">
          <div className="lc-nada lc-bq-vacio">
            <span aria-hidden="true">{gente}</span>
            <h2>{R.falta ? R.nadaT : R.nadaT.split(E2(` en ${v.ciudad}`, ` in ${v.ciudad}`)).join("")}</h2>
            <p>{R.falta ? t.notYetB : E2("Escríbelo de otra forma, o pregúntale al barrio.", "Type it another way, or ask the neighborhood.")}</p>
            {R.dym ? <button type="button" className="lc-lnk" onClick={() => buscar(R.dym!)}>{f(t.dym, { x: R.dym })}</button> : null}
            <button type="button" className="lc-gde" onClick={preguntar}>{E2("Preguntar al barrio", "Ask the neighborhood")}</button><button type="button" className="lc-lnk" onClick={() => va("/negocios")}>{E2("Ver categorías", "See categories")}</button><div className="lc-bq-otros">{botonAlerta("lc-lnk")}{botonRec("lc-lnk")}</div>
          </div>
          {seccionEventos}{seccionVacantes}{seccionVecinos}
          <h2 className="lc-bq-h2">{llano(t.tryCats)}</h2>
          <div className="lc-bq-opps">{R.probar.map((c) => <button key={c.slug} type="button" className="lc-opp" onClick={() => va(`/c/${c.slug}`)}>{c.l}</button>)}</div>
        </div>
      ) : R.tab === "biz" ? (
        <div>
          <p className="lc-bq-nota">{f(t.conteo, { n: R.total }).toLowerCase()}{R.paginas > 1 ? `, ${f(t.pagina, { p: R.pagina + 1, n: R.paginas })}` : ""}</p>
          {/* Pro siempre antes que Free. */}
          {(["pro", "free"] as const).map((plan) => tarjetas.some((b) => b.plan === plan) ? <div key={plan} className="lc-bq-tarjs" data-lista={plan}>{tarjetas.filter((b) => b.plan === plan).map((b) => <FilaLimpia key={b.id} b={b} es={es} />)}</div> : null)}
          {R.paginas > 1 ? <div className="lc-bq-pags">{Array.from({ length: Math.min(R.paginas, 10) }, (_, i) => <button key={i} type="button" className="lc-opp" aria-current={i === R.pagina ? "page" : undefined} onClick={() => ir({ p: i + 1 })}>{i + 1}</button>)}</div> : null}
        </div>
      ) : (
        <div>
          {R.notYet?.primero ? notYet : null}
          {R.top ? (
            <button type="button" className="lc-bq-fp lc-bq-top" onClick={() => va(R.top!.href)}>
              <Foton src={R.top.img}><Ic n="lupa" /></Foton><span><span className="lc-bq-tit"><b>{R.top.t}</b></span><small>{[llano(R.top.eb), R.top.meta].filter(Boolean).join(", ")}</small></span><Ic n="sig" s={20} />
            </button>) : null}
          {R.total > 0 ? <section>
            {titulo(t.biz, VER, R.total > 4 ? pestana("biz") : undefined)}
            <div className="lc-bq-tarjs">{tarjetas.slice(0, 4).map((b) => <FilaLimpia key={b.id} b={b} es={es} />)}</div>
          </section> : null}
          {seccionPlatos}{seccionEventos}{seccionVacantes}
          {R.notYet && !R.notYet.primero ? notYet : null}
          {seccionVecinos}
          <div className="lc-invt"><p><b>{E2("¿No es lo que buscas?", "Not what you need?")}</b><small>{E2("Tus vecinos seguro saben.", "Your neighbors surely know.")}</small></p><button type="button" className="lc-b2" onClick={preguntar}>{E2("Preguntar", "Ask")}</button></div>
          <div className="lc-bq-otros">{botonAlerta("lc-lnk")}{botonRec("lc-lnk")}</div>
        </div>
      )}
      {otras.length > 0 ? <section className="lc-bq-subs"><h2 className="lc-bq-h2">{llano(t.catsU)}</h2><div className="lc-bq-opps">{otras.map((s) => <button key={s.href} type="button" className="lc-opp" onClick={() => va(s.href)}>{s.l}<small>{llano(s.m)}</small></button>)}</div></section> : null}
    </div>);
}
