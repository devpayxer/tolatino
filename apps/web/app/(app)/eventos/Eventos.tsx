/* APP-EVT-BUSQ · C-022 (canvas, «To'Latino Eventos búsqueda»; Henry eligió la variante B «Cartelera» el 17 dic): la cartelera de eventos con filtros, del mismo estilo que
   las categorías (C-018 → C-021) y con sus mismas piezas del sistema: ColumnaFiltros (escritorio) y HojaFiltros (teléfono), FilaIconos, ChipsMarcados, OrdenarMenu y
   Paginacion, más CarruselDias y FlyerEvento. Arriba: título y cifras con Mis boletos y Publica tu evento (escritorio) o el aviso negro de Mis boletos (teléfono) →
   carrusel de días (hoy + 6 + «más», cada uno con su número de eventos) → la fila de 11 iconos → (teléfono) «Filtros» y atajos → Patrocinados (3 flyers anchos; se
   esconde al filtrar) → «N eventos», chips, Ordenar → flyers 4:5 (4 columnas; 2 en el teléfono; 12 por página, 8 en el teléfono) → páginas → «¿Organizas un evento?».
   No decide nada: page.tsx valida la dirección y arma los datos (lib/evt-cartelera.ts); esto los acomoda. Todo son enlaces: funciona sin JavaScript. Una sola copia
   por aparato (lib/ancho). */
import { CarruselDias, ChipsMarcados, ColumnaFiltros, FilaIconos, FlyerEvento, HojaFiltros, IconoCategoria, OrdenarMenu, Paginacion,
  type ChipMarcado, type DiaCarrusel, type GrupoFiltro, type ItemIcono, type OpcionSegmento } from "@tolatino/ui";
import { EnlaceCat, EnlacePagina } from "../c/[slug]/EnlaceCat";
import { AnchoCorrecto } from "../c/[slug]/AnchoCorrecto";
import { PatrocinadosEventos, type PatFlyer } from "./PatrocinadosEventos";
import { DISTANCIAS, GRUPOS, ICONOS, ORDENES, alternar, filtrosPuestos, hrefCartelera, type Cartelera, type EstadoCartelera } from "@/lib/evt-cartelera";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ComponentType, ReactNode } from "react";
import type { CtxCartelera } from "./limpio/Cartelera";
import type { TarjetaEvt } from "@/lib/evt-publico";

export type FlyerDato = { id: string; href: string; titulo: string; foto: string | null; dia: string; edad: string | null; precio: string; gratis: boolean; hora: string; lugar: string; van: string };
type Props = {
  es: boolean; movil: boolean; ciudad: string; estado: string; s: EstadoCartelera; c: Cartelera; hoy: string; items: FlyerDato[]; spon: PatFlyer[];
  /* «Mis boletos»: cuántos boletos y RSVP tiene */ bol: number; rsvp: number;
  /* 30 dic (MF) · Con cliente.limpio, page.tsx pone `Vista` (limpio/Cartelera.tsx) y le pasa las tarjetas completas: pinta lo que aquí ya está armado. */
  Vista?: ComponentType<CtxCartelera>; tarjetas?: TarjetaEvt[]; patros?: (TarjetaEvt & { sid: string })[]; dib?: ReactNode;
};
const SEMANA = (es: boolean) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")]; };
const diaDe = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay(); };

export async function Eventos({ es, movil, ciudad, estado, s, c, hoy, items, spon, bol, rsvp, Vista, tarjetas, patros, dib }: Props) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = c.total, hay = filtrosPuestos(s) > 0;
  const href = (cambio: Partial<EstadoCartelera>) => hrefCartelera(s, cambio);
  const limpiarTodo = hrefCartelera({ ...s, dia: null, iconos: [], cuando: [], precio: [], edad: [], lugar: [], dist: "all" });
  const borrar = E2("Borrar todo", "Clear all");
  const verN = n === 0 ? E2("Sin resultados", "No results") : n === 1 ? E2("Ver 1 evento", "See 1 event") : E2(`Ver ${n} eventos`, `See ${n} events`);

  // ── El carrusel de días: hoy + 6 y «más»; tocar uno lo marca y otra vez lo quita (un día y un «Cuándo» no van juntos) ──
  const dias: DiaCarrusel[] = c.dias.map((d) => {
    const mas = d.i === 7, on = s.dia === d.fecha, w = mas ? E2("MÁS", "MORE") : d.i === 0 ? E2("HOY", "TODAY") : SEMANA(es)[diaDe(d.fecha)]!, num = mas ? "+" : String(Number(d.fecha.slice(8)));
    const cuenta = d.n ? (d.n === 1 ? E2("1 evento", "1 event") : E2(`${d.n} eventos`, `${d.n} events`)) : "—";
    return { id: d.fecha, semana: w, numero: num, cuenta, activo: on, vacio: d.n === 0, href: on ? href({ dia: null }) : href({ dia: d.fecha, cuando: [] }),
      etiqueta: mas ? E2(`Más adelante, ${cuenta}`, `Later on, ${cuenta}`) : `${w} ${num}, ${cuenta}` };
  });

  // ── La fila de 11 iconos (selección múltiple) ──
  const nombreIcono: Record<string, string> = {
    bachata: "Bachata", salsa: "Salsa", merengue: E2("Merengue y típico", "Merengue & típico"), urbano: E2("Reguetón y dembow", "Reggaeton & dembow"), banda: E2("Banda y norteño", "Banda & norteño"),
    karaoke: "Karaoke", comedia: E2("Comedia", "Comedy"), comida: E2("Comida", "Food"), comunidad: E2("Comunidad", "Community"), fe: E2("Fe", "Faith"), clase: E2("Clases", "Classes"),
  };
  const tam = movil ? 46 : 56;
  const iconos: ItemIcono[] = ICONOS.map((t) => {
    const on = s.iconos.includes(t.id), vacio = (c.iconos[t.id] ?? 0) === 0 && !on;
    return { id: t.id, label: nombreIcono[t.id]!, href: href({ iconos: alternar(s.iconos, t.id) }), activo: on,
      icono: <span style={{ display: "block", opacity: vacio ? 0.4 : 1 }}><IconoCategoria id={t.icono} size={tam} /></span> };
  });

  // ── Los filtros (columna en escritorio, hoja en el teléfono): cada opción con su número; las que darían 0, apagadas ──
  const etiqueta: Record<string, Record<string, string>> = {
    cuando: { hoy: E2("Hoy", "Today"), noche: E2("Esta noche", "Tonight"), finde: E2("Este fin de semana", "This weekend"), semana: E2("Próximos 7 días", "Next 7 days") },
    precio: { gratis: E2("Gratis", "Free"), boleto: E2("Con boleto", "Ticketed"), "20": E2("Hasta $20", "Up to $20") },
    edad: { todas: E2("Todas las edades", "All ages"), "18": E2("Desde 18", "18 and up"), "21": E2("21 o más", "21 and over") },
    lugar: { mesas: E2("Mesas y VIP", "Tables & VIP"), vivo: E2("Con artistas en vivo", "Live artists"), rep: E2("Se repite cada semana", "Repeats weekly") },
  };
  const titulos: Record<string, string> = { cuando: E2("Cuándo", "When"), precio: E2("Precio", "Price"), edad: E2("Edad", "Age"), lugar: E2("En el lugar", "At the venue") };
  const grupos: GrupoFiltro[] = GRUPOS.map((g) => ({
    id: g.id, titulo: titulos[g.id]!,
    filas: g.opciones.map((o) => {
      const on = s[g.id].includes(o.id);
      return { id: o.id, label: etiqueta[g.id]![o.id]!, count: c.grupos[g.id]![o.id] ?? 0, marcada: on, radio: g.unico,
        href: g.unico ? href({ [g.id]: on ? [] : [o.id], dia: null }) : href({ [g.id]: alternar(s[g.id], o.id) }) };
    }),
  }));
  const distancia = { titulo: E2("Distancia", "Distance"), opciones: DISTANCIAS.map(([id]): OpcionSegmento => ({ id, label: id === "all" ? E2("Todo", "All") : `${id} mi`, activa: s.dist === id, href: href({ dist: id }) })) };
  const filtros = { grupos, distancia, Enlace: EnlaceCat };

  // ── Lo marcado, como chips con «×» ──
  const chips: ChipMarcado[] = [];
  if (s.dia) { const d = dias.find((x) => x.id === s.dia); chips.push({ id: "dia", label: s.dia === "mas" ? E2("Más adelante", "Later on") : `${d?.semana ?? ""} ${d?.numero ?? ""}`.trim(), href: href({ dia: null }) }); }
  for (const t of ICONOS) if (s.iconos.includes(t.id)) chips.push({ id: `i-${t.id}`, label: nombreIcono[t.id]!, href: href({ iconos: alternar(s.iconos, t.id) }) });
  for (const g of GRUPOS) for (const o of g.opciones) if (s[g.id].includes(o.id)) chips.push({ id: `${g.id}-${o.id}`, label: etiqueta[g.id]![o.id]!, href: href({ [g.id]: alternar(s[g.id], o.id) }) });
  if (s.dist !== "all") chips.push({ id: "dist", label: E2(`Hasta ${s.dist} mi`, `Within ${s.dist} mi`), href: href({ dist: "all" }) });
  const limpiar = chips.length ? { label: borrar, href: limpiarTodo } : undefined;

  // ── Piezas sueltas ──
  const atajos = ([["noche", "cuando", E2("Esta noche", "Tonight")], ["gratis", "precio", E2("Gratis", "Free")], ["21", "edad", "21+"], ["mesas", "lugar", E2("Mesas y VIP", "Tables & VIP")]] as const).map(([id, g, label]) => {
    const on = s[g].includes(id);
    return { id, label, on, href: g === "cuando" ? href({ cuando: on ? [] : [id], dia: null }) : href({ [g]: alternar(s[g], id) }) };
  });
  const ordenOpciones = ORDENES.map((o) => ({ id: o, label: o === "fecha" ? E2("Fecha", "Date") : o === "cerca" ? E2("Más cerca", "Closest") : E2("Más populares", "Most popular"), href: href({ orden: o }) }));
  const pagH = (p: number) => `${hrefCartelera(s, { p })}#resultados`;
  const rango = n ? `${c.desde}–${c.hasta} ${E2("de", "of")} ${n}` : "";
  const resultados = n === 1 ? E2("1 evento", "1 event") : E2(`${n} eventos`, `${n} events`);
  const cifras = `${c.cifras.eventos} ${c.cifras.eventos === 1 ? E2("EVENTO", "EVENT") : E2("EVENTOS", "EVENTS")} · ${c.cifras.hoy} ${E2("HOY", "TODAY")} · ${c.cifras.gratisSemana} ${E2("GRATIS ESTA SEMANA", "FREE THIS WEEK")}`;
  const misHref = bol > 0 ? "/cuenta/boletos" : "/cuenta/guardados?f=evt";
  const sinNada = c.cifras.eventos === 0;
  const flyers = items.map((k) => <FlyerEvento key={k.id} {...k} Enlace={EnlacePagina} />);

  const pag = <Paginacion pagina={c.pagina} paginas={c.paginas} hrefPagina={pagH} rango={rango} etiquetaPagina={E2(`Página ${c.pagina} de ${c.paginas}`, `Page ${c.pagina} of ${c.paginas}`)}
    anterior={E2("Anterior", "Previous")} siguiente={E2("Siguiente", "Next")} ariaLabel={E2("Páginas", "Pages")} irA={(p) => E2(`Ir a la página ${p}`, `Go to page ${p}`)} compacta={movil} Enlace={EnlacePagina} />;
  const vacio = n === 0 && (
    <div data-vacio="" style={{ padding: "30px 8px", textAlign: "center", borderRadius: 18, background: "var(--tl-paper-2)", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <div className="font-display text-[18px] font-extrabold">{sinNada && !hay ? E2(`Todavía no hay eventos en ${ciudad}`, `There are no events in ${ciudad} yet`) : E2("No hay eventos con esos filtros", "No events with those filters")}</div>
      {hay && <EnlaceCat href={limpiarTodo} className="inline-flex min-h-11 items-center text-[14px] font-bold text-action">{E2("Borrar filtros", "Clear filters")}</EnlaceCat>}
    </div>);
  const lista = (
    <div id="resultados" data-fc-top="" style={{ scrollMarginTop: 90, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span className="font-display font-extrabold tracking-[-0.035em]" style={{ fontSize: movil ? 18 : 20 }} data-resultados={n}>{resultados}</span>
        {!movil && <ChipsMarcados chips={chips} etiquetaQuitar={(x) => `${E2("Quitar", "Remove")} ${x}`} limpiar={limpiar} Enlace={EnlaceCat} />}
        <span style={{ flex: 1 }} />
        {movil && chips.length > 0 && <EnlaceCat href={limpiarTodo} className="inline-flex min-h-11 min-w-11 items-center justify-center text-[13px] font-bold text-action">{E2("Borrar", "Clear")}</EnlaceCat>}
        <OrdenarMenu opciones={ordenOpciones} valor={s.orden} prefijo={E2("Ordenar:", "Sort:")} ariaLabel={E2("Ordenar", "Sort")} compacta={movil} Enlace={EnlaceCat} />
      </div>
      {vacio}
      {n > 0 && <div data-lista="eventos" style={{ display: "grid", gridTemplateColumns: `repeat(${movil ? 2 : 4}, minmax(0, 1fr))`, gap: movil ? "18px 12px" : "22px 18px" }}>{flyers}</div>}
      {pag}
    </div>);
  const publicar = (
    <div data-screen-label="APP-EVT-BUSQ · para quien organiza" style={{ padding: movil ? 16 : "20px 24px", borderRadius: 18, background: "var(--tl-white)", border: "1px solid var(--tl-line)", display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="font-display font-extrabold" style={{ fontSize: movil ? 15 : 17 }}>{E2("¿Organizas un evento?", "Do you organize an event?")}</div>
        <div className="text-ink/60" style={{ font: `600 ${movil ? 12.5 : 13}px var(--font-body)` }}>{E2("Publícalo gratis: To’Latino lo revisa y sale aquí, con RSVP o boletos.", "Publish it free: To’Latino reviews it and it shows here, with RSVP or tickets.")}</div>
      </div>
      <EnlacePagina href="/eventos/publicar" className="inline-flex flex-none items-center rounded-full bg-ink px-4 text-[13px] font-bold text-white" style={{ minHeight: 44 }}>{E2("Publica tu evento", "Publish your event")}</EnlacePagina>
    </div>);
  const patrocinados = spon.length > 0 && !hay ? <PatrocinadosEventos items={spon} es={es} movil={movil} /> : null;
  const titulo = E2(`Eventos en ${ciudad}`, `Events in ${ciudad}`);

  if (Vista) return <Vista {...{ es, movil, ciudad, estado, hoy, n, hay, verN, limpiarTodo, misHref, bol, rsvp, cifras, sinNada, chips, dib }} nFiltros={filtrosPuestos(s)}
    dias={dias.map((d) => ({ id: d.id, semana: d.semana, numero: d.numero, n: c.dias.find((x) => x.fecha === d.id)?.n ?? 0, activo: !!d.activo, vacio: !!d.vacio, href: d.href, etiqueta: d.etiqueta! }))}
    iconos={ICONOS.map((t) => ({ id: t.id, label: nombreIcono[t.id]!, href: href({ iconos: alternar(s.iconos, t.id) }), on: s.iconos.includes(t.id), vacio: (c.iconos[t.id] ?? 0) === 0 && !s.iconos.includes(t.id) }))}
    grupos={grupos.map((g) => ({ id: g.id, titulo: g.titulo, radio: g.filas.some((f) => !!f.radio), filas: g.filas.map((f) => ({ id: f.id, label: f.label, href: f.href ?? "", on: !!f.marcada, count: f.count ?? 0 })) }))}
    distancia={{ titulo: distancia.titulo, opciones: distancia.opciones.map((o) => ({ id: o.id, label: o.label, href: o.href!, on: !!o.activa })) }}
    atajos={atajos} orden={{ valor: s.orden, opciones: ordenOpciones }} pag={{ pagina: c.pagina, paginas: c.paginas, rango, antes: c.pagina > 1 ? pagH(c.pagina - 1) : null, despues: c.pagina < c.paginas ? pagH(c.pagina + 1) : null,
      cerca: Array.from({ length: c.paginas }, (_, i) => i + 1).filter((p) => p === 1 || p === c.paginas || Math.abs(p - c.pagina) <= 2).map((p) => [p, pagH(p)] as [number, string]) }}
    items={tarjetas ?? []} spon={patros ?? []} />;

  return (
    <div data-pantalla="APP-EVT-BUSQ" data-screen-label={movil ? "APP-EVT-BUSQ · móvil" : "APP-EVT-BUSQ · desktop"} data-vista={movil ? "movil" : "escritorio"} data-hoy={hoy} className="mx-auto w-full max-w-[1440px] bg-white pb-[120px] lg:pb-10">
      <AnchoCorrecto movil={movil} />
      {movil ? (
        <div style={{ padding: "14px 16px 0", display: "flex", flexDirection: "column", gap: 16 }}>
          <h1 className="sr-only">{`${titulo}, ${estado}`}</h1>
          {bol + rsvp > 0 && (
            <EnlacePagina href={misHref} className="flex items-center gap-[11px] rounded-2xl bg-ink px-3.5 py-3 text-white" style={{ minHeight: 44 }}>
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Mis boletos y RSVP", "My tickets & RSVPs")}</span>
                <span className="mt-0.5 block text-white/55" style={{ font: "600 9.5px var(--font-mono)", letterSpacing: ".1em" }}>{[bol ? `${bol} ${bol === 1 ? E2("BOLETO", "TICKET") : E2("BOLETOS", "TICKETS")}` : "", rsvp ? `${rsvp} RSVP` : ""].filter(Boolean).join(" · ")}</span></span>
              <span aria-hidden="true" className="text-[16px] font-bold">›</span>
            </EnlacePagina>)}
          <section data-screen-label="APP-EVT-BUSQ · cartelera" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 className="sr-only">{E2("Cartelera", "Listings")}</h2>
          <CarruselDias dias={dias} ariaLabel={E2("Días", "Days")} compacta Enlace={EnlaceCat} />
          <div style={{ margin: "0 -16px" }}><FilaIconos items={iconos} ariaLabel={E2("Géneros y tipos de evento", "Genres and event types")} compacta Enlace={EnlaceCat} /></div>
          <div className="tl-cat-hs" style={{ gap: 8, margin: "0 -16px", padding: "0 16px", alignItems: "center" }}>
            <HojaFiltros abrirEtiqueta={E2("Filtros", "Filters")} cantidad={filtrosPuestos(s)} titulo={E2("Filtros", "Filters")} cerrarEtiqueta={E2("Cerrar", "Close")} verEtiqueta={verN} limpiar={limpiar} {...filtros} />
            {atajos.map((a) => (
              // La píldora se ve de 36 (como en las categorías) y se toca en 44 (a11y9c: en el teléfono cada control de /eventos mide 44 × 44 o más).
              <EnlaceCat key={a.id} href={a.href} aria-current={a.on ? "true" : undefined} className="inline-flex min-h-11 flex-none items-center text-[13px] font-bold">
                <span className="inline-flex items-center rounded-full border px-3.5"
                  style={{ height: 36, borderColor: a.on ? "var(--tl-ink)" : "var(--tl-line-strong)", background: a.on ? "var(--tl-ink)" : "var(--tl-white)", color: a.on ? "var(--tl-white)" : "var(--tl-ink)" }}>{a.label}</span></EnlaceCat>))}
          </div>
          {chips.length > 0 && <div style={{ margin: "0 -16px" }}><ChipsMarcados chips={chips} etiquetaQuitar={(x) => `${E2("Quitar", "Remove")} ${x}`} compacta Enlace={EnlaceCat} /></div>}
          {patrocinados}
          {lista}
          {publicar}
          </section>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "flex-start" }}>
          <ColumnaFiltros titulo={E2("Filtros", "Filters")} ariaLabel={E2("Filtros", "Filters")} limpiar={limpiar} {...filtros} style={{ position: "sticky", top: 0, maxHeight: "100vh", overflowY: "auto" }} />
          <main style={{ flex: 1, minWidth: 0, padding: "26px 32px 48px", display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                <h1 className="font-display font-extrabold leading-[1.05] tracking-[-0.045em]" style={{ fontSize: 34 }}>{titulo}</h1>
                <div className="font-mono font-bold tracking-[0.14em] text-ink/60" style={{ fontSize: 11 }}>{cifras}</div>
              </div>
              <EnlacePagina href={misHref} className="inline-flex items-center rounded-full border-[1.5px] px-4 text-[13px] font-bold" style={{ height: 38, borderColor: "var(--tl-line-strong)" }}>{E2("Mis boletos", "My tickets")}</EnlacePagina>
              <EnlacePagina href="/eventos/publicar" className="inline-flex items-center rounded-full bg-ink px-4 text-[13px] font-bold text-white" style={{ height: 38 }}>{E2("Publica tu evento", "Publish your event")}</EnlacePagina>
            </div>
            <section data-screen-label="APP-EVT-BUSQ · cartelera" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
              <h2 className="sr-only">{E2("Cartelera", "Listings")}</h2>
              <CarruselDias dias={dias} ariaLabel={E2("Días", "Days")} Enlace={EnlaceCat} />
              <FilaIconos items={iconos} ariaLabel={E2("Géneros y tipos de evento", "Genres and event types")} anchoItem={92} Enlace={EnlaceCat} />
              {patrocinados}
              {lista}
              {publicar}
            </section>
          </main>
        </div>
      )}
    </div>
  );
}
