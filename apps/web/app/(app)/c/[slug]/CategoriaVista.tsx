import { after } from "next/server";
import { MapaEnLista } from "../../limpio/Puerta";
import { vistaMapa } from "../../mapa/vista";
import type { ubicacion } from "@/lib/ubicacion";
import { semillasNuevas, verNNuevo } from "@/lib/textos-nuevo";
import { Icon, IconoCategoria, ICONO_DE_SUBCATEGORIA, type ChipMarcado, type GrupoFiltro, type ItemIcono, type OpcionSegmento, type PildoraCategoria } from "@tolatino/ui";
import { fechaEn } from "@/lib/zona";
import { armarTarjetas } from "@/lib/tarjetas";
import { dondeTarjeta } from "@/lib/tarjeta";
import { cifras, mosaicos, prepararCategoria, resultados, ORDENES, type Filtro, type Orden, type Pagina, type Resultado } from "@/lib/categoria";
import { CFGS, condsEstado, contar, contarSubs, contextoVista, leerEstado, type Cfg, type Grupo } from "@/lib/categoria-vista";
import { contarVistas, vitrinaCategoria } from "@/lib/patrocinio";
import { textosT } from "@/lib/cms";
import { usd } from "@/lib/dinero-comun";
import { ctaEtiqueta, ctaPatrocinado, ctaTienda } from "@/lib/catalogo-sub-comun";
import { ESP, espPublica } from "@/lib/catalogo-auto-comun";
import { contexto } from "@/lib/eventos";
import { diaFiesta } from "@/lib/fiestas-comun";
import type { BusquedaViaje } from "@/lib/viajes-buscar";
import type { Lang } from "@/lib/idioma";
import type { Punto } from "@/lib/punto";
import type { Tarjeta } from "@/lib/tarjeta";
import { db } from "@/lib/db";
import { Armazon, type Atajo, type TarjetaVista } from "./Armazon";
import { EnlaceCat, EnlacePagina } from "./EnlaceCat";
import { Patrocinados } from "./Patrocinados";
import { BuscarViaje } from "./BuscarViaje";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { deLista, tarjetasLimpias, type TarjetaL } from "@/lib/tarjetas-limpias";
import { ICONO_DE_CATEGORIA, IconoCliente } from "@tolatino/ui/limpio-iconos";
import type { ExtraLista } from "../../limpio/Lista";

/* C-019 → C-021 · La página de las otras 16 categorías con la carcasa de Comida (Armazon.tsx) y UNA configuración por categoría (lib/categoria-vista.ts, CFGS;
   Prototipo TLBEL / TLHOG / TLCAT). Belleza: «Qué buscas» · «Tipo de lugar»; Hogar: una fila de 12 iconos y el aviso de emergencia; las 14: sus 8
   subcategorías principales. El estado vive en la URL (?sub, ?f, ?lugar, ?quien, ?serv, ?need, ?tipo, ?tab, ?mas, ?orden, ?p) y el servidor lo valida contra lo que
   la categoría ofrece; todo son enlaces (funciona sin JavaScript). */

type Ubicado = Awaited<ReturnType<typeof ubicacion>>;
type SP = Record<string, string | undefined>;

export async function CategoriaPagina({ slug, cat, P, loc, lang, userId, sp, movil, fs, nombreCiudad, tuFecha, viaje = null, corto }: {
  slug: string; cat: string; P: Pagina; loc: Ubicado; lang: Lang; userId: string | null; sp: SP; movil: boolean; fs: Filtro[]; nombreCiudad: string; tuFecha: string | null; corto: string | null; viaje?: BusquedaViaje | null;
}) {
  const cfg: Cfg = CFGS[cat]!, es = lang === "es", L = (a: string, b: string) => (es ? a : b), titulo = corto ?? P.title[lang];
  const [t, ctxEv, C] = await Promise.all([textosT(lang), contexto(), contextoVista(cat, lang, fs)]);
  const grupos = cfg.grupos(C), pestanas = cfg.pestanas(C), gd = (id: string) => grupos.find((g) => g.id === id);

  // ── Lo que pide la URL, validado contra lo que la categoría ofrece de verdad ──
  const reglas = mosaicos(P);
  if (tuFecha) reglas.set("tufecha", { dia: tuFecha });
  const sub = typeof sp.sub === "string" && reglas.has(sp.sub) ? sp.sub : null, regla = sub ? reglas.get(sub)! : null;
  const E = leerEstado(grupos, sp, !!cfg.precio);
  const orden: Orden = (ORDENES as readonly string[]).includes(sp.orden ?? "") ? (sp.orden as Orden) : "rel";
  const tab = pestanas.find((x) => x.id === sp.tab)?.id ?? pestanas[0]?.id ?? "";
  const mas = String(sp.mas ?? "").split(",").filter((k) => k === "tipo");
  const pedida = Math.max(0, (parseInt(String(sp.p ?? "1"), 10) || 1) - 1);
  const filtrando = !!sub || E.dist != null || E.precio.length > 0 || Object.values(E.sel).some((v) => v.length > 0) || !!viaje?.cond;
  const porPagina = movil ? 8 : 12;
  /* TR-2 · Buscar viaje por destino y día (solo Transporte) va con todos los demás filtros: la lista y los contadores dicen lo mismo. */
  const condsDe = (salvo?: string) => [...condsEstado(grupos, E, salvo), ...(viaje?.cond ? [viaje.cond] : [])], conds = condsDe();
  /* Auto: con una familia o una subcategoría elegida, lo que no aplica (conteo 0) se esconde de la columna. */
  const escondeCeros = !!cfg.ocultarEnCero && (!!sub || (E.sel.need?.length ?? 0) > 0 || (E.sel.tipo?.length ?? 0) > 0);
  const colGrupos = grupos.filter((g) => g.columna && g.id !== "tipo" && !g.sinContador);

  // ── Datos: la lista, las cifras y los contadores (consultas agregadas: un número fijo por página) ──
  await prepararCategoria(cat, loc.ciudad);
  const limpia = await clienteLimpio();
  const todas = grupos.flatMap((g) => g.opciones.map((o) => ({ g: g.id, o })));
  const [res, cf, todo, porGrupo, subsTodas, subsAhora, vit] = await Promise.all([
    resultados({ punto: loc, cat, sub: regla, filtros: [], sqls: conds, orden, pagina: pedida, porPagina, abiertosPrimero: limpia }),
    cifras(loc, cat, P.stats_tag),
    contar(loc, cat, null, [], todas.map((x) => x.o.pred)),
    Promise.all(colGrupos.map((g) => contar(loc, cat, regla, condsDe(g.id), g.opciones.map((o) => o.pred)))),
    contarSubs(loc, cat, null, []),
    contarSubs(loc, cat, regla, condsDe("tipo")),
    filtrando ? Promise.resolve([]) : vitrinaCategoria(loc, cat, null, []),
  ]);
  const ids = res.items.map((x) => x.id);
  const [tarjetas, tradeNombres, spon0] = await Promise.all([
    armarTarjetas(loc.ciudad, res.items, lang, userId),
    Promise.resolve(C.nombre),
    vit.length ? (limpia ? tarjetasLimpias : armarTarjetas)(loc.ciudad, vit, lang, userId) : Promise.resolve([] as Tarjeta[]),
  ]);
  void ids;
  const cuenta = (g: string, k: string) => { const i = todas.findIndex((x) => x.g === g && x.o.id === k); return i < 0 ? 0 : todo.n[i] ?? 0; };
  const cuentaCol = (g: string, k: string) => { const gi = colGrupos.findIndex((x) => x.id === g); return gi < 0 ? undefined : porGrupo[gi]!.n[gd(g)!.opciones.findIndex((o) => o.id === k)]; };

  const lineaHoy = (b: Tarjeta) => { const c = b.chips.find((x) => x.variant === "slot")?.label ?? "", m = /^(Hoy|Tonight):\s*/.exec(c); return m ? c.slice(m[0].length) : /^(Se acabó por hoy|Out for today)\b/.test(c) ? c : null; };
  /* Toda categoría con la experiencia encendida (perfilSub solo llega entonces, lib/categoria.ts): el botón de cada patrocinado es el de su subcategoría
     principal (perfilSub.cta); sin perfil, el de siempre. */
  const botonDe = (v: { perfilSub?: { cta: string; cita?: boolean } | null; tags: string[]; phone: string | null }) => {
    const c = cat === "NEG-TIENDA" ? (({ llamar: "llamar", reservar: "reservar", ver: null } as const)[ctaTienda(v.perfilSub?.cta, !!v.phone, v.perfilSub?.cita === true) ?? "ver"]) : v.perfilSub ? ctaPatrocinado(v.perfilSub.cta, { cita: v.perfilSub.cita !== false, tienda: v.tags.includes("tienda"), tel: !!v.phone }) : null;
    return (c ? ctaEtiqueta(c, !es) : "") || cfg.boton[lang];
  };
  const patrocinados = spon0.map((x, i) => ({ sid: vit[i]!.sid, t: { ...x, cta: botonDe(vit[i]!), offer: x.historia?.avisos.find((a) => a.t === "of")?.texto ?? null } as Tarjeta }));
  if (patrocinados.length && !ctxEv.robot) after(() => contarVistas("negocio", patrocinados.map((x) => x.sid), userId, userId ? null : ctxEv.dev));
  const semillas = res.pagina === 0 && !filtrando ? (await db().query<{ id: string; name: string; address: string | null; phone: string | null }>(
    `select id::text, name, address, phone from seed_listings where city_id = $1 and category_id = $2 and status = 'shown' order by created_at desc limit 10`, [loc.ciudad, cat])).rows : [];

  // ── Direcciones: cada cambio de criterio vuelve a la página 1 (no lleva ?p); la página sí lleva #resultados ──
  type S = { sub: string | null; sel: Record<string, string[]>; dist: number | null; precio: number[]; orden: Orden; tab: string; mas: string[]; p: number; destino: string | null; dia: string | null };
  const ahora: S = { sub, sel: E.sel, dist: E.dist, precio: E.precio, orden, tab, mas, p: 1, destino: viaje?.destino?.id ?? null, dia: viaje?.dia ?? null };
  const href = (c: Partial<S>) => {
    const s = { ...ahora, ...c }, q = new URLSearchParams(), f: string[] = [];
    if (s.sub) q.set("sub", s.sub);
    for (const g of grupos) { const v = s.sel[g.id] ?? []; if (!v.length) continue; if (g.param === "f") f.push(...v); else q.set(g.param, v.join(",")); }
    if (s.dist != null) f.push(`mi${s.dist}`);
    for (const n of s.precio) f.push(`precio${n}`);
    if (f.length) q.set("f", f.join(","));
    if (s.orden !== "rel") q.set("orden", s.orden);
    if (s.tab !== (pestanas[0]?.id ?? "")) q.set("tab", s.tab);
    if (s.mas.length) q.set("mas", s.mas.join(","));
    if (s.destino) q.set("destino", s.destino);
    if (s.dia) q.set("dia", s.dia);
    if (s.p > 1) q.set("p", String(s.p));
    return `/c/${slug}${q.size ? `?${q}` : ""}`;
  };
  const alt = (xs: string[], k: string) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]);
  /* Marcar o quitar una opción de un grupo (en los de un solo valor, elegir otro lo cambia y tocar el elegido lo quita). */
  const tog = (g: Grupo, k: string) => href({ sel: { ...E.sel, [g.id]: g.mult === "uno" ? (E.sel[g.id]!.includes(k) ? [] : [k]) : alt(E.sel[g.id] ?? [], k) } });
  const sinTodo = Object.fromEntries(grupos.map((g) => [g.id, [] as string[]]));
  const limpiarTodo = href({ sub: null, sel: sinTodo, dist: null, precio: [], destino: null, dia: null });

  // ── Los grupos de la columna (y de la hoja) ──
  const fila = (id: string, label: string, count: number | undefined, marcada: boolean, h: string, radio = false) => ({ id, label, count, marcada, href: h, radio });
  const columna: GrupoFiltro[] = [];
  for (const g of grupos.filter((x) => x.columna)) {
    if (g.id === "tipo") {
      const vivas = g.opciones.filter((o) => E.sel.tipo!.includes(o.id) || ((subsTodas.get(o.id) ?? 0) > 0 && (!escondeCeros || (subsAhora.get(o.id) ?? 0) > 0)));
      const ver = mas.includes("tipo") ? vivas : vivas.slice(0, g.visibles ?? 8);
      if (vivas.length) columna.push({ id: g.id, titulo: g.titulo, filas: ver.map((o) => fila(`tipo-${o.id}`, o.label, subsAhora.get(o.id) ?? 0, E.sel.tipo!.includes(o.id), tog(g, o.id))),
        verMas: vivas.length > (g.visibles ?? 8) ? { href: href({ mas: alt(mas, "tipo") }), label: mas.includes("tipo") ? L("Ver menos", "See less") : L(`Ver los ${vivas.length}`, `See all ${vivas.length}`) } : undefined });
      continue;
    }
    const vis = g.opciones.filter((o) => o.siempre || g.sinContador || E.sel[g.id]!.includes(o.id) || (cuenta(g.id, o.id) > 0 && (!escondeCeros || (cuentaCol(g.id, o.id) ?? 0) > 0)));
    if (!vis.length) continue;
    const filas = vis.map((o) => fila(`${g.id}-${o.id}`, o.label, g.sinContador ? undefined : cuentaCol(g.id, o.id), E.sel[g.id]!.includes(o.id), tog(g, o.id), g.mult === "uno"));
    if (g.mult === "uno") filas.unshift(fila(`${g.id}-cualquiera`, L("Cualquiera", "Any"), undefined, !E.sel[g.id]!.length, href({ sel: { ...E.sel, [g.id]: [] } }), true));
    columna.push({ id: g.id, titulo: g.titulo, filas });
  }
  const unaDist = (k: number | null) => href({ dist: k != null && E.dist === k ? null : k });
  const distancia = { titulo: L("Distancia", "Distance"), opciones: ([1, 3, 5] as const).map((k): OpcionSegmento => ({ id: `mi${k}`, label: `${k} mi`, activa: E.dist === k, href: unaDist(k) }))
    .concat([{ id: "todas", label: L("Todas", "All"), activa: E.dist == null, href: unaDist(null) }]) };
  const precio = cfg.precio ? { titulo: L("Precio", "Price"), opciones: ([1, 2, 3] as const).map((n): OpcionSegmento => ({ id: `precio${n}`, label: "$".repeat(n), activa: E.precio.includes(n), href: href({ precio: alt(E.precio.map(String), String(n)).map(Number) }) })) } : undefined;

  // ── Lo marcado, como chips con «×» ──
  const chips: ChipMarcado[] = [];
  const nombreSub = (k: string) => {
    if (k === "tufecha" && tuFecha) return L(`Tu fecha · ${diaFiesta(tuFecha, true)}`, `Your date · ${diaFiesta(tuFecha, false)}`);
    for (const r of P.rows) for (const x of [...r.items, ...r.more]) if (x.key === k) return x.label[lang];
    for (const g of P.chapters) for (const x of g.items) if (x.key === k) return x.label[lang];
    return P.band?.sub_key === k ? P.band.title[lang] : k;
  };
  const diaViaje = (d: string) => fechaEn(d, es, null, { weekday: "short", day: "numeric", month: "short" });
  if (viaje?.destino) chips.push({ id: "destino", label: L(`A ${viaje.destino.label.es}`, `To ${viaje.destino.label.en || viaje.destino.label.es}`), href: href({ destino: null }) });
  if (viaje?.dia) chips.push({ id: "dia", label: diaViaje(viaje.dia), href: href({ dia: null }) });
  if (sub) chips.push({ id: sub, label: nombreSub(sub), href: href({ sub: null }) });
  for (const g of grupos) for (const k of E.sel[g.id]!) { const o = g.opciones.find((x) => x.id === k)!; chips.push({ id: `${g.id}-${k}`, label: o.label, href: tog(g, k) }); }
  if (E.dist != null) chips.push({ id: "dist", label: L(`Hasta ${E.dist} mi`, `Within ${E.dist} mi`), href: unaDist(null) });
  for (const n of E.precio) chips.push({ id: `precio${n}`, label: "$".repeat(n), href: href({ precio: E.precio.filter((x) => x !== n) }) });

  // ── Pestañas y la fila de iconos de la pestaña viva ──
  const tabsUi = pestanas.map((x) => ({ id: x.id, label: x.titulo, activa: tab === x.id, href: href({ tab: x.id }) }));
  const tam = movil ? 46 : 56;
  const pestana = pestanas.find((x) => x.id === tab), gi = pestana ? gd(pestana.grupo) : undefined;
  const iconoDe = (o: { icono?: string }) => (o.icono ? <IconoCategoria id={ICONO_DE_SUBCATEGORIA[o.icono] ?? o.icono} size={tam} /> : <IconoCategoria id="store" size={tam} />);
  const tiles = !gi ? [] : (gi.id === "tipo" && cfg.tipoTop
    ? cfg.tipoTop.map((n) => gi.opciones.find((o) => o.es === n)).filter((o): o is NonNullable<typeof o> => !!o && ((subsTodas.get(o.id) ?? 0) > 0 || E.sel.tipo!.includes(o.id)))
    : gi.opciones.filter((o) => cuenta(gi.id, o.id) > 0 || E.sel[gi.id]!.includes(o.id)));
  const items: ItemIcono[] = !gi ? [] : tiles.map((o) => ({ id: o.id, label: o.label, href: tog(gi, o.id), activo: E.sel[gi.id]!.includes(o.id), icono: iconoDe(o),
    contador: pestana?.id === "lugar" ? cuenta(gi.id, o.id) : undefined }));
  const anchoItem = pestana?.id === "lugar" ? 120 : 96;

  // ── Aviso: la emergencia de Hogar (con número real), o la banda de la categoría (Doctores, Profesionales) ──
  const nEm = cuenta("cuando", "h24"), emOn = (E.sel.cuando ?? []).includes("h24");
  const gCuando = gd("cuando");
  const banda = cfg.emergencia && gCuando && (nEm > 0 || emOn) ? (
    <div data-aviso="emergencia" className="flex flex-wrap items-center gap-3 rounded-2xl border border-line-strong bg-white p-3.5" style={{ borderColor: emOn ? "var(--tl-danger)" : undefined }}>
      <span className="grid flex-none"><Icon name="emergency" size={18} color="var(--tl-danger)" /></span>
      <span className="flex min-w-[220px] flex-1 flex-col gap-0.5">
        <span className="text-[14px] font-extrabold leading-[1.35]">{emOn ? L("Mostrando emergencias 24/7", "Showing 24/7 emergencies") : L("¿Emergencia en casa?", "Emergency at home?")}</span>
        <span className="text-[12.5px] font-medium leading-[1.5] text-ink/60">{nEm === 1 ? L("1 negocio atiende 24/7", "1 business is on call 24/7") : L(`${nEm} negocios atienden 24/7`, `${nEm} businesses are on call 24/7`)}</span>
      </span>
      <EnlaceCat href={tog(gCuando, "h24")} className="inline-flex min-h-11 items-center rounded-full border px-4 text-[13px] font-bold"
        style={emOn ? { background: "var(--tl-white)", color: "var(--tl-danger)", borderColor: "var(--tl-danger)" } : { background: "var(--tl-danger)", color: "var(--tl-white)", borderColor: "var(--tl-danger)" }}>{emOn ? L("Quitar", "Remove") : L("Ver ahora", "See now")}</EnlaceCat>
    </div>
  ) : P.band?.sub_key && !cfg.emergencia ? (
    <div data-aviso="banda" className="flex flex-wrap items-center gap-3 rounded-2xl border border-line-strong bg-white p-3.5">
      <span className="grid flex-none"><Icon name="emergency" size={18} color="var(--tl-danger)" /></span>
      <span className="flex min-w-[220px] flex-1 flex-col gap-0.5">
        <span className="text-[14px] font-extrabold leading-[1.35]">{P.band.title[lang]}</span>
        <span className="text-[12.5px] font-medium leading-[1.5] text-ink/60">{P.band.sub[lang]}</span>
      </span>
      <EnlaceCat href={href({ sub: P.band.sub_key })} className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-[13px] font-bold text-white">{P.band.cta[lang]}</EnlaceCat>
    </div>
  ) : null;
  /* Fiestas: «Tu fecha» de la cuenta, un chip aparte (solo los que tienen ese día libre). */
  const tuFechaChip = tuFecha ? (
    <EnlaceCat key="tufecha" href={href({ sub: sub === "tufecha" ? null : "tufecha" })} data-chip="tufecha" aria-current={sub === "tufecha" ? "true" : undefined} className="inline-flex min-h-9 items-center self-start rounded-full border px-3.5 text-[13px] font-bold"
      style={{ borderColor: sub === "tufecha" ? "var(--tl-ink)" : "var(--tl-line-strong)", background: sub === "tufecha" ? "var(--tl-ink)" : "var(--tl-white)", color: sub === "tufecha" ? "var(--tl-white)" : "var(--tl-ink)" }}>
      {nombreSub("tufecha")}
    </EnlaceCat>) : null;

  /* TR-2 · «¿A dónde vas?»: los destinos y los días salen del servidor; sin ningún destino guardado no sale. Lo demás que ya estaba elegido sigue. */
  const datosViaje = viaje?.destinos.length ? { accion: href({ destino: null, dia: null }), destino: viaje.destino?.id ?? "", dia: viaje.dia ?? "", destinos: viaje.destinos.map((x) => ({ id: x.id, l: (!es && x.label.en) || x.label.es })), dias: viaje.dias.map((d, i) => ({ id: d, l: i === 0 ? L("Hoy", "Today") : i === 1 ? L("Mañana", "Tomorrow") : diaViaje(d) })), txt: { titulo: L("¿A dónde vas?", "Where are you going?"), destino: L("Destino", "Destination"), dia: L("Día", "Day"), todos: L("Cualquier destino", "Any destination"), cualquiera: L("Cualquier día", "Any day"), buscar: L("Buscar viaje", "Find a ride"),
      nota: viaje.dia ? L("Con un lugar libre ese día.", "With a seat open that day.") : "" } } : null, buscarViaje = datosViaje ? <BuscarViaje {...datosViaje} /> : null;

  // ── Las tarjetas: todo viene de la consulta (lo que el negocio configuró); lo que no tiene dato no sale ──
  const etqFiltro = new Map(fs.map((f) => [f.key, f.label]));
  const horaCorta = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
  const tarjetaAttr = (b: Resultado, k: "eta" | "fee") => ((b.attrs.tarjeta ?? {}) as Record<string, { es?: string; en?: string } | undefined>)[k]?.[lang] ?? null;
  const pildorasDe = (b: Resultado, tj: Tarjeta): PildoraCategoria[] => {
    const p: PildoraCategoria[] = [], has = (k: string) => b.tags.includes(k);
    const oferta = b.oferta ? { texto: b.oferta, tono: "oferta" as const } : null;
    /* Prototipo TLBEL / TLHOG (C-019, C-020): el orden de las píldoras y que una no repita lo que ya dice otra (la espera «Sin cita · 20 min» ya dice «Sin cita»). */
    if (cat === "NEG-BELL") {
      if (b.fromHome) p.push({ texto: L("En su casa", "At their home"), tono: "verde" });   /* nunca la calle: el negocio que trabaja desde casa no publica su dirección */
      else if (b.radius) p.push({ texto: L(`A domicilio · hasta ${b.radius} mi`, `At your home · up to ${b.radius} mi`), tono: "verde" });
      if (oferta) p.push(oferta);
      const e = tarjetaAttr(b, "eta");
      /* Sin cita va junto a la espera en UNA píldora («Sin cita · espera 20 min»): con a domicilio y oferta delante, una cuarta se cortaba (cat019). */
      if (has("walkin")) p.push({ texto: e ? (/sin cita|walk-in/i.test(e) ? e : `${L("Sin cita", "Walk-ins")} · ${e}`) : L("Sin cita", "Walk-ins"), tono: "gris" });
      else if (e) p.push({ texto: e, tono: "gris" });
      else if (b.attrs.soloCita === true || has("cita")) p.push({ texto: L("Solo con cita", "By appointment only"), tono: "ambar" });
      const fee = tarjetaAttr(b, "fee");
      if (fee) p.push({ texto: fee, tono: "gris" });
      else if (b.desdeCents) p.push({ texto: L(`Desde ${usd(b.desdeCents)}`, `From ${usd(b.desdeCents)}`), tono: "gris" });
    } else if (cat === "NEG-HOGAR") {
      const ll = b.llegaHoy, e = tarjetaAttr(b, "eta"), caliente = (x: string) => /hoy|today|24\/7|emergencia|emergency/i.test(x);
      if (ll?.antesDe != null && has("sameday")) p.push({ texto: L(`Llega hoy · antes de las ${horaCorta(ll.antesDe)}`, `Arrives today · before ${horaCorta(ll.antesDe)}`), tono: "verde" });
      else if (ll?.h24) p.push({ texto: L("Emergencia 24/7", "24/7 emergency"), tono: "verde" });
      else if (e) p.push({ texto: e, tono: caliente(e) ? "verde" : "gris" });
      if (oferta) p.push(oferta);
      const fee = tarjetaAttr(b, "fee");
      if (fee) p.push({ texto: fee, tono: "gris" });
      else if (has("hora") && ll?.tarifaCents) p.push({ texto: L(`${usd(ll.tarifaCents)} por hora`, `${usd(ll.tarifaCents)} per hour`), tono: "gris" });
      if (has("lic") && has("seguro")) p.push({ texto: L("Licencia y seguro", "Licensed and insured"), tono: "ambar" });
      else if (has("presfree")) p.push({ texto: L("Presupuesto gratis", "Free estimate"), tono: "gris" });
    } else if (cat === "NEG-AUTO") {
      /* Auto (B1): datos reales, nada escrito a mano. «Desde» = su servicio visible más barato; la llegada, de trade_settings; hasta dos datos de la especialidad que el
         negocio marcó (interruptores en esp). Sin dato no sale nada. Oferta viva y «Hoy» de los Pro siguen primero. */
      const hoy = b.pro ? lineaHoy(tj) : null, ll = b.llegaHoy;
      if (hoy) p.push({ texto: hoy, tono: /^(Se acabó|Out for)/.test(hoy) ? "ambar" : "verde" });
      if (oferta) p.push(oferta);
      if (has("walkin")) p.push({ texto: L("Sin cita", "Walk-ins"), tono: "gris" });
      if (b.desdeCents) p.push({ texto: L(`Desde ${usd(b.desdeCents)}`, `From ${usd(b.desdeCents)}`), tono: "gris" });
      if (ll?.antesDe != null && has("sameday")) p.push({ texto: L(`Listo hoy · antes de las ${horaCorta(ll.antesDe)}`, `Same day · before ${horaCorta(ll.antesDe)}`), tono: "verde" });
      else if (ll?.h24) p.push({ texto: L("Atiende 24/7", "Open 24/7"), tono: "verde" });
      const esp = (b.attrs.esp ?? {}) as Record<string, unknown>;
      Object.keys(ESP).filter((k) => ESP[k]!.tipo === "interruptor" && esp[k] === true).slice(0, 2).forEach((k) => p.push({ texto: espPublica(k, !es), tono: "gris" }));
    } else {
      /* Lo que el negocio dijo de sí en su tarjeta (attrs.tarjeta: «eta» y «fee», los que ya salían) y la línea de hoy («Hoy: cover $15 · 18+», «Se acabó por hoy»). */
      const hoy = b.pro ? lineaHoy(tj) : null;
      const eta = tarjetaAttr(b, "eta"), caliente = (x: string) => /hoy|ahora|sin cita|24\/7|abierto|esta noche|tonight|today|now|walk-in/i.test(x);
      if (eta) p.push({ texto: eta, tono: caliente(eta) ? "verde" : "gris" });
      if (hoy) p.push({ texto: hoy, tono: /^(Se acabó|Out for)/.test(hoy) ? "ambar" : "verde" });
      if (oferta) p.push(oferta);
      const fee = tarjetaAttr(b, "fee"); if (fee) p.push({ texto: fee, tono: "gris" });
      const claves = [...new Set([P.stats_tag, ...(cfg.quick ?? [])])].filter((k) => k !== "open" && has(k) && etqFiltro.has(k));
      claves.forEach((k, i) => { const x = etqFiltro.get(k)!; if (!p.some((q) => q.texto.toLowerCase().includes(x.toLowerCase()))) p.push({ texto: x, tono: i === 0 ? "verde" : "gris" }); });   /* sin repetir lo que ya dice otra píldora */
    }
    /* Nunca dos píldoras iguales («Presupuesto gratis» como tarifa del negocio y como etiqueta): la primera se queda. */
    return p.filter((x, i) => p.findIndex((y) => y.texto.toLowerCase() === x.texto.toLowerCase()) === i).slice(0, 3);
  };
  const cards: TarjetaVista[] = res.items.map((b, i) => {
    const tj = tarjetas[i]!, anos = b.anos != null && b.anos >= 1 ? `${b.anos} ${es ? (b.anos === 1 ? "AÑO" : "AÑOS") : b.anos === 1 ? "YEAR" : "YEARS"}` : "";
    const donde = cat === "NEG-BELL" ? (b.mi != null ? `${b.mi} MI` : "") : cat === "NEG-HOGAR" && b.radius ? L(`CUBRE ${b.radius} MI`, `COVERS ${b.radius} MI`) : dondeTarjeta(b.cat, b.mi, b.radius, b.fromHome, lang);
    const extra = cat === "NEG-BELL" ? (b.precio ? "$".repeat(b.precio) : anos) : anos || (b.precio ? "$".repeat(b.precio) : "");
    const meta = [tradeNombres.get(b.subs[0] ?? "") ?? "", donde, extra].filter(Boolean).join(" · ");
    return { id: b.id, href: `/n/${b.id}`, nombre: b.name, foto: tj.photo, verificado: tj.verified, calificacion: b.reviews > 0 && b.rating ? b.rating.toFixed(1) : L("Nuevo", "New"), resenas: b.reviews > 0 && b.rating ? b.reviews : 0, meta,
      estado: tj.status.replace(/^(Abierto|Open) · (hasta|until) /, (_m, a: string) => `${a} · ${es ? "cierra" : "closes"} `), abierto: tj.open, pildoras: pildorasDe(b, tj), pro: b.pro };
  });

  // ── Textos de la página ──
  const n = res.total, hasta = Math.min(n, res.pagina * porPagina + res.items.length);
  const rango = n ? `${res.pagina * porPagina + 1}–${hasta} ${L("de", "of")} ${n}` : "";
  const mapaHref = `/mapa?${new URLSearchParams({ cat: slug, ctx: "1", ...(sub ? { sub } : {}), ...(Object.values(E.sel).flat().length ? { f: grupos.filter((g) => g.param === "f").flatMap((g) => E.sel[g.id]!).join(",") } : {}) })}`;
  const lugar = loc.c ? `${loc.c.name.toUpperCase()}, ${loc.c.state}` : nombreCiudad.toUpperCase();
  const con = cf.con > 0 || P.stats_label ? ` · ${cf.con} ${P.stats_label[lang]}` : "";
  const em = cfg.emergencia && nEm > 0 ? ` · ${nEm} ${L("EMERGENCIAS 24/7", "24/7 EMERGENCIES")}` : "";
  const cifrasTxt = movil ? `${cf.total} ${t.statsBiz} · ${cf.abiertos} ${L("ABIERTOS", "OPEN")} · ${lugar}` : `${cf.total} ${t.statsBiz} · ${cf.abiertos} ${t.statsOpen}${con}${em} · ${lugar}`;
  const vacio = n === 0 && (
    <div style={{ border: "1px solid var(--tl-line-strong)", borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="font-display text-[19px] font-extrabold tracking-[-0.03em]">{filtrando ? t.emptyFilters : t.emptyNone.replace("{x}", P.title[lang].toLowerCase()).replace("{c}", nombreCiudad)}</div>
      <div className="text-[13.5px] leading-[1.6] text-ink/75">{t.emptyBody}</div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        {filtrando && <EnlaceCat href={limpiarTodo} className="inline-flex min-h-11 items-center text-[13px] font-bold text-action">{t.clear}</EnlaceCat>}
        <EnlacePagina href={`/recomendar?cat=${cat}`} className="inline-flex min-h-11 items-center text-[13px] font-bold text-action">{t.invite}</EnlacePagina>
      </div>
    </div>);
  const atajos: Atajo[] = cfg.atajos(C).flatMap((a) => { const g = gd(a.grupo), o = g?.opciones.find((x) => x.id === a.opcion); return g && o ? [{ id: `${a.grupo}-${a.opcion}`, label: a.label, on: E.sel[g.id]!.includes(o.id), href: tog(g, o.id) }] : []; });
  const buscarInv = cat === "NEG-INMUEBLE" || cat === "NEG-DEALER"
    ? <EnlacePagina href={`/buscar/inventario?t=${cat === "NEG-DEALER" ? "carro" : "casa"}`} className="inline-flex items-center gap-1.5 rounded-full border text-[13px] font-bold"
        style={{ height: movil ? 44 : 36, padding: "0 14px", borderColor: movil ? "transparent" : "var(--tl-line-strong)" }}>{cat === "NEG-DEALER" ? L("Buscar carro", "Find a car") : L("Buscar casa", "Find a home")}</EnlacePagina> : null;

  // 30 dic (MF) · Lo mismo, para la app nueva del cliente (cliente.limpio): el aviso, la fecha y el viaje, como datos.
  const enMapa = limpia && sp.ver === "mapa";
  const limpio: ExtraLista | undefined = limpia ? {
    mapa: { on: enMapa, aqui: href({}), vista: enMapa ? <MapaEnLista key="mapa" v={await vistaMapa({ ...sp, cat: slug, ctx: "1", m: undefined }, lang, loc, true, { sqls: conds })} /> : null },
    tarjetas: deLista(tarjetas, cards, res.items.map((b) => tradeNombres.get(b.subs[0] ?? "") ?? ""), es, cat), patrocinados: { titulo: t.spon, L: patrocinados.map((x) => ({ sid: x.sid, t: { ...(x.t as TarjetaL), video: null } })) },
    aviso: cfg.emergencia && gCuando && (nEm > 0 || emOn) ? { k: "emergencia", on: emOn, href: tog(gCuando, "h24"), cta: emOn ? L("Quitar", "Remove") : L("Ver ahora", "See now"), t: emOn ? L("Mostrando emergencias 24/7", "Showing 24/7 emergencies") : L("¿Emergencia en casa?", "Emergency at home?"), s: nEm === 1 ? L("1 negocio atiende 24/7", "1 business is on call 24/7") : L(`${nEm} negocios atienden 24/7`, `${nEm} businesses are on call 24/7`) }
      : P.band?.sub_key && !cfg.emergencia ? { k: "banda", on: false, href: href({ sub: P.band.sub_key }), cta: P.band.cta[lang], t: P.band.title[lang], s: P.band.sub[lang] } : null,
    fecha: tuFecha ? { l: nombreSub("tufecha"), on: sub === "tufecha", href: href({ sub: sub === "tufecha" ? null : "tufecha" }) } : null, viaje: datosViaje,
    extra: cat === "NEG-DEALER" ? { l: L("Buscar carro", "Find a car"), href: "/buscar/inventario?t=carro" } : cat === "NEG-INMUEBLE" ? { l: L("Buscar casa", "Find a home"), href: "/buscar/inventario?t=casa" } : null,
    vacio: n === 0 ? { t: filtrando ? t.emptyFilters : t.emptyNone.replace("{x}", P.title[lang].toLowerCase()).replace("{c}", nombreCiudad), s: t.emptyBody, borrar: filtrando ? limpiarTodo : null, invita: t.invite, icono: <IconoCliente k={ICONO_DE_CATEGORIA[cat] ?? "k-pagina"} n={110} /> } : null, recomendar: `/recomendar?cat=${cat}`,
  } : undefined;

  return (
    <Armazon limpio={limpio} clave={slug} movil={movil} es={es} buscar={{ ph: L(`Buscar en ${titulo}`, `Search ${titulo}`), slug, label: titulo }} titulo={titulo} cifras={cifrasTxt} volverHref="/negocios"
      txt={{ filters: t.filters, seeN: (limpia ? verNNuevo(t.seeN, n, lang) : t.seeN).replace("{n}", String(n)), resultados: `${n} ${n === 1 ? t.result : t.results}`, mapa: L("Mapa", "Map"), limpiar: t.clear, volver: t.allCatsTitle, prev: t.prev, next: t.next, paginas: L("Páginas", "Pages"),
        pagina: L(`Página ${res.pagina + 1} de ${res.paginas}`, `Page ${res.pagina + 1} of ${res.paginas}`), irA: (p) => L(`Ir a la página ${p}`, `Go to page ${p}`), quitar: L("Quitar", "Remove"), ordenar: L("Ordenar", "Sort"), sinResultados: L("Sin resultados", "No results"), proPrimero: t.proFirst }}
      banda={banda || tuFechaChip || buscarViaje ? <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{buscarViaje}{banda}{tuFechaChip}</div> : undefined}
      pestanas={tabsUi} pestanasAria={L("Cómo explorar", "How to explore")} iconos={items} iconosAria={pestana ? pestana.titulo : ""} anchoItem={anchoItem}
      spons={patrocinados.length > 0 ? <Patrocinados items={patrocinados} titulo={t.spon} es={es} bajo /> : null}
      filtros={{ grupos: columna, distancia, precio, Enlace: EnlaceCat }} chips={chips} limpiarTodo={limpiarTodo} atajos={atajos}
      n={n} rango={rango} pagina={res.pagina + 1} paginas={res.paginas} hrefPagina={(p) => `${href({ p })}#resultados`} cards={cards}
      ordenOpciones={ORDENES.map((o) => ({ id: o, label: t.sorts[o], href: href({ orden: o }) }))} orden={orden} mapaHref={mapaHref} extraAcciones={buscarInv} vacio={vacio}
      semillas={{ items: semillas, titulo: (limpia ? semillasNuevas(t, lang).titulo : t.freeTitle).replace("{c}", nombreCiudad), sub: limpia ? semillasNuevas(t, lang).sub : t.freeSub, sinReclamar: t.seedUnclaimed, esTuyo: t.seedYours, reclamalo: t.seedClaim, llamar: t.call }} />
  );
}
