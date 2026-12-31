import { filtroDieta } from "@/lib/dieta";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { textosT } from "@/lib/cms";
import { categorias } from "@/lib/directorio";
import { nombresSub } from "@/lib/categoria";
import { armarTarjetas } from "@/lib/tarjetas";
import { conCorrecciones, dominante, ejemplos, entender, negocios, N, registrar, resaltar, sugerirCatalogo, tendencias, tsq, type Entendido } from "@/lib/buscar";
import { mandaProblema, problema } from "@/lib/buscar-problema";
import { buscarVecinos } from "@/lib/comunidad-portada";
import { filaVecino } from "./vecinos";
import { platos, porQue } from "@/lib/buscar-platos";
import { filaPlato, textoRazon } from "./platos";
import { Buscar, type VistaBuscar } from "./Buscar";
import DATOS from "@/lib/busqueda-datos.json";
import { ubicacion } from "@/lib/ubicacion";
import { PantallaPronto } from "../PantallaPronto";
import { buscarEventos } from "@/lib/evt-publico";
import { contexto, evento } from "@/lib/eventos";
import { after } from "next/server";
import { PieWeb } from "../_legal/PieWeb";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { enOrdenDelDibujo, nombreNuevo } from "@/lib/categorias-nuevo";
import { tarjetasLimpias } from "@/lib/tarjetas-limpias";
import { ICONO_DE_CATEGORIA, IconoCliente } from "@tolatino/ui/limpio-iconos";
import { BuscarNuevo } from "../limpio/PuertaBuscar";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Buscar · To'Latino", "Search · To'Latino");
const FILTRABLES = new Set(["open", "near", "ver", "dlv", "pk", "walk", "casa", "h24", "esp", "medicaid", "medicare", "chip", "ebt", "sinseg", "sinssn", "free"]);
// Filtros rápidos según la categoría dominante (prototipo QK).
/* 31 dic · Dos accesos de Negocios que no son intenciones de texto; solo con la app nueva (cliente.limpio). */
const ACCESOS = [{ key: "cita", label: { es: "Con cita en línea", en: "Book online" }, tipo: "bz" }, { key: "online", label: { es: "Pago en línea", en: "Pay online" }, tipo: "bz" }];
const RAPIDOS: Record<string, string[]> = { "NEG-FOOD": ["dlv", "pk"], "NEG-BELL": ["walk", "casa"], "NEG-SALUD": ["medicaid", "medicare", "sinseg", "esp"], "NEG-HOGAR": ["h24", "casa"], "NEG-AUTO": ["walk", "h24"], "NEG-NOCHE": ["free"], "NEG-PRO": ["esp"], "NEG-INMUEBLE": ["sinssn"], "NEG-MERC": ["ebt", "dlv", "pk"] };

type SP = { q?: string; cat?: string; f?: string; orden?: string; p?: string; tab?: string; vc?: string; ef?: string; ic?: string; io?: string; id?: string };

/* Quita una frase de la búsqueda («barbería abierta ahora» − «abierta ahora»): así se quita una intención. */
function sinFrase(q: string, frase: string) {
  const n = N(q), re = new RegExp(`(^|[^a-z0-9])${frase.replace(/[^a-z0-9 ]/g, ".").replace(/ /g, "[^a-z0-9]+")}(?=$|[^a-z0-9])`);
  const m = re.exec(n);
  if (!m) return q;
  const i = m.index + m[1]!.length;
  return (q.slice(0, i) + q.slice(i + m[0].length - m[1]!.length)).replace(/\s+/g, " ").trim();
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, lang, u] = await Promise.all([searchParams, idioma(), yo()]);
  const es = lang === "es", L = (a: string, b: string) => (es ? a : b);
  const loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  const CIUDAD = loc.ciudad;
  const [cats, TX] = await Promise.all([categorias(lang, loc.ciudad), textosT(lang)]); // 9n · sin las apagadas en la ciudad
  const nomCiudad = loc.c.name;
  const limpio = await clienteLimpio(); // LV, MF · la pantalla nueva: mismos datos, otro dibujo
  const pinta = (v: VistaBuscar) => (limpio
    ? <BuscarNuevo v={v} gente={<IconoCliente k="k-gente" n={130} />} iconos={Object.fromEntries((v.explorar?.cats ?? []).map((c) => [c.slug, <IconoCliente key={c.slug} k={ICONO_DE_CATEGORIA[cats.find((x) => x.slug === c.slug)?.id ?? ""] ?? "k-pagina"} n={68} />]))} />
    : <Buscar v={v} />);
  const q = String(sp.q ?? "").slice(0, 120).trim();
  const catSel = cats.find((c) => c.slug === sp.cat) ?? null;
  const extra = String(sp.f ?? "").split(",").filter((k) => FILTRABLES.has(k) || (limpio && ACCESOS.some((x) => x.key === k)));
  const orden = (["rel", "near", "best"] as const).find((o) => o === sp.orden);
  const pagina = Math.max(0, (parseInt(String(sp.p ?? "1"), 10) || 1) - 1);
  // 5e · «Vecinos» (lo que dicen los vecinos en la Comunidad) solo con cuenta: sin sesión la pestaña no existe y no se lee nada.
  const tab = sp.tab === "biz" ? "biz" : sp.tab === "vec" && u ? "vec" : sp.tab === "evt" ? "evt" : sp.tab === "itm" ? "itm" : "all";
  // 6b · Eventos (prototipo Buscar EVF): Todos · Hoy · Este fin de semana · Gratis.
  const ef = (["all", "d0", "wk", "free"] as const).find((x) => x === sp.ef) ?? "all";
  const base: Omit<VistaBuscar, "res"> = {
    lang, q, cat: catSel ? { slug: catSel.slug, label: catSel.label, name: catSel.name } : null, ciudad: nomCiudad,
    explorar: null, conSesion: !!u, tarjeta: { hoy: TX.todayTag, llamar: TX.call }, t: TX.buscar,
    // 9m · Buscar con la voz (L95): lo que la persona contestó al aviso o eligió en Privacidad.
    voz: u ? ((await (await import("@/lib/db")).db().query<{ v: boolean | null }>(`select voice_search as v from users where id = $1`, [u.id])).rows[0]?.v ?? null) : null,
  };

  // ── Explorar (sin búsqueda): ejemplos con lo que entendemos, lo más buscado de verdad, categorías. ──
  if (!q && !catSel && !(limpio && extra.length)) {
    const [trend, exs] = await Promise.all([
      tendencias(CIUDAD, lang),
      Promise.all(ejemplos.map(async (x) => {
        const t = es ? x.es : x.en, E = await entender(t);
        return { t, chips: [...E.grupos.map((g) => ({ l: (resaltar(t, [{ w: g.w, a: [g.w] }])[1] || g.w).toUpperCase(), tone: "neutral" })), ...E.intenciones.map((i) => ({ l: (es ? i.label.es : i.label.en).toUpperCase(), tone: "signal" }))] };
      })),
    ]);
    return pinta({ ...base, explorar: { ejemplos: exs, tendencias: trend, cats: (limpio ? enOrdenDelDibujo(cats) : cats).map((c) => ({ slug: c.slug, l: limpio ? nombreNuevo(c.id, c.label, lang) : c.label, full: c.name, icon: c.icon })), subs: [] }, res: null });
  }

  // ── Resultados ──
  const E0: Entendido = await entender(q, false, { corregir: false });
  for (const k of extra) if (!E0.intenciones.some((i) => i.k === k)) {
    const it = DATOS.intenciones.find((i) => i.key === k) ?? ACCESOS.find((i) => i.key === k);
    if (it) E0.intenciones.push({ k, frase: "", label: it.label, tipo: it.tipo });
  }
  const limite = tab === "biz" ? 10 : 5;
  // 9m · Vacantes en Buscar (L311) y si ya pidió «Avísame de nuevas vacantes» en esta ciudad.
  const [VAC, alertaVac] = await Promise.all([(await import("@/lib/jobs")).vacantesBuscar(CIUDAD, q, 3), u ? (await import("@/lib/alertas")).tieneAlertaVacantes(u.id, CIUDAD) : Promise.resolve(false)]);
  // 9t · Platos y servicios (prototipo it / il): 4 en «Todo»; en su pestaña hasta 40, con el filtro por categoría (ic) y «Precio más bajo» (io).
  const icCat = tab === "itm" ? cats.find((c) => c.slug === sp.ic)?.id ?? null : null, ioPrecio = tab === "itm" && sp.io === "price";
  const idDieta = tab === "itm" ? [...new Set(String(sp.id ?? "").split(","))].filter((x) => filtroDieta(x)) : []; // C-6, pieza 2 · los filtros de dieta
  // 24 nov (fallo visto por el fundador): mientras se escribe, la última palabra cuenta como inicio («arro» → arroz) y la sugerencia promete
  // «38 negocios»; al buscar se exigía la palabra entera y salía «No encontramos». Si la búsqueda exacta no trae nada, se completa la última
  // palabra igual que la sugerencia: el resultado nunca dice menos de lo que la sugerencia prometió (guardián buscarCumpleLaSugerencia).
  const buscarTodo = (E: Entendido, vivo: boolean) => Promise.all([
    negocios(E, { punto: loc, cat: catSel?.id ?? null, orden, pagina: tab === "biz" ? pagina : 0, limite, vivo }),
    sugerirCatalogo(E, CIUDAD, catSel?.id ?? null),
    u && E.grupos.length && !catSel ? buscarVecinos(u.id, CIUDAD, tsq(E.grupos, true, vivo), tab === "vec" ? String(sp.vc ?? "") || null : null, tab === "vec" ? 10 : 2) : null,
    E.grupos.length && !catSel ? buscarEventos(tsq(E.grupos, true, vivo), loc, tab === "evt" ? ef : "all", u?.id ?? null, es, tab === "evt" ? 40 : 4) : null,
    platos(E, { punto: loc, cat: catSel?.id ?? null, filtro: icCat, dieta: idDieta, orden: ioPrecio ? "price" : "rel", limite: tab === "itm" ? 40 : 4, userId: u?.id ?? null, vivo }),
  ]);
  const cuentaPlatos = (p: { cats: Record<string, number> }) => Object.values(p.cats).reduce((a, b) => a + b, 0);
  // En este orden (como Amazon o DoorDash): la palabra exacta; si nada, completar la última; si nada, corregir las faltas («aroz» → arroz), exacta y
  // completando. Gana el primer intento que trae algo.
  let E = E0, completada = false;
  // H-2 · Del problema al oficio («se me tapó el fregadero» → Destape de drenajes): a la par, una consulta. Solo manda si lo escrito no es de otra categoría.
  const probP = problema(q, CIUDAD, catSel?.id ?? null);
  let [r, C, V, EV, PL] = await buscarTodo(E, false);
  const PB = await probP, prob = mandaProblema(PB, r, PL) ? PB : null;
  if (prob) r = prob.oficio ? await negocios(E, { punto: loc, orden, pagina: tab === "biz" ? pagina : 0, limite, oficio: prob.oficio.id }) : { items: [], total: 0, parcial: false };
  const vacio = () => r.total === 0 && PL.hay === 0;
  const Ec = conCorrecciones(E0);
  const intentos: [Entendido, boolean][] = [[E0, true], ...(Ec.grupos.some((g, i) => g !== E0.grupos[i]) ? [[Ec, false], [Ec, true]] as [Entendido, boolean][] : [])];
  for (const [Ei, vivo] of intentos) {
    if (prob) break;
    if (!E0.grupos.length || !vacio()) break;
    const x = await buscarTodo(Ei, vivo);
    if (x[0].total || x[4].hay) { [r, C, V, EV, PL] = x; E = Ei; completada = vivo; }
  }
  if (prob) C = { subs: prob.oficio ? [{ ...prob.oficio, score: 0 }] : [], vacias: prob.falta ? [{ ...prob.falta, score: 1 }] : [], cats: [] };
  const vaciaPrimero = !!C.vacias[0] && (!C.subs[0] || C.vacias[0].score > C.subs[0].score);
  const dom = catSel?.id ?? dominante(r.items, C.subs, C.vacias, C.cats, vaciaPrimero);
  // 9t · Un plato o servicio también es un resultado: «mofongo» no está en el nombre de ningún negocio, pero sí en su menú.
  const nPlatos = cuentaPlatos(PL);
  // 23 dic (BUS-1) · Y una vacante, un evento o lo que dijo un vecino: en «Todo», con algo de eso encontrado, nunca «No encontramos» encima de ello.
  const nada = r.total === 0 && PL.hay === 0 && !(tab === "all" && (VAC.total || EV?.total || V?.total));
  const dym = nada && E0.grupos.some((g) => g.corregida) ? E0.palabras.map((w) => E0.grupos.find((g) => g.w === w)?.corregida ?? w).join(" ") : null;
  if (q && pagina === 0 && tab === "all") {
    await registrar(CIUDAD, u?.id ?? null, q, E, dom, r.total + nPlatos);
    const ctx = await contexto();
    after(() => evento("buscar", { ciudad: CIUDAD, userId: u?.id ?? null, props: { resultados: r.total, cat: dom } }, ctx));
  }

  const [tarjetas0, nom, RZ] = await Promise.all([
    (limpio ? tarjetasLimpias : armarTarjetas)(CIUDAD, r.items, lang, u?.id ?? null),
    nombresSub([...new Set(r.items.flatMap((x) => x.subs.slice(0, 1)))], lang),
    // 9t-2 · La razón de cada negocio que encajó por lo que vende («Tiene Mofongo de chicharrón · $12»): una consulta para toda la página.
    porQue(E, { punto: loc, ids: r.items.map((x) => x.id), userId: u?.id ?? null, vivo: completada }),
  ]);
  const razon = new Map(r.items.map((b) => [b.id, textoRazon(b.name, RZ.get(b.id), E, es, { vivo: completada })]));
  // En la tarjeta, la razón es el primer chip (prototipo card: variante «verified»), hasta 3 chips como siempre.
  const tarjetas = tarjetas0.map((t) => { const w = razon.get(t.id); return w ? { ...t, razon: w, chips: [{ variant: "verified", label: w }, ...t.chips].slice(0, 3) } : t; });
  const catDe = (id: string) => cats.find((c) => c.id === id);
  const s0 = C.subs[0], c0 = C.cats[0];
  const tileHref = (subNombre: string, catId: string) => `/buscar?q=${encodeURIComponent(subNombre)}&cat=${catDe(catId)?.slug ?? ""}`;
  const top = E.grupos.length && s0
    ? { img: s0.foto ?? r.items.find((x) => x.subs.includes(s0.id))?.photo ?? r.items[0]?.photo ?? null, eb: `${L("CATEGORÍA · ", "CATEGORY · ")}${(es ? s0.catEs : s0.catEn).toUpperCase()}`, t: es ? s0.es : s0.en, meta: `${s0.n} ${s0.n === 1 ? L(`negocio en ${nomCiudad}`, `business in ${nomCiudad}`) : L(`negocios en ${nomCiudad}`, `businesses in ${nomCiudad}`)}`, href: tileHref(es ? s0.es : s0.en, s0.cat) }
    : c0 ? { img: r.items.find((x) => x.cat === c0.cat)?.photo ?? null, eb: L("CATEGORÍA", "CATEGORY"), t: es ? c0.catEs : c0.catEn, meta: "", href: `/c/${catDe(c0.cat)?.slug ?? ""}` } : null;
  const v0 = C.vacias[0];
  const intenciones = E.intenciones.map((i) => {
    const sinEsta = i.frase ? sinFrase(q, i.frase) : q;
    const resto = extra.filter((k) => k !== i.k);
    const qs = new URLSearchParams();
    if (sinEsta) qs.set("q", sinEsta);
    if (catSel) qs.set("cat", catSel.slug);
    if (resto.length) qs.set("f", resto.join(","));
    return { k: i.k, label: es ? i.label.es : i.label.en, quitar: `/buscar?${qs}` };
  });
  const rapidos = ["open", "near", "ver", ...(dom ? RAPIDOS[dom] ?? [] : [])].map((k) => {
    const it = DATOS.intenciones.find((i) => i.key === k)!;
    const on = E.intenciones.some((i) => i.k === k);
    return { k, l: es ? it.label.es : it.label.en, on, href: on ? intenciones.find((i) => i.k === k)?.quitar ?? "/buscar" : (() => { const qs = new URLSearchParams(); if (q) qs.set("q", q); if (catSel) qs.set("cat", catSel.slug); qs.set("f", [...extra, k].join(",")); return `/buscar?${qs}`; })() };
  });
  const filas = r.items.slice(0, 5).map((b) => ({
    id: b.id, pro: b.pro, parts: resaltar(b.name, E.grupos), image: b.photo,
    meta: [(nom.get(b.subs[0] ?? "") ?? "").toUpperCase(), b.mi != null ? `${b.mi} MI` : ""].filter(Boolean).join(" · "),
    status: b.open ? L("Abierto", "Open") : L("Cerrado", "Closed"), statusColor: b.open ? "var(--tl-open-text)" : "var(--tl-danger)",
    why: (() => { const w = razon.get(b.id); return w ? resaltar(w, E.grupos) : null; })(),
  }));

  return (
    <>
    {pinta({
      ...base,
      res: {
        tab, total: r.total, parcial: r.parcial, nada, pagina, paginas: Math.max(1, Math.ceil(r.total / 10)), orden: orden ?? "rel",
        titulo: E.grupos.length ? `«${q}»` : intenciones.map((i) => i.label).join(" · ") || catSel?.name || q,
        eb: `${L("BÚSQUEDA · ", "SEARCH · ")}${nomCiudad.toUpperCase()}${catSel ? ` · ${catSel.label.toUpperCase()}` : ""}`,
        palabras: prob ? [es ? (prob.falta ?? prob.oficio)!.es : (prob.falta ?? prob.oficio)!.en] : E.grupos.map((g) => resaltar(q, [{ w: g.w, a: [g.w] }])[1] || g.w), mostrarEntendido: !!prob || intenciones.length > 0 || E.grupos.some((g) => g.a.length > 1),
        intenciones, rapidos,
        top, notYet: v0 && !nada ? { t: L(`${v0.es} en ${nomCiudad}`, `${v0.en} in ${nomCiudad}`), primero: vaciaPrimero } : null,
        nadaT: v0 ? L(`Aún no hay ${v0.es} en ${nomCiudad}`, `No ${v0.en} in ${nomCiudad} yet`) : prob?.oficio ? L(`No encontramos ${prob.oficio.es} en ${nomCiudad} con esos filtros`, `No ${prob.oficio.en} in ${nomCiudad} with those filters`) : L(`No encontramos «${q}» en ${nomCiudad}`, `We found nothing for “${q}” in ${nomCiudad}`),
        dym: prob ? null : dym, tarjetas, filas,
        // H-2 · Lo peligroso (gas, chispas, humo, monóxido) va primero, con su urgencia; y «Avísame» de un oficio que falta guarda el oficio, no la frase.
        peligro: PB?.peligro ? { linea: es ? PB.peligro.linea.es : PB.peligro.linea.en, href: PB.peligro.href } : null,
        falta: prob?.falta ? { t: es ? prob.falta.es : prob.falta.en, slug: catDe(prob.falta.cat)?.slug ?? null } : null,
        subsLado: C.subs.slice(0, 6).map((s) => ({ l: es ? s.es : s.en, m: `${(es ? s.catCorto : s.catCortoEn).toUpperCase()} · ${s.n}`, href: tileHref(es ? s.es : s.en, s.cat) })),
        probar: (prob ? [...cats].sort((a, b) => Number(b.id === dom) - Number(a.id === dom)) : cats).slice(0, 8).map((c) => ({ l: limpio ? nombreNuevo(c.id, c.label, lang) : c.label, slug: c.slug })),
        catDominante: dom,
        vecinos: V ? { total: V.total, mas: V.mas, items: V.items.map((x) => filaVecino(x, E, es)) } : null,
        eventos: EV && EV.total ? { total: EV.total, f: ef, items: EV.items } : null,
        platos: PL.total || PL.hay ? {
          total: nPlatos, ic: icCat ? sp.ic! : null, precio: ioPrecio,
          dieta: idDieta, dietas: PL.dietas.filter((x) => !idDieta.includes(x)).length || idDieta.length ? [...new Set([...idDieta, ...PL.dietas])] : [],
          cats: Object.entries(PL.cats).map(([id, n]) => ({ slug: catDe(id)?.slug ?? "", l: catDe(id)?.label ?? id, n })).filter((x) => x.slug).sort((a, b) => b.n - a.n),
          items: PL.items.map((x) => filaPlato(x, E, es)),
        } : null,
        vacantes: VAC.total ? { total: VAC.total, alerta: alertaVac, items: VAC.items.map((x) => ({ id: x.id, biz: x.biz, negocio: x.bname, puesto: es ? x.title.es : x.title.en || x.title.es, logo: x.logo, pago: x.payFrom ? `$${(x.payFrom / 100).toFixed(x.payFrom % 100 ? 2 : 0)}${x.payTo ? `–$${(x.payTo / 100).toFixed(x.payTo % 100 ? 2 : 0)}` : ""}${L(" / hora", " / hour")}${x.tips ? L(" + propinas", " + tips") : ""}` : null })) } : null,
      },
    })}
    <PieWeb />
    </>
  );
}
