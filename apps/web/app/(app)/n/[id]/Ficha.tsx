"use client";
/* APP-NEG-LISTING (prototipo «APP-NEG-LISTING · móvil» y «· desktop»): ficha base de la Fase 1, compuesta con el
   sistema de diseño. Pro: pestañas cuando hay más de una (Resumen, Relacionados…); Free: una sola página. */
import { alVolverCon, volverDelNegocio } from "@/lib/volver-atras";
import { conRed, esFallo } from "@/lib/con-red";
import { TarjetaConfianza } from "./Confianza";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import type { ArticuloRenta } from "@/lib/rentas";
import type { ArticuloVenta } from "@/lib/apartados";
import { TiendaTab } from "./Tienda";
import { FREE_CORTA } from "@/lib/panel-reglas";
import { TOPE_CARROS_FREE } from "@/lib/autos-comun";
import { TOPE_PROP_FREE } from "@/lib/inmuebles-comun";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { ficha } from "@/lib/ficha";
import type { MenuPublico } from "@/lib/pedir";
import type { RsvPublica } from "@/lib/reservas";
import type { CitasPublica } from "@/lib/citas";
import { guardarNegocio } from "../../acciones";
import { dejarGuardar, useGuardarAlVolver } from "@/lib/guardar-al-volver";
import { contarToque } from "@/lib/contar-toque";
import { MenuCapas, MenuDesk, MenuMovil, MenuResumen, PedidoTarjeta, useMenu } from "./MenuCliente";
import { RsvBarra, RsvRapida, RsvRiel, RsvTab, useRsv } from "./Reservar";
import { FilaTarjeta } from "./FilaTarjeta";
import type { FilaPublica } from "@/lib/fila-hoy";
import { SvcBarra, SvcHoja, SvcResumen, SvcRiel, SvcTab, useSvc } from "./Servicios";
import { HojaCasa, HojaVehiculo, OfBarra, OfHoja, OfResumen, OfRiel, OfTab, useOficio } from "./Oficios";
import { SaBarra, SaHoja, SaResumen, SaRiel, SaSeguro, SaTab, useSalud } from "./Salud";
import type { SaludPublico } from "@/lib/salud-publico";
import { PrBarra, PrHoja, PrResumen, PrRiel, PrTab, usePro } from "./Pro";
import { FiBarra, FiFecha, FiHoja, FiResumen, FiRiel, FiTab, useFiesta } from "./Fiesta";
import { ViBarra, ViHoja, ViResumen, ViRiel, ViTab, useViaje } from "./Viaje";
import { NoBarra, NoHoja, NoResumen, NoRiel, NoTab, useNoche } from "./Noche";
import { InBarra, InHoja, InResumen, InRiel, InTab, useInsc } from "./Insc";
import type { InscPublica } from "@/lib/inscripciones-publico";
import { FeBarra, FeContacto, FeHoja, FeResumen, FeRiel, FeTab, useFe } from "./Fe";
import { ReportarContenido } from "./ReportarContenido";
import { InmBarra, InmHoja, InmResumen, InmRiel, InmTab, useInm } from "./Inmueble";
import { DlBarra, DlHoja, DlResumen, DlRiel, DlTab, useDealer } from "./Dealer";
import type { FePublica } from "@/lib/fe-publico";
import type { InmPublica } from "@/lib/inmuebles-publico";
import type { AutosPublica } from "@/lib/autos-publico";
import type { NochePublica } from "@/lib/noche-publico";
import type { TransPublico } from "@/lib/trans-publico";
import type { FiestaPublico } from "@/lib/fiestas-publico";
import { MeBarra, MeHoja, MeResumen, MeRiel, MeTab, useMerc } from "./Mercado";
import type { MercPublico } from "@/lib/merc-publico";
import { PuestosFicha } from "./Puestos";
import type { MercadoPuestos } from "@/lib/puestos";
import type { ProPublico } from "@/lib/pro-publico";
import type { OficiosPublico } from "@/lib/oficios-publico";
import { ResCapas, ResResumen, ResTab, useResenas } from "./Resenas";
import { NovTab } from "./Novedades";
import { JobsTab } from "./Jobs";
import { EventosTab } from "./Eventos";
import type { TarjetaEvt } from "@/lib/evt-publico";
import type { NovedadesFicha } from "@/lib/novedades";
import type { VacanteFicha } from "@/lib/jobs";
import type { ResumenResenas } from "@/lib/resenas";

import { tec } from "@/lib/tec";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { HojaEntrar } from "../../HojaEntrar";
import { VideoPortada, VisorHoy } from "../../VideoNegocio";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import { useAvisoFallo } from "../../AvisoFallo";
type N = "Icon" | "Button" | "IconButton" | "Tabs" | "DesktopTabs" | "TodayCard" | "HoursPro" | "Tag" | "Chip" | "OwnerCard";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, IconButton, Tabs, DesktopTabs, TodayCard, HoursPro, Tag, Chip, OwnerCard } = UI as unknown as Record<N, ComponentType<any>>;

type F = NonNullable<Awaited<ReturnType<typeof ficha>>> & { guardado: boolean };
type Textos = Record<string, string>;
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
const h2 = "font-display text-[18px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[24px] lg:tracking-[-0.035em]";

export type SillaFicha = { k: string; name: string; meta: string; logo: string | null; href: string; miembro: string };
export function Ficha({ fogon = null, camion = null, fila, puestos, f, t, menu, rsv, svc, ofi, salud, prof, merc, fiesta, trans, noche, insc, fe, inm, dl, tienda, resenas, novedades, jobs, eventos = [], sesion, es, tabInicial: tabPedida, platoInicial, productoInicial, rsvInicial, silla }: { camion?: React.ReactNode; fogon?: React.ReactNode /* F-3 · la venta con fecha abierta, encima del menú */; fila?: FilaPublica | null; puestos?: MercadoPuestos | null; f: F; t: Textos; menu: MenuPublico | null; rsv: RsvPublica | null; svc: CitasPublica | null; ofi?: OficiosPublico | null; salud?: SaludPublico | null; prof?: ProPublico | null; merc?: MercPublico | null; fiesta?: FiestaPublico | null; trans?: TransPublico | null; noche?: NochePublica | null; insc?: InscPublica | null; fe?: FePublica | null; inm?: InmPublica | null; dl?: AutosPublica | null; tienda?: { local?: import("@/lib/tienda-vitrina").VitrinaTienda | null; L: ArticuloRenta[]; V: ArticuloVenta[]; mia: { abiertos: { numero: string; st: string; n: number; tot: number }[]; goma: { modelo: string; size: string } | null }; horas: number; plan?: import("@/lib/layaway-comun").ReglaPlan | null; g?: string[] } | null; silla?: SillaFicha | null; resenas: ResumenResenas | null; novedades: NovedadesFicha | null; jobs: VacanteFicha[]; eventos?: TarjetaEvt[]; sesion: boolean; es: boolean; tabInicial?: string; platoInicial?: string; productoInicial?: string; rsvInicial?: { p?: number; i?: number; h?: number; editar?: string } }) {
  const router = useRouter();
  const [tabInicial] = useState(() => alVolverCon("tab") ?? tabPedida); // al volver de una pantalla de dentro, su pestaña (lib/volver-atras.ts)
  const [tab, setTabS] = useState(tabInicial === "menu" || (tabInicial === "svc" && (svc || ofi || salud || prof || merc || fiesta || trans || noche || insc || fe || inm || dl) && (f.pro || !!merc?.ord || !!merc?.lleno)) || (tabInicial === "rsv" && rsv) || (tabInicial === "rev" && f.pro && resenas) || (tabInicial === "nov" && novedades) || (tabInicial === "jobs" && jobs.length) || (tabInicial === "evt" && eventos.length && f.pro) || (tabInicial === "shop" && tienda && (tienda.L.length || tienda.V.length || tienda.local?.arts.length) && f.pro) ? tabInicial : "res");
  // Sin sesión: «Entra» y vuelve al pago con el carrito igual (vive en el teléfono).
  // 9m · «Ir a pagar» sin cuenta abre la hoja «Entra para pedir» (AuthSheet bilingüe, L240) sobre la ficha: el pedido se queda igual.
  const [entrar, setEntrar] = useState(false);
  const pagar = () => { if (sesion) router.push(`/n/${f.id}/pagar`); else setEntrar(true); };
  const mn = useMenu(menu && !menu.vacio ? menu : null, es, { onPay: pagar, sesion });
  // Reservaciones (Pro, módulo encendido): pestaña, tarjeta rápida en el Resumen y riel «Tu mesa».
  const rv = useRsv(rsv, es, sesion, rsvInicial?.editar ?? null, rsvInicial);
  // Reseñas: en el Resumen siempre; en Pro, además su pestaña (siempre visible, como el Resumen).
  const rs = useResenas(resenas, f.id, sesion, es);
  // BEL-8 · Lo que vende, en el Resumen: Pro enseña 4 y «Ver todos» abre su pestaña. Free no tiene pestañas: enseña los primeros que dice el control
  // (Super Admin › Catálogo · free_items, lo mismo que promete el alta) y «Ver todos» abre el resto ahí mismo. Carros y propiedades: 5 y sin «Ver todos», como dice su panel.
  const [todos, setTodos] = useState(false), tope = f.pro ? 4 : f.cat === "NEG-DEALER" ? TOPE_CARROS_FREE : f.cat === "NEG-INMUEBLE" ? TOPE_PROP_FREE : todos ? Infinity : f.itemsFree;
  const verTodos = (v: { total: number }) => (f.pro ? () => setTab("svc") : v.total > tope && !FREE_CORTA(f.cat) ? () => setTodos(true) : undefined);
  // Servicios y citas (Belleza): pestaña en Pro, lista en el Resumen, columna en escritorio, la hoja y la barra.
  const sv = useSvc(svc, es, silla?.miembro ?? null, f.mensajes, tope);
  // Servicios de Auto y Hogar (Fase 4 · 4b): la misma pestaña, la hoja con Tu vehículo o Tu casa.
  const ov = useOficio(ofi ?? null, es, sesion, tienda && (tienda.L.length || tienda.V.length) ? () => setTab("shop") : undefined, !!tienda?.V.some((x) => x.size), tope);
  // Doctores (Fase 4 · 4i): la misma pestaña con «Tu seguro» y el precio según el seguro de la persona.
  const sa = useSalud(salud ?? null, es, undefined, tope);
  // Profesionales (Fase 4 · 4k): la misma pestaña con el total y la licencia.
  const pr = usePro(prof ?? null, es, tope);
  // Fiestas (Fase 4 · 4u): la misma pestaña con «Tu fecha» y el calendario real.
  const fi = useFiesta(fiesta ?? null, es, f.pro, tope);
  // Transporte (Fase 4 · 4x): precio cerrado, la próxima salida y la licencia.
  const vi = useViaje(trans ?? null, es, f.pro, tope);
  // Noche (Fase 4 · 4nb): el cover de esta noche, la fila con su hora real, la lista y las mesas.
  const no = useNoche(noche ?? null, es, f.pro, { llegar: () => llegar(), escribir: (srv?: string) => escribir(srv), llamar: () => llamar(), reservar: (svc, pax) => router.push(`/n/${f.id}/noche?s=${svc}&p=${pax}`), ir: (href) => router.push(href) }, tope);
  // Educación, Niños y Deporte (Fase 4 · 4ed): cursos, programas o membresías con sus grupos; inscribirse en la app llega con 4ee.
  const ins = useInsc(insc ?? null, es, f.pro, { llamar: () => llamar(), escribir: (srv?: string) => escribir(srv), llegar: () => llegar() }, tope);
  // Iglesias, Bienes Raíces y Venta de Autos (Fase 4 · 4id): pestaña por tipo, tarjeta de arriba, lista, hoja; pedir en la app llega con 4ie.
  // 4ie · «Pedir visita», «Prueba de manejo», «Pedir fecha» e «Inscribirme» ya llevan a su solicitud (Free también: 10 al mes, §6 #6).
  const acc4i = { llamar: () => llamar(), escribir: (srv?: string) => escribir(srv), llegar: () => llegar(), irTab: () => (f.pro ? setTab("svc") : irSvc()), pedir: (href: string) => router.push(href) };
  const fv = useFe(fe ?? null, es, f.pro, acc4i, tope);
  const iv = useInm(inm ?? null, es, f.pro, acc4i, tope);
  const dv = useDealer(dl ?? null, es, f.pro, acc4i, tope);
  const v4i = fv ?? iv ?? dv;
  // DJ y promotor no tienen local (neg-noche-kind.js post): en vez de «Cerrado · Abre a las…», «Por contrato» / «Según la noche».
  const porContrato = !!no && no.np.porFecha && no.np.kind !== "salon";
  if (porContrato) {
    const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
    f = { ...f, estadoCorto: E2("Por fecha", "By date"), estadoNota: E2("TOCA EN DISCOTECAS Y FIESTAS · NO HAY LOCAL", "PLAYS CLUBS AND PARTIES · NO VENUE"), estadoResto: E2("· no hay local", "· no venue"),
      hoy: { eyebrow: E2("CÓMO TRABAJA", "HOW THEY WORK"), title: no!.np.kind === "promo" ? E2("Según la noche", "Depends on the night") : E2("Por contrato", "By contract"), dot: "var(--tl-action)",
        sub: E2("Toca en discotecas y fiestas; no hay local. Pide tu fecha y te mandan el precio por escrito.", "Plays clubs and parties; no venue. Ask for your date and get the price in writing."), cols: [] } };
  }
  // Mercados (Fase 4 · 4o): la pestaña Productos, la hoja con el estimado por libra y el carrito de un mercado a la vez.
  const me = useMerc(merc ?? null, es, sesion, tope);
  const meVacio = !!puestos && !me?.mp.prods.length; // P-3 · mercado de agricultores sin productos propios: nada de balanza ni pickup, solo los puestos
  // 9t · ?producto=<id>: la hoja de ese producto del mercado se abre una vez, ya hidratada la ficha (la de la tienda la abre TiendaTab).
  const productoHecho = useRef(false);
  useEffect(() => { if (productoHecho.current || !productoInicial || !me) return; productoHecho.current = true; if (me.mp.prods.some((p) => p.id === productoInicial)) me.abrir(productoInicial); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const gratisMerc = !f.pro && !!(merc?.ord || merc?.lleno); // lleno: sus productos se siguen viendo y la ficha dice que no toma más este mes. FK (6) · un mercado Gratis recibe pedidos hasta su cupo del mes: su página enseña los productos y «Ordenar», como lo acepta el servidor
  // Free con pedidos este mes: se pide desde el Resumen; Free sin pedidos: la lista de platos y Llamar.
  const freeOn = !!mn && !f.pro && (mn.est.freeLeft ?? 0) > 0;
  // C-1 · ¿Se pide en la app? Pro o Free con cupo, y además con pedidos encendidos (mn.m.pide) o encargos: si no, la barra y la tarjeta dicen que se llama.
  const sePide = !!mn && (mn.est.encargos.on ? f.pro || freeOn : mn.m.pide && (f.pro || freeOn));
  const { dl: conDl = false, pk: conPk = false } = f.hoy.ofrece ?? {}; // C-1 · lo que dice la barra cuando no se puede pedir en la app
  const aviso = f.cocinaNo ? (es ? "TODAVÍA NO RECIBE PEDIDOS" : "NOT TAKING ORDERS YET") : conDl || conPk ? `${conDl && conPk ? (es ? "DELIVERY O RECOGER" : "DELIVERY OR PICKUP") : conDl ? "DELIVERY" : es ? "RECOGER" : "PICKUP"} · ${f.telefono ? (es ? "PIDE LLAMANDO" : "CALL TO ORDER") : es ? "PIDE EN EL LOCAL" : "ORDER IN STORE"}` : es ? "PAGO EN EL LOCAL" : "PAY IN STORE";
  const setTab = (id: string) => { setTabS(id); window.scrollTo({ top: 0 }); };
  // «Booking»: en Pro, la pestaña Servicios; en Free (una sola página), la lista del Resumen.
  const irSvc = () => {
    if (f.pro || gratisMerc) return setTab("svc");
    const el = document.querySelector('[data-screen-label="Resumen · servicios"]') ?? document.querySelector('[data-screen-label="Resumen desktop · servicios"]');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" });
  };
  // 9t-2 · Desde Buscar (?plato=<id>): el plato abre su hoja una vez, ya hidratada la ficha (Pro: sobre la pestaña Menú, que pone tabInicial).
  // Si ahora no se puede pedir (agotado, fuera de horario, Free sin pedidos), la ficha queda en su menú: en Free, se baja hasta la lista.
  const platoHecho = useRef(false);
  useEffect(() => {
    if (!platoInicial || !mn) return;
    const id = setTimeout(() => {
      if (platoHecho.current) return;
      platoHecho.current = true;
      if (mn.abrir(platoInicial, window.innerWidth >= 1024) || f.pro) return;
      const el = [...document.querySelectorAll<HTMLElement>('[data-screen-label="Resumen · menú"], [data-screen-label="Resumen desktop · menú"]')].find((x) => x.offsetParent);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" });
    }, 60);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [guardado, setGuardado] = useState(f.guardado);
  const [copiado, setCopiado] = useState(false);
  const [fallo, decir] = useAvisoFallo();
  const [faq, setFaq] = useState<number | null>(null);
  const tabs = [{ id: "res", label: t.tabRes, icon: "grid" }, ...(mn && f.pro ? [{ id: "menu", label: es ? "Menú" : "Menu", icon: "restaurant" }] : []), ...((sv || ov || sa || pr || (me && !meVacio) || fi || vi || (no && no.secs.length) || (ins && ins.secs.length) || (v4i && v4i.secs.length)) && (f.pro || gratisMerc) ? [{ id: "svc", label: v4i ? v4i.tabL : ins ? ins.tabL : no ? no.tabL : me ? (es ? "Productos" : "Products") : es ? "Servicios" : "Services", icon: fv ? "calendar" : iv ? "home" : dv ? "car" : ins ? (insc?.rubro === "dep" ? "star" : insc?.rubro === "ninos" ? "users" : "calendar") : me ? "bag" : ov ? (ov.auto ? "wrench" : "home") : sa ? "insurance" : pr ? "law" : fi ? "party" : vi ? "truck" : no ? "drink" : "scissors" }] : []), ...(tienda && (tienda.L.length || tienda.V.length || tienda.local?.arts.length) && f.pro ? [{ id: "shop", label: f.cat === "NEG-TIENDA" ? (es ? "Productos" : "Products") : f.cat === "NEG-TRANS" ? (es ? "Rentar" : "Rent") : es ? "Tienda" : "Shop", icon: f.cat === "NEG-TRANS" ? "car" : "bag" }] : []), ...(rv ? [{ id: "rsv", label: es ? "Reservaciones" : "Reservations", icon: "calendar" }] : []), ...(novedades ? [{ id: "nov", label: es ? "Novedades" : "News", icon: "news" }] : []), ...(jobs.length ? [{ id: "jobs", label: "Jobs", icon: "brief" }] : []), ...(eventos.length && f.pro ? [{ id: "evt", label: es ? "Eventos" : "Events", icon: "ticket" }] : []), ...(rs && f.pro ? [{ id: "rev", label: es ? "Reseñas" : "Reviews", icon: "star" }] : []), ...(f.relacionados.length ? [{ id: "rel", label: t.tabRel, icon: "store" }] : [])];
  const conTabs = (f.pro || gratisMerc) && tabs.length > 1;
  const verFotos = (i?: number) => router.push(`/n/${f.id}/fotos${typeof i === "number" ? `?at=${i}` : ""}`);

  // La página de una silla rentada (3d, prototipo «Ficha · renta su silla en»): el local donde renta, con «Ver el local».
  const sillaCard = silla ? (
    <button type="button" data-screen-label="Ficha · renta su silla en" onClick={() => router.push(silla.href)} className="mt-3.5 flex w-full items-center gap-3 rounded-[17px] border border-ink/[.07] bg-paper px-3.5 py-[13px] text-left">
      <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-photo-bg font-display text-[14px] font-extrabold text-ink/60" style={fondo(silla.logo, 44)}>{silla.logo ? null : silla.name.charAt(0)}</span>
      <div className="min-w-0 flex-1"><div className="font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{silla.k}</div><div className="mt-[5px] text-[13.5px] font-bold">{silla.name}</div><div className="mt-1 font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{silla.meta}</div></div>
      <Icon name="chevronRight" size={16} color="rgba(11,14,18,.35)" />
    </button>
  ) : null;
  const escribir = (srv?: string) => { contarToque(f.id, "message", "ficha"); router.push(`/cuenta/mensajes/${f.id}${srv ? `?srv=${encodeURIComponent(srv)}` : ""}`); };
  const llamar = () => { if (!f.telefono) return; contarToque(f.id, "call", "ficha"); location.href = `tel:${f.telefono}`; };
  const llegar = () => {
    if (f.lat == null || f.lng == null) return;
    contarToque(f.id, "directions", "ficha");
    abrirComoLlegar({ lat: f.lat, lng: f.lng });
  };
  const compartir = async () => {
    contarToque(f.id, "share", "ficha");
    const url = location.href;
    if ((await compartirNativo({ titulo: f.nombre, url })) !== "copiado") return;
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2200);
  };
  const guardar = async () => {
    const antes = guardado;
    setGuardado(!antes);
    const r = await conRed(() => guardarNegocio(f.id));
    if (r.ok) return setGuardado(!!r.on);
    setGuardado(antes);
    if ("entrar" in r && r.entrar) dejarGuardar("negocio", f.id), router.push(`/entrar?volver=${encodeURIComponent(location.pathname)}`);
    else decir(esFallo(r) ? (es ? r.msg.es : r.msg.en) : es ? "No se pudo. Prueba de nuevo." : "Could not do it. Try again.");
  };
  useGuardarAlVolver("negocio", f.id, async (id) => { const r = await guardarNegocio(id, true).catch(() => null); if (r?.ok) setGuardado(!!r.on); });

  const stColor = porContrato ? "var(--tl-action)" : f.abierto ? "var(--tl-open-text)" : "var(--tl-danger)", stDot = porContrato ? "var(--tl-action)" : f.abierto ? "var(--tl-open)" : "var(--tl-danger)";
  const verificado = (s: number) => (
    <svg width={s} height={s} viewBox="0 0 24 24" className="flex-none" aria-label="Verificado">
      <circle cx="12" cy="12" r="10" fill="var(--tl-action)" />
      <path d="M7.6 12.4l3 3 5.9-6.4" stroke="var(--tl-white)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
  // C-001 · Pro con algo de hoy: el logo lleva el anillo (outline morado) y abre «Hoy en el barrio» de este negocio. Sin hoy, no hace nada.
  const hoyAnillo = f.historia && f.historia.avisos.length ? f.historia : null;
  const [anillo, setAnillo] = useState(false);
  const logo = (cls: string, off = 2) => hoyAnillo ? (
    <button type="button" onClick={() => setAnillo(true)} aria-label={`${es ? "Hoy en el barrio" : "Today nearby"} · ${f.nombre}`} data-anillo=""
      className={`grid flex-none cursor-pointer place-items-center border border-line font-display font-extrabold leading-none text-white ${cls}`}
      style={{ ...fondo(f.logo, 120), backgroundColor: f.logo ? "var(--tl-photo-bg)" : "var(--tl-ink)", outline: "3px solid var(--tl-action)", outlineOffset: off }}>{f.logo ? "" : f.iniciales}</button>
  ) : (
    <span className={`grid flex-none place-items-center border border-line font-display font-extrabold leading-none text-white ${cls}`}
      style={{ ...fondo(f.logo, 120), backgroundColor: f.logo ? "var(--tl-photo-bg)" : "var(--tl-ink)" }}>{f.logo ? "" : f.iniciales}</span>
  );

  /* ── Bloques del Resumen ── */
  const hoy = (desk: boolean) => (
    <div data-screen-label={desk ? "Resumen desktop · hoy" : "Resumen · hoy"} className="grid">
      <TodayCard eyebrow={f.hoy.eyebrow} title={f.hoy.title} dot={f.hoy.dot} sub={f.hoy.sub} cols={f.hoy.cols} desktop={desk} />
    </div>
  );
  const oferta = f.oferta && (
    <div className="flex items-center gap-3 rounded-[17px] bg-action/[.06] py-3 pl-[15px] pr-3">
      <div className="min-w-0 flex-1">
        <Tag tone="action">{t.today}</Tag>
        <div className="mt-[7px] text-pretty text-[14px] font-bold leading-[1.4]">{f.oferta}</div>
      </div>
    </div>
  );
  const fotos = f.nFotos > 1 && (
    <div>
      <div className="flex items-baseline justify-between gap-3 px-5 lg:px-0">
        <span className={h2}>{t.photos}</span>
        <button type="button" onClick={() => verFotos()} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action lg:text-[13.5px]">{t.photosAll}</button>
      </div>
      <div className="hs mt-3 flex gap-[9px] overflow-x-auto px-5 lg:px-0">
        {f.fotos.slice(0, 12).map((u, i) => (
          <button key={i} type="button" aria-label={`${t.photos} ${i + 1}`} onClick={() => verFotos(i)} className="h-[106px] w-[150px] flex-none rounded-[15px] bg-photo-bg lg:h-[140px] lg:w-[200px]" style={fondo(u, 200)} />
        ))}
      </div>
    </div>
  );
  // DJ y promotor (Noche, por fecha): no hay local; ni horario ni «Cómo llegar» (neg-noche-kind.js post: «NO HAY LOCAL»).
  const sinLocal = !!no && no.np.porFecha && no.np.kind !== "salon";
  const horario = sinLocal ? null : f.pro ? (
    <div className="grid">
      <HoursPro data={f.horario.data} dateLabel={f.horario.dateLabel} status={f.horario.status} statusColor={stColor} nextLabel={f.horario.nextLabel}
        nowLabel={t.now} changesLabel={t.changes} weekLabel={t.week} />
    </div>
  ) : (
    <div>
      <div className={`${h2} lg:hidden`}>{t.hours}</div>
      <div className="mt-3 rounded-[17px] border border-line px-[15px] py-1 lg:mt-0 lg:px-[18px] lg:py-4">
        <div className="hidden font-mono text-[10px] font-extrabold tracking-[0.12em] text-ink/60 lg:block">{t.hoursCaps}</div>
        <div className="lg:mt-1.5">
          {f.semana.map((w) => (
            <div key={w.d} className={`flex items-center py-2.5 lg:border-t lg:border-ink/[.06] lg:py-[9px] ${w.primero ? "" : "border-t border-ink/[.06]"}`}>
              <span className="w-[52px] font-mono text-[10.5px] font-extrabold tracking-[0.08em] lg:w-14" style={{ color: w.hoy ? stColor : "rgba(11,14,18,.6)" }}>{w.d}</span>
              <span className={`text-[12.5px] lg:text-[13px] ${w.hoy ? "font-extrabold" : "font-semibold"}`}>{w.v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
  const comoLlegar = sinLocal ? null : (
    <div data-screen-label="Resumen · cómo llegar">
      <div className={h2}>{f.direccion ? t.map : t.mapZone}</div>
      {/* 9m · El mini mapa propio (L81): el punto del negocio (o su zona si trabaja desde casa); tocarlo abre el mapa del teléfono. */}
      {f.lat != null && f.lng != null ? (
        <div className="mt-3 lg:mt-4">
          <MiniMapa centro={[f.lat, f.lng]} zona={!f.direccion} z={f.direccion ? 16 : 14} etiqueta={String((f.direccion ? t.map : t.mapZone) ?? "").toUpperCase()} al={f.direccion ? llegar : undefined} />
        </div>
      ) : null}
      <div className="mt-3 flex items-center gap-3 lg:mt-4 lg:rounded-[20px] lg:border lg:border-line lg:px-6 lg:py-[22px]">
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-bold lg:text-[17px] lg:leading-[1.35]">{f.direccion ?? f.zona}</div>
          <div className="mt-1 font-mono text-[10px] font-semibold text-ink/60 lg:mt-3 lg:text-[11px] lg:tracking-[0.04em] lg:text-ink/60">{f.direccionMeta}</div>
        </div>
        {f.direccion && f.lat != null && (
          <button type="button" onClick={llegar} className="grid h-[38px] flex-none place-items-center rounded-xl bg-ink/5 px-[15px] text-[12.5px] font-bold">{t.openMaps}</button>
        )}
      </div>
      {f.amen.length > 0 && (
        <>
          <div className="mt-3.5 font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{f.amenK}</div>
          <div className="mt-1.5 grid grid-cols-2 gap-x-3.5 gap-y-0.5">
            {f.amen.map((a) => (
              <div key={a.l} className="flex items-center gap-[9px] py-2"><Icon name={a.icon} size={17} color="var(--tl-action)" /><span className="text-[12.5px] font-semibold text-ink/70">{a.l}</span></div>
            ))}
          </div>
        </>
      )}
    </div>
  );
  /* ¿PUEDE HACERLO POR LEY? (Prototipo L781 / L1577, bundle-3 V.ax.veh): lleva a la ficha Licencia. */
  const conf = f.conf ? <TarjetaConfianza conf={f.conf.l} garantia={f.conf.garantia} es={es} /> : null;
  const ley = f.ley && (
    <div data-screen-label="Resumen · puede hacerlo por ley" role={f.ley.enlace ? "link" : undefined} onClick={f.ley.enlace ? () => router.push(`/n/${f.id}/licencia`) : undefined} {...tec(f.ley.enlace ? () => router.push(`/n/${f.id}/licencia`) : undefined)}
      className="flex items-center gap-3 rounded-[17px] border border-line bg-white px-3.5 py-[13px]" style={{ cursor: f.ley.enlace ? "pointer" : "default" }}>
      <span className="grid size-[42px] flex-none place-items-center rounded-xl bg-ink"><Icon name={f.ley.rev ? "law" : f.ley.enlace ? "verified" : "ban"} size={20} color="var(--tl-white)" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{f.ley.enlace ? t.leyK : t.leyNoK}</span>
        <span className="mt-1 block text-[14px] font-bold leading-[1.3]">{f.ley.titulo}</span>
        {f.ley.texto ? <span className="mt-0.5 block text-[12px] font-medium leading-[1.45] text-ink/60">{f.ley.texto}</span> : null}
        {f.ley.cant ? <span className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-pro-ink"><Icon name="warning" size={13} color="var(--tl-pro-ink)" />{`${t.leyNo} ${f.ley.cant}`}</span> : null}
      </span>
      {f.ley.enlace ? <span className="flex-none text-[12.5px] font-bold text-action">{t.leyCta}</span> : null}
    </div>
  );
  const quien = (desk: boolean) => f.quien && (
    <div data-screen-label={desk ? "Resumen desktop · quién está detrás" : "Resumen · quién está detrás"} className="grid">
      <OwnerCard {...f.quien} teamCta="" desktop={desk} />
    </div>
  );
  const preguntas = f.pro && f.faqs.length > 0 && (
    <div className="lg:max-w-[760px]">
      <div className={h2}>{t.faq}</div>
      <div className="mt-1.5">
        {f.faqs.map((q, i) => (
          <button key={i} type="button" onClick={() => setFaq(faq === i ? null : i)} className="block w-full border-b border-line py-3.5 text-left" aria-expanded={faq === i}>
            <span className="flex items-center gap-2.5">
              <span className="flex-1 text-[13.5px] font-bold lg:text-[15px]">{q.q}</span>
              <span className="grid text-ink/60 transition-transform" style={{ transform: `rotate(${faq === i ? 180 : 0}deg)` }}><Icon name="chevronDown" size={16} strokeWidth={2} /></span>
            </span>
            {faq === i && <span className="mt-2 block text-pretty text-[13px] leading-[1.6] text-ink/70 lg:text-[14.5px]">{q.a}</span>}
          </button>
        ))}
      </div>
    </div>
  );
  const relacionados = (
    <div data-screen-label="Ficha · relacionados" className="flex flex-col gap-[18px] px-4 pt-[18px] lg:px-0 lg:pt-0">
      <div className="px-1 lg:px-0">
        <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em] lg:text-[24px]">{t.tabRel}</div>
        <div className="mt-[7px] text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/60 lg:text-[14px]">{t.relSub}</div>
      </div>
      {[...new Set(f.relacionados.map((x) => x.grupo))].map((g) => {
        const items = f.relacionados.filter((x) => x.grupo === g);
        return (
          <div key={g} className="flex flex-col gap-2.5">
            <div className="px-1 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60 lg:px-0">{g} · {items.length}</div>
            <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(320px,1fr))] lg:gap-4">
              {items.map((x) => (
                <div key={x.id} role="link" tabIndex={0} onClick={() => router.push(`/n/${x.id}`)} onKeyDown={(e) => e.key === "Enter" && router.push(`/n/${x.id}`)}
                  className="flex cursor-pointer flex-col overflow-hidden rounded-[18px] border border-line bg-white">
                  <div className="relative h-[150px] bg-photo-bg" style={fondo(x.foto, 540)}>
                    <span className="absolute left-3 top-3 flex"><Tag tone="ink">{x.tag}</Tag></span>
                  </div>
                  <div className="flex flex-1 flex-col gap-2 px-[15px] pb-[15px] pt-3.5">
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 font-display text-[16px] font-extrabold leading-[1.2] tracking-[-0.02em]">{x.nombre}</span>
                      {x.verificado && <span className="grid flex-none"><Icon name="verified" size={16} color="var(--tl-action)" /></span>}
                    </div>
                    <div className="font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{x.meta}</div>
                    <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: x.abierto ? "var(--tl-open-text)" : "var(--tl-danger)" }}>
                      <span className="size-[7px] flex-none rounded-full" style={{ background: x.abierto ? "var(--tl-open)" : "var(--tl-danger)" }} />{x.abierto ? t.open : t.closed}
                    </div>
                    {x.nota && (
                      <div className="mt-0.5 flex items-start gap-[9px] rounded-xl bg-paper px-3 py-2.5">
                        <span className="grid flex-none pt-px"><Icon name="quote" size={14} color="rgba(11,14,18,.6)" /></span>
                        <span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/75">{x.nota}</span>
                      </div>
                    )}
                    {x.chips.length > 0 && <div className="flex flex-wrap gap-[5px]">{x.chips.map((c) => <Chip key={c} variant="feature">{c}</Chip>)}</div>}
                    <div className="mt-auto flex gap-2 pt-1.5" onClick={(e) => e.stopPropagation()}>
                      <div className="grid min-w-0 flex-1">
                        <Button variant="secondary" size="md" icon={x.movil ? "phone" : "pin"}
                          onClick={() => {
                            if (x.movil && x.telefono) { contarToque(x.id, "call", "relacionados"); location.href = `tel:${x.telefono}`; }
                            else if (x.lat != null && x.lng != null) { contarToque(x.id, "directions", "relacionados"); abrirComoLlegar({ lat: x.lat, lng: x.lng }); }
                          }}>{x.movil ? t.call : t.map}</Button>
                      </div>
                      <div className="grid min-w-0 flex-1"><Button variant="primary" size="md" onClick={() => router.push(`/n/${x.id}`)}>{x.cta}</Button></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div data-pantalla="APP-NEG-LISTING" className="mx-auto w-full max-w-[1440px] bg-white pb-[110px] lg:px-[30px] lg:pb-14 lg:pt-[18px]">
      {anillo && hoyAnillo ? <VisorHoy h={hoyAnillo} es={es} onClose={() => setAnillo(false)} /> : null}
      {/* ── Escritorio: volver, fotos y encabezado ── */}
      <div className="hidden lg:block">
        <button type="button" onClick={() => volverDelNegocio(router, f.id, f.lista)} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action">
          <Icon name="chevronLeft" size={16} strokeWidth={2} />{t.back}
        </button>
        {f.pro ? (
          <div className="relative mt-4 grid h-[440px] grid-cols-[2fr_1fr] grid-rows-2 gap-2 overflow-hidden rounded-[24px]">
            {f.video ? <div className="relative row-span-2 overflow-hidden bg-photo-bg-2" data-portada-video=""><VideoPortada src={f.video.src} poster={f.video.poster} es={es} desk onClick={() => verFotos(0)} /></div>
              : <button type="button" aria-label={t.photosAll} onClick={() => verFotos(0)} className="row-span-2 bg-photo-bg-2" style={fondo(f.hero, 800)} />}
            {f.mosaico.map((u, i) => <button key={i} type="button" aria-label={t.photosAll} onClick={() => verFotos(Math.min(i + 1, f.nFotos - 1))} className="bg-photo-bg" style={fondo(u, 360)} />)}
            <button type="button" onClick={() => verFotos()} className="absolute bottom-[18px] right-[18px] flex h-10 items-center gap-2 rounded-xl bg-white px-[15px] text-[13px] font-bold text-ink shadow-[0_10px_24px_-12px_rgba(11,14,18,.6)]">
              <Icon name="image" size={15} />{t.photosAll}
            </button>
          </div>
        ) : (
          <div className="mt-4 h-[300px] rounded-[24px] bg-photo-bg-2" style={fondo(f.hero, 800)} />
        )}
        <div className="mt-7 flex flex-wrap items-end justify-between gap-7">
          <div className="flex min-w-0 items-center gap-[18px]">
            {logo("size-[76px] rounded-[24px] text-[24px]")}
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-[42px] font-extrabold leading-none tracking-[-0.045em]">{f.nombre}</h1>
                {f.verificado && verificado(20)}
              </div>
              <div className="mt-[9px] text-[15px] font-semibold leading-[1.3] text-ink/60">{f.subsLinea}</div>
              <div className="mt-2.5 font-mono text-[12px] font-semibold tracking-[0.06em] text-ink/60">{f.metaD}</div>
              <div className="mt-2.5 flex flex-wrap items-center gap-[9px] text-[14px] font-semibold">
                <span className="size-2 flex-none rounded-full" style={{ background: stDot }} />
                <span className="font-bold" style={{ color: stColor }}>{f.estadoCorto}</span>
                {f.estadoResto && <span className="text-ink/60">{f.estadoResto}</span>}
              </div>
            </div>
          </div>
          {sillaCard && <div className="w-[360px] flex-none self-end">{sillaCard}</div>}
          <div className="flex flex-none gap-2">
            <Button variant={guardado ? "soft" : "secondary"} size="md" icon="heart" onClick={guardar}>{guardado ? t.saved : t.save}</Button>
            <Button variant="secondary" size="md" icon="share" onClick={compartir}>{copiado ? t.copied : t.share}</Button>
            {f.mensajes && <Button variant="secondary" size="md" icon="chat" onClick={() => escribir()}>{t.msg}</Button>}
            {f.telefono && <Button variant="secondary" size="md" icon="phone" onClick={llamar}>{t.call}</Button>}
          </div>
        </div>
        {conTabs ? (
          <div className="mt-[26px] grid"><DesktopTabs items={tabs.map((x) => ({ ...x, icon: null }))} active={tab} onChange={setTab} asideWidth={0} gap={0} /></div>
        ) : (
          <div className="mt-[26px] border-t border-line" />
        )}
      </div>

      {/* ── Teléfono: portada y encabezado ── */}
      <div className="lg:hidden">
        <div className={`relative overflow-hidden bg-photo-bg-2 ${f.pro ? "h-[272px]" : "h-[210px]"}`} style={fondo(f.hero, 540)}>
          {f.video ? <div className="absolute inset-0" data-portada-video=""><VideoPortada src={f.video.src} poster={f.video.poster} es={es} abajo={26} /></div> : null}
          <div className="absolute inset-x-0 top-0 h-[120px] bg-[linear-gradient(180deg,rgba(11,14,18,.55),transparent)]" />
          <button type="button" aria-label={t.back} onClick={() => volverDelNegocio(router, f.id, f.lista)} className="absolute left-4 top-3.5 grid size-[38px] place-items-center rounded-[13px] bg-white/95">
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </button>
          {f.nFotos > 0 && (
            <button type="button" onClick={() => verFotos()} className="absolute bottom-10 right-4 flex items-center gap-[7px] rounded-[10px] bg-ink/70 px-[11px] py-[7px] font-mono text-[10px] font-bold tracking-[0.1em] text-white">
              <Icon name="image" size={13} color="var(--tl-white)" />{t.photoCount}
            </button>
          )}
        </div>
        <div className="relative -mt-[26px] rounded-t-[26px] bg-white px-5 pt-5">
          <div className="flex items-center gap-[13px]">
            {logo("size-[62px] rounded-[18px] text-[19px]")}
            <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
              <div className="flex items-center gap-[7px]">
                <h1 className="text-balance font-display text-[23px] font-extrabold leading-[1.1] tracking-[-0.04em]">{f.nombre}</h1>
                {f.verificado && verificado(17)}
              </div>
              <div className="line-clamp-2 text-[12.5px] font-semibold leading-[1.3] text-ink/60">{f.subsLinea}</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 rounded-[17px] border border-line">
            <div className="flex min-w-0 flex-col items-center gap-[5px] px-1.5 pb-[11px] pt-3 text-center">
              <div className="font-display text-[15px] font-extrabold leading-none tracking-[-0.02em]">{f.s1Estrella && <span className="text-[var(--tl-pro)]">★ </span>}{f.s1}</div>
              <div className="font-mono text-[9.5px] font-semibold leading-[1.25] tracking-[0.06em] text-ink/60">{f.s1Sub}</div>
            </div>
            <div className="flex min-w-0 flex-col items-center gap-[5px] border-l border-line px-1.5 pb-[11px] pt-3 text-center">
              <div className="flex items-center gap-1.5 font-display text-[15px] font-extrabold leading-none tracking-[-0.02em]" style={{ color: stColor }}>
                <span className="size-[7px] flex-none rounded-full" style={{ background: stDot }} />{f.estadoCorto}
              </div>
              <div className="font-mono text-[9.5px] font-semibold leading-[1.25] tracking-[0.06em] text-ink/60">{f.estadoNota}</div>
            </div>
            <button type="button" onClick={llegar} className="flex min-w-0 flex-col items-center gap-[5px] border-l border-line px-1.5 pb-[11px] pt-3 text-center">
              <span className="font-display text-[15px] font-extrabold leading-none tracking-[-0.02em]">{f.dist}</span>
              <span className="font-mono text-[9.5px] font-semibold leading-[1.25] tracking-[0.06em] text-ink/60">{f.ciudad}</span>
            </button>
          </div>
          <div className="mt-3.5 flex gap-[9px]">
            {f.telefono && <div className="flex min-w-0 flex-1"><Button icon="phone" block onClick={llamar}>{t.call}</Button></div>}
            {f.mensajes && <IconButton icon="chat" label={t.msg} onClick={() => escribir()} />}
            <IconButton icon="heart" label={guardado ? t.saved : t.save} active={guardado} onClick={guardar} />
            <IconButton icon="share" label={t.share} onClick={compartir} />
          </div>
          {copiado && <div className="mt-2 text-center text-[12px] font-semibold text-open-text">{t.copied}</div>}
          {sillaCard}
        </div>
        {conTabs ? (
          <div className="mt-[18px] bg-white"><Tabs items={tabs} active={tab} onChange={setTab} /></div>
        ) : (
          <div className="mx-5 mt-[22px] border-t border-line" />
        )}
      </div>

      {/* ── Contenido ── */}
        {tab === "menu" && mn ? (
          <div className="lg:grid lg:items-start lg:gap-12 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0">{fogon ? <div className="mx-5 mt-4 lg:mx-0 lg:mb-6 lg:mt-6">{fogon}</div> : null}<MenuMovil mn={mn} /><MenuDesk mn={mn} unaColumna={false} /><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><PedidoTarjeta mn={mn} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><PedidoTarjeta mn={mn} /></aside>
          </div>
        ) : tab === "svc" && sv ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><SvcTab v={sv} desk={false} /></div><div className="hidden lg:block"><SvcTab v={sv} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><SvcRiel v={sv} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><SvcRiel v={sv} onCta={irSvc} /></aside>
          </div>
        ) : tab === "svc" && ov ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><OfTab v={ov} desk={false} /></div><div className="hidden lg:block"><OfTab v={ov} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><OfRiel v={ov} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><OfRiel v={ov} onCta={irSvc} /></aside>
          </div>
        ) : tab === "svc" && me ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><MeTab v={me} desk={false} /></div><div className="hidden lg:block"><MeTab v={me} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><MeRiel v={me} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><MeRiel v={me} onCta={irSvc} /></aside>
          </div>
        ) : tab === "svc" && pr ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><PrTab v={pr} desk={false} /></div><div className="hidden lg:block"><PrTab v={pr} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><PrRiel v={pr} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><PrRiel v={pr} onCta={irSvc} /></aside>
          </div>
        ) : tab === "svc" && vi ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><ViTab v={vi} desk={false} /></div><div className="hidden lg:block"><ViTab v={vi} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><ViRiel v={vi} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><ViRiel v={vi} onCta={irSvc} /></aside>
          </div>
        ) : tab === "svc" && fv ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><FeTab v={fv} desk={false} /></div><div className="hidden lg:block"><FeTab v={fv} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><FeRiel v={fv} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><FeRiel v={fv} /></aside>
          </div>
        ) : tab === "svc" && iv ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><InmTab v={iv} desk={false} /></div><div className="hidden lg:block"><InmTab v={iv} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><InmRiel v={iv} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><InmRiel v={iv} /></aside>
          </div>
        ) : tab === "svc" && dv ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><DlTab v={dv} desk={false} /></div><div className="hidden lg:block"><DlTab v={dv} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><DlRiel v={dv} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><DlRiel v={dv} /></aside>
          </div>
        ) : tab === "svc" && ins ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><InTab v={ins} desk={false} /></div><div className="hidden lg:block"><InTab v={ins} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><InRiel v={ins} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><InRiel v={ins} /></aside>
          </div>
        ) : tab === "svc" && no ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><NoTab v={no} desk={false} /></div><div className="hidden lg:block"><NoTab v={no} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><NoRiel v={no} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><NoRiel v={no} onCta={irSvc} /></aside>
          </div>
        ) : tab === "svc" && fi ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><FiTab v={fi} desk={false} /></div><div className="hidden lg:block"><FiTab v={fi} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><FiRiel v={fi} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><FiRiel v={fi} onCta={irSvc} /></aside>
          </div>
        ) : tab === "svc" && sa ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><SaTab v={sa} desk={false} /></div><div className="hidden lg:block"><SaTab v={sa} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><SaRiel v={sa} onCta={irSvc} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><SaRiel v={sa} onCta={irSvc} /></aside>
          </div>
        ) : tab === "rsv" && rv ? (
          <div className="pb-[110px] lg:grid lg:items-start lg:gap-12 lg:pb-0 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="min-w-0"><div className="lg:hidden"><RsvTab v={rv} desk={false} /></div><div className="hidden lg:block"><RsvTab v={rv} desk /></div><div className="mt-7 hidden max-w-[520px] lg:max-[1099px]:block"><RsvRiel v={rv} /></div></div>
            <aside className="hidden pt-6 min-[1100px]:sticky min-[1100px]:top-[96px] min-[1100px]:block"><RsvRiel v={rv} /></aside>
          </div>
        ) : tab === "nov" && novedades ? (
          <div className="pb-6 lg:max-w-[680px]"><NovTab v={novedades} logo={f.logo ?? null} sesion={sesion} es={es} onHoras={() => setTab("res")}
            onItem={(id) => {
              // 9n · Una oferta de un producto lleva a su hoja en el mercado (o a la tienda); la de un plato, al menú como siempre.
              if (me) { setTab("svc"); if (id) setTimeout(() => me.abrir(id), 60); return; }
              if (tienda && (tienda.L.length || tienda.V.length)) { setTab("shop"); return; }
              if (!mn) return; setTab("menu"); if (id) setTimeout(() => mn.abrir(id, window.innerWidth >= 1024), 60); }} /></div>
        ) : tab === "shop" && tienda && (tienda.L.length || tienda.V.length || tienda.local?.arts.length) ? (
          <div className="lg:max-w-[980px]"><TiendaTab local={tienda.local} L={tienda.L} V={tienda.V} mia={tienda.mia} auto={f.cat === "NEG-AUTO"} tienda={f.cat === "NEG-TIENDA"} horas={tienda.horas} plan={tienda.plan ?? null} negocio={f.id} es={es} guardados={tienda.g} sesion={sesion} abrirInicial={productoInicial} /></div>
        ) : tab === "evt" && eventos.length && f.pro ? (
          <EventosTab eventos={eventos} es={es} />
        ) : tab === "jobs" && jobs.length ? (
          <div className="pb-6 lg:max-w-[680px]"><JobsTab jobs={jobs} negocio={f.id} sesion={sesion} es={es} /></div>
        ) : tab === "rev" && rs ? (
          <div className="pb-6"><div className="lg:hidden"><ResTab v={rs} desk={false} onMenu={() => setTab("menu")} /></div><div className="hidden lg:block"><ResTab v={rs} desk onMenu={() => setTab("menu")} /></div></div>
        ) : tab === "rel" ? (
          <div className="lg:mt-8">{relacionados}</div>
        ) : (
          <div data-screen-label="Ficha · resumen" className="lg:mt-8 lg:grid lg:items-start lg:gap-12 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
            <div className="flex min-w-0 flex-col gap-0 lg:gap-9">
              {f.quien && <div className="px-5 pt-[18px] lg:hidden">{quien(false)}</div>}
              {f.quien && <div className="hidden lg:block">{quien(true)}</div>}
              <div className="px-5 pt-3.5 lg:hidden">{hoy(false)}</div>
              {ley && <div className="mx-5 mt-3.5 lg:mx-0 lg:mt-0">{ley}</div>}
              {f.conf && (f.conf.garantia || f.conf.l.some((x) => x.estado !== "sin")) && <div className="mx-5 mt-3.5 lg:mx-0 lg:mt-0">{conf}</div>}
              <div className="hidden lg:block">{hoy(true)}</div>
              {fila && <div className="mx-5 mt-3.5 lg:hidden"><FilaTarjeta fila={fila} negocio={f.id} es={es} /></div>}
              {rv && <div className="mx-5 mt-3.5 lg:hidden"><RsvRapida v={rv} onMas={(p, i, h) => { if (p) { rv.setP(p); if (i != null) rv.setI(i); if (h != null) rv.setSel(h); } setTab("rsv"); }} /></div>}
              {oferta && <div className="mx-5 mt-3.5 lg:mx-0 lg:mt-0">{oferta}</div>}
              {(mn && f.pro ? camion : fogon) ? <div className="mx-5 mt-[26px] lg:mx-0 lg:mt-0">{mn && f.pro ? camion /* C-9 · dónde está, también en Resumen */ : fogon}</div> : null}
              {mn && (f.pro || freeOn) && mn.tiles.length > 0 && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><MenuResumen mn={mn} desk={false} onAll={f.pro ? () => setTab("menu") : undefined} /></div>
                  <div className="hidden lg:block"><MenuResumen mn={mn} desk onAll={f.pro ? () => setTab("menu") : undefined} /></div>
                </>
              )}
              {menu && !menu.vacio && !f.pro && !freeOn && (
                <div data-screen-label="Resumen · menú" className="px-5 pt-[26px] lg:px-0 lg:pt-0">
                  <div className={h2}>{es ? "Menú" : "Menu"}</div>
                  <div className="mt-3 rounded-[18px] border border-line px-[15px] py-0.5 lg:grid lg:grid-cols-2 lg:gap-x-8">
                    {menu.secs.flatMap((s) => s.items).map((id) => menu.items[id]!).map((it) => (
                      <div key={it.id} className="flex items-baseline gap-3 border-t border-ink/[.07] py-[13px] first:border-t-0 lg:[&:nth-child(2)]:border-t-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-bold leading-[1.3]">{it.name}</div>
                          {it.desc && <div className="mt-[3px] text-[11.5px] font-medium leading-[1.45] text-ink/60">{it.desc}</div>}
                        </div>
                        <span className="flex-none font-display text-[15px] font-extrabold leading-none tracking-[-0.02em]">{usd(it.cents)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {sv && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><SvcResumen v={sv} desk={false} onAll={verTodos(sv)} /></div>
                  <div className="hidden lg:block"><SvcResumen v={sv} desk onAll={verTodos(sv)} /></div>
                </>
              )}
              {ov && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><OfResumen v={ov} desk={false} onAll={verTodos(ov)} /></div>
                  <div className="hidden lg:block"><OfResumen v={ov} desk onAll={verTodos(ov)} /></div>
                </>
              )}
              {puestos && <div className="px-5 pt-[26px] lg:px-0"><PuestosFicha m={puestos} es={es} sesion={sesion} /></div>}
              {me && !meVacio && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><MeResumen v={me} desk={false} onAll={verTodos(me)} /></div>
                  <div className="hidden lg:block"><MeResumen v={me} desk onAll={verTodos(me)} /></div>
                </>
              )}
              {pr && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><PrResumen v={pr} desk={false} onAll={verTodos(pr)} /></div>
                  <div className="hidden lg:block"><PrResumen v={pr} desk onAll={verTodos(pr)} /></div>
                </>
              )}
              {vi && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><ViResumen v={vi} desk={false} onAll={verTodos(vi)} /></div>
                  <div className="hidden lg:block"><ViResumen v={vi} desk onAll={verTodos(vi)} /></div>
                </>
              )}
              {fv && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><FeResumen v={fv} desk={false} onAll={f.pro && !fv.secs.length ? undefined : verTodos(fv)} /></div>
                  <div className="hidden lg:block"><FeResumen v={fv} desk onAll={f.pro && !fv.secs.length ? undefined : verTodos(fv)} /></div>
                </>
              )}
              {iv && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><InmResumen v={iv} desk={false} onAll={f.pro && !iv.secs.length ? undefined : verTodos(iv)} /></div>
                  <div className="hidden lg:block"><InmResumen v={iv} desk onAll={f.pro && !iv.secs.length ? undefined : verTodos(iv)} /></div>
                </>
              )}
              {dv && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><DlResumen v={dv} desk={false} onAll={f.pro && !dv.secs.length ? undefined : verTodos(dv)} /></div>
                  <div className="hidden lg:block"><DlResumen v={dv} desk onAll={f.pro && !dv.secs.length ? undefined : verTodos(dv)} /></div>
                </>
              )}
              {ins && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><InResumen v={ins} desk={false} onAll={f.pro && !ins.secs.length ? undefined : verTodos(ins)} /></div>
                  <div className="hidden lg:block"><InResumen v={ins} desk onAll={f.pro && !ins.secs.length ? undefined : verTodos(ins)} /></div>
                </>
              )}
              {no && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><NoResumen v={no} desk={false} onAll={f.pro && !no.secs.length ? undefined : verTodos(no)} /></div>
                  <div className="hidden lg:block"><NoResumen v={no} desk onAll={f.pro && !no.secs.length ? undefined : verTodos(no)} /></div>
                </>
              )}
              {fi && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><FiResumen v={fi} desk={false} onAll={verTodos(fi)} /></div>
                  <div className="hidden lg:block"><FiResumen v={fi} desk onAll={verTodos(fi)} /></div>
                </>
              )}
              {sa && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><SaResumen v={sa} desk={false} onAll={verTodos(sa)} /></div>
                  <div className="hidden lg:block"><SaResumen v={sa} desk onAll={verTodos(sa)} /></div>
                </>
              )}
              {rs && (
                <>
                  <div className="px-5 pt-[26px] lg:hidden"><ResResumen v={rs} desk={false} onAll={f.pro ? () => setTab("rev") : undefined} /></div>
                  <div className="hidden lg:block"><ResResumen v={rs} desk onAll={f.pro ? () => setTab("rev") : undefined} /></div>
                </>
              )}
              {fotos && <div className="pt-[26px] lg:pt-0">{fotos}</div>}
              <div className="px-5 pt-[26px] lg:hidden">{horario}</div>
              <div className="px-5 pt-[26px] lg:px-0 lg:pt-0">{comoLlegar}</div>
              {/* 9m · «¿Es tuyo?» (L172): un negocio sin dueño en To'Latino (la página la armó el equipo o un vecino lo recomendó) se reclama desde aquí. */}
              {!f.mensajes ? (
                <div className="px-5 pt-5 lg:px-0">
                  <button type="button" data-es-tuyo={f.id} onClick={() => router.push(`/recuperar/${f.id}`)} className="flex w-full items-center gap-3 rounded-[17px] border border-ink/[.08] bg-paper px-3.5 py-[13px] text-left">
                    <span className="grid size-[42px] flex-none place-items-center rounded-xl bg-[rgba(75,55,245,.1)]"><Icon name="store" size={19} color="var(--tl-action)" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold">{es ? "¿Es tu negocio?" : "Is this your business?"}</span>
                      <span className="mt-1 block text-[12px] font-medium leading-[1.45] text-ink/60">{es ? "Reclámalo gratis: confirmas que es tuyo y lo manejas desde tu panel." : "Claim it for free: confirm it is yours and run it from your dashboard."}</span>
                    </span>
                    <Icon name="chevronRight" size={16} color="rgba(11,14,18,.35)" />
                  </button>
                </div>
              ) : null}
              {preguntas && <div className="px-5 pt-[26px] lg:px-0 lg:pt-0">{preguntas}</div>}
              <div className="px-5 pt-5 lg:px-0 lg:pt-0"><ReportarContenido kind="business" id={f.id} es={es} conSesion={sesion} volver={`/n/${f.id}`} /></div>
            </div>
            <aside className="hidden lg:flex lg:flex-col lg:gap-3.5 min-[1100px]:sticky min-[1100px]:top-[96px]">
              <FilaTarjeta fila={fila} negocio={f.id} es={es} />
              {rv && <RsvRapida v={rv} onMas={(p, i, h) => { if (p) { rv.setP(p); if (i != null) rv.setI(i); if (h != null) rv.setSel(h); } setTab("rsv"); }} />}
              {sv && <SvcRiel v={sv} onCta={irSvc} />}
              {ov && <OfRiel v={ov} onCta={irSvc} />}
              {sa && <SaRiel v={sa} onCta={irSvc} />}
              {pr && <PrRiel v={pr} onCta={irSvc} />}
              {me && !meVacio && <MeRiel v={me} onCta={irSvc} />}
              {fi && <FiRiel v={fi} onCta={irSvc} />}
              {vi && <ViRiel v={vi} onCta={irSvc} />}
              {no && <NoRiel v={no} onCta={irSvc} />}
              {ins && <InRiel v={ins} />}
              {fv && <FeRiel v={fv} />}
              {iv && <InmRiel v={iv} />}
              {dv && <DlRiel v={dv} />}
              {mn && (
                <div data-screen-label="Resumen desktop · pedir" className="rounded-[22px] border border-ink/10 bg-white p-6 shadow-[var(--shadow-float)]">
                  <div className="font-display text-[32px] font-extrabold leading-none tracking-[-0.04em]">{es ? "Desde" : "From"} {usd(mn.m.desde)}</div>
                  <div className="mt-2.5 text-pretty text-[13px] font-medium leading-[1.6] text-ink/60">
                    {sePide ? (mn.m.tarjeta ? (es ? "Pide aquí. Al pagar viene puesta la tarjeta." : "Order here. At checkout your card comes selected.") : mn.est.modes.includes("delivery") ? (es ? "Pide aquí: te lo llevan o pasas a recoger. Pagas en efectivo." : "Order here: delivered or picked up. You pay cash.") : es ? "Pide aquí y pasa a recoger. Pagas en el local." : "Order here and pick it up. You pay at the store.") : (es ? "Llama para pedir o pasa por el local. Pago en el local." : "Call to order or stop by. Pay in store.")}
                  </div>
                  {(f.pro || freeOn) && mn.est.canOrd && (
                    // Panel v2 · svc: «Pickup 25 min» y «Delivery $3».
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {mn.est.modes.includes("pickup") && <Chip variant="slot">{`${es ? "Recoger" : "Pickup"} ${mn.est.readyMin} min`}</Chip>}
                      {mn.est.dlv && mn.est.modes.includes("delivery") && <Chip variant="filter">{`Delivery ${mn.est.dlv.fee ? `$${(mn.est.dlv.fee / 100).toFixed(0)}` : es ? "gratis" : "free"}`}</Chip>}
                    </div>)}
                  <div className="mt-[18px] flex">
                    {sePide ? <Button icon="bag" block onClick={() => (f.pro ? setTab("menu") : document.querySelector('[data-screen-label="Resumen desktop · menú"]')?.scrollIntoView({ behavior: "smooth", block: "center" }))}>{es ? "Pedir" : "Order"}</Button>
                      : f.telefono ? <Button icon="phone" block onClick={llamar}>{t.call}</Button> : null}
                  </div>
                </div>
              )}
              {horario}
            </aside>
          </div>
        )}
      {tab === "rsv" && rv && <RsvBarra v={rv} />}
      {sv && tab !== "svc" && tab !== "shop" && <SvcBarra v={sv} onCta={irSvc} />}
      {sv && <SvcHoja v={sv} />}
      {ov && tab !== "svc" && tab !== "shop" && <OfBarra v={ov} onCta={irSvc} />}
      {ov && <OfHoja v={ov} />}
      {ov && <HojaVehiculo v={ov} />}
      {ov && <HojaCasa v={ov} />}
      {sa && tab !== "svc" && tab !== "shop" && f.pro && <SaBarra v={sa} onCta={irSvc} />}
      {sa && <SaHoja v={sa} />}
      {pr && tab !== "svc" && tab !== "shop" && f.pro && <PrBarra v={pr} onCta={irSvc} />}
      {pr && <PrHoja v={pr} />}
      {vi && tab !== "svc" && tab !== "shop" && <ViBarra v={vi} onCta={irSvc} />}
      {vi && <ViHoja v={vi} />}
      {no && tab !== "svc" && tab !== "shop" && <NoBarra v={no} onCta={irSvc} />}
      {no && <NoHoja v={no} />}
      {ins && tab !== "svc" && tab !== "shop" && <InBarra v={ins} />}
      {ins && <InHoja v={ins} />}
      {fv && tab !== "svc" && tab !== "shop" && <FeBarra v={fv} />}
      {fv && <FeHoja v={fv} />}
      {fv && <FeContacto v={fv} />}
      {iv && tab !== "svc" && tab !== "shop" && <InmBarra v={iv} />}
      {iv && <InmHoja v={iv} sesion={sesion} />}
      {dv && tab !== "svc" && tab !== "shop" && <DlBarra v={dv} />}
      {dv && <DlHoja v={dv} />}
      {fi && tab !== "svc" && tab !== "shop" && <FiBarra v={fi} onCta={irSvc} />}
      {fi && <FiHoja v={fi} />}
      {fi && <FiFecha v={fi} />}
      {me && !meVacio && tab !== "shop" && <MeBarra v={me} onCta={irSvc} />}
      {me && <MeHoja v={me} />}
      {sa && sa.segHoja && <SaSeguro v={sa} />}
      {tab !== "rsv" && mn && !mn.has && (f.pro || freeOn || !mn.canOrd) && (
        <div data-screen-label="Ficha · barra de pedido" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-paper/95 px-5 pb-[22px] pt-[13px] backdrop-blur-[14px] lg:hidden">
          <div className="min-w-0 flex-1">
            <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{es ? "Desde" : "From"} {usd(mn.m.desde)}</div>
            <div className="mt-1.5 truncate font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">
              {!sePide ? aviso : f.pro || mn.est.camion?.solo ? mn.etaCaps : freeOn && mn.m.tarjeta ? `${mn.est.modes.includes("delivery") ? (es ? "DELIVERY O RECOGER" : "DELIVERY OR PICKUP") : es ? "PARA RECOGER" : "PICKUP"} · ${mn.m.efectivo === "siempre" ? (es ? "TARJETA O EFECTIVO" : "CARD OR CASH") : mn.m.efectivo === "recoger" ? (es ? "TARJETA, O EFECTIVO AL RECOGER" : "CARD, OR CASH AT PICKUP") : mn.m.efectivo === "entrega" ? (es ? "TARJETA, O EFECTIVO AL RECIBIR" : "CARD, OR CASH ON DELIVERY") : es ? "PAGAS CON TARJETA" : "PAY BY CARD"}` : freeOn ? (mn.est.modes.includes("delivery") ? (es ? "DELIVERY O RECOGER · PAGAS EN EFECTIVO" : "DELIVERY OR PICKUP · PAY CASH") : es ? "PARA RECOGER · PAGAS EN EL LOCAL" : "PICKUP · PAY AT THE STORE") : (es ? "PAGO EN EL LOCAL" : "PAY IN STORE")}
            </div>
          </div>
          {sePide ? (
            <Button icon="bag" onClick={() => { if (f.pro) return setTab("menu"); const el = document.querySelector('[data-screen-label="Resumen · menú"]'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" }); }}>{es ? "Pedir" : "Order"}</Button>
          ) : f.telefono ? <Button icon="phone" onClick={llamar}>{t.call}</Button> : null}
        </div>
      )}
      {mn && tab !== "rsv" && <MenuCapas mn={mn} nombre={f.nombre} />}
      {entrar ? <HojaEntrar es={es} destino={`/n/${f.id}/pagar`} onClose={() => setEntrar(false)} /> : null}
      {rs && <ResCapas v={rs} />}
      {fallo}
    </div>
  );
}
