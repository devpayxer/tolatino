import { after } from "next/server";
import type { ReactNode } from "react";
import { ChipsMarcados, ColumnaFiltros, FilaIconos, HojaFiltros, Foto, IconoCategoria, OrdenarMenu, Paginacion, PestanasCategoria, TarjetaCategoria,
  type ChipMarcado, type GrupoFiltro, type ItemIcono, type OpcionSegmento, type PildoraCategoria } from "@tolatino/ui";
import { armarTarjetas } from "@/lib/tarjetas";
import { dondeTarjeta } from "@/lib/tarjeta";
import { mosaicos, nombresSub, resultados, ORDENES, filtroExtra, type Orden, type Pagina, type Filtro } from "@/lib/categoria";
import { ANTOJOS, ENTREGA, claveAntojo, contadoresComida, entregasDe, grupoDe, pedidoGrupos, reglaAntojo, TIPOS_LUGAR, type EstadoComida } from "@/lib/categoria-comida";
import { contarVistas, vitrinaCategoria } from "@/lib/patrocinio";
import { textosT } from "@/lib/cms";
import { usd } from "@/lib/dinero-comun";
import { contexto } from "@/lib/eventos";
import type { Lang } from "@/lib/idioma";
import type { Punto } from "@/lib/punto";
import type { Tarjeta } from "@/lib/tarjeta";
import { EnlaceCat, EnlacePagina } from "./EnlaceCat";
import { Patrocinados } from "./Patrocinados";
import { SemillasComida } from "./SemillasComida";
import { BuscarEnCategoria } from "./BuscarEnCategoria";
import { db } from "@/lib/db";

/* C-018 · Comida y Bebidas (APP-NEG-CAT · Comida; Henry eligió A el 17 dic): la columna de filtros fija a la izquierda (teléfono: la hoja «Filtros»), el centro
   limpio (título, cifras, pestañas «Qué se te antoja · Por país · Tipo de lugar» con su fila de iconos), Patrocinados más bajo (se esconde al filtrar),
   los chips de lo marcado, Ordenar y las tarjetas A de a 3 por fila (12 por página; 8 en el teléfono). El estado vive en la URL (?sub ?f ?pais ?tipo ?tab
   ?mas ?orden ?p) y el servidor lo valida y decide; todo son enlaces (funciona sin JavaScript). Una sola copia por aparato (lib/ancho). */

type SP = { sub?: string; f?: string; pais?: string; tipo?: string; tab?: string; mas?: string; orden?: string; p?: string };
type Tab = "ant" | "pais" | "lugar";
const TABS: Tab[] = ["ant", "pais", "lugar"];
const SUBS_VISIBLES = 8, PAISES_VISIBLES = 5;
const lista = (x: unknown) => (typeof x === "string" ? x.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 40) : []);

export async function ComidaPagina({ slug, cat, P, loc, lang, userId, sp, movil, fs, nombreCiudad }: {
  slug: string; cat: string; P: Pagina; loc: Punto & { c: { name: string; state: string } | null }; lang: Lang; userId: string | null; sp: SP; movil: boolean; fs: Filtro[]; nombreCiudad: string;
}) {
  const es = lang === "es", L = (a: string, b: string) => (es ? a : b), borrar = L("Borrar todo", "Clear all"), t = await textosT(lang), ctx = await contexto();
  const paises = (P.rows.find((r) => r.key === "pais")?.items ?? []).filter((x) => x.match?.subs?.length);
  const platos = (P.chapters.find((g) => g.key === "platos")?.items ?? []).filter((x) => x.match?.subs?.length);
  const nom = (x: { label: { es: string; en: string } }) => x.label[lang];

  // ── Lo que pide la URL, validado contra lo que la categoría ofrece de verdad (filter_options activos + filtroExtra + mosaicos) ──
  const reglas = mosaicos(P);
  for (const a of ANTOJOS) { const r = reglaAntojo(P, a.id); if (r) reglas.set(claveAntojo(a.id), r); }
  const sub = typeof sp.sub === "string" && reglas.has(sp.sub) ? sp.sub : null;
  const validos = new Set(fs.map((f) => f.key));
  /* Lo que el Super Admin apagó (filter_options) no se ofrece ni se acepta en la URL: Delivery, Pickup, Comer allí, Catering, De noche, Abierto, Verificados y 4.5. */
  const GESTIONADOS = new Set<string>([...ENTREGA, "noche", "open", "verified", "r45"]), activo = (k: string) => !GESTIONADOS.has(k) || validos.has(k);
  let f = [...new Set(lista(sp.f))].filter((k) => activo(k) && (validos.has(k) || filtroExtra(k)));
  const unaDe = (g: string) => { const v = f.filter((k) => grupoDe(k) === g); if (v.length > 1) f = f.filter((k) => grupoDe(k) !== g || k === v[v.length - 1]); };
  unaDe("dist");
  if (f.includes("r40") && f.includes("r45")) f = f.filter((k) => k !== "r40");
  const pais = [...new Set(lista(sp.pais))].filter((k) => paises.some((x) => x.key === k));
  const tipo = [...new Set(lista(sp.tipo))].filter((k) => platos.some((x) => x.key === k));
  const orden: Orden = (ORDENES as readonly string[]).includes(sp.orden ?? "") ? (sp.orden as Orden) : "rel";
  const tab: Tab = (TABS as string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "ant";
  const mas = lista(sp.mas).filter((k) => k === "pais" || k === "tipo");
  const pedida = Math.max(0, (parseInt(String(sp.p ?? "1"), 10) || 1) - 1);
  const filtrando = !!sub || f.length > 0 || pais.length > 0 || tipo.length > 0;

  const estado: EstadoComida = { sub: sub ? reglas.get(sub)! : null, filtros: f, pais, tipo };
  const porPagina = movil ? 8 : 12;
  const [res, cont] = await Promise.all([
    resultados({ punto: loc, cat, sub: estado.sub, filtros: f, orden, pagina: pedida, porPagina, ...pedidoGrupos(P, estado) }),
    contadoresComida(loc, cat, P, estado),
  ]);
  const ids = res.items.map((x) => x.id);
  const [tarjetas, entregas, nombresTipo, vit] = await Promise.all([
    armarTarjetas(loc.ciudad, res.items, lang, userId), entregasDe(ids),
    nombresSub([...new Set(res.items.map((x) => x.subs[0]).filter((x): x is string => !!x))], lang),
    // Patrocinados: solo sin filtros (se esconde al filtrar); la vitrina la decide el servidor, como siempre.
    filtrando ? Promise.resolve([]) : vitrinaCategoria(loc, cat, null, []),
  ]);
  const spon0 = vit.length ? await armarTarjetas(loc.ciudad, vit, lang, userId) : [];
  const patrocinados = spon0.map((x, i) => ({ sid: vit[i]!.sid, t: { ...x, offer: x.historia?.avisos.find((a) => a.t === "of")?.texto ?? null } as Tarjeta }));
  if (patrocinados.length && !ctx.robot) after(() => contarVistas("negocio", patrocinados.map((x) => x.sid), userId, userId ? null : ctx.dev));

  // Semillas (negocios sin reclamar que recomendó un vecino): al final de la primera página, sin filtros.
  const semillas = res.pagina === 0 && !filtrando ? (await db().query<{ id: string; name: string; address: string | null; phone: string | null }>(
    `select id::text, name, address, phone from seed_listings where city_id = $1 and category_id = $2 and status = 'shown' order by created_at desc limit 10`, [loc.ciudad, cat])).rows : [];

  // ── Direcciones: cada cambio de criterio vuelve a la página 1 (no lleva ?p); la página sí lleva #resultados ──
  type S = { sub: string | null; f: string[]; pais: string[]; tipo: string[]; orden: Orden; tab: Tab; mas: string[]; p: number };
  const ahora: S = { sub, f, pais, tipo, orden, tab, mas, p: 1 };
  const href = (c: Partial<S>) => {
    const s = { ...ahora, ...c }, q = new URLSearchParams();
    if (s.sub) q.set("sub", s.sub);
    if (s.f.length) q.set("f", s.f.join(","));
    if (s.pais.length) q.set("pais", s.pais.join(","));
    if (s.tipo.length) q.set("tipo", s.tipo.join(","));
    if (s.orden !== "rel") q.set("orden", s.orden);
    if (s.tab !== "ant") q.set("tab", s.tab);
    if (s.mas.length) q.set("mas", s.mas.join(","));
    if (s.p > 1) q.set("p", String(s.p));
    return `/c/${slug}${q.size ? `?${q}` : ""}`;
  };
  const alt = (xs: string[], k: string) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]);
  const tf = (k: string) => href({ f: alt(f, k) });
  /* Un solo valor del grupo (Distancia, Calificación): elegir otro lo cambia; tocar el elegido lo quita. */
  const unico = (g: string, k: string | null) => href({ f: [...f.filter((x) => grupoDe(x) !== g), ...(k && !f.includes(k) ? [k] : [])] });
  const limpiarTodo = href({ sub: null, f: [], pais: [], tipo: [] });

  // ── Los grupos de la columna (y de la hoja) ──
  const fila = (id: string, label: string, count: number | undefined, marcada: boolean, h: string, radio = false) => ({ id, label, count, marcada, href: h, radio });
  const verMas = (clave: "pais" | "tipo", total: number, visibles: number) => total > visibles
    ? { href: href({ mas: alt(mas, clave) }), label: mas.includes(clave) ? L("Ver menos", "See less") : L(`Ver los ${total}`, `See all ${total}`) } : undefined;
  const lugares = TIPOS_LUGAR.map((x) => fila(x.id, x.label[lang], cont.lugar[x.id] ?? 0, f.includes(`lugar-${x.id}`), tf(`lugar-${x.id}`)));
  const paisesVivos = paises.filter((x) => (cont.paisTotal[x.key] ?? 0) > 0 || pais.includes(x.key));
  const paisesVer = mas.includes("pais") ? paisesVivos : paisesVivos.slice(0, PAISES_VISIBLES);
  const platosVivos = platos.filter((x) => (cont.tipoTotal[x.key] ?? 0) > 0 || tipo.includes(x.key));
  const platosVer = mas.includes("tipo") ? platosVivos : platosVivos.slice(0, SUBS_VISIBLES);
  const grupos: GrupoFiltro[] = [
    { id: "lugar", titulo: L("Tipo de lugar", "Type of place"), filas: lugares },
    { id: "pais", titulo: L("País", "Country"), filas: paisesVer.map((x) => fila(`p-${x.key}`, nom(x), cont.pais[x.key] ?? 0, pais.includes(x.key), href({ pais: alt(pais, x.key) }))), verMas: verMas("pais", paisesVivos.length, PAISES_VISIBLES) },
    { id: "tipo", titulo: L("Tipo de comida", "Type of food"), filas: platosVer.map((x) => fila(`t-${x.key}`, nom(x), cont.tipo[x.key] ?? 0, tipo.includes(x.key), href({ tipo: alt(tipo, x.key) }))), verMas: verMas("tipo", platosVivos.length, SUBS_VISIBLES) },
    { id: "entrega", titulo: L("Cómo lo quieres", "How you want it"), filas: ([
      fila("delivery", "Delivery", cont.entrega.delivery ?? 0, f.includes("delivery"), tf("delivery")), fila("pickup", "Pickup", cont.entrega.pickup ?? 0, f.includes("pickup"), tf("pickup")),
      fila("dinein", L("Comer allí", "Dine in"), cont.entrega.dinein ?? 0, f.includes("dinein"), tf("dinein")), fila("catering", "Catering", cont.entrega.catering ?? 0, f.includes("catering"), tf("catering"))]).filter((r) => activo(r.id)) },
    { id: "ahora", titulo: L("Ahora", "Right now"), filas: ([
      fila("open", L("Abierto ahora", "Open now"), cont.ahora.open ?? 0, f.includes("open"), tf("open")), fila("oferta", L("Con oferta", "With a deal"), cont.ahora.oferta ?? 0, f.includes("oferta"), tf("oferta")),
      fila("verified", L("Verificados", "Verified"), cont.ahora.verified ?? 0, f.includes("verified"), tf("verified")), fila("noche", L("Abierto de noche", "Open late"), cont.ahora.noche ?? 0, f.includes("noche"), tf("noche"))]).filter((r) => activo(r.id)) },
    { id: "calif", titulo: L("Calificación", "Rating"), filas: ([
      fila("cq", L("Cualquiera", "Any"), undefined, !f.includes("r40") && !f.includes("r45"), unico("calif", null), true),
      fila("r40", L("4.0 o más", "4.0 & up"), undefined, f.includes("r40"), unico("calif", "r40"), true), fila("r45", L("4.5 o más", "4.5 & up"), undefined, f.includes("r45"), unico("calif", "r45"), true)]).filter((r) => activo(r.id) || r.id === "cq") },
  ].filter((g) => g.filas.length > 0);
  const distancia = { titulo: L("Distancia", "Distance"), opciones: ([["mi1", "1 mi"], ["mi3", "3 mi"], ["mi5", "5 mi"]] as const).map(([k, l]): OpcionSegmento => ({ id: k, label: l, activa: f.includes(k), href: unico("dist", k) }))
    .concat([{ id: "todas", label: L("Todas", "All"), activa: !f.some((k) => grupoDe(k) === "dist"), href: unico("dist", null) }]) };
  const precio = { titulo: L("Precio", "Price"), opciones: ([1, 2, 3] as const).map((n): OpcionSegmento => ({ id: `precio${n}`, label: "$".repeat(n), activa: f.includes(`precio${n}`), href: tf(`precio${n}`) })) };

  // ── Lo marcado, como chips con «×» ──
  const chips: ChipMarcado[] = [];
  if (sub) { const a = ANTOJOS.find((x) => claveAntojo(x.id) === sub); chips.push({ id: sub, label: a ? a.label[lang] : sub, href: href({ sub: null }) }); }
  for (const k of f) {
    const g = grupoDe(k), lugar = k.startsWith("lugar-") ? TIPOS_LUGAR.find((x) => x.id === k.slice(6))?.label[lang] : null;
    const label = lugar ?? (g === "dist" ? L(`Hasta ${k.slice(2)} mi`, `Within ${k.slice(2)} mi`) : g === "precio" ? "$".repeat(Number(k.slice(6)))
      : k === "r40" ? L("4.0 o más", "4.0 & up") : k === "r45" ? L("4.5 o más", "4.5 & up") : k === "oferta" ? L("Con oferta", "With a deal") : k === "noche" ? L("Abierto de noche", "Open late")
      : k === "dinein" ? L("Comer allí", "Dine in") : k === "open" ? L("Abierto ahora", "Open now") : k === "verified" ? L("Verificados", "Verified") : (fs.find((x) => x.key === k)?.label ?? k));
    chips.push({ id: `f-${k}`, label, href: tf(k) });
  }
  for (const k of pais) chips.push({ id: `p-${k}`, label: nom(paises.find((x) => x.key === k)!), href: href({ pais: alt(pais, k) }) });
  for (const k of tipo) chips.push({ id: `t-${k}`, label: nom(platos.find((x) => x.key === k)!), href: href({ tipo: alt(tipo, k) }) });

  // ── Pestañas y la fila de iconos de la pestaña viva ──
  const pestanas = [{ id: "ant", label: L("Qué se te antoja", "What are you craving") }, { id: "pais", label: L("Por país", "By country") }, { id: "lugar", label: L("Tipo de lugar", "Type of place") }]
    .map((x) => ({ ...x, activa: tab === x.id, href: href({ tab: x.id as Tab }) }));
  const tam = movil ? 46 : 56;
  const icono = (id: string): ReactNode => <IconoCategoria id={id} size={tam} />;
  const items: ItemIcono[] = tab === "ant"
    ? ANTOJOS.filter((a) => (cont.antojo[a.id] ?? 0) > 0 || sub === claveAntojo(a.id)).map((a) => ({ id: a.id, label: a.label[lang], href: href({ sub: sub === claveAntojo(a.id) ? null : claveAntojo(a.id) }), activo: sub === claveAntojo(a.id), icono: icono(a.icono) }))
    : tab === "pais"
      ? paisesVivos.map((x) => ({ id: x.key, label: nom(x), href: href({ pais: alt(pais, x.key) }), activo: pais.includes(x.key), redondo: true, contador: cont.paisTotal[x.key] ?? 0,
        icono: x.flag && /^[a-z]{2}$/.test(x.flag) ? <Foto src={`/assets/flags/${x.flag}.png`} alt="" ancho={tam * 2} width={tam} height={tam} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null }))
      : TIPOS_LUGAR.map((x) => ({ id: x.id, label: x.label[lang], href: tf(`lugar-${x.id}`), activo: f.includes(`lugar-${x.id}`), contador: cont.lugarTotal[x.id] ?? 0, icono: icono(x.icono) }));
  const anchoItem = tab === "ant" ? 86 : tab === "pais" ? 94 : 120;

  // ── Las tarjetas: todo viene de la consulta (lo que el negocio configuró); lo que no tiene dato no sale ──
  const pil = (x: PildoraCategoria) => x;
  const cards = res.items.map((b, i) => {
    const tj = tarjetas[i]!, en = entregas.get(b.id);
    const pildoras: PildoraCategoria[] = [];
    if (b.lugar === "truck") pildoras.push(pil({ texto: "Food truck", tono: "ambar" }));
    else if (b.lugar === "casa") pildoras.push(pil({ texto: L("Hecho en casa", "Home-made"), tono: "verde" }));
    /* «Hoy»: abierto ahora o abre más tarde hoy («Cerrado · abre 11 AM», sin día ni «mañana»). */
    const hoy = b.open || /(abre|opens) \d/.test(tj.status);
    if (hoy && en?.delivery) pildoras.push(pil({ texto: L("Entrega hoy", "Delivery today"), tono: "verde" }));
    else if (hoy && en?.pickup) pildoras.push(pil({ texto: L(`Recoge en ${en.prepMin} min`, `Pickup in ${en.prepMin} min`), tono: "verde" }));
    if (b.oferta) pildoras.push(pil({ texto: b.oferta, tono: "oferta" }));
    if (en?.delivery && en.feeCents > 0) pildoras.push(pil({ texto: es ? `${usd(en.feeCents)} envío` : `${usd(en.feeCents)} delivery`, tono: "gris" }));
    const donde = dondeTarjeta(b.cat, b.mi, b.radius, b.fromHome, lang), anos = b.anos != null && b.anos >= 1 ? `${b.anos} ${es ? (b.anos === 1 ? "AÑO" : "AÑOS") : b.anos === 1 ? "YEAR" : "YEARS"}` : b.precio ? "$".repeat(b.precio) : "";
    const meta = [nombresTipo.get(b.subs[0] ?? "") ?? "", donde, anos].filter(Boolean).join(" · ");
    return <TarjetaCategoria key={b.id} href={`/n/${b.id}`} nombre={b.name} foto={tj.photo} verificado={tj.verified} verificadoEtiqueta={L("Verificado", "Verified")}
      calificacion={b.reviews > 0 && b.rating ? b.rating.toFixed(1) : L("Nuevo", "New")} resenas={b.reviews > 0 && b.rating ? b.reviews : 0} meta={meta}
      estado={tj.status.replace(/^(Abierto|Open) · (hasta|until) /, (_m, a: string) => `${a} · ${es ? "cierra" : "closes"} `)} abierto={tj.open} pildoras={pildoras} pro={b.pro} compacta={movil} Enlace={EnlacePagina} />;
  });

  const n = res.total, resultadosTxt = `${n} ${n === 1 ? t.result : t.results}`, hasta = Math.min(n, res.pagina * porPagina + res.items.length);
  const rango = n ? `${res.pagina * porPagina + 1}–${hasta} ${L("de", "of")} ${n}` : "";
  const mapaHref = `/mapa?${new URLSearchParams({ cat: slug, ctx: "1", ...(sub ? { sub } : {}), ...(f.length ? { f: f.join(",") } : {}) })}`;
  const ordenar = <OrdenarMenu opciones={ORDENES.map((o) => ({ id: o, label: t.sorts[o], href: href({ orden: o }) }))} valor={orden} prefijo={L("Ordenar:", "Sort:")} ariaLabel={L("Ordenar", "Sort")} compacta={movil} Enlace={EnlaceCat} />;
  const chipsBloque = <ChipsMarcados chips={chips} etiquetaQuitar={(x) => `${L("Quitar", "Remove")} ${x}`} limpiar={chips.length ? { label: borrar, href: limpiarTodo } : undefined} compacta={movil} Enlace={EnlaceCat} />;
  const lugar = loc.c ? `${loc.c.name.toUpperCase()}, ${loc.c.state}` : nombreCiudad.toUpperCase();
  const cifras = movil ? `${cont.total} ${t.statsBiz} · ${cont.abiertos} ${L("ABIERTOS", "OPEN")} · ${lugar}` : `${cont.total} ${t.statsBiz} · ${cont.abiertos} ${t.statsOpen} · ${lugar}`;
  const vacio = n === 0 && (
    <div style={{ border: "1px solid var(--tl-line-strong)", borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="font-display text-[19px] font-extrabold tracking-[-0.03em]">{filtrando ? t.emptyFilters : t.emptyNone.replace("{x}", P.title[lang].toLowerCase()).replace("{c}", nombreCiudad)}</div>
      <div className="text-[13.5px] leading-[1.6] text-ink/75">{t.emptyBody}</div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        {filtrando && <EnlaceCat href={limpiarTodo} className="inline-flex min-h-11 items-center text-[13px] font-bold text-action">{borrar}</EnlaceCat>}
        <EnlacePagina href={`/recomendar?cat=${cat}`} className="inline-flex min-h-11 items-center text-[13px] font-bold text-action">{t.invite}</EnlacePagina>
      </div>
    </div>);
  const pag = <Paginacion pagina={res.pagina + 1} paginas={res.paginas} hrefPagina={(p) => `${href({ p })}#resultados`} rango={rango} etiquetaPagina={L(`Página ${res.pagina + 1} de ${res.paginas}`, `Page ${res.pagina + 1} of ${res.paginas}`)}
    anterior={t.prev} siguiente={t.next} ariaLabel={L("Páginas", "Pages")} irA={(p) => L(`Ir a la página ${p}`, `Go to page ${p}`)} compacta={movil} Enlace={EnlacePagina} />;
  const spons = <Patrocinados items={patrocinados} titulo={t.spon} es={es} bajo />;
  const encabezado = (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <EnlacePagina href="/negocios" className="inline-flex min-h-8 items-center self-start text-[13px] font-bold text-ink/60">‹ {t.allCatsTitle}</EnlacePagina>
      <h1 className="font-display font-extrabold leading-[1.05] tracking-[-0.045em]" style={{ fontSize: movil ? 30 : 38 }}>{P.title[lang]}</h1>
      <div className="font-mono font-bold tracking-[0.14em] text-ink/60" style={{ fontSize: movil ? 10.5 : 11 }}>{cifras}</div>
    </div>);
  const iconos = <FilaIconos items={items} ariaLabel={L("Elige un antojo, un país o un tipo de lugar", "Pick a craving, a country or a type of place")} compacta={movil} anchoItem={movil ? undefined : anchoItem} Enlace={EnlaceCat} />;
  const tabs = <PestanasCategoria pestanas={pestanas} ariaLabel={L("Cómo explorar", "How to explore")} Enlace={EnlaceCat} />;
  const listaVista = (
    <div id="resultados" data-fc-top="" style={{ scrollMarginTop: 90, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", justifyContent: "space-between" }}>
        <span className="font-display font-extrabold tracking-[-0.035em]" style={{ fontSize: movil ? 22 : 24 }} data-resultados={n}>{resultadosTxt}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <EnlacePagina href={mapaHref} className="inline-flex items-center gap-1.5 rounded-full border text-[13px] font-bold" style={{ height: movil ? 44 : 36, padding: "0 14px", borderColor: movil ? "transparent" : "var(--tl-line-strong)" }}>{L("Mapa", "Map")}</EnlacePagina>
          {ordenar}
        </span>
      </div>
      {chips.length > 0 && (movil ? <div style={{ margin: "0 -18px" }}>{chipsBloque}</div> : chipsBloque)}
      {vacio}
      {n > 0 && (movil
        ? <div data-lista="comida">{cards}</div>
        : <div data-lista="comida" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 14 }}>{cards}</div>)}
      {pag}
      <SemillasComida items={semillas} titulo={t.freeTitle.replace("{c}", nombreCiudad)} sub={t.freeSub} sinReclamar={t.seedUnclaimed} esTuyo={t.seedYours} reclamalo={t.seedClaim} llamar={t.call} />
    </div>);
  const filtrosCuerpo = { grupos, distancia, precio, Enlace: EnlaceCat };

  return (
    <div data-pantalla="APP-NEG-CAT" data-categoria="comida" data-vista={movil ? "movil" : "escritorio"} className="mx-auto w-full max-w-[1440px] bg-white pb-[120px] lg:pb-10">
      <BuscarEnCategoria ph={L(`Buscar en ${P.title.es}`, `Search ${P.title.en}`)} slug={slug} label={P.title[lang]} />
      {movil ? (
        <div>
          <div style={{ padding: "16px 18px 6px" }}>{encabezado}</div>
          <div style={{ padding: "6px 18px 0" }}>{tabs}</div>
          {iconos}
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 18px 0", overflowX: "auto" }} className="tl-cat-hs">
            <HojaFiltros abrirEtiqueta={t.filters} cantidad={chips.length} titulo={t.filters} cerrarEtiqueta={L("Cerrar", "Close")} verEtiqueta={n ? t.seeN.replace("{n}", String(n)) : L("Sin resultados", "No results")}
              limpiar={chips.length ? { label: borrar, href: limpiarTodo } : undefined} {...filtrosCuerpo} />
            {(["pickup", "delivery", "open", "oferta"] as const).filter(activo).map((k) => {
              const on = f.includes(k), label = k === "open" ? L("Abierto ahora", "Open now") : k === "oferta" ? L("Con oferta", "With a deal") : k === "pickup" ? "Pickup" : "Delivery";
              return <EnlaceCat key={k} href={tf(k)} aria-current={on ? "true" : undefined} className="inline-flex flex-none items-center rounded-full border px-3.5 text-[13px] font-bold"
                style={{ height: 36, borderColor: on ? "var(--tl-ink)" : "var(--tl-line-strong)", background: on ? "var(--tl-ink)" : "var(--tl-white)", color: on ? "var(--tl-white)" : "var(--tl-ink)" }}>{label}</EnlaceCat>;
            })}
          </div>
          {patrocinados.length > 0 && <div style={{ paddingTop: 8 }}>{spons}</div>}
          <div style={{ padding: "14px 18px 0" }}>{listaVista}</div>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "flex-start" }}>
          <ColumnaFiltros titulo={t.filters} ariaLabel={t.filters} limpiar={chips.length ? { label: borrar, href: limpiarTodo } : undefined} {...filtrosCuerpo}
            style={{ position: "sticky", top: 0, maxHeight: "100vh", overflowY: "auto" }} />
          <main style={{ flex: 1, minWidth: 0, padding: "24px 32px 48px", display: "flex", flexDirection: "column", gap: 22 }}>
            {encabezado}
            <div>{tabs}{iconos}</div>
            {patrocinados.length > 0 && spons}
            {listaVista}
          </main>
        </div>
      )}
    </div>
  );
}
