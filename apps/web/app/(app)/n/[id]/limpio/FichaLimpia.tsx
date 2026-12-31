"use client";
/* 30 dic (LV, MG) · La página del negocio en el estilo Limpio (interruptor cliente.limpio): la foto o el video, el nombre, «Contactar», la barra de opciones y, debajo, lo que toca. En el teléfono
   cada opción cambia lo de abajo; en la computadora todo va en una página, la barra lleva a cada parte y la tarjeta de la derecha se queda a la vista.
   Cambia cómo se ve, no las reglas: los ganchos (useSvc, useMenu, useOficio…), las acciones del servidor, los plazos y los permisos son los de FichaNueva.tsx y Ficha.tsx. Sirve a los
   negocios Pro y a los Free (con lo que cada uno enseña hoy). Con el interruptor apagado este archivo ni se baja (Puerta.tsx). */
import "./ficha.css";
import { bajito, Estrella, Hoja, Ic, mayu, recoger, salta, useAvisoCorto, Verificado, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { TOPE_CARROS_FREE } from "@/lib/autos-comun";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { conRed, esFallo } from "@/lib/con-red";
import { contarToque } from "@/lib/contar-toque";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CFG_FICHA, CFG_TIENDA_CITA } from "@/lib/ficha-nueva";
import { dejarGuardar, useGuardarAlVolver } from "@/lib/guardar-al-volver";
import { TOPE_PROP_FREE } from "@/lib/inmuebles-comun";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { primerNombre } from "@/lib/nombre";
import { telBonito } from "@/lib/tel-bonito";
import { usd } from "@/lib/dinero-comun";
import { guardarNegocio } from "../../../acciones";
import { HojaEntrar } from "../../../HojaEntrar";
import { useDealer } from "../Dealer";
import { useFe } from "../Fe";
import type { FichaNueva } from "../FichaNueva";
import { fiDatos, fiNota, fiQue, fiTexto, useFiesta } from "../Fiesta";
import { esperaTxt } from "../FilaTarjeta";
import { useInm } from "../Inmueble";
import { useInsc } from "../Insc";
import { useMenu } from "../MenuCliente";
import { useMerc } from "../Mercado";
import { noInvita, useNoche } from "../Noche";
import { useOficio } from "../Oficios";
import { prDatos, prQue, prTexto, usePro } from "../Pro";
import { aspectos, useResenas } from "../Resenas";
import { diaL, useRsv } from "../Reservar";
import { saDatos, saQue, saTexto, useSalud } from "../Salud";
import { aprL, dinero, useSvc } from "../Servicios";
import { desdeTienda } from "../Tienda";
import { useViaje, viDatos, viNota, viQue, viTexto, viTotal } from "../Viaje";
import { HojaCita, nuevaBk, type Bk } from "./Cita";
import { FilaLf } from "@tolatino/ui/limpio-formas";
import type { SillaFicha } from "../Ficha";
import { BarraAbajo, Bloque, Cara, FilaServicio, Lado, Notas, type BarraD, type Dato, enFrase } from "./Comun";
import { Confianza } from "./Confianza";
import { ExtraServ, type Extra, type QueHace } from "./ExtraServ";
import { celdasDe, Fotos } from "./Fotos";
import { Foto } from "@tolatino/ui";
import { Historias } from "./Historias";
import { Antes, Equipo, Horario, Relacionados, type Persona } from "./Partes";
import { Carros, HojaAutos, ResumenAutos, ServiciosAutos } from "./PestAutos";
import { Casas, HojaCasas, ResumenCasas, ServiciosCasas } from "./PestCasas";
import { PestEventos } from "./PestEventos";
import { PestJobs } from "./PestJobs";
import { LoMasPedido, PestMenu, PlCapas, PlPedido } from "./PestMenu";
import { MesaBarra, MesaLado, MesaMia, PestMesa } from "./PestMesa";
import { barraMercado, HojaMercado, LadoMercado, Pasillos, Producto, ResumenMercado } from "./PestMercado";
import { PestNovedades } from "./PestNovedades";
import { barraPuestos, BloquePuestos, PestPuestos, ResumenPuestos } from "./PestPuestos";
import { CapasResenas, PestResenas, ResenasDeResumen } from "./PestResenas";
import { Reportar } from "./Reportar";
import { Vitrina } from "./Venta";
import { abajoDe, marcaDe, PestTienda, Rentar, type SeccionTienda } from "./PestTienda";
import { FeContactoL, FeHojaL, FeTabL } from "./ServFe";
import { FiFechaL, FiHojaL, FiTabL, TuFecha } from "./ServFiesta";
import { InHojaL, InTabL } from "./ServInsc";
import { NoHojaL, NoTabL } from "./ServNoche";
import { HojaCasaL, HojaVehiculoL, OfHojaL, OfTabL } from "./ServOficios";
import { PrHojaL, PrTabL } from "./ServPro";
import { AhoraSalud, SaHojaL, SaSeguroL, SaTabL } from "./ServSalud";
import { ViHojaL, ViTabL } from "./ServViaje";

/* «Precio: cerrado», «Recoger: en 30 min»: tras los dos puntos, minúscula en estas palabras; los nombres se quedan como están. */
const par = (x: Dato) => `${x.k}: ${x.v.replace(/^(Desde|From|En|In|Cerrado|Flat|Fixed|Verificada|Verified|Presencial|Antes|Before|Hasta|Up)(?=$|[ ,])/, (c) => c.toLowerCase())}`;
/* En inglés el día y el mes llevan mayúscula: «Today, Wednesday, Dec 30». */
const diaDeHoy = (x: string, tal: boolean) => (tal ? enFrase(x) : enFrase(x).replace(/\b[a-z]/g, (l) => l.toUpperCase()).replace(/(day) (?=\p{L})/u, "$1, "));
/* «Hoy 5:00 PM» → «Hoy, 5:00 PM». */
const hora = (x: string) => x.replace(/^(Hoy|Mañana|Today|Tomorrow|\p{Lu}\p{Ll}{2} \d{1,2}) (?=\d{1,2}:)/u, "$1, ");
type Props = ComponentProps<typeof FichaNueva> & { secciones?: SeccionTienda[]; silla?: SillaFicha | null };
type Item = { id: string; name: string; meta?: string; price?: string; k?: string; foto?: string | null };
type Sec = { title: string; items: Item[] };
/* Lo que cada categoría pone en la página: su pestaña, sus hojas, lo primero del Resumen, los datos de «Hoy», la barra y la tarjeta de la derecha. */
type Vende = { tabL?: string; tab: (desk: boolean) => ReactNode; capas: ReactNode; top: Item[]; n: number; pick: (id: string, k?: string) => void; hoy: { t: string; c: Dato[] } | null; barra: BarraD | null; lado: ReactNode; barraPropia?: ReactNode; resumen?: ReactNode; despues?: ReactNode; arriba?: ReactNode; serv?: () => ReactNode };
const ICO: Record<string, TrazoLc> = { "NEG-FOOD": "menu", "NEG-BELL": "tij", "NEG-MERC": "bolsa", "NEG-TIENDA": "bolsa", "NEG-DEALER": "carro", "NEG-TRANS": "carro", "NEG-INMUEBLE": "casa", "NEG-FE": "cal", "NEG-NOCHE": "bol" };
const TIT: Record<string, [string, string]> = { hor: ["Horario y cómo llegar", "Hours and directions"], rsv: ["Reservar mesa", "Reserve a table"] };

export function FichaLimpia({ fogon = null, camion = null, fila, puestos, f: f0, svc, menu, rsv, ofi, salud, prof, merc, fiesta, trans, noche, insc, fe, inm, dl, tienda, resenas, novedades, jobs, eventos = [], sesion, es, tabInicial, platoInicial, productoInicial, rsvInicial, secciones = [], silla = null }: Props) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), pro = f0.pro;
  let f = f0;
  const conCitaTienda = f.cat === "NEG-TIENDA" && !!svc, cfg = conCitaTienda ? CFG_TIENDA_CITA : CFG_FICHA[f.cat] ?? CFG_TIENDA_CITA, L = (x: [string, string]) => (es ? x[0] : x[1]);
  /* Free enseña los primeros que dice el control (Super Admin › Catálogo) o el tope de carros y propiedades; Pro, lo de siempre. */
  const tope = pro ? 4 : f.cat === "NEG-DEALER" ? TOPE_CARROS_FREE : f.cat === "NEG-INMUEBLE" ? TOPE_PROP_FREE : f.itemsFree;
  const [entrar, setEntrar] = useState(false), pagar = () => { if (sesion) router.push(`/n/${f.id}/pagar`); else setEntrar(true); };
  const llamarR = useRef<() => void>(() => undefined), escribirR = useRef<(s?: string, suave?: boolean) => void>(() => undefined), llegarR = useRef<() => void>(() => undefined), irR = useRef<(x: string, suave?: boolean) => void>(() => undefined);
  const irCat = () => irR.current("cat"), acc = { llamar: () => llamarR.current(), escribir: (s?: string) => escribirR.current(s), llegar: () => llegarR.current() }, acc4 = { ...acc, irTab: irCat, pedir: (href: string) => router.push(href) };
  const sv = useSvc(svc, es, silla?.miembro ?? null, f.mensajes, tope), mn = useMenu(menu && !menu.vacio ? menu : null, es, { onPay: pagar, sesion }), rv = useRsv(rsv ?? null, es, sesion, rsvInicial?.editar ?? null, rsvInicial ?? {});
  const ov = useOficio(ofi ?? null, es, sesion, tienda && f.cat !== "NEG-TIENDA" && (tienda.L.length || tienda.V.length) ? () => irR.current("shop") : undefined, !!tienda?.V.some((x) => x.size), tope);
  const sa = useSalud(salud ?? null, es, undefined, tope), pr = usePro(prof ?? null, es, tope), fi = useFiesta(fiesta ?? null, es, pro, tope), vi = useViaje(trans ?? null, es, pro, tope);
  const no = useNoche(noche ?? null, es, pro, { ...acc, reservar: (s, p) => router.push(`/n/${f.id}/noche?s=${s}&p=${p}`), ir: (href) => router.push(href) }, tope), ins = useInsc(insc ?? null, es, pro, acc, tope);
  const fv = useFe(fe ?? null, es, pro, acc4, tope), iv = useInm(inm ?? null, es, pro, acc4, tope), dv = useDealer(dl ?? null, es, pro, acc4, tope), me0 = useMerc(merc ?? null, es, sesion, tope), me = me0 && !(puestos && !me0.mp.prods.length && !me0.may) ? me0 : null;
  const rs = useResenas(resenas, f.id, sesion, es), { avisar, aviso } = useAvisoCorto();
  /* ?producto y ?plato: su hoja se abre una vez, ya hidratada la página. */
  const hecho = useRef(false);
  useEffect(() => {
    if (hecho.current) return;
    if (productoInicial && me) { hecho.current = true; if (me.mp.prods.some((p) => p.id === productoInicial)) me.abrir(productoInicial); return; }
    if (!platoInicial || !mn) return;
    const id = setTimeout(() => { if (hecho.current) return; hecho.current = true; mn.abrir(platoInicial, window.innerWidth >= 1024); }, 60);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* DJ y promotor no tienen local: «Por fecha». */
  const porContrato = !!no && no.np.porFecha && no.np.kind !== "salon";
  if (porContrato) f = { ...f, abierto: true, estadoCorto: E2("Por fecha", "By date"), estadoResto: E2("· no hay local", "· no venue"), hoy: { eyebrow: E2("CÓMO TRABAJA", "HOW THEY WORK"), title: "", dot: "", sub: no!.np.kind === "promo" ? E2("Según la noche", "Depends on the night") : E2("Por contrato, con el precio por escrito", "By contract, with the price in writing"), cols: [] } };
  const resto = f.estadoResto.replace(/^·\s*/, "").replace(/^hasta (?=1(?::|\s))/i, "cierra a la ").replace(/^hasta (?=\d)/i, "cierra a las ").replace(/^until (?=\d)/i, "closes at "), estado = `${f.estadoCorto}${resto ? `, ${resto.charAt(0).toLowerCase()}${resto.slice(1)}` : ""}`;

  /* ── El equipo y la cita ── */
  const gente: Persona[] = sv ? sv.cp.gente.map((p) => { const nx = sv.prx(p.id), que = `${mayu(sv.w.uno)}${p.silla ? `, ${sv.w.silla.toLowerCase()} ${p.silla}` : ""}`;
    return { id: p.id, name: p.nombre, short: p.corto, foto: p.foto, owner: p.kind === "owner", silla: p.silla, role: p.kind === "owner" ? E2("Dueño", "Owner") : conCitaTienda ? E2("Equipo", "Team") : que, desde: enFrase(sv.pros.find((x) => x.p.id === p.id)?.meta ?? ""), nada: nx ? "" : sv.pros.find((x) => x.p.id === p.id)?.next ?? "", prox: nx ? `${E2("Próxima hora", "Next opening")}: ${bajito(sv.nxL(nx)).replace(/^\p{L}/u, (c) => c.toLowerCase())}` : "", como: sv.cp.can ? enFrase(aprL(p, es, sv.cp.abierto)) : "" }; })
    : f.equipo.map((p) => ({ id: p.id, name: p.name, short: primerNombre(p.name), role: p.role, prox: "", como: "", foto: p.foto, owner: p.owner, silla: null }));
  const equipo = f.equipoOff || silla ? [] : gente, eligePersona = !!sv && sv.cp.can && (sv.silla || (sv.cp.pol.pick && gente.length > 1)), [bk, setBk] = useState<Bk | null>(null);
  const cita = (o: Partial<Bk> = {}) => { if (sv?.cp.can) setBk({ ...nuevaBk(sv), ...o, step: o.svc ? 2 : 1 }); };
  const primera = useMemo(() => { if (!sv) return null; let m: { i: number; m: number; who: string } | null = null; for (const p of sv.cp.gente) { const x = sv.prx(p.id); if (x && (!m || x.i < m.i || (x.i === m.i && x.m < m.m))) m = { ...x, who: p.corto }; } return m; }, [sv]);

  /* ── Acciones ── */
  const llamar = f.telefono ? () => { contarToque(f.id, "call", "ficha"); location.href = `tel:${f.telefono}`; } : null;
  const escribir = f.mensajes ? (s?: string) => { contarToque(f.id, "message", "ficha"); router.push(`/cuenta/mensajes/${f.id}${s ? `?srv=${encodeURIComponent(s)}` : ""}`); } : null;
  const llegar = !porContrato && f.direccion && f.lat != null && f.lng != null ? () => { contarToque(f.id, "directions", "ficha"); abrirComoLlegar({ lat: f.lat!, lng: f.lng! }); } : null;
  llamarR.current = llamar ?? (() => undefined); escribirR.current = escribir ?? llamar ?? (() => undefined); llegarR.current = llegar ?? (() => undefined);
  const [contacto, setContacto] = useState(false), [guardado, setGuardado] = useState(f.guardado);
  const contactos = [llamar ? { tz: "tel" as const, t: E2("Llamar", "Call"), s: telBonito(f.telefono ?? ""), al: llamar } : null, escribir ? { tz: "msj" as const, t: E2("Escribir", "Message"), s: E2("Un mensaje por To’Latino", "A message on To’Latino"), al: () => escribir() } : null, llegar ? { tz: "giro" as const, t: E2("Cómo llegar", "Directions"), s: f.direccion ?? "", al: llegar } : null].filter((x) => x !== null);
  useEffect(() => { if (me?.aviso) avisar(me.aviso); }, [me?.aviso]); // eslint-disable-line react-hooks/exhaustive-deps
  const compartir = async () => { contarToque(f.id, "share", "ficha"); if ((await compartirNativo({ titulo: f.nombre, url: location.href })) === "copiado") avisar(E2("Enlace copiado", "Link copied")); };
  const dicho = (on: boolean) => avisar(on ? E2("Guardado en tus negocios", "Saved to your places") : E2("Quitado de guardados", "Removed from saved"));
  const guardar = async (el: Element) => {
    const antes = guardado; setGuardado(!antes); salta(el.querySelector("svg"));
    const r = await conRed(() => guardarNegocio(f.id));
    if (r.ok) { setGuardado(!!r.on); dicho(!!r.on); return; }
    setGuardado(antes);
    if ("entrar" in r && r.entrar) { dejarGuardar("negocio", f.id); router.push(`/entrar?volver=${encodeURIComponent(location.pathname)}`); } else avisar(esFallo(r) ? E2(r.msg.es, r.msg.en) : E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again."));
  };
  useGuardarAlVolver("negocio", f.id, async (id) => { const r = await guardarNegocio(id, true).catch(() => null); if (r?.ok) { setGuardado(!!r.on); if (r.on) dicho(true); } });
  const verFotos = (i?: number) => router.push(`/n/${f.id}/fotos${i ? `?at=${i}` : ""}`);

  /* ── Lo que vende ── */
  const datos = (r: Dato[] | null | undefined): Dato[] => (r ?? []).filter((x, i, a) => x.v && x.v !== "—" && a.findIndex((y) => y.k === x.k) === i).map((x) => ({ k: enFrase(x.k), v: recoger(x.v, es).replace(/ · /g, ", ") })).map((x) => ({ ...x, v: hora(x.v) }));
  const deSecs = (secs: Sec[], total?: number) => ({ top: secs.slice(0, 3).map((g) => g.items[0]).filter((x) => !!x).map((x) => x!), n: total ?? secs.reduce((a, g) => a + g.items.length, 0) });
  const deRiel = (r: Dato[] | null | undefined) => { const d = datos(r); return d.length ? { t: /^[$\d~]/.test(d[0]!.v) || d[0]!.v.length <= 16 ? par(d[0]!) : d[0]!.v, c: d.slice(1, 4) } : null; }, deTd = (r: Dato[] | null | undefined, t: string) => { const d = datos(r); return d.length ? { t: enFrase(t), c: d.slice(0, 3) } : null; };
  const lado = (t: string, d: Dato[], cta: string, al: () => void, nota = "") => <Lado t={t} estado={estado} abierto={f.abierto} datos={d.slice(0, 4)} nota={nota} cta={cta} al={al} />;
  const [pide, setPide] = useState<string | null>(!me && productoInicial ? productoInicial : null), rentaAparte = !!tienda && tienda.L.length > 0 && tienda.V.length + (tienda.local?.arts.length ?? 0) > 0;
  const pestTienda = tienda ? <PestTienda L={tienda.L} V={tienda.V} mia={tienda.mia} local={tienda.local} auto={f.cat === "NEG-AUTO"} tienda={f.cat === "NEG-TIENDA"} horas={tienda.horas} plan={tienda.plan ?? null} negocio={f.id} nombre={f.nombre} es={es} c pop={tienda.pop ?? []} guardados={tienda.g} sesion={sesion} secciones={secciones} pide={pide} alAbrir={() => setPide(null)} sinRenta={rentaAparte} /> : null;
  const vende: Vende | null = useMemo(() => {
    type V = { secs: Sec[]; tabL?: string; total?: number; abrir: (id: string, k: string) => void; desde?: number | string | null; cta?: { l: string; go?: () => void } };
    const X = (v: V, tab: Vende["tab"], capas: ReactNode, hoy: Vende["hoy"], d: Dato[], cta0 = E2("Hacer cita", "Book"), e: { que?: QueHace; texto?: string; resumen?: ReactNode; arriba?: ReactNode; s?: string } = {}): Vende => {
      const q = e.que === "ir" ? { l: E2("Cómo llegar", "Directions"), go: acc.llegar } : e.que === "llamar" ? { l: E2("Llamar", "Call"), go: acc.llamar } : e.que === "ver" ? { l: E2("Ver servicios", "See services"), go: irCat } : v.cta;
      const d1 = d[0] && typeof v.desde === "string" && v.desde.replace(/\W/g, "") === `${d[0].k}${d[0].v}`.replace(/\W/g, "") ? d[1] : d[0], cta = q?.l ?? cta0, al = q?.go ?? irCat, nota = (e.texto ?? "").replace("Booking es una solicitud", "La cita es una solicitud"), t = typeof v.desde === "string" ? v.desde : v.desde ? `${E2("Desde", "From")} ${usd(v.desde)}` : L(cfg.title), s = d1 ? par(d1) : e.s || estado;
      return { ...deSecs(v.secs, v.total), tabL: v.tabL, tab, capas, hoy, pick: (id, k) => v.abrir(id, k as string) /* sin k, undefined: "" rompía stop(e) de los ganchos */, barra: e.que === null ? null : { t, s, cta, al }, despues: e.resumen, arriba: e.arriba, lado: e.que === null ? <Lado t={t} estado={estado} abierto={f.abierto} datos={d.slice(0, 4)} nota={nota} /> : lado(t, d, cta, al, nota) };
    };
    const extra = (d: Extra, hoy: Dato[], m: { arriba?: { t: string; d: string }; pie?: string } = {}) => <ExtraServ d={d} hoy={hoy.slice(0, 4)} es={es} como={E2("Cómo funciona", "How it works")} {...m} />;
    const c2 = L(cfg.cta).replace(/^Booking$/, E2("Hacer cita", "Book"));
    if (ov) return X(ov as unknown as V, (d) => <OfTabL v={ov} desk={d} />, <><OfHojaL v={ov} /><HojaVehiculoL v={ov} /><HojaCasaL v={ov} /></>, deRiel(ov.riel), datos(ov.riel), c2, { texto: ov.nota, que: ov.reserva ? undefined : llamar ? "llamar" : null });
    if (sa) return X(sa as unknown as V, (d) => <SaTabL v={sa} desk={d} />, <><SaHojaL v={sa} />{sa.segHoja ? <SaSeguroL v={sa} /> : null}</>, deRiel(sa.riel), datos(sa.riel), c2, { que: saQue(sa) === "cita" ? undefined : saQue(sa), texto: saTexto(sa), arriba: <AhoraSalud v={sa} />, resumen: extra(saDatos(sa), datos(sa.riel), { pie: saDatos(sa).ley }) });
    if (pr) return X(pr as unknown as V, (d) => <PrTabL v={pr} desk={d} />, <PrHojaL v={pr} />, deRiel(pr.riel), datos(pr.riel), c2, { que: prQue(pr) === "cita" ? undefined : prQue(pr), texto: prTexto(pr), resumen: extra(f.ley ? { ...prDatos(pr), facts: prDatos(pr).facts.filter((x) => x[0] !== "law" && x[0] !== "ban") } : prDatos(pr), datos(pr.riel)) });
    if (fi) return X(fi as unknown as V, (d) => <FiTabL v={fi} desk={d} />, <><FiHojaL v={fi} /><FiFechaL v={fi} /></>, fi.pro ? deRiel(fi.riel) : null, fi.pro ? datos(fi.riel) : [], c2, { que: fiQue(fi) === "cita" ? undefined : fiQue(fi), texto: fiTexto(fi), arriba: <TuFecha v={fi} />, s: fi.fp.zone && !fi.fp.soloTienda ? E2(`Va hasta ${fi.fp.zone} millas`, `Travels ${fi.fp.zone} miles`) : "", resumen: fi.pro ? extra(fiDatos(fi), datos(fi.riel)) : <p className="lc-gris lcn-leg">{fiNota(fi)}</p> });
    if (vi) return X(vi as unknown as V, (d) => <ViTabL v={vi} desk={d} />, <ViHojaL v={vi} />, vi.pro ? deRiel(vi.riel) : null, vi.pro ? datos(vi.riel) : [], c2, { que: viQue(vi) === "cita" ? undefined : viQue(vi), texto: viTexto(vi), s: vi.tp.zone ? E2(`Va hasta ${vi.tp.zone} millas`, `Travels ${vi.tp.zone} miles`) : "", resumen: vi.pro ? extra(viDatos(vi), datos(vi.riel), { arriba: { t: E2("¿Cuánto es en total?", "How much in total?"), d: viTotal(vi) } }) : <>{extra({ facts: viDatos(vi).facts.filter((x) => x[0] === "shield"), pasos: [] }, [])}<p className="lc-gris lcn-leg">{viNota(vi)}</p></> });
    if (no) return X(no as unknown as V, (d) => <NoTabL v={no} desk={d} />, <NoHojaL v={no} />, deTd(no.td, no.linea || f.subsLinea), datos(no.td), c2, { resumen: no.pro && !no.np.porFecha && noInvita(no, false) ? <p className="lc-gris lcn-leg">{noInvita(no, false).trim()}</p> : null });
    if (ins) return X(ins as unknown as V, (d) => <InTabL v={ins} desk={d} />, <InHojaL v={ins} />, deTd(ins.td, ins.linea || f.subsLinea), datos(ins.td), c2);
    if (fv) return X(fv as unknown as V, (d) => <FeTabL v={fv} desk={d} />, <><FeHojaL v={fv} /><FeContactoL v={fv} /></>, deTd(fv.td, f.hoy.sub || fv.linea), datos(fv.td), c2);
    if (iv) { const hay = iv.ip.props.length > 0; return { ...X(iv as unknown as V, () => (hay ? <Casas v={iv} /> : <ServiciosCasas v={iv} />), <HojaCasas v={iv} sesion={sesion} />, deTd(iv.td, f.hoy.sub || iv.linea), datos(iv.td), E2("Ver propiedades", "See properties")), tabL: hay ? E2("Propiedades", "Properties") : iv.tabL, top: [], n: hay ? iv.ip.props.length : iv.ip.servicios.length, serv: hay && iv.ip.servicios.length ? () => <ServiciosCasas v={iv} /> : undefined, resumen: <ResumenCasas v={iv} tope={tope} verProps={irCat} verServ={() => irR.current(hay ? "srv" : "cat")} /> }; }
    if (dv) { const hay = dv.ap.carros.length > 0; const b = X(dv as unknown as V, () => (hay ? <Carros v={dv} /> : <ServiciosAutos v={dv} />), <HojaAutos v={dv} />, deTd(dv.td, f.hoy.sub || dv.linea), datos(dv.td), E2("Ver carros", "See cars")); if (hay && b.barra) b.barra.s = dv.sub ? enFrase(dv.sub).replace(/ · /g, ", ").replace(/\bitin\b/i, "ITIN") : dv.ap.carros.length === 1 ? E2("1 carro", "1 car") : E2(`${dv.ap.carros.length} carros`, `${dv.ap.carros.length} cars`); return { ...b, tabL: hay ? (dv.ap.kind === "mayor" ? E2("Subasta", "Auction") : E2("Carros", "Cars")) : dv.tabL, top: [], n: hay ? dv.ap.carros.length : dv.ap.servicios.length, serv: hay && dv.ap.servicios.length ? () => <ServiciosAutos v={dv} /> : undefined, resumen: <ResumenAutos v={dv} tope={tope} verCarros={irCat} verServ={() => irR.current(hay ? "srv" : "cat")} /> }; }
    if (me) { const pops = (me.pop.length ? me.pop : me.top).slice(0, 8); return { tab: () => <Pasillos v={me} />, capas: <HojaMercado v={me} />, top: [], n: me.secs.reduce((a, g) => a + g.items.length, 0) + (me.may?.cat.productos.length ?? 0), pick: (id) => me.abrir(id), hoy: ((h) => (h && /^No$/i.test(h.t.replace(/^.*: /, "")) ? { ...h, t: E2("Compras en el local", "Shop in store") } : h))(deRiel(me.riel)),
      resumen: <>{pops.length ? <Bloque t={me.pop.length ? E2("Lo más pedido", "Most popular") : E2("Productos", "Products")} ver={E2("Ver todo", "See all")} alVer={irCat}><div className="lct-rie">{pops.map((p) => <Producto key={p.id} v={me} p={p} />)}</div></Bloque> : null}<ResumenMercado v={me} /></>, barra: barraMercado(me, irCat), lado: <LadoMercado v={me} ver={irCat} estado={estado} abierto={f.abierto} /> }; }
    if (puestos) { const b = barraPuestos(puestos, es, irCat), pr = puestos.proximo; return { tabL: E2("Puestos", "Stalls"), tab: () => <PestPuestos m={puestos} es={es} sesion={sesion} />, capas: null, top: [], n: puestos.puestos.length, pick: irCat, hoy: null, resumen: null, barra: b, lado: <Lado t={b.t} estado={pr ? b.s : undefined} abierto={puestos.abierto} nota={E2("Apartas aquí y pagas en el puesto. La app no cobra nada.", "Reserve here and pay at the stall. The app charges nothing.")} cta={b.cta} al={b.al} /> }; }
    if (mn) {
      const cupo = pro || (mn.est.freeLeft ?? 0) > 0, pide = (mn.m.pide || mn.est.encargos.on) && cupo, eta = enFrase(recoger(mn.etaCaps, es));
      return { tab: (d) => <PestMenu mn={mn} desk={d} />, capas: <><PlCapas mn={mn} nombre={f.nombre} />{entrar ? <HojaEntrar es={es} destino={`/n/${f.id}/pagar`} onClose={() => setEntrar(false)} /> : null}</>, top: [], n: 1, pick: irCat, hoy: null, resumen: <LoMasPedido mn={mn} ver={irCat} />, lado: <PlPedido mn={mn} />,
        barra: mn.has ? null : pide ? { t: `${E2("Desde", "From")} ${usd(mn.m.desde)}`, s: eta, cta: mn.canOrd || mn.est.encargos.on ? E2("Ordenar", "Order") : E2("Ver el menú", "See the menu"), al: irCat } : { t: `${E2("Desde", "From")} ${usd(mn.m.desde)}`, s: llamar ? E2("Pide llamando", "Call to order") : E2("Pagas en el local", "You pay in store"), cta: llamar ? E2("Llamar", "Call") : E2("Ver el menú", "See the menu"), al: llamar ? acc.llamar : irCat } };
    }
    if (tienda && f.cat === "NEG-TIENDA" && (tienda.L.length || tienda.V.length || tienda.local?.arts.length)) {
      const d = desdeTienda(tienda), t = d ? `${E2("Desde", "From")} ${usd(d)}` : E2("Productos", "Products"), llama = tienda.local?.cta === "llamar" && !!f.telefono, cta = llama ? E2("Llamar", "Call") : E2("Ver productos", "See products"), al = llama ? acc.llamar : irCat, hayV = tienda.V.length + (tienda.local?.arts.length ?? 0) > 0, plan = tienda.plan ?? null, V = tienda.V.filter((x) => x.k !== "plan" || !!plan), aparta = V.some((x) => !x.sinTasa && x.quedan > 0);
      const dd: Dato[] = [...(aparta ? [{ k: E2("Te lo guardan", "Kept for"), v: E2(`${tienda.horas} horas`, `${tienda.horas} hours`) }] : []), { k: E2("Pago", "Payment"), v: aparta && tienda.mia.pagoLinea ? E2("Al recoger o con tarjeta", "At pickup or by card") : E2("En la tienda", "In store") }, ...(tienda.local?.cambios ? [{ k: E2("Cambios", "Exchanges"), v: E2(`${tienda.local.cambios} días`, `${tienda.local.cambios} days`) }] : [])];
      const orden = [...(tienda.pop ?? []).map((id) => V.find((x) => x.id === id)).filter((x) => !!x), ...V.filter((x) => !(tienda.pop ?? []).includes(x.id) && x.quedan > 0)].slice(0, 8).map((x) => x!), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
      return { tab: () => (hayV ? pestTienda : <Rentar L={tienda.L} negocio={f.id} es={es} ir={(h) => router.push(h)} />), capas: null, top: [], n: V.length + (tienda.local?.arts.length ?? 0) || tienda.L.length, pick: irCat, hoy: { t: aparta ? E2("Aparta y recoge en la tienda", "Hold it and pick it up") : E2("Compras en la tienda", "Shop in store"), c: dd }, barra: { t, s: llama ? telBonito(f.telefono ?? "") : aparta ? E2(`Te lo guardan ${tienda.horas} horas`, `Kept for ${tienda.horas} hours`) : estado, cta, al }, lado: <Lado t={t} estado={estado} abierto={f.abierto} datos={dd} cta={cta} al={al} otra={llama ? { t: E2("Ver productos", "See products"), al: irCat } : undefined} />,
        resumen: orden.length ? <Bloque t={tienda.pop?.length ? E2("Lo más pedido", "Most popular") : E2("Productos", "Products")} ver={E2("Ver todo", "See all")} alVer={irCat}><div className="lct-rie">{orden.map((x) => { const m = marcaDe(x, es); return <Vitrina key={x.id} id={x.id} es={es} foto={x.foto} nombre={nm(x.n)} precio={usd(x.precio)} antes={x.was != null ? usd(x.was) : null} abajo={abajoDe(x, es, plan)} marca={m.t} avisa={m.av} abrir={() => { setPide(x.id); irCat(); }} />; })}</div></Bloque> : null };
    }
    if (fogon) return { tab: () => null, capas: null, top: [], n: 1, pick: irCat, hoy: null, barra: null, lado: null };
    return null;
  }, [ov, sa, pr, fi, vi, no, ins, fv, iv, dv, me, mn, tienda, puestos, pide, entrar, es, !!fogon]); // eslint-disable-line react-hooks/exhaustive-deps


  /* ── La barra de opciones: solo lo que tiene algo ── */
  const sinLocal = !f.direccion && !f.zona, dep = sv ? Math.max(0, ...sv.cp.gente.map((p) => p.dep)) : 0, nCat = sv ? sv.total : vende?.n ?? 0, hayShop = !!tienda && f.cat !== "NEG-TIENDA" && tienda.V.length + (tienda.L.length && !rentaAparte ? tienda.L.length : 0) > 0;
  const tabs = [
    { id: "res", t: E2("Resumen", "Overview"), tz: "casa" as TrazoLc }, ...(novedades?.posts.length ? [{ id: "nov", t: E2("Novedades", "Updates"), tz: "nov" as TrazoLc }] : []),
    ...(nCat ? [{ id: "cat", t: enFrase((sv ? null : vende?.tabL) ?? L(cfg.tab)), tz: conCitaTienda ? "cal" as TrazoLc : ICO[f.cat] ?? "lista" }] : []), ...(vende?.serv ? [{ id: "srv", t: E2("Servicios", "Services"), tz: "lista" as TrazoLc }] : []), ...(rentaAparte ? [{ id: "ren", t: E2("Rentar", "Rent"), tz: "hora" as TrazoLc }] : []), ...(conCitaTienda && vende ? [{ id: "shop", t: E2("Productos", "Products"), tz: "bolsa" as TrazoLc }] : []),
    ...(equipo.length ? [{ id: "staff", t: enFrase(L(cfg.staffTab)), tz: "gente" as TrazoLc }] : []), ...(rs ? [{ id: "rev", t: E2("Reseñas", "Reviews"), tz: "estr" as TrazoLc }] : []),
    ...(hayShop ? [{ id: "shop", t: tienda!.V.length ? E2("Tienda", "Shop") : E2("Rentar", "Rent"), tz: "bolsa" as TrazoLc }] : []), ...(rv ? [{ id: "rsv", t: E2("Reservar", "Reserve"), tz: "cal" as TrazoLc }] : []),
    ...(eventos.length ? [{ id: "evt", t: E2("Eventos", "Events"), tz: "bol" as TrazoLc }] : []), ...(jobs.length ? [{ id: "jobs", t: "Jobs", tz: "mal" as TrazoLc }] : []), ...(sinLocal || porContrato ? [] : [{ id: "hor", t: f.direccion ? E2("Horario", "Hours") : E2("Dónde va", "Where they go"), tz: "hora" as TrazoLc }]),
    ...(f.faqs.length || dep ? [{ id: "faq", t: E2("Antes de ir", "Before you go"), tz: "ayu" as TrazoLc }] : []), ...(f.relacionados.length ? [{ id: "rel", t: E2("Relacionados", "Related"), tz: "tienda" as TrazoLc }] : [])];
  const ini = ({ svc: "cat", menu: "cat", reviews: "rev", ...(f.cat === "NEG-TIENDA" && !conCitaTienda ? { shop: "cat" } : {}) } as Record<string, string>)[tabInicial ?? ""] ?? tabInicial ?? "res", hay = (x: string) => tabs.some((t) => t.id === x);
  const [tab, setTab] = useState(hay(ini) ? ini : "res"), [peg, setPeg] = useState(false), desk = useAncho() >= 1024, raiz = useRef<HTMLDivElement>(null), marca = useRef<HTMLDivElement>(null), barraR = useRef<HTMLDivElement>(null), cab = useRef(0);
  const alto = () => (window.innerWidth >= 1024 ? cab.current : 0) + 52, ids = tabs.map((t) => t.id).join();
  const ir = (x: string, suave = true) => {
    if (!hay(x)) return;
    const top = (marca.current?.getBoundingClientRect().top ?? 0) + window.scrollY - alto();
    if (window.innerWidth >= 1024) { const e = document.getElementById(`sec-${x}`), menos = matchMedia("(prefers-reduced-motion: reduce)").matches; setTab(x); if (e) window.scrollTo({ top: x === "res" ? 0 : e.getBoundingClientRect().top + window.scrollY - alto() - 48, behavior: suave && !menos ? "smooth" : "auto" }); return; }
    setTab(x); if (window.scrollY > top || x !== "res") requestAnimationFrame(() => window.scrollTo({ top: top + 1 }));
  };
  irR.current = ir;
  const mirar = useCallback(() => {
    setPeg((marca.current?.getBoundingClientRect().top ?? 999) <= alto() + 1);
    if (window.innerWidth < 1024) return;
    let a = "res"; const L0 = ids.split(","); for (const x of L0) { const e = document.getElementById(`sec-${x}`); if (e && e.getBoundingClientRect().top < alto() + 130) a = x; }
    if (window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 8 && window.scrollY > 200) a = L0.at(-1)!;
    setTab(a);
  }, [ids]);
  useEffect(() => {
    const mide = () => { cab.current = document.querySelector<HTMLElement>("[data-encabezado-app]")?.offsetHeight ?? 0; raiz.current?.style.setProperty("--cab", `${window.innerWidth >= 1024 ? cab.current : 0}px`); mirar(); };
    mide();
    /* Con un enlace directo a una parte (?tab=): lo de arriba puede acabar de cargar después del salto; se vuelve a ella hasta que la persona toque algo (o 4 s). */
    let ro: ResizeObserver | null = null; const para = () => { ro?.disconnect(); ro = null; }, TOCA = ["wheel", "touchstart", "pointerdown", "keydown"] as const, t = window.setTimeout(para, 4000);
    if (hay(ini) && ini !== "res") { requestAnimationFrame(() => irR.current(ini, false)); if (raiz.current && window.innerWidth >= 1024) { ro = new ResizeObserver(() => irR.current(ini, false)); ro.observe(raiz.current); } }
    TOCA.forEach((e) => window.addEventListener(e, para, { passive: true }));
    window.addEventListener("scroll", mirar, { passive: true }); window.addEventListener("resize", mide);
    return () => { para(); window.clearTimeout(t); TOCA.forEach((e) => window.removeEventListener(e, para)); window.removeEventListener("scroll", mirar); window.removeEventListener("resize", mide); };
  }, [mirar]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const b = barraR.current, e = b?.querySelector<HTMLElement>("[aria-selected=true]"); if (b && e) b.scrollTo({ left: e.offsetLeft - b.clientWidth / 2 + e.offsetWidth / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [tab]);
  const flecha = (e: React.KeyboardEvent) => { const k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!k) return; e.preventDefault(); const j = (tabs.findIndex((t) => t.id === tab) + k + tabs.length) % tabs.length; ir(tabs[j]!.id); barraR.current?.querySelectorAll<HTMLElement>("[role=tab]")[j]?.focus({ preventScroll: true }); };

  /* ── «Hoy»: lo que importa hoy, sin repetir si está abierto ── */
  const hoyC = ((): { t: string; c: Dato[] } | null => {
    if (porContrato || f.hoy.noVende) return { t: f.hoy.sub, c: datos(f.hoy.cols) };
    if (sv) {
      const cp = sv.cp, resp = Math.min(...cp.gente.map((p) => p.resp).concat(cp.pol.resp)), deps = [...new Set(cp.gente.map((p) => p.dep))], h = resp >= 60 ? `${Math.round(resp / 60)} h` : `${resp} min`;
      const t = !cp.can ? (cp.off === "apagado" ? E2("Sin cita: llegas y esperas turno", "Walk-in: come in and wait your turn") : sv.escribir ? E2("Va a domicilio: escríbele", "Goes to your place: message them") : E2("Pide tu hora por teléfono", "Call for your time")) : cp.gente.length > 0 && cp.gente.every((p) => p.auto) ? E2("Confirman al instante", "Instant confirmation") : !cp.abierto ? E2("Contestan al abrir", "They reply once open") : E2(`Responden en unos ${h}`, `Reply in about ${h}`);
      return { t, c: [...(cp.can ? [{ k: E2("Depósito", "Deposit"), v: deps.length === 1 ? (deps[0] ? dinero(deps[0]) : E2("No pide", "None")) : `${E2("Hasta", "Up to")} ${dinero(Math.max(...deps))}` }] : []), ...(primera ? [{ k: E2("Próxima hora", "Next opening"), v: hora(sv.nxL(primera)) }] : []), { k: E2("Pago", "Payment"), v: cp.dom === "solo" || cp.off === "radio" ? E2("A domicilio", "At your place") : E2("En el local", "In store") }].slice(0, 3) };
    }
    const c = vende?.hoy?.c ?? datos(f.hoy.cols), modos = (f.hoy.modos ?? "").replace(/\.\s*$/, ""), pago = c.some((x) => /^(pago|payment)$/i.test(x.k)), t = vende?.hoy?.t || (mn && !mn.est.canOrd && !mn.est.encargos.on ? mn.est.closedT : "") || (pago && modos ? modos : f.hoy.sub.replace(/\.\s*$/, "")) || L(cfg.title);
    return !vende && !c.length ? null : { t: recoger(t.length > 70 ? t.split(/\.\s/)[0]! : t, es), c };
  })();

  /* ── La barra de abajo y la tarjeta de la derecha ── */
  const barra: BarraD | null = sv ? (sv.cp.can ? { t: sv.desde ? `${E2("Desde", "From")} ${dinero(sv.desde)}` : L(cfg.title), s: dep ? /^(ninguno|none|no\b.*)$/i.test(datos(sv.riel)[2]?.v ?? "") ? E2("Sin depósito", "No deposit") : `${E2("Depósito", "Deposit")} ${bajito((datos(sv.riel)[2]?.v ?? dinero(dep)).toUpperCase())}` : primera ? `${E2("Próxima", "Next")}: ${hora(sv.nxL(primera))}` : estado, cta: E2("Hacer cita", "Book"), al: () => cita() } : sv.escribir ? { t: hoyC?.t ?? "", cta: E2("Escríbele", "Message"), al: sv.escribir } : llamar ? { t: hoyC?.t ?? "", s: telBonito(f.telefono ?? ""), cta: E2("Llamar", "Call"), al: llamar } : null)
    : vende && (nCat || vende.barraPropia) ? vende.barra : llamar ? { t: hoyC && hoyC.t.length > 26 && hoyC.c[0] ? par(hoyC.c[0]) : hoyC?.t ?? f.estadoCorto, s: telBonito(f.telefono ?? ""), cta: E2("Llamar", "Call"), al: llamar } : null;
  const columna = sv ? <Lado t={sv.desde ? `${E2("Desde", "From")} ${dinero(sv.desde)}` : L(cfg.title)} estado={estado} abierto={f.abierto} datos={datos(sv.riel)} nota={sv.nota.replace("Booking es una solicitud", "La cita es una solicitud")} cta={barra?.cta} al={barra?.al} />
    : rv && (tab === "rsv" || rv.sel != null || !vende?.lado) ? <MesaLado v={rv} /> : (nCat ? vende?.lado : null) ?? (llamar ? <Lado t={hoyC?.t ?? f.nombre} estado={estado} abierto={f.abierto} cta={E2("Llamar", "Call")} al={llamar} /> : null);

  /* ── Resumen ── */
  const popular: Item[] = sv ? sv.top.slice(0, pro ? 3 : tope) : vende?.top ?? [], escoger = sv && !sv.cp.can ? "" : E2("Escoger", "Choose"), q = f.quien, nR = resenas?.n ?? 0, avg = resenas?.avg ?? null, conNota = nR >= 5 && avg != null;
  const verEq = equipo.length ? () => ir("staff") : null, sub = f.subsLinea.split(" · ")[0] ?? "";
  const filaT = fila ? (() => { const m = fila.mia, s = m ? (m.st === "waiting" ? (m.delante ? esperaTxt(es, m.delante, m.espera) : E2("Eres el siguiente grupo", "Your group is next")) : m.st === "called" ? E2("Tu mesa está lista: di si vas", "Your table is ready: say if you are coming") : E2("Te esperan en la entrada", "They expect you at the door")) : fila.recibe ? esperaTxt(es, fila.grupos, fila.espera) : fila.porque === "pausa" ? E2("En pausa por ahora", "Paused for now") : E2("Abre cuando abra el restaurante", "Opens when the restaurant opens");
    return <div className="lcn-fila" data-screen-label="Ficha · fila de hoy"><span className="lcn-cir"><Ic n="gente" /></span><span><b>{m ? E2("Estás en la fila", "You are on the list") : E2("Fila de hoy", "Today’s list")}</b><small>{s.replace(/ · /g, ", ")}</small></span><button type="button" className={m || !fila.recibe ? "lc-b2" : "lc-b1"} onClick={() => router.push(`/n/${f.id}/fila`)}>{m || !fila.recibe ? E2("Ver", "See") : E2("Anotarme", "Join")}</button></div>; })() : null;
  const resumen = <div data-screen-label="Ficha · resumen">
    {sv?.mia ? <button type="button" className="lcn-mia" data-screen-label="Ficha · tu cita" onClick={sv.mia.onClick}><Ic n="cal" /><span><b>{sv.mia.t.replace(/ · /g, ", ")}</b><small>{enFrase(sv.mia.tag)}. {sv.mia.s}</small></span><Ic n="sig" s={20} /></button> : null}
    {puestos && !me ? <ResumenPuestos m={puestos} es={es} /> : hoyC ? <div className="lcn-hoy" data-screen-label="Resumen · hoy"><small>{diaDeHoy(f.hoy.eyebrow, es || porContrato)}</small><h2>{hoyC.t}</h2>{hoyC.c.length ? <dl>{hoyC.c.map((x) => <div key={x.k}><dt>{x.k}</dt><dd>{x.v}</dd></div>)}</dl> : null}</div> : null}
    {vende?.arriba ? <div className="lcn-arr">{vende.arriba}</div> : null}
    {f.historia?.avisos.length ? <Historias h={f.historia} es={es} novedades={hay("nov") ? () => ir("nov") : null} /> : null}
    {camion ? <div style={{ marginTop: 18 }}>{camion}</div> : null}
    {f.oferta ? <button type="button" className="lcn-ofer" onClick={() => ir(hay("nov") ? "nov" : hay("cat") ? "cat" : "res")}><Ic n="rayo" s={20} /><b>{f.oferta}</b><Ic n="sig" s={20} /></button> : null}
    {filaT}
    <div className="lcn-sob">
      {(q?.quote || f.sobre) ? <p>{f.sobre || q?.quote}</p> : null}{q?.quote && f.sobre && q.quote !== f.sobre ? <p className="lc-gris" style={{ marginTop: 8 }}>«{q.quote}»</p> : null}
      {q?.name ? <button type="button" className="lcn-quien" disabled={!verEq} onClick={verEq ?? undefined}><Cara foto={q.photo} nombre={q.name} /><span><b>{q.name}</b><small>{[q.role, bajito(q.nick), q.teamLabel].filter(Boolean).join(", ")}</small></span>{verEq ? <Ic n="sig" s={20} /> : null}</button> : null}
      <ul className="lcn-hech">{f.verificado ? <li><Verificado l="" />{E2("Verificado por To’Latino", "Verified by To’Latino")}</li> : null}{(q?.trust ?? []).filter((x) => x.icon === "phone").map((x) => <li key={x.label}><Ic n="tel" s={18} />{x.label}</li>)}{f.desde ? <li><Ic n="tienda" s={18} />{E2("En", "In")} {f.desde.replace(/^(EN|IN) /, "").replace(/\p{Lu}{2,}/gu, (w) => (["DESDE", "SINCE"].includes(w) ? w.toLowerCase() : w.charAt(0) + w.slice(1).toLowerCase()))}</li> : null}</ul>
    </div>
    {f.ley ? <button type="button" className="lcn-datos" data-screen-label="Resumen · puede hacerlo por ley" disabled={!f.ley.enlace} onClick={() => router.push(`/n/${f.id}/licencia`)}><span className="lcn-cir"><Ic n={f.ley.enlace && !f.ley.rev ? "escu" : "ale"} /></span><span><b>{f.ley.titulo}</b>{f.ley.texto ? <small>{f.ley.texto}</small> : null}{f.ley.cant ? <small>{E2("No puede", "Cannot")}: {f.ley.cant}</small> : null}</span>{f.ley.enlace ? <Ic n="sig" s={20} /> : null}</button> : null}
    {f.conf ? <Confianza conf={f.conf} es={es} /> : null}
    {!pro && fogon ? <div style={{ marginTop: 20 }}>{fogon}</div> : null}
    {puestos && me ? <><ResumenPuestos m={puestos} es={es} /><BloquePuestos m={puestos} es={es} sesion={sesion} /></> : null}
    {vende?.resumen}
    {popular.length ? <Bloque t={E2("Lo más pedido", "Most popular")} ver={nCat > popular.length ? E2(`Ver los ${nCat}`, `See all ${nCat}`) : undefined} alVer={irCat}>{popular.map((x) => <FilaServicio key={x.id} nombre={x.name} meta={enFrase(recoger(x.meta ?? "", es))} precio={x.price} escoger={escoger} al={escoger ? () => (sv ? cita({ svc: x.id }) : vende?.pick(x.id, x.k)) : undefined} />)}</Bloque> : null}
    {vende?.despues}
    {rv ? <Bloque t={E2("Reservar mesa", "Reserve a table")} ver={E2("Más horarios", "More times")} alVer={() => ir("rsv")}>{rv.mine ? <MesaMia v={rv} /> : <><p className="lc-gris">{E2("¿Cuántos son?", "How many?")}</p><div className="lcn-chips">{[1, 2, 3, 4, 5, 6, 7].map((n) => <button key={n} type="button" className="lcn-chip" style={{ flex: "1 0 44px", justifyContent: "center", padding: 0, borderRadius: 14 }} aria-label={E2(`${n} ${n === 1 ? "persona" : "personas"}`, `${n} ${n === 1 ? "person" : "people"}`)} aria-pressed={rv.qp === n} onClick={() => { if (n === 7) ir("rsv"); else rv.setQp(n); }}>{n === 7 ? "7+" : n}</button>)}</div>{rv.qp ? <HorasRapidas v={rv} ir={() => ir("rsv")} /> : null}</>}</Bloque> : null}
    {equipo.length ? <Bloque t={enFrase(L(cfg.staffTab))} ver={E2("Ver todos", "See all")} alVer={() => ir("staff")} data-pieza="riel-equipo"><div className="lc-riel lcn-eqr">{equipo.map((p) => <button key={p.id} type="button" onClick={() => (eligePersona ? cita({ who: p.id }) : ir("staff"))}><Cara foto={p.foto} nombre={p.name} /><b>{p.short}</b><small>{p.role}</small></button>)}</div></Bloque> : null}
    {rs ? <Bloque t={E2("Reseñas", "Reviews")} ver={nR ? (nR === 1 ? E2("Ver la reseña", "See the review") : E2(`Ver las ${nR}`, `See all ${nR}`)) : undefined} alVer={() => ir("rev")} data-screen-label="Resumen · reseñas">{conNota ? <Notas nota={avg!} n={nR} l={E2(`${nR} reseñas`, `${nR} reviews`)} datos={aspectos(rs).slice(0, 3).map((x) => ({ k: enFrase(x.k), v: x.v }))} /> : nR ? <p className="lc-gris">{E2("Con menos de 5 reseñas no mostramos promedio.", "With fewer than 5 reviews we show no average.")}</p> : <><p className="lc-gris">{E2("Todavía no hay reseñas.", "No reviews yet.")}</p>{rs.r.propio ? null : <button type="button" className="lc-b2" style={{ marginTop: 12 }} onClick={rs.escribir}>{rs.r.tengo ? E2("Ver tu reseña", "See your review") : E2("Escribir una reseña", "Write a review")}</button>}</>}<ResenasDeResumen v={rs} /></Bloque> : null}
    {!f.mensajes ? <button type="button" className="lcn-tuyo" data-es-tuyo={f.id} onClick={() => router.push(`/recuperar/${f.id}`)}><span className="lcn-cir"><Ic n="tienda" /></span><span><b>{E2("¿Es tu negocio?", "Is this your business?")}</b><small>{E2("Reclámalo gratis y manéjalo desde tu panel.", "Claim it for free and run it from your dashboard.")}</small></span><Ic n="sig" s={20} /></button> : null}
    <Reportar kind="business" id={f.id} es={es} conSesion={sesion} volver={`/n/${f.id}`} />
  </div>;

  const cuerpo = (x: string): ReactNode => {
    switch (x) {
      case "res": return resumen;
      case "nov": return novedades ? <PestNovedades v={novedades} logo={f.logo ?? null} sesion={sesion} es={es} onHoras={() => ir("hor")} onItem={(id) => { ir("cat"); if (id && me) setTimeout(() => me.abrir(id), 60); }} /> : null;
      case "cat": return sv ? <Servicios secs={sv.secs} es={es} escoger={escoger} al={(id) => cita({ svc: id })} notas={sv.notes.filter(([ic]) => !(ic === "users" && sv.fijo)).map(([, t]) => t)} /> : vende ? <>{pro && fogon ? <div style={{ marginBottom: 24 }}>{fogon}</div> : null}{vende.tab(desk)}</> : null;
      case "shop": return conCitaTienda && vende ? vende.tab(desk) : tienda ? (tienda.V.length ? pestTienda : <Rentar L={tienda.L} negocio={f.id} es={es} ir={(h) => router.push(h)} />) : null;
      case "srv": return vende?.serv?.() ?? null;
      case "ren": return tienda ? <Rentar L={tienda.L} negocio={f.id} es={es} ir={(h) => router.push(h)} /> : null;
      case "staff": return <Equipo gente={equipo} es={es} cita={eligePersona ? (id) => cita({ who: id }) : null} silla={sv ? sv.verSilla : null} />;
      case "rev": return rs ? <PestResenas v={rs} desk={desk} onMenu={irCat} /> : null;
      case "rsv": return rv ? <PestMesa v={rv} desk={desk} /> : null;
      case "evt": return <PestEventos eventos={eventos} es={es} />;
      case "jobs": return <PestJobs jobs={jobs} negocio={f.id} sesion={sesion} es={es} />;
      case "hor": return <Horario f={f} es={es} estado={estado} llegar={llegar} />;
      case "faq": return <Antes f={f} es={es} dep={dep ? dinero(dep) : ""} cxh={sv?.cp.pol.cxh ?? 24} />;
      case "rel": return <Relacionados f={f} es={es} />;
      default: return null;
    }
  };
  const est = <span className={f.abierto ? "lc-abi" : "lc-cer"} data-estado={f.abierto ? "abierto" : "cerrado"}>{estado}</span>, sello = f.verificado ? <Verificado l={E2("Verificado por To’Latino", "Verified by To’Latino")} /> : null, gL = guardado ? E2("Quitar de guardados", "Remove from saved") : E2("Guardar", "Save");
  return (
    <div data-lc="" data-pantalla="APP-NEG-LISTING" data-ficha="limpia"><div className="lcn" ref={raiz}>
      <div className="lcn-fot" data-n={celdasDe(f.fotos.length, !!f.video)}>
        <Fotos fotos={f.fotos} hero={f.hero} video={f.video ? { src: f.video.src, poster: f.video.poster } : null} desk={desk} es={es} ver={verFotos} />
        <button type="button" className="lc-red lcn-bl" data-v="" aria-label={E2("Volver", "Back")} onClick={() => router.back()}><Ic n="atras" /></button>
        <button type="button" className="lc-red lcn-bl lcn-m" data-c="" aria-label={E2("Compartir", "Share")} onClick={() => void compartir()}><Ic n="comp" /></button>
        <button type="button" className="lc-red lcn-bl lcn-m" data-g="" aria-pressed={guardado} aria-label={gL} onClick={(e) => void guardar(e.currentTarget)}><Ic n="cor" lleno={guardado} /></button>
        {f.nFotos ? <button type="button" className="lcn-nfo" onClick={() => verFotos()}><Ic n="img" s={18} />{f.nFotos === 1 ? E2("1 foto", "1 photo") : E2(`${f.nFotos} fotos`, `${f.nFotos} photos`)}</button> : null}
      </div>
      <div className="lcn-cab" data-pieza="cabecera-ficha"><div><h1>{f.logo ? <Foto src={f.logo} alt="" ancho={48} className="lcn-logo" /> : null}{f.nombre.replace(/ ([·|–-]) /g, "\u00a0$1 ")}{sello}</h1>
        <p>{rs ? <button type="button" className="lcn-nota" onClick={() => ir("rev")}>{conNota ? <><b>{avg!.toFixed(1)}</b><Estrella /> {E2(`${nR} reseñas`, `${nR} reviews`)}</> : nR ? E2(`${nR} ${nR === 1 ? "reseña" : "reseñas"}`, `${nR} ${nR === 1 ? "review" : "reviews"}`) : E2("Nuevo, sin reseñas todavía", "New, no reviews yet")}</button> : E2("Nuevo en To’Latino", "New on To’Latino")}</p>
        <p>{[desk ? f.subsLinea.replace(/ · /g, ", ") : sub, f.dist !== "—" ? E2(`a\u00a0${f.dist.replace(" ", "\u00a0")}`, `${f.dist.replace(" ", "\u00a0")} away`) : ""].filter(Boolean).join(", ")}</p><p>{est}</p></div>
        <div className="lcn-acc"><button type="button" className="lc-b2 lcn-d" aria-pressed={guardado} onClick={(e) => void guardar(e.currentTarget)}><Ic n="cor" s={19} lleno={guardado} />{guardado ? E2("Guardado", "Saved") : E2("Guardar", "Save")}</button><button type="button" className="lc-b2 lcn-d" onClick={() => void compartir()}><Ic n="comp" s={19} />{E2("Compartir", "Share")}</button>
          {contactos.length ? <button type="button" className="lc-b2" data-pieza="contactar-ficha" aria-haspopup="dialog" aria-expanded={contacto} onClick={() => setContacto(true)}>{E2("Contactar", "Contact")}<Ic n="abajo" s={18} /></button> : null}</div></div>
      <div className="lcn-peg" data-si={peg ? "" : undefined} data-pieza="nombre-pegado" data-visible={peg ? "si" : "no"} aria-hidden={!peg}><div><button type="button" className="lc-red" data-pieza="volver-arriba" tabIndex={peg ? 0 : -1} aria-label={E2("Volver arriba", "Back to the top")} onClick={() => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}><Ic n="atras" /></button><b>{f.nombre}</b>{peg ? sello : null}{desk ? est : null}</div></div>
      {/* La página de una silla rentada: el local donde renta, con su enlace. */}
      {silla ? <div className="lcn-silla" data-screen-label="Ficha · renta su silla en"><FilaLf foto={silla.logo} i="tienda" t={silla.name} d={[enFrase(silla.k), silla.meta].filter(Boolean).join(", ")} onClick={() => router.push(silla.href)} der={<span className="lc-b2">{E2("Ver el local", "See the shop")}</span>} /></div> : null}
      <div ref={marca} /><div className="lcn-tabs" ref={barraR} role="tablist" data-pieza="pestanas-ficha" aria-label={`${E2("Opciones de", "Options for")} ${f.nombre}`} onKeyDown={flecha}>{tabs.map((x) => <button key={x.id} id={`tab-${x.id}`} type="button" role="tab" data-tab={x.id} aria-selected={tab === x.id} aria-controls={desk ? `sec-${x.id}` : "sec-tab"} tabIndex={tab === x.id ? 0 : -1} onClick={() => ir(x.id)}><Ic n={x.tz} s={20} />{x.t}</button>)}</div>
      <div className="lcn-dos">{desk ? <div>{tabs.map((x) => <section key={x.id} id={`sec-${x.id}`} className="lcn-sec" aria-labelledby={`tab-${x.id}`}>{x.id === "res" ? null : <h2 className="lcn-t">{x.id === "hor" && !f.direccion ? x.t : TIT[x.id] ? L(TIT[x.id]!) : x.t}</h2>}{cuerpo(x.id)}</section>)}</div> : <div className="lcn-cu" id="sec-tab" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab}>{cuerpo(tab)}</div>}
        {desk ? <aside className="lcn-aside">{columna}</aside> : null}</div>
      {desk ? null : tab === "rsv" && rv ? <MesaBarra v={rv} /> : vende?.barraPropia && !sv ? vende.barraPropia : barra && !(["cat", "shop", "rsv", "srv", "ren"].includes(tab) && !sv) && !(conCitaTienda && tab === "shop") ? <BarraAbajo d={barra} /> : null}
      {contacto ? <Hoja t={E2(`Contactar a ${f.nombre}`, `Contact ${f.nombre}`)} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setContacto(false)} data-screen-label="Ficha · contactar">{contactos.map((x) => <button key={x.t} type="button" className="lcn-con" onClick={() => { setContacto(false); x.al(); }}><span className="lcn-cir"><Ic n={x.tz} /></span><span><b>{x.t}</b><small>{x.s}</small></span><Ic n="sig" s={20} /></button>)}</Hoja> : null}
      {bk && sv ? <HojaCita v={sv} bk={bk} setBk={setBk} es={es} /> : null}
      {!sv || conCitaTienda ? vende?.capas : null}{rs ? <CapasResenas v={rs} /> : null}{aviso}
    </div></div>);
}

/* Las próximas horas para los que son: tocar una abre «Reservar» con el grupo, el día y la hora puestos. */
function HorasRapidas({ v, ir }: { v: NonNullable<ReturnType<typeof useRsv>>; ir: () => void }) {
  const q = v.Q && v.Q.p === v.qp ? v.Q : null, d = q ? v.r.dias[q.i] : null;
  if (!q) return null;
  return q.horas.length && d ? <div data-screen-label="Resumen · horas para reservar" style={{ marginTop: 14 }}><p className="lc-gris">{`${diaL(d.ymd, q.i, v.es, true).replace(" · ", ", ")}, ${v.P(v.qp)}`}</p><div className="lcn-chips">{q.horas.map((x) => <button key={x.h} type="button" className="lcn-chip" onClick={() => { v.setP(v.qp); v.setI(q.i); v.setSel(x.h); ir(); }}>{x.l}</button>)}</div></div>
    : <p className="lc-gris" role="status" style={{ marginTop: 14 }}>{dosIdiomas(v.es, `Sin mesas pronto para ${v.P(v.qp)}. Mira «Más horarios».`, `No tables soon for ${v.P(v.qp)}. See “More times”.`)}</p>;
}

/* Los servicios con cita, por grupo; con más de uno, los filtros de arriba. */
function Servicios({ secs, es, escoger, al, notas }: { secs: Sec[]; es: boolean; escoger: string; al: (id: string) => void; notas: string[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [g, setG] = useState("");
  return <div data-screen-label="Ficha · servicios">{notas.map((t) => <p key={t} className="lc-gris" style={{ marginBottom: 10 }}>{t}</p>)}
    {secs.length > 1 ? <div className="lcn-chips" role="group" aria-label={E2("Tipo de servicio", "Kind of service")}>{["", ...secs.map((x) => x.title)].map((t) => <button key={t} type="button" className="lcn-chip" aria-pressed={g === t} onClick={() => setG(t)}>{t ? enFrase(t) : E2("Todos", "All")}</button>)}</div> : null}
    {secs.filter((x) => !g || x.title === g).map((x) => <section key={x.title} className="lcn-g">{secs.length > 1 ? <h3>{enFrase(x.title)}</h3> : null}<div className="lcn-pls">{x.items.map((y) => <FilaServicio key={y.id} nombre={y.name} meta={enFrase(y.meta)} precio={y.price} foto={y.foto} escoger={escoger} al={escoger ? () => al(y.id) : undefined} />)}</div></section>)}</div>;
}
