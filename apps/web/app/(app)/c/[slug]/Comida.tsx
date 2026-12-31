import { familiaNueva, semillasNuevas, verNNuevo } from "@/lib/textos-nuevo";
import { MapaEnLista } from "../../limpio/Puerta";
import { vistaMapa } from "../../mapa/vista";
import type { ubicacion } from "@/lib/ubicacion";
import { camionesHoy } from "@/lib/camion";
import { CamionesFila } from "../../camiones/Camiones";
import { after } from "next/server";
import type { ReactNode } from "react";
import { Foto, IconoCategoria, type ChipMarcado, type GrupoFiltro, type ItemIcono, type OpcionSegmento, type PildoraCategoria } from "@tolatino/ui";
import { armarTarjetas } from "@/lib/tarjetas";
import { dondeTarjeta } from "@/lib/tarjeta";
import { nombresSub, resultados, ORDENES, type Orden, type Pagina, type Filtro } from "@/lib/categoria";
import { ANTOJOS, claveAntojo, contadoresComida, entregasDe, familiasComida, grupoDe, leerUrlComida, lista, paisesDe, pedidoGrupos, platosDe, TIPOS_LUGAR, urlComida, type EstadoComida } from "@/lib/categoria-comida";
import { FILTROS_DIETA, NOMBRES } from "@/lib/dieta";
import { ENVIO, PREFIJO_DIETA, claveDieta } from "@/lib/dieta-sql";
import { ICONO_FAMILIA } from "@/lib/categoria-vista";
import { contarVistas, vitrinaCategoria } from "@/lib/patrocinio";
import { textosT } from "@/lib/cms";
import { usd } from "@/lib/dinero-comun";
import { contexto } from "@/lib/eventos";
import type { Lang } from "@/lib/idioma";
import type { Punto } from "@/lib/punto";
import type { Tarjeta } from "@/lib/tarjeta";
import { EnlaceCat, EnlacePagina } from "./EnlaceCat";
import { Patrocinados } from "./Patrocinados";
import { Armazon, type Atajo, type TarjetaVista } from "./Armazon";
import { db } from "@/lib/db";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { deLista, tarjetasLimpias, type TarjetaL } from "@/lib/tarjetas-limpias";
import { horaPared } from "@/lib/encargos-comun";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import type { ExtraLista } from "../../limpio/Lista";
import { FogonesFila } from "../../limpio/Puerta";
import { cocinasDeSemana, fogonesDeCiudad } from "@/lib/otro-dia";

/* C-018 · Comida y Bebidas (APP-NEG-CAT · Comida; Henry eligió A el 17 dic): la columna de filtros fija a la izquierda (teléfono: la hoja «Filtros»), el centro
   limpio (título, cifras, pestañas «Qué se te antoja · Por país · Tipo de lugar» con su fila de iconos), Patrocinados más bajo (se esconde al filtrar),
   los chips de lo marcado, Ordenar y las tarjetas A de a 3 por fila (12 por página; 8 en el teléfono). El estado vive en la URL (?sub ?f ?pais ?tipo ?need ?tab
   ?mas ?orden ?p) y el servidor lo valida y decide; todo son enlaces (funciona sin JavaScript). Una sola copia por aparato (lib/ancho). */

type Ubicado = Awaited<ReturnType<typeof ubicacion>>;
type SP = { sub?: string; f?: string; pais?: string; tipo?: string; need?: string; tab?: string; mas?: string; orden?: string; p?: string; ver?: string; caja?: string };
type Tab = "need" | "ant" | "pais" | "lugar";
const TABS: Tab[] = ["ant", "pais", "lugar"];
const SUBS_VISIBLES = 8, PAISES_VISIBLES = 5;

export async function ComidaPagina({ slug, cat, P, loc, lang, userId, sp, movil, fs, nombreCiudad, corto }: {
  slug: string; cat: string; P: Pagina; loc: Ubicado; lang: Lang; userId: string | null; sp: SP; movil: boolean; fs: Filtro[]; nombreCiudad: string; corto: string | null;
}) {
  const es = lang === "es", L = (a: string, b: string) => (es ? a : b), titulo = corto ?? P.title[lang], borrar = L("Borrar todo", "Clear all"), t = await textosT(lang), ctx = await contexto(), fams = await familiasComida(cat);
  const paises = paisesDe(P), platos = platosDe(P);
  const nom = (x: { label: { es: string; en: string } }) => x.label[lang];

  // ── Lo que pide la URL, validado contra lo que la categoría ofrece de verdad (la misma lectura del mapa) ──
  const { reglas, sub, f, pais, tipo, need, famSubs, activo } = leerUrlComida(P, fs, fams, sp);
  const orden: Orden = (ORDENES as readonly string[]).includes(sp.orden ?? "") ? (sp.orden as Orden) : "rel";
  const mas = lista(sp.mas).filter((k) => k === "pais" || k === "tipo");
  const pedida = Math.max(0, (parseInt(String(sp.p ?? "1"), 10) || 1) - 1);
  const filtrando = !!sub || f.length > 0 || pais.length > 0 || tipo.length > 0 || need.length > 0;

  const estado: EstadoComida = { sub: sub ? reglas.get(sub)! : null, filtros: f, pais, tipo, famSubs };
  const porPagina = movil ? 8 : 12;
  const limpia = await clienteLimpio();
  const [res, cont] = await Promise.all([
    resultados({ abiertosPrimero: limpia, punto: loc, cat, sub: estado.sub, filtros: f, orden, pagina: pedida, porPagina, ...pedidoGrupos(P, estado) }),
    contadoresComida(loc, cat, P, estado, fams),
  ]);
  /* C-2 · «Qué necesitas» se suma arriba, primera, cuando el catálogo de Comida está encendido y alguna familia tiene negocios aquí; las otras tres pestañas siguen. */
  const famVivas = fams.filter((x) => (cont.famTotal[x.key] ?? 0) > 0 || need.includes(x.key)), deEntrada: Tab = famVivas.length ? "need" : "ant";
  const tab: Tab = (TABS as string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : deEntrada;
  const ids = res.items.map((x) => x.id);
  const [tarjetas, entregas, nombresTipo, vit] = await Promise.all([
    armarTarjetas(loc.ciudad, res.items, lang, userId), entregasDe(ids),
    nombresSub([...new Set(res.items.map((x) => x.subs[0]).filter((x): x is string => !!x))], lang),
    // Patrocinados: solo sin filtros (se esconde al filtrar); la vitrina la decide el servidor, como siempre.
    filtrando ? Promise.resolve([]) : vitrinaCategoria(loc, cat, null, []),
  ]);
  const spon0: Tarjeta[] = vit.length ? await (limpia ? tarjetasLimpias : armarTarjetas)(loc.ciudad, vit, lang, userId) : [];
  /* Lo mismo que dirá su tarjeta en la lista de abajo: delivery y recoger salen de lo que el negocio tiene encendido, no de su frase escrita. */
  const datosDe = (en: { delivery: boolean; pickup: boolean; feeCents: number; prepMin: number } | undefined) => [
    ...(en?.delivery ? [en.feeCents > 0 ? `Delivery ${usd(en.feeCents)}` : lang === "en" ? "Free delivery" : "Delivery gratis"] : []), ...(en?.pickup ? [lang === "en" ? `Pickup, ${en.prepMin} min` : `Para recoger, ${en.prepMin} min`] : [])];
  const entregasSpon = limpia && vit.length ? await entregasDe(vit.map((x) => x.id)) : null;
  const patrocinados = spon0.map((x, i) => ({ sid: vit[i]!.sid, t: { ...x, ...(datosDe(entregasSpon?.get(vit[i]!.id)).length ? { chips: datosDe(entregasSpon?.get(vit[i]!.id)).map((label) => ({ variant: "feature", label })) } : {}), offer: x.historia?.avisos.find((a) => a.t === "of")?.texto ?? null } as Tarjeta }));
  if (patrocinados.length && !ctx.robot) after(() => contarVistas("negocio", patrocinados.map((x) => x.sid), userId, userId ? null : ctx.dev));

  // C-9 · Los camiones de hoy: sin filtros, en la primera página.
  const camiones = res.pagina === 0 && !filtrando ? await camionesHoy(loc.ciudad) : [];
  // Semillas (negocios sin reclamar que recomendó un vecino): al final de la primera página, sin filtros.
  const semillas = res.pagina === 0 && !filtrando ? (await db().query<{ id: string; name: string; address: string | null; phone: string | null }>(
    `select id::text, name, address, phone from seed_listings where city_id = $1 and category_id = $2 and status = 'shown' order by created_at desc limit 10`, [loc.ciudad, cat])).rows : [];

  // ── Direcciones: cada cambio de criterio vuelve a la página 1 (no lleva ?p); la página sí lleva #resultados ──
  type S = { sub: string | null; f: string[]; pais: string[]; tipo: string[]; need: string[]; orden: Orden; tab: Tab; mas: string[]; p: number };
  const ahora: S = { sub, f, pais, tipo, need, orden, tab, mas, p: 1 };
  const href = (c: Partial<S>) => {
    const s = { ...ahora, ...c }, q = new URLSearchParams();
    if (s.sub) q.set("sub", s.sub);
    if (s.f.length) q.set("f", s.f.join(","));
    if (s.pais.length) q.set("pais", s.pais.join(","));
    if (s.tipo.length) q.set("tipo", s.tipo.join(","));
    if (s.need.length) q.set("need", s.need.join(","));
    if (s.orden !== "rel") q.set("orden", s.orden);
    if (s.tab !== deEntrada) q.set("tab", s.tab);
    if (s.mas.length) q.set("mas", s.mas.join(","));
    if (s.p > 1) q.set("p", String(s.p));
    return `/c/${slug}${q.size ? `?${q}` : ""}`;
  };
  const alt = (xs: string[], k: string) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]);
  const tf = (k: string) => href({ f: alt(f, k) });
  /* Un solo valor del grupo (Distancia, Calificación): elegir otro lo cambia; tocar el elegido lo quita. */
  const unico = (g: string, k: string | null) => href({ f: [...f.filter((x) => grupoDe(x) !== g), ...(k && !f.includes(k) ? [k] : [])] });
  const limpiarTodo = href({ sub: null, f: [], pais: [], tipo: [], need: [] });

  // ── Los grupos de la columna (y de la hoja) ──
  const fila = (id: string, label: string, count: number | undefined, marcada: boolean, h: string, radio = false) => ({ id, label, count, marcada, href: h, radio });
  const verMas = (clave: "pais" | "tipo", total: number, visibles: number) => total > visibles
    ? { href: href({ mas: alt(mas, clave) }), label: mas.includes(clave) ? L("Ver menos", "See less") : L(`Ver los ${total}`, `See all ${total}`) } : undefined;
  const lugares = TIPOS_LUGAR.map((x) => fila(x.id, limpia && es && x.id === "truck" ? "Camión" : x.label[lang], cont.lugar[x.id] ?? 0, f.includes(`lugar-${x.id}`), tf(`lugar-${x.id}`)));
  const paisesVivos = paises.filter((x) => (cont.paisTotal[x.key] ?? 0) > 0 || pais.includes(x.key));
  const paisesVer = mas.includes("pais") ? paisesVivos : paisesVivos.slice(0, PAISES_VISIBLES);
  const platosVivos = platos.filter((x) => (cont.tipoTotal[x.key] ?? 0) > 0 || tipo.includes(x.key));
  const platosVer = mas.includes("tipo") ? platosVivos : platosVivos.slice(0, SUBS_VISIBLES);
  // C-6, pieza 2 · Dieta (solo las que algún plato de la zona declara) y envío: DoorDash y Uber Eats.
  const nomDieta = (k: string) => { const x = FILTROS_DIETA.find((z) => PREFIJO_DIETA + z.id === k)!; return NOMBRES[x.clave][x.v][lang]; };
  const nomEnvio: Record<(typeof ENVIO)[number], string> = { envio0: L("Envío gratis", "Free delivery"), llega30: L("Llega en 30 min o menos", "Arrives in 30 min or less"), llega45: L("Llega en 45 min o menos", "Arrives in 45 min or less") };
  const dietas = FILTROS_DIETA.map((x) => PREFIJO_DIETA + x.id).filter((k) => (cont.dieta[k] ?? 0) > 0 || f.includes(k));
  const grupos: GrupoFiltro[] = [
    { id: "lugar", titulo: L("Tipo de lugar", "Type of place"), filas: lugares },
    { id: "pais", titulo: L("País", "Country"), filas: paisesVer.map((x) => fila(`p-${x.key}`, nom(x), cont.pais[x.key] ?? 0, pais.includes(x.key), href({ pais: alt(pais, x.key) }))), verMas: verMas("pais", paisesVivos.length, PAISES_VISIBLES) },
    { id: "tipo", titulo: L("Tipo de comida", "Type of food"), filas: platosVer.map((x) => fila(`t-${x.key}`, nom(x), cont.tipo[x.key] ?? 0, tipo.includes(x.key), href({ tipo: alt(tipo, x.key) }))), verMas: verMas("tipo", platosVivos.length, SUBS_VISIBLES) },
    { id: "entrega", titulo: L("Cómo lo quieres", "How you want it"), filas: ([
      fila("delivery", "Delivery", cont.entrega.delivery ?? 0, f.includes("delivery"), tf("delivery")), fila("pickup", L("Recoger", "Pickup"), cont.entrega.pickup ?? 0, f.includes("pickup"), tf("pickup")),
      fila("dinein", L("Comer allí", "Dine in"), cont.entrega.dinein ?? 0, f.includes("dinein"), tf("dinein")), fila("catering", "Catering", cont.entrega.catering ?? 0, f.includes("catering"), tf("catering"))]).filter((r) => activo(r.id)) },
    { id: "ahora", titulo: L("Ahora", "Right now"), filas: ([
      fila("open", L("Abierto ahora", "Open now"), cont.ahora.open ?? 0, f.includes("open"), tf("open")), fila("oferta", L("Con oferta", "With a deal"), cont.ahora.oferta ?? 0, f.includes("oferta"), tf("oferta")),
      fila("verified", L("Verificados", "Verified"), cont.ahora.verified ?? 0, f.includes("verified"), tf("verified")), fila("noche", L("Abierto de noche", "Open late"), cont.ahora.noche ?? 0, f.includes("noche"), tf("noche"))]).filter((r) => activo(r.id)) },
    { id: "envio", titulo: limpia ? "Delivery" : L("Envío", "Delivery"), filas: activo("delivery") ? ENVIO.filter((k) => (cont.envio[k] ?? 0) > 0 || f.includes(k)).map((k) => fila(k, nomEnvio[k], cont.envio[k] ?? 0, f.includes(k), unico("envio", k), true)) : [] },
    { id: "dieta", titulo: limpia ? L("Dieta, según el negocio", "Diet, per the business") : L("Dieta, dicha por el negocio", "Diet, as stated by the business"), filas: dietas.map((k) => fila(k, nomDieta(k), cont.dieta[k] ?? 0, f.includes(k), tf(k))) },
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
  for (const k of need) chips.push({ id: `n-${k}`, label: fams.find((x) => x.key === k)?.label[lang] ?? k, href: href({ need: alt(need, k) }) });
  for (const k of f) {
    const g = grupoDe(k), lugar = k.startsWith("lugar-") ? TIPOS_LUGAR.find((x) => x.id === k.slice(6))?.label[lang] : null;
    const label = lugar ?? (claveDieta(k) ? nomDieta(k) : g === "envio" ? nomEnvio[k as (typeof ENVIO)[number]] : g === "dist" ? L(`Hasta ${k.slice(2)} mi`, `Within ${k.slice(2)} mi`) : g === "precio" ? "$".repeat(Number(k.slice(6)))
      : k === "r40" ? L("4.0 o más", "4.0 & up") : k === "r45" ? L("4.5 o más", "4.5 & up") : k === "oferta" ? L("Con oferta", "With a deal") : k === "noche" ? L("Abierto de noche", "Open late")
      : k === "dinein" ? L("Comer allí", "Dine in") : k === "open" ? L("Abierto ahora", "Open now") : k === "verified" ? L("Verificados", "Verified") : (fs.find((x) => x.key === k)?.label ?? k));
    chips.push({ id: `f-${k}`, label, href: tf(k) });
  }
  for (const k of pais) chips.push({ id: `p-${k}`, label: nom(paises.find((x) => x.key === k)!), href: href({ pais: alt(pais, k) }) });
  for (const k of tipo) chips.push({ id: `t-${k}`, label: nom(platos.find((x) => x.key === k)!), href: href({ tipo: alt(tipo, k) }) });

  // ── Pestañas y la fila de iconos de la pestaña viva ──
  const pestanas = [...(famVivas.length ? [{ id: "need", label: L("Qué necesitas", "What do you need") }] : []), { id: "ant", label: L("Qué se te antoja", "What are you craving") }, { id: "pais", label: L("Por país", "By country") }, { id: "lugar", label: L("Tipo de lugar", "Type of place") }]
    .map((x) => ({ ...x, activa: tab === x.id, href: href({ tab: x.id as Tab }) }));
  const tam = movil ? 46 : 56;
  const icono = (id: string): ReactNode => <IconoCategoria id={id} size={tam} />;
  const items: ItemIcono[] = tab === "need"
    ? famVivas.map((x) => ({ id: x.key, label: limpia ? familiaNueva(x.label[lang], lang) : x.label[lang], href: href({ need: alt(need, x.key) }), activo: need.includes(x.key), contador: cont.famTotal[x.key] ?? 0, icono: icono(ICONO_FAMILIA[cat]?.(x.key) ?? "fc-lugar-rest") }))
    : tab === "ant"
    ? ANTOJOS.filter((a) => (cont.antojo[a.id] ?? 0) > 0 || sub === claveAntojo(a.id)).map((a) => ({ id: a.id, label: a.label[lang], href: href({ sub: sub === claveAntojo(a.id) ? null : claveAntojo(a.id) }), activo: sub === claveAntojo(a.id), icono: icono(a.icono) }))
    : tab === "pais"
      ? paisesVivos.map((x) => ({ id: x.key, label: nom(x), href: href({ pais: alt(pais, x.key) }), activo: pais.includes(x.key), redondo: true, contador: cont.paisTotal[x.key] ?? 0,
        icono: x.flag && /^[a-z]{2}$/.test(x.flag) ? <Foto src={`/assets/flags/${x.flag}.png`} alt="" ancho={tam * 2} width={tam} height={tam} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null }))
      : TIPOS_LUGAR.map((x) => ({ id: x.id, label: x.label[lang], href: tf(`lugar-${x.id}`), activo: f.includes(`lugar-${x.id}`), contador: cont.lugarTotal[x.id] ?? 0, icono: icono(x.icono) }));
  const anchoItem = tab === "need" ? 132 : tab === "ant" ? 86 : tab === "pais" ? 94 : 120;

  // ── Las tarjetas: todo viene de la consulta (lo que el negocio configuró); lo que no tiene dato no sale ──
  const pil = (x: PildoraCategoria) => x;
  const cards: TarjetaVista[] = res.items.map((b, i) => {
    const tj = tarjetas[i]!, en = entregas.get(b.id);
    const pildoras: PildoraCategoria[] = [];
    if (b.lugar === "truck") pildoras.push(pil({ texto: limpia && es ? "Camión" : "Food truck", tono: "ambar" }));
    else if (b.lugar === "casa") pildoras.push(pil({ texto: L("Hecho en casa", "Home-made"), tono: "verde" }));
    /* «Hoy»: abierto ahora o abre más tarde hoy («Cerrado · abre 11 AM», sin día ni «mañana»). */
    const hoy = b.open || /(abre|opens) \d/.test(tj.status);
    if (limpia) {
      for (const texto of datosDe(en)) pildoras.push(pil({ texto, tono: "verde" }));
    } else if (hoy && en?.delivery) pildoras.push(pil({ texto: L("Entrega hoy", "Delivery today"), tono: "verde" }));
    else if (hoy && en?.pickup) pildoras.push(pil({ texto: L(`Recoge en ${en.prepMin} min`, `Pickup in ${en.prepMin} min`), tono: "verde" }));
    if (b.oferta) pildoras.push(pil({ texto: b.oferta, tono: "oferta" }));
    if (!limpia && en?.delivery && en.feeCents > 0) pildoras.push(pil({ texto: es ? `${usd(en.feeCents)} envío` : `${usd(en.feeCents)} delivery`, tono: "gris" }));
    const donde = dondeTarjeta(b.cat, b.mi, b.radius, b.fromHome, lang), anos = b.anos != null && b.anos >= 1 ? `${b.anos} ${es ? (b.anos === 1 ? "AÑO" : "AÑOS") : b.anos === 1 ? "YEAR" : "YEARS"}` : b.precio ? "$".repeat(b.precio) : "";
    const meta = [nombresTipo.get(b.subs[0] ?? "") ?? "", donde, anos].filter(Boolean).join(" · ");
    return { id: b.id, href: `/n/${b.id}`, nombre: b.name, foto: tj.photo, verificado: tj.verified, calificacion: b.reviews > 0 && b.rating ? b.rating.toFixed(1) : L("Nuevo", "New"), resenas: b.reviews > 0 && b.rating ? b.reviews : 0, meta,
      estado: tj.status.replace(/^(Abierto|Open) · (hasta|until) /, (_m, a: string) => `${a} · ${es ? "cierra" : "closes"} `), abierto: tj.open, pildoras, pro: b.pro };
  });

  const n = res.total, resultadosTxt = `${n} ${n === 1 ? t.result : t.results}`, hasta = Math.min(n, res.pagina * porPagina + res.items.length);
  const rango = n ? `${res.pagina * porPagina + 1}–${hasta} ${L("de", "of")} ${n}` : "";
  const mapaHref = `/mapa?${new URLSearchParams({ cat: slug, ctx: "1", ...urlComida({ sub, f, pais, tipo, need }) })}`;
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
  const atajos: Atajo[] = (["pickup", "delivery", "open", "oferta"] as const).filter(activo).map((k) => ({ id: k, on: f.includes(k), href: tf(k),
    label: k === "open" ? L("Abierto ahora", "Open now") : k === "oferta" ? L("Con oferta", "With a deal") : k === "pickup" ? L("Recoger", "Pickup") : "Delivery" }));

  // 30 dic (MF) · Lo mismo, para la app nueva del cliente (cliente.limpio).
  const pasteles = cont.antojo.cake ?? 0;
  // 30 dic (MC, MG) · Lo que se pide hoy para otro día: sin filtros, en la primera página. Si falla, la lista sale sin eso.
  const [fogones, cocinas] = limpia && res.pagina === 0 && !filtrando ? await Promise.all([fogonesDeCiudad(loc.ciudad).catch(() => []), cocinasDeSemana(loc.ciudad).catch(() => [])]) : [[], []];
  const enMapa = limpia && sp.ver === "mapa";
  const limpio: ExtraLista | undefined = limpia ? {
    mapa: { on: enMapa, aqui: href({}), vista: enMapa ? <MapaEnLista key="mapa" v={await vistaMapa({ ...sp, cat: slug, ctx: "1", m: undefined }, lang, loc, true)} /> : null },
    tarjetas: deLista(tarjetas, cards, res.items.map((b) => nombresTipo.get(b.subs[0] ?? "") ?? ""), es, "NEG-FOOD"), patrocinados: { titulo: t.spon, L: patrocinados.map((x) => ({ sid: x.sid, t: { ...(x.t as TarjetaL), video: null } })) },
    camiones: camiones.map((x) => ({ id: x.negocio, nombre: x.nombre, foto: x.foto, lugar: x.lugar, aqui: x.estado === "aqui", cuando: x.estado === "aqui" ? L("Está ahora", "Here now") : x.tarde ? L("Todavía no llega", "Not there yet") : L(`Llega a las ${horaPared(x.desde)}`, `Arrives at ${horaPared(x.desde)}`) })),
    accesos: filtrando ? [] : [...(camiones.length ? [{ l: L("Camiones hoy", "Food trucks today"), href: "/camiones", icono: <IconoCategoria id="truck" size={38} /> }] : []), ...(pasteles ? [{ l: L("Pasteles a la medida", "Custom cakes"), href: href({ sub: claveAntojo("cake") }), icono: <IconoCategoria id="fc-cake" size={38} /> }] : []),
      ...(cocinas.length ? [{ l: L("Comida por semana", "Weekly meals"), href: cocinas.length === 1 ? `/semana/${cocinas[0]!.id}` : "/semana", icono: <IconoCategoria id="fc-bowl" size={38} /> }] : [])],
    fogones: fogones.length ? <FogonesFila key="fogones" L={fogones} es={es} /> : null,
    vacio: n === 0 ? { t: filtrando ? t.emptyFilters : t.emptyNone.replace("{x}", P.title[lang].toLowerCase()).replace("{c}", nombreCiudad), s: t.emptyBody, borrar: filtrando ? limpiarTodo : null, invita: t.invite, icono: <IconoCliente k="k-menu" n={110} /> } : null, recomendar: `/recomendar?cat=${cat}`,
  } : undefined;

  return (
    <Armazon limpio={limpio} clave="comida" movil={movil} es={es} buscar={{ ph: L(`Buscar en ${titulo}`, `Search ${titulo}`), slug, label: titulo }} titulo={titulo} cifras={cifras} volverHref="/negocios"
      txt={{ filters: t.filters, seeN: (limpia ? verNNuevo(t.seeN, n, lang) : t.seeN).replace("{n}", String(n)), resultados: resultadosTxt, mapa: L("Mapa", "Map"), limpiar: borrar, volver: t.allCatsTitle, prev: t.prev, next: t.next, paginas: L("Páginas", "Pages"),
        pagina: L(`Página ${res.pagina + 1} de ${res.paginas}`, `Page ${res.pagina + 1} of ${res.paginas}`), irA: (p) => L(`Ir a la página ${p}`, `Go to page ${p}`), quitar: L("Quitar", "Remove"), ordenar: L("Ordenar", "Sort"), sinResultados: L("Sin resultados", "No results"), proPrimero: t.proFirst }}
      pestanas={pestanas} pestanasAria={L("Cómo explorar", "How to explore")} iconos={items} iconosAria={L("Elige lo que necesitas, un antojo, un país o un tipo de lugar", "Pick what you need, a craving, a country or a type of place")} anchoItem={anchoItem}
      spons={patrocinados.length > 0 || camiones.length ? <div className="flex flex-col gap-4">{camiones.length ? <CamionesFila n={camiones.length} ahora={camiones.filter((x) => x.estado === "aqui").length} es={es} /> : null}{patrocinados.length > 0 ? <Patrocinados items={patrocinados} titulo={t.spon} es={es} bajo /> : null}</div> : null}
      filtros={{ grupos, distancia, precio, Enlace: EnlaceCat }} chips={chips} limpiarTodo={limpiarTodo} atajos={atajos}
      n={n} rango={rango} pagina={res.pagina + 1} paginas={res.paginas} hrefPagina={(p) => `${href({ p })}#resultados`} cards={cards}
      ordenOpciones={ORDENES.map((o) => ({ id: o, label: t.sorts[o], href: href({ orden: o }) }))} orden={orden} mapaHref={mapaHref} vacio={vacio}
      semillas={{ items: semillas, titulo: (limpia ? semillasNuevas(t, lang).titulo : t.freeTitle).replace("{c}", nombreCiudad), sub: limpia ? semillasNuevas(t, lang).sub : t.freeSub, sinReclamar: t.seedUnclaimed, esTuyo: t.seedYours, reclamalo: t.seedClaim, llamar: t.call }} />
  );
}
