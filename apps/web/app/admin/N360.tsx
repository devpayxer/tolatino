"use client";
/* ADM-NEG · 360° (Super Admin.dc.html negDetail): el negocio como lo ve el cliente, como lo edita el dueño y lo que
   hizo el equipo. Pestañas: Resumen, Ficha, Lo que vende, Operación (9n-18), Dinero (2o), Equipo, Contenido y Confianza (Operación llega con
   Analítica). Cada acción pide motivo y queda en la auditoría. */
import { elegirCausa, quienLoLee } from "@/lib/causa-oculto";
import { previoNegocio, previoVivas, susReservas, trasNo, VISTO, type QueReservas } from "./previo-negocio";
import { refrescar } from "@/lib/nativo/senal";
import { SoporteDe360, type CasoSop } from "./SoporteDe360";
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { MOTIVOS_VIDEO } from "@/lib/video-motivos";
import { useState, useTransition, type ComponentType, type ReactNode } from "react";
import type { Dinero } from "@/lib/admin-dinero";
import type { CompaNegocio } from "@/lib/compa/admin-compa";
import type { Negocio360 } from "@/lib/admin-negocios";
import type { ParDup } from "@/lib/admin-negocios-dup";
import { filasDup } from "./DupFila";
import { usd } from "@/lib/dinero-comun";
import { fmtHora } from "@/lib/panel-reglas";
import { KIND_ETIQ } from "@/lib/catalogo-sub-comun";
import { KINDS_LOCAL, nocheCorta } from "@/lib/noche-comun";
import { PuntoAdmin } from "./PuntoAdmin";
import { LIC_SIN_VENC, NOTA_USDOT, tocaComprobar } from "@/lib/licencias-comun";
import { cambiarEstado, suspenderSalud, especialidadVerificar, precioCorregir, quienCorregir, tipoForzado, tipoServicioRevisado, cierreTemporal, editarCampo, especialidadesCambiar, cocinaCambiar, foto, licencia, moduloPausar, nota, novedadOcultar, videoOcultar, videoRetener, vacanteOcultar, platoOcultar, propiedadOcultar, mayoresRevisar, carroOcultar, reabrir, resenaOcultar, restaurar, selloQuitar, selloRevisar, staffPagina, mensajeAlDueno, invitarReclamar, pedirCategoria, pedirTransferencia, accesoPanelEquipo } from "./acciones-negocios";
import { conRedAdm } from "@/lib/con-red";
import { fechaCasa } from "@/lib/zona";
import { retenerVideoConf } from "./ColasComunidad";
import type { ResAdm } from "./acciones-colas";
import { DEVOLVER_VEL } from "./ColasVelorio";
import { velorioDesdeNegocio } from "./acciones-velorio";
import { MOTIVOS_EQUIPO_VEL } from "@/lib/velorio-comun";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { N360Dinero } from "./N360Dinero";
import { EspecialidadesNegocio } from "./EspecialidadesNegocio";
import type { AutoFicha360 } from "@/lib/admin-negocio-auto";
import { N360Oper } from "./N360Oper";
import { N360Puestos } from "./N360Puestos";
import type { PuestoAdmin } from "@/lib/puestos";
import { N360Alcohol, type PuedeAlc } from "./N360Alcohol";
import type { AlcNegocio } from "@/lib/admin-alcohol";
import { QUIEN_BELLEZA, quienValido } from "@/lib/quien-belleza";
import { fechaDeIso, VERBO_ALC } from "@/lib/admin-alcohol-comun";
import type { Oper360 } from "@/lib/admin-negocio-oper";
import { compaAutoNegocio } from "./acciones-compa";
import { destacadoFijar } from "./acciones-crecimiento";
import { accionesOrg, estadoEvt } from "./ColasEventos";
import { diaCorto, hora, type Bi } from "@/lib/evt-comun";
import { useAhora } from "@/lib/ahora";
import type { Traspaso360 } from "@/lib/traspaso";
import { useE2 } from "./idioma-admin";
import { botonRetirar } from "./retirar-pedido";
import { N360Confianza } from "./N360Confianza";

import { tec } from "@/lib/tec";
import { fotoFondo } from "@tolatino/ui";
import { horaAdmin, SOLO_HORA } from "@/lib/hora-admin";
/* 6a · Contenido › Eventos: los eventos del negocio (no los borradores) y su estado de organizador. 6j: liquidaciones y cancelaciones. */
const LIQ_N = (E2: (a: string, b: string) => string): Record<string, string> => ({ pending: E2("PENDIENTES", "PENDING"), held: E2("RETENIDAS", "HELD"), paid: E2("PAGADAS", "PAID"), reversed: E2("AJUSTADAS", "ADJUSTED"), paying: E2("EN CAMINO", "ON THE WAY") });
export type Evts360 = { filas: { id: string; t: Bi; st: string; hidden: boolean; pending: string | null; dia: string; h0: number; entrada: string }[]; org: { verificado: boolean; bloqueado: string | null }; puede: { aprobar: boolean; retirar: boolean }; liq: { st: string; n: number; neto: number }[]; cx: { evento: Bi; scope: string; reason: string; by: string; ordenes: number; devuelto: number; at: string }[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"AdminNote" | "AdminList" | "AuditLog" | "HBars" | "Icon", ComponentType<any>>;
type EF = (es: string, en: string) => string;
const BIZ = (E2: EF) => [E2("Varios reportes coinciden", "Several reports match"), E2("El negocio no responde a To’Latino", "The business doesn’t answer To’Latino"), E2("Datos de contacto falsos", "Fake contact details"), E2("Se resolvió con el dueño", "Resolved with the owner")];
const FOTO = (E2: EF) => [E2("No es de este negocio", "Not from this business"), E2("Contenido inapropiado", "Inappropriate content"), E2("Muestra datos personales", "Shows personal information"), E2("Es publicidad o spam", "Ads or spam")];
const SELLO_NO = (E2: EF) => [E2("La dirección no coincide con la página", "The address doesn’t match the page"), E2("No pudimos confirmar que representas el negocio", "We couldn’t confirm you represent the business"), E2("Las fotos no son del local", "The photos aren’t of the place"), E2("El nombre puede confundirse con otro negocio", "The name can be confused with another business")];
/* Verbo de cada acción en el historial (prototipo actL). */
const VERBO = (E2: EF): Record<string, string> => ({
  "negocio.ver_como_cliente": E2("vio como cliente a", "viewed as a customer the page of"),
  "negocio.ver_panel": E2("abrió en solo lectura el panel de", "opened read-only the dashboard of"),
  "negocio.video.subir": E2("subió el video de presentación de", "uploaded the intro video of"),
  "negocio.video.quitar": E2("quitó el video de presentación de", "removed the intro video of"),
  "negocio.video.aprobar": E2("aprobó el video de presentación de", "approved the intro video of"),
  "negocio.video.rechazar": E2("no aprobó el video de presentación de", "did not approve the intro video of"),
  "negocio.equipo.quitar_acceso": E2("le quitó el acceso al panel a alguien de", "removed dashboard access for someone at"),
  "negocio.equipo.devolver_acceso": E2("devolvió el acceso al panel a alguien de", "restored dashboard access for someone at"),
  "negocio.declaracion_quitar": E2("retiró una declaración de", "removed a declaration of"), "negocio.declaracion_devolver": E2("permitió otra vez una declaración a", "allowed a declaration again for"),
  "negocio.fusion.pedir": E2("pidió fusionar un duplicado con", "requested merging a duplicate into"),
  "negocio.duplicado.no": E2("marcó que no es duplicado", "marked as not a duplicate"),
  "negocio.categoria.pedir": E2("pidió cambiar la categoría de", "requested a category change for"),
  "negocio.transferir.pedir": E2("pidió transferir", "requested transferring"),
  "negocio.fusionar": E2("fusionó un duplicado con", "merged a duplicate into"),
  "negocio.fusionado": E2("fusionó con otro negocio a", "merged into another business:"),
  "negocio.categoria.cambiar": E2("cambió la categoría de", "changed the category of"),
  "negocio.mensaje": E2("le mandó un mensaje al dueño de", "sent a message to the owner of"),
  "negocio.invitar_reclamar": E2("invitó por SMS a reclamar", "invited by SMS to claim"), "mkt.destacado.fijar": E2("destacó a", "featured"),
  "mkt.destacado.quitar": E2("sacó de la rotación a", "removed from rotation"), "resena.ocultar": E2("ocultó una reseña de", "hid a review of"),
  "resena.mostrar": E2("volvió a mostrar una reseña de", "showed again a review of"),
  "negocio.video.ver": E2("vio el video de", "watched the video of"),
  "negocio.video.ocultar": E2("ocultó el video de", "hid the video of"),
  "negocio.video.restaurar": E2("restauró el video de", "restored the video of"),
  "novedad.ocultar": E2("ocultó una novedad de", "hid an update from"),
  "novedad.mostrar": E2("volvió a mostrar una novedad de", "showed again an update from"),
  "vacante.ocultar": E2("ocultó una vacante de", "hid a job from"),
  "vacante.mostrar": E2("volvió a mostrar una vacante de", "showed again a job from"),
  "comentario.ocultar": E2("ocultó un comentario en", "hid a comment on"),
  "comentario.mostrar": E2("volvió a mostrar un comentario en", "showed again a comment on"),
  "negocio.modulo.pausar": E2("pausó un módulo de", "paused a module of"),
  "negocio.modulo.reanudar": E2("reanudó un módulo de", "resumed a module of"),
  "negocio.noche.tipo": E2("ajustó el tipo de local de", "adjusted the venue type of"), "negocio.servicio.tipo_revisado": E2("revisó el cambio de tipo de un servicio de", "reviewed the type change of a service of"), "negocio.tipo": E2("ajustó el tipo de negocio de", "adjusted the business type of"), "negocio.declarado.verificar": E2("verificó lo que declara", "verified what is declared by"), "negocio.declarado.quitar": E2("quitó una verificación a", "removed a verification from"), "negocio.precio": E2("corrigió el nivel de precio de", "corrected the price level of"), "negocio.quien": E2("corrigió para quién atiende en", "corrected who they serve at"), "negocio.ocultar": E2("ocultó", "hid"),
  "negocio.suspender": E2("suspendió", "suspended"), "negocio.suspender_seguridad": E2("suspendió por licencia o seguridad", "suspended over license or safety"), "negocio.cerrar": E2("cerró", "closed"), "negocio.restaurar": E2("restauró", "restored"),
  "negocio.cierre_temporal": E2("cerró temporalmente", "temporarily closed"), "negocio.reabrir": E2("reabrió", "reopened"),
  "negocio.dueno.cambiar": E2("cambió el dueño de", "changed the owner of"),
  "negocio.mayorista.confirmar": E2("confirmó como mayorista a", "confirmed as a wholesaler"), "negocio.mayorista.quitar": E2("quitó la confirmación de mayorista de", "removed the wholesaler confirmation from"),
  "negocio.pagos.pausar": E2("pausó los pagos al banco de", "paused payouts for"),
  "plan.cortesia": E2("dio Pro de cortesía a", "gave Courtesy Pro to"), "plan.quitar_cortesia": E2("quitó la cortesía a", "removed the courtesy from"),
  "plan.extender_prueba": E2("extendió la prueba de", "extended the trial of"),
  "plan.reintentar_cobro": E2("reintentó el cobro de Pro de", "retried the Pro charge for"),
  "plan.anular": E2("anuló la suscripción de", "cancelled the subscription of"),
  "negocio.pagos.reanudar": E2("reanudó los pagos al banco de", "resumed payouts for"), "negocio.sello.dar": E2("dio el sello a", "gave the badge to"),
  "negocio.sello.revisar": E2("abrió la revisión del sello de", "opened the badge review for"),
  "negocio.sello.quitar": E2("quitó el sello a", "removed the badge from"),
  "negocio.sello.aprobar": E2("aprobó el sello de", "approved the badge for"),
  "negocio.sello.pedir_dato": E2("pidió un dato a", "asked for information from"),
  "negocio.sello.rechazar": E2("no aprobó el sello de", "didn’t approve the badge for"), "negocio.editar": E2("editó", "edited"), "negocio.cocina": E2("cambió dónde cocina", "changed where they cook for"), "negocio.especialidades": E2("cambió las especialidades de", "changed the specialties of"),
  "negocio.punto": E2("corrigió el punto en el mapa de", "corrected the map pin of"),
  "negocio.foto.quitar": E2("quitó una foto de", "removed a photo from"), "negocio.foto.restaurar": E2("restauró una foto de", "restored a photo of"),
  "negocio.staff.quitar": E2("quitó de la página a alguien de", "removed from the page someone at"),
  "negocio.staff.mostrar": E2("volvió a mostrar a alguien de", "showed again someone at"),
  "evt.organizador.verificar": E2("verificó como organizador de eventos a", "verified as event organizer"),
  "evt.organizador.quitar_verificado": E2("quitó el verificado de eventos a", "removed event verification from"),
  "evt.organizador.bloquear": E2("bloqueó la publicación de eventos de", "blocked event publishing for"),
  "evt.organizador.desbloquear": E2("permitió publicar eventos otra vez a", "allowed event publishing again for"),
  "puesto.ocultar": E2("ocultó un puesto de", "hid a stall at"), "puesto.mostrar": E2("volvió a mostrar un puesto de", "showed again a stall at"), "puesto.producto.ocultar": E2("ocultó un producto de un puesto de", "hid a stall item at"), "puesto.producto.mostrar": E2("volvió a mostrar un producto de un puesto de", "showed again a stall item at"),
  "negocio.nota": E2("agregó una nota a", "added a note to"), "negocio.revisado": E2("revisó", "reviewed"),
  "licencia.verificar": E2("verificó la licencia de", "verified the license of"),
  "licencia.vencida": E2("marcó vencida la licencia de", "marked as expired the license of"),
  "inspeccion.avisado": E2("le escribió por su inspección a", "wrote about its inspection to"),
  "licencia.no_aparece": E2("no encontró la licencia de", "couldn’t find the license of")
});
const DIAS = (E2: EF) => [E2("Lunes", "Monday"), E2("Martes", "Tuesday"), E2("Miércoles", "Wednesday"), E2("Jueves", "Thursday"), E2("Viernes", "Friday"), E2("Sábado", "Saturday"), E2("Domingo", "Sunday")];
const fecha = (iso: string | null, en = false) => (iso ? new Date(iso).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric" }) : "—");
const hace = (iso: string, ahora: number, en = false) => { const h = (ahora - new Date(iso).getTime()) / 3_600_000; return en ? (h < 1 ? "just now" : h < 24 ? `${Math.floor(h)} h ago` : `${Math.floor(h / 24)} d ago`) : h < 1 ? "hace un momento" : h < 24 ? `hace ${Math.floor(h)} h` : `hace ${Math.floor(h / 24)} d`; };
const val = (x: unknown) => (x && typeof x === "object" ? Object.values(x as Record<string, unknown>).filter((v) => typeof v === "string" || typeof v === "number").join(" · ") : String(x ?? "—"));

/* Cómo cobra un servicio, para el Super Admin: el nombre sale de lib/cobro/<categoría>.ts (KIND_ETIQ) y aquí van solo los que esta pantalla dice con las
   palabras del editor del dueño (4a). */
const KIND_L = (E2: EF): Record<string, string> => ({
  ...Object.fromEntries(Object.entries(KIND_ETIQ).map(([k, v]) => [k, E2(v.es, v.en)])),
  fijo: E2("Precio cerrado", "Fixed price"), desde: E2("Desde · estimado", "From · estimate"), cotiza: E2("Se cotiza", "By quote"),
  lav: E2("Por tamaño", "By size"), goma: E2("Por goma", "Per tire"), grua: E2("Grúa · se llama", "Tow · call"), area: E2("Por medida", "By measurement"),
  emer: E2("Emergencia 24/7", "24/7 emergency"), cover: E2("Entrada (sigue al cover)", "Entry (follows the cover)"),
  evento: E2("Noche especial (espera a Eventos)", "Special night (waits for Events)")
});
/* Iglesias (4ia): la forma de cada servicio (nunca un cobro en la app): gratis · donativo sugerido · precio total · curso · precio de caja (tienda) · pieza suelta (funeraria). */
const usdN = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const feL = (i: { k: string | null; cents: number; a: Record<string, unknown> }, E2: EF = (es) => es) => i.a?.fe === "tot" ? E2(`Precio total por escrito ${usdN(i.cents)}`, `Total price in writing ${usdN(i.cents)}`)
  : i.a?.fe === "pcaja" ? E2(`Precio de caja ${usd(i.cents)}`, `Register price ${usd(i.cents)}`) : i.a?.fe === "pieza" ? E2(`Pieza suelta ${usd(i.cents)}`, `Single item ${usd(i.cents)}`)
  : `${i.k === "curso" ? E2(`Curso · ${Number(i.a?.sem ?? 0)} semanas · `, `Course · ${Number(i.a?.sem ?? 0)} weeks · `) : ""}${i.cents ? E2(`Donativo sugerido ${usdN(i.cents)}`, `Suggested donation ${usdN(i.cents)}`) : E2("Gratis", "Free")}`;
/* CTA-2 · Un traspaso en Equipo: de quién a quién, cuándo se pidió, se aceptó y terminó, y quién decidió. Sin teléfonos (el servidor no los manda). */
const filaTraspaso = (t: Traspaso360, E2: EF, en: boolean) => {
  const f = (iso: string) => fechaCasa(iso, !en, { day: "numeric", month: "short", year: "numeric" });
  const EST: Record<Traspaso360["estado"], [string, string]> = { offered: [E2("ESPERA QUE LO ACEPTEN", "WAITING FOR AN ANSWER"), "action"], accepted: [E2("EN REVISIÓN", "UNDER REVIEW"), "action"], applied: [E2("APLICADO", "APPLIED"), "signal"], rejected: [E2("RECHAZADO", "REJECTED"), "danger"], declined: [E2("NO LO ACEPTARON", "DECLINED"), "neutral"], canceled: [E2("CANCELADO", "CANCELED"), "neutral"], expired: [E2("VENCIDO", "EXPIRED"), "neutral"] };
  const POR: Record<string, string> = { cambio_de_dueno: E2("Se cerró porque cambió el dueño por otra vía", "Closed because the owner changed another way"), fusion: E2("Se cerró al unir el negocio con otro", "Closed when the business was merged into another"), cuenta_fusionada: E2("Se cerró al unir una de las dos cuentas con otra", "Closed when one of the two accounts was merged"), cuenta_borrada: E2("Se cerró porque una de las dos cuentas se borró", "Closed because one of the two accounts was deleted") };
  const d = t.decidio, quien = !d ? null : d.quien === "equipo" ? E2(`Lo decidió ${d.nombre ?? "el equipo"}`, `Decided by ${d.nombre ?? "the team"}`) : d.quien === "dueno" ? E2("Lo canceló el dueño", "Canceled by the owner") : d.quien === "recibe" ? E2("Lo rechazó quien lo recibía", "Declined by the person receiving it") : POR[t.razon ?? ""] ?? null;
  return { key: t.id, icon: "users", title: `${t.de} → ${t.a ?? E2("sin aceptar", "not accepted")}`, tag: EST[t.estado][0], tone: EST[t.estado][1],
    sub: [E2(`Pedido ${f(t.pedido)}`, `Asked ${f(t.pedido)}`), t.acepto ? E2(`aceptado ${f(t.acepto)}`, `accepted ${f(t.acepto)}`) : null, t.termino ? E2(`terminó ${f(t.termino)}`, `ended ${f(t.termino)}`) : null, quien].filter(Boolean).join(" · ") };
};
/* Las categorías con «Lo que vende» en el 360: la pestaña y su contenido salen de la MISMA lista (guardián pestanaVende). */
const VENDE_SVC = ["NEG-BELL", "NEG-AUTO", "NEG-HOGAR", "NEG-SALUD", "NEG-PRO", "NEG-FIESTA", "NEG-TRANS", "NEG-NOCHE", "NEG-EDU", "NEG-NINOS", "NEG-DEPORTE", "NEG-FE", "NEG-INMUEBLE", "NEG-DEALER"];
const VENDE_RET = ["NEG-MERC", "NEG-TIENDA"];
/* 9n · Los tipos de negocio donde el vecino pide un precio antes de reservar (Cotizaciones): Auto y Hogar (pre-estimado, presupuesto), Transporte (mudanza), Fiestas (total por escrito). */
const COT_CATS = ["NEG-AUTO", "NEG-HOGAR", "NEG-TRANS", "NEG-FIESTA"];
const VENDE = ["NEG-FOOD", ...VENDE_SVC, ...VENDE_RET];
/* KINDS_LOCAL (Noche) en los dos idiomas (el texto en español es el mismo de lib/noche-comun.ts). */
const KL = (E2: EF): Record<string, string> => ({ club: E2("Discoteca", "Nightclub"), salsa: E2("Salsa y bachata", "Salsa and bachata"), urbano: E2("Urbano", "Urban"), banda: E2("Banda y cantina", "Banda and cantina"), bar: E2("Bar", "Bar"), sport: E2("Bar deportivo", "Sports bar"), karaoke: E2("Karaoke", "Karaoke"), billar: E2("Billar", "Pool hall"), cerve: E2("Cervecería", "Brewery"), lounge: E2("Lounge", "Lounge"), show: E2("Espectáculos", "Shows"), dj: E2("DJ (por fecha)", "DJ (by date)"), promo: E2("Promotor (por fecha)", "Promoter (by date)"), salon: E2("Salón (por fecha)", "Venue (by date)") });
export function N360({ traspasos = [], puestos = null, auto = null, n, tab, din, oper, operK = "all", evts = null, sop, cpa, cambios = [], cats = [], dups = null, alc, alcPuede = { pausar: false, revocar: false } }: { n: Negocio360; tab: string; din?: Dinero | null; oper?: Oper360 | null; operK?: string; evts?: Evts360 | null; sop?: CasoSop[]; cpa?: CompaNegocio | null;
  traspasos?: Traspaso360[]; puestos?: PuestoAdmin[] | null; alc?: AlcNegocio | null; alcPuede?: PuedeAlc; auto?: AutoFicha360 | null;
  cambios?: { id: string; type: string; caso: string | null; retira?: boolean }[]; cats?: { id: string; l: string; l_en?: string }[]; dups?: ParDup[] | null }) {
  const ahora = useAhora(); // 9b-1 · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx)
  const router = useRouter(), w = useAncho(), desk = w >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const bi = (x: { es: string; en?: string } | null | undefined) => (x ? (en ? x.en || x.es : x.es) : "");
  const klT = KL(E2), kl = (k: string, l: string) => klT[k] ?? l;
  const [toast, setToast] = useToast();
  const [conf, setConf] = useState<Confirmar | null>(null), [verVid, setVerVid] = useState<string | null>(null);
  const [espSel, setEspSel] = useState<string[] | null>(null), [espQ, setEspQ] = useState("");
  const [pend] = useTransition();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); setEspSel(null); refrescar(router); };
  const conReservas = (k: string) => k === "rsv" || k === "svc" || k === "citas"; // Belleza pieza A · los módulos con reservas que la pausa deja por decidir
  const P = n.puede, ir = (t: string) => router.push(`/admin/negocios/${n.id}${t === "resumen" ? "" : `?tab=${t}`}`, { scroll: false });
  const malo = ["oculto", "susp", "cerrado"].includes(n.estado);
  const stL = n.estado === "susp" ? E2("SUSPENDIDO", "SUSPENDED") : n.estado === "oculto" ? E2("OCULTO", "HIDDEN") : n.estado === "cerrado" ? E2("CERRADO", "CLOSED") : n.plan === "pro" ? (n.verified ? E2("PRO · VERIFICADO", "PRO · VERIFIED") : E2("PRO · SIN SELLO", "PRO · NO BADGE")) : "FREE";
  const casosAbiertos = n.casos.filter((c) => c.status === "open");
  const cab: (Bloque | null)[] = [
    { type: "hero", t: n.name, s: `${E2(n.cat, n.cat_en || n.cat)}${n.subs ? ` · ${E2(n.subs, n.subs_en || n.subs)}` : ""} · ${n.ciudad}`, ph: n.fotos[0]?.status === "visible" ? `url("${n.fotos[0].url}")` : "", ini: n.fotos[0]?.status === "visible" ? "" : n.name.slice(0, 1),
      st: stL, stFg: malo ? "var(--tl-pro)" : "var(--tl-signal)", stDot: malo ? "var(--tl-pro)" : "var(--tl-signal)", kn: desk ? 4 : 2,
      kpis: [
        { v: n.reviews ? `${n.rating?.toFixed(1) ?? "—"} ★` : E2("Nuevo", "New"), k: E2(`${n.reviews} RESEÑAS`, `${n.reviews} REVIEWS`) },
        { v: String(n.cifras.v30), k: E2("VISTAS · 30 D", "VIEWS · 30 D") },
        { v: String(n.cifras.c30), k: E2("CONTACTOS · 30 D", "CONTACTS · 30 D") },
        { v: n.mi != null ? `${n.mi} mi` : "—", k: E2("DEL CENTRO", "FROM DOWNTOWN") },
      ],
      // 9n · Un negocio no activo (oculto, suspendido, borrador…) también se ve «como cliente», solo para el equipo: ?equipo=1 (aviso y auditoría en la ficha).
      // 9n-23 · «Panel del dueño»: su panel en SOLO LECTURA (/panel/{id}?equipo=1; el servidor decide con neg:ver, avisa arriba y audita cada sección).
      acts: n.status !== "merged" ? [{ l: E2("Ver como cliente", "View as customer"), icon: "search", onClick: () => window.open(n.status === "active" ? `/n/${n.id}` : `/n/${n.id}?equipo=1`, "_blank") },
        { l: E2("Panel del dueño", "Owner’s dashboard"), icon: "store", onClick: () => window.open(`/panel/${n.id}?equipo=1`, "_blank") }] : [] },
  ];
  const notasEstado: ReactNode[] = [];
  // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (3)) · Su propio negocio: sin ninguna acción (n.puede, din.puede, evts.puede y El Compa en falso)
  // y lo dice arriba, en cada pestaña. Guardián equipoNoActuaSobreSuNegocio.
  if (n.suyo) notasEstado.push(<A.AdminNote key="suyo" tone="info" icon="lock">{E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): desde aquí no cambias nada de él. Lo hace otra persona del equipo; lo tuyo, en tu panel.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): you can’t change anything on it from here. Another team member does it; your own, in your dashboard.")}</A.AdminNote>);
  if (malo) notasEstado.push(<A.AdminNote key="e" tone="bad" icon="ban" cta={P.retirar ? E2("Restaurar", "Restore") : undefined} onCta={() => setConf({ titulo: E2("¿Por qué se restaura?", "Why is it being restored?"), nota: "interna", hacer: (m) => restaurar(n.id, m) })}>
    {E2(`${n.estado === "cerrado" ? "Cerrado" : n.estado === "susp" ? "Suspendido" : "Oculto"}: ${n.status_reason ?? "sin motivo"} · No sale en búsquedas ni en la categoría. ${quienLoLee(E2, n.causa === "seguridad" ? "seguridad" : null)}${n.parada ? " Fue por licencia o seguridad: sus citas por venir se cancelaron y no vuelven al restaurarlo." : ""}`,
      `${n.estado === "cerrado" ? "Closed" : n.estado === "susp" ? "Suspended" : "Hidden"}: ${n.status_reason ?? "no reason"} · It doesn’t show in search or in the category. ${quienLoLee(E2, n.causa === "seguridad" ? "seguridad" : null)}${n.parada ? " It was over its license or safety: its upcoming appointments were cancelled and do not come back when you restore it." : ""}`)}</A.AdminNote>);
  else if (n.status === "merged") notasEstado.push(<A.AdminNote key="m" tone="info" icon="users" cta={n.merged_into ? E2("Ver el que queda", "See the one that stays") : undefined} onCta={() => router.push(`/admin/negocios/${n.merged_into}`)}>
    {E2(`Fusionado con ${n.merged_name ?? "otro negocio"}: sus reseñas, seguidores y guardados pasaron allá y su página lleva a ese negocio. Sus pedidos y cobros se quedan aquí.`,
      `Merged into ${n.merged_name ?? "another business"}: its reviews, followers and saves moved there and its page points to that business. Its orders and payments stay here.`)}</A.AdminNote>);
  else if (n.temp_until && new Date(n.temp_until).getTime() > Date.now()) notasEstado.push(<A.AdminNote key="t" tone="warn" icon="clock" cta={P.editar ? E2("Reabrir", "Reopen") : undefined} onCta={() => setConf({ titulo: E2("¿Por qué se reabre?", "Why is it reopening?"), nota: "interna", hacer: (m) => reabrir(n.id, m) })}>
    {E2(`Cerrado temporalmente hasta el ${fecha(n.temp_until)}: ${n.temp_reason ?? ""}. La ficha dice «Cerrado temporalmente».`, `Temporarily closed until ${fecha(n.temp_until, true)}: ${n.temp_reason ?? ""}. The page says “Temporarily closed.”`)}</A.AdminNote>);
  // 9n-8 · Lo que espera en Cambios sensibles sobre este negocio.
  const CAMBIO_N: Record<string, string> = { mergeBiz: E2("Una fusión", "A merge"), changeCategory: E2("Un cambio de categoría", "A category change"), transferOwner: E2("Una transferencia de dueño", "An owner transfer") };
  for (const c of cambios) notasEstado.push(<A.AdminNote key={`cs-${c.id}`} tone="warn" icon="lock" cta={c.caso ? E2("Ver en Colas", "See in Queues") : undefined} onCta={() => router.push(`/admin/colas?caso=${c.caso}`)}>
    {E2(`${CAMBIO_N[c.type] ?? "Un cambio sensible"} espera en Cambios sensibles (#${c.id}): lo aplica otra persona del equipo.`, `${CAMBIO_N[c.type] ?? "A sensitive change"} is waiting in Sensitive changes (#${c.id}): someone else on the team applies it.`)}</A.AdminNote>);
  // ADM-20 · Lo que pidió esta persona, también se retira desde aquí.
  for (const c of cambios) if (c.retira && c.caso) notasEstado.push(<PanelBloques key={`rt-${c.id}`} bloques={[{ type: "acts", items: [botonRetirar(E2, c.caso, setConf, pend)] }]} />);
  const pendiente = (t: string) => cambios.some((c) => c.type === t);
  const LIC_ST: Record<string, [string, string, string]> = { valid: [E2("Verificada", "Verified"), E2("VERIFICADA", "VERIFIED"), "signal"], review: [E2("Pide revisión", "Needs review"), E2("EN REVISIÓN", "IN REVIEW"), "action"], expired: [E2("Vencida según el registro", "Expired per the registry"), E2("VENCIDA", "EXPIRED"), "danger"], not_found: [E2("No se pudo verificar", "Couldn’t verify"), "NO", "danger"], revoked: [E2("No se pudo verificar", "Couldn’t verify"), "NO", "danger"], sin_fecha: [E2("Falta la fecha: no cuenta", "Date missing: it doesn’t count"), E2("FALTA LA FECHA", "DATE MISSING"), "danger"] };
  // Lo que se decide de una licencia desde la ficha. La que da una autoridad local (0690) no se verifica aquí: la fila lleva a su caso en Colas › Licencias (la guía, la dirección y la fecha).
  type Lic = (typeof n.licencias)[number];
  // 1235 · «Verificar» pide hasta cuándo vale (sale con la que dijo el negocio, para compararla). 
  const notaUsdot = (l: Lic) => (l.kind === "usdot" ? ` ${E2(NOTA_USDOT.equipo.es, NOTA_USDOT.equipo.en)}` : "");
  // 1236 · Con `otra`, el documento no trae vencimiento: sale puesta la fecha de volver a comprobarla (12 meses como mucho).
  const verificar = (l: Lic, otra = false) => ({ label: otra ? E2(LIC_SIN_VENC.es, LIC_SIN_VENC.en) : l.status === "review" || l.status === "not_found" || l.status === "expired" || l.status === "revoked" ? E2("Verificar", "Verify") : E2("Poner la fecha", "Enter the date"), variant: "secondary", onClick: () => setConf({ titulo: otra ? E2(`¿Cuándo se vuelve a comprobar? ${l.title.es}`, `When does it get checked again? ${bi(l.title)}`) : E2(`Verificar la licencia: ${l.title.es}`, `Verify the license: ${bi(l.title)}`), sub: `${otra ? E2("Confirma el número en el registro oficial. Solo si el documento no trae vencimiento: se vuelve a comprobar a los 12 meses como mucho.", "Confirm the number in the official registry. Only if the document has no expiration date: it gets checked again within 12 months.") : l.noVence ? E2("Confirma que el número existe en el registro oficial del estado.", "Confirm the number exists in the official state registry.") : E2("Confirma que el número existe en el registro oficial del estado y copia de ahí hasta cuándo vale.", "Confirm the number exists in the official state registry and copy its expiration date from there.")}${notaUsdot(l)}`, plantillas: [E2("Coincide con el registro oficial", "Matches the official registry")], ...(l.noVence && !otra ? {} : { valor: { k: otra ? E2("SE VUELVE A COMPROBAR", "GETS CHECKED AGAIN") : E2("VENCE", "EXPIRES"), ini: fechaDeIso((otra ? l.tope : l.dicha) ?? null), max: 10, fecha: true } }), nota: "interna", hacer: (m, _e, v) => licencia(n.id, l.id, "valid", m, l.visto, v, otra) }) });
  const accLic = (l: Lic) => !P.editar || ["inspector_estatal", "inspeccion_sin_programa"].includes(l.kind) /* 0792 · sale de «Lo que declara» */ ? undefined : l.status === "valid" || l.status === "sin_fecha" ? [
    ...(l.falta && !l.alcohol && !l.local ? [verificar(l)] : l.falta && l.caso ? [{ label: E2("Ver en Colas", "See in Queues"), variant: "secondary", onClick: () => router.push(`/admin/colas?cola=lic&caso=${l.caso}`) }] : []),
    ...(l.falta && !l.alcohol && !l.local ? [verificar(l, true)] : []),
    { label: E2("Vencida", "Expired"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Marcar vencida: ${l.title.es}`, `Mark expired: ${bi(l.title)}`), sub: l.local ? E2("Quien la dio dice que venció. Su página lo dice y lo que la pide deja de salir.", "The issuer says it expired. Their page says so and what needs it stops showing.") : E2("El registro oficial dice que venció. Su página lo dice y, si es la licencia de una guardería, deja de recibir solicitudes por la app.", "The official registry says it expired. Their page says so and, if it’s a daycare license, it stops taking requests through the app."), peligro: true, plantillas: [l.local ? E2("Quien la dio dice que venció", "The issuer says it expired") : E2("El registro oficial dice que venció", "The official registry says it expired")], nota: "interna", hacer: (m) => licencia(n.id, l.id, "expired", m, l.visto) }) },
    { label: E2("Retirar", "Revoke"), variant: "danger", onClick: () => setConf({ titulo: E2(`Retirar la licencia: ${l.title.es}`, `Revoke the license: ${bi(l.title)}`), sub: l.local ? E2("Deja de contar: lo que la pide ya no sale. El motivo queda en la auditoría.", "It stops counting: what needs it no longer shows. The reason stays in the audit log.") : E2("Deja de salir «con licencia» en su página y en Buscar. El motivo queda en la auditoría.", "It stops showing “licensed” on their page and in Search. The reason stays in the audit log."), peligro: true, plantillas: [l.local ? E2("Quien la dio no la encontró", "The issuer couldn’t find it") : E2("No aparece en el registro oficial", "Not in the official registry"), E2("El número no coincide con el negocio", "The number doesn’t match the business")], nota: "interna", hacer: (m) => licencia(n.id, l.id, "revoked", m, l.visto) }) },
  ] : [
    ...(!l.local ? [verificar(l)]
      : l.caso ? [{ label: E2("Ver en Colas", "See in Queues"), variant: "secondary", onClick: () => router.push(`/admin/colas?cola=lic&caso=${l.caso}`) }] : []),
    ...(!l.alcohol && !l.local ? [verificar(l, true)] : []),
    ...(l.status === "review" ? [{ label: E2("No se pudo", "Couldn’t verify"), variant: "secondary", onClick: () => setConf({ titulo: E2(`No se pudo verificar: ${l.title.es}`, `Couldn’t verify: ${bi(l.title)}`), peligro: true, nota: "interna", hacer: (m) => licencia(n.id, l.id, "not_found", m, l.visto) }) }] : []),
  ];
  const diaLic = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(E2("es-US", "en-US"), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const licEst = (l: Lic): [string, string, string] => tocaComprobar(l) ? [E2("Toca volver a comprobarla: no cuenta", "Due for a new check: it doesn’t count"), E2("TOCA COMPROBARLA", "CHECK DUE"), "danger"] : LIC_ST[l.status] ?? LIC_ST.review!;
  const filaLic = (l: Lic) => {
    const toca = tocaComprobar(l), [sub, tag, tone] = licEst(l);
    return { icon: "law", title: `${bi(l.title)}${l.who ? ` · ${l.who}` : ""}`, sub: `${sub}${l.number ? ` · ${l.label} ${l.number}` : E2(" · sin número", " · no number")}${l.quien ? E2(` · la dio ${l.quien}`, ` · issued by ${l.quien}`) : ""}${l.status === "valid" && l.falta && l.plazo ? E2(` · sin fecha: cuenta hasta el ${diaLic(l.plazo)}`, ` · no date: counts until ${diaLic(l.plazo)}`) : ""}${l.recomprobar && l.vence && l.status === "valid" ? E2(` · se vuelve a comprobar el ${diaLic(l.vence)}`, ` · gets checked again on ${diaLic(l.vence)}`) : toca && l.vence ? E2(` · tocaba el ${diaLic(l.vence)}`, ` · was due on ${diaLic(l.vence)}`) : ""}${l.dicha ? E2(` · el negocio dice que vence el ${diaLic(l.dicha)}`, ` · the business says it expires ${diaLic(l.dicha)}`) : ""}`, tag, tone, actions: accLic(l) };
  };
  const licLocal = n.licencias.filter((l) => l.local);
  const licPeor = n.licencias.find((l) => l.status === "review") ?? n.licencias.find((l) => l.status !== "valid") ?? n.licencias[0];
  const tabs: Bloque = { type: "tabs", items: [["resumen", E2("Resumen", "Overview")], ["ficha", E2("Ficha", "Page")], ...(VENDE.includes(n.cat_id) ? [["vende", E2("Lo que vende", "What it sells")]] : []), ...(oper !== undefined ? [["oper", E2("Operación", "Operations")]] : []), ...(din !== undefined ? [["din", E2("Dinero", "Money")]] : []), ...(alc !== undefined ? [["alc", E2("Alcohol", "Alcohol")]] : []), ["equipo", E2("Equipo", "Team")], ["cont", E2("Contenido", "Content")], ["confianza", E2("Confianza", "Trust")], ...(sop ? [["soporte", E2("Soporte", "Support")]] : []), ...(cpa !== undefined ? [["compa", "El Compa"]] : [])].map(([k, l]) => ({ l: l!, n: k === "confianza" && casosAbiertos.length ? String(casosAbiertos.length) : undefined, on: tab === k, onClick: () => ir(k!) })) };

  const historial = (filtro?: (a: string) => boolean): ReactNode => {
    const h = n.historial.filter((x) => !filtro || filtro(x.action));
    return h.length ? <A.AuditLog rows={h.map((x) => ({ who: x.quien ?? E2("Equipo", "Team"), initials: (x.quien ?? "E").slice(0, 1), action: `${VERBO(E2)[x.action] ?? VERBO_ALC(E2)[x.action] ?? x.action} ${n.name}`, before: val(x.before), after: val(x.after), why: x.reason ?? undefined, when: hace(x.at, ahora, en) }))} />
      : <A.AdminNote tone="info" icon="folder">{E2("Nadie del equipo ha hecho cambios aquí todavía.", "No one on the team has made changes here yet.")}</A.AdminNote>;
  };

  let cuerpo: ReactNode;
  if (tab === "ficha") {
    const vis = n.fotos.filter((f) => f.status === "visible"), quit = n.fotos.filter((f) => f.status !== "visible");
    const campo = (k: "name" | "about" | "phone" | "address", t: string, v: string, area = false) => ({
      icon: "edit", title: t, sub: v || "—", tag: n.admin_edits?.[k] ? E2("EDITADO POR TO’LATINO", "EDITED BY TO’LATINO") : undefined, tone: "action",
      actions: P.editar ? [{ label: E2("Editar", "Edit"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Editar en nombre del negocio · ${t}`, `Edit on behalf of the business · ${t}`), sub: E2("El dueño ve que el equipo editó su página. El motivo queda en el historial.", "The owner sees that the team edited their page. The reason stays in the history."), cta: E2("Guardar", "Save"), valor: { k: E2(`NUEVO VALOR · ${t.toUpperCase()}`, `NEW VALUE · ${t.toUpperCase()}`), ini: v, area, max: k === "about" ? 300 : k === "address" ? 160 : 80 }, nota: "interna", hacer: (m, _e, valor) => editarCampo(n.id, k, valor, m) }) }] : undefined,
    });
    cuerpo = (
      <>
        <A.AdminNote tone="info" icon="store">{E2("Así lo ve el cliente y así lo edita el negocio. Si editas en su nombre, queda en el historial y el dueño lo ve en su panel.", "This is how the customer sees it and how the business edits it. If you edit on their behalf, it stays in the history and the owner sees it in their dashboard.")}</A.AdminNote>
        {vis[0] ? <div style={{ height: 220, borderRadius: 18, backgroundImage: fotoFondo(vis[0].url, 540), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)" }} /> : null}
        <A.AdminList label={E2(`FOTOS DEL NEGOCIO · ${vis.length}${quit.length ? ` · ${quit.length} QUITADAS` : ""}`, `BUSINESS PHOTOS · ${vis.length}${quit.length ? ` · ${quit.length} REMOVED` : ""}`)} rows={n.fotos.map((f, i) => ({
          image: f.url, imageSize: 52, title: f.status === "visible" ? (i === 0 ? E2("Portada", "Cover") : E2(`Foto ${i + 1}`, `Photo ${i + 1}`)) : E2("Foto", "Photo"), sub: f.status === "visible" ? E2("La sube el negocio", "Uploaded by the business") : E2(`Quitada: ${f.removed_note ?? ""}`, `Removed: ${f.removed_note ?? ""}`),
          tag: f.status !== "visible" ? E2("QUITADA", "REMOVED") : undefined, tone: "danger",
          actions: P.retirar ? (f.status === "visible" ? [{ label: E2("Quitar", "Remove"), variant: "danger", onClick: () => setConf({ titulo: E2("¿Por qué se quita esta foto?", "Why is this photo being removed?"), plantillas: FOTO(E2), peligro: true, nota: "persona", hacer: (m) => foto(n.id, f.id, true, m) }) }]
            : [{ label: E2("Restaurar", "Restore"), variant: "secondary", onClick: () => setConf({ titulo: E2("¿Por qué vuelve esta foto?", "Why is this photo coming back?"), plantillas: [E2("No rompe las reglas del barrio", "It doesn’t break the neighborhood rules"), E2("El reporte no trae evidencia", "The report has no evidence")], nota: "interna", hacer: (m) => foto(n.id, f.id, false, m) }) }]) : undefined,
        }))} />
        {vis.length === 1 ? <A.AdminNote tone="info" icon="image">{E2("Es la única foto visible: si la quitas, la página queda sin fotos y el dueño recibe el aviso.", "It’s the only visible photo: if you remove it, the page has no photos and the owner is notified.")}</A.AdminNote> : null}
        {auto ? <A.AdminList label={E2("AUTO · ATENCIÓN Y ZONA", "AUTO · HOURS AND AREA")} rows={[
          { icon: "clock", title: E2("Atiende las 24 horas", "Open 24 hours"), sub: auto.h24 ? E2("Sí: recibe emergencias a cualquier hora", "Yes: takes emergencies at any hour") : E2("No: solo en su horario", "No: only in its hours"), tag: auto.h24 ? E2("24 H", "24 H") : undefined },
          { icon: "pin", title: E2("Zona que cubre", "Area it covers"), sub: auto.zona != null ? E2(`Hasta ${auto.zona} millas`, `Up to ${auto.zona} miles`) : E2("Sin zona puesta", "No area set") },
          { icon: "car", title: E2("Tipos de vehículo que atiende", "Vehicle types it takes"), sub: auto.tipos.length ? auto.tipos.map((x) => (en ? x.en : x.es)).join(" · ") : E2("Todos: no marcó ninguno", "All: none marked") },
          { icon: "wrench", title: E2("Marcas que atiende", "Makes it works on"), sub: auto.marcas.length ? auto.marcas.join(" · ") : E2("Todas: no marcó ninguna", "All: none marked") },
          { icon: "bag", title: E2("Piezas", "Parts"), sub: `${auto.vendePiezas == null ? E2("No ha dicho si vende", "Has not said if it sells") : auto.vendePiezas ? E2("Vende", "Sells") : E2("No vende", "Does not sell")} · ${auto.instala == null ? E2("no ha dicho si instala", "has not said if it installs") : auto.instala ? E2("instala", "installs") : E2("no instala", "does not install")}` },
          ...auto.declarado.map((x) => ({ icon: "shield", title: en ? x.en : x.es, sub: !x.verificada ? E2("Declarado por el negocio, sin verificar. No sale en su página.", "Declared by the business, not verified. It does not show on its page.") : x.vigente ? E2("Declarado por el negocio y verificado. Sale en su página.", "Declared by the business and verified. It shows on its page.") : E2("Verificado, pero hoy el negocio no lo declara. Sale en su página.", "Verified, but the business does not declare it now. It shows on its page."),
            tag: x.verificada ? E2("VERIFICADO", "VERIFIED") : E2("DECLARADO", "DECLARED"), tone: x.verificada ? "signal" : undefined,
            actions: !P.editar ? undefined : [x.verificada
              ? { label: E2("Quitar", "Remove"), variant: "danger", onClick: () => setConf({ titulo: E2(`Quitar la verificación · ${x.es}`, `Remove the verification · ${x.en}`), sub: E2("Deja de salir en su página y en los filtros. El motivo queda en el historial.", "It stops showing on their page and in the filters. The reason stays in the history."), peligro: true,
                  plantillas: [E2("El certificado venció", "The certificate expired"), E2("El negocio ya no lo ofrece", "The business no longer offers it"), E2("No se pudo comprobar", "It could not be confirmed")], nota: "interna", hacer: (m) => especialidadVerificar(n.id, x.clave, false, m) }) }
              : { label: E2("Verificar", "Verify"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Verificar · ${x.es}`, `Verify · ${x.en}`), sub: E2("Compruébalo antes con su certificado o su registro oficial. Al verificarlo sale en su página y en los filtros de Auto.", "Check their certificate or official record first. Once verified it shows on their page and in the Auto filters."),
                  plantillas: [E2("Vimos su certificado vigente", "We saw their valid certificate"), E2("Está en el registro oficial", "It is in the official registry"), E2("Lo confirmó la aseguradora", "The insurer confirmed it")], nota: "interna", hacer: (m) => especialidadVerificar(n.id, x.clave, true, m) }) }] }))]} /> : null}
        <A.AdminList label={E2("LO QUE VE EL CLIENTE", "WHAT THE CUSTOMER SEES")} rows={[campo("name", E2("Nombre", "Name"), n.name), campo("about", E2("Quiénes somos", "About us"), n.about?.es ?? "", true), { icon: "grid", title: E2("Categoría y especialidades", "Category and specialties"), sub: `${E2(n.cat, n.cat_en || n.cat)}${n.esp.actuales.length ? ` · ${n.esp.actuales.map((id) => { const o = n.esp.opciones.find((x) => x.id === id); return o ? (en ? o.en : o.es) : id; }).join(" · ")}` : ""}`,
            actions: P.editar && n.status !== "merged" ? [{ label: E2("Cambiar especialidades", "Change specialties"), variant: "secondary", onClick: () => { setEspSel(n.esp.actuales); setEspQ(""); } }] : undefined }, campo("phone", E2("Teléfono", "Phone"), n.phone), campo("address", E2("Dirección", "Address"), n.address ?? ""),
          // 24 dic · Dónde cocina: de aquí salen el permiso de comida casera y que su dirección no se vea.
          ...(n.cat_id === "NEG-FOOD" ? [{ icon: "store", title: E2("Dónde cocina", "Where they cook"), sub: n.from_home ? E2("En su casa: necesita el permiso de comida casera y su dirección no sale", "At home: needs the homemade food permit and the address is not shown") : E2("En un local", "In a commercial space"),
            tag: n.admin_edits?.cocina ? E2("EDITADO POR TO’LATINO", "EDITED BY TO’LATINO") : undefined, tone: "action" as const,
            actions: P.editar ? [{ label: E2("Corregir", "Correct"), variant: "secondary" as const, onClick: () => setConf({ titulo: E2("¿Dónde cocina?", "Where do they cook?"),
              sub: E2("Compruébalo antes. En su casa: se le pide el permiso de comida casera para todo y su dirección no se ve. En un local: ese permiso deja de pedirse por esto y su dirección se ve en su página.", "Check it first. At home: the homemade food permit is required for everything and the address is hidden. In a commercial space: that permit is no longer required for this reason and the address shows on their page."),
              cta: E2("Guardar", "Save"), elegir: { label: E2("COCINA", "COOKS"), items: [{ k: "casa", l: E2("En su casa", "At home") }, { k: "local", l: E2("En un local", "In a commercial space") }], ini: n.from_home ? "casa" : "local" },
              plantillas: [E2("Se mudó a un local y lo comprobamos", "They moved to a commercial space and we checked it"), E2("Cocina en su casa y no lo había dicho", "They cook at home and had not said so")], nota: "interna", hacer: (m, e) => cocinaCambiar(n.id, e ?? "", m) }) }] : undefined }] : []),
          // C-018 · Nivel de precio: lo elige el negocio en su panel; aquí se ve y se corrige con motivo (el dueño ve «To’Latino ajustó tu nivel de precio»).
          { icon: "edit", title: E2("Nivel de precio", "Price level"), sub: `${n.precio ? "$".repeat(n.precio) : E2("Sin indicar", "Not set")}${n.fundado ? E2(` · abrió en ${n.fundado}`, ` · opened in ${n.fundado}`) : ""}`,
            tag: n.admin_edits?.price_level ? E2("EDITADO POR TO’LATINO", "EDITED BY TO’LATINO") : undefined, tone: "action",
            actions: P.editar ? [{ label: E2("Corregir", "Correct"), variant: "secondary", onClick: () => setConf({ titulo: E2("Corregir el nivel de precio", "Correct the price level"),
              sub: E2("Sale en su tarjeta y en el filtro de precio de su categoría. El dueño ve que To’Latino lo ajustó; el motivo queda en el historial.", "It shows on their card and in their category’s price filter. The owner sees To’Latino adjusted it; the reason stays in the history."),
              cta: E2("Guardar", "Save"), elegir: { label: E2("NIVEL", "LEVEL"), items: [{ k: "0", l: E2("Sin indicar", "Not set") }, { k: "1", l: "$" }, { k: "2", l: "$$" }, { k: "3", l: "$$$" }], ini: String(n.precio ?? 0) },
              nota: "interna", hacer: (m, e) => precioCorregir(n.id, e === "1" || e === "2" || e === "3" ? Number(e) : null, m) }) }] : undefined },
          // C-019 · Para quién atiende (solo Belleza): lo marca el negocio en su panel (Quiénes somos); aquí solo se ve (el filtro «Para quién» de /c/belleza sale de aquí).
          ...(n.cat_id === "NEG-BELL" ? [{ icon: "users", title: E2("Para quién atiende", "Who they serve"), tone: "action",
            sub: (quienValido(n.who) ?? []).map((k) => { const q = QUIEN_BELLEZA.find((x) => x[0] === k)!; return E2(q[1], q[2]); }).join(" · ") || E2("Sin indicar: no sale al filtrar por «Para quién»", "Not set: doesn’t show when filtering by “For whom”"),
            tag: n.admin_edits?.quien ? E2("EDITADO POR TO’LATINO", "EDITED BY TO’LATINO") : undefined,
            actions: P.editar ? [{ label: E2("Corregir", "Correct"), variant: "secondary", onClick: () => setConf({ titulo: E2("Corregir para quién atiende", "Correct who they serve"),
              sub: E2("Sale en el filtro «Para quién» de Belleza. El dueño ve que To’Latino lo ajustó; el motivo queda en el historial. Sin marcar ninguno = «Sin indicar».", "It shows in Beauty’s “For whom” filter. The owner sees To’Latino adjusted it; the reason stays in the history. None marked = “Not set”."),
              cta: E2("Guardar", "Save"), elegir: { label: E2("PARA QUIÉN", "FOR WHOM"), multi: true, items: QUIEN_BELLEZA.map((q) => ({ k: q[0], l: E2(q[1], q[2]) })), ini: (quienValido(n.who) ?? []).join(",") },
              nota: "interna", hacer: (m, e) => quienCorregir(n.id, (e ?? "").split(",").filter(Boolean), m) }) }] : undefined }] : [])]} />
        {/* 9m · El punto en el mapa y «Corregir el punto» (con motivo; el dueño lo ve en su panel). */}
        <PuntoAdmin id={n.id} lat={n.lat} lng={n.lng} centro={[n.clat, n.clng]} fijado={n.geo_fixed} motivoFijado={n.geo_fixed_reason} puede={!!P.editar} />
        <PanelBloques bloques={[{ type: "group", k: E2("HORARIO", "HOURS") }, { type: "kv", cols: 2, items: DIAS(E2).map((d, i) => { const x = n.horas[i]!; return { k: d.toUpperCase(), v: x.on ? `${fmtHora(x.a)} – ${fmtHora(x.b)}${x.two ? ` · ${fmtHora(x.a2)} – ${fmtHora(x.b2)}` : ""}` : E2("Cerrado", "Closed"), fg: x.on ? undefined : "rgba(11,14,18,.6)" }; }) }]} />
      </>);
  } else if (tab === "vende" && n.cat_id === "NEG-FOOD") {
    const MOD: ["menu" | "pedidos" | "delivery" | "rsv", string, string][] = [["menu", E2("Menú", "Menu"), E2("La pestaña Menú de su página", "The Menu tab on their page")], ["pedidos", E2("Pedidos en línea", "Online orders"), E2(`Que se pueda pedir desde su menú · ${n.pedidosMes} este mes${n.plan === "pro" ? "" : ` (${n.pedidosFree} de ${n.pedidosCap} con Free)`}`, `Ordering from their menu · ${n.pedidosMes} this month${n.plan === "pro" ? "" : ` (${n.pedidosFree} of ${n.pedidosCap} on Free)`}`)],
      ["delivery", "Delivery", E2("Que le lleven el pedido a la casa (si se pausa, la página solo ofrece recoger)", "Orders delivered to the customer’s home (the page offers pickup only if paused)")],
      ["rsv", E2("Reservaciones", "Reservations"), n.plan !== "pro" ? E2("Es de Pro: este negocio no la ofrece", "Pro only: this business doesn’t offer it") : E2(`${n.rsvOn ? "La pestaña Reservaciones de su página" : "Apagada por el dueño"} · ${n.rsvMes} este mes${n.rsvPend ? ` · ${n.rsvPend} esperan respuesta` : ""}${n.filaOn ? ` · Fila de hoy: ${n.filaViva} ahora, ${n.filaHoy} en el día (${n.filaSent} con mesa, ${n.filaSal} se fueron)` : ""}`, `${n.rsvOn ? "The Reservations tab on their page" : "Turned off by the owner"} · ${n.rsvMes} this month${n.rsvPend ? ` · ${n.rsvPend} awaiting reply` : ""}${n.filaOn ? ` · Today’s list: ${n.filaViva} now, ${n.filaHoy} today (${n.filaSent} seated, ${n.filaSal} left)` : ""}`)]];
    const PL = [E2("Platos que no corresponden a su categoría", "Dishes that don’t fit their category"), E2("Precios o fotos engañosos", "Misleading prices or photos"), E2("Lo pidió el dueño", "The owner asked for it"), E2("Reportes de clientes", "Customer reports")];
    const ocultos = n.menu.filter((i) => i.hidden).length;
    cuerpo = (
      <>
        <A.AdminList label={E2("MÓDULOS", "MODULES")} rows={MOD.map(([k, t, sub]) => { const off = n.modsOff[k] as { reason?: string } | undefined; return {
          icon: k === "menu" ? "restaurant" : k === "rsv" ? "calendar" : k === "delivery" ? "truck" : "bag", title: t, sub: off ? E2(`Pausado por To’Latino: ${off.reason ?? ""}`, `Paused by To’Latino: ${off.reason ?? ""}`) : sub, tag: off ? E2("PAUSADO", "PAUSED") : E2("ACTIVO", "ACTIVE"), tone: off ? "danger" : "signal",
          actions: P.retirar ? [off ? { label: E2("Reanudar", "Resume"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué se reanuda ${t}?`, `Why is ${t} resuming?`), nota: "interna", hacer: (m) => moduloPausar(n.id, k, false, m) }) }
            : { label: E2("Pausar", "Pause"), variant: "danger", onClick: () => setConf({ titulo: E2(`Pausar ${t}`, `Pause ${t}`), sub: k === "menu" ? E2("La pestaña Menú deja de salir en su página. El dueño ve el motivo en su panel.", "The Menu tab stops showing on their page. The owner sees the reason in their dashboard.") : k === "delivery" ? E2("Su página solo ofrece recoger; los pedidos en curso siguen. El dueño ve el motivo en su panel.", "Their page offers pickup only; orders in progress continue. The owner sees the reason in their dashboard.") : k === "rsv" ? E2("La pestaña Reservaciones y la fila de hoy dejan de salir en su página; las reservaciones hechas y los que ya están en la fila siguen. El dueño ve el motivo en su panel.", "The Reservations tab and today’s list stop showing on their page; existing reservations and people already on the list continue. The owner sees the reason in their dashboard.") : E2("Su menú se ve, pero no se puede pedir. El dueño ve el motivo en su panel.", "Their menu shows, but no one can order. The owner sees the reason in their dashboard."), peligro: true, plantillas: PL, previo: conReservas(k) ? previoVivas(n.id, E2, "pausar", k) : undefined, nota: "persona", hacer: (m) => moduloPausar(n.id, k, true, m, conReservas(k) ? VISTO[n.id] : null).then(trasNo(n.id)) }) }] : undefined }; })} />
        {n.menu.length ? <A.AdminList label={E2(`MENÚ · ${n.menu.length} PLATOS${ocultos ? ` · ${ocultos} OCULTOS` : ""}`, `MENU · ${n.menu.length} DISHES${ocultos ? ` · ${ocultos} HIDDEN` : ""}`)} rows={n.menu.map((i) => ({
          icon: "restaurant", title: i.name, sub: `${i.sec ?? E2("Sin categoría", "No category")} · $${(i.cents / 100).toFixed(2)}${i.hidden ? E2(` · Oculto: ${i.reason ?? ""}`, ` · Hidden: ${i.reason ?? ""}`) : ""}`, tag: i.hidden ? E2("OCULTO", "HIDDEN") : undefined, tone: "danger",
          actions: P.retirar ? [i.hidden ? { label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${i.name}»?`, `Why is “${i.name}” coming back?`), nota: "interna", hacer: (m) => platoOcultar(n.id, i.id, false, m) }) }
            : { label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Ocultar «${i.name}»`, `Hide “${i.name}”`), sub: E2("Deja de salir en su menú. El dueño ve el motivo en su panel.", "It stops showing on their menu. The owner sees the reason in their dashboard."), peligro: true, plantillas: PL, elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => platoOcultar(n.id, i.id, true, m, k) }) }] : undefined,
        }))} /> : <A.AdminNote tone="info" icon="restaurant">{E2("Todavía no tiene platos en su menú.", "No dishes on their menu yet.")}</A.AdminNote>}
        {/* Sus permisos de comida (0690). La de licor tiene su pestaña (Alcohol). */}
        {licLocal.length ? <A.AdminList label={E2(`PERMISOS · ${licLocal.length}`, `PERMITS · ${licLocal.length}`)} rows={licLocal.map(filaLic)} /> : null}
      </>);
  } else if (tab === "vende" && VENDE_RET.includes(n.cat_id)) {
    // Mercados y Tiendas (4n): pausar Productos o Pedidos y ocultar un producto con motivo (el dueño lo ve en su panel).
    const merc = n.cat_id === "NEG-MERC", conCita = !merc && n.servicios.length > 0, MODR: ["menu" | "pedidos" | "svc" | "citas", string, string][] = [["menu", E2("Productos", "Products"), E2("La pestaña Productos de su página", "The Products tab on their page")], ["pedidos", merc ? E2("Pedidos del mercado", "Market orders") : E2("Apartados", "Holds"), merc ? E2("Que se pueda pedir para recoger o con envío", "Ordering for pickup or shipping") : E2("Que se pueda apartar", "Placing holds")],
      // TIE-1b · La tienda que recibe citas (sastrería, estética canina): sus servicios y sus citas también se pausan aquí.
      ...(conCita ? [["svc", E2("Servicios", "Services"), E2("La pestaña Servicios de su página", "The Services tab on their page")], ["citas", E2("Citas", "Bookings"), E2("Que se pueda pedir cita en línea", "Booking online")]] as ["svc" | "citas", string, string][] : [])];
    const PLR = [E2("Producto que no corresponde a su categoría", "Product that doesn’t fit their category"), E2("Precios o fotos engañosos", "Misleading prices or photos"), E2("Venta que la ley no permite en la app", "A sale the law doesn’t allow in the app"), E2("Lo pidió el dueño", "The owner asked for it"), E2("Reportes de clientes", "Customer reports")];
    const SK: Record<string, string> = { peso: E2("Por libra", "By the pound"), unid: E2("Por unidad", "Per unit"), plato: E2("Listo para llevar", "Ready to go"), talla: E2("Con tallas", "With sizes"), plan: E2("Con plan", "With plan"), serv: E2("En la tienda", "In store") };
    const ocultos = n.productos.filter((i) => i.hidden).length;
    cuerpo = (
      <>
        <A.AdminList label={E2("MÓDULOS", "MODULES")} rows={MODR.map(([k, t, sub]) => { const off = n.modsOff[k] as { reason?: string } | undefined; return {
          icon: k === "menu" ? "grid" : k === "svc" ? "scissors" : k === "citas" ? "calendar" : "bag", title: t, sub: off ? E2(`Pausado por To’Latino: ${off.reason ?? ""}`, `Paused by To’Latino: ${off.reason ?? ""}`) : sub, tag: off ? E2("PAUSADO", "PAUSED") : E2("ACTIVO", "ACTIVE"), tone: off ? "danger" : "signal",
          actions: P.retirar ? [off ? { label: E2("Reanudar", "Resume"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué se reanuda ${t}?`, `Why is ${t} resuming?`), nota: "interna", hacer: (m) => moduloPausar(n.id, k, false, m) }) }
            : { label: E2("Pausar", "Pause"), variant: "danger", onClick: () => setConf({ titulo: E2(`Pausar ${t}`, `Pause ${t}`), sub: E2("El dueño ve el motivo en su panel; lo que ya pidieron sigue.", "The owner sees the reason in their dashboard; existing orders continue."), peligro: true, plantillas: PLR, previo: conReservas(k) ? previoVivas(n.id, E2, "pausar", k) : undefined, nota: "persona", hacer: (m) => moduloPausar(n.id, k, true, m, conReservas(k) ? VISTO[n.id] : null).then(trasNo(n.id)) }) }] : undefined }; })} />
        {n.productos.length ? <A.AdminList label={E2(`PRODUCTOS · ${n.productos.length}${ocultos ? ` · ${ocultos} OCULTOS` : ""}`, `PRODUCTS · ${n.productos.length}${ocultos ? ` · ${ocultos} HIDDEN` : ""}`)} rows={n.productos.map((i) => ({
          icon: i.sk === "peso" ? "scale" : "bag", title: i.name, sub: `${i.sec ?? E2("Sin sección", "No section")} · $${(i.cents / 100).toFixed(2)}${i.sk === "peso" ? "/lb" : ""} · ${SK[i.sk ?? ""] ?? E2("Producto", "Product")}${i.tallas ? ` · ${i.tallas}` : ""}${i.edad ? E2(" · 21+ · solo en la tienda", " · 21+ · in store only") : i.tienda ? E2(" · solo en la tienda", " · in store only") : ""}${i.hidden ? E2(` · Oculto: ${i.reason ?? ""}`, ` · Hidden: ${i.reason ?? ""}`) : ""}`, tag: i.hidden ? E2("OCULTO", "HIDDEN") : undefined, tone: "danger",
          actions: P.retirar ? [i.hidden ? { label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${i.name}»?`, `Why is “${i.name}” coming back?`), nota: "interna", hacer: (m) => platoOcultar(n.id, i.id, false, m) }) }
            : { label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Ocultar «${i.name}»`, `Hide “${i.name}”`), sub: E2("Deja de salir en su página. El dueño ve el motivo en su panel.", "It stops showing on their page. The owner sees the reason in their dashboard."), peligro: true, plantillas: PLR, elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => platoOcultar(n.id, i.id, true, m, k) }) }] : undefined,
        }))} /> : <A.AdminNote tone="info" icon="bag">{E2("Todavía no tiene productos.", "No products yet.")}</A.AdminNote>}
        {puestos ? <N360Puestos negocio={n.id} puestos={puestos} puede={!!P.retirar} confirmar={setConf} /> : null}
        {conCita ? <A.AdminList label={E2(`SERVICIOS CON CITA · ${n.servicios.length}`, `SERVICES BY APPOINTMENT · ${n.servicios.length}`)} rows={n.servicios.map((i) => ({
          icon: "calendar", title: i.name, sub: `$${(i.cents / 100).toFixed(2)}${i.hidden ? E2(` · Oculto: ${i.reason ?? ""}`, ` · Hidden: ${i.reason ?? ""}`) : ""}`, tag: i.hidden ? E2("OCULTO", "HIDDEN") : undefined, tone: i.hidden ? "danger" : undefined,
          actions: P.retirar ? [i.hidden ? { label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${i.name}»?`, `Why is “${i.name}” coming back?`), nota: "interna", hacer: (m) => platoOcultar(n.id, i.id, false, m) }) }
            : { label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Ocultar «${i.name}»`, `Hide “${i.name}”`), sub: E2("Deja de salir en su página. El dueño ve el motivo en su panel.", "It stops showing on their page. The owner sees the reason in their dashboard."), peligro: true, plantillas: PLR, elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => platoOcultar(n.id, i.id, true, m, k) }) }] : undefined,
        }))} /> : null}
      </>);
  } else if (tab === "vende" && VENDE_SVC.includes(n.cat_id)) {
    // Servicios y citas (Fase 3 · 3a; Auto y Hogar 4a): pausar Servicios o Citas y ocultar un servicio, siempre con motivo.
    // Auto y Hogar: además, cómo cobra cada servicio y Tu herramienta en solo lectura.
    const of = n.cat_id !== "NEG-BELL", h = n.herramienta, ic = n.cat_id === "NEG-AUTO" ? "wrench" : n.cat_id === "NEG-HOGAR" ? "home" : "scissors";
    const MODB: ["svc" | "citas" | "rsv" | "cot", string, string][] = n.cat_id === "NEG-NOCHE" ? [["svc", E2("Servicios", "Services"), E2("Entrada, lista, mesas, VIP y por fecha en su página", "Entry, guest list, tables, VIP and by date on their page")], ["rsv", E2("Mesas y lista", "Tables and list"), E2("Que se pueda anotar en la lista o pedir mesa en línea (si se pausa, su página dice «llama o pasa por el local»)", "Joining the list or requesting a table online (if paused, their page says “call or stop by”)")]]
      : [["svc", E2("Servicios", "Services"), E2("La pestaña Servicios de su página", "The Services tab on their page")], ["citas", E2("Citas", "Bookings"), E2("Que se pueda pedir cita en línea (si se pausa, su página dice «llama o pasa por el local»)", "Booking online (if paused, their page says “call or stop by”)")],
        // 9n · Cotizaciones: la pausa del módulo (la misma que el Catálogo pone por ciudad) para lo que el vecino pide para saber el precio.
        ...(COT_CATS.includes(n.cat_id) ? [["cot", E2("Cotizaciones", "Quotes"), E2("Pre-estimado con fotos, presupuesto a hasta 3 o precio por escrito (según su tipo de negocio); si se pausa, su página dice «llama al negocio»", "Photo pre-estimate, quotes from up to 3 or a written price (depending on the business type); if paused, their page says “call the business”")] as ["cot", string, string]] : [])];
    const PLS = [E2("Servicios que no corresponden a su categoría", "Services that don’t fit their category"), E2("Precios o fotos engañosos", "Misleading prices or photos"), E2("Lo pidió el dueño", "The owner asked for it"), E2("Reportes de clientes", "Customer reports")];
    const ocS = n.servicios.filter((i) => i.hidden).length;
    cuerpo = (
      <>
        <A.AdminList label={E2("MÓDULOS", "MODULES")} rows={MODB.map(([k, t, sub]) => { const off = n.modsOff[k] as { reason?: string } | undefined; return {
          icon: k === "svc" ? "scissors" : k === "cot" ? "image" : "calendar", title: t, sub: off ? E2(`Pausado por To’Latino: ${off.reason ?? ""}`, `Paused by To’Latino: ${off.reason ?? ""}`) : sub, tag: off ? E2("PAUSADO", "PAUSED") : E2("ACTIVO", "ACTIVE"), tone: off ? "danger" : "signal",
          actions: P.retirar ? [off ? { label: E2("Reanudar", "Resume"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué se reanuda ${t}?`, `Why is ${t} resuming?`), nota: "interna", hacer: (m) => moduloPausar(n.id, k, false, m) }) }
            : { label: E2("Pausar", "Pause"), variant: "danger", onClick: () => setConf({ titulo: E2(`Pausar ${t}`, `Pause ${t}`), sub: k === "svc" ? E2("La pestaña Servicios deja de salir en su página. El dueño ve el motivo en su panel.", "The Services tab stops showing on their page. The owner sees the reason in their dashboard.") : k === "cot" ? E2("Su página deja de ofrecer pre-estimado, presupuesto y precio por escrito, y no se reciben pedidos nuevos; lo ya pedido sigue. El dueño ve el motivo en su panel.", "Their page stops offering pre-estimates, quotes and written prices, and no new requests come in; existing ones continue. The owner sees the reason in their dashboard.") : E2("Su página no recibe solicitudes en línea; las citas ya pedidas siguen. El dueño ve el motivo en su panel.", "Their page doesn’t take online requests; existing bookings continue. The owner sees the reason in their dashboard."), peligro: true, plantillas: PLS, previo: conReservas(k) ? previoVivas(n.id, E2, "pausar", k) : undefined, nota: "persona", hacer: (m) => moduloPausar(n.id, k, true, m, conReservas(k) ? VISTO[n.id] : null).then(trasNo(n.id)) }) }] : undefined }; })} />
        {n.herramientaRetail ? <A.AdminList label={E2("SU HERRAMIENTA · SOLO LECTURA", "THEIR TOOL · READ ONLY")} rows={[{ icon: n.cat_id === "NEG-MERC" ? "scale" : "bag", title: n.herramientaRetail.titulo, sub: n.herramientaRetail.resumen }]} /> : null}
        {n.herramientaTrans ? <A.AdminList label={E2("SU HERRAMIENTA · SOLO LECTURA", "THEIR TOOL · READ ONLY")} rows={[{ icon: "truck", title: n.herramientaTrans.titulo, sub: `${n.herramientaTrans.resumen}${E2(" · tipo ", " · type ")}${n.herramientaTrans.kind}${n.herramientaTrans.forzado ? E2(" (forzado)", " (forced)") : ""}` }]} /> : null}
        {n.herramientaFe ? <A.AdminList label={`${n.herramientaFe.titulo.toUpperCase()} · ${E2("SOLO LECTURA", "READ ONLY")}`} rows={[{ icon: "bell", title: n.herramientaFe.titulo, sub: `${n.herramientaFe.resumen}${E2(" · tipo ", " · type ")}${n.herramientaFe.kind}${n.herramientaFe.forzado ? E2(" (forzado)", " (forced)") : ""}` },
          ...n.herramientaFe.horarios.map((t) => ({ icon: "calendar", title: t, sub: E2("Horario de la semana", "Weekly schedule") })),
          ...n.herramientaFe.mas.map((x) => ({ icon: x.k === "respuesta" ? "help" : x.k === "lista" ? "dollar" : x.k === "video" || x.k === "pais" ? "globe" : x.k === "fecha" ? "calendar" : "clock", title: "en" in x ? E2(x.t, x.en) : x.t, sub: { fecha: E2("Fecha especial", "Special date"), ayuda: E2("Día de ayuda", "Help day"), turnos: E2("Turnos de ese día", "Turns that day"), video: E2("Transmisión en video", "Video livestream"), confirmado: E2("Horarios confirmados", "Times confirmed"), respuesta: E2("Lo que la gente pregunta", "What people ask"), lista: E2("Lista de precios", "Price list"), pais: E2("Repatriación", "Repatriation") }[x.k] })), { icon: "lock", title: E2("Línea fija", "Fixed line"), sub: n.herramientaFe.linea }]} /> : null}
        {n.velorios.length ? <A.AdminList label={E2("AVISOS DE VELORIO", "FUNERAL NOTICES")} rows={n.velorios.map((x) => ({ icon: x.escondido ? "lock" : "calendar",
          title: x.estado === "closed" ? E2("Cerrado · datos borrados", "Closed · data deleted") : x.estado === "draft" ? E2("Borrador", "Draft") : `${x.estado === "cancelled" ? E2("Cancelado", "Canceled") : E2("Publicado", "Posted")}${x.escondido ? E2(" · escondido", " · hidden") : x.visible ? "" : E2(" · no se ve", " · not showing")}`,
          sub: `${E2(`${x.fechas} ${x.fechas === 1 ? "fecha" : "fechas"}`, `${x.fechas} ${x.fechas === 1 ? "date" : "dates"}`)} · ${E2("cierra el", "closes on")} ${x.cierra}${x.peticiones ? E2(` · peticiones de quitarlo: ${x.peticiones}`, ` · requests to remove it: ${x.peticiones}`) : ""}${(x.estado === "published" || x.estado === "cancelled") && !x.escondido && !x.visible ? (x.encendido ? E2(" · la licencia, el sello o el negocio no están al día", " · the license, badge or business is not current") : E2(" · los avisos de velorio están apagados en su ciudad", " · funeral notices are off in their city")) : ""}`,
          actions: x.estado !== "published" && x.estado !== "cancelled" ? undefined : [
            ...(x.visible ? [{ label: E2("Ver", "View"), variant: "secondary", onClick: () => window.open(`/aviso/${x.id}`, "_blank", "noopener") }] : []),
            ...(!n.puedeVelorio ? [] : !x.escondido ? [{ label: E2("Esconder", "Hide"), variant: "danger", onClick: () => setConf({ titulo: E2("Esconder el aviso de velorio", "Hide the funeral notice"), cta: E2("Esconder", "Hide"), sub: E2("Deja de verse en este momento. Puedes devolverlo desde aquí.", "It stops showing right away. You can show it again from here."), peligro: true, plantillas: MOTIVOS_EQUIPO_VEL.esconder.map(bi), nota: "interna", hacer: (m) => velorioDesdeNegocio(x.id, "esconder", x.version, x.peticion, m) }) }]
              : x.peticion ? [{ label: E2("Devolver a la vista", "Show it again"), variant: "secondary", onClick: () => setConf({ titulo: E2("Devolver el aviso a la vista", "Show the notice again"), cta: E2("Devolver", "Show again"), sub: DEVOLVER_VEL(E2), plantillas: MOTIVOS_EQUIPO_VEL.devolver.map(bi), nota: "interna", hacer: (m) => velorioDesdeNegocio(x.id, "devolver", x.version, x.peticion, m) }) }] : [])] }))} /> : null}
        {n.herramientaInm ? <A.AdminList label={`${n.herramientaInm.titulo.toUpperCase()} · ${E2("SOLO LECTURA", "READ ONLY")}`} rows={[{ icon: "key", title: n.herramientaInm.titulo, sub: `${n.herramientaInm.resumen}${E2(" · tipo ", " · type ")}${n.herramientaInm.kind}${n.herramientaInm.forzado ? E2(" (forzado)", " (forced)") : ""}` },
          { icon: "lock", title: E2("Línea fija", "Fixed line"), sub: n.herramientaInm.linea },
          ...n.herramientaInm.props.map((p) => ({ icon: "home", title: p.name, sub: `${p.sub}${p.senior ? E2(` · mayores de 62: ${p.senior === "review" ? "por revisar" : p.senior === "ok" ? "confirmada" : "no confirmada"}`, ` · 62 and older: ${p.senior === "review" ? "to review" : p.senior === "ok" ? "confirmed" : "not confirmed"}`) : ""}${p.adm != null ? E2(` · Oculta: ${p.adm}`, ` · Hidden: ${p.adm}`) : ""}`,
            tag: p.adm != null ? E2("OCULTA", "HIDDEN") : p.senior === "review" ? E2("REVISAR", "REVIEW") : undefined, tone: p.adm != null ? "danger" : "warn",
            actions: P.retirar ? [...(p.senior === "review" ? [{ label: E2("Confirmar mayores", "Confirm seniors"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Confirmar vivienda para mayores · «${p.name}»`, `Confirm senior housing · “${p.name}”`), sub: E2("Revisaste la declaración bajo la excepción de la ley (62 o más).", "You reviewed the declaration under the legal exemption (62 or older)."), plantillas: [E2("Declaración revisada", "Declaration reviewed")], nota: "interna", hacer: (m) => mayoresRevisar(n.id, p.id, true, m, p.rev) }) },
              { label: E2("No se confirma", "Not confirmed"), variant: "danger", onClick: () => setConf({ titulo: E2(`No se confirma · «${p.name}»`, `Not confirmed · “${p.name}”`), sub: E2("La propiedad queda oculta con el motivo hasta que el dueño la corrija.", "The property stays hidden with the reason until the owner fixes it."), peligro: true, plantillas: [E2("No hay declaración de vivienda para mayores", "No senior housing declaration")], nota: "persona", hacer: (m) => mayoresRevisar(n.id, p.id, false, m) }) }] : []),
              ...(p.adm == null ? [{ label: E2("Pausar", "Pause"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Pausar «${p.name}»`, `Pause “${p.name}”`), sub: E2("Deja de salir mientras lo revisas. Sus visitas quedan en espera, sin dirección ni recordatorio. Si sigue en pausa 2 horas antes, se cancelan con aviso.", "It stops showing while you review it. Its visits are put on hold, with no address or reminder. If it is still paused 2 hours before, they are cancelled with notice."), nota: "persona", hacer: (m) => propiedadOcultar(n.id, p.id, true, m, true) }) }] : p.espera ? [{ label: E2("Ocultar y cancelar visitas", "Hide and cancel visits"), variant: "danger", onClick: () => setConf({ titulo: E2(`Ocultar «${p.name}»`, `Hide “${p.name}”`), sub: E2(`Visitas en espera: ${p.espera}. Se cancelan y se avisa a las dos partes, sin decir por qué.`, `Visits on hold: ${p.espera}. They are cancelled and both sides are told, without saying why.`), peligro: true, elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => propiedadOcultar(n.id, p.id, true, m, false, k) }) }] : []), p.adm != null ? { label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${p.name}»?`, `Why is “${p.name}” coming back?`), nota: "interna", hacer: (m) => propiedadOcultar(n.id, p.id, false, m) }) }
              : { label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Ocultar «${p.name}»`, `Hide “${p.name}”`), sub: E2("Deja de salir en su página y en Buscar. Sus visitas vivas se cancelan y se avisa a las dos partes, sin decir por qué. El dueño ve el motivo en su panel.", "It stops showing on their page and in Search. Its live visits are cancelled and both sides are told, without saying why. The owner sees the reason in their dashboard."), peligro: true, plantillas: [E2("Texto contra la vivienda justa", "Text against fair housing"), E2("Posible estafa: piden dinero antes de ver", "Possible scam: asks for money before viewing"), E2("Fotos o datos que no son de la propiedad", "Photos or details not of the property")], elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => propiedadOcultar(n.id, p.id, true, m, false, k) }) }] : undefined }))]} /> : null}
        {n.herramientaAutos ? <A.AdminList label={`${n.herramientaAutos.titulo.toUpperCase()} · ${E2("SOLO LECTURA", "READ ONLY")}`} rows={[{ icon: "car", title: n.herramientaAutos.titulo, sub: `${n.herramientaAutos.resumen}${E2(" · tipo ", " · type ")}${n.herramientaAutos.kind}${n.herramientaAutos.forzado ? E2(" (forzado)", " (forced)") : ""}` },
          { icon: "lock", title: E2("Línea fija", "Fixed line"), sub: n.herramientaAutos.linea }, { icon: "dollar", title: E2("En la puerta", "Out the door"), sub: n.herramientaAutos.cargo },
          ...n.herramientaAutos.carros.map((x) => ({ icon: "car", title: x.name, sub: `${x.sub}${x.adm != null ? E2(` · Oculto: ${x.adm}`, ` · Hidden: ${x.adm}`) : ""}`, tag: x.adm != null ? E2("OCULTO", "HIDDEN") : undefined, tone: "danger",
            actions: P.retirar ? [...(x.adm == null ? [{ label: E2("Pausar", "Pause"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Pausar «${x.name}»`, `Pause “${x.name}”`), sub: E2("Deja de salir mientras lo revisas. Sus visitas quedan en espera, sin dirección ni recordatorio. Si sigue en pausa 2 horas antes, se cancelan con aviso.", "It stops showing while you review it. Its visits are put on hold, with no address or reminder. If it is still paused 2 hours before, they are cancelled with notice."), nota: "persona", hacer: (m) => carroOcultar(n.id, x.id, true, m, true) }) }] : x.espera ? [{ label: E2("Ocultar y cancelar visitas", "Hide and cancel visits"), variant: "danger", onClick: () => setConf({ titulo: E2(`Ocultar «${x.name}»`, `Hide “${x.name}”`), sub: E2(`Visitas en espera: ${x.espera}. Se cancelan y se avisa a las dos partes, sin decir por qué.`, `Visits on hold: ${x.espera}. They are cancelled and both sides are told, without saying why.`), peligro: true, elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => carroOcultar(n.id, x.id, true, m, false, k) }) }] : []), x.adm != null ? { label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${x.name}»?`, `Why is “${x.name}” coming back?`), nota: "interna", hacer: (m) => carroOcultar(n.id, x.id, false, m) }) }
              : { label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Ocultar «${x.name}»`, `Hide “${x.name}”`), sub: E2("Deja de salir en su página y en Buscar. Sus visitas vivas se cancelan y se avisa a las dos partes, sin decir por qué. El dueño ve el motivo en su panel.", "It stops showing on their page and in Search. Its live visits are cancelled and both sides are told, without saying why. The owner sees the reason in their dashboard."), peligro: true, plantillas: [E2("El precio en la puerta no coincide con el del lote", "The out-the-door price doesn’t match the lot’s"), E2("Posible estafa: piden dinero antes de ver el carro", "Possible scam: asks for money before seeing the car"), E2("Fotos o datos que no son del vehículo", "Photos or details not of the vehicle"), E2("Título salvage sin decirlo", "Salvage title not disclosed")], elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => carroOcultar(n.id, x.id, true, m, false, k) }) }] : undefined }))]} /> : null}
        {n.herramientaDep ? <A.AdminList label={`${n.herramientaDep.titulo.toUpperCase()} · ${E2("SOLO LECTURA", "READ ONLY")}`} rows={[{ icon: "star", title: n.herramientaDep.titulo, sub: `${n.herramientaDep.resumen}${E2(" · tipo ", " · type ")}${n.herramientaDep.kind}` },
          ...(n.herramientaDep.contrato ? [{ icon: "law", title: E2("¿Hay contrato?", "Is there a contract?"), sub: n.herramientaDep.contrato }] : [])]} /> : null}
        {n.herramientaNinos ? <A.AdminList label={n.herramientaNinos.cuidado ? E2("CUPOS Y LICENCIA · SOLO LECTURA", "SPOTS AND LICENSE · READ ONLY") : E2("GRUPOS Y CUPOS · SOLO LECTURA", "GROUPS AND SPOTS · READ ONLY")} rows={[
          { icon: n.herramientaNinos.cuidado ? "users" : "calendar", title: n.herramientaNinos.kind, sub: `${n.herramientaNinos.resumen} · ${n.herramientaNinos.edad}${n.herramientaNinos.bandas ? ` · ${n.herramientaNinos.bandas}` : ""}` },
          { icon: "law", title: n.herramientaNinos.lic, sub: n.herramientaNinos.recibe ? E2("Recibe solicitudes por la app", "Takes requests through the app") : E2("No recibe solicitudes por la app (solo contacto)", "Doesn’t take requests through the app (contact only)"), tag: n.herramientaNinos.recibe ? E2("RECIBE", "TAKES REQUESTS") : E2("SOLO CONTACTO", "CONTACT ONLY"), tone: n.herramientaNinos.recibe ? "signal" : "warn" }]} /> : null}
        {n.herramientaEdu ? <A.AdminList label={E2("GRUPOS Y CUPOS · SOLO LECTURA", "GROUPS AND SPOTS · READ ONLY")} rows={[{ icon: "calendar", title: E2("Grupos y cupos", "Groups and spots"), sub: `${n.herramientaEdu.resumen}${n.herramientaEdu.how ? ` · ${n.herramientaEdu.how}` : ""}` },
          ...n.herramientaEdu.cursos.map((x) => ({ icon: "star", title: `${x.t}${x.vende ? "" : E2(" · oculto", " · hidden")}`, sub: x.s }))]} /> : null}
        {n.herramientaNoche ? <>
          <A.AdminList label={E2("ESTA NOCHE · SOLO LECTURA", "TONIGHT · READ ONLY")} rows={[{ icon: "drink", title: E2("Esta noche", "Tonight"), sub: `${n.herramientaNoche.resumen}${E2(" · tipo ", " · type ")}${kl(n.herramientaNoche.kind, KINDS_LOCAL.find((k) => k[0] === n.herramientaNoche!.kind)?.[1] ?? n.herramientaNoche.kind)}${n.herramientaNoche.forzado ? E2(" (ajustado por To’Latino)", " (adjusted by To’Latino)") : E2(" (por subcategoría)", " (by subcategory)")}` },
            ...n.herramientaNoche.semana.map((x) => ({ icon: "calendar", title: `${nocheCorta(x.fecha, !en)} · ${en ? x.artista.en || x.artista.es : x.artista.es}`, sub: [x.fijo ? E2("Se repite cada semana", "Repeats every week") : E2("Solo esa fecha", "That date only"),
              x.nota ? (en ? x.nota.en || x.nota.es : x.nota.es) : "", x.evento ? E2("con evento", "with event") : "", x.abre ? "" : E2("ese día no abre", "closed that day")].filter(Boolean).join(" · ") })),
            ...n.herramientaNoche.hist.map((p) => ({ icon: "clock", title: p.t, sub: `${horaAdmin(p.at, en, { ...SOLO_HORA, weekday: "short" })} · ${p.quien ?? "—"}` }))]} />
        </> : null}
        {n.tipoNegocio ? <PanelBloques bloques={[{ type: "chips", k: E2("TIPO DE NEGOCIO · DECIDE SU HERRAMIENTA, LA PESTAÑA Y EL BOTÓN", "BUSINESS TYPE · SETS THEIR TOOL, THE TAB AND THE BUTTON"), items: [
          { l: `${E2("Por subcategoría", "By subcategory")} · ${bi(n.tipoNegocio.deSubsNombre)}`, v: n.tipoNegocio.forzado ? "filter" : "selected",
            onClick: P.editar && n.tipoNegocio.puedeForzar && n.tipoNegocio.forzado ? () => setConf({ titulo: E2("¿Por qué vuelve al tipo de sus subcategorías?", "Why is it going back to its subcategory type?"), sub: E2("El dueño recibe «To’Latino ajustó el tipo de tu negocio». Queda en el historial.", "The owner gets “To’Latino adjusted your business type.” It stays in the history."), nota: "interna", hacer: (m) => tipoForzado(n.id, null, m) }) : undefined },
          ...(n.tipoNegocio.puedeForzar ? n.tipoNegocio.opciones.map((o) => ({ l: `${bi(o.name)}${o.apagado ? E2(" · apagado", " · turned off") : ""}`, v: n.tipoNegocio!.forzado === o.key ? "selected" : "filter",
            onClick: P.editar && n.tipoNegocio!.forzado !== o.key ? () => setConf({ titulo: E2(`Cambiar el tipo a «${o.name.es}»`, `Change the type to “${o.name.en}”`), sub: E2("El dueño recibe «To’Latino ajustó el tipo de tu negocio». Queda en el historial.", "The owner gets “To’Latino adjusted your business type.” It stays in the history."), nota: "interna", hacer: (m) => tipoForzado(n.id, o.key, m) }) : undefined })) : [])] }]} /> : null}
        {n.herramientaFiesta ? <A.AdminList label={E2("SU HERRAMIENTA · SOLO LECTURA", "THEIR TOOL · READ ONLY")} rows={[{ icon: "calendar", title: E2("Calendario y depósito", "Calendar and deposit"), sub: n.herramientaFiesta.resumen }]} /> : null}
        {n.herramientaSP ? <A.AdminList label={E2("SU HERRAMIENTA · SOLO LECTURA", "THEIR TOOL · READ ONLY")} rows={[{ icon: n.cat_id === "NEG-SALUD" ? "insurance" : "law", title: n.cat_id === "NEG-SALUD" ? E2("Seguros e idiomas", "Insurance and languages") : E2("Licencias y el total por escrito", "Licenses and the total in writing"), sub: n.herramientaSP.resumen + (n.herramientaSP.acepta ? ` · «${n.herramientaSP.acepta}»` : "") },
          ...n.herramientaSP.gov.filter((g) => g.gov > 0 || g.gx).map((g) => ({ icon: "law", title: bi(g.name), sub: (g.gx ? E2("Lleva tarifa del gobierno y la oficina no dice cuánto: su página avisa que va aparte", "Has a government fee and the office does not say how much: their page says it is separate") : E2(`Honorario $${(g.cents / 100).toLocaleString("en-US")} + gobierno $${(g.gov / 100).toLocaleString("en-US")} = total $${((g.cents + g.gov) / 100).toLocaleString("en-US")}`, `Fee $${(g.cents / 100).toLocaleString("en-US")} + government $${(g.gov / 100).toLocaleString("en-US")} = total $${((g.cents + g.gov) / 100).toLocaleString("en-US")}`)) + (g.opc ? E2(" · con opciones que cambian el precio: su página dice «Desde»", " · with options that change the price: their page says “From”") : "") }))]} /> : null}
        {n.cat_id === "NEG-PRO" || n.cat_id === "NEG-SALUD" || n.cat_id === "NEG-NOCHE" || n.cat_id === "NEG-EDU" || n.cat_id === "NEG-NINOS" ? (n.licencias.length ? <A.AdminList label={E2(`LICENCIAS · ${n.licencias.length}`, `LICENSES · ${n.licencias.length}`)} rows={n.licencias.map(filaLic)} /> : <A.AdminNote tone="info" icon="law">{E2("No declaró licencias.", "No licenses declared.")}</A.AdminNote>) : null}
        {of && h ? <A.AdminList label={E2("SU HERRAMIENTA · SOLO LECTURA", "THEIR TOOL · READ ONLY")} rows={[{ icon: ic, title: E2(`Mano de obra $${h.rate / 100}/h`, `Labor $${h.rate / 100}/h`), sub: n.cat_id === "NEG-AUTO" ? E2(`Garantía ${h.warrM ?? "—"} meses · ${(h.warrMi ?? 0).toLocaleString("en-US")} mi · listo el mismo día si lo dejan antes de las ${h.cut ? `${h.cut % 12 || 12} ${h.cut < 12 ? "AM" : "PM"}` : "—"}`, `Warranty ${h.warrM ?? "—"} months · ${(h.warrMi ?? 0).toLocaleString("en-US")} mi · same-day if dropped off before ${h.cut ? `${h.cut % 12 || 12} ${h.cut < 12 ? "AM" : "PM"}` : "—"}`) : E2(`Hasta ${h.zone ?? "—"} mi · ${h.h24 ? "emergencias 24 h" : "sin emergencias"}`, `Up to ${h.zone ?? "—"} mi · ${h.h24 ? "24 h emergencies" : "no emergencies"}`) }]} /> : null}
        {n.servicios.length ? <A.AdminList label={E2(`SERVICIOS · ${n.servicios.length} · COMO LOS DEJÓ EL DUEÑO${ocS ? ` · ${ocS} OCULTOS` : ""}`, `SERVICES · ${n.servicios.length} · AS THE OWNER SET THEM${ocS ? ` · ${ocS} HIDDEN` : ""}`)} rows={n.servicios.map((i) => ({
          icon: i.extra ? "plus" : ic, title: i.name, sub: `${i.extra ? "Extra" : i.sec ?? E2("Sin categoría", "No category")} · ${n.cat_id === "NEG-FE" && !i.extra ? feL(i, E2) : `${of && i.k ? `${KIND_L(E2)[i.k] ?? i.k} · ` : ""}$${(i.cents / 100).toFixed(2)}${i.dur ? ` · ${i.dur} min` : ""}`}${!i.own ? E2(" · apagado por el dueño", " · turned off by the owner") : ""}${i.hidden ? E2(` · Oculto: ${i.reason ?? ""}`, ` · Hidden: ${i.reason ?? ""}`) : ""}${i.porTipo ? E2(` · Cambió de tipo: antes pedía ${i.porTipo.map((x) => x.es).join(" · ")}`, ` · Changed type: it used to need ${i.porTipo.map((x) => x.en).join(" · ")}`) : ""}`, tag: i.hidden ? E2("OCULTO", "HIDDEN") : i.porTipo ? E2("POR REVISAR", "TO REVIEW") : undefined, tone: "danger",
          actions: P.retirar || (i.porTipo && P.permisos) ? [...(i.porTipo && P.permisos ? [{ label: E2("Dar por revisado", "Mark reviewed"), variant: "secondary" as const, onClick: () => setConf({ titulo: E2(`¿Por qué «${i.name}» ya no pide ese permiso?`, `Why does “${i.name}” no longer need that permit?`), sub: E2("Desde ahora se le pide solo lo de su tipo de hoy. Comprueba qué ofrece de verdad antes de confirmarlo.", "From now on it only needs what its current type needs. Check what it really offers before you confirm."), nota: "interna", hacer: (m) => tipoServicioRevisado(n.id, i.id, i.porTipo!.map((x) => x.k), m) }) }] : []), ...(!P.retirar ? [] : [i.hidden ? { label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${i.name}»?`, `Why is “${i.name}” coming back?`), nota: "interna", hacer: (m) => platoOcultar(n.id, i.id, false, m) }) }
            : { label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Ocultar «${i.name}»`, `Hide “${i.name}”`), sub: E2("Deja de salir en su página y no se puede reservar. El dueño ve el motivo en su panel.", "It stops showing on their page and can’t be booked. The owner sees the reason in their dashboard."), peligro: true, plantillas: PLS, elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => platoOcultar(n.id, i.id, true, m, k) }) }])] : undefined,
        }))} /> : <A.AdminNote tone="info" icon="scissors">{E2("Todavía no tiene servicios.", "No services yet.")}</A.AdminNote>}
      </>);
  } else if (tab === "vende") {
    cuerpo = (
      <>
        {n.licencias.length ? <A.AdminList label={E2(`SU HERRAMIENTA · LICENCIAS · ${n.licencias.length}`, `THEIR TOOL · LICENSES · ${n.licencias.length}`)} rows={n.licencias.map(filaLic)} /> : <A.AdminNote tone="info" icon="law">{E2("No declaró licencias.", "No licenses declared.")}</A.AdminNote>}
        <A.AdminNote tone="info">{E2("Menú, servicios y lo demás que vende llegan con sus módulos.", "Menu, services and everything else it sells arrive with their modules.")}</A.AdminNote>
      </>);
  } else if (tab === "oper" && oper) {
    cuerpo = <N360Oper o={oper} id={n.id} grupo={operK} desk={desk} />;
  } else if (tab === "alc" && alc) {
    // 9al-7 · Alcohol: la licencia de licor, la pausa del equipo y los artículos (./N360Alcohol.tsx). Su propio negocio: sin acciones.
    cuerpo = <N360Alcohol a={alc} id={n.id} nombre={n.name} desk={desk} setConf={setConf} puede={n.suyo ? { pausar: false, revocar: false } : alcPuede} />;
  } else if (tab === "din" && din) {
    cuerpo = <N360Dinero d={din} id={n.id} nombre={n.name} desk={desk} setConf={setConf} />;
  } else if (tab === "equipo") {
    const dueño = n.equipo.find((m) => m.kind === "owner"), staff = n.equipo.filter((m) => m.kind !== "owner");
    cuerpo = (
      <>
        {dueño ? <A.AdminList label={E2("CUENTAS CON ACCESO AL PANEL", "ACCOUNTS WITH DASHBOARD ACCESS")} rows={[{ icon: "shield", title: n.owner ?? dueño.name, sub: E2(`Dueño · ${n.owner_phone || "—"}`, `Owner · ${n.owner_phone || "—"}`), tag: E2("DUEÑO", "OWNER"), tone: "ink", chevron: !!n.owner_id, onClick: n.owner_id ? () => router.push(`/admin/usuarios/${n.owner_id}`) : undefined }]} />
          : <A.AdminNote tone="warn" icon="lock">{E2("Nadie tiene acceso: el negocio no está reclamado.", "No one has access: the business isn’t claimed.")}</A.AdminNote>}
        {n.comoTrabaja ? (() => { const t = n.comoTrabaja, silla = t.model === "chair", dep = (c: number, ok = n.cobraActiva) => (c ? `${E2(`depósito $${c / 100}`, `$${c / 100} deposit`)}${ok ? "" : E2(" (en espera de la cuenta de cobro)", " (waiting for the payout account)")}` : E2("sin depósito", "no deposit"));
          return <A.AdminList label={E2("CÓMO TRABAJA · SOLO LECTURA", "HOW THEY WORK · READ ONLY")} rows={[
            { icon: "users", title: silla ? E2("Rentan silla", "Rent chairs") : t.model === "comm" ? E2("A comisión", "On commission") : E2("Empleados", "Employees"),
              sub: silla ? E2("Cada persona tiene su precio, su depósito y su confirmación", "Each person has their own price, deposit and approval") : E2("Un precio y una regla de citas para todos", "One price and one booking rule for everyone") },
            { icon: "calendar", title: E2("Regla de citas", "Booking rule"), sub: [t.auto ? E2("confirma al instante", "instant approval") : E2(`confirma a mano, en ~${t.resp} min`, `approves by hand, in ~${t.resp} min`), dep(t.dep),
              E2(`cancelar gratis hasta ${t.cxh} h antes`, `free cancellation up to ${t.cxh} h before`), E2(`${t.tol} min de tolerancia`, `${t.tol} min grace`)].join(" · ") },
            ...(silla ? n.equipo.filter((m) => m.status === "active").map((m) => ({ icon: "scissors", title: `${m.seat != null ? E2(`Silla ${m.seat} · `, `Chair ${m.seat} · `) : ""}${m.name}`,
              sub: [m.cauto ? E2("confirma al instante", "instant approval") : E2("confirma a mano", "approves by hand"), dep(m.cdep ?? t.dep)].join(" · ") })) : [])]} />; })() : null}
        {traspasos.length ? <A.AdminList label={E2(`TRASPASOS · ${traspasos.length}`, `HANDOVERS · ${traspasos.length}`)} rows={traspasos.map((t) => filaTraspaso(t, E2, en))} /> : null}
        {/* 9n · Staff: la pausa del módulo (la misma que el Catálogo pone por ciudad). Pausado, su página no presenta al equipo; reservar sigue igual. */}
        <A.AdminList label={E2("MÓDULO", "MODULE")} rows={[(() => { const off = n.modsOff.staff as { reason?: string } | undefined; return {
          icon: "users", title: "Staff", sub: off ? E2(`Pausado por To’Latino: ${off.reason ?? ""}`, `Paused by To’Latino: ${off.reason ?? ""}`) : E2("La pestaña y el riel del equipo en su página (reservar con quién sigue igual)", "The team tab and rail on their page (choosing who to book with stays the same)"), tag: off ? E2("PAUSADO", "PAUSED") : E2("ACTIVO", "ACTIVE"), tone: off ? "danger" : "signal",
          actions: P.retirar ? [off ? { label: E2("Reanudar", "Resume"), variant: "secondary", onClick: () => setConf({ titulo: E2("¿Por qué se reanuda Staff?", "Why is Staff resuming?"), nota: "interna", hacer: (m) => moduloPausar(n.id, "staff", false, m) }) }
            : { label: E2("Pausar", "Pause"), variant: "danger", onClick: () => setConf({ titulo: E2("Pausar Staff", "Pause Staff"), sub: E2("Su página deja de presentar al equipo (pestaña, riel y «Ver equipo»). Reservar un servicio sigue igual. El dueño ve el motivo en su panel.", "Their page stops presenting the team (tab, rail and “See team”). Booking a service stays the same. The owner sees the reason in their dashboard."), peligro: true, plantillas: BIZ(E2), nota: "persona", hacer: (m) => moduloPausar(n.id, "staff", true, m) }) }] : undefined }; })()]} />
        <A.AdminList label={E2(`STAFF · COMO LO DEJÓ EL DUEÑO · ${staff.length}`, `STAFF · AS THE OWNER SET IT · ${staff.length}`)} rows={staff.map((m) => ({
          icon: "users", title: m.name, sub: [en ? (m.role as { es: string; en?: string } | null)?.en || m.role?.es : m.role?.es, m.since ? E2(`desde ${m.since}`, `since ${m.since}`) : null, m.phone || null, m.hidden ? m.hidden_reason : null].filter(Boolean).join(" · "),
          tag: m.panel_off ? E2("SIN ACCESO", "NO ACCESS") : m.hidden ? E2("QUITADO", "REMOVED") : m.status === "invited" ? E2("INVITADO", "INVITED") : m.status === "requested" ? E2("PIDE UNIRSE", "WANTS TO JOIN") : !m.show ? E2("OCULTO POR EL DUEÑO", "HIDDEN BY THE OWNER") : n.plan !== "pro" ? E2("NO SALE CON FREE", "NOT SHOWN ON FREE") : undefined, tone: m.hidden || m.panel_off ? "danger" : "neutral",
          actions: P.retirar && m.status === "active" ? [...(m.panel ? [m.panel_off
            ? { label: E2("Devolver acceso", "Restore access"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Devolver acceso a ${m.name}`, `Restore access for ${m.name}`), sub: E2("Vuelve a entrar al panel con lo que el dueño le dio. El dueño recibe el aviso.", "They can enter the dashboard again with what the owner gave them. The owner is notified."), cta: E2("Devolver", "Restore"),
                plantillas: [E2("Lo pidió el dueño por Soporte", "The owner asked through Support"), E2("Se revisó y está bien", "Reviewed and it’s fine")], nota: "interna", hacer: (x) => accesoPanelEquipo(n.id, m.id, false, x) }) }
            : { label: E2("Quitar acceso", "Remove access"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Quitar acceso a ${m.name}`, `Remove access for ${m.name}`), sub: E2(`Deja de entrar al panel de ${n.name}. El dueño recibe el aviso.`, `They can no longer enter the ${n.name} dashboard. The owner is notified.`), peligro: true, cta: E2("Quitar acceso", "Remove access"),
                plantillas: [E2("Lo pidió el dueño por Soporte", "The owner asked through Support"), E2("Actividad sospechosa en el panel", "Suspicious activity in the dashboard"), E2("Ya no trabaja en el negocio", "No longer works at the business")], nota: "interna", hacer: (x) => accesoPanelEquipo(n.id, m.id, true, x) }) }] : []), ...(m.hidden
            ? [{ label: E2("Volver a mostrar", "Show again"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve ${m.name}?`, `Why is ${m.name} coming back?`), nota: "interna", hacer: (x) => staffPagina(n.id, m.id, false, x) }) }, ...(m.causa !== "seguridad" ? [{ label: E2("Es por seguridad", "It’s for safety"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Frenar a ${m.name} por seguridad`, `Stop ${m.name} for safety`), sub: E2("Sigue sin salir en la página. Además se cancelan sus citas por hacer, con su devolución completa, y se congela su cuenta de cobro.", "They stay off the page. Their upcoming appointments are also cancelled with a full refund, and their payout account is frozen."), plantillas: BIZ(E2), peligro: true, previo: () => previoNegocio(n.id, E2, m.id)("seguridad"), nota: "persona", hacer: (x) => staffPagina(n.id, m.id, true, x, "seguridad") }) }] : [])]
            : [{ label: E2("Quitar de la página", "Remove from page"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Quitar a ${m.name} de la página`, `Remove ${m.name} from the page`), sub: E2("Sigue en el equipo del negocio; deja de salir en su página. El dueño ve el motivo en su panel.", "They stay on the business’s team but stop showing on its page. The owner sees the reason in their dashboard."), plantillas: BIZ(E2), peligro: true, elegir: elegirCausa(E2), previo: previoNegocio(n.id, E2, m.id), nota: "persona", hacer: (x, k) => staffPagina(n.id, m.id, true, x, k, VISTO[n.id]).then(trasNo(n.id)) }) }])] : undefined,
        }))} />
        {!staff.length ? <A.AdminNote tone="info" icon="users">{E2("Solo el dueño. Las personas del equipo salen aquí cuando el dueño las invita.", "Only the owner. Team members show here when the owner invites them.")}</A.AdminNote> : null}
      </>);
  } else if (tab === "cont") {
    // ADM-NEG · Contenido (prototipo tab 'cont'): reseñas con su estado, el reporte abierto y ocultar / restaurar con motivo.
    cuerpo = (
      <>
        <A.AdminList label={E2(`RESEÑAS · ${n.resenasN.n} · RESPONDIÓ ${n.resenasN.rep}`, `REVIEWS · ${n.resenasN.n} · REPLIED ${n.resenasN.rep}`)} rows={n.resenas.map((r) => ({
          icon: "star", title: `${r.name} · ${"★".repeat(r.stars)}`, sub: `${r.body.slice(0, 110)}${r.reply ? E2(" · el negocio respondió", " · the business replied") : E2(" · sin respuesta", " · no reply")}${r.status === "hidden" && r.hidden_reason ? E2(` · Oculta: ${r.hidden_reason}`, ` · Hidden: ${r.hidden_reason}`) : ""}`,
          tag: r.status === "hidden" ? E2("OCULTA", "HIDDEN") : r.caso ? E2("REPORTADA", "REPORTED") : undefined, tone: "danger",
          actions: [
            ...(r.caso ? [{ label: E2("Reporte", "Report"), variant: "secondary", onClick: () => router.push(`/admin/colas?caso=${r.caso}`) }] : []),
            ...(P.retirar ? [r.status === "hidden"
              ? { label: E2("Restaurar", "Restore"), variant: "secondary", onClick: () => setConf({ titulo: E2(`Restaurar reseña de ${r.name}`, `Restore review by ${r.name}`), plantillas: [E2("No rompe las reglas del barrio", "It doesn’t break the neighborhood rules"), E2("Es una opinión sobre el servicio", "It’s an opinion about the service"), E2("El reporte no trae evidencia", "The report has no evidence")], nota: "interna", hacer: (m) => resenaOcultar(n.id, r.id, false, m) }) }
              : { label: E2("Ocultar", "Hide"), variant: "danger", onClick: () => setConf({ titulo: E2(`Ocultar reseña de ${r.name}`, `Hide review by ${r.name}`), sub: E2("Sale de su página y de las estrellas. El autor ve el motivo.", "It leaves their page and the star rating. The author sees the reason."), peligro: true, plantillas: [E2("Tiene datos personales", "Contains personal information"), E2("Ofensiva o discriminatoria", "Offensive or discriminatory"), E2("No fue cliente: sin transacción", "Not a customer: no transaction"), E2("Spam o publicidad", "Spam or ads"), E2("Amenaza o acoso", "Threat or harassment")], nota: "persona", hacer: (m) => resenaOcultar(n.id, r.id, true, m) }) }] : []),
          ],
        }))} />
        {!n.resenas.length ? <A.AdminNote tone="info" icon="star">{E2("Sin reseñas.", "No reviews.")}</A.AdminNote> : null}
        {/* Seguridad · S-47 · El video de presentación: verlo, ocultarlo con motivo y restaurarlo (el oculto se ve solo desde aquí). */}
        {verVid ? (
          <div data-video-360 style={{ position: "relative", height: 300, borderRadius: 18, overflow: "hidden", background: "var(--tl-ink)" }}>
            <video src={`/api/medios/video/${verVid}/mp4`} poster={`/api/medios/video/${verVid}/jpg`} controls playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
          </div>) : null}
        {n.videos.length ? <A.AdminList label={E2(`VIDEO DE PRESENTACIÓN · ${n.videos.length}`, `INTRO VIDEO · ${n.videos.length}`)} rows={n.videos.map((v) => ({
          icon: "image", title: `${v.dia} · ${Math.round(v.segundos)} s`,
          sub: v.status === "oculto" ? E2(`Oculto: ${v.motivo ?? ""}`, `Hidden: ${v.motivo ?? ""}`) : v.status === "aprobado" ? (v.se ? (v.puesto ? E2("Sale en su tarjeta y en su página.", "Shows on their card and page.") : E2("Aprobado: sale en su página en cuanto esté listo.", "Approved: it shows on their page as soon as it is ready.")) : E2("Aprobado, pero no sale: el negocio no está activo o no es Pro.", "Approved, but not showing: the business is not active or not Pro."))
            : v.status === "revision" ? E2("En revisión en Colas › Medios.", "In review in Queues › Media.") : v.status === "rechazado" ? E2(`No aprobado: ${v.motivo ?? ""}`, `Not approved: ${v.motivo ?? ""}`) : v.status === "reemplazado" ? E2("Lo reemplazó otro video.", "Replaced by another video.") : E2("Lo quitó el dueño.", "Removed by the owner."),
          tag: v.status === "oculto" ? E2("OCULTO", "HIDDEN") : v.status === "aprobado" ? (v.se && v.puesto ? E2("EN SU PÁGINA", "ON THEIR PAGE") : E2("APROBADO", "APPROVED")) : v.status === "revision" ? E2("EN REVISIÓN", "IN REVIEW") : undefined, tone: v.status === "oculto" ? "danger" : v.status === "aprobado" ? "signal" : "neutral",
          actions: ["aprobado", "oculto", "revision"].includes(v.status) ? [
            { label: verVid === v.id ? E2("Cerrar el video", "Close the video") : E2("Ver el video", "Watch the video"), variant: "secondary", onClick: () => setVerVid(verVid === v.id ? null : v.id) },
            ...(P.retirar && v.status === "aprobado" ? [{ label: E2("Ocultar el video", "Hide the video"), variant: "danger", onClick: () => setConf({ titulo: E2("¿Por qué se oculta el video?", "Why is the video being hidden?"), sub: E2("Sale de su tarjeta y de su página. El dueño ve el motivo en su panel.", "It leaves their card and page. The owner sees the reason in their dashboard."), peligro: true, plantillas: MOTIVOS_VIDEO.map((x) => E2(x.es, x.en)), nota: "persona", hacer: (m) => videoOcultar(n.id, v.id, true, m) }) }] : []),
            ...(P.retirar && v.status === "oculto" && !v.otro ? [{ label: E2("Restaurar el video", "Restore the video"), variant: "secondary", onClick: () => setConf({ titulo: E2("¿Por qué vuelve el video?", "Why is the video coming back?"), plantillas: [E2("No rompe las reglas del barrio", "It doesn’t break the neighborhood rules"), E2("El reporte no trae evidencia", "The report has no evidence")], nota: "interna", hacer: (m) => videoOcultar(n.id, v.id, false, m) }) }] : []),
            ...(P.retirar ? [{ label: E2("Retener por protección de menores", "Hold for child protection"), variant: "danger", onClick: () => setConf(retenerVideoConf((m) => conRedAdm(() => videoRetener(n.id, v.id, m), E2("", "x") === "x"), E2)) }] : []),
          ] : P.retirar ? [{ label: E2("Retener por protección de menores", "Hold for child protection"), variant: "danger", onClick: () => setConf(retenerVideoConf((m) => conRedAdm(() => videoRetener(n.id, v.id, m), E2("", "x") === "x"), E2)) }] : undefined,
        }))} /> : <A.AdminNote tone="info" icon="image">{E2("Sin video de presentación.", "No intro video.")}</A.AdminNote>}
        <A.AdminList label={E2(`NOVEDADES · ${n.novedades.length}`, `UPDATES · ${n.novedades.length}`)} rows={n.novedades.map((p) => ({
          icon: "news", title: p.title, sub: `${p.body ? `${p.body.slice(0, 90)} · ` : ""}${p.kind.toUpperCase()} · +${p.up} −${p.dn} · ${E2(`hace ${p.h < 24 ? `${Math.max(0, p.h)} h` : `${Math.floor(p.h / 24)} d`}`, `${p.h < 24 ? `${Math.max(0, p.h)} h` : `${Math.floor(p.h / 24)} d`} ago`)}${p.st === "adm" && p.hidden_reason ? E2(` · Oculta: ${p.hidden_reason}`, ` · Hidden: ${p.hidden_reason}`) : ""}`,
          tag: p.st === "adm" ? E2("OCULTA", "HIDDEN") : p.st === "quitada" ? E2("QUITADA POR EL DUEÑO", "REMOVED BY THE OWNER") : p.st === "detenida" ? E2("DETENIDA POR EL DUEÑO", "STOPPED BY THE OWNER") : p.st === "programada" ? E2("PROGRAMADA", "SCHEDULED") : p.st === "terminada" ? E2("TERMINADA", "ENDED") : undefined, tone: p.st === "adm" ? "danger" : "neutral",
          actions: P.retirar && p.st !== "quitada" ? [p.st === "adm"
            ? { label: E2("Mostrar la novedad", "Show the update"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${p.title}»?`, `Why is “${p.title}” coming back?`), plantillas: [E2("No rompe las reglas del barrio", "It doesn’t break the neighborhood rules"), E2("El reporte no trae evidencia", "The report has no evidence")], nota: "interna", hacer: (m) => novedadOcultar(n.id, p.id, false, m) }) }
            : { label: E2("Ocultar la novedad", "Hide the update"), variant: "danger", onClick: () => setConf({ titulo: E2(`Ocultar «${p.title}»`, `Hide “${p.title}”`), sub: E2("Sale de su página. El dueño ve el motivo en su panel.", "It leaves their page. The owner sees the reason in their dashboard."), peligro: true, plantillas: [E2("Spam o publicidad", "Spam or ads"), E2("Precio engañoso", "Misleading price"), E2("Ofensiva o discriminatoria", "Offensive or discriminatory"), E2("Tiene datos personales", "Contains personal information")], nota: "persona", hacer: (m) => novedadOcultar(n.id, p.id, true, m) }) }] : undefined,
        }))} />
        {!n.novedades.length ? <A.AdminNote tone="info" icon="news">{E2("Sin novedades.", "No updates.")}</A.AdminNote> : null}
        {P.retirar && n.plan === "pro" ? (n.modsOff.nov
          ? <A.AdminNote tone="bad" icon="ban" cta={E2("Reanudar", "Resume")} onCta={() => setConf({ titulo: E2("¿Por qué se reanuda Novedades?", "Why are Updates resuming?"), nota: "interna", hacer: (m) => moduloPausar(n.id, "nov", false, m) })}>{E2(`Novedades en pausa: ${n.modsOff.nov.reason}`, `Updates paused: ${n.modsOff.nov.reason}`)}</A.AdminNote>
          : <A.AdminNote tone="info" icon="news" cta={E2("Pausar Novedades", "Pause Updates")} onCta={() => setConf({ titulo: E2("Pausar Novedades", "Pause Updates"), sub: E2("La pestaña deja de salir en la ficha hasta que la reactives. El dueño recibe el motivo.", "The tab stops showing on the page until you turn it back on. The owner gets the reason."), peligro: true, plantillas: [E2("Reportes de clientes", "Customer reports"), E2("Precios engañosos", "Misleading prices"), "Spam"], nota: "persona", hacer: (m) => moduloPausar(n.id, "nov", true, m) })}>{E2("Novedades activas en su página.", "Updates active on their page.")}</A.AdminNote>) : null}
        <A.AdminList label={E2(`VACANTES · ${n.vacantes.length}`, `JOBS · ${n.vacantes.length}`)} rows={n.vacantes.map((j) => ({
          icon: "brief", title: j.title, sub: `$${(j.pay / 100).toFixed(2).replace(/\.00$/, "")}${j.payTo && j.payTo > j.pay ? `–${(j.payTo / 100).toFixed(2).replace(/\.00$/, "")}` : ""}${E2(`/hora · ${j.apps} ${j.apps === 1 ? "solicitud" : "solicitudes"} · hace ${j.h < 24 ? `${Math.max(0, j.h)} h` : `${Math.floor(j.h / 24)} d`}`, `/hour · ${j.apps} ${j.apps === 1 ? "application" : "applications"} · ${j.h < 24 ? `${Math.max(0, j.h)} h` : `${Math.floor(j.h / 24)} d`} ago`)}${j.st === "adm" && j.hidden_reason ? E2(` · Oculta: ${j.hidden_reason}`, ` · Hidden: ${j.hidden_reason}`) : ""}`,
          tag: j.st === "adm" ? E2("OCULTA", "HIDDEN") : j.st === "removed" ? E2("QUITADA POR EL DUEÑO", "REMOVED BY THE OWNER") : j.st === "paused" ? E2("PAUSADA", "PAUSED") : j.st === "filled" ? E2("CUBIERTA", "FILLED") : j.st === "draft" ? E2("BORRADOR", "DRAFT") : undefined, tone: j.st === "adm" ? "danger" : "neutral",
          actions: P.retirar && j.st !== "removed" ? [j.st === "adm"
            ? { label: E2("Mostrar la vacante", "Show the job"), variant: "secondary", onClick: () => setConf({ titulo: E2(`¿Por qué vuelve «${j.title}»?`, `Why is “${j.title}” coming back?`), plantillas: [E2("No rompe las reglas", "It doesn’t break the rules"), E2("El reporte no trae evidencia", "The report has no evidence")], nota: "interna", hacer: (m) => vacanteOcultar(n.id, j.id, false, m) }) }
            : { label: E2("Ocultar la vacante", "Hide the job"), variant: "danger", onClick: () => setConf({ titulo: E2(`Ocultar «${j.title}»`, `Hide “${j.title}”`), sub: E2("Sale de su página y nadie nuevo aplica. El dueño ve el motivo en su panel.", "It leaves their page and no one new can apply. The owner sees the reason in their dashboard."), peligro: true, plantillas: [E2("Pide papeles, SSN o pago para aplicar", "Asks for papers, SSN or payment to apply"), E2("Pago por debajo del mínimo", "Pay below minimum wage"), E2("Vacante falsa o engañosa", "Fake or misleading job"), E2("Discriminatoria", "Discriminatory")], elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => vacanteOcultar(n.id, j.id, true, m, k) }) }] : undefined,
        }))} />
        {!n.vacantes.length ? <A.AdminNote tone="info" icon="brief">{E2("Sin vacantes.", "No jobs.")}</A.AdminNote> : null}
        {evts ? <>
          <A.AdminList label={E2(`EVENTOS · ${evts.filas.length}${evts.org.bloqueado ? " · ORGANIZADOR BLOQUEADO" : evts.org.verificado ? " · ORGANIZADOR VERIFICADO" : ""}`, `EVENTS · ${evts.filas.length}${evts.org.bloqueado ? " · ORGANIZER BLOCKED" : evts.org.verificado ? " · ORGANIZER VERIFIED" : ""}`)} rows={evts.filas.map((e) => { const [tag, tone] = estadoEvt(e.st, e.hidden, e.pending, E2); return {
            icon: "ticket", title: bi(e.t), sub: `${diaCorto(e.dia, !en)} · ${hora(e.h0)} · ${e.entrada === "tickets" ? E2("Boletos", "Tickets") : e.entrada === "rsvp" ? "RSVP" : E2("Libre", "Free")}`, tag, tone, chevron: true, onClick: () => router.push(`/admin/eventos/${e.id}`) }; })} />
          {!evts.filas.length ? <A.AdminNote tone="info" icon="ticket">{E2("Sin eventos enviados.", "No events submitted.")}</A.AdminNote> : null}
          {/* 6j · Liquidaciones del martes (por estado) y cancelaciones del organizador. */}
          {evts.liq.length ? <PanelBloques bloques={[{ type: "kv", cols: 3, items: evts.liq.map((x) => ({ k: `${E2("LIQUIDACIONES", "SETTLEMENTS")} · ${LIQ_N(E2)[x.st] ?? x.st.toUpperCase()}`, v: `${x.n} · $${(x.neto / 100).toFixed(2)}` })) }]} /> : null}
          {evts.cx.length ? <A.AdminList label={E2(`CANCELACIONES · ${evts.cx.length}`, `CANCELLATIONS · ${evts.cx.length}`)} rows={evts.cx.map((x) => ({ icon: "ban", title: `${bi(x.evento)} · ${x.scope === "date" ? E2("una fecha", "one date") : E2("el evento", "the event")}`,
            sub: `${x.by === "admin" ? "To’Latino" : E2("El organizador", "The organizer")} · ${new Date(x.at).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric" })} · ${E2(`${x.ordenes} órdenes · devuelto`, `${x.ordenes} orders · refunded`)} $${(x.devuelto / 100).toFixed(2)}` }))} /> : null}
          {evts.org.bloqueado ? <A.AdminNote tone="bad" icon="ban">{E2(`Bloqueado para publicar eventos: ${evts.org.bloqueado}`, `Blocked from publishing events: ${evts.org.bloqueado}`)}</A.AdminNote> : null}
          {(() => { const L = accionesOrg({ id: n.id, name: n.name, verificado: evts.org.verificado, bloqueado: evts.org.bloqueado }, { setConf, puede: evts.puede, E2 }); return L.length ? <PanelBloques bloques={[{ type: "acts", items: L }]} /> : null; })()}
          {/* 6b · Pausar el módulo Eventos de este negocio: ninguno de sus eventos sale; el dueño ve el motivo en su panel. */}
          {P.retirar ? (n.modsOff.eventos
            ? <A.AdminNote tone="bad" icon="ban" cta={E2("Reanudar", "Resume")} onCta={() => setConf({ titulo: E2("¿Por qué se reanuda Eventos?", "Why are Events resuming?"), nota: "interna", hacer: (m) => moduloPausar(n.id, "eventos", false, m) })}>{E2(`Eventos en pausa: ${n.modsOff.eventos.reason}`, `Events paused: ${n.modsOff.eventos.reason}`)}</A.AdminNote>
            : <A.AdminNote tone="info" icon="ticket" cta={E2("Pausar Eventos", "Pause Events")} onCta={() => setConf({ titulo: E2("Pausar Eventos", "Pause Events"), sub: E2("Sus eventos dejan de salir en Eventos y en su página hasta que lo reactives (no cambian de estado). El dueño ve el motivo en su panel.", "Their events stop showing in Events and on their page until you turn it back on (their status doesn’t change). The owner sees the reason in their dashboard."), peligro: true, plantillas: [E2("Eventos engañosos", "Misleading events"), E2("Reportes de vecinos", "Neighbor reports"), E2("Cancela seguido sin avisar", "Often cancels without notice")], nota: "persona", hacer: (m) => moduloPausar(n.id, "eventos", true, m) })}>{E2("Eventos activo: sus eventos publicados salen al público.", "Events active: their published events are public.")}</A.AdminNote>) : null}
        </> : null}
        {P.retirar && n.plan === "pro" ? (n.modsOff.jobs
          ? <A.AdminNote tone="bad" icon="ban" cta={E2("Reanudar", "Resume")} onCta={() => setConf({ titulo: E2("¿Por qué se reanuda Jobs?", "Why are Jobs resuming?"), nota: "interna", hacer: (m) => moduloPausar(n.id, "jobs", false, m) })}>{E2(`Jobs en pausa: ${n.modsOff.jobs.reason}`, `Jobs paused: ${n.modsOff.jobs.reason}`)}</A.AdminNote>
          : <A.AdminNote tone="info" icon="brief" cta={E2("Pausar Jobs", "Pause Jobs")} onCta={() => setConf({ titulo: E2("Pausar Jobs", "Pause Jobs"), sub: E2("La pestaña Jobs deja de salir en la ficha y nadie aplica hasta que la reactives. El dueño recibe el motivo.", "The Jobs tab stops showing on the page and no one can apply until you turn it back on. The owner gets the reason."), peligro: true, plantillas: [E2("Reportes de vecinos", "Neighbor reports"), E2("Pide papeles o pago para aplicar", "Asks for papers or payment to apply"), E2("Vacantes falsas", "Fake jobs")], nota: "persona", hacer: (m) => moduloPausar(n.id, "jobs", true, m) })}>{E2("Jobs activo en su página.", "Jobs active on their page.")}</A.AdminNote>) : null}
      </>);
  } else if (tab === "compa" && cpa) {
    // 7e · El Compa en el panel de este negocio (cifras de 30 días, sin texto ni personas). El hilo: El Compa › Conversaciones (lectura anotada).
    const RES: Record<string, string> = { open: E2("Abiertas", "Open"), self_resolved: E2("Resolvió solo", "Self-resolved"), action_done: E2("Acción confirmada", "Action confirmed"), handed_off: E2("A una persona", "To a person"), to_owner: E2("Al dueño", "To the owner") };
    cuerpo = <PanelBloques bloques={[
      { type: "kpis", cols: "repeat(4,minmax(0,1fr))", items: [
        { k: E2("PANEL · 30 D", "DASHBOARD · 30 D"), v: String(cpa.conv30), s: E2("conversaciones con El Compa", "conversations with El Compa"), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
        { k: E2("«IR A …»", "“GO TO …”"), v: String(cpa.ir), s: E2("secciones que abrieron", "sections opened") },
        { k: E2("A UNA PERSONA", "TO A PERSON"), v: String(cpa.casos), s: E2("casos de Soporte del negocio", "the business’s Support cases") },
        { k: E2("SIN IA", "NO AI"), v: String(cpa.sinIa), s: E2("contestó con reglas fijas", "answered with fixed rules") }] },
      { type: "kv", cols: 3, items: Object.entries(RES).map(([k, l]) => ({ k: l.toUpperCase(), v: String(cpa.porResultado[k] ?? 0) })) },
      cpa.pausa ? { type: "note", tone: "warn", icon: "ban", t: E2(`El Compa en pausa en este negocio${cpa.pausa.uso ? " (panel)" : ""}: ${cpa.pausa.motivo}. Se levanta en El Compa › Interruptores.`, `El Compa paused for this business${cpa.pausa.uso ? " (dashboard)" : ""}: ${cpa.pausa.motivo}. Lift it in El Compa › Switches.`) }
        : { type: "note", tone: "info", icon: "info", t: E2("El Compa contesta en el panel de este negocio. Lo que se habló se lee en El Compa › Conversaciones (filtro Panel del negocio) y cada lectura queda anotada.", "El Compa answers in this business’s dashboard. Conversations are read in El Compa › Conversations (Business dashboard filter) and each read is logged.") },
      // 7f · Respuestas automáticas (Pro) de este negocio: estado, cifras de 30 días (sin texto) y «Apagar El Compa aquí» con motivo (compa:aprobar).
      { type: "group", k: E2("RESPUESTAS AUTOMÁTICAS", "AUTOMATIC REPLIES") },
      ...((): Bloque[] => {
        const a = cpa.auto;
        if (!a) return [{ type: "note", tone: "info", icon: "info", t: E2("Este negocio no tiene respuestas automáticas.", "This business has no automatic replies.") }];
        // Doctores, abogados, reservados y Profesionales: apagadas siempre y para todos; no hay botón que las encienda.
        if (a.caso) return [{ type: "note", tone: "info", icon: "shield", t: a.caso === "abogados" ? E2("APAGADAS EN ABOGADOS E INMIGRACIÓN · El Compa no lee ni contesta los mensajes de los clientes, y nadie lo puede encender aquí.", "OFF IN LEGAL & IMMIGRATION · El Compa does not read or reply to clients’ messages, and nobody can turn it on here.")
          : a.caso === "profesionales" ? E2("APAGADAS EN PROFESIONALES · El Compa no contesta solo y nadie lo puede encender aquí. El negocio Pro puede pedirle un borrador, que revisa y manda una persona.", "OFF IN PROFESSIONALS · El Compa does not reply on its own and nobody can turn it on here. A Pro business can ask it for a draft, which a person reviews and sends.")
          : a.caso === "reservado" ? E2("APAGADAS EN UN NEGOCIO CON MENSAJES CONFIDENCIALES · El Compa no lee ni contesta los mensajes de los clientes, y nadie lo puede encender aquí.", "OFF IN A BUSINESS WITH CONFIDENTIAL MESSAGES · El Compa does not read or reply to clients’ messages, and nobody can turn it on here.")
          : E2("APAGADAS EN DOCTORES Y MEDICINA · El Compa no lee ni contesta los mensajes de los pacientes, y nadie lo puede encender aquí.", "OFF IN DOCTORS & MEDICINE · El Compa does not read or reply to patients’ messages, and nobody can turn it on here.") }];
        const est = a.pausa ? E2(`APAGADAS POR TO'LATINO · ${a.pausa.motivo}`, `TURNED OFF BY TO'LATINO · ${a.pausa.motivo}`) : !a.pro ? E2("SIN PRO · no contestan", "NO PRO · not answering") : a.enabled ? E2("ENCENDIDAS POR EL NEGOCIO · fuera de su horario", "TURNED ON BY THE BUSINESS · outside their hours") : E2("APAGADAS POR EL NEGOCIO", "TURNED OFF BY THE BUSINESS");
        return [
          { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [
            { k: E2("CONTESTÓ · 30 D", "ANSWERED · 30 D"), v: String(a.contesto30), s: E2("respuestas de El Compa a clientes", "El Compa replies to customers") }, { k: E2("PASÓ AL NEGOCIO", "HANDED TO BUSINESS"), v: String(a.paso30), s: E2("lo que no podía contestar", "what it couldn’t answer") },
            { k: E2("REPORTES", "REPORTS"), v: String(a.reportes), s: E2("«una respuesta de El Compa»", "“an El Compa reply”") }] },
          { type: "note", tone: a.pausa ? "danger" : "info", icon: a.pausa ? "ban" : "help", t: est },
          ...(cpa.puedeApagar ? [{ type: "acts" as const, items: [a.pausa
            ? { l: E2("Volver a permitirlas", "Allow them again"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Por qué se vuelven a permitir?", "Why are they allowed again?"), sub: E2("El negocio puede volver a usarlas (si las tenía encendidas, El Compa contesta otra vez). El dueño recibe un aviso.", "The business can use them again (if they were on, El Compa answers again). The owner is notified."), plantillas: [E2("Revisado: ya está bien.", "Reviewed: it’s fine now."), E2("El negocio corrigió su nota.", "The business fixed its note.")], nota: "interna", hacer: (m) => compaAutoNegocio(n.id, false, m) }) }
            : { l: E2("Apagar El Compa aquí", "Turn off El Compa here"), v: "secondary", icon: "ban", onClick: () => setConf({ titulo: E2("Apagar El Compa aquí", "Turn off El Compa here"), peligro: true, sub: E2("Las respuestas automáticas de este negocio dejan de salir; sus clientes vuelven a la respuesta de siempre. El dueño recibe el motivo y puede escribir a Soporte. Queda en el historial.", "This business’s automatic replies stop; its customers go back to the usual reply. The owner gets the reason and can write to Support. It stays in the history."),
              plantillas: [E2("Reportaron respuestas que no eran de su página.", "Replies were reported that weren’t from their page."), E2("La nota del dueño pide prometer cosas.", "The owner’s note asks to promise things."), E2("Lo pidió el dueño por Soporte.", "The owner asked through Support.")], nota: "persona", hacer: (m) => compaAutoNegocio(n.id, true, m) }) }] }] : []),
        ];
      })(),
    ]} />;
  } else if (tab === "soporte" && sop) {
    cuerpo = <SoporteDe360 casos={sop} vacio={E2("Este negocio no ha escrito a Soporte desde su panel.", "This business hasn’t written to Support from its dashboard.")} />;
  } else if (tab === "confianza") {
    const COL: Record<string, string> = { sello: E2("Sello de verificación", "Verification badge"), nuevo: E2("Negocios nuevos", "New businesses"), medios: E2("Medios marcados", "Flagged media"), rec: E2("Recomendaciones", "Recommendations"), lic: E2("Licencias", "Licenses"), cambio: E2("Reclamo (cambio sensible)", "Claim (sensitive change)") };
    const selloL = n.verified ? E2("Verificado", "Verified") : n.sello?.status === "review" ? E2("En revisión", "In review") : n.sello?.status === "info" ? E2("Te falta un dato", "Missing information") : n.sello?.status === "no" ? E2("No aprobado", "Not approved") : E2("Sin sello", "No badge");
    cuerpo = (
      <>
        {casosAbiertos.length ? <A.AdminList label={E2(`REPORTES Y CASOS ABIERTOS · ${casosAbiertos.length}`, `OPEN REPORTS AND CASES · ${casosAbiertos.length}`)} rows={casosAbiertos.map((c) => ({ icon: "bell", title: COL[c.queue] ?? c.queue, sub: `${hace(c.opened_at, ahora, en)}`, tag: E2("ABIERTO", "OPEN"), tone: "action", chevron: true, onClick: () => router.push(`/admin/colas?caso=${c.id}`) }))} />
          : <PanelBloques bloques={[{ type: "group", k: E2("REPORTES ABIERTOS · 0", "OPEN REPORTS · 0"), first: true }]} />}
        {!casosAbiertos.length ? <A.AdminNote tone="ok">{E2("Ninguno.", "None.")}</A.AdminNote> : null}
        <PanelBloques bloques={[{ type: "group", k: E2("SELLO Y LICENCIA", "BADGE AND LICENSE") }, { type: "kv", cols: 2, items: [{ k: E2("SELLO", "BADGE"), v: selloL, fg: n.verified ? "var(--tl-open-text)" : undefined }, { k: E2("LICENCIA", "LICENSE"), v: licPeor ? licEst(licPeor)[0] : E2("No la necesita", "Not required"), fg: licPeor ? (licPeor.status === "valid" ? "var(--tl-open-text)" : "var(--tl-danger)") : undefined }] }, { type: "group", k: E2("ESTADO Y SANCIONES", "STATUS AND SANCTIONS") }]} />
        {dups ? <>
          <PanelBloques bloques={[{ type: "group", k: E2(`POSIBLES DUPLICADOS · ${dups.filter((d) => d.st === "open").length}`, `POSSIBLE DUPLICATES · ${dups.filter((d) => d.st === "open").length}`) }]} />
          {dups.length ? <A.AdminList rows={filasDup(dups, { desde: n.id, puede: P.editar, setConf, ir: (h) => router.push(h), E2 })} /> : <A.AdminNote tone="ok">{E2("Ninguno.", "None.")}</A.AdminNote>}
        </> : null}
        {n.confianzaHogar ? <N360Confianza x={n.confianzaHogar} id={n.id} nombre={n.name} setConf={setConf} puede={P.editar} /> : null}
        {historial((a) => /ocultar|suspender|cerrar|restaurar|sello|cierre|reabrir|fusion|duplicado|categoria|dueno|transferir|declaracion/.test(a))}
      </>);
  } else {
    const selloL = n.verified ? E2("Verificado", "Verified") : n.sello?.status === "review" ? E2("En revisión", "In review") : n.sello?.status === "info" ? E2("Te falta un dato", "Missing information") : n.sello?.status === "no" ? E2("No aprobado", "Not approved") : n.sello?.status === "revoked" ? E2("Quitado por To’Latino", "Removed by To’Latino") : E2("Sin sello", "No badge");
    const viejo = ahora - new Date(n.updated).getTime() > 30 * 86_400_000;
    const acts: { l: string; v?: string; icon?: string; onClick: () => void }[] = [];
    if (P.editar && n.status === "active") {
      if (n.plan === "pro" && !n.verified) acts.push({ l: E2("Revisar el sello", "Review the badge"), icon: "verified", onClick: async () => { const r = await conRedAdm(() => selloRevisar(n.id), E2("", "x") === "x"); if (r.ok && r.caso) router.push(`/admin/colas?cola=sello&caso=${r.caso}`); else setToast(r.mensaje ?? E2("No se pudo. Intenta de nuevo.", "It didn’t work. Try again.")); } });
      if (n.verified) acts.push({ l: E2("Quitar sello", "Remove badge"), icon: "shield", onClick: () => setConf({ titulo: E2("¿Por qué se quita el sello?", "Why is the badge being removed?"), plantillas: SELLO_NO(E2), peligro: true, nota: "interna", hacer: (m) => selloQuitar(n.id, m) }) });
      if (!(n.temp_until && new Date(n.temp_until).getTime() > Date.now())) acts.push({ l: E2("Cierre temporal", "Temporary closure"), icon: "clock", onClick: () => setConf({ titulo: E2(`Cerrar ${n.name} por unos días`, `Close ${n.name} for a few days`), sub: E2("La ficha dice «Cerrado temporalmente» y no recibe pedidos ni citas. Vuelve sola al vencer. El dueño ve el motivo en su panel.", "The page says “Temporarily closed” and takes no orders or bookings. It reopens on its own when it ends. The owner sees the reason in their dashboard."), elegir: { label: E2("POR CUÁNTO", "FOR HOW LONG"), items: [["1", E2("1 día", "1 day")], ["3", E2("3 días", "3 days")], ["7", E2("7 días", "7 days")], ["14", E2("14 días", "14 days")]].map(([k, l]) => ({ k: k!, l: l! })) }, plantillas: BIZ(E2), previo: previoVivas(n.id, E2, "ocultar"), nota: "persona", hacer: (m, e) => cierreTemporal(n.id, Number(e), m) }) });
    }
    // 9n-7 · «Mensaje al dueño»: la misma pieza que «Enviar mensaje» de Usuarios 360° (app o SMS, sin enlaces, motivo interno); le llega con el enlace a su panel.
    if (P.editar && n.owner_id) acts.push({ l: E2("Mensaje al dueño", "Message the owner"), icon: "chat", onClick: () => setConf({
      titulo: E2(`Mensaje al dueño de ${n.name}`, `Message the owner of ${n.name}`), sub: E2("Lo ve en su campana y en su panel; si eliges SMS, también por texto (no sale de noche ni a quien dijo STOP). Sin enlaces. El motivo de abajo es interno: queda en la auditoría.", "They see it in their bell and dashboard; if you choose SMS, also by text (not sent at night or to anyone who replied STOP). No links. The reason below is internal: it stays in the audit log."),
      cta: E2("Enviar", "Send"), elegir: { label: E2("POR DÓNDE", "HOW"), items: [{ k: "push", l: E2("En la app (campana y push)", "In the app (bell and push)") }, ...(n.owner_phone ? [{ k: "sms", l: E2("Por SMS", "By SMS") }] : [])] },
      valor: { k: E2("MENSAJE (HASTA 280 LETRAS)", "MESSAGE (UP TO 280 CHARACTERS)"), ini: "", area: true, max: 280 }, plantillas: [E2("Aviso sobre su página", "Notice about their page"), E2("Respuesta a lo que pidió por Soporte", "Reply to their Support request"), E2("Falta un dato para el sello", "Missing information for the badge")],
      nota: "interna", hacer: (m, e, v) => mensajeAlDueno(n.id, e ?? "push", v ?? "", m) }) });
    // 9n-7 · «Invitar a reclamar»: un SMS al teléfono de un negocio sin dueño con el enlace para reclamarlo (una vez cada 30 días).
    if (P.editar && !n.owner_id && n.phone && n.status === "active") acts.push({ l: E2("Invitar a reclamar", "Invite to claim"), icon: "phone", onClick: () => setConf({ titulo: E2(`Invitar a ${n.name} a reclamar su página`, `Invite ${n.name} to claim its page`),
      sub: E2("Le llega un SMS al teléfono de su página con el enlace para reclamarla gratis. Una vez cada 30 días; respeta STOP y las horas de silencio.", "An SMS goes to the phone on their page with the link to claim it for free. Once every 30 days; respects STOP and quiet hours."), cta: E2("Enviar el SMS", "Send the SMS"),
      plantillas: [E2("Lo recomendaron vecinos", "Recommended by neighbors"), E2("Semilla de la apertura", "Launch seed"), E2("Pidió información", "Asked for information")], nota: "interna", hacer: (m) => invitarReclamar(n.id, m) }) });
    // 9n-7 · «Destacar»: lo mismo que Crecimiento › Destacados › Fijar (mkt:editar), sin salir del 360°: sale primero en Destacados de su ciudad los días de
    // Configuración (destacados_dias) y vuelve solo a la rotación; el tope por ciudad lo pone la base.
    if (P.destacar && n.status === "active") acts.push({ l: E2("Destacar", "Feature"), icon: "star", onClick: () => setConf({ titulo: E2(`Destacar ${n.name}`, `Feature ${n.name}`), sub: E2("Sale primero en Negocios › Destacados de su ciudad por los días de Configuración y vuelve solo a la rotación. Se retira en Crecimiento › Destacados.", "It shows first in Businesses › Featured in its city for the days set in Settings, then returns to rotation on its own. Remove it in Growth › Featured."),
      cta: E2("Destacar", "Feature"), plantillas: [E2("Negocio fundador", "Founding business"), E2("Campaña de la ciudad", "City campaign"), E2("Buen servicio comprobado", "Proven good service")], nota: "interna", hacer: (m) => destacadoFijar(n.city, n.id, "fijar", m) }) });
    // 9n-8 · «Cambiar categoría» y «Transferir dueño» (prototipo): se piden aquí y entran a Cambios sensibles; los aplica otra persona del equipo.
    if (P.editar && ["active", "temp_closed", "hidden", "suspended"].includes(n.status)) {
      if (!pendiente("changeCategory")) acts.push({ l: E2("Cambiar categoría", "Change category"), icon: "grid", onClick: () => setConf({ titulo: E2(`Cambiar la categoría de ${n.name}`, `Change the category of ${n.name}`), cta: E2("Enviar a la cola", "Send to queue"),
        sub: E2("Cambian sus módulos en la página, sus filtros y «lo que importa» en reseñas; el dueño vuelve a elegir sus subcategorías. Entra a Cambios sensibles; otra persona lo aprueba.", "Its page modules, filters and “what matters” in reviews change; the owner picks subcategories again. It goes to Sensitive changes; someone else approves it."),
        elegir: { label: E2("CATEGORÍA NUEVA", "NEW CATEGORY"), items: cats.filter((c) => c.id !== n.cat_id).map((c) => ({ k: c.id, l: E2(c.l, c.l_en ?? c.l) })) },
        plantillas: [E2("Lo publicaron en la categoría equivocada", "Posted in the wrong category"), E2("El dueño lo pidió por Soporte", "The owner asked through Support"), E2("Cambió lo que vende", "What it sells changed")], previo: previoVivas(n.id, E2, "categoria"), nota: "interna", hacer: (m, e) => pedirCategoria(n.id, e ?? "", m) }) });
      if (!pendiente("transferOwner")) acts.push({ l: E2("Transferir dueño", "Transfer owner"), icon: "users", onClick: () => setConf({ titulo: E2(`Transferir ${n.name}`, `Transfer ${n.name}`), cta: E2("Enviar a la cola", "Send to queue"),
        sub: E2("El nuevo dueño necesita una cuenta de To’Latino con el teléfono verificado. Entra a Cambios sensibles; otra persona del equipo lo aprueba (si ya tiene dueño, un Admin).", "The new owner needs a To’Latino account with a verified phone. It goes to Sensitive changes; someone else on the team approves it (an Admin if it already has an owner)."),
        valor: { k: E2("TELÉFONO DEL NUEVO DUEÑO", "NEW OWNER’S PHONE"), ini: "", max: 20 },
        plantillas: [E2("Vendió el negocio", "Sold the business"), E2("El dueño lo pidió con documento", "The owner asked with a document"), E2("Cambio de encargado a dueño", "Manager becoming owner")], nota: "interna", hacer: (m, _e, v) => pedirTransferencia(n.id, v ?? "", m) }) });
    }
    if (P.retirar && n.status === "active") {
      acts.push({ l: E2("Ocultar", "Hide"), v: "danger", icon: "ban", onClick: () => setConf({ titulo: E2(`¿Por qué se oculta ${n.name}?`, `Why is ${n.name} being hidden?`), plantillas: BIZ(E2), peligro: true, elegir: elegirCausa(E2), previo: previoNegocio(n.id, E2), nota: "persona", hacer: (m, k) => cambiarEstado(n.id, "hidden", m, k, { visto: VISTO[n.id] }).then(trasNo(n.id)) }) });
      acts.push({ l: E2("Suspender", "Suspend"), v: "danger", icon: "lock", onClick: () => setConf({ titulo: E2(`¿Por qué se suspende ${n.name}?`, `Why is ${n.name} being suspended?`), plantillas: BIZ(E2), peligro: true, elegir2: susReservas(n.id, E2), elegir: elegirCausa(E2), previo: previoNegocio(n.id, E2, null, "suspender"), nota: "persona", hacer: (m, k, _v, _w, o) => cambiarEstado(n.id, "suspended", m, k, { visto: VISTO[n.id], que: o as QueReservas }).then(trasNo(n.id)) }) });
    }
    if (P.retirar && n.cat_id === "NEG-SALUD" && !n.parada && ["active", "temp_closed", "hidden", "suspended"].includes(n.status)) acts.push({ l: E2("Suspender por licencia o seguridad", "Suspend over license or safety"), v: "danger", icon: "shield", onClick: () => setConf({
      titulo: E2(`Suspender ${n.name} y cancelar sus citas`, `Suspend ${n.name} and cancel its appointments`), cta: E2("Suspender y cancelar citas", "Suspend and cancel appointments"), peligro: true,
      sub: E2("Sus citas por venir se cancelan ahora y se avisa a cada persona, primero a quien va antes, sin decir el motivo. Si luego lo restauras, esas citas no vuelven.", "Its upcoming appointments are cancelled now and each person is told, earliest first, without the reason. If you restore it later, those appointments do not come back."),
      plantillas: [E2("La licencia está vencida o revocada", "The license is expired or revoked"), E2("Atiende alguien sin licencia", "Someone without a license is seeing patients"), E2("Riesgo para los pacientes", "Risk to patients")], nota: "persona", hacer: (m) => suspenderSalud(n.id, m) }) });
    if (P.cerrar && n.status === "active") acts.push({ l: E2("Cerrar el negocio", "Close the business"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2(`Cerrar ${n.name}`, `Close ${n.name}`), sub: E2("Para negocios que ya no existen. Sale de búsquedas y categoría; las reseñas se guardan. Se puede reabrir.", "For businesses that no longer exist. It leaves search and the category; reviews are kept. It can be reopened."), peligro: true, cta: E2("Cerrar", "Close"), elegir2: susReservas(n.id, E2), elegir: elegirCausa(E2), previo: previoNegocio(n.id, E2, null, "cerrar"), nota: "persona", hacer: (m, k, _v, _w, o) => cambiarEstado(n.id, "closed", m, k, { visto: VISTO[n.id], que: o as QueReservas }).then(trasNo(n.id)) }) });
    // S-46 · Uno que ya no se ve por otra cosa y resulta ser una posible estafa: pasa a seguridad sin volver a mostrarse.
    if ((n.status === "hidden" || n.status === "suspended" ? P.retirar : n.status === "closed" && P.cerrar) && n.causa !== "seguridad") acts.push({ l: E2("Es por seguridad", "It’s for safety"), v: "danger", icon: "lock", onClick: () => setConf({ titulo: E2(`Frenar ${n.name} por seguridad`, `Stop ${n.name} for safety`), sub: E2("Sigue sin verse. Además se cancela lo que nadie ha recibido, con su devolución completa, y sus pagos quedan congelados.", "It stays hidden. What no one has received is also cancelled with a full refund, and its payouts are frozen."), plantillas: BIZ(E2), peligro: true, previo: () => previoNegocio(n.id, E2)("seguridad"), cta: E2("Frenar", "Stop"), nota: "persona", hacer: (m) => cambiarEstado(n.id, n.status as "hidden" | "suspended" | "closed", m, "seguridad") }) });
    cuerpo = (
      <>
        <PanelBloques bloques={[{ type: "kv", cols: desk ? 3 : 2, items: [
          { k: E2("DUEÑO", "OWNER"), v: n.owner ?? E2("Sin reclamar", "Unclaimed"), fg: n.owner ? undefined : "var(--tl-pro-ink)" },
          { k: "PLAN", v: n.trial ? E2(`Pro · prueba · quedan ${n.trial.left} d`, `Pro · trial · ${n.trial.left} d left`) : n.plan === "pro" ? "Pro" : "Free" },
          { k: E2("SELLO", "BADGE"), v: selloL, fg: n.verified ? "var(--tl-open-text)" : undefined },
          { k: E2("TELÉFONO", "PHONE"), v: n.phone || "—" },
          { k: E2("DIRECCIÓN", "ADDRESS"), v: n.address ?? (n.op === "casa" ? E2("A domicilio · zona", "At-home service · area") : "—") },
          { k: E2("EN TO’LATINO DESDE", "ON TO’LATINO SINCE"), v: fecha(n.created, en) },
          { k: E2("ÚLTIMA ACTIVIDAD", "LAST ACTIVITY"), v: fecha(n.updated, en), fg: viejo ? "var(--tl-pro-ink)" : undefined },
        ] }]} />
        <A.HBars label={E2("FUERZA DEL PERFIL", "PROFILE STRENGTH")} help={`${n.fuerza.sc} %`} items={n.fuerza.todas.map((t) => ({ label: t.t[en ? 1 : 0], width: t.ok ? "100%" : "6%", color: t.ok ? "var(--tl-open)" : "var(--tl-pro)", value: t.ok ? E2("Sí", "Yes") : E2("Falta", "Missing") }))} />
        {casosAbiertos.length ? <A.AdminNote tone="warn" cta={E2("Ver", "See")} onCta={() => ir("confianza")}>{E2(`${casosAbiertos.length} ${casosAbiertos.length === 1 ? "caso abierto" : "casos abiertos"} sobre este negocio.`, `${casosAbiertos.length} open ${casosAbiertos.length === 1 ? "case" : "cases"} about this business.`)}</A.AdminNote> : null}
        <PanelBloques bloques={[{ type: "group", k: E2("NOTAS INTERNAS", "INTERNAL NOTES"), link: P.editar ? E2("Agregar nota", "Add note") : undefined, onLink: () => setConf({ titulo: E2(`Nota sobre ${n.name}`, `Note about ${n.name}`), sub: E2("Solo la ve el equipo. El negocio nunca la ve.", "Only the team sees it. The business never does."), cta: E2("Guardar", "Save"), nota: "interna", hacer: (m) => nota(n.id, m) }) }]} />
        {n.notas.length ? <A.AdminList rows={n.notas.map((x) => ({ icon: "edit", title: x.text, sub: `${x.quien ?? E2("Equipo", "Team")} · ${fecha(x.at, en)}` }))} /> : <A.AdminNote tone="info">{E2("Sin notas.", "No notes.")}</A.AdminNote>}
        {acts.length ? <PanelBloques bloques={[{ type: "group", k: E2("ACCIONES", "ACTIONS") }, { type: "acts", items: acts.map((a) => ({ ...a, off: pend })) }]} /> : null}
      </>);
  }

  if (espSel && !conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <EspecialidadesNegocio esp={n.esp} sel={espSel} setSel={setEspSel} q={espQ} setQ={setEspQ} onBack={() => setEspSel(null)}
        onSeguir={() => setConf({ titulo: E2("¿Por qué se cambian las especialidades?", "Why are the specialties being changed?"), cta: E2("Guardar", "Save"),
          sub: E2("Cambia los servicios sugeridos y el flujo del negocio; lo que ya vende no se toca. El dueño lo ve en su panel y el motivo queda en el historial.", "It changes the business’s suggested services and flow; what it already sells is untouched. The owner sees it in their dashboard and the reason stays in the history."),
          nota: "interna", hacer: (m) => especialidadesCambiar(n.id, espSel, m) })} />
      <Toast t={toast} desk={desk} />
    </div>);
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo objeto={n.name} c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />
      <Toast t={toast} desk={desk} />
    </div>);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 1120 }}>
      <span role="link" onClick={() => router.push("/admin/negocios")} {...tec(() => router.push("/admin/negocios"))} style={{ display: "flex", alignItems: "center", gap: 6, font: "700 13px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}><A.Icon name="chevronLeft" size={15} color="var(--tl-action)" />{E2("Negocios", "Businesses")}</span>
      <span style={{ font: "700 9.5px 'JetBrains Mono',monospace", letterSpacing: ".14em", color: "rgba(11,14,18,.6)" }}>{E2("NEGOCIO 360°", "BUSINESS 360°")}</span>
      <PanelBloques bloques={cab} />
      {notasEstado}
      <PanelBloques bloques={[tabs]} />
      {cuerpo}
      <PanelBloques bloques={[{ type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }]} />
      {historial()}
      <Toast t={toast} desk={desk} />
    </div>
  );
}

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
