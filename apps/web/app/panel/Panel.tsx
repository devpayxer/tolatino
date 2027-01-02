"use client";
import { conVolver, volverA, volviendo } from "@/lib/volver-atras";
import { vencida as busquedaVencida } from "@/app/_buscar/AvisoBusqueda";
import { esFallo, conRed } from "@/lib/con-red";
/* Panel del negocio v2 (To'Latino Panel negocio v2.dc.html): un marco (barra del negocio y pestañas en el teléfono;
   menú de 264 px, contenido y columna de detalle en escritorio) y un renderizador de bloques (@tolatino/ui · panel).
   Cada sección arma su lista de bloques con los datos que ya calculó el servidor; los cambios van por acciones del
   servidor (acciones.ts) y después se vuelve a leer. Aquí solo se muestra. */
import { PRECIO_PRO } from "@/lib/plan";
import { usd } from "@/lib/dinero-comun";
import { ctaPro, siVendePro } from "./pro-cta";
import { useAncho as useAnchoComun } from "@/app/_ancho/Ancho";
import type { AlcPanel } from "@/lib/panel-alcohol";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { useEsteTelefono, type EsteTelefono } from "@/app/_cascara/useEsteTelefono";
import * as UI from "@tolatino/ui";
import { PanelBloques, filasOcupadas, type PanelAccion as Accion, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { apuntarVuelta } from "@/app/_negocio/BarraNegocio";
import { esApp } from "@/lib/nativo/puente";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type ComponentType, type ReactNode } from "react";
import { traducirBorradas } from "@/lib/textos-cuenta";
import type { DatosPanel } from "@/lib/panel";
import { aBase, fmtHora, type DiaPanel } from "@/lib/panel-reglas";
import { QUIEN_BELLEZA } from "@/lib/quien-belleza";
import { juntas, subirFoto } from "@/lib/subir-foto";
import { estado } from "@/lib/tarjeta";
import { sinRed, refrescar } from "@/lib/nativo/senal";
import { vivosBloques } from "./Cocina";
import type { ComidaPanel } from "@/lib/cocina-panel";
import { equipoSalir } from "./acciones-equipo";
import { aboutGuardar, avisoNegocio, cerrarPorHoy, especialAgregar, especialQuitar, feriadoMarcar, fotoQuitar, fotosAgregar, fotosOrden, horarioGuardar, logoPoner, selloCancelar, selloPedir, videoQuitar, type Res } from "./acciones";
import { HojaCierre, useGuardaHorario, type AlGuardar } from "./Cierre";
import { licencias, notaSinPermiso, resumenLicencias } from "./Licencias";
import { confianza, resumenConfianza } from "./Confianza";
import { equipoBloques, equipoDetalle, licenciaDetalle } from "./Equipo";
import { permisosDetalle } from "./EquipoPartes";
import { abre, abreGrupo, GRUPOS_AVISO } from "@/lib/equipo-partes";
import { miCitaDetalle, misCitasBloques, type MiasData } from "./MisCitas";
import { faltaCuenta, subCobros } from "./cobro-espera";
import { especialidadDetalle, faltaEspecialidades } from "./Especialidad";
import { menuBloques, menuDetalle, vendesBloques } from "./Menu";
import { agendaOtroDia, ajusteOtroDia, notaHorarioOtroDia } from "./Apertura";
import { filaFogon, fogonBloques, type FogData } from "./Fogon";
import { filaPasteles, pastelesBloques, type MedData } from "./Pasteles";
import { filaSemana, semanaBloques, type SemData } from "./Semana";
import { camionBloques, filaCamion, type CamData } from "./Camion";
import { agendaBloques, confBloques, filaEncargos, productoEncargo, type EncPanel } from "./Encargos";
import { hoyAyudas, clientesBloques, hoyPedidos, pedidoDetalle, pedidosModBloques, type PedPanel } from "./Pedidos";
import { clientesMesas, clientesTabs, hoyMesas, reservasModBloques, rsvDetalle, type RsvPanel } from "./Reservas";
import { hoyFila } from "./FilaSalud";
import { citaDetalle, citasProximas, clientesCitas, hoyAyudasCitas, hoyCitas, hoyEspera, hoyPlanes, type CitasData } from "./Citas";
import { hoyEmergencias, hoyRespondidas, solicitudDetalle } from "./Solicitudes";
import { hoyPausa, urgenciaCitaBloques } from "./Urgencias";
import { hoyRentas, rentaDetalle } from "./Rentas";
import { apartadoDetalle, hoyApartados } from "./Apartados";
import { hoyMercado, mercadoDetalle, type MercPanel } from "./MercadoPanel";
import { fiestaDetalle, hoyFiestas, type FiesPanel } from "./FiestasReservas";
import { evpAjustes, evpDetalle, hoyEvp, type EvpData } from "./EventoPrivado";
import { hoyViajes, salidaDetalle, viajeDetalle, type ViajesP } from "./ViajesPanel";
import { entregaBloques, entregaMercado } from "./Entrega";
import { enviosSeccion, envioDetalle, repartidorDetalle, sinRepartidorPantalla, type EnvPanel } from "./Envios";
import { cobrosBloques, pausaTraspaso } from "./Cobros";
import { planBloques, type PlanPanel } from "./Plan";
import { MetodoPago } from "../(app)/pago/MetodoPago";
import { useVerificacion } from "../(app)/pago/Verificacion";
import { planSeguir } from "./acciones-cobros";
import { patBloques, patFila, type PatData } from "./Patrocinio";
import type { CobrosPanel } from "@/lib/cobros";
import type { RepCorte, RepPanel } from "@/lib/repartidor";
import { hoyResenas, resenaDetalle, resenasBloques, type ResPanel } from "./ResenasPanel";
import { hoyMensajes, mensajeDetalle, mensajesBloques, type MsjPanel } from "./MensajesPanel";
import { compaBloques, type AutoPanel, type CpaPanel } from "./CompaPanel";
import { citasBloques, modeloDetalle, servicioDetalle, serviciosBloques, sillasBloques } from "./Servicios";
import { citasOficioBloques, herramientaBloques, oficioDetalle, oficiosBloques } from "./Oficios";
import { herramientaSPBloques } from "./SaludPro";
import { herramientaFiestaBloques } from "./Fiestas";
import { herramientaTransBloques } from "./Transporte";
import { filaAhoraBloque, herramientaNocheBloques } from "./Noche";
import { grupoEduDetalle, herramientaEduBloques } from "./Edu";
import { herramientaNinosBloques } from "./Ninos";
import { herramientaDeporteBloques } from "./Deporte";
import { feDetalle, herramientaFeBloques } from "./Fe";
import { herramientaInmBloques, propiedadDetalle, propiedadesBloques } from "./Inmuebles";
import { sinPropiedades } from "@/lib/inmuebles-comun";
import { carroDetalle, herramientaAutosBloques, inventarioBloques } from "./Autos";
import { conInventario } from "@/lib/autos-comun";
import { hoyNoche, nocheDetalle, type NocPanel } from "./NocheReservas";
import { hoyInsc, inscDetalleBloques, inscripcionesBloques, type InsPanel } from "./Inscripciones";
import { actividadBloques } from "./Actividad";
import type { ActividadPanel } from "@/lib/panel-actividad";
import { hoyVis, visDetalleBloques, visitasBloques, type VisP } from "./Visitas";
import { herramientaRetailBloques } from "./Retail";
import { puestosBloques, type PstPanel } from "./Puestos";
import type { HerrRetail } from "@/lib/retail-comun";
import type { OfiPanel } from "@/lib/oficios";
import type { ArtPanel } from "@/lib/rentas";
import { articuloRentaEditor, filasRenta } from "./RentaArticulo";
import { hoyMayoreo } from "./Mayoreo";
import { filaHoyBloques } from "./FilaHoy";
import type { SvcPanel } from "@/lib/servicios";
import { novBloques, novDetalle, type NovData } from "./NovedadesPanel";
import { cupBloques, cupDetalle, hoyCupon, type CupData } from "./CuponesPanel";
import { hoyJobs, jobsBloques, jobsDetalle, type JobsData } from "./JobsPanel";
import type { MenuPanel } from "@/lib/menu";
import { evtBloques, evtDetalle, type EvtData } from "./EventosPanel";
import { PuertaCamaraPanel, PuertaVivo, puertaDetalle } from "./EventosPuerta";
import { PasePanel } from "./PasePanel";
import { CobroTardePanel } from "./CobroTardePanel";
import { RutaVivoPanel } from "./RutaPanel";
import { EscanearCupon } from "./EscanearCupon";
import { EnVivo } from "./EnVivo";
import { useAhora } from "@/lib/ahora";
import dynamic from "next/dynamic";
import type { MenuLimpio } from "@/lib/panel-menu-comun";

import { tec } from "@/lib/tec";
import { DireccionPanel } from "./DireccionPanel";
import { AvisoSoloLectura } from "./AvisoSoloLectura";
import { NotaDelEquipo } from "./NotaDelEquipo";
import { RefrescoVivo } from "@/app/_vivo/RefrescoVivo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoCss } from "@tolatino/ui";
import { confirmaPrecio, type CambioPrecio } from "@/lib/dinero-comun";
const Icon = UI.Icon as ComponentType<any>;
const Button = UI.Button as ComponentType<any>;
const MONO = "'JetBrains Mono',monospace";
// Comida, panel nuevo · las fichas de Clientes, el cierre del día y los informes (cada uno se baja solo en su pantalla).
const ClientesLimpio = dynamic(() => import("./limpio/Clientes")), CierreLimpio = dynamic(() => import("./limpio/Dinero").then((m) => m.CierreDia)), InformesLimpio = dynamic(() => import("./limpio/Dinero").then((m) => m.Informes));
const MarcoLimpio = dynamic(() => import("./limpio/Marco")); // 28 dic (LU) · con su letra, sus iconos y su hoja: solo se baja con el interruptor encendido

export type Ruta = { sec: "pag" | "hoy" | "cli" | "msg" | "mod" | "dlv" | "mas" | "pay" | "evt" | "cpa" | "env" | "citas"; sub: string | null; det: string | null; ver?: "renta" /* panel nuevo · /vendes?ver=renta */ };
type Bi = [string, string];
/* Apartados de Tu página (PARTS del prototipo). Solo los que ya existen: los demás llegan en sus fases (LAUNCH-CHECKLIST). */
export const PARTS: { k: string; icon: string; l: Bi; s: Bi }[] = [
  { k: "hor", icon: "clock", l: ["Horario", "Hours"], s: ["Tu semana, feriados y vacaciones.", "Your week, holidays and time off."] },
  { k: "fotos", icon: "image", l: ["Fotos y portada", "Photos and cover"], s: ["Portada, logo y galería.", "Cover, logo and gallery."] },
  { k: "about", icon: "quote", l: ["Quiénes somos", "About us"], s: ["Tus palabras y lo que hay en tu negocio.", "Your words and what your place offers."] },
  { k: "nov", icon: "news", l: ["Novedades", "Updates"], s: ["Ofertas, avisos y encuestas en tu página.", "Deals, notices and polls on your page."] },
  { k: "cup", icon: "ticket", l: ["Cupones por monedas", "Coupons for coins"], s: ["Lo que das por las monedas de los vecinos; valida su código.", "What you give for neighbors’ coins; validate their code."] },
  { k: "resenas", icon: "star", l: ["Reseñas", "Reviews"], s: ["Lo que dicen tus clientes; respóndeles.", "What clients say; reply to them."] },
  { k: "equipo", icon: "users", l: ["Equipo", "Team"], s: ["Las personas que salen en tu página.", "The people who show on your page."] },
  { k: "dir", icon: "pin", l: ["Dirección y mapa", "Address and map"], s: ["Dónde te encuentran: la dirección y el pin en la puerta.", "Where people find you: the address and the pin at the door."] },
  { k: "ver", icon: "shield", l: ["Verificación y sello", "Verification and badge"], s: ["Teléfono, correo y el sello Verificado.", "Phone, email and the Verified badge."] },
  { k: "lic", icon: "law", l: ["Tus licencias", "Your licenses"], s: ["Los permisos que piden tus servicios y cómo está cada uno.", "The permits your services need and the status of each."] },
  { k: "conf", icon: "shield", l: ["Confianza y garantía", "Trust and warranty"], s: ["La garantía de tu trabajo y lo que declaras: seguro, fianza y licencias.", "Your work warranty and what you declare: insurance, bond and licenses."] },
];
const HECHOS = new Set(PARTS.map((p) => p.k));
/* «Tus licencias» sale en toda categoría que tenga alguna que pedir (lib/panel.ts; CA-7a). */
/* E-2 · Equipo es su propia parte: sin ella no sale su pestaña; y quien solo tiene Equipo no ve las demás. */
const avisosDe = (d: DatosPanel) => (Object.keys(GRUPOS_AVISO) as (keyof typeof GRUPOS_AVISO)[]).filter((k) => d.kind === "owner" || abreGrupo(d.partes, k)) as string[];
const partesDe = (d: DatosPanel) => PARTS.filter((p) => (p.k !== "lic" || !!d.lic) && (p.k !== "conf" || !!d.conf) && abre(d, p.k === "equipo" ? "team" : "page")); // «Confianza y garantía»: solo Hogar (H-3)
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const DIA_L = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOMINGO", "SUNDAY"), E2("LUNES", "MONDAY"), E2("MARTES", "TUESDAY"), E2("MIÉRCOLES", "WEDNESDAY"), E2("JUEVES", "THURSDAY"), E2("VIERNES", "FRIDAY"), E2("SÁBADO", "SATURDAY")]; };
const DIAS: Bi[] = [["Lunes", "Monday"], ["Martes", "Tuesday"], ["Miércoles", "Wednesday"], ["Jueves", "Thursday"], ["Viernes", "Friday"], ["Sábado", "Saturday"], ["Domingo", "Sunday"]];

function useAncho() {
  return useAnchoComun(); // 9c · sin salto al cargar: app/_ancho/Ancho.tsx
}

/* Fecha corta en la zona de la ciudad: «jue 24 sep» / «Thu Sep 24» (prototipo fd). */
export function fechaCorta(iso: string, tz: string, es: boolean) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", day: "numeric", month: "numeric" }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday")), m = Number(g("month")) - 1, d = g("day");
  const dE: Bi[] = [["dom", "Sun"], ["lun", "Mon"], ["mar", "Tue"], ["mié", "Wed"], ["jue", "Thu"], ["vie", "Fri"], ["sáb", "Sat"]];
  return es ? `${dE[dow]![0]} ${d} ${MES(es)[m]!}` : `${dE[dow]![1]} ${MES(es)[m]!} ${d}`;
}

export type Form<T> = { key: string; d: T; dirty: boolean; set: (p: Partial<T>) => void };
export type Sec = { blocks: (Bloque | null)[]; ed: Editor | null; tail?: (Bloque | null)[] };
export type Editor = { F: Form<any>; l: string; valid: boolean; always?: boolean; apply: (d: any, ok?: CambioPrecio[] | null) => Promise<Res>; toast?: string | ((r: any) => string | undefined); onDone?: () => void };
/* CTA-2 · El traspaso del negocio: el pedido en curso (solo su dueño lo recibe) y los envíos al banco que esperan a que el nuevo dueño confirme la cuenta de
   cobro (`suya`: la puede confirmar quien mira; `otra`: además hay otra pausa). */
export type TraspPanel = { t: { estado: "offered" | "accepted"; quien: string | null } | null; pausa: { suya: boolean; banco: string | null; otra: boolean } | null };
/* La pestaña de su página donde se ve lo que se cambia en cada sección (si ese negocio no la tiene, la ficha abre en Resumen). */
const TAB_SUB: Record<string, string> = { hor: "hor", equipo: "staff", resenas: "rev", nov: "nov", jobs: "jobs", reservaciones: "rsv", visitas: "cat", menu: "cat", servicios: "cat", productos: "cat", propiedades: "cat", inventario: "cat", pasteles: "cat", inscripciones: "cat" };
const tabDe = (r: Ruta): string | undefined => r.sec === "evt" ? "evt" : r.sec === "mod" || r.sec === "pag" ? TAB_SUB[r.sub ?? ""] : undefined;
export type Ctx = {
  comida?: ComidaPanel; // panel nuevo · la cocina, las estaciones, el tope y el ticket
  lim?: MenuLimpio; consulta?: string; // 28 dic (LU) · el panel nuevo: su menú, y la consulta de la dirección. Sin `lim`, el panel de siempre
  pst?: PstPanel; // P-3 · Panel › Puestos del mercado de agricultores
  tel: EsteTelefono;
  d: DatosPanel; es: boolean; E2: (a: string, b: string) => string; desk: boolean; w: number; detCol: boolean;
  go: (sec: Ruta["sec"], sub?: string | null) => void; det: (id: string, enSuLugar?: boolean) => void; closeDet: () => void; ruta: Ruta;
  verPagina: (tab?: string) => void; // 27 dic · su página, en la pestaña de lo que está cambiando (y de vuelta a esta sección)
  toast: (t: string) => void; run: (f: () => Promise<Res>, ok?: string | ((r: any) => string | undefined), after?: (r: any) => void) => Promise<boolean>;
  guardaHorario: AlGuardar; // CIT-3 · como run, para lo que escribe un horario: con reservas dentro abre la hoja (Cierre.tsx)
  vendido?: number | null; // AUT-83 · centavos cerrados hoy (Hoy, con «Hoy y pedidos»)
  porCerrar?: number; // CIT-3 · reservas por decidir (Hoy)
  porOtra?: boolean; // Belleza pieza A · alguna no es por el horario (quién la tiene, el servicio, el módulo…)
  form: <T>(key: string, base: T) => Form<T>; ui: Record<string, any>; setUi: (p: Record<string, any> | ((z: Record<string, any>) => Record<string, any>)) => void; pending: boolean;
  pickFiles: (multi: boolean, cb: (f: File[]) => void, accept?: string) => void; modoPruebas: boolean; menu?: MenuPanel;
  /* 8i · ¿Se puede comprar Pro aquí? En la web sí; dentro de las apps de las tiendas, no (Apple 3.1.3(f), Pagos de Google; guardián
     sinCompraDigitalEnApp): ningún botón ni enlace para comprarlo, solo el estado del plan. Lo decide el servidor (lib/tiendas/reglas.ts). */
  compraPro: boolean;
  /* C-002 / C-003 · 3-D Secure al comprar un patrocinio: si el servidor contestó `verificar`, abre la hoja del banco y, al confirmar, `luego` vuelve
     a mandar lo mismo con la misma clave (como «Volver a Pro»). true = había que verificar (no se muestra el error de siempre). */
  ver: (r: unknown, luego: () => void) => boolean;
  ahora: number; // 9b-1 · el «ahora» de los tiempos relativos (lib/ahora.tsx)
  env?: EnvPanel | null; // 9w-con · Panel › Envíos (solo con reparto.envios encendido en la ciudad)
  alc?: AlcPanel | null; // 9al-7 · el alcohol del negocio (Entrega, artículo, pedido para recoger y Cobros)
  notaEq?: import("@/lib/nota-negocio").NotaNegocio | null; act?: ActividadPanel | null; ped?: PedPanel; enc?: EncPanel; fog?: FogData /* F-3 · el Fogón */; med?: MedData /* C-7c · pasteles a la medida */; sem?: SemData /* C-10 · comida por semana */; cam?: CamData /* C-9 · las paradas del camión */; cobros0?: import("./CobroTardePanel").CobrosUi | null /* cobros en efectivo que subieron tarde, con la pantalla */; rsv?: RsvPanel; res?: ResPanel; nov?: NovData; cup?: CupData; jobs?: JobsData; cob?: CobrosPanel; reps?: RepPanel[]; corte?: RepCorte[]; plan?: PlanPanel; pat?: PatData; patRes?: { hasta: string; estado: string } | null; msj?: MsjPanel; svc?: SvcPanel; citas?: CitasData; mias?: MiasData; ofi?: OfiPanel; ret?: HerrRetail; mped?: MercPanel; fies?: FiesPanel; via?: ViajesP; noc?: NocPanel; ins?: InsPanel; vis?: VisP; evt?: EvtData; evp?: EvpData; arts?: ArtPanel[]; nav: (href: string) => void; trasp?: TraspPanel | null; cpa?: CpaPanel | null; cpaAuto?: AutoPanel | null;
};

function PanelBase({ comida, lim, trasp = null, notaEq, vendido, porCerrar, porOtra, pst, enc, fog, med, sem, cam, cobros0, act, cpa, cpaAuto, d, lang, ruta, modoPruebas, compraPro, menu, ped, rsv, res, nov, cup, jobs, cob, reps, corte, plan, pat, patRes, msj, svc, citas, mias: misC, ofi, ret, mped, fies, via, noc, ins, vis, evt, evp, arts, env, alc, enVivo }: { comida?: ComidaPanel; lim?: MenuLimpio; trasp?: TraspPanel | null; notaEq?: import("@/lib/nota-negocio").NotaNegocio | null; vendido?: number | null; porCerrar?: number; porOtra?: boolean; pst?: PstPanel; enVivo?: boolean; enc?: EncPanel; fog?: FogData; med?: MedData; sem?: SemData; cam?: CamData; cobros0?: import("./CobroTardePanel").CobrosUi | null; act?: ActividadPanel | null; alc?: AlcPanel | null; cpa?: CpaPanel | null; cpaAuto?: AutoPanel | null; d: DatosPanel; lang: "es" | "en"; ruta: Ruta; modoPruebas: boolean; compraPro: boolean; menu?: MenuPanel; ped?: PedPanel; rsv?: RsvPanel; res?: ResPanel; nov?: NovData; cup?: CupData; jobs?: JobsData; cob?: CobrosPanel; reps?: RepPanel[]; corte?: RepCorte[]; plan?: PlanPanel; pat?: PatData; patRes?: { hasta: string; estado: string } | null; msj?: MsjPanel; svc?: SvcPanel; citas?: CitasData; mias?: MiasData; ofi?: OfiPanel; ret?: HerrRetail; mped?: MercPanel; fies?: FiesPanel; via?: ViajesP; noc?: NocPanel; ins?: InsPanel; vis?: VisP; evt?: EvtData; evp?: EvpData; arts?: ArtPanel[]; env?: EnvPanel | null }) {
  const ahora = useAhora(); // 9b-1 · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx)
  const es = lang === "es", E2 = useCallback((a: string, b: string) => dosIdiomas(es, a, b), [es]), yaSeVe = E2("Guardado · ya se ve en tu página", "Saved · it shows on your page now");
  const ruteador = useRouter(), router = useMemo(() => conVolver(ruteador), [ruteador]), path = usePathname(), sp = useSearchParams();
  const [pending, start] = useTransition();
  // Los botones de fila se sueltan con la lista ya repintada (el refresco va en la misma transición), o si el servidor falló o no contestó (conRed, 30 s, con su aviso).
  useLayoutEffect(() => { filasOcupadas(pending); return () => filasOcupadas(false); }, [pending]);
  // 9dd-6 · «Lo lleva DoorDash» en vivo: mientras el viaje sigue, el detalle del pedido se vuelve a leer cada 15 s (y solo con la pantalla a la vista).
  const driveVivo = !!ped?.det?.drive?.vivo;
  useEffect(() => { if (!driveVivo) return; const t = setInterval(() => { if (document.visibilityState === "visible") refrescar(router); }, 15_000); return () => clearInterval(t); }, [driveVivo, router]);
  const filaVivo = !!citas?.fila; // DO-4 · la fila de hoy se lee otra vez cada 15 s, con la pantalla a la vista
  useEffect(() => { if (!filaVivo) return; const t = setInterval(() => { if (document.visibilityState === "visible") refrescar(router); }, 15_000); return () => clearInterval(t); }, [filaVivo, router]);
  // C-11a · Con gente en la fila de hoy, Hoy se vuelve a leer cada 15 s: alguien se anota, contesta «Voy» o se va.
  const filaViva = !!rsv?.fila && (rsv.fila.filas.length > 0 || (rsv.fila.on && rsv.fila.abierto)) && ruta.sec === "hoy";
  useEffect(() => { if (!filaViva) return; const t = setInterval(() => { if (document.visibilityState === "visible") refrescar(router); }, 15_000); return () => clearInterval(t); }, [filaViva, router]);
  // 17 · El último negocio que usó: al abrir el panel y al cambiar de sección, nunca cuando la pantalla se lee sola (app/api/panel/abierto).
  useEffect(() => { if (d.soloVer) return; try { navigator.sendBeacon?.("/api/panel/abierto", new Blob([JSON.stringify({ negocio: d.id })], { type: "application/json" })); } catch { /* sin red: no se insiste */ } }, [d.id, d.soloVer, ruta.sec]);
  // E-6 · Mis citas abierta: al volver a la pantalla y cada 15 s se lee otra vez, para que una cita que ya no es suya no se quede pintada.
  const miasVivo = ruta.sec === "citas";
  useEffect(() => { if (!miasVivo) return; const v = () => { if (document.visibilityState === "visible") refrescar(router); }, t = setInterval(v, 15_000); document.addEventListener("visibilitychange", v); return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); }; }, [miasVivo, router]);
  // 9n-4 · «Volver a Pro» con 3-D Secure: la hoja del banco se abre aquí, en Tu plan (como en el checkout).
  const V = useVerificacion(es, plan?.modo === "apagado" ? null : plan?.modo, plan?.pk);
  // C-002 / C-003 · La misma hoja del banco al comprar un patrocinio (Cobros y plan › Patrocinio, o Eventos › el evento › Patrocinar).
  const patPago = pat ?? evt?.pat ?? null;
  const VP = useVerificacion(es, patPago && patPago.modo !== "apagado" ? patPago.modo : null, patPago?.pk);
  const w = useAncho(), desk = w >= 1024;
  const [forms, setForms] = useState<Record<string, any>>({});
  const [ui, setUiS] = useState<Record<string, any>>({ dayOpen: -1, gSel: -1, sheet: null, allTasks: false, ...(sp.get("v") === "hrs" ? { mv: "hrs" } : {}) }); // ?v=hrs: Menú abre en Horarios
  // 9b-1 · También con una función (sobre lo ÚLTIMO que hay, no sobre lo que había al dibujar): dos cambios seguidos a la misma lista (escribir
  // el precio y tocar «Mano de obra +») no se pisan.
  const setUi = useCallback((p: Record<string, any> | ((z: Record<string, any>) => Record<string, any>)) => setUiS((z) => ({ ...z, ...(typeof p === "function" ? p(z) : p) })), []);
  const conVer = !!lim;
  const [toastT, setToastT] = useState<string | null>(null);
  const tt = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toast = useCallback((t: string) => { if (tt.current) clearTimeout(tt.current); setToastT(t); tt.current = setTimeout(() => setToastT(null), conVer && t === yaSeVe ? 6000 : 2600); }, [yaSeVe, conVer]); // con «Ver» (panel nuevo), tiempo de tocarlo
  const base = `/panel/${d.id}`;
  // 9n-23 · Vista del equipo (solo lectura, d.soloVer lo decide el servidor): toda navegación dentro de este panel lleva ?equipo=1 (sin eso, la página
  // pide ser del negocio y dice «Sin acceso»). ?det= y cerrar el detalle ya conservan los parámetros de la dirección.
  const soloVer = d.soloVer;
  const conEq = useCallback((h: string) => (soloVer && (h === base || h.startsWith(`${base}/`) || h.startsWith(`${base}?`)) && !/[?&]equipo=1(&|$)/.test(h) ? `${h}${h.includes("?") ? "&" : "?"}equipo=1` : h), [soloVer, base]);
  const url = (sec: Ruta["sec"], sub?: string | null) => (lim && sec === "pag" && !sub ? `${base}/pagina` : sec === "hoy" ? `${base}/hoy${lim && sub ? `/${sub}` : ""}` : sec === "cli" ? `${base}/clientes` : sec === "citas" ? `${base}/citas` : sec === "msg" ? `${base}/mensajes` : sec === "dlv" ? `${base}/entrega` : sec === "env" ? `${base}/envios${sub ? `/${sub}` : ""}` : sec === "pay" ? `${base}/cobros${sub ? `/${sub}` : ""}` : sec === "mas" ? `${base}/mas` : sec === "cpa" ? `${base}/compa` : sec === "evt" ? `${base}/eventos` : sec === "mod" ? `${base}/vendes${sub ? `/${sub}` : ""}` : sub ? `${base}/pagina/${sub}` : base);
  const go = useCallback((sec: Ruta["sec"], sub?: string | null) => {
    setForms({}); setUi({ dayOpen: -1, gSel: -1, sheet: null, cierre: null, resolver: false });
    router.push(conEq(url(sec, sub ?? null)));
    if (!desk) window.scrollTo({ top: 0 });
  }, [router, desk, conEq]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 28 dic (LU) · Panel nuevo: a una dirección de su menú (relativa al panel), como `go`. */
  const irA = useCallback((a: string) => { setForms({}); setUi({ dayOpen: -1, gSel: -1, sheet: null, cierre: null, resolver: false, apaga: null }); router.push(conEq(`${base}${a}`)); if (!desk) window.scrollTo({ top: 0 }); }, [router, desk, conEq, base, setUi]);
  const det = useCallback((id: string, enSuLugar = false) => { const q = new URLSearchParams(sp.toString()); q.set("det", id); if (enSuLugar) router.replace(`${path}?${q}`, { scroll: false }); else router.push(`${path}?${q}`, { scroll: !desk }); }, [router, path, sp, desk]);
  const nav = useCallback((href: string) => router.push(conEq(href), { scroll: false }), [router, conEq]);
  /* 27 dic · Con el panel nuevo, salir a To'Latino o a su página, en la misma pestaña. Con algo sin guardar no se sale: se perdería, y en su página tampoco se vería. La vista del
     equipo y la app Negocios (que no abre la de vecinos) la abren aparte, como antes. */
  const sinGuardar = () => { if (!edRef.current) return false; toast(dosIdiomas(lang === "es", "Tienes cambios sin guardar. Guárdalos o descártalos primero.", "You have unsaved changes. Save or discard them first.")); return true; };
  const verPagina = useCallback((tab?: string) => {
    const h = `/n/${d.id}${tab ? `?tab=${tab}` : ""}`;
    if (!soloVer && d.adm.status !== "active") { toast(dosIdiomas(lang === "es", "Tu página no se ve ahora. Mira el aviso en «Tu página».", "Your page is not visible right now. See the notice in “Your page”.")); return; }
    if (soloVer || esApp()) { window.open(h, "_blank", "noopener"); return; }
    if (sinGuardar()) return;
    apuntarVuelta(); router.push(h);
  }, [router, d.id, d.adm.status, soloVer, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const verApp = () => { if (soloVer) { nav("/"); return; } if (sinGuardar()) return; apuntarVuelta(); router.push("/"); };
  const vencio = !!sp.get("bv");
  useEffect(() => { if (vencio) toast(busquedaVencida(lang === "es")); }, [vencio]); // eslint-disable-line react-hooks/exhaustive-deps -- S-75: la búsqueda de la dirección ya no abre
  const closeDet = useCallback(() => { setForms((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith("det:")))); const q = new URLSearchParams(sp.toString()); q.delete("det"); volverA(router, q.size ? `${path}?${q}` : path, { scroll: false }); }, [router, path, sp]);
  // 21 nov · Devuelve si se guardó (true) o no (false), para el paso que guarda en el servidor en cada toque (pasoSrv en packages/ui): manda el
  // siguiente toque cuando este terminó y vuelve al valor del servidor si dijo que no. Quien no lo espera lo ignora, como antes.
  const run = useCallback((f: () => Promise<Res>, ok?: string | ((r: any) => string | undefined), after?: (r: any) => void): Promise<boolean> => new Promise<boolean>((fin) => {
    // QA2 · Sin red, una acción del servidor hacía que Next recargara la página entera (se pierde lo escrito y queda en blanco): se avisa antes de llamarla.
    if (sinRed()) { toast(dosIdiomas(lang === "es", "Sin conexión. No se guardó nada: lo que escribiste sigue aquí.", "No connection. Nothing was saved: what you typed is still here.")); fin(false); return; }
    start(async () => {
      filasOcupadas(true); // corre en el mismo toque: el segundo puede llegar antes de que se pinte
      let bien = false;
      try {
        const r = await conRed(f);
        // Un fallo de red no refresca: con la señal a medias, el refresco recargaría la página entera y se perdería lo escrito.
        if (esFallo(r)) { toast(r.msg[lang]); return; }
        // Si no se pudo (p. ej. «ya la tomó otro negocio», «esta cita ya cambió»), la pantalla se pone al día igual:
        // lo escrito no se pierde (vive en el cliente) y lo que cambió en el servidor se ve.
        // 9n-23 · En la vista del equipo todo cambio lo rechaza el servidor (las acciones piden ser del negocio): se dice así, con su mensaje.
        if (!r.ok) { toast(soloVer ? `${dosIdiomas(lang === "es", "Solo lectura: no se guardó nada", "Read only: nothing was saved")} · ${r.mensaje[lang]}` : r.mensaje[lang]); refrescar(router); return; }
        const t = r.escoger && r.aviso ? r.aviso[lang] : typeof ok === "function" ? ok(r) : ok;
        if (t) toast(t);
        after?.(r);
        if (r.escoger) { setUi({ espPub: r.escoger }); det(`esp:${r.escoger}`); } // S-91 · quedó guardado sin salir: se escoge su especialidad ahora
        refrescar(router);
        bien = true;
      } finally { fin(bien); }
    });
  }), [lang, router, toast, soloVer, det, setUi]);
  const guardaHorario = useGuardaHorario(run, setUi);
  const form = useCallback(<T,>(key: string, b: T): Form<T> => {
    const cur = (forms[key] as T | undefined) ?? b;
    return { key, d: cur, dirty: forms[key] !== undefined && JSON.stringify(cur) !== JSON.stringify(b), set: (p) => setForms((z) => ({ ...z, [key]: { ...((z[key] as T | undefined) ?? b), ...p } })) };
  }, [forms]);
  const edRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null), fileCb = useRef<((f: File[]) => void) | null>(null);
  const pickFiles = useCallback((multi: boolean, cb: (f: File[]) => void, accept = "image/*") => { const el = fileRef.current; if (!el) return; el.multiple = multi; el.accept = accept; el.value = ""; fileCb.current = cb; el.click(); }, []);

  const hasDet = !!ruta.det, detCol = desk && w >= 1200 && hasDet;
  const [avisoH, setAvisoH] = useState(0);
  const avisoRef = useCallback((el: HTMLDivElement | null) => { if (!el || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(() => setAvisoH(el.offsetHeight)); ro.observe(el); }, []);
  // 8c · «Avisos del panel en este teléfono» (Más › Tus apps).
  const tel = useEsteTelefono(es, toast);
  // Lo que enseña la hoja de Pro es lo que se manda (planSeguir lo compara): con Pro al día o fallido, lo de su próximo cobro; si no, el precio del ciclo que elige.
  const hojaCents = !plan ? 0 : plan.plan.st === "pro" ? plan.plan.cobro : plan.plan.precios[(ui.planHoja as { ciclo?: "month" | "year" } | null)?.ciclo ?? "month"], hojaPro = usd(hojaCents);
  const ctx: Ctx = { comida, lim, consulta: lim ? `?${sp}` : undefined, guardaHorario, vendido, porCerrar, porOtra, pst, act, ahora, d, es, E2, desk, w, detCol, go, det, closeDet, ruta, verPagina, toast, run, form, ui, setUi, pending, pickFiles, modoPruebas, compraPro: compraPro && abre(d, "pay") /* E-5 · «Ver Pro» solo a quien puede abrir Cobros y plan */, ver: VP.pide, menu, ped, enc, fog, med, sem, cam, cobros0, rsv, res, nov, cup, jobs, cob, reps, corte, plan, pat, patRes, msj, svc, citas, mias: misC, ofi, ret, mped, fies, via, noc, ins, vis, evt, evp, arts, env, alc, nav, cpa, cpaAuto, tel, trasp };

  // Secciones → bloques. El editor activo (si hay) pone «Guardar» (acts en escritorio, barra fija en el teléfono).
  const S = useMemo(() => conVuelta(secciones(ctx)), [ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  const D = useMemo(() => (ruta.det ? conVuelta(detalle(ctx)) : null), [ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  // 9m · Mensajes abiertos: lo nuevo llega EN VIVO (RefrescoVivo, abajo: el aviso del SSE propio → la página se pone al día); ya no se pregunta cada
  // 5 segundos (guardián mensajesEnVivo). Lo escrito en el campo no se pierde (el formulario vive en el estado de la pantalla).
  const ed = (D?.ed ?? (desk || !ruta.det ? S.ed : null)) ?? null;
  edRef.current = !!(ed?.F.dirty || S.ed?.F.dirty); // al dibujar, no después: tocar «Ver mi página» justo tras escribir también lo ve
  const commit = (e: Editor | null) => { if (e) manda(e, null); };
  const manda = (e: Editor, ok: CambioPrecio[] | null) => { const k = e.F.key; guardaHorario(async () => e.apply(e.F.d, ok).then((r) => confP(e).con(async () => r)), (r) => (r?.aviso ? E2(r.aviso.es, r.aviso.en) : typeof e.toast === "function" ? e.toast(r) : e.toast ?? yaSeVe), (r) => { setForms((z) => { const n = { ...z }; delete n[k]; return n; }); if (!r?.escoger) e.onDone?.(); /* S-91 · lo que sigue es la hoja de su especialidad, no la lista */ }); };
  // Un precio ya guardado que cambia diez veces o más: antes de guardar se enseña el antes y el después (el servidor lo pide; lib/dinero-comun).
  const confP = (e: Editor) => confirmaPrecio(E2, { estado: ui.cpEd, poner: (x) => setUi({ cpEd: x }), huella: `${e.F.key}:${JSON.stringify(e.F.d)}` });
  const pide = (e: Editor | null): Bloque[] => (e ? confP(e).bloques(() => manda(e, (ui.cpEd as { L?: CambioPrecio[] } | undefined)?.L ?? null)) : []);
  const discard = (e: Editor | null) => { if (!e) return; const k = e.F.key; setForms((z) => { const n = { ...z }; delete n[k]; return n; }); if (!desk && ruta.det) closeDet(); };
  const edActs = (e: Editor | null): Bloque | null => e && desk ? { type: "acts", pt: "6px", items: ([{ l: e.l, v: "primary", icon: "check", off: soloVer || !(e.F.dirty || e.always) || !e.valid || pending, onClick: () => commit(e) }] as Accion[]).concat(e.F.dirty ? [{ l: E2("Descartar", "Discard"), v: "secondary", icon: null, off: false, onClick: () => discard(e) }] : []) } : null;
  const mainBlocks: (Bloque | null)[] = !desk && ruta.det && D ? [...D.blocks, ...pide(D.ed), edActs(D.ed), ...(D.tail ?? [])] : [...S.blocks, ...pide(S.ed), edActs(S.ed), ...(S.tail ?? [])];
  const detBlocks: (Bloque | null)[] = D ? [...D.blocks, ...pide(D.ed), edActs(D.ed), ...(D.tail ?? [])] : [];
  const showSave = !desk && !!ed && (ed.F.dirty || !!ed.always) && !soloVer; // 9n-23 · sin barra de «Guardar» en la vista del equipo
  // 24 dic · La nota de lo que falta (`falta`) iba al final de los bloques: en el teléfono «Guardar» salía apagado y el porqué quedaba fuera de la pantalla. Con
  // «Guardar» apagado va en su barra, encima del botón, y no se repite arriba. En computadora se queda donde está: el botón va justo debajo.
  const porQue = showSave && ed && !ed.valid ? mainBlocks.filter((b) => b?.type === "note" && b.falta) : [];
  const sinFalta = (L: (Bloque | null)[]) => (porQue.length ? L.filter((b) => !porQue.includes(b)) : L);
  const modalOpen = ui.sheet === "biz" || (desk && w < 1200 && hasDet && !!D);

  const st = d.st, stFg = st.open ? "var(--tl-open-text)" : "var(--tl-danger)", stDot = st.open ? "var(--tl-open)" : "var(--tl-danger)";
  const bz = { ph: d.ph ? `url("${d.ph}")` : "", ini: d.ph ? "" : d.name.slice(0, 1), stL: st.text.toUpperCase() };
  // PERM · Lo que esta persona abre (el servidor ya decidió d.partes; el dueño tiene «all»). Las cifras de arriba y los enlaces de cada parte salen
  // solo con su parte: sin «Tu página» ni las cifras ni Tu página / Horario / Fotos; sin «Hoy y pedidos» ni Hoy, ni Clientes, ni la campana
  // (guardián panelPartesSinFuga). El servidor tampoco las manda (lib/panel.ts, datosPanel).
  const tiene = (p: string) => d.kind === "owner" || d.partes.includes("all") || d.partes.includes(p);
  const pagina = tiene("page"), hoyP = (d.sells || d.mods.includes("renta")) && tiene("ord"), mias = d.partes.includes("own"); // E-6 · «mias»: solo quien no lleva «Hoy y pedidos» · S-86 · en un negocio que solo renta, «La recogió» y «La devolvió» se marcan en Hoy
  const cadaDia = d.sells || d.mods.includes("renta");
  const kpis = !pagina ? [] : [
    { v: d.kpis.views7.toLocaleString("en-US"), k: E2("VISTAS · 7 D", "VIEWS · 7 D") },
    { v: String(d.kpis.contacts7), k: E2("CONTACTOS", "CONTACTS") },
    { v: String(d.fuerza.sc), k: E2("FUERZA", "STRENGTH"), onClick: () => go("pag") },
  ];
  const sec = ruta.sec, h1 = desk ? 28 : 24;
  const navIt = (on: boolean, icon: string, l: string, onClick: () => void, side = false) => (
    <span role="link" onClick={onClick} {...tec(onClick)} style={{ display: "flex", alignItems: "center", gap: side ? 9 : 10, padding: side ? "7px 8px" : "9px 10px", borderRadius: side ? 10 : 11, background: on ? "rgba(75,55,245,.08)" : "transparent", cursor: "pointer" }}>
      <Icon name={icon} size={side ? 15 : 16} color={on ? "var(--tl-ink)" : side ? "rgba(11,14,18,.7)" : "rgba(11,14,18,.66)"} />
      <span style={{ flex: 1, minWidth: 0, font: `${on ? 800 : side ? 600 : 700} ${side ? 12.5 : 13}px Manrope,sans-serif`, color: on ? "var(--tl-ink)" : side ? "rgba(11,14,18,.7)" : "rgba(11,14,18,.66)" }}>{l}</span>
    </span>);
  const vende = tiene("cat");
  // Cobros y plan (DASH-COBROS): solo el dueño (toca dinero). Comida: cobros con tarjeta y plan; el resto: su plan.
  const cobra = d.kind === "owner" || d.partes.includes("all") || d.partes.includes("pay");
  // Entrega (Panel v2 · hasDlv): con Pedidos en línea encendido y permiso de Entrega.
  const entrega = (d.cat === "NEG-FOOD" || d.cat === "NEG-MERC") && d.mods.includes("pedidos") && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("dlv")); // 9n · el mercado también: sus repartidores
  // Mensajes (2p): el dueño o quien tenga Mensajes en el equipo.
  const msgs = d.kind === "owner" || d.partes.includes("all") || d.partes.includes("msg");
  // Eventos (DASH-EVENTOS, 6a): el dueño o quien tenga la parte «evt» del equipo. 6b: solo donde el módulo aplica (su categoría admite
  // Eventos en el Catálogo del Super Admin); el interruptor del negocio y la pausa de To'Latino deciden si sus eventos salen.
  const evts = d.evtAplica && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("evt"));
  const mnav = [...(pagina ? [{ k: "pag", l: E2("Tu página", "Your page"), icon: "store" }] : []), ...(hoyP ? [{ k: "hoy", l: E2("Hoy", "Today"), icon: "home" }, { k: "cli", l: E2("Clientes", "Clients"), icon: "users" }] : []), ...(mias ? [{ k: "citas", l: E2("Mis citas", "My bookings"), icon: "calendar" }] : []), ...(msgs ? [{ k: "msg", l: E2("Mensajes", "Messages"), icon: "chat" }] : []), ...(vende && !d.sells ? [{ k: "mod", l: E2("Lo que vendes", "What you sell"), icon: "grid" }] : []), ...(evts && !(d.sells && vende) ? [{ k: "evt", l: E2("Eventos", "Events"), icon: "ticket" }] : []),
    // E-5 · Quien lleva pocas partes tiene en la barra también Entrega y Cobros: su trabajo del día no queda escondido en Más (quien es dueño, como siempre).
    ...(d.kind !== "owner" && !pagina && !hoyP ? [...(vende && d.sells ? [{ k: "mod", l: E2("Lo que vendes", "What you sell"), icon: "grid" }] : []), ...(entrega ? [{ k: "dlv", l: E2("Entrega", "Delivery"), icon: "truck" }] : []), ...(cobra ? [{ k: "pay", l: E2("Cobros", "Payouts"), icon: "card" }] : [])] : []),
    // 7e · Más (El Compa, Ayuda, Ayuda y Soporte) para todo miembro del panel, también sin «Lo que vendes».
    { k: "mas", l: E2("Más", "More"), icon: "grid" }];
  const mtabs = new Set(mnav.map((n) => n.k));
  // 7e · El Compa (DASH-COMPA) en TU NEGOCIO, para todo miembro: solo explica y lleva a lo que esa persona puede abrir.
  const cpaIt = navIt(sec === "cpa", "help", "El Compa", () => go("cpa"));
  const miasIt = mias ? navIt(sec === "citas", "calendar", E2("Mis citas", "My bookings"), () => go("citas")) : null; // E-6
  const avatar = (n: number) => <span style={{ width: n, height: n, borderRadius: 12, backgroundImage: fotoCss(bz.ph, n), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 13px/1 Sora,sans-serif", flex: "none" }}>{bz.ini}</span>;
  const estadoL = (sz: number, ls: string) => <span style={{ display: "flex", alignItems: "center", gap: 5, font: `700 ${sz}px ${MONO}`, letterSpacing: ls, color: stFg }}><span style={{ width: 6, height: 6, borderRadius: 99, background: stDot }} />{bz.stL}</span>;

  const bizBlocks: Bloque[] = [
    { type: "head", t: E2("Tus negocios", "Your businesses"), s: E2("Cambia de negocio sin salir del panel.", "Switch business without leaving the dashboard.") },
    { type: "rows", items: d.negocios.map((n): Fila => ({
      img: n.foto ? `url("${n.foto}")` : undefined, imgIni: n.foto ? undefined : n.name.slice(0, 1), t: n.name,
      s: n.trial?.on ? E2(`Pro · prueba · quedan ${n.trial.left} d`, `Pro · trial · ${n.trial.left} d left`) : n.plan === "pro" ? "Pro" : "Free",
      tag: n.id === d.id ? E2("AHORA", "CURRENT") : null, tone: "action", onClick: () => { setUi({ sheet: null }); if (n.id !== d.id) router.push(`/panel/${n.id}`); } })) },
    // 27 dic · El camino de vuelta: usar To'Latino como vecino. En la app Negocios no sale (esa app no abre la de vecinos).
    ...(esApp() || soloVer ? [] : [{ type: "rows", items: [{ icon: "home", t: E2("Usar To’Latino como vecino", "Use To’Latino as a neighbor"), s: E2("Pide, reserva y ve la Comunidad con tu cuenta.", "Order, book and see the Community with your account."), onClick: () => router.push("/") }] } as Bloque]),
  ];

  // Lo que va detrás de la pantalla (lo que llega en vivo y las hojas), igual en los dos marcos.
  const cola1 = (<>
      {/* 9n-23 · En la vista del equipo no se abre nada en vivo: esas rutas piden ser del negocio (se ve lo de la carga de la página). */}
      {!soloVer && ruta.det?.startsWith("door:") && evt?.puerta?.fecha ? <PuertaVivo negocio={d.id} fecha={evt.puerta.fecha} /> : null}
      {!soloVer && ruta.det?.startsWith("ped:") && /^\d{1,12}$/.test(ruta.det.slice(4)) ? <RutaVivoPanel negocio={d.id} numero={ruta.det.slice(4)} setUi={setUi} /> : null}
      {/* 9n · El envío del mercado con el repartidor: el mismo mapa en vivo. */}
      {!soloVer && ruta.det?.startsWith("merc:") && /^M-\d{1,10}$/.test(ruta.det.slice(5)) && mped?.det?.reparto?.rep ? <RutaVivoPanel negocio={d.id} numero={ruta.det.slice(5)} setUi={setUi} /> : null}
      {/* repartidor2-6 · «Pasar a otro repartidor»: la petición abierta del envío que ya salió. */}
      {!soloVer && ruta.det?.startsWith("merc:") && /^M-\d{1,10}$/.test(ruta.det.slice(5)) && mped?.det?.reparto?.rep && mped.det.detalle === "camino" ? <PasePanel negocio={d.id} numero={ruta.det.slice(5)} setUi={setUi} /> : null}
      {!soloVer && ruta.det?.startsWith("ped:") && ped?.det?.numero === ruta.det.slice(4) && ped.det.repartidor && ped.det.st === "out" ? <PasePanel negocio={d.id} numero={ruta.det.slice(4)} setUi={setUi} /> : null}
      {/* 9m · Mensajes en vivo: la lista y la conversación abierta se ponen al día cuando llega un mensaje (SSE propio, sin preguntar cada N s). */}
      {/* REP-1 · Hoy, Entrega y el detalle de un pedido miran si hay cobros en efectivo por decidir. */}
      {!soloVer && (ruta.sec === "hoy" || ruta.sec === "dlv" || ruta.det?.startsWith("ped:") || ruta.det?.startsWith("merc:")) ? <CobroTardePanel negocio={d.id} numero={ruta.det?.startsWith("ped:") || ruta.det?.startsWith("merc:") ? ruta.det.slice(ruta.det.indexOf(":") + 1) : null} v={Number(ui.cobrosV ?? 0)} cero={cobros0 ?? null} setUi={setUi} /> : null}
      {!soloVer && (ruta.sec === "msg" || ruta.det?.startsWith("msg:")) ? <RefrescoVivo negocio={d.id} k="chat" /> : null}
      {ui.cupScan ? <EscanearCupon negocio={d.id} es={es} onCerrar={() => setUi({ cupScan: false })} onValidado={() => refrescar(router)} /> : null}
      {ui.puertaCam && evt?.puerta && evt.puerta.miSesion === ui.puertaCam ? <PuertaCamaraPanel sesion={ui.puertaCam as string} es={es} reentrada={!!evt.puerta.reglas.reentrada} libre={(evt.det?.pending ? evt.det.vivo : evt.det?.d)?.entrada === "free"} onCerrar={() => setUi({ puertaCam: null })} /> : null}
  </>);
  const cola2 = (<>
      <HojaCierre c={ctx} />
      {V.hoja}
      {VP.hoja}
      {/* C-002 · La tarjeta del patrocinio (elegir o agregar): la misma hoja de pago; solo en la web (como Pro). */}
      {ui.patHoja && pat && pat.modo !== "apagado" && compraPro ? (
        <MetodoPago es={es} tarjetas={pat.tarjetas} sel={(ui.patPm as string | null) ?? pat.tarjetas.find((t) => t.def)?.pm ?? null} declinada={null} modo={pat.modo} pk={pat.pk} guardarSiempre
          nota={E2("Patrocinio. Se cobra al pagar.", "Sponsorship. Charged when you pay.")} onClose={() => setUi({ patHoja: false })}
          onUsar={(t) => { setUi({ patHoja: false, patPm: t.pm }); refrescar(router); }} />
      ) : null}
      {/* C-003 · La tarjeta del patrocinio de un evento (Eventos › el evento › Patrocinar): la misma hoja de pago; solo en la web. */}
      {ui.peHoja && evt?.pat && evt.pat.modo !== "apagado" && compraPro ? (
        <MetodoPago es={es} tarjetas={evt.pat.tarjetas} sel={(ui.pePm as string | null) ?? evt.pat.tarjetas.find((t) => t.def)?.pm ?? null} declinada={null} modo={evt.pat.modo} pk={evt.pat.pk} guardarSiempre
          nota={E2("Patrocinio del evento. Se cobra al pagar.", "Event sponsorship. Charged when you pay.")} onClose={() => setUi({ peHoja: false })}
          onUsar={(t) => { setUi({ peHoja: false, pePm: t.pm }); refrescar(router); }} />
      ) : null}
      {ui.planHoja && plan && plan.modo !== "apagado" && compraPro ? (
        <MetodoPago es={es} tarjetas={plan.tarjetas} sel={plan.plan.tarjeta?.pm ?? null} declinada={null} modo={plan.modo} pk={plan.pk} guardarSiempre
          nota={plan.plan.st === "trial" ? E2(`Plan Pro ${(ui.planHoja as { ciclo: string }).ciclo === "year" ? "anual" : "mensual"}: ${hojaPro}. Hoy no se cobra nada.`, `${(ui.planHoja as { ciclo: string }).ciclo === "year" ? "Yearly" : "Monthly"} Pro plan: ${hojaPro}. Nothing is charged today.`) : plan.plan.st === "pro" && plan.plan.phase !== "past_due" ? E2("Plan Pro. Hoy no se cobra nada: la tarjeta queda para el próximo cobro.", "Pro plan. Nothing is charged today: the card is for the next charge.") : E2(`Plan Pro: ${hojaPro}. Se cobra hoy.`, `Pro plan: ${hojaPro}. Charged today.`)}
          onClose={() => setUi({ planHoja: null })}
          onUsar={(t) => { const ciclo = (ui.planHoja as { ciclo: "month" | "year" }).ciclo; setUi({ planHoja: null }); run(async () => { const r = await planSeguir(d.id, t.pm, ciclo, hojaCents); if (!r.ok && V.pide(r, () => { refrescar(router); })) return { ok: true, verificando: true } as Res; return r; }, (r) => (r?.verificando ? undefined : r?.cobrado ? E2("Listo: ya tienes Pro. Te mandamos el recibo.", "Done: you have Pro. We sent the receipt.") : E2("Listo: sigues con Pro. El primer cobro es el día 30.", "Done: you keep Pro. The first charge is on day 30."))); }} />
      ) : null}
  </>);

  /* 28 dic (LU) · El panel nuevo (interruptor panel.limpio): los mismos bloques y acciones en su marco (limpio/Marco.tsx, que se carga aparte). */
  if (lim) return (
    <MarcoLimpio c={ctx} S={!desk && ruta.det && D ? S.blocks : sinFalta(mainBlocks)} D={D ? (desk ? detBlocks : sinFalta(mainBlocks)) : null} negocios={bizBlocks} ir={irA} inerte={!!ui.cierre || !!ui.resolver} avisoH={avisoH} avisoRef={avisoRef}
      aviso={soloVer ? <AvisoSoloLectura es={es} negocio={d.name} /> : null} nota={notaEq ? <NotaDelEquipo key={notaEq.det} es={es} negocio={d.id} nota={notaEq} /> : null}
      enVivo={enVivo ? <EnVivo negocio={d.id} es={es} enHoy={!lim.entradas.some((e) => e.k === "inicio") || sec === "hoy"} soloVer={!!soloVer} onVer={(x) => irA(lim.entradas.find((e) => e.k === (x === "env" ? "envios" : "pedidos"))?.a ?? lim.entradas[0]?.a ?? "/mas")} /> : null}
      archivo={fileRef} alArchivo={(f) => fileCb.current?.(f)} guarda={showSave && ed ? { l: ed.l, off: !(ed.F.dirty || ed.always) || !ed.valid || pending, sucio: ed.F.dirty, falta: porQue, si: () => commit(ed), no: () => discard(ed) } : null}
      toast={toastT} verToast={toastT === yaSeVe && !soloVer ? () => verPagina(tabDe(ruta)) : undefined} verApp={verApp} cola1={cola1} cola2={cola2} />);

  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", background: "var(--tl-paper)" }}>
      {/* Anchos (16 nov): con la hoja o la ventana del detalle abierta (teléfono, o escritorio de 1024 a 1199), el fondo queda inerte: ni el teclado,
          ni el lector de pantalla, ni un toque llegan a los botones de atrás (antes «Confirmar» de la lista competía con el del detalle). display:
          contents no cambia la página. */}
      <div inert={!!ui.cierre || !!ui.resolver} aria-hidden={!!ui.cierre || !!ui.resolver || undefined} style={{ display: "contents" }}>
      <div inert={modalOpen} aria-hidden={modalOpen || undefined} style={{ display: "contents" }}>
      <style>{"@keyframes d2Fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@keyframes d2Up{from{transform:translateY(64px);opacity:0}to{transform:none;opacity:1}}.d2hs::-webkit-scrollbar{display:none}"}</style>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) fileCb.current?.(f); }} />
      {/* 9n-23 · Vista del equipo: el aviso queda fijo arriba al bajar (la cabecera del teléfono deja de ser fija para no taparlo). */}
      {soloVer ? <div ref={avisoRef} style={{ position: "sticky", top: 0, zIndex: 45, background: "var(--tl-paper)", padding: desk ? "12px 32px 0" : "8px 12px 0", boxSizing: "border-box" }}><div style={{ maxWidth: desk ? 1376 : "none", margin: "0 auto" }}><AvisoSoloLectura es={es} negocio={d.name} /></div></div> : null}
      {/* S-93 · Debajo del aviso y sin quedar fija: en el teléfono, la hoja del motivo taparía el pedido. */}
      {notaEq ? <div style={{ background: "var(--tl-paper)", padding: desk ? "0 32px" : "0 12px 8px", boxSizing: "border-box" }}><div style={{ maxWidth: desk ? 1376 : "none", margin: "0 auto" }}><NotaDelEquipo key={notaEq.det} es={es} negocio={d.id} nota={notaEq} /></div></div> : null}
      {!desk ? (
        <div style={{ position: soloVer ? "relative" : "sticky", top: 0, zIndex: 30, background: "var(--tl-white)", borderBottom: "1px solid rgba(11,14,18,.07)", padding: "10px 16px", display: "flex", alignItems: "center", gap: 10 }}>
          <div role="button" onClick={() => setUi({ sheet: "biz" })} {...tec(() => setUi({ sheet: "biz" }))} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            {avatar(38)}
            <span style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 5, font: "800 15px/1.1 Sora,sans-serif", letterSpacing: "-.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.name}<Icon name="chevronDown" size={14} /></span>
              {estadoL(9, ".12em")}
            </span>
          </div>
          {hoyP ? <span role="button" aria-label={E2("Avisos", "Alerts")} onClick={() => go("hoy")} {...tec(() => go("hoy"))} style={{ position: "relative", width: 38, height: 38, borderRadius: 12, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none" }}><Icon name="bell" size={18} /></span> : null}
        </div>
      ) : null}
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: desk ? (detCol ? "264px minmax(0,1fr) 420px" : "264px minmax(0,1fr)") : "minmax(0,1fr)", gap: desk ? 28 : 0, maxWidth: desk ? 1440 : "none", width: "100%", margin: "0 auto", padding: desk ? "28px 32px 64px" : "16px 16px 24px", alignItems: "start", boxSizing: "border-box" }}>
        {desk ? (
          <aside data-screen-label="Panel v2 · menú (2t)" style={{ minWidth: 0, position: "sticky", top: 28 + avisoH }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ padding: 12, borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 10 }}>
                <div role="button" onClick={() => setUi({ sheet: "biz" })} {...tec(() => setUi({ sheet: "biz" }))} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                  {avatar(40)}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 5, font: "800 13.5px/1.2 Sora,sans-serif", letterSpacing: "-.02em" }}>{d.name}<Icon name="chevronDown" size={13} color="rgba(11,14,18,.6)" /></span>
                    <span style={{ display: "block", marginTop: 3 }}>{estadoL(9, ".08em")}</span>
                  </span>
                </div>
                {kpis.length ? <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6 }}>
                  {kpis.map((k) => <span key={k.k} role={k.onClick ? "button" : undefined} onClick={k.onClick} {...tec(k.onClick)} style={{ padding: "7px 6px", borderRadius: 10, background: "var(--tl-paper)", display: "flex", flexDirection: "column", gap: 2, alignItems: "center", cursor: k.onClick ? "pointer" : "default" }}><span style={{ font: "800 14px Sora,sans-serif" }}>{k.v}</span><span style={{ font: `700 7.5px ${MONO}`, letterSpacing: ".08em", color: "rgba(11,14,18,.6)", textAlign: "center" }}>{k.k}</span></span>)}
                </div> : null}
                {pagina ? <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  {navIt(sec === "pag" && !ruta.sub, "store", E2("Tu página", "Your page"), () => go("pag"), true)}
                  {PARTS.filter((p) => p.k === "hor" || p.k === "fotos").map((p) => <span key={p.k}>{navIt(sec === "pag" && ruta.sub === p.k, p.icon, E2(...p.l), () => go("pag", p.k), true)}</span>)}
                </div> : null}
              </div>
              {cadaDia && (hoyP || mias || msgs || vende || entrega || env || evts || cobra) ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 1, padding: "0 2px" }}>
                  <span style={{ padding: "6px 10px", font: `700 9px ${MONO}`, letterSpacing: ".16em", color: "rgba(11,14,18,.6)" }}>{E2("CADA DÍA", "EVERY DAY")}</span>
                  {hoyP ? navIt(sec === "hoy", "home", E2("Hoy", "Today"), () => go("hoy")) : null}
                  {miasIt}
                  {hoyP ? navIt(sec === "cli", "users", E2("Clientes", "Clients"), () => go("cli")) : null}
                  {msgs ? navIt(sec === "msg", "chat", msj?.n ? E2(`Mensajes · ${msj.n}`, `Messages · ${msj.n}`) : E2("Mensajes", "Messages"), () => go("msg")) : null}
                  {vende ? navIt(sec === "mod", "grid", E2("Lo que vendes", "What you sell"), () => go("mod")) : null}
                  {entrega ? navIt(sec === "dlv", "truck", E2("Entrega", "Delivery"), () => go("dlv")) : null}
                  {env ? navIt(sec === "env", "bag", E2("Envíos", "Shipments"), () => go("env")) : null}
                  {evts ? navIt(sec === "evt", "ticket", E2("Eventos", "Events"), () => go("evt")) : null}
                  {cobra ? navIt(sec === "pay", "card", E2("Cobros y plan", "Payouts and plan"), () => go("pay", subCobros(d))) : null}
                </div>
              ) : null}
              {cadaDia || (!vende && !msgs) ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 1, padding: "0 2px" }}>
                  <span style={{ padding: "6px 10px", font: `700 9px ${MONO}`, letterSpacing: ".16em", color: "rgba(11,14,18,.6)" }}>{E2("TU NEGOCIO", "YOUR BUSINESS")}</span>
                  {d.sells ? null : miasIt}
                  {cpaIt}
                </div>
              ) : vende ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 1, padding: "0 2px" }}>
                  <span style={{ padding: "6px 10px", font: `700 9px ${MONO}`, letterSpacing: ".16em", color: "rgba(11,14,18,.6)" }}>{E2("TU NEGOCIO", "YOUR BUSINESS")}</span>
                  {miasIt}
                  {navIt(sec === "mod", "grid", E2("Lo que vendes", "What you sell"), () => go("mod"))}
                  {evts ? navIt(sec === "evt", "ticket", E2("Eventos", "Events"), () => go("evt")) : null}
                  {msgs ? navIt(sec === "msg", "chat", msj?.n ? E2(`Mensajes · ${msj.n}`, `Messages · ${msj.n}`) : E2("Mensajes", "Messages"), () => go("msg")) : null}
                  {cpaIt}
                </div>
              ) : msgs ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 1, padding: "0 2px" }}>
                  <span style={{ padding: "6px 10px", font: `700 9px ${MONO}`, letterSpacing: ".16em", color: "rgba(11,14,18,.6)" }}>{E2("TU NEGOCIO", "YOUR BUSINESS")}</span>
                  {miasIt}
                  {navIt(sec === "msg", "chat", msj?.n ? E2(`Mensajes · ${msj.n}`, `Messages · ${msj.n}`) : E2("Mensajes", "Messages"), () => go("msg"))}
                  {cpaIt}
                </div>
              ) : null}
              {/* 8i · Mi cuenta (también en escritorio y dentro de la app): Ajustes, privacidad y Borrar mi cuenta (guardián borrarCuentaEnCadaApp). */}
              <div style={{ display: "flex", flexDirection: "column", gap: 1, padding: "0 2px" }}>
                <span style={{ padding: "6px 10px", font: `700 9px ${MONO}`, letterSpacing: ".16em", color: "rgba(11,14,18,.6)" }}>{E2("TU CUENTA", "YOUR ACCOUNT")}</span>
                {navIt(sec === "mas", "bell", E2("Tus avisos y más", "Your notices and more"), () => go("mas"))}
                {navIt(false, "shield", E2("Mi cuenta y ajustes", "My account and settings"), () => router.push("/cuenta/ajustes"))}
              </div>
            </div>
          </aside>
        ) : null}
        <main data-screen-label={`Panel v2 · ${sec}${ruta.sub ? ` · ${ruta.sub}` : ""}`} style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: desk ? 14 : 12, animation: "d2Fade .2s ease-out" }}>
          {/* A-2 · El panel se entera: franja, sonido y refresco (solo con el interruptor panel.en_vivo; la vista del equipo solo refresca). Va en la columna
              del contenido: debajo de la cabecera del negocio en teléfono y arriba de la columna central en computadora. */}
          {enVivo ? <EnVivo negocio={d.id} es={es} enHoy={!hoyP || sec === "hoy"} soloVer={!!soloVer} onVer={hoyP || env ? (x) => go(x === "env" && env ? "env" : "hoy") : null} /> : null}
          <PanelBloques bloques={sinFalta(mainBlocks)} h1={h1} />
        </main>
        {detCol ? (
          <aside data-screen-label="Panel v2 · detalle" style={{ minWidth: 0, position: "sticky", top: 28 + avisoH }}>
            <div style={{ padding: 18, borderRadius: 22, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 14, animation: "d2Fade .2s ease-out" }}>
              <div style={{ display: "flex", justifyContent: "flex-end" }}><Cerrar onClick={closeDet} /></div>
              <PanelBloques bloques={detBlocks} h1={22} />
            </div>
          </aside>
        ) : null}
      </div>
      {showSave && ed ? (
        <div style={{ position: "sticky", bottom: 0, zIndex: 40, background: "rgba(247,246,243,.96)", backdropFilter: "blur(14px)", borderTop: "1px solid rgba(11,14,18,.08)", padding: "10px 16px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
          {porQue.length ? <div role="status" data-falta="" style={{ display: "flex", flexDirection: "column", gap: 8 }}><PanelBloques bloques={porQue} /></div> : null}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span role="button" onClick={() => discard(ed)} {...tec(() => discard(ed))} style={{ font: "700 13.5px Manrope,sans-serif", color: "rgba(11,14,18,.65)", cursor: "pointer", padding: "0 6px" }}>{E2("Descartar", "Discard")}</span>
            <span style={{ flex: 1, minWidth: 0, textAlign: "right", font: `600 9.5px ${MONO}`, letterSpacing: ".08em", color: "var(--tl-pro-ink)" }}>{ed.F.dirty ? E2("CAMBIOS SIN GUARDAR", "UNSAVED CHANGES") : ""}</span>
            <Button size="lg" icon="check" disabled={!(ed.F.dirty || ed.always) || !ed.valid || pending} onClick={() => commit(ed)}>{ed.l}</Button>
          </div>
        </div>
      ) : !desk ? (
        <div style={{ position: "sticky", bottom: 0, zIndex: 40, background: "rgba(247,246,243,.96)", backdropFilter: "blur(14px)", borderTop: "1px solid rgba(11,14,18,.08)", padding: "8px 8px 14px", display: "grid", gridTemplateColumns: `repeat(${mnav.length},minmax(0,1fr))` }}>
          {mnav.map((n) => { const on = n.k === sec || (n.k === "mas" && ["mod", "dlv", "env", "pay", "evt", "cpa"].includes(sec) && !mtabs.has(sec)); return (
            <div key={n.k} role="link" onClick={() => go(n.k as Ruta["sec"])} {...tec(() => go(n.k as Ruta["sec"]))} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "6px 0", cursor: "pointer", color: on ? "var(--tl-ink)" : "rgba(11,14,18,.6)" }}>
              <Icon name={n.icon} size={21} color={on ? "var(--tl-ink)" : "rgba(11,14,18,.6)"} /><span style={{ font: "700 10.5px Manrope,sans-serif" }}>{n.l}</span>
            </div>); })}
        </div>
      ) : null}
      </div>
      {modalOpen ? (
        <div onClick={() => (ui.sheet === "biz" ? setUi({ sheet: null }) : closeDet())} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(11,14,18,.45)", display: "flex", alignItems: desk ? "flex-start" : "flex-end", justifyContent: "center", paddingTop: desk ? 70 : 0, boxSizing: "border-box", animation: "d2Fade .2s ease-out" }}>
          <div role="dialog" aria-modal="true" aria-label={ui.sheet === "biz" ? E2("Tus negocios", "Your businesses") : E2("Detalle", "Details")} onClick={(e) => e.stopPropagation()} className="d2hs" style={{ width: "100%", maxWidth: desk ? 560 : "100%", maxHeight: "88%", overflowY: "auto", background: "var(--tl-white)", borderRadius: desk ? 22 : "26px 26px 0 0", padding: "16px 20px 24px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 14, animation: "d2Up .25s ease-out" }}>
            <div style={{ display: "flex", justifyContent: "flex-end" }}><Cerrar onClick={() => (ui.sheet === "biz" ? setUi({ sheet: null }) : closeDet())} /></div>
            {/* El detalle es la misma pieza en cualquier ancho: columna a la derecha desde 1200, ventana encima entre 1024 y 1199 (mismo nombre). */}
            {ui.sheet === "biz" ? <PanelBloques bloques={bizBlocks} h1={22} /> : (
              <aside data-screen-label="Panel v2 · detalle" style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={detBlocks} h1={22} /></aside>
            )}
          </div>
        </div>
      ) : null}
      </div>
      {cola1}
      {toastT ? <div role="status" style={{ position: "fixed", left: "50%", bottom: desk ? 28 : 100, transform: "translateX(-50%)", zIndex: 90, maxWidth: 360, width: "calc(100% - 40px)", boxSizing: "border-box", padding: "12px 16px", borderRadius: 14, background: "var(--tl-ink)", color: "var(--tl-white)", font: "700 13px/1.4 Manrope,sans-serif", textAlign: "center", animation: "d2Up .2s ease-out" }}>{toastT}</div> : null}
      {cola2}
    </div>
  );
}

/* 9n-2 · «Cuenta borrada» en TODOS los paneles (Apartados, Citas, Reservas, Rentas, Inscripciones, Fiestas, Noche…): en inglés se ve «Deleted account».
   Un solo lugar para todo lo que el servidor manda (guardián cuentaBorradaBilingue). */
export function Panel(props: Parameters<typeof PanelBase>[0]) {
  const p = useMemo(() => traducirBorradas(props, props.lang === "es"), [props]);
  return <PanelBase {...p} />;
}

function Cerrar({ onClick }: { onClick: () => void }): ReactNode {
  return <span role="button" aria-label="Cerrar" onClick={onClick} {...tec(onClick)} style={{ width: 32, height: 32, borderRadius: 10, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="close" size={15} strokeWidth={2} /></span>;
}

/* ─────────────────────────── Secciones ─────────────────────────── */
/* Nadie recibe citas: la página no deja reservar. Se dice en Hoy, en Citas y en Servicios, con lo que falta. */
function notaSinRecibir(c: Ctx): Bloque | null {
  const { E2 } = c, f = c.d.sinRecibir;
  if (!f) return null;
  return { type: "note", tone: "warn", icon: "users", t: f === "nadie"
    ? E2("Nadie de tu equipo recibe citas: tu página no deja reservar y ofrece llamar. Marca en tu equipo quién las recibe.", "No one on your team takes bookings: your page offers a call instead of booking. Mark who takes them in your team.")
    : E2("Quien recibe citas no tiene licencia verificada: tu página no deja reservar y ofrece llamar. Pon a recibirlas a alguien con licencia verificada.", "Whoever takes bookings has no verified license: your page offers a call instead of booking. Let someone with a verified license take them."),
    cta: E2("Ver el equipo", "See the team"), onCta: () => c.go("pag", "equipo") };
}
/* CA-7a · En Lo que vendes, arriba de sus servicios, platos o productos: cuántos no salen porque falta un permiso. */
/* Un servicio que ya nadie hace deja de ofrecerse: se dice en Hoy, en Servicios y en Citas, y el enlace abre ese servicio para marcar a otra persona. */
function notaSinQuien(c: Ctx, sub: string): Bloque | null {
  const { E2, d } = c, L = d.sinQuien, pro = d.cat === "NEG-PRO", uno = L.length === 1;
  if (!L.length || (pro && sub === "citas")) return null; // en Citas de Profesionales ya lo dice su propia nota
  const n = `${L.slice(0, 3).map((s) => `«${E2(s.name.es, s.name.en || s.name.es)}»`).join(", ")}${L.length > 3 ? E2(` y ${L.length - 3} más`, ` and ${L.length - 3} more`) : ""}`;
  return { type: "note", tone: "warn", icon: "users", t: E2(
    `Nadie que reciba citas hace ${n}: ${pro ? "tu página dice «Llama»" : uno ? "no sale en tu página" : "no salen en tu página"}. ${pro ? "Marca a otra persona, o revisa que la licencia de quien lo hace esté al día." : "Marca a otra persona."}`,
    `No one who takes bookings does ${n}: ${pro ? "your page says “Call”" : uno ? "it does not show on your page" : "they do not show on your page"}. ${pro ? "Pick someone else, or check that the license of whoever does it is current." : "Pick someone else."}`),
    cta: E2("Marcar", "Pick"), onCta: () => c.det(`svc:${L[0]!.id}`) };
}
/* 28 dic (LU) · Panel nuevo: la pantalla de una función dentro de «Hoy y pedidos»: sus bloques de Hoy, solos. Los pedidos en marcha los pinta su propia lista (limpio/Pedidos.tsx). */
function hoyFuncion(c: Ctx, sub: string): (Bloque | null)[] {
  const { E2 } = c, ajustes = (k: string) => (abre(c.d, "cat") ? { l: E2("Ajustes", "Settings"), v: "secondary", onClick: () => c.go("mod", k) } : undefined);
  if (sub === "pedidos") return [...vivosBloques(c), ...hoyPedidos(c).filter((b) => b && (!b.lim || b.lim === "enc")), ...hoyMayoreo(c), ...hoyAyudas(c), filaCamion(c, "hoy"), filaSemana(c, "hoy")];
  const dos = (t: string, k: string | null, F: { pend: Fila[]; agenda: Fila[] }, mas: (Bloque | null)[]): (Bloque | null)[] => {
    const B = [...(F.pend.length ? [{ type: "rows", k: E2("TE ESPERA", "WAITING ON YOU"), items: F.pend } as Bloque] : []), ...(F.agenda.length ? [{ type: "rows", k: E2("HOY", "TODAY"), items: F.agenda } as Bloque] : []), ...mas].filter((b) => !!b);
    return [{ type: "head", t, act: k ? ajustes(k) : undefined }, ...(B.length ? B : [{ type: "empty", icon: "check", t: E2("No hay nada pendiente", "Nothing pending"), s: E2("Te avisamos al instante cuando llegue algo.", "We alert you the moment something arrives.") } as Bloque])];
  };
  if (sub === "reservaciones") return dos(E2("Reservaciones", "Reservations"), "reservaciones", hoyMesas(c), [...filaHoyBloques(c), ...hoyEvp(c), ...hoyNoche(c)]);
  const C = hoyCitas(c), prox = citasProximas(c), esSol = (x: Fila) => (c.citas?.sol ?? []).some((z) => x.key === z.numero || x.t.includes(z.numero));
  if (sub === "cotizaciones") return dos(E2("Cotizaciones", "Quotes"), null, { pend: C.pend.filter(esSol), agenda: [] }, hoyRespondidas(c));
  return dos(E2("Citas", "Bookings"), "citas", { pend: C.pend.filter((x) => !esSol(x)), agenda: C.agenda }, [...(prox.length ? [{ type: "rows", k: E2("PRÓXIMOS DÍAS", "COMING UP"), items: prox } as Bloque] : []), ...hoyEmergencias(c), ...hoyAyudasCitas(c), ...hoyPlanes(c), ...hoyFila(c), ...hoyEspera(c), ...hoyFiestas(c), ...hoyViajes(c), ...hoyInsc(c), ...hoyVis(c)]);
}
const FUNCIONES_HOY = new Set(["pedidos", "citas", "reservaciones", "cotizaciones"]);
/* En el panel nuevo «Lo que vendes» no es una página del menú: Menú, Productos y Servicios son su propia pantalla, los ajustes vuelven a su función, y lo demás de esa página queda a un toque. */
function conMenu(c: Ctx, S: Sec): Sec {
  const { E2, ruta } = c, sub = ruta.sub ?? "", h = S.blocks.find((b) => b?.type === "head");
  if (!h || h.type !== "head" || (ruta.sec !== "mod" && ruta.sec !== "hoy")) return S;
  if (ruta.sec === "mod" && !sub) return ruta.ver === "renta" ? { ...S, blocks: [{ ...h, eye: undefined, t: E2("Renta", "Rentals"), s: undefined, onBack: undefined }, ...filasRenta(c)] } : { ...S, blocks: S.blocks.map((b) => (b === h ? { ...h, eye: undefined, t: E2("Herramientas", "Tools"), onBack: undefined } : b)) };
  const suelta = ["menu", "productos", "servicios", "jobs"].includes(sub), de = ruta.sec === "hoy" ? (FUNCIONES_HOY.has(sub) || !sub || sub === "fogon" ? null : "pedidos") : sub === "encargos" || sub === "pasteles" || sub === "semana" || sub === "pedidos" ? "pedidos" : sub === "citas" || sub === "reservaciones" ? sub : null;
  const back = suelta || (ruta.sec === "hoy" && !de) ? undefined : de && abre(c.d, "ord") ? (["pasteles", "semana", "paradas"].includes(sub) && h.onBack) || (() => c.go("hoy", de)) : h.onBack; // estas tres tienen pantallas dentro: cada una vuelve a la suya
  return { ...S, blocks: [...S.blocks.map((b) => (b === h ? { ...h, eye: ruta.sec === "mod" ? undefined : h.eye, onBack: back } : b)),
    ...(suelta && sub !== "jobs" ? [{ type: "rows", items: [{ icon: "grid", t: E2("Más herramientas", "More tools"), s: E2("Lo demás que puedes vender y sus ajustes.", "Everything else you can sell, and its settings."), chev: true, onClick: () => c.go("mod") }] } as Bloque] : [])] };
}
function secciones(c: Ctx): Sec {
  const S0 = c.lim && c.ruta.sec === "hoy" && FUNCIONES_HOY.has(c.ruta.sub ?? "") ? { blocks: hoyFuncion(c, c.ruta.sub!), ed: null } : seccionesDe(c), S = c.lim ? conMenu(c, S0) : S0, sec = c.ruta.sec, sub = c.ruta.sub ?? "";
  const notas = [sec === "mod" && ["servicios", "menu", "productos"].includes(sub) ? notaSinPermiso(c) : null,
    (sec === "hoy" && !sub) || (sec === "mod" && ["servicios", "citas"].includes(sub)) ? notaSinRecibir(c) : null,
    (sec === "hoy" && !sub) || (sec === "mod" && ["servicios", "citas"].includes(sub)) ? notaSinQuien(c, sub) : null].filter((x) => x !== null);
  if (!notas.length) return S;
  const i = S.blocks.reduce((a, b, k) => (b && k <= a + 1 && (b.type === "head" || b.type === "tabs") ? k : a), -1);
  return { ...S, blocks: [...S.blocks.slice(0, i + 1), ...notas, ...S.blocks.slice(i + 1)] };
}
function seccionesDe(c: Ctx): Sec {
  if (c.ruta.sub === "puestos" && c.pst) return puestosBloques(c);
  if (c.ruta.sec === "hoy" && c.ruta.sub === "otrodia" && c.enc?.ape) return { blocks: agendaOtroDia(c), ed: null }; // F-1
  if (c.ruta.sec === "hoy" && c.ruta.sub === "fogon" && c.fog) return fogonBloques(c); // F-3
  if (c.ruta.sub === "pasteles" && c.med) return pastelesBloques(c); // C-7c
  if (c.ruta.sub === "semana" && c.sem) return semanaBloques(c); // C-10
  if (c.ruta.sub === "paradas" && c.cam) return camionBloques(c); // C-9
  if (c.ruta.sec === "hoy") return c.ruta.sub === "encargos" && c.enc ? agendaBloques(c) : { blocks: [...hoy(c), filaCamion(c, "hoy"), filaSemana(c, "hoy")], ed: null };
  if (c.ruta.sec === "mod" && c.ruta.sub === "encargos" && c.enc) return confBloques(c);
  if (c.ruta.sec === "citas") return misCitasBloques(c); // E-6
  if (c.ruta.sec === "msg") return mensajesBloques(c);
  if (c.ruta.sec === "cli" && c.comida?.clientes?.lista) return { blocks: [{ type: "pieza", el: <ClientesLimpio c={c} lista={c.comida.clientes.lista} tabs={clientesTabs(c, "cli")} /> }], ed: null };
  if (c.ruta.sec === "cli") return { blocks: c.citas?.lista ? clientesCitas(c) : c.rsv?.lista ? clientesMesas(c) : clientesBloques(c), ed: null };
  if (c.ruta.sec === "env") return enviosSeccion(c);
  if (c.ruta.sec === "dlv") return c.d.cat === "NEG-MERC" ? entregaMercado(c) : entregaBloques(c);
  if (c.ruta.sec === "pay") {
    // C-002 · Patrocinio: tercera pestaña de Cobros y plan (también se entra desde Tu página).
    const E2 = c.E2, d = c.d, tabs: Bloque = { type: "tabs", items: [{ l: E2("Tu plan", "Your plan"), on: c.ruta.sub === "plan", onClick: () => c.go("pay", "plan") }, ...(d.cobro.aplica || d.cobro.tiene ? [{ l: E2("Cobros con tarjeta", "Card payouts"), on: !c.ruta.sub, onClick: () => c.go("pay") }] : []), { l: E2("Patrocinio", "Sponsorship"), on: c.ruta.sub === "patrocinio", onClick: () => c.go("pay", "patrocinio") }] };
    const din = c.comida?.dinero; // Comida, panel nuevo: solo viaja a quien lleva Cobros (page.tsx)
    if (din && tabs.type === "tabs") tabs.items.splice(tabs.items.length - 1, 0, ...(din.cierre ? [{ l: E2("Cierre del día", "End of day"), on: c.ruta.sub === "cierre", onClick: () => c.go("pay", "cierre") }] : []), ...(din.informes ? [{ l: E2("Informes", "Reports"), on: c.ruta.sub === "informes", onClick: () => c.go("pay", "informes") }] : []));
    // Comida con sus interruptores: Tu dinero, Cierre del día, Informes, Tu plan y Patrocinio al final; en el teléfono bajan a otra línea.
    if (din && (din.cierre || din.informes) && tabs.type === "tabs") {
      const T = tabs.items, de = (l: string) => T.find((z) => z.l === l), dinero = de(E2("Cobros con tarjeta", "Card payouts"));
      if (dinero) dinero.l = E2("Tu dinero", "Your money");
      tabs.items = [dinero, de(E2("Cierre del día", "End of day")), de(E2("Informes", "Reports")), de(E2("Tu plan", "Your plan")), de(E2("Patrocinio", "Sponsorship"))].filter((z) => !!z);
      tabs.envuelve = true;
    }
    const pantalla = c.ruta.sub === "cierre" && din?.dia ? <CierreLimpio c={c} v={din.dia} /> : c.ruta.sub === "informes" && din?.inf ? <InformesLimpio c={c} v={din.inf} /> : null;
    if (pantalla) return { blocks: [{ type: "head", t: E2("Cobros", "Payouts") }, tabs, { type: "pieza", el: pantalla }], ed: null };
    if (c.ruta.sub === "patrocinio") { const pb = patBloques(c, c.pat); return { blocks: [pb[0]!, tabs, ...pb.slice(1)], ed: null }; }
    if (c.ruta.sub === "plan") return { blocks: [{ type: "head", eye: E2("COBROS Y PLAN", "PAYOUTS AND PLAN"), t: E2("Tu plan", "Your plan"), s: siVendePro(c, E2("Pro: todo tu negocio en To’Latino. Free: una sola página. Nada se borra al cambiar.", "Pro: your whole business on To’Latino. Free: a single page. Nothing is deleted when you switch."), E2("Lo que tienes hoy y tus recibos.", "What you have today and your receipts.")) }, tabs, ...pausaTraspaso(c, true), ...planBloques(c, c.plan), { type: "rows", items: [patFila(c, c.patRes ?? null)] }], ed: null };
    const cb = cobrosBloques(c, c.cob), h0 = cb[0]!;
    // Comida con sus interruptores: arriba «Cobros», como en Cierre e Informes; el título de la cuenta baja a su contenido.
    if (din && (din.cierre || din.informes) && c.cob && h0.type === "head") return { blocks: [{ type: "head", t: E2("Cobros", "Payouts") }, tabs, { type: "pieza", el: <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><h2 className="lm-st">{h0.t}</h2>{h0.s ? <p className="lm-in">{h0.s}</p> : null}</div> }, ...cb.slice(1)], ed: null };
    return { blocks: [h0, tabs, ...cb.slice(1)], ed: null };
  }
  if (c.ruta.sec === "mas") return { blocks: masBloques(c), ed: null };
  if (c.ruta.sec === "cpa") return compaBloques(c);
  if (c.ruta.sec === "evt" && c.evt) return evtBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "inscripciones" && c.ins) return inscripcionesBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "visitas" && c.vis) return visitasBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "actividad") return actividadBloques(c, c.act ?? undefined); // E-3 · Tu actividad por servicio
  if (c.ruta.sec === "mod" && c.ruta.sub === "servicios") return c.ofi ? oficiosBloques(c) : serviciosBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.ofi) return herramientaBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.sp) return herramientaSPBloques(c, licencias);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.fiesta) return herramientaFiestaBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.trans) return herramientaTransBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.noche) return herramientaNocheBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.edu) return herramientaEduBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.ninos) return herramientaNinosBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.dep && (c.svc.dep.memb || c.svc.dep.liga)) return herramientaDeporteBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.fe && c.svc.fe.kind !== "tienda") return herramientaFeBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.inm && !sinPropiedades(c.svc.inm.kind)) return herramientaInmBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.svc?.autos && conInventario(c.svc.autos.kind)) return herramientaAutosBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "inventario" && c.svc?.autos) return inventarioBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "propiedades" && c.svc?.inm) return propiedadesBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "herramienta" && c.ret) return herramientaRetailBloques(c);
  if (c.ruta.sec === "mod" && c.ruta.sub === "productos" && c.menu?.mod === "shop") return menuBloques(c);
  if (c.ruta.sec === "mod" && (c.ruta.sub === "citas" || (c.ruta.sub === "sillas" && c.ofi))) return c.ofi ? citasOficioBloques(c) : citasBloques(c); // Hogar y Autos no tienen sillas: su dirección abre sus propias Citas
  if (c.ruta.sec === "mod" && c.ruta.sub === "sillas") return sillasBloques(c);
  if (c.ruta.sec === "mod") return c.ruta.sub === "menu" && c.menu ? menuBloques(c) : c.ruta.sub === "pedidos" ? pedidosModBloques(c) : c.ruta.sub === "reservaciones" ? reservasModBloques(c) : c.ruta.sub === "jobs" ? jobsBloques(c) : { blocks: [...vendesBloques(c), filaEncargos(c, "vendes"), filaFogon(c), filaPasteles(c), filaSemana(c, "vendes"), filaCamion(c, "vendes")], ed: null }; // P-2 · la entrada a Encargos (Comida)
  if (!c.ruta.sub) return { blocks: pagina(c), ed: null };
  const p = PARTS.find((x) => x.k === c.ruta.sub) ?? PARTS[0]!, E2 = c.E2;
  const head: Bloque[] = [
    { type: "head", eye: E2("TU PÁGINA", "YOUR PAGE"), t: E2(...p.l), s: E2(...p.s), onBack: () => (abre(c.d, "page") ? c.go("pag") : c.go("mas")),
      act: p.k === "equipo" ? { l: E2("Invitar", "Invite"), icon: "plus", onClick: () => c.det("stf:new") } : p.k === "nov" && c.d.pro ? { l: E2("Publicar", "Post"), icon: "plus", onClick: () => c.det("nov:new") } : p.k === "cup" && c.d.pro ? { l: E2("Crear", "Create"), icon: "plus", onClick: () => c.det("cup:new") } : undefined },
    { type: "tabs", items: partesDe(c.d).map((z) => ({ l: E2(...z.l), on: z.k === p.k, onClick: () => c.go("pag", z.k) })) },
  ];
  const r = p.k === "dir" ? { blocks: [{ type: "pieza", el: <DireccionPanel negocio={c.d.id} es={c.es} desk={c.desk} inicial={c.d.dirEquipo} /> } as Bloque], ed: null } : p.k === "hor" ? horario(c) : p.k === "fotos" ? { blocks: fotos(c), ed: null } : p.k === "about" ? about(c) : p.k === "ver" ? { blocks: verificacion(c), ed: null } : p.k === "lic" ? licencias(c) : p.k === "conf" ? confianza(c) : p.k === "resenas" ? resenasBloques(c) : p.k === "nov" ? novBloques(c) : p.k === "cup" ? cupBloques(c) : { blocks: equipoBloques(c), ed: null };
  return { blocks: [...head, ...r.blocks], ed: r.ed };
}

/* La cita de una urgencia enseña arriba la hora prometida, o por qué ya no va (debajo de su encabezado). */
/* 1 ene (MT) · La flecha de cada pantalla del panel (`onBack`) vuelve: lo que haga con go, nav o det retrocede o reemplaza, nunca añade una entrada (lib/volver-atras.ts). */
function conVuelta<S extends { blocks: (Bloque | null | false | undefined)[] } | null>(sec: S): S {
  return sec && { ...sec, blocks: sec.blocks.map((b) => { const f = b && "onBack" in b ? b.onBack : undefined; return f ? { ...b, onBack: () => volviendo(f) } as Bloque : b; }) };
}
function conUrgencia<S extends { blocks: (unknown)[] }>(c: Ctx, sec: S): S {
  const x = c.citas?.det, B = x ? urgenciaCitaBloques(c, x) : [];
  return B.length ? { ...sec, blocks: [sec.blocks[0], ...B, ...sec.blocks.slice(1)] } : sec;
}
function detalle(c: Ctx): Sec | null {
  const id = c.ruta.det ?? "";
  if (id.startsWith("env:")) return envioDetalle(c);
  if (id === "envsr") return sinRepartidorPantalla(c);
  if (id.startsWith("rep:")) return repartidorDetalle(c, id.slice(4));
  if (id.startsWith("stf:")) return equipoDetalle(c, id.slice(4));
  if (id.startsWith("lcp:")) return licenciaDetalle(c, id.slice(4)); // E-2 · la licencia de una persona, con «Tu página»
  if (id.startsWith("per:")) return permisosDetalle(c, id.slice(4)); // Equipo E-2 · «Qué puede hacer»
  if (id === "carta" || /^(item|combo|mcat|mgrp):/.test(id)) return menuDetalle(c, id);
  if (id.startsWith("ped:")) return pedidoDetalle(c);
  if (id === "apr") return c.enc?.ape ? ajusteOtroDia(c) : null; // F-1
  if (id.startsWith("enc:")) return productoEncargo(c, id.slice(4)); // P-2
  if (id.startsWith("rsv:")) return rsvDetalle(c);
  if (id.startsWith("cita:")) return conUrgencia(c, citaDetalle(c));
  if (id.startsWith("mia:")) return miCitaDetalle(c, id.slice(4)); // E-6
  if (id.startsWith("sol:")) return solicitudDetalle(c);
  if (id.startsWith("renta:")) return rentaDetalle(c);
  if (id.startsWith("art:")) return articuloRentaEditor(c, id.slice(4));
  if (id.startsWith("apt:")) return apartadoDetalle(c);
  if (id.startsWith("merc:")) return mercadoDetalle(c);
  if (id.startsWith("fiesta:")) return fiestaDetalle(c);
  if (id === "evp:aj") return evpAjustes(c);
  if (id.startsWith("evp:")) return evpDetalle(c);
  if (id.startsWith("noche:")) return nocheDetalle(c);
  if (id.startsWith("insc:")) return inscDetalleBloques(c);
  if (id.startsWith("vis:")) return visDetalleBloques(c);
  if (id.startsWith("grp:")) return grupoEduDetalle(c, id);
  if (id.startsWith("fe:")) return feDetalle(c, id);
  if (id.startsWith("inm:")) return propiedadDetalle(c, id.slice(4));
  if (id.startsWith("auto:")) return carroDetalle(c, id.slice(5));
  if (id.startsWith("viaje:")) return viajeDetalle(c);
  if (id.startsWith("salida:")) return salidaDetalle(c, id.slice(7));
  if (id.startsWith("rev:")) return resenaDetalle(c);
  if (id.startsWith("msg:")) return mensajeDetalle(c);
  if (id.startsWith("esp:")) return especialidadDetalle(c, id.slice(4));
  if (id.startsWith("svc:")) return servicioDetalle(c, id.slice(4));
  if (id.startsWith("of:") && c.ofi) return oficioDetalle(c, id.slice(3));
  if (id === "svm") return modeloDetalle(c);
  if (id.startsWith("nov:")) return novDetalle(c);
  if (id.startsWith("evt:") && c.evt) return evtDetalle(c);
  if (id.startsWith("door:") && c.evt) return puertaDetalle(c);
  if (id.startsWith("cup:")) return cupDetalle(c);
  if (id.startsWith("vac:") || id.startsWith("vap:")) return jobsDetalle(c);
  return null;
}

/* Avisos de la prueba Pro (trialHome): en Tu página y en Hoy. Cada aviso lleva a Cobros y plan (Tu plan / Decidir / Seguir con Pro). */
function avisosPrueba(c: Ctx, donde: "pag" | "hoy"): Bloque[] {
  const { d, E2, es } = c, t = d.trial;
  if (!t) return [];
  // 8i · En las apps, los avisos de la prueba solo informan: sin botón para decidir ni el precio (la compra de Pro es solo en la web).
  const fin = fechaCorta(t.end, d.hoy.tz, es), plan = (l: string) => (c.compraPro ? { cta: l, onCta: () => c.go("pay", "plan") } : {});
  if (t.phase === "last") return [{ type: "note", tone: "warn", icon: "clock", t: E2(`Mañana termina tu prueba Pro. Ese día tu página pasa a Free: ${d.duerme}. Nada se borra.`, `Your Pro trial ends tomorrow. That day your page goes to Free: ${d.duerme}. Nothing is deleted.`), ...plan(E2("Decidir", "Decide")) } ];
  if (t.phase === "d25") return [{ type: "note", tone: "warn", icon: "clock", t: E2(`Tu prueba Pro termina el ${fin}. Ese día tu página pasa a Free: ${d.duerme}. Nada se borra.`, `Your Pro trial ends ${fin}. That day your page goes to Free: ${d.duerme}. Nothing is deleted.`), ...plan(E2("Decidir", "Decide")) } ];
  if (t.phase === "d20") {
    if (donde === "hoy") return [{ type: "note", tone: "ink", icon: "bolt", t: E2(`En ${t.day} días con Pro: ${d.kpis.viewsTrial} vistas y ${d.kpis.contactsTrial} contactos.`, `In ${t.day} days with Pro: ${d.kpis.viewsTrial} views and ${d.kpis.contactsTrial} contacts.`), ...plan(E2("Ver", "See")) }];
    return [
      { type: "group", k: E2(`LO QUE PASÓ EN TU PRUEBA · ${t.day} DÍAS`, `WHAT HAPPENED IN YOUR TRIAL · ${t.day} DAYS`), first: true },
      { type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : undefined, items: [
        { k: E2("VISTAS", "VIEWS"), v: String(d.kpis.viewsTrial), s: E2("en Destacados y en tu página", "in Featured and on your page") },
        { k: E2("CONTACTOS", "CONTACTS"), v: String(d.kpis.contactsTrial), s: E2("llamadas, WhatsApp y mensajes", "calls, WhatsApp and messages") },
      ] },
      c.compraPro ? { type: "note", tone: "info", icon: "star", t: E2(`Todo esto sigue por ${usd(Math.round(PRECIO_PRO * 100))} al mes. Tu prueba termina el ${fin}.`, `All of this continues for ${usd(Math.round(PRECIO_PRO * 100))} a month. Your trial ends ${fin}.`), ...plan(E2("Seguir con Pro", "Keep Pro")) }
        : { type: "note", tone: "info", icon: "star", t: E2(`Tu prueba Pro termina el ${fin}.`, `Your Pro trial ends ${fin}.`) },
    ];
  }
  if (donde === "hoy") return [];
  return [{ type: "note", tone: "info", icon: "star", t: E2(`Estás construyendo con Pro · quedan ${t.left} días de prueba. Termina el ${fin}.`, `You are building with Pro · ${t.left} trial days left. Ends ${fin}.`), ...plan(E2("Tu plan", "Your plan")) }];
}

function resumen(c: Ctx, k: string) {
  const { d, E2 } = c;
  if (k === "hor") return d.st.text;
  if (k === "fotos") return `${d.fotos.length} ${E2("fotos", "photos")} · ${d.logo ? "logo" : E2("sin logo", "no logo")}`;
  if (k === "about") { const a = d.about?.es ?? ""; return a ? (a.length > 56 ? `${a.slice(0, 56)}…` : a) : E2("Sin escribir", "Not written"); }
  if (k === "ver") return selloL(c).t;
  if (k === "nov") { const n = d.novedades; return !d.pro ? siVendePro(c, E2("Con Pro", "With Pro"), E2("No está en tu plan", "Not in your plan")) : n.vivas ? E2(`${n.vivas} en vivo${n.prog ? ` · ${n.prog} programadas` : ""}`, `${n.vivas} live${n.prog ? ` · ${n.prog} scheduled` : ""}`) : n.prog ? E2(`${n.prog} programadas`, `${n.prog} scheduled`) : E2("Sin publicar", "Nothing posted"); }
  if (k === "cup") { const n = d.cupones; return !d.pro ? (n.codigos ? E2(`${n.codigos} por validar`, `${n.codigos} to validate`) : siVendePro(c, E2("Con Pro", "With Pro"), E2("No está en tu plan", "Not in your plan"))) : n.vivos || n.pend ? E2(`${n.vivos} en la Comunidad${n.pend ? ` · ${n.pend} por aprobar` : ""}`, `${n.vivos} live${n.pend ? ` · ${n.pend} pending` : ""}`) : E2("Sin cupones", "No coupons"); }
  if (k === "resenas") { const r = d.resenas; return r.n ? `★ ${r.avg?.toFixed(1)} · ${r.n}${d.pro && r.norep ? E2(` · ${r.norep} sin responder`, ` · ${r.norep} unanswered`) : ""}` : E2("Aún sin reseñas", "No reviews yet"); }
  if (k === "lic") return resumenLicencias(c);
  if (k === "conf") return resumenConfianza(c);
  const ok = d.equipo.filter((p) => p.st === "ok").length, inv = d.equipo.filter((p) => p.st === "inv").length;
  return `${ok} ${E2("en tu página", "on your page")}${inv ? (inv === 1 ? E2(" · 1 invitación", " · 1 invite") : E2(` · ${inv} invitaciones`, ` · ${inv} invites`)) : ""}`;
}

/* Tu página (DASH-PAGINA, inicio del panel). */
function pagina(c: Ctx): (Bloque | null)[] {
  const { d, E2, es } = c, f = d.fuerza, out: (Bloque | null)[] = [...avisosAdmin(c, "pag")];
  if (d.st.closedToday) out.push({ type: "note", tone: "warn", icon: "clock", t: cerradoHoy(c), cta: E2("Abrir", "Open"), onCta: () => c.guardaHorario(() => cerrarPorHoy(d.id, false), E2("Abierto otra vez.", "Open again.")) });
  out.push({
    type: "hero", t: d.name, ini: d.ph ? "" : d.name.slice(0, 1), ph: d.ph ? `url("${d.ph}")` : "", st: d.st.text.toUpperCase(),
    stFg: d.st.open ? "var(--tl-signal)" : "var(--tl-pro)", stDot: d.st.open ? "var(--tl-signal)" : "var(--tl-pro)", plan: d.pro ? "PRO" : "FREE", planV: d.pro ? "pro" : "filter",
    kpis: [
      { v: d.kpis.views7.toLocaleString("en-US"), k: E2("VISTAS · 7 DÍAS", "VIEWS · 7 DAYS"), s: `+${Math.round(d.kpis.views7 / 7)}${E2(" por día", " a day")}` },
      { v: String(d.kpis.contacts7), k: E2("CONTACTOS · 7 DÍAS", "CONTACTS · 7 DAYS"), s: E2("llamadas, WhatsApp, mensajes", "calls, WhatsApp, messages") },
      { v: String(f.sc), k: E2("FUERZA DEL PERFIL", "PROFILE STRENGTH"), s: f.tasks.length ? E2(`faltan ${f.tasks.length} cosas`, `${f.tasks.length} things left`) : E2("completo", "complete"), sFg: f.tasks.length ? "var(--tl-pro)" : "var(--tl-signal)" },
    ],
    acts: [
      c.lim ? { l: E2("Ver mi página", "View my page"), icon: "store", onClick: () => c.verPagina() }
        : { l: E2("Ver como cliente", "View as client"), icon: "store", onClick: () => window.open(`/n/${d.id}`, "_blank") },
      { l: E2("Compartir", "Share"), icon: "share", onClick: () => {
        const u = `${location.origin}/n/${d.id}`;
        void compartirNativo({ titulo: d.name, url: u }).then((r) => { if (r === "copiado") c.toast(`${u.replace(/^https?:\/\//, "")}${E2(" · link copiado", " · link copied")}`); });
      } },
    ],
  });
  out.push(...avisosPrueba(c, "pag"));
  if (!d.sells) out.push(...faltaRadio(c), ...faltaEspecialidades(c, faltaCuenta(c))); // sin «Hoy» en su barra, aquí es donde lo ve
  // C-002 · Patrocinio desde Inicio (Tu página), para quien maneja los cobros.
  if (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("pay")) out.push({ type: "rows", items: [patFila(c, c.patRes ?? null)] });
  if (f.tasks.length) {
    const svcPro = (p: string) => p === "mod" && d.cat === "NEG-PRO";
    const todas = d.onb || c.ui.allTasks;
    out.push({
      type: "rows", k: d.onb ? E2(`LO QUE SIGUE · TU PÁGINA AL ${f.sc} %`, `WHAT’S NEXT · YOUR PAGE AT ${f.sc} %`) : E2("LO QUE MÁS TE AYUDA AHORA", "WHAT HELPS MOST NOW"),
      link: f.tasks.length > 2 && !d.onb ? E2(`Ver las ${f.tasks.length}`, `See all ${f.tasks.length}`) : undefined, onLink: () => c.setUi({ allTasks: !c.ui.allTasks }),
      items: f.tasks.slice(0, todas ? 20 : 2).map((t): Fila => ({ icon: "bolt", ibg: "rgba(255,176,32,.14)", ifg: "var(--tl-pro-ink)", t: es ? t.t[0] : t.t[1], s: (es ? t.g[0] : t.g[1]) || undefined, r: `+${t.p}`, compact: true, chev: HECHOS.has(t.part) || svcPro(t.part) ? undefined : false, onClick: HECHOS.has(t.part) ? () => c.go("pag", t.part) : svcPro(t.part) ? () => c.go("mod", "servicios") : undefined })),
    });
  }
  const cols2 = c.desk && c.w >= 1100 && !c.detCol ? "repeat(2,minmax(0,1fr))" : undefined;
  const grp = (k: string, keys: string[]): Bloque => ({ type: "rows", k, cols: cols2, items: keys.map((p) => { const P = PARTS.find((x) => x.k === p)!; return { icon: P.icon, t: E2(...P.l), s: resumen(c, p), onClick: () => c.go("pag", p) }; }) });
  out.push(grp(E2("LO QUE VEN LOS CLIENTES", "WHAT CLIENTS SEE"), ["hor", "fotos", "about"]), grp(E2("CONTENIDO", "CONTENT"), ["nov", "resenas", ...(abre(d, "team") ? ["equipo"] : [])]), grp(E2("CONFIANZA Y NÚMEROS", "TRUST AND NUMBERS"), [...(d.conf ? ["conf"] : []), ...(d.lic ? ["lic"] : []), "ver"]));
  if (!d.pro && !d.trialUsed) out.push({ type: "note", tone: "warn", icon: "star", t: E2(`Con Free tu página es una sola, sin pestañas, y se ven ${d.fotosFree} fotos y ${d.itemsFree} ${d.itemsW[0]}${d.freeCorta ? "" : "; el resto sale con «Ver todos»"}. Nada se borra.`, `On Free your page is a single page, no tabs, showing ${d.fotosFree} photos and ${d.itemsFree} ${d.itemsW[1]}${d.freeCorta ? "" : "; the rest open with “See all”"}. Nothing is deleted.`) });
  return out;
}

/* BEL-4 · Belleza a domicilio sin su radio o sin su punto: se dice qué no recibe y se va a donde se pone (Dirección y mapa). */
function faltaRadio(c: Ctx): Bloque[] {
  const { d, E2 } = c;
  if (!d.domFalta) return [];
  return [{ type: "note", tone: "warn", icon: "pin", t: d.op === "casa" ? E2("Pon hasta dónde llegas: sin tu punto y tu radio no recibes reservas en línea. Tu página dice «Escríbele».", "Set how far you go: without your point and your radius you get no online bookings. Your page says “Message them”.")
    : E2("Pon hasta dónde llegas: sin tu punto y tu radio solo recibes reservas en el local, no a domicilio.", "Set how far you go: without your point and your radius you only get bookings at the shop, not at the client’s place."), ...(d.kind !== "owner" && !d.partes.includes("all") && !d.partes.includes("page") ? {} : { cta: E2("Poner mi radio", "Set my radius"), onCta: () => c.go("pag", "dir") }) }];
}

/* E-5 · Quién cerró por hoy: tú, o la persona de tu equipo que lo tocó. */
const cerradoHoy = ({ E2, d }: Ctx) => d.st.cerro
  ? E2(`${d.st.cerro} cerró por hoy: tu página dice «Cerrado hoy» y no recibes pedidos ni citas. Mañana abres normal.`, `${d.st.cerro} closed for today: your page says “Closed today” and you get no orders or bookings. Tomorrow you open as usual.`)
  : E2("Cerraste por hoy: tu página dice «Cerrado hoy» y no recibes pedidos ni citas. Mañana abres normal.", "You closed for today: your page says “Closed today” and you get no orders or bookings. Tomorrow you open as usual.");
/* Hoy (DASH-HOY): pedidos de Comida (2c). Citas, mensajes y reseñas llegan con sus bloques. */
function hoy(c: Ctx): (Bloque | null)[] {
  const { d, E2, es } = c, out: (Bloque | null)[] = [...avisosAdmin(c, "hoy"), ...d.anuncios.map((a): Bloque => ({ type: "note", tone: "info", icon: "bell", t: a.text }))];
  if (d.st.closedToday) out.push({ type: "note", tone: "warn", icon: "clock", t: cerradoHoy(c), cta: E2("Abrir", "Open"), onCta: () => c.guardaHorario(() => cerrarPorHoy(d.id, false), E2("Abierto otra vez.", "Open again.")) });
  const nc = c.porCerrar ?? 0; // CIT-3 · la tarea se queda hasta que no quede ninguna
  if (nc) out.push({ type: "note", tone: "warn", icon: "calendar", t: c.porOtra ? (nc === 1 ? E2("Tienes 1 reserva por decidir", "You have 1 booking to sort out") : E2(`Tienes ${nc} reservas por decidir`, `You have ${nc} bookings to sort out`)) : nc === 1 ? E2("Tienes 1 reserva en un día que cierras", "You have 1 booking on a day you close") : E2(`Tienes ${nc} reservas en días que cierras`, `You have ${nc} bookings on days you close`), cta: E2("Resolver", "Sort out"), onCta: () => c.setUi({ resolver: true }) });
  out.push(...vivosBloques(c)); // C-4a · cerró por hoy: los pedidos de hoy que siguen vivos
  const [y, m, dd] = d.hoy.fecha.split("-").map(Number), hora = fmtHora(Number(d.hoy.hm.slice(0, 2)) + Number(d.hoy.hm.slice(3)) / 60);
  const fecha = es ? `${DIA_L(es)[d.hoy.dow]!} ${dd} ${MES(es)[m! - 1]!.toUpperCase()}` : `${DIA_L(es)[d.hoy.dow]!} ${MES(es)[m! - 1]!.toUpperCase()} ${dd}`;
  void y;
  out.push({ type: "head", lim: "saludo", eye: `${E2("HOY", "TODAY")} · ${fecha} · ${hora}`, t: `${d.hoy.saludo}, ${d.yo ?? d.owner ?? d.name}` }); // E-5 · saluda a quien abre, no siempre a quien es dueño
  // 9h · Acceso anticipado (§3.1): la ciudad todavía no abre; el negocio arma su página y sabe cuándo se verá.
  if (!d.ciudadAbierta) out.push({ type: "note", tone: "info", icon: "calendar", t: E2(`Tu página se ve el día que abra ${d.ciudad}. Mientras, ármala: lo que vendes, tu horario y tus fotos.`, `Your page shows the day ${d.ciudad} opens. Meanwhile, build it: what you sell, your hours and your photos.`) });
  out.push(...avisosPrueba(c, "hoy"));
  out.push(...faltaEspecialidades(c, faltaCuenta(c)));
  out.push(...faltaRadio(c));
  // Pedidos (Comida): cifras, los que esperan respuesta y la agenda de hoy (Panel v2 · DASH-HOY).
  // Noche (4na): la fila de esta noche se cambia desde Hoy (la puerta), sin entrar a Lo que vendes.
  if (c.svc?.noche && !c.svc.noche.porFecha && !c.noc?.baja) out.push(filaAhoraBloque(c, c.svc.noche, true));
  out.push(...hoyPausa(c), ...hoyEmergencias(c));
  out.push(...hoyPedidos(c));
  out.push(...hoyMensajes(c));
  out.push(...hoyResenas(c));
  out.push(...hoyCupon(c)); // 9n-2 · validar un cupón desde Hoy (L673)
  out.push(...hoyAyudas(c));
  out.push(...hoyAyudasCitas(c));
  out.push(...hoyPlanes(c));
  out.push(...hoyFila(c));
  out.push(...hoyEspera(c));
  out.push(...hoyFiestas(c));
  out.push(...hoyEvp(c));
  out.push(...hoyViajes(c));
  out.push(...hoyNoche(c));
  out.push(...hoyInsc(c));
  out.push(...hoyVis(c));
  out.push(...hoyMercado(c));
  out.push(...hoyApartados(c));
  out.push(...hoyRespondidas(c));
  out.push(...hoyRentas(c));
  out.push(...hoyJobs(c));
  out.push({ type: "group", k: E2("ACCIONES RÁPIDAS", "QUICK ACTIONS") });
  const enFila = c.rsv?.fila?.hay ?? 0, cierra = () => { c.setUi({ cierraHoy: null }); c.guardaHorario(() => cerrarPorHoy(d.id, true), E2("Cerrado por hoy. Tu página lo dice.", "Closed for today. Your page says so."), undefined, true); };
  // C-11a · Con gente en la fila se pregunta: cerrar los saca, y abrir de nuevo no los devuelve.
  if (!d.st.closedToday && enFila && c.ui.cierraHoy) out.push({ type: "note", tone: "warn", icon: "users", t: E2(`Hay ${enFila} en la fila de hoy. Si cierras, los que esperan salen y se les avisa; a quien ya llamaste se le deja media hora. Abrir de nuevo no los devuelve.`, `There ${enFila === 1 ? "is" : "are"} ${enFila} on today’s list. If you close, those waiting come off and are told; anyone you already called gets half an hour. Reopening does not bring them back.`) },
    { type: "acts", items: [{ l: E2("Sí, cerrar por hoy", "Yes, close for today"), v: "danger", icon: "clock", off: c.pending, onClick: cierra }, { l: E2("Seguir abierto", "Stay open"), v: "secondary", icon: null, onClick: () => c.setUi({ cierraHoy: null }) }] });
  else out.push({ type: "acts", items: [d.st.closedToday
    ? { l: E2("Abrir de nuevo", "Reopen"), icon: "clock", onClick: () => c.run(() => cerrarPorHoy(d.id, false), E2("Abierto otra vez.", "Open again.")) }
    : { l: E2("Cerrar por hoy", "Close for today"), icon: "clock", onClick: () => { if (!enFila) return cierra(); c.setUi({ cierraHoy: true }); setTimeout(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }), 60); /* es lo último de Hoy: que la respuesta no quede debajo de la barra */ } }] });
  return out;
}

/* Fotos y portada (sub fotos). La portada es la primera foto de la galería. Todo se guarda al instante. */
function fotos(c: Ctx): (Bloque | null)[] {
  const { d, E2 } = c, out: (Bloque | null)[] = [], g: { id: string; url: string }[] = c.ui.orden ?? d.fotos, sel: number = c.ui.gSel ?? -1;
  const subir = (multi: boolean, como: "gallery" | "cover" | "logo") => c.pickFiles(multi, async (files) => {
    const ids: string[] = [];
    for (const f of juntas("business", files.slice(0, 12))) {
      const r = await subirFoto(f);
      if (!r.ok || !r.id) { c.toast(r.mensaje ? (c.es ? r.mensaje.es : r.mensaje.en) : E2("Una foto no se pudo abrir.", "A photo could not be opened.")); continue; }
      ids.push(r.id);
    }
    if (!ids.length) return;
    if (como === "logo") c.run(() => logoPoner(d.id, ids[0]!), E2("Listo. Ya se ve en tu página.", "Done. It shows on your page now."));
    else if (como === "cover") c.run(() => fotosAgregar(d.id, ids.slice(0, 1), true), E2("Listo. Ya se ve en tu página.", "Done. It shows on your page now."), () => c.setUi({ orden: null, gSel: -1 }));
    else c.run(() => fotosAgregar(d.id, ids), ids.length === 1 ? E2("1 foto agregada.", "1 photo added.") : E2(`${ids.length} fotos agregadas.`, `${ids.length} photos added.`), () => c.setUi({ orden: null, gSel: -1 }));
  });
  const mv = (a: number, b: number) => {
    if (a < 0 || b < 0 || b >= g.length) return;
    const n = g.slice(); const [x] = n.splice(a, 1); n.splice(b, 0, x!);
    c.setUi({ orden: n, gSel: b });
    c.run(() => fotosOrden(d.id, n.map((z) => z.id)), b === 0 ? E2("Listo. Ya se ve en tu página.", "Done. It shows on your page now.") : undefined, () => c.setUi({ orden: null }));
  };
  // R3 · Fotos de quien mira que la revisión automática no publicó: un aviso sobrio con el número y el enlace a Mi cuenta › Avisos de moderación.
  if (d.sinPublicar > 0) out.push({ type: "note", tone: "info", icon: "image", t: d.sinPublicar === 1
    ? E2("Tienes 1 foto sin publicar. Está en revisión o no se pudo publicar: ahí ves el motivo y puedes pedir que la revise una persona.", "You have 1 photo that isn’t published. It is under review or could not be published: there you see why and can ask a person to review it.")
    : E2(`Tienes ${d.sinPublicar} fotos sin publicar. Están en revisión o no se pudieron publicar: ahí ves el motivo y puedes pedir que las revise una persona.`, `You have ${d.sinPublicar} photos that aren’t published. They are under review or could not be published: there you see why and can ask a person to review them.`),
    cta: E2("Verlas", "See them"), onCta: () => window.location.assign("/cuenta/moderacion") });
  if (d.adm.fotos.length) out.push({ type: "note", tone: "warn", icon: "image", t: E2(`To'Latino quitó ${d.adm.fotos.length === 1 ? "1 foto" : `${d.adm.fotos.length} fotos`} de tu página: ${[...new Set(d.adm.fotos.filter(Boolean))].join(" · ")}. Si crees que es un error, escríbenos.`, `To'Latino removed ${d.adm.fotos.length === 1 ? "1 photo" : `${d.adm.fotos.length} photos`} from your page: ${[...new Set(d.adm.fotos.filter(Boolean))].join(" · ")}. If you think it is a mistake, write to us.`), cta: E2("Escribir a Soporte", "Write to Support"), onCta: () => window.location.assign(`/soporte?negocio=${encodeURIComponent(d.id)}&nuevo=1&tema=cuenta`) });
  if (!d.pro && g.length > d.fotosFree) out.push({ type: "note", tone: "warn", icon: "image", t: siVendePro(c, E2(`Con Free tu página muestra las primeras ${d.fotosFree} fotos de tu galería. Las otras ${g.length - d.fotosFree} quedan guardadas y salen con Pro.`, `On Free your page shows the first ${d.fotosFree} photos of your gallery. The other ${g.length - d.fotosFree} stay saved and show with Pro.`), E2(`Con Free tu página muestra las primeras ${d.fotosFree} fotos de tu galería. Las otras ${g.length - d.fotosFree} quedan guardadas.`, `On Free your page shows the first ${d.fotosFree} photos of your gallery. The other ${g.length - d.fotosFree} stay saved.`)) });
  out.push({ type: "rows", k: E2("PORTADA Y LOGO", "COVER AND LOGO"), cols: c.desk && c.w >= 1100 && !c.detCol ? "repeat(2,minmax(0,1fr))" : undefined, items: [
    { img: g[0] ? `url("${g[0].url}")` : undefined, imgIni: g[0] ? undefined : " ", imgW: "56px", t: E2("Portada", "Cover"), s: E2("Lo primero que ven. Es la primera foto de tu galería.", "The first thing people see. It is the first photo of your gallery."), acts: [{ l: E2("Elegir otra", "Choose another"), icon: "image", off: c.pending, onClick: () => subir(false, "cover") }] },
    { img: d.logo ? `url("${d.logo}")` : undefined, imgIni: d.logo ? undefined : d.name.slice(0, 1), imgW: "56px", t: "Logo", s: d.logo ? E2("Se ve junto al nombre.", "Shows next to the name.") : E2("Sin logo: se usa tu inicial.", "No logo: your initial is used."),
      acts: [{ l: d.logo ? E2("Cambiar", "Change") : E2("Subir logo", "Upload logo"), icon: "image", off: c.pending, onClick: () => subir(false, "logo") }].concat(d.logo ? [{ l: E2("Usar inicial", "Use initial"), icon: null as any, off: c.pending, onClick: () => c.run(() => logoPoner(d.id, null), E2("Listo. Ya se ve en tu página.", "Done. It shows on your page now.")) }] : []) },
  ] });
  out.push(...videoBloques(c));
  out.push({
    type: "photos", k: E2("GALERÍA · TOCA UNA PARA MOVERLA", "GALLERY · TAP ONE TO MOVE IT"), count: `${g.length}${E2(" FOTOS", " PHOTOS")}${!d.pro && g.length > d.fotosFree ? E2(` · FREE MUESTRA ${d.fotosFree}`, ` · FREE SHOWS ${d.fotosFree}`) : ""}`, cols: c.desk ? 4 : 3,
    items: g.map((p, i) => ({ key: p.id, bg: `url("${p.url}")`, tag: i === 0 ? E2("PORTADA", "COVER") : !d.pro && i >= d.fotosFree ? E2("NO SE VE", "HIDDEN") : "", on: sel === i, onClick: () => c.setUi({ gSel: sel === i ? -1 : i }) })),
    onAdd: () => subir(true, "gallery"), addL: E2("Agregar fotos", "Add photos"),
    selActs: sel >= 0 && sel < g.length ? [
      { l: E2("Antes", "Earlier"), icon: "chevronLeft", off: sel === 0 || c.pending, onClick: () => mv(sel, sel - 1) },
      { l: E2("Después", "Later"), icon: "chevronRight", off: sel === g.length - 1 || c.pending, onClick: () => mv(sel, sel + 1) },
      { l: E2("Usar de portada", "Use as cover"), v: "soft", icon: "image", off: sel === 0 || c.pending, onClick: () => mv(sel, 0) },
      { l: E2("Quitar", "Remove"), icon: "trash", off: g.length <= 1 || c.pending, onClick: () => { const m = g[sel]!; c.run(() => fotoQuitar(d.id, m.id), undefined, () => c.setUi({ gSel: -1, orden: null })); } },
    ] : [],
  });
  out.push({ type: "note", tone: "info", icon: "image", t: E2("Las tres primeras fotos de tu galería son las que salen en tu tarjeta de las listas: la primera, grande. Con Free sale solo la portada.", "The first three photos of your gallery are the ones shown on your card in the lists: the first one, large. On Free only the cover shows.") });
  out.push({ type: "note", tone: "info", icon: "image", t: E2("Las fotos con gente y comida real reciben más clics que los logos y los carteles.", "Photos with real people and food get more clicks than logos and posters.") });
  return out;
}

/* C-001 · «Video de presentación · Pro» y «Hoy en el barrio · tu anillo» (canvas tolatino-master+, Panel v2 · Tu página › Fotos). El video se
   sube a /api/negocio/video (el servidor lo recorta, lo deja en 720p y saca la portada) y queda en revisión; el aprobado de antes sigue. */
function videoBloques(c: Ctx): (Bloque | null)[] {
  const { d, E2 } = c, v = d.video, cols2 = c.desk && c.w >= 1100 && !c.detCol ? "repeat(2,minmax(0,1fr))" : undefined;
  if (!d.pro && !c.compraPro && !v.aprobado) return [];
  const mmss = (s: number) => `0:${String(Math.min(59, Math.round(s))).padStart(2, "0")}`;
  if (!d.pro) return [{ type: "rows", k: E2("VIDEO DE PRESENTACIÓN · PRO", "INTRO VIDEO · PRO"), cols: cols2, items: [
    // S-47 · Sin Pro no se ve en su página, pero sigue siendo suyo: lo ve aquí, por su dirección privada.
    v.aprobado ? { img: `url("${v.aprobado.poster}")`, imgW: "56px", t: `${E2("Tu video", "Your video")} · ${mmss(v.aprobado.segundos)}`, s: siVendePro(c, E2("Guardado. Vuelve con Pro.", "Saved. Comes back with Pro."), E2("Guardado: hoy no sale en tu página.", "Saved: it does not show on your page today.")),
      acts: [{ l: E2("Ver", "Watch"), icon: "image", onClick: () => { window.open(v.aprobado!.src, "_blank", "noopener"); } }, ...(c.compraPro ? [{ l: "Pro", icon: "lock" as const, onClick: ctaPro(c, "Pro").onCta! }] : [])] } :
    { icon: "image", t: E2("Tu video", "Your video"), s: siVendePro(c, E2("Un video corto que se mueve en tu tarjeta y arriba de tu página. Es de Pro.", "A short video that plays on your card and at the top of your page. It is Pro.")),
      acts: [{ l: "Pro", icon: "lock", onClick: ctaPro(c, "Pro").onCta! }] }] }];
  const pct: number | null = c.ui.vSub ?? null;
  const subir = () => c.pickFiles(false, (files) => {
    const f = files[0];
    if (!f) return;
    // Cloudflare gratis corta en 100 MB: el tope (el mismo de app/api/negocio/video) se mira ANTES de subir; lo que ya había no se toca.
    if (f.size > 95 * 1024 * 1024) { c.toast(E2("El video pesa demasiado (máximo 95 MB).", "The video is too large (95 MB max).")); return; }
    c.setUi({ vSub: 0 });
    c.run(() => new Promise((ok) => {
      const x = new XMLHttpRequest(), fd = new FormData();
      fd.append("video", f);
      x.open("POST", `/api/negocio/video?negocio=${encodeURIComponent(d.id)}`);
      x.upload.onprogress = (e) => { if (e.lengthComputable) c.setUi({ vSub: Math.min(99, Math.round((e.loaded / e.total) * 100)) }); };
      x.onload = () => { let j: { ok?: boolean; mensaje?: { es: string; en: string } } = {}; try { j = JSON.parse(x.responseText); } catch { /* sin cuerpo */ } ok(j.ok ? { ok: true } : { ok: false, mensaje: j.mensaje ?? { es: "No se pudo subir el video. Prueba otra vez.", en: "The video could not be uploaded. Try again." } }); };
      x.onerror = () => ok({ ok: false, mensaje: { es: "Sin conexión. El video no se subió.", en: "No connection. The video was not uploaded." } });
      x.send(fd);
    }) as Promise<{ ok: true } | { ok: false; mensaje: { es: string; en: string } }>, E2("Video subido. Lo revisamos en menos de 24 h.", "Video uploaded. We review it in under 24 h."), () => c.setUi({ vSub: null }));
  }, "video/*");
  const quitar = { l: E2("Quitar", "Remove"), icon: "trash", off: c.pending || pct != null, onClick: () => c.run(() => videoQuitar(d.id), E2("Quitamos tu video. Tu página vuelve a la foto de portada.", "Video removed. Your page goes back to the cover photo.")) };
  const cambiar = { l: E2("Cambiar video", "Change video"), icon: "image", off: c.pending || pct != null, onClick: subir };
  const fila = pct != null
    ? { icon: "image", t: E2(`Subiendo… ${pct} %`, `Uploading… ${pct} %`), s: pct >= 99 ? E2("Lo estamos preparando. Puede tardar un minuto.", "We are getting it ready. It can take a minute.") : E2("No cierres esta pantalla.", "Don’t close this screen."), acts: [] }
    : v.revision
      ? { img: `url("${v.revision.poster}")`, imgW: "56px", t: `${E2("Tu video", "Your video")} · ${mmss(v.revision.segundos)}`, s: E2("En revisión · menos de 24 h. Mientras, sale tu foto de portada.", "In review · under 24 h. Meanwhile your cover photo shows.") + (v.aprobado ? E2(" (o el video que ya tenías)", " (or the video you already had)") : ""), acts: [cambiar, quitar] }
      : v.aprobado
        ? { img: `url("${v.aprobado.poster}")`, imgW: "56px", t: `${E2("Tu video", "Your video")} · ${mmss(v.aprobado.segundos)}`, s: E2("Aprobado · se mueve en tu tarjeta y arriba de tu página.", "Approved · plays on your card and at the top of your page."), acts: [cambiar, quitar] }
        : v.oculto
          ? { icon: "ban", t: E2("Lo ocultó To'Latino", "Hidden by To'Latino"), s: E2(`Motivo: ${v.oculto.motivo.es.replace(/\.$/, "")}. Puedes subir otro.`, `Reason: ${v.oculto.motivo.en.replace(/\.$/, "")}. You can upload another one.`), acts: [{ ...cambiar, l: E2("Subir otro", "Upload another") }] }
        : v.rechazado
          ? { icon: "image", t: E2("No aprobado", "Not approved"), s: `${E2("No aprobado", "Not approved")}${v.rechazado.motivo.es ? ` · ${E2(v.rechazado.motivo.es, v.rechazado.motivo.en)}` : ""}`, acts: [{ ...cambiar, l: E2("Subir otro", "Upload another") }] }
          : { icon: "image", t: E2("Sin video", "No video"), s: E2("Tu tarjeta y tu página muestran tu foto de portada.", "Your card and page show your cover photo."), acts: [{ l: E2("Subir video", "Upload video"), icon: "image", off: c.pending, onClick: subir }] };
  return [
    { type: "rows", k: E2("VIDEO DE PRESENTACIÓN · PRO", "INTRO VIDEO · PRO"), cols: cols2, items: [fila] },
    { type: "note", tone: "info", icon: "image", t: E2("Hasta 30 segundos. Que se vea tu trabajo o tu local. Sin música de otros artistas: en Instagram tiene permiso, aquí no.", "Up to 30 seconds. Show your work or your place. No music by other artists: Instagram has permission, here it does not.") },
    { type: "rows", k: E2("HOY EN EL BARRIO · TU ANILLO", "TODAY NEARBY · YOUR RING"), cols: cols2, items: [
      { icon: "news", t: E2("Tus novedades de hoy", "Your updates today"), s: E2("Lo que publicas en Novedades sale 24 h en la caja HOY de tu tarjeta y en el anillo de tu logo.", "What you post in Updates shows for 24 h in the TODAY box of your card and in the ring on your logo."), acts: [{ l: E2("Publicar", "Post"), icon: "plus", onClick: () => c.go("pag", "nov") }] },
      // 3 dic (Apple 2.1) · «Pronto» es una función que aún no existe: dentro de las apps de las tiendas no se muestra (c.compraPro es false solo ahí,
      // lo decide el servidor con el rótulo TLApp; guardián sinEnConstruccion). En la web sigue como aviso de lo que viene.
      ...(c.compraPro ? [{ icon: "share", t: E2("Tus historias de Instagram", "Your Instagram stories"), s: E2("Pronto: conecta tu Instagram y tus historias salen en el mismo anillo.", "Coming soon: connect your Instagram and your stories show in the same ring."), acts: [] }] : []),
    ] },
  ];
}

/* Horario (sub hor). Free: un tramo por día; Pro: dos. 9n: feriados, vacaciones, días propios y temporada (especialesBloques). */
function horario(c: Ctx): { blocks: (Bloque | null)[]; ed: Editor } {
  const { d, E2, es } = c, F = c.form<{ hours: DiaPanel[] }>(`hor:${d.id}`, { hours: d.horas }), out: (Bloque | null)[] = [];
  const mk = (on: boolean, a: number, b: number): DiaPanel => ({ on, a, b, two: false, a2: 17, b2: 21 }), I = [0, 1, 2, 3, 4, 5, 6];
  const TPL: [string, Bi, () => DiaPanel[]][] = [
    ["lv", ["Lun–Vie 9–6", "Mon–Fri 9–6"], () => I.map((i) => mk(i < 5, 9, 18))],
    ["ms", ["Mar–Sáb", "Tue–Sat"], () => I.map((i) => mk(i >= 1 && i <= 5, 9, 19))],
    ["fds", ["Solo fines de semana", "Weekends only"], () => I.map((i) => mk(i >= 5, 10, 18))],
    ["todos", ["Todos los días", "Every day"], () => I.map(() => mk(true, 9, 21))],
    ["cita", ["Por cita", "By appointment"], () => I.map((i) => mk(i < 6, 9, 18))],
  ];
  out.push(notaHorarioOtroDia(c)); // F-1 · lo ya pedido para otro día no se cancela al cambiar el horario
  out.push({ type: "chips", k: E2("EMPIEZA CON UNA PLANTILLA", "START FROM A TEMPLATE"), items: TPL.map(([, l, f]) => ({ l: E2(...l), v: "filter", onClick: () => F.set({ hours: f() }) })) });
  // Cómo se ve hoy, con el borrador (la misma regla que la ficha).
  const filas = aBase(F.d.hours), t = Number(d.hoy.hm.slice(0, 2)) * 60 + Number(d.hoy.hm.slice(3)), mm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const hoyF = filas.find((x) => x.weekday === d.hoy.dow), ayer = filas.find((x) => x.weekday === (d.hoy.dow + 6) % 7);
  const abierto = !d.st.closedToday && (!!hoyF?.open && hoyF.ranges.some(([a, b]) => mm(a) <= t && (mm(b) > t || mm(b) <= mm(a))) || !!ayer?.open && ayer.ranges.some(([a, b]) => mm(b) <= mm(a) && t < mm(b)));
  const st = estado(filas, d.hoy, abierto, es ? "es" : "en", null, d.st.closedToday);
  out.push({ type: "note", tone: st.open ? "ok" : "warn", icon: "clock", t: E2(`Así se ve hoy: ${st.text}`, `How it looks today: ${st.text}`) });
  const setDay = (i: number, p: Partial<DiaPanel>) => F.set({ hours: F.d.hours.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const todayIdx = (d.hoy.dow + 6) % 7, cl = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  out.push({
    type: "hours", free: !d.pro, todayL: E2("HOY", "TODAY"), openK: E2("ABRE", "OPENS"), closeK: E2("CIERRA", "CLOSES"), copyL: E2("Copiar a los días abiertos", "Copy to open days"),
    items: DIAS.map((D, i) => {
      const x = F.d.hours[i]!, open = c.ui.dayOpen === i && x.on, stp = (k: keyof DiaPanel, dv: number, lo: number, hi: number) => () => setDay(i, { [k]: cl((x[k] as number) + dv, lo, hi) } as Partial<DiaPanel>);
      return {
        d: E2(...D), today: i === todayIdx, on: x.on, onTg: () => setDay(i, { on: !x.on }),
        h: x.on ? `${fmtHora(x.a)} – ${fmtHora(x.b)}${x.two ? ` · ${fmtHora(x.a2)} – ${fmtHora(x.b2)}` : ""}` : E2("Cerrado", "Closed"), hFg: x.on ? "var(--tl-ink)" : "rgba(11,14,18,.6)",
        open, onOpen: () => { if (x.on) c.setUi({ dayOpen: c.ui.dayOpen === i ? -1 : i }); },
        aL: fmtHora(x.a), bL: fmtHora(x.b), aM: stp("a", -0.5, 5, x.b - 0.5), aP: stp("a", 0.5, 5, x.b - 0.5), bM: stp("b", -0.5, x.a + 0.5, x.two ? x.a2 : 26), bP: stp("b", 0.5, x.a + 0.5, x.two ? x.a2 : 26),
        ...(x.two ? { a2L: fmtHora(x.a2), b2L: fmtHora(x.b2), a2M: stp("a2", -0.5, x.b, x.b2 - 0.5), a2P: stp("a2", 0.5, x.b, x.b2 - 0.5), b2M: stp("b2", -0.5, x.a2 + 0.5, Math.min(26, x.a + 24)), b2P: stp("b2", 0.5, x.a2 + 0.5, Math.min(26, x.a + 24)) } : {}),
        twoL: x.two ? E2("Quitar el segundo horario", "Remove second window") : E2("Otro horario este día", "Another window this day"),
        onTwo: () => { if (!d.pro) { c.toast(siVendePro(c, E2("Con Free: un horario por día. Los tramos son de Pro.", "On Free: one window per day. Windows are Pro."), E2("Con Free: un horario por día.", "On Free: one window per day."))); return; } setDay(i, x.two ? { two: false } : { two: true, a2: Math.min(25, x.b + 1), b2: Math.min(26, x.b + 4) }); },
        onCopy: () => { F.set({ hours: F.d.hours.map((y) => (y.on ? { ...y, a: x.a, b: x.b, two: x.two, a2: x.a2, b2: x.b2 } : y)) }); c.toast(E2("Copiado a los días abiertos.", "Copied to open days.")); },
      };
    }),
  });
  if (!d.pro) out.push({ type: "note", tone: "warn", icon: "star", t: siVendePro(c, E2("Con Free: un horario por día. Los tramos son de Pro.", "On Free: one window per day. Windows are Pro."), E2("Con Free: un horario por día.", "On Free: one window per day.")) });
  out.push(...especialesBloques(c));
  return { blocks: out, ed: { F, l: E2("Guardar", "Save"), valid: true, apply: (x) => horarioGuardar(d.id, x.hours), onDone: () => c.setUi({ dayOpen: -1 }) } };
}

/* 9n · Feriados, vacaciones, días propios y «Abro por temporada» (L114). Se guardan al tocar (no con «Guardar» del horario); la página, las citas y
   el estado abierto/cerrado los leen del servidor. Compuesto con los bloques del sistema (REVISION 9n). */
function especialesBloques(c: Ctx): (Bloque | null)[] {
  const { d, E2, es } = c, out: (Bloque | null)[] = [];
  const fecha = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(/\./g, "");
  const nm = (b: { es: string; en: string } | null) => (b ? (es ? b.es : b.en || b.es) : "");
  const marcado = (k: string, dia: string) => d.especiales.some((x) => x.feriado === k && x.desde === dia);
  out.push({ type: "group", k: E2("FERIADOS · TOCA LOS QUE CIERRAS", "HOLIDAYS · TAP THE ONES YOU CLOSE") });
  out.push({ type: "chips", help: E2("TU PÁGINA DICE «CERRADO» ESE DÍA Y NO RECIBES PEDIDOS NI CITAS", "YOUR PAGE SAYS “CLOSED” THAT DAY AND YOU GET NO ORDERS OR BOOKINGS"),
    items: d.feriados.slice(0, 10).map((f) => { const on = marcado(f.key, f.dia); return { l: `${nm(f.name)} · ${fecha(f.dia)}`, v: on ? "selected" : "filter",
      onClick: () => c.guardaHorario(() => feriadoMarcar(d.id, f.key, f.dia, !on), on ? E2("Abres ese día como siempre.", "You open that day as usual.") : E2("Listo: ese día sale cerrado.", "Done: that day shows closed."), undefined, !on) }; }) });
  const prox = d.especiales.filter((x) => x.kind !== "season" && !x.feriado), temp = d.especiales.find((x) => x.kind === "season") ?? null;
  const KL: Record<string, [string, string]> = { vacation: ["Vacaciones", "Vacation"], own: ["Día con otro horario", "Day with other hours"], holiday: ["Cerrado", "Closed"], scheduled: ["Día especial", "Special day"] };
  out.push({ type: "group", k: E2("VACACIONES Y DÍAS PROPIOS", "VACATIONS AND YOUR OWN DAYS") });
  if (prox.length) out.push({ type: "rows", items: prox.map((x) => ({ key: x.id, icon: x.cerrado ? "close" : "clock", t: `${x.desde === x.hasta ? fecha(x.desde) : `${fecha(x.desde)} – ${fecha(x.hasta)}`}${x.label ? ` · ${nm(x.label)}` : ""}`,
    s: x.cerrado ? `${E2(...KL[x.kind] ?? KL.holiday!)} · ${E2("cerrado", "closed")}` : `${E2(...KL[x.kind] ?? KL.own!)} · ${x.ranges.map(([a, b]) => `${fmtHora(Number(a.slice(0, 2)) + Number(a.slice(3)) / 60)} – ${fmtHora(Number(b.slice(0, 2)) + Number(b.slice(3)) / 60)}`).join(", ")}`,
    chev: false, compact: true, acts: [{ l: E2("Quitar", "Remove"), v: "secondary", off: c.pending, onClick: () => c.guardaHorario(() => especialQuitar(d.id, x.id), E2("Quitado.", "Removed.")) }] })) });
  const f = c.ui.esp as { kind: "vacation" | "own" | "season"; desde: string; hasta: string; cerrado: boolean; a: string; b: string; nombre: string } | undefined;
  const set = (p: Partial<NonNullable<typeof f>>) => c.setUi({ esp: { ...f!, ...p } });
  const nuevo = (kind: "vacation" | "own" | "season") => c.setUi({ esp: { kind, desde: d.hoy.fecha ?? "", hasta: "", cerrado: kind !== "own", a: "09:00", b: "15:00", nombre: "" } });
  if (f && f.kind !== "season") {
    out.push({ type: "chips", items: ([["vacation", E2("Vacaciones (cerrado)", "Vacation (closed)")], ["own", E2("Un día distinto", "A different day")]] as const).map(([k, l]) => ({ l, v: f.kind === k ? "selected" : "filter", onClick: () => set({ kind: k, cerrado: k !== "own" }) })) });
    out.push({ type: "field", k: E2("DESDE · AAAA-MM-DD", "FROM · YYYY-MM-DD"), val: f.desde, ph: "2026-12-24", onChange: (v) => set({ desde: v.replace(/[^\d-]/g, "").slice(0, 10) }) });
    out.push({ type: "field", k: E2("HASTA · OPCIONAL", "UNTIL · OPTIONAL"), val: f.hasta, ph: f.desde || "2026-12-31", onChange: (v) => set({ hasta: v.replace(/[^\d-]/g, "").slice(0, 10) }) });
    if (f.kind === "own") {
      out.push({ type: "rows", items: [{ icon: "close", t: E2("Cierro ese día", "Closed that day"), tgOn: f.cerrado, onTg: () => set({ cerrado: !f.cerrado }), chev: false }] });
      if (!f.cerrado) out.push({ type: "field", k: E2("ABRO · HH:MM", "OPEN · HH:MM"), val: f.a, onChange: (v) => set({ a: v.replace(/[^\d:]/g, "").slice(0, 5) }) }, { type: "field", k: E2("CIERRO · HH:MM", "CLOSE · HH:MM"), val: f.b, onChange: (v) => set({ b: v.replace(/[^\d:]/g, "").slice(0, 5) }) });
    }
    out.push({ type: "field", k: E2("NOMBRE · OPCIONAL", "NAME · OPTIONAL"), val: f.nombre, max: 60, ph: E2("Ej. Inventario", "e.g. Inventory"), onChange: (v) => set({ nombre: v.slice(0, 60) }) });
    out.push({ type: "acts", items: [{ l: E2("Guardar el día", "Save the day"), v: "primary", icon: "check", off: c.pending || f.desde.length !== 10, onClick: () => c.guardaHorario(() => especialAgregar(d.id, f), E2("Guardado: tu página ya lo dice.", "Saved: your page shows it now."), () => c.setUi({ esp: undefined }), f.cerrado) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ esp: undefined }) }] });
  } else out.push({ type: "acts", items: [{ l: E2("Agregar vacaciones o un día", "Add a vacation or a day"), v: "secondary", icon: "plus", onClick: () => nuevo("vacation") }] });
  out.push({ type: "group", k: E2("ABRO POR TEMPORADA", "SEASONAL") });
  if (temp) out.push({ type: "rows", items: [{ icon: "calendar", t: `${fecha(temp.desde)} – ${fecha(temp.hasta)}`, s: E2("Solo abres en estas fechas: fuera de ellas tu página dice cerrado.", "You only open on these dates: outside them your page says closed."), chev: false, compact: true,
    acts: [{ l: E2("Quitar", "Remove"), v: "secondary", off: c.pending, onClick: () => c.guardaHorario(() => especialQuitar(d.id, temp.id), E2("Abres todo el año.", "You open all year.")) }] }] });
  else if (f?.kind === "season") {
    out.push({ type: "field", k: E2("ABRES DESDE · AAAA-MM-DD", "OPEN FROM · YYYY-MM-DD"), val: f.desde, ph: "2027-05-01", onChange: (v) => set({ desde: v.replace(/[^\d-]/g, "").slice(0, 10) }) });
    out.push({ type: "field", k: E2("HASTA · AAAA-MM-DD", "UNTIL · YYYY-MM-DD"), val: f.hasta, ph: "2027-09-30", onChange: (v) => set({ hasta: v.replace(/[^\d-]/g, "").slice(0, 10) }) });
    out.push({ type: "acts", items: [{ l: E2("Guardar la temporada", "Save the season"), v: "primary", icon: "check", off: c.pending || f.desde.length !== 10 || f.hasta.length !== 10, onClick: () => c.guardaHorario(() => especialAgregar(d.id, f), E2("Guardado: fuera de esas fechas sales cerrado.", "Saved: outside those dates you show closed."), () => c.setUi({ esp: undefined }), true) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ esp: undefined }) }] });
  } else out.push({ type: "rows", items: [{ icon: "calendar", t: E2("Abro todo el año", "Open all year"), s: E2("¿Solo abres unos meses? Pon las fechas y fuera de ellas tu página dice cerrado.", "Only open some months? Set the dates and outside them your page says closed."), chev: false, compact: true,
    acts: [{ l: E2("Poner temporada", "Set a season"), v: "secondary", onClick: () => nuevo("season") }] }] });
  return out;
}

/* Quiénes somos (sub about). */
function about(c: Ctx): { blocks: (Bloque | null)[]; ed: Editor } {
  const { d, E2 } = c, F = c.form<{ es: string; en: string; amen: string[]; precio: number | null; fundado: string; quien: string[] }>(`about:${d.id}`, { es: d.about?.es ?? "", en: d.about?.en ?? "", amen: d.amen, precio: d.precio, fundado: d.fundado ? String(d.fundado) : "", quien: d.quien ?? [] }), out: (Bloque | null)[] = [];
  if (d.adm.about) out.push({ type: "note", tone: "warn", icon: "edit", t: E2("To’Latino editó tu «Quiénes somos». Lo que ves aquí es lo que sale. Si lo cambias, se publica lo tuyo.", "To’Latino edited your “About us”. What you see here is what shows. If you change it, yours is published.") });
  out.push({ type: "field", area: true, rows: 5, max: 300, k: E2("QUIÉNES SOMOS", "ABOUT US"), val: F.d.es, count: `${F.d.es.length}/300`, onChange: (v) => F.set({ es: v }),
    ph: E2("Qué haces, desde cuándo y qué te hace distinto.", "What you do, since when and what makes you different."),
    help: E2("Sale en el Resumen de tu página cuando no hay una persona con sus palabras en «Quién está detrás».", "Shows in your page Overview when there is no person with their own words in “Who is behind it”.") });
  const own = d.equipo.find((p) => p.kind === "owner" && p.st === "ok" && p.bio?.es);
  if (own) out.push({ type: "note", tone: "info", icon: "quote", t: E2(`Hoy tu Resumen muestra las palabras de ${own.name} (se editan en Equipo). Este texto sale si las quitas.`, `Your Overview shows ${own.name}’s words today (edited in Team). This text shows if you remove them.`), ...(abre(d, "team") ? { cta: E2("Equipo", "Team"), onCta: () => c.go("pag", "equipo") } : {}) });
  const FR: Bi[] = [[`Llevo 10 años en ${d.ciudad}.`, `I have spent 10 years in ${d.ciudad}.`], ["Somos una familia que ", "We are a family that "], ["Lo que más nos piden es ", "What people ask for most is "]];
  out.push({ type: "chips", k: E2("EMPIEZA CON", "START WITH"), items: FR.map((x) => { const s = E2(...x); return { l: s.length > 28 ? `${s.slice(0, 28)}…` : s, v: "filter", onClick: () => F.set({ es: `${F.d.es}${F.d.es && !/\s$/.test(F.d.es) ? " " : ""}${x[0]}`.slice(0, 300) }) }; }) });
  out.push({ type: "group", k: E2("EN INGLÉS · OPCIONAL", "IN ENGLISH · OPTIONAL") });
  out.push({ type: "field", area: true, rows: 4, max: 300, k: E2("QUIÉNES SOMOS EN INGLÉS", "ABOUT US IN ENGLISH"), val: F.d.en, count: `${F.d.en.length}/300`, onChange: (v) => F.set({ en: v }), ph: E2("Si lo dejas vacío, sale en español.", "If you leave it empty, it shows in Spanish.") });
  out.push({ type: "group", k: E2("EN TU NEGOCIO", "AT YOUR PLACE") });
  out.push({ type: "chips", k: E2("MARCA LO QUE HAY · SALE EN «EN EL LOCAL»", "MARK WHAT YOU OFFER · SHOWS UNDER “AT THE PLACE”"),
    items: d.amenAll.map((a) => { const on = F.d.amen.includes(a.key); return { l: a.l, v: on ? "selected" : "filter", onClick: () => F.set({ amen: on ? F.d.amen.filter((k) => k !== a.key) : F.d.amen.concat(a.key) }) }; }) });
  // C-018 · Nivel de precio: lo elige el negocio (sale en su tarjeta y en el filtro de precio de su categoría); la sugerencia sale de lo que vende.
  out.push({ type: "group", k: E2("NIVEL DE PRECIO", "PRICE LEVEL") });
  if (d.precioAdm) out.push({ type: "note", tone: "warn", icon: "edit", t: E2("To’Latino ajustó tu nivel de precio. Si lo cambias, se publica lo tuyo.", "To’Latino adjusted your price level. If you change it, yours is published.") });
  out.push({ type: "chips", k: E2("SALE EN TU TARJETA Y EN EL FILTRO DE PRECIO", "SHOWS ON YOUR CARD AND IN THE PRICE FILTER"),
    items: ([[null, E2("Sin indicar", "Not set")], [1, "$"], [2, "$$"], [3, "$$$"]] as const).map(([n, l]) => ({ l, v: F.d.precio === n ? "selected" : "filter", onClick: () => F.set({ precio: n }) })) });
  if (d.precioSug && d.precioSug !== F.d.precio) out.push({ type: "note", tone: "info", icon: "star", t: E2(`Por el precio promedio de lo que vendes, te sugerimos ${"$".repeat(d.precioSug)}.`, `Based on the average price of what you sell, we suggest ${"$".repeat(d.precioSug)}.`), cta: E2("Usar", "Use"), onCta: () => F.set({ precio: d.precioSug }) });
  out.push({ type: "field", k: E2("AÑO EN QUE ABRISTE · OPCIONAL", "YEAR YOU OPENED · OPTIONAL"), val: F.d.fundado, max: 4, ph: "2012", onChange: (v) => F.set({ fundado: v.replace(/\D/g, "").slice(0, 4) }),
    help: E2("Con 10 años o más, sales en el filtro «10 años o más» de tu categoría.", "With 10 years or more, you show in your category’s “10 years or more” filter.") });
  if (F.d.fundado !== "" && F.d.fundado.length !== 4) out.push({ type: "note", falta: true, tone: "warn", t: E2("El año lleva cuatro números.", "The year has four digits.") });
  // C-019 · Para quién atiendes (solo Belleza): alimenta el filtro «Para quién» de /c/belleza. Sin marcar = «sin indicar»: no sales al filtrar por quién.
  if (d.quien) {
    out.push({ type: "group", k: E2("PARA QUIÉN ATIENDES", "WHO YOU SERVE") });
    if (d.quienAdm) out.push({ type: "note", tone: "warn", icon: "edit", t: E2("To’Latino ajustó para quién atiendes. Si lo cambias, se publica lo tuyo.", "To’Latino adjusted who you serve. If you change it, yours is published.") });
    out.push({ type: "chips", k: E2("MARCA TODOS LOS QUE APLIQUEN · SALE EN EL FILTRO «PARA QUIÉN»", "MARK ALL THAT APPLY · SHOWS IN THE “FOR WHOM” FILTER"),
      items: QUIEN_BELLEZA.map(([k, es, en]) => { const on = F.d.quien.includes(k); return { l: E2(es, en), v: on ? "selected" : "filter", onClick: () => F.set({ quien: on ? F.d.quien.filter((q) => q !== k) : QUIEN_BELLEZA.map((q) => q[0]).filter((q) => q === k || F.d.quien.includes(q)) }) }; }) });
    if (!F.d.quien.length) out.push({ type: "note", tone: "info", icon: "users", t: E2("Si no marcas ninguno, no sales cuando alguien filtra por «Para quién». Marca a quién atiendes para que te encuentren.", "If you mark none, you won’t show when someone filters by “For whom”. Mark who you serve so they can find you.") });
  }
  out.push({ type: "kv", items: [{ k: E2("LA PERSONA DETRÁS", "THE PERSON BEHIND IT"), v: d.owner ?? "—" }, { k: E2("SE MUESTRA COMO", "SHOWN AS"), v: E2("Tu nombre, tus palabras y tu equipo", "Your name, your words and your team") }] });
  return { blocks: out, ed: { F, l: E2("Guardar", "Save"), valid: F.d.fundado === "" || F.d.fundado.length === 4, apply: (x) => aboutGuardar(d.id, { ...x, fundado: x.fundado ? Number(x.fundado) : null, quien: d.quien ? x.quien : undefined }) } };
}

/* Lo que hizo To'Latino con la página (Super Admin): el dueño ve qué pasó y por qué (Panel v2 tempAdm / nameAdm). */
function avisosAdmin(c: Ctx, donde: "pag" | "hoy"): Bloque[] {
  const { d, E2 } = c, a = d.adm, out: Bloque[] = [];
  const motivo = a.reason ? `: ${a.reason}` : "";
  if (a.status === "hidden") out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino ocultó tu página${motivo}. No sale en búsquedas ni en la categoría.`, `To’Latino hid your page${motivo}. It doesn’t show in search or the category.`) });
  else if (a.status === "suspended") out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino suspendió tu página${motivo}. No sale en búsquedas ni en la categoría.`, `To’Latino suspended your page${motivo}. It doesn’t show in search or the category.`) });
  else if (a.status === "closed") out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino cerró tu negocio en la app${motivo}.`, `To’Latino closed your business on the app${motivo}.`) });
  if (a.tempUntil) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino cerró tu página por unos días${a.tempReason ? `: ${a.tempReason}` : ""}. Los clientes la ven como «cerrado temporalmente».`, `To’Latino closed your page for a few days${a.tempReason ? `: ${a.tempReason}` : ""}. Clients see it as “temporarily closed”.`) });
  if (a.reclamo) { const hasta = fechaCorta(new Date(new Date(a.reclamo).getTime() + 7 * 86_400_000).toISOString(), d.hoy.tz, c.es); out.push({ type: "note", tone: "warn", icon: "shield", t: E2(`Alguien pidió recuperar ${d.name} con un documento. Si no lo reconoces, escríbenos antes del ${hasta}. Hasta entonces nada cambia.`, `Someone asked to recover ${d.name} with a document. If you don’t recognize it, write to us before ${hasta}. Until then nothing changes.`), cta: E2("Escribir a Soporte", "Write to Support"), onCta: () => window.location.assign(`/soporte?negocio=${encodeURIComponent(d.id)}&nuevo=1&tema=cuenta`) }); }
  // CTA-2 · El traspaso que pidió su dueño: dónde va y a dónde verlo o cancelarlo.
  if (c.trasp?.t) { const t = c.trasp.t; out.push({ type: "note", tone: "info", icon: "users", t: t.estado === "accepted"
    ? E2(`Traspaso en curso: ${t.quien ?? "la otra persona"} lo aceptó y el equipo de To’Latino lo revisa.`, `Handover in progress: ${t.quien ?? "the other person"} accepted it and the To’Latino team is reviewing it.`)
    : E2("Traspaso en curso: falta que lo acepte la otra persona.", "Handover in progress: the other person still has to accept it."), cta: E2("Ver", "See"), onCta: () => c.nav(`/cuenta/ajustes/negocio/${d.id}/pasar`) }); }
  if (donde === "pag" && a.nombre) out.push({ type: "note", tone: "warn", icon: "edit", t: E2(`To’Latino corrigió tu nombre en la página: «${d.name}».`, `To’Latino corrected your name on the page: “${d.name}”.`) });
  if (donde === "pag" && d.ver.sello === "revoked") out.push({ type: "note", tone: "danger", icon: "shield", t: E2("To’Latino te quitó el sello Verificado. Puedes pedirlo otra vez cuando lo arregles.", "To’Latino removed your Verified badge. You can request it again once it is fixed."), cta: E2("Ver", "See"), onCta: () => c.go("pag", "ver") });
  return out;
}

function selloL(c: Ctx) {
  const { E2 } = c, s = c.d.ver.sello;
  return s === "ok" ? { t: E2("Tienes el sello", "You have the badge"), tag: E2("VERIFICADO", "VERIFIED"), tone: "signal" }
    : s === "review" ? { t: E2("En revisión · unas 48 h", "In review · about 48 h"), tag: E2("EN REVISIÓN", "IN REVIEW"), tone: "action" }
    : s === "info" ? { t: E2("To’Latino necesita un dato más", "To’Latino needs one more detail"), tag: E2("TE FALTA UN DATO", "ONE MORE DETAIL"), tone: "neutral" }
    : s === "no" ? { t: E2("No se aprobó esta vez", "Not approved this time"), tag: E2("NO APROBADO", "NOT APPROVED"), tone: "danger" }
    : { t: E2("Pide el sello", "Request the badge"), tag: null, tone: "action" };
}

/* Verificación y sello (sub ver, Panel v2 L1385–1390). El correo se verifica con el envío de correos (Fase 2). */
function verificacion(c: Ctx): (Bloque | null)[] {
  const { d, E2 } = c, v = d.ver, s = v.sello, out: (Bloque | null)[] = [];
  if (s === "revoked") out.push({ type: "note", tone: "danger", icon: "shield", t: E2("To’Latino te quitó el sello Verificado. Puedes pedirlo otra vez cuando lo arregles.", "To’Latino removed your Verified badge. You can request it again once it is fixed.") });
  const lvl = 35 + (v.email ? 25 : 0) + (s === "ok" ? 40 : s === "review" ? 10 : 0);
  out.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [
    { k: E2("NIVEL DE CONFIANZA", "TRUST LEVEL"), v: lvl < 50 ? E2("Básico", "Basic") : lvl < 80 ? E2("Bueno", "Good") : E2("Alto", "High"), s: `${lvl} / 100` },
    { k: E2("SE VE EN TU PÁGINA", "SHOWS ON YOUR PAGE"), v: s === "ok" ? "✓" : "—", s: s === "ok" ? E2("check azul junto al nombre", "blue check next to the name") : E2("aún sin sello", "no badge yet") },
  ] });
  out.push({ type: "rows", items: [
    { icon: "phone", t: E2("Teléfono", "Phone"), s: v.phone || "—", tag: v.phoneOk ? E2("VERIFICADO", "VERIFIED") : null, tone: "signal" },
    { icon: "chat", t: E2("Correo", "Email"), s: v.email ?? E2("Para recibos y para recuperar tu cuenta.", "For receipts and to recover your account."), tag: v.email ? E2("VERIFICADO", "VERIFIED") : null, tone: "signal" },
  ] });
  const L = selloL(c);
  const acts = s === "none" || s === "no" || s === "revoked" || s === "canceled"
    ? [{ l: s === "no" || s === "revoked" ? E2("Volver a pedir el sello", "Request the badge again") : E2("Solicitar sello", "Request badge"), v: "action", icon: "shield", off: c.pending, onClick: () => c.run(() => selloPedir(d.id), E2("Solicitud enviada.", "Request sent.")) }]
    : s === "info" ? [{ l: E2("Ya lo mandé", "I sent it"), v: "action", icon: "check", off: c.pending, onClick: () => c.run(() => selloPedir(d.id), E2("Gracias. To’Latino sigue con la revisión.", "Thanks. To’Latino continues the review.")) }]
    : s === "review" ? [{ l: E2("Cancelar solicitud", "Cancel request"), off: c.pending, onClick: () => c.run(() => selloCancelar(d.id)) }] : [];
  out.push({ type: "rows", k: E2("SELLO VERIFICADO POR TO'LATINO", "VERIFIED BY TO'LATINO BADGE"), items: [{
    icon: "shield", t: L.t, tag: L.tag, tone: L.tone,
    s: (s === "info" || s === "no") ? (v.selloNote || E2("Revisa tu página y vuelve a pedirlo.", "Check your page and request it again.")) : E2(`El equipo revisa que el negocio existe en ${d.ciudad}, que tú lo representas y que tu página coincide. Nunca se piden documentos.`, `The team checks the business exists in ${d.ciudad}, that you represent it and that your page matches. No documents are ever requested.`),
    acts,
  }] });
  return out;
}

/* Más (Panel v2 · DASH-MAS, teléfono): Lo que vendes, Entrega, Eventos y Cobros y plan. «También»: ver mi página como cliente, la
   Ayuda del panel (7a: el Centro de ayuda con el tema «Tu panel») y Ayuda y Soporte (7b: los casos del negocio). 7e: El Compa, el asistente del panel. */
function masBloques(c: Ctx): (Bloque | null)[] {
  const { E2, d } = c;
  const vende = d.kind === "owner" || d.partes.includes("all") || d.partes.includes("cat");
  const entrega = (d.cat === "NEG-FOOD" || d.cat === "NEG-MERC") && d.mods.includes("pedidos") && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("dlv")); // 9n · el mercado también: sus repartidores
  return [
    c.lim ? null : { type: "head", t: E2("Más", "More") } as Bloque,
    // E-2 · Quien entró al equipo y todavía no tiene ninguna parte: se le dice, en vez de dejarle un panel vacío sin explicación.
    ...(d.kind !== "owner" && !d.partes.length ? [{ type: "note", tone: "info", icon: "users", t: E2(`Ya estás en el equipo de ${d.name}, pero todavía no abres ninguna parte de este panel. Quien maneja el equipo te la puede dar en Equipo.`, `You are on the ${d.name} team, but you cannot open any part of this dashboard yet. Whoever manages the team can give you one in Team.`) } as Bloque] : []),
    { type: "rows", items: [
      ...(!c.lim && abre(d, "team") && !abre(d, "page") ? [{ icon: "users", t: E2("Equipo", "Team"), s: E2("Quién trabaja aquí y qué puede hacer cada quien.", "Who works here and what each person can do."), onClick: () => c.go("pag", "equipo") }] : []),
      ...(vende && !c.lim ? [{ icon: "grid", t: E2("Lo que vendes", "What you sell"), onClick: () => c.go("mod") }] : []),
      ...(entrega && !c.lim ? [{ icon: "truck", t: E2("Entrega", "Delivery"), onClick: () => c.go("dlv") }] : []),
      ...(d.turnos ? [{ icon: "users", t: E2("Turnos", "Turns"), s: E2("La ayuda sin fila: cupos y la lista de hoy.", "Help without a line: spots and today’s list."), onClick: () => location.assign(`/panel/${d.id}/turnos`) }] : []),
      ...(c.env && !c.lim ? [{ icon: "bag", t: E2("Envíos", "Shipments"), onClick: () => c.go("env") }] : []),
      ...(!c.lim && d.evtAplica && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("evt")) ? [{ icon: "ticket", t: E2("Eventos", "Events"), s: E2("Publica eventos: To’Latino los revisa antes de que salgan.", "Publish events: To’Latino reviews them before they go live."), onClick: () => c.go("evt") }] : []),
      ...(!c.lim && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("pay")) ? [{ icon: "card", t: E2("Cobros y plan", "Payouts and plan"), onClick: () => c.go("pay", subCobros(d)) }] : []),
      // 7e · El Compa (DASH-COMPA, en Más como el prototipo): para todo miembro.
      { icon: "help", t: "El Compa", s: d.compaCaso ? E2("El asistente de IA: te explica tu panel y te lleva a la sección.", "The AI assistant: it explains your dashboard and takes you to the section.")
        : siVendePro(c, E2("El asistente de IA: te explica tu panel y te lleva a la sección; con Pro, contesta a tus clientes cuando tú no puedes.", "The AI assistant: it explains your dashboard and takes you to the section; with Pro, it replies to your clients when you can’t."), E2("El asistente de IA: te explica tu panel y te lleva a la sección.", "The AI assistant: it explains your dashboard and takes you to the section.")), onClick: () => c.go("cpa") },
    ] },
    // 8c · Tus apps (hueco #8 de la Fase 8): los avisos del panel en ESTE teléfono (un pedido, una cita o un mensaje nuevo, al momento) y las apps del equipo.
    { type: "rows", k: E2("TUS APPS", "YOUR APPS"), items: [
      c.tel.est === "no_disponible" ? { icon: "bell", t: E2("Avisos del panel en este teléfono", "Dashboard notifications on this phone"), s: E2("Este navegador no recibe avisos (necesita https o la app). Te llegan en la campana de tu cuenta.", "This browser does not get notifications (it needs https or the app). You get them in your account bell."), tag: E2("NO DISPONIBLE", "NOT AVAILABLE"), tone: "neutral" }
        : { icon: "bell", t: E2("Avisos del panel en este teléfono", "Dashboard notifications on this phone"),
          s: c.tel.aqui ? E2("Encendidos: un pedido, una cita o un mensaje nuevo te llega al momento, con sonido.", "On: a new order, appointment or message reaches you right away, with sound.")
            : c.tel.est === "negado" ? E2("Bloqueados en este teléfono: enciéndelos en los Ajustes del teléfono o del navegador.", "Blocked on this phone: turn them on in your phone or browser settings.")
            : E2("Apagados. Una solicitud nueva tiene minutos para contestarse: enciéndelos para enterarte al momento.", "Off. A new request has minutes to be answered: turn them on to know right away."),
          tgOn: c.tel.aqui, onTg: c.tel.tg },
      ...(entrega ? [{ icon: "truck", t: "To'Latino Repartidor", s: E2("Tus repartidores entran con el código que les das en Entrega › Tus repartidores.", "Your drivers join with the code you give them in Delivery › Your drivers."), onClick: () => c.go("dlv") }] : []),
      ...(d.evtAplica && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("evt")) ? [{ icon: "ticket", t: "To'Latino Puerta", s: E2("Tus porteros entran con el código de la puerta de cada evento, en Eventos.", "Your door staff join with each event's door code, in Events."), onClick: () => c.go("evt") }] : []),
    ] },
    // 9n · Panel › Ajustes › Avisos (L934, DASH-AJUSTES «LO QUE TE AVISAMOS»): qué grupos de avisos del negocio le llegan a quien mira.
    // E-3 · Cada persona ve los de sus partes y apaga los suyos. Dinero, disputas y sanciones le llegan siempre al dueño.
    ...(avisosDe(d).length && !d.soloVer ? [{ type: "rows" as const, k: E2("LO QUE TE AVISAMOS", "WHAT WE NOTIFY YOU ABOUT"), items: ([
      ["pedidos", "bag", ["Pedidos y entregas", "Orders and deliveries"], ["Un pedido nuevo, una oferta que nadie aceptó, un problema del repartidor.", "A new order, an offer nobody accepted, a driver problem."]],
      ["citas", "calendar", ["Citas y apartados", "Bookings and holds"], ["Una cita nueva, pagada o cancelada.", "A new, paid or cancelled booking."]],
      ["reservas", "users", ["Reservaciones y mesas", "Reservations and tables"], ["Una mesa nueva o un cambio.", "A new table or a change."]],
      ["eventos", "ticket", ["Eventos", "Events"], ["Ventas, aforo al 90 % y cancelaciones.", "Sales, 90% capacity and cancellations."]],
      ["resenas", "star", ["Reseñas", "Reviews"], ["Una reseña nueva para contestar.", "A new review to reply to."]],
      ["mensajes", "chat", ["Mensajes", "Messages"], ["Un cliente te escribió.", "A client wrote to you."]],
      ["inventario", "grid", ["Quedan pocos", "Running low"], ["Un producto está por agotarse.", "A product is about to run out."]],
      ["equipo", "users", ["Equipo", "Team"], ["Alguien aceptó tu invitación o pide unirse.", "Someone accepted your invite or asks to join."]],
      ...(d.kind === "owner" ? [] : [["turno", "clock", ["También fuera de mi turno", "Also outside my shift"], ["Apagado: fuera de tu horario el aviso te espera en la campana, sin sonar.", "Off: outside your schedule, the notice waits in your bell without a sound."]]]),
    ] as [string, string, [string, string], [string, string]][]).filter(([k]) => k === "turno" || avisosDe(d).includes(k)).map(([k, icon, t, s]) => { const on = k === "turno" ? d.fueraTurno : !d.avisosOff.includes(k); return { key: `av-${k}`, icon, t: E2(...t), s: E2(...s), tgOn: on, chev: false,
      onTg: () => c.run(() => avisoNegocio(d.id, k, !on), on ? k === "turno" ? E2("Apagado.", "Off.") : E2("Apagado solo para ti. Lo sigues viendo en el panel.", "Off, only for you. You still see it in the dashboard.") : E2("Encendido.", "On.")) }; }) }] : []),
    { type: "rows", k: E2("TAMBIÉN", "ALSO"), items: [c.lim ? { icon: "store", t: E2("Ver mi página", "View my page"), onClick: () => c.verPagina() }
      : { icon: "search", t: E2("Ver mi página como cliente", "View my page as a client"), onClick: () => window.open(`/n/${d.id}`, "_blank", "noopener") },
      // 9d · Exportar los datos del negocio (solo el dueño): lo que el panel ya muestra, en un ZIP que se baja una vez en 24 horas.
      ...(d.kind === "owner" && !d.soloVer ? [{ icon: "folder", t: E2("Exportar los datos del negocio", "Export business data"), s: E2("Lo que tu panel muestra, en un archivo. Lo bajas aquí durante 24 horas.", "What your dashboard shows, in one file. Download it here for 24 hours."), onClick: () => c.nav(`/panel/${d.id}/exportar`) },
        { icon: "users", t: E2("Pasar el negocio a otra persona", "Hand the business to someone else"), s: E2("La otra persona lo acepta y To’Latino lo aprueba.", "The other person accepts it and To’Latino approves it."), onClick: () => c.nav(`/cuenta/ajustes/negocio/${d.id}/pasar`) }] : []),
      // 8i · Mi cuenta en las cuatro apps (Apple 5.1.1(v), Google Play): idioma, teléfono, privacidad y Borrar mi cuenta (guardián borrarCuentaEnCadaApp).
      { icon: "shield", t: E2("Mi cuenta y ajustes", "My account and settings"), s: E2("Tu teléfono, idioma, privacidad y borrar tu cuenta.", "Your phone, language, privacy and deleting your account."), onClick: () => c.nav("/cuenta/ajustes") },
      ...(d.kind !== "owner" && !d.soloVer ? [{ icon: "right", t: E2("Salir de este equipo", "Leave this team"), s: c.ui.salgo ? E2("¿Seguro? Toca otra vez para salir. Tus citas quedan por asignar y el negocio se entera.", "Sure? Tap again to leave. Your bookings go back to be assigned and the business is told.") : E2("Dejas de abrir este panel. Tu cuenta sigue igual.", "You stop opening this dashboard. Your account stays the same."),
        onClick: () => { if (!c.ui.salgo) c.setUi({ salgo: true }); else if (!c.pending) void c.run(() => equipoSalir(d.id), (r: { reparte?: boolean }) => (r.reparte ? E2("Saliste del equipo. Sigues repartiendo para este negocio: eso se deja aparte, en la app Repartidor.", "You left the team. You still deliver for this business: leave that separately, in the Driver app.") : E2("Saliste del equipo.", "You left the team.")), () => setTimeout(() => window.location.assign("/cuenta"), 2500)); } }] : []),
      { icon: "help", t: E2("Ayuda", "Help"), s: E2("Cómo funciona cada parte de tu panel, en español y en inglés.", "How each part of your dashboard works, in Spanish and English."), onClick: () => window.location.assign("/ayuda?t=panel") },
      // 7b · Ayuda y Soporte (DASH-MAS L1298, hueco #8): los casos del negocio con To'Latino.
      // 8f · Reportar un problema (algo no funciona en la app; hueco #5): el caso es del negocio, con la pantalla y lo que pasó.
      { icon: "warning", t: E2("Reportar un problema", "Report a problem"), s: E2("Algo no funciona en la app: cuéntanos qué pasó.", "Something is not working in the app: tell us what happened."), onClick: () => window.location.assign(`/soporte/reportar?negocio=${encodeURIComponent(d.id)}`) },
      { icon: "chat", t: E2("Ayuda y Soporte", "Help and Support"), s: `${d.sop.abiertos ? `${d.sop.abiertos} ${d.sop.abiertos === 1 ? E2("caso abierto", "open case") : E2("casos abiertos", "open cases")} · ` : ""}${E2("Te contesta una persona del equipo: ", "A person on the team replies: ")}${d.sop.horario}.`, onClick: () => window.location.assign(`/soporte?negocio=${encodeURIComponent(d.id)}`) }] },
  ];
}
