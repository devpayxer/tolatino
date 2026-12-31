"use client";
/* 30 dic (LV, MF) · La lista de una categoría en la app nueva del cliente, del dibujo aprobado. Recibe LO MISMO que la carcasa de hoy (c/[slug]/Armazon.tsx): el servidor decide filtros, cuentas,
   orden, patrocinados y páginas; aquí todo sigue siendo enlaces. Una sola copia por aparato: la columna de filtros en la computadora, la hoja «Filtros» en el teléfono. */
import { bajito, enFrase, Hoja, Ic, Riel, Seccion, type TrazoLc, SinFoto } from "@tolatino/ui/limpio-cliente";
import "@tolatino/ui/limpio-lista.css";
import { Foto } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { contarToqueSemilla, contarEntradaPatrocinio } from "@/lib/contar-toque";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import { AnchoCorrecto } from "../c/[slug]/AnchoCorrecto";
import { BuscarEnCategoria } from "../c/[slug]/BuscarEnCategoria";
import { EnlaceCat, EnlacePagina } from "../c/[slug]/EnlaceCat";
import { vinoDeAqui } from "./Pasos";
import { TarjetaLimpia } from "./Tarjeta";

type Fila = { id: string; label: string; count?: number; marcada?: boolean; href: string; radio?: boolean };
type Segmento = { titulo: string; opciones: { id: string; label: string; activa: boolean; href: string }[] };
type Semilla = { id: string; name: string; address: string | null; phone: string | null };
type Op = { id: string; l: string };
/* Lo que solo trae la app nueva, ya decidido por el servidor. */
export type ExtraLista = {
  tarjetas: (TarjetaL & { linea: string })[]; patrocinados: { titulo: string; L: { sid: string; t: TarjetaL }[] };
  camiones?: { id: string; nombre: string; foto: string | null; lugar: string; cuando: string; aqui: boolean }[];
  mapa: { on: boolean; vista?: ReactNode; aqui: string }; // «Mapa» se abre dentro de la lista (?ver=mapa) y conserva los filtros
  fogones?: ReactNode; // «Fogones, para otro día» (limpio/OtroDia.tsx)
  accesos?: { l: string; href: string; icono: ReactNode; rojo?: boolean }[];
  aviso?: { k: "emergencia" | "banda"; t: string; s: string; cta: string; href: string; on: boolean } | null;
  fecha?: { l: string; on: boolean; href: string } | null;
  viaje?: { accion: string; destino: string; dia: string; destinos: Op[]; dias: Op[]; txt: { titulo: string; destino: string; dia: string; todos: string; cualquiera: string; buscar: string; nota: string } } | null;
  extra?: { l: string; href: string } | null;
  vacio?: { t: string; s: string; borrar: string | null; invita: string; icono: ReactNode } | null; recomendar: string;
};
export type ListaNuevaProps = {
  clave: string; movil: boolean; es: boolean; titulo: string; cifras: string; volverHref: string; buscar: { ph: string; slug: string; label: string };
  txt: { filters: string; seeN: string; resultados: string; mapa: string; limpiar: string; volver: string; prev: string; next: string; paginas: string; pagina: string; quitar: string; ordenar: string; sinResultados: string; proPrimero: string };
  pestanas: { id: string; label: string; activa: boolean; href: string }[]; pestanasAria: string; iconos: { id: string; label: string; activo?: boolean; href: string; contador?: number | string; icono: ReactNode; redondo?: boolean }[]; iconosAria: string;
  grupos: { id: string; titulo: string; filas: Fila[]; verMas?: { label: string; href: string } }[]; distancia?: Segmento; precio?: Segmento;
  chips: { id: string; label: string; href: string }[]; limpiarTodo: string; atajos: { id: string; label: string; on: boolean; href: string }[];
  n: number; rango: string; pagina: number; paginas: { n: number; href: string; aria: string }[]; orden: string; ordenOpciones: { id: string; label: string; href: string }[]; mapaHref: string;
  semillas: { items: Semilla[]; titulo: string; sub: string; sinReclamar: string; esTuyo: string; reclamalo: string; llamar: string }; x: ExtraLista;
};

/* Una opción de filtro: enlace con casilla o círculo. La que daría cero (y no está marcada) no se puede tocar, y lo dice. */
function Opcion({ f }: { f: Fila }) {
  const n = f.count === undefined ? null : <small>{f.count}</small>, rol = f.radio ? "radio" : "checkbox";
  if (f.count === 0 && !f.marcada) return <span className="lc-opp" role={rol} aria-checked={false} aria-disabled="true">{f.label}{n}</span>;
  return <EnlaceCat className="lc-opp" href={f.href} role={rol} aria-checked={!!f.marcada}>{f.label}{n}</EnlaceCat>;
}
function Filtros({ p }: { p: ListaNuevaProps }) {
  const seg = (s: Segmento | undefined, id: string, uno: boolean) => (s ? <div className="lc-grf" role="group" aria-labelledby={`lc-g-${id}`}><h3 id={`lc-g-${id}`}>{enFrase(s.titulo)}</h3><div>{[...s.opciones].sort((a, b) => +(b.id === "todas") - +(a.id === "todas")).map((o) => <Opcion key={o.id} f={{ id: o.id, label: o.label, marcada: o.activa, href: o.href, radio: uno }} />)}</div></div> : null);
  return <>{p.grupos.map((g) => <div key={g.id} className="lc-grf" role="group" aria-labelledby={`lc-g-${g.id}`}><h3 id={`lc-g-${g.id}`}>{enFrase(g.titulo)}</h3><div>{g.filas.map((f) => <Opcion key={f.id} f={f} />)}{g.verMas ? <EnlaceCat className="lc-lnk" href={g.verMas.href}>{g.verMas.label}</EnlaceCat> : null}</div></div>)}
    {seg(p.distancia, "dist", true)}{seg(p.precio, "precio", false)}</>;
}

export function ListaNueva(p: ListaNuevaProps) {
  const { es, txt, x, movil } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [hoja, setHoja] = useState<"filtros" | Semilla | null>(null), cerrar = () => setHoja(null), cerrarL = E2("Cerrar", "Close");
  const antes = E2("Anterior", "Previous"), despues = E2("Siguiente", "Next"), limpio = !p.chips.length, sig = p.paginas[p.pagina], ant = p.paginas[p.pagina - 2];
  const enMapa = x.mapa.on, mapaI: TrazoLc = enMapa ? "lista" : "mapa", mapaL = enMapa ? E2("Lista", "List") : txt.mapa, S = p.semillas;
  const cambia = () => { router.replace(enMapa ? x.mapa.aqui : p.mapaHref, { scroll: false }); if (movil) window.scrollTo(0, 0); };
  const paginaL = (h: { href: string } | undefined, l: string) => (h ? <EnlacePagina className="lc-b2" href={h.href}>{l}</EnlacePagina> : <span className="lc-b2" data-no="" aria-disabled="true">{l}</span>);
  return (
    <div data-lc="" data-pantalla="APP-NEG-CAT" data-categoria={p.clave} data-vista={movil ? "movil" : "escritorio"} data-mapa={enMapa ? "" : undefined} className="lc-pag lc-lis">
      <AnchoCorrecto movil={movil} /><BuscarEnCategoria ph={p.buscar.ph} slug={p.buscar.slug} label={p.buscar.label} />
      <div className="lc-ata"><EnlacePagina className="lc-red" href={p.volverHref} aria-label={E2("Volver", "Back")} onClick={(e) => { if (vinoDeAqui()) { e.preventDefault(); router.back(); } }}><Ic n="atras" /></EnlacePagina><h1>{p.titulo}</h1><EnlacePagina className="lc-red lc-tf0" href="/buscar" aria-label={E2("Buscar en todo", "Search everything")}><Ic n="lupa" /></EnlacePagina></div>
      <div className="lc-lisg">
        {movil ? null : <aside className="lc-filc" data-tl="ColumnaFiltros" aria-label={txt.filters}><div className="lc-st"><h2>{txt.filters}</h2>{limpio ? null : <EnlaceCat className="lc-lnk" href={p.limpiarTodo}>{txt.limpiar}</EnlaceCat>}</div><Filtros p={p} /></aside>}
        <div className="lc-lisc" style={{ minWidth: 0 }}>
          <div className="lc-lcab"><p className="lc-gris" data-cifras="">{bajito(p.cifras).split(" · ").slice(0, -1).join(", ").replace(/ (abiertos|open)$/, E2(" $1 ahora", " $1 now"))}</p>
            <form className="lc-bmen" action="/buscar" role="search"><Ic n="lupa" s={20} /><input type="hidden" name="cat" value={p.buscar.slug} /><input data-foco="caja" name="q" type="search" enterKeyHint="search" autoComplete="off" placeholder={p.buscar.ph} aria-label={p.buscar.ph} /></form></div>
          {x.accesos?.length ? <div className="lc-riel lc-acr">{x.accesos.map((a) => <EnlacePagina key={a.l} href={a.href} data-ro={a.rojo ? "" : undefined}>{a.icono}{a.l}</EnlacePagina>)}</div> : null}
          {x.viaje ? <Viaje v={x.viaje} /> : null}
          {x.aviso ? <EnlaceCat className="lc-emer" data-aviso={x.aviso.k} data-on={x.aviso.on ? "" : undefined} href={x.aviso.href}><Ic n="ale" s={26} /><span><b>{x.aviso.t}</b><small>{x.aviso.s}</small></span><em>{x.aviso.cta}</em></EnlaceCat> : null}
          {p.pestanas.length > 1 ? <nav className="lc-qts" data-tl="PestanasCategoria" aria-label={p.pestanasAria}>{p.pestanas.map((q) => <EnlaceCat key={q.id} href={q.href} aria-current={q.activa ? "true" : undefined}>{q.label}</EnlaceCat>)}</nav> : null}
          {p.iconos.length ? <nav className="lc-riel lc-icos" data-tl="FilaIconos" aria-label={p.iconosAria}>{p.iconos.map((o) => <EnlaceCat key={o.id} href={o.href} aria-current={o.activo ? "true" : undefined}><span data-ban={o.redondo ? "" : undefined}>{o.icono}{o.activo ? <i><Ic n="ok" s={14} /></i> : null}</span>{o.label}{o.contador !== undefined ? <small>{o.contador}</small> : null}</EnlaceCat>)}</nav> : null}
          {movil || p.atajos.length || x.fecha ? <div className="lc-chips">
            {movil ? <button type="button" className="lc-chip" data-si={limpio ? undefined : ""} aria-haspopup="dialog" onClick={() => setHoja("filtros")}><Ic n="filtro" s={18} />{txt.filters}{limpio ? "" : ` (${p.chips.length})`}</button> : null}
            {x.fecha ? <EnlaceCat className="lc-chip" data-chip="tufecha" data-si={x.fecha.on ? "" : undefined} aria-current={x.fecha.on ? "true" : undefined} href={x.fecha.href}><Ic n="cal" s={18} />{enFrase(x.fecha.l)}</EnlaceCat> : null}
            {p.atajos.map((a) => <EnlaceCat key={a.id} className="lc-chip" data-si={a.on ? "" : undefined} aria-current={a.on ? "true" : undefined} href={a.href}>{a.label}</EnlaceCat>)}</div> : null}
          {!enMapa && x.camiones?.length ? <Seccion t={E2("Camiones hoy", "Food trucks today")} ver={E2("Ver todo", "See all")} onVer={() => router.push("/camiones")} data-camiones-hoy=""><Riel antes={antes} despues={despues}>{x.camiones.map((c) => (
            <EnlacePagina key={c.id} className="lc-camh" href={`/n/${c.id}`}><span className="lc-rf0"><SinFoto s={28} />{c.foto ? <Foto src={c.foto} alt="" ancho={172} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}</span><span><b>{c.nombre}</b><small className="lc-lug">{c.lugar}</small><small className={c.aqui ? "lc-abi" : ""}>{c.cuando}</small></span></EnlacePagina>))}</Riel></Seccion> : null}
          {enMapa ? null : x.fogones ?? null}
          {!enMapa && x.patrocinados.L.length ? <Seccion t={x.patrocinados.titulo} data-patrocinados={String(x.patrocinados.L.length)}><Riel antes={antes} despues={despues}>{x.patrocinados.L.map((q) => <TarjetaLimpia key={q.sid} b={q.t} es={es} origen="patrocinados" patrocinada={q.sid} alEntrar={() => contarEntradaPatrocinio("negocio", q.sid)} />)}</Riel></Seccion> : null}

          <div id="resultados" style={{ scrollMarginTop: 90 }}>
            <div className="lc-cnt" data-mas={x.extra ? "" : undefined}><h2 data-resultados={p.n}>{limpio && p.n ? E2(`Todos en ${p.titulo}`, `All in ${p.titulo}`) : txt.resultados}</h2>
              <span className="lc-ordm">{x.extra ? <EnlacePagina className="lc-b2" href={x.extra.href}>{x.extra.l}</EnlacePagina> : null}
                <label data-tl="OrdenarMenu">{E2("Ordenar", "Sort")}<select aria-label={txt.ordenar} value={p.orden} style={{ width: `${(p.ordenOpciones.find((o) => o.id === p.orden)?.label.length ?? 10) + 3}ch` }} onChange={(e) => { const o = p.ordenOpciones.find((q) => q.id === e.target.value); if (o) router.push(o.href, { scroll: false }); }}>{p.ordenOpciones.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
                <button type="button" className="lc-b2 lc-pc" data-abre-mapa="" aria-pressed={enMapa} onClick={cambia}><Ic n={mapaI} s={18} />{mapaL}</button></span></div>
            {p.orden === "near" && p.n > 0 ? <p className="lc-gris" data-pro-primero="" style={{ marginBottom: 12 }}>{txt.proPrimero}</p> : null}
            {limpio ? null : <div className="lc-marc" data-tl="ChipsMarcados">{p.chips.map((c) => <EnlaceCat key={c.id} className="lc-mrc" href={c.href} aria-label={`${txt.quitar} ${c.label}`}>{c.label.replace(/ · /g, ", ")}<Ic n="x" s={15} /></EnlaceCat>)}<EnlaceCat className="lc-lnk" href={p.limpiarTodo}>{txt.limpiar}</EnlaceCat></div>}
            {x.vacio && !enMapa ? <div className="lc-nada">{x.vacio.icono}<h2>{x.vacio.t}</h2><p>{x.vacio.s}</p>{x.vacio.borrar ? <EnlaceCat className="lc-gde" href={x.vacio.borrar}>{txt.limpiar}</EnlaceCat> : null}<EnlacePagina className={x.vacio.borrar ? "lc-lnk" : "lc-gde"} href={x.recomendar}>{x.vacio.invita}</EnlacePagina></div> : null}
            <div className="lc-cuer">{p.n > 0 ? <div className="lc-rejl" data-lista={p.clave}>{x.tarjetas.map((b) => <TarjetaLimpia key={b.id} b={b} es={es} origen="categoria" linea={b.linea} />)}</div> : null}{enMapa ? x.mapa.vista : null}</div>
            {!enMapa && p.paginas.length > 1 ? <nav className="lc-pgs" data-tl="Paginacion" aria-label={txt.paginas}>{paginaL(ant, txt.prev)}<span>{txt.pagina}<small>{p.rango}</small></span>{paginaL(sig, txt.next)}</nav> : null}
          </div>
          {!enMapa && S.items.length ? <Seccion t={S.titulo} data-semillas=""><p className="lc-gris">{enFrase(S.sub)}</p><div className="lc-lbs">{S.items.map((s) => <button key={s.id} type="button" className="lc-lib" aria-haspopup="dialog" onClick={() => setHoja(s)}><span className="lc-cir"><Ic n="tienda" /></span><span><b>{s.name}</b><small>{s.address ?? enFrase(S.sinReclamar)}</small></span><Ic n="sig" s={20} /></button>)}</div></Seccion> : null}
          {!enMapa && p.n > 0 ? <div className="lc-invt"><p><b>{E2("¿Falta uno que conoces?", "Missing one you know?")}</b><small>{E2("Invítalo a publicar gratis.", "Invite them to list for free.")}</small></p><EnlacePagina className="lc-b2" href={x.recomendar}>{E2("Recomendar", "Recommend")}</EnlacePagina></div> : null}
        </div>
      </div>
      {movil ? <button type="button" className="lc-flot" data-abre-mapa="" onClick={cambia}><Ic n={mapaI} s={20} />{mapaL}</button> : null}
      {hoja === "filtros" ? <Hoja t={txt.filters} cerrarL={cerrarL} onCerrar={cerrar} data-tl="HojaFiltros" pie={<><EnlaceCat className="lc-b2" href={p.limpiarTodo}>{txt.limpiar}</EnlaceCat><button type="button" className="lc-gde" onClick={cerrar}>{p.n ? txt.seeN : txt.sinResultados}</button></>}><Filtros p={p} /></Hoja> : null}
      {hoja && hoja !== "filtros" ? <Hoja t={hoja.name} cerrarL={cerrarL} onCerrar={cerrar}>{hoja.address ? <p className="lc-gris" style={{ marginBottom: 12 }}>{hoja.address}</p> : null}
        {hoja.phone ? <a className="lc-lib" href={`tel:${hoja.phone}`} onClick={() => contarToqueSemilla(hoja.id, "categoria")}><span className="lc-cir"><Ic n="tel" /></span><span><b>{S.llamar}</b><small>{hoja.phone}</small></span><Ic n="sig" s={20} /></a> : null}
        {hoja.address ? <button type="button" className="lc-lib" onClick={() => abrirComoLlegar({ dir: hoja.address, nombre: hoja.name })}><span className="lc-cir"><Ic n="giro" /></span><span><b>{E2("Cómo llegar", "Directions")}</b><small>{hoja.address}</small></span><Ic n="sig" s={20} /></button> : null}
        <div className="lc-invt"><p><b>{S.esTuyo}</b><small>{enFrase(S.reclamalo)}</small></p><EnlacePagina className="lc-b1" href={`/publica?semilla=${hoja.id}`}>{E2("Reclamar", "Claim it")}</EnlacePagina></div></Hoja> : null}
    </div>);
}

/* Transporte · «¿A dónde vas?»: el mismo formulario normal de c/[slug]/BuscarViaje.tsx (funciona sin JavaScript). */
function Viaje({ v }: { v: NonNullable<ExtraLista["viaje"]> }) {
  const u = new URL(v.accion, "http://x"), campo = (n: string, l: string, val: string, todos: string, L: Op[]) => <label className="lc-vcampo"><b>{l}</b><select name={n} defaultValue={val}><option value="">{todos}</option>{L.map((o) => <option key={o.id} value={o.id}>{o.l}</option>)}</select></label>;
  return <form className="lc-viaj" action={u.pathname} method="get" data-buscar-viaje="" key={`${v.destino}|${v.dia}`}>{[...u.searchParams].map(([k, q]) => <input key={k} type="hidden" name={k} value={q} />)}<h2>{v.txt.titulo}</h2>
    {campo("destino", v.txt.destino, v.destino, v.txt.todos, v.destinos)}{campo("dia", v.txt.dia, v.dia, v.txt.cualquiera, v.dias)}<button type="submit" className="lc-gde">{v.txt.buscar}</button>{v.txt.nota ? <p className="lc-gris">{v.txt.nota}</p> : null}</form>;
}
