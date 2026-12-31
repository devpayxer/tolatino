import type { ReactNode } from "react";
import { ChipsMarcados, ColumnaFiltros, FilaIconos, HojaFiltros, InfoCard, OrdenarMenu, Paginacion, PestanasCategoria, TarjetaCategoria,
  type ChipMarcado, type CuerpoFiltrosProps, type ItemIcono, type PildoraCategoria } from "@tolatino/ui";
import type { Orden } from "@/lib/categoria";
import { EnlaceCat, EnlacePagina } from "./EnlaceCat";
import { SemillasComida } from "./SemillasComida";
import { BuscarEnCategoria } from "./BuscarEnCategoria";
import { AnchoCorrecto } from "./AnchoCorrecto";
import { ListaNueva } from "../../limpio/Puerta";
import type { ExtraLista } from "../../limpio/Lista";

/* C-018 → C-021 · LA CARCASA de la página de categoría (Prototipo APP-NEG-CAT, variante A): una sola vista para las 17 categorías. La columna de filtros
   fija a la izquierda (teléfono: la hoja «Filtros»), el centro limpio —título, cifras, aviso (banda de emergencia), pestañas y fila de iconos—,
   Patrocinados más bajo (se esconde al filtrar), los chips de lo marcado, Ordenar y las tarjetas A (de a 3 por fila; 12 por página, 8 en el teléfono).
   No decide nada: recibe ya armado lo que cada categoría pone (Comida.tsx y CategoriaVista.tsx arman sus datos; esta pieza solo los acomoda). Todo son
   enlaces: funciona sin JavaScript. Una sola copia por aparato (lib/ancho). */

export type TarjetaVista = { id: string; href: string; nombre: string; foto: string | null; verificado: boolean; calificacion: string; resenas: number; meta: string; estado: string; abierto: boolean; pildoras: PildoraCategoria[]; pro: boolean };
export type Atajo = { id: string; label: string; on: boolean; href: string };
type Txt = { filters: string; seeN: string; resultados: string; mapa: string; limpiar: string; volver: string; prev: string; next: string; paginas: string; pagina: string; irA: (p: number) => string; quitar: string; ordenar: string; sinResultados: string; /* C-1 · se dice al ordenar por «Más cerca»: los Pro van primero (decisión CM). */ proPrimero: string };

export type ArmazonProps = {
  /* data-categoria («comida», «belleza»…) */ clave: string; movil: boolean; es: boolean; txt: Txt;
  buscar: { ph: string; slug: string; label: string };
  titulo: string; cifras: string; volverHref: string;
  banda?: ReactNode; pestanas?: { id: string; label: string; activa: boolean; href: string }[]; pestanasAria?: string; iconos: ItemIcono[]; iconosAria: string; anchoItem?: number;
  /* la vitrina de Patrocinados ya armada, o null */ spons: ReactNode | null;
  filtros: CuerpoFiltrosProps; chips: ChipMarcado[]; limpiarTodo: string; atajos: Atajo[];
  n: number; rango: string; pagina: number; paginas: number; hrefPagina: (p: number) => string; cards: TarjetaVista[];
  ordenOpciones: { id: string; label: string; href: string }[]; orden: Orden; mapaHref: string; extraAcciones?: ReactNode;
  vacio?: ReactNode; semillas: { items: { id: string; name: string; address: string | null; phone: string | null }[]; titulo: string; sub: string; sinReclamar: string; esTuyo: string; reclamalo: string; llamar: string };
  /* 30 dic (MF) · Con cliente.limpio encendido, lo que la app nueva pinta con sus propias piezas. */ limpio?: ExtraLista;
};

/* La misma dirección con el mapa abierto. */
const conMapa = (h: string) => { const [r, a] = h.split("#"); return `${r}${r!.includes("?") ? "&" : "?"}ver=mapa${a ? `#${a}` : ""}`; };
/* La misma lista con el dibujo aprobado: las funciones y lo que no viaja al navegador se vuelven datos. */
function enLimpio(p: ArmazonProps, x: ExtraLista) {
  const { txt: { irA, ...txt }, filtros: { grupos, distancia, precio } } = p, url = (h?: string) => (x.mapa.on && h ? conMapa(h) : h ?? "");
  const seg = (s: typeof distancia) => (s ? { titulo: s.titulo, opciones: s.opciones.map((o) => ({ id: o.id, label: o.label, activa: o.activa, href: url(o.href) })) } : undefined);
  return <ListaNueva x={{ ...x, fecha: x.fecha ? { ...x.fecha, href: url(x.fecha.href) } : x.fecha }} clave={p.clave} movil={p.movil} es={p.es} titulo={p.titulo} cifras={p.cifras} volverHref={p.volverHref} buscar={p.buscar} txt={txt} pestanas={(p.pestanas ?? []).map((q) => ({ ...q, href: url(q.href) }))} pestanasAria={p.pestanasAria ?? ""} iconosAria={p.iconosAria}
    iconos={p.iconos.map((o) => ({ id: o.id, label: o.label, activo: o.activo, href: url(o.href), contador: o.contador, icono: o.icono, redondo: o.redondo }))} grupos={grupos.map((g) => ({ id: g.id, titulo: g.titulo, filas: g.filas.map((f) => ({ ...f, href: url(f.href) })), verMas: g.verMas ? { label: g.verMas.label, href: url(g.verMas.href) } : undefined }))}
    distancia={seg(distancia)} precio={seg(precio)} chips={p.chips.map((c) => ({ id: c.id, label: c.label, href: url(c.href) }))} limpiarTodo={url(p.limpiarTodo)} atajos={p.atajos.map((a) => ({ ...a, href: url(a.href) }))} n={p.n} rango={p.rango} pagina={p.pagina}
    paginas={Array.from({ length: p.paginas }, (_, i) => ({ n: i + 1, href: p.hrefPagina(i + 1), aria: irA(i + 1) }))} orden={p.orden} ordenOpciones={p.ordenOpciones.map((o) => ({ ...o, href: url(o.href) }))} mapaHref={conMapa(x.mapa.aqui)} semillas={p.semillas} />;
}

export function Armazon(p: ArmazonProps) {
  if (p.limpio) return enLimpio(p, p.limpio);
  const { movil, es, txt } = p, L = (a: string, b: string) => (es ? a : b);
  const tarjetas = p.cards.map((b) => (
    <TarjetaCategoria key={b.id} href={b.href} nombre={b.nombre} foto={b.foto} verificado={b.verificado} verificadoEtiqueta={L("Verificado", "Verified")} calificacion={b.calificacion} resenas={b.resenas}
      meta={b.meta} estado={b.estado} abierto={b.abierto} pildoras={b.pildoras} pro={b.pro} compacta={movil} Enlace={EnlacePagina} />));
  const limpiar = p.chips.length ? { label: txt.limpiar, href: p.limpiarTodo } : undefined;
  const ordenar = <OrdenarMenu opciones={p.ordenOpciones} valor={p.orden} prefijo={L("Ordenar:", "Sort:")} ariaLabel={txt.ordenar} compacta={movil} Enlace={EnlaceCat} />;
  const chipsBloque = <ChipsMarcados chips={p.chips} etiquetaQuitar={(x) => `${txt.quitar} ${x}`} limpiar={limpiar} compacta={movil} Enlace={EnlaceCat} />;
  const pag = <Paginacion pagina={p.pagina} paginas={p.paginas} hrefPagina={p.hrefPagina} rango={p.rango} etiquetaPagina={txt.pagina} anterior={txt.prev} siguiente={txt.next} ariaLabel={txt.paginas} irA={txt.irA} compacta={movil} Enlace={EnlacePagina} />;
  const encabezado = (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <EnlacePagina href={p.volverHref} className="inline-flex min-h-8 items-center self-start text-[13px] font-bold text-ink/60">‹ {txt.volver}</EnlacePagina>
      <h1 className="font-display font-extrabold leading-[1.05] tracking-[-0.045em]" style={{ fontSize: movil ? 30 : 38 }}>{p.titulo}</h1>
      <div className="font-mono font-bold tracking-[0.14em] text-ink/60" style={{ fontSize: movil ? 10.5 : 11 }}>{p.cifras}</div>
    </div>);
  const tabs = p.pestanas && p.pestanas.length > 1 ? <PestanasCategoria pestanas={p.pestanas} ariaLabel={p.pestanasAria ?? ""} Enlace={EnlaceCat} /> : null;
  const iconos = p.iconos.length ? <FilaIconos items={p.iconos} ariaLabel={p.iconosAria} compacta={movil} anchoItem={movil ? undefined : p.anchoItem} Enlace={EnlaceCat} /> : null;
  const listaVista = (
    <div id="resultados" data-fc-top="" style={{ scrollMarginTop: 90, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", justifyContent: "space-between" }}>
        <span className="font-display font-extrabold tracking-[-0.035em]" style={{ fontSize: movil ? 22 : 24 }} data-resultados={p.n}>{txt.resultados}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {p.extraAcciones}
          <EnlacePagina href={p.mapaHref} className="inline-flex items-center gap-1.5 rounded-full border text-[13px] font-bold" style={{ height: movil ? 44 : 36, padding: "0 14px", borderColor: movil ? "transparent" : "var(--tl-line-strong)" }}>{txt.mapa}</EnlacePagina>
          {ordenar}
        </span>
      </div>
      {p.orden === "near" && p.n > 0 && <div data-pro-primero=""><InfoCard padding="10px 14px"><span className="text-[13px] font-bold">{txt.proPrimero}</span></InfoCard></div>}
      {p.chips.length > 0 && (movil ? <div style={{ margin: "0 -18px" }}>{chipsBloque}</div> : chipsBloque)}
      {p.vacio}
      {p.n > 0 && (movil
        ? <div data-lista={p.clave}>{tarjetas}</div>
        : <div data-lista={p.clave} style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 14 }}>{tarjetas}</div>)}
      {pag}
      <SemillasComida items={p.semillas.items} titulo={p.semillas.titulo} sub={p.semillas.sub} sinReclamar={p.semillas.sinReclamar} esTuyo={p.semillas.esTuyo} reclamalo={p.semillas.reclamalo} llamar={p.semillas.llamar} />
    </div>);
  const enlaceAtajo = (a: Atajo) => (
    <EnlaceCat key={a.id} href={a.href} aria-current={a.on ? "true" : undefined} className="inline-flex flex-none items-center rounded-full border px-3.5 text-[13px] font-bold"
      style={{ height: 36, borderColor: a.on ? "var(--tl-ink)" : "var(--tl-line-strong)", background: a.on ? "var(--tl-ink)" : "var(--tl-white)", color: a.on ? "var(--tl-white)" : "var(--tl-ink)" }}>{a.label}</EnlaceCat>);

  return (
    <div data-pantalla="APP-NEG-CAT" data-categoria={p.clave} data-vista={movil ? "movil" : "escritorio"} className="mx-auto w-full max-w-[1440px] bg-white pb-[120px] lg:pb-10">
      <AnchoCorrecto movil={movil} />
      <BuscarEnCategoria ph={p.buscar.ph} slug={p.buscar.slug} label={p.buscar.label} />
      {movil ? (
        <div>
          <div style={{ padding: "16px 18px 6px" }}>{encabezado}</div>
          {p.banda && <div style={{ padding: "6px 18px 0" }}>{p.banda}</div>}
          {tabs && <div style={{ padding: "6px 18px 0" }}>{tabs}</div>}
          {iconos}
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 18px 0", overflowX: "auto" }} className="tl-cat-hs">
            <HojaFiltros abrirEtiqueta={txt.filters} cantidad={p.chips.length} titulo={txt.filters} cerrarEtiqueta={L("Cerrar", "Close")} verEtiqueta={p.n ? txt.seeN : txt.sinResultados}
              limpiar={limpiar} {...p.filtros} />
            {p.atajos.map(enlaceAtajo)}
          </div>
          {p.spons && <div style={{ paddingTop: 8 }}>{p.spons}</div>}
          <div style={{ padding: "14px 18px 0" }}>{listaVista}</div>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "flex-start" }}>
          <ColumnaFiltros titulo={txt.filters} ariaLabel={txt.filters} limpiar={limpiar} {...p.filtros} style={{ position: "sticky", top: 0, maxHeight: "100vh", overflowY: "auto" }} />
          <main style={{ flex: 1, minWidth: 0, padding: "24px 32px 48px", display: "flex", flexDirection: "column", gap: 22 }}>
            {encabezado}
            {p.banda}
            {(tabs || iconos) && <div>{tabs}{iconos}</div>}
            {p.spons}
            {listaVista}
          </main>
        </div>
      )}
    </div>
  );
}
